import { getSession } from "@/lib/auth";

/**
 * Rotas de cron só rodam:
 *  - com "Authorization: Bearer <CRON_SECRET>", que a Vercel envia nas execuções agendadas; ou
 *  - para um usuário logado como ADMIN ou RH (ex.: botão de teste em Configurações).
 * Antes, sem CRON_SECRET configurado, qualquer pessoa disparava pela URL.
 */
export async function cronAutorizado(req: Request): Promise<boolean> {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") === `Bearer ${secret}`) return true;
  const session = await getSession();
  return !!session && (session.role === "ADMIN" || session.role === "RH");
}
