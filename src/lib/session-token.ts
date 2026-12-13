// Tokens de sessão assinados com HMAC-SHA256.
// Formato: base64url(JSON) + "." + base64url(assinatura).
// Usa Web Crypto para funcionar tanto no middleware quanto nas rotas.

const DEV_FALLBACK_SECRET = "dev-only-session-secret-nao-usar-em-producao";

function getSecret(): string | null {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  // Em produção, sem segredo configurado, nenhuma sessão é aceita nem criada.
  if (process.env.NODE_ENV === "production") return null;
  return DEV_FALLBACK_SECRET;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Valor máximo de vida do token (segundos) — igual ao maxAge dos cookies. */
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

export async function signToken(payload: object): Promise<string> {
  const secret = getSecret();
  if (!secret) throw new Error("SESSION_SECRET não configurado (mínimo 32 caracteres)");
  const body = toBase64Url(
    new TextEncoder().encode(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE })),
  );
  const sig = toBase64Url(await hmac(secret, body));
  return `${body}.${sig}`;
}

export async function verifyToken<T>(token: string | undefined | null): Promise<T | null> {
  if (!token) return null;
  const secret = getSecret();
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  try {
    const expected = await hmac(secret, body);
    if (!timingSafeEqual(expected, fromBase64Url(sig))) return null;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as T & { exp?: number };
    if (typeof data.exp !== "number" || data.exp < Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}
