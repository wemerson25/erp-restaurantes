import { Header } from "@/components/layout/header";
import { Sidebar } from "@/components/layout/sidebar";
import { getSession } from "@/lib/auth";
import { AdvertenciasContent } from "./advertencias-content";

export default async function AdvertenciasPage() {
  const session = await getSession();
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <div className="flex-1 min-w-0 lg:ml-60">
        <Header title="Advertências" subtitle="Registro disciplinar" user={session} />
        <main className="p-4 sm:p-6">
          <AdvertenciasContent />
        </main>
      </div>
    </div>
  );
}
