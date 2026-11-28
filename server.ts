import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

import { db, AUDIO_STORAGE_DIR, UPLOADS_DIR } from './src/server/db.js';
import { optionalAuth, requireAuth, requireAdmin, signToken, AuthenticatedRequest } from './src/server/auth.js';
import { jobQueue } from './src/server/audio/jobQueue.js';
import { paymentManager } from './src/server/payments/gateways.js';
import { providerManager } from './src/server/providers/manager.js';
import { probeAudioBuffer, convertWavToMp3 } from './src/server/audio/stitcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Multer for secure voice sample uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 } // 25MB max
});

// ==========================================
// 1. AUDIO SERVING & OPTIMIZED DOWNLOADS
// ==========================================
app.get('/api/audio/:filename', (req, res) => {
  try {
    const rawFilename = path.basename(req.params.filename);
    const wantsMp3 = rawFilename.toLowerCase().endsWith('.mp3') || req.query.format === 'mp3';

    let targetFilename = rawFilename;
    if (wantsMp3 && !targetFilename.toLowerCase().endsWith('.mp3')) {
      targetFilename = targetFilename.replace(/\.wav$/i, '') + '.mp3';
    }

    let filePath = path.join(AUDIO_STORAGE_DIR, targetFilename);

    // If MP3 is requested but doesn't exist on disk yet, attempt on-demand conversion from corresponding WAV
    if (!fs.existsSync(filePath) && wantsMp3) {
      const baseName = targetFilename.replace(/\.mp3$/i, '');
      const wavCandidate = path.join(AUDIO_STORAGE_DIR, `${baseName}.wav`);

      if (fs.existsSync(wavCandidate)) {
        try {
          console.log(`[AudioEndpoint] Generating on-demand MP3 for: ${baseName}`);
          const wavBuffer = fs.readFileSync(wavCandidate);
          const kbpsParam = req.query.kbps ? parseInt(req.query.kbps as string, 10) : 192;
          const kbps = [128, 192, 320].includes(kbpsParam) ? kbpsParam : 192;
          const title = (req.query.title as string) || baseName;

          const mp3Buffer = convertWavToMp3(wavBuffer, kbps, {
            title,
            artist: 'Global Voice Studio',
            album: 'Global Voice Studio Narration'
          });

          fs.writeFileSync(filePath, mp3Buffer);
          console.log(`[AudioEndpoint] Successfully cached on-demand MP3: ${targetFilename} (${mp3Buffer.length} bytes)`);
        } catch (convErr: any) {
          console.error(`[AudioEndpoint] On-demand MP3 conversion error:`, convErr);
          res.status(500).json({ error: 'Failed to convert audio to MP3 format' });
          return;
        }
      }
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Audio file not found or expired' });
      return;
    }

    const stat = fs.statSync(filePath);
    const isDownload = req.query.download === '1' || req.query.download === 'true';
    const ext = path.extname(targetFilename).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.webm': 'audio/webm',
      '.m4a': 'audio/mp4',
      '.ogg': 'audio/ogg'
    };
    const contentType = mimeMap[ext] || 'audio/wav';

    // Format clean human-readable download filename if title query param provided
    let downloadFilename = targetFilename;
    if (req.query.title) {
      const safeTitle = (req.query.title as string)
        .replace(/[^a-zA-Z0-9_\-\s]/g, '')
        .trim()
        .replace(/\s+/g, '_');
      if (safeTitle) {
        downloadFilename = `${safeTitle}${ext}`;
      }
    }

    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename="${downloadFilename}"`);
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    // Support range requests for HTML5 audio seeking
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunksize = end - start + 1;

      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', chunksize);

      const stream = fs.createReadStream(filePath, { start, end });
      stream.pipe(res);
    } else {
      res.setHeader('Content-Length', stat.size);
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err: any) {
    console.error('[AudioEndpoint] Unexpected error:', err);
    res.status(500).json({ error: err.message || 'Error streaming audio' });
  }
});

// Dedicated direct job download endpoint with format selection (mp3 / wav) and bitrate
app.get('/api/jobs/:id/download', (req, res) => {
  try {
    const job = db.getJobById(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Generation job not found' });
      return;
    }

    const format = (req.query.format as string)?.toLowerCase() === 'wav' ? 'wav' : 'mp3';
    const kbpsParam = req.query.kbps ? parseInt(req.query.kbps as string, 10) : 192;
    const kbps = [128, 192, 320].includes(kbpsParam) ? kbpsParam : 192;

    const targetFileName = `${job.id}_master.${format}`;
    let filePath = path.join(AUDIO_STORAGE_DIR, targetFileName);

    // If MP3 requested and doesn't exist yet, convert from master WAV
    if (format === 'mp3' && !fs.existsSync(filePath)) {
      const wavFilePath = path.join(AUDIO_STORAGE_DIR, `${job.id}_master.wav`);
      if (fs.existsSync(wavFilePath)) {
        const wavBuf = fs.readFileSync(wavFilePath);
        const mp3Buf = convertWavToMp3(wavBuf, kbps, {
          title: job.title || 'Voiceover',
          artist: job.voiceName || 'Global Voice Studio',
          album: 'Global Voice Studio Narration'
        });
        fs.writeFileSync(filePath, mp3Buf);
        console.log(`[JobDownload] Created on-demand MP3 for job ${job.id}: ${targetFileName} (${mp3Buf.length} bytes)`);
      }
    }

    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: `Audio file for format '${format}' not found` });
      return;
    }

    const stat = fs.statSync(filePath);
    const safeTitle = (job.title || 'Voiceover')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_') || job.id;
    const downloadFilename = `${safeTitle}.${format}`;
    const contentType = format === 'mp3' ? 'audio/mpeg' : 'audio/wav';

    res.setHeader('Content-Disposition', `attachment; filename="${downloadFilename}"`);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', stat.size);
    fs.createReadStream(filePath).pipe(res);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 2. AUTHENTICATION ROUTES
// ==========================================
app.post('/api/auth/register', (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!email || !password || !name) {
      res.status(400).json({ error: 'Name, email, and password are required' });
      return;
    }

    const existing = db.getUserByEmail(email);
    if (existing) {
      res.status(400).json({ error: 'An account with this email already exists' });
      return;
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(password, salt);
    const config = db.getConfig();
    const trialCredits = config.trialCredits || 5000;

    const userId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const user = db.createUser({
      id: userId,
      email: email.trim().toLowerCase(),
      name: name.trim(),
      role: 'user',
      passwordHash,
      creditBalance: trialCredits,
      isUnlimited: false,
      createdAt: new Date().toISOString()
    });

    // Record welcome credit bonus
    db.adjustUserCredits(user.id, trialCredits, 'signup_bonus', 'Free trial welcome credits');
    db.addAuditLog(user.id, 'USER_REGISTERED', { email: user.email, trialCredits });

    const token = signToken(user.id);
    res.json({ user, token });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password required' });
      return;
    }

    const userWithPw = db.getUserByEmail(email);
    if (!userWithPw) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const isMatch = bcrypt.compareSync(password, userWithPw.passwordHash);
    if (!isMatch) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const { passwordHash, ...user } = userWithPw;
    const token = signToken(user.id);
    db.addAuditLog(user.id, 'USER_LOGIN', { email: user.email });

    res.json({ user, token });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

app.post('/api/auth/update-profile', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { name, password } = req.body;
    const updates: any = {};
    if (name) updates.name = name.trim();
    if (password && password.length >= 6) {
      const salt = bcrypt.genSaltSync(10);
      updates.passwordHash = bcrypt.hashSync(password, salt);
    }
    const updated = db.updateUser(req.user!.id, updates);
    res.json({ user: updated });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 3. VOICE LIBRARY & DISCOVERY
// ==========================================
app.get('/api/voices', optionalAuth, (req: AuthenticatedRequest, res) => {
  try {
    const userVoices = db.getVoices(req.user?.id);
    res.json({ voices: userVoices });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 4. VOICE CLONING STUDIO (GOOGLE GEMINI NATIVE)
// ==========================================
app.get('/api/cloning', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const clones = db.getClonedVoices(req.user!.id);
    res.json({
      clones,
      cloningConfigured: providerManager.isCloningConfigured(),
      cloningProvider: 'gemini_tts',
      cloningModel: 'gemini-3.8-flash-tts'
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

const cloningUpload = upload.fields([
  { name: 'audioSample', maxCount: 1 },
  { name: 'consentSample', maxCount: 1 }
]);

function inferLanguageCodeFromInputs(language: string = '', accent: string = ''): string {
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

interface CachedPreviewEntry {
  wavBuffer: Buffer;
  responseId: string;
  model: string;
  expiresAt: number;
}
const verifiedClonePreviewCache = new Map<string, CachedPreviewEntry>();

function buildPreviewCacheKey(userId: string, sampleBuffer: Buffer, consentBuffer: Buffer): string {
  const sampleHash = crypto.createHash('sha256').update(sampleBuffer).digest('hex');
  const consentHash = crypto.createHash('sha256').update(consentBuffer).digest('hex');
  return `${userId}:${sampleHash}:${consentHash}`;
}

app.post('/api/cloning/preview', requireAuth, cloningUpload, async (req: AuthenticatedRequest, res) => {
  try {
    const { name = 'Preview Voice', description = '', previewText = '' } = req.body;
    const files = (req.files as Record<string, Express.Multer.File[]> | undefined) || {};
    const sampleFile = files.audioSample?.[0];
    const consentFile = files.consentSample?.[0];

    let sampleBuffer: Buffer | null = null;
    let mimeType = 'audio/wav';
    if (sampleFile) {
      sampleBuffer = sampleFile.buffer;
      mimeType = sampleFile.mimetype || 'audio/wav';
    } else if (req.body.sampleBase64 && typeof req.body.sampleBase64 === 'string') {
      sampleBuffer = Buffer.from(req.body.sampleBase64.replace(/^data:audio\/[\w+\-.]+;base64,/, ''), 'base64');
    }

    if (!sampleBuffer || sampleBuffer.length < 500) {
      res.status(400).json({ error: 'Valid voice audio recording or file upload is required to preview replication.' });
      return;
    }

    let consentBuffer: Buffer | undefined;
    let consentMimeType = 'audio/wav';
    if (consentFile) {
      consentBuffer = consentFile.buffer;
      consentMimeType = consentFile.mimetype || 'audio/wav';
    } else if (req.body.consentBase64 && typeof req.body.consentBase64 === 'string') {
      consentBuffer = Buffer.from(req.body.consentBase64.replace(/^data:audio\/[\w+\-.]+;base64,/, ''), 'base64');
    }

    if (!providerManager.isCloningConfigured()) {
      res.status(400).json({
        error: 'Google Gemini voice replication requires GEMINI_API_KEY to be configured on the server.'
      });
      return;
    }

    const preview = await providerManager.previewVoiceClone({
      name: typeof name === 'string' && name.trim() ? name.trim() : 'Preview Voice',
      sampleBuffer,
      mimeType,
      consentBuffer,
      consentMimeType,
      description: typeof description === 'string' ? description.trim() : '',
      previewText: typeof previewText === 'string' ? previewText.trim() : ''
    });

    if (consentBuffer && consentBuffer.length >= 500) {
      if (verifiedClonePreviewCache.size > 50) {
        const oldestKey = verifiedClonePreviewCache.keys().next().value;
        if (oldestKey) verifiedClonePreviewCache.delete(oldestKey);
      }
      verifiedClonePreviewCache.set(buildPreviewCacheKey(req.user!.id, sampleBuffer, consentBuffer), {
        wavBuffer: preview.wavBuffer,
        responseId: preview.responseId,
        model: preview.model,
        expiresAt: Date.now() + 15 * 60 * 1000
      });
    }

    res.json({
      previewAudioDataUrl: `data:audio/wav;base64,${preview.wavBuffer.toString('base64')}`,
      durationSeconds: preview.durationSeconds,
      model: preview.model,
      responseId: preview.responseId
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Voice replication preview failed' });
  }
});

app.post('/api/cloning/create', requireAuth, cloningUpload, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      name,
      language = 'English',
      accent = 'Custom',
      gender = 'neutral',
      description = '',
      consentConfirmed,
      legalOwnerConfirmed
    } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Voice clone name is required' });
      return;
    }

    const allowedGenders = ['male', 'female', 'neutral'];
    const safeGender = allowedGenders.includes(gender) ? (gender as 'male' | 'female' | 'neutral') : 'neutral';

    if (consentConfirmed !== 'true' && consentConfirmed !== true) {
      res.status(400).json({ error: 'Explicit legal consent confirmation is required to clone a voice.' });
      return;
    }

    if (legalOwnerConfirmed !== 'true' && legalOwnerConfirmed !== true) {
      res.status(400).json({ error: 'You must declare that you own the voice rights or have explicit authorization.' });
      return;
    }

    const files = (req.files as Record<string, Express.Multer.File[]> | undefined) || {};
    const sampleFile = files.audioSample?.[0];
    const consentFile = files.consentSample?.[0];

    let sampleBuffer: Buffer | null = null;
    let mimeType = 'audio/wav';
    if (sampleFile) {
      sampleBuffer = sampleFile.buffer;
      mimeType = sampleFile.mimetype || 'audio/wav';
    } else if (req.body.sampleBase64 && typeof req.body.sampleBase64 === 'string') {
      sampleBuffer = Buffer.from(req.body.sampleBase64.replace(/^data:audio\/[\w+\-.]+;base64,/, ''), 'base64');
    }

    if (!sampleBuffer || sampleBuffer.length < 500) {
      res.status(400).json({ error: 'Valid voice audio recording or file upload is required (min 3-10 seconds recommended)' });
      return;
    }

    let consentBuffer: Buffer | undefined;
    let consentMimeType = 'audio/wav';
    if (consentFile) {
      consentBuffer = consentFile.buffer;
      consentMimeType = consentFile.mimetype || 'audio/wav';
    } else if (req.body.consentBase64 && typeof req.body.consentBase64 === 'string') {
      consentBuffer = Buffer.from(req.body.consentBase64.replace(/^data:audio\/[\w+\-.]+;base64,/, ''), 'base64');
    }

    if (!consentBuffer || consentBuffer.length < 500) {
      res.status(400).json({
        error: 'Voice-owner consent recording (audio file or microphone recording) is required for Google Gemini voice replication.'
      });
      return;
    }

    if (!providerManager.isCloningConfigured()) {
      res.status(400).json({
        error: 'Google Gemini voice replication requires GEMINI_API_KEY to be configured on the server.'
      });
      return;
    }

    const safeLang = typeof language === 'string' && language.trim() ? language.trim() : 'English';
    const safeAccent = typeof accent === 'string' && accent.trim() ? accent.trim() : 'Custom';
    const languageCode = inferLanguageCodeFromInputs(safeLang, safeAccent);

    const cacheKey = buildPreviewCacheKey(req.user!.id, sampleBuffer, consentBuffer);
    const cachedPreview = verifiedClonePreviewCache.get(cacheKey);
    const verifiedPreview =
      cachedPreview && cachedPreview.expiresAt > Date.now()
        ? {
            wavBuffer: cachedPreview.wavBuffer,
            responseId: cachedPreview.responseId,
            model: cachedPreview.model
          }
        : undefined;

    // Execute real Google Gemini voice replication (never fake voice IDs)
    const cloneResult = await providerManager.createVoiceClone({
      name: name.trim(),
      sampleBuffer,
      mimeType,
      consentBuffer,
      consentMimeType,
      languageCode,
      accent: safeAccent,
      gender: safeGender,
      description: typeof description === 'string' ? description.trim() : '',
      verifiedPreview
    });
    verifiedClonePreviewCache.delete(cacheKey);

    // Save normalized 24kHz 16-bit mono WAV files securely on disk
    const tokenSuffix = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
    const sampleFileName = `sample_${tokenSuffix}.wav`;
    const sampleFilePath = path.resolve(AUDIO_STORAGE_DIR, sampleFileName);
    if (!sampleFilePath.startsWith(AUDIO_STORAGE_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid sample path' });
      return;
    }
    fs.writeFileSync(sampleFilePath, cloneResult.normalizedSampleBuffer);

    let consentAudioUrl: string | undefined;
    if (cloneResult.normalizedConsentBuffer) {
      const consentFileName = `consent_${tokenSuffix}.wav`;
      const consentFilePath = path.resolve(AUDIO_STORAGE_DIR, consentFileName);
      if (consentFilePath.startsWith(AUDIO_STORAGE_DIR + path.sep)) {
        fs.writeFileSync(consentFilePath, cloneResult.normalizedConsentBuffer);
        consentAudioUrl = `/api/audio/${consentFileName}`;
      }
    }

    let replicatedPreviewUrl: string | undefined;
    if (cloneResult.previewAudioBuffer) {
      const previewFileName = `replicated_preview_${tokenSuffix}.wav`;
      const previewFilePath = path.resolve(AUDIO_STORAGE_DIR, previewFileName);
      if (previewFilePath.startsWith(AUDIO_STORAGE_DIR + path.sep)) {
        fs.writeFileSync(previewFilePath, cloneResult.previewAudioBuffer);
        replicatedPreviewUrl = `/api/audio/${previewFileName}`;
      }
    }

    const cloneId = `voice_clone_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const clonedRecord = db.addClonedVoice({
      id: cloneId,
      userId: req.user!.id,
      name: name.trim(),
      language: safeLang,
      accent: safeAccent,
      gender: safeGender,
      description: (typeof description === 'string' && description.trim()) || 'Authorized Google Gemini replicated voice',
      sampleAudioUrl: `/api/audio/${sampleFileName}`,
      consentAudioUrl,
      replicatedPreviewUrl,
      consentConfirmed: true,
      legalOwnerConfirmed: true,
      status: 'ready',
      provider: cloneResult.provider,
      providerVoiceId: cloneResult.providerVoiceId,
      replicationMode: cloneResult.replicationMode,
      model: cloneResult.model,
      createdAt: new Date().toISOString()
    });

    const voiceDefinition = db.getVoiceById(clonedRecord.id, req.user!.id);

    db.addAuditLog(req.user!.id, 'VOICE_CLONE_CREATED', {
      cloneId: clonedRecord.id,
      name: clonedRecord.name,
      provider: cloneResult.provider,
      providerVoiceId: cloneResult.providerVoiceId,
      replicationMode: cloneResult.replicationMode,
      model: cloneResult.model
    });

    res.json({
      clone: clonedRecord,
      voice: voiceDefinition,
      notice: cloneResult.notice
    });
  } catch (e: any) {
    res.status(400).json({ error: e.message || 'Voice cloning failed' });
  }
});

app.delete('/api/cloning/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const removed = db.deleteClonedVoice(req.params.id, req.user!.id);
    if (!removed) {
      res.status(404).json({ error: 'Cloned voice not found or unauthorized' });
      return;
    }

    await providerManager.deleteRemoteVoiceClone(removed.providerVoiceId, removed.replicationMode);

    for (const url of [removed.sampleAudioUrl, removed.consentAudioUrl, removed.replicatedPreviewUrl]) {
      if (url) {
        const base = path.basename(url);
        const resolved = path.resolve(AUDIO_STORAGE_DIR, base);
        if (resolved.startsWith(AUDIO_STORAGE_DIR + path.sep) && fs.existsSync(resolved)) {
          try {
            fs.unlinkSync(resolved);
          } catch {
            // ignore cleanup failure
          }
        }
      }
    }

    db.addAuditLog(req.user!.id, 'VOICE_CLONE_DELETED', {
      cloneId: removed.id,
      name: removed.name
    });

    res.json({ success: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 5. TEXT-TO-SPEECH & LONG-FORM JOBS
// ==========================================
app.post('/api/jobs/create', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { title, script, voiceId, projectId, speed, pitch } = req.body;

    if (!script || !script.trim()) {
      res.status(400).json({ error: 'Script text is required' });
      return;
    }

    if (!voiceId) {
      res.status(400).json({ error: 'Voice selection is required' });
      return;
    }

    const job = await jobQueue.submitJob({
      userId: req.user!.id,
      projectId,
      title: title || 'Voiceover Generation',
      script: script.trim(),
      voiceId,
      speed: typeof speed === 'number' ? speed : 1.0,
      pitch: typeof pitch === 'number' ? pitch : 1.0
    });

    res.json({ job });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.get('/api/jobs', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const jobs = db.getJobs(req.user!.id);
    res.json({ jobs });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/jobs/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const job = db.getJobById(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Generation job not found' });
      return;
    }

    // Only allow owner or admin
    if (job.userId !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    const chunks = db.getChunksByJobId(job.id);
    res.json({ job: { ...job, chunks } });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/jobs/:id/retry', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const updatedJob = await jobQueue.retryFailedChunks(req.params.id, req.user!.id);
    res.json({ job: updatedJob });
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

// ==========================================
// 6. USER PROJECTS
// ==========================================
app.get('/api/projects', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const projects = db.getProjects(req.user!.id);
    res.json({ projects });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/projects', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const { title, script, voiceId, language, speed, pitch } = req.body;
    const project = db.createProject({
      id: `proj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: req.user!.id,
      title: title || 'Untitled Project',
      script: script || '',
      voiceId: voiceId || 'ng_amina',
      language: language || 'Nigerian English',
      speed: speed || 1.0,
      pitch: pitch || 1.0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    res.json({ project });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.put('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const updated = db.updateProject(req.params.id, req.user!.id, req.body);
    if (!updated) {
      res.status(404).json({ error: 'Project not found' });
      return;
    }
    res.json({ project: updated });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/projects/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const success = db.deleteProject(req.params.id, req.user!.id);
    res.json({ success });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 7. PRICING & BUY CREDITS
// ==========================================
app.get('/api/pricing/packages', (req, res) => {
  try {
    const packages = db.getPackages().filter((p) => p.isActive);
    res.json({ packages });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/pricing/checkout', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { packageId, gateway = 'paystack', currency = 'USD' } = req.body;
    const result = await paymentManager.initializePayment({
      userId: req.user!.id,
      packageId,
      gateway,
      currency,
      email: req.user!.email
    });
    res.json(result);
  } catch (e: any) {
    res.status(400).json({ error: e.message });
  }
});

app.post('/api/pricing/verify', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { reference } = req.body;
    if (!reference) {
      res.status(400).json({ error: 'Transaction reference is required' });
      return;
    }
    const result = await paymentManager.verifyAndFulfillOrder(reference);
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/payments/webhook', async (req, res) => {
  try {
    const gateway = (req.query.gateway as 'paystack' | 'flutterwave') || 'paystack';
    const signature = (req.headers['x-paystack-signature'] as string) || (req.headers['verif-hash'] as string);
    await paymentManager.handleWebhook(gateway, req.body, signature);
    res.sendStatus(200);
  } catch (e: any) {
    console.error('Webhook error:', e);
    res.status(400).send(e.message);
  }
});

app.get('/api/usage/history', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const transactions = db.getTransactions(req.user!.id);
    const user = db.getUserById(req.user!.id);
    res.json({ transactions, creditBalance: user?.creditBalance || 0, isUnlimited: user?.isUnlimited });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 8. ADMINISTRATOR DASHBOARD ROUTES
// ==========================================
app.get('/api/admin/overview', requireAdmin, (req, res) => {
  try {
    const users = db.getUsers();
    const jobs = db.getJobs();
    const packages = db.getPackages();
    const orders = db.getOrders();
    const config = db.getConfig();

    const totalWords = jobs.reduce((sum, j) => sum + (j.wordCount || 0), 0);
    const completedJobs = jobs.filter((j) => j.status === 'completed');
    const failedJobs = jobs.filter((j) => j.status === 'failed');
    const totalRevenueUSD = orders.filter((o) => o.status === 'paid' && o.currency === 'USD').reduce((s, o) => s + o.amount, 0);
    const totalRevenueNGN = orders.filter((o) => o.status === 'paid' && o.currency === 'NGN').reduce((s, o) => s + o.amount, 0);

    res.json({
      totalUsers: users.length,
      totalJobs: jobs.length,
      completedJobs: completedJobs.length,
      failedJobs: failedJobs.length,
      totalWordsSynthesized: totalWords,
      totalOrders: orders.length,
      totalRevenueUSD,
      totalRevenueNGN,
      systemConfig: config,
      providers: providerManager.getAvailableProviders()
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/users', requireAdmin, (req, res) => {
  try {
    res.json({ users: db.getUsers() });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/users/:id/credits', requireAdmin, (req, res) => {
  try {
    const { amount, description = 'Admin adjustment' } = req.body;
    const result = db.adjustUserCredits(req.params.id, amount, 'admin_grant', description);
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/users/:id/unlimited', requireAdmin, (req: AuthenticatedRequest, res) => {
  try {
    const { isUnlimited } = req.body;
    const updated = db.updateUser(req.params.id, { isUnlimited: Boolean(isUnlimited) });
    db.addAuditLog(req.user?.id, 'TOGGLE_UNLIMITED_CREDITS', { targetUserId: req.params.id, isUnlimited });
    res.json({ user: updated });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/packages', requireAdmin, (req, res) => {
  try {
    res.json({ packages: db.getPackages() });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/packages', requireAdmin, (req, res) => {
  try {
    const pkgData = req.body;
    if (pkgData.id) {
      const updated = db.updatePackage(pkgData.id, pkgData);
      res.json({ package: updated });
    } else {
      res.status(400).json({ error: 'Package ID required' });
    }
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/settings', requireAdmin, (req, res) => {
  try {
    res.json({
      config: db.getConfig(),
      providers: providerManager.getAvailableProviders(),
      secretStatus: {
        gemini: Boolean(process.env.GEMINI_API_KEY),
        googleCloud: Boolean(db.getSecretKeys().googleCloudTtsApiKey),
        paystack: Boolean(db.getSecretKeys().paystackSecretKey),
        flutterwave: Boolean(db.getSecretKeys().flutterwaveSecretKey)
      }
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res) => {
  try {
    const updatedConfig = db.updateConfig(req.body);
    db.addAuditLog(req.user?.id, 'UPDATE_ADMIN_SETTINGS', { updatedKeys: Object.keys(req.body) });
    res.json({ config: updatedConfig });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/admin/audit-logs', requireAdmin, (req, res) => {
  try {
    res.json({ logs: db.getAuditLogs() });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// 9. VITE DEV SERVER / PRODUCTION STATIC
// ==========================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Global Voice Studio server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
});
