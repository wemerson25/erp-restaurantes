import { redirect } from "next/navigation";
import { getPortalSession } from "@/lib/portal-auth";
import { PortalContent } from "./portal-content";

export default async function PortalPage() {
  const session = await getPortalSession();
  if (!session) redirect("/portal/login");

  return <PortalContent nome={session.nome} />;
}
