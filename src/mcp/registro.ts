// O log do MCP: uma linha por chamada, em stderr (o stdout é só do protocolo).
// Só o que está em Registro: nada de texto de tarefa, argumento nem erro do banco.

export interface Registro {
  ferramenta: string;
  resultado: string;
  ms: number;
  referencia?: string;
}

export type Registrar = (r: Registro) => void;

export const registrarEmStderr: Registrar = ({ ferramenta, resultado, ms, referencia }) => {
  process.stderr.write(`${JSON.stringify({ em: new Date().toISOString(), ferramenta, resultado, ms, referencia })}\n`);
};
