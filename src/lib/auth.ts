import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { signToken, verifyToken } from "@/lib/session-token";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: string;
  pages?: string[];
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// Lê o cookie de sessão e confere a assinatura — sem consulta ao banco.
// Papel e páginas valem até o próximo login.
export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const user = await verifyToken<SessionUser & { kind?: string }>(cookieStore.get("session")?.value);
  if (!user || user.kind === "portal" || !user.id || !user.name || !user.role) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role, pages: user.pages };
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return signToken(user);
}
