import { NextRequest, NextResponse } from "next/server";

// Diagnóstico Z-API: /api/debug/whatsapp?to=5511999999999&msg=teste
export async function GET(req: NextRequest) {
  const to  = req.nextUrl.searchParams.get("to")  ?? "";
  const msg = req.nextUrl.searchParams.get("msg") ?? "teste de diagnóstico";

  const instanceId  = process.env.ZAPI_INSTANCE_ID  ?? "";
  const token       = process.env.ZAPI_TOKEN         ?? "";
  const clientToken = process.env.ZAPI_CLIENT_TOKEN  ?? "";

  const varsOk = { instanceId: !!instanceId, token: !!token, clientToken: !!clientToken };

  if (!instanceId || !token) {
    return NextResponse.json({ erro: "ZAPI_INSTANCE_ID / ZAPI_TOKEN não configurados", varsOk });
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
