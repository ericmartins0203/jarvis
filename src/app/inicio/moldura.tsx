// O desenho fixo do painel: moldura e placa do título. Enfeite puro, sem
// texto nem número; some no celular. As linhas dos painéis até o anel são CSS.

export function Moldura() {
  return <div aria-hidden className="moldura-geral" />;
}

/** A placa pendurada no alto da moldura. */
export function Placa() {
  return (
    <svg aria-hidden viewBox="0 0 440 60" className="placa-desenho">
      <path d="M0 -3H440V1H404L368 47H72L36 1H0Z" fill="var(--fundo)" />
      <path d="M2 1H36L72 47H368L404 1H438" fill="none" stroke="var(--robo)" strokeWidth="1.5" />
      <path d="M58 1L88 39H352L382 1" fill="none" stroke="var(--linha)" />
      <path d="M150 47H290" stroke="var(--tinta)" strokeWidth="3" />
    </svg>
  );
}
