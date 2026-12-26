import { spawn } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { test as base, expect, type Page } from "@playwright/test";

export { expect };

/** Quarta-feira. O servidor e o navegador contam a partir daqui, em qualquer dia que o teste rode. */
export const HOJE = "2026-12-23";
const AGORA = `${HOJE}T10:00:00-03:00`;

const portaLivre = () =>
  new Promise<number>((pronto) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => pronto(port));
    });
  });

/** A demo guarda as mudanças na memória do servidor: cada teste liga o seu e começa do zero. */
async function ligarDemo() {
  const porta = await portaLivre();
  const url = `http://127.0.0.1:${porta}`;
  const servidor = spawn(process.execPath, ["--import", "./e2e/relogio.mjs", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", `${porta}`], {
    // O .env de quem roda não pode mudar o teste: o que está aqui vem antes dele, mesmo vazio.
    env: { ...process.env, JARVIS_DEMO: "1", E2E_AGORA: AGORA, JARVIS_URL: url, JARVIS_DONO: "", JARVIS_TZ: "", DATABASE_URL: "" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let erros = "";
  servidor.stderr.on("data", (d) => (erros += d));
  for (let i = 0; i < 100; i++) {
    if (servidor.exitCode !== null) break;
    if (await fetch(`${url}/api/tarefas`).then((r) => r.ok, () => false)) return { url, desligar: () => servidor.kill() };
    await new Promise((r) => setTimeout(r, 100));
  }
  servidor.kill();
  throw new Error(`A demo não subiu. Rode "npm run build" antes. ${erros}`);
}

export const test = base.extend<{ baseURL: string; page: Page }>({
  baseURL: async ({}, usar) => {
    const demo = await ligarDemo();
    await usar(demo.url);
    demo.desligar();
  },
  page: async ({ page, baseURL }, usar) => {
    const problemas: string[] = [];
    page.on("pageerror", (e) => problemas.push(e.message));
    await page.route((url) => url.origin !== baseURL, (rota) => {
      problemas.push(`pedido para fora: ${rota.request().url()}`);
      return rota.abort();
    });
    await page.clock.install({ time: new Date(AGORA) });
    await usar(page);
    expect(problemas, "erros na página e pedidos para fora").toEqual([]);
  },
});

/** Abre e espera o React assumir a página: antes disso, clique e tecla se perdem. */
export async function abrir(page: Page, caminho: string) {
  await page.goto(caminho);
  await page.waitForFunction(() => {
    const botao = document.querySelector("main button, main a");
    return botao && Object.keys(botao).some((k) => k.startsWith("__reactProps"));
  });
  // Mais dois quadros: é quando os efeitos ligam o teclado.
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
}

/** O que está gravado no servidor, e não só o que a tela mostra. */
export async function tarefaGravada(page: Page, texto: string): Promise<{ status: string; prazo?: string } | undefined> {
  const { tarefas } = await (await page.request.get("/api/tarefas")).json();
  return tarefas.find((t: { texto: string }) => t.texto === texto);
}
