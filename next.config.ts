import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O app roda no notebook (e depois na VPS); nada aqui é para a Vercel.
  poweredByHeader: false,
  // Na VPS, a identidade vem da rede, não de um login: qualquer site aberto no
  // celular a usaria. Gravar, o Next já recusa pela origem; isto impede que
  // o JARVIS apareça numa moldura invisível, para roubar o clique.
  headers: async () => [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] }],
  // Só no build da imagem Docker (o Dockerfile liga JARVIS_STANDALONE): gera
  // .next/standalone com um server.js e só as dependências que ele usa.
  // Fora dele, `npm run build` e `npm run start` seguem como sempre.
  output: process.env.JARVIS_STANDALONE === "1" ? "standalone" : undefined,
  // A volta do Google traz um código na URL: o `next dev` não deve registrá-la.
  logging: { incomingRequests: { ignore: [/\/api\/agenda\/retorno/] } },
  // O `next dev` escreve um AGENTS.md na raiz; as regras do repo já estão no CLAUDE.md.
  agentRules: false,
};

export default nextConfig;
