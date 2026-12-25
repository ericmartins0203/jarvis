import { describe, expect, it } from "vitest";
import { chaveDeOrigem, paraImportar } from "./importacao";
import { lerLinha } from "./parser";

describe("paraImportar", () => {
  it("mantém o adiada e o dia de conclusão do arquivo", () => {
    const aberta = paraImportar(lerLinha("Fictícia [prazo:: 2026-12-20] [adiada:: 3] [est:: 1h] [projeto:: demo]", 4, false));
    expect(aberta.estado).toMatchObject({ status: "a_fazer", prazo: "2026-12-20", adiada: 3, estMin: 60, projeto: "demo" });

    const feita = paraImportar(lerLinha("Feita [prazo:: 2026-12-10] [feito:: 2026-12-11]", 5, true));
    expect(feita.estado).toMatchObject({ status: "feita", feito: "2026-12-11" });
  });

  it("guarda os campos desconhecidos e os avisos", () => {
    const t = paraImportar(lerLinha("Com extra [cliente:: fictício] [est:: talvez]", 6, false));
    expect(t.extras).toEqual({ cliente: "fictício" });
    expect(t.avisos).toHaveLength(1);
    expect(t.estado.estMin).toBeUndefined();
  });

  it("a chave não depende da linha, mas muda com o conteúdo", () => {
    const a = chaveDeOrigem(lerLinha("Mesma [prazo:: 2026-12-20]", 1, false));
    expect(chaveDeOrigem(lerLinha("Mesma [prazo:: 2026-12-20]", 40, false))).toBe(a);
    expect(chaveDeOrigem(lerLinha("Mesma [prazo:: 2026-12-21]", 1, false))).not.toBe(a);
    expect(chaveDeOrigem(lerLinha("Mesma [prazo:: 2026-12-20]", 1, true))).not.toBe(a);
  });
});
