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

const MAX_PARTICLES = 150;
const MAX_BOLTS = 10;
const MIN_FRAME_MS = 24; // ~42 FPS keeps transparent WebView2 overlays silky smooth
const COMBO_TIMEOUT_MS = 3500; // Matches VS Code / Colab Power Mode thinking window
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
    if (now - this.lastBurstMs < COMBO_TIMEOUT_MS) {
      this.streak = Math.min(999, this.streak + 1);
    } else {
      this.streak = 1;
    }
    this.lastBurstMs = now;
    this.comboAlpha = 1;
    this.comboStyle = style;

    const w = window.innerWidth || 1280;
    const h = window.innerHeight || 720;
    const cx = nx * w + (Math.random() - 0.5) * 44;
    const cy = ny * h + (Math.random() - 0.5) * 14;

    // Power Mode escalation tiers: 1-9 gentle, 10-29 hot, 30-59 fireworks, 60+ MAX POWER
    const tier = this.streak >= 60 ? 3 : this.streak >= 30 ? 2 : this.streak >= 10 ? 1 : 0;
    const heightBoost = 1 + Math.min(1.15, this.streak * 0.022);
    const scale = Math.max(0.45, Math.min(2.1, intensity)) * (1 + tier * 0.18) * (isSpecial ? 1.25 : 1.0);
    const count = Math.min(28, Math.round((style === 'electric' ? 12 : 14) * scale));

    if (style === 'fire') {
      const sparkCount = Math.min(26, Math.round((isSpecial ? 18 : 13) * scale));
      for (let i = 0; i < sparkCount; i++) {
        const p = this.alloc();
        // Upward left/right fountain fan that climbs dramatically HIGHER as combo increases!
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * (1.8 + tier * 0.25);
        const speed = (280 + Math.random() * 380) * heightBoost * Math.min(1.35, Math.max(0.6, intensity));
        p.active = true;
        p.kind = 'fireSpark';
        p.x = cx + (Math.random() - 0.5) * (28 + tier * 14);
        p.y = cy;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed;
        p.size = (1.1 + Math.random() * 1.9) * Math.min(1.45, 0.9 + tier * 0.12);
        p.maxLife = (0.48 + Math.random() * 0.58) * (1 + tier * 0.12);
        p.life = p.maxLife;
        p.gravity = 260 + Math.random() * 160;
        p.drag = 0.955 + Math.random() * 0.025;
        p.sway = (Math.random() - 0.5) * (120 + tier * 40);
        p.phase = Math.random() * Math.PI * 2;
        p.color = pick(FIRE_COLORS);
        p.glow = '#f97316';
      }
      // At high combo (30+), pop a crisp secondary spark burst slightly higher up (firework feel!)
      if (tier >= 2) {
        const popX = cx + (Math.random() - 0.5) * 160;
        const popY = Math.max(60, cy - (180 + Math.random() * 180));
        for (let i = 0; i < 8; i++) {
          const p = this.alloc();
          const a = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.35;
          const sp = 140 + Math.random() * 180;
          p.active = true;
          p.kind = 'fireSpark';
          p.x = popX;
          p.y = popY;
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
          p.size = 1.4;
          p.maxLife = 0.36 + Math.random() * 0.24;
          p.life = p.maxLife;
          p.gravity = 180;
          p.drag = 0.94;
          p.sway = 0;
          p.phase = 0;
          p.color = '#fffbeb';
          p.glow = '#f59e0b';
        }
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

    // Classic Power Mode HUD: fixed corner combo counter + shrinking timer bar (never jumps wildly!)
    const idleMs = performance.now() - this.lastBurstMs;
    if (this.streak >= 3 && idleMs < COMBO_TIMEOUT_MS) {
      const remaining = Math.max(0, 1 - idleMs / COMBO_TIMEOUT_MS);
      this.comboAlpha = Math.min(1, remaining * 3);
      alive = true;

      const panelW = 156;
      const panelH = 54;
      const px = Math.max(24, w - panelW - 28);
      const py = Math.max(24, h - panelH - 58);
      expand(px, py, 20);
      expand(px + panelW, py + panelH, 20);

      const accent =
        this.comboStyle === 'electric'
          ? '#38bdf8'
          : this.comboStyle === 'neon'
          ? '#f472b6'
          : this.comboStyle === 'plasma'
          ? '#34d399'
          : this.streak >= 60
          ? '#ef4444'
          : this.streak >= 30
          ? '#fb923c'
          : '#fbbf24';

      ctx.save();
      ctx.globalAlpha = this.comboAlpha * 0.9;
      ctx.fillStyle = 'rgba(14, 15, 20, 0.72)';
      ctx.fillRect(px, py, panelW, panelH);

      // Power label
      const powerLabel =
        this.streak >= 60
          ? 'MAX POWER!'
          : this.streak >= 30
          ? 'MANY POWER'
          : this.streak >= 10
          ? 'SOME POWER'
          : 'COMBO';
      ctx.font = '700 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#a1a1aa';
      ctx.fillText(powerLabel, px + 12, py + 17);

      // Big combo number
      const icon =
        this.comboStyle === 'electric'
          ? '⚡'
          : this.comboStyle === 'neon'
          ? '✨'
          : this.comboStyle === 'plasma'
          ? '◈'
          : '🔥';
      ctx.font = '900 22px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = accent;
      ctx.fillText(`${icon} x${this.streak}`, px + 12, py + 41);

      // Shrinking combo decay bar
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(px, py + panelH - 4, panelW, 4);
      ctx.fillStyle = accent;
      ctx.fillRect(px, py + panelH - 4, panelW * remaining, 4);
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
