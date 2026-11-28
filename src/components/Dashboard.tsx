import React from 'react';
import {
  Mic2,
  Sparkles,
  Layers,
  Globe,
  BookOpen,
  ArrowRight,
  Play,
  Clock,
  Coins,
  ShieldCheck,
  Zap,
  TrendingUp,
  Music2
} from 'lucide-react';
import { VoiceDefinition, GenerationJob, User } from '../types/index.js';
import { ActiveTab } from './Navigation.js';

interface DashboardProps {
  currentUser: User | null;
  voices: VoiceDefinition[];
  recentJobs: GenerationJob[];
  setActiveTab: (tab: ActiveTab) => void;
  onSelectVoiceForStudio: (voiceId: string) => void;
  onPlayJob: (job: GenerationJob) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  currentUser,
  voices,
  recentJobs,
  setActiveTab,
  onSelectVoiceForStudio,
  onPlayJob
}) => {
  const completedJobs = recentJobs.filter((j) => j.status === 'completed');
  const totalWords = recentJobs.reduce((acc, j) => acc + (j.wordCount || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero Welcome Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/60 border border-slate-800 p-6 sm:p-10 shadow-2xl">
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Studio Production Suite</span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
            Every Language. Every Story.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
              One Voice Studio.
            </span>
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed">
            Professional AI voice synthesis platform featuring Nigerian & African regional accents,
            global languages, authentic voice cloning, and guaranteed 2,000+ word long-form narration
            without screeching or blank screens.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => setActiveTab('studio')}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
            >
              <Mic2 className="w-4 h-4" />
              <span>Open TTS Studio</span>
            </button>

            <button
              onClick={() => setActiveTab('longform')}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 border border-slate-700 transition-colors"
            >
              <BookOpen className="w-4 h-4 text-emerald-400" />
              <span>Test 2,000+ Words</span>
            </button>

            <button
              onClick={() => setActiveTab('cloning')}
              className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 border border-slate-700 transition-colors"
            >
              <Layers className="w-4 h-4 text-teal-400" />
              <span>Voice Cloning</span>
            </button>
          </div>
        </div>

        {/* Ambient background decoration */}
        <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-emerald-500/10 to-transparent pointer-events-none hidden md:block" />
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Available Balance</span>
            <Coins className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-white">
            {currentUser?.isUnlimited ? '∞ Unlimited' : currentUser?.creditBalance.toLocaleString() || '0'}
          </div>
          <p className="text-[11px] text-slate-500">
            {currentUser?.isUnlimited ? 'Owner Bypass Active' : 'Generation credits'}
          </p>
        </div>

        <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Audio Files Mastered</span>
            <Music2 className="w-4 h-4 text-teal-400" />
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-white">
            {completedJobs.length}
          </div>
          <p className="text-[11px] text-slate-500">WAV master files ready</p>
        </div>

        <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Words Synthesized</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-white">
            {totalWords.toLocaleString()}
          </div>
          <p className="text-[11px] text-slate-500">Across all script jobs</p>
        </div>

        <div className="bg-slate-900/80 p-5 rounded-2xl border border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Available Voices</span>
            <Globe className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl sm:text-2xl font-mono font-extrabold text-white">
            {voices.length}
          </div>
          <p className="text-[11px] text-slate-500">African & International</p>
        </div>
      </div>

      {/* Featured African Voices Banner */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-emerald-400" />
            <span>Featured African & International Voices</span>
          </h3>
          <button
            onClick={() => setActiveTab('voices')}
            className="text-xs text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
          >
            <span>Explore All {voices.length} Voices</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {voices.slice(0, 4).map((v) => (
            <div
              key={v.id}
              className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-900 transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center">
                    {v.name[0]}
                  </div>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                    {v.languageCode}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-white mt-3">{v.name}</h4>
                <p className="text-xs text-slate-400">{v.accent} • {v.gender}</p>
                <p className="text-[11px] text-slate-400/80 mt-1 line-clamp-2">{v.description}</p>
              </div>

              <button
                onClick={() => {
                  onSelectVoiceForStudio(v.id);
                  setActiveTab('studio');
                }}
                className="mt-4 w-full py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-slate-300 text-xs font-semibold transition-colors"
              >
                Use in Studio
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Generations & Audio Player Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Music2 className="w-4 h-4 text-emerald-400" />
            <span>Recent Generations</span>
          </h3>
          <button
            onClick={() => setActiveTab('audio')}
            className="text-xs text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
          >
            <span>View All Audio Files</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentJobs.length === 0 ? (
          <div className="py-12 text-center bg-slate-900/40 rounded-2xl border border-slate-800 text-slate-500 text-xs space-y-2">
            <Mic2 className="w-8 h-8 mx-auto text-slate-700" />
            <p>No audio generated yet.</p>
            <button
              onClick={() => setActiveTab('studio')}
              className="text-emerald-400 hover:underline font-bold"
            >
              Start your first voiceover now →
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recentJobs.slice(0, 4).map((job) => (
              <div
                key={job.id}
                className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-white truncate">{job.title}</h4>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                    <span className="text-emerald-400 font-medium">{job.voiceName}</span>
                    <span>•</span>
                    <span>{job.wordCount} words</span>
                    <span>•</span>
                    <span>{job.audioDuration ? `${job.audioDuration.toFixed(1)}s` : 'Processing'}</span>
                  </div>
                </div>

                {job.audioUrl && (
                  <button
                    onClick={() => onPlayJob(job)}
                    className="w-9 h-9 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 hover:scale-105 active:scale-95 transition-all shadow-md shadow-emerald-500/20"
                    title="Play track"
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
