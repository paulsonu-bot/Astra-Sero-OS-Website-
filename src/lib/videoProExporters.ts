export interface ReelSceneKeyframe {
  index: number;
  title: string;
  subtitle: string;
  visualCue: string;
  visualPrompt?: string;
  imageDataUrl?: string;
  accentHex: string;
  durationSec: number;
  cameraMove: 'zoom-in' | 'pan-left' | 'pan-right' | 'zoom-out';
}

export interface VaultAssetRef {
  id: string;
  name: string;
  category: string;
  downloadUrl: string;
  extension?: string;
}

export interface CinemaCharacter {
  id: string;
  name: string;
  role: string;
  immutableTraits: string;
  wardrobe: string;
  voiceTone: string;
  colorSignature: string;
}

export interface CinemaShot {
  shotNumber: number;
  act: number;
  timecodeStart: string;
  timecodeEnd: string;
  durationSec: number;
  cameraFraming: string;
  characterIds: string[];
  visualPrompt: string;
  narrationCue: string;
  audioBed: string;
}

export interface CinemaStoryBible {
  projectTitle: string;
  logline: string;
  durationMinutes: number;
  visualStyleGuide: string;
  characterBible: CinemaCharacter[];
  shots: CinemaShot[];
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatTimecode(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * 1. Alight Motion XML (project.xml)
 */
export function buildAlightMotionProjectXml(
  title: string,
  scenes: ReelSceneKeyframe[],
  fps = 30,
  vaultAssets: VaultAssetRef[] = [],
): string {
  const safeTitle = escapeXml(title.trim() || 'Astra Motion Reel');
  const totalSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);
  const totalMs = Math.round(totalSec * 1000);

  const mediaNodes = vaultAssets
    .map(
      (asset, idx) =>
        `    <asset id="vault_${idx + 1}" name="${escapeXml(asset.name)}" category="${escapeXml(asset.category)}" src="${escapeXml(asset.downloadUrl)}" />`,
    )
    .join('\n');

  let cursorMs = 0;
  const shapes = scenes
    .map((scene, idx) => {
      const durMs = Math.round(Math.max(2, scene.durationSec) * 1000);
      const start = cursorMs;
      const end = cursorMs + durMs;
      cursorMs = end;
      const attachedAsset = vaultAssets[idx % Math.max(1, vaultAssets.length)];
      const assetComment = attachedAsset
        ? `\n      <!-- Astra Vault Asset (${escapeXml(attachedAsset.category)}): ${escapeXml(attachedAsset.name)} | ${escapeXml(attachedAsset.downloadUrl)} -->`
        : '';
      return `    <text id="${idx + 101}" label="${escapeXml(scene.title)}" startTime="${start}" endTime="${end}" fillType="color" mediaFillMode="fill">${assetComment}
      <transform>
        <location value="540.0,960.0,0.0" />
        <scale value="1.0,1.0" />
      </transform>
      <content>${escapeXml(scene.subtitle)}</content>
      <property name="color" type="color" value="${escapeXml(scene.accentHex || '#E8B84B')}" />
    </text>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<scene title="${safeTitle}" width="1080" height="1920" exportWidth="1080" exportHeight="1920" precompose="dynamicResolution" bgcolor="#06070A" totalTime="${totalMs}" fps="${fps}" modifiedTime="${Date.now()}" amver="4040">
  <media>
${mediaNodes}
  </media>
  <layers>
${shapes}
  </layers>
</scene>`;
}

/**
 * 2. CapCut Desktop Project (draft_content.json)
 */
export function buildCapCutDraftJson(
  title: string,
  scenes: ReelSceneKeyframe[],
  fps = 30,
  vaultAssets: VaultAssetRef[] = [],
): string {
  let cursorUs = 0;
  const textMaterials: Array<Record<string, unknown>> = [];
  const textSegments: Array<Record<string, unknown>> = [];

  scenes.forEach((scene, idx) => {
    const durUs = Math.round(Math.max(2, scene.durationSec) * 1_000_000);
    const matId = `astra-text-mat-${idx + 1}`;
    const matched = vaultAssets[idx % Math.max(1, vaultAssets.length)];
    textMaterials.push({
      id: matId,
      type: 'text',
      content: JSON.stringify({
        text: `${scene.title}\n${scene.subtitle}`,
        styles: [{ fill: { content: { color: [0.91, 0.72, 0.29] } }, size: 11 }],
      }),
      font_path: '',
      text_color: scene.accentHex || '#E8B84B',
    });
    textSegments.push({
      id: `astra-seg-${idx + 1}`,
      material_id: matId,
      target_timerange: { start: cursorUs, duration: durUs },
      source_timerange: { start: 0, duration: durUs },
      extra_material_refs: [],
      caption_cue: scene.visualCue,
      ...(matched
        ? {
            astra_vault_asset: {
              name: matched.name,
              category: matched.category,
              downloadUrl: matched.downloadUrl,
            },
          }
        : {}),
    });
    cursorUs += durUs;
  });

  const draft = {
    id: `astra-capcut-${Date.now().toString(36)}`,
    name: title.trim() || 'Astra Motion Reel',
    fps,
    duration: cursorUs,
    canvas_config: { width: 1080, height: 1920, ratio: '9:16' },
    platform: { app_source: 'astra_sero_os_v3', os: 'desktop' },
    materials: {
      videos: vaultAssets
        .filter((a) => !a.category.toLowerCase().includes('sfx'))
        .map((a) => ({ id: a.id, name: a.name, category: a.category, downloadUrl: a.downloadUrl })),
      audios: vaultAssets
        .filter((a) => a.category.toLowerCase().includes('sfx') || a.category.toLowerCase().includes('audio'))
        .map((a) => ({ id: a.id, name: a.name, downloadUrl: a.downloadUrl })),
      texts: textMaterials,
    },
    tracks: [
      {
        id: 'astra-track-text-1',
        type: 'text',
        segments: textSegments,
      },
    ],
  };

  return JSON.stringify(draft, null, 2);
}

/**
 * 3. Adobe After Effects ExtendScript (astra_script.jsx)
 */
export function buildAfterEffectsJsx(
  title: string,
  scenes: ReelSceneKeyframe[],
  fps = 30,
  vaultAssets: VaultAssetRef[] = [],
): string {
  const safeTitle = JSON.stringify(title.trim() || 'Astra Motion Reel');
  const totalSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);
  const scenePayload = JSON.stringify(
    scenes.map((s) => ({
      title: s.title,
      subtitle: s.subtitle,
      durationSec: Math.max(2, s.durationSec),
      cameraMove: s.cameraMove,
    })),
    null,
    2,
  );
  const vaultPayload = JSON.stringify(vaultAssets, null, 2);

  return `// Astra Sero OS v3.0 — Adobe After Effects ExtendScript Generator
(function () {
  app.beginUndoGroup("Astra Sero Motion Comp");
  var compName = ${safeTitle};
  var width = 1080;
  var height = 1920;
  var fps = ${fps};
  var totalDuration = ${totalSec};
  var comp = app.project.items.addComp(compName, width, height, 1.0, totalDuration, fps);

  // Velvet Obsidian Backdrop
  var bg = comp.layers.addSolid([0.024, 0.027, 0.039], "Velvet_Obsidian_BG", width, height, 1.0, totalDuration);

  // Matched Astra Vault Assets Reference (place downloaded Drive assets in project footage bin)
  var astraVaultAssets = ${vaultPayload};
  var scenes = ${scenePayload};
  var cursor = 0;

  for (var i = 0; i < scenes.length; i++) {
    var sc = scenes[i];
    var titleLayer = comp.layers.addText(sc.title + "\\r" + sc.subtitle);
    titleLayer.inPoint = cursor;
    titleLayer.outPoint = cursor + sc.durationSec;
    if (astraVaultAssets.length > 0) {
      var refAsset = astraVaultAssets[i % astraVaultAssets.length];
      titleLayer.comment = "Astra Vault (" + refAsset.category + "): " + refAsset.name;
    }
    var textProp = titleLayer.property("Source Text");
    var textDoc = textProp.value;
    textDoc.fontSize = 62;
    textDoc.fillColor = [0.91, 0.72, 0.29];
    textDoc.justification = ParagraphJustification.CENTER_JUSTIFY;
    textProp.setValue(textDoc);

    var pos = titleLayer.property("Transform").property("Position");
    pos.setValue([width / 2, height / 2]);

    var scale = titleLayer.property("Transform").property("Scale");
    scale.setValueAtTime(cursor, [96, 96]);
    scale.setValueAtTime(cursor + sc.durationSec, [106, 106]);

    cursor += sc.durationSec;
  }

  comp.openInViewer();
  app.endUndoGroup();
})();
`;
}

/**
 * 4. Adobe Premiere Pro / Final Cut FCPXML (.xml)
 */
export function buildPremiereFcpxml(
  title: string,
  scenes: ReelSceneKeyframe[],
  fps = 30,
): string {
  const safeTitle = escapeXml(title.trim() || 'Astra Motion Reel');
  const totalSec = scenes.reduce((acc, s) => acc + Math.max(2, s.durationSec), 0);
  let cursorSec = 0;

  const clips = scenes
    .map((sc, idx) => {
      const dur = Math.max(2, Math.round(sc.durationSec));
      const offset = cursorSec;
      cursorSec += dur;
      return `            <title ref="r2" name="${escapeXml(sc.title)}" offset="${offset}s" duration="${dur}s" start="0s">
              <text>
                <text-style ref="ts${idx + 1}">${escapeXml(sc.subtitle)}</text-style>
              </text>
              <text-style-def id="ts${idx + 1}">
                <text-style font="Helvetica Neue" fontSize="64" fontColor="0.91 0.72 0.29 1" alignment="center" />
              </text-style-def>
              <note>${escapeXml(sc.visualCue)}</note>
            </title>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE fcpxml>
<fcpxml version="1.9">
  <resources>
    <format id="r1" name="FFVideoFormat1080p${fps}" frameDuration="1/${fps}s" width="1080" height="1920" />
    <effect id="r2" name="Basic Title" uid=".../Titles.localized/Bumper:Opener.localized/Basic Title.localized/Basic Title.moti" />
  </resources>
  <library>
    <event name="Astra Sero OS Export">
      <project name="${safeTitle}">
        <sequence format="r1" duration="${Math.round(totalSec)}s" tcStart="0s" tcFormat="NDF">
          <spine>
${clips}
          </spine>
        </sequence>
      </project>
    </event>
  </library>
</fcpxml>`;
}

/**
 * 5. Deterministic 150–240 Shot List Builder for 20–30 Min Astra Cinema Story-Bible
 * Guarantees zero character drift by embedding locked character trait IDs into every shot.
 */
export function buildCinemaShotList(params: {
  topic: string;
  durationMinutes: number;
  visualStyleGuide: string;
  characters: CinemaCharacter[];
  actBeats?: string[];
}): CinemaShot[] {
  const clampedMin = Math.max(20, Math.min(30, Math.round(params.durationMinutes || 24)));
  // 8 shots per minute => 20 min = 160 shots, 24 min = 192 shots, 30 min = 240 shots (strictly within 150–240)
  const shotCount = Math.max(150, Math.min(240, clampedMin * 8));
  const avgSec = (clampedMin * 60) / shotCount;
  const framings = [
    'Wide Establishing Tracking Shot',
    'Medium Two-Shot · Shallow DOF',
    'Close-Up Macro Detail · Anamorphic Flare',
    'Low-Angle Hero Dolly Push',
    'Over-The-Shoulder Evidence Reveal',
    'Aerial Crane Sweep · Golden Hour',
  ];
  const audioBeds = [
    'Sub-bass Obsidian Drone + Subtle Clock Tick',
    'Minimal Piano Ostinato + Crisp Narration',
    'Warm Cello Swell + Ambient Foley',
    'Tense Percussion Pulse + Clean Voiceover',
  ];
  const defaultBeats = [
    'Act I — Cold Open & Core Mystery',
    'Act II — Escalation & Deep Investigation',
    'Act III — Turning Point & Breakthrough Evidence',
    'Act IV — Climax, Resolution & Lasting Synthesis',
  ];
  const beats = params.actBeats && params.actBeats.length >= 4 ? params.actBeats : defaultBeats;
  const chars =
    params.characters.length > 0
      ? params.characters
      : [
          {
            id: 'CHAR_01',
            name: 'Narrator Lead',
            role: 'Protagonist',
            immutableTraits: 'Calm composed expression, silver-rimmed glasses, warm studio rim lighting',
            wardrobe: 'Tailored charcoal blazer over matte obsidian turtleneck',
            voiceTone: 'Measured documentary baritone',
            colorSignature: '#E8B84B',
          },
        ];

  const shots: CinemaShot[] = [];
  for (let i = 0; i < shotCount; i++) {
    const startSec = i * avgSec;
    const endSec = (i + 1) * avgSec;
    const actIndex = Math.min(3, Math.floor((i / shotCount) * 4));
    const primaryChar = chars[i % chars.length];
    const framing = framings[i % framings.length];
    const audio = audioBeds[i % audioBeds.length];
    const beatTitle = beats[actIndex] || defaultBeats[actIndex];

    shots.push({
      shotNumber: i + 1,
      act: actIndex + 1,
      timecodeStart: formatTimecode(startSec),
      timecodeEnd: formatTimecode(endSec),
      durationSec: Number(avgSec.toFixed(1)),
      cameraFraming: framing,
      characterIds: [primaryChar.id],
      visualPrompt: `[LOCKED ${primaryChar.id}: ${primaryChar.name} — ${primaryChar.immutableTraits}; Wardrobe: ${primaryChar.wardrobe}] ${framing} advancing "${params.topic}" during ${beatTitle}. Style: ${params.visualStyleGuide}`,
      narrationCue: `Shot ${i + 1} (${beatTitle}): Deliver concise visual evidence beat connecting ${primaryChar.name} to the narrative arc.`,
      audioBed: audio,
    });
  }
  return shots;
}

/**
 * 6. Free Google Colab GPU Python / FFmpeg Cinema Render Script (.py)
 */
export function buildColabCinemaRenderScript(bible: CinemaStoryBible): string {
  const safeTitle = bible.projectTitle.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'Astra_Cinema_Feature';
  const slug = safeTitle.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  return `#!/usr/bin/env python3
"""
Astra Sero OS v3.0 — Free Google Colab T4 GPU + FFmpeg Cinema Renderer
Project: ${safeTitle} (${bible.durationMinutes} min · ${bible.shots.length} locked shots)
Zero-drift character consistency driven by character_bible.json.

USAGE IN GOOGLE COLAB (Free Tier T4 GPU):
  1. Upload \`character_bible.json\` & \`shot_list.json\` to your Colab runtime.
  2. Run: !pip install -q diffusers transformers accelerate torch pillow
  3. Run: !python3 ${slug}_colab_render.py
"""
import json
import os
import subprocess
from pathlib import Path

PROJECT_SLUG = "${slug}"
OUTPUT_DIR = Path("astra_cinema_frames")
FINAL_MP4 = Path(f"{PROJECT_SLUG}_final.mp4")

def load_manifest():
    with open("character_bible.json", "r", encoding="utf-8") as f:
        bible = json.load(f)
    return bible

def render_storyboard_frames(bible):
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    shots = bible.get("shots", [])
    print(f"[Astra Cinema] Loaded {len(shots)} shots across {bible.get('durationMinutes', 24)} minutes.")

    try:
        import torch
        from diffusers import AutoPipelineForText2Image
        device = "cuda" if torch.cuda.is_available() else "cpu"
        pipe = AutoPipelineForText2Image.from_pretrained(
            "stabilityai/sdxl-turbo",
            torch_dtype=torch.float16 if device == "cuda" else torch.float32,
            variant="fp16" if device == "cuda" else None,
        ).to(device)
        use_gpu_diffusion = True
        print(f"[Astra Cinema] Diffusers SDXL-Turbo active on {device}.")
    except Exception as exc:
        use_gpu_diffusion = False
        print(f"[Astra Cinema] Diffusers unavailable ({exc}); generating titled storyboard slates via Pillow.")
        from PIL import Image, ImageDraw

    concat_lines = []
    for shot in shots:
        num = int(shot["shotNumber"])
        dur = float(shot.get("durationSec", 7.5))
        frame_path = OUTPUT_DIR / f"shot_{num:04d}.png"
        if not frame_path.exists():
            if use_gpu_diffusion:
                generator = torch.Generator(device=device).manual_seed(42000 + num)
                img = pipe(
                    prompt=shot["visualPrompt"][:300],
                    num_inference_steps=4,
                    guidance_scale=0.0,
                    width=1280,
                    height=720,
                    generator=generator,
                ).images[0]
                img.save(frame_path)
            else:
                img = Image.new("RGB", (1280, 720), color=(6, 7, 10))
                draw = ImageDraw.Draw(img)
                draw.rectangle([(32, 32), (1248, 688)], outline=(232, 184, 75), width=3)
                draw.text((64, 80), f"SHOT #{num:03d} | {shot['timecodeStart']} - {shot['timecodeEnd']}", fill=(232, 184, 75))
                draw.text((64, 140), shot["cameraFraming"], fill=(244, 245, 248))
                draw.text((64, 210), shot["visualPrompt"][:110], fill=(200, 204, 216))
                img.save(frame_path)
        concat_lines.append(f"file '{frame_path.resolve()}'")
        concat_lines.append(f"duration {dur}")

    concat_file = OUTPUT_DIR / "concat.txt"
    concat_file.write_text("\\n".join(concat_lines) + "\\n", encoding="utf-8")
    return concat_file

def assemble_ffmpeg(concat_file):
    cmd = [
        "ffmpeg", "-y",
        "-f", "concat", "-safe", "0", "-i", str(concat_file),
        "-vf", "fps=24,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20",
        str(FINAL_MP4),
    ]
    print("[Astra Cinema] Assembling final MP4:", " ".join(cmd))
    subprocess.run(cmd, check=True)
    print(f"[Astra Cinema] Render complete -> {FINAL_MP4}")

if __name__ == "__main__":
    manifest = load_manifest()
    concat_path = render_storyboard_frames(manifest)
    assemble_ffmpeg(concat_path)
`;
}
