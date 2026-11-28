import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { SpeechProvider, GenerateSegmentOptions, VoiceClonePayload, VoiceCloneResult } from './types.js';
import { AUDIO_STORAGE_DIR } from '../db.js';
import { normalizeAudioToWav24kMono, probeAudioBuffer } from '../audio/stitcher.js';

export class GeminiTtsProvider implements SpeechProvider {
  id = 'gemini_tts';
  name = 'Google Gemini 3.8 Native Speech & Voice Replication';

  private getClient(): GoogleGenAI | null {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });
  }

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY);
  }

  private readStoredAudioBase64(audioUrl?: string): string | undefined {
    if (!audioUrl) return undefined;
    const baseName = path.basename(audioUrl);
    const resolved = path.resolve(AUDIO_STORAGE_DIR, baseName);
    if (!resolved.startsWith(AUDIO_STORAGE_DIR + path.sep) || !fs.existsSync(resolved)) {
      return undefined;
    }
    return fs.readFileSync(resolved).toString('base64');
  }

  private formatGeminiError(err: any, fallbackPrefix = 'Google Gemini speech request failed'): string {
    const raw = String(err?.message || err || '');
    let message = raw;
    let code = err?.status;
    let status = '';
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        message = parsed.error.message || raw;
        code = parsed.error.code || code;
        status = parsed.error.status || '';
      }
    } catch {
      // Raw text error
    }

    if (code === 429 || status === 'RESOURCE_EXHAUSTED' || message.includes('exceeded your current quota')) {
      if (
        raw.includes('PerDay') ||
        raw.includes('FreeTier') ||
        message.toLowerCase().includes('per day') ||
        message.toLowerCase().includes('free tier')
      ) {
        return 'Google Gemini voice replication (gemini-3.8-flash-tts) Free Tier daily request quota has been reached. Upgrade the Google AI project to Paid Quota Tier 1+ at https://ai.dev/rate-limit or retry after the daily reset.';
      }
      return 'Google Gemini TTS rate limit reached (HTTP 429). Please wait a moment and try again, or upgrade your Gemini API quota tier.';
    }

    if (code === 403 || status === 'PERMISSION_DENIED' || message.includes('Paid Quota Tier')) {
      return `Google Gemini voice replication permission requirement: ${message}`;
    }

    return `${fallbackPrefix}: ${message}`;
  }

  private extractAudioBufferFromResponse(response: any): Buffer {
    const parts = response?.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      if (part?.inlineData?.data) {
        return Buffer.from(part.inlineData.data, 'base64');
      }
    }
    const textFallback = parts.map((p: any) => p?.text).filter(Boolean).join(' ');
    throw new Error(`Gemini TTS did not return audio data. Response: ${textFallback || 'empty'}`);
  }

  /**
   * Previews a replicated voice using Google's native Gemini 3.8 Flash TTS ReplicatedVoiceConfig
   * before saving the voice clone to the user's library.
   */
  async previewReplicatedVoice(payload: VoiceClonePayload): Promise<{
    wavBuffer: Buffer;
    durationSeconds: number;
    responseId: string;
    model: string;
  }> {
    const ai = this.getClient();
    if (!ai) {
      throw new Error(
        'Google Gemini voice replication requires GEMINI_API_KEY to be configured on the server.'
      );
    }

    const { wavBuffer: normalizedSample, durationSeconds: sampleDuration } = await normalizeAudioToWav24kMono(
      payload.sampleBuffer,
      payload.mimeType
    );

    if (sampleDuration < 1.5) {
      throw new Error(`Voice sample is too short (${sampleDuration.toFixed(1)}s). Please provide at least 3–10 seconds of clear speech.`);
    }

    let consentBase64: string | undefined;
    if (payload.consentBuffer && payload.consentBuffer.length > 100) {
      const { wavBuffer: normalizedConsent } = await normalizeAudioToWav24kMono(
        payload.consentBuffer,
        payload.consentMimeType || payload.mimeType
      );
      consentBase64 = normalizedConsent.toString('base64');
    }

    const previewText =
      payload.previewText?.trim() ||
      `Hello! I am ${payload.name || 'your cloned voice'}. This is a preview of my replicated Google Gemini voice on Global Voice Studio.`;

    console.log(
      `[Gemini Voice Replication] Generating live preview via gemini-3.8-flash-tts (sample=${sampleDuration.toFixed(2)}s, hasConsent=${Boolean(consentBase64)})`
    );

    let response: any;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [{ text: previewText }]
          }
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              replicatedVoiceConfig: {
                mimeType: 'audio/wav',
                voiceSampleAudio: normalizedSample.toString('base64'),
                ...(consentBase64 ? { consentAudio: consentBase64 } : {})
              }
            }
          }
        }
      });
    } catch (err: any) {
      throw new Error(this.formatGeminiError(err, 'Google Gemini voice replication preview failed'));
    }

    const wavBuffer = this.extractAudioBufferFromResponse(response);
    const probe = probeAudioBuffer(wavBuffer);
    if (!probe.isValid) {
      throw new Error(`Gemini replicated voice preview returned invalid audio: ${probe.error}`);
    }

    const responseId = response.responseId || `gemini_rep_${Date.now()}`;
    const model = response.modelVersion || 'gemini-3.8-flash-tts';
    console.log(`[Gemini Voice Replication] Preview generated: ${probe.durationSeconds.toFixed(2)}s WAV (${probe.sampleRate}Hz), responseId=${responseId}`);

    return {
      wavBuffer,
      durationSeconds: probe.durationSeconds,
      responseId,
      model
    };
  }

  /**
   * Creates a replicated voice using Google's official Gemini voice replication APIs:
   * 1. Attempts Google's stored Voices API (`ai.voices.create` with type `'replicated'` & consent_audio) when Paid Tier 1+ is active.
   * 2. If Google Voices API returns 403 Paid Quota Tier 1 required, verifies and activates native
   *    `gemini-3.8-flash-tts` `replicatedVoiceConfig` replication with real consent + sample WAVs.
   */
  async createVoiceClone(payload: VoiceClonePayload): Promise<VoiceCloneResult> {
    const ai = this.getClient();
    if (!ai) {
      throw new Error(
        'Google Gemini voice replication requires GEMINI_API_KEY to be configured on the server.'
      );
    }

    if (!payload.consentBuffer || payload.consentBuffer.length < 100) {
      throw new Error(
        'Voice-owner consent recording is required for Google Gemini voice replication.'
      );
    }

    const { wavBuffer: normalizedSample, durationSeconds: sampleDuration } = await normalizeAudioToWav24kMono(
      payload.sampleBuffer,
      payload.mimeType
    );
    if (sampleDuration < 1.5) {
      throw new Error(`Voice sample is too short (${sampleDuration.toFixed(1)}s). Please provide at least 3–10 seconds of clear speech.`);
    }

    const { wavBuffer: normalizedConsent, durationSeconds: consentDuration } = await normalizeAudioToWav24kMono(
      payload.consentBuffer,
      payload.consentMimeType || payload.mimeType
    );
    if (consentDuration < 1.0) {
      throw new Error(`Consent recording is too short (${consentDuration.toFixed(1)}s). Please record a full consent statement.`);
    }

    const sampleB64 = normalizedSample.toString('base64');
    const consentB64 = normalizedConsent.toString('base64');

    // Step 1: Attempt Google Voices API (`ai.voices.create`) for Google-managed voice ID
    try {
      console.log(`[Gemini Voice Replication] Attempting Google Voices API create (store=true) for "${payload.name}"`);
      const created = await ai.voices.create({
        store: true,
        voice: {
          type: 'replicated',
          display_name: payload.name,
          gender: payload.gender || 'neutral',
          language_code: payload.languageCode || 'en-US',
          accent: payload.accent || 'Custom',
          description: payload.description || 'Authorized Google Gemini replicated voice',
          replicated: {
            source_audio: { data: sampleB64, mime_type: 'audio/wav' },
            consent_audio: { data: consentB64, mime_type: 'audio/wav' }
          }
        }
      });

      if (created?.id) {
        let previewAudioBuffer: Buffer | undefined;
        if (created.sample_audio?.data) {
          const candidate = Buffer.from(created.sample_audio.data, 'base64');
          if (probeAudioBuffer(candidate).isValid) {
            previewAudioBuffer = candidate;
          }
        }

        if (!previewAudioBuffer) {
          const previewInteraction = await ai.interactions.create({
            model: 'gemini-3.8-flash-tts',
            input: `Hello! I am ${payload.name}. My voice has been created with Google Gemini native voice replication.`,
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: payload.languageCode || 'en-US',
                  voice: created.id
                }
              ]
            }
          });
          if (previewInteraction.output_audio?.data) {
            const candidate = Buffer.from(previewInteraction.output_audio.data, 'base64');
            if (probeAudioBuffer(candidate).isValid) {
              previewAudioBuffer = candidate;
            }
          }
        }

        console.log(`[Gemini Voice Replication] Created Google stored voice ID: ${created.id}`);
        return {
          providerVoiceId: created.id,
          replicationMode: 'voices_api',
          model: created.model || 'gemini-3.8-flash-tts',
          previewAudioBuffer,
          normalizedSampleBuffer: normalizedSample,
          normalizedConsentBuffer: normalizedConsent,
          description: payload.description
        };
      }
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isTierLimitation =
        err?.status === 403 ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('Paid Quota Tier');

      if (!isTierLimitation) {
        throw new Error(this.formatGeminiError(err, 'Google Gemini voice replication failed'));
      }
      console.warn('[Gemini Voice Replication] Stored Voices API requires Paid Quota Tier 1+; activating native gemini-3.8-flash-tts ReplicatedVoiceConfig mode:', msg);
    }

    // Step 2: Native gemini-3.8-flash-tts ReplicatedVoiceConfig verification & preview synthesis.
    // Reuse a verified preview from the exact same sample + consent audio if already run in this session
    // so Free Tier users don't consume two daily gemini-3.8-flash-tts requests per voice clone.
    let preview: { wavBuffer: Buffer; responseId: string; model: string };
    if (payload.verifiedPreview && probeAudioBuffer(payload.verifiedPreview.wavBuffer).isValid) {
      preview = payload.verifiedPreview;
      console.log(`[Gemini Voice Replication] Reusing verified preview responseId=${preview.responseId} for "${payload.name}"`);
    } else {
      preview = await this.previewReplicatedVoice({
        ...payload,
        sampleBuffer: normalizedSample,
        mimeType: 'audio/wav',
        consentBuffer: normalizedConsent,
        consentMimeType: 'audio/wav',
        previewText: `Hello! I am ${payload.name}. This is my replicated Google Gemini voice ready for studio narration.`
      });
    }

    return {
      providerVoiceId: preview.responseId,
      replicationMode: 'replicated_voice_config',
      model: preview.model,
      previewAudioBuffer: preview.wavBuffer,
      normalizedSampleBuffer: normalizedSample,
      normalizedConsentBuffer: normalizedConsent,
      notice:
        'Voice replicated with Google Gemini 3.8 Flash (ReplicatedVoiceConfig). Note: Server-side Google Voices registry (ai.voices.create) requires Paid Quota Tier 1+, so your verified 24kHz voice & consent recordings are stored locally in your workspace and sent securely to gemini-3.8-flash-tts on every synthesis.',
      description: payload.description
    };
  }

  async deleteRemoteVoice(providerVoiceId?: string, replicationMode?: string): Promise<void> {
    if (replicationMode !== 'voices_api' || !providerVoiceId) return;
    const ai = this.getClient();
    if (!ai) return;
    try {
      const resourceId = providerVoiceId.startsWith('voices/') ? providerVoiceId : `voices/${providerVoiceId}`;
      await ai.voices.delete(resourceId);
      console.log(`[Gemini Voice Replication] Deleted remote Google voice ${resourceId}`);
    } catch (e: any) {
      console.warn('[Gemini Voice Replication] Remote voice delete note:', e?.message || e);
    }
  }

  async generateSegment(options: GenerateSegmentOptions): Promise<Buffer> {
    const ai = this.getClient();
    if (!ai) {
      throw new Error('GEMINI_API_KEY environment variable is not set on the server');
    }

    const { text, voice } = options;

    // Cloned voice synthesis via native Google Gemini voice replication
    if (voice.isCloned) {
      if (voice.replicationMode === 'voices_api' && voice.providerVoiceId) {
        console.log(
          `[Gemini TTS Clone] Synthesizing via Google stored voiceId="${voice.providerVoiceId}" (gemini-3.8-flash-tts), words=${text.split(/\s+/).length}`
        );
        let interaction: any;
        try {
          interaction = await ai.interactions.create({
            model: voice.model || 'gemini-3.8-flash-tts',
            input: [
              {
                type: 'text',
                text,
                ...(voice.description
                  ? { annotations: [{ type: 'speech_metadata', style: voice.description }] }
                  : {})
              }
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: voice.languageCode || 'en-US',
                  voice: voice.providerVoiceId
                }
              ]
            }
          });
        } catch (err: any) {
          throw new Error(this.formatGeminiError(err, 'Google Gemini cloned voice synthesis failed'));
        }

        const base64Audio = interaction.output_audio?.data;
        if (!base64Audio) {
          throw new Error('Google Gemini TTS did not return audio data for cloned voice.');
        }
        const audioBuffer = Buffer.from(base64Audio, 'base64');
        const probe = probeAudioBuffer(audioBuffer);
        if (!probe.isValid) {
          throw new Error(`Gemini cloned voice returned invalid audio: ${probe.error}`);
        }
        return audioBuffer;
      }

      // Native inline ReplicatedVoiceConfig using the user's stored 24kHz WAV reference + consent audio
      const sampleBase64 = this.readStoredAudioBase64(voice.sampleAudioUrl);
      if (!sampleBase64) {
        throw new Error(
          `Reference voice audio sample for cloned voice "${voice.name}" could not be found on disk. Please re-clone the voice.`
        );
      }
      const consentBase64 = this.readStoredAudioBase64(voice.consentAudioUrl);

      console.log(
        `[Gemini TTS Clone] Synthesizing via gemini-3.8-flash-tts ReplicatedVoiceConfig for "${voice.name}", words=${text.split(/\s+/).length}`
      );

      let response: any;
      try {
        response = await ai.models.generateContent({
          model: voice.model || 'gemini-3.8-flash-tts',
          contents: [
            {
              role: 'user',
              parts: [{ text }]
            }
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                replicatedVoiceConfig: {
                  mimeType: 'audio/wav',
                  voiceSampleAudio: sampleBase64,
                  ...(consentBase64 ? { consentAudio: consentBase64 } : {})
                }
              }
            }
          }
        });
      } catch (err: any) {
        throw new Error(this.formatGeminiError(err, 'Google Gemini replicated voice synthesis failed'));
      }

      const audioBuffer = this.extractAudioBufferFromResponse(response);
      const probe = probeAudioBuffer(audioBuffer);
      if (!probe.isValid) {
        throw new Error(`Gemini replicated voice synthesis returned invalid audio: ${probe.error}`);
      }
      console.log(
        `[Gemini TTS Clone] Success: Generated ${probe.durationSeconds.toFixed(2)}s WAV (${probe.sampleRate}Hz, ${audioBuffer.length} bytes)`
      );
      return audioBuffer;
    }

    // Prebuilt fallback synthesis for non-cloned voices
    let voiceName = 'Kore';
    if (voice.gender === 'male') {
      voiceName = voice.id.includes('chidi') || voice.id.includes('marcus') ? 'Puck' : 'Charon';
    } else {
      voiceName = voice.id.includes('charlotte') ? 'Aoede' : 'Kore';
    }

    console.log(
      `[Gemini TTS] Requesting speech from gemini-3.8-flash-lite-tts: voiceName="${voiceName}", words=${text.split(/\s+/).length}`
    );

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text,
              speechMetadata: {
                style: voice.description || 'Clear, natural, professional speaker'
              }
            }
          ]
        }
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    });

    const audioBuffer = this.extractAudioBufferFromResponse(response);
    const probe = probeAudioBuffer(audioBuffer);

    if (!probe.isValid) {
      throw new Error(`Gemini TTS did not return valid audio: ${probe.error}`);
    }

    console.log(
      `[Gemini TTS] Success: Generated ${probe.durationSeconds.toFixed(2)}s WAV (${probe.sampleRate}Hz, ${audioBuffer.length} bytes)`
    );
    return audioBuffer;
  }
}
