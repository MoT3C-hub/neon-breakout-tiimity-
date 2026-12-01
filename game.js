const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const scoreEl = document.getElementById("scoreValue");
const highScoreEl = document.getElementById("highScoreValue");
const levelEl = document.getElementById("levelValue");
const livesEl = document.getElementById("livesValue");
const overlayEl = document.getElementById("overlay");
const overlayTitleEl = document.getElementById("overlayTitle");
const overlaySubtitleEl = document.getElementById("overlaySubtitle");
const actionBtn = document.getElementById("actionBtn");
const musicBtn = document.getElementById("musicBtn");
const sfxBtn = document.getElementById("sfxBtn");
const bgMusic = document.getElementById("bgMusic");

const CONFIG = {
  width: 800,
  height: 540,
  paddleWidth: 118,
  paddleHeight: 14,
  paddleSpeed: 540,
  paddleOffsetBottom: 34,
  ballRadius: 8,
  baseBallSpeed: 370,
  brickCols: 10,
  brickWidth: 68,
  brickHeight: 24,
  brickGap: 8,
  brickOffsetTop: 58,
  brickOffsetLeft: 24,
  storageKey: "neon_breakout_highscore"
};

const ROW_COLORS = [
  "#ff2e97",
  "#ff6b35",
  "#ffd166",
  "#06d6a0",
  "#00f5ff",
  "#9b5de5"
];

const LEVELS = [
  [
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    [1, 1, 0, 1, 1, 1, 1, 0, 1, 1],
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]
  ],
  [
    [2, 1, 1, 2, 1, 1, 2, 1, 1, 2],
    [1, 2, 1, 1, 2, 2, 1, 1, 2, 1],
    [1, 1, 2, 1, 1, 1, 1, 2, 1, 1],
    [0, 1, 1, 2, 1, 1, 2, 1, 1, 0],
    [0, 0, 1, 1, 1, 1, 1, 1, 0, 0]
  ],
  [
    [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
    [2, 0, 1, 1, 2, 2, 1, 1, 0, 2],
    [1, 2, 1, 2, 1, 1, 2, 1, 2, 1],
    [1, 1, 2, 1, 2, 2, 1, 2, 1, 1],
    [2, 1, 1, 1, 1, 1, 1, 1, 1, 2],
    [0, 2, 0, 2, 0, 0, 2, 0, 2, 0]
  ]
];

let audioCtx = null;

const state = {
  mode: "START",
  score: 0,
  highScore: Number(localStorage.getItem(CONFIG.storageKey)) || 0,
  lives: 3,
  levelIndex: 0,
  sfxEnabled: true,
  musicEnabled: true,
  ballAttached: true,
  paddle: {
    x: (CONFIG.width - CONFIG.paddleWidth) / 2,
    y: CONFIG.height - CONFIG.paddleOffsetBottom,
    width: CONFIG.paddleWidth,
    height: CONFIG.paddleHeight
  },
  ball: {
    x: CONFIG.width / 2,
    y: CONFIG.height - CONFIG.paddleOffsetBottom - CONFIG.ballRadius - 2,
    dx: 0,
    dy: 0,
    speed: CONFIG.baseBallSpeed,
    radius: CONFIG.ballRadius
  },
  bricks: [],
  particles: [],
  trail: [],
  keys: {
    left: false,
    right: false
  }
};

function initAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(freq, duration, type = "square", volume = 0.08) {
  if (!state.sfxEnabled) return;
  initAudio();
  if (!audioCtx) return;

  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function playSoundPaddle() {
  playTone(460, 0.08, "triangle", 0.12);
}

function playSoundWall() {
  playTone(280, 0.06, "sine", 0.08);
}

function playSoundBrick(destroyed) {
  playTone(destroyed ? 680 : 380, destroyed ? 0.1 : 0.07, "square", 0.07);
}

function playSoundLifeLost() {
  playTone(170, 0.28, "sawtooth", 0.1);
}

function playSoundLevelClear() {
  playTone(523, 0.1, "triangle", 0.1);
  setTimeout(() => playTone(659, 0.1, "triangle", 0.1), 100);
  setTimeout(() => playTone(784, 0.18, "triangle", 0.1), 200);
}

function playSoundGameOver() {
  playTone(220, 0.16, "sawtooth", 0.1);
  setTimeout(() => playTone(165, 0.25, "sawtooth", 0.1), 160);
}

function syncMusic() {
  bgMusic.volume = 0.4;
  if (state.musicEnabled) {
    bgMusic.play().catch(() => {});
  } else {
    bgMusic.pause();
  }
}

function updateHud() {
  scoreEl.textContent = state.score;
  highScoreEl.textContent = state.highScore;
  levelEl.textContent = `${state.levelIndex + 1} / ${LEVELS.length}`;
  livesEl.textContent = state.lives;
}

function showOverlay(title, subtitle, buttonLabel) {
  overlayTitleEl.textContent = title;
  overlaySubtitleEl.textContent = subtitle;
  actionBtn.textContent = buttonLabel;
  overlayEl.classList.remove("hidden");
}

function hideOverlay() {
  overlayEl.classList.add("hidden");
}

function buildLevel(levelIndex) {
  const layout = LEVELS[levelIndex];
  state.bricks = [];

  for (let row = 0; row < layout.length; row++) {
    for (let col = 0; col < layout[row].length; col++) {
      const hp = layout[row][col];
      if (hp > 0) {
        state.bricks.push({
          x: CONFIG.brickOffsetLeft + col * (CONFIG.brickWidth + CONFIG.brickGap),
          y: CONFIG.brickOffsetTop + row * (CONFIG.brickHeight + CONFIG.brickGap),
          width: CONFIG.brickWidth,
          height: CONFIG.brickHeight,
          hp,
          maxHp: hp,
          color: ROW_COLORS[row % ROW_COLORS.length]
        });
      }
    }
  }
}

function resetBall() {
  state.ballAttached = true;
  state.ball.speed = CONFIG.baseBallSpeed + state.levelIndex * 40;
  state.ball.x = state.paddle.x + state.paddle.width / 2;
  state.ball.y = state.paddle.y - state.ball.radius - 2;
  state.ball.dx = 0;
  state.ball.dy = 0;
  state.trail = [];
}

function launchBall() {
  if (!state.ballAttached) return;
  const angle = (Math.random() * 0.6 - 0.3);
  state.ball.dx = Math.sin(angle) * state.ball.speed;
  state.ball.dy = -Math.cos(angle) * state.ball.speed;
  state.ballAttached = false;
  playSoundPaddle();
}

function startNewGame() {
  state.score = 0;
  state.lives = 3;
  state.levelIndex = 0;
  state.particles = [];
  state.paddle.x = (CONFIG.width - state.paddle.width) / 2;
  buildLevel(state.levelIndex);
  resetBall();
  state.mode = "PLAYING";
  updateHud();
  hideOverlay();
  syncMusic();
  launchBall();
}

function startNextLevel() {
  state.levelIndex += 1;
  state.particles = [];
  state.paddle.x = (CONFIG.width - state.paddle.width) / 2;
  buildLevel(state.levelIndex);
  resetBall();
  state.mode = "PLAYING";
  updateHud();
  hideOverlay();
  launchBall();
}

function togglePause() {
  if (state.mode === "PLAYING") {
    state.mode = "PAUSED";
    showOverlay("PAUSED", "Press Space, P, or click Resume to continue.", "RESUME");
  } else if (state.mode === "PAUSED") {
    state.mode = "PLAYING";
    hideOverlay();
  }
}

function spawnParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 220;
    state.particles.push({
      x,
      y,
      dx: Math.cos(angle) * speed,
      dy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 3,
      alpha: 1,
      decay: 1.4 + Math.random() * 1.2,
      color
    });
  }
}

function movePaddleToClientX(clientX) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = CONFIG.width / rect.width;
  const targetX = (clientX - rect.left) * scaleX - state.paddle.width / 2;
  state.paddle.x = Math.max(0, Math.min(CONFIG.width - state.paddle.width, targetX));
}

function setupInput() {
  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      state.keys.left = true;
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      state.keys.right = true;
    }
    if (e.key === "p" || e.key === "P") {
      togglePause();
    }
    if (e.code === "Space") {
      e.preventDefault();
      if (state.mode === "PLAYING" && state.ballAttached) {
        launchBall();
      } else if (state.mode === "PLAYING" || state.mode === "PAUSED") {
        togglePause();
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      state.keys.left = false;
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      state.keys.right = false;
    }
  });

  canvas.addEventListener("mousemove", (e) => {
    if (state.mode === "PLAYING") {
      movePaddleToClientX(e.clientX);
    }
  });

  canvas.addEventListener("click", () => {
    if (state.mode === "PLAYING" && state.ballAttached) {
      launchBall();
    }
  });

  canvas.addEventListener("touchmove", (e) => {
    if (state.mode === "PLAYING" && e.touches.length > 0) {
      e.preventDefault();
      movePaddleToClientX(e.touches[0].clientX);
    }
  }, { passive: false });

  canvas.addEventListener("touchstart", (e) => {
    if (state.mode === "PLAYING") {
      if (e.touches.length > 0) {
        movePaddleToClientX(e.touches[0].clientX);
      }
      if (state.ballAttached) {
        launchBall();
      }
    }
  });

  actionBtn.addEventListener("click", () => {
    initAudio();
    if (state.mode === "START" || state.mode === "GAME_OVER" || state.mode === "VICTORY") {
      startNewGame();
    } else if (state.mode === "LEVEL_CLEAR") {
      startNextLevel();
    } else if (state.mode === "PAUSED") {
      togglePause();
    }
  });

  musicBtn.addEventListener("click", () => {
    state.musicEnabled = !state.musicEnabled;
    musicBtn.textContent = `MUSIC: ${state.musicEnabled ? "ON" : "OFF"}`;
    musicBtn.classList.toggle("off", !state.musicEnabled);
    syncMusic();
  });

  sfxBtn.addEventListener("click", () => {
    state.sfxEnabled = !state.sfxEnabled;
    sfxBtn.textContent = `SFX: ${state.sfxEnabled ? "ON" : "OFF"}`;
    sfxBtn.classList.toggle("off", !state.sfxEnabled);
  });
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.dx * dt;
    p.y += p.dy * dt;
    p.alpha -= p.decay * dt;
    if (p.alpha <= 0) {
      state.particles.splice(i, 1);
    }
  }
}

function updatePhysics(dt) {
  updateParticles(dt);

  if (state.mode !== "PLAYING") return;

  if (state.keys.left) {
    state.paddle.x -= CONFIG.paddleSpeed * dt;
  }
  if (state.keys.right) {
    state.paddle.x += CONFIG.paddleSpeed * dt;
  }
  state.paddle.x = Math.max(0, Math.min(CONFIG.width - state.paddle.width, state.paddle.x));

  if (state.ballAttached) {
    state.ball.x = state.paddle.x + state.paddle.width / 2;
    state.ball.y = state.paddle.y - state.ball.radius - 2;
    return;
  }

  state.trail.push({ x: state.ball.x, y: state.ball.y });
  if (state.trail.length > 14) {
    state.trail.shift();
  }

  state.ball.x += state.ball.dx * dt;
  state.ball.y += state.ball.dy * dt;

  if (state.ball.x - state.ball.radius <= 0) {
    state.ball.x = state.ball.radius;
    state.ball.dx = Math.abs(state.ball.dx);
    playSoundWall();
  } else if (state.ball.x + state.ball.radius >= CONFIG.width) {
    state.ball.x = CONFIG.width - state.ball.radius;
    state.ball.dx = -Math.abs(state.ball.dx);
    playSoundWall();
  }

  if (state.ball.y - state.ball.radius <= 0) {
    state.ball.y = state.ball.radius;
    state.ball.dy = Math.abs(state.ball.dy);
    playSoundWall();
  }

  if (
    state.ball.dy > 0 &&
    state.ball.y + state.ball.radius >= state.paddle.y &&
    state.ball.y - state.ball.radius <= state.paddle.y + state.paddle.height &&
    state.ball.x + state.ball.radius >= state.paddle.x &&
    state.ball.x - state.ball.radius <= state.paddle.x + state.paddle.width
  ) {
    const hitPoint = (state.ball.x - (state.paddle.x + state.paddle.width / 2)) / (state.paddle.width / 2);
    const clampedHit = Math.max(-1, Math.min(1, hitPoint));
    const maxBounceAngle = Math.PI / 3;
    const bounceAngle = clampedHit * maxBounceAngle;

    state.ball.y = state.paddle.y - state.ball.radius;
    state.ball.dx = Math.sin(bounceAngle) * state.ball.speed;
    state.ball.dy = -Math.cos(bounceAngle) * state.ball.speed;
    playSoundPaddle();
  }

  for (let i = state.bricks.length - 1; i >= 0; i--) {
    const brick = state.bricks[i];
    const closestX = Math.max(brick.x, Math.min(state.ball.x, brick.x + brick.width));
    const closestY = Math.max(brick.y, Math.min(state.ball.y, brick.y + brick.height));
    const distX = state.ball.x - closestX;
    const distY = state.ball.y - closestY;

    if (distX * distX + distY * distY <= state.ball.radius * state.ball.radius) {
      const overlapLeft = (state.ball.x + state.ball.radius) - brick.x;
      const overlapRight = (brick.x + brick.width) - (state.ball.x - state.ball.radius);
      const overlapTop = (state.ball.y + state.ball.radius) - brick.y;
      const overlapBottom = (brick.y + brick.height) - (state.ball.y - state.ball.radius);

      const minOverlapX = Math.min(overlapLeft, overlapRight);
      const minOverlapY = Math.min(overlapTop, overlapBottom);

      if (minOverlapX < minOverlapY) {
        state.ball.dx = -state.ball.dx;
      } else {
        state.ball.dy = -state.ball.dy;
      }

      brick.hp -= 1;
      if (brick.hp <= 0) {
        state.bricks.splice(i, 1);
        state.score += brick.maxHp === 2 ? 25 : 10;
        spawnParticles(brick.x + brick.width / 2, brick.y + brick.height / 2, brick.color, 16);
        playSoundBrick(true);
      } else {
        state.score += 5;
        spawnParticles(closestX, closestY, "#ffffff", 6);
        playSoundBrick(false);
      }

      if (state.score > state.highScore) {
        state.highScore = state.score;
        localStorage.setItem(CONFIG.storageKey, String(state.highScore));
      }
      updateHud();
      break;
    }
  }

  if (state.bricks.length === 0) {
    playSoundLevelClear();
    if (state.levelIndex + 1 < LEVELS.length) {
      state.mode = "LEVEL_CLEAR";
      showOverlay(
        `LEVEL ${state.levelIndex + 1} CLEAR`,
        `Score: ${state.score}. Get ready for faster speed!`,
        "NEXT LEVEL"
      );
    } else {
      state.mode = "VICTORY";
      showOverlay(
        "YOU WIN!",
        `All levels cleared! Final Score: ${state.score}`,
        "PLAY AGAIN"
      );
    }
    return;
  }

  if (state.ball.y - state.ball.radius > CONFIG.height) {
    state.lives -= 1;
    updateHud();
    if (state.lives <= 0) {
      playSoundGameOver();
      state.mode = "GAME_OVER";
      showOverlay("GAME OVER", `Final Score: ${state.score} | Best: ${state.highScore}`, "TRY AGAIN");
    } else {
      playSoundLifeLost();
      resetBall();
    }
  }
}

function drawBackground() {
  ctx.fillStyle = "#060812";
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  ctx.strokeStyle = "rgba(0, 245, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= CONFIG.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, CONFIG.height);
    ctx.stroke();
  }
  for (let y = 0; y <= CONFIG.height; y += 40) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CONFIG.width, y);
    ctx.stroke();
  }
}

function drawBricks() {
  for (const brick of state.bricks) {
    ctx.save();
    ctx.shadowColor = brick.color;
    ctx.shadowBlur = brick.hp === 2 ? 16 : 10;
    ctx.fillStyle = brick.color;
    ctx.fillRect(brick.x, brick.y, brick.width, brick.height);

    if (brick.hp === 2) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(brick.x + 3, brick.y + 3, brick.width - 6, brick.height - 6);
    }
    ctx.restore();
  }
}

function drawPaddle() {
  ctx.save();
  ctx.shadowColor = "#00f5ff";
  ctx.shadowBlur = 18;
  ctx.fillStyle = "#00f5ff";
  ctx.beginPath();
  ctx.roundRect(state.paddle.x, state.paddle.y, state.paddle.width, state.paddle.height, 7);
  ctx.fill();
  ctx.restore();
}

function drawBall() {
  for (let i = 0; i < state.trail.length; i++) {
    const pos = state.trail[i];
    const ratio = (i + 1) / state.trail.length;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, state.ball.radius * ratio * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 46, 151, ${ratio * 0.45})`;
    ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = "#ff2e97";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(state.ball.x, state.ball.y, state.ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawParticles() {
  for (const p of state.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function render() {
  drawBackground();
  drawBricks();
  drawPaddle();
  drawBall();
  drawParticles();
}

let lastTime = 0;

function gameLoop(timestamp) {
  const dt = Math.min((timestamp - lastTime) / 1000, 0.033);
  lastTime = timestamp;

  updatePhysics(dt);
  render();
  requestAnimationFrame(gameLoop);
}

buildLevel(0);
updateHud();
setupInput();
requestAnimationFrame((t) => {
  lastTime = t;
  requestAnimationFrame(gameLoop);
});