import { VoiceDefinition } from '../../types/index.js';

export interface GenerateSegmentOptions {
  text: string;
  voice: VoiceDefinition;
  speed?: number;
  pitch?: number;
}

export interface VoiceClonePayload {
  name: string;
  sampleBuffer: Buffer;
  mimeType: string;
  consentBuffer?: Buffer;
  consentMimeType?: string;
  languageCode?: string;
  accent?: string;
  gender?: 'male' | 'female' | 'neutral';
  description?: string;
  previewText?: string;
  verifiedPreview?: {
    wavBuffer: Buffer;
    responseId: string;
    model: string;
  };
}

export interface VoiceCloneResult {
  providerVoiceId: string;
  replicationMode: 'voices_api' | 'replicated_voice_config';
  model: string;
  previewAudioBuffer?: Buffer;
  normalizedSampleBuffer: Buffer;
  normalizedConsentBuffer?: Buffer;
  notice?: string;
  description?: string;
}

export interface SpeechProvider {
  id: string;
  name: string;
  isConfigured(): boolean;
  generateSegment(options: GenerateSegmentOptions): Promise<Buffer>;
  createVoiceClone?(payload: VoiceClonePayload): Promise<VoiceCloneResult>;
}
