import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Cpu,
  Download,
  ExternalLink,
  FileArchive,
  Film,
  Image as ImageIcon,
  Kanban,
  Layers,
  Loader2,
  Maximize2,
  Pause,
  Play,
  Plus,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Wand2,
  Webhook,
  Workflow,
  Wrench,
  X,
} from 'lucide-react';
import { downloadAstraLabZip } from '../lib/docTools';
import {
  buildAlightMotionProjectXml,
  buildCapCutDraftJson,
  buildCinemaShotList,
  buildColabCinemaRenderScript,
  type ReelSceneKeyframe,
} from '../lib/videoProExporters';
import { getOrCreateClientId } from '../lib/storage';
import { RichMarkdown } from './RichMarkdown';
import { EvidencePhotoEditor } from './EvidencePhotoEditor';
import { SmartOutputTransformer } from './SmartOutputTransformer';
import type {
  BuiltInAgentId,
  CustomAgentCategory,
  CustomAgentConfig,
  LiveModelConfig,
  UserRole,
} from '../lib/types';

interface AgentStepState {
  index: number;
  title: string;
  objective: string;
  status: 'pending' | 'running' | 'done' | 'error' | 'stopped';
  output: string;
  elapsedMs: number;
}

interface AgentForgeViewProps {
  activeModel: LiveModelConfig;
  effectiveRole: UserRole;
  isAdmin: boolean;
  isGuest: boolean;
  authToken: string | null;
  freeSparksRemaining: number;
  freeSparkLimit: number;
  customAgents: CustomAgentConfig[];
  selectedCustomAgentId?: string | null;
  onAddCustomAgent: (agent: CustomAgentConfig) => void;
  onDeleteCustomAgent: (id: string) => void;
  onOpenInAstraLab: (html: string) => void;
  onSaveToKanban: (
    title: string,
    content: string,
    source?: 'Agent Forge' | 'Transformer',
  ) => void;
  onSparkConsumed: (serverRemaining?: number) => void;
  onLimitBlocked: () => void;
  onOpenModelDrawer?: () => void;
}

interface BuiltInAgentMeta {
  id: BuiltInAgentId;
  name: string;
  tagline: string;
  icon: typeof Code2;
  placeholder: string;
  starterChips?: Array<{ label: string; prompt: string }>;
  presets: string[];
  steps: Array<{ title: string; objective: string }>;
}

const BUILT_IN_AGENTS: BuiltInAgentMeta[] = [
  {
    id: 'web-builder',
    name: 'Micro-App & Web Page Builder',
    tagline: '2-Step Architect -> Full Single-File HTML Build (Tailwind, Lucide, sample data, localStorage) + Live Preview & .html download',
    icon: Code2,
    placeholder: 'Describe any landing page, calculator, tracker, quiz, or portfolio micro-app to build...',
    starterChips: [
      {
        label: 'Business Landing Page',
        prompt: 'Build a modern artisan coffee roastery & cafe business landing page with interactive menu category filters, roast selector, order cart drawer, and booking form saved in localStorage.',
      },
      {
        label: 'Calculator',
        prompt: 'Build an interactive EMI, SIP & GST Financial Calculator micro-app with live sliders, breakdown schedule table, visual ratio bar, and saved scenarios in localStorage.',
      },
      {
        label: 'Quiz',
        prompt: 'Build an interactive Science & GK Quiz micro-app with topic selector, countdown timer, instant explanations, score streak, and persistent leaderboard in localStorage.',
      },
      {
        label: 'Expense/Task Tracker',
        prompt: 'Build a Daily Expense & Task Tracker micro-app with category filter, budget meter, search, add/edit/delete entries, CSV export, and localStorage persistence.',
      },
      {
        label: 'Portfolio',
        prompt: 'Build a sleek Product Engineer & Designer Portfolio page with theme toggle, filterable project gallery, interactive case-study modal, and contact drawer.',
      },
    ],
    presets: [],
    steps: [
      { title: 'Architect', objective: 'Plan concrete UI spec: header/hero, 4+ working interactive controls, realistic pre-filled sample data, and localStorage persistence.' },
      { title: 'Build Full App', objective: 'Build a complete single-file HTML5 app with Tailwind CDN, Lucide icons, Inter/Devanagari fonts, populated sample data, and full interactive JS.' },
    ],
  },
  {
    id: 'youtube-producer',
    name: 'Morning YouTube & Video Producer',
    tagline: 'Trending ideas, viral hook, timed script, live storyboard visuals, .webm reel + CapCut/XML/Colab',
    icon: Film,
    placeholder: 'Enter your YouTube niche or video topic (e.g. "How India builds UPI at scale")...',
    presets: [
      'Why Indian space engineering costs 10x less — 60s high-retention documentary Short',
      'Top 3 productivity habits backed by neuroscience — Morning Creator Edition',
    ],
    steps: [
      { title: 'Plan', objective: 'Identify 3 trending angles and lock in the strongest curiosity-gap concept.' },
      { title: 'Architect', objective: 'Craft 3 viral opening hooks (0:00-0:05) and retention pattern-interrupts.' },
      { title: 'Build', objective: 'Write the complete timed spoken voiceover script with pacing and visual cues.' },
      { title: 'Verify', objective: 'Tighten weak lines, boost watch-time retention, and sharpen CTA delivery.' },
      { title: 'Deliver', objective: 'Deliver the final polished script AND the 4-scene JSON storyboard array.' },
    ],
  },
  {
    id: 'photo-editor',
    name: 'Photo & Media Editor Agent',
    tagline: 'Generates high-res visuals + interactive in-app canvas editor (red evidence boxes, text, filters)',
    icon: ImageIcon,
    placeholder: 'Describe an image to generate & edit (or upload / paste any photo URL below)...',
    presets: [
      'Editorial studio photograph of a matte obsidian luxury smartwatch with brushed gold bezel',
      'Dramatic documentary thumbnail showing an architectural glass bridge at golden hour',
    ],
    steps: [
      { title: 'Plan', objective: 'Define visual composition, focal anchor, aspect ratio, and mood.' },
      { title: 'Architect', objective: 'Select studio lighting setup, material textures, and color grading cues.' },
      { title: 'Build', objective: 'Craft the precision photographic prompt and annotation layout suggestions.' },
      { title: 'Verify', objective: 'Refine visual clarity, eliminate clutter, and verify subject legibility.' },
      { title: 'Deliver', objective: 'Output the final [PHOTO_PROMPT: ...] tag and suggested evidence/caption callouts.' },
    ],
  },
  {
    id: 'custom',
    name: 'Custom Autonomous Agent',
    tagline: 'Build & save any multi-step workflow (Study, Freelance, Business, Coding, Research) + Admin Webhook',
    icon: Wrench,
    placeholder: 'Enter the task or brief for your selected custom autonomous agent...',
    presets: [
      'Prepare a complete freelance client proposal with timeline, milestones, and pricing tiers',
      'Create a 7-day exam mastery roadmap with daily practice drills and revision checkpoints',
    ],
    steps: [
      { title: 'Plan', objective: 'Break down the goal into concrete milestones.' },
      { title: 'Architect', objective: 'Structure key frameworks, requirements, and constraints.' },
      { title: 'Build', objective: 'Produce the core deliverable in clean structured Markdown.' },
      { title: 'Verify', objective: 'Critique gaps, strengthen weak areas, and verify accuracy.' },
      { title: 'Deliver', objective: 'Deliver the executive-ready final package.' },
    ],
  },
];

function createCanvasPosterFallback(title: string, subtitle: string, accent = '#E8B84B'): string {
  const c = document.createElement('canvas');
  c.width = 960;
  c.height = 540;
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const grad = ctx.createLinearGradient(0, 0, 960, 540);
  grad.addColorStop(0, '#07090F');
  grad.addColorStop(0.55, '#121624');
  grad.addColorStop(1, '#090B12');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 960, 540);

  const glow = ctx.createRadialGradient(480, 220, 20, 480, 220, 360);
  glow.addColorStop(0, 'rgba(232,184,75,0.22)');
  glow.addColorStop(1, 'rgba(232,184,75,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 960, 540);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 904, 484);

  ctx.fillStyle = accent;
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('ASTRA FORGE VISUAL ENGINE', 60, 82);

  ctx.fillStyle = '#F7F5F0';
  ctx.font = '700 40px "Space Grotesk", sans-serif';
  ctx.fillText(title.slice(0, 36), 60, 250);

  ctx.fillStyle = '#C7CDD9';
  ctx.font = '400 22px Inter, sans-serif';
  ctx.fillText(subtitle.slice(0, 68), 60, 305);

  return c.toDataURL('image/png');
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AgentForgeView({
  activeModel,
  effectiveRole,
  isAdmin,
  isGuest,
  authToken,
  freeSparksRemaining,
  freeSparkLimit,
  customAgents,
  selectedCustomAgentId = null,
  onAddCustomAgent,
  onDeleteCustomAgent,
  onOpenInAstraLab,
  onSaveToKanban,
  onSparkConsumed,
  onLimitBlocked,
  onOpenModelDrawer,
}: AgentForgeViewProps) {
  const [selectedAgent, setSelectedAgent] = useState<BuiltInAgentId>('web-builder');
  const [activeCustomId, setActiveCustomId] = useState<string | null>(selectedCustomAgentId);
  const [goal, setGoal] = useState('');
  const [steps, setSteps] = useState<AgentStepState[]>([]);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Actionable Deliverables produced by the agents
  const [liveHtml, setLiveHtml] = useState<string | null>(null);
  const [fullPreviewOpen, setFullPreviewOpen] = useState(false);
  const [fixPrompt, setFixPrompt] = useState('');
  const [fixingHtml, setFixingHtml] = useState(false);

  // YouTube Producer deliverables
  const [storyboardScenes, setStoryboardScenes] = useState<ReelSceneKeyframe[]>([]);
  const [storyboardImages, setStoryboardImages] = useState<string[]>([]);
  const [generatingVisuals, setGeneratingVisuals] = useState(false);
  const [renderingWebm, setRenderingWebm] = useState(false);
  const [webmUrl, setWebmUrl] = useState<string | null>(null);

  // Photo & Media Editor deliverables
  const [generatedPhotoUrl, setGeneratedPhotoUrl] = useState<string | null>(null);
  const [generatingPhoto, setGeneratingPhoto] = useState(false);

  // Custom Agent Creator modal & webhook log
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentCat, setNewAgentCat] = useState<CustomAgentCategory>('Business');
  const [newAgentDesc, setNewAgentDesc] = useState('');
  const [newAgentStepsText, setNewAgentStepsText] = useState(
    'Plan Strategy\nResearch & Gather Facts\nDraft Core Deliverable\nSelf-Audit Quality\nFinal Executive Package',
  );
  const [newAgentWebhook, setNewAgentWebhook] = useState('');
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const pausedRef = useRef<boolean>(false);
  const stopFlagRef = useRef<boolean>(false);

  useEffect(() => {
    if (selectedCustomAgentId) {
      setSelectedAgent('custom');
      setActiveCustomId(selectedCustomAgentId);
    }
  }, [selectedCustomAgentId]);

  const roleCustomAgents = customAgents.filter((a) => a.roleScope === effectiveRole);
  const activeCustomAgent = roleCustomAgents.find((a) => a.id === activeCustomId) || roleCustomAgents[0] || null;
  const activeMeta = BUILT_IN_AGENTS.find((a) => a.id === selectedAgent) || BUILT_IN_AGENTS[0];

  function flashNotice(msg: string) {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 2600);
  }

  async function waitWhilePaused(): Promise<void> {
    while (pausedRef.current && !stopFlagRef.current) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  async function generatePhotoViaEngine(promptText: string, fallbackTitle: string): Promise<string> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 58_000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/photo/generate', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          prompt: promptText,
          style: 'editorial luxury cinematic',
          aspectRatio: '16:9',
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.imageDataUrl) {
        return data.imageDataUrl as string;
      }
    } catch {
      // fall through cleanly
    } finally {
      window.clearTimeout(timer);
    }
    return createCanvasPosterFallback(fallbackTitle, promptText);
  }

  async function runAgentPipeline(customGoal?: string) {
    const cleanGoal = (customGoal ?? goal).trim();
    if (!cleanGoal || running) return;
    if (!isAdmin && freeSparksRemaining <= 0) {
      onLimitBlocked();
      return;
    }

    setGoal(cleanGoal);
    setError(null);
    setWebhookStatus(null);
    setLiveHtml(null);
    setStoryboardScenes([]);
    setStoryboardImages([]);
    setWebmUrl(null);
    setRunning(true);
    setPaused(false);
    pausedRef.current = false;
    stopFlagRef.current = false;

    const pipelineSteps: Array<{ title: string; objective: string }> =
      selectedAgent === 'custom' && activeCustomAgent && activeCustomAgent.steps.length > 0
        ? activeCustomAgent.steps.map((s, idx) => ({
            title: s,
            objective: `Execute stage ${idx + 1}: ${s} for ${activeCustomAgent.name} (${activeCustomAgent.category}). ${activeCustomAgent.description}`,
          }))
        : activeMeta.steps;

    const initialSteps: AgentStepState[] = pipelineSteps.map((s, idx) => ({
      index: idx,
      title: s.title,
      objective: s.objective,
      status: 'pending',
      output: '',
      elapsedMs: 0,
    }));
    setSteps(initialSteps);
    setExpandedStep(0);

    let rollingContext = '';
    let latestHtml: string | null = null;
    let latestScenes: ReelSceneKeyframe[] | null = null;
    let latestPhotoPrompt: string | null = null;
    let finalOutputText = '';

    for (let i = 0; i < pipelineSteps.length; i++) {
      await waitWhilePaused();
      if (stopFlagRef.current) {
        setSteps((prev) =>
          prev.map((st, idx) => (idx >= i ? { ...st, status: 'stopped' } : st)),
        );
        break;
      }

      setSteps((prev) =>
        prev.map((st, idx) => (idx === i ? { ...st, status: 'running' } : st)),
      );
      setExpandedStep(i);

      const controller = new AbortController();
      abortRef.current = controller;
      let stageTimedOut = false;
      const stageTimeoutMs = selectedAgent === 'web-builder' && i >= 1 ? 95_000 : 40_000;
      const stageTimer = window.setTimeout(() => {
        stageTimedOut = true;
        controller.abort();
      }, stageTimeoutMs);

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Astra-Client-Id': getOrCreateClientId(),
          'X-Requested-With': 'AstraSeroOS',
        };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;

        const res = await fetch('/api/agent/step', {
          method: 'POST',
          credentials: 'include',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            agentType: selectedAgent,
            goal: cleanGoal,
            stepIndex: i,
            totalSteps: pipelineSteps.length,
            stepTitle: pipelineSteps[i].title,
            stepInstruction: pipelineSteps[i].objective,
            previousContext: rollingContext,
            modelId: activeModel.id,
            isGuest,
          }),
        });
        const data = await res.json();

        if (res.status === 429 || data.limitReached) {
          setError(data.error || '6-hour Free Spark Shield reached.');
          onLimitBlocked();
          setSteps((prev) =>
            prev.map((st, idx) => (idx === i ? { ...st, status: 'error' } : st)),
          );
          break;
        }
        if (!res.ok || !data.ok) {
          setError(data.error || `Stage "${pipelineSteps[i].title}" failed.`);
          setSteps((prev) =>
            prev.map((st, idx) => (idx === i ? { ...st, status: 'error' } : st)),
          );
          break;
        }

        if (i === 0) {
          onSparkConsumed(
            typeof data.remainingSparks === 'number' ? data.remainingSparks : undefined,
          );
        }

        const stepText = String(data.text || '');
        finalOutputText = stepText;
        const contextCap = selectedAgent === 'web-builder' ? -5800 : -2800;
        rollingContext = `${rollingContext}\n\n### Stage ${i + 1}: ${pipelineSteps[i].title}\n${stepText}`.slice(contextCap);

        if (data.extractedHtml) {
          latestHtml = String(data.extractedHtml);
          setLiveHtml(latestHtml);
        } else if (latestHtml) {
          setLiveHtml(latestHtml);
        }

        if (Array.isArray(data.storyboardScenes) && data.storyboardScenes.length >= 2) {
          latestScenes = data.storyboardScenes.map((sc: Record<string, unknown>, idx: number) => ({
            index: idx,
            title: String(sc.title || `Scene ${idx + 1}`),
            subtitle: String(sc.subtitle || cleanGoal.slice(0, 60)),
            visualCue: String(sc.visualCue || cleanGoal),
            accentHex: String(sc.accentHex || '#E8B84B'),
            durationSec: Math.max(2, Number(sc.durationSec || 4)),
            cameraMove:
              sc.cameraMove === 'pan-left' || sc.cameraMove === 'pan-right' || sc.cameraMove === 'zoom-out'
                ? sc.cameraMove
                : 'zoom-in',
          }));
        }

        if (data.enhancedImagePrompt) {
          latestPhotoPrompt = String(data.enhancedImagePrompt);
        }

        setSteps((prev) =>
          prev.map((st, idx) =>
            idx === i
              ? {
                  ...st,
                  status: 'done',
                  output: stepText,
                  elapsedMs: Number(data.elapsedMs || 0),
                }
              : st,
          ),
        );
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          if (stageTimedOut) {
            setError(`Stage "${pipelineSteps[i].title}" exceeded the 30s limit. Tap Run Agent to retry.`);
            setSteps((prev) =>
              prev.map((st, idx) => (idx === i ? { ...st, status: 'error' } : st)),
            );
          } else {
            setSteps((prev) =>
              prev.map((st, idx) => (idx >= i ? { ...st, status: 'stopped' } : st)),
            );
          }
        } else {
          setError('Network error while executing agent stage.');
          setSteps((prev) =>
            prev.map((st, idx) => (idx === i ? { ...st, status: 'error' } : st)),
          );
        }
        break;
      } finally {
        window.clearTimeout(stageTimer);
        abortRef.current = null;
      }
    }

    // Post-pipeline Real Actionable Deliverables
    if (!stopFlagRef.current) {
      if (latestHtml) {
        setLiveHtml(latestHtml);
      }
      if (selectedAgent === 'youtube-producer') {
        const scenes: ReelSceneKeyframe[] =
          latestScenes && latestScenes.length >= 2
            ? latestScenes
            : [
                {
                  index: 0,
                  title: 'Opening Hook',
                  subtitle: cleanGoal.slice(0, 62),
                  visualCue: `Cinematic gold-lit establishing shot for ${cleanGoal}`,
                  accentHex: '#E8B84B',
                  durationSec: 4,
                  cameraMove: 'zoom-in',
                },
                {
                  index: 1,
                  title: 'Core Insight',
                  subtitle: 'High-Retention Breakdown Beat',
                  visualCue: `Crisp editorial macro frame illustrating ${cleanGoal}`,
                  accentHex: '#F3D27A',
                  durationSec: 4,
                  cameraMove: 'pan-left',
                },
                {
                  index: 2,
                  title: 'Proof & Payoff',
                  subtitle: 'Visual Evidence Moment',
                  visualCue: `High-contrast studio diagram and proof visual for ${cleanGoal}`,
                  accentHex: '#E8B84B',
                  durationSec: 4,
                  cameraMove: 'pan-right',
                },
                {
                  index: 3,
                  title: 'Final CTA',
                  subtitle: 'Subscribe & Follow for More',
                  visualCue: `Velvet obsidian luxury end-card with metallic gold accent`,
                  accentHex: '#D4AF7A',
                  durationSec: 3,
                  cameraMove: 'zoom-out',
                },
              ];
        setStoryboardScenes(scenes);
        setGeneratingVisuals(true);
        const imgs: string[] = [];
        for (const sc of scenes) {
          const imgUrl = await generatePhotoViaEngine(sc.visualCue, sc.title);
          imgs.push(imgUrl);
        }
        setStoryboardImages(imgs);
        setGeneratingVisuals(false);
      }

      if (selectedAgent === 'photo-editor') {
        setGeneratingPhoto(true);
        const photoUrl = await generatePhotoViaEngine(latestPhotoPrompt || cleanGoal, cleanGoal);
        setGeneratedPhotoUrl(photoUrl);
        setGeneratingPhoto(false);
      }

      if (
        selectedAgent === 'custom' &&
        isAdmin &&
        activeCustomAgent?.webhookUrl &&
        finalOutputText
      ) {
        setWebhookStatus('Dispatching final package to Admin n8n/PC webhook...');
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'X-Requested-With': 'AstraSeroOS',
          };
          if (authToken) headers.Authorization = `Bearer ${authToken}`;
          const wRes = await fetch('/api/agent/webhook', {
            method: 'POST',
            credentials: 'include',
            headers,
            body: JSON.stringify({
              url: activeCustomAgent.webhookUrl,
              agentName: activeCustomAgent.name,
              goal: cleanGoal,
              output: finalOutputText,
            }),
          });
          const wData = await wRes.json();
          if (wRes.ok && wData.ok) {
            setWebhookStatus(
              wData.delivered
                ? `Webhook delivered (HTTP ${wData.status} · ${wData.latencyMs}ms)`
                : `Webhook returned HTTP ${wData.status || 0}: ${wData.preview || 'Unreachable'}`,
            );
          } else {
            setWebhookStatus(wData.error || 'Webhook could not be dispatched.');
          }
        } catch {
          setWebhookStatus('Webhook dispatch failed.');
        }
      }
    }

    setRunning(false);
    setPaused(false);
    pausedRef.current = false;
  }

  function handleTogglePause() {
    const next = !paused;
    setPaused(next);
    pausedRef.current = next;
  }

  function handleStop() {
    stopFlagRef.current = true;
    pausedRef.current = false;
    setPaused(false);
    abortRef.current?.abort();
    setRunning(false);
  }

  async function handleFixOrUpgradeHtml() {
    if (!fixPrompt.trim() || !liveHtml || fixingHtml) return;
    setFixingHtml(true);
    setError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/agent/step', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          agentType: 'web-builder',
          goal,
          stepIndex: 1,
          totalSteps: 2,
          stepTitle: 'Build Full App',
          stepInstruction: 'Apply the requested fix/upgrade to the existing HTML artifact and return the full runnable ```html ... ``` code.',
          previousContext: `CURRENT LIVE HTML:\n${liveHtml.slice(0, 7500)}`,
          fixFeedback: fixPrompt.trim(),
          modelId: activeModel.id,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.extractedHtml) {
        setLiveHtml(data.extractedHtml);
        setFixPrompt('');
        flashNotice('Live web preview upgraded!');
      } else {
        setError(data.error || 'Could not apply upgrade.');
      }
    } catch {
      setError('Connection interrupted while upgrading preview.');
    } finally {
      setFixingHtml(false);
    }
  }

  async function handleRenderWebmReel() {
    if (storyboardScenes.length === 0 || renderingWebm) return;
    if (typeof MediaRecorder === 'undefined') {
      setError('MediaRecorder is not supported in this browser.');
      return;
    }
    setRenderingWebm(true);
    setWebmUrl(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const loadedImgs: Array<HTMLImageElement | null> = await Promise.all(
        storyboardImages.map(
          (src) =>
            new Promise<HTMLImageElement | null>((resolve) => {
              if (!src) return resolve(null);
              const img = new Image();
              img.crossOrigin = 'anonymous';
              img.onload = () => resolve(img);
              img.onerror = () => resolve(null);
              img.src = src;
            }),
        ),
      );

      const stream = canvas.captureStream(24);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<string>((resolve) => {
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          resolve(URL.createObjectURL(blob));
        };
      });

      recorder.start();

      for (let sIdx = 0; sIdx < storyboardScenes.length; sIdx++) {
        const sc = storyboardScenes[sIdx];
        const img = loadedImgs[sIdx] || null;
        const frames = 28; // crisp ~1.2s per storyboard beat for fast in-browser export
        for (let f = 0; f < frames; f++) {
          const t = f / frames;
          ctx.fillStyle = '#06070A';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          if (img) {
            const zoom = 1 + t * 0.08;
            const drawW = canvas.width * zoom;
            const drawH = canvas.height * zoom;
            const offsetX = (canvas.width - drawW) / 2;
            const offsetY = (canvas.height - drawH) / 2;
            ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
          }

          const scrim = ctx.createLinearGradient(0, 680, 0, 1280);
          scrim.addColorStop(0, 'rgba(6,7,10,0)');
          scrim.addColorStop(0.55, 'rgba(6,7,10,0.78)');
          scrim.addColorStop(1, 'rgba(6,7,10,0.96)');
          ctx.fillStyle = scrim;
          ctx.fillRect(0, 680, 720, 600);

          ctx.fillStyle = sc.accentHex || '#E8B84B';
          ctx.font = '600 22px "JetBrains Mono", monospace';
          ctx.fillText(`SCENE 0${sIdx + 1}`, 48, 960);

          ctx.fillStyle = '#F7F5F0';
          ctx.font = '700 46px "Space Grotesk", sans-serif';
          ctx.fillText(sc.title.slice(0, 26), 48, 1028);

          ctx.fillStyle = '#D6DCE8';
          ctx.font = '400 26px Inter, sans-serif';
          ctx.fillText(sc.subtitle.slice(0, 44), 48, 1084);

          await new Promise((r) => setTimeout(r, 34));
        }
      }

      recorder.stop();
      const url = await donePromise;
      setWebmUrl(url);
      flashNotice('Motion Reel (.webm) rendered in browser!');
    } catch {
      setError('Could not render .webm motion reel.');
    } finally {
      setRenderingWebm(false);
    }
  }

  function handleSaveCustomAgent(e: FormEvent) {
    e.preventDefault();
    if (!newAgentName.trim()) return;
    const parsedSteps = newAgentStepsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);
    const created: CustomAgentConfig = {
      id: `agent-${Date.now()}`,
      name: newAgentName.trim(),
      category: newAgentCat,
      description: newAgentDesc.trim() || `Custom ${newAgentCat} autonomous workflow.`,
      steps: parsedSteps.length >= 2 ? parsedSteps : ['Plan', 'Gather', 'Build', 'Self-Audit', 'Final Package'],
      webhookUrl: isAdmin && newAgentWebhook.trim() ? newAgentWebhook.trim() : undefined,
      roleScope: effectiveRole,
      createdAt: Date.now(),
    };
    onAddCustomAgent(created);
    setSelectedAgent('custom');
    setActiveCustomId(created.id);
    setCreatorOpen(false);
    setNewAgentName('');
    setNewAgentDesc('');
    setNewAgentWebhook('');
    flashNotice(`Saved "${created.name}" to your sidebar!`);
  }

  const finalDoneStep = [...steps].reverse().find((s) => s.status === 'done' && s.output.trim());

  return (
    <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-32 lg:pb-12 space-y-6">
      {/* Header Banner */}
      <header className="liquid-glass liquid-rim-gold p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono astra-text-gold">
            <span>MICRO-APP &amp; WEB PAGE BUILDER · AGENT MODE</span>
            <span aria-hidden="true">·</span>
            <span>
              {isAdmin
                ? 'ADMIN UNLIMITED + WEBHOOK POWER'
                : `${freeSparksRemaining}/${freeSparkLimit} Free Sparks (1 Spark = Full Run)`}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold astra-text-primary flex items-center gap-2.5">
            <Workflow className="h-6 w-6 astra-text-gold shrink-0" />
            <span>Agent Mode — Micro-App Builder</span>
          </h1>
          <p className="text-sm astra-text-secondary max-w-2xl">
            2-Step Architect to Full Build Neural Intelligence producing complete interactive micro-apps, web pages, video storyboards, and edited visuals with live preview and instant .html download.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {onOpenModelDrawer && (
            <button
              type="button"
              onClick={onOpenModelDrawer}
              aria-label={`Select Agent model: ${activeModel.name}`}
              className="h-11 px-3.5 rounded-[14px] bg-white/85 hover:bg-white dark:bg-[#14161D]/90 dark:hover:bg-[#1A1D26] border border-black/[0.10] dark:border-white/[0.14] hover:border-[#C68B24]/45 dark:hover:border-[#E8B84B]/45 flex items-center gap-2 text-xs font-medium astra-text-primary cursor-pointer whitespace-nowrap transition-all active:scale-[0.98]"
            >
              {activeModel.id.startsWith('astra-') ? (
                <Layers className="h-3.5 w-3.5 shrink-0 text-[#5B554D] dark:text-[#C5CDDD]" />
              ) : (
                <Cpu className="h-3.5 w-3.5 shrink-0 text-[#5B554D] dark:text-[#C5CDDD]" />
              )}
              <span className="font-display tracking-tight">{activeModel.name}</span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#7A7368] dark:text-[#9CA3AF]" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreatorOpen(true)}
            className="btn-metallic-gold h-11 px-4 rounded-[14px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Create Custom Agent</span>
          </button>
        </div>
      </header>

      {/* 4 Built-In Action-Capable Agents Selector */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {BUILT_IN_AGENTS.map((ag) => {
          const Icon = ag.icon;
          const active = selectedAgent === ag.id;
          return (
            <button
              key={ag.id}
              type="button"
              onClick={() => {
                setSelectedAgent(ag.id);
                setError(null);
              }}
              className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                active
                  ? 'liquid-glass border-[#E8B84B]/70 bg-[#E8B84B]/[0.09] shadow-sm'
                  : 'liquid-glass-subtle hover:border-[#D4AF7A]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                    active
                      ? 'bg-[#E8B84B] text-[#090A0D]'
                      : 'bg-[#D4AF7A]/14 border border-[#D4AF7A]/30 astra-text-gold'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="font-mono text-[10px] astra-text-gold">
                  {ag.id === 'custom' ? `${roleCustomAgents.length} SAVED` : `${ag.steps.length} STAGES`}
                </span>
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold astra-text-primary">{ag.name}</h2>
                <p className="mt-1 text-[11px] astra-text-secondary leading-snug">{ag.tagline}</p>
              </div>
            </button>
          );
        })}
      </section>

      {/* Saved Custom Agents Selector (when Custom Agent tab is active) */}
      {selectedAgent === 'custom' && (
        <div className="liquid-glass-subtle p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold astra-text-primary">
              Your Saved Autonomous Agents ({roleCustomAgents.length})
            </span>
            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              className="text-xs font-medium astra-text-gold hover:opacity-80 cursor-pointer"
            >
              + New Custom Agent
            </button>
          </div>
          {roleCustomAgents.length === 0 ? (
            <p className="text-xs astra-text-muted">
              No custom agents yet — click &ldquo;Create Custom Agent&rdquo; to design your own Study, Freelance, Business, Coding, or Research pipeline (or run the default 5-step custom agent below).
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {roleCustomAgents.map((ca) => {
                const chosen = activeCustomAgent?.id === ca.id;
                return (
                  <div
                    key={ca.id}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs ${
                      chosen
                        ? 'border-[#E8B84B]/60 bg-[#E8B84B]/16 astra-text-gold font-medium'
                        : 'border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.03] astra-text-secondary'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveCustomId(ca.id)}
                      className="flex items-center gap-1.5 cursor-pointer"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>{ca.name}</span>
                      <span className="font-mono text-[10px] opacity-75">· {ca.category}</span>
                      {ca.webhookUrl && isAdmin && <Webhook className="h-3 w-3 astra-text-gold" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomAgent(ca.id)}
                      aria-label={`Delete custom agent ${ca.name}`}
                      className="ml-1 opacity-60 hover:opacity-100 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Goal Composer + Presets */}
      <section className="liquid-glass p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && runAgentPipeline()}
            placeholder={activeMeta.placeholder}
            aria-label="Agent Mode goal"
            className="astra-input flex-1 h-12 rounded-[14px] px-4 text-sm"
          />
          <div className="flex items-center gap-2">
            {running ? (
              <>
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="h-12 px-4 rounded-[14px] bg-[#D4AF7A]/20 border border-[#D4AF7A]/45 astra-text-gold text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  <span>{paused ? 'Resume' : 'Pause'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  className="h-12 px-4 rounded-[14px] bg-red-500/18 border border-red-400/40 text-red-500 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => runAgentPipeline()}
                disabled={!goal.trim()}
                className="btn-metallic-gold h-12 px-6 rounded-[14px] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-45 cursor-pointer whitespace-nowrap flex-1 sm:flex-none"
              >
                <Workflow className="h-4 w-4" />
                <span>Launch Autonomous Run</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeMeta.starterChips && activeMeta.starterChips.length > 0 ? (
            <>
              <span className="font-mono text-[10px] uppercase tracking-wider astra-text-muted mr-1">
                Quick Starters:
              </span>
              {activeMeta.starterChips.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={running}
                  onClick={() => runAgentPipeline(chip.prompt)}
                  className="text-xs font-medium astra-text-primary hover:astra-text-gold bg-black/[0.04] hover:bg-[#E8B84B]/12 dark:bg-white/[0.05] dark:hover:bg-[#E8B84B]/14 border border-black/10 dark:border-white/10 hover:border-[#C68B24]/50 rounded-xl px-3 py-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {chip.label}
                </button>
              ))}
            </>
          ) : (
            activeMeta.presets.map((p) => (
              <button
                key={p}
                type="button"
                disabled={running}
                onClick={() => runAgentPipeline(p)}
                className="text-[11px] astra-text-secondary hover:astra-text-gold bg-black/[0.03] dark:bg-white/[0.03] border border-black/8 dark:border-white/[0.07] rounded-xl px-3 py-1.5 transition-colors text-left cursor-pointer disabled:opacity-50"
              >
                {p}
              </button>
            ))
          )}
        </div>

        {notice && (
          <div className="rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 px-3.5 py-2 text-xs astra-text-gold">
            {notice}
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-red-500/10 border border-red-400/30 px-3.5 py-2 text-xs text-red-600 dark:text-red-200">
            {error}
          </div>
        )}
      </section>

      {/* Animated Metallic Gold Step-by-Step Execution Tracker */}
      {steps.length > 0 && (
        <section className="liquid-glass p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="h-4 w-4 astra-text-gold" />
              <h2 className="font-display text-base font-semibold astra-text-primary">
                Autonomous Execution Pipeline
              </h2>
            </div>
            <span className="font-mono text-xs astra-text-gold tabular-nums">
              {steps.filter((s) => s.status === 'done').length}/{steps.length} Stages Complete
              {paused ? ' · PAUSED' : ''}
            </span>
          </div>

          {/* Horizontal Gold Stepper */}
          <div className={`grid gap-2 ${steps.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-5'}`}>
            {steps.map((st) => {
              const isDone = st.status === 'done';
              const isRun = st.status === 'running';
              const isErr = st.status === 'error' || st.status === 'stopped';
              return (
                <button
                  key={st.index}
                  type="button"
                  onClick={() => setExpandedStep(expandedStep === st.index ? null : st.index)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isRun
                      ? 'border-[#E8B84B] bg-[#E8B84B]/18 shadow-[0_0_20px_rgba(232,184,75,0.22)]'
                      : isDone
                        ? 'border-[#D4AF7A]/45 bg-[#D4AF7A]/10'
                        : isErr
                          ? 'border-red-400/40 bg-red-500/10'
                          : 'border-black/8 dark:border-white/[0.07] bg-black/[0.02] dark:bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-[10px] astra-text-gold">0{st.index + 1}</span>
                    {isRun ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin astra-text-gold" />
                    ) : isDone ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : null}
                  </div>
                  <div className="mt-1 text-xs font-semibold astra-text-primary truncate">{st.title}</div>
                  {st.elapsedMs > 0 && (
                    <div className="font-mono text-[10px] astra-text-muted tabular-nums mt-0.5">
                      {(st.elapsedMs / 1000).toFixed(1)}s
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Step Output Accordion */}
          <div className="space-y-2">
            {steps.map((st) => {
              if (!st.output) return null;
              const open = expandedStep === st.index;
              return (
                <div
                  key={st.index}
                  className="rounded-2xl border border-black/10 dark:border-white/10 bg-black/[0.025] dark:bg-white/[0.025] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedStep(open ? null : st.index)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left cursor-pointer"
                  >
                    <span className="text-xs font-semibold astra-text-primary">
                      Stage 0{st.index + 1}: {st.title}
                    </span>
                    <span className="flex items-center gap-2 font-mono text-[10px] astra-text-muted">
                      <span>{(st.elapsedMs / 1000).toFixed(1)}s</span>
                      {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                  {open && (
                    <div className="px-4 pb-4 pt-1 border-t border-black/8 dark:border-white/[0.06] text-xs sm:text-sm astra-text-primary max-h-96 overflow-y-auto select-text">
                      <RichMarkdown content={st.output} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {webhookStatus && (
            <div className="rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/35 px-3.5 py-2.5 text-xs font-mono astra-text-gold flex items-center gap-2">
              <Webhook className="h-3.5 w-3.5 shrink-0" />
              <span>{webhookStatus}</span>
            </div>
          )}

          {/* Save to Kanban + Smart Output Transformer under Agent Output */}
          {finalDoneStep && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSaveToKanban(
                      `${activeMeta.name}: ${goal.slice(0, 42)}`,
                      finalDoneStep.output,
                      'Agent Forge',
                    );
                    flashNotice('Saved Agent Deliverable to Astra Kanban Board!');
                  }}
                  className="h-9 px-3.5 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-xs font-semibold astra-text-gold flex items-center gap-1.5 cursor-pointer"
                >
                  <Kanban className="h-3.5 w-3.5" />
                  <span>+ Save to Kanban</span>
                </button>
              </div>

              <SmartOutputTransformer
                sourceText={finalDoneStep.output}
                sourceTitle={`${activeMeta.name}-${goal.slice(0, 24)}`}
                authToken={authToken}
                isGuest={isGuest}
                onSaveToKanban={(title, content) => onSaveToKanban(title, content, 'Transformer')}
                onNotice={flashNotice}
              />
            </div>
          )}
        </section>
      )}

      {/* AGENT #1 ACTIONABLE OUTPUT: Live Interactive Iframe Preview + Fix/Upgrade + Download .ZIP */}
      {selectedAgent === 'web-builder' && liveHtml && (
        <section className="liquid-glass liquid-rim-gold overflow-hidden">
          <div className="px-4 py-3 border-b border-black/10 dark:border-white/10 bg-[#12151E] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#E8B84B]" />
              <span className="text-xs font-semibold text-[#F4F5F8]">
                Live Micro-App &amp; Web Page Preview
              </span>
              <span className="font-mono text-[10px] text-[#9BA3B8] tabular-nums">
                {liveHtml.split(/\r?\n/).length} lines
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFullPreviewOpen(true)}
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5 text-[#E8B84B]" />
                <span>Full Preview</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenInAstraLab(liveHtml)}
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#E8B84B]" />
                <span>Open in Lab</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `micro-app-${Date.now().toString(36)}.html`,
                    liveHtml,
                    'text/html;charset=utf-8',
                  )
                }
                className="btn-metallic-gold h-8 px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download .html</span>
              </button>
              <button
                type="button"
                onClick={() => downloadAstraLabZip(liveHtml, `micro-app-${Date.now().toString(36)}`)}
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <FileArchive className="h-3.5 w-3.5 text-[#E8B84B]" />
                <span>.ZIP</span>
              </button>
            </div>
          </div>

          <iframe
            title="Astra Forge Live Web Preview"
            sandbox="allow-scripts"
            srcDoc={liveHtml}
            className="w-full h-[460px] bg-[#06070A] border-0"
          />

          {/* 1-Tap Fix / Upgrade Bar */}
          <div className="p-3.5 border-t border-black/10 dark:border-white/10 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={fixPrompt}
              onChange={(e) => setFixPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleFixOrUpgradeHtml()}
              placeholder="Request a quick fix or feature upgrade (e.g. 'Add dark/light toggle & testimonials')..."
              className="astra-input flex-1 h-10 rounded-xl px-3.5 text-xs"
            />
            <button
              type="button"
              disabled={fixingHtml || !fixPrompt.trim()}
              onClick={handleFixOrUpgradeHtml}
              className="btn-metallic-gold h-10 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              {fixingHtml ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              <span>{fixingHtml ? 'Upgrading...' : 'Fix / Upgrade'}</span>
            </button>
          </div>
        </section>
      )}

      {/* AGENT #2 ACTIONABLE OUTPUT: Storyboard Visuals + In-Browser .webm Reel + Pro Exports */}
      {selectedAgent === 'youtube-producer' && (storyboardScenes.length > 0 || generatingVisuals) && (
        <section className="liquid-glass p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Storyboard Visuals &amp; Video Export Pack
              </h2>
              <p className="text-xs astra-text-muted">
                Real storyboard frames rendered at ₹0 + 1-tap in-browser .webm reel &amp; pro editor blueprints.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={renderingWebm || storyboardImages.length === 0}
                onClick={handleRenderWebmReel}
                className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {renderingWebm ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                <span>{renderingWebm ? 'Rendering .webm...' : 'Render .webm Motion Reel'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'astra-alight-motion-project.xml',
                    buildAlightMotionProjectXml(goal || 'Astra Video', storyboardScenes),
                    'application/xml',
                  )
                }
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 astra-text-gold" />
                <span>Alight Motion .xml</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'draft_content.json',
                    buildCapCutDraftJson(goal || 'Astra Video', storyboardScenes),
                    'application/json',
                  )
                }
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 astra-text-gold" />
                <span>CapCut .json</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const shots = buildCinemaShotList({
                    topic: goal || 'Astra Feature',
                    durationMinutes: 20,
                    visualStyleGuide: 'Cinematic Obsidian & Gold Editorial',
                    characters: [],
                  });
                  const script = buildColabCinemaRenderScript({
                    projectTitle: goal || 'Astra Feature',
                    logline: goal,
                    durationMinutes: 20,
                    visualStyleGuide: 'Cinematic Obsidian & Gold Editorial',
                    characterBible: [],
                    shots,
                  });
                  downloadTextFile('astra_colab_ffmpeg_render.py', script, 'text/x-python');
                }}
                className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/10 dark:border-white/10 text-xs astra-text-primary flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 astra-text-gold" />
                <span>Colab FFmpeg .py</span>
              </button>
            </div>
          </div>

          {generatingVisuals ? (
            <div className="p-8 text-center text-xs astra-text-gold flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Rendering storyboard visual frames...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {storyboardScenes.map((sc, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-black/[0.03] dark:bg-[#0B0D14]"
                >
                  {storyboardImages[idx] && (
                    <img
                      src={storyboardImages[idx]}
                      alt={sc.title}
                      className="w-full h-36 object-cover"
                    />
                  )}
                  <div className="p-3 space-y-1">
                    <div className="font-mono text-[10px] astra-text-gold">
                      SCENE 0{idx + 1} · {sc.durationSec}s
                    </div>
                    <div className="font-display text-xs font-semibold astra-text-primary truncate">
                      {sc.title}
                    </div>
                    <p className="text-[11px] astra-text-muted line-clamp-2">{sc.subtitle}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {webmUrl && (
            <div className="p-4 rounded-2xl bg-[#07090F] border border-[#D4AF7A]/40 flex flex-col sm:flex-row items-center justify-between gap-4">
              <video src={webmUrl} controls className="max-h-72 rounded-xl border border-white/10" />
              <a
                href={webmUrl}
                download={`astra-motion-reel-${Date.now().toString(36)}.webm`}
                className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="h-4 w-4" />
                <span>Download .webm Reel</span>
              </a>
            </div>
          )}
        </section>
      )}

      {/* AGENT #3 ACTIONABLE OUTPUT: Always-Ready In-App Photo & Evidence Canvas Editor */}
      {selectedAgent === 'photo-editor' && (
        <section className="space-y-3">
          {generatingPhoto && (
            <div className="liquid-glass p-4 flex items-center gap-2 text-xs astra-text-gold">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Generating high-resolution visual via Astra Photo Engine...</span>
            </div>
          )}
          <EvidencePhotoEditor
            initialImageUrl={generatedPhotoUrl}
            authToken={authToken}
            isGuest={isGuest}
            allowUrlImport
            title="Photo & Media Editor Agent Canvas (Generate, Upload, or Paste Image URL)"
          />
        </section>
      )}

      {/* Fullscreen Web Preview Modal */}
      {fullPreviewOpen && liveHtml && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col p-3 sm:p-6"
        >
          <div className="flex items-center justify-between pb-3">
            <span className="font-display text-sm font-semibold text-[#F4F5F8]">
              Full Interactive Sandboxed Preview
            </span>
            <button
              type="button"
              onClick={() => setFullPreviewOpen(false)}
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1.5 cursor-pointer"
            >
              <X className="h-4 w-4" />
              <span>Close Preview</span>
            </button>
          </div>
          <iframe
            title="Astra Forge Fullscreen Preview"
            sandbox="allow-scripts"
            srcDoc={liveHtml}
            className="flex-1 w-full rounded-2xl border border-[#D4AF7A]/35 bg-[#06070A]"
          />
        </div>
      )}

      {/* Custom Autonomous Agent Creator Modal */}
      {creatorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
        >
          <div className="liquid-glass w-full max-w-lg max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-black/10 dark:border-white/10">
              <h2 className="font-display text-lg font-semibold astra-text-primary">
                Create Custom Autonomous Agent
              </h2>
              <button
                type="button"
                onClick={() => setCreatorOpen(false)}
                aria-label="Close custom agent creator"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/5 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomAgent} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Agent Name</label>
                  <input
                    type="text"
                    required
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    placeholder="e.g. Client Proposal Closer"
                    className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs astra-text-secondary mb-1">Workflow Category</label>
                  <select
                    value={newAgentCat}
                    onChange={(e) => setNewAgentCat(e.target.value as CustomAgentCategory)}
                    className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                  >
                    <option value="Study">Study</option>
                    <option value="Freelance">Freelance</option>
                    <option value="Business">Business</option>
                    <option value="Coding">Coding</option>
                    <option value="Research">Research</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs astra-text-secondary mb-1">Role &amp; Outcome Brief</label>
                <input
                  type="text"
                  value={newAgentDesc}
                  onChange={(e) => setNewAgentDesc(e.target.value)}
                  placeholder="What should this agent deliver at the end?"
                  className="astra-input w-full h-10 rounded-xl px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs astra-text-secondary mb-1">
                  Autonomous Steps (one step per line — output of Step N feeds Step N+1)
                </label>
                <textarea
                  rows={5}
                  value={newAgentStepsText}
                  onChange={(e) => setNewAgentStepsText(e.target.value)}
                  className="astra-input w-full rounded-xl p-3 font-mono text-xs"
                />
              </div>

              {isAdmin && (
                <div className="p-3.5 rounded-xl bg-[#D4AF7A]/10 border border-[#D4AF7A]/35 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold astra-text-gold">
                    <Shield className="h-3.5 w-3.5" />
                    <span>Admin Power · Optional n8n / PC Webhook URL</span>
                  </div>
                  <input
                    type="url"
                    value={newAgentWebhook}
                    onChange={(e) => setNewAgentWebhook(e.target.value)}
                    placeholder="https://your-n8n-instance.com/webhook/astra-agent"
                    className="astra-input w-full h-9 rounded-lg px-3 text-xs font-mono"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreatorOpen(false)}
                  className="h-10 px-4 rounded-xl text-xs astra-text-secondary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Save Agent to Sidebar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
