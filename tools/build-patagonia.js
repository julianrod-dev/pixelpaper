#!/usr/bin/env node
/**
 * PixelPaper Reference 8-Bit Color-Cycling + 24h Multi-Palette Scene Compiler
 * Example: Patagonian Lake Cabin (640x360, exact 16:9, 256 colors, 10 cycles, 11 time-of-day keyframes).
 *
 * Usage:
 *   node tools/build-patagonia.js <input-16x9-image> [output-js] [--previews <dir>]
 *
 * Requirements: Node.js + ffmpeg in PATH (no Python/PIL dependencies).
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2);
if (args.length < 1 || args.includes("-h") || args.includes("--help")) {
  console.log(
    "Usage: node tools/build-patagonia.js <input-image> [output.js] [--previews <dir>]\n" +
    "Compiles a 16:9 midday pixel-art base image into a native 640x360 8-bit 24h color-cycling scene."
  );
  process.exit(args.length < 1 ? 1 : 0);
}

const INPUT_IMG = path.resolve(args[0]);
let OUT_JS = path.resolve(__dirname, "..", "app", "images", "extra", "PATAGONIA.js");
let PREVIEW_DIR = null;

for (let i = 1; i < args.length; i++) {
  if (args[i] === "--previews" && args[i + 1]) {
    PREVIEW_DIR = path.resolve(args[++i]);
  } else if (!args[i].startsWith("--")) {
    OUT_JS = path.resolve(args[i]);
  }
}

const W = 640;
const H = 360;

// Downscale input image cleanly to 640x360 raw RGB24 via ffmpeg
const tmpRgb = path.join(os.tmpdir(), `pixelpaper_build_${process.pid}.rgb`);
execFileSync("ffmpeg", [
  "-y", "-loglevel", "error",
  "-i", INPUT_IMG,
  "-vf", `scale=${W}:${H}:flags=area`,
  "-f", "rawvideo", "-pix_fmt", "rgb24",
  tmpRgb,
]);
const rgb = fs.readFileSync(tmpRgb);
fs.unlinkSync(tmpRgb);

if (rgb.length !== W * H * 3) {
  throw new Error(`Expected ${W * H * 3} bytes, got ${rgb.length}`);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function lerpRgb(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}
function mixRgb(c, target, amt) {
  return lerpRgb(c, target, clamp(amt, 0, 1));
}
function scaleRgb(c, rMul, gMul, bMul, rAdd = 0, gAdd = 0, bAdd = 0) {
  return [
    clamp(Math.round(c[0] * rMul + rAdd), 0, 255),
    clamp(Math.round(c[1] * gMul + gAdd), 0, 255),
    clamp(Math.round(c[2] * bMul + bAdd), 0, 255),
  ];
}
function luma(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}
function getPx(x, y) {
  const i = (y * W + x) * 3;
  return [rgb[i], rgb[i + 1], rgb[i + 2]];
}

const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
function bayer(x, y) {
  return BAYER4[y & 3][x & 3] / 16 - 0.5;
}
function bayer01(x, y) {
  return (BAYER4[y & 3][x & 3] + 0.5) / 16;
}

function hash2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}

function evalPolyline(pts, x) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const t = (x - x0) / Math.max(1e-6, x1 - x0);
      return y0 + (y1 - y0) * t;
    }
  }
  return pts[pts.length - 1][1];
}

// ---------------------------------------------------------------------------
// 1. SEMANTIC SEGMENTATION
// ---------------------------------------------------------------------------
const region = new Uint8Array(W * H);

const MOUNTAIN_CEILING = [
  [0, 114], [54, 108], [65, 98], [84, 128], [102, 116], [120, 122],
  [136, 70], [158, 92], [178, 86], [208, 52], [234, 96], [252, 114],
  [276, 102], [298, 116], [318, 110], [344, 140], [370, 136], [392, 125],
  [412, 142], [434, 135], [460, 122], [495, 138], [520, 132], [548, 152],
  [580, 140], [640, 145],
];

const skyVisited = new Uint8Array(W * H);
const queue = new Int32Array(W * H);
let qHead = 0, qTail = 0;

function isSkyOrCloudColor(x, y) {
  const ceilY = evalPolyline(MOUNTAIN_CEILING, x);
  if (y > ceilY + 8) return false;
  const [r, g, b] = getPx(x, y);
  if (b >= 175 && g >= 150 && (b - r) >= 24) return true;
  if (y <= ceilY && b >= 190 && g >= 186 && (b - r) >= 12) return true;
  const inCloudBand =
    y <= 55 ||
    (x <= 110 && y <= 92) ||
    (x >= 295 && x <= 515 && y <= 105) ||
    (x >= 460 && y <= 122);
  if (inCloudBand && y <= ceilY && b >= 188 && g >= 184 && r >= 164 && b >= r - 2) {
    return true;
  }
  return false;
}

for (let x = 0; x < W; x++) {
  if (isSkyOrCloudColor(x, 0)) {
    skyVisited[x] = 1;
    queue[qTail++] = x;
  }
}

while (qHead < qTail) {
  const idx = queue[qHead++];
  const x = idx % W;
  const y = (idx / W) | 0;
  const [r, g, b] = getPx(x, y);
  const diff = b - r;
  const lum = luma(r, g, b);
  const inTrueCloud =
    (y < 118 && lum > 196 && diff < 46) ||
    (y < 96 && lum > 186 && diff < 56 && x > 290) ||
    (y < 92 && lum > 188 && diff < 52 && x < 112);
  region[idx] = inTrueCloud ? 2 : 1;

  const dirs = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]];
  for (let d = 0; d < 4; d++) {
    const nx = dirs[d][0];
    const ny = dirs[d][1];
    if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
    const nIdx = ny * W + nx;
    if (skyVisited[nIdx]) continue;
    if (isSkyOrCloudColor(nx, ny)) {
      skyVisited[nIdx] = 1;
      queue[qTail++] = nIdx;
    }
  }
}

const SHORE_TOP = [
  [0, 247], [148, 247], [158, 244], [276, 243], [284, 240], [364, 240],
  [368, 250], [355, 256], [335, 266], [345, 273], [383, 278], [386, 282],
  [456, 282], [468, 285], [540, 285], [565, 287], [590, 294], [640, 296],
];
const BL_ROCKS = [
  [0, 326], [35, 326], [66, 336], [85, 344], [104, 343], [124, 350], [136, 360],
];
const BR_ROCKS = [
  [514, 360], [526, 347], [550, 342], [575, 336], [595, 329], [622, 324], [640, 320],
];

function isWaterColor(r, g, b) {
  if (b >= r + 2) return true;
  if (g >= r && b >= r - 5 && b >= 85) return true;
  return false;
}

function isDockOrRockExclusion(x, y) {
  if (x >= 311 && x <= 331 && y >= 261 && y <= 272) {
    const [r, g, b] = getPx(x, y);
    if (b < r + 14) return true;
  }
  if (x >= 382 && x <= 466 && y >= 263 && y <= 292) {
    const [r, g, b] = getPx(x, y);
    if (r > b + 4 || (r >= b - 2 && luma(r, g, b) < 95 && y < 289)) return true;
  }
  if (x >= 332 && x <= 386 && y >= 254 && y <= 277) {
    const [r, g, b] = getPx(x, y);
    if (b < r + 14) return true;
  }
  if (x >= 550 && x <= 640 && y >= 274 && y <= 298) {
    const [r, g, b] = getPx(x, y);
    if (b < r + 10 && y <= evalPolyline(SHORE_TOP, x) + 3) return true;
  }
  if (x <= 138 && y >= evalPolyline(BL_ROCKS, x) - 2) {
    const [r, g, b] = getPx(x, y);
    if (b < r + 14 || y >= evalPolyline(BL_ROCKS, x) + 4) return true;
  }
  if (x >= 512 && y >= evalPolyline(BR_ROCKS, x) - 2) {
    const [r, g, b] = getPx(x, y);
    if (b < r + 14 || y >= evalPolyline(BR_ROCKS, x) + 4) return true;
  }
  return false;
}

const isWater = new Uint8Array(W * H);
for (let y = 239; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const shore = evalPolyline(SHORE_TOP, x);
    if (y < shore) continue;
    if (isDockOrRockExclusion(x, y)) continue;
    const [r, g, b] = getPx(x, y);
    if (y >= shore + 5 || isWaterColor(r, g, b)) {
      isWater[y * W + x] = 1;
    }
  }
}

const distToLand = new Uint8Array(W * H);
for (let y = 239; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (!isWater[idx]) continue;
    let minD = 12;
    for (let dy = -6; dy <= 3; dy++) {
      const ny = y + dy;
      if (ny < 0 || ny >= H) continue;
      for (let dx = -5; dx <= 5; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= W) continue;
        if (!isWater[ny * W + nx]) {
          const d = Math.hypot(dx, dy);
          if (d < minD) minD = d;
        }
      }
    }
    distToLand[idx] = Math.min(255, Math.round(minD));
  }
}

for (let y = 239; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (!isWater[idx]) continue;
    region[idx] = (distToLand[idx] <= 2 && y >= 256) ? 13 : 10;
  }
}

function isWindowGlass(x, y, r, g, b) {
  const lum = luma(r, g, b);
  if (x >= 460 && x <= 466 && y >= 197 && y <= 205 && lum < 74) return true;
  if (x >= 451 && x <= 455 && y >= 226 && y <= 230 && lum < 64) return true;
  if (y >= 224 && y <= 237 && ((x >= 470 && x <= 474) || (x >= 479 && x <= 483)) && lum < 68) return true;
  if (x >= 505 && x <= 517 && y >= 223 && y <= 236 && lum < 86 && b >= r - 28) {
    if (x === 511 || y === 229 || y === 230) return false;
    return true;
  }
  return false;
}

function isInCabinZone(x, y) {
  if (x >= 418 && x <= 574 && y >= 176 && y <= 286) {
    const leftRoofY = 180 + Math.max(0, 460 - x) * 0.85;
    const rightRoofY = 180 + Math.max(0, x - 515) * 0.72;
    if (x >= 510 && x <= 525 && y >= 176 && y <= 202) return true;
    if (y >= Math.max(leftRoofY, rightRoofY) - 2) return true;
  }
  if (x >= 311 && x <= 466 && y >= 252 && y <= 292) return true;
  if (x <= 138 && y >= evalPolyline(BL_ROCKS, x) - 3) return true;
  if (x >= 512 && y >= evalPolyline(BR_ROCKS, x) - 3) return true;
  if (x >= 548 && x <= 640 && y >= 265 && y <= 306) return true;
  return false;
}

function isWarmLitSurround(x, y) {
  let warmth = 0;
  if (y >= 250 && y <= 284 && x >= 485 && x <= 572) {
    const d = Math.hypot((x - 531) / 38, (y - 267) / 16);
    if (d < 1.0) warmth = Math.max(warmth, Math.pow(1.0 - d, 1.15));
  }
  if (x >= 432 && x <= 488 && y >= 220 && y <= 255) {
    const d = Math.hypot((x - 468) / 30, (y - 234) / 22);
    if (d < 1.0) warmth = Math.max(warmth, Math.pow(1.0 - d, 1.1) * 0.92);
  }
  if (x >= 496 && x <= 527 && y >= 216 && y <= 248) {
    const d = Math.hypot((x - 511) / 18, (y - 230) / 17);
    if (d < 1.0) warmth = Math.max(warmth, Math.pow(1.0 - d, 1.15) * 0.9);
  }
  if (x >= 455 && x <= 472 && y >= 194 && y <= 210) {
    const d = Math.hypot((x - 463) / 9, (y - 201) / 9);
    if (d < 1.0) warmth = Math.max(warmth, Math.pow(1.0 - d, 1.2) * 0.85);
  }
  if (warmth <= 0.04) return false;
  return warmth > bayer01(x, y) * 0.96;
}

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (region[idx] !== 0) continue;
    const [r, g, b] = getPx(x, y);
    const lum = luma(r, g, b);

    if (isWindowGlass(x, y, r, g, b)) {
      region[idx] = 8;
      continue;
    }

    const isGreenish = g >= r - 3 && g >= b + 2 && lum < 165;
    const isDarkPine = g >= r - 2 && g >= b - 3 && lum < 92;
    const isRightPines = x >= 530 && y >= 94 && y <= 275 && (isGreenish || isDarkPine);
    const isLeftForest = x <= 375 && y >= 175 && y <= 255 && (isGreenish || isDarkPine);
    const isMidPines = x >= 355 && x <= 432 && y >= 176 && y <= 256 && (isGreenish || isDarkPine);
    const isRightBushes = x >= 565 && y >= 230 && y <= 286 && (isGreenish || isDarkPine);

    if (isRightPines || isLeftForest || isMidPines || isRightBushes) {
      if (!(x >= 425 && x <= 568 && y >= 198 && y <= 258 && r > g + 8)) {
        region[idx] = 5;
        continue;
      }
    }

    if (isInCabinZone(x, y)) {
      region[idx] = isWarmLitSurround(x, y) ? 7 : 6;
      continue;
    }

    const isSnow = (lum >= 160 && b >= r - 10) || (lum >= 142 && b > r + 10);
    region[idx] = isSnow ? 3 : 4;
  }
}

// ---------------------------------------------------------------------------
// 2. QUANTIZE STATIC BANKS
// ---------------------------------------------------------------------------
const pixels = new Uint8Array(W * H);
const dayPalette = new Array(256).fill(null).map(() => [0, 0, 0]);

function quantizeRegion(regId, startSlot, count) {
  const pts = [];
  for (let i = 0; i < W * H; i++) if (region[i] === regId) pts.push(i);
  if (pts.length === 0) return [];

  const sampleStep = Math.max(1, Math.floor(pts.length / 4000));
  const samples = [];
  for (let s = 0; s < pts.length; s += sampleStep) {
    const idx = pts[s] * 3;
    const r = rgb[idx], g = rgb[idx + 1], b = rgb[idx + 2];
    samples.push([r, g, b, luma(r, g, b)]);
  }
  samples.sort((a, b) => a[3] - b[3]);

  const centroids = [];
  for (let k = 0; k < count; k++) {
    const sIdx = Math.min(samples.length - 1, Math.floor(((k + 0.5) / count) * samples.length));
    centroids.push([samples[sIdx][0], samples[sIdx][1], samples[sIdx][2]]);
  }

  for (let iter = 0; iter < 12; iter++) {
    const sumR = new Float64Array(count);
    const sumG = new Float64Array(count);
    const sumB = new Float64Array(count);
    const cnt = new Int32Array(count);
    for (let s = 0; s < samples.length; s++) {
      const sr = samples[s][0], sg = samples[s][1], sb = samples[s][2];
      let bestK = 0, bestD = 1e18;
      for (let k = 0; k < count; k++) {
        const dr = sr - centroids[k][0];
        const dg = sg - centroids[k][1];
        const db = sb - centroids[k][2];
        const d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
        if (d < bestD) { bestD = d; bestK = k; }
      }
      sumR[bestK] += sr;
      sumG[bestK] += sg;
      sumB[bestK] += sb;
      cnt[bestK]++;
    }
    for (let k = 0; k < count; k++) {
      if (cnt[k] > 0) {
        centroids[k][0] = sumR[k] / cnt[k];
        centroids[k][1] = sumG[k] / cnt[k];
        centroids[k][2] = sumB[k] / cnt[k];
      }
    }
  }

  centroids.sort((a, b) => luma(a[0], a[1], a[2]) - luma(b[0], b[1], b[2]));
  const finalColors = centroids.map((c) => [
    clamp(Math.round(c[0]), 0, 255),
    clamp(Math.round(c[1]), 0, 255),
    clamp(Math.round(c[2]), 0, 255),
  ]);
  for (let k = 0; k < count; k++) dayPalette[startSlot + k] = finalColors[k];

  for (let p = 0; p < pts.length; p++) {
    const pi = pts[p];
    const x = pi % W;
    const y = (pi / W) | 0;
    const dOff = bayer(x, y) * 10;
    const sr = clamp(rgb[pi * 3] + dOff, 0, 255);
    const sg = clamp(rgb[pi * 3 + 1] + dOff, 0, 255);
    const sb = clamp(rgb[pi * 3 + 2] + dOff, 0, 255);

    let bestK = 0, bestD = 1e18;
    for (let k = 0; k < count; k++) {
      const dr = sr - finalColors[k][0];
      const dg = sg - finalColors[k][1];
      const db = sb - finalColors[k][2];
      const d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
      if (d < bestD) { bestD = d; bestK = k; }
    }
    pixels[pi] = startSlot + bestK;
  }
  return finalColors;
}

for (let k = 0; k < 16; k++) {
  dayPalette[k] = lerpRgb([78, 162, 214], [176, 224, 236], Math.pow(k / 15, 1.15));
}
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (region[idx] !== 1) continue;
    const [r, g, b] = getPx(x, y);
    const lumNorm = clamp((luma(r, g, b) - 140) / 72, 0, 1);
    const yNorm = clamp(y / 145, 0, 1);
    const t = clamp(lerp(yNorm, lumNorm, 0.42) + bayer(x, y) * (1 / 15), 0, 1);
    pixels[idx] = clamp(Math.round(t * 15), 0, 15);
  }
}

quantizeRegion(3, 36, 12);
quantizeRegion(4, 48, 12);
quantizeRegion(5, 60, 20);
quantizeRegion(6, 80, 28);
quantizeRegion(7, 108, 16);

// ---------------------------------------------------------------------------
// 3. ANIMATED COLOR-CYCLING BANKS
// ---------------------------------------------------------------------------

// Drifting Clouds (16..27)
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (region[idx] !== 2) continue;
    const [r, g, b] = getPx(x, y);
    const lum = luma(r, g, b);
    const basePhase = clamp((lum - 185) / 60, 0, 1) * 5.0;
    const flow = x * 0.14 + Math.sin(y * 0.18 + x * 0.03) * 1.4 + smoothNoise(x * 0.06, y * 0.12) * 3.0;
    const phase = (flow + basePhase + bayer(x, y) * 0.9) % 12;
    pixels[idx] = 16 + (((Math.floor(phase) % 12) + 12) % 12);
  }
}

// Cabin Windows (124..131)
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    if (region[idx] !== 8) continue;
    const ph = ((y * 0.8 + x * 0.35 + bayer(x, y) * 1.2) % 8 + 8) % 8;
    pixels[idx] = 124 + Math.floor(ph);
  }
}

// Phase-locked twin 24-color rolling lake waves (zero Bayer dither -> zero xBR "X" artifacts)
for (let y = 239; y < H; y++) {
  const depth = clamp((y - 239) / (H - 239), 0, 1);
  const perspY = Math.pow(depth + 0.012, 0.50) * 210.0;
  for (let x = 0; x < W; x++) {
    const idx = y * W + x;
    const reg = region[idx];
    if (reg !== 10 && reg !== 13) continue;

    const w1 = Math.sin(x * 0.021 + perspY * 0.035 + 0.5) * 4.4;
    const w2 = Math.sin(x * 0.043 - perspY * 0.048 + 2.3) * 2.8;
    const w3 = Math.sin(x * 0.079 + perspY * 0.062 + 4.1) * 1.4;
    const phase = perspY * 1.08 + x * 0.018 + w1 + w2 + w3;

    if (reg === 13) {
      const sh = phase * (16 / 24);
      pixels[idx] = 212 + (((Math.floor(sh) % 16) + 16) % 16);
      continue;
    }

    const env1 = Math.sin(x * 0.017 + perspY * 0.065 + 0.8) * Math.cos(x * 0.011 - perspY * 0.042 + 1.9);
    const env2 = Math.sin(x * 0.031 - perspY * 0.085 + 3.4) * 0.55;
    const sunlitCrestZone = (env1 + env2) > 0.08;
    const slot = ((Math.floor(phase) % 24) + 24) % 24;
    pixels[idx] = (sunlitCrestZone ? 164 : 188) + slot;
  }
}

// ---------------------------------------------------------------------------
// 4. PIXEL-ART ANIMATED OVERLAYS
// ---------------------------------------------------------------------------

// Campfire Flames (132..145)
for (let y = 249; y <= 268; y++) {
  for (let x = 523; x <= 539; x++) {
    const dy = (267 - y) / 16.0;
    if (dy < 0 || dy > 1.1) continue;
    const sway = Math.sin(dy * 5.2) * 1.3;
    const halfWidth = Math.max(0.5, (1 - Math.pow(dy, 0.85)) * 6.5 + Math.sin(dy * 8.5) * 0.9);
    const dx = Math.abs(x - (531 + sway));
    if (dx <= halfWidth) {
      const edgeFade = dx / Math.max(0.5, halfWidth);
      if (edgeFade > 0.78 && bayer(x, y) > 0.08) continue;
      const phase = ((268 - y) * 1.15 + Math.abs(x - 531) * 0.45 + bayer(x, y) * 1.0) % 14;
      pixels[y * W + x] = 132 + (((Math.floor(phase) % 14) + 14) % 14);
    }
  }
}
for (const [sx, sy, slot] of [[530, 247, 2], [533, 245, 5], [529, 243, 8], [534, 241, 11]]) {
  pixels[sy * W + sx] = 132 + slot;
}

// Chimney Smoke Plume (146..155)
for (let y = 128; y <= 176; y++) {
  const t = (176 - y) / 48.0;
  const cx = 517 + Math.pow(t, 1.32) * 20 + Math.sin(t * 6.5) * 2.6;
  const radius = 2.0 + t * 4.8;
  for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x++) {
    if (x < 0 || x >= W) continue;
    const dist = Math.abs(x - cx) / radius;
    if (dist > 1.0) continue;
    const puff = 0.74 + 0.26 * Math.sin(t * 14.0 + x * 0.25);
    const density = (1.0 - dist * dist) * (1.0 - t * 0.68) * puff;
    if (density < bayer01(x, y) * 0.88) continue;
    const phase = ((176 - y) * 0.55 + Math.sin(x * 0.25) * 0.7) % 10;
    pixels[y * W + x] = 146 + (((Math.floor(phase) % 10) + 10) % 10);
  }
}

// Twinkling Stars (28..35)
for (let y = 4; y <= 92; y++) {
  for (let x = 6; x < W - 6; x++) {
    if (region[y * W + x] !== 1) continue;
    if (y > 68 && hash2(x * 3, y * 5) > 0.35) continue;
    const h = hash2(x * 13 + 7, y * 29 + 11);
    if (h > 0.9968) {
      const slot = Math.floor(hash2(x + 101, y + 203) * 8) & 7;
      pixels[y * W + x] = 28 + slot;
      if (h > 0.9993 && x + 1 < W && region[y * W + x + 1] === 1) {
        pixels[y * W + x + 1] = 28 + ((slot + 1) & 7);
      }
    }
  }
}

// Fireflies (156..163)
const fireflySeeds = [
  [35, 224], [62, 232], [88, 228], [116, 236], [148, 232], [188, 235],
  [372, 238], [408, 232], [568, 256], [588, 266], [608, 258], [624, 270],
  [580, 240], [602, 246], [420, 250], [556, 268],
];
for (let i = 0; i < fireflySeeds.length; i++) {
  const [fx, fy] = fireflySeeds[i];
  const offsets = [[0, 0], [1, -1], [2, 0], [1, 1]];
  for (let s = 0; s < offsets.length; s++) {
    const px = fx + offsets[s][0];
    const py = fy + offsets[s][1];
    if (px >= 0 && px < W && py >= 0 && py < H && region[py * W + px] === 5) {
      pixels[py * W + px] = 156 + ((i * 3 + s) & 7);
    }
  }
}

// Dawn Low Mist (248..255)
for (let y = 240; y <= 247; y++) {
  const vy = 1.0 - Math.abs(y - 243) / 4.8;
  if (vy <= 0) continue;
  for (let x = 220; x <= 368; x++) {
    if (!isWater[y * W + x]) continue;
    const vx = Math.sin(clamp((x - 220) / 148, 0, 1) * Math.PI);
    const wisp = smoothNoise(x * 0.032, y * 0.35);
    if (vy * vx * wisp > 0.28) {
      const ph = ((x * 0.14 + smoothNoise(x * 0.06, y * 0.2) * 2.2) % 8 + 8) % 8;
      pixels[y * W + x] = 248 + Math.floor(ph);
    }
  }
}

// ---------------------------------------------------------------------------
// 5. 24-HOUR PALETTE GENERATOR
// ---------------------------------------------------------------------------
function fillLakeWaveBank(pal, start, len, trough, body, slope, crest, crestSharpness = 5.5, crestAmt = 0.72) {
  for (let k = 0; k < len; k++) {
    const ang = (k / len) * Math.PI * 2;
    const swell = 0.5 + 0.5 * Math.sin(ang - 0.35 * Math.sin(ang));
    let c = swell < 0.52
      ? lerpRgb(trough, body, swell / 0.52)
      : lerpRgb(body, slope, (swell - 0.52) / 0.48);
    const crestPeak = Math.pow(Math.max(0, Math.sin(ang - 0.15)), crestSharpness);
    pal[start + k] = lerpRgb(c, crest, crestPeak * crestAmt);
  }
}

function buildTimePalette(spec) {
  const pal = new Array(256);

  for (let k = 0; k < 16; k++) {
    const t = k / 15;
    pal[k] = t < 0.55
      ? lerpRgb(spec.skyTop, spec.skyMid, t / 0.55)
      : lerpRgb(spec.skyMid, spec.skyHorizon, (t - 0.55) / 0.45);
  }

  for (let k = 0; k < 12; k++) {
    const s = 0.5 + 0.5 * Math.sin((k / 12) * Math.PI * 2);
    pal[16 + k] = lerpRgb(spec.cloudShadow, spec.cloudLit, s);
  }

  for (let k = 0; k < 8; k++) {
    const skyBg = lerpRgb(spec.skyTop, spec.skyMid, 0.28);
    if (spec.starVis <= 0.01) {
      pal[28 + k] = skyBg;
    } else {
      const twinkle = [0.0, 0.12, 0.45, 1.0, 0.35, 0.0, 0.72, 0.15][k];
      const starCol = k === 6 ? [255, 236, 195] : [225, 240, 255];
      pal[28 + k] = lerpRgb(skyBg, starCol, twinkle * spec.starVis);
    }
  }

  for (let k = 0; k < 12; k++) {
    const base = dayPalette[36 + k];
    const t = k / 11;
    let c = scaleRgb(base, spec.snowMul[0], spec.snowMul[1], spec.snowMul[2], spec.snowAdd[0], spec.snowAdd[1], spec.snowAdd[2]);
    if (spec.alpenglow > 0) c = mixRgb(c, spec.alpenglowCol, spec.alpenglow * Math.pow(t, 1.2));
    pal[36 + k] = c;
  }

  for (let k = 0; k < 12; k++) {
    const base = dayPalette[48 + k];
    const t = k / 11;
    let c = scaleRgb(base, spec.rockMul[0], spec.rockMul[1], spec.rockMul[2], spec.rockAdd[0], spec.rockAdd[1], spec.rockAdd[2]);
    if (spec.alpenglow > 0) c = mixRgb(c, spec.alpenglowCol, spec.alpenglow * 0.45 * Math.pow(t, 1.6));
    pal[48 + k] = c;
  }

  for (let k = 0; k < 20; k++) {
    const base = dayPalette[60 + k];
    pal[60 + k] = scaleRgb(base, spec.pineMul[0], spec.pineMul[1], spec.pineMul[2], spec.pineAdd[0], spec.pineAdd[1], spec.pineAdd[2]);
  }

  for (let k = 0; k < 28; k++) {
    const base = dayPalette[80 + k];
    pal[80 + k] = scaleRgb(base, spec.cabinMul[0], spec.cabinMul[1], spec.cabinMul[2], spec.cabinAdd[0], spec.cabinAdd[1], spec.cabinAdd[2]);
  }

  for (let k = 0; k < 16; k++) {
    const base = dayPalette[108 + k];
    let c = scaleRgb(base, spec.cabinMul[0], spec.cabinMul[1], spec.cabinMul[2], spec.cabinAdd[0], spec.cabinAdd[1], spec.cabinAdd[2]);
    if (spec.fireGlow > 0) {
      const lumT = clamp(luma(base[0], base[1], base[2]) / 185, 0.22, 1.0);
      const warmTarget = [
        clamp(Math.round(base[0] * 1.05 + 48 * lumT), 0, 255),
        clamp(Math.round(base[1] * 0.68 + 18 * lumT), 0, 255),
        clamp(Math.round(base[2] * 0.34 + 4), 0, 255),
      ];
      c = mixRgb(c, warmTarget, spec.fireGlow * 0.62);
    }
    pal[108 + k] = c;
  }

  for (let k = 0; k < 8; k++) {
    const s = 0.5 + 0.5 * Math.sin((k / 8) * Math.PI * 2);
    const coolGlass = lerpRgb(spec.glassLow, spec.glassHigh, s);
    const warmGlow = lerpRgb([218, 128, 36], [255, 226, 134], s);
    pal[124 + k] = lerpRgb(coolGlass, warmGlow, spec.windowGlow);
  }

  for (let k = 0; k < 14; k++) {
    const ang = (k / 14) * Math.PI * 2;
    const s = 0.5 + 0.5 * Math.sin(ang);
    const tip = Math.pow(Math.max(0, Math.sin(ang + 0.4)), 3);
    const dayFlame = lerpRgb([138, 80, 44], [228, 168, 84], s);
    let nightFlame = lerpRgb([165, 36, 12], [255, 148, 24], s);
    nightFlame = lerpRgb(nightFlame, [255, 244, 178], tip * 0.85);
    pal[132 + k] = lerpRgb(dayFlame, nightFlame, spec.fireGlow);
  }

  for (let k = 0; k < 10; k++) {
    const s = 0.5 + 0.5 * Math.sin((k / 10) * Math.PI * 2);
    pal[146 + k] = lerpRgb(spec.smokeLow, spec.smokeHigh, s);
  }

  const darkPineRef = scaleRgb([44, 66, 44], spec.pineMul[0], spec.pineMul[1], spec.pineMul[2], spec.pineAdd[0], spec.pineAdd[1], spec.pineAdd[2]);
  for (let k = 0; k < 8; k++) {
    if (spec.fireflyVis <= 0.01) {
      pal[156 + k] = darkPineRef;
    } else {
      const pulse = [0.0, 0.0, 0.25, 0.85, 1.0, 0.4, 0.0, 0.0][k];
      pal[156 + k] = lerpRgb(darkPineRef, [245, 232, 118], pulse * spec.fireflyVis);
    }
  }

  const lakeTrough = lerpRgb(spec.waveNear[0], spec.waveMid[0], 0.55);
  const lakeBody   = spec.waveMid[1];
  const lakeSlope  = lerpRgb(spec.waveMid[1], spec.waveMid[2], 0.72);
  const lakeCrest  = lerpRgb(spec.waveMid[2], spec.waveMid[3], 0.68);
  const calmSlope  = lerpRgb(spec.waveMid[1], spec.waveMid[2], 0.35);

  fillLakeWaveBank(pal, 164, 24, lakeTrough, lakeBody, lakeSlope, lakeCrest, 6.0, 0.52);
  fillLakeWaveBank(pal, 188, 24, lakeTrough, lakeBody, calmSlope, lakeSlope, 6.0, 0.20);
  fillLakeWaveBank(
    pal, 212, 16,
    scaleRgb(spec.waveNear[0], 0.78, 0.82, 0.85),
    scaleRgb(spec.waveNear[1], 0.80, 0.84, 0.86),
    scaleRgb(spec.waveMid[1], 0.82, 0.86, 0.88),
    scaleRgb(spec.waveMid[2], 0.84, 0.88, 0.90),
    7.0, 0.22
  );
  for (let k = 228; k < 248; k++) pal[k] = lakeBody;

  for (let k = 0; k < 8; k++) {
    const s = 0.5 + 0.5 * Math.sin((k / 8) * Math.PI * 2);
    const waterRef = lerpRgb(spec.waveFar[1], spec.waveFar[2], s * 0.5);
    const mistCol = lerpRgb(spec.mistLow, spec.mistHigh, s);
    pal[248 + k] = lerpRgb(waterRef, mistCol, spec.mistVis * 0.72);
  }

  return pal;
}

const KEYFRAMES = {
  night: {
    skyTop: [10, 16, 36], skyMid: [18, 28, 58], skyHorizon: [30, 44, 78],
    cloudShadow: [22, 34, 62], cloudLit: [52, 68, 102],
    starVis: 1.0, fireflyVis: 0.92, mistVis: 0.15,
    mistLow: [34, 48, 74], mistHigh: [56, 74, 104],
    snowMul: [0.34, 0.42, 0.62], snowAdd: [6, 10, 22], alpenglow: 0.0, alpenglowCol: [0, 0, 0],
    rockMul: [0.24, 0.30, 0.48], rockAdd: [4, 7, 16],
    pineMul: [0.20, 0.28, 0.42], pineAdd: [2, 5, 12],
    cabinMul: [0.26, 0.31, 0.46], cabinAdd: [4, 6, 14],
    fireGlow: 1.0, windowGlow: 1.0,
    glassLow: [18, 26, 44], glassHigh: [28, 40, 62],
    smokeLow: [28, 38, 66], smokeHigh: [74, 88, 118],
    waveFar:  [[18, 32, 60], [28, 46, 80], [44, 66, 104], [88, 114, 152]],
    waveMid:  [[12, 24, 48], [22, 38, 68], [36, 58, 92],  [82, 108, 144]],
    waveNear: [[8, 18, 38],  [16, 30, 56], [30, 50, 82],  [76, 102, 138]],
  },
  predawn: {
    skyTop: [26, 34, 74], skyMid: [66, 62, 108], skyHorizon: [148, 96, 118],
    cloudShadow: [64, 58, 96], cloudLit: [176, 118, 136],
    starVis: 0.45, fireflyVis: 0.35, mistVis: 0.65,
    mistLow: [108, 106, 134], mistHigh: [164, 144, 158],
    snowMul: [0.52, 0.50, 0.70], snowAdd: [18, 12, 24], alpenglow: 0.35, alpenglowCol: [216, 134, 152],
    rockMul: [0.38, 0.38, 0.56], rockAdd: [12, 10, 22],
    pineMul: [0.32, 0.38, 0.50], pineAdd: [6, 8, 16],
    cabinMul: [0.40, 0.40, 0.54], cabinAdd: [10, 8, 16],
    fireGlow: 0.72, windowGlow: 0.78,
    glassLow: [28, 36, 54], glassHigh: [44, 54, 76],
    smokeLow: [82, 86, 118], smokeHigh: [148, 134, 152],
    waveFar:  [[44, 58, 92], [68, 76, 108], [102, 96, 126], [164, 132, 148]],
    waveMid:  [[30, 46, 76], [48, 66, 96],  [76, 88, 116],  [146, 122, 140]],
    waveNear: [[20, 36, 62], [36, 54, 82],  [62, 78, 104],  [132, 114, 134]],
  },
  dawn: {
    skyTop: [54, 86, 148], skyMid: [138, 124, 162], skyHorizon: [244, 168, 134],
    cloudShadow: [136, 116, 146], cloudLit: [252, 202, 168],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.78,
    mistLow: [162, 164, 180], mistHigh: [224, 198, 186],
    snowMul: [0.84, 0.76, 0.84], snowAdd: [24, 12, 12], alpenglow: 0.75, alpenglowCol: [255, 178, 148],
    rockMul: [0.64, 0.58, 0.68], rockAdd: [18, 10, 14],
    pineMul: [0.58, 0.64, 0.66], pineAdd: [10, 8, 10],
    cabinMul: [0.74, 0.66, 0.66], cabinAdd: [14, 8, 6],
    fireGlow: 0.30, windowGlow: 0.30,
    glassLow: [34, 46, 62], glassHigh: [56, 70, 88],
    smokeLow: [142, 140, 162], smokeHigh: [222, 196, 184],
    waveFar:  [[74, 106, 134], [108, 132, 154], [156, 156, 168], [238, 196, 176]],
    waveMid:  [[50, 86, 112],  [78, 116, 138],  [118, 144, 160], [222, 186, 168]],
    waveNear: [[36, 70, 96],   [60, 98, 122],   [96, 128, 146],  [206, 178, 164]],
  },
  sunrise: {
    skyTop: [68, 128, 194], skyMid: [134, 176, 208], skyHorizon: [252, 212, 162],
    cloudShadow: [168, 184, 206], cloudLit: [255, 238, 204],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.48,
    mistLow: [176, 204, 210], mistHigh: [236, 232, 214],
    snowMul: [0.98, 0.92, 0.90], snowAdd: [10, 6, 0], alpenglow: 0.38, alpenglowCol: [255, 218, 166],
    rockMul: [0.88, 0.84, 0.82], rockAdd: [10, 6, 2],
    pineMul: [0.84, 0.88, 0.80], pineAdd: [6, 4, 0],
    cabinMul: [0.96, 0.90, 0.80], cabinAdd: [8, 4, 0],
    fireGlow: 0.10, windowGlow: 0.06,
    glassLow: [36, 52, 66], glassHigh: [62, 82, 98],
    smokeLow: [166, 192, 206], smokeHigh: [232, 228, 218],
    waveFar:  [[78, 138, 162], [110, 166, 184], [156, 198, 206], [244, 234, 210]],
    waveMid:  [[54, 116, 140], [82, 148, 168],  [124, 182, 194], [228, 228, 212]],
    waveNear: [[38, 96, 120],  [64, 128, 150],  [102, 164, 180], [212, 224, 214]],
  },
  morning: {
    skyTop: [74, 152, 210], skyMid: [118, 190, 224], skyHorizon: [188, 228, 236],
    cloudShadow: [184, 214, 228], cloudLit: [246, 250, 250],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.14,
    mistLow: [164, 208, 216], mistHigh: [212, 234, 238],
    snowMul: [1.0, 1.0, 1.0], snowAdd: [0, 0, 0], alpenglow: 0.0, alpenglowCol: [0, 0, 0],
    rockMul: [0.98, 0.98, 1.0], rockAdd: [0, 0, 0],
    pineMul: [0.96, 0.99, 0.98], pineAdd: [0, 0, 0],
    cabinMul: [0.98, 0.98, 0.98], cabinAdd: [0, 0, 0],
    fireGlow: 0.0, windowGlow: 0.0,
    glassLow: [34, 48, 58], glassHigh: [56, 76, 88],
    smokeLow: [164, 202, 218], smokeHigh: [226, 238, 242],
    waveFar:  [[74, 146, 170], [104, 174, 194], [146, 204, 218], [218, 242, 246]],
    waveMid:  [[50, 122, 146], [78, 154, 176],  [118, 186, 202], [204, 234, 240]],
    waveNear: [[34, 98, 124],  [58, 132, 156],  [96, 166, 186],  [188, 226, 236]],
  },
  noon: {
    skyTop: [78, 162, 216], skyMid: [118, 194, 226], skyHorizon: [178, 226, 238],
    cloudShadow: [188, 220, 234], cloudLit: [248, 252, 254],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.0,
    mistLow: [164, 208, 216], mistHigh: [212, 234, 238],
    snowMul: [1.02, 1.02, 1.02], snowAdd: [0, 0, 0], alpenglow: 0.0, alpenglowCol: [0, 0, 0],
    rockMul: [1.0, 1.0, 1.0], rockAdd: [0, 0, 0],
    pineMul: [1.0, 1.0, 1.0], pineAdd: [0, 0, 0],
    cabinMul: [1.0, 1.0, 1.0], cabinAdd: [0, 0, 0],
    fireGlow: 0.0, windowGlow: 0.0,
    glassLow: [34, 48, 58], glassHigh: [56, 76, 88],
    smokeLow: [168, 204, 220], smokeHigh: [230, 242, 246],
    waveFar:  [[76, 150, 174], [108, 178, 198], [150, 208, 222], [224, 246, 250]],
    waveMid:  [[50, 126, 152], [80, 158, 180],  [122, 190, 208], [210, 238, 244]],
    waveNear: [[34, 100, 128], [60, 136, 160],  [98, 170, 190],  [196, 230, 240]],
  },
  afternoon: {
    skyTop: [72, 146, 204], skyMid: [122, 182, 216], skyHorizon: [212, 224, 214],
    cloudShadow: [184, 206, 218], cloudLit: [252, 246, 232],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.0,
    mistLow: [176, 198, 202], mistHigh: [224, 224, 214],
    snowMul: [1.02, 0.98, 0.93], snowAdd: [4, 2, 0], alpenglow: 0.14, alpenglowCol: [255, 224, 180],
    rockMul: [1.02, 0.96, 0.88], rockAdd: [4, 2, 0],
    pineMul: [0.98, 0.96, 0.86], pineAdd: [4, 2, 0],
    cabinMul: [1.04, 0.96, 0.84], cabinAdd: [6, 2, 0],
    fireGlow: 0.06, windowGlow: 0.0,
    glassLow: [34, 46, 56], glassHigh: [56, 74, 84],
    smokeLow: [168, 194, 208], smokeHigh: [232, 234, 226],
    waveFar:  [[74, 140, 164], [108, 168, 186], [154, 198, 206], [236, 238, 228]],
    waveMid:  [[50, 118, 142], [80, 148, 168],  [124, 180, 192], [222, 230, 222]],
    waveNear: [[34, 94, 118],  [60, 126, 148],  [100, 162, 178], [208, 222, 218]],
  },
  golden: {
    skyTop: [62, 102, 168], skyMid: [158, 134, 154], skyHorizon: [252, 182, 114],
    cloudShadow: [154, 122, 138], cloudLit: [255, 212, 148],
    starVis: 0.0, fireflyVis: 0.0, mistVis: 0.0,
    mistLow: [164, 142, 142], mistHigh: [232, 192, 152],
    snowMul: [1.0, 0.84, 0.72], snowAdd: [18, 6, 0], alpenglow: 0.65, alpenglowCol: [255, 168, 102],
    rockMul: [0.92, 0.74, 0.64], rockAdd: [16, 4, 0],
    pineMul: [0.80, 0.74, 0.56], pineAdd: [12, 4, 0],
    cabinMul: [1.02, 0.80, 0.58], cabinAdd: [14, 4, 0],
    fireGlow: 0.32, windowGlow: 0.25,
    glassLow: [38, 44, 56], glassHigh: [68, 70, 82],
    smokeLow: [152, 136, 148], smokeHigh: [234, 198, 166],
    waveFar:  [[74, 104, 128], [116, 128, 142], [174, 156, 148], [250, 206, 154]],
    waveMid:  [[50, 84, 108],  [86, 112, 128],  [136, 140, 140], [240, 194, 146]],
    waveNear: [[36, 66, 88],   [64, 94, 112],   [110, 124, 130], [228, 182, 138]],
  },
  sunset: {
    skyTop: [46, 52, 114], skyMid: [148, 76, 116], skyHorizon: [252, 126, 78],
    cloudShadow: [112, 62, 98], cloudLit: [255, 154, 102],
    starVis: 0.08, fireflyVis: 0.18, mistVis: 0.04,
    mistLow: [126, 86, 112], mistHigh: [204, 124, 112],
    snowMul: [0.82, 0.58, 0.64], snowAdd: [28, 4, 12], alpenglow: 0.85, alpenglowCol: [255, 124, 88],
    rockMul: [0.64, 0.44, 0.56], rockAdd: [18, 2, 10],
    pineMul: [0.46, 0.44, 0.48], pineAdd: [10, 2, 8],
    cabinMul: [0.68, 0.50, 0.48], cabinAdd: [14, 4, 4],
    fireGlow: 0.78, windowGlow: 0.82,
    glassLow: [34, 34, 52], glassHigh: [58, 52, 74],
    smokeLow: [108, 72, 108], smokeHigh: [204, 142, 130],
    waveFar:  [[56, 62, 100], [98, 78, 112], [158, 102, 114], [248, 158, 112]],
    waveMid:  [[36, 50, 82],  [68, 68, 98],  [118, 88, 108],  [234, 144, 106]],
    waveNear: [[24, 36, 64],  [48, 56, 84],  [88, 74, 98],    [214, 132, 102]],
  },
  dusk: {
    skyTop: [22, 30, 68], skyMid: [58, 48, 96], skyHorizon: [142, 74, 96],
    cloudShadow: [46, 42, 78], cloudLit: [146, 86, 108],
    starVis: 0.55, fireflyVis: 0.68, mistVis: 0.08,
    mistLow: [62, 58, 92], mistHigh: [114, 84, 108],
    snowMul: [0.50, 0.48, 0.68], snowAdd: [14, 6, 20], alpenglow: 0.30, alpenglowCol: [198, 102, 124],
    rockMul: [0.36, 0.36, 0.54], rockAdd: [8, 6, 18],
    pineMul: [0.28, 0.34, 0.46], pineAdd: [4, 5, 14],
    cabinMul: [0.38, 0.36, 0.48], cabinAdd: [8, 5, 12],
    fireGlow: 0.95, windowGlow: 0.96,
    glassLow: [22, 28, 46], glassHigh: [36, 44, 66],
    smokeLow: [54, 54, 86], smokeHigh: [116, 94, 118],
    waveFar:  [[32, 42, 76], [56, 58, 94], [92, 76, 108], [158, 106, 124]],
    waveMid:  [[22, 34, 62], [40, 48, 80], [68, 66, 96],  [136, 96, 116]],
    waveNear: [[14, 24, 48], [28, 38, 66], [50, 56, 84],  [118, 88, 110]],
  },
  twilight: {
    skyTop: [14, 22, 48], skyMid: [28, 38, 74], skyHorizon: [58, 62, 102],
    cloudShadow: [30, 40, 72], cloudLit: [74, 82, 118],
    starVis: 0.85, fireflyVis: 0.88, mistVis: 0.12,
    mistLow: [44, 56, 86], mistHigh: [74, 86, 116],
    snowMul: [0.40, 0.46, 0.66], snowAdd: [8, 10, 22], alpenglow: 0.0, alpenglowCol: [0, 0, 0],
    rockMul: [0.28, 0.34, 0.52], rockAdd: [6, 8, 18],
    pineMul: [0.23, 0.30, 0.44], pineAdd: [3, 6, 13],
    cabinMul: [0.30, 0.34, 0.48], cabinAdd: [5, 7, 14],
    fireGlow: 1.0, windowGlow: 1.0,
    glassLow: [18, 26, 44], glassHigh: [28, 40, 62],
    smokeLow: [36, 48, 78], smokeHigh: [86, 98, 128],
    waveFar:  [[22, 36, 68], [38, 54, 90], [60, 78, 116], [108, 126, 162]],
    waveMid:  [[16, 28, 56], [28, 46, 78], [48, 68, 104], [96, 118, 152]],
    waveNear: [[10, 20, 42], [20, 36, 64], [38, 56, 90],  [86, 108, 144]],
  },
};

const CYCLES = [
  { reverse: 0, rate: 170,  low: 16,  high: 27  },
  { reverse: 0, rate: 340,  low: 28,  high: 35  },
  { reverse: 3, rate: 260,  low: 124, high: 131 },
  { reverse: 0, rate: 1480, low: 132, high: 145 },
  { reverse: 0, rate: 520,  low: 146, high: 155 },
  { reverse: 0, rate: 460,  low: 156, high: 163 },
  { reverse: 0, rate: 780,  low: 164, high: 187 },
  { reverse: 0, rate: 780,  low: 188, high: 211 },
  { reverse: 0, rate: 520,  low: 212, high: 227 },
  { reverse: 0, rate: 210,  low: 248, high: 255 },
];

const builtPalettes = {};
for (const [name, spec] of Object.entries(KEYFRAMES)) {
  builtPalettes[name] = { colors: buildTimePalette(spec), cycles: CYCLES };
}

const TIMELINE = {
  "0": "night", "18000": "night", "21600": "predawn", "24300": "dawn",
  "27000": "sunrise", "32400": "morning", "45000": "noon",
  "57600": "afternoon", "66600": "golden", "70200": "sunset",
  "73800": "dusk", "77400": "twilight", "81000": "night",
};

const sceneObj = {
  base: {
    filename: "PATAGONIA",
    width: W,
    height: H,
    colors: builtPalettes.noon.colors,
    cycles: CYCLES,
    pixels: Array.from(pixels),
  },
  palettes: builtPalettes,
  timeline: TIMELINE,
};

fs.mkdirSync(path.dirname(OUT_JS), { recursive: true });
fs.writeFileSync(OUT_JS, `window.__PP_EXTRA_SCENE = ${JSON.stringify(sceneObj)};\n`, "utf8");

const animSlot = new Uint8Array(256);
for (const c of CYCLES) for (let i = c.low; i <= c.high; i++) animSlot[i] = 1;
let animCount = 0;
for (let i = 0; i < pixels.length; i++) if (animSlot[pixels[i]]) animCount++;
console.log(
  `Compiled ${OUT_JS} (${(fs.statSync(OUT_JS).size / 1024).toFixed(1)} KB) — ` +
  `${W}x${H}, ${CYCLES.length} cycles, ${animCount}/${W * H} animated pixels (${((animCount / (W * H)) * 100).toFixed(1)}%)`
);

if (PREVIEW_DIR) {
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  for (const key of ["dawn", "noon", "sunset", "night"]) {
    const pal = builtPalettes[key].colors;
    const out = Buffer.alloc(W * H * 3);
    for (let i = 0; i < W * H; i++) {
      const c = pal[pixels[i]];
      out[i * 3] = c[0];
      out[i * 3 + 1] = c[1];
      out[i * 3 + 2] = c[2];
    }
    const rawPath = path.join(PREVIEW_DIR, `preview_${key}.rgb`);
    const pngPath = path.join(PREVIEW_DIR, `preview_${key}.png`);
    fs.writeFileSync(rawPath, out);
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-i", rawPath,
      "-frames:v", "1", pngPath,
    ]);
    fs.unlinkSync(rawPath);
  }
  console.log(`Wrote 24h previews to ${PREVIEW_DIR}`);
}
