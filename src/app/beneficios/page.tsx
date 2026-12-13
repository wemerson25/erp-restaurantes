import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { BeneficiosContent } from "./beneficios-content";

export default async function BeneficiosPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <div className="flex h-full min-h-screen">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 lg:ml-60">
        <Header title="Benefícios" subtitle="Folgas benefício dos colaboradores" user={session} />
        <main className="flex-1 p-3 sm:p-6">
          <BeneficiosContent />
        </main>
      </div>
    </div>
  );
}
