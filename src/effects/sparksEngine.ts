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
  drag: number;
  sway: number;
  phase: number;
  color: string;
  glow: string;
  kind: 'ember' | 'spark' | 'fireSpark' | 'ring';
}

interface Bolt {
  life: number;
  maxLife: number;
  color: string;
  points: Array<{ x: number; y: number }>;
}

const MAX_PARTICLES = 120;
const MAX_BOLTS = 8;
const MIN_FRAME_MS = 25; // ~40 FPS keeps multi-monitor transparent WebView2 overlays silky smooth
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
  private cursorIdx = 0;
  private bolts: Bolt[] = [];
  private rafId: number | null = null;
  private lastTs = 0;
  private streak = 0;
  private lastBurstMs = 0;
  private comboAlpha = 0;
  private comboX = 0.5;
  private comboY = 0.5;
  private comboStyle: EffectStyle = 'fire';
  private dirty = { x: 0, y: 0, w: 0, h: 0, has: false };

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: true });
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
      drag: 0.985,
      sway: 0,
      phase: 0,
      color: '#fbbf24',
      glow: '#f97316',
      kind: 'ember',
    }));
    this.resize();
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    // Cap DPR at 1 for ultra-light full-screen click-through overlay performance.
    const dpr = 1;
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

  getActiveCount(): number {
    let n = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.particles[i].active) n++;
    }
    return n + this.bolts.length;
  }

  getStreak(): number {
    return this.streak;
  }

  /** O(1) ring-buffer allocator (zero GC, never scans array). */
  private alloc(): Particle {
    const p = this.particles[this.cursorIdx];
    this.cursorIdx = (this.cursorIdx + 1) % MAX_PARTICLES;
    return p;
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
    const cx = nx * w + (Math.random() - 0.5) * 28;
    const cy = ny * h + (Math.random() - 0.5) * 18;
    this.comboX = cx;
    this.comboY = cy;

    const streakBoost = 1 + Math.min(0.75, this.streak * 0.02);
    const scale = Math.max(0.4, Math.min(2.0, intensity)) * streakBoost * (isSpecial ? 1.28 : 1.0);
    const count = Math.min(34, Math.round((style === 'electric' ? 12 : 16) * scale));

    if (style === 'fire') {
      const sparkCount = Math.min(20, Math.round((isSpecial ? 16 : 12) * scale));
      for (let i = 0; i < sparkCount; i++) {
        const p = this.alloc();
        // Wide explosive scatter: 70% wide fan / upward, 30% full 360 fly-off embers
        const fullScatter = i % 3 === 0;
        const angle = fullScatter
          ? Math.random() * Math.PI * 2
          : -Math.PI / 2 + (Math.random() - 0.5) * 2.75;
        const speed = (fullScatter
          ? 240 + Math.random() * 380
          : 210 + Math.random() * 440) * scale;
        p.active = true;
        p.kind = 'fireSpark';
        p.x = cx + (Math.random() - 0.5) * 22;
        p.y = cy + (Math.random() - 0.5) * 14;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = (1.1 + Math.random() * 1.8) * Math.min(1.35, scale * 0.92);
        p.maxLife = 0.36 + Math.random() * 0.56;
        p.life = p.maxLife;
        p.gravity = fullScatter ? 380 + Math.random() * 200 : 210 + Math.random() * 200;
        p.drag = 0.935 + Math.random() * 0.035;
        p.sway = (Math.random() - 0.5) * 140;
        p.phase = Math.random() * Math.PI * 2;
        p.color = pick(FIRE_COLORS);
        p.glow = '#f97316';
      }
      // Subtle micro-flash core (no bulky ring)
      const core = this.alloc();
      core.active = true;
      core.kind = 'ring';
      core.x = cx;
      core.y = cy;
      core.vx = 0;
      core.vy = 0;
      core.size = 3 * scale;
      core.maxLife = 0.11;
      core.life = 0.11;
      core.gravity = 0;
      core.drag = 1;
      core.sway = 0;
      core.phase = 0;
      core.color = '#fef08a';
      core.glow = '#f97316';
    } else if (style === 'electric') {
      const boltCount = isSpecial ? 3 : 2;
      for (let b = 0; b < boltCount; b++) {
        if (this.bolts.length >= MAX_BOLTS) {
          this.bolts.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const len = (55 + Math.random() * 90) * scale;
        const segs = 5 + ((Math.random() * 3) | 0);
        const pts: Array<{ x: number; y: number }> = [{ x: cx, y: cy }];
        for (let s = 1; s <= segs; s++) {
          const frac = s / segs;
          const jitter = s < segs ? (Math.random() - 0.5) * 30 * scale : 0;
          pts.push({
            x: cx + Math.cos(angle) * len * frac - Math.sin(angle) * jitter,
            y: cy + Math.sin(angle) * len * frac + Math.cos(angle) * jitter,
          });
        }
        this.bolts.push({
          life: 0.16 + Math.random() * 0.08,
          maxLife: 0.24,
          color: pick(ELECTRIC_COLORS),
          points: pts,
        });
      }
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        const angle = Math.random() * Math.PI * 2;
        const speed = (140 + Math.random() * 300) * scale;
        p.active = true;
        p.kind = 'spark';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 1.6 + Math.random() * 2.2;
        p.maxLife = 0.22 + Math.random() * 0.2;
        p.life = p.maxLife;
        p.gravity = 120;
        p.color = pick(ELECTRIC_COLORS);
        p.glow = '#38bdf8';
      }
    } else if (style === 'neon') {
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.5;
        const speed = (120 + Math.random() * 270) * scale;
        p.active = true;
        p.kind = 'ember';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 2.6 + Math.random() * 3.2;
        p.maxLife = 0.46 + Math.random() * 0.4;
        p.life = p.maxLife;
        p.gravity = 420;
        p.color = pick(NEON_COLORS);
        p.glow = p.color;
      }
    } else {
      const ring = this.alloc();
      ring.active = true;
      ring.kind = 'ring';
      ring.x = cx;
      ring.y = cy;
      ring.vx = 0;
      ring.vy = 0;
      ring.size = 14 * scale;
      ring.maxLife = 0.32;
      ring.life = 0.32;
      ring.gravity = 0;
      ring.color = '#34d399';
      ring.glow = '#10b981';
      for (let i = 0; i < count; i++) {
        const p = this.alloc();
        const angle = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.25;
        const speed = (100 + Math.random() * 210) * scale;
        p.active = true;
        p.kind = 'spark';
        p.x = cx;
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = 2.0 + Math.random() * 2.6;
        p.maxLife = 0.34 + Math.random() * 0.28;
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
    const elapsedMs = ts - this.lastTs;
    if (elapsedMs < MIN_FRAME_MS) {
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
    this.lastTs = ts;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const ctx = this.ctx;
    if (this.dirty.has) {
      ctx.clearRect(this.dirty.x, this.dirty.y, this.dirty.w, this.dirty.h);
    } else {
      ctx.clearRect(0, 0, w, h);
    }

    let minX = w, minY = h, maxX = 0, maxY = 0;
    const expand = (x: number, y: number, pad: number) => {
      if (x - pad < minX) minX = x - pad;
      if (y - pad < minY) minY = y - pad;
      if (x + pad > maxX) maxX = x + pad;
      if (y + pad > maxY) maxY = y + pad;
    };

    let alive = false;

    // Fast source-over lightning bolts (avoids expensive DWM 'lighter' compositing on transparent WebView2)
    if (this.bolts.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.life -= dt;
        if (b.life <= 0) {
          this.bolts.splice(i, 1);
          continue;
        }
        alive = true;
        const alpha = Math.max(0, b.life / b.maxLife);
        ctx.beginPath();
        for (let k = 0; k < b.points.length; k++) {
          const pt = b.points[k];
          expand(pt.x, pt.y, 12);
          if (k === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.globalAlpha = alpha * 0.35;
        ctx.lineWidth = 5 * alpha + 1;
        ctx.stroke();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = alpha * 0.95;
        ctx.lineWidth = 2.0 * alpha + 0.5;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Fast source-over particles with dirty-rect tracking
    ctx.save();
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
        expand(p.x, p.y, radius + 6);
        ctx.globalAlpha = t * 0.65;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2 * t;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }

      p.vy += p.gravity * dt;
      if (p.kind === 'fireSpark') {
        const age = p.maxLife - p.life;
        p.vx += Math.sin(p.phase + age * 16) * p.sway * dt;
        const dragStep = Math.pow(p.drag, dt * 60);
        p.vx *= dragStep;
        p.vy *= dragStep;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const tailColor = t > 0.7 ? '#f59e0b' : t > 0.38 ? '#ea580c' : '#9a3412';
        const tipColor = t > 0.72 ? '#fffbeb' : t > 0.45 ? '#fde047' : '#fb923c';
        const trail = 0.044 + 0.024 * t;
        const tx = p.x - p.vx * trail;
        const ty = p.y - p.vy * trail;

        expand(p.x, p.y, 12);
        expand(tx, ty, 12);

        ctx.lineCap = 'round';
        ctx.globalAlpha = t * 0.45;
        ctx.strokeStyle = tailColor;
        ctx.lineWidth = p.size * 2.2 * Math.max(0.5, t);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        ctx.globalAlpha = Math.min(1, t * 1.15);
        ctx.strokeStyle = tipColor;
        ctx.lineWidth = Math.max(0.9, p.size * (0.45 + 0.55 * t));
        ctx.beginPath();
        ctx.moveTo(tx + (p.x - tx) * 0.4, ty + (p.y - ty) * 0.4);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
        expand(p.x, p.y, 16);

        if (p.kind === 'spark') {
          ctx.globalAlpha = Math.max(0, t);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * t + 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
          ctx.stroke();
        } else {
          const r = Math.max(0.7, p.size * t);
          ctx.globalAlpha = t * 0.30;
          ctx.fillStyle = p.glow;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 2.0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = t;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // Subtle floating combo badge when streak >= 5
    const idleMs = performance.now() - this.lastBurstMs;
    if (this.streak >= 5 && idleMs < 1300) {
      this.comboAlpha = Math.max(0, 1 - idleMs / 1300);
      alive = true;
      const bx = this.comboX + 18;
      const by = Math.max(28, this.comboY - 22 - (1 - this.comboAlpha) * 14);
      expand(bx, by, 68);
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
      ctx.fillText(badge, bx, by);
      ctx.restore();
    }

    if (alive) {
      if (maxX > minX && maxY > minY) {
        const dx = Math.max(0, Math.floor(minX));
        const dy = Math.max(0, Math.floor(minY));
        this.dirty = {
          x: dx,
          y: dy,
          w: Math.min(w - dx, Math.ceil(maxX - dx) + 2),
          h: Math.min(h - dy, Math.ceil(maxY - dy) + 2),
          has: true,
        };
      } else {
        this.dirty.has = false;
      }
      this.rafId = requestAnimationFrame(this.loop);
    } else {
      this.rafId = null;
      this.dirty.has = false;
      ctx.clearRect(0, 0, w, h);
    }
  };
}
