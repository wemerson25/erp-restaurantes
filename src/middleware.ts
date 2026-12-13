import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/session-token";

const PUBLIC_PATHS = ["/login", "/contagem", "/candidatar", "/integracao", "/cronometro", "/conferencia-caixa"];

const RH_ROLES = new Set(["ADMIN", "RH", "GERENTE"]);
const COMPRAS_ROLES = new Set(["ADMIN", "RH", "GERENTE", "COMPRAS", "ESTOQUE"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/logo") ||
    pathname.startsWith("/api/")
  ) {
    return NextResponse.next();
  }

  // Portal do Colaborador tem autenticação própria (cookie "portal-session"),
  // separada do login administrativo — não passa pelo middleware de sessão RH.
  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    return NextResponse.next();
  }

  if (PUBLIC_PATHS.some((p) => pathname === p)) {
    return NextResponse.next();
  }

  // Cookie ausente, adulterado ou expirado → login. Tokens antigos (sem assinatura) também caem aqui.
  const user = await verifyToken<{ id: string; role: string; pages?: string[]; kind?: string }>(
    request.cookies.get("session")?.value,
  );
  if (!user || user.kind === "portal") {
    const res = NextResponse.redirect(new URL("/login", request.url));
    res.cookies.set("session", "", { maxAge: 0, path: "/" });
    return res;
  }

  try {
    const role = user.role ?? "";
    const pages = Array.isArray(user.pages) && user.pages.length > 0 ? user.pages : null;

    // ADMIN — acesso total
    if (role === "ADMIN") return NextResponse.next();

    // Bloqueado
    if (role === "BLOQUEADO") return NextResponse.redirect(new URL("/login", request.url));

    // Página inicial sempre permitida
    if (pathname === "/") return NextResponse.next();

    // Gerenciar acessos — só ADMIN
    if (pathname.startsWith("/acessos")) {
      return NextResponse.redirect(new URL("/", request.url));
    }

    // Restrição por páginas específicas (cross-módulo)
    if (pages) {
      const allowed = pages.some((p) =>
        pathname === `/${p}` || pathname.startsWith(`/${p}/`)
      );
      if (!allowed) {
        return NextResponse.redirect(new URL(`/${pages[0]}`, request.url));
      }
      return NextResponse.next();
    }

    // Sem restrição de páginas: usa lógica por role de módulo

    // COMPRAS/ESTOQUE puro → apenas /compras
    if (COMPRAS_ROLES.has(role) && !RH_ROLES.has(role)) {
      if (!pathname.startsWith("/compras")) {
        return NextResponse.redirect(new URL("/compras", request.url));
      }
      return NextResponse.next();
    }

    // RH e GERENTE → acesso total à gestão
    if (RH_ROLES.has(role)) {
      return NextResponse.next();
    }

    return NextResponse.redirect(new URL("/login", request.url));
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico).*)"],
};
