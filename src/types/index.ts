export type UserRole = 'user' | 'admin';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  creditBalance: number;
  isUnlimited: boolean;
  createdAt: string;
}

export type VoiceGender = 'female' | 'male' | 'neutral';

export interface VoiceDefinition {
  id: string;
  name: string;
  language: string;
  languageCode: string;
  accent: string;
  gender: VoiceGender;
  provider: 'gemini_tts' | 'google_cloud' | 'edge_neural' | 'native_neural';
  providerVoiceId: string;
  description: string;
  sampleAudioUrl?: string;
  consentAudioUrl?: string;
  replicatedPreviewUrl?: string;
  replicationMode?: 'voices_api' | 'replicated_voice_config';
  model?: string;
  styles: string[];
  isCloned?: boolean;
  isPremium?: boolean;
  userId?: string;
  createdAt?: string;
  status?: 'ready' | 'processing' | 'failed';
  defaultSpeed?: number;
  defaultPitch?: number;
}

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
export type ChunkStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface GenerationChunk {
  id: string;
  jobId: string;
  chunkIndex: number;
  text: string;
  wordCount: number;
  charCount: number;
  status: ChunkStatus;
  audioUrl?: string;
  duration?: number;
  error?: string;
  retryCount: number;
}

export interface GenerationJob {
  id: string;
  userId: string;
  projectId?: string;
  title: string;
  script: string;
  voiceId: string;
  voiceName: string;
  language: string;
  speed: number;
  pitch: number;
  status: JobStatus;
  progress: number; // 0 - 100
  totalChunks: number;
  completedChunks: number;
  failedChunks: number;
  audioUrl?: string;
  mp3Url?: string;
  audioDuration?: number;
  audioFormat: 'wav' | 'mp3';
  fileSizes?: {
    wavBytes?: number;
    mp3Bytes?: number;
  };
  wordCount: number;
  charCount: number;
  creditsCharged: number;
  waveform?: number[];
  error?: string;
  chunks: GenerationChunk[];
  createdAt: string;
  completedAt?: string;
}

export interface Project {
  id: string;
  userId: string;
  title: string;
  script: string;
  voiceId: string;
  language: string;
  speed: number;
  pitch: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClonedVoice {
  id: string;
  userId: string;
  name: string;
  language: string;
  accent: string;
  gender: VoiceGender;
  description: string;
  sampleAudioUrl: string;
  consentAudioUrl?: string;
  replicatedPreviewUrl?: string;
  consentConfirmed: boolean;
  legalOwnerConfirmed: boolean;
  status: 'ready' | 'processing' | 'failed';
  provider?: 'gemini_tts' | 'google_cloud' | 'edge_neural' | 'native_neural';
  providerVoiceId?: string;
  replicationMode?: 'voices_api' | 'replicated_voice_config';
  model?: string;
  createdAt: string;
}

export interface PricingPackage {
  id: string;
  name: string;
  priceUSD: number;
  priceNGN: number;
  credits: number;
  bonusCredits: number;
  isPopular?: boolean;
  isActive: boolean;
  features: string[];
}

export interface CreditTransaction {
  id: string;
  userId: string;
  type: 'signup_bonus' | 'purchase' | 'generation' | 'admin_grant' | 'refund';
  amount: number;
  balanceAfter: number;
  description: string;
  referenceId?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  userId: string;
  packageId: string;
  packageName: string;
  amount: number;
  currency: 'USD' | 'NGN';
  credits: number;
  gateway: 'paystack' | 'flutterwave' | 'stripe' | 'manual';
  reference: string;
  status: 'pending' | 'paid' | 'failed' | 'reversed';
  createdAt: string;
  paidAt?: string;
}

export interface SystemConfig {
  trialCredits: number;
  creditCostPer100Chars: number;
  maxWordsPerJob: number;
  maxCharsPerJob: number;
  defaultProvider: string;
  enableUnlimitedOwner: boolean;
  ownerEmail: string;
  geminiApiConfigured?: boolean;
  googleCloudTtsApiKeyConfigured: boolean;
  paystackPublicKey: string;
  paystackSecretKeyConfigured: boolean;
  flutterwavePublicKey: string;
  flutterwaveSecretKeyConfigured: boolean;
}

export interface StoryCharacter {
  id: string;
  name: string;
  voiceId: string;
  color: string;
}

export interface StoryBlock {
  id: string;
  characterId: string;
  text: string;
  emotion?: string;
  audioUrl?: string;
  status?: ChunkStatus;
}
