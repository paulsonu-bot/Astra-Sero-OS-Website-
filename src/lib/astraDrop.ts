import { ASTRA_ASSETS } from './constants';
import type { AstraDropPayload } from './types';

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 4) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}…`;
  }
  return lines;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders a luxury Velvet Obsidian + Metallic Gold shareable PNG card via HTML5 Canvas
 * featuring the attached Astra Sero logo and subtle watermark.
 */
export async function renderAstraDropCanvas(
  canvas: HTMLCanvasElement,
  payload: AstraDropPayload,
  format: 'story' | 'square' = 'story',
): Promise<string> {
  const width = 1080;
  const height = format === 'story' ? 1350 : 1080;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // 1. Deep Velvet Obsidian base
  ctx.fillStyle = '#06070A';
  ctx.fillRect(0, 0, width, height);

  // 2. Ambient Amber-Gold + Cool Platinum radial auras
  const auraGold = ctx.createRadialGradient(200, 180, 20, 200, 180, 620);
  auraGold.addColorStop(0, 'rgba(232, 184, 75, 0.22)');
  auraGold.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = auraGold;
  ctx.fillRect(0, 0, width, height);

  const auraPlat = ctx.createRadialGradient(width - 140, height - 180, 30, width - 140, height - 180, 620);
  auraPlat.addColorStop(0, 'rgba(186, 202, 228, 0.16)');
  auraPlat.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = auraPlat;
  ctx.fillRect(0, 0, width, height);

  // 3. Outer Frosted Obsidian Card
  const pad = 72;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;
  roundedRectPath(ctx, pad, pad, cardW, cardH, 44);
  ctx.fillStyle = 'rgba(20, 22, 29, 0.84)';
  ctx.fill();

  const rimGrad = ctx.createLinearGradient(pad, pad, pad + cardW, pad + cardH);
  rimGrad.addColorStop(0, 'rgba(240, 200, 102, 0.55)');
  rimGrad.addColorStop(0.5, 'rgba(226, 232, 240, 0.20)');
  rimGrad.addColorStop(1, 'rgba(198, 146, 43, 0.50)');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 4. Load attached Astra Sero Logo for Top Emblem + Subtle Corner Watermark
  const logoImg = await loadImage(ASTRA_ASSETS.logo);
  if (logoImg) {
    // Subtle background watermark in lower right
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.drawImage(logoImg, width - 380, height - 410, 280, 280);
    ctx.restore();

    // Crisp top-left logo emblem
    ctx.save();
    roundedRectPath(ctx, pad + 56, pad + 56, 92, 92, 22);
    ctx.clip();
    ctx.drawImage(logoImg, pad + 56, pad + 56, 92, 92);
    ctx.restore();
    roundedRectPath(ctx, pad + 56, pad + 56, 92, 92, 22);
    ctx.strokeStyle = 'rgba(232, 184, 75, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Brand Wordmark
  ctx.fillStyle = '#F6F7FA';
  ctx.font = '600 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText('A S T R A   S E R O', pad + 174, pad + 96);

  ctx.fillStyle = '#D4AF7A';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(payload.badge || 'NEURAL INTELLIGENCE DROP', pad + 174, pad + 130);

  // Subtle gold hairline divider
  ctx.fillStyle = 'rgba(232, 184, 75, 0.28)';
  ctx.fillRect(pad + 56, pad + 186, cardW - 112, 2);

  // Title
  ctx.fillStyle = '#F5D37E';
  ctx.font = '700 48px "Space Grotesk", system-ui, sans-serif';
  const titleLines = wrapLines(ctx, payload.title || 'Astra Sero Insight', cardW - 112, 3);
  let cursorY = pad + 265;
  for (const line of titleLines) {
    ctx.fillText(line, pad + 56, cursorY);
    cursorY += 62;
  }

  // Clean stripped body text
  const cleanBody = payload.body
    .replace(/```[\s\S]*?```/g, '[Code Block]')
    .replace(/[#*_`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  ctx.fillStyle = '#E8EDF6';
  ctx.font = '400 34px "Inter", system-ui, sans-serif';
  const bodyMaxLines = format === 'story' ? 11 : 7;
  const bodyLines = wrapLines(ctx, cleanBody, cardW - 112, bodyMaxLines);
  cursorY += 28;
  for (const line of bodyLines) {
    ctx.fillText(line, pad + 56, cursorY);
    cursorY += 52;
  }

  // Bottom Footer Bar
  const footerY = pad + cardH - 74;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(pad + 56, footerY - 38, cardW - 112, 1.5);

  ctx.fillStyle = '#D4AF7A';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('POWERED BY ASTRA SERO OS', pad + 56, footerY + 6);

  ctx.fillStyle = '#9BA4B7';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  const sub = payload.subtitle || 'NEURAL INTELLIGENCE';
  const subW = ctx.measureText(sub).width;
  ctx.fillText(sub, pad + cardW - 56 - subW, footerY + 6);

  return canvas.toDataURL('image/png');
}
