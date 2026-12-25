// Limpa o que a pessoa (ou o Claude) escreve: tira o que não se vê e poderia
// esconder ou inverter parte do texto, e junta espaços e quebras de linha.

const INVISIVEL = /[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu;
const ZWJ = "\u200D";
const VARIACAO = /[\uFE0E\uFE0F]/;

/** Controle, direção (bidi), largura zero e afins. O que monta um emoji (👩‍💻, ❤️) fica. */
export function limparTexto(texto: string): string {
  return texto
    .replace(INVISIVEL, (c, i: number) => {
      if (/\s/.test(c)) return c;
      const antes = texto.slice(Math.max(0, i - 4), i);
      if (VARIACAO.test(c)) return /\p{Emoji}$/u.test(antes) ? c : "";
      if (c !== ZWJ) return "";
      const entreEmojis =
        /\p{Extended_Pictographic}[\uFE0F\p{Emoji_Modifier}]?$/u.test(antes) &&
        /^\p{Extended_Pictographic}/u.test(texto.slice(i + 1, i + 3));
      return entreEmojis ? c : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}
