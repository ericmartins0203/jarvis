import { expect, it } from "vitest";
import { cifrar, decifrar } from "./cifra";

it("vai e volta, e nunca gera o mesmo texto", () => {
  const a = cifrar("token-ficticio", "segredo");
  expect(a).not.toContain("token-ficticio");
  expect(cifrar("token-ficticio", "segredo")).not.toBe(a);
  expect(decifrar(a, "segredo")).toBe("token-ficticio");
});

it("recusa outro segredo, adulteração e formato estranho", () => {
  const a = cifrar("token-ficticio", "segredo");
  const [v, iv, tag, dados] = a.split(".");
  const trocado = Buffer.from(dados, "base64url");
  trocado[0] ^= 1;
  expect(() => decifrar(a, "outro")).toThrow();
  expect(() => decifrar([v, iv, tag, trocado.toString("base64url")].join("."), "segredo")).toThrow();
  expect(() => decifrar([v, iv, tag.slice(0, 6), dados].join("."), "segredo")).toThrow();
  expect(() => decifrar("abc", "segredo")).toThrow();
});
