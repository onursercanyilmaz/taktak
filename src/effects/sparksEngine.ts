import { EffectStyle } from '../types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: string;
  glow: string;
  kind: 'ember' | 'spark' | 'ring';
}

interface Bolt {
  life: number;
  maxLife: number;
  color: string;
  points: Array<{ x: number; y: number }>;
}

const MAX_PARTICLES = 320;
const FIRE_COLORS = ['#fff7d6', '#fde047', '#fbbf24', '#fb923c', '#f97316', '#ef4444'];
const ELECTRIC_COLORS = ['#f0f9ff', '#bae6fd', '#38bdf8', '#60a5fa', '#818cf8'];
const NEON_COLORS = ['#f472b6', '#c084fc', '#38bdf8', '#34d399', '#facc15', '#fb7185'];
const PLASMA_COLORS = ['#ecfdf5', '#6ee7b7', '#34d399', '#10b981', '#2dd4bf'];

function pick<T>(arr: readonly T[]): T {
  return arr[(Math.random() * arr.length) | 0];
}

export class SparksEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[];
  private bolts: Bolt[] = [];
  private rafId: number | null = null;
  private lastTs = 0;
  private streak = 0;
  private lastBurstMs = 0;
  private comboAlpha = 0;
  private comboX = 0.5;
  private comboY = 0.5;
  private comboStyle: EffectStyle = 'fire';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;
    this.particles = Array.from({ length: MAX_PARTICLES }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      life: 0,
      maxLife: 0.5,
      gravity: 300,
      color: '#fbbf24',
      glow: '#f97316',
      kind: 'ember',
    }));
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private alloc(): Particle | null {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!this.particles[i].active) return this.particles[i];
    }
    // Recycle oldest active slot
    return this.particles[(Math.random() * MAX_PARTICLES) | 0];
  }

  burst(
    nx: number,
    ny: number,
    style: EffectStyle = 'fire',
    intensity = 1.0,
    isSpecial = false
  ): void {
    const now = performance.now();
    if (now - this.lastBurstMs < 1400) {
      this.streak = Math.min(999, this.streak + 1);
    } else {
      this.streak = 1;
    }
    this.lastBurstMs = now;
    this.comboAlpha = 1;
    this.comboStyle = style;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    // Slight natural jitter so repeated bursts feel alive like Colab Power Mode
    const cx = nx * w + (Math.random() - 0.5) * 28;
    const cy = ny * h + (Math.random() - 0.5) * 18;
    this.comboX = cx;
    this.comboY = cy;

    const streakBoost = 1 + Math.min(0.85, this.streak * 0.025);
    const scale = Math.max(0.4, Math.min(2.2, intensity)) * streakBoost * (isSpecial ? 1.35 : 1.0);
    const count = Math.round((style === 'electric' ? 14 : 18) * scale);

    if (style === 'fire') {
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        if (!p) continue;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
        const speed = (110 + Math.random() * 290) * scale;
        p.active = true;
        p.kind = 'ember';
        p.x = cx + (Math.random() - 0.5) * 10;
        p.y = cy + (Math.random() - 0.5) * 6;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = (2.2 + Math.random() * 3.8) * Math.min(1.5, scale * 0.85);
        p.maxLife = 0.42 + Math.random() * 0.48;
        p.life = p.maxLife;
        p.gravity = 520 + Math.random() * 180;
        p.color = pick(FIRE_COLORS);
        p.glow = '#f97316';
      }
      // Subtle warm core flash ring
      const ring = this.alloc();
      if (ring) {
        ring.active = true;
        ring.kind = 'ring';
        ring.x = cx;
        ring.y = cy;
        ring.vx = 0;
        ring.vy = 0;
        ring.size = 10 * scale;
        ring.maxLife = 0.22;
        ring.life = 0.22;
        ring.gravity = 0;
        ring.color = '#fbbf24';
        ring.glow = '#f97316';
      }
    } else if (style === 'electric') {
      const boltCount = isSpecial ? 4 : 2 + (this.streak >= 10 ? 1 : 0);
      for (let b = 0; b < boltCount; b++) {
        const angle = Math.random() * Math.PI * 2;
        const len = (55 + Math.random() * 95) * scale;
        const segs = 5 + ((Math.random() * 3) | 0);
        const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
        for (let s = 1; s <= segs; s++) {
          const frac = s / segs;
          const jitter = s < segs ? (Math.random() - 0.5) * 32 * scale : 0;
          pts.push({
            x: cx + Math.cos(angle) * len * frac - Math.sin(angle) * jitter,
            y: cy + Math.sin(angle) * len * frac + Math.cos(angle) * jitter,
          });
        }
        this.bolts.push({
          life: 0.16 + Math.random() * 0.09,
          maxLife: 0.25,
          color: pick(ELECTRIC_COLORS),
          points: pts,
        });
      }
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        if (!p) continue;
        const angle = Math.random() * Math.PI * 2;
        const speed = (140 + Math.random() * 320) * scale;
        p.active = true;
        p.kind = 'spark';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 1.6 + Math.random() * 2.2;
        p.maxLife = 0.22 + Math.random() * 0.22;
        p.life = p.maxLife;
        p.gravity = 120;
        p.color = pick(ELECTRIC_COLORS);
        p.glow = '#38bdf8';
      }
    } else if (style === 'neon') {
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        if (!p) continue;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
        const speed = (120 + Math.random() * 280) * scale;
        p.active = true;
        p.kind = 'ember';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 2.6 + Math.random() * 3.4;
        p.maxLife = 0.5 + Math.random() * 0.45;
        p.life = p.maxLife;
        p.gravity = 420;
        p.color = pick(NEON_COLORS);
        p.glow = p.color;
      }
    } else {
      // plasma
      const ring = this.alloc();
      if (ring) {
        ring.active = true;
        ring.kind = 'ring';
        ring.x = cx;
        ring.y = cy;
        ring.vx = 0;
        ring.vy = 0;
        ring.size = 14 * scale;
        ring.maxLife = 0.34;
        ring.life = 0.34;
        ring.gravity = 0;
        ring.color = '#34d399';
        ring.glow = '#10b981';
      }
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        if (!p) continue;
        const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.25;
        const speed = (100 + Math.random() * 220) * scale;
        p.active = true;
        p.kind = 'spark';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 2.0 + Math.random() * 2.6;
        p.maxLife = 0.36 + Math.random() * 0.3;
        p.life = p.maxLife;
        p.gravity = 60;
        p.color = pick(PLASMA_COLORS);
        p.glow = '#10b981';
      }
    }

    if (this.rafId === null) {
      this.lastTs = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  private loop = (ts: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
    this.lastTs = ts;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    let alive = false;

    // Draw lightning bolts
    if (this.bolts.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.bolts.splice(i, 1);
          continue;
        }
        alive = true;
        const alpha = Math.max(0, b.life / b.maxLife);
        ctx.strokeStyle = b.color;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.4 * alpha + 0.6;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        b.points.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      alive = true;
      const t = p.life / p.maxLife;

      if (p.kind === 'ring') {
        const radius = p.size + (1 - t) * 42;
        ctx.globalAlpha = t * 0.75;
        ctx.strokeStyle = p.color;
        ctx.shadowColor = p.glow;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.2 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }

      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;

      ctx.globalAlpha = Math.max(0, t);
      ctx.shadowColor = p.glow;
      ctx.shadowBlur = p.kind === 'ember' ? 10 : 8;
      ctx.fillStyle = p.color;

      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * t + 0.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.7, p.size * t), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Subtle floating combo badge when streak >= 5
    const idleMs = performance.now() - this.lastBurstMs;
    if (this.streak >= 5 && idleMs < 1300) {
      this.comboAlpha = Math.max(0, 1 - idleMs / 1300);
      alive = true;
      ctx.save();
      ctx.globalAlpha = this.comboAlpha * 0.92;
      ctx.font = '800 18px system-ui, -apple-system, sans-serif';
      const badge =
        this.comboStyle === 'electric'
          ? `⚡ x${this.streak}`
          : this.comboStyle === 'neon'
          ? `✨ x${this.streak}`
          : this.comboStyle === 'plasma'
          ? `◈ x${this.streak}`
          : `🔥 x${this.streak}`;
      ctx.fillStyle =
        this.comboStyle === 'electric'
          ? '#7dd3fc'
          : this.comboStyle === 'neon'
          ? '#f472b6'
          : this.comboStyle === 'plasma'
          ? '#6ee7b7'
          : '#fbbf24';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 12;
      ctx.fillText(badge, this.comboX + 18, Math.max(28, this.comboY - 22 - (1 - this.comboAlpha) * 14));
      ctx.restore();
    }

    if (alive) {
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = null;
      ctx.clearRect(0, 0, w, h);
    }
  };
}
