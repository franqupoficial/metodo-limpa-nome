#!/usr/bin/env bash
# Gera o build de produção autocontido em .next/standalone (inclui arquivos estáticos).
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci
npx prisma generate
npx next build
cp -r .next/static .next/standalone/.next/static
[ -d public ] && cp -r public .next/standalone/public || true
echo "Build pronto em .next/standalone (inicie com: node .next/standalone/server.js)"
