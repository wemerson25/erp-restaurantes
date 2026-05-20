function formatPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) return digits;
  if (digits.length >= 10 && digits.length <= 11) return `55${digits}`;
  return digits;
}

async function sendViaZApi(
  number: string,
  text: string,
): Promise<{ ok: boolean; error?: string }> {
  const instanceId  = process.env.ZAPI_INSTANCE_ID;
  const token       = process.env.ZAPI_TOKEN;
  const clientToken = process.env.ZAPI_CLIENT_TOKEN;

  if (!instanceId || !token) return { ok: false, error: "ZAPI_INSTANCE_ID / ZAPI_TOKEN não configurados" };

  const url = `https://api.z-api.io/instances/${instanceId}/token/${token}/send-text`;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientToken) headers["Client-Token"] = clientToken;

  try {
    console.log("[WhatsApp/z-api] POST", url, number);
    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ phone: number, message: text }),
    });
    const raw = await res.text();
    console.log("[WhatsApp/z-api] response", res.status, raw.slice(0, 400));
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${raw.slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro de rede" };
  }
}

async function sendViaN8n(
  number: string,
  text: string,
): Promise<{ ok: boolean; error?: string }> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) return { ok: false, error: "N8N_WEBHOOK_URL não configurada" };

  try {
    console.log("[WhatsApp/n8n] POST", webhookUrl, number);
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ numero: number, mensagem: text }),
    });
    const raw = await res.text();
    console.log("[WhatsApp/n8n] response", res.status, raw.slice(0, 400));
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${raw.slice(0, 200)}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro de rede" };
  }
}

async function evolutionRequest(
  endpoint: string,
  body: unknown,
): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  const baseUrl  = (process.env.EVOLUTION_API_URL ?? "").replace(/\/$/, "");
  const apiKey   = process.env.EVOLUTION_API_KEY;
  const instance = process.env.EVOLUTION_INSTANCE;

  if (!baseUrl || !apiKey || !instance) {
    return {
      ok: false,
      error: "Evolution API não configurada (EVOLUTION_API_URL / EVOLUTION_API_KEY / EVOLUTION_INSTANCE ausentes)",
    };
  }

  try {
    const url = `${baseUrl}/${endpoint}/${instance}`;
    console.log("[WhatsApp] POST", url, JSON.stringify(body).slice(0, 400));

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: apiKey },
      body: JSON.stringify(body),
    });

    const raw = await res.text();
    console.log("[WhatsApp] response", res.status, raw.slice(0, 400));

    let data: Record<string, unknown> = {};
    try { data = JSON.parse(raw); } catch { /* not JSON */ }

    if (!res.ok) {
      const msg0 = data.message ?? data.error ?? `HTTP ${res.status}: ${raw.slice(0, 400)}`;
      const msg = Array.isArray(msg0) ? (msg0 as string[]).join(", ") : String(msg0);
      return { ok: false, error: msg };
    }

    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erro de rede" };
  }
}

export async function sendWhatsAppText(
  to: string,
  message: string,
): Promise<{ ok: boolean; error?: string }> {
  const text = (message ?? "").trim();
  if (!text) {
    console.error("[WhatsApp] Bloqueado: tentativa de enviar mensagem vazia para", to);
    return { ok: false, error: "Mensagem vazia" };
  }

  const number = formatPhone(to);
  if (number.length < 12) return { ok: false, error: `Número inválido: ${to}` };

  // Prioridade: Z-API → n8n → Evolution API
  if (process.env.ZAPI_INSTANCE_ID && process.env.ZAPI_TOKEN) {
    const r = await sendViaZApi(number, text);
    if (r.ok) console.log("[WhatsApp/z-api] enviado com sucesso");
    else console.error("[WhatsApp/z-api] falha:", r.error);
    return r;
  }

  if (process.env.N8N_WEBHOOK_URL) {
    const r = await sendViaN8n(number, text);
    if (r.ok) console.log("[WhatsApp/n8n] enviado com sucesso");
    else console.error("[WhatsApp/n8n] falha:", r.error);
    return r;
  }

  const r = await evolutionRequest("message/sendText", {
    number,
    options: { delay: 1200, presence: "composing" },
    textMessage: { text },
  });

  if (r.ok) {
    console.log("[WhatsApp] enviado com sucesso. key:", r.data?.key);
    return { ok: true };
  }

  console.error("[WhatsApp] falha ao enviar:", r.error);
  return { ok: false, error: r.error };
}

export async function sendWhatsAppImage(
  to: string,
  imageBuffer: Buffer,
  caption?: string,
): Promise<{ ok: boolean; error?: string }> {
  const number = formatPhone(to);
  if (number.length < 12) return { ok: false, error: `Número inválido: ${to}` };
  const r = await evolutionRequest("message/sendMedia", {
    number,
    options: { delay: 0 },
    mediaMessage: {
      mediatype: "image",
      mimetype:  "image/png",
      caption:   caption ?? "",
      media:     imageBuffer.toString("base64"),
    },
  });
  return { ok: r.ok, error: r.error };
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
