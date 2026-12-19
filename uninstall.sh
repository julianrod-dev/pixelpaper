#!/usr/bin/env bash
set -euo pipefail

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/pixelpaper"
APP_DESKTOP="${XDG_DATA_HOME:-$HOME/.local/share}/applications/pixelpaper-switcher.desktop"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/pixelpaper"
SYSTEMD_UNIT="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/pixelpaper.service"
SKILL_DIR="$HOME/.gemini/config/skills/pixelpaper"
CREATOR_SKILL_DIR="$HOME/.gemini/config/skills/pixelpaper-scene-creator"

PURGE_CONFIG=false
REMOVE_SKILL=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --purge-config)
      PURGE_CONFIG=true
      shift
      ;;
    --remove-skill)
      REMOVE_SKILL=true
      shift
      ;;
    -h|--help)
      cat <<EOF
Uso: ./uninstall.sh [opciones]

Opciones:
  --purge-config   También elimina ~/.config/pixelpaper (incluyendo custom/)
  --remove-skill   También elimina ~/.gemini/config/skills/pixelpaper
EOF
      exit 0
      ;;
    *)
      echo "Opción desconocida: $1" >&2
      exit 1
      ;;
  esac
done

echo "[pixelpaper] Deteniendo servicio / proceso..."
if systemctl --user is-active --quiet pixelpaper.service 2>/dev/null; then
  systemctl --user stop pixelpaper.service || true
fi
if [[ -f "$SYSTEMD_UNIT" ]]; then
  systemctl --user disable pixelpaper.service 2>/dev/null || true
  rm -f "$SYSTEMD_UNIT"
  systemctl --user daemon-reload 2>/dev/null || true
fi
pkill -f "$BIN_DIR/pixelpaper" 2>/dev/null || true

echo "[pixelpaper] Eliminando binarios, acceso directo y assets..."
rm -f "$BIN_DIR/pixelpaper" "$BIN_DIR/pixelpaper-ctl" "$APP_DESKTOP"
rm -rf "$DATA_DIR"

if [[ "$PURGE_CONFIG" == true ]]; then
  rm -rf "$CONFIG_DIR"
else
  echo "[pixelpaper] Configuración y wallpapers custom conservados en $CONFIG_DIR (usá --purge-config para borrarlos)."
fi

if [[ "$REMOVE_SKILL" == true ]]; then
  rm -rf "$SKILL_DIR" "$CREATOR_SKILL_DIR"
fi

echo "[pixelpaper] Desinstalación completada."
