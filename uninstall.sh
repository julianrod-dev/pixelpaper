#!/usr/bin/env bash
set -euo pipefail

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/living-worlds-wallpaper"
APP_DESKTOP="$HOME/.local/share/applications/living-worlds-switcher.desktop"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/living-worlds"
SYSTEMD_UNIT="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user/living-worlds-wallpaper.service"
SKILL_DIR="$HOME/.gemini/config/skills/living-worlds-wallpaper"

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
  --purge-config   También elimina ~/.config/living-worlds
  --remove-skill   También elimina ~/.gemini/config/skills/living-worlds-wallpaper
EOF
      exit 0
      ;;
    *)
      echo "Opción desconocida: $1" >&2
      exit 1
      ;;
  esac
done

echo "[living-worlds] Deteniendo servicio / proceso..."
if systemctl --user is-active --quiet living-worlds-wallpaper.service 2>/dev/null; then
  systemctl --user stop living-worlds-wallpaper.service || true
fi
if [[ -f "$SYSTEMD_UNIT" ]]; then
  systemctl --user disable living-worlds-wallpaper.service 2>/dev/null || true
  rm -f "$SYSTEMD_UNIT"
  systemctl --user daemon-reload 2>/dev/null || true
fi
pkill -f "living-worlds-wallpaper" 2>/dev/null || true

echo "[living-worlds] Eliminando binarios, acceso directo y assets..."
rm -f "$BIN_DIR/living-worlds-wallpaper" "$BIN_DIR/living-worlds-ctl" "$APP_DESKTOP"
rm -rf "$DATA_DIR"

if [[ "$PURGE_CONFIG" == true ]]; then
  rm -rf "$CONFIG_DIR"
else
  echo "[living-worlds] Configuración conservada en $CONFIG_DIR (usá --purge-config para borrarla)."
fi

if [[ "$REMOVE_SKILL" == true ]]; then
  rm -rf "$SKILL_DIR"
fi

echo "[living-worlds] Desinstalación completada."
