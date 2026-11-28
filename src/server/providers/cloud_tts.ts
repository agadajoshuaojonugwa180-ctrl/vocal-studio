import { SpeechProvider, GenerateSegmentOptions } from './types.js';
import { db } from '../db.js';
import { probeAudioBuffer } from '../audio/stitcher.js';

export class GoogleCloudTtsProvider implements SpeechProvider {
  id = 'google_cloud';
  name = 'Google Cloud Neural Speech';

  private getApiKey(): string | undefined {
    return db.getSecretKeys().googleCloudTtsApiKey;
  }

  isConfigured(): boolean {
    return Boolean(this.getApiKey());
  }

  async generateSegment(options: GenerateSegmentOptions): Promise<Buffer> {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      throw new Error('Google Cloud TTS API key is not configured.');
    }

    const { text, voice, speed = 1.0, pitch = 1.0 } = options;
    const url = `https://texttospeech.googleapis.com/v1/text:synthesize?key=${apiKey}`;

    const body = {
      input: { text },
      voice: {
        languageCode: voice.languageCode || 'en-US',
        name: voice.providerVoiceId,
        ssmlGender: voice.gender === 'female' ? 'FEMALE' : 'MALE'
      },
      audioConfig: {
        audioEncoding: 'LINEAR16',
        sampleRateHertz: 24000,
        speakingRate: speed,
        pitch: (pitch - 1.0) * 8.0
      }
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google Cloud TTS API error (${response.status}): ${errText}`);
    }

    const data = await response.json();
    if (!data.audioContent) {
      throw new Error('No audio content returned from Google Cloud TTS');
    }

    const audioBuffer = Buffer.from(data.audioContent, 'base64');
    const probe = probeAudioBuffer(audioBuffer);
    if (!probe.isValid) {
      throw new Error(`Google Cloud TTS output validation failed: ${probe.error}`);
    }

    return audioBuffer;
  }
}
