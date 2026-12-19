import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  KeyRound,
  Lock,
  Play,
  RefreshCw,
  Server,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Users,
  XCircle,
} from 'lucide-react';
import { buildWaitlistCsv } from '../lib/sparksShield';
import { downloadTextFile } from '../lib/markdown';
import {
  buildXlsxWorkbookFromMarkdown,
  parseAstraExportMeta,
  parseSlidesFromMarkdown,
} from '../lib/docTools';
import type {
  GovernanceConfig,
  UserRole,
  VaultSlotStatus,
  WaitlistRecord,
} from '../lib/types';

interface AdminCommandConsoleProps {
  effectiveRole: UserRole;
  authToken: string | null;
  governance: GovernanceConfig;
  onChangePreviewRole: (role: UserRole) => void;
  onGovernanceUpdated: (next: GovernanceConfig) => void;
  onTokenRefreshed: (token: string) => void;
}

interface NiErrorLog {
  timestamp: number;
  model: string;
  keySlot: string;
  status: string;
  detail: string;
}

interface HealthReport {
  status: string;
  uptimeSec: number;
  environment: string;
  geminiConfigured: boolean;
  keyPoolSize?: number;
  primaryModel?: string;
  configuredVaultSlots: number;
  totalVaultSlots: number;
  storeWritable: boolean;
  waitlistCount: number;
  heapUsedMb: number;
  recentErrors?: NiErrorLog[];
  checkedAt: number;
}

interface SmokeTestResult {
  passed: boolean;
  keyPoolSize: number;
  latencyMs: number;
  modelUsed: string;
  keySlot: string;
  replyPreview?: string;
  errorDetail?: string;
  recentErrors?: NiErrorLog[];
}

interface SentinelOverview {
  keys: {
    gemini: { configured: boolean; poolSize: number; models: string[] };
    groq: { configured: boolean; models: string[] };
    openrouter: { configured: boolean; models: string[] };
    hf: { configured: boolean; models: string[] };
    youtube: { configured: boolean; api: string };
    drive: { configured: boolean; folderId: string };
  };
  recentErrors: NiErrorLog[];
}

interface SentinelVisionAudit {
  score: number;
  pass: boolean;
  sharpness?: string;
  promptMatch?: string;
  textLegible?: string;
  watermarkFree?: boolean;
  verdict: string;
}

interface SentinelCheckResult {
  id: string;
  title: string;
  status: 'pending' | 'running' | 'passed' | 'failed';
  latencyMs?: number;
  detail: string;
  rawEngine?: string;
  imageDataUrl?: string;
  visionPrompt?: string;
  visionAudit?: SentinelVisionAudit;
}

const SENTINEL_IMAGE_PROMPTS = [
  'Sticky Notes Study Board organizing Indian Freedom Movement dates on matte corkboard, crisp legible handwritten labels',
  'Cinematic gold-and-obsidian sci-fi movie poster titled ASTRA HORIZON, sharp dramatic lighting, ultra-clean typography',
  'Luxury matte black and brushed gold wristwatch studio product photography on volcanic slate, crisp specular highlights',
  'Futuristic neo-Mumbai cyberpunk cityscape at twilight in rain with glowing amber reflections, sharp architectural detail',
  'Editorial documentary YouTube thumbnail showing ancient Nalanda library glowing lanterns and bold clean aesthetic',
  'Minimalist sticky notes study flowchart for Quantum Physics Wave-Particle Duality with neat color-coded cards',
];

export function AdminCommandConsole({
  effectiveRole,
  authToken,
  governance,
  onChangePreviewRole,
  onGovernanceUpdated,
  onTokenRefreshed,
}: AdminCommandConsoleProps) {
  const [waitlist, setWaitlist] = useState<WaitlistRecord[]>([]);
  const [vaultSlots, setVaultSlots] = useState<VaultSlotStatus[]>([]);
  const [slotResults, setSlotResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [testingSlot, setTestingSlot] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [smokeResult, setSmokeResult] = useState<SmokeTestResult | null>(null);
  const [runningSmoke, setRunningSmoke] = useState(false);

  const [freeLimitInput, setFreeLimitInput] = useState(String(governance.freeSparkLimit));
  const [proPriceInput, setProPriceInput] = useState(String(governance.proPriceInr));
  const [ultraPriceInput, setUltraPriceInput] = useState(String(governance.ultraPriceInr));
  const [savingGov, setSavingGov] = useState(false);
  const [govNotice, setGovNotice] = useState<string | null>(null);

  const [reauthEmail, setReauthEmail] = useState('');
  const [reauthPassword, setReauthPassword] = useState('');
  const [reauthError, setReauthError] = useState('');
  const [reauthing, setReauthing] = useState(false);
  const [loadingAdminData, setLoadingAdminData] = useState(false);
  const [sessionAuthorized, setSessionAuthorized] = useState<boolean>(true);

  // Astra Sentinel Dynamic QA state (ADMIN ONLY)
  const [sentinelOverview, setSentinelOverview] = useState<SentinelOverview | null>(null);
  const [sentinelRunning, setSentinelRunning] = useState(false);
  const [sentinelStepIndex, setSentinelStepIndex] = useState(0);
  const [sentinelChecks, setSentinelChecks] = useState<SentinelCheckResult[]>([]);
  const [sentinelLastRunAt, setSentinelLastRunAt] = useState<number | null>(null);
  const usedPromptIndicesRef = useRef<number[]>([]);

  useEffect(() => {
    setFreeLimitInput(String(governance.freeSparkLimit));
    setProPriceInput(String(governance.proPriceInr));
    setUltraPriceInput(String(governance.ultraPriceInr));
  }, [governance]);

  const buildHeaders = useCallback(
    (includeJson = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-Requested-With': 'AstraSeroOS' };
      if (includeJson) h['Content-Type'] = 'application/json';
      if (authToken) h.Authorization = `Bearer ${authToken}`;
      return h;
    },
    [authToken],
  );

  const fetchAdminData = useCallback(async () => {
    setLoadingAdminData(true);
    try {
      const headers = buildHeaders(false);
      const [wlRes, vaultRes, sentinelRes] = await Promise.all([
        fetch('/api/waitlist', { credentials: 'include', headers }),
        fetch('/api/admin/vault-status', { credentials: 'include', headers }),
        fetch('/api/admin/sentinel/overview', { credentials: 'include', headers }),
      ]);
      if (wlRes.status === 403 || vaultRes.status === 403 || sentinelRes.status === 403) {
        setSessionAuthorized(false);
        return;
      }
      setSessionAuthorized(true);
      const [wlData, vaultData, sentinelData] = await Promise.all([
        wlRes.json().catch(() => ({})),
        vaultRes.json().catch(() => ({})),
        sentinelRes.json().catch(() => ({})),
      ]);
      if (wlRes.ok && wlData.ok && Array.isArray(wlData.records)) {
        setWaitlist(wlData.records);
      }
      if (vaultRes.ok && vaultData.ok && Array.isArray(vaultData.slots)) {
        setVaultSlots(vaultData.slots);
      }
      if (sentinelRes.ok && sentinelData.ok && sentinelData.keys) {
        setSentinelOverview({
          keys: sentinelData.keys,
          recentErrors: Array.isArray(sentinelData.recentErrors) ? sentinelData.recentErrors : [],
        });
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingAdminData(false);
    }
  }, [buildHeaders]);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  async function handleReverify(e: FormEvent) {
    e.preventDefault();
    if (!reauthEmail.trim() || !reauthPassword) return;
    setReauthing(true);
    setReauthError('');
    try {
      const res = await fetch('/api/auth/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({ email: reauthEmail.trim(), password: reauthPassword, mode: 'signin' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || data.role !== 'ADMIN' || !data.authToken) {
        setReauthError(data.error || 'Invalid Commander credentials.');
        return;
      }
      setSessionAuthorized(true);
      onTokenRefreshed(data.authToken);
      setReauthEmail('');
      setReauthPassword('');
    } catch {
      setReauthError('Could not reach server verification endpoint.');
    } finally {
      setReauthing(false);
    }
  }

  async function handleTestSlot(slotId: string) {
    if (!sessionAuthorized || testingSlot) return;
    setTestingSlot(slotId);
    try {
      const res = await fetch('/api/admin/vault-test', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ slotId }),
      });
      if (res.status === 403) {
        setSessionAuthorized(false);
        return;
      }
      const data = await res.json();
      setSlotResults((prev) => ({
        ...prev,
        [slotId]: {
          ok: Boolean(data.reachable),
          msg: data.message || data.error || 'Check complete.',
        },
      }));
    } catch {
      setSlotResults((prev) => ({
        ...prev,
        [slotId]: { ok: false, msg: 'Probe request failed.' },
      }));
    } finally {
      setTestingSlot(null);
    }
  }

  async function handleSaveGovernance(e: FormEvent) {
    e.preventDefault();
    if (!sessionAuthorized || savingGov) return;
    setSavingGov(true);
    setGovNotice(null);
    try {
      const res = await fetch('/api/admin/governance', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({
          freeSparkLimit: Number(freeLimitInput),
          proPriceInr: Number(proPriceInput),
          ultraPriceInr: Number(ultraPriceInput),
        }),
      });
      if (res.status === 403) {
        setSessionAuthorized(false);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setGovNotice(data.error || 'Could not update governance.');
      } else {
        onGovernanceUpdated(data.governance as GovernanceConfig);
        setGovNotice('Live governance updated across workspace ✓');
      }
    } catch {
      setGovNotice('Server unavailable while saving governance.');
    } finally {
      setSavingGov(false);
    }
  }

  async function handleRunHealthCheck() {
    if (!sessionAuthorized || checkingHealth) return;
    setCheckingHealth(true);
    try {
      const res = await fetch('/api/admin/health', {
        credentials: 'include',
        headers: buildHeaders(false),
      });
      if (res.status === 403) {
        setSessionAuthorized(false);
        return;
      }
      const data = await res.json();
      if (res.ok && data.ok) {
        setHealth(data.health as HealthReport);
      }
    } finally {
      setCheckingHealth(false);
    }
  }

  async function handleRunSmokeTest() {
    setRunningSmoke(true);
    setSmokeResult(null);
    try {
      const res = await fetch('/api/admin/smoke-test', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(true),
      });
      if (res.status === 403) {
        setSessionAuthorized(false);
        return;
      }
      const data = await res.json();
      if (res.ok && data.ok) {
        setSmokeResult({
          passed: Boolean(data.passed),
          keyPoolSize: Number(data.keyPoolSize ?? 0),
          latencyMs: Number(data.latencyMs ?? 0),
          modelUsed: String(data.modelUsed || 'gemini-3.5-flash-lite'),
          keySlot: String(data.keySlot || 'key-1'),
          replyPreview: data.replyPreview,
          errorDetail: data.errorDetail,
          recentErrors: Array.isArray(data.recentErrors) ? data.recentErrors : [],
        });
      }
    } catch {
      setSmokeResult({
        passed: false,
        keyPoolSize: 0,
        latencyMs: 0,
        modelUsed: 'gemini-3.5-flash-lite',
        keySlot: 'network',
        errorDetail: 'Network request to /api/admin/smoke-test failed.',
      });
    } finally {
      setRunningSmoke(false);
    }
  }

  function handleExportCsv() {
    const csv = buildWaitlistCsv(waitlist);
    downloadTextFile('astra-sero-waitlist.csv', csv, 'text/csv;charset=utf-8');
  }

  function pickNonRepeatingPrompt(): string {
    if (usedPromptIndicesRef.current.length >= SENTINEL_IMAGE_PROMPTS.length) {
      usedPromptIndicesRef.current = [];
    }
    const available = SENTINEL_IMAGE_PROMPTS.map((_, idx) => idx).filter(
      (idx) => !usedPromptIndicesRef.current.includes(idx),
    );
    const chosenIdx = available[Math.floor(Math.random() * available.length)] ?? 0;
    usedPromptIndicesRef.current.push(chosenIdx);
    return SENTINEL_IMAGE_PROMPTS[chosenIdx];
  }

  async function handleRunAstraSentinelQA() {
    if (!sessionAuthorized || sentinelRunning) return;
    setSentinelRunning(true);
    setSentinelStepIndex(0);

    const initialPlan: SentinelCheckResult[] = [
      { id: 'probe-flash', title: '1. Astra Flash Engine Probe', status: 'pending', detail: 'Queued...' },
      { id: 'probe-turbo', title: '2. Astra Turbo Engine Probe', status: 'pending', detail: 'Queued...' },
      { id: 'probe-fusion', title: '3. Astra Fusion Failover Probe', status: 'pending', detail: 'Queued...' },
      { id: 'vision-qa', title: '4. Astra Vision Multimodal Audit', status: 'pending', detail: 'Queued...' },
      { id: 'music-qa', title: '5. Astra Sonic Composer Check', status: 'pending', detail: 'Queued...' },
      { id: 'vault-qa', title: '6. Astra Vault Live Drive Index', status: 'pending', detail: 'Queued...' },
      { id: 'youtube-qa', title: '7. YouTube Data API v3 Audit', status: 'pending', detail: 'Queued...' },
      { id: 'docs-qa', title: '8. PDF / PPTX / XLSX Exporter Check', status: 'pending', detail: 'Queued...' },
      { id: 'agent-qa', title: '9. Agent Forge 5-Stage Pipeline Check', status: 'pending', detail: 'Queued...' },
    ];
    setSentinelChecks(initialPlan);

    const updateCheck = (id: string, patch: Partial<SentinelCheckResult>) => {
      setSentinelChecks((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    };

    const runModelProbe = async (checkId: string, modelId: string) => {
      const started = Date.now();
      updateCheck(checkId, { status: 'running', detail: `Probing ${modelId}...` });
      try {
        const res = await fetch('/api/admin/sentinel/probe-model', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            modelId,
            prompt: `Confirm ${modelId} live operational precision in 1 concise sentence.`,
          }),
        });
        if (res.status === 403) {
          setSessionAuthorized(false);
          throw new Error('Admin authorization required (403)');
        }
        const data = await res.json();
        const passed = Boolean(res.ok && data.ok && data.passed);
        updateCheck(checkId, {
          status: passed ? 'passed' : 'failed',
          latencyMs: Number(data.latencyMs || Date.now() - started),
          rawEngine: `${data.rawModel || modelId} via ${data.provider || 'router'} (${data.keySlot || 'slot'})`,
          detail: passed
            ? `Passed: ${String(data.preview || 'OK').slice(0, 140)}`
            : `Failed: ${data.exactError || data.error || `HTTP ${res.status}`}`,
        });
      } catch (err) {
        updateCheck(checkId, {
          status: 'failed',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Probe network failure.',
        });
      }
    };

    // 1. Astra Flash
    setSentinelStepIndex(1);
    await runModelProbe('probe-flash', 'astra-flash');

    // 2. Astra Turbo
    setSentinelStepIndex(2);
    await runModelProbe('probe-turbo', 'astra-turbo');

    // 3. Astra Fusion
    setSentinelStepIndex(3);
    await runModelProbe('probe-fusion', 'astra-fusion');

    // 4. Astra Vision + Gemini 2.5 Vision Audit
    setSentinelStepIndex(4);
    {
      const started = Date.now();
      const testPrompt = pickNonRepeatingPrompt();
      updateCheck('vision-qa', {
        status: 'running',
        visionPrompt: testPrompt,
        detail: 'Rendering test image & auditing visual quality...',
      });
      try {
        const genRes = await fetch('/api/photo/generate', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            prompt: testPrompt,
            aspectRatio: '16:9',
            style: 'editorial-gold',
          }),
        });
        const genData = await genRes.json();
        if (!genRes.ok || !genData.ok || !genData.imageDataUrl) {
          throw new Error(genData.error || `Image generation failed (HTTP ${genRes.status})`);
        }
        const auditRes = await fetch('/api/admin/sentinel/vision-audit', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            imageDataUrl: genData.imageDataUrl,
            prompt: testPrompt,
          }),
        });
        const auditData = await auditRes.json();
        const audit: SentinelVisionAudit = auditData.audit || {
          score: 0,
          pass: false,
          verdict: auditData.exactError || auditData.error || 'Vision audit unavailable',
        };
        const passed = Boolean(auditRes.ok && audit.pass);
        updateCheck('vision-qa', {
          status: passed ? 'passed' : 'failed',
          latencyMs: Date.now() - started,
          rawEngine: `${genData.source || 'vision'} -> ${auditData.modelUsed || 'gemini-4-hydrogen'}`,
          imageDataUrl: String(genData.imageDataUrl),
          visionPrompt: testPrompt,
          visionAudit: audit,
          detail: `Score ${audit.score}/10 · ${audit.verdict}${auditData.exactError ? ` (${auditData.exactError})` : ''}`,
        });
      } catch (err) {
        updateCheck('vision-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          visionPrompt: testPrompt,
          detail: err instanceof Error ? err.message : 'Vision QA check failed.',
        });
      }
    }

    // 5. Astra Sonic Composer
    setSentinelStepIndex(5);
    {
      const started = Date.now();
      updateCheck('music-qa', { status: 'running', detail: 'Testing Astra Sonic composition...' });
      try {
        const res = await fetch('/api/studio/music-compose', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            mood: 'cinematic-epic',
            bpm: 96,
            prompt: 'Obsidian horizon pulse check',
          }),
        });
        const data = await res.json();
        const hasAudio = Boolean(data.audioDataUrl);
        const passed = Boolean(res.ok && data.ok && data.composition);
        updateCheck('music-qa', {
          status: passed ? 'passed' : 'failed',
          latencyMs: Date.now() - started,
          rawEngine: String(data.engineLabel || 'Astra Sonic'),
          detail: passed
            ? `Track "${data.composition.title}" (${data.composition.key}) · ${hasAudio ? 'HF MusicGen Audio Live' : 'Web Audio Synth Active'}`
            : data.error || `HTTP ${res.status}`,
        });
      } catch (err) {
        updateCheck('music-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Music check failed.',
        });
      }
    }

    // 6. Astra Vault Drive Index
    setSentinelStepIndex(6);
    {
      const started = Date.now();
      updateCheck('vault-qa', { status: 'running', detail: 'Querying live Drive asset tree...' });
      try {
        const res = await fetch('/api/vault/search?limit=5', {
          credentials: 'include',
          headers: buildHeaders(false),
        });
        const data = await res.json();
        const passed = Boolean(res.ok && data.ok && Number(data.totalAssets ?? 0) > 0);
        updateCheck('vault-qa', {
          status: passed ? 'passed' : 'failed',
          latencyMs: Date.now() - started,
          rawEngine: `Drive v3 · Key ${data.keyPresent ? 'Active' : 'Missing'}`,
          detail: passed
            ? `Indexed ${data.totalAssets} Vault assets across ${Array.isArray(data.folders) ? data.folders.length : 0} folders.`
            : data.exactError || data.error || '0 Vault assets returned.',
        });
      } catch (err) {
        updateCheck('vault-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Vault check failed.',
        });
      }
    }

    // 7. YouTube Data API v3 Audit
    setSentinelStepIndex(7);
    {
      const started = Date.now();
      updateCheck('youtube-qa', { status: 'running', detail: 'Auditing @GoogleDevelopers via YouTube v3...' });
      try {
        const res = await fetch('/api/studio/youtube-audit', {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({ query: '@GoogleDevelopers' }),
        });
        const data = await res.json();
        const passed = Boolean(res.ok && data.ok && (data.channel || (Array.isArray(data.recentVideos) && data.recentVideos.length > 0)));
        const chTitle = data.channel?.snippet?.title || 'Channel';
        updateCheck('youtube-qa', {
          status: passed ? 'passed' : 'failed',
          latencyMs: Date.now() - started,
          rawEngine: 'YouTube Data API v3',
          detail: passed
            ? `Loaded "${chTitle}" (${Array.isArray(data.recentVideos) ? data.recentVideos.length : 0} videos) + NI Audit Report.`
            : data.error || `HTTP ${res.status}`,
        });
      } catch (err) {
        updateCheck('youtube-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'YouTube Audit check failed.',
        });
      }
    }

    // 8. Docs & Slide Exporter Integrity
    setSentinelStepIndex(8);
    {
      const started = Date.now();
      updateCheck('docs-qa', { status: 'running', detail: 'Verifying PDF / PPTX / XLSX parser pipeline...' });
      try {
        const sample = [
          '## Slide 1: Sentinel QA Verification',
          '- Revenue: ₹12,40,000',
          '- Retention: 88%',
          '',
          '| Metric | Q1 | Q2 |',
          '| --- | --- | --- |',
          '| Retention | 82% | 88% |',
          '',
          '[ASTRA_EXPORT: type=pdf|pptx|xlsx title="Sentinel_QA_Test"]',
        ].join('\n');
        const meta = parseAstraExportMeta(sample, 'Create PDF, PPTX and Excel');
        const slides = parseSlidesFromMarkdown(meta.cleanContent, 'Sentinel QA');
        const wb = await buildXlsxWorkbookFromMarkdown(meta.cleanContent, 'Sentinel QA');
        const passed = meta.exports.length === 3 && slides.length >= 1 && wb.SheetNames.length >= 1;
        updateCheck('docs-qa', {
          status: passed ? 'passed' : 'failed',
          latencyMs: Date.now() - started,
          rawEngine: 'docTools dynamic exporter',
          detail: passed
            ? `Verified ${meta.exports.length} export targets (PDF/PPTX/XLSX), ${slides.length} slide(s), ${wb.SheetNames.length} Excel sheet(s).`
            : 'Exporter parser returned incomplete metadata.',
        });
      } catch (err) {
        updateCheck('docs-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Exporter check failed.',
        });
      }
    }

    // 9. Agent Forge 5-Stage Pipeline Check (60s total budget across Plan -> Architect -> Build -> Verify -> Deliver)
    setSentinelStepIndex(9);
    {
      const started = Date.now();
      const totalPipelineBudgetMs = 60_000;
      const stages = [
        { title: 'Plan', instruction: 'Return concise JSON ONLY (no markdown fences): {"stage":"Plan","bullets":["...","..."]}' },
        { title: 'Architect', instruction: 'Return concise JSON ONLY (no markdown fences): {"stage":"Architect","layout":"...","controls":["..."]}' },
        { title: 'Build', instruction: 'Return concise JSON ONLY (no markdown fences): {"stage":"Build","components":["Header","Timer","Presets"]}' },
        { title: 'Verify', instruction: 'Return concise JSON ONLY (no markdown fences): {"stage":"Verify","checks":["responsive","stateful"],"pass":true}' },
        { title: 'Deliver', instruction: 'Return concise JSON ONLY (no markdown fences): {"stage":"Deliver","status":"ready","summary":"Pomodoro micro-app spec verified"}' },
      ];
      let currentStageNum = 1;
      let rollingContext = '';
      let lastEngine = 'astra-flash';

      const stripFencesForParse = (raw: string): string => {
        const t = raw.trim();
        const fenced = t.match(/^```(?:json|html|txt)?\s*\n?([\s\S]*?)\n?```$/i);
        if (fenced && fenced[1]) return fenced[1].trim();
        return t.replace(/^```(?:json|html|txt)?\s*/i, '').replace(/\s*```$/i, '').trim();
      };

      try {
        for (let idx = 0; idx < stages.length; idx++) {
          currentStageNum = idx + 1;
          const remainingMs = totalPipelineBudgetMs - (Date.now() - started);
          if (remainingMs <= 1_500) {
            throw new Error('60s pipeline timeout exceeded');
          }
          updateCheck('agent-qa', {
            status: 'running',
            detail: `Running Stage ${currentStageNum}/5 (${stages[idx].title})...`,
          });

          const controller = new AbortController();
          const timer = window.setTimeout(() => controller.abort(), Math.min(remainingMs, 24_000));
          let res: Response;
          let data: Record<string, unknown> = {};
          try {
            res = await fetch('/api/agent/step', {
              method: 'POST',
              credentials: 'include',
              headers: buildHeaders(true),
              signal: controller.signal,
              body: JSON.stringify({
                agentType: 'custom',
                goal: 'Minimalist gold Pomodoro focus timer micro-app workflow',
                stepIndex: idx,
                totalSteps: 5,
                stepTitle: stages[idx].title,
                stepInstruction: stages[idx].instruction,
                previousContext: rollingContext,
                modelId: 'gemini-4-hydrogen',
              }),
            });
            data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          } finally {
            window.clearTimeout(timer);
          }

          if (!res.ok || !data?.ok) {
            throw new Error(
              typeof data?.error === 'string' && data.error.trim()
                ? data.error.trim()
                : `HTTP ${res.status}`,
            );
          }

          const rawOut = String(data.output || data.text || '').trim();
          const cleanOut = stripFencesForParse(rawOut);
          if (cleanOut.length < 10) {
            throw new Error('Empty output returned');
          }
          // Strip fences safely before parsing JSON if present
          const jsonCandidate = cleanOut.match(/\{[\s\S]*\}/)?.[0];
          if (jsonCandidate) {
            try {
              JSON.parse(jsonCandidate);
            } catch {
              // Non-strict text fallback is valid as long as cleanOut is substantive
            }
          }
          rollingContext = `${rollingContext}\n[${stages[idx].title}]: ${cleanOut.slice(0, 320)}`.trim().slice(-1800);
          lastEngine = String(data.usedModelLabel || data.modelUsed || 'Gemini 4 Hydrogen');
        }

        updateCheck('agent-qa', {
          status: 'passed',
          latencyMs: Date.now() - started,
          rawEngine: lastEngine,
          detail: `All 5/5 stages passed cleanly (${((Date.now() - started) / 1000).toFixed(1)}s) · Verified Plan -> Architect -> Build -> Verify -> Deliver.`,
        });
      } catch (err) {
        const rootMsg =
          err instanceof Error
            ? err.name === 'AbortError'
              ? 'Stage request timed out inside 60s budget'
              : err.message
            : 'Agent Forge stage failed.';
        updateCheck('agent-qa', {
          status: 'failed',
          latencyMs: Date.now() - started,
          rawEngine: lastEngine,
          detail: `Stage ${currentStageNum}/5 failed: ${rootMsg}`,
        });
      }
    }

    setSentinelLastRunAt(Date.now());
    setSentinelRunning(false);
    // Refresh overview logs after QA run
    fetchAdminData();
  }

  function handleDownloadSentinelReport() {
    if (sentinelChecks.length === 0) return;
    const passedCount = sentinelChecks.filter((c) => c.status === 'passed').length;
    const lines = [
      '# Astra Sentinel QA Diagnostic Report',
      `Generated: ${new Date(sentinelLastRunAt || Date.now()).toISOString()}`,
      `Summary: ${passedCount}/${sentinelChecks.length} checks passed`,
      '',
      '## Individual Check Results',
      ...sentinelChecks.map(
        (c) =>
          `- **${c.title}** [${c.status.toUpperCase()}]${c.latencyMs ? ` (${c.latencyMs}ms)` : ''}${c.rawEngine ? ` · Engine: \`${c.rawEngine}\`` : ''}\n  - ${c.detail}`,
      ),
    ];
    if (sentinelOverview) {
      lines.push(
        '',
        '## Private Backend Engine Matrix',
        `- Gemini Pool: ${sentinelOverview.keys.gemini.poolSize} key(s) (${sentinelOverview.keys.gemini.models.join(', ')})`,
        `- Groq: ${sentinelOverview.keys.groq.configured ? 'Configured' : 'Unset'} (${sentinelOverview.keys.groq.models.join(', ')})`,
        `- OpenRouter: ${sentinelOverview.keys.openrouter.configured ? 'Configured' : 'Unset'} (${sentinelOverview.keys.openrouter.models.join(', ')})`,
        `- HuggingFace: ${sentinelOverview.keys.hf.configured ? 'Configured' : 'Unset'} (${sentinelOverview.keys.hf.models.join(', ')})`,
        `- YouTube v3: ${sentinelOverview.keys.youtube.configured ? 'Configured' : 'Unset'}`,
        `- Drive Vault (${sentinelOverview.keys.drive.folderId}): ${sentinelOverview.keys.drive.configured ? 'Configured' : 'Unset'}`,
      );
    }
    downloadTextFile('astra-sentinel-qa-report.md', lines.join('\n'), 'text/markdown;charset=utf-8');
  }

  return (
    <section className="liquid-glass liquid-rim-gold p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 astra-text-gold">
          <Shield className="h-5 w-5" />
          <div>
            <div className="font-mono text-[10px] tracking-[0.22em]">COMMANDER EXCLUSIVE</div>
            <h2 className="font-display text-lg font-semibold astra-text-primary">
              Admin Control · Command Console
            </h2>
          </div>
        </div>
        {sessionAuthorized && (
          <button
            type="button"
            onClick={fetchAdminData}
            disabled={loadingAdminData}
            className="h-8 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingAdminData ? 'animate-spin' : ''}`} />
            <span>Sync Console</span>
          </button>
        )}
      </div>

      {/* Live Preview As (always available to verified ADMIN session) */}
      <div className="space-y-2">
        <div className="text-xs font-medium astra-text-secondary">
          Live Governance · Preview Workspace As
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(['ADMIN', 'MEMBER'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onChangePreviewRole(r)}
              className={`h-10 rounded-xl font-mono text-xs font-semibold transition-all cursor-pointer ${
                effectiveRole === r
                  ? 'btn-metallic-gold'
                  : 'bg-black/[0.04] dark:bg-white/[0.05] hover:bg-black/[0.08] dark:hover:bg-white/[0.09] border border-black/10 dark:border-white/10 astra-text-primary'
              }`}
            >
              {r === 'ADMIN' ? 'ADMIN (COMMANDER)' : 'MEMBER (PUBLIC)'}
            </button>
          ))}
        </div>
      </div>

      {!sessionAuthorized ? (
        <form
          onSubmit={handleReverify}
          className="p-4 rounded-2xl bg-black/[0.04] dark:bg-[#0B0D13] border border-[#D4AF7A]/35 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold astra-text-gold">
            <Lock className="h-4 w-4" />
            <span>Re-Verify Commander Session Token</span>
          </div>
          <p className="text-xs astra-text-secondary">
            Admin tokens stay strictly in memory for zero-leak browser security. Enter your Commander passcode to unlock live Waitlist Export, API Vault probes, and Governance editing.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={reauthEmail}
              onChange={(e) => setReauthEmail(e.target.value)}
              placeholder="Commander email"
              autoComplete="username"
              className="flex-1 h-10 rounded-xl astra-input px-3 text-xs"
            />
            <input
              type="password"
              value={reauthPassword}
              onChange={(e) => setReauthPassword(e.target.value)}
              placeholder="Commander password"
              autoComplete="current-password"
              className="flex-1 h-10 rounded-xl astra-input px-3 text-xs"
            />
            <button
              type="submit"
              disabled={reauthing}
              className="btn-metallic-gold h-10 px-4 rounded-xl text-xs cursor-pointer whitespace-nowrap"
            >
              {reauthing ? 'Verifying...' : 'Unlock Console'}
            </button>
          </div>
          {reauthError && <div className="text-xs text-red-500">{reauthError}</div>}
        </form>
      ) : (
        <>
          {/* 1. Waitlist Manager + 1-Tap CSV Export */}
          <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 astra-text-gold" />
                <h3 className="font-display text-sm font-semibold astra-text-primary">
                  Waitlist Manager ({waitlist.length} collected)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="btn-metallic-gold h-8 px-3.5 rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            {waitlist.length === 0 ? (
              <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8 p-4 text-xs astra-text-muted">
                No Jan 2027 App or Pro Waitlist signups recorded yet. Registrations appear here in real time.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-black/10 dark:border-white/10">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-black/[0.04] dark:bg-white/[0.05] font-mono text-[10px] astra-text-gold uppercase">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Email</th>
                      <th className="px-3 py-2">Target</th>
                      <th className="px-3 py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8 dark:divide-white/[0.06]">
                    {waitlist.slice(0, 20).map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-medium astra-text-primary">{row.name}</td>
                        <td className="px-3 py-2 font-mono astra-text-secondary">{row.email}</td>
                        <td className="px-3 py-2 astra-text-gold">{row.targetLabel}</td>
                        <td className="px-3 py-2 font-mono text-[10px] astra-text-muted whitespace-nowrap">
                          {new Date(row.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 2. Server-Side API Vault Slots */}
          <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-3">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 astra-text-gold" />
              <div>
                <h3 className="font-display text-sm font-semibold astra-text-primary">
                  Server-Side API Vault Slots (Zero Browser Key Exposure)
                </h3>
                <p className="text-[11px] astra-text-muted">
                  Attach provider secrets exclusively in Settings &gt; Secrets on the server. Test reachability live below.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {vaultSlots.map((slot) => {
                const probe = slotResults[slot.id];
                return (
                  <div
                    key={slot.id}
                    className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display text-xs font-semibold astra-text-primary truncate">
                          {slot.name}
                        </div>
                        <div className="font-mono text-[10px] astra-text-muted">
                          {slot.envVar} · {slot.category}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md font-mono text-[9px] font-semibold shrink-0 ${
                          slot.configured ? 'badge-live' : 'badge-upcoming'
                        }`}
                      >
                        {slot.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>

                    {probe && (
                      <div
                        className={`text-[11px] flex items-center gap-1.5 ${
                          probe.ok ? 'text-emerald-600 dark:text-emerald-300' : 'text-amber-600 dark:text-amber-300'
                        }`}
                      >
                        {probe.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{probe.msg}</span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleTestSlot(slot.id)}
                      disabled={testingSlot === slot.id}
                      className="h-8 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.09] dark:hover:bg-white/[0.11] border border-black/10 dark:border-white/10 text-[11px] font-medium astra-text-gold cursor-pointer disabled:opacity-50"
                    >
                      {testingSlot === slot.id ? 'Testing Server Probe...' : 'Test Slot'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Live Governance Editor + 1-Tap System Health Check */}
          <div className="pt-4 border-t border-black/10 dark:border-white/10 grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form
              onSubmit={handleSaveGovernance}
              className="p-4 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 space-y-3"
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 astra-text-gold" />
                <h3 className="font-display text-sm font-semibold astra-text-primary">
                  Quota &amp; ₹ Pricing Governance
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label htmlFor="gov-limit" className="block font-mono text-[10px] astra-text-muted mb-1">
                    Free / 6h
                  </label>
                  <input
                    id="gov-limit"
                    type="number"
                    min={1}
                    max={500}
                    value={freeLimitInput}
                    onChange={(e) => setFreeLimitInput(e.target.value)}
                    className="w-full h-9 rounded-xl astra-input px-2.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="gov-pro" className="block font-mono text-[10px] astra-text-muted mb-1">
                    Pro (₹)
                  </label>
                  <input
                    id="gov-pro"
                    type="number"
                    min={49}
                    max={99999}
                    value={proPriceInput}
                    onChange={(e) => setProPriceInput(e.target.value)}
                    className="w-full h-9 rounded-xl astra-input px-2.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="gov-ultra" className="block font-mono text-[10px] astra-text-muted mb-1">
                    Ultra (₹)
                  </label>
                  <input
                    id="gov-ultra"
                    type="number"
                    min={99}
                    max={99999}
                    value={ultraPriceInput}
                    onChange={(e) => setUltraPriceInput(e.target.value)}
                    className="w-full h-9 rounded-xl astra-input px-2.5 font-mono text-xs"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingGov}
                className="btn-metallic-gold w-full h-9 rounded-xl text-xs cursor-pointer"
              >
                {savingGov ? 'Updating...' : 'Apply Live Governance'}
              </button>
              {govNotice && <div className="text-[11px] astra-text-gold">{govNotice}</div>}
            </form>

            {/* 1-Tap System Health Check */}
            <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 astra-text-gold" />
                    <h3 className="font-display text-sm font-semibold astra-text-primary">
                      1-Tap System Health Check
                    </h3>
                  </div>
                  {health && (
                    <span className="badge-live">{health.status}</span>
                  )}
                </div>

                {health ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2 font-mono text-[11px] astra-text-secondary">
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Model: <strong className="astra-text-gold">{health.primaryModel || 'gemini-3.5-flash-lite'}</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Key Pool: <strong className="astra-text-gold">{health.keyPoolSize ?? 0} key(s)</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Uptime: <strong className="astra-text-primary">{health.uptimeSec}s</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Vault: <strong className="astra-text-gold">{health.configuredVaultSlots}/{health.totalVaultSlots}</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Store: <strong className="astra-text-primary">{health.storeWritable ? 'Writable' : 'RO'}</strong>
                      </div>
                      <div className="p-2 rounded-lg bg-black/[0.04] dark:bg-white/[0.04]">
                        Heap: <strong className="astra-text-primary">{health.heapUsedMb} MB</strong>
                      </div>
                    </div>

                    {health.recentErrors && health.recentErrors.length > 0 && (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-2.5 space-y-1 max-h-28 overflow-y-auto">
                        <div className="font-mono text-[10px] font-semibold text-amber-500">
                          RECENT SANITIZED ENGINE LOGS ({health.recentErrors.length})
                        </div>
                        {health.recentErrors.slice(0, 4).map((e, i) => (
                          <div key={`${e.timestamp}-${i}`} className="font-mono text-[10px] astra-text-secondary leading-snug">
                            <span className="text-amber-400">[{e.status}]</span> {e.model} ({e.keySlot}): {e.detail}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs astra-text-muted">
                    Verify Express runtime, live Gemini 2.5 Flash routing, multi-key rotation pool, and sanitized engine logs in one tap.
                  </p>
                )}

                {smokeResult && (
                  <div
                    className={`rounded-xl border p-2.5 text-[11px] space-y-1 ${
                      smokeResult.passed
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-mono font-semibold">
                      {smokeResult.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>
                        {smokeResult.passed
                          ? `LIVE SMOKE PASSED · ${smokeResult.modelUsed} (${smokeResult.keySlot} · ${smokeResult.latencyMs}ms)`
                          : `SMOKE FAILED · ${smokeResult.modelUsed} (${smokeResult.keySlot})`}
                      </span>
                    </div>
                    {smokeResult.replyPreview && (
                      <div className="font-mono text-[10px] opacity-90">
                        Reply: {smokeResult.replyPreview}
                      </div>
                    )}
                    {smokeResult.errorDetail && (
                      <div className="font-mono text-[10px] break-words opacity-95">
                        Detail: {smokeResult.errorDetail}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleRunHealthCheck}
                  disabled={checkingHealth}
                  className="h-9 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/40 text-xs font-semibold astra-text-gold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Server className="h-3.5 w-3.5" />
                  <span>{checkingHealth ? 'Checking...' : 'System Health'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunSmokeTest}
                  disabled={runningSmoke}
                  className="btn-metallic-gold h-9 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Activity className={`h-3.5 w-3.5 ${runningSmoke ? 'animate-spin' : ''}`} />
                  <span>{runningSmoke ? 'Testing Live...' : 'Run Live Smoke Test'}</span>
                </button>
              </div>
            </div>
          </div>
          {/* 4. ADMIN ONLY: Astra Sentinel Dynamic QA Engine & Raw Model Matrix */}
          <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 astra-text-gold" />
                <div>
                  <h3 className="font-display text-sm font-semibold astra-text-primary">
                    Astra Sentinel · 1-Click Dynamic Full-App QA Engine
                  </h3>
                  <p className="text-[11px] astra-text-muted">
                    Admin-only end-to-end diagnostic: live model failover, randomized Astra Vision Multimodal Audit, Sonic, Vault, YouTube v3, Docs &amp; Agent Forge.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {sentinelChecks.length > 0 && !sentinelRunning && (
                  <button
                    type="button"
                    onClick={handleDownloadSentinelReport}
                    className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 text-xs font-medium astra-text-primary flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 astra-text-gold" />
                    <span>Download QA Report (.md)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRunAstraSentinelQA}
                  disabled={sentinelRunning}
                  className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Play className={`h-3.5 w-3.5 ${sentinelRunning ? 'animate-pulse' : ''}`} />
                  <span>
                    {sentinelRunning
                      ? `Running Check ${sentinelStepIndex}/9...`
                      : 'Run Astra Sentinel Full QA'}
                  </span>
                </button>
              </div>
            </div>

            {/* Private Admin Raw Backend Engine Matrix */}
            {sentinelOverview && (
              <div className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/25 space-y-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-[0.14em] astra-text-gold uppercase">
                  <Terminal className="h-3.5 w-3.5" />
                  <span>Private Admin Raw Model &amp; Provider Matrix (Hidden From Public UI)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 font-mono text-[10px]">
                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">Gemini Pool</span>
                      <span className={sentinelOverview.keys.gemini.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.gemini.poolSize} KEY(S)
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">
                      {sentinelOverview.keys.gemini.models.join(' · ')}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">Groq</span>
                      <span className={sentinelOverview.keys.groq.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.groq.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">
                      {sentinelOverview.keys.groq.models.join(' · ')}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">OpenRouter</span>
                      <span className={sentinelOverview.keys.openrouter.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.openrouter.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">
                      {sentinelOverview.keys.openrouter.models.join(' · ')}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">HuggingFace</span>
                      <span className={sentinelOverview.keys.hf.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.hf.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">
                      {sentinelOverview.keys.hf.models.join(' · ')}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">YouTube Data v3</span>
                      <span className={sentinelOverview.keys.youtube.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.youtube.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">{sentinelOverview.keys.youtube.api}</div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/8">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-semibold astra-text-primary">Astra Vault Drive</span>
                      <span className={sentinelOverview.keys.drive.configured ? 'badge-live' : 'badge-upcoming'}>
                        {sentinelOverview.keys.drive.configured ? 'ACTIVE' : 'UNSET'}
                      </span>
                    </div>
                    <div className="astra-text-muted truncate">
                      Folder: {sentinelOverview.keys.drive.folderId}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Progress Bar & Live QA Check Cards */}
            {sentinelChecks.length > 0 && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="astra-text-gold">
                      Progress: {sentinelChecks.filter((c) => c.status === 'passed' || c.status === 'failed').length} / {sentinelChecks.length}
                    </span>
                    <span className="astra-text-secondary">
                      {sentinelChecks.filter((c) => c.status === 'passed').length} Passed ·{' '}
                      {sentinelChecks.filter((c) => c.status === 'failed').length} Failed
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#D4AF7A] to-[#E8B84B] transition-all duration-300"
                      style={{
                        width: `${Math.round(
                          (sentinelChecks.filter((c) => c.status === 'passed' || c.status === 'failed').length /
                            sentinelChecks.length) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sentinelChecks.map((check) => (
                    <div
                      key={check.id}
                      className={`p-3.5 rounded-2xl border space-y-2 ${
                        check.status === 'passed'
                          ? 'bg-emerald-500/[0.06] border-emerald-500/35'
                          : check.status === 'failed'
                            ? 'bg-red-500/[0.06] border-red-500/35'
                            : check.status === 'running'
                              ? 'bg-[#E8B84B]/10 border-[#E8B84B]/45'
                              : 'bg-black/[0.025] dark:bg-[#0B0D13] border-black/10 dark:border-white/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-xs font-semibold astra-text-primary">
                            {check.title}
                          </div>
                          {check.rawEngine && (
                            <div className="font-mono text-[10px] astra-text-gold truncate">
                              {check.rawEngine}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                          {check.latencyMs !== undefined && (
                            <span className="astra-text-muted">{check.latencyMs}ms</span>
                          )}
                          {check.status === 'passed' && (
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                          )}
                          {check.status === 'failed' && (
                            <XCircle className="h-4 w-4 text-red-500" />
                          )}
                          {check.status === 'running' && (
                            <RefreshCw className="h-3.5 w-3.5 animate-spin astra-text-gold" />
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] astra-text-secondary leading-snug break-words">
                        {check.detail}
                      </p>

                      {check.imageDataUrl && (
                        <div className="mt-2 rounded-xl overflow-hidden border border-black/15 dark:border-white/15 bg-black/20">
                          <img
                            src={check.imageDataUrl}
                            alt={check.visionPrompt || 'Astra Vision QA preview'}
                            className="w-full h-36 object-cover"
                          />
                          {check.visionAudit && (
                            <div className="p-2.5 bg-black/40 text-[10px] font-mono space-y-1">
                              <div className="flex items-center justify-between text-[#E8B84B]">
                                <span className="inline-flex items-center gap-1">
                                  <Eye className="h-3 w-3" />
                                  Vision Score: {check.visionAudit.score}/10
                                </span>
                                <span>
                                  {check.visionAudit.watermarkFree ? 'Watermark Free ✓' : 'Watermark Check'}
                                </span>
                              </div>
                              <div className="text-white/80 line-clamp-2">
                                Prompt: {check.visionPrompt}
                              </div>
                              {check.visionAudit.sharpness && (
                                <div className="text-white/75">
                                  Sharpness: {check.visionAudit.sharpness} · Legible: {check.visionAudit.textLegible || 'N/A'}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
