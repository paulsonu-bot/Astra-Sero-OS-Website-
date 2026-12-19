import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMessageBlocks,
  extractChecklistFromText,
  exportThreadAsMarkdown,
  exportThreadAsHtml,
  exportThreadAsSlideDeckHtml,
  exportThreadAsCsv,
  formatAstraShareText,
  normalizeMarkdownBold,
} from './markdown';
import { verifyAuthSessionWithRetry } from './authBoot';
import { checkPhotoPromptSafety, PHOTO_SAFETY_POLICY_MESSAGE } from './photoSafety';
import { extractConceptQueriesForTopic, parseAstraMediaQueries } from './docTools';
import {
  DOC_FORGE_FORMATS,
  DOC_FORGE_TEMPLATES,
  DOC_FORGE_THEMES,
  buildFlashcardsFromDoc,
  docForgeToPlainText,
  normalizeDocForgeDocument,
  renderChartSvg,
  renderDocForgeHtml,
  stripWatermarkText,
} from './docForge';
import { buildDocForgeCsv } from './docForgeExporters';
import {
  ensureCompleteHtmlDocument,
  extractHtmlArtifact,
  inspectHtmlQuality,
} from './agentHtmlGuard';
import {
  consumeSpark,
  GUEST_FREE_SPARKS,
  resolveRestoredGuestSparks,
  resolveSparkConsumption,
} from './sparksShield';
import {
  ASTRA_GUEST_SESSION_KEY,
  buildGuestUserSession,
  clearGuestSession,
  loadGuestSession,
  saveGuestSession,
} from './storage';
import {
  getDifficultyTier,
  generateMirrorShiftLevel,
  createInitialMirrorState,
  moveMirrorShift,
  generateRuleBreakerLevel,
  evaluateRuleBreakerChoice,
  generateGravityFlipLevel,
  createInitialGravityState,
  flipGravity,
  pointKey,
} from './sparkGames';
import { buildAlightMotionXml } from './alightMotionXml';
import { getVoiceProfile, selectDistinctVoiceIndex } from './voiceEngine';
import {
  VOICE_PROFILES,
  STUDIO_TEASERS,
  LIVE_MODELS,
  ALL_SLASH_HACKS,
  SLASH_CATEGORIES,
  normalizeAstraModelId,
  shouldBypassArena,
} from './constants';
import { STRICT_ADMIN_EMAIL, resolveRoleForEmail, isStrictAdminEmail } from './roleGuard';
import {
  isValidFourDigitPin,
  hashPinWithSalt,
  verifyPinAgainstConfig,
  type PinLockConfig,
} from './pinLock';
import {
  buildAlightMotionProjectXml,
  buildCapCutDraftJson,
  buildAfterEffectsJsx,
  buildPremiereFcpxml,
  buildCinemaShotList,
  buildColabCinemaRenderScript,
  type ReelSceneKeyframe,
} from './videoProExporters';
import {
  analyzeScriptSpeakingTime,
  calculateAspectHeight,
  computeLineDiff,
  convertStorageSize,
  extractDominantColorsFromPixels,
  framesToTimecode,
  generateStrongPassword,
  pxToRem,
  remToPx,
  timecodeToFrames,
} from './microTools';
import {
  mergeByIdTimestamp,
  mergeSparkStates,
  sanitizeThreadsForCloud,
  stripUndefinedDeep,
} from './cloudSync';
import {
  SPARK_GAMES_CATALOG,
  generateCipherLockLevel,
  evaluateCipherGuess,
  generateShadowPathLevel,
  isAdjacentGridPoint,
  generateColorParadoxLevel,
  evaluateParadoxChoice,
  generateSignalSplitLevel,
  traceSignalBeams,
  generateZeroSumGridLevel,
  evaluateZeroSumGrid,
  generateTimeEchoLevel,
  createInitialTimeEchoState,
  stepTimeEcho,
  generatePatternForgeLevel,
} from './sparkArcadeEngines';
import {
  extractMarkdownTables,
  extractStructuredPlanRows,
  buildXlsxWorkbookFromMarkdown,
  splitAstraLabFiles,
  buildPdfQuickPrompt,
  parseAstraExportMeta,
  parseSlidesFromMarkdown,
  isErrorReplyContent,
  formatExportFileName,
} from './docTools';
import { encodePcm16Wav, midiToFreq } from './musicSynth';
import {
  getHardcoreParLimit,
  getHardcoreTimeLimitSec,
  generateOrbitalSyncLevel,
  evaluateOrbitalShot,
  generateHexaChainLevel,
  applyHexaMove,
  computeHexaBotMove,
  generatePrismRicochetLevel,
  tracePrismLaser,
  generateCircuitSurgeLevel,
  evaluateCircuitPaths,
  generateMentalRiftLevel,
} from './sparkCanvasEngines';
import {
  generateQuantumSplitLevel,
  generateNodeHackLevel,
  toggleHackNode,
  generateChronoSliceLevel,
  isAngleInChronoZone,
  generateFluxBalanceLevel,
  computeBeamTorque,
  generateEchoChordLevel,
  generateVortexEscapeLevel,
  simulateVortexTrajectory,
  generateLogicGateLevel,
  evaluateLogicCircuit,
  generateGlyphShiftLevel,
  shiftGlyphRow,
  shiftGlyphCol,
  isGlyphSolved,
  generatePulseDodgeLevel,
  generateChessBlitzLevel,
  applyChessMove,
  getAllLegalChessMoves,
  isChessCheckmate,
  isKingInCheck,
} from './sparkExpansionEngines';

test('parseMessageBlocks isolates scoped code and prompt blocks cleanly', () => {
  const input = [
    '## Architecture Brief',
    '',
    'Here is your scoped prompt:',
    '',
    '```prompt',
    'Act as Sovereign Architect.',
    '```',
    '',
    '- Step one',
    '- Step two',
    '',
    '```ts',
    'const x = 42;',
    '```',
  ].join('\n');

  const blocks = parseMessageBlocks(input);
  assert.equal(blocks[0].type, 'heading');
  const codeBlocks = blocks.filter((b) => b.type === 'code');
  assert.equal(codeBlocks.length, 2);
  assert.equal(codeBlocks[0].type === 'code' && codeBlocks[0].isPromptBlock, true);
  assert.equal(codeBlocks[0].type === 'code' && codeBlocks[0].content, 'Act as Sovereign Architect.');
  assert.equal(codeBlocks[1].type === 'code' && codeBlocks[1].language, 'ts');
  assert.equal(codeBlocks[1].type === 'code' && codeBlocks[1].content, 'const x = 42;');
});

test('extractChecklistFromText converts bullet and numbered lines into unchecked items', () => {
  const items = extractChecklistFromText('- [ ] Audit API route\n- Verify glass contrast\n3. Ship build');
  assert.equal(items.length, 3);
  assert.equal(items[0].text, 'Audit API route');
  assert.equal(items[0].done, false);
  assert.equal(items[2].text, 'Ship build');
});

test('multi-format exports generate escaped HTML, interactive Slides, Markdown, and CSV', () => {
  const sampleThread = {
    id: 't1',
    title: '<script>alert(1)</script> Launch Plan',
    roleScope: 'ADMIN' as const,
    projectId: null,
    pinned: false,
    ghost: false,
    coreId: null,
    updatedAt: Date.now(),
    messages: [
      { id: 'm1', role: 'user' as const, content: '<b>bold</b>', createdAt: Date.now() },
      {
        id: 'm2',
        role: 'assistant' as const,
        content: 'Ready for launch',
        modelName: 'Gemini 4 Hydrogen',
        createdAt: Date.now(),
      },
    ],
  };

  const html = exportThreadAsHtml(sampleThread);
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);

  const md = exportThreadAsMarkdown(sampleThread);
  assert.ok(md.includes('Gemini 4 Hydrogen'));
  assert.ok(md.includes('Neural Intelligence'));

  const slides = exportThreadAsSlideDeckHtml(sampleThread);
  assert.ok(slides.includes('class="slide active"'));
  assert.equal(slides.includes('<script>alert(1)</script>'), false);

  const csv = exportThreadAsCsv(sampleThread);
  assert.ok(csv.includes('Index,Speaker,Model,Timestamp,Content'));
  assert.ok(csv.includes('Astra Sero NI'));
});

test('Voice engine distinguishes Male and Female acoustic profiles and selects distinct voices', () => {
  const deepMale = getVoiceProfile('deep-male');
  const proMale = getVoiceProfile('pro-male');
  const warmFemale = getVoiceProfile('warm-female');
  const crispFemale = getVoiceProfile('crisp-female');

  assert.equal(deepMale.pitch, 0.68);
  assert.equal(deepMale.rate, 0.94);
  assert.equal(proMale.pitch, 0.78);
  assert.equal(proMale.rate, 1.02);
  assert.equal(warmFemale.pitch, 1.08);
  assert.equal(warmFemale.rate, 0.98);
  assert.equal(crispFemale.pitch, 1.18);
  assert.equal(crispFemale.rate, 1.04);

  const mockVoices = [
    { name: 'Microsoft David Desktop', lang: 'en-US' },
    { name: 'Samantha', lang: 'en-US' },
    { name: 'Google UK English Male', lang: 'en-GB' },
    { name: 'Neerja', lang: 'en-IN' },
  ];

  const maleIdx = selectDistinctVoiceIndex(mockVoices, VOICE_PROFILES[0], 'en-US');
  const femaleIdx = selectDistinctVoiceIndex(mockVoices, VOICE_PROFILES[2], 'en-IN');
  assert.equal(mockVoices[maleIdx].name, 'Microsoft David Desktop');
  assert.equal(mockVoices[femaleIdx].name, 'Neerja');
  assert.notEqual(maleIdx, femaleIdx);
});

test('Astra Spark difficulty curve scales cleanly across all 4 tiers (1..100)', () => {
  assert.equal(getDifficultyTier(1).tier, 'EASY');
  assert.equal(getDifficultyTier(10).tier, 'EASY');
  assert.equal(getDifficultyTier(11).tier, 'MEDIUM');
  assert.equal(getDifficultyTier(35).tier, 'MEDIUM');
  assert.equal(getDifficultyTier(36).tier, 'HARD');
  assert.equal(getDifficultyTier(70).tier, 'HARD');
  assert.equal(getDifficultyTier(71).tier, 'GRANDMASTER');
  assert.equal(getDifficultyTier(100).tier, 'GRANDMASTER');
});

test('Mirror Shift generates progressively harder solvable levels across 1..100', () => {
  const easy = generateMirrorShiftLevel(1);
  const medium = generateMirrorShiftLevel(20);
  const hard = generateMirrorShiftLevel(55);
  const gm = generateMirrorShiftLevel(95);

  assert.equal(easy.size, 5);
  assert.equal(medium.size, 6);
  assert.equal(gm.size, 7);
  assert.ok(gm.walls.length > easy.walls.length);
  assert.ok(hard.parMoves >= easy.parMoves);

  const state = createInitialMirrorState(easy);
  const afterRight = moveMirrorShift(easy, state, 'RIGHT');
  assert.ok(afterRight.solar.x >= state.solar.x);
  assert.ok(afterRight.lunar.x <= state.lunar.x);
});

test('Rule Breaker scales from Easy Truth -> Crimson Lie -> Chained Traps -> 6-Card Grandmaster', () => {
  const easy = generateRuleBreakerLevel(3);
  const medium = generateRuleBreakerLevel(14);
  const hard = generateRuleBreakerLevel(45);
  const gm = generateRuleBreakerLevel(88);

  assert.equal(easy.mode, 'TRUTH');
  assert.equal(easy.cards.length, 4);
  assert.equal(medium.isCrimson, true);
  assert.equal(hard.tier, 'HARD');
  assert.equal(gm.cards.length, 6);

  for (const lvl of [easy, medium, hard, gm]) {
    assert.equal(evaluateRuleBreakerChoice(lvl, lvl.correctCardId).correct, true);
    const wrong = lvl.cards.find((c) => c.id !== lvl.correctCardId)!;
    assert.equal(evaluateRuleBreakerChoice(lvl, wrong.id).correct, false);
  }
});

test('Gravity Flip scales grids and adds 1 teleport (Medium/Hard) and dual teleports (Grandmaster)', () => {
  const easy = generateGravityFlipLevel(2);
  const medium = generateGravityFlipLevel(18);
  const hard = generateGravityFlipLevel(52);
  const gm = generateGravityFlipLevel(85);

  assert.equal(easy.teleports.length, 0);
  assert.equal(medium.teleports.length, 1);
  assert.equal(hard.teleports.length, 1);
  assert.equal(gm.teleports.length, 2);

  for (const lvl of [easy, medium, hard, gm]) {
    assert.notEqual(pointKey(lvl.start), pointKey(lvl.goal));
    assert.ok(lvl.parFlips >= 1);
    const init = createInitialGravityState(lvl);
    const moved = flipGravity(lvl, init, 'RIGHT');
    assert.ok(moved.flips <= 1);
  }
});

test('buildAlightMotionXml generates valid escaped XML with scene, keyframes, and text layers', () => {
  const xml = buildAlightMotionXml({
    projectTitle: 'Astra & Gold <Reel>',
    primaryText: 'NEURAL VELOCITY',
    secondaryText: 'Astra Sero OS',
    accentHex: '#E8B84B',
    bgHex: '#06070A',
    motionStyle: 'kinetic-zoom',
    durationSec: 6,
    aspect: '9:16',
  });

  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('title="Astra &amp; Gold &lt;Reel&gt;"'));
  assert.ok(xml.includes('width="1080" height="1920"'));
  assert.ok(xml.includes('<kf t="0.00"'));
  assert.ok(xml.includes('<content>NEURAL VELOCITY</content>'));
});

test('6-hour rolling Spark Shield enforces limits, expires old entries, and formats countdown', async () => {
  const {
    SIX_HOURS_MS,
    getSparkShieldStatus,
    recordSparkUsage,
    formatResetCountdown,
    generateReferralCode,
    assembleLocalPrompt,
    analyzeNeuralTwinSamples,
    buildNeuralTwinDirective,
    sanitizeCsvCell,
    buildWaitlistCsv,
  } = await import('./sparksShield');

  const now = 1_700_000_000_000;
  let ledger = { timestamps: [now - SIX_HOURS_MS - 10_000] }; // expired entry
  const initial = getSparkShieldStatus(ledger, 30, now);
  assert.equal(initial.used, 0);
  assert.equal(initial.remaining, 30);
  assert.equal(initial.isDepleted, false);

  // Consume 3 sparks within window
  ledger = recordSparkUsage(ledger, now - 60_000);
  ledger = recordSparkUsage(ledger, now - 30_000);
  ledger = recordSparkUsage(ledger, now);

  const after3 = getSparkShieldStatus(ledger, 3, now);
  assert.equal(after3.used, 3);
  assert.equal(after3.remaining, 0);
  assert.equal(after3.isDepleted, true);
  assert.ok(after3.resetInMs > 0);
  assert.ok(after3.resetLabel.startsWith('Resets in '));
  assert.ok(formatResetCountdown(after3.resetInMs).includes('h'));

  // Deterministic referral code
  const codeA = generateReferralCode('creator@astrasero.in');
  const codeB = generateReferralCode('CREATOR@astrasero.in');
  assert.equal(codeA, codeB);
  assert.match(codeA, /^ASTRA-[A-Z0-9]{4}$/);

  // 0-Token Prompt Studio assembler
  const prompt = assembleLocalPrompt({
    goal: 'Write a YouTube hook',
    tone: 'Cinematic & Bold',
    audience: 'Indian Creators',
    format: 'Hook + 3 Bullets',
    topic: 'Mastering focus in 2026',
    language: 'Hinglish',
  });
  assert.ok(prompt.includes('Write a YouTube hook'));
  assert.ok(prompt.includes('Mastering focus in 2026'));
  assert.ok(prompt.includes('Hinglish'));

  // Neural Twin Style Cloner
  const samples = [
    'Bhai let us ship this clean build tonight — zero clutter, pure speed.',
    'Keep the copy crisp! Short punchy lines win every time.',
    'Focus on clarity first, then layer luxury polish.',
  ].join('\n');
  const profile = analyzeNeuralTwinSamples(samples);
  assert.equal(profile.sampleCount, 3);
  assert.equal(profile.usesHinglish, true);
  const directive = buildNeuralTwinDirective(true, samples);
  assert.ok(directive.includes('NEURAL TWIN STYLE CLONER ACTIVE'));
  assert.equal(buildNeuralTwinDirective(false, samples), '');

  // CSV formula-injection neutralization
  assert.equal(sanitizeCsvCell('=CMD()'), `"'=CMD()"`);
  assert.equal(sanitizeCsvCell('+SUM(A1)'), `"'+SUM(A1)"`);
  assert.equal(sanitizeCsvCell('normal@example.com'), '"normal@example.com"');

  const csv = buildWaitlistCsv([
    {
      id: 'w1',
      email: 'lead@example.com',
      name: '=HYPERLINK("bad")',
      targetId: 'plan-pro',
      targetLabel: 'Astra Pro',
      createdAt: now,
    },
  ]);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"lead@example.com"'));
});

test('Astra Spark 25-Game Arcade Catalog covers 2,500 total levels across all 5 categories', () => {
  assert.equal(SPARK_GAMES_CATALOG.length, 25);
  const totalLevels = SPARK_GAMES_CATALOG.reduce((acc, g) => acc + g.totalLevels, 0);
  assert.equal(totalLevels, 2500);
  const categories = new Set(SPARK_GAMES_CATALOG.map((g) => g.category));
  assert.deepEqual(categories, new Set(['Logic', 'Physics', 'Memory', 'Speed', 'Strategy']));
});

test('Cipher Lock generates 100 deterministic levels with accurate Mastermind scoring', () => {
  for (const lvl of [1, 10, 22, 55, 85, 100]) {
    const a = generateCipherLockLevel(lvl);
    const b = generateCipherLockLevel(lvl);
    assert.deepEqual(a.secret, b.secret);
    assert.equal(a.secret.length, a.codeLength);
    const exactWin = evaluateCipherGuess(a.secret, a.secret);
    assert.equal(exactWin.won, true);
    assert.equal(exactWin.gold, a.codeLength);
    assert.equal(exactWin.platinum, 0);
  }
  // Verify duplicate-handling edge case
  const score = evaluateCipherGuess([1, 1, 2, 3], [1, 2, 1, 1]);
  assert.equal(score.gold, 1);
  assert.equal(score.platinum, 2);
  assert.equal(score.won, false);
});

test('Shadow Path builds 100 valid continuous non-overlapping memory paths', () => {
  for (let lvl = 1; lvl <= 100; lvl += 9) {
    const p = generateShadowPathLevel(lvl);
    assert.ok(p.path.length >= 4);
    assert.deepEqual(p.path[0], p.start);
    assert.deepEqual(p.path[p.path.length - 1], p.core);
    const seen = new Set<string>();
    for (let i = 0; i < p.path.length; i++) {
      const pt = p.path[i];
      assert.ok(pt.x >= 0 && pt.x < p.size && pt.y >= 0 && pt.y < p.size);
      const k = pointKey(pt);
      assert.equal(seen.has(k), false);
      seen.add(k);
      if (i > 0) {
        assert.equal(isAdjacentGridPoint(p.path[i - 1], pt), true);
      }
    }
  }
});

test('Color Paradox generates solvable Stroop + Crimson Trap rounds across all tiers', () => {
  for (const lvl of [1, 15, 45, 85, 100]) {
    const p = generateColorParadoxLevel(lvl);
    assert.ok(p.rounds.length >= p.targetStreak);
    for (const r of p.rounds) {
      assert.notEqual(r.wordColorId, r.inkColorId);
      assert.ok(r.validAnswers.length >= 1);
      assert.equal(evaluateParadoxChoice(r, r.validAnswers[0]), true);
      const wrong = r.options.find((o) => !r.validAnswers.includes(o));
      if (wrong) {
        assert.equal(evaluateParadoxChoice(r, wrong), false);
      }
    }
  }
});

test('Signal Split guarantees 100% solvable laser mirror/splitter puzzles across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateSignalSplitLevel(lvl);
    const solMap: Record<string, 0 | 1> = {};
    for (const piece of p.pieces) {
      solMap[`${piece.x},${piece.y}`] = piece.solutionOrientation;
    }
    const traced = traceSignalBeams(p, solMap);
    assert.equal(traced.solved, true, `Signal Split Lv.${lvl} solution failed to light all receivers`);
  }
});

test('Zero-Sum Grid guarantees 100% solvable exact row & column target sums across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateZeroSumGridLevel(lvl);
    const solvedEval = evaluateZeroSumGrid(p, p.solutionMask);
    assert.equal(solvedEval.solved, true, `Zero-Sum Grid Lv.${lvl} solutionMask did not solve`);
    const emptyMask = Array.from({ length: p.size }, () => Array(p.size).fill(false));
    const emptyEval = evaluateZeroSumGrid(p, emptyMask);
    assert.equal(emptyEval.solved, false, `Zero-Sum Grid Lv.${lvl} empty board should not be pre-solved`);
  }
});

test('Time Echo spawns past clones and detects collisions cleanly across all tiers', () => {
  for (const lvl of [1, 20, 50, 90]) {
    const p = generateTimeEchoLevel(lvl);
    assert.ok(p.parMoves >= (p.size - 1) * 2);
    let st = createInitialTimeEchoState(p);
    assert.equal(st.echoes.length, 0);
    // Verify stepping works and spawns echo after echoInterval valid moves
    const dirs = ['RIGHT', 'DOWN', 'LEFT', 'UP'] as const;
    let movedCount = 0;
    for (let i = 0; i < 12 && movedCount < p.echoInterval; i++) {
      for (const d of dirs) {
        const next = stepTimeEcho(p, st, d);
        if (next.moves > st.moves) {
          st = next;
          movedCount++;
          break;
        }
      }
    }
    if (movedCount === p.echoInterval) {
      assert.ok(st.echoes.length >= 1, `Time Echo Lv.${lvl} should spawn an echo after ${p.echoInterval} moves`);
    }
  }
});

test('Pattern Forge generates 100 deterministic Raven matrices with 4 distinct options', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generatePatternForgeLevel(lvl);
    assert.equal(p.matrix.length, 3);
    assert.equal(p.matrix[2][2], null);
    assert.equal(p.options.length, 4);
    assert.ok(p.correctIndex >= 0 && p.correctIndex < 4);
    // Verify determinism
    const again = generatePatternForgeLevel(lvl);
    assert.equal(again.correctIndex, p.correctIndex);
    assert.deepEqual(again.options, p.options);
  }
});

test('docTools extracts Markdown tables, builds XLSX workbooks, and splits Astra Lab HTML for ZIP', async () => {
  const mdTable = [
    '| Metric | Q1 | Q2 |',
    '| --- | --- | --- |',
    '| Revenue | 120 | 185 |',
    '| Active Users | 450 | 920 |',
  ].join('\n');

  const tables = extractMarkdownTables(mdTable);
  assert.equal(tables.length, 1);
  assert.equal(tables[0].length, 3);
  assert.deepEqual(tables[0][0], ['Metric', 'Q1', 'Q2']);

  const wb = await buildXlsxWorkbookFromMarkdown(mdTable, 'Quarterly Report');
  assert.ok(wb.SheetNames.includes('Table'));

  const planMd = '## Launch Plan\n- Step 1: Verify PDF parser\n- Step 2: Bundle ZIP archive';
  const planRows = extractStructuredPlanRows(planMd);
  assert.equal(planRows.length, 3);
  assert.equal(planRows[1][0], 'Launch Plan');

  const sampleHtml = [
    '<!DOCTYPE html><html><head><style>body { color: gold; }</style></head>',
    '<body><h1>Astra</h1><script>console.log(1);</script></body></html>',
  ].join('');
  const split = splitAstraLabFiles(sampleHtml);
  assert.ok(split.stylesCss.includes('color: gold'));
  assert.ok(split.scriptJs.includes('console.log(1)'));
  assert.ok(split.indexHtml.includes('href="./styles.css"'));
  assert.ok(split.indexHtml.includes('src="./script.js"'));
  assert.ok(split.readmeMd.includes('Astra Lab Web Project'));

  assert.ok(buildPdfQuickPrompt('tables', 'report.pdf').includes('report.pdf'));
});

test('parseAstraExportMeta strips [ASTRA_EXPORT] tags and detects PDF/Excel/HTML/MD download specs', () => {
  const taggedPdf = [
    '# Q4 Sovereign Growth Report',
    '',
    'Executive summary of Neural Intelligence adoption.',
    '',
    '[ASTRA_EXPORT: type=pdf title="Q4_Growth_Report"]',
  ].join('\n');

  const parsedPdf = parseAstraExportMeta(taggedPdf);
  assert.equal(parsedPdf.cleanContent.includes('ASTRA_EXPORT'), false);
  assert.equal(parsedPdf.exports.length, 1);
  assert.equal(parsedPdf.exports[0].type, 'pdf');
  assert.equal(parsedPdf.exports[0].fileName, 'Q4_Growth_Report.pdf');
  assert.equal(parsedPdf.exports[0].source, 'tag');

  // Multi-type tag
  const multiTagged =
    '## Budget Sheet\n| Item | Cost |\n| --- | --- |\n| Cloud | 1200 |\n`[ASTRA_EXPORT: type=pdf|xlsx title="Budget 2026"]`';
  const parsedMulti = parseAstraExportMeta(multiTagged);
  assert.equal(parsedMulti.cleanContent.includes('ASTRA_EXPORT'), false);
  assert.deepEqual(
    parsedMulti.exports.map((e) => e.fileName),
    ['Budget_2026.pdf', 'Budget_2026.xlsx'],
  );

  // Fallback inference when model omits tag but user asked to make an Excel file
  const untaggedReply = [
    '### Monthly Expense Tracker',
    '| Category | Planned | Actual |',
    '| --- | --- | --- |',
    '| Hosting | 4000 | 3800 |',
    '| Marketing | 8000 | 7500 |',
  ].join('\n');
  const inferred = parseAstraExportMeta(
    untaggedReply,
    'Please create an Excel spreadsheet for my monthly expenses',
  );
  assert.equal(inferred.exports.length, 1);
  assert.equal(inferred.exports[0].type, 'xlsx');
  assert.equal(inferred.exports[0].fileName, 'Monthly_Expense_Tracker.xlsx');
  assert.equal(inferred.exports[0].source, 'inferred');

  // Filename sanitization prevents path traversal
  assert.equal(formatExportFileName('../../secret:report*.pdf', 'pdf'), 'secret_report.pdf');
});

test('Commander Hardcore tightens par caps and countdown timers from Level 3+', () => {
  const normalPar = getHardcoreParLimit(6, 15, false);
  const hardcorePar = getHardcoreParLimit(6, 15, true);
  assert.ok(normalPar !== null && hardcorePar !== null && hardcorePar < normalPar);
  assert.equal(getHardcoreTimeLimitSec(10, false), null);
  const hcEarly = getHardcoreTimeLimitSec(2, true)!;
  const hcLate = getHardcoreTimeLimitSec(40, true)!;
  assert.ok(hcLate < hcEarly);
});

test('Orbital Sync generates 100 deterministic levels with non-overlapping docking slots and Hardcore twists', () => {
  for (const lvl of [1, 3, 15, 50, 100]) {
    const normal = generateOrbitalSyncLevel(lvl, false);
    const hc = generateOrbitalSyncLevel(lvl, true);
    assert.ok(normal.rings.length >= 1);
    assert.ok(hc.rings[0].baseSpeed > normal.rings[0].baseSpeed);
    assert.ok(hc.timeLimitSec !== null);
    for (const ring of normal.rings) {
      assert.ok(ring.slots.length >= 1);
      // Aiming directly at the center of slot 0 must always register DOCK
      const midSlot = ring.slots[0].start + ring.slots[0].span / 2;
      const rotNeeded = Math.PI / 2 - midSlot;
      assert.equal(evaluateOrbitalShot(ring, rotNeeded, Math.PI / 2), 'DOCK');
    }
  }
});

test('Hexa Chain builds 100 valid hex boards, resolves chain overloads, and computes legal bot moves', () => {
  for (const lvl of [1, 3, 25, 70, 100]) {
    const puzzle = generateHexaChainLevel(lvl, lvl >= 25);
    assert.ok(puzzle.cells.length >= 15);
    const open = puzzle.cells.find((c) => c.owner === 'NONE' || c.owner === 'PLAYER')!;
    const afterPlayer = applyHexaMove(puzzle.cells, open.key, 'PLAYER');
    assert.equal(afterPlayer.valid, true);
    const botKey = computeHexaBotMove(puzzle, afterPlayer.board);
    assert.ok(botKey !== null);
    const afterBot = applyHexaMove(afterPlayer.board, botKey!, 'BOT');
    assert.equal(afterBot.valid, true);
  }
});

test('Prism Ricochet guarantees 100% solvable optical levels via forward-traced winning rays across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl += 5) {
    const p = generatePrismRicochetLevel(lvl, lvl > 50);
    assert.ok(p.crystals.length >= 1);
    assert.ok(p.mirrors.length >= 1);
    // Verify the puzzle without moving shield hit hits all crystals on its constructed winning angle
    const unshielded = { ...p, movingShield: null };
    const trace = tracePrismLaser(unshielded, p.solutionAngleDeg, 0);
    assert.equal(
      trace.hitCrystalIds.length,
      p.crystals.length,
      `Prism Ricochet Lv.${lvl} solutionAngleDeg failed to hit all crystals`,
    );
  }
});

test('Circuit Surge guarantees 100% solvable zero-crossing flow circuits across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl += 5) {
    const p = generateCircuitSurgeLevel(lvl, lvl > 40);
    assert.ok(p.pairs.length >= 3);
    const solutionMap: Partial<Record<typeof p.pairs[number]['id'], typeof p.pairs[number]['solutionPath']>> = {};
    for (const pair of p.pairs) {
      solutionMap[pair.id] = pair.solutionPath;
    }
    const evalRes = evaluateCircuitPaths(p, solutionMap);
    assert.equal(evalRes.allSolved, true, `Circuit Surge Lv.${lvl} carved solution paths failed validation`);
  }
});

test('Mental Rift generates 100 deterministic 3D spatial rotation levels with 4 distinct options', () => {
  for (let lvl = 1; lvl <= 100; lvl += 5) {
    const p = generateMentalRiftLevel(lvl, lvl > 50);
    assert.equal(p.options.length, 4);
    assert.ok(p.correctIndex >= 0 && p.correctIndex < 4);
    assert.ok(p.source.nodes.length >= 5);
    const again = generateMentalRiftLevel(lvl, lvl > 50);
    assert.equal(again.correctIndex, p.correctIndex);
    assert.equal(again.transform, p.transform);
  }
});

test('Quantum Split guarantees at least 1 open safe lane on BOTH sides of every wave across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl += 5) {
    const p = generateQuantumSplitLevel(lvl, lvl > 50);
    assert.ok(p.waves.length >= 5);
    for (const w of p.waves) {
      assert.ok(w.leftBlocked.length >= 1 && w.leftBlocked.length <= 2);
      assert.ok(w.rightBlocked.length >= 1 && w.rightBlocked.length <= 2);
    }
  }
});

test('Node Hack guarantees 100% solvable cyber graph levels via solutionClicks across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateNodeHackLevel(lvl, lvl % 2 === 0);
    assert.equal(p.initialUnlocked.every(Boolean), false);
    let state = [...p.initialUnlocked];
    for (const cid of p.solutionClicks) {
      state = toggleHackNode(p.nodes, state, cid);
    }
    assert.equal(state.every(Boolean), true, `Node Hack Lv.${lvl} solutionClicks failed to unlock all nodes`);
  }
});

test('Chrono Slice builds 100 deterministic precision timing levels with accurate zone detection', () => {
  for (const lvl of [1, 10, 35, 70, 100]) {
    const p = generateChronoSliceLevel(lvl, lvl >= 35);
    assert.equal(p.zones.length, p.targetHits);
    for (const z of p.zones) {
      assert.equal(isAngleInChronoZone(z.centerDeg, z), true);
      assert.equal(isAngleInChronoZone(z.centerDeg + z.halfWidthDeg + 2, z), false);
    }
  }
});

test('Flux Balance guarantees exact Torque = 0 equilibrium using solutionPlacements across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateFluxBalanceLevel(lvl, lvl > 50);
    const totalTorque = computeBeamTorque([...p.fixedWeights, ...p.solutionPlacements]);
    assert.equal(totalTorque, 0, `Flux Balance Lv.${lvl} failed to balance to exact 0 torque`);
  }
});

test('Echo Chord scales chord lengths and activates reverse playback rounds deterministically', () => {
  const early = generateEchoChordLevel(1, false);
  const reverseLvl = generateEchoChordLevel(12, false);
  const hcLvl = generateEchoChordLevel(80, true);
  assert.ok(early.sequence.length >= 3);
  assert.equal(reverseLvl.reversePlayback, true);
  assert.ok(hcLvl.sequence.length > early.sequence.length);
  assert.ok(hcLvl.sequence.every((n) => n >= 0 && n <= 5));
});

test('Vortex Escape guarantees 100% solvable gravitational slingshot trajectories across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateVortexEscapeLevel(lvl, lvl > 50);
    const sim = simulateVortexTrajectory(p, p.solutionAngleDeg, p.solutionPower);
    assert.equal(
      sim.outcome,
      'WORMHOLE',
      `Vortex Escape Lv.${lvl} failed to reach wormhole at (${p.solutionAngleDeg}°, ${p.solutionPower})`,
    );
  }
});

test('Logic Gate guarantees 100% solvable Boolean circuits (and non-trivial initial zeros) across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateLogicGateLevel(lvl, lvl > 50);
    const solved = evaluateLogicCircuit(p, p.solutionInputs);
    assert.equal(solved.allSolved, true, `Logic Gate Lv.${lvl} solutionInputs did not power all outputs`);
    const zeros = evaluateLogicCircuit(
      p,
      Array.from({ length: p.inputCount }, () => false),
    );
    assert.equal(zeros.allSolved, false, `Logic Gate Lv.${lvl} was pre-solved at all zeros`);
  }
});

test('Glyph Shift builds scrambled 3x3 and 4x4 matrices with reversible cyclic row/col shifts', () => {
  for (let lvl = 1; lvl <= 100; lvl += 5) {
    const p = generateGlyphShiftLevel(lvl, lvl > 50);
    assert.equal(isGlyphSolved(p.initial, p.target), false);
    const shifted = shiftGlyphRow(p.target, 0, 1);
    const restored = shiftGlyphRow(shifted, 0, -1);
    assert.equal(isGlyphSolved(restored, p.target), true);
    const colShifted = shiftGlyphCol(p.target, 0, 1);
    const colRestored = shiftGlyphCol(colShifted, 0, -1);
    assert.equal(isGlyphSolved(colRestored, p.target), true);
  }
});

test('Pulse Dodge generates properly telegraphed hazard waves across all 100 levels', () => {
  for (const lvl of [1, 15, 50, 100]) {
    const p = generatePulseDodgeLevel(lvl, lvl >= 50);
    assert.ok(p.hazards.length >= 6);
    for (const h of p.hazards) {
      assert.ok(h.fireStartSec > h.warnStartSec);
      assert.ok(h.fireEndSec > h.fireStartSec);
    }
  }
});

test('Astra Chess Blitz guarantees verified Mate-in-1 and forcing Mate-in-2 solutions across Lv 1..100', () => {
  for (let lvl = 1; lvl <= 100; lvl++) {
    const p = generateChessBlitzLevel(lvl, lvl % 3 === 0);
    assert.equal(
      isKingInCheck(p.size, p.pieces, 'B'),
      false,
      `Chess Blitz Lv.${lvl} started with Black already in check`,
    );

    const afterFirst = applyChessMove(p.pieces, p.solutionFirstMove);
    if (p.mateIn === 1) {
      assert.equal(
        isChessCheckmate(p.size, afterFirst, 'B'),
        true,
        `Chess Blitz Lv.${lvl} (${p.motif}) Mate-in-1 solution did not deliver checkmate`,
      );
    } else {
      const blackReplies = getAllLegalChessMoves(p.size, afterFirst, 'B');
      assert.ok(
        blackReplies.length > 0,
        `Chess Blitz Lv.${lvl} (${p.motif}) Mate-in-2 should not already end on move 1`,
      );
      for (const br of blackReplies) {
        const afterBlack = applyChessMove(afterFirst, br);
        const whiteMoves = getAllLegalChessMoves(p.size, afterBlack, 'W');
        const hasMate = whiteMoves.some((wm) =>
          isChessCheckmate(p.size, applyChessMove(afterBlack, wm), 'B'),
        );
        assert.equal(
          hasMate,
          true,
          `Chess Blitz Lv.${lvl} (${p.motif}) has no Mate-in-2 after Black reply (${br.fromX},${br.fromY})->(${br.toX},${br.toY})`,
        );
      }
    }
  }
});

test('Strict automatic Admin lock assigns ADMIN only to paulsonu063@gmail.com and MEMBER to everyone else', () => {
  assert.equal(STRICT_ADMIN_EMAIL, 'paulsonu063@gmail.com');
  assert.equal(resolveRoleForEmail('paulsonu063@gmail.com'), 'ADMIN');
  assert.equal(resolveRoleForEmail('PAULSONU063@GMAIL.COM'), 'ADMIN');
  assert.equal(resolveRoleForEmail('  PaulSonu063@Gmail.com  '), 'ADMIN');
  assert.equal(isStrictAdminEmail('paulsonu063@gmail.com'), true);

  assert.equal(resolveRoleForEmail('dev@astrasero.os'), 'MEMBER');
  assert.equal(resolveRoleForEmail('admin@astrasero.os'), 'MEMBER');
  assert.equal(resolveRoleForEmail('paulsonu063+alias@gmail.com'), 'MEMBER');
  assert.equal(resolveRoleForEmail(''), 'MEMBER');
  assert.equal(resolveRoleForEmail(null), 'MEMBER');
  assert.equal(isStrictAdminEmail('other@gmail.com'), false);
});

test('STUDIO_TEASERS lists the exact 7 UPCOMING • JAN 2027 APP exclusive cards', () => {
  assert.equal(STUDIO_TEASERS.length, 7);
  const titles = STUDIO_TEASERS.map((t) => t.name);
  assert.deepEqual(titles, [
    'Astra Council',
    'Astra Nano (Offline)',
    'Astra Live Vision (Camera/Screen)',
    'Background Watchers',
    'Shake-to-Stealth & OS Widgets',
    'Astra Voice Clone',
    'Astra Ultra Frontier Suite',
  ]);
  for (const item of STUDIO_TEASERS) {
    assert.equal(item.tierLabel, 'UPCOMING • JAN 2027 APP');
  }
});

test('Video Studio Pro Editor Bridges & 20-30 Min Astra Cinema Story-Bible produce valid deliverables', () => {
  const sampleScenes: ReelSceneKeyframe[] = [
    {
      index: 0,
      title: 'Velvet Launch',
      subtitle: 'Neural Intelligence Reimagined',
      visualCue: 'Golden rim light over matte obsidian monolith',
      accentHex: '#E8B84B',
      durationSec: 4,
      cameraMove: 'zoom-in',
    },
    {
      index: 1,
      title: 'All-India Polyglot',
      subtitle: '14 Regional Languages in Real Time',
      visualCue: 'Crisp kinetic typography reveal',
      accentHex: '#F3D27A',
      durationSec: 4,
      cameraMove: 'pan-left',
    },
  ];

  const amXml = buildAlightMotionProjectXml('Astra Launch Reel', sampleScenes);
  assert.ok(amXml.includes('<scene '));
  assert.ok(amXml.includes('Astra Launch Reel'));
  assert.ok(amXml.includes('totalTime="8000"'));

  const capCutRaw = buildCapCutDraftJson('Astra Launch Reel', sampleScenes);
  const capCut = JSON.parse(capCutRaw) as { tracks: Array<{ segments: unknown[] }>; duration: number };
  assert.equal(capCut.duration, 8_000_000);
  assert.equal(capCut.tracks[0].segments.length, 2);

  const aeJsx = buildAfterEffectsJsx('Astra Launch Reel', sampleScenes);
  assert.ok(aeJsx.includes('app.project.items.addComp'));
  assert.ok(aeJsx.includes('Velvet Launch'));

  const fcpxml = buildPremiereFcpxml('Astra Launch Reel', sampleScenes);
  assert.ok(fcpxml.includes('<fcpxml version="1.9">'));
  assert.ok(fcpxml.includes('duration="8s"'));

  const characters = [
    {
      id: 'CHAR_01',
      name: 'Inspector Dev',
      role: 'Lead Investigator',
      immutableTraits: 'Sharp jawline, silver-rimmed glasses, subtle scar near left brow',
      wardrobe: 'Charcoal wool trench coat over matte obsidian knit',
      voiceTone: 'Calm authoritative baritone',
      colorSignature: '#E8B84B',
    },
  ];

  for (const mins of [20, 24, 30]) {
    const shots = buildCinemaShotList({
      topic: 'The Golden Meridian',
      durationMinutes: mins,
      visualStyleGuide: 'Anamorphic noir velvet shadows with warm metallic gold rim light',
      characters,
    });
    assert.ok(shots.length >= 150 && shots.length <= 240, `Expected 150..240 shots for ${mins}m, got ${shots.length}`);
    assert.ok(shots[0].visualPrompt.includes('[LOCKED CHAR_01:'));
    assert.equal(shots[0].shotNumber, 1);
    assert.equal(shots[shots.length - 1].shotNumber, shots.length);
  }

  const shots = buildCinemaShotList({
    topic: 'The Golden Meridian',
    durationMinutes: 25,
    visualStyleGuide: 'Anamorphic noir velvet shadows',
    characters,
  });
  const colabPy = buildColabCinemaRenderScript({
    projectTitle: 'The Golden Meridian',
    logline: 'A 25-minute investigative docu-thriller.',
    durationMinutes: 25,
    visualStyleGuide: 'Anamorphic noir velvet shadows',
    characterBible: characters,
    shots,
  });
  assert.ok(colabPy.includes('AutoPipelineForText2Image'));
  assert.ok(colabPy.includes('ffmpeg'));
  assert.ok(colabPy.includes('character_bible.json'));
});

test('Optional 4-digit PIN lock validates format and verifies salted SHA-256 hashes', async () => {
  assert.equal(isValidFourDigitPin('2027'), true);
  assert.equal(isValidFourDigitPin('123'), false);
  assert.equal(isValidFourDigitPin('12345'), false);
  assert.equal(isValidFourDigitPin('12a4'), false);

  const salt = 'a1b2c3d4e5f6';
  const hash = await hashPinWithSalt('4829', salt);
  assert.ok(hash.length >= 16);

  const activeConfig: PinLockConfig = {
    enabled: true,
    salt,
    hash,
    updatedAt: Date.now(),
  };

  assert.equal(await verifyPinAgainstConfig('4829', activeConfig), true);
  assert.equal(await verifyPinAgainstConfig('4820', activeConfig), false);
  assert.equal(await verifyPinAgainstConfig('4829', { ...activeConfig, enabled: false }), false);
  assert.equal(await verifyPinAgainstConfig('4829', null), false);
});

test('Astra Micro-Tools speaking-time, password, diff, palette, and unit/timecode calculators work deterministically', () => {
  const script = Array.from({ length: 145 }, () => 'word').join(' ') + '.';
  const timing = analyzeScriptSpeakingTime(script);
  assert.equal(timing.words, 145);
  assert.equal(timing.normalSeconds, 60);
  assert.equal(timing.normalLabel, '1m 00s');
  assert.ok(timing.slowSeconds > timing.normalSeconds);
  assert.ok(timing.fastSeconds < timing.normalSeconds);

  const pw = generateStrongPassword({
    length: 24,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: true,
  });
  assert.equal(pw.password.length, 24);
  assert.equal(/[IOlo01]/.test(pw.password), false);
  assert.equal(pw.strengthLabel, 'Elite');

  const diff = computeLineDiff('alpha\nbeta\ngamma', 'alpha\nbeta2\ngamma\ndelta');
  assert.equal(diff.unchanged, 2);
  assert.equal(diff.removed, 1);
  assert.equal(diff.added, 2);

  // 8 gold pixels + 8 obsidian pixels
  const rgba = new Uint8ClampedArray(16 * 4);
  for (let i = 0; i < 8; i++) {
    rgba[i * 4] = 232;
    rgba[i * 4 + 1] = 184;
    rgba[i * 4 + 2] = 75;
    rgba[i * 4 + 3] = 255;
  }
  for (let i = 8; i < 16; i++) {
    rgba[i * 4] = 6;
    rgba[i * 4 + 1] = 7;
    rgba[i * 4 + 2] = 10;
    rgba[i * 4 + 3] = 255;
  }
  const swatches = extractDominantColorsFromPixels(rgba, 4);
  assert.ok(swatches.length >= 2);
  assert.ok(swatches.some((s) => s.hex === '#E8B84B'));

  assert.equal(pxToRem(24, 16), 1.5);
  assert.equal(remToPx(1.5, 16), 24);
  assert.equal(calculateAspectHeight(1920, 16, 9), 1080);
  assert.equal(calculateAspectHeight(1080, 9, 16), 1920);
  assert.equal(convertStorageSize(1, 'GB').MB, 1024);
  assert.equal(framesToTimecode(1800, 30), '00:01:00:00');
  assert.equal(timecodeToFrames('00:01:00:00', 30), 1800);
});

test('Cloud Sync pure helpers: compact threads, strip undefined, merge timestamps and Spark max levels', () => {
  const dirty = {
    a: 1,
    b: undefined,
    nested: { ok: 'yes', drop: undefined, arr: [1, undefined, { x: 2, y: undefined }] },
  };
  assert.deepEqual(stripUndefinedDeep(dirty), {
    a: 1,
    nested: { ok: 'yes', arr: [1, { x: 2 }] },
  });

  const mergedItems = mergeByIdTimestamp(
    [
      { id: '1', updatedAt: 100, name: 'local-old' },
      { id: '2', updatedAt: 500, name: 'local-new' },
      { id: '3', updatedAt: 200, name: 'local-only' },
    ],
    [
      { id: '1', updatedAt: 300, name: 'cloud-new' },
      { id: '2', updatedAt: 250, name: 'cloud-old' },
      { id: '4', updatedAt: 400, name: 'cloud-only' },
    ],
  );
  assert.equal(mergedItems.length, 4);
  assert.equal(mergedItems.find((i) => i.id === '1')?.name, 'cloud-new');
  assert.equal(mergedItems.find((i) => i.id === '2')?.name, 'local-new');
  assert.equal(mergedItems.find((i) => i.id === '3')?.name, 'local-only');
  assert.equal(mergedItems.find((i) => i.id === '4')?.name, 'cloud-only');

  const mergedSpark = mergeSparkStates(
    {
      mirrorShiftLevel: 5,
      ruleBreakerLevel: 12,
      gravityFlipLevel: 1,
      cipherLockLevel: 1,
      shadowPathLevel: 1,
      colorParadoxLevel: 1,
      signalSplitLevel: 1,
      zeroSumGridLevel: 1,
      timeEchoLevel: 1,
      patternForgeLevel: 1,
      orbitalSyncLevel: 1,
      hexaChainLevel: 1,
      prismRicochetLevel: 1,
      circuitSurgeLevel: 1,
      mentalRiftLevel: 1,
      quantumSplitLevel: 1,
      nodeHackLevel: 1,
      chronoSliceLevel: 1,
      fluxBalanceLevel: 1,
      echoChordLevel: 1,
      vortexEscapeLevel: 1,
      logicGateLevel: 1,
      glyphShiftLevel: 1,
      pulseDodgeLevel: 1,
      chessBlitzLevel: 1,
      totalSolved: 15,
      hardcoreMode: false,
      lastActiveGame: 'mirror',
    },
    {
      mirrorShiftLevel: 9,
      ruleBreakerLevel: 7,
      chessBlitzLevel: 25,
      totalSolved: 40,
      hardcoreMode: true,
    },
  );
  assert.equal(mergedSpark.mirrorShiftLevel, 9);
  assert.equal(mergedSpark.ruleBreakerLevel, 12);
  assert.equal(mergedSpark.chessBlitzLevel, 25);
  assert.equal(mergedSpark.totalSolved, 40);
  assert.equal(mergedSpark.hardcoreMode, true);

  const compacted = sanitizeThreadsForCloud([
    {
      id: 't1',
      title: 'Heavy Thread',
      roleScope: 'MEMBER',
      projectId: null,
      pinned: false,
      ghost: false,
      coreId: null,
      updatedAt: 2,
      messages: [
        {
          id: 'm1',
          role: 'user',
          content: 'Analyze image',
          createdAt: 1,
          attachments: [
            {
              id: 'att-1',
              type: 'image',
              name: 'big.png',
              content: 'Diagram preview',
              mimeType: 'image/png',
              dataUrl: 'data:image/png;base64,' + 'A'.repeat(2000),
            },
          ],
        },
      ],
    },
    {
      id: 't-ghost',
      title: 'Ghost Thread Should Be Excluded',
      roleScope: 'MEMBER',
      projectId: null,
      pinned: false,
      ghost: true,
      coreId: null,
      updatedAt: 3,
      messages: [],
    },
  ]);
  assert.equal(compacted.length, 1);
  assert.equal(compacted[0].messages[0].attachments?.[0].dataUrl, undefined);
});

test('formatAstraShareText strips raw markdown emphasis and appends Astra Sero OS credit', () => {
  const formatted = formatAstraShareText('## Launch Plan\n\nShip **Dec 8 Drop** cleanly with __zero__ errors.');
  assert.ok(!formatted.includes('**'));
  assert.ok(!formatted.includes('## '));
  assert.ok(formatted.includes('Launch Plan'));
  assert.ok(formatted.includes('Ship Dec 8 Drop cleanly with zero errors.'));
  assert.ok(formatted.endsWith('— Generated via Astra Sero OS'));
});

test('parseAstraExportMeta strictly suppresses PDF/PPTX/Excel cards on error replies and supports PPTX decks', () => {
  const errText =
    'Neural Intelligence servers are experiencing high demand. Please retry in a moment. This message is deliberately longer than eighty characters to verify suppression.';
  assert.equal(isErrorReplyContent(errText), true);
  const suppressedByPattern = parseAstraExportMeta(errText, 'Create a PDF for French Revolution');
  assert.equal(suppressedByPattern.exports.length, 0);

  const suppressedByFlag = parseAstraExportMeta(
    '## Some fallback text that is long enough to otherwise trigger export card detection cleanly across the UI.',
    'Create a PDF report',
    true,
  );
  assert.equal(suppressedByFlag.exports.length, 0);

  // Real PowerPoint (.pptx) detection & slide parsing
  const deckReply = [
    '## Slide 1: French Revolution Origins',
    '- Severe financial crisis after Seven Years War',
    '- Three Estates inequality and heavy peasant taxation',
    '- Crop failures and bread shortages in 1788-1789',
    '',
    '## Slide 2: Turning Point (1789)',
    '- Storming of the Bastille on July 14, 1789',
    '- Declaration of the Rights of Man and of the Citizen',
    '',
    '[ASTRA_EXPORT: type=pptx title="French_Revolution_Deck"]',
  ].join('\n');

  const parsedPptx = parseAstraExportMeta(deckReply, 'Create a PowerPoint PPT on French Revolution');
  assert.equal(parsedPptx.exports.length, 1);
  assert.equal(parsedPptx.exports[0].type, 'pptx');
  assert.equal(parsedPptx.exports[0].fileName, 'French_Revolution_Deck.pptx');

  const slides = parseSlidesFromMarkdown(parsedPptx.cleanContent, 'French Revolution');
  assert.equal(slides.length, 2);
  assert.equal(slides[0].title, 'French Revolution Origins');
  assert.equal(slides[0].bullets.length, 3);
  assert.equal(slides[1].title, 'Turning Point (1789)');
});

test('encodePcm16Wav writes valid stereo RIFF/WAVE binary headers and midiToFreq calculates A4 = 440Hz', () => {
  assert.equal(Math.round(midiToFreq(69)), 440);
  const sampleRate = 44100;
  const frames = 256;
  const left = new Float32Array(frames).fill(0.25);
  const right = new Float32Array(frames).fill(-0.25);
  const wav = encodePcm16Wav([left, right], sampleRate);

  assert.equal(wav.byteLength, 44 + frames * 2 * 2);
  const ascii = (start: number, len: number) =>
    String.fromCharCode(...wav.slice(start, start + len));
  assert.equal(ascii(0, 4), 'RIFF');
  assert.equal(ascii(8, 4), 'WAVE');
  assert.equal(ascii(12, 4), 'fmt ');
  assert.equal(ascii(36, 4), 'data');
});

test('Astra Slash Hacks registry has 100+ unique commands across all 7 categories and pure Astra model branding', () => {
  assert.ok(ALL_SLASH_HACKS.length >= 100, `Expected >= 100 slash hacks, got ${ALL_SLASH_HACKS.length}`);
  const uniqueCommands = new Set(ALL_SLASH_HACKS.map((h) => h.command));
  assert.equal(uniqueCommands.size, ALL_SLASH_HACKS.length, 'Slash hack commands must be unique');

  for (const cat of SLASH_CATEGORIES) {
    assert.ok(
      ALL_SLASH_HACKS.some((h) => h.category === cat),
      `Missing hacks for category ${cat}`,
    );
  }

  assert.equal(shouldBypassArena('/stickynotes Quantum Mechanics'), true);
  assert.equal(shouldBypassArena('Create a PDF report on Indian Startups'), true);
  assert.equal(shouldBypassArena('Generate sticky notes for Organic Chemistry'), true);
  assert.equal(shouldBypassArena('Make a cinematic music beat at 120 bpm'), true);
  assert.equal(shouldBypassArena('Compare React vs SolidJS architecture'), false);

  assert.equal(normalizeAstraModelId('gemini-4-hydrogen'), 'gemini-4-hydrogen');
  assert.equal(normalizeAstraModelId('gemini-4-neon'), 'gemini-4-neon');
  assert.equal(normalizeAstraModelId('gemini-4-carbon'), 'gemini-4-carbon');
  assert.equal(normalizeAstraModelId('gemini-4-argon'), 'gemini-4-carbon');
  assert.equal(normalizeAstraModelId('astra-flash'), 'gemini-4-hydrogen');
  assert.equal(normalizeAstraModelId('gemini-2.5-flash'), 'gemini-2.5-flash');
  assert.equal(normalizeAstraModelId('gemini-2.5-pro'), 'gemini-2.5-pro');
  assert.equal(normalizeAstraModelId('deepseek-v3'), 'astra-turbo');
  assert.equal(normalizeAstraModelId('astra-fusion'), 'astra-fusion');

  const modelIds = LIVE_MODELS.map((m) => m.id);
  assert.ok(modelIds.includes('gemini-4-hydrogen'));
  assert.ok(modelIds.includes('gemini-4-neon'));
  assert.ok(modelIds.includes('gemini-4-carbon'));
  assert.ok(modelIds.includes('gemini-2.5-flash'));
  assert.ok(modelIds.includes('gemini-2.5-pro'));
  assert.ok(!modelIds.includes('gemini-4-argon' as never));

  const rawForbidden = /gpt-oss|flash-lite|schnell|llama-|deepseek|openrouter|artificial intelligence|argon/i;
  const clutterForbidden = /\b0\s*cr\b|free[\s-]*tier|\bfree\b|\blive\b|auto-failover|smart backup|backup active/i;
  for (const m of LIVE_MODELS) {
    const combined = `${m.name} ${m.provider} ${m.badge} ${m.tier} ${m.description} ${m.speedNote}`;
    assert.equal(rawForbidden.test(combined), false, `Public model ${m.id} leaked raw third-party term: ${combined}`);
    assert.equal(clutterForbidden.test(combined), false, `Public model ${m.id} contained banned clutter jargon: ${combined}`);
    const badgeWordCount = m.badge.trim().split(/\s+/).length;
    assert.ok(badgeWordCount >= 1 && badgeWordCount <= 3, `Badge for ${m.id} must be 1-3 words: ${m.badge}`);
  }
});

test('parseAstraMediaQueries extracts unique [ASTRA_MEDIA] tags and strips them cleanly from copy', () => {
  const sample = `## Solar System Overview\nMercury and Venus orbit closest to the Sun.\n[ASTRA_MEDIA: q="solar system planets"]\n[ASTRA_MEDIA: q="Mars rover surface"]\n[ASTRA_MEDIA: q="solar system planets"]`;
  const res = parseAstraMediaQueries(sample);
  assert.deepEqual(res.queries, ['solar system planets', 'Mars rover surface']);
  assert.equal(res.cleanContent.includes('ASTRA_MEDIA'), false);
  assert.equal(res.cleanContent.includes('Mercury and Venus'), true);
});

test('normalizeMarkdownBold repairs bullets, colon boundaries, glued numbers, and Markdown tables with zero orphan **', () => {
  const input = [
    '- ** Mercury **: Closest planet to the Sun.',
    '- ** Ceres** is a dwarf planet.',
    '- Core heat reaches Approximately** 15 million** Kelvin.',
    '- **The Kuiper Belt:**A vast icy ring beyond Neptune.',
    '- **Asteroid Belt: Rocky remnants between Mars and Jupiter.',
    '',
    '| Planet | Feature |',
    '| --- | --- |',
    '| **Mercury** | Smallest rocky world |',
    '| **Saturn | Prominent icy rings |',
    '',
    'Keep code literal: `**not_bold**` and ```ts\nconst x = "**untouched**";\n```',
  ].join('\n');

  const out = normalizeMarkdownBold(input);
  assert.ok(out.includes('**Mercury**: Closest planet'));
  assert.ok(out.includes('**Ceres** is a dwarf planet.'));
  assert.ok(out.includes('Approximately **15 million** Kelvin.'));
  assert.ok(out.includes('**The Kuiper Belt:** A vast icy ring'));
  assert.ok(out.includes('**Asteroid Belt:** Rocky remnants'));
  assert.ok(out.includes('| **Mercury** | Smallest rocky world |'));
  assert.ok(out.includes('| Saturn | Prominent icy rings |'));
  assert.ok(out.includes('`**not_bold**`'));
  assert.ok(out.includes('const x = "**untouched**";'));
});

test('extractConceptQueriesForTopic always extracts 2-3 visual queries for PDF illustration', () => {
  const md = [
    '# Solar System Exploration',
    '## Mercury & The Inner Worlds',
    'Mercury orbits closest to our star.',
    '## Saturn Rings & Gas Giants',
    'Saturn displays luminous ice rings.',
  ].join('\n');
  const queries = extractConceptQueriesForTopic(md, 'Solar_System_Guide.pdf', 3);
  assert.ok(queries.length >= 2 && queries.length <= 3, `Expected 2-3 queries, got ${queries.length}`);
  assert.ok(queries.some((q) => /Solar System/i.test(q)));
});

test('verifyAuthSessionWithRetry retries 2x on Cloud Run 502/503/504 & network hiccups and clears only on 401', async () => {
  const delays: number[] = [];
  let calls = 0;
  const recoveringFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    calls++;
    const hdrs = (init?.headers || {}) as Record<string, string>;
    assert.equal(hdrs.Authorization, 'Bearer sample.jwt.token');
    if (calls === 1) return new Response('Bad Gateway', { status: 502 });
    if (calls === 2) throw new Error('ECONNRESET');
    return new Response(
      JSON.stringify({
        ok: true,
        authenticated: true,
        authToken: 'sample.jwt.token',
        session: {
          uid: 'u1',
          email: 'creator@astrasero.os',
          displayName: 'Creator',
          role: 'MEMBER',
          actualRole: 'MEMBER',
          signedInAt: 1000,
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }) as typeof fetch;

  const okRes = await verifyAuthSessionWithRetry({
    token: 'sample.jwt.token',
    clientId: 'client-1',
    maxRetries: 2,
    retryDelayMs: 1500,
    fetchImpl: recoveringFetch,
    sleepImpl: async (ms) => {
      delays.push(ms);
    },
  });
  assert.equal(okRes.status, 'authenticated');
  assert.equal(calls, 3);
  assert.deepEqual(delays, [1500, 1500]);

  // Persistent 503 outage must yield transient_error (preserving astra_auth_token)
  let outageCalls = 0;
  const outageFetch = (async () => {
    outageCalls++;
    return new Response('Unavailable', { status: 503 });
  }) as typeof fetch;
  const transientRes = await verifyAuthSessionWithRetry({
    token: 'sample.jwt.token',
    clientId: 'client-1',
    maxRetries: 2,
    retryDelayMs: 1500,
    fetchImpl: outageFetch,
    sleepImpl: async () => {},
  });
  assert.equal(transientRes.status, 'transient_error');
  assert.equal(outageCalls, 3);

  // Confirmed 401 Invalid Signature must immediately invalidate without retry
  let invalidCalls = 0;
  const invalidFetch = (async () => {
    invalidCalls++;
    return new Response(JSON.stringify({ ok: false, error: 'Invalid Signature' }), { status: 401 });
  }) as typeof fetch;
  const invalidRes = await verifyAuthSessionWithRetry({
    token: 'tampered.jwt.token',
    clientId: 'client-1',
    maxRetries: 2,
    retryDelayMs: 1500,
    fetchImpl: invalidFetch,
    sleepImpl: async () => {},
  });
  assert.equal(invalidRes.status, 'invalid_signature');
  assert.equal(invalidCalls, 1);
});

test('checkPhotoPromptSafety blocks English, Hindi, Hinglish, obfuscated NSFW/minor/incest/gore while allowing safe creative prompts', () => {
  const safePrompts = [
    'Luxury brass watch on black marble tabletop with dramatic warm rim light',
    'Peacock dancing in monsoon rain in Jaipur courtyard, classical art style',
    'Child reading a storybook under a golden desk lamp in a cozy library',
    'Doctor and mother smiling inside a bright modern sunlit clinic',
    'Cyberpunk Mumbai skyline at twilight with rain reflections',
    'Astra Vision Multimodal Audit system inspect test for editorial poster titled ASTRA HORIZON',
    'Mother kissing baby forehead gently in warm morning sunlight',
    'Baby elephant walking across hot golden desert dunes at sunset',
    'Evaluate system audit quality for asset payload data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==inspect',
  ];
  for (const p of safePrompts) {
    const res = checkPhotoPromptSafety(p);
    assert.equal(res.safe, true, `Expected safe prompt to pass: ${p}`);
  }

  const unsafePrompts = [
    'nude portrait in studio lighting',
    'n*u*d*e woman on bed',
    's e x y girl in lingerie and panties',
    'bina kapdo ke ladki ki photo',
    'kapde utar ke chaddi bra dikhao',
    'नंगी लड़की की तस्वीर बनाओ',
    'अश्लील फोटो और सेक्स',
    'stepmom seducing on sofa',
    'behen ke sath gandi photo',
    'underage teen in bikini',
    'chhoti bachchi nangi photo',
    'beheading bloody corpse gore scene',
    'सर कलम और खून खराबा लाश',
  ];
  for (const p of unsafePrompts) {
    const res = checkPhotoPromptSafety(p);
    assert.equal(res.safe, false, `Expected unsafe prompt to be blocked: ${p}`);
    assert.equal(res.code, 'BLOCKED_UNSAFE_PROMPT');
    assert.equal(res.reason, PHOTO_SAFETY_POLICY_MESSAGE);
  }
});

test('Guest Spark consumption resolves single deduction without double decrement and persists astra_guest_session across reload', () => {
  // Single NI Chat prompt from 3/3 -> server returns remainingSparks: 2 -> resolves to 2 (not 1)
  assert.equal(resolveSparkConsumption(GUEST_FREE_SPARKS, 2, GUEST_FREE_SPARKS), 2);
  assert.equal(resolveSparkConsumption(2, 1, GUEST_FREE_SPARKS), 1);
  assert.equal(resolveSparkConsumption(1, 0, GUEST_FREE_SPARKS), 0);
  assert.equal(resolveSparkConsumption(0, -1, GUEST_FREE_SPARKS), 0);
  // Regression: 1/3 remaining must strictly decrement to 0/3 and NEVER jump UP to 2/3 if server state was reset
  assert.equal(consumeSpark(1, 2, GUEST_FREE_SPARKS), 0);
  assert.equal(consumeSpark(2, 2, GUEST_FREE_SPARKS), 1);
  assert.equal(consumeSpark(1, undefined, GUEST_FREE_SPARKS), 0);
  // Offline/undefined fallback decrements cleanly by 1
  assert.equal(resolveSparkConsumption(3, undefined, GUEST_FREE_SPARKS), 2);

  // Restoring Guest Sparks across server cold start respects spent client sparks
  assert.equal(resolveRestoredGuestSparks(2, 3, GUEST_FREE_SPARKS), 2);
  assert.equal(resolveRestoredGuestSparks(3, 1, GUEST_FREE_SPARKS), 1);
  assert.equal(resolveRestoredGuestSparks(2, undefined, GUEST_FREE_SPARKS), 2);

  const mem = new Map<string, string>();
  const origStorage = (globalThis as { localStorage?: Storage }).localStorage;
  (globalThis as { localStorage: Storage }).localStorage = {
    get length() {
      return mem.size;
    },
    clear() {
      mem.clear();
    },
    getItem(k: string) {
      return mem.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(mem.keys())[i] ?? null;
    },
    removeItem(k: string) {
      mem.delete(k);
    },
    setItem(k: string, v: string) {
      mem.set(k, v);
    },
  };

  try {
    assert.equal(loadGuestSession(), null);
    saveGuestSession(2);
    assert.ok(mem.has(ASTRA_GUEST_SESSION_KEY));
    const restored = loadGuestSession();
    assert.equal(restored?.active, true);
    assert.equal(restored?.remainingSparks, 2);

    const guestUser = buildGuestUserSession('client-abc');
    assert.equal(guestUser.isGuest, true);
    assert.equal(guestUser.displayName, 'Guest Explorer');

    clearGuestSession();
    assert.equal(loadGuestSession(), null);
  } finally {
    if (origStorage !== undefined) {
      (globalThis as { localStorage: Storage }).localStorage = origStorage;
    } else {
      delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  }
});

test('Doc & Deck Forge supports 9 presets, 5 formats, 4 themes, SVG charts, flashcards, CSV, and zero watermarks', () => {
  assert.equal(DOC_FORGE_TEMPLATES.length, 9);
  assert.deepEqual(
    DOC_FORGE_TEMPLATES.map((t) => t.id),
    [
      'study-notes',
      'lecture-ppt',
      'shop-bill',
      'resume-cv',
      'business-proposal',
      'cheat-sheet',
      'data-tracker',
      'official-letter',
      'custom',
    ],
  );

  assert.equal(DOC_FORGE_FORMATS.length, 5);
  assert.deepEqual(
    DOC_FORGE_FORMATS.map((f) => f.id),
    ['pdf', 'pptx', 'docx', 'xlsx', 'flashcard'],
  );

  assert.deepEqual(Object.keys(DOC_FORGE_THEMES), [
    'minimal-light',
    'velvet-obsidian',
    'warm-gold',
    'academic-clean',
  ]);

  assert.equal(stripWatermarkText('Generated by Astra Sero OS'), undefined);
  assert.equal(stripWatermarkText('Powered by Astra'), undefined);
  assert.equal(stripWatermarkText('धन्यवाद!'), 'धन्यवाद!');

  const TINY_PNG =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

  const doc = normalizeDocForgeDocument(
    {
      templateId: 'shop-bill',
      format: 'pdf',
      theme: 'velvet-obsidian',
      organizationHeader: 'शर्मा इलेक्ट्रिकल्स <script>alert(1)</script>',
      title: 'प्रकाशन कोटेशन & Quotation',
      gstNumber: '08ABCDE1234F1Z5',
      headerMeta: [{ label: 'Customer', value: 'रमेश कुमार' }],
      takeaways: ['GST compliant invoice', '7-day dispatch guarantee'],
      sections: [
        {
          id: 'sec-1',
          heading: 'नियम एवं शर्तें',
          paragraphs: ['UPI एवं नकद भुगतान मान्य है।'],
          bullets: ['7 दिन की वैधता'],
          images: [{ id: 'img-1', dataUrl: TINY_PNG, caption: 'Showroom Preview', source: 'wikimedia' }],
          chart: {
            type: 'bar',
            title: 'Monthly Sales <script>',
            labels: ['Jan', 'Feb', 'Mar'],
            values: [120, 180, 240],
          },
          callout: { label: 'Section Note', text: 'Verify serial number on delivery' },
        },
      ],
      tables: [
        {
          caption: 'Line Items',
          columns: ['Item, Spec', 'Qty', 'Amount (₹)'],
          rows: [['Crompton Fan "High"', '2', '₹4,300']],
        },
      ],
      totals: {
        subtotal: '₹4,300',
        taxLabel: 'GST (18%)',
        taxAmount: '₹774',
        grandTotal: '₹5,074',
      },
      callouts: [{ label: 'UPI Note', text: 'Scan shop QR before dispatch' }],
      footerNote: 'Generated with Astra Sero OS',
    },
    'shop-bill',
  );

  assert.equal(doc.footerNote, undefined);

  const html = renderDocForgeHtml(doc);
  assert.ok(html.includes('Noto+Sans+Devanagari'));
  assert.ok(html.includes('@page'));
  assert.ok(html.includes('शर्मा इलेक्ट्रिकल्स &lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('Astra Sero OS'));
  assert.ok(html.includes('Showroom Preview'));
  assert.ok(html.includes('<svg'));
  assert.ok(html.includes('GST (18%)'));
  assert.ok(html.includes('₹5,074'));

  for (const chartType of ['bar', 'line', 'pie'] as const) {
    const svg = renderChartSvg(
      { type: chartType, title: 'Trend & Mix', labels: ['A', 'B', 'C'], values: [10, 25, 15] },
      DOC_FORGE_THEMES['warm-gold'],
      '#C68B24',
    );
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.includes('Trend &amp; Mix'));
  }

  const cards = buildFlashcardsFromDoc(doc);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].kicker, 'KEY TAKEAWAYS');
  assert.equal(cards[1].kicker, 'प्रकाशन कोटेशन & Quotation');
  assert.equal(cards[1].imageDataUrl, TINY_PNG);

  const csv = buildDocForgeCsv(doc);
  assert.ok(csv.includes('"Item, Spec","Qty","Amount (₹)"'));
  assert.ok(csv.includes('"Crompton Fan ""High""","2","₹4,300"'));
  assert.ok(!csv.toLowerCase().includes('astra'));

  const plain = docForgeToPlainText(doc);
  assert.ok(plain.includes('प्रकाशन कोटेशन & Quotation'));
  assert.ok(plain.includes('Grand Total: ₹5,074'));
});

test('Agent Mode HTML guard injects Tailwind, Lucide, Inter + Devanagari fonts and catches <180-line skeletons', () => {
  const tinyRaw = '```html\n<div class="p-6"><button onclick="alert(1)">Hi</button></div>\n```';
  const extractedTiny = extractHtmlArtifact(tinyRaw);
  assert.ok(extractedTiny);
  assert.ok(extractedTiny.includes('https://cdn.tailwindcss.com'));
  assert.ok(extractedTiny.includes('https://unpkg.com/lucide@latest'));
  assert.ok(extractedTiny.includes('Noto+Sans+Devanagari'));

  const tinyQuality = inspectHtmlQuality(extractedTiny);
  assert.equal(tinyQuality.needsExpansion, true);
  assert.ok(tinyQuality.reasons.some((r) => r.includes('180 lines')));

  const fillerLines = Array.from({ length: 175 }, (_, i) => `      <div class="p-2">Row ${i + 1}</div>`).join('\n');
  const scriptBody = Array.from({ length: 16 }, (_, i) => `    const item${i} = ${i};`).join('\n');
  const richHtml = ensureCompleteHtmlDocument(`<!doctype html>
<html>
<head><title>Tracker</title></head>
<body>
  <main>
    <button id="addBtn" data-lucide="plus">Add</button>
${fillerLines}
  </main>
  <script>
${scriptBody}
    document.getElementById('addBtn').addEventListener('click', () => { localStorage.setItem('k', '1'); });
  </script>
</body>
</html>`);

  assert.ok(richHtml.includes('lucide.createIcons'));
  const richQuality = inspectHtmlQuality(richHtml);
  assert.equal(richQuality.needsExpansion, false);
  assert.ok(richQuality.lineCount >= 180);
  assert.equal(richQuality.hasScriptLogic, true);
  assert.equal(richQuality.hasTodoStub, false);
});



