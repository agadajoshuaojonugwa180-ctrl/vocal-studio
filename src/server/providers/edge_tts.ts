import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { MPEGDecoder } from 'mpg123-decoder';
import { SpeechProvider, GenerateSegmentOptions } from './types.js';
import { createWavHeader, probeAudioBuffer } from '../audio/stitcher.js';

export class EdgeTtsProvider implements SpeechProvider {
  id = 'edge_neural';
  name = 'Microsoft Neural Global Speech Engine';

  isConfigured(): boolean {
    return true; // Zero-key required, high throughput
  }

  async generateSegment(options: GenerateSegmentOptions): Promise<Buffer> {
    const { text, voice, speed = 1.0, pitch = 1.0 } = options;
    const voiceId = voice.providerVoiceId || 'en-NG-EzinneNeural';

    // Compose per-voice baseline calibration with user delivery sliders
    const effectiveSpeed = Math.max(0.5, Math.min(1.8, speed * (voice.defaultSpeed ?? 1.0)));
    const effectivePitch = Math.max(0.75, Math.min(1.3, pitch * (voice.defaultPitch ?? 1.0)));

    // Format rate and pitch adjustments
    const ratePercent = Math.round((effectiveSpeed - 1.0) * 100);
    const pitchPercent = Math.round((effectivePitch - 1.0) * 50);

    const rateStr = `${ratePercent >= 0 ? '+' : ''}${ratePercent}%`;
    const pitchStr = `${pitchPercent >= 0 ? '+' : ''}${pitchPercent}%`;

    console.log(`[Edge Neural] Requesting voice="${voiceId}" (${voice.id}), words=${text.split(/\s+/).length}, rate="${rateStr}", pitch="${pitchStr}"`);

    let lastError: any = null;

    // Retry up to 3 times with exponential backoff for transient 429 rate limits
    for (let attempt = 1; attempt <= 3; attempt++) {
      let tts: MsEdgeTTS | null = null;
      try {
        tts = new MsEdgeTTS();
        await tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

        const { audioStream } = tts.toStream(text, {
          rate: rateStr,
          pitch: pitchStr
        });

        const mp3Chunks: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          audioStream.on('data', (chunk: Buffer) => mp3Chunks.push(chunk));
          audioStream.on('end', () => resolve());
          audioStream.on('error', (err: any) => reject(err));
        });

        tts.close();

        const mp3Buffer = Buffer.concat(mp3Chunks);
        if (!mp3Buffer || mp3Buffer.length < 100) {
          throw new Error(`Edge TTS returned empty audio payload (${mp3Buffer?.length || 0} bytes)`);
        }

        // Decode MP3 frames cleanly into 24kHz 16-bit PCM (Eliminating all screeching and decoding mismatches!)
        const decoder = new MPEGDecoder();
        await decoder.ready;
        const decoded = decoder.decode(mp3Buffer);

        if (!decoded.channelData || decoded.channelData.length === 0 || decoded.samplesDecoded === 0) {
          decoder.free();
          throw new Error('Failed to decode MP3 frames from speech provider');
        }

        const float32Samples = decoded.channelData[0];
        const sampleRate = decoded.sampleRate || 24000;
        const pcmBuffer = Buffer.alloc(float32Samples.length * 2);

        for (let i = 0; i < float32Samples.length; i++) {
          const s = Math.max(-1, Math.min(1, float32Samples[i]));
          const intSample = Math.round(s < 0 ? s * 0x8000 : s * 0x7FFF);
          pcmBuffer.writeInt16LE(intSample, i * 2);
        }

        decoder.free();

        // Wrap in standard, valid 44-byte RIFF/WAV header
        const wavHeader = createWavHeader(pcmBuffer.length, sampleRate, 1);
        const wavBuffer = Buffer.concat([wavHeader, pcmBuffer]);

        const probe = probeAudioBuffer(wavBuffer);
        if (!probe.isValid) {
          throw new Error(`Decoded audio failed validation: ${probe.error}`);
        }

        console.log(`[Edge Neural] Success: Generated ${probe.durationSeconds.toFixed(2)}s valid WAV (${probe.sampleRate}Hz, 16-bit Mono, ${wavBuffer.length} bytes)`);
        return wavBuffer;
      } catch (err: any) {
        lastError = err;
        try {
          if (tts) tts.close();
        } catch (e) {
          // ignore
        }

        const isRateLimit = err?.message?.includes('429') || err?.statusCode === 429;
        console.warn(`[Edge Neural] Attempt ${attempt} failed (RateLimit=${isRateLimit}):`, err.message || err);

        if (attempt < 3) {
          const delay = isRateLimit ? attempt * 1200 : attempt * 500;
          await new Promise((r) => setTimeout(r, delay));
        }
      }
    }

    throw lastError || new Error('Edge Neural speech generation failed');
  }
}
