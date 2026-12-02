#!/usr/bin/env bash
# Atualiza a aplicação no VPS. Executar como o usuário "unfollow" dentro de /opt/unfollow-pro/app.
set -euo pipefail
cd "$(dirname "$0")/.."
git pull --ff-only
set -a; . /etc/unfollow-pro/env; set +a
bash scripts/build-release.sh
npx prisma migrate deploy
sudo systemctl restart unfollow-web unfollow-worker
sleep 3
curl -fsS http://127.0.0.1:3100/api/health && echo " — deploy concluído"
