import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { getAllEventConfigs } from "@/lib/notificacao-config";
import { ensureGestorTable } from "@/lib/gestor-setup";

// Diagnóstico Z-API: /api/debug/whatsapp?to=5511999999999&msg=teste
// Status da instância (sem enviar nada): /api/debug/whatsapp?status=1
// Config de notificações + gestores (sem enviar nada): /api/debug/whatsapp?config=1
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const to  = req.nextUrl.searchParams.get("to")  ?? "";
  const msg = req.nextUrl.searchParams.get("msg") ?? "teste de diagnóstico";
  const wantStatus = req.nextUrl.searchParams.get("status") === "1";
  const wantConfig = req.nextUrl.searchParams.get("config") === "1";

  if (wantConfig) {
    await ensureGestorTable();
    const [configs, gestores] = await Promise.all([
      getAllEventConfigs(),
      prisma.$queryRawUnsafe<{ id: string; nome: string; telefone: string; ativo: number }[]>(
        `SELECT id, nome, telefone, ativo FROM "Gestor" ORDER BY nome ASC`,
      ),
    ]);
    return NextResponse.json({ configs, gestores: gestores.map(g => ({ ...g, ativo: g.ativo === 1 })) });
  }

  const instanceId  = process.env.ZAPI_INSTANCE_ID  ?? "";
  const token       = process.env.ZAPI_TOKEN         ?? "";
  const clientToken = process.env.ZAPI_CLIENT_TOKEN  ?? "";

  const varsOk = { instanceId: !!instanceId, token: !!token, clientToken: !!clientToken };

  if (!instanceId || !token) {
    return NextResponse.json({ erro: "ZAPI_INSTANCE_ID / ZAPI_TOKEN não configurados", varsOk });
  }

  if (wantStatus) {
    const statusUrl = `https://api.z-api.io/instances/${instanceId}/token/${token}/status`;
    const headers: Record<string, string> = {};
    if (clientToken) headers["Client-Token"] = clientToken;
    try {
      const res = await fetch(statusUrl, { headers });
      const raw = await res.text();
      let data: unknown;
      try { data = JSON.parse(raw); } catch { data = raw; }
      return NextResponse.json({ varsOk, statusHttp: res.status, statusBody: data });
    } catch (e) {
      return NextResponse.json({ varsOk, erro: e instanceof Error ? e.message : String(e) });
    }
  }

  const phone = to.replace(/\D/g, "") || "NUMERO_NAO_INFORMADO";
  const url   = `https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientToken) headers["Client-Token"] = clientToken;

  let result: unknown;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ phone, message: msg }),
    });
    const raw = await res.text();
    let data: unknown;
    try { data = JSON.parse(raw); } catch { data = raw; }
    result = { status: res.status, ok: res.ok, body: data };
  } catch (e) {
    result = { erro: e instanceof Error ? e.message : String(e) };
  }

  return NextResponse.json({ url, phone, varsOk, result });
}
