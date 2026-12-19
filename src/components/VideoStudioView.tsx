import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Clapperboard,
  Download,
  Eye,
  FileCode2,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Music2,
  Package,
  Play,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Users,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import { downloadTextFile } from '../lib/markdown';
import { getOrCreateClientId } from '../lib/storage';
import { RichMarkdown } from './RichMarkdown';
import {
  buildAfterEffectsJsx,
  buildAlightMotionProjectXml,
  buildCapCutDraftJson,
  buildCinemaShotList,
  buildColabCinemaRenderScript,
  buildPremiereFcpxml,
  type CinemaCharacter,
  type CinemaStoryBible,
  type ReelSceneKeyframe,
  type VaultAssetRef,
} from '../lib/videoProExporters';
import type { AstraDropPayload } from '../lib/types';

export type VideoSubTab = 'reel' | 'vault' | 'bridges' | 'youtube' | 'cinema';

interface VideoStudioViewProps {
  authToken: string | null;
  isGuest: boolean;
  onCreateDrop: (payload: AstraDropPayload) => void;
  initialSubTab?: VideoSubTab;
  initialQuery?: string;
  launchNonce?: number;
}

interface IndexedVaultAsset {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  folderPath: string;
  category: string;
  extension: string;
  tags: string[];
  thumbnailLink?: string;
  downloadUrl: string;
  directDriveUrl: string;
}

interface YouTubeAuditResult {
  channel: {
    id?: string;
    snippet?: {
      title?: string;
      customUrl?: string;
      description?: string;
      thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
    };
    statistics?: {
      subscriberCount?: string;
      viewCount?: string;
      videoCount?: string;
    };
  } | null;
  recentVideos: Array<{
    id?: string;
    title?: string;
    publishedAt?: string;
    channelTitle?: string;
    views: number;
    likes: number;
    comments: number;
  }>;
  auditReport: string;
}

const DEFAULT_REEL_SCENES: ReelSceneKeyframe[] = [
  {
    index: 1,
    title: 'Velvet Horizon',
    subtitle: 'Most people chase tools. Commanders build systems.',
    visualCue: 'Slow golden-hour zoom over matte obsidian ridges',
    visualPrompt: 'Dramatic golden hour mountain ridge with warm champagne mist, futuristic minimalist monolith, photorealistic cinema frame',
    accentHex: '#E8B84B',
    durationSec: 3.5,
    cameraMove: 'zoom-in',
  },
  {
    index: 2,
    title: 'Signal Over Noise',
    subtitle: 'One clear architecture beats ten scattered shortcuts.',
    visualCue: 'Crisp metallic geometry expanding left to right',
    visualPrompt: 'Sleek brushed gold and dark titanium architectural desk setup, volumetric studio rim lighting, shallow depth of field',
    accentHex: '#D4AF7A',
    durationSec: 4,
    cameraMove: 'pan-right',
  },
  {
    index: 3,
    title: 'Zero-Friction Craft',
    subtitle: 'Multilingual Neural Intelligence engineered for speed.',
    visualCue: 'Orbital platinum rings converging with warm rim glow',
    visualPrompt: 'Modern creator studio workspace in Mumbai twilight, warm tungsten lamp glow, crystal glass optics, editorial photography',
    accentHex: '#F3D27A',
    durationSec: 4,
    cameraMove: 'pan-left',
  },
  {
    index: 4,
    title: 'Built to Ship',
    subtitle: 'Export reels, pro timelines, and cinema bibles in one tap.',
    visualCue: 'Wide cinematic pull-back with champagne shimmer',
    visualPrompt: 'Wide cinematic city skyline at dusk with golden reflections on wet glass, anamorphic lens flare, 8k film look',
    accentHex: '#E8B84B',
    durationSec: 3.5,
    cameraMove: 'zoom-out',
  },
];

async function cropReelImageBottom(dataUrl: string, keepRatio = 0.88): Promise<string> {
  if (typeof window === 'undefined' || !dataUrl.startsWith('data:image/')) return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const targetH = Math.max(64, Math.floor(h * keepRatio));
        if (!w || !targetH || targetH >= h) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, targetH, 0, 0, w, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function drawCoverKenBurnsImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  scene: ReelSceneKeyframe,
  progress: number,
  alpha = 1,
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;

  let scale = 1.08;
  let panX = 0;
  if (scene.cameraMove === 'zoom-in') scale = 1.04 + progress * 0.14;
  else if (scene.cameraMove === 'zoom-out') scale = 1.18 - progress * 0.14;
  else if (scene.cameraMove === 'pan-left') {
    scale = 1.14;
    panX = (0.5 - progress) * w * 0.08;
  } else {
    scale = 1.14;
    panX = (progress - 0.5) * w * 0.08;
  }

  const baseCover = Math.max(w / iw, h / ih);
  const drawW = iw * baseCover * scale;
  const drawH = ih * baseCover * scale;
  const dx = (w - drawW) / 2 + panX;
  const dy = (h - drawH) / 2;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(img, dx, dy, drawW, drawH);
  ctx.restore();
}

function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scene: ReelSceneKeyframe,
  sceneIndex: number,
  totalScenes: number,
  progress: number,
  projectTitle: string,
  imageCache: Map<string, HTMLImageElement>,
  prevScene?: ReelSceneKeyframe,
) {
  ctx.clearRect(0, 0, w, h);

  // Velvet Obsidian Base
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#050609');
  grad.addColorStop(0.55, '#10131C');
  grad.addColorStop(1, '#07080C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const accent = /^#[0-9a-fA-F]{6}$/.test(scene.accentHex) ? scene.accentHex : '#E8B84B';
  const curImg = scene.imageDataUrl ? imageCache.get(scene.imageDataUrl) : undefined;
  const prevImg = prevScene?.imageDataUrl ? imageCache.get(prevScene.imageDataUrl) : undefined;
  const transitionWindow = 0.16;
  const crossfadeAlpha = progress < transitionWindow ? progress / transitionWindow : 1;

  if (curImg && curImg.complete && curImg.naturalWidth > 0) {
    if (prevScene && prevImg && prevImg.complete && prevImg.naturalWidth > 0 && crossfadeAlpha < 1) {
      drawCoverKenBurnsImage(ctx, prevImg, w, h, prevScene, 1, 1 - crossfadeAlpha);
    }
    drawCoverKenBurnsImage(ctx, curImg, w, h, scene, progress, crossfadeAlpha);

    // Rich dark cinematic vignette so kinetic captions stay 100% legible over photography
    const scrim = ctx.createLinearGradient(0, 0, 0, h);
    scrim.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
    scrim.addColorStop(0.35, 'rgba(6, 7, 10, 0.25)');
    scrim.addColorStop(0.6, 'rgba(6, 7, 10, 0.58)');
    scrim.addColorStop(1, 'rgba(6, 7, 10, 0.92)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, w, h);
  } else {
    // Clean animated atmospheric backdrop while still hydrating scene visual
    let scale = 1;
    let offsetX = 0;
    if (scene.cameraMove === 'zoom-in') scale = 1 + progress * 0.14;
    else if (scene.cameraMove === 'zoom-out') scale = 1.14 - progress * 0.14;
    else if (scene.cameraMove === 'pan-left') offsetX = (0.5 - progress) * 44;
    else offsetX = (progress - 0.5) * 44;

    ctx.save();
    ctx.translate(w / 2 + offsetX, h / 2);
    ctx.scale(scale, scale);

    const glow = ctx.createRadialGradient(0, -h * 0.12, 18, 0, -h * 0.12, w * 0.65);
    glow.addColorStop(0, `${accent}55`);
    glow.addColorStop(0.55, `${accent}14`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-w, -h, w * 2, h * 2);

    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -h * 0.12, Math.min(w, h) * 0.26 + progress * 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, -h * 0.12, Math.min(w, h) * 0.36 - progress * 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Subtle floating champagne motes
  ctx.save();
  for (let m = 0; m < 8; m++) {
    const mx = ((m * 137 + progress * 45 * (m % 2 === 0 ? 1 : -1) + sceneIndex * 40) % w + w) % w;
    const my = ((m * 193 - progress * 70 + sceneIndex * 60) % h + h) % h;
    ctx.fillStyle = `${accent}55`;
    ctx.beginPath();
    ctx.arc(mx, my, 1.5 + (m % 3) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Top Header + Progress Pills
  const pad = Math.round(w * 0.055);
  const barW = (w - pad * 2 - (totalScenes - 1) * 6) / totalScenes;
  for (let i = 0; i < totalScenes; i++) {
    const x = pad + i * (barW + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(x, 22, barW, 4);
    const fillPct = i < sceneIndex ? 1 : i === sceneIndex ? progress : 0;
    if (fillPct > 0) {
      ctx.fillStyle = accent;
      ctx.fillRect(x, 22, barW * fillPct, 4);
    }
  }

  ctx.fillStyle = accent;
  ctx.font = `600 ${w > h ? 14 : 13}px ui-monospace, SFMono-Regular, monospace`;
  ctx.fillText(
    `SCENE ${sceneIndex + 1}/${totalScenes} · ${projectTitle.toUpperCase().slice(0, 32)}`,
    pad,
    52,
    w - pad * 2,
  );

  // Fade-in alpha for kinetic captions
  const fadeAlpha = Math.min(1, progress * 4.5, (1 - progress) * 5 + 0.25);
  ctx.save();
  ctx.globalAlpha = Math.max(0.2, Math.min(1, fadeAlpha));

  const titleY = w > h ? h * 0.56 : h * 0.61;
  ctx.fillStyle = '#F6F7FA';
  ctx.font = `700 ${w > h ? 36 : 32}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.fillText(scene.title.slice(0, 34), pad, titleY, w - pad * 2);

  // Subtitle wrapped inside liquid glass card
  const boxY = titleY + 20;
  const boxH = w > h ? 116 : 132;
  ctx.fillStyle = 'rgba(12, 14, 21, 0.78)';
  ctx.strokeStyle = `${accent}77`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(pad, boxY, w - pad * 2, boxH, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F4F5F8';
  ctx.font = `500 ${w > h ? 20 : 19}px system-ui, sans-serif`;
  const words = scene.subtitle.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - pad * 2 - 36 && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => {
    ctx.fillText(l, pad + 18, boxY + 36 + i * 30);
  });

  // Visual Cue note wrapped cleanly at word boundaries inside padded bounds so 9:16 canvas never clips right edge
  const camPad = 18;
  const camMaxWidth = Math.max(120, w - camPad * 2);
  ctx.font = '500 11px ui-monospace, monospace';
  const rawCamText = `CAM: ${scene.cameraMove.toUpperCase()} · ${scene.visualCue.trim()}`;
  const camWords = rawCamText.split(/\s+/).filter(Boolean);
  const camLines: string[] = [];
  let camLine = '';
  for (const word of camWords) {
    const candidate = camLine ? `${camLine} ${word}` : word;
    if (ctx.measureText(candidate).width <= camMaxWidth) {
      camLine = candidate;
    } else if (camLines.length === 0) {
      if (camLine) camLines.push(camLine);
      camLine = word;
    } else {
      // Truncate cleanly at word boundary + ellipsis on final line
      let trimmed = camLine;
      while (trimmed.length > 8 && ctx.measureText(`${trimmed}…`).width > camMaxWidth) {
        const lastSpace = trimmed.lastIndexOf(' ');
        trimmed = lastSpace > 4 ? trimmed.slice(0, lastSpace) : trimmed.slice(0, -1);
      }
      camLine = trimmed.endsWith('…') ? trimmed : `${trimmed}…`;
      break;
    }
  }
  if (camLine && camLines.length < 2) camLines.push(camLine);

  const camLineHeight = 15;
  const camBoxH = camLines.length * camLineHeight + 12;
  const camBoxY = h - camBoxH - 12;
  ctx.fillStyle = 'rgba(6, 7, 10, 0.72)';
  ctx.beginPath();
  ctx.roundRect(camPad - 6, camBoxY, camMaxWidth + 12, camBoxH, 8);
  ctx.fill();

  ctx.fillStyle = 'rgba(220, 224, 236, 0.88)';
  camLines.slice(0, 2).forEach((ln, idx) => {
    ctx.fillText(ln, camPad, camBoxY + 17 + idx * camLineHeight, camMaxWidth);
  });
  ctx.restore();
}

export function VideoStudioView({
  authToken,
  isGuest,
  onCreateDrop,
  initialSubTab,
  initialQuery,
  launchNonce,
}: VideoStudioViewProps) {
  const [subTab, setSubTab] = useState<VideoSubTab>(initialSubTab || 'reel');
  const [topic, setTopic] = useState('How Astra Sero Neural Intelligence unlocks 10x creator clarity');
  const [style, setStyle] = useState('velvet-cinema');
  const [language, setLanguage] = useState('English');
  const [projectTitle, setProjectTitle] = useState('Astra Motion Reel');
  const [scenes, setScenes] = useState<ReelSceneKeyframe[]>(DEFAULT_REEL_SCENES);
  const [reelAspect, setReelAspect] = useState<'9:16' | '16:9'>('9:16');
  const [synthAudioEnabled, setSynthAudioEnabled] = useState(true);
  const [loadingReel, setLoadingReel] = useState(false);
  const [hydratingProgress, setHydratingProgress] = useState<{ done: number; total: number } | null>(null);
  const [regeneratingSceneIdx, setRegeneratingSceneIdx] = useState<number | null>(null);

  // Canvas Player, Image Cache & MediaRecorder state
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);

  // Astra Vault (5,000+ Live Google Drive Assets)
  const [vaultQuery, setVaultQuery] = useState('');
  const [vaultCategory, setVaultCategory] = useState('All');
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultMatching, setVaultMatching] = useState(false);
  const [vaultTotalAssets, setVaultTotalAssets] = useState<number>(0);
  const [vaultFolderCount, setVaultFolderCount] = useState<number>(0);
  const [vaultAssets, setVaultAssets] = useState<IndexedVaultAsset[]>([]);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [attachedAssets, setAttachedAssets] = useState<VaultAssetRef[]>([]);
  const [previewAsset, setPreviewAsset] = useState<IndexedVaultAsset | null>(null);

  // Live YouTube Data API v3 Creator Audit
  const [ytQuery, setYtQuery] = useState('');
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [ytResult, setYtResult] = useState<YouTubeAuditResult | null>(null);

  // Cinema 20-30 Min Story-Bible state
  const [cinemaTopic, setCinemaTopic] = useState('The Rise of Sovereign Neural Intelligence in India');
  const [cinemaDuration, setCinemaDuration] = useState(24);
  const [loadingCinema, setLoadingCinema] = useState(false);
  const [cinemaBible, setCinemaBible] = useState<CinemaStoryBible | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const lastNonceRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!launchNonce || launchNonce === lastNonceRef.current) return;
    lastNonceRef.current = launchNonce;
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
    const cleanQ = (initialQuery || '').trim();
    if (initialSubTab === 'vault') {
      if (cleanQ) setVaultQuery(cleanQ);
      void loadVaultSearch(cleanQ, 'All', false);
    } else if (initialSubTab === 'youtube') {
      if (cleanQ) {
        setYtQuery(cleanQ);
        void runYouTubeAudit(cleanQ);
      }
    } else if (cleanQ) {
      setTopic(cleanQ);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchNonce]);

  useEffect(() => {
    if (subTab === 'vault' && vaultAssets.length === 0 && !vaultLoading) {
      void loadVaultSearch(vaultQuery, vaultCategory, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subTab]);

  // Preload HTMLImageElement cache whenever scenes acquire new dataUrls
  useEffect(() => {
    scenes.forEach((sc) => {
      if (sc.imageDataUrl && !imageCacheRef.current.has(sc.imageDataUrl)) {
        const img = new Image();
        img.onload = () => {
          if (!playing && !recording) {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (canvas && ctx && scenes[0]) {
              drawReelFrame(
                ctx,
                canvas.width,
                canvas.height,
                scenes[0],
                0,
                scenes.length,
                0.35,
                projectTitle,
                imageCacheRef.current,
              );
            }
          }
        };
        img.src = sc.imageDataUrl;
        imageCacheRef.current.set(sc.imageDataUrl, img);
      }
    });
  }, [scenes, playing, recording, projectTitle]);

  // Draw initial static preview frame whenever scenes or aspect change
  useEffect(() => {
    if (playing || recording) return;
    const canvas = canvasRef.current;
    if (!canvas || scenes.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawReelFrame(
      ctx,
      canvas.width,
      canvas.height,
      scenes[0],
      0,
      scenes.length,
      0.35,
      projectTitle,
      imageCacheRef.current,
    );
  }, [scenes, projectTitle, playing, recording, subTab, reelAspect]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recordedBlobUrl) URL.revokeObjectURL(recordedBlobUrl);
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, [recordedBlobUrl]);

  function stopPlayback() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setPlaying(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setRecording(false);
  }

  function startAmbientSynthBed(
    totalSec: number,
    sceneDurations: number[],
    attachToRecorderDest: boolean,
  ): MediaStreamTrack | null {
    if (!synthAudioEnabled || typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      const ctx = new AudioCtor();
      audioCtxRef.current = ctx;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.5);
      master.gain.setValueAtTime(0.18, Math.max(ctx.currentTime + 0.6, ctx.currentTime + totalSec - 0.6));
      master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + totalSec + 0.05);

      master.connect(ctx.destination);
      let destTrack: MediaStreamTrack | null = null;
      if (attachToRecorderDest && typeof ctx.createMediaStreamDestination === 'function') {
        const dest = ctx.createMediaStreamDestination();
        master.connect(dest);
        destTrack = dest.stream.getAudioTracks()[0] || null;
      }

      // Warm Obsidian Sub Drone + Pentatonic Scene Chimes
      const drone = ctx.createOscillator();
      drone.type = 'triangle';
      drone.frequency.setValueAtTime(73.42, ctx.currentTime); // D2
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.28;
      drone.connect(droneGain).connect(master);
      drone.start();
      drone.stop(ctx.currentTime + totalSec + 0.1);

      const scaleHz = [293.66, 329.63, 369.99, 440.0, 493.88, 587.33];
      let beatTime = 0;
      sceneDurations.forEach((dur, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(scaleHz[idx % scaleHz.length], ctx.currentTime + beatTime);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, ctx.currentTime + beatTime);
        g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + beatTime + 0.12);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + beatTime + Math.min(2.6, dur));
        osc.connect(g).connect(master);
        osc.start(ctx.currentTime + beatTime);
        osc.stop(ctx.currentTime + beatTime + dur);
        beatTime += dur;
      });

      return destTrack;
    } catch {
      return null;
    }
  }

  async function fetchSceneVisualDataUrl(promptText: string): Promise<string | null> {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 45_000);
      const res = await fetch('/api/media/concept-image', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          prompt: promptText,
          aspectRatio: reelAspect,
        }),
      });
      window.clearTimeout(t);
      if (!res.ok) return null;
      const data = await res.json();
      if (typeof data?.dataUrl === 'string' && data.dataUrl.startsWith('data:image/')) {
        return data.needsBottomCrop
          ? await cropReelImageBottom(data.dataUrl, 0.88)
          : data.dataUrl;
      }
    } catch {
      // non-blocking per scene
    }
    return null;
  }

  async function hydrateSceneVisuals(targetScenes: ReelSceneKeyframe[]) {
    if (targetScenes.length === 0) return;
    setHydratingProgress({ done: 0, total: targetScenes.length });
    let completed = 0;

    // Run in 2-wide batches for fast multi-scene hydration without hitting rate spikes
    for (let i = 0; i < targetScenes.length; i += 2) {
      const batch = targetScenes.slice(i, i + 2);
      await Promise.allSettled(
        batch.map(async (sc, bIdx) => {
          const globalIdx = i + bIdx;
          const promptText =
            sc.visualPrompt || `${sc.title}: ${sc.visualCue}. Topic: ${topic}. Style: ${style}`;
          const imgUrl = await fetchSceneVisualDataUrl(promptText);
          completed += 1;
          setHydratingProgress({ done: completed, total: targetScenes.length });
          if (imgUrl) {
            setScenes((prev) =>
              prev.map((item, idx) => (idx === globalIdx ? { ...item, imageDataUrl: imgUrl } : item)),
            );
          }
        }),
      );
    }
    setHydratingProgress(null);
    setNotice('Multi-scene Motion Reel visuals hydrated — press Play or Export .webm');
  }

  async function handleRegenerateSingleSceneVisual(sceneIdx: number) {
    const sc = scenes[sceneIdx];
    if (!sc || regeneratingSceneIdx !== null) return;
    setRegeneratingSceneIdx(sceneIdx);
    const promptText =
      sc.visualPrompt || `${sc.title}: ${sc.visualCue}. Topic: ${topic}. Style: ${style}`;
    const imgUrl = await fetchSceneVisualDataUrl(promptText);
    if (imgUrl) {
      setScenes((prev) =>
        prev.map((item, idx) => (idx === sceneIdx ? { ...item, imageDataUrl: imgUrl } : item)),
      );
      setNotice(`Updated visual backdrop for Scene #${sceneIdx + 1}`);
    } else {
      setNotice(`Scene #${sceneIdx + 1} visual engine timed out — tap Regenerate again.`);
    }
    setRegeneratingSceneIdx(null);
  }

  function updateSceneField<K extends keyof ReelSceneKeyframe>(
    idx: number,
    key: K,
    val: ReelSceneKeyframe[K],
  ) {
    setScenes((prev) => prev.map((sc, i) => (i === idx ? { ...sc, [key]: val } : sc)));
  }

  function addReelScene() {
    setScenes((prev) => [
      ...prev,
      {
        index: prev.length + 1,
        title: `Scene ${prev.length + 1}`,
        subtitle: 'New key beat advancing your visual narrative.',
        visualCue: 'Smooth editorial push-in with warm rim light',
        visualPrompt: `${topic} editorial cinematic photography, dramatic gold lighting`,
        accentHex: '#E8B84B',
        durationSec: 3.5,
        cameraMove: 'zoom-in',
      },
    ]);
  }

  function removeReelScene(idx: number) {
    if (scenes.length <= 2) return;
    setScenes((prev) =>
      prev.filter((_, i) => i !== idx).map((sc, nIdx) => ({ ...sc, index: nIdx + 1 })),
    );
  }

  function runCanvasSequence(recordWebm: boolean) {
    const canvas = canvasRef.current;
    if (!canvas || scenes.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    stopPlayback();

    const durations = scenes.map((s) => Math.max(2, s.durationSec));
    const totalSec = durations.reduce((acc, d) => acc + d, 0);
    const totalMs = totalSec * 1000;
    const chunks: Blob[] = [];

    const audioTrack = startAmbientSynthBed(totalSec, durations, recordWebm);

    if (recordWebm) {
      if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
        setNotice('MediaRecorder is unavailable in this browser — export Pro Editor files instead.');
        return;
      }
      try {
        const videoStream = canvas.captureStream(30);
        const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
        if (audioTrack) tracks.push(audioTrack);
        const combinedStream = new MediaStream(tracks);
        const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
          ? 'video/webm;codecs=vp9,opus'
          : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
            ? 'video/webm;codecs=vp9'
            : 'video/webm';
        const recorder = new MediaRecorder(combinedStream, { mimeType: mime });
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: 'video/webm' });
          if (recordedBlobUrl) URL.revokeObjectURL(recordedBlobUrl);
          const url = URL.createObjectURL(blob);
          setRecordedBlobUrl(url);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'astra-reel'}.webm`;
          a.click();
          setRecording(false);
          setPlaying(false);
          if (audioCtxRef.current) {
            audioCtxRef.current.close().catch(() => undefined);
            audioCtxRef.current = null;
          }
          setNotice('Exported Multi-Scene Motion Reel (.webm) with Visuals & Audio');
        };
        recorderRef.current = recorder;
        recorder.start(200);
        setRecording(true);
      } catch {
        setNotice('Could not start WebM capture — playing live Canvas preview.');
      }
    }

    setPlaying(true);
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed >= totalMs) {
        if (recordWebm && recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        } else {
          setPlaying(false);
          if (audioCtxRef.current) {
            audioCtxRef.current.close().catch(() => undefined);
            audioCtxRef.current = null;
          }
        }
        return;
      }

      let cursor = 0;
      let activeIdx = 0;
      let localProgress = 0;
      for (let i = 0; i < scenes.length; i++) {
        const durMs = Math.max(2, scenes[i].durationSec) * 1000;
        if (elapsed <= cursor + durMs) {
          activeIdx = i;
          localProgress = Math.max(0, Math.min(1, (elapsed - cursor) / durMs));
          break;
        }
        cursor += durMs;
      }

      drawReelFrame(
        ctx,
        canvas.width,
        canvas.height,
        scenes[activeIdx],
        activeIdx,
        scenes.length,
        localProgress,
        projectTitle,
        imageCacheRef.current,
        activeIdx > 0 ? scenes[activeIdx - 1] : undefined,
      );
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  async function handleGenerateReelStoryboard() {
    if (!topic.trim() || loadingReel) return;
    setLoadingReel(true);
    let nextScenes: ReelSceneKeyframe[] = [];
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 16_000);
      const res = await fetch('/api/studio/video-storyboard', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          mode: 'reel',
          topic: topic.trim(),
          style,
          language,
          isGuest,
        }),
      });
      window.clearTimeout(timer);
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.scenes)) {
        setProjectTitle(data.projectTitle || topic.slice(0, 42));
        nextScenes = data.scenes as ReelSceneKeyframe[];
        setScenes(nextScenes);
        setNotice(`Generated ${nextScenes.length}-scene storyboard — rendering scene visuals...`);
      } else if (res.status === 401 || res.status === 429) {
        setNotice(data.error || 'Please sign in to generate a custom storyboard.');
        return;
      }
    } catch {
      // fall through cleanly to structured 4-scene fallback
    } finally {
      setLoadingReel(false);
    }

    if (nextScenes.length === 0) {
      const cleanT = topic.trim().slice(0, 56);
      setProjectTitle(cleanT);
      nextScenes = [
        {
          index: 1,
          title: 'The Opening Hook',
          subtitle: cleanT,
          visualCue: 'Slow golden dolly reveal across obsidian horizon',
          visualPrompt: `Cinematic establishing photography of ${cleanT}, golden hour lighting, volumetric mist`,
          accentHex: '#E8B84B',
          durationSec: 3.5,
          cameraMove: 'zoom-in',
        },
        {
          index: 2,
          title: 'Core Breakdown',
          subtitle: 'What matters most inside this topic in 3 seconds.',
          visualCue: 'Macro metallic lens sweep with luminous data arcs',
          visualPrompt: `Detailed macro editorial photography illustrating ${cleanT}, dramatic tungsten rim light`,
          accentHex: '#D4AF7A',
          durationSec: 3.5,
          cameraMove: 'pan-right',
        },
        {
          index: 3,
          title: 'Key Turning Point',
          subtitle: 'Precision craft transforms raw ideas into momentum.',
          visualCue: 'High-contrast spotlight revealing key milestone',
          visualPrompt: `Modern high-contrast studio shot symbolizing breakthrough in ${cleanT}, warm gold key light`,
          accentHex: '#F3D27A',
          durationSec: 3.5,
          cameraMove: 'pan-left',
        },
        {
          index: 4,
          title: 'Closing Signature',
          subtitle: 'Created in Astra Video Studio · Neural Intelligence',
          visualCue: 'Velvet obsidian closing card with champagne shimmer',
          visualPrompt: `Epic wide sunset horizon finale inspired by ${cleanT}, ultra detailed cinema photography`,
          accentHex: '#E8B84B',
          durationSec: 3,
          cameraMove: 'zoom-out',
        },
      ];
      setScenes(nextScenes);
      setNotice('Built instant 4-scene storyboard — rendering real scene visuals...');
    }

    void hydrateSceneVisuals(nextScenes);
  }

  async function loadVaultSearch(q = vaultQuery, cat = vaultCategory, refresh = false) {
    setVaultLoading(true);
    setVaultError(null);
    try {
      const headers: Record<string, string> = {
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const params = new URLSearchParams({
        q,
        category: cat,
        limit: '48',
        ...(refresh ? { refresh: '1' } : {}),
      });
      const res = await fetch(`/api/vault/search?${params.toString()}`, {
        credentials: 'include',
        headers,
      });
      const data = await res.json();
      setVaultTotalAssets(Number(data?.totalAssets || 0));
      setVaultFolderCount(Array.isArray(data?.folders) ? data.folders.length : 0);
      if (Array.isArray(data?.assets)) {
        setVaultAssets(data.assets as IndexedVaultAsset[]);
      }
      if (!data?.ok && data?.exactError) {
        setVaultError(String(data.exactError));
      } else if (!data?.keyPresent) {
        setVaultError('Google Drive API key not configured on server.');
      }
    } catch {
      setVaultError('Unable to reach Astra Vault index right now.');
    } finally {
      setVaultLoading(false);
    }
  }

  async function handleAutoMatchVault() {
    if (vaultMatching) return;
    setVaultMatching(true);
    setVaultError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/vault/match', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          topic: topic.trim() || projectTitle,
          style,
          limit: 8,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.recommendedAssets)) {
        const mapped: VaultAssetRef[] = (data.recommendedAssets as IndexedVaultAsset[]).map((a) => ({
          id: a.id,
          name: a.name,
          category: a.category,
          downloadUrl: a.downloadUrl,
          extension: a.extension,
        }));
        setAttachedAssets(mapped);
        setNotice(`NI Auto-Matched ${mapped.length} Astra Vault overlays, transitions & SFX!`);
      } else {
        setNotice(data?.exactError || 'No Vault assets indexed yet.');
      }
    } catch {
      setNotice('Could not reach Astra Vault auto-matcher.');
    } finally {
      setVaultMatching(false);
    }
  }

  function toggleAttachAsset(asset: IndexedVaultAsset) {
    setAttachedAssets((prev) => {
      if (prev.some((a) => a.id === asset.id)) {
        return prev.filter((a) => a.id !== asset.id);
      }
      return [
        ...prev,
        {
          id: asset.id,
          name: asset.name,
          category: asset.category,
          downloadUrl: asset.downloadUrl,
          extension: asset.extension,
        },
      ];
    });
  }

  async function runYouTubeAudit(overrideQuery?: string) {
    const clean = (overrideQuery ?? ytQuery).trim();
    if (!clean || ytLoading) return;
    setYtLoading(true);
    setYtError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/studio/youtube-audit', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ query: clean, isGuest }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setYtResult({
          channel: data.channel || null,
          recentVideos: Array.isArray(data.recentVideos) ? data.recentVideos : [],
          auditReport: String(data.auditReport || ''),
        });
        setNotice('Live YouTube Data API v3 Audit Ready');
      } else {
        setYtError(data?.error || 'Could not complete YouTube Audit.');
      }
    } catch {
      setYtError('Network error while contacting YouTube Audit service.');
    } finally {
      setYtLoading(false);
    }
  }

  async function handleDownloadAllBridgesZip() {
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    const slug = projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'astra-motion';
    zip.file('alight_motion_project.xml', buildAlightMotionProjectXml(projectTitle, scenes, 30, attachedAssets));
    zip.file('capcut_draft_content.json', buildCapCutDraftJson(projectTitle, scenes, 30, attachedAssets));
    zip.file('after_effects_astra_script.jsx', buildAfterEffectsJsx(projectTitle, scenes, 30, attachedAssets));
    zip.file('premiere_fcpxml.xml', buildPremiereFcpxml(projectTitle, scenes));
    zip.file('storyboard.json', JSON.stringify({ projectTitle, scenes, attachedAssets }, null, 2));
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-pro-editor-bridges.zip`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice('Downloaded bundled Pro Editor Bridges (.zip)');
  }

  async function handleGenerateCinemaBible() {
    if (!cinemaTopic.trim() || loadingCinema) return;
    setLoadingCinema(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Astra-Client-Id': getOrCreateClientId(),
        'X-Requested-With': 'AstraSeroOS',
      };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/studio/video-storyboard', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          mode: 'cinema',
          topic: cinemaTopic.trim(),
          style,
          durationMin: cinemaDuration,
          language,
          isGuest,
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.characters)) {
        const characters = data.characters as CinemaCharacter[];
        const durationMinutes = Number(data.durationMinutes || cinemaDuration);
        const visualStyleGuide = String(data.visualStyleGuide || 'Velvet Obsidian 2.39:1 Cinema');
        const shots = buildCinemaShotList({
          topic: cinemaTopic.trim(),
          durationMinutes,
          visualStyleGuide,
          characters,
          actBeats: Array.isArray(data.actBeats) ? data.actBeats : undefined,
        });
        setCinemaBible({
          projectTitle: String(data.projectTitle || cinemaTopic.slice(0, 48)),
          logline: String(data.logline || ''),
          durationMinutes,
          visualStyleGuide,
          characterBible: characters,
          shots,
        });
        setNotice(`Generated ${durationMinutes}-min Cinema Story-Bible with ${shots.length} locked shots`);
      } else {
        setNotice(data.error || 'Could not build Cinema Story-Bible.');
      }
    } catch {
      setNotice('Unable to reach Cinema Story-Bible generator.');
    } finally {
      setLoadingCinema(false);
    }
  }

  return (
    <div className="space-y-6 pb-32">
      <section className="liquid-glass liquid-rim-gold p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="badge-live">LIVE · ₹0 MOTION + PRO BRIDGES</span>
              <span className="font-mono text-[10px] astra-text-muted">CANVAS WEBM · PRO XML · COLAB GPU</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold astra-text-primary flex items-center gap-2">
              <Film className="h-5 w-5 astra-text-gold" />
              <span>Astra Video Studio</span>
            </h2>
            <p className="text-xs sm:text-sm astra-text-secondary mt-1">
              Render animated ₹0 Motion Reels in-browser (.webm), export native Alight Motion / CapCut / After Effects / Premiere files, or architect a zero-drift 20–30 minute Astra Cinema feature.
            </p>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'reel' as const, label: 'Quick Motion Reel (.webm)', icon: Video },
            { id: 'vault' as const, label: 'Astra Vault (5,000+ Assets)', icon: FolderOpen },
            { id: 'bridges' as const, label: 'Pro Editor Bridges (XML/JSON/JSX)', icon: FileCode2 },
            { id: 'youtube' as const, label: 'YouTube Creator Audit', icon: Youtube },
            { id: 'cinema' as const, label: 'Astra Cinema (20–30 Min Bible)', icon: Clapperboard },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition cursor-pointer ${
                  subTab === tab.id
                    ? 'btn-metallic-gold border-transparent'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-secondary hover:astra-text-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {notice && (
          <div className="p-3 rounded-xl bg-[#D4AF7A]/14 border border-[#D4AF7A]/40 text-xs astra-text-gold">
            {notice}
          </div>
        )}
      </section>

      {/* SUB-TAB 1: QUICK MOTION REEL MAKER */}
      {subTab === 'reel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 liquid-glass-subtle p-5 space-y-4">
            <div className="space-y-2">
              <label className="block font-mono text-[10px] uppercase tracking-[0.14em] astra-text-gold">
                Reel Topic / Script Hook
              </label>
              <textarea
                rows={2}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Enter your reel topic in English, Hindi, or Hinglish..."
                className="w-full rounded-xl astra-input p-3 text-xs sm:text-sm resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] astra-text-muted mb-1">Style Mood</label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                >
                  <option value="velvet-cinema">Velvet Obsidian Cinema</option>
                  <option value="luxury-gold">Metallic Gold Editorial</option>
                  <option value="cyber-neon">Cyber Documentary</option>
                  <option value="minimal-founder">Minimal Founder Reel</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] astra-text-muted mb-1">Caption Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full h-9 rounded-xl astra-input px-2.5 text-xs"
                >
                  <option value="English">English</option>
                  <option value="Hindi">Hindi (हिन्दी)</option>
                  <option value="Hinglish">Hinglish</option>
                  <option value="Bengali">Bengali</option>
                  <option value="Tamil">Tamil</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleGenerateReelStoryboard}
                disabled={loadingReel || !topic.trim()}
                className="btn-metallic-gold w-full h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingReel ? 'animate-spin' : ''}`} />
                <span>{loadingReel ? 'Generating...' : 'Storyboard + Visuals'}</span>
              </button>

              <button
                type="button"
                onClick={() => void hydrateSceneVisuals(scenes)}
                disabled={Boolean(hydratingProgress) || scenes.length === 0}
                className="w-full h-10 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/45 text-xs font-semibold astra-text-gold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <ImageIcon className={`h-3.5 w-3.5 ${hydratingProgress ? 'animate-pulse' : ''}`} />
                <span>
                  {hydratingProgress
                    ? `Visuals ${hydratingProgress.done}/${hydratingProgress.total}`
                    : 'Render Scene Photos'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleAutoMatchVault}
                disabled={vaultMatching}
                className="w-full h-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] hover:bg-[#D4AF7A]/18 border border-black/10 dark:border-white/12 text-xs font-semibold astra-text-primary flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className={`h-3.5 w-3.5 astra-text-gold ${vaultMatching ? 'animate-spin' : ''}`} />
                <span>
                  {vaultMatching
                    ? 'Matching Vault...'
                    : `Vault (${attachedAssets.length})`}
                </span>
              </button>
            </div>

            {attachedAssets.length > 0 && (
              <div className="p-3 rounded-xl bg-[#D4AF7A]/10 border border-[#D4AF7A]/35 space-y-1.5">
                <div className="font-mono text-[10px] astra-text-gold uppercase">
                  Attached Astra Vault Assets ({attachedAssets.length} Synced to Reel &amp; Pro Bridges)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {attachedAssets.map((a) => (
                    <a
                      key={a.id}
                      href={a.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2 py-1 rounded-lg bg-black/20 border border-[#D4AF7A]/35 text-[11px] font-mono astra-text-gold hover:brightness-110"
                    >
                      {a.category}: {a.name.slice(0, 26)} ⬇
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5 pt-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono text-[10px] astra-text-gold uppercase">
                  Multi-Scene Keyframes ({scenes.length} Scenes)
                </div>
                <button
                  type="button"
                  onClick={addReelScene}
                  className="h-7 px-2.5 rounded-lg bg-[#D4AF7A]/16 border border-[#D4AF7A]/35 text-[11px] font-semibold astra-text-gold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Scene</span>
                </button>
              </div>
              {scenes.map((sc, idx) => (
                <div
                  key={`${sc.index}-${idx}`}
                  className="p-3 rounded-xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    {sc.imageDataUrl && (
                      <img
                        src={sc.imageDataUrl}
                        alt={sc.title}
                        className="w-16 h-12 rounded-lg object-cover border border-[#D4AF7A]/40 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] astra-text-gold shrink-0">#{idx + 1}</span>
                        <input
                          type="text"
                          value={sc.title}
                          onChange={(e) => updateSceneField(idx, 'title', e.target.value)}
                          className="astra-input flex-1 h-7 rounded-lg px-2 text-xs font-semibold"
                        />
                        <select
                          value={sc.cameraMove}
                          onChange={(e) =>
                            updateSceneField(
                              idx,
                              'cameraMove',
                              e.target.value as ReelSceneKeyframe['cameraMove'],
                            )
                          }
                          className="astra-input h-7 rounded-lg px-1.5 text-[10px] font-mono"
                        >
                          <option value="zoom-in">zoom-in</option>
                          <option value="zoom-out">zoom-out</option>
                          <option value="pan-left">pan-left</option>
                          <option value="pan-right">pan-right</option>
                        </select>
                        <input
                          type="number"
                          min={2}
                          max={10}
                          step={0.5}
                          value={sc.durationSec}
                          onChange={(e) =>
                            updateSceneField(idx, 'durationSec', Math.max(2, Math.min(10, Number(e.target.value) || 3)))
                          }
                          className="astra-input w-12 h-7 rounded-lg px-1.5 text-[10px] font-mono text-center"
                        />
                      </div>
                      <input
                        type="text"
                        value={sc.subtitle}
                        onChange={(e) => updateSceneField(idx, 'subtitle', e.target.value)}
                        className="astra-input w-full h-7 rounded-lg px-2 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] font-mono astra-text-muted truncate">{sc.visualCue}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRegenerateSingleSceneVisual(idx)}
                        disabled={regeneratingSceneIdx !== null}
                        className="h-7 px-2.5 rounded-lg bg-[#D4AF7A]/14 hover:bg-[#D4AF7A]/24 border border-[#D4AF7A]/35 text-[10px] font-medium astra-text-gold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`h-3 w-3 ${regeneratingSceneIdx === idx ? 'animate-spin' : ''}`}
                        />
                        <span>{sc.imageDataUrl ? 'Swap Visual' : 'Add Visual'}</span>
                      </button>
                      {scenes.length > 2 && (
                        <button
                          type="button"
                          onClick={() => removeReelScene(idx)}
                          aria-label={`Delete scene ${idx + 1}`}
                          className="h-7 w-7 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-400/25 text-red-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Ken-Burns Multi-Scene Canvas Player + MediaRecorder Export */}
          <div className="lg:col-span-5 liquid-glass-subtle p-5 flex flex-col items-center justify-between gap-4">
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(['9:16', '16:9'] as const).map((ar) => (
                  <button
                    key={ar}
                    type="button"
                    onClick={() => setReelAspect(ar)}
                    className={`h-7 px-2.5 rounded-lg font-mono text-[10px] font-semibold border cursor-pointer ${
                      reelAspect === ar
                        ? 'btn-metallic-gold border-transparent'
                        : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/10 astra-text-secondary'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSynthAudioEnabled((v) => !v)}
                  className={`h-7 px-2.5 rounded-lg font-mono text-[10px] font-semibold border flex items-center gap-1 cursor-pointer ${
                    synthAudioEnabled
                      ? 'bg-[#D4AF7A]/20 border-[#D4AF7A]/50 astra-text-gold'
                      : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/10 astra-text-muted'
                  }`}
                >
                  <Music2 className="h-3 w-3" />
                  <span>{synthAudioEnabled ? 'Audio ON' : 'Muted'}</span>
                </button>
              </div>
              {recording && (
                <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 font-mono text-[10px] animate-pulse">
                  ● REC WEBM
                </span>
              )}
            </div>

            <canvas
              ref={canvasRef}
              width={reelAspect === '16:9' ? 960 : 540}
              height={reelAspect === '16:9' ? 540 : 960}
              className={`w-full rounded-2xl border border-[#D4AF7A]/40 bg-[#06070A] shadow-[0_20px_50px_rgba(0,0,0,0.45)] ${
                reelAspect === '16:9' ? 'max-w-[440px] aspect-video' : 'max-w-[300px] aspect-[9/16]'
              }`}
            />

            <div className="w-full grid grid-cols-2 gap-2">
              {playing ? (
                <button
                  type="button"
                  onClick={stopPlayback}
                  className="h-10 rounded-xl bg-red-500/18 border border-red-400/40 text-xs font-semibold text-red-500 dark:text-red-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => runCanvasSequence(false)}
                  className="h-10 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/10 dark:border-white/12 text-xs font-semibold astra-text-primary flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 astra-text-gold" />
                  <span>Play Preview</span>
                </button>
              )}

              <button
                type="button"
                disabled={recording}
                onClick={() => runCanvasSequence(true)}
                className="btn-metallic-gold h-10 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{recording ? 'Recording...' : 'Export .webm'}</span>
              </button>
            </div>

            {recordedBlobUrl && (
              <div className="w-full pt-3 border-t border-black/10 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono astra-text-gold">
                  <span>RECORDED .WEBM PLAYBACK</span>
                  <a
                    href={recordedBlobUrl}
                    download={`${projectTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'astra-reel'}.webm`}
                    className="underline hover:opacity-80"
                  >
                    Download Again
                  </a>
                </div>
                <video
                  src={recordedBlobUrl}
                  controls
                  playsInline
                  className="w-full max-w-[280px] mx-auto rounded-xl border border-[#D4AF7A]/40 bg-black"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 1B: ASTRA VAULT (5,000+ LIVE GOOGLE DRIVE ASSETS) */}
      {subTab === 'vault' && (
        <section className="liquid-glass-subtle p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="badge-live">LIVE DRIVE INDEX</span>
                <span className="font-mono text-[10px] astra-text-gold">
                  {vaultTotalAssets > 0
                    ? `${vaultTotalAssets.toLocaleString()} ASSETS · ${vaultFolderCount} FOLDERS`
                    : 'ASTRA VAULT CREATOR PACK'}
                </span>
              </div>
              <h3 className="font-display text-lg font-semibold astra-text-primary">
                Astra Vault — Transitions, Flares, Fonts, SFX &amp; Stock Footage
              </h3>
              <p className="text-xs astra-text-secondary mt-0.5">
                Search and download pro creator assets directly or attach them to embed inside Alight Motion XML, CapCut JSON &amp; After Effects ExtendScript exports. Note: `.mogrt`/`.aep` templates require After Effects or Premiere Pro.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAutoMatchVault}
                disabled={vaultMatching}
                className="h-9 px-3.5 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/45 text-xs font-semibold astra-text-gold flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{vaultMatching ? 'Matching...' : 'NI Auto-Match Reel'}</span>
              </button>
              <button
                type="button"
                onClick={() => void loadVaultSearch(vaultQuery, vaultCategory, true)}
                disabled={vaultLoading}
                className="btn-metallic-gold h-9 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${vaultLoading ? 'animate-spin' : ''}`} />
                <span>Sync Drive</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 astra-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={vaultQuery}
                onChange={(e) => setVaultQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadVaultSearch(vaultQuery, vaultCategory, false);
                }}
                placeholder="Search transitions, lens flares, whoosh SFX, glitch, fonts, 4K stock..."
                className="astra-input w-full h-10 rounded-xl pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadVaultSearch(vaultQuery, vaultCategory, false)}
              disabled={vaultLoading}
              className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold cursor-pointer"
            >
              {vaultLoading ? 'Searching...' : 'Search Vault'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              'All',
              'Transitions',
              'Light & Flare Overlays',
              'Stock Footage',
              '3D & Motion',
              'Callouts & MOGRT',
              'Fonts',
              'SFX & Audio',
              'Luxury Bundles',
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setVaultCategory(cat);
                  void loadVaultSearch(vaultQuery, cat, false);
                }}
                className={`h-8 px-3 rounded-xl text-[11px] font-medium whitespace-nowrap border cursor-pointer ${
                  vaultCategory === cat
                    ? 'btn-metallic-gold border-transparent'
                    : 'bg-black/[0.04] dark:bg-white/[0.04] border-black/10 dark:border-white/10 astra-text-secondary'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {vaultError && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/35 text-xs text-red-500 dark:text-red-200 font-mono">
              {vaultError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {vaultAssets.map((asset) => {
              const attached = attachedAssets.some((a) => a.id === asset.id);
              const sizeLabel =
                asset.sizeBytes > 1024 * 1024
                  ? `${(asset.sizeBytes / (1024 * 1024)).toFixed(1)} MB`
                  : asset.sizeBytes > 1024
                    ? `${Math.round(asset.sizeBytes / 1024)} KB`
                    : 'Drive Asset';
              return (
                <div
                  key={asset.id}
                  className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#D4AF7A]/14 border border-[#D4AF7A]/30 astra-text-gold truncate">
                        {asset.category}
                      </span>
                      <span className="font-mono text-[10px] astra-text-muted uppercase">
                        {asset.extension || 'file'} · {sizeLabel}
                      </span>
                    </div>
                    <div className="text-xs font-semibold astra-text-primary break-words line-clamp-2">
                      {asset.name}
                    </div>
                    <div className="text-[10px] font-mono astra-text-muted truncate">
                      {asset.folderPath}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setPreviewAsset(asset)}
                      className="h-8 px-2.5 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] hover:bg-[#D4AF7A]/18 border border-black/10 dark:border-white/12 text-[11px] font-medium astra-text-primary flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye className="h-3 w-3 astra-text-gold" />
                      <span>Preview</span>
                    </button>
                    <a
                      href={asset.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 h-8 rounded-lg bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-[11px] font-semibold astra-text-gold flex items-center justify-center gap-1"
                    >
                      <Download className="h-3 w-3" />
                      <span>Download</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => toggleAttachAsset(asset)}
                      className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 border cursor-pointer ${
                        attached
                          ? 'btn-metallic-gold border-transparent'
                          : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/10 dark:border-white/12 astra-text-secondary'
                      }`}
                    >
                      {attached ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      <span>{attached ? 'Attached' : 'Attach'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!vaultLoading && vaultAssets.length === 0 && !vaultError && (
            <div className="py-10 text-center text-xs astra-text-muted">
              No assets matched &ldquo;{vaultQuery}&rdquo;. Try clearing the search or clicking Sync Drive.
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 2: PRO EDITOR BRIDGES */}
      {subTab === 'bridges' && (
        <section className="liquid-glass-subtle p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold astra-text-primary">
                Native Pro Editor Timeline Bridges ({scenes.length} Scenes · {attachedAssets.length} Vault Assets Synced)
              </h3>
              <p className="text-xs astra-text-secondary">
                Export your active storyboard and matched Astra Vault assets directly into mobile and desktop NLE project formats.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadAllBridgesZip}
              className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="h-3.5 w-3.5" />
              <span>Download All (.ZIP)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              {
                name: 'Alight Motion Mobile',
                file: 'project.xml',
                desc: 'Full 1080×1920 vertical scene XML with timed text layers, Vault asset references & Metallic Gold keyframes.',
                action: () => {
                  downloadTextFile(
                    'project.xml',
                    buildAlightMotionProjectXml(projectTitle, scenes, 30, attachedAssets),
                    'application/xml;charset=utf-8',
                  );
                  setNotice('Downloaded Alight Motion project.xml');
                },
              },
              {
                name: 'CapCut Desktop',
                file: 'draft_content.json',
                desc: 'Structured 9:16 CapCut draft timeline with microsecond text tracks, Vault materials & caption cues.',
                action: () => {
                  downloadTextFile(
                    'draft_content.json',
                    buildCapCutDraftJson(projectTitle, scenes, 30, attachedAssets),
                    'application/json;charset=utf-8',
                  );
                  setNotice('Downloaded CapCut draft_content.json');
                },
              },
              {
                name: 'Adobe After Effects',
                file: 'astra_script.jsx',
                desc: 'ExtendScript automation creating a 1080×1920 Velvet Obsidian comp with kinetic scale keyframes & Vault notes.',
                action: () => {
                  downloadTextFile(
                    'astra_script.jsx',
                    buildAfterEffectsJsx(projectTitle, scenes, 30, attachedAssets),
                    'text/javascript;charset=utf-8',
                  );
                  setNotice('Downloaded After Effects astra_script.jsx');
                },
              },
              {
                name: 'Adobe Premiere Pro / FCP',
                file: 'premiere_timeline.xml',
                desc: 'Standards-compliant FCPXML v1.9 timeline ready to import straight into Premiere or Final Cut.',
                action: () => {
                  downloadTextFile(
                    'premiere_timeline.xml',
                    buildPremiereFcpxml(projectTitle, scenes),
                    'application/xml;charset=utf-8',
                  );
                  setNotice('Downloaded Premiere Pro FCPXML (.xml)');
                },
              },
            ].map((bridge) => (
              <div
                key={bridge.file}
                className="p-4 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold astra-text-primary">
                      {bridge.name}
                    </span>
                    <span className="font-mono text-[10px] astra-text-gold">{bridge.file}</span>
                  </div>
                  <p className="mt-1.5 text-xs astra-text-secondary leading-relaxed">{bridge.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={bridge.action}
                  className="h-9 rounded-xl bg-[#D4AF7A]/16 hover:bg-[#D4AF7A]/26 border border-[#D4AF7A]/40 text-xs font-semibold astra-text-gold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download {bridge.file}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SUB-TAB 2B: LIVE YOUTUBE CREATOR AUDIT */}
      {subTab === 'youtube' && (
        <section className="liquid-glass-subtle p-5 sm:p-6 space-y-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="badge-live">LIVE YOUTUBE DATA API V3</span>
              <span className="font-mono text-[10px] astra-text-muted">CHANNEL &amp; VIDEO AUDIT</span>
            </div>
            <h3 className="font-display text-lg font-semibold astra-text-primary">
              YouTube Creator &amp; Retention Audit
            </h3>
            <p className="text-xs astra-text-secondary mt-0.5">
              Enter any YouTube @handle, channel link, video URL, or topic to pull live statistics and generate an NI Packaging &amp; Retention Audit.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={ytQuery}
              onChange={(e) => setYtQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void runYouTubeAudit();
              }}
              placeholder="@handle, https://youtube.com/watch?v=..., or channel name"
              className="astra-input flex-1 h-10 rounded-xl px-3.5 text-xs sm:text-sm"
            />
            <button
              type="button"
              onClick={() => void runYouTubeAudit()}
              disabled={ytLoading || !ytQuery.trim()}
              className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Youtube className="h-4 w-4" />
              <span>{ytLoading ? 'Auditing Live...' : 'Run Live Audit'}</span>
            </button>
          </div>

          {ytError && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-400/35 text-xs text-red-500 dark:text-red-200 font-mono">
              {ytError}
            </div>
          )}

          {ytResult && (
            <div className="space-y-4">
              {ytResult.channel && (
                <div className="p-4 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/35 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {ytResult.channel.snippet?.thumbnails?.default?.url && (
                      <img
                        src={ytResult.channel.snippet.thumbnails.default.url}
                        alt={ytResult.channel.snippet.title || 'Channel'}
                        className="h-12 w-12 rounded-full border border-[#D4AF7A]/40 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="font-display text-sm font-semibold astra-text-primary truncate">
                        {ytResult.channel.snippet?.title}
                      </div>
                      <div className="font-mono text-[11px] astra-text-gold">
                        {ytResult.channel.snippet?.customUrl || ytResult.channel.id}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 text-xs">
                    <div>
                      <div className="font-mono text-[10px] astra-text-muted">SUBSCRIBERS</div>
                      <div className="font-mono font-bold astra-text-primary">
                        {Number(ytResult.channel.statistics?.subscriberCount || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] astra-text-muted">TOTAL VIEWS</div>
                      <div className="font-mono font-bold astra-text-gold">
                        {Number(ytResult.channel.statistics?.viewCount || 0).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="font-mono text-[10px] astra-text-muted">VIDEOS</div>
                      <div className="font-mono font-bold astra-text-primary">
                        {Number(ytResult.channel.statistics?.videoCount || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {ytResult.recentVideos.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-black/10 dark:border-white/10">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-black/[0.04] dark:bg-white/[0.05] font-mono text-[10px] astra-text-gold uppercase">
                      <tr>
                        <th className="px-3 py-2">Video Title</th>
                        <th className="px-3 py-2">Views</th>
                        <th className="px-3 py-2">Likes</th>
                        <th className="px-3 py-2">Comments</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/8 dark:divide-white/[0.06]">
                      {ytResult.recentVideos.map((v, i) => (
                        <tr key={v.id || i}>
                          <td className="px-3 py-2 astra-text-primary max-w-sm truncate">{v.title}</td>
                          <td className="px-3 py-2 font-mono astra-text-gold">{v.views.toLocaleString()}</td>
                          <td className="px-3 py-2 font-mono astra-text-secondary">{v.likes.toLocaleString()}</td>
                          <td className="px-3 py-2 font-mono astra-text-secondary">{v.comments.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {ytResult.auditReport && (
                <div className="p-4 rounded-2xl bg-black/[0.025] dark:bg-[#0B0D13] border border-black/10 dark:border-white/10 text-xs sm:text-sm astra-text-primary">
                  <RichMarkdown content={ytResult.auditReport} />
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* SUB-TAB 3: 20-30 MIN ASTRA CINEMA STORY-BIBLE */}
      {subTab === 'cinema' && (
        <div className="space-y-5">
          <section className="liquid-glass-subtle p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-8">
                <label className="block font-mono text-[10px] uppercase astra-text-gold mb-1">
                  20–30 Min Feature / Documentary Premise
                </label>
                <input
                  type="text"
                  value={cinemaTopic}
                  onChange={(e) => setCinemaTopic(e.target.value)}
                  className="w-full h-10 rounded-xl astra-input px-3 text-xs sm:text-sm"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block font-mono text-[10px] uppercase astra-text-muted mb-1">
                  Target Runtime ({cinemaDuration} min · {cinemaDuration * 8} shots)
                </label>
                <input
                  type="range"
                  min={20}
                  max={30}
                  value={cinemaDuration}
                  onChange={(e) => setCinemaDuration(Number(e.target.value))}
                  className="w-full accent-[#E8B84B] mt-2"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleGenerateCinemaBible}
              disabled={loadingCinema || !cinemaTopic.trim()}
              className="btn-metallic-gold h-10 px-5 rounded-xl text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Clapperboard className="h-4 w-4" />
              <span>
                {loadingCinema
                  ? 'Architecting Story-Bible & Shot List...'
                  : 'Generate Locked Character Bible + 150–240 Shot List'}
              </span>
            </button>
          </section>

          {cinemaBible && (
            <section className="liquid-glass-subtle p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] astra-text-gold uppercase">
                    ZERO CHARACTER DRIFT · {cinemaBible.durationMinutes} MIN · {cinemaBible.shots.length} SHOTS
                  </div>
                  <h3 className="font-display text-lg font-semibold astra-text-primary mt-0.5">
                    {cinemaBible.projectTitle}
                  </h3>
                  <p className="text-xs astra-text-secondary mt-1 max-w-2xl">{cinemaBible.logline}</p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextFile(
                        'character_bible.json',
                        JSON.stringify(cinemaBible, null, 2),
                        'application/json;charset=utf-8',
                      );
                      setNotice('Downloaded character_bible.json');
                    }}
                    className="h-9 px-3.5 rounded-xl bg-[#D4AF7A]/16 border border-[#D4AF7A]/40 text-xs font-semibold astra-text-gold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>character_bible.json</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadTextFile(
                        'astra_cinema_colab_render.py',
                        buildColabCinemaRenderScript(cinemaBible),
                        'text/x-python;charset=utf-8',
                      );
                      setNotice('Downloaded Free Google Colab GPU Render Script (.py)');
                    }}
                    className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Google Colab GPU Script (.py)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateDrop({
                        title: cinemaBible.projectTitle,
                        badge: 'ASTRA CINEMA BIBLE',
                        subtitle: `${cinemaBible.durationMinutes} MIN · ${cinemaBible.shots.length} SHOTS`,
                        body: `${cinemaBible.logline}\n\nStyle Guide: ${cinemaBible.visualStyleGuide}`,
                      })
                    }
                    className="h-9 px-3 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-xs astra-text-secondary flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Drop</span>
                  </button>
                </div>
              </div>

              {/* Locked Characters */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] astra-text-gold uppercase">
                  <Users className="h-3.5 w-3.5" />
                  <span>Locked Character Continuity ({cinemaBible.characterBible.length})</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {cinemaBible.characterBible.map((ch) => (
                    <div
                      key={ch.id}
                      className="p-3.5 rounded-2xl bg-black/[0.03] dark:bg-[#0B0D13] border border-[#D4AF7A]/30 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xs font-semibold astra-text-primary">
                          {ch.name}
                        </span>
                        <span className="font-mono text-[10px] astra-text-gold">{ch.id}</span>
                      </div>
                      <div className="text-[11px] astra-text-muted">{ch.role}</div>
                      <p className="text-[11px] astra-text-secondary leading-relaxed">
                        <strong>Locked Traits:</strong> {ch.immutableTraits}
                      </p>
                      <p className="text-[11px] astra-text-muted">
                        <strong>Wardrobe:</strong> {ch.wardrobe}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Timed Shot List Preview (First 12 of 150-240 shots) */}
              <div className="space-y-2">
                <div className="font-mono text-[10px] astra-text-gold uppercase">
                  Timed Shot List Preview (Showing 1–12 of {cinemaBible.shots.length} Total Shots)
                </div>
                <div className="overflow-x-auto rounded-xl border border-black/10 dark:border-white/10">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-black/[0.04] dark:bg-white/[0.05] font-mono text-[10px] astra-text-gold uppercase">
                      <tr>
                        <th className="px-3 py-2">#</th>
                        <th className="px-3 py-2">Timecode</th>
                        <th className="px-3 py-2">Framing</th>
                        <th className="px-3 py-2">Locked Visual Prompt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/8 dark:divide-white/[0.06]">
                      {cinemaBible.shots.slice(0, 12).map((sh) => (
                        <tr key={sh.shotNumber}>
                          <td className="px-3 py-2 font-mono astra-text-gold">{sh.shotNumber}</td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap astra-text-muted">
                            {sh.timecodeStart}–{sh.timecodeEnd}
                          </td>
                          <td className="px-3 py-2 astra-text-primary whitespace-nowrap">
                            {sh.cameraFraming}
                          </td>
                          <td className="px-3 py-2 astra-text-secondary max-w-md truncate">
                            {sh.visualPrompt}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Astra Vault Inline Media Preview Modal */}
      {previewAsset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewAsset.name}`}
          onClick={() => setPreviewAsset(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass max-w-2xl w-full overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-black/10 dark:border-white/10">
              <div className="min-w-0">
                <div className="font-mono text-[10px] astra-text-gold uppercase">
                  {previewAsset.category} · {previewAsset.extension || 'asset'}
                </div>
                <div className="font-display text-sm font-semibold astra-text-primary truncate">
                  {previewAsset.name}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewAsset(null)}
                aria-label="Close Vault preview"
                className="h-9 w-9 rounded-xl bg-black/[0.05] dark:bg-white/10 flex items-center justify-center astra-text-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 bg-[#06070A] flex flex-col items-center justify-center min-h-[220px] gap-4">
              {previewAsset.mimeType.startsWith('video/') ||
              ['mp4', 'webm', 'mov', 'm4v'].includes(previewAsset.extension.toLowerCase()) ? (
                <video
                  src={`/api/vault/file/${encodeURIComponent(previewAsset.id)}`}
                  controls
                  autoPlay
                  playsInline
                  className="w-full max-h-[58vh] rounded-xl border border-white/10 bg-black"
                />
              ) : previewAsset.mimeType.startsWith('audio/') ||
                ['mp3', 'wav', 'ogg', 'm4a', 'aac'].includes(previewAsset.extension.toLowerCase()) ? (
                <div className="w-full max-w-md space-y-3 text-center">
                  <div className="font-mono text-xs text-[#E8B84B]">{previewAsset.name}</div>
                  <audio
                    src={`/api/vault/file/${encodeURIComponent(previewAsset.id)}`}
                    controls
                    className="w-full"
                  />
                </div>
              ) : previewAsset.mimeType.startsWith('image/') ||
                ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(previewAsset.extension.toLowerCase()) ? (
                <img
                  src={`/api/vault/file/${encodeURIComponent(previewAsset.id)}`}
                  alt={previewAsset.name}
                  className="max-h-[58vh] w-auto rounded-xl object-contain"
                />
              ) : (
                <div className="text-center space-y-2 max-w-md text-[#C8CCD8]">
                  <div className="font-mono text-xs text-[#E8B84B]">
                    {previewAsset.extension.toUpperCase() || 'CREATOR TEMPLATE'}
                  </div>
                  <p className="text-xs leading-relaxed">
                    Project &amp; preset files ({previewAsset.extension || 'template'}) cannot play directly in a browser player — download directly to import into After Effects, Alight Motion, CapCut, or Premiere Pro.
                  </p>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-black/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-[10px] astra-text-muted truncate max-w-[260px]">
                {previewAsset.folderPath}
              </span>
              <a
                href={previewAsset.downloadUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-metallic-gold h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Asset</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
