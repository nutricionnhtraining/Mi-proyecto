#!/usr/bin/env bash
# Turno de madrugada: lo lanza cron cada noche. Deja el registro en datos/turnos.log
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p datos
{
  echo "===== $(date '+%Y-%m-%d %H:%M') ====="
  .venv/bin/python -m maquina noche
} >> datos/turnos.log 2>&1
