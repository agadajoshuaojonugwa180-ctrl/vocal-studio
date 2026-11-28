import React, { useState } from 'react';
import {
  Globe,
  Search,
  Play,
  Pause,
  ArrowRight,
  Sparkles,
  Layers,
  Volume2,
  Check
} from 'lucide-react';
import { VoiceDefinition } from '../types/index.js';
import { api } from '../lib/api.js';

interface VoiceLibraryProps {
  voices: VoiceDefinition[];
  selectedVoiceId: string;
  onSelectVoice: (voiceId: string) => void;
  onNavigateToStudio: () => void;
}

type CategoryFilter = 'all' | 'african' | 'american' | 'british' | 'indian' | 'international' | 'cloned';

export const VoiceLibrary: React.FC<VoiceLibraryProps> = ({
  voices,
  selectedVoiceId,
  onSelectVoice,
  onNavigateToStudio
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'female' | 'male'>('all');
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const categories = [
    { id: 'all' as CategoryFilter, label: 'All Voices' },
    { id: 'african' as CategoryFilter, label: 'Nigerian & African' },
    { id: 'american' as CategoryFilter, label: 'American English' },
    { id: 'british' as CategoryFilter, label: 'British English' },
    { id: 'indian' as CategoryFilter, label: 'Indian & Hindi' },
    { id: 'international' as CategoryFilter, label: 'European & Global' },
    { id: 'cloned' as CategoryFilter, label: 'My Cloned Voices' }
  ];

  // Filtering logic
  const filteredVoices = voices.filter((v) => {
    // Search query filter
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      v.name.toLowerCase().includes(q) ||
      v.language.toLowerCase().includes(q) ||
      v.accent.toLowerCase().includes(q) ||
      v.styles.some((s) => s.toLowerCase().includes(q));

    if (!matchesSearch) return false;

    // Gender filter
    if (genderFilter !== 'all' && v.gender !== genderFilter) {
      return false;
    }

    // Category filter
    if (category === 'african') {
      return (
        v.accent.toLowerCase().includes('nigeria') ||
        v.language.toLowerCase().includes('pidgin') ||
        v.language.toLowerCase().includes('yoruba') ||
        v.language.toLowerCase().includes('igbo') ||
        v.language.toLowerCase().includes('hausa') ||
        v.languageCode.includes('-NG') ||
        v.languageCode.includes('-GH') ||
        v.languageCode.includes('-ZA')
      );
    }
    if (category === 'american') {
      return v.languageCode === 'en-US' || v.accent.toLowerCase().includes('american');
    }
    if (category === 'british') {
      return v.languageCode === 'en-GB' || v.accent.toLowerCase().includes('british');
    }
    if (category === 'indian') {
      return v.languageCode.includes('-IN') || v.accent.toLowerCase().includes('indian') || v.language === 'Hindi';
    }
    if (category === 'international') {
      return (
        v.languageCode.startsWith('fr') ||
        v.languageCode.startsWith('es') ||
        v.languageCode.startsWith('de') ||
        v.languageCode.startsWith('ar') ||
        v.languageCode.startsWith('ja')
      );
    }
    if (category === 'cloned') {
      return Boolean(v.isCloned);
    }

    return true;
  });

  const handlePreview = async (voice: VoiceDefinition) => {
    if (playingVoiceId === voice.id) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      setPlayingVoiceId(null);
      return;
    }

    const directPreviewUrl = voice.replicatedPreviewUrl || voice.sampleAudioUrl;
    if (directPreviewUrl && audioRef.current) {
      setAudioLoading(false);
      setPlayingVoiceId(voice.id);
      audioRef.current.src = directPreviewUrl;
      audioRef.current.play().catch((err) => {
        console.warn('Sample playback error:', err);
        setPlayingVoiceId(null);
      });
      return;
    }

    setAudioLoading(true);
    setPlayingVoiceId(voice.id);

    try {
      // Generate a short 1-sentence personalized preview
      const previewText = `Hello! I am ${voice.name}. This is a demonstration of my natural ${voice.accent} delivery on Global Voice Studio.`;
      const res = await api.createJob({
        title: `Preview - ${voice.name}`,
        script: previewText,
        voiceId: voice.id,
        speed: 1.0,
        pitch: 1.0
      });

      // Poll until ready
      const checkPoll = setInterval(async () => {
        const j = await api.getJob(res.job.id);
        if (j.job.status === 'completed' && j.job.audioUrl) {
          clearInterval(checkPoll);
          setAudioLoading(false);
          if (audioRef.current) {
            audioRef.current.src = j.job.audioUrl;
            audioRef.current.play().catch(console.warn);
          }
        } else if (j.job.status === 'failed') {
          clearInterval(checkPoll);
          setAudioLoading(false);
          setPlayingVoiceId(null);
        }
      }, 700);
    } catch (e) {
      console.error('Preview error:', e);
      setAudioLoading(false);
      setPlayingVoiceId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingVoiceId(null)}
        onError={() => {
          setAudioLoading(false);
          setPlayingVoiceId(null);
        }}
      />

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Globe className="w-6 h-6 text-emerald-400" />
            <span>International Voice Library</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Discover verified authentic voices across Nigeria, the African diaspora, the Americas, Britain, Asia, and Europe.
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search voice name, accent, style..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-emerald-500 text-xs sm:text-sm text-slate-200 outline-none transition-colors"
          />
        </div>
      </div>

      {/* Category Pills & Gender Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                category === cat.id
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                  : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs shrink-0">
          {(['all', 'female', 'male'] as const).map((g) => (
            <button
              key={g}
              onClick={() => setGenderFilter(g)}
              className={`px-2.5 py-1 rounded-lg capitalize font-medium transition-colors ${
                genderFilter === g
                  ? 'bg-slate-800 text-emerald-400 font-semibold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Voices Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredVoices.map((voice) => {
          const isSelected = voice.id === selectedVoiceId;
          const isPlaying = playingVoiceId === voice.id;

          return (
            <div
              key={voice.id}
              className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
                isSelected
                  ? 'bg-slate-900 border-emerald-500/80 shadow-lg shadow-emerald-500/10'
                  : 'bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/60 flex items-center justify-center text-lg font-bold text-emerald-400 shrink-0">
                      {voice.name[0]}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-bold text-slate-100 text-base">{voice.name}</h4>
                        {voice.isCloned && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-500/20 text-teal-300 border border-teal-500/30">
                            Clone
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 font-medium">
                        {voice.accent} • <span className="capitalize">{voice.gender}</span>
                      </p>
                    </div>
                  </div>

                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-800/80 text-slate-400 border border-slate-700/40">
                    {voice.languageCode}
                  </span>
                </div>

                <p className="text-xs text-slate-300/90 mt-3 leading-relaxed">
                  {voice.description}
                </p>

                {/* Styles badges */}
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {voice.styles.map((style, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-800/60 text-slate-400 border border-slate-700/40"
                    >
                      {style}
                    </span>
                  ))}
                </div>
              </div>

              {/* Actions Footer */}
              <div className="pt-4 mt-4 border-t border-slate-800/60 flex items-center justify-between gap-2">
                <button
                  onClick={() => handlePreview(voice)}
                  disabled={audioLoading && playingVoiceId === voice.id}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                    isPlaying
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                      : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{audioLoading && playingVoiceId === voice.id ? 'Loading...' : 'Preview Voice'}</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    onSelectVoice(voice.id);
                    onNavigateToStudio();
                  }}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    isSelected
                      ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-200'
                  }`}
                >
                  {isSelected ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Selected</span>
                    </>
                  ) : (
                    <>
                      <span>Use in Studio</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredVoices.length === 0 && (
        <div className="py-16 text-center bg-slate-900/40 rounded-2xl border border-slate-800">
          <Globe className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h4 className="text-base font-bold text-slate-300">No voices match your filters</h4>
          <p className="text-xs text-slate-500 mt-1">
            Try adjusting your search query, language category, or gender filter.
          </p>
        </div>
      )}
    </div>
  );
};
