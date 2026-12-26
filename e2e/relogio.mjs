// Pré-carregado no servidor de cada teste (node --import): o relógio anda, mas a partir de
// E2E_AGORA. Sem isto, os testes dependeriam do dia em que rodam.
const DateReal = Date;
const desvio = DateReal.parse(process.env.E2E_AGORA) - DateReal.now();

globalThis.Date = class Date extends DateReal {
  constructor(...args) {
    super(...(args.length ? args : [DateReal.now() + desvio]));
  }
  static now() {
    return DateReal.now() + desvio;
  }
  // Próprios, e não herdados: o Next troca o Date por outro e só copia estes.
  static parse = DateReal.parse;
  static UTC = DateReal.UTC;
};
