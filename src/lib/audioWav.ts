/**
 * Converts any browser-supported audio Blob or File (WebM, OGG, M4A, MP3, WAV)
 * into an exact 24kHz, mono, 16-bit signed little-endian RIFF WAV Blob,
 * matching Google Gemini ReplicatedVoiceConfig audio requirements.
 */
export async function convertAudioBlobToWav24kMono(blob: Blob): Promise<{ wavBlob: Blob; durationSeconds: number }> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return { wavBlob: blob, durationSeconds: 0 };
  }

  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new AudioCtx();

  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const targetSampleRate = 24000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetSampleRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0);

    const rendered = await offlineCtx.startRendering();
    const floatSamples = rendered.getChannelData(0);

    const dataLength = floatSamples.length * 2;
    const wavBuffer = new ArrayBuffer(44 + dataLength);
    const view = new DataView(wavBuffer);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetSampleRate, true);
    view.setUint32(28, targetSampleRate * 2, true); // Byte rate
    view.setUint16(32, 2, true); // Block align
    view.setUint16(34, 16, true); // Bits per sample
    writeStr(36, 'data');
    view.setUint32(40, dataLength, true);

    let offset = 44;
    for (let i = 0; i < floatSamples.length; i++) {
      const clamped = Math.max(-1, Math.min(1, floatSamples[i]));
      const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
      view.setInt16(offset, int16, true);
      offset += 2;
    }

    return {
      wavBlob: new Blob([wavBuffer], { type: 'audio/wav' }),
      durationSeconds: rendered.duration
    };
  } finally {
    await audioCtx.close().catch(() => undefined);
  }
}
