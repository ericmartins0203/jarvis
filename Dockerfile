# Imagens do JARVIS. As mesmas rodam no notebook e na VPS (compose.yaml):
#   app        — o servidor do Next (standalone), sem root
#   mcp        — o servidor MCP, um arquivo só, iniciado pelo Claude (docs/mcp.md)
#   migracoes  — roda `prisma migrate deploy` e sai

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1
# O motor de migração do Prisma precisa do OpenSSL (e o npm ci detecta a versão).
RUN apk add --no-cache openssl

# Dependências numa camada própria: só refaz quando o package-lock ou o schema
# mudam. O postinstall gera o cliente do Prisma e baixa o motor de migração.
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV JARVIS_STANDALONE=1
RUN npx prisma generate && npm run build

FROM base AS migracoes
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

# Um arquivo só, com as dependências dentro. Não precisa do build do Next.
FROM base AS mcp-build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run mcp:bundle

FROM base AS mcp
WORKDIR /app
ENV NODE_ENV=production
COPY --from=mcp-build /app/dist/mcp.mjs ./mcp.mjs
USER node
CMD ["node", "mcp.mjs"]

FROM base AS app
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    TZ=America/Sao_Paulo
# server.js e só as dependências que ele usa, mais os arquivos estáticos e as
# tarefas fictícias do modo demo.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --chown=node:node fixtures/demo ./fixtures/demo
USER node
EXPOSE 3000
# Saudável = o servidor responde e consegue ler as tarefas do banco. Com JARVIS_DONO,
# o app não abre exceção nem para isto: o healthcheck se identifica como o dono.
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -q --spider --header "Tailscale-User-Login: $JARVIS_DONO" http://127.0.0.1:3000/api/tarefas || exit 1
CMD ["node", "server.js"]
