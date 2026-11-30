import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O app roda no notebook e lê arquivos locais; nada aqui é para a Vercel ainda.
  poweredByHeader: false,
};

export default nextConfig;
