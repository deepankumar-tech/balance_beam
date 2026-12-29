'use strict';

/**
 * Game States
 */
const GameState = Object.freeze({
  LOADING: 'LOADING',
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  INSTRUCTIONS: 'INSTRUCTIONS',
  SETTINGS: 'SETTINGS',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  GAME_OVER: 'GAME_OVER',
  LEVEL_COMPLETE: 'LEVEL_COMPLETE',
  CHAMPIONSHIP: 'CHAMPIONSHIP',
});

/**
 * Web Audio API Sound & Ambient Music System
 */
class SoundManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.bgmOsc = null;
    this.muted = false;
    this.volume = 0.7;
    this.bgmEnabled = false;
    this.lastBeep = 0;
    this.lastRotate = 0;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
    return this.muted;
  }

  toggleBGM() {
    this._ensureCtx();
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled && this.ctx) {
      if (!this.bgmOsc) {
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = 0.035;
        this.bgmOsc = this.ctx.createOscillator();
        this.bgmOsc.type = 'sine';
        this.bgmOsc.frequency.value = 110;
        this.bgmOsc.connect(this.bgmGain);
        this.bgmGain.connect(this.masterGain);
        this.bgmOsc.start();
      } else {
        this.bgmGain.gain.value = 0.035;
      }
    } else if (this.bgmGain) {
      this.bgmGain.gain.value = 0;
    }
    return this.bgmEnabled;
  }

  playTone(freq, duration = 0.1, type = 'sine', volume = 0.08) {
    this._ensureCtx();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playPickup() { this.playTone(520, 0.06, 'sine', 0.06); }
  playCollision() { this.playTone(190, 0.09, 'triangle', 0.08); }
  playFallSpawn() { this.playTone(380, 0.12, 'sine', 0.04); }

  playRotateTick(now) {
    if (now - this.lastRotate < 0.18) return;
    this.lastRotate = now;
    this.playTone(140, 0.04, 'sine', 0.025);
  }

  playWarning(now) {
    if (now - this.lastBeep < 0.45) return;
    this.lastBeep = now;
    this.playTone(540, 0.09, 'triangle', 0.07);
  }

  playReward() {
    this.playTone(660, 0.12, 'sine', 0.06);
    setTimeout(() => this.playTone(880, 0.16, 'sine', 0.06), 90);
  }

  playFail() {
    this.playTone(180, 0.35, 'sawtooth', 0.1);
  }
}

/**
 * Foundation for 6 Playable Levels
 */
const LEVELS = [
  { id: 1, name: 'Balance Basics', diff: '★☆☆☆☆☆', beamWidth: 420, maxTilt: 0.36, gravity: 500, friction: 0.992, wind: 0, holdDuration: 5.0, timeLimit: 0, safeRatio: 0.45, critRatio: 0.82 },
  { id: 2, name: 'Weight Control', diff: '★★☆☆☆☆', beamWidth: 360, maxTilt: 0.33, gravity: 550, friction: 0.993, wind: 16, holdDuration: 6.0, timeLimit: 180, safeRatio: 0.38, critRatio: 0.76 },
  { id: 3, name: 'Moving Blockers', diff: '★★★☆☆☆', beamWidth: 340, maxTilt: 0.36, gravity: 590, friction: 0.994, wind: -20, holdDuration: 7.0, timeLimit: 165, safeRatio: 0.36, critRatio: 0.74 },
  { id: 4, name: 'Falling Weights', diff: '★★★★☆☆', beamWidth: 320, maxTilt: 0.38, gravity: 630, friction: 0.995, wind: 32, holdDuration: 8.0, timeLimit: 150, safeRatio: 0.34, critRatio: 0.72 },
  { id: 5, name: 'Pendulum Lab', diff: '★★★★★☆', beamWidth: 300, maxTilt: 0.40, gravity: 670, friction: 0.997, wind: -34, holdDuration: 9.0, timeLimit: 135, safeRatio: 0.32, critRatio: 0.70 },
  { id: 6, name: 'Master of Balance', diff: '★★★★★★', beamWidth: 270, maxTilt: 0.42, gravity: 710, friction: 0.9975, wind: 42, holdDuration: 10.0, timeLimit: 120, safeRatio: 0.30, critRatio: 0.68 },
];

/**
 * Interactive Weight Object Definitions
 */
const WEIGHT_TYPES = Object.freeze({
  brass: { mass: 1.0, radius: 15, shape: 'sphere', colorTop: '#fef08a', colorMid: '#f59e0b', colorBot: '#92400e', label: '1kg' },
  steel: { mass: 2.0, radius: 18, shape: 'block', colorTop: '#e2e8f0', colorMid: '#94a3b8', colorBot: '#334155', label: '2kg' },
  cobalt: { mass: 3.0, radius: 20, shape: 'hex', colorTop: '#7dd3fc', colorMid: '#0284c7', colorBot: '#0c4a6e', label: '3kg' },
  iron: { mass: 5.0, radius: 23, shape: 'sphere', colorTop: '#cbd5e1', colorMid: '#475569', colorBot: '#0f172a', label: '5kg' },
});

/**
 * Handles Keyboard & Mouse/Pointer Input
 */
class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouseActive = false;
    this.mouseNormalizedX = 0; // -1 (left) to +1 (right)
    this.onPauseToggle = null;
    this.onPointerDown = null;
    this.onPointerMove = null;
    this.onPointerUp = null;

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (this.onPauseToggle) this.onPauseToggle();
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (this.onPointerDown) this.onPointerDown(e.clientX - rect.left, e.clientY - rect.top);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const centerX = rect.width / 2;
      this.mouseNormalizedX = Math.max(-1, Math.min(1, (e.clientX - centerX) / (rect.width / 2)));
      this.mouseActive = true;
      if (this.onPointerMove) this.onPointerMove(x, y);
    });

    window.addEventListener('pointerup', () => {
      if (this.onPointerUp) this.onPointerUp();
    });

    window.addEventListener('pointercancel', () => {
      if (this.onPointerUp) this.onPointerUp();
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.mouseActive = false;
    });
  }

  getTiltInput() {
    let dir = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) dir -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) dir += 1;
    if (dir !== 0) {
      this.mouseActive = false;
      return dir;
    }
    return this.mouseActive ? this.mouseNormalizedX : 0;
  }
}

/**
 * Responsive High-DPI Canvas Renderer & 2D Physics Laboratory Environment
 */
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dustParticles = [];

    this.resize();
    this._initParticles(48);
    window.addEventListener('resize', () => this.resize());
  }

  _initParticles(count) {
    this.dustParticles = Array.from({ length: count }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.8 + Math.random() * 2.0,
      vx: (Math.random() - 0.5) * 0.012,
      vy: -0.004 - Math.random() * 0.01,
      alpha: 0.15 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  clear(time = 0) {
    const { ctx, width, height } = this;

    // Deep laboratory wall gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.55, '#101829');
    bgGrad.addColorStop(1, '#080b12');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle blueprint / measurement grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
    ctx.lineWidth = 1;
    const step = 48;
    ctx.beginPath();
    for (let x = (width / 2) % step; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = (height / 2) % step; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    this._drawLabDecor(time);
    this._drawOverheadLighting(time);
    this._drawDustParticles(time);
  }

  _drawWindStreaks(wind, time) {
    if (!wind) return;
    const { ctx, width, height } = this;
    const dir = wind > 0 ? 1 : -1;
    const speed = Math.abs(wind) * 4.5;
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 8; i++) {
      const y = height * (0.2 + (i * 0.08));
      const x = ((time * speed * dir + i * 190) % width + width) % width;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dir * 36, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawLabDecor(time) {
    const { ctx, width, height } = this;
    const benchY = height * 0.58 + 56;

    // Distant laboratory shelf on left
    ctx.save();
    ctx.fillStyle = 'rgba(30, 41, 59, 0.45)';
    ctx.fillRect(width * 0.06, benchY - 170, 130, 8);
    // Flasks / beakers silhouettes
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.roundRect(width * 0.08, benchY - 206, 22, 36, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(129, 140, 248, 0.16)';
    ctx.beginPath();
    ctx.moveTo(width * 0.125, benchY - 202);
    ctx.lineTo(width * 0.11, benchY - 170);
    ctx.lineTo(width * 0.15, benchY - 170);
    ctx.closePath();
    ctx.fill();

    // Wall pressure/balance gauge on right
    const gx = width * 0.88;
    const gy = benchY - 150;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 28, 0, Math.PI * 2);
    ctx.stroke();
    const needleAngle = -Math.PI * 0.5 + Math.sin(time * 0.8) * 0.35;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(needleAngle) * 20, gy + Math.sin(needleAngle) * 20);
    ctx.stroke();
    ctx.restore();
  }

  _drawOverheadLighting(time) {
    const { ctx, width, height } = this;
    const pulse = 0.92 + Math.sin(time * 1.4) * 0.08;
    const cx = width / 2;

    // Central volumetric light cone
    const cone = ctx.createRadialGradient(cx, -40, 20, cx, height * 0.45, Math.max(width, height) * 0.65);
    cone.addColorStop(0, `rgba(56, 189, 248, ${0.14 * pulse})`);
    cone.addColorStop(0.45, `rgba(56, 189, 248, ${0.045 * pulse})`);
    cone.addColorStop(1, 'rgba(9, 13, 22, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, width, height);

    // Subtle lamp fixture at top center
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(cx - 54, 0, 108, 10, [0, 0, 8, 8]);
    ctx.fill();
    ctx.fillStyle = `rgba(125, 211, 252, ${0.75 * pulse})`;
    ctx.fillRect(cx - 38, 8, 76, 3);
  }

  _drawDustParticles(time) {
    const { ctx, width, height } = this;
    ctx.save();
    for (const p of this.dustParticles) {
      p.x = (p.x + p.vx + 1) % 1;
      p.y = (p.y + p.vy + 1) % 1;
      const flicker = 0.65 + 0.35 * Math.sin(time * 2.1 + p.phase);
      ctx.fillStyle = `rgba(186, 230, 253, ${p.alpha * flicker})`;
      ctx.beginPath();
      ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawGroundPlatform(cx, cy) {
    const { ctx, width, height } = this;
    const benchY = cy + 54;

    // Workbench surface
    const platGrad = ctx.createLinearGradient(0, benchY, 0, height);
    platGrad.addColorStop(0, '#1e293b');
    platGrad.addColorStop(0.15, '#0f172a');
    platGrad.addColorStop(1, '#060911');
    ctx.fillStyle = platGrad;
    ctx.fillRect(0, benchY, width, height - benchY);

    // Metallic top trim
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, benchY, width, 4);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.fillRect(0, benchY, width, 1);

    // Measurement ruler ticks along platform
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = cx % 24; x < width; x += 24) {
      const isMajor = Math.abs(x - cx) % 120 < 1;
      ctx.moveTo(x, benchY + 4);
      ctx.lineTo(x, benchY + (isMajor ? 14 : 9));
    }
    ctx.stroke();

    // Soft ambient occlusion shadow under fulcrum
    const shadow = ctx.createRadialGradient(cx, benchY + 2, 8, cx, benchY + 2, 110);
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(cx - 120, benchY - 10, 240, 28);
  }

  _drawMetallicPivot(cx, cy) {
    const { ctx } = this;
    ctx.save();

    // Brushed steel A-frame pedestal
    const metalGrad = ctx.createLinearGradient(cx - 28, cy, cx + 28, cy + 54);
    metalGrad.addColorStop(0, '#64748b');
    metalGrad.addColorStop(0.5, '#94a3b8');
    metalGrad.addColorStop(1, '#334155');

    ctx.fillStyle = metalGrad;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 2);
    ctx.lineTo(cx + 10, cy + 2);
    ctx.lineTo(cx + 28, cy + 54);
    ctx.lineTo(cx - 28, cy + 54);
    ctx.closePath();
    ctx.fill();

    // Base plate
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(cx - 36, cy + 48, 72, 8, 3);
    ctx.fill();

    // Central brass/steel axle bolt
    const boltGrad = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 9);
    boltGrad.addColorStop(0, '#fef08a');
    boltGrad.addColorStop(0.5, '#d97706');
    boltGrad.addColorStop(1, '#78350f');
    ctx.fillStyle = boltGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawWoodenBeam(cx, cy, beamWidth, beamAngle, vibration = 0) {
    const { ctx } = this;
    const halfW = beamWidth / 2;

    ctx.save();
    ctx.translate(cx + vibration, cy + vibration * 0.5);
    ctx.rotate(beamAngle);

    // Beam drop shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect(-halfW + 2, -4, beamWidth, 16, 6);
    ctx.fill();

    // Rich layered wood-grain body
    const woodGrad = ctx.createLinearGradient(0, -8, 0, 8);
    woodGrad.addColorStop(0, '#d97706');
    woodGrad.addColorStop(0.35, '#b45309');
    woodGrad.addColorStop(0.8, '#78350f');
    woodGrad.addColorStop(1, '#451a03');

    ctx.fillStyle = woodGrad;
    ctx.beginPath();
    ctx.roundRect(-halfW, -8, beamWidth, 16, 5);
    ctx.fill();

    // Subtle wood grain lines
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-halfW + 14, -3);
    ctx.lineTo(halfW - 14, -3);
    ctx.moveTo(-halfW + 24, 3);
    ctx.lineTo(halfW - 24, 3);
    ctx.stroke();

    // Brass end-caps
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.roundRect(-halfW, -8, 10, 16, [5, 0, 0, 5]);
    ctx.roundRect(halfW - 10, -8, 10, 16, [0, 5, 5, 0]);
    ctx.fill();

    // Center balance notch
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-2, -8, 4, 4);

    ctx.restore();
  }

  _drawWeightObjects(cx, cy, state) {
    const { ctx } = this;
    const benchY = cy + 54;

    // 1) Render all interactive weight objects (on beam or falling/dragging)
    for (const w of state.weights) {
      const t = w.type;
      let wx = w.x;
      let wy = w.y;

      if (w.onBeam) {
        const cos = Math.cos(state.beamAngle);
        const sin = Math.sin(state.beamAngle);
        const localY = -8 - t.radius;
        wx = cx + w.beamX * cos - localY * sin;
        wy = cy + w.beamX * sin + localY * cos;
      }

      ctx.save();
      ctx.translate(wx, wy);
      if (w.onBeam) ctx.rotate(state.beamAngle);

      // Landing squash & stretch
      const sx = 1 + w.squash * 0.22;
      const sy = 1 - w.squash * 0.22;
      ctx.scale(sx, sy);

      // Selection / Dragging Glow
      if (w.isSelected || w.isDragging) {
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 18;
      }

      const grad = ctx.createRadialGradient(-t.radius * 0.3, -t.radius * 0.3, 2, 0, 0, t.radius);
      grad.addColorStop(0, t.colorTop);
      grad.addColorStop(0.55, t.colorMid);
      grad.addColorStop(1, t.colorBot);
      ctx.fillStyle = grad;

      if (t.shape === 'sphere') {
        ctx.beginPath();
        ctx.arc(0, 0, t.radius, 0, Math.PI * 2);
        ctx.fill();
      } else if (t.shape === 'block') {
        ctx.beginPath();
        ctx.roundRect(-t.radius, -t.radius, t.radius * 2, t.radius * 2, 5);
        ctx.fill();
      } else if (t.shape === 'hex') {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (Math.PI / 3) * i - Math.PI / 6;
          const px = Math.cos(ang) * t.radius;
          const py = Math.sin(ang) * t.radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.label, 0, 1);
      ctx.restore();
    }

    // 2) Render impact particles
    ctx.save();
    for (const p of state.impactParticles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 3) Decorative calibration weights on the lab bench
    const drawBenchWeight = (x, w, h, colorTop, colorBot, label) => {
      ctx.save();
      const grad = ctx.createLinearGradient(x, benchY - h, x + w, benchY);
      grad.addColorStop(0, colorTop);
      grad.addColorStop(1, colorBot);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, benchY - h, w, h, [4, 4, 0, 0]);
      ctx.fill();
      ctx.fillRect(x + w * 0.35, benchY - h - 5, w * 0.3, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x + w / 2, benchY - h / 2 + 3);
      ctx.restore();
    };

    drawBenchWeight(cx - 290, 26, 30, '#fbbf24', '#92400e', '1kg');
    drawBenchWeight(cx - 256, 34, 38, '#94a3b8', '#334155', '2kg');
    drawBenchWeight(cx + 240, 40, 44, '#64748b', '#1e293b', '5kg');
  }

  drawScene(state, time = 0) {
    this.clear(time);
    if (!state.level) return;

    const { width, height } = this;
    const shake = state.screenShake || 0;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
    const camSwayX = -state.beamAngle * 14;
    const cx = width / 2 + sx + camSwayX;
    const cy = height * 0.58 + sy;

    this._drawWindStreaks(state.level.wind, time);

    this._drawGroundPlatform(cx, cy);
    this._drawMetallicPivot(cx, cy);
    this._drawWoodenBeam(cx, cy, state.level.beamWidth, state.beamAngle, state.vibrationOffset || 0);
    this._drawPlacementIndicator(cx, cy, state);
    this._drawRotatingPlatforms(cx, cy, state);
    this._drawObstacles(cx, cy, state, time);
    this._drawPendulums(cx, cy, state, time);
    this._drawWeightObjects(cx, cy, state);
    this._drawWarningLights(state, time);
  }

  _drawRotatingPlatforms(cx, cy, state) {
    if (!state.rotatingPlatforms || state.rotatingPlatforms.length === 0) return;
    const { ctx } = this;

    for (const rp of state.rotatingPlatforms) {
      const rx = cx + rp.x;
      const ry = cy + rp.y;

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(rp.angle);

      // Outer glowing rotation ring
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, rp.w / 2 + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating platform bar
      const grad = ctx.createLinearGradient(-rp.w / 2, 0, rp.w / 2, 0);
      grad.addColorStop(0, '#0284c7');
      grad.addColorStop(0.5, '#38bdf8');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-rp.w / 2, -rp.h / 2, rp.w, rp.h, 5);
      ctx.fill();

      // Center axle hub
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawPendulums(cx, cy, state, time) {
    if (!state.pendulums || state.pendulums.length === 0) return;
    const { ctx } = this;

    for (const p of state.pendulums) {
      const px = cx + p.pivotX;
      const py = cy + p.pivotY;
      const bx = px + Math.sin(p.angle) * p.length;
      const by = py + Math.cos(p.angle) * p.length;
      const pulse = 0.5 + 0.5 * Math.sin(time * 7 + p.phase);

      ctx.save();
      // Subtle chain shadow
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(px + 3, py + 3);
      ctx.lineTo(bx + 3, by + 3);
      ctx.stroke();

      // Segmented metallic chain
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ceiling mount
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fill();

      // Warning indicator ring around bob
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.35 + 0.45 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, p.radius + 5, 0, Math.PI * 2);
      ctx.stroke();

      // Heavy metallic pendulum bob
      const grad = ctx.createRadialGradient(bx - 5, by - 5, 2, bx, by, p.radius);
      grad.addColorStop(0, '#fca5a5');
      grad.addColorStop(0.5, '#e11d48');
      grad.addColorStop(1, '#4c0519');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  _drawObstacles(cx, cy, state, time) {
    if (!state.obstacles || state.obstacles.length === 0) return;
    const { ctx } = this;

    for (const obs of state.obstacles) {
      const ox = cx + obs.x;
      const oy = cy + obs.y;
      const pulse = 0.5 + 0.5 * Math.sin(time * 8 + obs.phase);

      ctx.save();
      ctx.translate(ox, oy);

      // Warning indicator ring
      ctx.strokeStyle = `rgba(244, 63, 94, ${0.35 + 0.45 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-obs.w / 2 - 4, -obs.h / 2 - 4, obs.w + 8, obs.h + 8, 8);
      ctx.stroke();

      // Metallic hazard blocker body
      const grad = ctx.createLinearGradient(-obs.w / 2, -obs.h / 2, obs.w / 2, obs.h / 2);
      grad.addColorStop(0, '#f43f5e');
      grad.addColorStop(0.5, '#be123c');
      grad.addColorStop(1, '#4c0519');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(-obs.w / 2, -obs.h / 2, obs.w, obs.h, 6);
      ctx.fill();

      // Hazard stripe accent
      ctx.fillStyle = 'rgba(254, 240, 138, 0.75)';
      ctx.fillRect(-obs.w / 2 + 4, -2, obs.w - 8, 4);

      ctx.restore();
    }
  }

  _drawWarningLights(state, time) {
    if (state.balanceStatus !== 'CRITICAL' && state.balanceStatus !== 'WARNING') return;
    const { ctx, width, height } = this;
    const pulse = 0.5 + 0.5 * Math.sin(time * (state.balanceStatus === 'CRITICAL' ? 14 : 6));
    const color = state.balanceStatus === 'CRITICAL'
      ? `rgba(244, 63, 94, ${0.18 * pulse})`
      : `rgba(245, 158, 11, ${0.1 * pulse})`;

    ctx.save();
    const grad = ctx.createRadialGradient(width / 2, height / 2, width * 0.25, width / 2, height / 2, width * 0.75);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, color);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _drawPlacementIndicator(cx, cy, state) {
    const p = state.placementPreview;
    if (!p || !p.active) return;

    const { ctx } = this;
    const color = p.valid ? 'rgba(56, 189, 248, 0.85)' : 'rgba(244, 63, 94, 0.85)';
    const fill = p.valid ? 'rgba(56, 189, 248, 0.18)' : 'rgba(244, 63, 94, 0.18)';

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.beamAngle);

    // Dashed drop guide line
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(p.snapX, p.localY);
    ctx.lineTo(p.snapX, -8 - p.radius);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost placement ring on beam
    ctx.fillStyle = fill;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.snapX, -8 - p.radius, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Manages the 6 Playable Levels & LocalStorage Progression
 */
class LevelManager {
  constructor(gridEl, onSelect) {
    this.levels = LEVELS;
    this.currentIndex = 0;
    this.gridEl = gridEl;
    this.onSelect = onSelect;
    this.storageKey = 'balance_beam_progress_v1';
    this.progress = this._loadProgress();
    this._renderGrid();
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlocked: Math.max(1, Math.min(this.levels.length, parsed.unlocked || 1)),
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
          bestScores: parsed.bestScores || {},
          stars: parsed.stars || {},
        };
      }
    } catch (_) {
      // Ignore storage errors
    }
    return { unlocked: 1, completed: [], bestScores: {}, stars: {} };
  }

  _saveProgress() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.progress));
    } catch (_) {
      // Ignore storage errors
    }
  }

  markCompleted(levelId, score = 0, stars = 1) {
    if (!this.progress.completed.includes(levelId)) {
      this.progress.completed.push(levelId);
    }
    const prevBest = this.progress.bestScores[levelId] || 0;
    if (score > prevBest) this.progress.bestScores[levelId] = Math.floor(score);
    const prevStars = this.progress.stars[levelId] || 0;
    if (stars > prevStars) this.progress.stars[levelId] = stars;

    if (levelId >= this.progress.unlocked && levelId < this.levels.length) {
      this.progress.unlocked = levelId + 1;
    }
    this._saveProgress();
    this._renderGrid();
  }

  _renderGrid() {
    this.gridEl.innerHTML = '';
    this.levels.forEach((lvl, idx) => {
      const isUnlocked = lvl.id <= this.progress.unlocked;
      const isCompleted = this.progress.completed.includes(lvl.id);
      const stars = this.progress.stars[lvl.id] || 0;
      const best = this.progress.bestScores[lvl.id] || 0;

      const card = document.createElement('button');
      card.className = 'level-card';
      if (!isUnlocked) card.classList.add('locked');
      if (isCompleted) card.classList.add('completed');
      card.disabled = !isUnlocked;

      const timeText = lvl.timeLimit > 0 ? '3m' : 'No Limit';
      const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      const statusHtml = isCompleted
        ? `<span class="lvl-badge">${starStr} • ${best}</span>`
        : isUnlocked
          ? `<span class="lvl-meta">Hold ${lvl.holdDuration}s • ${timeText}</span>`
          : '<span class="lvl-meta">🔒 LOCKED</span>';

      card.innerHTML = `<span class="lvl-num">${lvl.id}</span><span class="lvl-name">${lvl.name}</span>${statusHtml}`;
      if (isUnlocked) {
        card.addEventListener('click', () => this.onSelect(idx));
      }
      this.gridEl.appendChild(card);
    });
  }

  getLevel(index) {
    this.currentIndex = Math.max(0, Math.min(this.levels.length - 1, index));
    return this.levels[this.currentIndex];
  }
}

/**
 * Realistic Delta-Time Balance Beam Physics Engine
 */
class PhysicsEngine {
  constructor() {
    this.beamMass = 4.0;       // kg
    this.ballMass = 1.5;       // kg
    this.pixelsPerMeter = 100; // 100px = 1m
    this.maxSubStep = 1 / 120; // Fixed max sub-step for stability
  }

  step(sim, tiltInput, dt, cx, cy) {
    const clampedDt = Math.min(dt, 0.05);
    const steps = Math.max(1, Math.ceil(clampedDt / this.maxSubStep));
    const subDt = clampedDt / steps;

    for (let i = 0; i < steps; i++) {
      this._integrate(sim, tiltInput, subDt, cx, cy);
    }

    // Decay landing squash and update impact particles
    for (const w of sim.weights) {
      w.squash *= Math.pow(0.001, clampedDt);
      if (w.squash < 0.01) w.squash = 0;
    }
    for (let i = sim.impactParticles.length - 1; i >= 0; i--) {
      const p = sim.impactParticles[i];
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.vy += 420 * clampedDt;
      p.life -= clampedDt * 2.4;
      if (p.life <= 0) sim.impactParticles.splice(i, 1);
    }
  }

  _spawnImpact(sim, x, y, color) {
    for (let i = 0; i < 8; i++) {
      const ang = -Math.PI + Math.random() * Math.PI;
      const spd = 45 + Math.random() * 110;
      sim.impactParticles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        r: 1.5 + Math.random() * 2.2,
        color,
        life: 1,
      });
    }
  }

  _integrate(sim, tiltInput, dt, cx, cy) {
    const { level } = sim;
    const g = level.gravity / this.pixelsPerMeter; // m/s^2
    const beamLengthM = level.beamWidth / this.pixelsPerMeter;
    const halfW = level.beamWidth / 2;

    // 1) Sum torque & moment of inertia from all weights on the beam
    let totalInertia = (1 / 12) * this.beamMass * beamLengthM * beamLengthM;
    let totalBallTorque = 0;

    for (const w of sim.weights) {
      if (!w.onBeam || w.isDragging) continue;
      const r = w.beamX / this.pixelsPerMeter;
      totalInertia += w.type.mass * r * r;
      totalBallTorque += w.type.mass * g * r * Math.cos(sim.beamAngle);
    }

    totalInertia = Math.max(0.05, totalInertia);
    const playerTorque = tiltInput * 9.5;
    const restoringTorque = -Math.sin(sim.beamAngle) * 3.2;
    const angularDamping = -sim.angularVel * 2.6;

    const netTorque = totalBallTorque + playerTorque + restoringTorque + angularDamping;
    sim.netTorque = netTorque;
    sim.angularVel += (netTorque / totalInertia) * dt;
    sim.beamAngle += sim.angularVel * dt;

    if (sim.beamAngle > level.maxTilt) {
      sim.beamAngle = level.maxTilt;
      if (sim.angularVel > 0) sim.angularVel = 0;
    } else if (sim.beamAngle < -level.maxTilt) {
      sim.beamAngle = -level.maxTilt;
      if (sim.angularVel < 0) sim.angularVel = 0;
    }

    // 2) Update each weight (on-beam rolling vs free-fall & beam collision)
    const cos = Math.cos(sim.beamAngle);
    const sin = Math.sin(sim.beamAngle);
    const benchY = cy + 54;

    for (const w of sim.weights) {
      if (w.isDragging) continue;

      if (w.onBeam) {
        const linearAccelPx = Math.sin(sim.beamAngle) * level.gravity + level.wind;
        w.beamVel += linearAccelPx * dt;
        w.beamVel *= Math.pow(level.friction, dt * 60);
        w.beamX += w.beamVel * dt;

        const limit = halfW - w.type.radius;
        if (w.beamX > limit) {
          w.beamX = limit;
          w.beamVel *= -0.35;
        } else if (w.beamX < -limit) {
          w.beamX = -limit;
          w.beamVel *= -0.35;
        }
      } else {
        w.vy += level.gravity * dt;
        w.x += w.vx * dt;
        w.y += w.vy * dt;

        // Transform world position into beam-local coordinates
        const dx = w.x - cx;
        const dy = w.y - cy;
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;

        if (
          w.vy > 0 &&
          Math.abs(localX) <= halfW &&
          localY >= -8 - w.type.radius &&
          localY <= 12
        ) {
          w.onBeam = true;
          w.beamX = Math.max(-halfW + w.type.radius, Math.min(halfW - w.type.radius, localX));
          w.beamVel = w.vx * cos + w.vy * sin;
          w.squash = Math.min(1, w.vy / 450);
          sim.screenShake = Math.min(8, (sim.screenShake || 0) + (w.type.mass * w.vy) / 350);
          this._spawnImpact(sim, w.x, w.y + w.type.radius, w.type.colorTop);
        } else if (w.y + w.type.radius >= benchY) {
          w.y = benchY - w.type.radius;
          if (Math.abs(w.vy) > 60) {
            w.squash = Math.min(1, Math.abs(w.vy) / 500);
            this._spawnImpact(sim, w.x, benchY, w.type.colorTop);
          }
          w.vy *= -0.4;
          w.vx *= 0.85;
        }
      }
    }

    // 3) Weight-to-weight collisions on the beam
    const onBeamWeights = sim.weights.filter((w) => w.onBeam && !w.isDragging);
    for (let i = 0; i < onBeamWeights.length; i++) {
      for (let j = i + 1; j < onBeamWeights.length; j++) {
        const a = onBeamWeights[i];
        const b = onBeamWeights[j];
        const minDist = a.type.radius + b.type.radius;
        const diff = b.beamX - a.beamX;
        if (Math.abs(diff) < minDist) {
          const overlap = (minDist - Math.abs(diff)) / 2;
          const dir = diff >= 0 ? 1 : -1;
          a.beamX -= dir * overlap;
          b.beamX += dir * overlap;
          const avgVel = (a.beamVel + b.beamVel) * 0.5;
          a.beamVel = avgVel - dir * 20;
          b.beamVel = avgVel + dir * 20;
        }
      }
    }
  }
}

/**
 * Main Game Controller & requestAnimationFrame Loop
 */
class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.input = new InputManager(this.canvas);
    this.physics = new PhysicsEngine();
    this.sound = new SoundManager();

    this.ui = {
      loading: document.getElementById('loading-screen'),
      loadingBar: document.getElementById('loading-bar'),
      loadingPercent: document.getElementById('loading-percent'),
      menu: document.getElementById('menu-screen'),
      levelSelect: document.getElementById('level-select-screen'),
      instructions: document.getElementById('instructions-screen'),
      settings: document.getElementById('settings-screen'),
      exitConfirm: document.getElementById('exit-confirm-screen'),
      pause: document.getElementById('pause-screen'),
      gameOver: document.getElementById('gameover-screen'),
      gameOverReason: document.getElementById('gameover-reason'),
      gameOverScore: document.getElementById('gameover-score'),
      complete: document.getElementById('complete-screen'),
      completeScore: document.getElementById('complete-score'),
      championship: document.getElementById('championship-screen'),
      champScore: document.getElementById('champ-score'),
      tutorialBanner: document.getElementById('tutorial-banner'),
      hud: document.getElementById('hud'),
      hudLevel: document.getElementById('hud-level'),
      hudLevelName: document.getElementById('hud-level-name'),
      hudDifficulty: document.getElementById('hud-difficulty'),
      levelTransition: document.getElementById('level-transition'),
      transitionTitle: document.getElementById('transition-title'),
      transitionSub: document.getElementById('transition-sub'),
      hudTimer: document.getElementById('hud-timer'),
      hudHold: document.getElementById('hud-hold'),
      holdFill: document.getElementById('hold-fill'),
      hudAngle: document.getElementById('hud-angle'),
      hudBalancePct: document.getElementById('hud-balance-pct'),
      hudWeights: document.getElementById('hud-weights'),
      hudScore: document.getElementById('hud-score'),
      balanceStatus: document.getElementById('balance-status'),
      balanceFill: document.getElementById('balance-fill'),
      balanceNeedle: document.getElementById('balance-needle'),
    };

    this.levelManager = new LevelManager(
      document.getElementById('level-grid'),
      (idx) => this.startLevel(idx)
    );

    this.state = GameState.LOADING;
    this.lastTime = 0;
    this.elapsed = 0;

    // Active level physics state
    this.sim = {
      level: LEVELS[0],
      beamAngle: 0,
      angularVel: 0,
      weights: [],
      impactParticles: [],
      placementPreview: { active: false, valid: false, snapX: 0, localY: 0, radius: 15 },
    };
    this.draggedWeight = null;
    this.dragTarget = { x: 0, y: 0 };

    this._bindUI();
    this._startLoadingSequence();
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindUI() {
    document.getElementById('btn-play').addEventListener('click', () => this.startLevel(0));
    document.getElementById('btn-levels').addEventListener('click', () => this.setState(GameState.LEVEL_SELECT));
    document.getElementById('btn-instructions').addEventListener('click', () => this.setState(GameState.INSTRUCTIONS));
    document.getElementById('btn-settings').addEventListener('click', () => this.setState(GameState.SETTINGS));
    document.getElementById('btn-exit').addEventListener('click', () => this.ui.exitConfirm.classList.add('active'));
    document.getElementById('btn-back-menu').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-back-instructions').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-back-settings').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-exit-cancel').addEventListener('click', () => this.ui.exitConfirm.classList.remove('active'));
    document.getElementById('btn-exit-confirm').addEventListener('click', () => {
      this.ui.exitConfirm.classList.remove('active');
      window.close();
    });

    const btnSettingsBgm = document.getElementById('btn-settings-bgm');
    const btnSettingsMute = document.getElementById('btn-settings-mute');
    btnSettingsBgm.addEventListener('click', () => {
      const on = this.sound.toggleBGM();
      btnSettingsBgm.textContent = `MUSIC: ${on ? 'ON' : 'OFF'}`;
    });
    btnSettingsMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      btnSettingsMute.textContent = `SOUND: ${muted ? 'OFF' : 'ON'}`;
    });
    document.getElementById('btn-reset-progress').addEventListener('click', () => {
      if (confirm('Reset all unlocked levels, stars, and best scores?')) {
        localStorage.removeItem(this.levelManager.storageKey);
        this.levelManager.progress = { unlocked: 1, completed: [], bestScores: {}, stars: {} };
        this.levelManager._renderGrid();
      }
    });
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.setState(GameState.PLAYING));
    document.getElementById('btn-restart').addEventListener('click', () => this.startLevel(this.levelManager.currentIndex));
    document.getElementById('btn-quit').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-retry').addEventListener('click', () => this.startLevel(this.levelManager.currentIndex));
    document.getElementById('btn-gameover-menu').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-next-level').addEventListener('click', () => {
      const next = (this.levelManager.currentIndex + 1) % LEVELS.length;
      this.startLevel(next);
    });
    document.getElementById('btn-replay').addEventListener('click', () => this.startLevel(this.levelManager.currentIndex));
    document.getElementById('btn-complete-menu').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-champ-replay').addEventListener('click', () => this.startLevel(0));
    document.getElementById('btn-champ-menu').addEventListener('click', () => this.setState(GameState.MENU));

    const btnMute = document.getElementById('btn-mute');
    const btnBgm = document.getElementById('btn-bgm');
    const volSlider = document.getElementById('volume-slider');

    btnMute.addEventListener('click', () => {
      const muted = this.sound.toggleMute();
      btnMute.textContent = muted ? '🔇' : '🔊';
      btnMute.classList.toggle('muted', muted);
    });

    btnBgm.addEventListener('click', () => {
      const on = this.sound.toggleBGM();
      btnBgm.classList.toggle('muted', !on);
    });

    volSlider.addEventListener('input', (e) => {
      this.sound.setVolume(parseFloat(e.target.value));
    });

    this.input.onPauseToggle = () => {
      if (this.state === GameState.PLAYING || this.state === GameState.PAUSED) {
        this.togglePause();
      }
    };

    // Weight spawner tray buttons
    document.querySelectorAll('.weight-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state === GameState.PLAYING) {
          this.spawnWeight(btn.dataset.type);
        }
      });
    });

    // Pointer selection, dragging & dropping
    this.input.onPointerDown = (px, py) => this._handlePointerDown(px, py);
    this.input.onPointerMove = (px, py) => this._handlePointerMove(px, py);
    this.input.onPointerUp = () => this._handlePointerUp();
  }

  _getWeightWorldPos(w) {
    if (!w.onBeam) return { x: w.x, y: w.y };
    const cx = this.renderer.width / 2;
    const cy = this.renderer.height * 0.58;
    const cos = Math.cos(this.sim.beamAngle);
    const sin = Math.sin(this.sim.beamAngle);
    const localY = -8 - w.type.radius;
    return {
      x: cx + w.beamX * cos - localY * sin,
      y: cy + w.beamX * sin + localY * cos,
    };
  }

  _handlePointerDown(px, py) {
    if (this.state !== GameState.PLAYING) return;
    for (const w of this.sim.weights) w.isSelected = false;

    for (let i = this.sim.weights.length - 1; i >= 0; i--) {
      const w = this.sim.weights[i];
      const pos = this._getWeightWorldPos(w);
      if (Math.hypot(px - pos.x, py - pos.y) <= w.type.radius + 8) {
        w.isSelected = true;
        w.isDragging = true;
        w.onBeam = false;
        w.x = pos.x;
        w.y = pos.y;
        w.vx = 0;
        w.vy = 0;
        this.draggedWeight = w;
        this.dragTarget = { x: px, y: py };
        break;
      }
    }
  }

  _handlePointerMove(px, py) {
    if (!this.draggedWeight) return;
    this.dragTarget.x = px;
    this.dragTarget.y = py;
  }

  _handlePointerUp() {
    if (!this.draggedWeight) return;
    const w = this.draggedWeight;
    const preview = this.sim.placementPreview;

    if (preview.active && preview.valid) {
      w.onBeam = true;
      w.beamX = preview.snapX;
      w.beamVel = 0;
      w.squash = 0.45;
      const cx = this.renderer.width / 2;
      const cy = this.renderer.height * 0.58;
      const cos = Math.cos(this.sim.beamAngle);
      const sin = Math.sin(this.sim.beamAngle);
      this.physics._spawnImpact(this.sim, cx + w.beamX * cos, cy + w.beamX * sin, w.type.colorTop);
      this.sound.playTone(440, 0.08, 'sine', 0.06);
      this.sim.score += 50 * (this.sim.combo || 1);
    }

    w.isDragging = false;
    this.draggedWeight = null;
    this.sim.placementPreview.active = false;
  }

  spawnWeight(typeKey, offsetX = (Math.random() - 0.5) * 140) {
    const type = WEIGHT_TYPES[typeKey] || WEIGHT_TYPES.brass;
    const cx = this.renderer.width / 2;
    this.sim.weights.push({
      type,
      x: cx + offsetX,
      y: this.renderer.height * 0.22,
      vx: 0,
      vy: 0,
      onBeam: false,
      beamX: 0,
      beamVel: 0,
      isDragging: false,
      isSelected: false,
      squash: 0,
    });
  }

  _startLoadingSequence() {
    let progress = 0;
    const timer = setInterval(() => {
      progress = Math.min(100, progress + 12);
      if (this.ui.loadingBar) this.ui.loadingBar.style.width = `${progress}%`;
      if (this.ui.loadingPercent) this.ui.loadingPercent.textContent = `${progress}%`;

      if (progress >= 100) {
        clearInterval(timer);
        setTimeout(() => this.setState(GameState.MENU), 250);
      }
    }, 80);
  }

  setState(newState) {
    this.state = newState;
    this.ui.loading.classList.toggle('active', newState === GameState.LOADING);
    this.ui.menu.classList.toggle('active', newState === GameState.MENU);
    this.ui.levelSelect.classList.toggle('active', newState === GameState.LEVEL_SELECT);
    this.ui.instructions.classList.toggle('active', newState === GameState.INSTRUCTIONS);
    this.ui.settings.classList.toggle('active', newState === GameState.SETTINGS);
    this.ui.pause.classList.toggle('active', newState === GameState.PAUSED);
    this.ui.gameOver.classList.toggle('active', newState === GameState.GAME_OVER);
    this.ui.complete.classList.toggle('active', newState === GameState.LEVEL_COMPLETE);
    this.ui.championship.classList.toggle('active', newState === GameState.CHAMPIONSHIP);
    this.ui.hud.classList.toggle('hidden', newState !== GameState.PLAYING && newState !== GameState.PAUSED);
  }

  togglePause() {
    this.setState(this.state === GameState.PLAYING ? GameState.PAUSED : GameState.PLAYING);
  }

  startLevel(index) {
    const level = this.levelManager.getLevel(index);
    this.sim = {
      level,
      beamAngle: 0,
      angularVel: 0,
      netTorque: 0,
      balanceStatus: 'SAFE',
      criticalTimer: 0,
      holdTimer: 0,
      score: 0,
      displayScore: 0,
      combo: 1,
      comboTimer: 0,
      rewardTimer: 0,
      vibrationOffset: 0,
      screenShake: 0,
      fallTimer: 0,
      fallIndex: 0,
      weights: [],
      obstacles: [],
      pendulums: [],
      rotatingPlatforms: [],
      impactParticles: [],
      placementPreview: { active: false, valid: false, snapX: 0, localY: 0, radius: 15 },
    };
    this.draggedWeight = null;
    if (level.id === 1) {
      this.spawnWeight('brass', 85);
    } else if (level.id === 2) {
      this.spawnWeight('steel', -95);
      this.spawnWeight('brass', 110);
      this.spawnWeight('cobalt', -35);
    } else if (level.id === 3) {
      this.spawnWeight('steel', -85);
      this.spawnWeight('brass', 90);
      this.sim.obstacles = [
        { pattern: 'horizontal', baseX: 0, baseY: -52, x: 0, y: -52, w: 46, h: 22, range: 120, speed: 1.8, phase: 0 },
        { pattern: 'vertical', baseX: -90, baseY: -85, x: -90, y: -85, w: 28, h: 36, range: 48, speed: 2.4, phase: 1.2 },
        { pattern: 'vertical', baseX: 90, baseY: -85, x: 90, y: -85, w: 28, h: 36, range: 48, speed: 2.4, phase: 4.3 },
      ];
    } else if (level.id === 5) {
      this.spawnWeight('steel', -80);
      this.spawnWeight('brass', 85);
      this.sim.pendulums = [
        { pivotX: -55, pivotY: -210, length: 165, amplitude: 0.55, freq: 2.0, phase: 0, angle: 0, radius: 18 },
        { pivotX: 65, pivotY: -210, length: 165, amplitude: 0.55, freq: 2.3, phase: Math.PI, angle: 0, radius: 18 },
      ];
    } else if (level.id === 6) {
      this.spawnWeight('cobalt', -75);
      this.spawnWeight('steel', 75);
      this.sim.obstacles = [
        { pattern: 'horizontal', baseX: 0, baseY: -50, x: 0, y: -50, w: 42, h: 20, range: 105, speed: 2.1, phase: 0 },
      ];
      this.sim.pendulums = [
        { pivotX: 0, pivotY: -215, length: 155, amplitude: 0.52, freq: 2.2, phase: 0.5, angle: 0, radius: 16 },
      ];
      this.sim.rotatingPlatforms = [
        { baseX: 0, baseY: -105, x: 0, y: -105, w: 110, h: 12, angle: 0, angularSpeed: 1.8, swayRange: 65, swaySpeed: 1.2 },
      ];
    } else {
      this.spawnWeight('steel', -70);
      this.spawnWeight('brass', 80);
    }
    this.elapsed = 0;
    this.ui.hudLevel.textContent = `LEVEL ${level.id} / ${LEVELS.length}`;
    this.ui.hudLevelName.textContent = level.name;
    this.ui.hudDifficulty.textContent = level.diff;
    this.ui.hudTimer.classList.remove('timer-low');
    if (level.timeLimit > 0) {
      const m = String(Math.floor(level.timeLimit / 60)).padStart(2, '0');
      const s = String(level.timeLimit % 60).padStart(2, '0');
      this.ui.hudTimer.textContent = `${m}:${s}`;
    } else {
      this.ui.hudTimer.textContent = '00:00';
    }
    this.ui.hudHold.textContent = `HOLD: 0.0 / ${level.holdDuration.toFixed(1)}s`;
    this.ui.tutorialBanner.classList.toggle('hidden', level.id !== 1);

    // Animated level transition banner
    this.ui.transitionTitle.textContent = `LEVEL ${level.id}`;
    this.ui.transitionSub.textContent = `${level.name} • ${level.diff}`;
    this.ui.levelTransition.classList.remove('hidden');
    clearTimeout(this._transitionTimer);
    this._transitionTimer = setTimeout(() => {
      this.ui.levelTransition.classList.add('hidden');
    }, 1300);

    this.setState(GameState.PLAYING);
  }

  _update(dt) {
    if (this.state !== GameState.PLAYING) return;

    this.elapsed += dt;
    const { level } = this.sim;
    if (level.timeLimit > 0) {
      const remaining = Math.max(0, level.timeLimit - this.elapsed);
      const mins = String(Math.floor(remaining / 60)).padStart(2, '0');
      const secs = String(Math.floor(remaining % 60)).padStart(2, '0');
      this.ui.hudTimer.textContent = `${mins}:${secs}`;
      this.ui.hudTimer.classList.toggle('timer-low', remaining <= 30);
      if (remaining <= 0) {
        this.sound.playFail();
        this.ui.gameOverReason.textContent = 'Time expired!';
        this.ui.gameOverScore.textContent = `FINAL SCORE: ${Math.floor(this.sim.score)}`;
        this.setState(GameState.GAME_OVER);
        return;
      }
    } else {
      const mins = String(Math.floor(this.elapsed / 60)).padStart(2, '0');
      const secs = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
      this.ui.hudTimer.textContent = `${mins}:${secs}`;
    }

    const cx = this.renderer.width / 2;
    const cy = this.renderer.height * 0.58;

    // Smooth movement interpolation & snapping preview for dragged weight
    if (this.draggedWeight) {
      const w = this.draggedWeight;
      const lerpFactor = Math.min(1, dt * 18);
      w.x += (this.dragTarget.x - w.x) * lerpFactor;
      w.y += (this.dragTarget.y - w.y) * lerpFactor;

      const cos = Math.cos(this.sim.beamAngle);
      const sin = Math.sin(this.sim.beamAngle);
      const dx = w.x - cx;
      const dy = w.y - cy;
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;

      const halfW = this.sim.level.beamWidth / 2 - w.type.radius;
      const snapStep = 12;
      const snappedX = Math.round(localX / snapStep) * snapStep;
      const validX = Math.abs(snappedX) <= halfW;
      const validY = localY >= -140 && localY <= 24;

      this.sim.placementPreview = {
        active: validY,
        valid: validX && validY,
        snapX: Math.max(-halfW, Math.min(halfW, snappedX)),
        localY,
        radius: w.type.radius,
      };
    }

    const tilt = this.draggedWeight ? 0 : this.input.getTiltInput();
    this.physics.step(this.sim, tilt, dt, cx, cy);
    this.sim.screenShake = Math.max(0, (this.sim.screenShake || 0) - dt * 24);
    this._updateObstacles(cx, cy);
    this._updatePendulums(cx, cy);
    this._updateRotatingPlatforms(cx, cy, dt);
    this._updateFallingWeights(dt);
    this._updateBalanceDetection(dt);
  }

  _updateRotatingPlatforms(cx, cy, dt) {
    const platforms = this.sim.rotatingPlatforms;
    if (!platforms || platforms.length === 0) return;

    for (const rp of platforms) {
      rp.angle += rp.angularSpeed * dt;
      rp.x = rp.baseX + Math.sin(this.elapsed * rp.swaySpeed) * rp.swayRange;
      rp.y = rp.baseY;

      const rx = cx + rp.x;
      const ry = cy + rp.y;
      const cos = Math.cos(rp.angle);
      const sin = Math.sin(rp.angle);

      for (const w of this.sim.weights) {
        const pos = this._getWeightWorldPos(w);
        const dx = pos.x - rx;
        const dy = pos.y - ry;
        const localX = dx * cos + dy * sin;
        const localY = -dx * sin + dy * cos;

        if (Math.abs(localX) <= rp.w / 2 + w.type.radius && Math.abs(localY) <= rp.h / 2 + w.type.radius) {
          const pushDir = localX >= 0 ? 1 : -1;
          if (w.onBeam) {
            w.beamVel += pushDir * 120;
          } else {
            w.vx += cos * pushDir * 110;
            w.vy = -140;
          }
          w.squash = 0.45;
          this.physics._spawnImpact(this.sim, pos.x, pos.y, '#38bdf8');
          this.sound.playTone(320, 0.07, 'sine', 0.05);
        }
      }
    }
  }

  _updatePendulums(cx, cy) {
    const pendulums = this.sim.pendulums;
    if (!pendulums || pendulums.length === 0) return;

    for (const p of pendulums) {
      p.angle = p.amplitude * Math.sin(this.elapsed * p.freq + p.phase);
      const bx = cx + p.pivotX + Math.sin(p.angle) * p.length;
      const by = cy + p.pivotY + Math.cos(p.angle) * p.length;

      for (const w of this.sim.weights) {
        const pos = this._getWeightWorldPos(w);
        const dist = Math.hypot(pos.x - bx, pos.y - by);
        if (dist < p.radius + w.type.radius) {
          const pushDir = pos.x >= bx ? 1 : -1;
          if (w.onBeam) {
            w.beamVel += pushDir * 175;
          } else {
            w.vx += pushDir * 175;
            w.vy = -130;
          }
          w.squash = 0.6;
          this.sim.screenShake = Math.min(8, (this.sim.screenShake || 0) + 3.5);
          this.physics._spawnImpact(this.sim, pos.x, pos.y, '#f43f5e');
          this.sound.playTone(220, 0.09, 'sawtooth', 0.06);
        }
      }
    }
  }

  _updateFallingWeights(dt) {
    if (this.sim.level.id !== 4 && this.sim.level.id !== 6) return;
    if (this.sim.weights.length >= 7) return;

    this.sim.fallTimer += dt;
    if (this.sim.fallTimer >= 3.2) {
      this.sim.fallTimer = 0;
      const pattern = [
        { type: 'brass', offset: -110 },
        { type: 'steel', offset: 105 },
        { type: 'cobalt', offset: -65 },
        { type: 'iron', offset: 75 },
      ];
      const next = pattern[this.sim.fallIndex % pattern.length];
      this.sim.fallIndex += 1;
      this.spawnWeight(next.type, next.offset);
    }
  }

  _updateObstacles(cx, cy) {
    const obstacles = this.sim.obstacles;
    if (!obstacles || obstacles.length === 0) return;

    for (const obs of obstacles) {
      if (obs.pattern === 'horizontal') {
        obs.x = obs.baseX + Math.sin(this.elapsed * obs.speed + obs.phase) * obs.range;
        obs.y = obs.baseY;
      } else if (obs.pattern === 'vertical') {
        obs.x = obs.baseX;
        obs.y = obs.baseY + Math.sin(this.elapsed * obs.speed + obs.phase) * obs.range;
      }

      const ox = cx + obs.x;
      const oy = cy + obs.y;

      for (const w of this.sim.weights) {
        const pos = this._getWeightWorldPos(w);
        const halfW = obs.w / 2 + w.type.radius;
        const halfH = obs.h / 2 + w.type.radius;

        if (Math.abs(pos.x - ox) < halfW && Math.abs(pos.y - oy) < halfH) {
          const pushDir = pos.x >= ox ? 1 : -1;
          if (w.onBeam) {
            w.beamVel += pushDir * 140;
          } else {
            w.vx += pushDir * 140;
            w.vy = -120;
          }
          w.squash = 0.5;
          this.physics._spawnImpact(this.sim, pos.x, pos.y, '#f43f5e');
          this.sound.playTone(260, 0.08, 'sawtooth', 0.05);
        }
      }
    }
  }

  _updateBalanceDetection(dt) {
    const { level, beamAngle, angularVel } = this.sim;
    const angleRatio = Math.min(1, Math.abs(beamAngle) / level.maxTilt);
    const pct = Math.round(angleRatio * 100);
    const needlePct = 50 + (beamAngle / level.maxTilt) * 48;
    this.ui.balanceNeedle.style.left = `${Math.max(2, Math.min(98, needlePct))}%`;

    let status = 'SAFE';
    let color = '#34d399';
    if (angleRatio >= (level.critRatio || 0.8)) {
      status = 'CRITICAL';
      color = '#fb7185';
    } else if (angleRatio >= (level.safeRatio || 0.45)) {
      status = 'WARNING';
      color = '#fbbf24';
    }

    this.sim.balanceStatus = status;
    this.ui.balanceFill.style.width = `${Math.max(6, pct)}%`;
    this.ui.balanceFill.style.backgroundColor = color;
    this.ui.balanceStatus.textContent = status;
    this.ui.balanceStatus.className = `status-badge status-${status.toLowerCase()}`;

    // Beam vibration & sound feedback
    if (status === 'CRITICAL') {
      this.sim.vibrationOffset = (Math.random() - 0.5) * 4.5;
      this.sim.criticalTimer += dt;
      this.sound.playWarning(this.elapsed);
      if (this.sim.criticalTimer >= 2.0) {
        this.sound.playFail();
        this.ui.gameOverReason.textContent = 'Beam exceeded permitted angle.';
        this.ui.gameOverScore.textContent = `FINAL SCORE: ${Math.floor(this.sim.score)}`;
        this.setState(GameState.GAME_OVER);
      }
    } else if (status === 'WARNING') {
      this.sim.vibrationOffset = (Math.random() - 0.5) * 1.5;
      this.sim.criticalTimer = Math.max(0, this.sim.criticalTimer - dt * 0.5);
    } else {
      this.sim.vibrationOffset = 0;
      this.sim.criticalTimer = Math.max(0, this.sim.criticalTimer - dt);
      // Reward stable balancing, combo multiplier & track win hold duration
      if (Math.abs(angularVel) < 0.25 && this.sim.weights.some((w) => w.onBeam)) {
        const accuracy = Math.max(0.2, 1 - angleRatio);
        this.sim.comboTimer += dt;
        this.sim.combo = Math.min(5, 1 + Math.floor(this.sim.comboTimer / 2.5));
        this.sim.score += dt * 20 * accuracy * this.sim.combo;
        this.sim.holdTimer += dt;
        this.sim.rewardTimer += dt;
        if (this.sim.rewardTimer >= 3.0) {
          this.sim.rewardTimer = 0;
          this.sound.playReward();
        }
        if (this.sim.holdTimer >= level.holdDuration) {
          this.sim.score += 250 * level.id;
          const stars = this.sim.criticalTimer === 0 ? 3 : this.sim.criticalTimer < 1.0 ? 2 : 1;
          this.sound.playReward();
          const cx = this.renderer.width / 2;
          const cy = this.renderer.height * 0.45;
          for (let i = 0; i < 28; i++) {
            this.physics._spawnImpact(this.sim, cx + (Math.random() - 0.5) * 200, cy, i % 2 === 0 ? '#fbbf24' : '#38bdf8');
          }
          this.levelManager.markCompleted(level.id, this.sim.score, stars);
          if (level.id === LEVELS.length) {
            this.ui.champScore.textContent = `FINAL SCORE: ${Math.floor(this.sim.score)} (${'★'.repeat(stars)})`;
            this.setState(GameState.CHAMPIONSHIP);
          } else {
            this.ui.completeScore.textContent = `SCORE: ${Math.floor(this.sim.score)} • ${'★'.repeat(stars)}`;
            this.setState(GameState.LEVEL_COMPLETE);
          }
        }
      }
    } else {
      this.sim.combo = 1;
      this.sim.comboTimer = 0;
    }

    // Animated score counting
    this.sim.displayScore += (this.sim.score - this.sim.displayScore) * Math.min(1, dt * 12);
    const holdPct = Math.min(100, (this.sim.holdTimer / level.holdDuration) * 100);
    const angleDeg = (beamAngle * (180 / Math.PI)).toFixed(1);
    const balancePct = Math.max(0, Math.round((1 - angleRatio) * 100));

    this.ui.holdFill.style.width = `${holdPct}%`;
    this.ui.hudAngle.textContent = `${beamAngle >= 0 ? '+' : ''}${angleDeg}°`;
    this.ui.hudBalancePct.textContent = `${balancePct}%`;
    this.ui.hudWeights.textContent = `W: ${this.sim.weights.length}`;
    this.ui.hudHold.textContent = `HOLD: ${Math.min(level.holdDuration, this.sim.holdTimer).toFixed(1)} / ${level.holdDuration.toFixed(1)}s`;
    this.ui.hudScore.textContent = `SCORE: ${Math.round(this.sim.displayScore)}${this.sim.combo > 1 ? ` (${this.sim.combo}x)` : ''}`;
  }

  _loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0);
    this.lastTime = timestamp;

    this._update(dt);
    this.renderer.drawScene(this.sim, timestamp / 1000);

    requestAnimationFrame((t) => this._loop(t));
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', () => new Game());
} else {
  new Game();
}
