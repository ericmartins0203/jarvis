// O refresh token vai cifrado para o banco (AES-256-GCM), com uma chave
// derivada do segredo do cliente do Google. Um backup do banco, sozinho, não
// dá acesso à agenda. Trocar o segredo exige reconectar.

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const VERSAO = "v1";

function chave(segredo: string): Buffer {
  return Buffer.from(hkdfSync("sha256", segredo, "", "jarvis/agenda/refresh-token", 32));
}

export function cifrar(texto: string, segredo: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave(segredo), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [VERSAO, ...[iv, c.getAuthTag(), dados].map((b) => b.toString("base64url"))].join(".");
}

/** Lança se o segredo mudou ou o conteúdo foi adulterado. */
export function decifrar(cifrado: string, segredo: string): string {
  const [versao, iv, tag, dados] = cifrado.split(".");
  if (versao !== VERSAO || !iv || !tag || !dados) throw new Error("Token em formato desconhecido.");
  const d = createDecipheriv("aes-256-gcm", chave(segredo), Buffer.from(iv, "base64url"), { authTagLength: 16 });
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(dados, "base64url")), d.final()]).toString("utf8");
}
