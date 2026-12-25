# Imagem do app do JARVIS. A mesma roda no notebook (compose.yaml) e,
# na Etapa 2, na VPS. O vault não entra na imagem: é montado em /vault,
# só leitura, na hora de rodar.

FROM node:22-alpine AS base
ENV NEXT_TELEMETRY_DISABLED=1

# Dependências numa camada própria: só refaz quando o package-lock muda.
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV JARVIS_STANDALONE=1
RUN npm run build

FROM base AS app
WORKDIR /app
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    SECOND_BRAIN_PATH=/vault \
    TZ=America/Sao_Paulo
# server.js e só as dependências que ele usa, mais os arquivos estáticos e as
# tarefas fictícias do modo demo.
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --chown=node:node fixtures/demo ./fixtures/demo
USER node
EXPOSE 3000
# Saudável = o servidor responde e achou o tarefas.md (a API devolve 404 sem ele).
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:3000/api/tarefas || exit 1
CMD ["node", "server.js"]
