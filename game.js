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
 * Responsive High-DPI Canvas Renderer
 */
class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  clear() {
    const { ctx, width, height } = this;
    ctx.fillStyle = '#0b0f19';
    ctx.fillRect(0, 0, width, height);

    // Subtle background grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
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
  }

  drawScene(state) {
    this.clear();
    if (!state.level) return;

    const { ctx, width, height } = this;
    const cx = width / 2;
    const cy = height * 0.58;

    // Fulcrum triangle
    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 8);
    ctx.lineTo(cx - 22, cy + 52);
    ctx.lineTo(cx + 22, cy + 52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Tilted Beam & Ball
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.beamAngle);

    const halfW = state.level.beamWidth / 2;
    const grad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.5, '#818cf8');
    grad.addColorStop(1, '#38bdf8');

    ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-halfW, -6, state.level.beamWidth, 12, 6);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Balance Ball
    const ballRadius = 16;
    const ballGrad = ctx.createRadialGradient(
      state.ballX - 4,
      -6 - ballRadius - 4,
      2,
      state.ballX,
      -6 - ballRadius,
      ballRadius
    );
    ballGrad.addColorStop(0, '#fef08a');
    ballGrad.addColorStop(1, '#f59e0b');

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(state.ballX, -6 - ballRadius, ballRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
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
 * Main Game Controller & requestAnimationFrame Loop
 */
class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.input = new InputManager(this.canvas);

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

    const { level } = this.sim;
    const targetAngle = this.input.getTiltInput() * level.maxTilt;
    this.sim.beamAngle += (targetAngle - this.sim.beamAngle) * Math.min(1, dt * 8);

    // Basic beam physics foundation
    const accel = Math.sin(this.sim.beamAngle) * level.gravity + level.wind;
    this.sim.ballVel = (this.sim.ballVel + accel * dt) * level.friction;
    this.sim.ballX += this.sim.ballVel * dt;

    // Keep ball within beam bounds for Phase 1
    const limit = level.beamWidth / 2 - 16;
    if (this.sim.ballX > limit) {
      this.sim.ballX = limit;
      this.sim.ballVel *= -0.4;
    } else if (this.sim.ballX < -limit) {
      this.sim.ballX = -limit;
      this.sim.ballVel *= -0.4;
    }
  }

  _loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - this.lastTime) / 1000 || 0);
    this.lastTime = timestamp;

    this._update(dt);
    this.renderer.drawScene(this.sim);

    requestAnimationFrame((t) => this._loop(t));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new Game();
});
