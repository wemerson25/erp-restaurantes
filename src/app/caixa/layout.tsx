export const dynamic = "force-dynamic";

import { getSession } from "@/lib/auth";
import { ensureCaixaTables } from "@/lib/caixa-setup";
import { redirect } from "next/navigation";
import { SidebarCaixa } from "@/components/layout/sidebar-caixa";

export default async function CaixaLayout({ children }: { children: React.ReactNode }) {
  await ensureCaixaTables();
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <div className="flex h-full min-h-screen">
      <SidebarCaixa />
      <div className="flex-1 flex flex-col min-w-0 lg:ml-60">
        {children}
      </div>
    </div>
  );
}
