# Living Worlds Landscapes — Native Wayland Wallpaper + WebGL Upscaler

Wallpaper animado nativo para **Wayland** (Hyprland, Sway, Niri y cualquier compositor compatible con `wlr-layer-shell`) basado en los clásicos paisajes pixel art de 8 bits **Living Worlds** de **Mark Ferrari**, con ciclo de día/noche en tiempo real, soporte multi-monitor, **shaders WebGL de reescalado en GPU** y un **Agent Skill** listo para usar.

---

## Características

- **Nativo en Wayland (`BACKGROUND` layer):** usa GTK4 + `gtk4-layer-shell` + WebKitGTK 6.0 para renderizar detrás de ventanas, barras y docks sin compresión de video.
- **Multi-monitor automático:** crea una superficie independiente por cada monitor conectado y se adapta en vivo al conectar/desconectar pantallas.
- **Reescalado en tiempo real por GPU (WebGL):** 5 modos de shader en [app/upscaler.js](app/upscaler.js) para llevar el arte nativo 640×480 a monitores 1080p / 1440p / 4K sin perder el *palette cycling* ni el ciclo día/noche:
  - `soft` *(default)* — pictórico suave: *de-dithering* inteligente + **xBR-lv2** + mezcla Catmull-Rom.
  - `painterly` — pictórico nítido con micro-contraste para follaje y agua.
  - `xbr` — reconstrucción de bordes **Hyllian xBR-lv2** pura.
  - `smooth` — interpolación cúbica Catmull-Rom + *de-dithering*.
  - `pixelated` — pixel art original 640×480 sin filtros.
- **22 paisajes animados (12 meses + variantes climáticas):** modo calendario (según el mes actual), rotación aleatoria o paisaje fijo.
- **Iluminación dinámica 24 h:** sincronizado con la hora real, acelerado (`60x`, `240x`) o fijado a una hora específica (`0`–`24`).
- **Configuración en caliente:** editar `~/.config/living-worlds/config.json` aplica cambios en todos los monitores en ~150 ms sin reiniciar.
- **Bajo consumo:** carga bajo demanda (*lazy-loading*) de escenas para ahorrar RAM y `GSK_RENDERER=gl` por defecto para evitar alto uso de CPU en NVIDIA + Wayland.
- **CLI + menú interactivo `dmenu`:** detecta automáticamente `noctalia`, `rofi`, `fuzzel`, `wofi`, `tofi` o `dmenu` (o comando personalizado vía `LW_DMENU_CMD`).
- **Agent Skill incluido:** listo para instalar en Antigravity / Claude Code / agentes compatibles con `SKILL.md`.

---

## Estructura del repositorio

```text
living-worlds-wallpaper/
├── bin/
│   ├── living-worlds-wallpaper       # Daemon Wayland (GTK4 + gtk4-layer-shell + WebKitGTK 6.0)
│   └── living-worlds-ctl             # Controlador CLI y selector interactivo dmenu
├── app/
│   ├── index.html                    # Entrada HTML5 optimizada (sin precarga masiva)
│   ├── main.js                       # Motor de color-cycling con lazy-loading y fix de reloj
│   └── upscaler.js                   # Pipeline WebGL (Pass 1 de-dither + Pass 2 xBR-lv2/Catmull-Rom)
├── config/
│   └── default-config.json           # Configuración inicial
├── desktop/
│   └── living-worlds-switcher.desktop.in
├── systemd/
│   └── living-worlds-wallpaper.service.in
├── skill/
│   └── living-worlds-wallpaper/
│       └── SKILL.md                  # Agent Skill para controlar el wallpaper con lenguaje natural
├── install.sh                        # Instalador automático (descarga assets de upstream y aplica parches)
├── uninstall.sh                      # Desinstalador limpio
├── LICENSE
└── README.md
```

> **Nota sobre los assets:** los 22 paisajes (`images/*.js`) y audios ambientales (`audio/*.mp3`) pesan ~48 MB y pertenecen al proyecto upstream [`jmdajm7/living-worlds`](https://github.com/jmdajm7/living-worlds). `install.sh` los clona automáticamente en `~/.local/share/living-worlds-wallpaper/app` y aplica encima `index.html`, `main.js` y `upscaler.js`.

---

## Requisitos

- Compositor Wayland con soporte para `zwlr_layer_shell_v1` (Hyprland, Sway, Niri, River, Wayfire, etc.)
- Python 3.10+ con PyGObject (`gi`)
- `gtk4`, `gtk4-layer-shell`, `webkitgtk-6.0`, `git`
- *(Opcional para el menú interactivo)* `noctalia`, `rofi`, `fuzzel`, `wofi`, `tofi` o `dmenu`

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
git clone <URL_DE_ESTE_REPO> living-worlds-wallpaper
cd living-worlds-wallpaper
./install.sh
```

### Opciones del instalador

```bash
# Instalar también el servicio systemd de usuario (recomendado para autoarranque)
./install.sh --with-systemd

# Instalar también el Agent Skill (default: ~/.gemini/config/skills/living-worlds-wallpaper)
./install.sh --with-skill

# Instalar todo junto (servicio systemd + Agent Skill)
./install.sh --with-systemd --with-skill

# Instalar el Skill en otra ruta (por ejemplo Claude Code / proyecto local)
./install.sh --with-skill ~/.claude/skills/living-worlds-wallpaper

# Instalar sin iniciar el daemon todavía
./install.sh --no-start
```

Asegurate de tener `~/.local/bin` en tu `$PATH` para invocar `living-worlds-ctl` directamente (o llamalo con `~/.local/bin/living-worlds-ctl`).

---

## Autoarranque e integración con el compositor

### Opción A: Servicio `systemd --user` (funciona en cualquier compositor)
Si ejecutaste `./install.sh --with-systemd`, el servicio queda instalado en `~/.config/systemd/user/living-worlds-wallpaper.service` y habilitado en `graphical-session.target`. Podés administrarlo con:

```bash
systemctl --user status living-worlds-wallpaper.service
systemctl --user restart living-worlds-wallpaper.service
systemctl --user disable --now living-worlds-wallpaper.service
```

### Opción B: Autoarranque directo en el compositor

- **Hyprland (`hyprland.conf`):**
  ```ini
  exec-once = ~/.local/bin/living-worlds-wallpaper
  ```
- **Hyprland con configuración Lua (`~/.config/hypr/config/autostart.lua`):**
  ```lua
  hl.exec_cmd(os.getenv("HOME") .. "/.local/bin/living-worlds-wallpaper")
  ```
- **Sway (`~/.config/sway/config`):**
  ```sway
  exec ~/.local/bin/living-worlds-wallpaper
  ```
- **Niri (`~/.config/niri/config.kdl`):**
  ```kdl
  spawn-at-startup "~/.local/bin/living-worlds-wallpaper"
  ```

### Nota para usuarios de Noctalia Shell (u otros shells con wallpaper propio)
Si tu desktop shell dibuja su propio wallpaper en la capa `BACKGROUND`, desactivalo para que no tape la animación. En **Noctalia** (`~/.config/noctalia/config.toml`):

```toml
[wallpaper]
enabled = false
```
Y recargá con `noctalia msg config-reload`. (Esto no afecta la barra, el dock ni el tema.)

Si usás `swww`, `hyprpaper` o `swaybg`, detenelos antes de iniciar `living-worlds-wallpaper`.

---

## Uso: CLI y selector interactivo

### Selector gráfico (`dmenu`)
Buscá **Living Worlds Wallpaper Switcher** en tu lanzador de aplicaciones o ejecutá:

```bash
living-worlds-ctl menu
```

Detecta automáticamente `noctalia dmenu`, `rofi`, `fuzzel`, `wofi`, `tofi` o `dmenu`. También podés forzar uno específico:
```bash
LW_DMENU_CMD="fuzzel --dmenu -p '{prompt}'" living-worlds-ctl menu
```

### Comandos CLI (`living-worlds-ctl`)

```bash
# Ver configuración actual
living-worlds-ctl status

# Listar los 22 paisajes disponibles
living-worlds-ctl list

# Elegir un paisaje fijo por ID o texto
living-worlds-ctl scene 14
living-worlds-ctl scene waterfall
living-worlds-ctl scene coral
living-worlds-ctl scene pond

# Cambiar el filtro WebGL en vivo
living-worlds-ctl shader soft        # Pictórico suave (default)
living-worlds-ctl shader painterly   # Pictórico más nítido
living-worlds-ctl shader xbr         # xBR-lv2 puro
living-worlds-ctl shader smooth      # Catmull-Rom + de-dither
living-worlds-ctl shader pixelated   # Pixel art original 640×480

# Modos de selección automática
living-worlds-ctl mode calendar      # Cambia según el mes actual
living-worlds-ctl mode random 10     # Cambia al azar cada 10 minutos
living-worlds-ctl mode fixed         # Mantiene el paisaje actual

# Control de hora del día (iluminación dinámica)
living-worlds-ctl time sync          # Sincronizado con la hora real (1x)
living-worlds-ctl time fast 60       # Ciclo día/noche acelerado (60x)
living-worlds-ctl time 18            # Fijar una hora (0 a 24)

# Encuadre / escala
living-worlds-ctl stretch horizontal # Llenar ancho sin deformar 4:3 (recomendado)
living-worlds-ctl stretch fill       # Estirar a pantalla completa (16:9)
living-worlds-ctl stretch vertical   # Mostrar 4:3 completo con bordes laterales

# FPS (default: 30)
living-worlds-ctl fps 30

# Sonido ambiente (reproduce solo en el monitor principal para evitar eco)
living-worlds-ctl audio on
living-worlds-ctl audio off
```

---

## Cómo funcionan los shaders WebGL

Los paisajes originales son bitmaps indexados de **640×480** con abundante *dithering* de 8 bits (patrones de damero y punteado). [app/upscaler.js](app/upscaler.js) intercepta cada frame ya renderizado por el motor de *palette cycling*, lo sube directo a la GPU como textura RGBA y ejecuta un pipeline en 2 pasadas a resolución física nativa (`innerWidth * devicePixelRatio`):

1. **Pass 1 — De-dithering consciente de patrones (640×480 → FBO):** detecta dameros 2×2 y alternancias horizontales/verticales de 1 px con pesos continuos (`smoothstep`, sin parpadeos al ciclar colores) y funde el punteado en tonos continuos preservando siluetas y bordes fuertes.
2. **Pass 2 — Reconstrucción dirigida por bordes (Hyllian xBR-lv2 + híbrido Catmull-Rom):** reconstruye diagonales 45° y pendientes 2:1 / 1:2 con anti-aliasing proporcional a la escala del monitor, combinando los gradientes suaves con interpolación cúbica Catmull-Rom según el modo elegido (`soft`, `painterly`, `xbr`, `smooth` o `pixelated`).

---

## Lista completa de paisajes (22 escenas)

| ID | Paisaje | Clima / Temporada |
|---:|---------|-------------------|
| `00` | January - Winter Forest - Clear | Invierno, bosque nevado despejado |
| `01` | January - Winter Forest - Snow | Invierno, nevando |
| `02` | February - Mountain Stream - Clear | Arroyo de montaña despejado |
| `03` | February - Mountain Stream - Cloudy | Arroyo de montaña nublado |
| `04` | March - Monolith Plains - Clear | Llanuras con monolito |
| `05` | April - Deep Forest - Clear | Bosque profundo |
| `06` | April - Deep Forest - Rain | Bosque profundo con lluvia |
| `07` | May - Jungle Waterfall - Clear | Cascada en la selva |
| `08` | May - Jungle Waterfall - Cloudy | Cascada nublada |
| `09` | May - Jungle Waterfall - Rain | Cascada con lluvia |
| `10` | June - Crystal Caves - Clear | Cueva de cristales |
| `11` | July - Desert - Clear | Desierto despejado |
| `12` | July - Desert - Cloudy | Desierto nublado |
| `13` | August - Aquarius (Coral Reef) - Clear | Arrecife de coral submarino |
| `14` | September - Seascape - Clear | Costa y océano despejado |
| `15` | September - Seascape - Cloudy | Costa nublada |
| `16` | Early October - Haunted Ruins - Clear | Ruinas de otoño temprano |
| `17` | Late October - Haunted Ruins - Clear | Ruinas de otoño tardío |
| `18` | Late October - Haunted Ruins - Rain | Ruinas bajo tormenta |
| `19` | November - Mirror Pond - Clear | Estanque espejo |
| `20` | November - Mirror Pond - Rain | Estanque con lluvia |
| `21` | December - Winter Manor - Clear | Mansión de invierno |

---

## Referencia de `config.json`

Archivo: `~/.config/living-worlds/config.json` (se recarga automáticamente al guardar).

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

| Campo | Tipo | Descripción |
|---|---|---|
| `scene` | `0`–`21` | Escena activa en modo fijo |
| `calendar_mode` | `bool` | Selecciona la escena según el mes actual |
| `random_mode` | `bool` | Rota aleatoriamente entre escenas |
| `random_delay` | `number` | Minutos entre cambios en modo aleatorio |
| `sync_time` | `bool` | Sincroniza la paleta de iluminación con el reloj |
| `time` | `0`–`24` | Hora fija cuando `sync_time` es `false` |
| `time_mult` | `number` | Multiplicador de velocidad del día (`1`, `60`, `240`…) |
| `stretch` | `string` | `"horizontal"`, `"fill"`, `"vertical"` o `"none"` |
| `shader` | `string` | `"soft"`, `"painterly"`, `"xbr"`, `"smooth"` o `"pixelated"` |
| `fps` | `5`–`60` | Cuadros por segundo objetivo (default `30`) |
| `speed` | `0.0`–`4.0` | Velocidad del ciclo de animación |
| `blend_shift` | `bool` | Interpolación suave entre pasos de paleta (`true`) o clásico (`false`) |
| `audio_enabled` | `bool` | Sonido ambiente (solo monitor principal) |
| `audio_volume` | `0.0`–`1.0` | Volumen del sonido ambiente |
| `transition_fade` | `bool` | Fundido suave al cambiar de escena |

---

## Agent Skill incluido

Este repositorio incluye el skill en [skill/living-worlds-wallpaper/SKILL.md](skill/living-worlds-wallpaper/SKILL.md) para controlar el wallpaper desde asistentes de IA compatibles con el formato *Agent Skills* (Antigravity, Claude Code, etc.), permitiéndote pedir en lenguaje natural cosas como *"poné el bosque nevado de noche"*, *"cambiá el shader a xbr"* o *"activá el ciclo día/noche real"*.

Para instalarlo automáticamente:
```bash
./install.sh --with-skill
# O especificando otro directorio de skills:
./install.sh --with-skill ~/.claude/skills/living-worlds-wallpaper
```

---

## Solución de problemas

- **Verificar capas en Hyprland:**
  ```bash
  hyprctl layers | grep -E 'Monitor|living-worlds'
  ```
- **Alto uso de CPU en NVIDIA + Wayland:** el daemon fuerza `GSK_RENDERER=gl` por defecto para evitar sobrecarga de Vulkan/DMABUF en WebKitGTK 6.0. Si bajás `fps` a `20` o `24` en `config.json` reducís todavía más el consumo.
- **WebGL no disponible / pantalla negra:** probá `living-worlds-ctl shader pixelated` para confirmar si el motor 2D funciona; si falla WebGL, revisá los logs con `journalctl --user -u living-worlds-wallpaper.service`.
- **Desinstalar todo:**
  ```bash
  ./uninstall.sh                 # Conserva ~/.config/living-worlds
  ./uninstall.sh --purge-config --remove-skill
  ```

---

## Créditos y licencias

- **Arte original *Living Worlds*:** [Mark Ferrari](https://www.markferrari.com/).
- **Motor HTML5 de *color cycling* (BlendShift):** Joseph Huckaby ([EffectGames](http://www.effectgames.com/demos/worlds/), LGPL v3.0).
- **Port web y paquete de 22 escenas:** [`jmdajm7/living-worlds`](https://github.com/jmdajm7/living-worlds).
- **Algoritmo xBR-lv2:** Hyllian.
- **Daemon Wayland, controlador CLI, upscaler WebGL, instalador y Agent Skill:** licencia MIT (ver [LICENSE](LICENSE)).
