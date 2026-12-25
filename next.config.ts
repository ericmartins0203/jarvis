import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O app roda no notebook (e depois na VPS); nada aqui é para a Vercel.
  poweredByHeader: false,
  // Só no build da imagem Docker (o Dockerfile liga JARVIS_STANDALONE): gera
  // .next/standalone com um server.js e só as dependências que ele usa.
  // Fora dele, `npm run build` e `npm run start` seguem como sempre.
  output: process.env.JARVIS_STANDALONE === "1" ? "standalone" : undefined,
  // O `next dev` escreve um AGENTS.md na raiz; as regras do repo já estão no CLAUDE.md.
  agentRules: false,
};

export default nextConfig;
