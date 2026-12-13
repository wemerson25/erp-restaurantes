import { cookies } from "next/headers";

export interface PortalSessionUser {
  id: string;
  nome: string;
  matricula: string;
}

const COOKIE_NAME = "portal-session";

export async function getPortalSession(): Promise<PortalSessionUser | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get(COOKIE_NAME);
  if (!sessionCookie) return null;
  try {
    const decoded = Buffer.from(sessionCookie.value, "base64").toString("utf-8");
    const user = JSON.parse(decoded) as PortalSessionUser;
    if (!user.id || !user.nome) return null;
    return user;
  } catch {
    return null;
  }
}

export function createPortalSessionToken(user: PortalSessionUser): string {
  return Buffer.from(JSON.stringify(user)).toString("base64");
}

export const PORTAL_COOKIE_NAME = COOKIE_NAME;
