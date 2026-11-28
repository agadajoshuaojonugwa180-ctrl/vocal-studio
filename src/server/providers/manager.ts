import { SpeechProvider, GenerateSegmentOptions, VoiceClonePayload, VoiceCloneResult } from './types.js';
import { EdgeTtsProvider } from './edge_tts.js';
import { GeminiTtsProvider } from './gemini_tts.js';
import { GoogleCloudTtsProvider } from './cloud_tts.js';
import { probeAudioBuffer } from '../audio/stitcher.js';

class ProviderManager {
  private edgeTts: EdgeTtsProvider;
  private geminiTts: GeminiTtsProvider;
  private googleCloud: GoogleCloudTtsProvider;

  constructor() {
    this.edgeTts = new EdgeTtsProvider();
    this.geminiTts = new GeminiTtsProvider();
    this.googleCloud = new GoogleCloudTtsProvider();
  }

  public getProvider(id: string): SpeechProvider | undefined {
    if (id === 'edge_neural') return this.edgeTts;
    if (id === 'gemini_tts') return this.geminiTts;
    if (id === 'google_cloud') return this.googleCloud;
    return undefined;
  }

  public getAvailableProviders() {
    return [
      {
        id: this.edgeTts.id,
        name: this.edgeTts.name,
        isConfigured: true,
        description: 'Microsoft Neural High-Definition Speech. Powers preset studio voices.'
      },
      {
        id: this.geminiTts.id,
        name: this.geminiTts.name,
        isConfigured: this.geminiTts.isConfigured(),
        description: 'Google Gemini 3.8 Flash Native Voice Replication & Neural Speech (gemini-3.8-flash-tts).'
      },
      {
        id: this.googleCloud.id,
        name: this.googleCloud.name,
        isConfigured: this.googleCloud.isConfigured(),
        description: 'Google Cloud Neural2 and Journey speech engines.'
      }
    ];
  }

  public isCloningConfigured(): boolean {
    return this.geminiTts.isConfigured();
  }

  public async previewVoiceClone(payload: VoiceClonePayload) {
    if (!this.geminiTts.isConfigured()) {
      throw new Error(
        'Google Gemini voice replication requires GEMINI_API_KEY to be configured in the server environment.'
      );
    }
    return this.geminiTts.previewReplicatedVoice(payload);
  }

  public async createVoiceClone(payload: VoiceClonePayload): Promise<VoiceCloneResult & { provider: 'gemini_tts' }> {
    if (!this.geminiTts.isConfigured()) {
      throw new Error(
        'Google Gemini voice replication requires GEMINI_API_KEY to be configured in the server environment.'
      );
    }

    const res = await this.geminiTts.createVoiceClone(payload);
    return {
      ...res,
      provider: 'gemini_tts'
    };
  }

  public async deleteRemoteVoiceClone(providerVoiceId?: string, replicationMode?: string): Promise<void> {
    await this.geminiTts.deleteRemoteVoice(providerVoiceId, replicationMode);
  }

  public async generateSegment(options: GenerateSegmentOptions): Promise<Buffer> {
    const { voice } = options;

    // Cloned voices must synthesize strictly through Google Gemini voice replication (no fake fallback)
    if (voice.isCloned) {
      if (voice.provider !== 'gemini_tts') {
        throw new Error(
          `Cloned voice "${voice.name}" uses unsupported legacy provider "${voice.provider}". Please re-clone this voice in Voice Cloning Studio using Google Gemini native voice replication.`
        );
      }
      if (!this.geminiTts.isConfigured()) {
        throw new Error(
          `Cloned voice "${voice.name}" requires GEMINI_API_KEY to be configured on the server for Google Gemini speech synthesis.`
        );
      }
      const buf = await this.geminiTts.generateSegment(options);
      const probe = probeAudioBuffer(buf);
      if (probe.isValid) return buf;
      throw new Error(`Google Gemini cloned voice synthesis produced invalid audio: ${probe.error}`);
    }

    // 1. Google Cloud if configured
    if (voice.provider === 'google_cloud' && this.googleCloud.isConfigured()) {
      try {
        const buf = await this.googleCloud.generateSegment(options);
        const probe = probeAudioBuffer(buf);
        if (probe.isValid) return buf;
      } catch (e: any) {
        console.warn('[ProviderManager] Google Cloud error, falling back:', e.message);
      }
    }

    // 2. Primary: Edge Neural Global Voice Provider
    try {
      const buf = await this.edgeTts.generateSegment(options);
      const probe = probeAudioBuffer(buf);
      if (probe.isValid) return buf;
    } catch (edgeErr: any) {
      console.warn('[ProviderManager] Edge Neural error, trying Gemini TTS:', edgeErr.message);
    }

    // 3. Secondary: Gemini 3.8 Flash Neural TTS
    if (this.geminiTts.isConfigured()) {
      try {
        const buf = await this.geminiTts.generateSegment(options);
        const probe = probeAudioBuffer(buf);
        if (probe.isValid) return buf;
      } catch (geminiErr: any) {
        console.warn('[ProviderManager] Gemini TTS error:', geminiErr.message);
      }
    }

    throw new Error('All speech synthesis providers failed. Please check your network connection.');
  }
}

export const providerManager = new ProviderManager();
