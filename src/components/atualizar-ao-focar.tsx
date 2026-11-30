"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Relê os dados do servidor quando a aba volta a ficar visível — por exemplo,
 * depois de a skill `tarefas` commitar ou de um `git pull` no vault.
 */
export function AtualizarAoFocar() {
  const router = useRouter();
  useEffect(() => {
    const aoMudar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, [router]);
  return null;
}
