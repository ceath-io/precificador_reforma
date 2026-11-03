# Imagem de produção do módulo de Precificação.
#   docker build -t precificacao .
#   docker run -e DATABASE_URL=postgres://... -p 3000:3000 precificacao
# Ao subir, o container APLICA AS MIGRATIONS pendentes (idempotente, com ledger e lock) e só então inicia
# o servidor — falhou a migration, o container não sobe (fail-fast: nada de app "saudável" sem schema).
FROM node:22-alpine AS base

# ─── Dependências ──────────────────────────────────────────────────────────────
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

# ─── Build ─────────────────────────────────────────────────────────────────────
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
RUN npm run build
# Scripts de linha de comando (migrar, criar usuário) em JS puro, com o `pg` embutido — a imagem final
# não carrega tsx nem TypeScript.
RUN npx esbuild scripts/migrate.ts scripts/criar-usuario.ts --bundle --platform=node --target=node20 \
      --outdir=dist-scripts --external:pg-native --log-level=warning

# ─── Runner ────────────────────────────────────────────────────────────────────
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV TZ=America/Sao_Paulo
RUN apk add --no-cache tzdata && \
    addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/db/migrations ./db/migrations
COPY --from=builder --chown=nextjs:nodejs /app/dist-scripts ./dist-scripts
COPY --chown=nextjs:nodejs docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

USER nextjs
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/login >/dev/null 2>&1 || exit 1
ENTRYPOINT ["./docker-entrypoint.sh"]
