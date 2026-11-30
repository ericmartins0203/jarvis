import { describe, expect, it } from "vitest";
import { formatarMinutos, lerEstimativa, lerLinha, lerTarefas } from "./parser";

// Mesmo formato do tarefas.md do vault, com conteúdo fictício.
const ARQUIVO = `---
title: "Tarefas"
created: 2026-11-25
atualizado: 2026-11-29
visibilidade: pessoal
---
<!-- Lista única de tarefas do JARVIS.
     Uma linha por tarefa; só o texto é obrigatório:
       - [ ] O que fazer [prazo:: AAAA-MM-DD] [prio:: alta|media|baixa] [projeto:: slug] [est:: 30m]
     Concluída: [x] + [feito:: AAAA-MM-DD]. -->
# Tarefas

O que é para fazer. Onde paramos no geral fica em [[agora]].

## Abertas

- [ ] Revisar o PR do cliente [prazo:: 2026-11-28] [prio:: alta] [projeto:: site-cliente] [est:: 1h] [adiada:: 2]
- [ ] Comprar café [prazo:: 2026-11-30] [projeto:: pessoal]
- [ ] Ler sobre embeddings

## Concluídas

- [x] Fechar a edição 12 [prazo:: 2026-11-26] [projeto:: revista] [est:: 2h30] [feito:: 2026-11-26]
`;

describe("lerTarefas", () => {
  const { tarefas, atualizado } = lerTarefas(ARQUIVO);

  it("ignora a linha de exemplo dentro do comentário", () => {
    expect(tarefas.map((t) => t.texto)).not.toContain("O que fazer");
    expect(tarefas).toHaveLength(4);
  });

  it("lê o atualizado do frontmatter", () => {
    expect(atualizado).toBe("2026-11-29");
  });

  it("guarda a linha real do arquivo", () => {
    const linhaReal = ARQUIVO.split("\n").findIndex((l) => l.includes("Revisar o PR")) + 1;
    expect(tarefas[0].linha).toBe(linhaReal);
    expect(tarefas[0].id).toBe(`L${tarefas[0].linha}`);
  });

  it("lê todos os campos de uma tarefa aberta", () => {
    expect(tarefas[0]).toMatchObject({
      texto: "Revisar o PR do cliente",
      feita: false,
      prazo: "2026-11-28",
      prio: "alta",
      projeto: "site-cliente",
      est: "1h",
      estMin: 60,
      adiada: 2,
      avisos: [],
    });
  });

  it("usa media quando a prioridade não vem", () => {
    expect(tarefas[1].prio).toBe("media");
    expect(tarefas[2].texto).toBe("Ler sobre embeddings");
    expect(tarefas[2].prazo).toBeUndefined();
    expect(tarefas[2].projeto).toBeUndefined();
  });

  it("lê a concluída com feito::", () => {
    expect(tarefas[3]).toMatchObject({ feita: true, feito: "2026-11-26", estMin: 150 });
  });

  it("não quebra com arquivo vazio ou sem frontmatter", () => {
    expect(lerTarefas("").tarefas).toEqual([]);
    expect(lerTarefas("- [ ] Só isso").tarefas[0].texto).toBe("Só isso");
  });

  it("ignora tarefas dentro de bloco de código", () => {
    const md = "```\n- [ ] exemplo\n```\n- [ ] de verdade";
    expect(lerTarefas(md).tarefas.map((t) => t.texto)).toEqual(["de verdade"]);
  });

  it("aceita CRLF e [X] maiúsculo", () => {
    const { tarefas } = lerTarefas("---\r\natualizado: 2026-01-02\r\n---\r\n- [X] Feita [feito:: 2026-01-02]\r\n");
    expect(tarefas[0]).toMatchObject({ feita: true, feito: "2026-01-02", linha: 4 });
  });
});

describe("lerLinha", () => {
  it("tira wikilinks do texto, usando o apelido quando houver", () => {
    expect(lerLinha("Ler [[agora]] e [[10-projects/x/project|o projeto X]]", 1, false).texto).toBe(
      "Ler agora e o projeto X",
    );
  });

  it("aceita os nomes longos e acento", () => {
    const t = lerLinha("Algo [prioridade:: Baixa] [estimativa:: 45m] [prio:: média]", 1, false);
    expect(t.prio).toBe("media");
    expect(t.estMin).toBe(45);
  });

  it("avisa, sem quebrar, quando um campo vem fora do formato", () => {
    const t = lerLinha("Algo [prazo:: sexta] [prio:: urgente] [est:: um pouco] [adiada:: x]", 1, false);
    expect(t.prazo).toBeUndefined();
    expect(t.prio).toBe("media");
    expect(t.avisos).toHaveLength(4);
  });

  it("recusa data que não existe", () => {
    expect(lerLinha("Algo [prazo:: 2026-02-30]", 1, false).prazo).toBeUndefined();
  });

  it("preserva campos desconhecidos", () => {
    expect(lerLinha("Algo [cliente:: ACME]", 1, false).extras).toEqual({ cliente: "ACME" });
  });
});

describe("estimativa", () => {
  it.each([
    ["15m", 15],
    ["90min", 90],
    ["1h", 60],
    ["2h30", 150],
    ["1h30m", 90],
    ["1,5h", 90],
    ["2 h", 120],
  ])("%s → %i min", (texto, min) => {
    expect(lerEstimativa(texto)).toBe(min);
  });

  it("formata de volta", () => {
    expect(formatarMinutos(45)).toBe("45m");
    expect(formatarMinutos(60)).toBe("1h");
    expect(formatarMinutos(95)).toBe("1h35");
    expect(formatarMinutos(605)).toBe("10h05");
  });
});
