#!/usr/bin/env bash
# Actualiza el servidor con lo último de GitHub.
# Uso:  sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh [rama]
# Rama por defecto: master

set -euo pipefail

APP=/opt/afiliaciones-bitrix
RAMA="${1:-master}"

# Subcarpeta donde Apache publica la página (ver afiliaciones-apache.conf)
BASE_PATH="${BASE_PATH:-/Afiliaciones}"

# Node 22 propio de este proyecto si existe (no toca el Node de otros proyectos)
NODE_DIR=/opt/node22/bin

como_app(){ sudo -u afiliaciones -H env "PATH=$NODE_DIR:$PATH" "BASE_PATH=$BASE_PATH" "$@"; }

cd "$APP"

echo "== Descargando rama $RAMA"
como_app git fetch origin "$RAMA"
como_app git checkout "$RAMA"
como_app git pull --ff-only origin "$RAMA"

echo "== Página (frontend) en $BASE_PATH"
node_ok=$(como_app node -e 'const [a,b]=process.versions.node.split(".").map(Number);console.log(a>22||(a===22&&b>=12)?"si":"no")')
[ "$node_ok" = si ] || { echo "Se necesita Node 22.12 o superior (ver DESPLIEGUE.md, paso 1)"; exit 1; }
como_app npm ci
como_app npm run build

echo "== Backend"
cd "$APP/backend"

# Motor según DATABASE_URL de backend/.env:
# mysql://      -> MariaDB/MySQL (prisma/mariadb/schema.prisma)
# postgresql:// -> PostgreSQL    (prisma/schema.prisma)
if grep -Eq '^DATABASE_URL="?mysql://' .env; then
    ESQUEMA=prisma/mariadb/schema.prisma
else
    ESQUEMA=prisma/schema.prisma
fi
echo "   Esquema: $ESQUEMA"

como_app npm ci
como_app npx prisma migrate deploy --schema "$ESQUEMA"
como_app npx prisma generate --schema "$ESQUEMA"

echo "== Reiniciando backend"
systemctl restart afiliaciones-backend
sleep 2
systemctl --no-pager --lines=5 status afiliaciones-backend

echo "== Listo: $(como_app git -C "$APP" log -1 --format='%h %s')"
