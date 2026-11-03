#!/bin/sh
# Aplica as migrations pendentes e sobe o servidor. `set -e`: migration falhou = container não sobe.
set -e

if [ -z "$DATABASE_URL" ]; then
  echo "✖ DATABASE_URL não configurada." >&2
  exit 1
fi

echo "→ Aplicando migrations…"
node dist-scripts/migrate.js

echo "→ Iniciando o servidor na porta ${PORT:-3000}…"
exec node server.js
