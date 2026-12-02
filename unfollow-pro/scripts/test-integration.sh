#!/usr/bin/env bash
# Testes de integração contra um banco PostgreSQL DEDICADO a testes (as tabelas são esvaziadas).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env.test ] || { echo "Crie .env.test a partir de .env.test.example (banco exclusivo para testes)."; exit 1; }
set -a; . ./.env.test; set +a
case "$DATABASE_URL" in *test*) ;; *) echo "DATABASE_URL de teste precisa conter 'test' no nome do banco."; exit 1;; esac
npx prisma migrate deploy >/dev/null
npx tsx --test --test-concurrency=1 tests/integration/*.test.ts
