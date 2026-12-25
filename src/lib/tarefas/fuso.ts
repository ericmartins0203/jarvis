// O fuso (JARVIS_TZ) e o dia de hoje nele. Sem "server-only": o MCP também usa.

import { FUSO_PADRAO, hojeNoFuso } from "./datas";

export function fusoConfigurado(): string {
  const fuso = process.env.JARVIS_TZ?.trim() || FUSO_PADRAO;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: fuso });
    return fuso;
  } catch {
    console.warn(`[jarvis] JARVIS_TZ="${fuso}" não é um fuso válido; usando ${FUSO_PADRAO}.`);
    return FUSO_PADRAO;
  }
}

export function hoje(): string {
  return hojeNoFuso(fusoConfigurado());
}
