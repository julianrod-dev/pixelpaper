---
name: living-worlds-wallpaper
description: >-
  Configure and control the animated Mark Ferrari "Living Worlds Landscapes"
  Wayland wallpaper daemon on Hyprland / Wayland compositors. Use this skill
  whenever the user asks to change the wallpaper landscape/scene, set day/night
  or a fixed hour, toggle calendar or random rotation mode, change framing/stretch,
  switch WebGL upscaling shader (soft, painterly, xbr, smooth, pixelated), adjust
  FPS, speed, or ambient audio, restart/troubleshoot the wallpaper daemon, or
  revert to a static wallpaper.
---

# Living Worlds Wallpaper Control

This machine runs a native GTK4 + `gtk4-layer-shell` + WebKitGTK 6.0 daemon rendering Mark Ferrari's *Living Worlds Landscapes* on Wayland's `BACKGROUND` layer across all connected monitors, with real-time 8-bit palette cycling and GPU WebGL upscaling shaders.

## Key Paths

- **Config (live-watched):** `~/.config/living-worlds/config.json`
- **Daemon:** `~/.local/bin/living-worlds-wallpaper`
- **CLI / dmenu controller:** `~/.local/bin/living-worlds-ctl`
- **HTML5 engine, WebGL upscaler & scenes:** `~/.local/share/living-worlds-wallpaper/app`
- **Systemd user service (if enabled):** `~/.config/systemd/user/living-worlds-wallpaper.service`

## Fast Configuration (Preferred)

The daemon watches `~/.config/living-worlds/config.json` and applies changes **live across all monitors within ~150 ms** — no restart is needed.

Edit `~/.config/living-worlds/config.json` directly:

```json
{
  "scene": 14,
  "calendar_mode": false,
  "random_mode": false,
  "random_delay": 10,
  "sync_time": true,
  "time": 12,
  "time_mult": 1,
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

- **Scene selection mode:**
  - **Fixed scene:** `"calendar_mode": false`, `"random_mode": false`, `"scene": <0..21>`
  - **Calendar mode (matches current month):** `"calendar_mode": true`, `"random_mode": false`
  - **Random rotation:** `"calendar_mode": false`, `"random_mode": true`, `"random_delay": <minutes>`
- **Time of day (lighting palette):**
  - **Real clock:** `"sync_time": true`, `"time_mult": 1`
  - **Accelerated cycle:** `"sync_time": true`, `"time_mult": 60` (or `240`)
  - **Fixed hour (e.g. always daytime):** `"sync_time": false`, `"time": 12` (range `0`–`24`; dawn `6`, morning `9`, noon `12`, sunset `18`, twilight `20`, night `23`)
- **Framing (`stretch`):**
  - `"horizontal"` — cover full screen without stretching 4:3 aspect ratio (recommended)
  - `"fill"` — stretch to full 16:9
  - `"vertical"` — fit full 4:3 with side bars
- **WebGL Upscaling Shader (`shader`):**
  - `"soft"` — painterly soft blend (pattern-aware de-dither + Hyllian xBR-lv2 + Catmull-Rom)
  - `"painterly"` — crisp painterly (de-dither + xBR-lv2 + subtle micro-contrast)
  - `"xbr"` — pure Hyllian xBR-lv2 edge reconstruction
  - `"smooth"` — Catmull-Rom cubic + de-dither
  - `"pixelated"` — original 640×480 nearest-neighbor pixel art
- **Performance & look:** `"fps"` (`5`–`60`, default `30`), `"speed"` (`0.0`–`4.0`, default `1.0`), `"blend_shift"` (`true` smooth / `false` classic), `"transition_fade"` (`true`/`false`).
- **Ambient audio:** `"audio_enabled"` (`true`/`false`, plays only on primary monitor), `"audio_volume"` (`0.0`–`1.0`).

## Available Landscapes (`scene` IDs)

| ID | Scene | Weather / Keywords |
|---:|-------|--------------------|
| `0` | January - Winter Forest - Clear | winter, forest, snow clear |
| `1` | January - Winter Forest - Snow | winter, forest, snowing |
| `2` | February - Mountain Stream - Clear | mountain, stream, river |
| `3` | February - Mountain Stream - Cloudy | mountain, stream cloudy |
| `4` | March - Monolith Plains - Clear | plains, monolith, spring |
| `5` | April - Deep Forest - Clear | deep forest, green |
| `6` | April - Deep Forest - Rain | forest rain |
| `7` | May - Jungle Waterfall - Clear | jungle, waterfall |
| `8` | May - Jungle Waterfall - Cloudy | jungle, waterfall cloudy |
| `9` | May - Jungle Waterfall - Rain | jungle, waterfall rain |
| `10` | June - Crystal Caves - Clear | cave, crystals |
| `11` | July - Desert - Clear | desert, summer |
| `12` | July - Desert - Cloudy | desert cloudy |
| `13` | August - Aquarius - Clear | reef, coral, sea, underwater |
| `14` | September - Seascape - Clear | ocean, coast, beach |
| `15` | September - Seascape - Cloudy | coast cloudy |
| `16` | Early October - Haunted Ruins - Clear | ruins, castle, autumn |
| `17` | Late October - Haunted Ruins - Clear | ruins late autumn |
| `18` | Late October - Haunted Ruins - Rain | ruins rain, storm |
| `19` | November - Mirror Pond - Clear | lake, pond, mirror |
| `20` | November - Mirror Pond - Rain | pond rain |
| `21` | December - Winter Manor - Clear | manor, snow, winter, december |

## CLI & Daemon Management

- **CLI quick changes:**
  ```bash
  ~/.local/bin/living-worlds-ctl scene 14
  ~/.local/bin/living-worlds-ctl shader soft
  ~/.local/bin/living-worlds-ctl time sync
  ~/.local/bin/living-worlds-ctl menu
  ```
- **Check running status & Hyprland layers:**
  ```bash
  systemctl --user status living-worlds-wallpaper.service
  hyprctl layers | grep -E 'Monitor|living-worlds'
  ```
- **Restart daemon cleanly:**
  ```bash
  systemctl --user restart living-worlds-wallpaper.service
  # or if started ad-hoc without an installed unit:
  pkill -f living-worlds-wallpaper; systemd-run --user --unit=living-worlds-wallpaper ~/.local/bin/living-worlds-wallpaper
  ```
- **Revert to Noctalia static wallpaper (if using Noctalia Shell):**
  1. Stop daemon: `systemctl --user disable --now living-worlds-wallpaper.service` (or `pkill -f living-worlds-wallpaper`).
  2. Set `enabled = true` under `[wallpaper]` in `~/.config/noctalia/config.toml` and run `noctalia msg config-reload`.
  3. Remove the `living-worlds-wallpaper` autostart entry from your compositor config.
