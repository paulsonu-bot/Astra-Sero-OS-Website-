import {
  ALL_SLASH_HACKS,
  PUBLIC_SLASH_HACKS,
  SECRET_SLASH_HACKS,
  SLASH_CATEGORIES,
} from './slashHacksRegistry';
import type {
  AppLanguage,
  AppSettings,
  AstraCore,
  AstraModelId,
  LiveModelConfig,
  UpcomingModelTeaser,
  VaultItem,
  VoiceProfileId,
} from './types';

export { ALL_SLASH_HACKS, PUBLIC_SLASH_HACKS, SECRET_SLASH_HACKS, SLASH_CATEGORIES };

export const ASTRA_ASSETS = {
  logo: '/assets/aistudio/AstraSero_36a8fe92.jpg',
  studioCinema: '/src/assets/images/studio_cinema_backdrop_1796570685990.jpg',
  studioLive: '/src/assets/images/studio_live_backdrop_1796570685848.jpg',
  studioMedia: '/src/assets/images/studio_media_backdrop_1796570686265.jpg',
} as const;

export const INDIA_LANGUAGES = [
  'Auto-Detect',
  'English',
  'Hindi (हिंदी)',
  'Hinglish',
  'Bengali (বাংলা)',
  'Tamil (தமிழ்)',
  'Telugu (తెలుగు)',
  'Marathi (मराठी)',
  'Gujarati (ગુજરાતી)',
  'Punjabi (ਪੰਜਾਬੀ)',
  'Kannada (ಕನ್ನಡ)',
  'Malayalam (മലയാളം)',
  'Odia (ଓଡ଼ିଆ)',
  'Bhojpuri (भोजपुरी)',
  'Urdu (اردو)',
  'Assamese (অসমীয়া)',
] as const;

export const OUTPUT_LANGUAGE_OPTIONS = [
  'Mirror User Language',
  ...INDIA_LANGUAGES.filter((l) => l !== 'Auto-Detect'),
] as const;

export const FLUX_PRO_VISUAL_ENGINE = {
  id: 'flux-pro',
  name: 'FLUX Pro',
  tier: 'Visual Engine',
  badge: 'Visual Engine',
  description: 'Studio-grade photography and illustration synthesis with prompt enhancement.',
} as const;

export const LIVE_MODELS: LiveModelConfig[] = [
  {
    id: 'gemini-4-hydrogen',
    provider: 'Astra Core',
    name: 'Gemini 4 Hydrogen',
    badge: 'Fast & Coding',
    tier: 'Fast & Coding',
    description: 'Fast coding and everyday tasks across chat, docs, and studio tools.',
    speedNote: '1M Context · Instant',
    failoverCapable: true,
  },
  {
    id: 'gemini-4-neon',
    provider: 'Astra Core',
    name: 'Gemini 4 Neon',
    badge: 'Pro Engineering',
    tier: 'Pro Engineering',
    description: 'Complex software builds, multi-step logic, and rich web applications.',
    speedNote: 'Best for App & Code Builds',
    failoverCapable: true,
  },
  {
    id: 'gemini-4-carbon',
    provider: 'Astra Core',
    name: 'Gemini 4 Carbon',
    badge: 'Deep Reasoning',
    tier: 'Deep Reasoning',
    description: 'Deep architectural reasoning, system audits, and complex problem solving.',
    speedNote: 'Deep Architecture · High Accuracy',
    failoverCapable: true,
  },
  {
    id: 'gemini-2.5-flash',
    provider: 'Astra Velocity',
    name: 'Gemini 2.5 Flash',
    badge: 'Everyday Speed',
    tier: 'Everyday Speed',
    description: 'Reliable everyday engine for quick answers, study notes, and voice.',
    speedNote: '1M Context · Everyday Tasks',
    failoverCapable: true,
  },
  {
    id: 'gemini-2.5-pro',
    provider: 'Astra Velocity',
    name: 'Gemini 2.5 Pro',
    badge: 'Long Context',
    tier: 'Long Context',
    description: 'Analytical engine for long documents, planning, and detailed review.',
    speedNote: '2M Context · Analytical Depth',
    failoverCapable: true,
  },
  {
    id: 'astra-turbo',
    provider: 'Astra Velocity',
    name: 'Astra Turbo 120B',
    badge: 'Rapid Coding',
    tier: 'Rapid Coding',
    description: 'High-speed engine tuned for rapid coding sprints and concise synthesis.',
    speedNote: 'Low Latency · Structured Output',
    failoverCapable: true,
  },
  {
    id: 'astra-fusion',
    provider: 'Astra Velocity',
    name: 'Astra Auto',
    badge: 'Smart Routing',
    tier: 'Smart Routing',
    description: 'Adaptive routing that selects the right engine for your current task.',
    speedNote: 'Balanced · General Purpose',
    failoverCapable: true,
  },
];

export function normalizeAstraModelId(rawId?: string | null): AstraModelId {
  switch (rawId) {
    case 'gemini-4-neon':
      return 'gemini-4-neon';
    case 'gemini-4-carbon':
    case 'gemini-4-argon':
    case 'astra-pro':
    case 'deepseek-r1':
      return 'gemini-4-carbon';
    case 'gemini-2.5-flash':
    case 'gemini-3.8-flash':
    case 'gemini-3.5-flash-lite':
    case 'gemini-2.5-flash-lite':
    case 'astra-lite':
      return 'gemini-2.5-flash';
    case 'gemini-2.5-pro':
      return 'gemini-2.5-pro';
    case 'astra-turbo':
    case 'deepseek-v3':
      return 'astra-turbo';
    case 'astra-fusion':
      return 'astra-fusion';
    case 'gemini-4-hydrogen':
    case 'astra-flash':
    default:
      return 'gemini-4-hydrogen';
  }
}

/**
 * Even when Arena mode is toggled ON, bypass dual-model comparison whenever the user runs a
 * Slash Hack or asks directly to generate/export a Photo, Sticky Notes, Video, Music, PDF, PPTX, or Excel.
 */
export function shouldBypassArena(prompt: string, matchedSlashCommand?: string | null): boolean {
  const trimmed = (prompt || '').trim();
  if (matchedSlashCommand || trimmed.startsWith('/')) {
    return true;
  }
  return /\b(create|make|generate|design|draw|export|build|compose|render)\b[\s\S]{0,48}\b(pdf|pptx|powerpoint|slide\s*deck|slides|excel|xlsx|spreadsheet|photo|image|poster|thumbnail|sticky\s*notes?|study\s*notes?|video|reel|music|song|beat|audio|wav|webm)\b/i.test(
    trimmed,
  ) || /\b(sticky\s*notes?|make\s+a\s+pdf|create\s+a\s+pdf|excel\s+sheet|slide\s*deck|generate\s+image|generate\s+photo|make\s+music)\b/i.test(trimmed);
}

export const UPCOMING_MODELS: UpcomingModelTeaser[] = [
  {
    id: 'upcoming-council',
    provider: 'Astra Council',
    models: 'Multi-Engine Synthesis',
    summary: 'Parallel multi-engine deliberation distilled into one authoritative consensus verdict.',
  },
  {
    id: 'upcoming-nano',
    provider: 'Astra Nano',
    models: 'On-Device Offline NI',
    summary: 'Zero-network local mobile Neural Intelligence built directly into the Jan 2027 native OS.',
  },
  {
    id: 'upcoming-cinema-4k',
    provider: 'Astra Cinema 4K',
    models: 'Native Neural Video',
    summary: 'Multi-minute 4K visual storytelling with character continuity lock.',
  },
];

export const OFFICIAL_CORES: AstraCore[] = [
  {
    id: 'core-sovereign-architect',
    handle: 'Architect',
    name: 'Sovereign Architect',
    tagline: 'Production systems design, distributed trade-offs, and clean TypeScript blueprints.',
    category: 'Engineering',
    systemPrompt:
      'Operate as Sovereign Architect. Deliver concrete, production-ready system designs with clear data boundaries, failure modes, and clean fenced code blocks.',
    accent: '#E8B84B',
    official: true,
    pinned: true,
    createdAt: 1735689600000,
  },
  {
    id: 'core-cinema-director',
    handle: 'Director',
    name: 'Evidence Cinema Director',
    tagline: 'Documentary scripts, cold opens, pacing beats, and visual shot lists.',
    category: 'Storycraft',
    systemPrompt:
      'Operate as Evidence Cinema Director. Structure every narrative with high-retention hooks, evidence beats, pacing notes, and camera direction.',
    accent: '#D4AF7A',
    official: true,
    pinned: true,
    createdAt: 1735689600001,
  },
  {
    id: 'core-growth-strategist',
    handle: 'Strategist',
    name: 'Obsidian Strategist',
    tagline: 'First-principles market positioning, pricing tiers, and launch execution.',
    category: 'Strategy',
    systemPrompt:
      'Operate as Obsidian Strategist. Analyze problems from first principles, expose hidden leverage, and conclude with a numbered 7-day execution plan.',
    accent: '#C4CDD8',
    official: true,
    pinned: true,
    createdAt: 1735689600002,
  },
  {
    id: 'core-polyglot-editor',
    handle: 'Polyglot',
    name: 'Polyglot Editorial Lead',
    tagline: 'Fluent All-India language & English transcreation that keeps original emotion.',
    category: 'Language',
    systemPrompt:
      'Operate as Polyglot Editorial Lead. Write and adapt effortlessly across English and all major Indian languages (Hindi, Hinglish, Bengali, Tamil, Telugu, Marathi, Gujarati, Punjabi, Kannada, Malayalam, Odia, Bhojpuri, Urdu, Assamese) while preserving rhythm and cultural nuance.',
    accent: '#E0C088',
    official: true,
    pinned: false,
    createdAt: 1735689600003,
  },
  {
    id: 'core-code-auditor',
    handle: 'Sentinel',
    name: 'Code Sentinel',
    tagline: 'Deep code audits, edge-case hunting, performance profiling, and clean refactors.',
    category: 'Security',
    systemPrompt:
      'Operate as Code Sentinel. Audit code ruthlessly for race conditions, edge cases, input validation gaps, and unnecessary allocations. Always provide exact patched code.',
    accent: '#B9C6D8',
    official: true,
    pinned: false,
    createdAt: 1735689600004,
  },
  {
    id: 'core-clarity-mentor',
    handle: 'Mentor',
    name: 'First-Principles Mentor',
    tagline: 'Crystal-clear mental models, rapid study guides, and memorable analogies.',
    category: 'Learning',
    systemPrompt:
      'Operate as First-Principles Mentor. Break complex topics down into intuitive layers, starting from one vivid core analogy and building to mastery.',
    accent: '#D6B982',
    official: true,
    pinned: false,
    createdAt: 1735689600005,
  },
];

export interface StudioTeaser {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  image?: string;
  tierLabel: string;
}

export const STUDIO_TEASERS: StudioTeaser[] = [
  {
    id: 'teaser-council',
    name: 'Astra Council',
    subtitle: 'All-Engine Deliberation',
    description:
      'Convene all Astra Neural Intelligence engines in one synchronized council that cross-examines claims into a single consensus verdict.',
    image: ASTRA_ASSETS.studioCinema,
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-nano',
    name: 'Astra Nano (Offline)',
    subtitle: 'On-Device Private Mobile NI Engine',
    description:
      'Zero-network on-device Neural Intelligence tuned for flights, instant local memory recall, and private encrypted inference.',
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-live-vision',
    name: 'Astra Live Vision (Camera/Screen)',
    subtitle: 'Real-Time Camera & Live Screen Dialogue',
    description:
      'Hands-free multimodal Neural Intelligence streaming live camera and Android screen feeds with sub-second voice guidance.',
    image: ASTRA_ASSETS.studioLive,
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-watchers',
    name: 'Background Watchers',
    subtitle: 'Autonomous Scheduled NI Monitors',
    description:
      'Set persistent background watchers that monitor topics, price shifts, or creator metrics and push crisp daily digests.',
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-stealth-widgets',
    name: 'Shake-to-Stealth & OS Widgets',
    subtitle: 'Native Android Lock-Screen & Gesture Controls',
    description:
      'Shake your phone to instantly mask sensitive sessions into Stealth mode, plus 1-tap Liquid Glass home-screen NI widgets.',
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-voice-clone',
    name: 'Astra Voice Clone',
    subtitle: 'Studio-Grade Custom Neural Voice Twins',
    description:
      'Clone your exact vocal tone in Hindi, English, or Hinglish for documentary narration, reels, and hands-free podcasts.',
    image: ASTRA_ASSETS.studioMedia,
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
  {
    id: 'teaser-pro-models',
    name: 'Astra Ultra Frontier Suite',
    subtitle: 'Long-Horizon Reasoning & 4K Native Video',
    description:
      'Unlock unified frontier billing for ultra-long-horizon cinema clips and multi-agent autonomy directly inside your Astra Sero OS subscription.',
    tierLabel: 'UPCOMING • JAN 2027 APP',
  },
];

export interface VoiceProfileConfig {
  id: VoiceProfileId;
  name: string;
  gender: 'male' | 'female';
  description: string;
  pitch: number;
  rate: number;
  preferredKeywords: string[];
  sampleLine: string;
}

export const VOICE_PROFILES: VoiceProfileConfig[] = [
  {
    id: 'deep-male',
    name: 'Deep Male',
    gender: 'male',
    description: 'Authoritative studio baritone with calm documentary gravity.',
    pitch: 0.68,
    rate: 0.94,
    preferredKeywords: ['daniel', 'david', 'rishi', 'prabhat', 'male', 'guy', 'alex', 'fred', 'george', 'arthur', 'madhur'],
    sampleLine: 'Astra Sero Neural Intelligence is online. Command ready.',
  },
  {
    id: 'pro-male',
    name: 'Pro Male',
    gender: 'male',
    description: 'Sharp, energetic executive male cadence for fast briefings.',
    pitch: 0.78,
    rate: 1.02,
    preferredKeywords: ['mark', 'ryan', 'aaron', 'james', 'rishi', 'male', 'thomas', 'oliver', 'christopher'],
    sampleLine: 'Briefing synced. All Neural Intelligence engines are operating smoothly.',
  },
  {
    id: 'warm-female',
    name: 'Warm Female',
    gender: 'female',
    description: 'Expressive, velvet-toned female narrator for natural dialogue.',
    pitch: 1.08,
    rate: 0.98,
    preferredKeywords: ['samantha', 'victoria', 'lekha', 'neerja', 'swara', 'aria', 'jenny', 'female', 'serena', 'moira', 'google hindi'],
    sampleLine: 'Welcome back to Astra Sero OS. Your workspace is ready whenever you are.',
  },
  {
    id: 'crisp-female',
    name: 'Crisp Female',
    gender: 'female',
    description: 'Articulate, high-clarity female studio voice with brisk pacing.',
    pitch: 1.18,
    rate: 1.04,
    preferredKeywords: ['karen', 'zira', 'susan', 'tessa', 'fiona', 'veena', 'heera', 'female', 'sonia', 'emma'],
    sampleLine: 'Precision verified. Ready to architect your next breakthrough.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  personality: 'executive',
  emojiMood: 25,
  voiceId: 'deep-male',
  voiceLang: 'en-IN',
  appLanguage: 'en',
  neuralTwinEnabled: false,
  neuralTwinSamples: '',
};

export const SEED_VAULT_ITEMS: VaultItem[] = [
  {
    id: 'vault-seed-1',
    title: 'Astra Obsidian Glass Card Spec',
    category: 'Code',
    content: `### Frosted Liquid Glass Surface\n\nUse this **Velvet Obsidian** specification across desktop and mobile panels:\n\n\`\`\`css\n.liquid-glass {\n  background: rgba(20, 22, 29, 0.74);\n  backdrop-filter: blur(20px);\n  border: 1px solid rgba(226, 232, 240, 0.12);\n  border-radius: 22px;\n}\n\`\`\``,
    tags: ['design', 'css', 'obsidian'],
    roleScope: 'ADMIN',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
  },
  {
    id: 'vault-seed-2',
    title: '60s Documentary Cold Open Template',
    category: 'Scripts',
    content: `### Cold Open Blueprint\n\n- **00:00 — Macro Titanium Sweep:** *"Most systems ask you to adapt to them."*\n- **00:05 — Silence Beat:** Low sub-bass pulse enters.\n- **00:08 — Reveal:** *"Astra Sero was engineered in reverse — every millisecond tuned to how you actually think."*`,
    tags: ['cinema', 'hook'],
    roleScope: 'ADMIN',
    createdAt: 1735689601000,
    updatedAt: 1735689601000,
  },
  {
    id: 'vault-seed-3',
    title: 'First-Principles Strategy Prompt',
    category: 'Prompts',
    content: `\`\`\`prompt\nDeconstruct the problem below into its three irreducible physical or economic constraints. Ignore industry convention. Propose one bold asymmetric play we can execute within 14 days.\n\`\`\``,
    tags: ['strategy', 'prompt'],
    roleScope: 'MEMBER',
    createdAt: 1735689602000,
    updatedAt: 1735689602000,
  },
  {
    id: 'vault-seed-4',
    title: 'Astra 3-Engine Failover Matrix',
    category: 'Docs',
    content: `### Automatic Multi-Engine Failover\n\n| Priority | Astra Engine | Mode |\n| :--- | :--- | :--- |\n| 1 | **Astra Flash** | Default Balanced |\n| 2 | **Astra Pro** | Deep Reasoning |\n| 3 | **Astra Turbo** | Ultra-Velocity |\n| 4 | **Astra Lite** | Featherweight Instant |\n| 5 | **Astra Fusion** | Adaptive Bridge |\n\nPolicy: **Automatic failover** with transparent routing status.`,
    tags: ['architecture', 'reliability'],
    roleScope: 'ADMIN',
    createdAt: 1735689603000,
    updatedAt: 1735689603000,
  },
];

export const DEFAULT_LAB_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Astra Obsidian Chronograph</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: radial-gradient(circle at 20% 20%, rgba(212,175,122,0.16), transparent 55%), #06070a;
      color: #f4f5f8;
      font-family: system-ui, -apple-system, sans-serif;
      padding: 24px;
    }
    .panel {
      width: 100%;
      max-width: 420px;
      padding: 28px;
      border-radius: 22px;
      background: rgba(20, 22, 29, 0.78);
      border: 1px solid rgba(212, 175, 122, 0.25);
      box-shadow: 0 24px 60px rgba(0,0,0,0.65);
      text-align: center;
    }
    .kicker {
      font-size: 11px;
      letter-spacing: 0.24em;
      text-transform: uppercase;
      color: #d4af7a;
      margin-bottom: 12px;
    }
    .timer {
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-size: 48px;
      font-weight: 600;
      letter-spacing: 0.04em;
      margin: 14px 0 22px;
    }
    .row { display: flex; gap: 10px; justify-content: center; }
    button {
      border: 0;
      border-radius: 14px;
      padding: 12px 20px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.14s ease, opacity 0.14s ease;
    }
    button:active { transform: scale(0.96); }
    .primary {
      background: linear-gradient(135deg, #f0c866, #c6922b);
      color: #090a0d;
      flex: 1;
    }
    .secondary {
      background: rgba(255,255,255,0.08);
      color: #f4f5f8;
      border: 1px solid rgba(255,255,255,0.12);
    }
  </style>
</head>
<body>
  <main class="panel">
    <div class="kicker">Astra Lab Live Artifact</div>
    <div class="timer" id="display">25:00</div>
    <div class="row">
      <button class="primary" id="toggle">Start Focus</button>
      <button class="secondary" id="reset">Reset</button>
    </div>
  </main>
  <script>
    let seconds = 25 * 60;
    let running = false;
    let timer = null;
    const display = document.getElementById('display');
    const toggle = document.getElementById('toggle');
    const reset = document.getElementById('reset');
    function render() {
      const m = String(Math.floor(seconds / 60)).padStart(2, '0');
      const s = String(seconds % 60).padStart(2, '0');
      display.textContent = m + ':' + s;
    }
    toggle.addEventListener('click', () => {
      running = !running;
      toggle.textContent = running ? 'Pause' : 'Start Focus';
      if (running) {
        timer = setInterval(() => {
          if (seconds > 0) { seconds--; render(); }
          else { clearInterval(timer); running = false; toggle.textContent = 'Complete'; }
        }, 1000);
      } else {
        clearInterval(timer);
      }
    });
    reset.addEventListener('click', () => {
      clearInterval(timer);
      running = false;
      seconds = 25 * 60;
      toggle.textContent = 'Start Focus';
      render();
    });
    render();
  </script>
</body>
</html>`;

export const UI_COPY: Record<
  AppLanguage,
  {
    newChat: string;
    searchPlaceholder: string;
    pinnedCores: string;
    pinnedMemory: string;
    recentChats: string;
    projects: string;
    upgrade: string;
    settings: string;
    chatPlaceholder: string;
    send: string;
    stop: string;
  }
> = {
  en: {
    newChat: 'NEW CHAT',
    searchPlaceholder: 'Search chats, cores, memory...',
    pinnedCores: 'Pinned Astra Cores',
    pinnedMemory: 'Pinned Memory & Facts',
    recentChats: 'Recent Chats',
    projects: 'Projects',
    upgrade: 'Upgrade',
    settings: 'Settings',
    chatPlaceholder: 'Ask Neural Intelligence in any Indian language or English... (@ Cores · / Hacks)',
    send: 'Send',
    stop: 'Stop',
  },
  hi: {
    newChat: 'नया चैट',
    searchPlaceholder: 'चैट, कोर या मेमोरी खोजें...',
    pinnedCores: 'पिन किए गए Astra Cores',
    pinnedMemory: 'पिन मेमोरी व तथ्य',
    recentChats: 'हाल के चैट',
    projects: 'प्रोजेक्ट्स',
    upgrade: 'अपग्रेड',
    settings: 'सेटिंग्स',
    chatPlaceholder: 'किसी भी भारतीय भाषा या English में पूछें... (@ कोर · / हैक्स)',
    send: 'भेजें',
    stop: 'रोकें',
  },
  hinglish: {
    newChat: 'NEW CHAT',
    searchPlaceholder: 'Chats, Cores ya Memory search karo...',
    pinnedCores: 'Pinned Astra Cores',
    pinnedMemory: 'Pinned Memory & Facts',
    recentChats: 'Recent Chats',
    projects: 'Projects',
    upgrade: 'Upgrade',
    settings: 'Settings',
    chatPlaceholder: 'Hindi, Hinglish ya kisi bhi language mein poocho... (@ Core · / Hack)',
    send: 'Send',
    stop: 'Stop',
  },
};
