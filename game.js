'use strict';

/**
 * Game States
 */
const GameState = Object.freeze({
  LOADING: 'LOADING',
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
});

/**
 * Foundation for 6 Playable Levels
 */
const LEVELS = [
  { id: 1, name: 'Steady Ground', beamWidth: 420, maxTilt: 0.35, gravity: 520, friction: 0.992, wind: 0 },
  { id: 2, name: 'Gentle Breeze', beamWidth: 390, maxTilt: 0.38, gravity: 560, friction: 0.992, wind: 28 },
  { id: 3, name: 'Narrow Edge', beamWidth: 330, maxTilt: 0.40, gravity: 600, friction: 0.994, wind: -22 },
  { id: 4, name: 'Crosswinds', beamWidth: 320, maxTilt: 0.42, gravity: 640, friction: 0.995, wind: 48 },
  { id: 5, name: 'Ice Surface', beamWidth: 300, maxTilt: 0.44, gravity: 680, friction: 0.9985, wind: -36 },
  { id: 6, name: 'Final Equilibrium', beamWidth: 260, maxTilt: 0.46, gravity: 740, friction: 0.998, wind: 58 },
];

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

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      this.mouseNormalizedX = Math.max(-1, Math.min(1, (e.clientX - centerX) / (rect.width / 2)));
      this.mouseActive = true;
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

  _drawWoodenBeam(cx, cy, beamWidth, beamAngle) {
    const { ctx } = this;
    const halfW = beamWidth / 2;

    ctx.save();
    ctx.translate(cx, cy);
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

    // 1) Primary precision balance sphere on the beam
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.beamAngle);

    const ballRadius = 16;
    const bx = state.ballX;
    const by = -8 - ballRadius;

    // Contact shadow on beam
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(bx, -8, ballRadius * 0.85, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const ballGrad = ctx.createRadialGradient(bx - 5, by - 5, 2, bx, by, ballRadius);
    ballGrad.addColorStop(0, '#fef08a');
    ballGrad.addColorStop(0.55, '#f59e0b');
    ballGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(bx, by, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2) Decorative calibration weights on the lab bench
    const drawBenchWeight = (x, w, h, colorTop, colorBot, label) => {
      ctx.save();
      const grad = ctx.createLinearGradient(x, benchY - h, x + w, benchY);
      grad.addColorStop(0, colorTop);
      grad.addColorStop(1, colorBot);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(x, benchY - h, w, h, [4, 4, 0, 0]);
      ctx.fill();
      // Knob
      ctx.fillRect(x + w * 0.35, benchY - h - 5, w * 0.3, 5);
      // Label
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
    const cx = width / 2;
    const cy = height * 0.58;

    this._drawGroundPlatform(cx, cy);
    this._drawMetallicPivot(cx, cy);
    this._drawWoodenBeam(cx, cy, state.level.beamWidth, state.beamAngle);
    this._drawWeightObjects(cx, cy, state);
  }
}

/**
 * Manages the 6 Playable Levels
 */
class LevelManager {
  constructor(gridEl, onSelect) {
    this.levels = LEVELS;
    this.currentIndex = 0;
    this.gridEl = gridEl;
    this.onSelect = onSelect;
    this._renderGrid();
  }

  _renderGrid() {
    this.gridEl.innerHTML = '';
    this.levels.forEach((lvl, idx) => {
      const card = document.createElement('button');
      card.className = 'level-card';
      card.innerHTML = `<span class="lvl-num">${lvl.id}</span><span class="lvl-name">${lvl.name}</span>`;
      card.addEventListener('click', () => this.onSelect(idx));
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

  step(sim, tiltInput, dt) {
    const clampedDt = Math.min(dt, 0.05);
    const steps = Math.max(1, Math.ceil(clampedDt / this.maxSubStep));
    const subDt = clampedDt / steps;

    for (let i = 0; i < steps; i++) {
      this._integrate(sim, tiltInput, subDt);
    }
  }

  _integrate(sim, tiltInput, dt) {
    const { level } = sim;
    const g = level.gravity / this.pixelsPerMeter; // m/s^2
    const beamLengthM = level.beamWidth / this.pixelsPerMeter;
    const r = sim.ballX / this.pixelsPerMeter; // distance from pivot in meters

    // Moment of inertia: I = (1/12)*M*L^2 + m*r^2
    const inertiaBeam = (1 / 12) * this.beamMass * beamLengthM * beamLengthM;
    const inertiaBall = this.ballMass * r * r;
    const totalInertia = Math.max(0.05, inertiaBeam + inertiaBall);

    // Gravitational torque from ball: tau = m * g * r * cos(theta)
    const ballTorque = this.ballMass * g * r * Math.cos(sim.beamAngle);

    // Player control torque + subtle spring restoring torque for realistic equilibrium
    const playerTorque = tiltInput * 9.5;
    const restoringTorque = -Math.sin(sim.beamAngle) * 3.2;
    const angularDamping = -sim.angularVel * 2.6;

    const netTorque = ballTorque + playerTorque + restoringTorque + angularDamping;
    const angularAccel = netTorque / totalInertia;

    sim.angularVel += angularAccel * dt;
    sim.beamAngle += sim.angularVel * dt;

    // Clamp beam angle to level's maxTilt and zero out outward velocity
    if (sim.beamAngle > level.maxTilt) {
      sim.beamAngle = level.maxTilt;
      if (sim.angularVel > 0) sim.angularVel = 0;
    } else if (sim.beamAngle < -level.maxTilt) {
      sim.beamAngle = -level.maxTilt;
      if (sim.angularVel < 0) sim.angularVel = 0;
    }

    // Linear acceleration along the tilted beam: a = g * sin(theta) + wind
    const linearAccelPx = Math.sin(sim.beamAngle) * level.gravity + level.wind;
    sim.ballVel += linearAccelPx * dt;

    // Frame-rate independent surface friction
    const frictionFactor = Math.pow(level.friction, dt * 60);
    sim.ballVel *= frictionFactor;
    sim.ballX += sim.ballVel * dt;

    // Keep ball within beam bounds with damped bounce
    const limit = level.beamWidth / 2 - 16;
    if (sim.ballX > limit) {
      sim.ballX = limit;
      sim.ballVel *= -0.35;
    } else if (sim.ballX < -limit) {
      sim.ballX = -limit;
      sim.ballVel *= -0.35;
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

    this.ui = {
      loading: document.getElementById('loading-screen'),
      loadingBar: document.getElementById('loading-bar'),
      loadingPercent: document.getElementById('loading-percent'),
      menu: document.getElementById('menu-screen'),
      levelSelect: document.getElementById('level-select-screen'),
      pause: document.getElementById('pause-screen'),
      hud: document.getElementById('hud'),
      hudLevel: document.getElementById('hud-level'),
      hudLevelName: document.getElementById('hud-level-name'),
      hudTimer: document.getElementById('hud-timer'),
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
      ballX: 0,
      ballVel: 0,
    };

    this._bindUI();
    this._startLoadingSequence();
    requestAnimationFrame((t) => this._loop(t));
  }

  _bindUI() {
    document.getElementById('btn-play').addEventListener('click', () => this.startLevel(0));
    document.getElementById('btn-levels').addEventListener('click', () => this.setState(GameState.LEVEL_SELECT));
    document.getElementById('btn-back-menu').addEventListener('click', () => this.setState(GameState.MENU));
    document.getElementById('btn-pause').addEventListener('click', () => this.togglePause());
    document.getElementById('btn-resume').addEventListener('click', () => this.setState(GameState.PLAYING));
    document.getElementById('btn-restart').addEventListener('click', () => this.startLevel(this.levelManager.currentIndex));
    document.getElementById('btn-quit').addEventListener('click', () => this.setState(GameState.MENU));

    this.input.onPauseToggle = () => {
      if (this.state === GameState.PLAYING || this.state === GameState.PAUSED) {
        this.togglePause();
      }
    };
  }

  _startLoadingSequence() {
    let progress = 0;
    const step = () => {
      progress = Math.min(100, progress + Math.random() * 14 + 6);
      this.ui.loadingBar.style.width = `${progress}%`;
      this.ui.loadingPercent.textContent = `${Math.floor(progress)}%`;

      if (progress < 100) {
        setTimeout(step, 90);
      } else {
        setTimeout(() => this.setState(GameState.MENU), 320);
      }
    };
    step();
  }

  setState(newState) {
    this.state = newState;
    this.ui.loading.classList.toggle('active', newState === GameState.LOADING);
    this.ui.menu.classList.toggle('active', newState === GameState.MENU);
    this.ui.levelSelect.classList.toggle('active', newState === GameState.LEVEL_SELECT);
    this.ui.pause.classList.toggle('active', newState === GameState.PAUSED);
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
      ballX: 0,
      ballVel: 0,
    };
    this.elapsed = 0;
    this.ui.hudLevel.textContent = `LEVEL ${level.id} / ${LEVELS.length}`;
    this.ui.hudLevelName.textContent = level.name;
    this.ui.hudTimer.textContent = '00:00';
    this.setState(GameState.PLAYING);
  }

  _update(dt) {
    if (this.state !== GameState.PLAYING) return;

    this.elapsed += dt;
    const mins = String(Math.floor(this.elapsed / 60)).padStart(2, '0');
    const secs = String(Math.floor(this.elapsed % 60)).padStart(2, '0');
    this.ui.hudTimer.textContent = `${mins}:${secs}`;

    this.physics.step(this.sim, this.input.getTiltInput(), dt);
  }

  _loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0);
    this.lastTime = timestamp;

    this._update(dt);
    this.renderer.drawScene(this.sim, timestamp / 1000);

    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
