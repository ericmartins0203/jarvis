import { redirect } from "next/navigation";

// A home com briefing e agenda vem depois; por enquanto, as tarefas.
export default function Home() {
  redirect("/tarefas");
}
