import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Download,
  Gauge,
  ListMusic,
  CheckCircle2,
  AlertCircle,
  ChevronDown,
  Sparkles,
  FileAudio
} from 'lucide-react';
import { GenerationJob } from '../types/index.js';
import { api } from '../lib/api.js';

interface AudioPlayerProps {
  job: GenerationJob | null;
  onClose?: () => void;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const AudioPlayer: React.FC<AudioPlayerProps> = ({ job, onClose }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [activeChunkIndex, setActiveChunkIndex] = useState<number | null>(null);
  const [showChunkList, setShowChunkList] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setShowDownloadMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (job?.audioUrl && audioRef.current) {
      audioRef.current.src = job.audioUrl;
      audioRef.current.playbackRate = playbackRate;
      setIsPlaying(false);
      setCurrentTime(0);
    }
  }, [job?.audioUrl]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.play().catch(e => console.warn('Playback error:', e));
      setIsPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
      if (!duration && audioRef.current.duration) {
        setDuration(audioRef.current.duration);
      }
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || job?.audioDuration || 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    audioRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
      if (val === 0) setIsMuted(true);
      else if (isMuted) setIsMuted(false);
    }
  };

  const handleRateChange = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const playChunkAudio = (chunkUrl?: string, index?: number) => {
    if (!chunkUrl || !audioRef.current) return;
    audioRef.current.src = chunkUrl;
    audioRef.current.play();
    setIsPlaying(true);
    setActiveChunkIndex(index ?? null);
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (!job || !job.audioUrl) return null;

  const effectiveDuration = duration || job.audioDuration || 1;
  const progressPercent = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-slate-900/95 backdrop-blur-md border-t border-slate-800 text-slate-100 shadow-2xl px-4 py-3 md:px-8">
      <audio
        ref={audioRef}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={() => setIsPlaying(false)}
      />

      <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center gap-3">
        {/* Track info & Voice tag */}
        <div className="flex items-center gap-3 w-full md:w-1/4 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <span className="text-sm font-bold">{job.voiceName?.[0] || 'V'}</span>
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold truncate text-slate-100">{job.title}</h4>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="text-emerald-400 font-medium">{job.voiceName}</span>
              <span>•</span>
              <span>{job.language}</span>
              <span>•</span>
              <span>{job.wordCount} words</span>
            </div>
          </div>
        </div>

        {/* Playback Controls & Waveform Slider */}
        <div className="flex-1 w-full flex flex-col items-center gap-1.5">
          <div className="w-full flex items-center gap-3">
            <span className="text-xs font-mono text-slate-400 w-10 text-right">
              {formatTime(currentTime)}
            </span>

            {/* Interactive Waveform / Progress track */}
            <div className="relative flex-1 h-9 flex items-center group cursor-pointer">
              {/* Waveform peaks rendering if available */}
              {job.waveform && job.waveform.length > 0 ? (
                <div className="absolute inset-0 flex items-center justify-between gap-[2px] pointer-events-none opacity-80">
                  {job.waveform.slice(0, 70).map((peak, idx) => {
                    const isPlayed = (idx / 70) * 100 <= progressPercent;
                    return (
                      <div
                        key={idx}
                        className={`w-1 rounded-full transition-colors ${
                          isPlayed ? 'bg-emerald-400' : 'bg-slate-700'
                        }`}
                        style={{ height: `${Math.max(4, peak * 28)}px` }}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="absolute inset-y-4 left-0 right-0 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-75"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}

              {/* Native range slider over waveform */}
              <input
                type="range"
                min={0}
                max={effectiveDuration}
                step={0.05}
                value={currentTime}
                onChange={handleSeek}
                className="w-full h-full opacity-0 cursor-pointer z-10"
              />
            </div>

            <span className="text-xs font-mono text-slate-400 w-10">
              {formatTime(effectiveDuration)}
            </span>
          </div>

          {/* Central play buttons */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => {
                if (audioRef.current) audioRef.current.currentTime = Math.max(0, currentTime - 5);
              }}
              title="Skip back 5s"
              className="p-1.5 text-slate-400 hover:text-slate-200 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              onClick={togglePlay}
              className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center shadow-lg shadow-emerald-500/20 transition-transform active:scale-95"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>

            {/* Playback speed toggle */}
            <div className="flex items-center gap-1 bg-slate-800/80 rounded-lg p-0.5 border border-slate-700/60 text-xs">
              <Gauge className="w-3.5 h-3.5 text-slate-400 ml-1.5" />
              {[0.75, 1.0, 1.25, 1.5].map((rate) => (
                <button
                  key={rate}
                  onClick={() => handleRateChange(rate)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                    playbackRate === rate ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Actions, Volume & Downloads */}
        <div className="flex items-center justify-end gap-3 w-full md:w-1/4">
          {/* Segment chunk inspector button */}
          {job.chunks && job.chunks.length > 1 && (
            <button
              onClick={() => setShowChunkList(!showChunkList)}
              title="Inspect individual segments"
              className={`p-2 rounded-lg border text-xs flex items-center gap-1.5 transition-colors ${
                showChunkList
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <ListMusic className="w-4 h-4" />
              <span className="hidden lg:inline">{job.chunks.length} Segments</span>
            </button>
          )}

          {/* Volume */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button onClick={toggleMute} className="text-slate-400 hover:text-slate-200 p-1">
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-16 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
          </div>

          {/* Optimized MP3 / WAV Download Split-Button */}
          <div className="relative shrink-0" ref={downloadMenuRef}>
            <div className="flex items-center rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20 transition-all overflow-hidden">
              {/* Primary Direct MP3 Download Button */}
              <a
                href={api.getAudioDownloadUrl(job, 'mp3', 192)}
                download
                title="Download optimized 192kbps MP3 (Recommended for podcast, video, and streaming)"
                className="flex items-center gap-1.5 px-3 py-2 font-bold text-xs hover:bg-emerald-400/80 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download MP3</span>
                {job.fileSizes?.mp3Bytes && (
                  <span className="text-[10px] font-normal opacity-80">
                    ({formatBytes(job.fileSizes.mp3Bytes)})
                  </span>
                )}
              </a>

              {/* Format Options Dropdown Toggle */}
              <button
                type="button"
                onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                className="px-1.5 py-2 border-l border-emerald-600/40 hover:bg-emerald-400/90 transition-colors"
                title="Choose audio download format and bitrate"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showDownloadMenu ? 'rotate-180' : ''}`} />
              </button>
            </div>

            {/* Quality & Format Dropdown Menu */}
            {showDownloadMenu && (
              <div className="absolute right-0 bottom-full mb-2 w-72 bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl p-2 z-50 text-slate-200 text-xs backdrop-blur-xl animate-in fade-in slide-in-from-bottom-2 duration-150">
                <div className="px-3 py-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between border-b border-slate-800 pb-2 mb-1">
                  <span>Audio Download Options</span>
                  <span className="text-emerald-400 text-[10px] font-mono">Optimized</span>
                </div>

                <div className="space-y-1">
                  {/* Recommended 192 kbps MP3 */}
                  <a
                    href={api.getAudioDownloadUrl(job, 'mp3', 192)}
                    download
                    onClick={() => setShowDownloadMenu(false)}
                    className="flex items-start justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors group cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-slate-100 flex items-center gap-1.5 group-hover:text-emerald-400">
                        <span>MP3 • 192 kbps</span>
                        <span className="px-1.5 py-0.5 text-[9px] font-bold bg-emerald-500/20 text-emerald-300 rounded border border-emerald-500/30">
                          Recommended
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Broadcast standard, high fidelity, ~85% smaller file size
                      </p>
                    </div>
                    {job.fileSizes?.mp3Bytes && (
                      <span className="font-mono text-[10px] text-emerald-400 font-bold shrink-0 ml-2">
                        {formatBytes(job.fileSizes.mp3Bytes)}
                      </span>
                    )}
                  </a>

                  {/* Ultra-compact 128 kbps MP3 */}
                  <a
                    href={api.getAudioDownloadUrl(job, 'mp3', 128)}
                    download
                    onClick={() => setShowDownloadMenu(false)}
                    className="flex items-start justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors group cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-slate-100 flex items-center gap-1.5 group-hover:text-emerald-400">
                        <span>MP3 • 128 kbps</span>
                        <span className="px-1.5 py-0.5 text-[9px] font-medium bg-slate-800 text-slate-400 rounded">
                          Compact
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Fastest mobile download, speech-optimized
                      </p>
                    </div>
                    {job.fileSizes?.mp3Bytes && (
                      <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">
                        {formatBytes(Math.round(job.fileSizes.mp3Bytes * (128 / 192)))}
                      </span>
                    )}
                  </a>

                  {/* Studio 320 kbps MP3 */}
                  <a
                    href={api.getAudioDownloadUrl(job, 'mp3', 320)}
                    download
                    onClick={() => setShowDownloadMenu(false)}
                    className="flex items-start justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors group cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-slate-100 flex items-center gap-1.5 group-hover:text-emerald-400">
                        <span>MP3 • 320 kbps</span>
                        <span className="px-1.5 py-0.5 text-[9px] font-medium bg-slate-800 text-slate-400 rounded">
                          Maximum MP3
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Highest possible MP3 bitrate for mastering
                      </p>
                    </div>
                  </a>

                  {/* Lossless WAV Option */}
                  <div className="pt-1 mt-1 border-t border-slate-800">
                    <a
                      href={api.getAudioDownloadUrl(job, 'wav')}
                      download
                      onClick={() => setShowDownloadMenu(false)}
                      className="flex items-start justify-between p-2.5 rounded-xl hover:bg-slate-800 transition-colors group cursor-pointer"
                    >
                      <div>
                        <div className="font-semibold text-slate-100 flex items-center gap-1.5 group-hover:text-emerald-400">
                          <span>WAV • 24 kHz Lossless</span>
                          <span className="px-1.5 py-0.5 text-[9px] font-medium bg-slate-800 text-slate-400 rounded">
                            Uncompressed
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Studio master PCM for DAW audio editing
                        </p>
                      </div>
                      {job.fileSizes?.wavBytes && (
                        <span className="font-mono text-[10px] text-slate-400 shrink-0 ml-2">
                          {formatBytes(job.fileSizes.wavBytes)}
                        </span>
                      )}
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Segment Inspector Drawer */}
      {showChunkList && job.chunks && (
        <div className="mt-3 pt-3 border-t border-slate-800 max-h-48 overflow-y-auto">
          <div className="max-w-7xl mx-auto">
            <div className="text-xs font-semibold text-slate-400 mb-2 flex items-center justify-between">
              <span>GENERATED AUDIO CHUNKS ({job.chunks.length} Total)</span>
              <button
                onClick={() => {
                  if (job.audioUrl && audioRef.current) {
                    audioRef.current.src = job.audioUrl;
                    audioRef.current.play();
                    setActiveChunkIndex(null);
                  }
                }}
                className="text-emerald-400 hover:underline"
              >
                Back to Master Track
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
              {job.chunks.map((chk, idx) => (
                <div
                  key={chk.id}
                  onClick={() => playChunkAudio(chk.audioUrl, idx)}
                  className={`p-2 rounded-lg border text-xs cursor-pointer flex items-center justify-between transition-colors ${
                    activeChunkIndex === idx
                      ? 'bg-emerald-950/60 border-emerald-500 text-emerald-200'
                      : 'bg-slate-800/60 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div className="min-w-0 flex-1 mr-2">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span>Segment {idx + 1}</span>
                      {chk.status === 'completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">{chk.text}</p>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {chk.duration ? `${chk.duration.toFixed(1)}s` : `${chk.wordCount}w`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
