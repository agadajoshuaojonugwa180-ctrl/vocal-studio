import React, { useState, useRef, useEffect } from 'react';
import {
  Layers,
  Mic,
  Upload,
  Square,
  Play,
  Pause,
  Trash2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  ArrowRight,
  Volume2
} from 'lucide-react';
import { ClonedVoice, User } from '../types/index.js';
import { api } from '../lib/api.js';
import { convertAudioBlobToWav24kMono } from '../lib/audioWav.js';

interface VoiceCloningStudioProps {
  currentUser: User | null;
  clones: ClonedVoice[];
  onRefreshClones: () => void;
  onSelectVoiceForStudio: (voiceId: string) => void;
  onNavigateToStudio: () => void;
}

const CONSENT_PROMPT_SCRIPT =
  'I confirm that I am the owner of this voice, or have explicit authorization, and I consent to creating a synthetic voice with Google Gemini.';

export const VoiceCloningStudio: React.FC<VoiceCloningStudioProps> = ({
  currentUser,
  clones,
  onRefreshClones,
  onSelectVoiceForStudio,
  onNavigateToStudio
}) => {
  const [name, setName] = useState('');
  const [accent, setAccent] = useState('Nigerian English');
  const [language, setLanguage] = useState('English');
  const [gender, setGender] = useState<'male' | 'female' | 'neutral'>('female');
  const [description, setDescription] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [legalOwnerConfirmed, setLegalOwnerConfirmed] = useState(false);

  // Voice reference sample (upload or mic recording)
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [recordedSampleBlob, setRecordedSampleBlob] = useState<Blob | null>(null);
  const [sampleRecordingSeconds, setSampleRecordingSeconds] = useState(0);

  // Voice-owner consent recording (upload or mic recording)
  const [consentFile, setConsentFile] = useState<File | null>(null);
  const [isRecordingConsent, setIsRecordingConsent] = useState(false);
  const [recordedConsentBlob, setRecordedConsentBlob] = useState<Blob | null>(null);
  const [consentRecordingSeconds, setConsentRecordingSeconds] = useState(0);

  // Pre-save replicated voice preview
  const [previewText, setPreviewText] = useState(
    'Hello! Welcome to Global Voice Studio. This is a live preview of my replicated Google Gemini voice.'
  );
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [replicatedPreviewUrl, setReplicatedPreviewUrl] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cloningConfigured, setCloningConfigured] = useState<boolean | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [playingAudioUrl, setPlayingAudioUrl] = useState<string | null>(null);

  const sampleRecorderRef = useRef<MediaRecorder | null>(null);
  const sampleTimerRef = useRef<any>(null);
  const sampleChunksRef = useRef<Blob[]>([]);

  const consentRecorderRef = useRef<MediaRecorder | null>(null);
  const consentTimerRef = useRef<any>(null);
  const consentChunksRef = useRef<Blob[]>([]);

  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    api.getClones()
      .then((res) => {
        if (typeof res.cloningConfigured === 'boolean') {
          setCloningConfigured(res.cloningConfigured);
        }
      })
      .catch(() => {
        // ignore if unauthenticated
      });
  }, [currentUser?.id]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (sampleTimerRef.current) clearInterval(sampleTimerRef.current);
      if (consentTimerRef.current) clearInterval(consentTimerRef.current);
    };
  }, []);

  const toWav24kOrOriginal = async (blob: Blob): Promise<Blob> => {
    try {
      const { wavBlob } = await convertAudioBlobToWav24kMono(blob);
      return wavBlob;
    } catch {
      return blob;
    }
  };

  const startRecording = async (target: 'sample' | 'consent') => {
    try {
      setStatusMessage(null);
      if (target === 'sample') {
        setSelectedFile(null);
        setRecordedSampleBlob(null);
        setReplicatedPreviewUrl(null);
        sampleChunksRef.current = [];
      } else {
        setConsentFile(null);
        setRecordedConsentBlob(null);
        setReplicatedPreviewUrl(null);
        consentChunksRef.current = [];
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);

      if (target === 'sample') {
        sampleRecorderRef.current = mediaRecorder;
        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) sampleChunksRef.current.push(event.data);
        };
        mediaRecorder.onstop = async () => {
          const rawBlob = new Blob(sampleChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
          const normalizedBlob = await toWav24kOrOriginal(rawBlob);
          setRecordedSampleBlob(normalizedBlob);
          stream.getTracks().forEach((track) => track.stop());
        };
        mediaRecorder.start(250);
        setIsRecordingSample(true);
        setSampleRecordingSeconds(0);
        sampleTimerRef.current = setInterval(() => {
          setSampleRecordingSeconds((prev) => prev + 1);
        }, 1000);
      } else {
        consentRecorderRef.current = mediaRecorder;
        mediaRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) consentChunksRef.current.push(event.data);
        };
        mediaRecorder.onstop = async () => {
          const rawBlob = new Blob(consentChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
          const normalizedBlob = await toWav24kOrOriginal(rawBlob);
          setRecordedConsentBlob(normalizedBlob);
          stream.getTracks().forEach((track) => track.stop());
        };
        mediaRecorder.start(250);
        setIsRecordingConsent(true);
        setConsentRecordingSeconds(0);
        consentTimerRef.current = setInterval(() => {
          setConsentRecordingSeconds((prev) => prev + 1);
        }, 1000);
      }
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Microphone permission denied or unsupported in this browser.'
      });
    }
  };

  const stopRecording = (target: 'sample' | 'consent') => {
    if (target === 'sample' && sampleRecorderRef.current && isRecordingSample) {
      sampleRecorderRef.current.stop();
      setIsRecordingSample(false);
      if (sampleTimerRef.current) clearInterval(sampleTimerRef.current);
    } else if (target === 'consent' && consentRecorderRef.current && isRecordingConsent) {
      consentRecorderRef.current.stop();
      setIsRecordingConsent(false);
      if (consentTimerRef.current) clearInterval(consentTimerRef.current);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, target: 'sample' | 'consent') => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'File exceeds 25MB maximum upload limit.' });
      return;
    }

    setStatusMessage(null);
    setReplicatedPreviewUrl(null);
    const normalizedBlob = await toWav24kOrOriginal(file);
    const wavFile = new File([normalizedBlob], file.name.replace(/\.[^.]+$/, '') + '.wav', { type: 'audio/wav' });

    if (target === 'sample') {
      setSelectedFile(wavFile);
      setRecordedSampleBlob(null);
    } else {
      setConsentFile(wavFile);
      setRecordedConsentBlob(null);
    }
  };

  const appendAudioBlobsToForm = (formData: FormData, requireConsent: boolean): boolean => {
    const safeSlug = (name.trim() || 'voice').replace(/\s+/g, '_');

    if (selectedFile) {
      formData.append('audioSample', selectedFile);
    } else if (recordedSampleBlob) {
      formData.append('audioSample', recordedSampleBlob, `${safeSlug}_sample.wav`);
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Please record a voice sample or upload an audio file (3–10 seconds recommended).'
      });
      return false;
    }

    if (consentFile) {
      formData.append('consentSample', consentFile);
    } else if (recordedConsentBlob) {
      formData.append('consentSample', recordedConsentBlob, `${safeSlug}_consent.wav`);
    } else if (requireConsent) {
      setStatusMessage({
        type: 'error',
        text: 'Please record or upload the voice-owner consent audio required for Google Gemini voice replication.'
      });
      return false;
    }

    return true;
  };

  const handlePreviewReplicatedVoice = async () => {
    setStatusMessage(null);
    const formData = new FormData();
    formData.append('name', name.trim() || 'Preview Voice');
    formData.append('description', description);
    formData.append('previewText', previewText);

    if (!appendAudioBlobsToForm(formData, false)) return;

    setIsPreviewing(true);
    try {
      const res = await api.previewClone(formData);
      setReplicatedPreviewUrl(res.previewAudioDataUrl);
      if (audioPreviewRef.current) {
        audioPreviewRef.current.src = res.previewAudioDataUrl;
        await audioPreviewRef.current.play();
        setPlayingAudioUrl(res.previewAudioDataUrl);
      }
      setStatusMessage({
        type: 'success',
        text: `Replicated voice preview ready (${res.durationSeconds.toFixed(1)}s via ${res.model}). Review the playback, then save to My Cloned Voices.`
      });
    } catch (e: any) {
      setStatusMessage({
        type: 'error',
        text: e.message || 'Failed to generate Google Gemini replicated voice preview'
      });
    } finally {
      setIsPreviewing(false);
    }
  };

  const handleSubmitClone = async () => {
    if (!name.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter a name for the cloned voice.' });
      return;
    }
    if (!consentConfirmed || !legalOwnerConfirmed) {
      setStatusMessage({
        type: 'error',
        text: 'You must confirm the legal ownership and consent declarations to proceed.'
      });
      return;
    }

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('language', language);
    formData.append('accent', accent);
    formData.append('gender', gender);
    formData.append('description', description);
    formData.append('consentConfirmed', 'true');
    formData.append('legalOwnerConfirmed', 'true');

    if (!appendAudioBlobsToForm(formData, true)) return;

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const res = await api.createClone(formData);

      setStatusMessage({
        type: 'success',
        text: res.notice
          ? `Voice clone "${name.trim()}" saved to My Cloned Voices! ${res.notice}`
          : `Voice clone "${name.trim()}" successfully created with Google Gemini and saved to My Cloned Voices!`
      });

      // Reset form
      setName('');
      setSelectedFile(null);
      setRecordedSampleBlob(null);
      setConsentFile(null);
      setRecordedConsentBlob(null);
      setReplicatedPreviewUrl(null);
      setConsentConfirmed(false);
      setLegalOwnerConfirmed(false);
      await onRefreshClones();
    } catch (e: any) {
      setStatusMessage({
        type: 'error',
        text: e.message || 'Failed to create voice clone'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteClone = async (id: string) => {
    try {
      await api.deleteClone(id);
      setConfirmDeleteId(null);
      await onRefreshClones();
    } catch (e: any) {
      setStatusMessage({ type: 'error', text: e.message || 'Failed to delete clone' });
    }
  };

  const togglePlayAudio = (url: string) => {
    if (playingAudioUrl === url) {
      audioPreviewRef.current?.pause();
      setPlayingAudioUrl(null);
    } else if (audioPreviewRef.current) {
      audioPreviewRef.current.src = url;
      audioPreviewRef.current.play().catch(() => setPlayingAudioUrl(null));
      setPlayingAudioUrl(url);
    }
  };

  const hasSampleReady = Boolean(selectedFile || recordedSampleBlob);
  const hasConsentReady = Boolean(consentFile || recordedConsentBlob);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <audio
        ref={audioPreviewRef}
        onEnded={() => setPlayingAudioUrl(null)}
        onError={() => setPlayingAudioUrl(null)}
      />

      {/* Header */}
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <Layers className="w-6 h-6 text-emerald-400" />
          <span>Voice Cloning Studio</span>
        </h2>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Replicate authorized custom voices natively with Google Gemini 3.8 Flash from clean speech samples and voice-owner consent audio.
        </p>
      </div>

      {cloningConfigured === false && (
        <div className="p-4 rounded-2xl bg-amber-950/30 border border-amber-700/50 text-amber-200 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Google Gemini Server Connection Required</p>
            <p className="text-amber-300/80 mt-0.5">
              Voice replication requires <code className="font-mono">GEMINI_API_KEY</code> to be active in the server environment.
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left 2 Cols: Clone Creation Interface */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-6 space-y-6 shadow-xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Google Gemini Voice Replication Setup</span>
            </h3>

            {/* Profile Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Voice Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Adebayo Studio Voice"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Accent</label>
                <input
                  type="text"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  placeholder="e.g. Nigerian English / British RP / American"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Language</label>
                <input
                  type="text"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  placeholder="e.g. English, Pidgin, Yoruba, French"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'male' | 'female' | 'neutral')}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-sm text-white outline-none"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="neutral">Neutral</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Vocal Style & Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe vocal characteristics: warm, authoritative, energetic, conversational..."
                rows={2}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 text-sm text-white outline-none resize-none"
              />
            </div>

            {/* Step 1: Voice Audio Sample (Record or Upload) */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-300">
                  1. Voice Reference Audio * (Record live or upload WAV/MP3/M4A)
                </label>
                {hasSampleReady && (
                  <span className="text-[11px] font-semibold text-emerald-400">24kHz WAV Ready</span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-center space-y-3">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                      isRecordingSample
                        ? 'bg-red-500 text-white animate-pulse'
                        : recordedSampleBlob
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    <Mic className="w-6 h-6" />
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white">Record Voice Sample</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isRecordingSample
                        ? `Recording live: ${sampleRecordingSeconds}s`
                        : recordedSampleBlob
                        ? `Recorded sample ready (${sampleRecordingSeconds}s)`
                        : 'Read 2–3 sentences clearly'}
                    </p>
                  </div>

                  {isRecordingSample ? (
                    <button
                      type="button"
                      onClick={() => stopRecording('sample')}
                      className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Recording</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startRecording('sample')}
                      className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-colors"
                    >
                      {recordedSampleBlob ? 'Re-record Sample' : 'Start Recording'}
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-center space-y-3 relative">
                  <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white">Upload Voice Sample</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[200px]">
                      {selectedFile ? selectedFile.name : 'WAV, MP3, M4A up to 25MB'}
                    </p>
                  </div>

                  <label className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 cursor-pointer transition-colors">
                    <span>{selectedFile ? 'Change File' : 'Browse Files'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => handleFileChange(e, 'sample')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Step 2: Voice-Owner Consent Recording (Record or Upload) */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-300">
                  2. Voice-Owner Consent Recording * (Required by Google Voice Replication)
                </label>
                {hasConsentReady && (
                  <span className="text-[11px] font-semibold text-emerald-400">Consent Audio Ready</span>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300">
                <span className="text-emerald-400 font-semibold">Suggested consent phrase: </span>
                &ldquo;{CONSENT_PROMPT_SCRIPT}&rdquo;
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-center space-y-3">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                      isRecordingConsent
                        ? 'bg-red-500 text-white animate-pulse'
                        : recordedConsentBlob
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    <Mic className="w-6 h-6" />
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white">Record Consent Statement</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {isRecordingConsent
                        ? `Recording consent: ${consentRecordingSeconds}s`
                        : recordedConsentBlob
                        ? `Consent recorded (${consentRecordingSeconds}s)`
                        : 'Read the consent statement aloud'}
                    </p>
                  </div>

                  {isRecordingConsent ? (
                    <button
                      type="button"
                      onClick={() => stopRecording('consent')}
                      className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs flex items-center gap-1.5"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Recording</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startRecording('consent')}
                      className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-colors"
                    >
                      {recordedConsentBlob ? 'Re-record Consent' : 'Record Consent'}
                    </button>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col items-center justify-center text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-300 flex items-center justify-center">
                    <Upload className="w-6 h-6" />
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white">Upload Consent Audio</h4>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[200px]">
                      {consentFile ? consentFile.name : 'WAV, MP3, M4A up to 25MB'}
                    </p>
                  </div>

                  <label className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 cursor-pointer transition-colors">
                    <span>{consentFile ? 'Change File' : 'Browse Files'}</span>
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={(e) => handleFileChange(e, 'consent')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Step 3: Preview Replicated Voice Before Saving */}
            <div className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-white flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                  <span>3. Preview Replicated Voice Before Saving</span>
                </label>
                {replicatedPreviewUrl && (
                  <button
                    type="button"
                    onClick={() => togglePlayAudio(replicatedPreviewUrl)}
                    className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-bold flex items-center gap-1.5"
                  >
                    {playingAudioUrl === replicatedPreviewUrl ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause Preview</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Play Replicated Preview</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={previewText}
                  onChange={(e) => setPreviewText(e.target.value)}
                  placeholder="Enter a test line to hear your replicated Gemini voice..."
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 focus:border-emerald-500 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={handlePreviewReplicatedVoice}
                  disabled={isPreviewing || !hasSampleReady}
                  className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 transition-all ${
                    isPreviewing || !hasSampleReady
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
                  }`}
                >
                  {isPreviewing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating Preview...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Preview Replicated Voice</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Legal Ownership & Anti-Fraud Declarations */}
            <div className="p-4 rounded-xl bg-slate-950/80 border border-amber-900/40 space-y-3">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-bold">
                <ShieldCheck className="w-4 h-4" />
                <span>Legal Ownership & Anti-Fraud Declaration</span>
              </div>

              <div className="space-y-2 text-xs text-slate-300">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={legalOwnerConfirmed}
                    onChange={(e) => setLegalOwnerConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 accent-emerald-500"
                  />
                  <span>
                    I certify that I am the sole legal owner of this voice recording or hold explicit
                    written authorization from the speaker to synthesize and clone this voice.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentConfirmed}
                    onChange={(e) => setConsentConfirmed(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 accent-emerald-500"
                  />
                  <span>
                    I agree not to use this voice clone for fraudulent impersonation, defamatory
                    content, political misrepresentation, or unauthorized commercial activities.
                  </span>
                </label>
              </div>
            </div>

            {statusMessage && (
              <div
                className={`p-4 rounded-xl text-xs flex items-start gap-2 ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-950/40 border border-emerald-800 text-emerald-300'
                    : 'bg-red-950/40 border border-red-800 text-red-300'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                )}
                <span>{statusMessage.text}</span>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="button"
              onClick={handleSubmitClone}
              disabled={isSubmitting}
              className={`w-full py-3.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
                isSubmitting
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/25 active:scale-95'
              }`}
            >
              {isSubmitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Replicating & Saving Google Gemini Voice...</span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  <span>Save Cloned Voice to Library</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right Col: My Saved Clones List */}
        <div className="space-y-4">
          <div className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-4 shadow-xl">
            <h3 className="text-sm font-bold text-white flex items-center justify-between">
              <span>My Cloned Voices ({clones.length})</span>
              <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                PRIVATE
              </span>
            </h3>

            {clones.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-xs space-y-2">
                <Layers className="w-8 h-8 mx-auto text-slate-700" />
                <p>No voice clones created yet.</p>
                <p className="text-[11px] text-slate-600">
                  Provide your voice sample and consent recording on the left to replicate your voice with Google Gemini.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {clones.map((c) => {
                  const previewUrl = c.replicatedPreviewUrl || c.sampleAudioUrl;
                  return (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-white">{c.name}</h4>
                          <p className="text-[11px] text-slate-400">
                            {c.accent} • {c.gender} • Google Gemini
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-400">
                          {c.status.toUpperCase()}
                        </span>
                      </div>

                      {c.description && (
                        <p className="text-xs text-slate-400 leading-snug">{c.description}</p>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
                        <div className="flex items-center gap-1.5">
                          {previewUrl && (
                            <button
                              type="button"
                              onClick={() => togglePlayAudio(previewUrl)}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                              title={c.replicatedPreviewUrl ? 'Play replicated voice preview' : 'Play training sample'}
                            >
                              {playingAudioUrl === previewUrl ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {confirmDeleteId === c.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteClone(c.id)}
                                className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[10px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(c.id)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-800 transition-colors"
                              title="Delete clone"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            onSelectVoiceForStudio(c.id);
                            onNavigateToStudio();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-slate-950 text-xs font-bold flex items-center gap-1 transition-all"
                        >
                          <span>Use in Studio</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
