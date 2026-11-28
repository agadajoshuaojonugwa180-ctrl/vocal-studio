import fs from 'fs';
import path from 'path';
import { db, AUDIO_STORAGE_DIR } from '../db.js';
import { chunkScript } from './chunker.js';
import { stitchWavBuffers, probeAudioBuffer, convertWavToMp3 } from './stitcher.js';
import { providerManager } from '../providers/manager.js';
import { GenerationJob, GenerationChunk } from '../../types/index.js';

class JobQueue {
  private activeJobs: Set<string> = new Set();

  /**
   * Enqueues and starts background generation for a script.
   */
  public async submitJob(options: {
    userId: string;
    projectId?: string;
    title: string;
    script: string;
    voiceId: string;
    speed?: number;
    pitch?: number;
  }): Promise<GenerationJob> {
    const { userId, projectId, title, script, voiceId, speed = 1.0, pitch = 1.0 } = options;

    const voice = db.getVoiceById(voiceId, userId);
    if (!voice) {
      throw new Error(`Selected voice '${voiceId}' is unavailable or not authorized for this account`);
    }

    const config = db.getConfig();
    const words = script.trim().split(/\s+/).filter(Boolean).length;
    const chars = script.length;

    if (words > config.maxWordsPerJob) {
      throw new Error(`Script exceeds maximum allowed word count (${config.maxWordsPerJob} words). Current: ${words} words.`);
    }

    // Estimate credit cost
    const creditsRequired = Math.max(10, Math.ceil(chars / 100) * config.creditCostPer100Chars);

    // Verify credits or unlimited privilege
    const user = db.getUserById(userId);
    if (!user) throw new Error('User not found');
    if (!user.isUnlimited && user.creditBalance < creditsRequired) {
      throw new Error(`Insufficient credits. Required: ${creditsRequired}, Available: ${user.creditBalance}. Please buy credits to proceed.`);
    }

    // Perform intelligent chunking
    const textChunks = chunkScript(script, { maxWordsPerChunk: 250, maxCharsPerChunk: 1500 });
    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const initialChunks: GenerationChunk[] = textChunks.map((tc) => ({
      id: `chk_${jobId}_${tc.index}`,
      jobId,
      chunkIndex: tc.index,
      text: tc.text,
      wordCount: tc.wordCount,
      charCount: tc.charCount,
      status: 'pending',
      retryCount: 0
    }));

    // Deduct credits up front (refundable on total failure)
    const creditResult = db.adjustUserCredits(
      userId,
      -creditsRequired,
      'generation',
      `Voiceover generation: "${title.substring(0, 30)}..." (${words} words)`,
      jobId
    );

    if (!creditResult.success && !user.isUnlimited) {
      throw new Error(creditResult.error || 'Failed to authorize credits for generation');
    }

    const newJob: GenerationJob = {
      id: jobId,
      userId,
      projectId,
      title: title || 'Untitled Voiceover',
      script,
      voiceId,
      voiceName: voice.name,
      language: voice.language,
      speed,
      pitch,
      status: 'pending',
      progress: 0,
      totalChunks: initialChunks.length,
      completedChunks: 0,
      failedChunks: 0,
      audioFormat: 'wav',
      wordCount: words,
      charCount: chars,
      creditsCharged: creditsRequired,
      chunks: initialChunks,
      createdAt: new Date().toISOString()
    };

    db.createJob(newJob);
    for (const c of initialChunks) {
      db.createChunk(c);
    }

    // Launch background processor asynchronously
    this.processJobInBackground(jobId).catch((err) => {
      console.error(`Error processing job ${jobId}:`, err);
    });

    return newJob;
  }

  /**
   * Retries only failed chunks of a job without regenerating successful chunks.
   */
  public async retryFailedChunks(jobId: string, userId: string): Promise<GenerationJob> {
    const job = db.getJobById(jobId);
    if (!job) throw new Error('Job not found');
    if (job.userId !== userId) throw new Error('Unauthorized');

    const chunks = db.getChunksByJobId(jobId);
    const failedChunks = chunks.filter((c) => c.status === 'failed');

    if (failedChunks.length === 0) {
      throw new Error('No failed chunks to retry for this job');
    }

    for (const c of failedChunks) {
      db.updateChunk(c.id, {
        status: 'pending',
        error: undefined,
        retryCount: (c.retryCount || 0) + 1
      });
    }

    db.updateJob(jobId, {
      status: 'processing',
      failedChunks: 0,
      error: undefined
    });

    this.processJobInBackground(jobId).catch((err) => {
      console.error(`Error in retry processing for job ${jobId}:`, err);
    });

    return db.getJobById(jobId)!;
  }

  /**
   * Main asynchronous background worker for a job.
   */
  private async processJobInBackground(jobId: string) {
    if (this.activeJobs.has(jobId)) return;
    this.activeJobs.add(jobId);

    try {
      const job = db.getJobById(jobId);
      if (!job) return;

      db.updateJob(jobId, { status: 'processing' });
      const voice = db.getVoiceById(job.voiceId, job.userId);
      if (!voice) {
        db.updateJob(jobId, { status: 'failed', error: 'Voice configuration not found or unauthorized' });
        return;
      }

      const chunks = db.getChunksByJobId(jobId);
      const chunkBuffers: (Buffer | null)[] = new Array(chunks.length).fill(null);

      // Load already completed chunks from disk
      for (const chunk of chunks) {
        if (chunk.status === 'completed' && chunk.audioUrl) {
          const chunkFileName = path.basename(chunk.audioUrl);
          const chunkFilePath = path.join(AUDIO_STORAGE_DIR, chunkFileName);
          if (fs.existsSync(chunkFilePath)) {
            chunkBuffers[chunk.chunkIndex] = fs.readFileSync(chunkFilePath);
          }
        }
      }

      // Process pending chunks sequentially or with controlled pause to respect rate limits
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (chunkBuffers[i] !== null) {
          // Already generated
          continue;
        }

        db.updateChunk(chunk.id, { status: 'processing' });

        let success = false;
        let lastError = '';

        // Up to 3 retries per chunk
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const audioBuffer = await providerManager.generateSegment({
              text: chunk.text,
              voice,
              speed: job.speed,
              pitch: job.pitch
            });

            const probe = probeAudioBuffer(audioBuffer);
            if (!probe.isValid) {
              throw new Error(`Audio validation failed: ${probe.error}`);
            }

            // Save chunk audio file
            const chunkFileName = `${jobId}_chunk_${chunk.chunkIndex}.wav`;
            const chunkFilePath = path.join(AUDIO_STORAGE_DIR, chunkFileName);
            fs.writeFileSync(chunkFilePath, audioBuffer);

            chunkBuffers[i] = audioBuffer;
            success = true;

            db.updateChunk(chunk.id, {
              status: 'completed',
              audioUrl: `/api/audio/${chunkFileName}`,
              duration: probe.durationSeconds,
              error: undefined
            });

            break;
          } catch (e: any) {
            lastError = e.message || 'Generation failed';
            console.warn(`Job ${jobId} chunk ${chunk.chunkIndex} attempt ${attempt} failed:`, lastError);
            if (lastError.includes('daily request quota')) {
              break;
            }
            if (attempt < 3) {
              const isRateLimit = lastError.includes('429') || lastError.toLowerCase().includes('rate limit');
              const backoffMs = isRateLimit ? attempt * 15000 : attempt * 400;
              await new Promise((r) => setTimeout(r, backoffMs));
            }
          }
        }

        if (!success) {
          db.updateChunk(chunk.id, {
            status: 'failed',
            error: lastError
          });
        }

        // Update overall job progress
        const currentChunks = db.getChunksByJobId(jobId);
        const completedCount = currentChunks.filter((c) => c.status === 'completed').length;
        const failedCount = currentChunks.filter((c) => c.status === 'failed').length;
        const progress = Math.round((completedCount / currentChunks.length) * 100);

        db.updateJob(jobId, {
          progress,
          completedChunks: completedCount,
          failedChunks: failedCount,
          chunks: currentChunks
        });

        // Controlled inter-chunk pacing to respect neural provider rate limits
        await new Promise((r) => setTimeout(r, 600));
      }

      // Check if all chunks completed
      const finalChunks = db.getChunksByJobId(jobId);
      const allCompleted = finalChunks.every((c) => c.status === 'completed');

      if (allCompleted) {
        // Assemble master audio file through stitcher
        try {
          const validBuffers = chunkBuffers.filter((b): b is Buffer => b !== null);
          const { masterBuffer, duration, waveform } = stitchWavBuffers(validBuffers);

          const masterFileName = `${jobId}_master.wav`;
          const masterFilePath = path.join(AUDIO_STORAGE_DIR, masterFileName);
          fs.writeFileSync(masterFilePath, masterBuffer);

          // Generate and save broadcast-optimized MP3 file (192 kbps high fidelity)
          let masterMp3FileName: string | undefined;
          let mp3ByteCount: number | undefined;

          try {
            const masterMp3Buffer = convertWavToMp3(masterBuffer, 192, {
              title: job.title || 'Global Voice Studio Narration',
              artist: job.voiceName || 'Global Voice Studio',
              album: 'Global Voice Studio Narration'
            });
            masterMp3FileName = `${jobId}_master.mp3`;
            const masterMp3FilePath = path.join(AUDIO_STORAGE_DIR, masterMp3FileName);
            fs.writeFileSync(masterMp3FilePath, masterMp3Buffer);
            mp3ByteCount = masterMp3Buffer.length;
            console.log(`[JobQueue] Master MP3 generated and saved: ${masterMp3FileName} (${mp3ByteCount} bytes)`);
          } catch (mp3Err) {
            console.warn(`[JobQueue] MP3 encoding notice for job ${jobId}:`, mp3Err);
          }

          db.updateJob(jobId, {
            status: 'completed',
            progress: 100,
            audioUrl: `/api/audio/${masterFileName}`,
            mp3Url: masterMp3FileName ? `/api/audio/${masterMp3FileName}` : undefined,
            audioDuration: duration,
            fileSizes: {
              wavBytes: masterBuffer.length,
              mp3Bytes: mp3ByteCount
            },
            waveform,
            completedAt: new Date().toISOString(),
            chunks: finalChunks
          });
        } catch (assemblyError: any) {
          console.error(`Job ${jobId} audio assembly error:`, assemblyError);
          db.updateJob(jobId, {
            status: 'failed',
            error: `Audio assembly failed: ${assemblyError.message}`
          });
        }
      } else {
        // Some chunks failed
        const failedList = finalChunks.filter((c) => c.status === 'failed');
        db.updateJob(jobId, {
          status: 'failed',
          error: `${failedList.length} of ${finalChunks.length} segments failed. You can retry failed segments without losing completed audio.`
        });
      }
    } finally {
      this.activeJobs.delete(jobId);
    }
  }
}

export const jobQueue = new JobQueue();
