# PixelPaper — Native Wayland Animated Pixel Art Wallpaper Engine

Motor nativo de wallpapers pixel art animados para **Wayland** (Hyprland, Sway, Niri y cualquier compositor con `wlr-layer-shell`), con **shaders WebGL de reescalado en GPU**, soporte multi-monitor, **38 escenas clásicas de 8-bit *color cycling*** (Mark Ferrari) y soporte para **tus propios loops pixel art** (`.gif`, `.webp`, `.png`/`.apng`, `.webm`, `.mp4`).

---

## Características

- **3 fuentes unificadas sobre un mismo motor GPU:**
  1. **Living Worlds (22 paisajes):** arte 8-bit de Mark Ferrari con ciclo de iluminación de **24 horas** en tiempo real y modo calendario por mes.
  2. **CanvasCycle Extra (16 escenas clásicas):** escenas icónicas adicionales de Mark Ferrari (*Harbor Town - Night*, *Mountain Fortress - Dusk*, *Water City Gates - Fog*, *Island Fires*, *Swamp Cathedral*, *Magic Marsh Cave*, etc.).
  3. **Custom Pixel Art (`~/.config/pixelpaper/custom/`):** cargá cualquier `.gif`, `.webp`, `.png`/`.apng`, `.jpg`, `.webm` o `.mp4` pixel art; incluye decodificador GIF89a puro en JS (LZW, transparencia, *disposal methods* y velocidad configurable) y relación de aspecto dinámica (16:9, 4:3, ultrawide).
- **Reescalado en tiempo real por WebGL ([app/upscaler.js](app/upscaler.js)):**
  Todas las fuentes (incluidos tus GIFs de `320×180` o `480×270`) pasan por el mismo pipeline GPU a resolución física nativa (`1080p` / `1440p` / `4K`):
  - `soft` *(default)* — pictórico suave (*de-dithering* inteligente + **xBR-lv2** + Catmull-Rom).
  - `painterly` — pictórico nítido con micro-contraste.
  - `xbr` — reconstrucción de bordes **Hyllian xBR-lv2** pura.
  - `smooth` — interpolación cúbica Catmull-Rom + *de-dithering*.
  - `pixelated` — pixel art original sin filtro.
- **Nativo en Wayland (`BACKGROUND` layer):** GTK4 + `gtk4-layer-shell` + WebKitGTK 6.0 con protocolo interno `pixelpaper://` (sin servidor HTTP ni puertos abiertos), soporte multi-monitor en caliente y `GSK_RENDERER=gl` por defecto para bajo consumo de CPU en NVIDIA + Wayland.
- **Recarga en caliente (~150 ms):** cualquier cambio en `~/.config/pixelpaper/config.json` o en `custom/` se refleja en todos los monitores sin reiniciar.
- **CLI + menú `dmenu` portable:** detecta `noctalia`, `rofi`, `fuzzel`, `wofi`, `tofi` o `dmenu` (o comando propio vía `PIXELPAPER_DMENU_CMD`).
- **Agent Skills incluidos:**
  - [skill/pixelpaper/SKILL.md](skill/pixelpaper/SKILL.md) — control de escenas, shaders, hora y custom loops.
  - [skill/pixelpaper-scene-creator/SKILL.md](skill/pixelpaper-scene-creator/SKILL.md) — guía completa para diseñar y compilar nuevas escenas originales de 8-bit *color cycling* + ciclo real de 24h (incluye [tools/build-patagonia.js](tools/build-patagonia.js) como referencia).

---

## Estructura del repositorio

```text
pixelpaper/
├── bin/
│   ├── pixelpaper                         # Daemon Wayland (GTK4 + layer-shell + WebKitGTK + URI pixelpaper://)
│   └── pixelpaper-ctl                     # CLI, importador custom, descargador de extras y menú dmenu
├── app/
│   ├── index.html                         # Entrada HTML5 unificada
│   ├── main.js                            # Motor color-cycling (Living Worlds + CanvasCycle Extra + aspect ratio dinámico)
│   ├── extra-scenes.js                    # Catálogo de escenas extra (Patagonian Lake Cabin 24h 16:9 + 16 clásicos de CanvasCycle)
│   ├── images/extra/PATAGONIA.js          # Escena original 16:9 (640×360) con color cycling 8-bit y ciclo real 24h
│   ├── gif-decoder.js                     # Decodificador GIF87a/GIF89a puro en JS (sin dependencias)
│   ├── custom-player.js                   # Reproductor custom (GIF/WebP/PNG/WebM/MP4) y router de configuración
│   └── upscaler.js                        # Pipeline WebGL de 2 pasadas (de-dither + xBR-lv2 / Catmull-Rom)
├── tools/
│   └── build-patagonia.js                 # Compilador de referencia (imagen 16:9 -> escena 8-bit color cycling + 24h)
├── config/
│   └── default-config.json                # Configuración inicial
├── desktop/
│   └── pixelpaper-switcher.desktop.in
├── systemd/
│   └── pixelpaper.service.in
├── skill/
│   ├── pixelpaper/
│   │   └── SKILL.md                       # Agent Skill de control y configuración
│   └── pixelpaper-scene-creator/
│       └── SKILL.md                       # Agent Skill para crear nuevas escenas 8-bit color cycling + 24h
├── install.sh                             # Instalador completo
├── uninstall.sh                           # Desinstalador limpio
├── LICENSE
└── README.md
```

---

## Requisitos

- Compositor Wayland con `zwlr_layer_shell_v1` (Hyprland, Sway, Niri, River, Wayfire, etc.)
- Python 3.10+, PyGObject (`gi`), `gtk4`, `gtk4-layer-shell`, `webkitgtk-6.0`, `git`
- *(Opcional para `pixelpaper-ctl menu`)* `noctalia`, `rofi`, `fuzzel`, `wofi`, `tofi` o `dmenu`

### Instalar dependencias por distribución

**Arch Linux / CachyOS / EndeavourOS:**
```bash
sudo pacman -S gtk4 gtk4-layer-shell webkitgtk-6.0 python-gobject git
```

**Fedora:**
```bash
sudo dnf install gtk4 gtk4-layer-shell webkitgtk6.0 python3-gobject git
```

**Debian / Ubuntu (24.04+):**
```bash
sudo apt install gir1.2-gtk-4.0 gir1.2-gtk4layershell-1.0 gir1.2-webkit-6.0 python3-gi git
```

---

## Instalación rápida

```bash
git clone https://github.com/julianrod-dev/pixelpaper.git
cd pixelpaper
./install.sh --with-systemd --with-skill
```

### Opciones de `install.sh`
```bash
./install.sh                         # Instala binarios, Living Worlds (22) + CanvasCycle Extra (16) e inicia
./install.sh --with-systemd          # Además instala y habilita ~/.config/systemd/user/pixelpaper.service
./install.sh --with-skill            # Instala el Agent Skill en ~/.gemini/config/skills/pixelpaper
./install.sh --with-skill <ruta>     # Instala el Agent Skill en una ruta personalizada
./install.sh --no-extras             # Omite la descarga de las 16 escenas extra de CanvasCycle
./install.sh --no-start              # Instala sin lanzar el daemon
```

### Asegurar `~/.local/bin` en tu `$PATH`
Si al ejecutar `pixelpaper-ctl` te aparece `command not found`, agregá `~/.local/bin` a tu `$PATH`:

- **Zsh (`~/.zshrc`):**
  ```bash
  echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
  source ~/.zshrc
  ```
- **Bash (`~/.bashrc`):**
  ```bash
  echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc
  source ~/.bashrc
  ```
- **Fish:**
  ```fish
  fish_add_path ~/.local/bin
  ```

---

## Autoarranque y compositores

### Servicio `systemd --user` *(recomendado)*
```bash
systemctl --user status pixelpaper.service
systemctl --user restart pixelpaper.service
systemctl --user disable --now pixelpaper.service
```

### Autoarranque manual en el compositor
- **Hyprland (`hyprland.conf`):** `exec-once = ~/.local/bin/pixelpaper`
- **Hyprland Lua (`~/.config/hypr/config/autostart.lua`):** `hl.exec_cmd(os.getenv("HOME") .. "/.local/bin/pixelpaper")`
- **Sway:** `exec ~/.local/bin/pixelpaper`
- **Niri:** `spawn-at-startup "~/.local/bin/pixelpaper"`

### Usuarios de Noctalia Shell (u otro daemon de wallpaper)
Desactivá el wallpaper estático de Noctalia en `~/.config/noctalia/config.toml` para que no tape la capa animada:
```toml
[wallpaper]
enabled = false
```
Luego ejecutá `noctalia msg config-reload`. (Si usás `hyprpaper`, `swww` o `swaybg`, detenelos antes.)

---

## Uso: CLI, Custom Wallpapers y Menú

### Selector interactivo (`dmenu`)
Abrí **PixelPaper Switcher** desde tu lanzador o ejecutá:
```bash
pixelpaper-ctl menu
```

### Comandos principales (`pixelpaper-ctl`)
```bash
# Listar todas las escenas (Living Worlds + CanvasCycle Extra + Custom)
pixelpaper-ctl list

# Seleccionar una escena por ID, nombre o búsqueda parcial
pixelpaper-ctl scene 14                     # Living Worlds: Seascape
pixelpaper-ctl scene harbor                 # CanvasCycle Extra: Harbor Town - Night
pixelpaper-ctl scene fortress               # CanvasCycle Extra: Mountain Fortress - Dusk
pixelpaper-ctl scene extra:water-city-fog   # CanvasCycle Extra por ID exacto

# Importar y activar tus propios wallpapers pixel art (GIF, WebP, PNG, WebM, MP4)
pixelpaper-ctl add ~/Descargas/cyberpunk-rain.gif
pixelpaper-ctl scene custom:cyberpunk-rain.gif
pixelpaper-ctl remove cyberpunk-rain.gif

# Cambiar shader WebGL en vivo (aplica a TODAS las fuentes)
pixelpaper-ctl shader soft                  # Pictórico suave (default)
pixelpaper-ctl shader painterly             # Pictórico nítido
pixelpaper-ctl shader xbr                   # xBR-lv2 puro
pixelpaper-ctl shader smooth                # Catmull-Rom + de-dither
pixelpaper-ctl shader pixelated             # Pixel art original 1:1

# Rotación automática (por alcance)
pixelpaper-ctl mode calendar                # Living Worlds según el mes actual
pixelpaper-ctl mode random 10 all           # Rota cada 10 min entre todos
pixelpaper-ctl mode random 15 custom        # Rota solo entre tus archivos en custom/
pixelpaper-ctl mode random 10 extra         # Rota solo entre los 16 clásicos de CanvasCycle
pixelpaper-ctl mode fixed                   # Mantiene el wallpaper actual

# Hora del día (aplica a Living Worlds con paletas 24 h y por shader WebGL a extras/custom)
pixelpaper-ctl time sync                    # Hora real (1x)
pixelpaper-ctl time fast 60                 # Ciclo acelerado (60x)
pixelpaper-ctl time 18                      # Fijar hora (0–24)
pixelpaper-ctl tint on|off                  # Activar/desactivar tinte día/noche en extras y GIFs custom

# Encuadre, FPS, velocidad y audio
pixelpaper-ctl stretch horizontal           # Cubrir pantalla sin deformar (cover)
pixelpaper-ctl stretch vertical             # Encajar completo (contain)
pixelpaper-ctl stretch fill                 # Estirar
pixelpaper-ctl fps 30
pixelpaper-ctl speed 1.0
pixelpaper-ctl audio on|off

# Descargar o actualizar las 16 escenas extra de CanvasCycle
pixelpaper-ctl fetch-extras
```

---

## Catálogo integrado (38 escenas)

### Living Worlds (22 paisajes con ciclo 24 h)
| ID | Paisaje | ID | Paisaje |
|---:|---------|---:|---------|
| `00` | January - Winter Forest - Clear | `11` | July - Desert - Clear |
| `01` | January - Winter Forest - Snow | `12` | July - Desert - Cloudy |
| `02` | February - Mountain Stream - Clear | `13` | August - Aquarius (Coral Reef) |
| `03` | February - Mountain Stream - Cloudy | `14` | September - Seascape - Clear |
| `04` | March - Monolith Plains - Clear | `15` | September - Seascape - Cloudy |
| `05` | April - Deep Forest - Clear | `16` | Early October - Haunted Ruins |
| `06` | April - Deep Forest - Rain | `17` | Late October - Haunted Ruins |
| `07` | May - Jungle Waterfall - Clear | `18` | Late October - Haunted Ruins - Rain |
| `08` | May - Jungle Waterfall - Cloudy | `19` | November - Mirror Pond - Clear |
| `09` | May - Jungle Waterfall - Rain | `20` | November - Mirror Pond - Rain |
| `10` | June - Crystal Caves - Clear | `21` | December - Winter Manor - Clear |

### Escenas Extra y Originales (`extra:<id>`, 17 escenas)
| ID (`extra:<id>`) | Escena | ID (`extra:<id>`) | Escena |
|---|---|---|---|
| `extra:patagonia-lake` | **Patagonian Lake Cabin - 24h (16:9)** *(original)* | `extra:mountain-storm` | Mountain Storm - Day |
| `extra:harbor-night` | Harbor Town - Night | `extra:highland-ruins` | Highland Ruins - Rain |
| `extra:fortress-dusk` | Mountain Fortress - Dusk | `extra:rough-seas` | Rough Seas - Day |
| `extra:water-city-fog` | Water City Gates - Fog | `extra:forest-edge` | Forest Edge - Day |
| `extra:island-fires` | Island Fires - Dusk | `extra:approaching-storm` | Approaching Storm - Day |
| `extra:swamp-cathedral` | Swamp Cathedral - Day | `extra:pond-ripples` | Pond Ripples - Dawn |
| `extra:deep-swamp` | Deep Swamp - Day | `extra:seascape-fog` | Seascape - Fog |
| `extra:magic-marsh-cave` | Magic Marsh Cave - Night | `extra:desert-heatwave` | Desert Heat Wave - Day |
| `extra:ice-wind` | Ice Wind - Day | | |

---

## Consejos para agregar tus propios wallpapers pixel art (`custom/`)

- **Formatos soportados:** `.gif` (recomendado, decodificado nativamente frame por frame), `.webp`, `.png`/`.apng`, `.jpg`, `.webm`, `.mp4`.
- **Resoluciones ideales:** pixel art nativo sin reescalar (`320×180`, `480×270`, `640×360`, `640×480`). El upscaler WebGL se encarga de llevarlo limpiamente a 1080p/1440p/4K.
- **Dónde encontrar packs libres (CC0 / CC-BY):** [Itch.io (Free Pixel Art Backgrounds)](https://itch.io/game-assets/free/tag-backgrounds/tag-pixel-art) y [OpenGameArt.org](https://opengameart.org/).

---

## Agent Skills incluidos

PixelPaper incluye dos skills portables para asistentes compatibles con *Agent Skills* (Antigravity, Claude Code, etc.):
- [skill/pixelpaper/SKILL.md](skill/pixelpaper/SKILL.md) — controlar escenas, shaders WebGL, hora y archivos `custom/` en lenguaje natural.
- [skill/pixelpaper-scene-creator/SKILL.md](skill/pixelpaper-scene-creator/SKILL.md) — crear nuevas escenas originales de 8-bit *color cycling* + ciclo 24h al aspect ratio exacto de tus monitores (con [tools/build-patagonia.js](tools/build-patagonia.js) como compilador de referencia).

Instalalos con:
```bash
./install.sh --with-skill
```

---

## Desinstalación

```bash
./uninstall.sh                                # Conserva ~/.config/pixelpaper y custom/
./uninstall.sh --purge-config --remove-skill  # Elimina todo
```

---

## Créditos y licencias

- **Arte original *Living Worlds* y *CanvasCycle*:** [Mark J. Ferrari](https://www.markferrari.com/).
- **Motor HTML5 de *color cycling* (BlendShift):** Joseph Huckaby ([EffectGames](http://www.effectgames.com/demos/canvascycle/), LGPL v3.0) y [`jmdajm7/living-worlds`](https://github.com/jmdajm7/living-worlds).
- **Algoritmo xBR-lv2:** Hyllian.
- **PixelPaper (daemon Wayland, CLI, decodificador GIF89a, upscaler WebGL, instalador y Agent Skill):** licencia MIT (ver [LICENSE](LICENSE)).
