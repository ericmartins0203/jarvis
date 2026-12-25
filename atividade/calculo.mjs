// A conta do tempo: eventos do registro → tempo por dia e projeto. Puro e sem
// dependência: o resumo do terminal e a tela /horas do app usam o mesmo.
// Tipos em calculo.d.mts.

/** Quanto tempo depois do último evento ainda conta como trabalho. */
export const TETO = 15 * 60_000;
export const DIA = 24 * 60 * 60_000;
export const FUSO = "America/Sao_Paulo";

// Dentro do mesmo quarto de hora o dia não muda (os fusos andam de 15 em 15 min):
// guarda o último de cada fuso, porque formatar evento por evento é o que custa.
const QUARTO = 15 * 60_000;
const relogios = new Map(); // fuso -> { formato, quarto, dia, ateMeiaNoite }

/** O dia no fuso e quanto falta para a meia-noite de lá. */
export function noFuso(instante, fuso = FUSO) {
  if (!relogios.has(fuso)) {
    relogios.set(fuso, { formato: new Intl.DateTimeFormat("sv-SE", { timeZone: fuso, dateStyle: "short", timeStyle: "medium" }) });
  }
  const relogio = relogios.get(fuso);
  const quarto = Math.floor(instante / QUARTO) * QUARTO;
  if (relogio.quarto !== quarto) {
    const [dia, hora] = relogio.formato.format(quarto).split(" ");
    const [h, m] = hora.split(":").map(Number);
    Object.assign(relogio, { quarto, dia, ateMeiaNoite: DIA - (h * 60 + m) * 60_000 });
  }
  return { dia: relogio.dia, ateMeiaNoite: relogio.ateMeiaNoite - (instante - quarto) };
}

/** O intervalo dividido na meia-noite: um pedaço por dia, na ordem. */
export function dividirPorDia(inicio, fim, fuso = FUSO) {
  const pedacos = [];
  do {
    const { dia, ateMeiaNoite } = noFuso(inicio, fuso);
    const ms = Math.min(fim - inicio, ateMeiaNoite);
    pedacos.push({ dia, ms });
    inicio += ms;
  } while (inicio < fim);
  return pedacos;
}

/** As linhas de um arquivo do registro. A que não dá para entender é só contada. */
export function lerEventos(texto) {
  const eventos = [];
  let ilegiveis = 0;
  for (const linha of texto.split("\n")) {
    if (!linha) continue;
    try {
      const { em, evento, sessao, projeto } = JSON.parse(linha);
      const instante = Date.parse(em);
      if (Number.isNaN(instante) || [evento, sessao, projeto].some((x) => typeof x !== "string")) throw new Error("linha incompleta");
      eventos.push({ instante, evento, sessao, projeto });
    } catch {
      ilegiveis++;
    }
  }
  return { eventos, ilegiveis };
}

/**
 * Soma os intervalos entre os eventos de cada projeto: dia → projeto → ms.
 * O tempo depois do último evento de uma sessão aberta só entra quando chega o
 * evento seguinte; com `agora`, entra até lá (ou até o teto).
 */
export function calcularTempos(eventos, { fuso = FUSO, agora } = {}) {
  const tempos = new Map();
  function somar(dia, projeto, ms) {
    if (!tempos.has(dia)) tempos.set(dia, new Map());
    const doDia = tempos.get(dia);
    doDia.set(projeto, (doDia.get(projeto) ?? 0) + ms);
  }
  function contar(projeto, inicio, fim) {
    for (const { dia, ms } of dividirPorDia(inicio, fim, fuso)) somar(dia, projeto, ms);
  }

  const encerradas = new Set();
  const projetos = new Map(); // projeto -> { abertas: sessão -> último evento, inicio, limite }
  for (const { instante, evento, sessao, projeto } of [...eventos].sort((a, b) => a.instante - b.instante)) {
    if (evento === "SessionStart") encerradas.delete(sessao);
    // Os hooks em segundo plano podem gravar depois do fim: isso não reabre a sessão.
    if (encerradas.has(sessao)) continue;

    if (!projetos.has(projeto)) projetos.set(projeto, { abertas: new Map(), inicio: instante, limite: instante });
    const atual = projetos.get(projeto);
    contar(projeto, atual.inicio, Math.min(instante, atual.limite));
    somar(noFuso(instante, fuso).dia, projeto, 0); // o projeto aparece no dia mesmo com um evento só

    if (evento === "SessionEnd") {
      encerradas.add(sessao);
      atual.abertas.delete(sessao);
    } else {
      atual.abertas.set(sessao, instante);
    }
    // O tempo corre até 15 min depois do último evento de uma sessão ainda aberta.
    atual.inicio = instante;
    atual.limite = Math.max(instante, ...[...atual.abertas.values()].map((ultimo) => ultimo + TETO));
  }
  if (agora !== undefined) {
    for (const [projeto, { inicio, limite }] of projetos) {
      if (agora > inicio && limite > inicio) contar(projeto, inicio, Math.min(agora, limite));
    }
  }
  return tempos;
}
