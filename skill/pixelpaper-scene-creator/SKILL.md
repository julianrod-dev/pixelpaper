---
name: pixelpaper-scene-creator
description: >-
  Design, compile, visually verify, and integrate original Mark Ferrari-style
  8-bit color-cycling pixel art wallpapers with native 24-hour multi-palette
  lighting for PixelPaper. Use this skill whenever the user asks to create,
  generate, paint, or iterate on a new animated pixel art landscape, color-cycling
  scene, 24h Living Worlds-style wallpaper, or custom aspect-ratio scene for
  PixelPaper.
---

# PixelPaper 8-Bit Color-Cycling Scene Creator

Create original **Mark Ferrari / Deluxe Paint-style 8-bit indexed color-cycling landscapes** with **native 24-hour multi-palette day/night lighting** (`window.__PP_EXTRA_SCENE = { base, palettes, timeline }`) that run natively inside **PixelPaper** at the exact aspect ratio of the user's monitors.

---

## 1. End-to-End Creation Workflow

Follow these 6 steps in order. Never skip visual inspection before deploying.

### Step 1 — Clarify Theme & Match Monitor Aspect Ratio
1. Inspect connected monitors (e.g. `hyprctl monitors` on Hyprland, or ask the user) to pick an **exact integer divisor** of their native resolution:
   - **16:9** (`1920×1080`, `2560×1440`, `3840×2160`) → **`640×360`** (`×3`, `×4`, `×6` exact integer scale — zero crop, zero distortion).
   - **16:10** (`1920×1200`, `2560×1600`) → **`640×400`**.
   - **21:9** (`2560×1080`, `3440×1440`) → **`640×270`** or **`854×360`**.
   - **4:3** (classic Living Worlds) → **`640×480`**.
2. Confirm the landscape theme, animated elements (waves/waterfall/river, clouds, fire/lanterns, windows, smoke, rain/snow, stars, fireflies, dawn mist), and whether the user wants a **full 24h native timeline** (recommended) or a single time of day.

### Step 2 — Generate a Clean Midday Daylight Pixel-Art Base
Use the `image-generator` subagent to paint the static artistic composition first:
- **Always request crisp midday daylight** with clean neutral local colors (never pre-baked sunset orange or pitch-black night). Relighting a neutral daylight painting across 11–12 time-of-day palettes produces vastly cleaner dawn, noon, sunset, and night results.
- **Specify exact style:** Authentic 1990s retro 8-bit/16-bit Deluxe Paint pixel art inspired by Mark Ferrari (*Living Worlds*, *Loom*, *Monkey Island*), crisp pixel clusters, painterly depth, no text, no borders, no UI, no people.
- **Specify exact composition & aspect ratio** (`16:9`, etc.) and reserve open space for animated areas (e.g., open sky in top ~35–40%, shoreline around ~62%, open water in bottom ~35–38%).
- **Water note:** If the user wants **rolling waves** instead of reflections, tell `image-generator` to keep the water calm/open (we replace the entire water surface procedurally with artifact-free color-cycling waves anyway).

### Step 3 — Downscale, Grid-Inspect & Measure Exact Landmarks
Downscale the generated base image cleanly to `W×H` raw RGB24 using `ffmpeg` (zero Python PIL needed; Node.js processes raw RGB24 buffers in < 200 ms):

```bash
ffmpeg -y -i <base_image> -vf "scale=640:360:flags=area" -f rawvideo -pix_fmt rgb24 scratch/scene_640x360.rgb
ffmpeg -y -f rawvideo -pix_fmt rgb24 -s 640x360 -i scratch/scene_640x360.rgb \
  -vf "drawgrid=w=40:h=20:t=1:c=red@0.45" -frames:v 1 scratch/scene_grid.png
```

Also render **3× nearest-neighbor zoomed crops** (`crop=W:H:X:Y,scale=W*3:H*3:flags=neighbor,drawgrid=w=30:h=30:t=1:c=yellow@0.45`) around key landmarks (cabin windows, chimneys, lanterns, firepits, waterfalls, piers) and view them with `read_file`. Record exact pixel coordinates before writing segmentation masks.

### Step 4 — Compile the 8-Bit Indexed Scene & 24h Palettes (Node.js)
Build a compiler script (see reference implementation in `tools/build-patagonia.js`) that outputs:

```js
window.__PP_EXTRA_SCENE = {
  base: {
    filename: "<CODE>",
    width: 640,
    height: 360,
    colors: [/* 256 [r,g,b] noon colors */],
    cycles: [
      { reverse: 0, rate: 780, low: 164, high: 187 },
      // ...
    ],
    pixels: [/* W*H integers in 0..255 */]
  },
  palettes: {
    night:     { colors: [/* 256 [r,g,b] */], cycles: [/* same */] },
    predawn:   { colors: [/* ... */], cycles: [/* ... */] },
    dawn:      { colors: [/* ... */], cycles: [/* ... */] },
    sunrise:   { colors: [/* ... */], cycles: [/* ... */] },
    morning:   { colors: [/* ... */], cycles: [/* ... */] },
    noon:      { colors: [/* ... */], cycles: [/* ... */] },
    afternoon: { colors: [/* ... */], cycles: [/* ... */] },
    golden:    { colors: [/* ... */], cycles: [/* ... */] },
    sunset:    { colors: [/* ... */], cycles: [/* ... */] },
    dusk:      { colors: [/* ... */], cycles: [/* ... */] },
    twilight:  { colors: [/* ... */], cycles: [/* ... */] }
  },
  timeline: {
    "0": "night", "18000": "night", "21600": "predawn", "24300": "dawn",
    "27000": "sunrise", "32400": "morning", "45000": "noon",
    "57600": "afternoon", "66600": "golden", "70200": "sunset",
    "73800": "dusk", "77400": "twilight", "81000": "night"
  }
};
```

### Step 5 — Visual QA Across Times of Day & 3× Water Zoom
Always export and visually inspect via `read_file` BEFORE deploying:
1. A false-color **segmentation map** (`preview_seg.png`) to confirm zero color bleeding (e.g. sky leaking into blue snow/glacier shadows).
2. Full renders at **4 key times**: `dawn`, `noon`, `sunset`, and `night`.
3. A **3× nearest-neighbor zoom** of animated water/waves (`water_zoom.png`) to confirm zero dithering noise, zero seams, and zero xBR cross artifacts.

### Step 6 — Integrate into PixelPaper & Deploy Live
Follow Section 4 below, verify syntax (`node --check`, `ast.parse`, `bash -n`), deploy to `~/.local/share/pixelpaper/app/` & `~/.local/bin/`, restart `pixelpaper.service`, and verify with `journalctl --user -u pixelpaper.service`.

---

## 2. 256-Color Semantic Palette Budget & Cycle Engine Math

### Recommended 256-Color Layout
Partitioning the 256 indices by semantic material lets every time-of-day palette transform the entire painting cohesively:

| Slots | Count | Semantic Bank | Cycle? | 24h Lighting Behavior |
|---|---:|---|---|---|
| `0..15` | 16 | Sky gradient (zenith → horizon) | Static | Midnight navy → violet predawn → coral dawn → azure noon → magenta/orange sunset |
| `16..27` | 12 | Drifting clouds | `rev=0, rate=170` | Pastel pink/gold at dawn/sunset, crisp white at noon, silver-indigo at night |
| `28..35` | 8 | Twinkling stars (clear upper sky) | `rev=0, rate=340` | **Exact upper sky RGB by day (100% invisible)** → staggered twinkling starlight at night |
| `36..47` | 12 | Snow / bright peaks / sky-lit stone | Static | Catches rose/gold **alpenglow** at sunrise & sunset, silver-blue under moonlight |
| `48..59` | 12 | Dark rock / granite / distant ridges | Static | Cool purple-slate shadows at dawn/sunset/night |
| `60..79` | 20 | Forest / foliage / grass | Static | Rich greens at noon, golden rim-light at sunset, dark evergreen silhouette at night |
| `80..107` | 28 | Main architecture, docks, rocks, dirt | Static | Sunlit wood/stone by day, cool moonlit tones at night |
| `108..123` | 16 | Warm-lit surround (porch, walls, ground near lamps/fire) | Static | Matches `80..107` by day → **warms into soft amber bounce-light at dusk/night** |
| `124..131` | 8 | Windows / lanterns | `rev=3, rate=260` | Cool dark reflective glass by day → cozy breathing golden-amber glow at dusk/night |
| `132..145` | 14 | Flames / waterfall foam / lava / neon | `rev=0, rate=1480` | Subtle embers by day → vibrant licking flames + sparse floating sparks at night |
| `146..155` | 10 | Chimney smoke / steam plume | `rev=0, rate=520` | Translucent wisps curling upward from chimney top |
| `156..163` | 8 | Fireflies / ambient dust | `rev=0, rate=460` | **Exact dark foliage RGB by day (invisible)** → warm golden-lime hovering glow at night |
| `164..211` | 48 | Animated water (Twin phase-locked 24+24 wave banks) | `rev=0, rate=780` | Rolling turquoise lake waves by day, fiery copper at sunset, moonlit indigo at night |
| `212..227` | 16 | Shore & dock contact shadow water | `rev=0, rate=520` | Darker calm ripples hugging rocks/pilings (no bright outline) |
| `248..255` | 8 | Low dawn mist over far water | `rev=0, rate=210` | Soft pastel morning fog at dawn/sunrise, blends into water by midday |

### Exact `Palette.cycle` Rules (from PixelPaper's `palette.js`)
- **Speed formula:** `colorsPerSecond = rate / Math.floor(280 / speedAdjust)` (at default `speed=1.0`, `rate=280` shifts `1` slot/sec; `rate=1400` shifts `5` slots/sec).
- **Direction (`reverse`):**
  - `0` = forward (`low → high`): to make waves roll **downward** (toward viewer), phase must **increase with `y`**. To make flames/smoke rise **upward**, phase must **increase as `y` decreases**.
  - `2` = backward (`high → low`).
  - `3` = ping-pong (ideal for cozy indoor window glow or gentle lapping water).
- **Critical engine rule:** `CanvasCycle.initScene()` builds active cycles from **`base.cycles`** and only interpolates RGB colors from `palettes[...]` via `setTimeOfDayPalette()`. Therefore **all animated ranges MUST be declared in `base.cycles`** (and `Bitmap.optimize()` caches animated pixel indices from `base.cycles`).

---

## 3. Hard-Won Visual Craft & Anti-Artifact Rules

These lessons prevent the most common artifacts when rendering 8-bit scenes through PixelPaper's **WebGL `soft` / `painterly` / `xbr` upscalers** at 1440p–4K:

1. **NEVER use Bayer dithering on smooth animated water or large sky-like gradients.**
   - Hyllian **xBR-lv2** (used in `soft`, `painterly`, and `xbr` shaders) interprets 1px diagonal Bayer checkerboard pixels as 45° diagonal lines, turning water dithering into visible **"X" cross artifacts** at 3×–4× scale.
   - Instead, use **zero dithering** + **24–40 smooth gradient shades** + `BlendShift` (smooth sub-frame palette interpolation).
2. **Avoid bilinear grid noise (`smoothNoise`) for wave contours; use pure trigonometric wave superposition.**
   - Bilinear value noise creates subtle 45° saddle points at grid cells that look like crossing ripples or "X" artifacts.
   - Summing 3–4 incommensurate smooth sine waves (`w1 + w2 + w3`) with perspective compression (`perspY = Math.pow(depth + 0.012, 0.50) * 210`) creates silky, organic, perspective-foreshortened swells with zero grid artifacts.
3. **Break "washboard stripes" using Phase-Locked Twin Wave Banks (zero seams!).**
   - A single sine-wave bank running unbroken from `x=0` to `x=W` can look too regular.
   - Fix: Create **two equal-length wave banks** (e.g., `164..187` and `188..211`, both 24 colors, both `rate: 780`, exact same phase formula) that share the **exact same trough and body colors**, where only Bank A lifts its crest highlight. Select Bank A inside smooth horizontal wave-lens envelopes (`Math.sin(...) * Math.cos(...) > 0.08`, zero dither). Result: waves naturally break into staggered, overlapping crests with **zero seams** and **zero "X" artifacts**.
4. **Never draw bright shoreline outlines around rocks or docks.**
   - Mapping `distToLand` directly onto a bright wave crest creates an artificial white neon border around rocks. Use a **darker calm contact-shadow bank** (`212..227`, ~80% brightness of nearby water) in the `1–2px` touching land/pilings.
5. **Prevent sky flood-fill leaks into snowy mountains.**
   - Cool blue shadows on glaciers/snow can match daytime sky blue RGB. Always enforce a **mountain-ridge polyline ceiling** (`MOUNTAIN_CEILING`) above which the top-down sky flood-fill is allowed to expand.
6. **Keep warm night bounce-light softly feathered and architecturally bounded.**
   - Never apply a uniform warm bank inside a hard ellipse — it looks like a circular spotlight at night. Bound the warm-lit surround bank (`108..123`) strictly to walls/porch/ground and feather its outer falloff with ordered Bayer dithering (`warmth > bayer01(x, y) * 0.96`), which looks authentically painterly on static wood and sand.
7. **Keep static reflections out of wave lakes (unless explicitly requested).**
   - Static mountain reflections frozen underneath moving wave cycles can look disjointed; pure perspective rolling waves with asymmetric profiles (broad trough → turquoise slope → narrow crest glint) look far cleaner and more alive.

---

## 4. PixelPaper Integration Checklist

When adding a new bundled 24h scene (e.g., ID `<scene-id>`, file code `<CODE>`):

1. **Save compiled scene:** `app/images/extra/<CODE>.js` (`window.__PP_EXTRA_SCENE = { base, palettes, timeline };`).
2. **Register in `app/extra-scenes.js`:**
   ```js
   { id: "<scene-id>", name: "<CODE>", title: "<Human Title> - 24h (16:9)", sound: "V13", maxVolume: 0.4, baseTime: "native24h", bundled: true },
   ```
   Setting `baseTime: "native24h"` tells `app/custom-player.js` to disable the WebGL shader tint (`strength = 0.0`) so the scene's true 24h palettes render without double-darkening.
3. **Register in `bin/pixelpaper`:** add `("<scene-id>", "<CODE>")` to `EXTRA_SCENE_IDS`.
4. **Register in `bin/pixelpaper-ctl`:** add `"<CODE>"` to `BUNDLED_EXTRA_CODES` (so `fetch-extras` won't try downloading it from `effectgames.com`) and add `("<scene-id>", "<CODE>", "<Human Title> - 24h (16:9)")` to `EXTRA_SCENES`.
5. **Keep repo portable:** never hardcode personal home paths (like `/home/<user>`) inside repo scripts or docs.
6. **Validate & deploy:**
   ```bash
   node --check app/images/extra/<CODE>.js app/extra-scenes.js app/main.js app/custom-player.js
   python3 -c "import ast; [ast.parse(open(p).read()) for p in ['bin/pixelpaper', 'bin/pixelpaper-ctl']]"
   bash -n install.sh
   ```
   Copy updated files to `~/.local/share/pixelpaper/app/` and `~/.local/bin/`, restart `pixelpaper.service`, switch with `pixelpaper-ctl scene <scene-id>`, and test time keyframes (`pixelpaper-ctl time 7`, `13`, `19`, `1`, then `pixelpaper-ctl time sync`).
