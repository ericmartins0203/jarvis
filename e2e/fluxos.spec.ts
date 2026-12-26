import type { Locator, Page } from "@playwright/test";
import { abrir, expect, tarefaGravada, test } from "./base";

// Os fluxos que já quebraram, no navegador e sobre a demo. Poucos, de propósito: a regra fica
// nos testes de unidade; aqui, só o que depende de clique, foco, arrasto e tamanho de tela.

test("CA-01: cria uma tarefa só com o teclado", async ({ page }) => {
  await abrir(page, "/tarefas");
  await page.keyboard.press("n");
  const dialogo = page.getByRole("dialog", { name: "Nova tarefa" });
  await expect(dialogo.getByLabel("O que fazer")).toBeFocused();
  await page.keyboard.type("Tarefa fictícia pelo teclado");
  const criar = dialogo.getByRole("button", { name: "Criar tarefa" });
  for (let i = 0; i < 20 && !(await criar.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");

  await expect(dialogo).toBeHidden();
  await expect(page.getByRole("button", { name: "Concluir: Tarefa fictícia pelo teclado" })).toBeVisible();
  expect(await tarefaGravada(page, "Tarefa fictícia pelo teclado")).toMatchObject({ status: "a_fazer" });
});

test("CA-01: conclui e reabre", async ({ page }) => {
  const texto = "Renovar o domínio do portfólio";
  await abrir(page, "/tarefas");
  await page.getByRole("button", { name: `Concluir: ${texto}` }).click();
  await expect(page.getByRole("button", { name: `Concluir: ${texto}` })).toBeHidden();
  await expect.poll(async () => (await tarefaGravada(page, texto))?.status).toBe("feita");

  await page.getByText(/concluídas? nos últimos 30 dias/).click();
  await page.getByRole("button", { name: `Reabrir: ${texto}` }).click();
  await expect(page.getByRole("button", { name: `Concluir: ${texto}` })).toBeVisible();
  await expect.poll(async () => (await tarefaGravada(page, texto))?.status).toBe("a_fazer");
});

test("CA-01: arrasta uma tarefa para outro dia da semana, e ela fica lá", async ({ page }) => {
  const texto = "Escrever o post sobre o motor trocável do JARVIS";
  const dia = (nome: string) => page.getByRole("region", { name: `${nome}, sem horário` });
  await abrir(page, "/tarefas?v=semana");
  await arrastar(page, dia("sexta, 25 de dezembro").getByRole("button", { name: texto }), dia("quinta, 24 de dezembro"));

  await expect(dia("quinta, 24 de dezembro").getByRole("button", { name: texto })).toBeVisible();
  await expect.poll(async () => (await tarefaGravada(page, texto))?.prazo).toBe("2026-12-24");
  await page.reload();
  await expect(dia("quinta, 24 de dezembro").getByRole("button", { name: texto })).toBeVisible();
});

for (const intervalo of [0, 250]) {
  test(`CA-01, CA-03: clique duplo (${intervalo} ms) em Confirmar decide só aquela sugestão`, async ({ page }) => {
    await abrir(page, "/horas");
    const esperando = page.getByRole("button", { name: /^Confirmar .+ de dezembro$/ });
    await expect(esperando).toHaveCount(5);
    await cliqueDuplo(page, esperando.first(), intervalo);

    await expect(page.getByText(/esperam decisão/)).toHaveText("4 esperam decisão");
    await expect(page.locator("[data-sugestao]").first()).toContainText("Confirmada");
    await page.reload();
    await expect(esperando).toHaveCount(4);
  });
}

test("CA-01, CA-03: o segundo clique em Fechar não aperta o botão que estava atrás do diálogo", async ({ page }) => {
  await abrir(page, "/horas");
  await page.getByRole("button", { name: "Lançar horas" }).click();
  const fechar = page.getByRole("dialog").getByRole("button", { name: "Fechar" });
  const { x, y, width, height } = (await fechar.boundingBox())!;
  const [cx, cy] = [x + width / 2, y + height / 2];
  // Põe uma sugestão exatamente atrás do Fechar, como acontece conforme a altura da janela.
  await page.locator("[data-sugestao]").first().evaluate((linha, ponto) => {
    const confirmar = linha.querySelector("button")!;
    const r = confirmar.getBoundingClientRect();
    linha.style.position = "relative";
    linha.style.left = `${ponto[0] - r.x - r.width / 2}px`;
    linha.style.top = `${ponto[1] - r.y - r.height / 2}px`;
    linha.style.zIndex = "1";
  }, [cx, cy]);

  await cliqueDuplo(page, fechar, 120);
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText(/esperam decisão/)).toHaveText("5 esperam decisão");
  // O terceiro vale: a trava é para o gesto repetido, não para o botão.
  await page.mouse.click(cx, cy);
  await expect(page.getByText(/esperam decisão/)).toHaveText("4 esperam decisão");
});

test("CA-01: a página inicial cabe em 1280×800, sem rolagem", async ({ page }) => {
  await abrir(page, "/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(await sobra(page)).toEqual({ altura: 0, largura: 0 });
});

test.describe("no celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  for (const caminho of ["/", "/tarefas", "/tarefas?v=semana", "/tarefas?v=mes", "/tarefas?v=projetos", "/horas", "/agenda"]) {
    test(`CA-01: ${caminho} não rola para o lado em 390 px`, async ({ page }) => {
      await abrir(page, caminho);
      expect((await sobra(page)).largura).toBe(0);
    });
  }
});

/** Quanto a página passa da janela, em px. */
async function sobra(page: Page) {
  const { width, height } = page.viewportSize()!;
  const conteudo = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
  return { largura: Math.max(0, conteudo[0] - width), altura: Math.max(0, conteudo[1] - height) };
}

async function cliqueDuplo(page: Page, alvo: Locator, intervalo: number) {
  await alvo.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await alvo.boundingBox())!;
  const [cx, cy] = [x + width / 2, y + height / 2];
  await page.mouse.click(cx, cy);
  if (intervalo) await page.waitForTimeout(intervalo);
  // Um clique só, com `detail` 2. O `mouse.click({ clickCount: 2 })` daria mais dois.
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  // Tempo de sobra para o segundo clique gravar, se ele valesse.
  await page.waitForTimeout(500);
}

async function arrastar(page: Page, de: Locator, para: Locator) {
  await de.scrollIntoViewIfNeeded();
  const a = (await de.boundingBox())!;
  const b = (await para.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}
