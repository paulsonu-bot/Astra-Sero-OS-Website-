import { useEffect, useRef } from 'react';

interface SparkBurstOverlayProps {
  triggerKey: number;
  accentHex?: string;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
}

/**
 * Reusable 60fps HTML5 Canvas Metallic Gold & Platinum particle burst overlay
 * triggered on level clear across Astra Spark arenas.
 */
export function SparkBurstOverlay({
  triggerKey,
  accentHex = '#E8B84B',
}: SparkBurstOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerKey <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, rect.width || 360);
    const h = Math.max(240, rect.height || 360);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const palette = [accentHex, '#F7DF9C', '#E2E8F0', '#38BDF8', '#C6922B'];
    const particles: BurstParticle[] = Array.from({ length: 48 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 48 + (Math.random() - 0.5) * 0.25;
      const speed = 1.8 + Math.random() * 5.2;
      return {
        x: w / 2,
        y: h / 2,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        size: 1.8 + Math.random() * 3.4,
        alpha: 1,
        decay: 0.016 + Math.random() * 0.015,
        color: palette[i % palette.length],
      };
    });

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = false;
      for (const p of particles) {
        if (p.alpha <= 0.01) continue;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.07;
        p.alpha = Math.max(0, p.alpha - p.decay);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.shadowBlur = 10;
        ctx.shadowColor = p.color;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (alive) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerKey, accentHex]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full z-20"
    />
  );
}
