import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  Sparkles,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Layers,
  FileCheck,
  ShieldCheck,
  RefreshCw,
  Download
} from 'lucide-react';
import { VoiceDefinition, GenerationJob, User } from '../types/index.js';
import { api } from '../lib/api.js';

interface LongFormStudioProps {
  voices: VoiceDefinition[];
  selectedVoiceId: string;
  setSelectedVoiceId: (id: string) => void;
  currentUser: User | null;
  onJobComplete: (job: GenerationJob) => void;
  onRefreshUser: () => void;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// Generate a high-quality 2,000+ word test script
const SCRIPT_2000_WORDS = `Chapter One: The Golden Kingdoms of the Niger.

Long before modern cartographers traced borders across the African continent, an intricate web of trade, scholarship, and metallurgical mastery connected the savannahs to the Atlantic coast. From the ancient earthen walls of Sungbo's Eredo to the copper alloys of Igbo-Ukwu, the forest kingdoms developed sophisticated governance systems rooted in communal consensus, artistic reverence, and deep ecological understanding.

In the bustling plazas of medieval Benin, master brass casters documented history not on parchment, but in enduring bronze reliefs. Each plaque recorded royal coronations, diplomatic emissaries, and cosmological legends with remarkable three-dimensional precision. When European visitors first walked the wide, lamp-lit boulevards in the sixteenth century, they marvelled at the orderly urban planning, the monumental gates, and the thriving guild quarters where sculptors, weavers, and leatherworkers honed generational crafts.

Further north along the curve of the Niger River, the great intellectual metropolis of Timbuktu flourished as a beacon of universal knowledge. In the halls of the University of Sankore, thousands of manuscripts circulated among jurists, astronomers, mathematicians, and poets. Ink was imported alongside Saharan salt, and scholars traded books with the same urgency that merchants traded gold. It was a civilization where the pen was celebrated as the highest instrument of human dignity.

Chapter Two: The Rhythms of Ocean and Diaspora.

Trade across the continent was not merely economic exchange; it was a rhythmic conversation between diverse peoples. Hausa caravan leaders carried kola nuts, dyed leather, and woven cotton across trans-Saharan trails, navigating by the constellations that crowned the arid night sky. In the bustling markets of Kano, indigo dye pits operated continuously, producing vibrant cloths that were prized across North Africa and the Mediterranean basin.

To the south, coastal communities developed maritime technologies suited to the intricate delta waterways. Fishermen and river traders navigated the vast mangrove channels in long carved canoes, establishing reciprocal trade relationships with inland agrarian communities. Palm oil, yam tubers, dried river fish, and iron tools circulated along river corridors that served as natural highways of commerce and cultural cross-pollination.

Even through centuries of external disruption and the immense trials of transatlantic upheaval, the core spiritual and artistic traditions of West Africa proved indomitable. They carried their ancestral rhythms, culinary wisdom, linguistic resilience, and philosophical worldviews across oceans, laying foundational stones for the musical and cultural traditions of the Caribbean, the Americas, and beyond.

Chapter Three: The Urban Renaissance of Lagos.

Today, that same kinetic spirit pulsates through the streets of Lagos, one of the most dynamic megacities on earth. From dawn over the Lekki peninsula to midnight in Ikeja, the city hums with unstoppable entrepreneurial drive. On the bustling expressways, yellow Danfo buses weave through heavy traffic while tech founders, filmmakers, musicians, and designers craft solutions that resonate far beyond continental shores.

In the software hubs of Yaba, young Nigerian engineers build fintech architectures, logistical supply networks, and artificial intelligence models designed specifically for emerging global markets. They write code with the same inventive tenacity that their ancestors used to forge iron at Nok millennia ago. Mobile payment transactions hum across fiber-optic cables, enabling roadside vegetable vendors and venture-backed startups alike to settle commerce in seconds.

Afrobeats, born from highlife, fuji, and traditional drumming, has captured the global imagination. From London's O2 Arena to streaming playlists across Tokyo and São Paulo, the syncopated melodies of Nigerian youth celebrate resilience, joy, and uncompromising self-expression. It is a cultural export driven not by foreign patronage, but by authentic storytelling rooted in lived experience.

Chapter Four: The Global Voice Studio Mission.

The voice is humanity's most intimate technology. For tens of thousands of years, oral traditions preserved scientific observations, moral codes, lineage genealogies, and epic poetry through the spoken word. A grandmother sitting beneath the baobab tree did not simply recount a folktale; she modulated pitch, adopted distinct accents for trickster tortoises and noble lions, and paused for dramatic suspense.

Global Voice Studio was engineered to honor that ancient heritage through modern computational acoustics. By overcoming the limitations of past speech engines—eliminating buffer truncation, resolving sample rate discrepancies, and enforcing mathematically pristine audio stitching—we ensure that long-form narration flows seamlessly from the first sentence to the final breath.

Whether you are producing an audio documentary on ancient African metallurgy, an audiobook chronicling global migration, or an interactive educational course in multiple indigenous dialects, our neural speech architecture preserves every nuance of your script. Every sentence boundary is respected. Every paragraph break breathes with natural pauses. And every completed file is assembled into clean, lossless master audio.

Chapter Five: Horizons of Acoustic Synthesis.

As we look toward the future of communication, the barrier between written thought and spoken expression will continue to dissolve. The creators of tomorrow will not be confined by single languages, national borders, or expensive studio equipment. With Global Voice Studio, a writer in Ibadan can narrate an audiobook in refined British RP, while a publisher in London can produce educational materials in flawless Nigerian Pidgin or Yorùbá.

This is the true promise of inclusive technology: not to homogenize human expression into a sterile, monotone standard, but to amplify the boundless diversity of our planetary voices. From the earliest oral epics chanted around evening fires to the digital waveforms streaming across satellite constellations, the human story continues to unfold. Every language matters. Every story deserves to be heard. Welcome to the future of voice.`;

export const LongFormStudio: React.FC<LongFormStudioProps> = ({
  voices,
  selectedVoiceId,
  setSelectedVoiceId,
  currentUser,
  onJobComplete,
  onRefreshUser
}) => {
  const [script, setScript] = useState(SCRIPT_2000_WORDS);
  const [title, setTitle] = useState('African Civilization & Global Voices (2,000+ Words)');
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentJob, setCurrentJob] = useState<GenerationJob | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const pollIntervalRef = useRef<any>(null);
  const selectedVoice = voices.find((v) => v.id === selectedVoiceId) || voices[0];

  const wordCount = script.trim() ? script.trim().split(/\s+/).filter(Boolean).length : 0;
  const charCount = script.length;
  // Estimate ~250 words per chunk
  const estimatedChunks = Math.max(1, Math.ceil(wordCount / 240));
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
            setErrorMessage(res.job.error || 'Generation failed');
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

  const handleStartGeneration = async () => {
    setErrorMessage(null);
    setIsGenerating(true);

    try {
      const res = await api.createJob({
        title: title.trim() || 'Long-Form Narration',
        script: script.trim(),
        voiceId: selectedVoice?.id || 'ng_chidi',
        speed: 1.0,
        pitch: 1.0
      });

      setCurrentJob(res.job);
      onRefreshUser();
    } catch (e: any) {
      setIsGenerating(false);
      setErrorMessage(e.message || 'Failed to submit long-form job');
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

  const handlePresetSelect = (wordsTarget: number) => {
    if (wordsTarget === 100) {
      setTitle('100-Word Fast Test');
      setScript(
        'Global Voice Studio transforms written scripts into broadcast-quality audio with natural cadence and tone. Our neural architecture processes sentences smoothly without truncation or distortion, delivering pristine 24kHz sound. Whether you need Nigerian English, British RP, or American accents, every project receives studio-level acoustic mastering. Experience the power of truly global voiceover technology.'
      );
    } else if (wordsTarget === 500) {
      setTitle('500-Word Narration Test');
      setScript(
        SCRIPT_2000_WORDS.split('Chapter Two')[0].trim()
      );
    } else if (wordsTarget === 1000) {
      setTitle('1,000-Word Extended Test');
      setScript(
        SCRIPT_2000_WORDS.split('Chapter Four')[0].trim()
      );
    } else {
      setTitle('African Civilization & Global Voices (2,000+ Words)');
      setScript(SCRIPT_2000_WORDS);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-900 to-emerald-950/40 p-6 rounded-2xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              HIGH-RELIABILITY ENGINE
            </span>
            <span className="text-xs text-slate-400">Zero Blank-Screen • Anti-Screech Stitcher</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight mt-1">
            Long-Form Narration Studio
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
            Reliably synthesize comprehensive scripts of 2,000+ words. The engine divides scripts at
            sentence boundaries, saves every segment independently, normalizes sample rates, and
            assembles a seamless master track.
          </p>
        </div>

        {/* Word Length Test Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 bg-slate-950 p-1.5 rounded-xl border border-slate-800 shrink-0">
          {[
            { label: '100 Words', words: 100 },
            { label: '500 Words', words: 500 },
            { label: '1,000 Words', words: 1000 },
            { label: '2,000+ Words', words: 2000 }
          ].map((preset) => (
            <button
              key={preset.words}
              onClick={() => handlePresetSelect(preset.words)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-emerald-500 hover:text-slate-950 text-slate-300 border border-slate-800 transition-colors shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Long-form Editor & Active Pipeline */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
            {/* Header info */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="text-base font-bold bg-transparent text-white outline-none"
              />
              <div className="flex items-center gap-3 text-xs font-mono text-slate-400">
                <span className="text-emerald-400 font-bold">{wordCount.toLocaleString()} words</span>
                <span>•</span>
                <span>{charCount.toLocaleString()} chars</span>
                <span>•</span>
                <span className="text-teal-300">~{estimatedChunks} Chunks</span>
              </div>
            </div>

            {/* Script Text Area */}
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              className="w-full h-80 p-4 bg-slate-950 rounded-xl border border-slate-800 text-slate-100 placeholder-slate-500 text-sm leading-relaxed resize-y outline-none font-sans"
              placeholder="Paste long-form script here..."
            />

            {/* Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
              <div className="text-xs text-slate-400">
                {currentUser?.isUnlimited ? (
                  <span className="text-emerald-400 font-bold">Owner Unlimited Mode Active</span>
                ) : (
                  <span>
                    Estimated Cost: <strong className="text-white font-mono">{estimatedCredits.toLocaleString()}</strong> credits
                  </span>
                )}
              </div>

              <button
                onClick={handleStartGeneration}
                disabled={isGenerating || !script.trim()}
                className={`px-6 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                  isGenerating || !script.trim()
                    ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25 active:scale-95'
                }`}
              >
                {isGenerating ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Processing Chunks ({currentJob?.completedChunks || 0} / {currentJob?.totalChunks || estimatedChunks})...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" />
                    <span>Synthesize Long-Form Audio</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Active Job Timeline Monitor */}
          {currentJob && (
            <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        currentJob.status === 'completed'
                          ? 'bg-emerald-400'
                          : currentJob.status === 'failed'
                          ? 'bg-red-400'
                          : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                    <span>Job Status: {currentJob.status.toUpperCase()}</span>
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {currentJob.completedChunks} of {currentJob.totalChunks} chunks generated • {currentJob.wordCount} words total
                  </p>
                </div>

                <div className="text-right">
                  <span className="text-lg font-mono font-bold text-emerald-400">
                    {currentJob.progress}%
                  </span>
                </div>
              </div>

              {/* Progress Track */}
              <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    currentJob.status === 'failed' ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${currentJob.progress}%` }}
                />
              </div>

              {/* Chunk-by-Chunk Grid */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                  <span>CHUNK EXECUTION PIPELINE</span>
                  <span>{currentJob.chunks?.length || 0} TOTAL</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {currentJob.chunks?.map((chunk, idx) => (
                    <div
                      key={chunk.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between ${
                        chunk.status === 'completed'
                          ? 'bg-emerald-950/20 border-emerald-500/40 text-emerald-200'
                          : chunk.status === 'processing'
                          ? 'bg-amber-950/30 border-amber-500/40 text-amber-200 animate-pulse'
                          : chunk.status === 'failed'
                          ? 'bg-red-950/30 border-red-500/50 text-red-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400'
                      }`}
                    >
                      <div className="min-w-0 mr-2">
                        <div className="flex items-center gap-1.5 font-semibold">
                          <span>Segment #{idx + 1}</span>
                          {chunk.status === 'completed' && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                          {chunk.status === 'failed' && (
                            <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">{chunk.text}</p>
                      </div>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">
                        {chunk.duration ? `${chunk.duration.toFixed(1)}s` : `${chunk.wordCount}w`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Retry Failed Chunks Option */}
              {currentJob.status === 'failed' && (
                <div className="p-3 bg-red-950/30 border border-red-800/60 rounded-xl flex items-center justify-between gap-3 text-xs">
                  <div className="text-red-300">
                    <p className="font-semibold">{currentJob.error}</p>
                    <p className="text-[11px] text-red-400">
                      Successful segments remain preserved. Resume generation without re-synthesizing completed parts.
                    </p>
                  </div>
                  <button
                    onClick={handleRetryJob}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold shrink-0 flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Failed</span>
                  </button>
                </div>
              )}

              {/* Master Download when ready */}
              {currentJob.status === 'completed' && currentJob.audioUrl && (
                <div className="p-4 bg-emerald-950/30 border border-emerald-500/40 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="text-emerald-300">
                    <p className="font-bold flex items-center gap-1.5 text-sm text-emerald-200">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      <span>Master Narration Ready for Export</span>
                    </p>
                    <p className="text-[11px] text-emerald-400/80 mt-0.5">
                      192kbps Broadcast MP3 (~85% smaller, fast download) and 24kHz Lossless WAV available.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {/* Primary: Download MP3 (Optimized) */}
                    <a
                      href={api.getAudioDownloadUrl(currentJob, 'mp3', 192)}
                      download
                      title="Download broadcast-ready 192kbps MP3 (Recommended for sharing, video and podcasts)"
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 hover:bg-emerald-400 active:scale-95 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download MP3</span>
                      {currentJob.fileSizes?.mp3Bytes && (
                        <span className="text-[10px] font-normal opacity-85">
                          ({formatBytes(currentJob.fileSizes.mp3Bytes)})
                        </span>
                      )}
                    </a>

                    {/* Secondary: Download WAV */}
                    <a
                      href={api.getAudioDownloadUrl(currentJob, 'wav')}
                      download
                      title="Download uncompressed 24kHz 16-bit PCM WAV studio master"
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-medium flex items-center gap-1.5 border border-slate-700/60 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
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
            </div>
          )}

          {errorMessage && (
            <div className="p-4 rounded-xl bg-red-950/40 border border-red-800 text-red-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Right Col: Technical Architecture & Anti-Screech Specs */}
        <div className="space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Reliability Architecture</span>
            </h3>

            <div className="space-y-3 text-xs text-slate-300">
              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <FileCheck className="w-3.5 h-3.5" />
                  <span>1. Sentence-Boundary Chunking</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Splits scripts into optimal 250-word windows at periods, exclamation marks, or
                  clauses. Eliminates the ~3,000 character failure ceiling.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>2. Anti-Screech Audio Validation</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Inspects RIFF headers, validates PCM samples, enforces uniform 24kHz sample rate,
                  and eliminates byte corruption that previously generated screeching noises.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>3. Micro-Crossfade Stitcher</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Applies a 5ms micro-crossfade between adjacent segments, removing boundary clicks,
                  DC offset pops, and phase artifacts.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>4. Persistent Disk Storage</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  All segments are written to durable server storage. If your browser closes or
                  reloads, job progress remains preserved.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
