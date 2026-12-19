#!/usr/bin/env bash
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UPSTREAM_REPO="https://github.com/jmdajm7/living-worlds.git"

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/pixelpaper"
APP_DIR="$DATA_DIR/app"
APP_DESKTOP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/pixelpaper"
CUSTOM_DIR="$CONFIG_DIR/custom"
SYSTEMD_USER_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
SKILL_TARGET_DIR="$HOME/.gemini/config/skills/pixelpaper"

INSTALL_SYSTEMD=false
INSTALL_SKILL=false
FETCH_EXTRAS=true
START_AFTER=true
CHECK_DEPS=true

usage() {
  cat <<EOF
Uso: ./install.sh [opciones]

Opciones:
  --with-systemd        Instala y habilita el servicio systemd de usuario (pixelpaper.service)
  --with-skill [ruta]   Instala los Agent Skills (default: ~/.gemini/config/skills/pixelpaper y pixelpaper-scene-creator)
  --no-extras           No descarga las 16 escenas clásicas extra de CanvasCycle
  --no-start            No inicia el daemon al finalizar la instalación
  --skip-deps-check     Omite la verificación de dependencias Python/GTK4/WebKitGTK
  -h, --help            Muestra esta ayuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --with-systemd)
      INSTALL_SYSTEMD=true
      shift
      ;;
    --with-skill)
      INSTALL_SKILL=true
      if [[ $# -ge 2 && "$2" != --* ]]; then
        SKILL_TARGET_DIR="$2"
        shift 2
      else
        shift
      fi
      ;;
    --no-extras)
      FETCH_EXTRAS=false
      shift
      ;;
    --no-start)
      START_AFTER=false
      shift
      ;;
    --skip-deps-check)
      CHECK_DEPS=false
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Opción desconocida: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

info() { printf "\033[1;34m[pixelpaper]\033[0m %s\n" "$*"; }
warn() { printf "\033[1;33m[pixelpaper]\033[0m %s\n" "$*" >&2; }
err()  { printf "\033[1;31m[pixelpaper]\033[0m %s\n" "$*" >&2; }

check_dependencies() {
  info "Verificando dependencias del sistema..."
  for cmd in python3 git; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
      err "Falta el comando requerido: $cmd"
      exit 1
    fi
  done

  if ! python3 - <<'PY'
import sys
from ctypes import CDLL

missing = []
try:
    CDLL("libgtk4-layer-shell.so")
except OSError:
    missing.append("libgtk4-layer-shell.so (gtk4-layer-shell)")

try:
    import gi
except ImportError:
    missing.append("PyGObject (python-gobject)")
else:
    for ns, ver, pkg in [
        ("Gtk", "4.0", "gtk4"),
        ("Gtk4LayerShell", "1.0", "gtk4-layer-shell"),
        ("WebKit", "6.0", "webkitgtk-6.0"),
    ]:
        try:
            gi.require_version(ns, ver)
        except ValueError:
            missing.append(f"{ns} {ver} ({pkg})")

if missing:
    print("Faltan dependencias:", file=sys.stderr)
    for item in missing:
        print(f"  - {item}", file=sys.stderr)
    sys.exit(1)
PY
  then
    cat >&2 <<'EOF'

Instalá las dependencias según tu distribución:
  Arch / CachyOS / EndeavourOS:
    sudo pacman -S gtk4 gtk4-layer-shell webkitgtk-6.0 python-gobject git

  Fedora:
    sudo dnf install gtk4 gtk4-layer-shell webkitgtk6.0 python3-gobject git

  Debian / Ubuntu (24.04+):
    sudo apt install gir1.2-gtk-4.0 gir1.2-gtk4layershell-1.0 gir1.2-webkit-6.0 python3-gi git
EOF
    exit 1
  fi
  info "Dependencias OK."
}

if [[ "$CHECK_DEPS" == true ]]; then
  check_dependencies
fi

info "Preparando motor HTML5 y assets de Living Worlds en $APP_DIR..."
mkdir -p "$DATA_DIR"
if [[ ! -d "$APP_DIR/images" ]]; then
  git clone --depth 1 "$UPSTREAM_REPO" "$APP_DIR"
else
  info "Los assets en $APP_DIR ya existen; se conservan y se actualizan los módulos de PixelPaper."
fi

cp "$REPO_DIR/app/index.html" "$APP_DIR/index.html"
cp "$REPO_DIR/app/main.js" "$APP_DIR/main.js"
cp "$REPO_DIR/app/extra-scenes.js" "$APP_DIR/extra-scenes.js"
cp "$REPO_DIR/app/gif-decoder.js" "$APP_DIR/gif-decoder.js"
cp "$REPO_DIR/app/upscaler.js" "$APP_DIR/upscaler.js"
cp "$REPO_DIR/app/custom-player.js" "$APP_DIR/custom-player.js"
if [[ -d "$REPO_DIR/app/images/extra" ]]; then
  mkdir -p "$APP_DIR/images/extra"
  cp "$REPO_DIR/app/images/extra/"*.js "$APP_DIR/images/extra/"
fi

info "Instalando binarios en $BIN_DIR..."
mkdir -p "$BIN_DIR"
install -m 755 "$REPO_DIR/bin/pixelpaper" "$BIN_DIR/pixelpaper"
install -m 755 "$REPO_DIR/bin/pixelpaper-ctl" "$BIN_DIR/pixelpaper-ctl"

info "Instalando acceso directo (.desktop) en $APP_DESKTOP_DIR..."
mkdir -p "$APP_DESKTOP_DIR"
sed "s|@BIN_DIR@|$BIN_DIR|g" "$REPO_DIR/desktop/pixelpaper-switcher.desktop.in" \
  > "$APP_DESKTOP_DIR/pixelpaper-switcher.desktop"

mkdir -p "$CONFIG_DIR" "$CUSTOM_DIR"
if [[ ! -f "$CONFIG_DIR/config.json" ]]; then
  info "Creando configuración inicial en $CONFIG_DIR/config.json..."
  cp "$REPO_DIR/config/default-config.json" "$CONFIG_DIR/config.json"
else
  info "Conservando configuración existente en $CONFIG_DIR/config.json."
fi

if [[ "$FETCH_EXTRAS" == true ]]; then
  info "Descargando las 16 escenas clásicas extra de CanvasCycle..."
  "$BIN_DIR/pixelpaper-ctl" fetch-extras || warn "No se pudieron descargar todas las escenas extra; podés reintentar luego con: pixelpaper-ctl fetch-extras"
fi

if [[ "$INSTALL_SYSTEMD" == true ]]; then
  info "Instalando servicio systemd de usuario en $SYSTEMD_USER_DIR..."
  mkdir -p "$SYSTEMD_USER_DIR"
  sed "s|@BIN_DIR@|$BIN_DIR|g" "$REPO_DIR/systemd/pixelpaper.service.in" \
    > "$SYSTEMD_USER_DIR/pixelpaper.service"
  systemctl --user daemon-reload
  systemctl --user enable pixelpaper.service
fi

if [[ "$INSTALL_SKILL" == true ]]; then
  info "Instalando Agent Skills en $SKILL_TARGET_DIR..."
  mkdir -p "$SKILL_TARGET_DIR"
  cp "$REPO_DIR/skill/pixelpaper/SKILL.md" "$SKILL_TARGET_DIR/SKILL.md"
  CREATOR_SKILL_DIR="$(dirname "$SKILL_TARGET_DIR")/pixelpaper-scene-creator"
  if [[ -f "$REPO_DIR/skill/pixelpaper-scene-creator/SKILL.md" ]]; then
    mkdir -p "$CREATOR_SKILL_DIR"
    cp "$REPO_DIR/skill/pixelpaper-scene-creator/SKILL.md" "$CREATOR_SKILL_DIR/SKILL.md"
    info "Agent Skill creador instalado en $CREATOR_SKILL_DIR."
  fi
fi

if [[ "$START_AFTER" == true ]]; then
  if [[ -n "${WAYLAND_DISPLAY:-}" ]]; then
    info "Iniciando PixelPaper..."
    if [[ "$INSTALL_SYSTEMD" == true ]]; then
      systemctl --user restart pixelpaper.service
    else
      pkill -f "$BIN_DIR/pixelpaper" 2>/dev/null || true
      systemd-run --user --unit=pixelpaper "$BIN_DIR/pixelpaper" >/dev/null 2>&1 \
        || nohup "$BIN_DIR/pixelpaper" >/dev/null 2>&1 &
    fi
  else
    warn "WAYLAND_DISPLAY no está definido; omitiendo inicio automático."
  fi
fi

if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
  warn "$BIN_DIR no está en tu \$PATH. Agregá esta línea a tu ~/.zshrc o ~/.bashrc:"
  warn "  export PATH=\"\$HOME/.local/bin:\$PATH\""
fi

cat <<EOF

Instalación de PixelPaper completada.

Comandos útiles:
  $BIN_DIR/pixelpaper-ctl menu
  $BIN_DIR/pixelpaper-ctl list
  $BIN_DIR/pixelpaper-ctl scene harbor
  $BIN_DIR/pixelpaper-ctl add ~/ruta/a/mi-animacion.gif
  $BIN_DIR/pixelpaper-ctl shader soft
  $BIN_DIR/pixelpaper-ctl --help

Carpeta para tus wallpapers pixel art propios (.gif, .webp, .png, .webm, .mp4):
  $CUSTOM_DIR
EOF
