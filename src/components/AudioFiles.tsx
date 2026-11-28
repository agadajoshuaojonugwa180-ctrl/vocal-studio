import React from 'react';
import {
  Music4,
  Play,
  Download,
  Calendar,
  Clock,
  Mic2,
  FileAudio,
  CheckCircle2,
  ListMusic,
  Sparkles
} from 'lucide-react';
import { GenerationJob } from '../types/index.js';
import { api } from '../lib/api.js';

interface AudioFilesProps {
  jobs: GenerationJob[];
  onPlayJob: (job: GenerationJob) => void;
  onNavigateToStudio: () => void;
}

const formatBytes = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const AudioFiles: React.FC<AudioFilesProps> = ({
  jobs,
  onPlayJob,
  onNavigateToStudio
}) => {
  const completedJobs = jobs.filter((j) => j.status === 'completed' && j.audioUrl);

  const formatTime = (secs?: number) => {
    if (!secs) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <Music4 className="w-6 h-6 text-emerald-400" />
            <span>My Audio Files</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Studio master recordings ready for broadcast, commercial export, and streaming.
          </p>
        </div>

        <button
          onClick={onNavigateToStudio}
          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-sm shadow-md shadow-emerald-500/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          Create New Audio
        </button>
      </div>

      {completedJobs.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/40 rounded-2xl border border-slate-800 space-y-3">
          <FileAudio className="w-10 h-10 text-slate-700 mx-auto" />
          <h4 className="text-base font-bold text-slate-300">No completed audio files yet</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Generate voiceover scripts in the Studio to build your personal audio catalog.
          </p>
          <button
            onClick={onNavigateToStudio}
            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-bold rounded-xl border border-slate-700"
          >
            Open TTS Studio
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {completedJobs.map((job) => (
            <div
              key={job.id}
              className="p-4 sm:p-5 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <button
                  onClick={() => onPlayJob(job)}
                  className="w-12 h-12 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 border border-emerald-500/20 flex items-center justify-center shrink-0 transition-all shadow-md group"
                  title="Play recording"
                >
                  <Play className="w-5 h-5 fill-current ml-0.5 group-hover:scale-110 transition-transform" />
                </button>

                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-bold text-white truncate">{job.title}</h4>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400 mt-1">
                    <span className="flex items-center gap-1 text-emerald-400 font-medium">
                      <Mic2 className="w-3.5 h-3.5" />
                      <span>{job.voiceName}</span>
                    </span>
                    <span>•</span>
                    <span>{job.language}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatTime(job.audioDuration)}</span>
                    </span>
                    <span>•</span>
                    <span>{job.wordCount} words</span>
                    <span>•</span>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{formatDate(job.createdAt)}</span>
                    </span>
                    <span>•</span>
                    <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      MP3 {job.fileSizes?.mp3Bytes ? `(${formatBytes(job.fileSizes.mp3Bytes)})` : '192k'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Play, Download MP3 (Optimized), Download WAV */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-end md:self-auto">
                <button
                  onClick={() => onPlayJob(job)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play</span>
                </button>

                {/* Primary: Download MP3 (Optimized) */}
                <a
                  href={api.getAudioDownloadUrl(job, 'mp3', 192)}
                  download
                  title="Download broadcast-ready 192kbps MP3 (compressed, ~85% smaller)"
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-500/20 active:scale-95 transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download MP3</span>
                  {job.fileSizes?.mp3Bytes && (
                    <span className="text-[10px] font-normal opacity-85">
                      ({formatBytes(job.fileSizes.mp3Bytes)})
                    </span>
                  )}
                </a>

                {/* Secondary: Download WAV (Lossless Master) */}
                <a
                  href={api.getAudioDownloadUrl(job, 'wav')}
                  download
                  title="Download uncompressed 24kHz 16-bit PCM WAV studio master"
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-medium flex items-center gap-1.5 border border-slate-700/60 transition-colors"
                >
                  <Download className="w-3 h-3 text-slate-400" />
                  <span>WAV</span>
                  {job.fileSizes?.wavBytes && (
                    <span className="text-[10px] text-slate-400">
                      ({formatBytes(job.fileSizes.wavBytes)})
                    </span>
                  )}
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
