import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import {
  User,
  VoiceDefinition,
  GenerationJob,
  GenerationChunk,
  Project,
  ClonedVoice,
  PricingPackage,
  CreditTransaction,
  Order,
  SystemConfig
} from '../types/index.js';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
export const AUDIO_STORAGE_DIR = path.resolve(process.cwd(), '.data', 'audio');
export const UPLOADS_DIR = path.resolve(process.cwd(), '.data', 'uploads');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(AUDIO_STORAGE_DIR)) fs.mkdirSync(AUDIO_STORAGE_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export interface DatabaseSchema {
  users: (User & { passwordHash: string })[];
  voices: VoiceDefinition[];
  clonedVoices: ClonedVoice[];
  projects: Project[];
  jobs: GenerationJob[];
  chunks: GenerationChunk[];
  packages: PricingPackage[];
  orders: Order[];
  creditTransactions: CreditTransaction[];
  systemConfig: SystemConfig & {
    googleCloudTtsApiKey?: string;
    paystackSecretKey?: string;
    flutterwaveSecretKey?: string;
  };
  auditLogs: { id: string; userId?: string; action: string; details: any; timestamp: string }[];
}

const DEFAULT_PACKAGES: PricingPackage[] = [
  {
    id: 'pkg_starter',
    name: 'Creator Starter',
    priceUSD: 10,
    priceNGN: 15000,
    credits: 250000,
    bonusCredits: 25000,
    isPopular: false,
    isActive: true,
    features: [
      '250,000 Standard Credits (~35,000 words)',
      'Access to All African & International Voices',
      'Lossless WAV & MP3 High-Res Audio Downloads',
      'Commercial Usage License',
      'Standard Generation Speed'
    ]
  },
  {
    id: 'pkg_pro',
    name: 'Pro Studio',
    priceUSD: 20,
    priceNGN: 30000,
    credits: 2500000,
    bonusCredits: 500000,
    isPopular: true,
    isActive: true,
    features: [
      '2,500,000 High-Capacity Credits (~350,000 words)',
      'Priority Queueing & 4x Faster Concurrency',
      'Full Voice-Cloning Studio Access',
      'Long-Form Narration (2,000+ words per job)',
      'Multi-Character Dialogue Studio',
      'Audio Waveform Inspector & Stem Exports'
    ]
  },
  {
    id: 'pkg_enterprise',
    name: 'Global Enterprise',
    priceUSD: 30,
    priceNGN: 45000,
    credits: 5600000,
    bonusCredits: 1400000,
    isPopular: false,
    isActive: true,
    features: [
      '5,600,000 Ultra-Scale Credits (~800,000 words)',
      'Unlimited Voice Profiles & Clones',
      'Highest Bitrate Audio Master Outputs',
      'Multi-Voice Story Studio Unlimited Scenes',
      'Dedicated Account Support',
      'Custom Pronunciation Lexicons'
    ]
  }
];

export const DEFAULT_VOICES: VoiceDefinition[] = [
  // Nigerian & African Voices
  {
    id: 'ng_amina',
    name: 'Amina',
    language: 'Nigerian English',
    languageCode: 'en-NG',
    accent: 'Nigerian',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-EzinneNeural',
    description: 'Warm, melodious, and authentic Nigerian accent. Ideal for storytelling, audiobooks, and commercial ads.',
    styles: ['Warm', 'Storytelling', 'Commercial', 'Friendly']
  },
  {
    id: 'ng_chidi',
    name: 'Chidi',
    language: 'Nigerian English',
    languageCode: 'en-NG',
    accent: 'Nigerian',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-AbeoNeural',
    description: 'Deep, resonant, and confident Nigerian corporate and narrative voice. Superb for documentaries and corporate explainers.',
    styles: ['Corporate', 'Authoritative', 'Narration', 'Deep']
  },
  {
    id: 'ng_zainab',
    name: 'Zainab (Pidgin)',
    language: 'Nigerian Pidgin',
    languageCode: 'pcm-NG',
    accent: 'Nigerian Pidgin',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-EzinneNeural',
    description: 'Lively, expressive, and culturally rich Nigerian Pidgin voice. Great for street comedy, radio dramas, and youth marketing.',
    styles: ['Energetic', 'Conversational', 'Dramatic', 'Youthful']
  },
  {
    id: 'ng_osita',
    name: 'Osita (Pidgin)',
    language: 'Nigerian Pidgin',
    languageCode: 'pcm-NG',
    accent: 'Nigerian Pidgin',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-AbeoNeural',
    description: 'Engaging, witty, and natural Nigerian Pidgin delivery with strong street authenticity.',
    styles: ['Humorous', 'Authentic', 'Engaging', 'Bold']
  },
  {
    id: 'ng_adewale',
    name: 'Adewale (Yorùbá)',
    language: 'Yoruba',
    languageCode: 'yo-NG',
    accent: 'Yoruba Nigerian',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-AbeoNeural',
    description: 'Traditional tonal Yorùbá cadence with deep cultural resonance and majestic articulation.',
    styles: ['Traditional', 'Cultural', 'Prestigious', 'Storytelling']
  },
  {
    id: 'ng_ngozi',
    name: 'Ngozi (Igbo)',
    language: 'Igbo',
    languageCode: 'ig-NG',
    accent: 'Igbo Nigerian',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-EzinneNeural',
    description: 'Polished, lyrical Igbo intonation with clear phonetics, suitable for educational and broadcast media.',
    styles: ['Polished', 'Lyrical', 'Educational', 'Inspiring']
  },
  {
    id: 'ng_abubakar',
    name: 'Abubakar (Hausa)',
    language: 'Hausa',
    languageCode: 'ha-NG',
    accent: 'Hausa Nigerian',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-AbeoNeural',
    description: 'Authoritative Northern Hausa cadence with steady rhythm and crisp broadcast clarity.',
    styles: ['News', 'Authoritative', 'Calm', 'Educational']
  },
  {
    id: 'gh_kofi',
    name: 'Kofi',
    language: 'Ghanaian English',
    languageCode: 'en-GH',
    accent: 'Ghanaian',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-NG-AbeoNeural',
    description: 'Warm, approachable West African accent with rhythmic clarity and inviting tone.',
    styles: ['Friendly', 'Conversational', 'Warm']
  },
  {
    id: 'za_thabo',
    name: 'Thabo',
    language: 'South African English',
    languageCode: 'en-ZA',
    accent: 'South African',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-ZA-LukeNeural',
    description: 'Bold, modern South African English voice with distinctive energy and resonance.',
    styles: ['Dynamic', 'Modern', 'Inspirational']
  },

  // American English
  {
    id: 'us_sarah',
    name: 'Sarah',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-US-JennyNeural',
    description: 'Warm, natural, and versatile American narration voice. Perfect for audiobooks, podcasts, and video tutorials.',
    styles: ['Warm', 'Conversational', 'Narration', 'Natural']
  },
  {
    id: 'us_marcus',
    name: 'Marcus',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-US-GuyNeural',
    description: 'Deep, cinematic, and captivating American baritone voice for trailers, documentaries, and high-impact ads.',
    styles: ['Cinematic', 'Documentary', 'Deep', 'Impact']
  },
  {
    id: 'us_elena',
    name: 'Elena',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-AriaNeural',
    description: 'Crisp, articulate corporate explainer delivery with smooth pacing.',
    styles: ['Corporate', 'Explainer', 'Professional']
  },
  // American English — Male (01 - 05)
  {
    id: 'us_male_01',
    name: 'American Male 01',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-AndrewNeural',
    description: 'Natural, clear, medium-pitch conversational American male voice.',
    styles: ['Natural', 'Conversational', 'Clear'],
    defaultSpeed: 1.0,
    defaultPitch: 1.0
  },
  {
    id: 'us_male_02',
    name: 'American Male 02',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-ChristopherNeural',
    description: 'Deep, rich, masculine American voice suitable for narration and audiobooks.',
    styles: ['Deep', 'Rich', 'Narration'],
    defaultSpeed: 0.96,
    defaultPitch: 0.93
  },
  {
    id: 'us_male_03',
    name: 'American Male 03',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-BrianNeural',
    description: 'Warm, smooth, relaxed American male voice for storytelling and podcasts.',
    styles: ['Warm', 'Smooth', 'Relaxed'],
    defaultSpeed: 0.97,
    defaultPitch: 0.98
  },
  {
    id: 'us_male_04',
    name: 'American Male 04',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-SteffanNeural',
    description: 'Confident, energetic, professional American male voice for promos and explainers.',
    styles: ['Confident', 'Energetic', 'Professional'],
    defaultSpeed: 1.04,
    defaultPitch: 1.02
  },
  {
    id: 'us_male_05',
    name: 'American Male 05',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-RogerNeural',
    description: 'Slightly deeper, mature, authoritative American male voice for documentaries.',
    styles: ['Authoritative', 'Mature', 'Broadcast'],
    defaultSpeed: 0.95,
    defaultPitch: 0.92
  },
  // American English — Female (01 - 05)
  {
    id: 'us_female_01',
    name: 'American Female 01',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-AvaNeural',
    description: 'Natural, clear, medium-pitch American female voice for everyday narration.',
    styles: ['Natural', 'Clear', 'Balanced'],
    defaultSpeed: 1.0,
    defaultPitch: 1.0
  },
  {
    id: 'us_female_02',
    name: 'American Female 02',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-EmmaNeural',
    description: 'Warm, soft, friendly American female voice for tutorials and guides.',
    styles: ['Warm', 'Soft', 'Friendly'],
    defaultSpeed: 0.98,
    defaultPitch: 0.98
  },
  {
    id: 'us_female_03',
    name: 'American Female 03',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-MichelleNeural',
    description: 'Confident, professional, polished American female voice for corporate media.',
    styles: ['Confident', 'Professional', 'Polished'],
    defaultSpeed: 1.02,
    defaultPitch: 1.0
  },
  {
    id: 'us_female_04',
    name: 'American Female 04',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-AvaMultilingualNeural',
    description: 'Bright, energetic, expressive American female voice for ads and storytelling.',
    styles: ['Bright', 'Energetic', 'Expressive'],
    defaultSpeed: 1.04,
    defaultPitch: 1.05
  },
  {
    id: 'us_female_05',
    name: 'American Female 05',
    language: 'American English',
    languageCode: 'en-US',
    accent: 'American',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-US-EmmaMultilingualNeural',
    description: 'Smooth, slightly deeper, mature American female voice for audiobooks.',
    styles: ['Smooth', 'Mature', 'Storytelling'],
    defaultSpeed: 0.96,
    defaultPitch: 0.93
  },

  // British English
  {
    id: 'gb_charlotte',
    name: 'Charlotte',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-SoniaNeural',
    description: 'Prestigious BBC-style British RP female voice. Impeccable diction, scholarly elegance, and refined tone.',
    styles: ['Scholarly', 'Documentary', 'Refined', 'Prestigious']
  },
  {
    id: 'gb_arthur',
    name: 'Arthur',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-RyanNeural',
    description: 'Distinguished, mature British gentleman voice with rich timbre and dramatic nuance.',
    styles: ['Distinguished', 'Dramatic', 'Audiobook', 'Classic']
  },
  // British English — Male (01 - 05)
  {
    id: 'gb_male_01',
    name: 'British Male 01',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-RyanNeural',
    description: 'Clear, refined British conversational voice with balanced RP delivery.',
    styles: ['Clear', 'Refined', 'Conversational'],
    defaultSpeed: 1.0,
    defaultPitch: 1.02
  },
  {
    id: 'gb_male_02',
    name: 'British Male 02',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-ThomasNeural',
    description: 'Deep, formal British voice, great for documentaries and historical features.',
    styles: ['Deep', 'Formal', 'Documentary'],
    defaultSpeed: 0.94,
    defaultPitch: 0.91
  },
  {
    id: 'gb_male_03',
    name: 'British Male 03',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-ThomasNeural',
    description: 'Warm, smooth, articulate British male voice suited to calm narration.',
    styles: ['Warm', 'Smooth', 'Articulate'],
    defaultSpeed: 0.98,
    defaultPitch: 1.0
  },
  {
    id: 'gb_male_04',
    name: 'British Male 04',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-RyanNeural',
    description: 'Energetic, confident, modern British voice for commercial explainers.',
    styles: ['Energetic', 'Confident', 'Modern'],
    defaultSpeed: 1.05,
    defaultPitch: 1.05
  },
  {
    id: 'gb_male_05',
    name: 'British Male 05',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'male',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-RyanNeural',
    description: 'Authoritative, slightly deeper, mature British voice for broadcast reads.',
    styles: ['Authoritative', 'Mature', 'Broadcast'],
    defaultSpeed: 0.93,
    defaultPitch: 0.90
  },
  // British English — Female (01 - 05)
  {
    id: 'gb_female_01',
    name: 'British Female 01',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-SoniaNeural',
    description: 'Natural, polished British voice with medium pitch and crisp articulation.',
    styles: ['Natural', 'Polished', 'Balanced'],
    defaultSpeed: 1.0,
    defaultPitch: 1.0
  },
  {
    id: 'gb_female_02',
    name: 'British Female 02',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-LibbyNeural',
    description: 'Soft, warm, gentle British female voice ideal for narrative storytelling.',
    styles: ['Soft', 'Warm', 'Gentle'],
    defaultSpeed: 0.96,
    defaultPitch: 0.97
  },
  {
    id: 'gb_female_03',
    name: 'British Female 03',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-SoniaNeural',
    description: 'Confident, clear, professional British voice for editorial and corporate media.',
    styles: ['Confident', 'Clear', 'Professional'],
    defaultSpeed: 1.03,
    defaultPitch: 1.04
  },
  {
    id: 'gb_female_04',
    name: 'British Female 04',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-MaisieNeural',
    description: 'Bright, upbeat, expressive British female voice for promos and lively reads.',
    styles: ['Bright', 'Upbeat', 'Expressive'],
    defaultSpeed: 1.03,
    defaultPitch: 1.04
  },
  {
    id: 'gb_female_05',
    name: 'British Female 05',
    language: 'British English',
    languageCode: 'en-GB',
    accent: 'British',
    gender: 'female',
    provider: 'edge_neural',
    providerVoiceId: 'en-GB-LibbyNeural',
    description: 'Calm, smooth, slightly deeper, mature British female voice for audiobooks.',
    styles: ['Calm', 'Smooth', 'Mature'],
    defaultSpeed: 0.94,
    defaultPitch: 0.91
  },

  // Indian English & Hindi
  {
    id: 'in_priya',
    name: 'Priya',
    language: 'Indian English',
    languageCode: 'en-IN',
    accent: 'Indian',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-IN-NeerjaNeural',
    description: 'Fluent, modern pan-Indian English voice with clear international comprehensibility and upbeat delivery.',
    styles: ['Tech Explainer', 'Corporate', 'Upbeat', 'Friendly']
  },
  {
    id: 'in_aarav',
    name: 'Aarav',
    language: 'Indian English',
    languageCode: 'en-IN',
    accent: 'Indian',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'en-IN-PrabhatNeural',
    description: 'Articulate and crisp Indian professional male voice, ideal for software walkthroughs and educational media.',
    styles: ['Professional', 'Educational', 'Crisp']
  },
  {
    id: 'in_ananya',
    name: 'Ananya (Hindi)',
    language: 'Hindi',
    languageCode: 'hi-IN',
    accent: 'Hindi',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'hi-IN-SwaraNeural',
    description: 'Sweet, expressive, and grammatically pure Shuddh Hindi speaker for devotional, story, and commercial scripts.',
    styles: ['Expressive', 'Cultural', 'Melodic']
  },

  // European & Global Languages
  {
    id: 'fr_camille',
    name: 'Camille',
    language: 'French',
    languageCode: 'fr-FR',
    accent: 'Parisian French',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'fr-FR-DeniseNeural',
    description: 'Elegant, smooth Parisian French voice with subtle warmth and modern cadence.',
    styles: ['Elegant', 'Luxurious', 'Conversational']
  },
  {
    id: 'es_alejandro',
    name: 'Alejandro',
    language: 'Spanish',
    languageCode: 'es-ES',
    accent: 'Castilian Spanish',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'es-ES-AlvaroNeural',
    description: 'Passionate, energetic Spanish voice with vibrant pacing and crystal clear pronunciation.',
    styles: ['Energetic', 'Commercial', 'Radio']
  },
  {
    id: 'es_sofia',
    name: 'Sofia',
    language: 'Spanish',
    languageCode: 'es-MX',
    accent: 'Latin American Spanish',
    gender: 'female',
    provider: 'edge_neural' as any,
    providerVoiceId: 'es-MX-DaliaNeural',
    description: 'Friendly, accessible neutral Latin American Spanish voice popular across Mexico and South America.',
    styles: ['Neutral', 'Friendly', 'Explainer']
  },
  {
    id: 'de_lukas',
    name: 'Lukas',
    language: 'German',
    languageCode: 'de-DE',
    accent: 'Standard German',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'de-DE-ConradNeural',
    description: 'Precise, authoritative German narrator with steady pacing and pristine clarity.',
    styles: ['Technical', 'Authoritative', 'Calm']
  },
  {
    id: 'ar_tariq',
    name: 'Tariq',
    language: 'Arabic',
    languageCode: 'ar-SA',
    accent: 'Modern Standard Arabic',
    gender: 'male',
    provider: 'edge_neural' as any,
    providerVoiceId: 'ar-SA-HamedNeural',
    description: 'Majestic, eloquent Modern Standard Arabic (Fusha) voice with commanding resonance.',
    styles: ['Eloquent', 'News', 'Documentary']
  }
];

class Database {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
  }

  private load(): DatabaseSchema {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        const loaded: DatabaseSchema = JSON.parse(raw);
        // Ensure clonedVoices array exists and never leak cloned entries in public voices list
        loaded.clonedVoices = Array.isArray(loaded.clonedVoices) ? loaded.clonedVoices : [];
        loaded.voices = (loaded.voices || []).filter(v => !v.isCloned);

        // Synchronize default voices with verified neural voice identifiers
        for (const defaultVoice of DEFAULT_VOICES) {
          const idx = loaded.voices.findIndex(v => v.id === defaultVoice.id);
          if (idx !== -1) {
            loaded.voices[idx] = { ...loaded.voices[idx], ...defaultVoice };
          } else {
            loaded.voices.push(defaultVoice);
          }
        }
        return loaded;
      } catch (e) {
        console.error('Failed to parse db.json, initializing fresh store', e);
      }
    }
    return this.initializeDefault();
  }

  private initializeDefault(): DatabaseSchema {
    const salt = bcrypt.genSaltSync(10);
    const adminPasswordHash = bcrypt.hashSync('admin12345', salt);
    const userPasswordHash = bcrypt.hashSync('creator12345', salt);

    const initial: DatabaseSchema = {
      users: [
        {
          id: 'user_admin',
          email: 'admin@globalvoice.studio',
          name: 'Executive Studio Admin',
          role: 'admin',
          passwordHash: adminPasswordHash,
          creditBalance: 10000000,
          isUnlimited: true,
          createdAt: new Date().toISOString()
        },
        {
          id: 'user_creator',
          email: 'creator@globalvoice.studio',
          name: 'Global Creator',
          role: 'user',
          passwordHash: userPasswordHash,
          creditBalance: 5000, // 5,000 free trial credits
          isUnlimited: false,
          createdAt: new Date().toISOString()
        }
      ],
      voices: [...DEFAULT_VOICES],
      clonedVoices: [],
      projects: [
        {
          id: 'proj_sample_1',
          userId: 'user_creator',
          title: 'Welcome to Global Voice Studio',
          script: 'Welcome to Global Voice Studio. Every Language. Every Story. One Voice Studio. From Lagos to London, New York to Nairobi, transform any narrative into studio-mastered audio.',
          voiceId: 'ng_amina',
          language: 'Nigerian English',
          speed: 1.0,
          pitch: 1.0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ],
      jobs: [],
      chunks: [],
      packages: [...DEFAULT_PACKAGES],
      orders: [],
      creditTransactions: [
        {
          id: 'tx_welcome',
          userId: 'user_creator',
          type: 'signup_bonus',
          amount: 5000,
          balanceAfter: 5000,
          description: 'Free trial welcome credits',
          createdAt: new Date().toISOString()
        }
      ],
      systemConfig: {
        trialCredits: 5000,
        creditCostPer100Chars: 10,
        maxWordsPerJob: 5000,
        maxCharsPerJob: 35000,
        defaultProvider: 'native_neural',
        enableUnlimitedOwner: true,
        ownerEmail: 'admin@globalvoice.studio',
        geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY),
        googleCloudTtsApiKeyConfigured: Boolean(process.env.GOOGLE_TTS_API_KEY),
        paystackPublicKey: process.env.PAYSTACK_PUBLIC_KEY || 'pk_test_sample_globalvoice',
        paystackSecretKeyConfigured: Boolean(process.env.PAYSTACK_SECRET_KEY),
        flutterwavePublicKey: process.env.FLUTTERWAVE_PUBLIC_KEY || 'FLWPUBK_TEST-sample-globalvoice',
        flutterwaveSecretKeyConfigured: Boolean(process.env.FLUTTERWAVE_SECRET_KEY)
      },
      auditLogs: []
    };

    this.saveDirect(initial);
    return initial;
  }

  private saveDirect(data: DatabaseSchema) {
    const tempFile = `${DB_FILE}.tmp.${Date.now()}`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, DB_FILE);
  }

  public save() {
    this.saveDirect(this.data);
  }

  // User queries
  public getUsers(): User[] {
    return this.data.users.map(({ passwordHash, ...user }) => user);
  }

  public getUserById(id: string): User | undefined {
    const found = this.data.users.find(u => u.id === id);
    if (!found) return undefined;
    const { passwordHash, ...user } = found;
    return user;
  }

  public getUserByEmail(email: string): (User & { passwordHash: string }) | undefined {
    return this.data.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  }

  public createUser(user: User & { passwordHash: string }) {
    this.data.users.push(user);
    this.save();
    return this.getUserById(user.id)!;
  }

  public updateUser(id: string, updates: Partial<User & { passwordHash: string }>) {
    const idx = this.data.users.findIndex(u => u.id === id);
    if (idx === -1) return undefined;
    this.data.users[idx] = { ...this.data.users[idx], ...updates };
    this.save();
    return this.getUserById(id);
  }

  public deleteUser(id: string) {
    this.data.users = this.data.users.filter(u => u.id !== id);
    this.data.projects = this.data.projects.filter(p => p.userId !== id);
    this.data.jobs = this.data.jobs.filter(j => j.userId !== id);
    this.save();
    return true;
  }

  private inferLanguageCode(language: string = '', accent: string = ''): string {
    const combined = `${language} ${accent}`.toLowerCase();
    if (combined.includes('british') || combined.includes('uk')) return 'en-GB';
    if (combined.includes('nigeria') || combined.includes('pidgin') || combined.includes('yoruba') || combined.includes('igbo') || combined.includes('hausa')) return 'en-NG';
    if (combined.includes('french')) return 'fr-FR';
    if (combined.includes('spanish')) return 'es-ES';
    if (combined.includes('german')) return 'de-DE';
    if (combined.includes('arabic')) return 'ar-SA';
    if (combined.includes('hindi') || combined.includes('indian')) return 'en-IN';
    return 'en-US';
  }

  public clonedVoiceToDefinition(cloned: ClonedVoice): VoiceDefinition {
    return {
      id: cloned.id,
      name: cloned.name,
      language: cloned.language || 'English',
      languageCode: this.inferLanguageCode(cloned.language, cloned.accent),
      accent: cloned.accent || 'Custom',
      gender: cloned.gender || 'neutral',
      provider: cloned.provider || 'gemini_tts',
      providerVoiceId: cloned.providerVoiceId || '',
      description: cloned.description || 'Authorized personal cloned voice',
      sampleAudioUrl: cloned.sampleAudioUrl,
      consentAudioUrl: cloned.consentAudioUrl,
      replicatedPreviewUrl: cloned.replicatedPreviewUrl,
      replicationMode: cloned.replicationMode,
      model: cloned.model,
      styles: ['Cloned', 'Google Gemini', 'Custom'],
      isCloned: true,
      userId: cloned.userId,
      createdAt: cloned.createdAt,
      status: cloned.status
    };
  }

  // Voices (public catalog + strictly scoped cloned voices for the authenticated user)
  public getVoices(userId?: string): VoiceDefinition[] {
    if (!userId) {
      return [...this.data.voices];
    }
    const userClones = this.data.clonedVoices
      .filter(v => v.userId === userId && v.status === 'ready' && Boolean(v.providerVoiceId))
      .map(c => this.clonedVoiceToDefinition(c));
    return [...this.data.voices, ...userClones];
  }

  public getVoiceById(id: string, userId?: string): VoiceDefinition | undefined {
    const publicVoice = this.data.voices.find(v => v.id === id);
    if (publicVoice) return publicVoice;

    if (userId) {
      const ownedClone = this.data.clonedVoices.find(
        v => v.id === id && v.userId === userId && v.status === 'ready' && Boolean(v.providerVoiceId)
      );
      if (ownedClone) {
        return this.clonedVoiceToDefinition(ownedClone);
      }
    }
    return undefined;
  }

  public addVoice(voice: VoiceDefinition) {
    this.data.voices.push(voice);
    this.save();
    return voice;
  }

  // Cloned Voices (strictly user-owned, persisted in clonedVoices only)
  public getClonedVoices(userId?: string): ClonedVoice[] {
    if (userId) {
      return this.data.clonedVoices.filter(v => v.userId === userId);
    }
    return this.data.clonedVoices;
  }

  public getClonedVoiceById(id: string, userId?: string): ClonedVoice | undefined {
    if (userId) {
      return this.data.clonedVoices.find(v => v.id === id && v.userId === userId);
    }
    return this.data.clonedVoices.find(v => v.id === id);
  }

  public addClonedVoice(cloned: ClonedVoice) {
    this.data.clonedVoices.unshift(cloned);
    this.save();
    return cloned;
  }

  public deleteClonedVoice(id: string, userId: string): ClonedVoice | null {
    const idx = this.data.clonedVoices.findIndex(v => v.id === id && v.userId === userId);
    if (idx === -1) return null;
    const [removed] = this.data.clonedVoices.splice(idx, 1);
    this.data.voices = this.data.voices.filter(v => v.id !== id);
    this.save();
    return removed;
  }

  // Projects
  public getProjects(userId: string): Project[] {
    return this.data.projects.filter(p => p.userId === userId);
  }

  public getProjectById(id: string, userId: string): Project | undefined {
    return this.data.projects.find(p => p.id === id && p.userId === userId);
  }

  public createProject(project: Project) {
    this.data.projects.unshift(project);
    this.save();
    return project;
  }

  public updateProject(id: string, userId: string, updates: Partial<Project>) {
    const idx = this.data.projects.findIndex(p => p.id === id && p.userId === userId);
    if (idx === -1) return undefined;
    this.data.projects[idx] = { ...this.data.projects[idx], ...updates, updatedAt: new Date().toISOString() };
    this.save();
    return this.data.projects[idx];
  }

  public deleteProject(id: string, userId: string) {
    this.data.projects = this.data.projects.filter(p => !(p.id === id && p.userId === userId));
    this.save();
    return true;
  }

  // Jobs
  private enrichJob(job: GenerationJob): GenerationJob {
    if (job.status === 'completed' && job.audioUrl) {
      const baseFilename = path.basename(job.audioUrl);
      const mp3FileName = baseFilename.replace(/\.wav$/i, '.mp3');
      const wavPath = path.join(AUDIO_STORAGE_DIR, baseFilename);
      const mp3Path = path.join(AUDIO_STORAGE_DIR, mp3FileName);

      const wavBytes = fs.existsSync(wavPath) ? fs.statSync(wavPath).size : undefined;
      const mp3Bytes = fs.existsSync(mp3Path) ? fs.statSync(mp3Path).size : (wavBytes ? Math.round(wavBytes / 4.5) : undefined);

      return {
        ...job,
        mp3Url: job.mp3Url || `/api/audio/${mp3FileName}`,
        fileSizes: {
          wavBytes: job.fileSizes?.wavBytes || wavBytes,
          mp3Bytes: job.fileSizes?.mp3Bytes || mp3Bytes
        }
      };
    }
    return job;
  }

  public getJobs(userId?: string): GenerationJob[] {
    const list = userId ? this.data.jobs.filter(j => j.userId === userId) : this.data.jobs;
    return list.map(j => this.enrichJob(j));
  }

  public getJobById(id: string): GenerationJob | undefined {
    const job = this.data.jobs.find(j => j.id === id);
    return job ? this.enrichJob(job) : undefined;
  }

  public createJob(job: GenerationJob) {
    this.data.jobs.unshift(job);
    this.save();
    return job;
  }

  public updateJob(id: string, updates: Partial<GenerationJob>) {
    const idx = this.data.jobs.findIndex(j => j.id === id);
    if (idx === -1) return undefined;
    this.data.jobs[idx] = { ...this.data.jobs[idx], ...updates };
    this.save();
    return this.data.jobs[idx];
  }

  // Chunks
  public getChunksByJobId(jobId: string): GenerationChunk[] {
    return this.data.chunks.filter(c => c.jobId === jobId).sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  public createChunk(chunk: GenerationChunk) {
    this.data.chunks.push(chunk);
    this.save();
    return chunk;
  }

  public updateChunk(id: string, updates: Partial<GenerationChunk>) {
    const idx = this.data.chunks.findIndex(c => c.id === id);
    if (idx === -1) return undefined;
    this.data.chunks[idx] = { ...this.data.chunks[idx], ...updates };
    this.save();
    return this.data.chunks[idx];
  }

  // Credit Accounting
  public adjustUserCredits(
    userId: string,
    amount: number,
    type: CreditTransaction['type'],
    description: string,
    referenceId?: string
  ): { success: boolean; newBalance: number; error?: string } {
    const user = this.data.users.find(u => u.id === userId);
    if (!user) return { success: false, newBalance: 0, error: 'User not found' };

    // If user has admin unlimited mode enabled and is spending credits, do not restrict
    if (user.isUnlimited && amount < 0) {
      // Record transaction with 0 deduction for unlimited account
      this.data.creditTransactions.unshift({
        id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        userId,
        type,
        amount: 0,
        balanceAfter: user.creditBalance,
        description: `${description} [Owner Unlimited Bypass]`,
        referenceId,
        createdAt: new Date().toISOString()
      });
      this.save();
      return { success: true, newBalance: user.creditBalance };
    }

    if (amount < 0 && user.creditBalance + amount < 0) {
      return {
        success: false,
        newBalance: user.creditBalance,
        error: `Insufficient credits. Required: ${Math.abs(amount)}, Available: ${user.creditBalance}`
      };
    }

    user.creditBalance += amount;
    const tx: CreditTransaction = {
      id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId,
      type,
      amount,
      balanceAfter: user.creditBalance,
      description,
      referenceId,
      createdAt: new Date().toISOString()
    };
    this.data.creditTransactions.unshift(tx);
    this.save();
    return { success: true, newBalance: user.creditBalance };
  }

  public getTransactions(userId: string): CreditTransaction[] {
    return this.data.creditTransactions.filter(t => t.userId === userId);
  }

  // Packages & Orders
  public getPackages(): PricingPackage[] {
    return this.data.packages;
  }

  public updatePackage(id: string, updates: Partial<PricingPackage>) {
    const idx = this.data.packages.findIndex(p => p.id === id);
    if (idx === -1) return undefined;
    this.data.packages[idx] = { ...this.data.packages[idx], ...updates };
    this.save();
    return this.data.packages[idx];
  }

  public createOrder(order: Order) {
    this.data.orders.unshift(order);
    this.save();
    return order;
  }

  public getOrderById(id: string): Order | undefined {
    return this.data.orders.find(o => o.id === id);
  }

  public getOrderByReference(reference: string): Order | undefined {
    return this.data.orders.find(o => o.reference === reference);
  }

  public getOrders(userId?: string): Order[] {
    if (userId) return this.data.orders.filter(o => o.userId === userId);
    return this.data.orders;
  }

  public updateOrder(id: string, updates: Partial<Order>) {
    const idx = this.data.orders.findIndex(o => o.id === id);
    if (idx === -1) return undefined;
    this.data.orders[idx] = { ...this.data.orders[idx], ...updates };
    this.save();
    return this.data.orders[idx];
  }

  // System Configuration
  public getConfig(): SystemConfig {
    const { googleCloudTtsApiKey, paystackSecretKey, flutterwaveSecretKey, ...safeConfig } = this.data.systemConfig;
    return {
      ...safeConfig,
      geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY)
    };
  }

  public getSecretKeys() {
    return {
      googleCloudTtsApiKey: this.data.systemConfig.googleCloudTtsApiKey || process.env.GOOGLE_TTS_API_KEY,
      paystackSecretKey: this.data.systemConfig.paystackSecretKey || process.env.PAYSTACK_SECRET_KEY,
      flutterwaveSecretKey: this.data.systemConfig.flutterwaveSecretKey || process.env.FLUTTERWAVE_SECRET_KEY
    };
  }

  public updateConfig(updates: Partial<SystemConfig & {
    googleCloudTtsApiKey?: string;
    paystackSecretKey?: string;
    flutterwaveSecretKey?: string;
  }>) {
    this.data.systemConfig = {
      ...this.data.systemConfig,
      ...updates,
      geminiApiConfigured: Boolean(process.env.GEMINI_API_KEY),
      googleCloudTtsApiKeyConfigured: Boolean(updates.googleCloudTtsApiKey || this.data.systemConfig.googleCloudTtsApiKey || process.env.GOOGLE_TTS_API_KEY),
      paystackSecretKeyConfigured: Boolean(updates.paystackSecretKey || this.data.systemConfig.paystackSecretKey || process.env.PAYSTACK_SECRET_KEY),
      flutterwaveSecretKeyConfigured: Boolean(updates.flutterwaveSecretKey || this.data.systemConfig.flutterwaveSecretKey || process.env.FLUTTERWAVE_SECRET_KEY)
    };
    this.save();
    return this.getConfig();
  }

  public addAuditLog(userId: string | undefined, action: string, details: any) {
    this.data.auditLogs.unshift({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId,
      action,
      details,
      timestamp: new Date().toISOString()
    });
    // Keep max 1000 logs
    if (this.data.auditLogs.length > 1000) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 1000);
    }
    this.save();
  }

  public getAuditLogs() {
    return this.data.auditLogs;
  }
}

export const db = new Database();
