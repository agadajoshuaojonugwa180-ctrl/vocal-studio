import { chunkScript } from './src/server/audio/chunker.js';
import {
  probeAudioBuffer,
  createWavHeader,
  stitchWavBuffers,
  resamplePcm16
} from './src/server/audio/stitcher.js';
import { db } from './src/server/db.js';
import { providerManager } from './src/server/providers/manager.js';
import { jobQueue } from './src/server/audio/jobQueue.js';
import { paymentManager } from './src/server/payments/gateways.js';

async function runTestSuite() {
  console.log('====================================================');
  console.log('GLOBAL VOICE STUDIO: AUTOMATED INTEGRITY TEST SUITE');
  console.log('====================================================\n');

  let passedTests = 0;
  let totalTests = 0;

  function assert(condition: boolean, testName: string, detail: string = '') {
    totalTests++;
    if (condition) {
      console.log(`✅ [PASS] ${testName} ${detail ? `(${detail})` : ''}`);
      passedTests++;
    } else {
      console.error(`❌ [FAIL] ${testName}: ${detail}`);
      process.exitCode = 1;
    }
  }

  // ----------------------------------------------------
  // TEST 1: CHUNKER INTEGRITY AT 100, 500, 1000, 2000+ WORDS
  // ----------------------------------------------------
  console.log('\n--- SUITE 1: SCRIPT CHUNKER & SENTENCE BOUNDARIES ---');

  const text100 = 'Welcome to Global Voice Studio. '.repeat(20);
  const words100 = text100.trim().split(/\s+/).length;
  const chunks100 = chunkScript(text100, { maxWordsPerChunk: 250 });
  assert(chunks100.length >= 1, 'Chunking 100 words', `${chunks100.length} chunk(s)`);

  const text500 = 'From Lagos to London, authentic storytelling connects continents. '.repeat(70);
  const words500 = text500.trim().split(/\s+/).length;
  const chunks500 = chunkScript(text500, { maxWordsPerChunk: 250 });
  assert(chunks500.length >= 2, 'Chunking 500 words', `${chunks500.length} chunks`);

  // 2,000+ words script
  const text2000 = `In ancient times, the oral historians of West Africa preserved lineages and epic poetry through vocal modulation. The griots carried stories across generations with incredible fidelity. Modern neural speech synthesis honors this tradition by processing long-form narratives with acoustic care. Every chapter, sentence, and comma represents human expression. `.repeat(60);
  const originalWords = text2000.trim().split(/\s+/).length;
  const chunks2000 = chunkScript(text2000, { maxWordsPerChunk: 250 });

  assert(originalWords >= 2000, 'Verify 2,000+ words script size', `${originalWords} words`);
  assert(chunks2000.length >= 8, 'Chunking 2,000+ words into manageable windows', `${chunks2000.length} chunks produced`);

  // Check no words dropped or duplicated
  const reconstitutedWords = chunks2000.map(c => c.text).join(' ').trim().split(/\s+/).length;
  assert(
    Math.abs(reconstitutedWords - originalWords) <= 2,
    'No silent truncation or word duplication across chunk boundaries',
    `Original: ${originalWords}, Reconstituted: ${reconstitutedWords}`
  );

  // ----------------------------------------------------
  // TEST 2: ANTI-SCREECH AUDIO VALIDATION & STITCHER
  // ----------------------------------------------------
  console.log('\n--- SUITE 2: AUDIO VALIDATION & ANTI-SCREECH STITCHER ---');

  const voiceAmina = db.getVoiceById('ng_amina')!;
  assert(Boolean(voiceAmina), 'Retrieve voice Amina (en-NG) from registry');

  const segmentAudio1 = await providerManager.generateSegment({
    text: 'Good day. Welcome to Lagos.',
    voice: voiceAmina,
    speed: 1.0,
    pitch: 1.0
  });

  const segmentAudio2 = await providerManager.generateSegment({
    text: 'Every language deserves an authentic voice.',
    voice: voiceAmina,
    speed: 1.0,
    pitch: 1.0
  });

  const probe1 = probeAudioBuffer(segmentAudio1);
  assert(probe1.isValid, 'Probe segment 1 audio buffer', `Format: ${probe1.format}, Rate: ${probe1.sampleRate}Hz, Duration: ${probe1.durationSeconds.toFixed(2)}s`);
  assert(probe1.sampleRate === 24000, 'Segment sample rate is studio standard 24kHz', `${probe1.sampleRate}Hz`);

  const probe2 = probeAudioBuffer(segmentAudio2);
  assert(probe2.isValid, 'Probe segment 2 audio buffer', `Duration: ${probe2.durationSeconds.toFixed(2)}s`);

  // Stitch them together
  const stitched = stitchWavBuffers([segmentAudio1, segmentAudio2]);
  const probeMaster = probeAudioBuffer(stitched.masterBuffer);

  assert(probeMaster.isValid, 'Stitched master audio buffer validation', `Format: ${probeMaster.format}, Rate: ${probeMaster.sampleRate}Hz`);
  assert(probeMaster.durationSeconds >= probe1.durationSeconds + probe2.durationSeconds - 0.2, 'Stitched duration matches combined parts', `Duration: ${probeMaster.durationSeconds.toFixed(2)}s`);
  assert(stitched.waveform.length === 80, 'Waveform peaks computed for UI visualization', `${stitched.waveform.length} bars`);

  // Test error payload detection (must reject JSON error disguised as audio!)
  const fakeErrorJson = Buffer.from('{"error": {"message": "Quota exceeded or token expired"}}', 'utf-8');
  const fakeProbe = probeAudioBuffer(fakeErrorJson);
  assert(!fakeProbe.isValid, 'Correctly identifies and rejects JSON error payload disguised as audio', fakeProbe.error);

  // ----------------------------------------------------
  // TEST 3: FULL ASYNCHRONOUS LONG-FORM JOB PIPELINE
  // ----------------------------------------------------
  console.log('\n--- SUITE 3: ASYNCHRONOUS BACKGROUND GENERATION PIPELINE ---');

  const testUser = db.getUserById('user_creator')!;
  const longFormText = 'Chapter One: Oral Traditions. '.repeat(10) + 'Chapter Two: Modern Voiceovers. '.repeat(10);

  const job = await jobQueue.submitJob({
    userId: testUser.id,
    title: 'Automated Test Voiceover',
    script: longFormText,
    voiceId: 'ng_chidi',
    speed: 1.0,
    pitch: 1.0
  });

  assert(Boolean(job.id), 'Submit long-form background generation job', `Job ID: ${job.id}`);
  assert(job.chunks.length > 0, 'Job chunks initialized in database', `${job.chunks.length} chunks`);

  // Wait for background worker to complete
  let pollAttempts = 0;
  let finalJobState = job;
  while (pollAttempts < 20) {
    await new Promise(r => setTimeout(r, 600));
    finalJobState = db.getJobById(job.id)!;
    if (finalJobState.status === 'completed' || finalJobState.status === 'failed') break;
    pollAttempts++;
  }

  assert(finalJobState.status === 'completed', 'Background job completed successfully without hanging', `Status: ${finalJobState.status}`);
  assert(Boolean(finalJobState.audioUrl), 'Master audio URL generated for completed job', finalJobState.audioUrl);
  assert(finalJobState.completedChunks === finalJobState.totalChunks, 'All chunks completed', `${finalJobState.completedChunks}/${finalJobState.totalChunks}`);

  // ----------------------------------------------------
  // TEST 4: CREDIT ACCOUNTING & OWNER UNLIMITED MODE
  // ----------------------------------------------------
  console.log('\n--- SUITE 4: CREDIT SYSTEM & OWNER UNLIMITED MODE ---');

  const adminUser = db.getUserById('user_admin')!;
  assert(adminUser.isUnlimited === true, 'Admin account has Owner Unlimited mode enabled');

  const initialAdminBalance = adminUser.creditBalance;
  const adminSpendResult = db.adjustUserCredits(adminUser.id, -1000, 'generation', 'Admin generation test');
  assert(adminSpendResult.success, 'Owner unlimited generation permitted without deducting real balance');
  assert(adminUser.creditBalance === initialAdminBalance, 'Owner credit balance remains intact in unlimited mode');

  // Test standard user credit deduction
  const freshUser = db.getUserById(testUser.id)!;
  const standardBalance = freshUser.creditBalance;
  const deductResult = db.adjustUserCredits(testUser.id, -50, 'generation', 'Test generation deduction');
  assert(deductResult.success, 'Standard user credit deduction', `New Balance: ${deductResult.newBalance}`);
  assert(deductResult.newBalance === standardBalance - 50, 'Exact credit ledger arithmetic verified', `Expected ${standardBalance - 50}, got ${deductResult.newBalance}`);

  // ----------------------------------------------------
  // TEST 5: PAYMENT GATEWAYS & IDEMPOTENT PROCESSING
  // ----------------------------------------------------
  console.log('\n--- SUITE 5: PAYSTACK & FLUTTERWAVE IDEMPOTENT CHECKOUT ---');

  const checkoutResult = await paymentManager.initializePayment({
    userId: testUser.id,
    packageId: 'pkg_starter',
    gateway: 'paystack',
    currency: 'USD',
    email: testUser.email
  });

  assert(Boolean(checkoutResult.reference), 'Initialize payment order with reference', checkoutResult.reference);
  assert(checkoutResult.order.status === 'pending', 'Order initialized in pending state');

  const preFulfillBalance = db.getUserById(testUser.id)!.creditBalance;
  const fulfillResult1 = await paymentManager.verifyAndFulfillOrder(checkoutResult.reference, true);

  assert(fulfillResult1.success, 'Order verified and credits issued');
  assert(fulfillResult1.creditsGranted === 275000, 'Correct package credits issued (250,000 + 25,000 bonus)', `${fulfillResult1.creditsGranted} credits`);

  // Test IDEMPOTENCY: second call must NOT double-credit!
  const fulfillResult2 = await paymentManager.verifyAndFulfillOrder(checkoutResult.reference, true);
  const postSecondFulfillBalance = db.getUserById(testUser.id)!.creditBalance;

  assert(fulfillResult2.success, 'Idempotent second verification succeeds gracefully');
  assert(postSecondFulfillBalance === fulfillResult1.newBalance, 'Idempotency confirmed: No double-crediting occurred!');

  console.log('\n====================================================');
  console.log(`TEST SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('====================================================\n');
}

runTestSuite().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
