---
name: pixelpaper
description: >-
  Configure and control PixelPaper, the native Wayland animated pixel art
  wallpaper engine (Living Worlds 24h landscapes, CanvasCycle 8-bit classic
  scenes, and custom GIF/WebP/PNG/WebM/MP4 pixel art loops with GPU WebGL
  upscaling shaders). Use this skill whenever the user asks to change the
  wallpaper scene, switch to a CanvasCycle extra scene, import or activate a
  custom pixel art GIF/WebP/video, change the WebGL shader (soft, painterly,
  xbr, smooth, pixelated), set day/night time, toggle calendar or random mode,
  change framing/FPS/speed/audio, or manage/restart the wallpaper daemon.
---

# PixelPaper Wallpaper Control

This machine runs **PixelPaper**, a native GTK4 + `gtk4-layer-shell` + WebKitGTK 6.0 + WebGL Wayland wallpaper daemon rendering animated pixel art on Wayland's `BACKGROUND` layer across all connected monitors.

## Key Paths

- **Config (live-watched):** `~/.config/pixelpaper/config.json`
- **Custom pixel art folder (live-watched):** `~/.config/pixelpaper/custom/` (`.gif`, `.webp`, `.png`, `.apng`, `.jpg`, `.webm`, `.mp4`)
- **Daemon:** `~/.local/bin/pixelpaper`
- **CLI / dmenu controller:** `~/.local/bin/pixelpaper-ctl`
- **HTML5 engine, WebGL upscaler & scenes:** `~/.local/share/pixelpaper/app`
- **CanvasCycle extra scenes:** `~/.local/share/pixelpaper/app/images/extra/`

## Fast Configuration (Preferred)

The daemon watches `~/.config/pixelpaper/config.json` and applies changes **live across all monitors within ~150 ms** — no restart is needed.

```json
{
  "scene": 14,
  "calendar_mode": false,
  "random_mode": false,
  "random_delay": 10,
  "random_scope": "all",
  "sync_time": true,
  "time": 12,
  "time_mult": 1,
  "time_tint": true,
  "stretch": "horizontal",
  "fps": 30,
  "speed": 1.0,
  "blend_shift": true,
  "audio_enabled": false,
  "audio_volume": 0.5,
  "transition_fade": true,
  "shader": "soft"
}
```

### Field Reference

- **Scene selection (`scene`):**
  - **Living Worlds (24h dynamic lighting):** integer `0`–`21`
  - **CanvasCycle Extra (16 classic scenes):** `"extra:<id>"` (e.g. `"extra:harbor-night"`, `"extra:fortress-dusk"`, `"extra:water-city-fog"`)
  - **Custom pixel art loop:** `"custom:<filename>"` (any file inside `~/.config/pixelpaper/custom/`)
- **Automatic modes:**
  - **Calendar mode (Living Worlds by month):** `"calendar_mode": true`, `"random_mode": false`
  - **Random rotation:** `"calendar_mode": false`, `"random_mode": true`, `"random_delay": <minutes>`, `"random_scope": "all" | "living-worlds" | "extra" | "custom"`
- **Time of day (all sources):**
  - **Real clock:** `"sync_time": true`, `"time_mult": 1`
  - **Accelerated cycle:** `"sync_time": true`, `"time_mult": 60` (or `240`)
  - **Fixed hour:** `"sync_time": false`, `"time": <0..24>` (dawn `6`, morning `9`, noon `12`, sunset `18`, twilight `20`, night `23`)
  - **Dynamic WebGL time-of-day tint (`time_tint`):** `true` (default) applies atmospheric 24h lighting to CanvasCycle Extra (day/dusk) and custom GIF/WebP/PNG/video scenes; Living Worlds `0`–`21` always use their authentic hand-painted 24h palettes.
- **WebGL Upscaling Shader (`shader`):**
  - `"soft"` — painterly soft (pattern-aware de-dither + Hyllian xBR-lv2 + Catmull-Rom)
  - `"painterly"` — crisp painterly (de-dither + xBR-lv2 + micro-contrast)
  - `"xbr"` — pure Hyllian xBR-lv2 edge reconstruction
  - `"smooth"` — Catmull-Rom cubic + de-dither
  - `"pixelated"` — original pixel art without upscaling shader
- **Framing (`stretch`):** `"horizontal"` (cover without distortion, recommended), `"vertical"` (contain full frame), `"fill"` (stretch), `"none"` (1:1 pixels).
- **Performance & audio:** `"fps"` (`5`–`60`), `"speed"` (`0.1`–`4.0`), `"blend_shift"` (`true`/`false`), `"audio_enabled"` (`true`/`false`, primary monitor only), `"audio_volume"` (`0.0`–`1.0`).

## Built-in Scenes

### Living Worlds (0–21, 24h day/night lighting)
| ID | Scene |
|---:|-------|
| `0` | January - Winter Forest - Clear |
| `1` | January - Winter Forest - Snow |
| `2` | February - Mountain Stream - Clear |
| `3` | February - Mountain Stream - Cloudy |
| `4` | March - Monolith Plains - Clear |
| `5` | April - Deep Forest - Clear |
| `6` | April - Deep Forest - Rain |
| `7` | May - Jungle Waterfall - Clear |
| `8` | May - Jungle Waterfall - Cloudy |
| `9` | May - Jungle Waterfall - Rain |
| `10` | June - Crystal Caves - Clear |
| `11` | July - Desert - Clear |
| `12` | July - Desert - Cloudy |
| `13` | August - Aquarius (Coral Reef) - Clear |
| `14` | September - Seascape - Clear |
| `15` | September - Seascape - Cloudy |
| `16` | Early October - Haunted Ruins - Clear |
| `17` | Late October - Haunted Ruins - Clear |
| `18` | Late October - Haunted Ruins - Rain |
| `19` | November - Mirror Pond - Clear |
| `20` | November - Mirror Pond - Rain |
| `21` | December - Winter Manor - Clear |

### Extra & Original 8-Bit Color-Cycling Scenes (`extra:<id>`)
- **Bundled Original 24h (16:9):** `patagonia-lake` (Patagonian Lake Cabin — native 24h multi-palette 640×360 widescreen)
- **CanvasCycle Classic (16 scenes):** `harbor-night`, `fortress-dusk`, `water-city-fog`, `island-fires`, `swamp-cathedral`, `deep-swamp`, `magic-marsh-cave`, `ice-wind`, `mountain-storm`, `highland-ruins`, `rough-seas`, `forest-edge`, `approaching-storm`, `pond-ripples`, `seascape-fog`, `desert-heatwave`.

## CLI & Daemon Management

```bash
pixelpaper-ctl list
pixelpaper-ctl scene harbor
pixelpaper-ctl add ~/Downloads/cyberpunk-rain.gif
pixelpaper-ctl shader soft
pixelpaper-ctl mode random 10 custom
pixelpaper-ctl fetch-extras
pixelpaper-ctl menu

# Service / daemon management
systemctl --user status pixelpaper.service
systemctl --user restart pixelpaper.service
hyprctl layers | grep -E 'Monitor|pixelpaper'
```
