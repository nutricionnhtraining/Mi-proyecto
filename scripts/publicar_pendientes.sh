#!/usr/bin/env bash
# Publica las piezas aprobadas cuya hora ya llegó. Cron cada 15 minutos.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p datos
.venv/bin/python -m maquina publicar-pendientes >> datos/publicaciones.log 2>&1
