const STORAGE_KEY = 'estate_market_ansi_bg';

export type AnsiBgMode = 'wave' | 'geo' | 'off';

const WAVE_CHARS = [' ', ' ', '·', ':', '░', '▒', '▓', '█'];
const GEO_CHARS = [' ', '.', ':', '-', '=', '+', '*', '░', '▒', '▓', '█'];

let currentMode: AnsiBgMode = 'wave';
let canvasEl: HTMLCanvasElement | null = null;
let rafId: number | null = null;
let lastFrameTime = 0;
let startTime = performance.now();

const TARGET_FPS = 24;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;

export function getSavedAnsiMode(): AnsiBgMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'wave' || saved === 'geo' || saved === 'off') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'wave';
}

export function getAnsiModeLabel(mode: AnsiBgMode): string {
  if (mode === 'wave') return 'ВОЛНА';
  if (mode === 'geo') return '3D';
  return 'ВЫКЛ';
}

function saveAnsiMode(mode: AnsiBgMode): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // ignore
  }
}

export function cycleAnsiMode(): AnsiBgMode {
  const order: AnsiBgMode[] = ['wave', 'geo', 'off'];
  const next = order[(order.indexOf(currentMode) + 1) % order.length];
  setAnsiMode(next);
  return next;
}

export function setAnsiMode(mode: AnsiBgMode): void {
  currentMode = mode;
  saveAnsiMode(mode);

  if (!canvasEl) return;

  if (mode === 'off') {
    canvasEl.style.display = 'none';
    stopLoop();
  } else {
    canvasEl.style.display = 'block';
    resizeCanvas();
    drawFrame(performance.now());
    startLoop();
  }
}

function resizeCanvas(): void {
  if (!canvasEl) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const w = window.innerWidth;
  const h = window.innerHeight;
  const targetW = Math.max(1, Math.floor(w * dpr));
  const targetH = Math.max(1, Math.floor(h * dpr));
  if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
    canvasEl.width = targetW;
    canvasEl.height = targetH;
  }
}

function getPalette(): {
  isDark: boolean;
  tones: string[];
  accentTone: string;
} {
  const isDark = document.documentElement.dataset.theme !== 'light';
  if (isDark) {
    return {
      isDark: true,
      tones: [
        'rgba(22, 78, 44, 0.35)',
        'rgba(34, 148, 76, 0.50)',
        'rgba(46, 204, 102, 0.65)',
        'rgba(51, 255, 102, 0.85)',
        'rgba(120, 255, 170, 0.95)',
      ],
      accentTone: 'rgba(255, 176, 0, 0.65)',
    };
  }
  return {
    isDark: false,
    tones: [
      'rgba(40, 92, 58, 0.25)',
      'rgba(28, 112, 58, 0.42)',
      'rgba(20, 122, 56, 0.58)',
      'rgba(14, 96, 44, 0.72)',
      'rgba(10, 74, 34, 0.85)',
    ],
    accentTone: 'rgba(180, 83, 9, 0.55)',
  };
}

function renderWave(
  ctx: CanvasRenderingContext2D,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  t: number
): void {
  const { tones } = getPalette();
  const maxCharIdx = WAVE_CHARS.length - 1;

  for (let y = 0; y < rows; y++) {
    const ny = y / Math.max(1, rows);
    const py = y * cellH + cellH * 0.8;

    for (let x = 0; x < cols; x++) {
      const nx = x / Math.max(1, cols);

      // Multi-harmonic ANSI plasma wave flowing back and forth
      const w1 = Math.sin(nx * 6.2 + t * 0.95);
      const w2 = Math.cos(ny * 4.8 - t * 0.65 + Math.sin(nx * 3.1 + t * 0.4));
      const w3 = Math.sin((nx * 4.2 - ny * 3.4) + Math.sin(t * 0.45) * 2.4);
      const dist = Math.hypot((nx - 0.5) * 1.4, ny - 0.5);
      const ripple = Math.sin(dist * 7.5 - t * 1.15) * 0.45;

      const raw = (w1 + w2 + w3 + ripple) / 3.45; // roughly [-1, 1]
      const norm = Math.max(0, Math.min(1, (raw + 1) * 0.5));

      const charIdx = Math.floor(norm * maxCharIdx);
      if (charIdx <= 1) continue;

      const ch = WAVE_CHARS[charIdx];
      const toneIdx = Math.min(
        tones.length - 1,
        Math.floor(((charIdx - 1) / (maxCharIdx - 1)) * tones.length)
      );
      ctx.fillStyle = tones[toneIdx];
      ctx.fillText(ch, x * cellW, py);
    }
  }
}

function renderGeometry(
  ctx: CanvasRenderingContext2D,
  cols: number,
  rows: number,
  cellW: number,
  cellH: number,
  t: number
): void {
  const { tones, accentTone } = getPalette();
  const totalCells = cols * rows;
  const zBuf = new Float32Array(totalCells);
  const lumBuf = new Int8Array(totalCells);
  const kindBuf = new Uint8Array(totalCells); // 1 = torus, 2 = octahedron/wireframe

  const A = t * 0.65;
  const B = t * 0.42;
  const cosA = Math.cos(A);
  const sinA = Math.sin(A);
  const cosB = Math.cos(B);
  const sinB = Math.sin(B);

  const minDim = Math.min(cols * 0.55, rows);

  // 1) Classic demoscene spinning torus (shifted slightly left/center)
  const torusCx = cols * 0.34;
  const torusCy = rows * 0.52;
  const R1 = 0.85;
  const R2 = 1.95;
  const K2 = 5.4;
  const K1 = minDim * 1.35;

  for (let theta = 0; theta < Math.PI * 2; theta += 0.14) {
    const costheta = Math.cos(theta);
    const sintheta = Math.sin(theta);

    for (let phi = 0; phi < Math.PI * 2; phi += 0.065) {
      const cosphi = Math.cos(phi);
      const sinphi = Math.sin(phi);

      const circleX = R2 + R1 * costheta;
      const circleY = R1 * sintheta;

      const x =
        circleX * (cosB * cosphi + sinA * sinB * sinphi) - circleY * cosA * sinB;
      const y =
        circleX * (sinB * cosphi - sinA * cosB * sinphi) + circleY * cosA * cosB;
      const z = K2 + cosA * circleX * sinphi + circleY * sinA;
      const ooz = 1 / z;

      const xp = Math.floor(torusCx + K1 * ooz * x * 1.85);
      const yp = Math.floor(torusCy - K1 * ooz * y);

      if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;

      const L =
        cosphi * costheta * sinB -
        cosA * costheta * sinphi -
        sinA * sintheta +
        cosB * (cosA * sintheta - costheta * sinA * sinphi);

      const idx = yp * cols + xp;
      if (ooz > zBuf[idx]) {
        zBuf[idx] = ooz;
        const lum = Math.max(1, Math.min(GEO_CHARS.length - 1, Math.floor((L + 1.1) * 4.2)));
        lumBuf[idx] = lum;
        kindBuf[idx] = 1;
      }
    }
  }

  // 2) Secondary rotating 3D wireframe cube (right side, drifting gently)
  const cubeCx = cols * 0.74;
  const cubeCy = rows * (0.48 + Math.sin(t * 0.5) * 0.06);
  const cubeScale = minDim * 0.42;
  const rX = t * 0.55;
  const rY = t * 0.8;
  const rZ = t * 0.35;

  const verts: Array<[number, number, number]> = [
    [-1, -1, -1],
    [1, -1, -1],
    [1, 1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [1, 1, 1],
    [-1, 1, 1],
  ];

  const edges: Array<[number, number]> = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
    [0, 6], [1, 7], // subtle internal diagonal struts
  ];

  const projected = verts.map(([vx, vy, vz]) => {
    // Rotate X
    const y1 = vy * Math.cos(rX) - vz * Math.sin(rX);
    const z1 = vy * Math.sin(rX) + vz * Math.cos(rX);
    // Rotate Y
    const x2 = vx * Math.cos(rY) + z1 * Math.sin(rY);
    const z2 = -vx * Math.sin(rY) + z1 * Math.cos(rY);
    // Rotate Z
    const x3 = x2 * Math.cos(rZ) - y1 * Math.sin(rZ);
    const y3 = x2 * Math.sin(rZ) + y1 * Math.cos(rZ);

    const depth = 4.2 + z2;
    const ooz = 1 / depth;
    return {
      x: cubeCx + x3 * cubeScale * 2.2 * ooz * 2.1,
      y: cubeCy - y3 * cubeScale * 1.15 * ooz * 2.1,
      ooz,
    };
  });

  for (let eIdx = 0; eIdx < edges.length; eIdx++) {
    const [a, b] = edges[eIdx];
    const p1 = projected[a];
    const p2 = projected[b];
    const steps = Math.max(12, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 1.2));
    const isDiagonal = eIdx >= 12;

    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const xp = Math.round(p1.x + (p2.x - p1.x) * f);
      const yp = Math.round(p1.y + (p2.y - p1.y) * f);
      if (xp < 0 || xp >= cols || yp < 0 || yp >= rows) continue;
      const ooz = p1.ooz + (p2.ooz - p1.ooz) * f;
      const idx = yp * cols + xp;
      if (ooz > zBuf[idx]) {
        zBuf[idx] = ooz;
        lumBuf[idx] = isDiagonal ? 3 : s === 0 || s === steps ? 10 : 7;
        kindBuf[idx] = isDiagonal ? 3 : 2;
      }
    }
  }

  // Draw character grid
  for (let y = 0; y < rows; y++) {
    const py = y * cellH + cellH * 0.8;
    const rowOff = y * cols;
    for (let x = 0; x < cols; x++) {
      const idx = rowOff + x;
      const lum = lumBuf[idx];
      if (lum <= 0) continue;

      const kind = kindBuf[idx];
      if (kind === 3) {
        ctx.fillStyle = accentTone;
      } else {
        const toneIdx = Math.min(
          tones.length - 1,
          Math.floor((lum / (GEO_CHARS.length - 1)) * tones.length)
        );
        ctx.fillStyle = tones[toneIdx];
      }
      ctx.fillText(GEO_CHARS[lum], x * cellW, py);
    }
  }
}

function drawFrame(now: number): void {
  if (!canvasEl || currentMode === 'off') return;
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const width = canvasEl.width;
  const height = canvasEl.height;

  ctx.clearRect(0, 0, width, height);

  const fontSize = Math.round(14 * dpr);
  const cellW = Math.round(9.5 * dpr);
  const cellH = Math.round(16 * dpr);
  const cols = Math.ceil(width / cellW);
  const rows = Math.ceil(height / cellH);

  ctx.font = `500 ${fontSize}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;
  ctx.textBaseline = 'alphabetic';

  const elapsedSec = (now - startTime) / 1000;

  if (currentMode === 'wave') {
    renderWave(ctx, cols, rows, cellW, cellH, elapsedSec);
  } else if (currentMode === 'geo') {
    renderGeometry(ctx, cols, rows, cellW, cellH, elapsedSec);
  }
}

function tick(now: number): void {
  if (currentMode === 'off') {
    rafId = null;
    return;
  }

  if (!document.hidden && now - lastFrameTime >= FRAME_INTERVAL_MS) {
    lastFrameTime = now;
    drawFrame(now);
  }
  rafId = window.requestAnimationFrame(tick);
}

function startLoop(): void {
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    // Render one subtle static frame when reduced motion is enabled
    drawFrame(performance.now());
    return;
  }
  if (rafId === null) {
    lastFrameTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }
}

function stopLoop(): void {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
}

export function initAnsiBackground(): AnsiBgMode {
  currentMode = getSavedAnsiMode();

  if (!canvasEl) {
    canvasEl = document.createElement('canvas');
    canvasEl.id = 'ansi-bg-canvas';
    canvasEl.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvasEl);

    window.addEventListener('resize', () => {
      resizeCanvas();
      if (currentMode !== 'off') {
        drawFrame(performance.now());
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && currentMode !== 'off') {
        lastFrameTime = 0;
      }
    });
  }

  startTime = performance.now();
  setAnsiMode(currentMode);
  return currentMode;
}
