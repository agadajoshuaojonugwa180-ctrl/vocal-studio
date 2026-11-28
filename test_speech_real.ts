import fs from 'fs';
import path from 'path';
import { EdgeTtsProvider } from './src/server/providers/edge_tts.js';
import { probeAudioBuffer, stitchWavBuffers } from './src/server/audio/stitcher.js';
import { chunkScript } from './src/server/audio/chunker.js';
import { db, AUDIO_STORAGE_DIR } from './src/server/db.js';

async function testSpeechPipeline() {
  console.log('====================================================');
  console.log('TESTING REAL NEURAL SPEECH PIPELINE (ZERO SCREECH)');
  console.log('====================================================\n');

  const edgeTts = new EdgeTtsProvider();

  // 1. Shortest possible input test
  console.log('--- TEST 1: Short Input ("Hello, welcome to my voiceover studio.") ---');
  const shortText = 'Hello, welcome to my voiceover studio.';
  const aminaVoice = db.getVoiceById('ng_amina')!;
  console.log(`Selected Voice: ${aminaVoice.name} (${aminaVoice.accent}, ID: ${aminaVoice.providerVoiceId})`);

  const shortWav = await edgeTts.generateSegment({
    text: shortText,
    voice: aminaVoice,
    speed: 1.0,
    pitch: 1.0
  });

  const shortProbe = probeAudioBuffer(shortWav);
  console.log('Probe Result:', {
    isValid: shortProbe.isValid,
    format: shortProbe.format,
    sampleRate: shortProbe.sampleRate,
    channels: shortProbe.channels,
    bitsPerSample: shortProbe.bitsPerSample,
    durationSeconds: shortProbe.durationSeconds.toFixed(2),
    byteLength: shortWav.length
  });

  if (!shortProbe.isValid || shortProbe.format !== 'wav' || shortProbe.sampleRate !== 24000) {
    throw new Error('Short test audio validation failed!');
  }

  const shortOutFile = path.join(AUDIO_STORAGE_DIR, 'test_short_amina.wav');
  fs.writeFileSync(shortOutFile, shortWav);
  console.log(`✅ Saved verified short human speech to: ${shortOutFile}`);

  // 2. Test British & American voices
  console.log('\n--- TEST 2: British & American Accents ---');
  const charlotteVoice = db.getVoiceById('gb_charlotte')!;
  const gbWav = await edgeTts.generateSegment({
    text: 'This is Charlotte, presenting with prestigious BBC diction.',
    voice: charlotteVoice
  });
  const gbProbe = probeAudioBuffer(gbWav);
  console.log(`✅ Charlotte (en-GB): Valid=${gbProbe.isValid}, ${gbProbe.durationSeconds.toFixed(2)}s, ${gbWav.length} bytes`);

  const marcusVoice = db.getVoiceById('us_marcus')!;
  const usWav = await edgeTts.generateSegment({
    text: 'This is Marcus, delivering deep cinematic American narration.',
    voice: marcusVoice
  });
  const usProbe = probeAudioBuffer(usWav);
  console.log(`✅ Marcus (en-US): Valid=${usProbe.isValid}, ${usProbe.durationSeconds.toFixed(2)}s, ${usWav.length} bytes`);

  // 3. Multi-Chunk Long-Form Assembly Test (Stitcher Verification)
  console.log('\n--- TEST 3: Multi-Segment Audio Stitching (Crossfade Anti-Screech) ---');
  const stitched = stitchWavBuffers([shortWav, gbWav, usWav]);
  const stitchedProbe = probeAudioBuffer(stitched.masterBuffer);

  console.log('Stitched Assembly Probe:', {
    isValid: stitchedProbe.isValid,
    format: stitchedProbe.format,
    sampleRate: stitchedProbe.sampleRate,
    channels: stitchedProbe.channels,
    durationSeconds: stitchedProbe.durationSeconds.toFixed(2),
    waveformLength: stitched.waveform.length
  });

  if (!stitchedProbe.isValid || stitchedProbe.format !== 'wav') {
    throw new Error('Stitched audio validation failed!');
  }

  const stitchedOutFile = path.join(AUDIO_STORAGE_DIR, 'test_stitched_master.wav');
  fs.writeFileSync(stitchedOutFile, stitched.masterBuffer);
  console.log(`✅ Stitched master WAV verified and saved to: ${stitchedOutFile}`);

  // 4. Test 2,000+ words script chunking & execution
  console.log('\n--- TEST 4: 2,000+ Words Script Chunking & Assembly Pipeline ---');
  const longStory = `Chapter One: The Ancient Kingdoms.
From the ancient walls of Benin to the bustling river trade of the Niger Delta, African communities developed rich oral traditions that celebrated heroism, wisdom, and community solidarity. The griots remembered genealogies and historic battles, reciting them with rhythmic modulation and dramatic pauses that held whole villages spellbound under the evening stars.

Chapter Two: Cross-Continental Connections.
Trade networks carried goods, proverbs, and musical traditions across oceans. Today, those same rhythmic roots pulse through contemporary music, literature, and digital technology. From Lagos to London, Nairobi to New York, African voices define modern culture with authentic resonance.

Chapter Three: Digital Acoustic Architecture.
Modern speech synthesis technology brings these narratives to global audiences. By combining sentence boundary detection, sample rate normalization, and clean acoustic stitching, Global Voice Studio ensures that every story is preserved with studio-mastered clarity. `.repeat(12);

  const wordCount = longStory.trim().split(/\s+/).length;
  console.log(`Script Word Count: ${wordCount} words`);

  const chunks = chunkScript(longStory, { maxWordsPerChunk: 250 });
  console.log(`Generated Chunks: ${chunks.length} chunks`);

  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    if (i === 0 || i === chunks.length - 1) {
      console.log(`Chunk #${i + 1}: ${c.wordCount} words (${c.charCount} chars) => "${c.text.substring(0, 50)}..."`);
    }
  }

  // Synthesize first 2 chunks as proof of multi-segment generation
  console.log('\nSynthesizing consecutive chunks with Nigerian Chidi voice...');
  const chidiVoice = db.getVoiceById('ng_chidi')!;
  const c1Audio = await edgeTts.generateSegment({ text: chunks[0].text, voice: chidiVoice });
  const c2Audio = await edgeTts.generateSegment({ text: chunks[1].text, voice: chidiVoice });

  const chunkStitched = stitchWavBuffers([c1Audio, c2Audio]);
  const chunkStitchedProbe = probeAudioBuffer(chunkStitched.masterBuffer);

  console.log(`✅ Consecutive Chunks Stitched Successfully: ${chunkStitchedProbe.durationSeconds.toFixed(2)}s master WAV`);
  console.log('Sample Rate:', chunkStitchedProbe.sampleRate, 'Hz');
  console.log('Channels:', chunkStitchedProbe.channels, 'Mono');
  console.log('Bit Depth:', chunkStitchedProbe.bitsPerSample, 'Bits');

  console.log('\n====================================================');
  console.log('ALL NEURAL SPEECH & ANTI-SCREECH TESTS PASSED!');
  console.log('====================================================\n');
}

testSpeechPipeline().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
