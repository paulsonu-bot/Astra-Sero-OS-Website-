import { useState } from 'react';
import { Check, Code2, Copy, Download, Film, Sparkles } from 'lucide-react';
import { buildAlightMotionXml, type AlightMotionSpec } from '../lib/alightMotionXml';
import { downloadTextFile } from '../lib/markdown';
import { RichMarkdown } from './RichMarkdown';
import type { LiveModelConfig } from '../lib/types';

interface XmlBlueprintStudioProps {
  activeModel: LiveModelConfig;
}

const STARTER_SPEC: AlightMotionSpec & { capcutBlueprint: string } = {
  projectTitle: 'Astra Titanium Kinetic Reveal',
  primaryText: 'ASTRA SERO OS',
  secondaryText: 'NEURAL INTELLIGENCE ERA',
  accentHex: '#E8B84B',
  bgHex: '#06070A',
  motionStyle: 'kinetic-zoom',
  durationSec: 6,
  aspect: '9:16',
  capcutBlueprint: `### CapCut Edit Blueprint · Titanium Kinetic Reveal

| Beat | Timecode | Edit Action | Keyframe Curve |
| :--- | :--- | :--- | :--- |
| **01 Cold Slam** | 00:00 – 00:01.2 | Scale headline \`62% → 104%\` + subtle Gaussian blur drop | Ease Out Cubic (\`0.16, 1, 0.30, 1\`) |
| **02 Rim Sweep** | 00:01.2 – 00:03.0 | Animate gold divider bar width \`0% → 100%\` on bass hit | Expo Out |
| **03 Sub-Caption** | 00:03.0 – 00:05.2 | Slide subtitle up \`30px\` with opacity \`0 → 92%\` | Smooth Ease |
| **04 Fade Out** | 00:05.2 – 00:06.0 | Dip exposure \`-15\` and cross-fade to dark obsidian | Linear |

- **Color Grade:** Contrast \`+12\`, Highlights \`+8\`, Warmth \`+6\`, Vignette \`22\`.
- **Audio Cue:** Place a deep sub-bass drop at **00:00.25** synchronized with keyframe peak.`,
};

export function XmlBlueprintStudio({ activeModel }: XmlBlueprintStudioProps) {
  const [description, setDescription] = useState(
    'Luxury dark-gold kinetic typography intro with smooth zoom slam and subtle blur reveal',
  );
  const [headlineText, setHeadlineText] = useState('ASTRA SERO OS');
  const [durationSec, setDurationSec] = useState(6);
  const [aspect, setAspect] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedXml, setCopiedXml] = useState(false);

  const [activeSpec, setActiveSpec] = useState<AlightMotionSpec & { capcutBlueprint: string }>(
    STARTER_SPEC,
  );

  const xmlOutput = buildAlightMotionXml({
    ...activeSpec,
    durationSec: activeSpec.durationSec ?? durationSec,
    aspect: activeSpec.aspect ?? aspect,
  });

  const handleGenerate = async () => {
    if (!description.trim() || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/ni/xml-studio', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'AstraSeroOS',
        },
        body: JSON.stringify({
          description: description.trim(),
          headlineText: headlineText.trim() || 'ASTRA SERO',
          durationSec,
          aspect,
          modelId: activeModel.id,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not generate Alight Motion XML preset.');
      } else if (data.spec) {
        setActiveSpec({
          projectTitle: data.spec.projectTitle || 'Astra Sero Edit',
          primaryText: data.spec.primaryText || headlineText,
          secondaryText: data.spec.secondaryText || 'Powered by Astra Sero OS',
          accentHex: data.spec.accentHex || '#E8B84B',
          bgHex: data.spec.bgHex || '#06070A',
          motionStyle: data.spec.motionStyle || 'kinetic-zoom',
          durationSec,
          aspect,
          capcutBlueprint: data.spec.capcutBlueprint || STARTER_SPEC.capcutBlueprint,
        });
      }
    } catch {
      setError('Connection error while generating XML blueprint.');
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadXml = () => {
    const slug = (activeSpec.projectTitle || 'astra-motion')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(`${slug || 'astra-motion'}.xml`, xmlOutput, 'application/xml;charset=utf-8');
  };

  const handleCopyXml = async () => {
    try {
      await navigator.clipboard.writeText(xmlOutput);
      setCopiedXml(true);
      setTimeout(() => setCopiedXml(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="liquid-glass p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="badge-beta">BETA</span>
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] astra-text-gold">
                Motion Preset &amp; Edit Blueprint
              </span>
            </div>
            <h2 className="font-display text-xl font-semibold astra-text-primary mt-1">
              Alight Motion .XML &amp; CapCut Studio
            </h2>
            <p className="text-xs astra-text-secondary mt-0.5">
              Describe your reel motion style to download a real importable Alight Motion `.xml` project plus a precision CapCut Edit Blueprint.
            </p>
          </div>
          <span className="text-[11px] font-mono astra-text-muted">{activeModel.name}</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-[11px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
              Primary Headline Text
            </label>
            <input
              type="text"
              value={headlineText}
              onChange={(e) => setHeadlineText(e.target.value)}
              className="w-full astra-input rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#D4AF7A]/60"
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
              Aspect Ratio
            </label>
            <select
              value={aspect}
              onChange={(e) => setAspect(e.target.value as '9:16' | '16:9' | '1:1')}
              className="w-full astra-input rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:border-[#D4AF7A]/60"
            >
              <option value="9:16">9:16 Reels / Shorts</option>
              <option value="16:9">16:9 YouTube 1080p</option>
              <option value="1:1">1:1 Square Feed</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
              Duration ({durationSec}s)
            </label>
            <input
              type="range"
              min={3}
              max={15}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full mt-2 accent-[#D4AF7A]"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono uppercase tracking-[0.14em] astra-text-muted mb-1">
            Motion Effect Brief
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe velocity ramp, kinetic zoom, glitch shake, or liquid slide style..."
            className="w-full astra-input rounded-2xl p-3 text-sm focus:outline-none focus:border-[#D4AF7A]/60 resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleDownloadXml}
            className="px-4 py-2.5 rounded-xl border border-[#D4AF7A]/45 bg-[#D4AF7A]/12 text-xs font-medium astra-text-gold flex items-center gap-2 hover:bg-[#D4AF7A]/20 transition active:scale-[0.96]"
          >
            <Download className="h-4 w-4" />
            Download .XML Project
          </button>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={!description.trim() || loading}
            className="gold-cta px-5 py-2.5 rounded-xl text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <Sparkles className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Synthesizing XML...' : 'Generate Custom .XML + Blueprint'}
          </button>
        </div>

        {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
      </div>

      {/* Dual Output: Scoped Obsidian XML Block + CapCut Blueprint */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-[20px] border border-[#D4AF7A]/30 bg-[#0A0C12] overflow-hidden shadow-xl flex flex-col">
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#12151F] border-b border-white/10">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-[#E8B84B]" />
              <span className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#E8B84B]">
                {activeSpec.projectTitle}.xml
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyXml}
                className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-[#F4F5F8] flex items-center gap-1 transition active:scale-[0.96]"
              >
                {copiedXml ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedXml ? 'Copied' : 'Copy Block'}
              </button>
              <button
                type="button"
                onClick={handleDownloadXml}
                className="px-2.5 py-1 rounded-lg bg-[#E8B84B] text-[#090A0D] text-[11px] font-semibold flex items-center gap-1 transition active:scale-[0.96]"
              >
                <Download className="h-3.5 w-3.5" />
                .XML
              </button>
            </div>
          </div>
          <pre className="p-4 text-[12px] font-mono text-[#DCE4F5] overflow-x-auto max-h-96 leading-relaxed select-text">
            <code>{xmlOutput}</code>
          </pre>
        </div>

        <div className="liquid-glass p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Film className="h-4 w-4 astra-text-gold" />
            <span className="text-xs font-mono uppercase tracking-[0.18em] astra-text-gold">
              CapCut Timeline Blueprint
            </span>
          </div>
          <RichMarkdown content={activeSpec.capcutBlueprint} />
        </div>
      </div>
    </div>
  );
}
