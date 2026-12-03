#!/usr/bin/env bash
# Actualiza el servidor con lo último de GitHub.
# Uso:  sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh [rama]
# Rama por defecto: master

set -euo pipefail

APP=/opt/afiliaciones-bitrix
RAMA="${1:-master}"

como_app(){ sudo -u afiliaciones -H "$@"; }

cd "$APP"

echo "== Descargando rama $RAMA"
como_app git fetch origin "$RAMA"
como_app git checkout "$RAMA"
como_app git pull --ff-only origin "$RAMA"

echo "== Página (frontend)"
como_app npm ci
como_app npm run build

echo "== Backend"
cd "$APP/backend"
como_app npm ci
como_app npx prisma migrate deploy
como_app npx prisma generate

echo "== Reiniciando backend"
systemctl restart afiliaciones-backend
sleep 2
systemctl --no-pager --lines=5 status afiliaciones-backend

echo "== Listo: $(git -C "$APP" log -1 --format='%h %s')"
