// Datas como strings "AAAA-MM-DD", sem hora. Toda conta é feita em dias
// inteiros (UTC), então horário de verão e fuso do servidor não interferem.
// O fuso só entra para descobrir que dia é "hoje".

export const FUSO_PADRAO = "America/Sao_Paulo";

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DIA_MS = 86_400_000;

export function ehDataValida(valor: string): boolean {
  const m = ISO.exec(valor);
  if (!m) return false;
  const [, a, mes, d] = m.map(Number);
  const data = new Date(Date.UTC(a, mes - 1, d));
  return (
    data.getUTCFullYear() === a &&
    data.getUTCMonth() === mes - 1 &&
    data.getUTCDate() === d
  );
}

/** "09:30", "23:59". Sem segundos. */
export function ehHoraValida(valor: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(valor);
}

/** "09:30" → 570. */
export function minutosDaHora(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

/** 570 → "09:30". */
export function horaDosMinutos(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

export function hojeNoFuso(fuso: string = FUSO_PADRAO, agora: Date = new Date()): string {
  // en-CA formata como AAAA-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: fuso,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
}

function paraDia(iso: string): number {
  const [a, m, d] = iso.split("-").map(Number);
  return Date.UTC(a, m - 1, d) / DIA_MS;
}

function deDia(dia: number): string {
  return new Date(dia * DIA_MS).toISOString().slice(0, 10);
}

export function somarDias(iso: string, dias: number): string {
  return deDia(paraDia(iso) + dias);
}

/** Quantos dias de `de` até `ate` (positivo se `ate` vem depois). */
export function diasEntre(de: string, ate: string): number {
  return paraDia(ate) - paraDia(de);
}

/** 0 = domingo … 6 = sábado. */
export function diaDaSemana(iso: string): number {
  return new Date(paraDia(iso) * DIA_MS).getUTCDay();
}

/** A segunda-feira da semana de `iso` (semana de segunda a domingo). */
export function inicioDaSemana(iso: string): string {
  const dow = diaDaSemana(iso);
  return somarDias(iso, dow === 0 ? -6 : 1 - dow);
}

const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = [
  "domingo",
  "segunda",
  "terça",
  "quarta",
  "quinta",
  "sexta",
  "sábado",
];
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function nomeCurtoDoDia(iso: string): string {
  return SEMANA_CURTA[diaDaSemana(iso)];
}

/** "30/11" */
export function diaMes(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

/** "sex 04/12" */
export function dataCurta(iso: string): string {
  return `${nomeCurtoDoDia(iso)} ${diaMes(iso)}`;
}

/** "segunda, 30 de novembro" */
export function dataPorExtenso(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${SEMANA_LONGA[diaDaSemana(iso)]}, ${d} de ${MESES[m - 1]}`;
}

/** "dezembro de 2026" */
export function mesPorExtenso(iso: string): string {
  const [a, m] = iso.split("-").map(Number);
  return `${MESES[m - 1]} de ${a}`;
}

/**
 * O prazo em relação a hoje, do jeito que se fala:
 * "hoje", "amanhã", "ontem", "há 3 dias", "sex 04/12".
 */
export function prazoRelativo(prazo: string, hoje: string): string {
  const d = diasEntre(hoje, prazo);
  if (d === 0) return "hoje";
  if (d === 1) return "amanhã";
  if (d === -1) return "ontem";
  if (d < 0) return `há ${-d} dias`;
  return dataCurta(prazo);
}
