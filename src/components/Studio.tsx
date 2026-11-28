import React, { useState, useEffect, useRef } from 'react';
import {
  Mic2,
  Play,
  RotateCcw,
  Sparkles,
  Save,
  Trash2,
  Volume2,
  Gauge,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Clock,
  Coins,
  FileText,
  RefreshCw,
  Info,
  ChevronDown,
  Download,
  Pause
} from 'lucide-react';
import { VoiceDefinition, GenerationJob, User } from '../types/index.js';
import { api } from '../lib/api.js';

interface StudioProps {
  voices: VoiceDefinition[];
  selectedVoiceId: string;
  setSelectedVoiceId: (id: string) => void;
  currentUser: User | null;
  onJobComplete: (job: GenerationJob) => void;
  onRefreshUser: () => void;
  initialScript?: string;
  initialTitle?: string;
  openVoiceSelectorSignal?: number;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const SAMPLE_SCRIPTS = [
  {
    name: 'Nigerian Marketplace Narrative',
    voice: 'ng_amina',
    title: 'Echoes of Balogun Market',
    script:
      'The morning sun breaks over Lagos Island with relentless energy. In Balogun Market, the vibrant swirl of Ankara fabrics and the rich aroma of roasted plantain announce the beginning of another bustling day. "Oya customer, come see fine material!" calls Mama Nkechi with a warm smile that has welcomed traders for three decades. Here, every trade tells a story, and every voice carries the undeniable rhythm of ambition.'
  },
  {
    name: 'Nigerian Pidgin Street Explainer',
    voice: 'ng_osita',
    title: 'How Tech Dey Change Hustle',
    script:
      'No be small thing dey happen for street right now. From Computer Village to Aba, young boys and girls dey code mobile apps wey dey solve real problems. Small business owners no dey wait for cash again; everything na fast transfer on top smartphone. If you think say tech na only for abroad, you dey sleep on a bicycle. The hustle don level up!'
  },
  {
    name: 'BBC Global Documentary',
    voice: 'gb_charlotte',
    title: 'The Great Rift Expedition',
    script:
      'Stretching across thousands of miles from the Red Sea to Mozambique, the East African Rift is one of our planet’s most dramatic geological spectacles. Here, ancient tectonic forces continue to sculpt towering volcanic peaks and fertile volcanic valleys, cradle to some of the richest ecosystems known to modern science.'
  },
  {
    name: 'Silicon Valley AI Explainer',
    voice: 'us_marcus',
    title: 'The Evolution of Neural Synthesis',
    script:
      'Artificial intelligence has crossed the threshold from mechanical recitation to authentic emotional resonance. By analyzing thousands of hours of natural human speech, modern acoustic synthesizers capture subtle pitch glides, micro-breaths, and cultural cadences with unmatched cinematic fidelity.'
  }
];

export const Studio: React.FC<StudioProps> = ({
  voices,
  selectedVoiceId,
  setSelectedVoiceId,
  currentUser,
  onJobComplete,
  onRefreshUser,
  initialScript = '',
  initialTitle = '',
  openVoiceSelectorSignal = 0
}) => {
  const [title, setTitle] = useState(initialTitle || 'My Voiceover Project');
  const [script, setScript] = useState(
    initialScript ||
      'Welcome to Global Voice Studio. Every Language. Every Story. One Voice Studio. From Lagos to London, New York to Nairobi, transform any narrative into studio-mastered audio.'
  );
  const [speed, setSpeed] = useState<number>(1.0);
  const [pitch, setPitch] = useState<number>(1.0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentJob, setCurrentJob] = useState<GenerationJob | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [voiceDropdownOpen, setVoiceDropdownOpen] = useState(false);
  const [voiceFilter, setVoiceFilter] = useState<'all' | 'cloned' | 'american' | 'british' | 'male' | 'female'>('all');
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewPollRef = useRef<any>(null);
  const voiceSelectorContainerRef = useRef<HTMLDivElement | null>(null);
  const pollIntervalRef = useRef<any>(null);

  const selectedVoice = voices.find((v) => v.id === selectedVoiceId) || voices[0];

  // Auto-open the voice selection section when navigated via "Use in Studio"
  useEffect(() => {
    if (openVoiceSelectorSignal > 0) {
      setVoiceDropdownOpen(true);
      if (selectedVoice?.isCloned) {
        setVoiceFilter('all');
      }
      setTimeout(() => {
        voiceSelectorContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    }
  }, [openVoiceSelectorSignal]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (voiceSelectorContainerRef.current && !voiceSelectorContainerRef.current.contains(e.target as Node)) {
        setVoiceDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Clean up preview polling on unmount
  useEffect(() => {
    return () => {
      if (previewPollRef.current) clearInterval(previewPollRef.current);
    };
  }, []);

  const handlePreviewVoice = async (voice: VoiceDefinition, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    if (previewPollRef.current) {
      clearInterval(previewPollRef.current);
      previewPollRef.current = null;
    }

    if (previewingVoiceId === voice.id) {
      previewAudioRef.current?.pause();
      setPreviewingVoiceId(null);
      setPreviewLoadingId(null);
      return;
    }

    // Play replicated or uploaded/recorded sample URL directly if available (cloned voices)
    const directPreviewUrl = voice.replicatedPreviewUrl || voice.sampleAudioUrl;
    if (directPreviewUrl && previewAudioRef.current) {
      try {
        setPreviewLoadingId(null);
        setPreviewingVoiceId(voice.id);
        previewAudioRef.current.src = directPreviewUrl;
        await previewAudioRef.current.play();
        return;
      } catch (err) {
        console.warn('Direct sample playback warning:', err);
      }
    }

    // Otherwise synthesize a concise sample preview
    setPreviewLoadingId(voice.id);
    setPreviewingVoiceId(voice.id);
    try {
      const previewText = `Hello! I am ${voice.name}. This is a preview of my ${voice.accent} voice on Global Voice Studio.`;
      const res = await api.createJob({
        title: `Preview - ${voice.name}`,
        script: previewText,
        voiceId: voice.id,
        speed: 1.0,
        pitch: 1.0
      });

      previewPollRef.current = setInterval(async () => {
        try {
          const j = await api.getJob(res.job.id);
          if (j.job.status === 'completed' && j.job.audioUrl) {
            clearInterval(previewPollRef.current);
            previewPollRef.current = null;
            setPreviewLoadingId(null);
            if (previewAudioRef.current) {
              previewAudioRef.current.src = j.job.audioUrl;
              previewAudioRef.current.play().catch(console.warn);
            }
          } else if (j.job.status === 'failed') {
            clearInterval(previewPollRef.current);
            previewPollRef.current = null;
            setPreviewLoadingId(null);
            setPreviewingVoiceId(null);
            setErrorMessage(j.job.error || 'Voice preview failed');
          }
        } catch {
          clearInterval(previewPollRef.current);
          previewPollRef.current = null;
          setPreviewLoadingId(null);
          setPreviewingVoiceId(null);
        }
      }, 700);
    } catch (err: any) {
      setPreviewLoadingId(null);
      setPreviewingVoiceId(null);
      setErrorMessage(err.message || 'Voice preview failed');
    }
  };

  const clonedVoices = voices.filter((v) => v.isCloned);
  const filterVoiceMatch = (v: VoiceDefinition) => {
    if (voiceFilter === 'cloned') return Boolean(v.isCloned);
    if (voiceFilter === 'american') return !v.isCloned && (v.languageCode === 'en-US' || v.accent.toLowerCase().includes('american'));
    if (voiceFilter === 'british') return !v.isCloned && (v.languageCode === 'en-GB' || v.accent.toLowerCase().includes('british'));
    if (voiceFilter === 'male') return v.gender === 'male';
    if (voiceFilter === 'female') return v.gender === 'female';
    return true;
  };
  const filteredSystemVoices = voices.filter((v) => !v.isCloned && filterVoiceMatch(v));
  const filteredClonedVoices = clonedVoices.filter(filterVoiceMatch);

  // Word & character counts
  const wordCount = script.trim() ? script.trim().split(/\s+/).filter(Boolean).length : 0;
  const charCount = script.length;
  // Estimated duration: ~145 words per minute adjusted for speed
  const estimatedSeconds = wordCount > 0 ? Math.round((wordCount / (145 * speed)) * 60) : 0;
  const estimatedCredits = Math.max(10, Math.ceil(charCount / 100) * 10);

  // Poll active job status
  useEffect(() => {
    if (currentJob && (currentJob.status === 'processing' || currentJob.status === 'pending')) {
      pollIntervalRef.current = setInterval(async () => {
        try {
          const res = await api.getJob(currentJob.id);
          setCurrentJob(res.job);
          if (res.job.status === 'completed') {
            clearInterval(pollIntervalRef.current);
            setIsGenerating(false);
            onJobComplete(res.job);
            onRefreshUser();
          } else if (res.job.status === 'failed') {
            clearInterval(pollIntervalRef.current);
            setIsGenerating(false);
            setErrorMessage(res.job.error || 'Generation encountered an error');
            onRefreshUser();
          }
        } catch (e) {
          console.warn('Poll error:', e);
        }
      }, 1000);
    }

    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, [currentJob?.id, currentJob?.status]);

  const handleGenerate = async () => {
    if (!script.trim()) {
      setErrorMessage('Please enter or paste your script first.');
      return;
    }

    setErrorMessage(null);
    setIsGenerating(true);

    try {
      const res = await api.createJob({
        title: title.trim() || 'Voiceover Generation',
        script: script.trim(),
        voiceId: selectedVoice?.id || 'ng_amina',
        speed,
        pitch
      });

      setCurrentJob(res.job);
      onRefreshUser();
    } catch (e: any) {
      setIsGenerating(false);
      setErrorMessage(e.message || 'Failed to start generation job');
    }
  };

  const handleRetryJob = async () => {
    if (!currentJob) return;
    setErrorMessage(null);
    setIsGenerating(true);
    try {
      const res = await api.retryJob(currentJob.id);
      setCurrentJob(res.job);
    } catch (e: any) {
      setIsGenerating(false);
      setErrorMessage(e.message || 'Retry failed');
    }
  };

  const handleSaveProject = async () => {
    try {
      await api.createProject({
        title: title.trim() || 'Untitled Project',
        script,
        voiceId: selectedVoice?.id || 'ng_amina',
        speed,
        pitch
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e: any) {
      setErrorMessage(e.message || 'Failed to save project');
    }
  };

  const handleLoadSample = (sample: typeof SAMPLE_SCRIPTS[0]) => {
    setTitle(sample.title);
    setScript(sample.script);
    setSelectedVoiceId(sample.voice);
    setErrorMessage(null);
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}m ${s < 10 ? '0' : ''}${s}s`;
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Hidden audio element for previewing voices */}
      <audio
        ref={previewAudioRef}
        onEnded={() => {
          setPreviewingVoiceId(null);
          setPreviewLoadingId(null);
        }}
        onError={() => {
          setPreviewingVoiceId(null);
          setPreviewLoadingId(null);
        }}
      />

      {/* Top Studio Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <Mic2 className="w-5 h-5" />
          </div>
          <div>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="text-base sm:text-lg font-bold bg-transparent border-b border-transparent hover:border-slate-700 focus:border-emerald-500 text-white outline-none transition-colors"
              placeholder="Give your project a name..."
            />
            <p className="text-xs text-slate-400 flex items-center gap-2">
              <span>Text-to-Speech Studio</span>
              <span>•</span>
              <span className="text-emerald-400">
                {selectedVoice?.name} ({selectedVoice?.language})
              </span>
            </p>
          </div>
        </div>

        {/* Quick Sample Scripts */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs text-slate-400 flex items-center gap-1 shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
            <span>Load Sample:</span>
          </span>
          {SAMPLE_SCRIPTS.map((sample, idx) => (
            <button
              key={idx}
              onClick={() => handleLoadSample(sample)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs shrink-0 border border-slate-700/60 transition-colors"
            >
              {sample.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Editor & Generation Timeline */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xl flex flex-col min-h-[480px]">
            {/* Editor Toolbar */}
            <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950/60 border-b border-slate-800 text-xs text-slate-400">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1 font-mono text-slate-300">
                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                  <strong>{wordCount}</strong> words
                </span>
                <span className="font-mono text-slate-400">{charCount} characters</span>
                <span className="hidden sm:flex items-center gap-1 text-emerald-400 font-mono">
                  <Clock className="w-3.5 h-3.5" />
                  ~{formatDuration(estimatedSeconds)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleSaveProject}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Save script draft"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{saveSuccess ? 'Saved!' : 'Save Draft'}</span>
                </button>
                <button
                  onClick={() => {
                    if (window.confirm('Clear current script text?')) {
                      setScript('');
                    }
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
                  title="Clear text"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Script Text Area */}
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder="Type or paste your narrative, commercial script, audiobook chapter, or dialog here... (Supports 2,000+ words with intelligent sentence chunking)"
              className="flex-1 w-full p-4 sm:p-6 bg-transparent text-slate-100 placeholder-slate-500 text-base leading-relaxed resize-none outline-none font-sans"
              rows={16}
            />

            {/* Bottom Generation Action Bar */}
            <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {/* Cost & Balance */}
              <div className="flex items-center gap-2 text-xs">
                <Coins className="w-4 h-4 text-emerald-400" />
                {currentUser?.isUnlimited ? (
                  <span className="text-emerald-400 font-bold">Owner Unlimited Credits</span>
                ) : (
                  <span>
                    Cost: <strong className="text-white font-mono">{estimatedCredits}</strong> credits
                    <span className="text-slate-500 ml-1">
                      (Balance: {currentUser?.creditBalance.toLocaleString() || 0})
                    </span>
                  </span>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating || !script.trim()}
                  className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                    isGenerating || !script.trim()
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25 active:scale-95'
                  }`}
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Generating Audio...</span>
                    </>
                  ) : (
                    <>
                      <Mic2 className="w-4 h-4" />
                      <span>Generate Voiceover</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Active Job Progress & Failure Recovery Timeline */}
          {currentJob && (
            <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className={`w-2.5 h-2.5 rounded-full ${
                      currentJob.status === 'completed'
                        ? 'bg-emerald-400 shadow-lg shadow-emerald-400/50'
                        : currentJob.status === 'failed'
                        ? 'bg-red-400'
                        : 'bg-amber-400 animate-pulse'
                    }`}
                  />
                  <h4 className="text-sm font-semibold text-slate-100">
                    {currentJob.status === 'completed'
                      ? 'Generation Complete & Master Audio Ready'
                      : currentJob.status === 'failed'
                      ? 'Generation Incomplete'
                      : `Processing Chunks (${currentJob.completedChunks} of ${currentJob.totalChunks})`}
                  </h4>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-400">
                  {currentJob.progress}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    currentJob.status === 'failed' ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${currentJob.progress}%` }}
                />
              </div>

              {/* Chunk pills representation */}
              {currentJob.chunks && currentJob.chunks.length > 0 && (
                <div className="pt-2">
                  <div className="text-[11px] text-slate-400 mb-1.5 font-medium">
                    Segment Breakdown ({currentJob.chunks.length} Chunks):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {currentJob.chunks.map((chk, idx) => (
                      <div
                        key={chk.id}
                        className={`px-2 py-1 rounded text-[11px] font-mono flex items-center gap-1 border ${
                          chk.status === 'completed'
                            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                            : chk.status === 'processing'
                            ? 'bg-amber-950/40 border-amber-500/40 text-amber-300 animate-pulse'
                            : chk.status === 'failed'
                            ? 'bg-red-950/40 border-red-500/40 text-red-300'
                            : 'bg-slate-800/40 border-slate-700/40 text-slate-400'
                        }`}
                        title={chk.text}
                      >
                        {chk.status === 'completed' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                        {chk.status === 'failed' && <AlertCircle className="w-3 h-3 text-red-400" />}
                        <span>#{idx + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Completed Master Audio Download Bar */}
              {currentJob.status === 'completed' && currentJob.audioUrl && (
                <div className="mt-3 p-3.5 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="text-emerald-300">
                    <p className="font-bold flex items-center gap-1.5 text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Master Audio Ready ({currentJob.wordCount} words)</span>
                    </p>
                    <p className="text-[11px] text-emerald-400/80 mt-0.5">
                      Broadcast 192kbps MP3 (~85% lighter) or studio uncompressed 24kHz WAV.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={api.getAudioDownloadUrl(currentJob, 'mp3', 192)}
                      download
                      title="Download broadcast-ready 192kbps MP3"
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download MP3</span>
                      {currentJob.fileSizes?.mp3Bytes && (
                        <span className="text-[10px] font-normal opacity-85">
                          ({formatBytes(currentJob.fileSizes.mp3Bytes)})
                        </span>
                      )}
                    </a>

                    <a
                      href={api.getAudioDownloadUrl(currentJob, 'wav')}
                      download
                      title="Download uncompressed 24kHz 16-bit WAV"
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-medium flex items-center gap-1.5 border border-slate-700/60 transition-colors"
                    >
                      <Download className="w-3 h-3 text-slate-400" />
                      <span>WAV</span>
                      {currentJob.fileSizes?.wavBytes && (
                        <span className="text-[10px] text-slate-400">
                          ({formatBytes(currentJob.fileSizes.wavBytes)})
                        </span>
                      )}
                    </a>
                  </div>
                </div>
              )}

              {/* Failure Recovery / Retry Option */}
              {currentJob.status === 'failed' && (
                <div className="p-3 bg-red-950/30 border border-red-800/50 rounded-xl flex items-center justify-between gap-3 text-xs">
                  <div className="text-red-300">
                    <p className="font-semibold">{currentJob.error || 'One or more chunks failed'}</p>
                    <p className="text-[11px] text-red-400/80">
                      Completed chunks remain saved on disk. Click retry to resume only failed segments.
                    </p>
                  </div>
                  <button
                    onClick={handleRetryJob}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold shrink-0 flex items-center gap-1 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Failed</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="p-4 rounded-xl bg-red-950/40 border border-red-800/60 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Right Col: Voice Selection & Acoustical Controls */}
        <div className="space-y-4">
          {/* Voice Selector Card */}
          <div ref={voiceSelectorContainerRef} className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Mic2 className="w-4 h-4 text-emerald-400" />
                <span>Selected Voice</span>
              </h3>
              <div className="flex items-center gap-1.5">
                {selectedVoice?.isCloned && (
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                    My Clone
                  </span>
                )}
                <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                  {selectedVoice?.gender}
                </span>
              </div>
            </div>

            {/* Voice Dropdown / Card */}
            <div className="relative">
              <div
                onClick={() => setVoiceDropdownOpen(!voiceDropdownOpen)}
                className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-emerald-500/60 cursor-pointer transition-colors flex items-center justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 font-bold flex items-center justify-center shrink-0">
                    {selectedVoice?.name?.[0]}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{selectedVoice?.name}</h4>
                    <p className="text-xs text-slate-400 truncate">
                      {selectedVoice?.accent} • {selectedVoice?.language}
                    </p>
                  </div>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${voiceDropdownOpen ? 'rotate-180' : ''}`} />
              </div>

              {/* Voice List Dropdown */}
              {voiceDropdownOpen && (
                <div className="absolute left-0 right-0 mt-2 max-h-96 overflow-y-auto rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-2.5 z-50 space-y-2 text-xs">
                  {/* Quick Filters */}
                  <div className="flex flex-wrap gap-1 pb-2 border-b border-slate-800">
                    {[
                      { id: 'all', label: `All (${voices.length})` },
                      { id: 'cloned', label: `My Cloned Voices (${clonedVoices.length})` },
                      { id: 'american', label: 'American' },
                      { id: 'british', label: 'British' },
                      { id: 'male', label: 'Male' },
                      { id: 'female', label: 'Female' }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVoiceFilter(f.id as any)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-colors ${
                          voiceFilter === f.id
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {/* My Cloned Voices Section */}
                  {(filteredClonedVoices.length > 0 || voiceFilter === 'cloned') && (
                    <div className="space-y-1">
                      <div className="px-2 py-1 text-[10px] uppercase font-bold text-teal-400 tracking-wider flex items-center justify-between">
                        <span>My Cloned Voices</span>
                        <span className="font-mono">{filteredClonedVoices.length}</span>
                      </div>
                      {filteredClonedVoices.length === 0 ? (
                        <p className="px-2 py-2 text-[11px] text-slate-500">
                          No cloned voices match this filter yet.
                        </p>
                      ) : (
                        filteredClonedVoices.map((v) => (
                          <div
                            key={v.id}
                            onClick={() => {
                              setSelectedVoiceId(v.id);
                              setVoiceDropdownOpen(false);
                            }}
                            className={`p-2 rounded-lg cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                              v.id === selectedVoice?.id
                                ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                                : 'hover:bg-slate-800 text-slate-200'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate">{v.name}</span>
                                <span className="px-1.5 py-0.2 rounded text-[9px] bg-teal-500/20 text-teal-300 font-normal shrink-0">
                                  My Clone
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 truncate">
                                {v.accent} • {v.gender} • {v.provider === 'gemini_tts' ? 'Google Gemini' : v.provider}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => handlePreviewVoice(v, e)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 shrink-0"
                              title="Preview cloned voice sample"
                            >
                              {previewingVoiceId === v.id ? (
                                <Pause className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  )}

                  {/* Standard Voices Section */}
                  {voiceFilter !== 'cloned' && (
                    <div className="space-y-1">
                      <div className="px-2 py-1 text-[10px] uppercase font-bold text-slate-500 tracking-wider">
                        Studio Voice Library ({filteredSystemVoices.length})
                      </div>
                      {filteredSystemVoices.map((v) => (
                        <div
                          key={v.id}
                          onClick={() => {
                            setSelectedVoiceId(v.id);
                            setVoiceDropdownOpen(false);
                          }}
                          className={`p-2 rounded-lg cursor-pointer flex items-center justify-between gap-2 transition-colors ${
                            v.id === selectedVoice?.id
                              ? 'bg-emerald-500/20 text-emerald-300 font-semibold border border-emerald-500/40'
                              : 'hover:bg-slate-800 text-slate-200'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate">{v.name}</span>
                            </div>
                            <p className="text-[10px] text-slate-400 truncate">
                              {v.accent} • <span className="capitalize">{v.gender}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-500 font-mono">{v.languageCode}</span>
                            <button
                              type="button"
                              onClick={(e) => handlePreviewVoice(v, e)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                              title={`Preview ${v.name}`}
                            >
                              {previewLoadingId === v.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin text-emerald-400" />
                              ) : previewingVoiceId === v.id ? (
                                <Pause className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Selected Voice Preview & Details */}
            {selectedVoice && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handlePreviewVoice(selectedVoice)}
                  disabled={previewLoadingId === selectedVoice.id}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    previewingVoiceId === selectedVoice.id
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  }`}
                >
                  {previewLoadingId === selectedVoice.id ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                      <span>Loading Preview...</span>
                    </>
                  ) : previewingVoiceId === selectedVoice.id ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Preview</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span>{selectedVoice.replicatedPreviewUrl || selectedVoice.sampleAudioUrl ? 'Play Sample Preview' : 'Preview Voice'}</span>
                    </>
                  )}
                </button>
                <span className="text-[10px] font-mono text-slate-500">{selectedVoice.languageCode}</span>
              </div>
            )}

            {/* Voice Description & Style Badges */}
            <p className="text-xs text-slate-400 leading-relaxed">{selectedVoice?.description}</p>
            <div className="flex flex-wrap gap-1.5">
              {selectedVoice?.styles.map((style, idx) => (
                <span
                  key={idx}
                  className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700/60"
                >
                  {style}
                </span>
              ))}
            </div>
          </div>

          {/* Speech Cadence & Acoustical Controls */}
          <div className="bg-slate-900 p-5 rounded-2xl border border-slate-800 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-400" />
              <span>Acoustic & Delivery Controls</span>
            </h3>

            {/* Speed slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 flex items-center gap-1">
                  <Gauge className="w-3.5 h-3.5 text-slate-400" />
                  <span>Speaking Rate</span>
                </span>
                <span className="font-mono text-emerald-400 font-bold">{speed.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.5}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeed(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>0.7x (Deliberate)</span>
                <span>1.0x (Standard)</span>
                <span>1.5x (Fast)</span>
              </div>
            </div>

            {/* Pitch slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300">Voice Pitch</span>
                <span className="font-mono text-emerald-400 font-bold">
                  {pitch === 1.0 ? 'Default' : pitch > 1.0 ? `+${Math.round((pitch - 1) * 100)}%` : `-${Math.round((1 - pitch) * 100)}%`}
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.02}
                value={pitch}
                onChange={(e) => setPitch(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Deeper</span>
                <span>Neutral</span>
                <span>Higher</span>
              </div>
            </div>

            {/* Reset controls */}
            <button
              onClick={() => {
                setSpeed(1.0);
                setPitch(1.0);
              }}
              className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 text-xs font-medium transition-colors flex items-center justify-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Delivery to Default</span>
            </button>
          </div>

          {/* Pronunciation & Quality Info Card */}
          <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 text-xs text-slate-400 space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-slate-300">
              <Info className="w-4 h-4 text-emerald-400" />
              <span>Pristine Audio Architecture</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Global Voice Studio synthesizes 24kHz 16-bit lossless PCM audio with automated sample-rate
              normalization and anti-screech boundary crossfades.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
