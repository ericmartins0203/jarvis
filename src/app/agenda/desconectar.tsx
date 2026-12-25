"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { desconectarAgenda } from "./acoes";

export function Desconectar() {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button type="button" onClick={() => setConfirmando(true)} className="text-[0.9375rem] text-oxido hover:underline">
        Desconectar
      </button>
    );
  }
  return (
    <form action={desconectarAgenda} className="flex flex-wrap items-center gap-2 text-[0.9375rem]">
      <span>Os compromissos somem daqui. A sua agenda não muda.</span>
      <Botao />
      <button type="button" onClick={() => setConfirmando(false)} className="px-1.5 py-1 text-grafite hover:text-tinta">
        Manter
      </button>
    </form>
  );
}

function Botao() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="rounded-[4px] bg-oxido px-2.5 py-1 font-semibold text-fundo disabled:opacity-60">
      {pending ? "Desconectando…" : "Desconectar"}
    </button>
  );
}
