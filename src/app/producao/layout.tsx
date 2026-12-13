export const dynamic = "force-dynamic";

import { getSession } from "@/lib/auth";
import { ensureProducaoTables } from "@/lib/producao-setup";
import { redirect } from "next/navigation";
import { SidebarProducao } from "@/components/layout/sidebar-producao";

export default async function ProducaoLayout({ children }: { children: React.ReactNode }) {
  await ensureProducaoTables();
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="flex h-full min-h-screen">
      <SidebarProducao />
      <div className="flex-1 flex flex-col min-w-0 lg:ml-60">
        {children}
      </div>
    </div>
  );
}
