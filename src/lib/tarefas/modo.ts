/** Tarefas fictícias na memória, sem banco. Módulo à parte para o proxy não carregar o Prisma. */
export function modoDemo(): boolean {
  return ["1", "true", "sim"].includes((process.env.JARVIS_DEMO ?? "").trim().toLowerCase());
}
