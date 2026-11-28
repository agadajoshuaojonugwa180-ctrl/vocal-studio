import fs from 'fs';
import path from 'path';
import vm from 'vm';

export interface AudioProbeResult {
  isValid: boolean;
  format: 'wav' | 'mp3' | 'pcm' | 'unknown';
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  durationSeconds: number;
  error?: string;
  pcmBuffer?: Buffer;
}

/**
 * Validates and inspects an audio buffer to ensure it is not corrupt,
 * not an error payload disguised as audio, and determines exact encoding.
 */
export function probeAudioBuffer(buffer: Buffer): AudioProbeResult {
  if (!buffer || buffer.length < 44) {
    return {
      isValid: false,
      format: 'unknown',
      sampleRate: 0,
      channels: 0,
      bitsPerSample: 0,
      durationSeconds: 0,
      error: `Audio buffer too small or empty (${buffer?.length || 0} bytes)`
    };
  }

  // Check if buffer is secretly a JSON or HTML error response
  const headStr = buffer.subarray(0, 100).toString('utf-8').trim();
  if (headStr.startsWith('{') || headStr.startsWith('<!DOCTYPE') || headStr.startsWith('<html') || headStr.includes('"error":')) {
    return {
      isValid: false,
      format: 'unknown',
      sampleRate: 0,
      channels: 0,
      bitsPerSample: 0,
      durationSeconds: 0,
      error: `API returned text/error payload instead of audio data: ${headStr.substring(0, 80)}`
    };
  }

  // 1. Check for WAV / RIFF header
  const isRiff = buffer.subarray(0, 4).toString('ascii') === 'RIFF';
  const isWave = buffer.subarray(8, 12).toString('ascii') === 'WAVE';

  if (isRiff && isWave) {
    try {
      // Find 'fmt ' chunk
      let offset = 12;
      let fmtFound = false;
      let audioFormat = 1;
      let channels = 1;
      let sampleRate = 24000;
      let bitsPerSample = 16;
      let dataOffset = 44;
      let dataSize = buffer.length - 44;

      while (offset < buffer.length - 8) {
        const chunkId = buffer.subarray(offset, offset + 4).toString('ascii');
        const chunkSize = buffer.readUInt32LE(offset + 4);

        if (chunkId === 'fmt ') {
          fmtFound = true;
          audioFormat = buffer.readUInt16LE(offset + 8);
          channels = buffer.readUInt16LE(offset + 10);
          sampleRate = buffer.readUInt32LE(offset + 12);
          bitsPerSample = buffer.readUInt16LE(offset + 22);
        } else if (chunkId === 'data') {
          dataOffset = offset + 8;
          dataSize = Math.min(chunkSize, buffer.length - dataOffset);
          break;
        }

        offset += 8 + chunkSize;
      }

      if (!fmtFound) {
        return {
          isValid: false,
          format: 'wav',
          sampleRate: 0,
          channels: 0,
          bitsPerSample: 0,
          durationSeconds: 0,
          error: 'Malformed WAV: missing fmt chunk'
        };
      }

      const bytesPerSample = bitsPerSample / 8;
      const bytesPerSecond = sampleRate * channels * bytesPerSample;
      const durationSeconds = bytesPerSecond > 0 ? dataSize / bytesPerSecond : 0;
      const pcmBuffer = buffer.subarray(dataOffset, dataOffset + dataSize);

      return {
        isValid: true,
        format: 'wav',
        sampleRate,
        channels,
        bitsPerSample,
        durationSeconds,
        pcmBuffer
      };
    } catch (e: any) {
      return {
        isValid: false,
        format: 'wav',
        sampleRate: 0,
        channels: 0,
        bitsPerSample: 0,
        durationSeconds: 0,
        error: `Corrupt WAV header: ${e.message}`
      };
    }
  }

  // 2. Check for MP3 (ID3 tag or MPEG sync frame)
  const isId3 = buffer.subarray(0, 3).toString('ascii') === 'ID3';
  const isMpegSync = (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);

  if (isId3 || isMpegSync) {
    // Valid MP3 stream
    // Rough duration estimation for 128kbps MP3
    const durationSeconds = (buffer.length * 8) / 128000;
    return {
      isValid: true,
      format: 'mp3',
      sampleRate: 44100,
      channels: 2,
      bitsPerSample: 16,
      durationSeconds
    };
  }

  return {
    isValid: false,
    format: 'unknown',
    sampleRate: 0,
    channels: 0,
    bitsPerSample: 0,
    durationSeconds: 0,
    error: 'Unrecognized audio codec format. Expected RIFF WAV or MPEG MP3.'
  };
}

/**
 * Creates a valid, RFC-compliant standard 44-byte RIFF WAV header for 16-bit PCM audio.
 */
export function createWavHeader(dataLength: number, sampleRate: number = 24000, channels: number = 1): Buffer {
  const header = Buffer.alloc(44);
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  // RIFF Chunk Descriptor
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(dataLength + 36, 4); // ChunkSize
  header.write('WAVE', 8, 'ascii');

  // "fmt " sub-chunk
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // Subchunk1Size (16 for standard PCM)
  header.writeUInt16LE(1, 20); // AudioFormat (1 = PCM)
  header.writeUInt16LE(channels, 22); // NumChannels
  header.writeUInt32LE(sampleRate, 24); // SampleRate
  header.writeUInt32LE(byteRate, 28); // ByteRate
  header.writeUInt16LE(blockAlign, 32); // BlockAlign
  header.writeUInt16LE(bitsPerSample, 34); // BitsPerSample

  // "data" sub-chunk
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataLength, 40); // Subchunk2Size

  return header;
}

/**
 * Resamples 16-bit PCM mono buffer from srcRate to dstRate using linear interpolation.
 * Prevents screeching and pitch distortions when combining audio segments with different sample rates!
 */
export function resamplePcm16(srcBuffer: Buffer, srcRate: number, dstRate: number): Buffer {
  if (srcRate === dstRate) return srcBuffer;

  const srcSampleCount = Math.floor(srcBuffer.length / 2);
  const ratio = dstRate / srcRate;
  const dstSampleCount = Math.round(srcSampleCount * ratio);
  const dstBuffer = Buffer.alloc(dstSampleCount * 2);

  for (let i = 0; i < dstSampleCount; i++) {
    const srcIndex = i / ratio;
    const indexLow = Math.floor(srcIndex);
    const indexHigh = Math.min(indexLow + 1, srcSampleCount - 1);
    const fraction = srcIndex - indexLow;

    const sampleLow = srcBuffer.readInt16LE(indexLow * 2);
    const sampleHigh = srcBuffer.readInt16LE(indexHigh * 2);

    const interpolated = Math.round(sampleLow + fraction * (sampleHigh - sampleLow));
    const clamped = Math.max(-32768, Math.min(32767, interpolated));
    dstBuffer.writeInt16LE(clamped, i * 2);
  }

  return dstBuffer;
}

/**
 * Seamlessly stitches multiple validated WAV/PCM audio buffers into one master WAV file.
 * Applies a 5ms micro-crossfade at chunk joins to eliminate clicks and pops,
 * and normalizes sample rates to prevent the screeching distortion seen in previous versions.
 */
export function stitchWavBuffers(audioBuffers: Buffer[]): { masterBuffer: Buffer; duration: number; waveform: number[] } {
  if (!audioBuffers || audioBuffers.length === 0) {
    throw new Error('No audio buffers provided for assembly');
  }

  const TARGET_SAMPLE_RATE = 24000;
  const TARGET_CHANNELS = 1;
  const pcmParts: Buffer[] = [];

  for (let i = 0; i < audioBuffers.length; i++) {
    const buf = audioBuffers[i];
    const probe = probeAudioBuffer(buf);

    if (!probe.isValid || !probe.pcmBuffer) {
      throw new Error(`Segment ${i + 1} validation failed: ${probe.error || 'Invalid PCM data'}`);
    }

    let pcm = probe.pcmBuffer;

    // Convert stereo to mono if necessary
    if (probe.channels === 2) {
      const monoLength = Math.floor(pcm.length / 2);
      const monoBuf = Buffer.alloc(monoLength);
      for (let s = 0; s < monoLength / 2; s++) {
        const left = pcm.readInt16LE(s * 4);
        const right = pcm.readInt16LE(s * 4 + 2);
        const avg = Math.round((left + right) / 2);
        monoBuf.writeInt16LE(avg, s * 2);
      }
      pcm = monoBuf;
    }

    // Resample if sample rate doesn't match target rate
    if (probe.sampleRate !== TARGET_SAMPLE_RATE) {
      pcm = resamplePcm16(pcm, probe.sampleRate, TARGET_SAMPLE_RATE);
    }

    pcmParts.push(pcm);
  }

  // Crossfade splice adjacent parts to prevent clicks
  const FADE_SAMPLES = Math.round(TARGET_SAMPLE_RATE * 0.005); // 5ms fade
  const finalPcmParts: Buffer[] = [];

  for (let i = 0; i < pcmParts.length; i++) {
    const part = Buffer.from(pcmParts[i]); // copy
    const sampleCount = Math.floor(part.length / 2);

    // Apply fade-in on first chunk or boundary
    if (i > 0 && sampleCount > FADE_SAMPLES) {
      for (let s = 0; s < FADE_SAMPLES; s++) {
        const factor = s / FADE_SAMPLES;
        const sample = part.readInt16LE(s * 2);
        part.writeInt16LE(Math.round(sample * factor), s * 2);
      }
    }

    // Apply fade-out on chunk end
    if (i < pcmParts.length - 1 && sampleCount > FADE_SAMPLES) {
      for (let s = 0; s < FADE_SAMPLES; s++) {
        const factor = (FADE_SAMPLES - s) / FADE_SAMPLES;
        const idx = sampleCount - FADE_SAMPLES + s;
        const sample = part.readInt16LE(idx * 2);
        part.writeInt16LE(Math.round(sample * factor), idx * 2);
      }
    }

    finalPcmParts.push(part);
  }

  const combinedPcm = Buffer.concat(finalPcmParts);
  const header = createWavHeader(combinedPcm.length, TARGET_SAMPLE_RATE, TARGET_CHANNELS);
  const masterBuffer = Buffer.concat([header, combinedPcm]);

  const duration = combinedPcm.length / (TARGET_SAMPLE_RATE * TARGET_CHANNELS * 2);
  const waveform = extractWaveformPeaks(combinedPcm, 80);

  return {
    masterBuffer,
    duration,
    waveform
  };
}

/**
 * Extracts normalized peak amplitude values (0.05 to 1.0) for fast waveform rendering.
 */
export function extractWaveformPeaks(pcmBuffer: Buffer, barCount: number = 80): number[] {
  const sampleCount = Math.floor(pcmBuffer.length / 2);
  if (sampleCount === 0) return Array(barCount).fill(0.1);

  const samplesPerBar = Math.floor(sampleCount / barCount) || 1;
  const peaks: number[] = [];

  for (let b = 0; b < barCount; b++) {
    let max = 0;
    const start = b * samplesPerBar;
    const end = Math.min(start + samplesPerBar, sampleCount);

    for (let s = start; s < end; s++) {
      const val = Math.abs(pcmBuffer.readInt16LE(s * 2));
      if (val > max) max = val;
    }

    // Normalize to 0.05 - 1.0
    const normalized = Math.max(0.08, Math.min(1.0, parseFloat((max / 32767).toFixed(2))));
    peaks.push(normalized);
  }

  return peaks;
}

/**
 * Generates an optional ID3v2.3 metadata tag for the MP3 stream.
 */
export function createMp3Id3Tag(metadata: { title?: string; artist?: string; album?: string }): Buffer {
  const { title = 'Voiceover', artist = 'Global Voice Studio', album = 'Global Voice Studio' } = metadata;

  function makeFrame(id: string, str: string): Buffer {
    const strBuf = Buffer.from(str, 'utf-8');
    const frame = Buffer.alloc(10 + 1 + strBuf.length);
    frame.write(id, 0, 4, 'ascii');
    frame.writeUInt32BE(1 + strBuf.length, 4);
    frame.writeUInt16BE(0, 8); // flags
    frame.writeUInt8(3, 10); // UTF-8 encoding flag
    strBuf.copy(frame, 11);
    return frame;
  }

  const frames = [
    makeFrame('TIT2', title),
    makeFrame('TPE1', artist),
    makeFrame('TALB', album),
    makeFrame('TSSE', 'Global Voice Studio Audio Engine')
  ];

  const body = Buffer.concat(frames);
  const tagSize = body.length;
  const header = Buffer.alloc(10);
  header.write('ID3', 0, 3, 'ascii');
  header.writeUInt8(3, 3); // ID3v2.3
  header.writeUInt8(0, 4); // Revision
  header.writeUInt8(0, 5); // Flags
  header.writeUInt8((tagSize >> 21) & 0x7f, 6);
  header.writeUInt8((tagSize >> 14) & 0x7f, 7);
  header.writeUInt8((tagSize >> 7) & 0x7f, 8);
  header.writeUInt8(tagSize & 0x7f, 9);

  return Buffer.concat([header, body]);
}

let cachedMp3EncoderClass: any = null;

export function getMp3EncoderClass(): any {
  if (!cachedMp3EncoderClass) {
    const candidates = [
      path.resolve(process.cwd(), 'node_modules/@breezystack/lamejs/dist/lamejs.iife.js'),
      path.resolve('/app/applet/node_modules/@breezystack/lamejs/dist/lamejs.iife.js')
    ];
    let code: string | null = null;
    for (const c of candidates) {
      if (fs.existsSync(c)) {
        code = fs.readFileSync(c, 'utf-8');
        break;
      }
    }
    if (!code) {
      throw new Error('MP3 encoder runtime library (lamejs.iife.js) not found');
    }
    const context: any = {};
    vm.runInNewContext(code, context);
    cachedMp3EncoderClass = context.lamejs?.Mp3Encoder;
    if (!cachedMp3EncoderClass) {
      throw new Error('Failed to initialize Mp3Encoder from lamejs');
    }
  }
  return cachedMp3EncoderClass;
}

/**
 * Encodes raw 16-bit signed PCM buffer to a standard, broadcast-ready MP3 buffer.
 * Supports mono and stereo, custom bitrates (128, 192, 320 kbps), and optional ID3 tags.
 */
export function encodePcmToMp3(
  pcmBuffer: Buffer,
  sampleRate: number = 24000,
  channels: number = 1,
  kbps: number = 192,
  metadata?: { title?: string; artist?: string; album?: string }
): Buffer {
  const Mp3Encoder = getMp3EncoderClass();
  const sampleCount = Math.floor(pcmBuffer.length / (2 * channels));
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const mp3Chunks: Buffer[] = [];
  const blockSize = 1152;

  if (channels === 1) {
    const samples = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      samples[i] = pcmBuffer.readInt16LE(i * 2);
    }
    for (let i = 0; i < samples.length; i += blockSize) {
      const chunk = samples.subarray(i, i + blockSize);
      const buf = encoder.encodeBuffer(chunk);
      if (buf && buf.length > 0) {
        mp3Chunks.push(Buffer.from(buf));
      }
    }
  } else {
    // Stereo: de-interleave into left and right channel arrays
    const left = new Int16Array(sampleCount);
    const right = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      left[i] = pcmBuffer.readInt16LE(i * 4);
      right[i] = pcmBuffer.readInt16LE(i * 4 + 2);
    }
    for (let i = 0; i < sampleCount; i += blockSize) {
      const leftChunk = left.subarray(i, i + blockSize);
      const rightChunk = right.subarray(i, i + blockSize);
      const buf = encoder.encodeBuffer(leftChunk, rightChunk);
      if (buf && buf.length > 0) {
        mp3Chunks.push(Buffer.from(buf));
      }
    }
  }

  const flush = encoder.flush();
  if (flush && flush.length > 0) {
    mp3Chunks.push(Buffer.from(flush));
  }

  const rawMp3 = Buffer.concat(mp3Chunks);

  if (metadata && (metadata.title || metadata.artist)) {
    const id3 = createMp3Id3Tag(metadata);
    return Buffer.concat([id3, rawMp3]);
  }

  return rawMp3;
}

/**
 * Converts a valid RIFF WAV buffer into an optimized broadcast-quality MP3 buffer.
 */
export function convertWavToMp3(
  wavBuffer: Buffer,
  kbps: number = 192,
  metadata?: { title?: string; artist?: string; album?: string }
): Buffer {
  const probe = probeAudioBuffer(wavBuffer);
  if (!probe.isValid || !probe.pcmBuffer) {
    throw new Error(`Cannot convert invalid WAV to MP3: ${probe.error || 'No PCM buffer'}`);
  }
  return encodePcmToMp3(probe.pcmBuffer, probe.sampleRate, probe.channels, kbps, metadata);
}

/**
 * Normalizes an incoming WAV or MP3 audio buffer into the exact format required by
 * Google Gemini ReplicatedVoiceConfig: 24kHz, mono, 16-bit signed little-endian RIFF WAV.
 */
export async function normalizeAudioToWav24kMono(
  buffer: Buffer,
  mimeType: string = ''
): Promise<{ wavBuffer: Buffer; durationSeconds: number }> {
  if (!buffer || buffer.length < 100) {
    throw new Error('Audio sample buffer is empty or too short.');
  }

  const TARGET_RATE = 24000;
  const probe = probeAudioBuffer(buffer);

  if (probe.isValid && probe.format === 'wav' && probe.pcmBuffer) {
    let pcm = probe.pcmBuffer;

    if (probe.bitsPerSample !== 16) {
      throw new Error(`Unsupported WAV bit depth (${probe.bitsPerSample}-bit). Please provide 16-bit PCM WAV or record in the browser.`);
    }

    // Downmix multi-channel WAV to mono
    if (probe.channels === 2) {
      const frameCount = Math.floor(pcm.length / 4);
      const monoBuf = Buffer.alloc(frameCount * 2);
      for (let i = 0; i < frameCount; i++) {
        const left = pcm.readInt16LE(i * 4);
        const right = pcm.readInt16LE(i * 4 + 2);
        monoBuf.writeInt16LE(Math.round((left + right) / 2), i * 2);
      }
      pcm = monoBuf;
    } else if (probe.channels > 2) {
      throw new Error(`Unsupported channel count (${probe.channels}). Mono or stereo audio is required.`);
    }

    if (probe.sampleRate !== TARGET_RATE) {
      pcm = resamplePcm16(pcm, probe.sampleRate, TARGET_RATE);
    }

    const header = createWavHeader(pcm.length, TARGET_RATE, 1);
    const wavBuffer = Buffer.concat([header, pcm]);
    const durationSeconds = pcm.length / (TARGET_RATE * 2);
    return { wavBuffer, durationSeconds };
  }

  // Handle MP3 uploads via mpg123-decoder
  if (probe.format === 'mp3' || mimeType.toLowerCase().includes('mpeg') || mimeType.toLowerCase().includes('mp3')) {
    const { MPEGDecoder } = await import('mpg123-decoder');
    const decoder = new MPEGDecoder();
    await decoder.ready;
    try {
      const decoded = decoder.decode(buffer);
      if (!decoded.channelData || decoded.channelData.length === 0 || decoded.samplesDecoded === 0) {
        throw new Error('MP3 audio could not be decoded.');
      }
      const ch0 = decoded.channelData[0];
      const ch1 = decoded.channelData.length > 1 ? decoded.channelData[1] : null;
      const srcRate = decoded.sampleRate || 44100;
      let pcm: Buffer = Buffer.alloc(ch0.length * 2);
      for (let i = 0; i < ch0.length; i++) {
        const mixed = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        const clamped = Math.max(-1, Math.min(1, mixed));
        pcm.writeInt16LE(Math.round(clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff), i * 2);
      }
      if (srcRate !== TARGET_RATE) {
        pcm = resamplePcm16(pcm, srcRate, TARGET_RATE);
      }
      const header = createWavHeader(pcm.length, TARGET_RATE, 1);
      const wavBuffer = Buffer.concat([header, pcm]);
      const durationSeconds = pcm.length / (TARGET_RATE * 2);
      return { wavBuffer, durationSeconds };
    } finally {
      decoder.free();
    }
  }

  throw new Error(
    `Unsupported audio format (${mimeType || 'unknown'}). Google Gemini voice replication requires 24kHz 16-bit WAV audio (or MP3/browser-recorded WAV).`
  );
}
