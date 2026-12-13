import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { AtendimentoContent } from "./atendimento-content";

export default async function EscalaAtendimentoPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <div className="flex h-full min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 lg:ml-60">
        <Header
          title="Escala do Atendimento"
          subtitle="Equipe de almoço e jantar e rodízio das tarefas de limpeza — Ykedin Jacobina"
          user={session}
        />
        <main className="flex-1 p-3 sm:p-6">
          <AtendimentoContent />
        </main>
      </div>
    </div>
  );
}
