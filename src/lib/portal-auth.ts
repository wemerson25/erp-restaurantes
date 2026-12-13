import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/session-token";

export interface PortalSessionUser {
  id: string;
  nome: string;
  matricula: string;
}

const COOKIE_NAME = "portal-session";

export async function getPortalSession(): Promise<PortalSessionUser | null> {
  const cookieStore = await cookies();
  const user = await verifyToken<PortalSessionUser & { kind?: string }>(cookieStore.get(COOKIE_NAME)?.value);
  // "kind" impede que um token do portal seja usado como sessão administrativa e vice-versa.
  if (!user || user.kind !== "portal" || !user.id || !user.nome) return null;
  return { id: user.id, nome: user.nome, matricula: user.matricula };
}

export async function createPortalSessionToken(user: PortalSessionUser): Promise<string> {
  return signToken({ ...user, kind: "portal" });
}

export const PORTAL_COOKIE_NAME = COOKIE_NAME;
