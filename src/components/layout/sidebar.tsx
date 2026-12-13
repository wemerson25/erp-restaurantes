"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, Users, Building2, Clock, Umbrella,
  DollarSign, Briefcase, ChefHat, LogOut, Menu, X, FileX,
  Gift, CalendarDays, CalendarRange, Settings, Lock, ShieldAlert, ArrowLeftRight, SprayCan, Stethoscope,
} from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { useState } from "react";

function readUserMetaCookie(): string[] | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split(";").find((c) => c.trim().startsWith("user-meta="));
  if (!match) return null;
  try {
    const val = JSON.parse(decodeURIComponent(match.trim().slice("user-meta=".length)));
    return Array.isArray(val?.pages) && val.pages.length > 0 ? val.pages : null;
  } catch { return null; }
}

const navItems = [
  { href: "/dashboard",    label: "Dashboard",             icon: LayoutDashboard, slug: "dashboard" },
  { href: "/funcionarios", label: "Funcionários",           icon: Users,           slug: "funcionarios" },
  { href: "/restaurantes", label: "Restaurantes",           icon: Building2,       slug: "restaurantes" },
  { href: "/ponto",        label: "Controle de Ponto",      icon: Clock,           slug: "ponto" },
  { href: "/ferias",       label: "Férias",                 icon: Umbrella,        slug: "ferias" },
  { href: "/ausencias",    label: "Atestados & Faltas",     icon: FileX,           slug: "ausencias" },
  { href: "/exames",       label: "Exames (ASO)",           icon: Stethoscope,     slug: "exames" },
  { href: "/advertencias", label: "Advertências",           icon: ShieldAlert,     slug: "advertencias" },
  { href: "/folha",        label: "Folha de Pagamento",     icon: DollarSign,      slug: "folha" },
  { href: "/beneficios",   label: "Benefícios",             icon: Gift,            slug: "beneficios" },
  { href: "/feriados",     label: "Feriados/Datas Import.", icon: CalendarDays,    slug: "feriados" },
  { href: "/escala",       label: "Escala",                 icon: CalendarRange,   slug: "escala" },
  { href: "/escala/atendimento", label: "Escala Atendimento", icon: SprayCan,     slug: "escala" },
  { href: "/vagas",        label: "Recrutamento",           icon: Briefcase,       slug: "vagas" },
  { href: "/cargos",       label: "Cargos",                 icon: ChefHat,         slug: "cargos" },
  { href: "/configuracoes",label: "Configurações",          icon: Settings,        slug: "configuracoes" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [allowedPages] = useState<string[] | null>(() => readUserMetaCookie());

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="px-5 py-5 border-b border-white/10 flex flex-col items-center">
        <Image
          src="/logo-ykedin-transparent.png"
          alt="Grupo Ykedin"
          width={148} height={52}
          className="object-contain"
          style={{ filter: "brightness(0) invert(1)" }}
          priority
        />
        <p className="text-red-200 text-xs mt-2 text-center font-medium tracking-wide">RH & GESTÃO</p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map(({ href, label, icon: Icon, slug }) => {
          // item mais específico vence (ex.: /escala/atendimento não acende /escala)
          const active = pathname.startsWith(href) &&
            !navItems.some((o) => o.href !== href && o.href.startsWith(href) && pathname.startsWith(o.href));
          const locked = allowedPages !== null && !allowedPages.includes(slug);

          if (locked) {
            return (
              <div
                key={href}
                className="flex items-center gap-3 px-3 py-3 rounded-lg text-white/25 cursor-not-allowed select-none"
              >
                <Icon size={18} />
                <span className="flex-1 text-sm font-medium truncate">{label}</span>
                <div className="flex items-center gap-1 bg-white/10 rounded px-1.5 py-0.5">
                  <Lock size={10} />
                  <span className="text-xs">Bloqueado</span>
                </div>
              </div>
            );
          }

          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-all",
                active
                  ? "bg-white text-red-700 shadow-sm font-semibold"
                  : "text-white/80 hover:bg-white/10 hover:text-white"
              )}
            >
              <Icon size={18} className={active ? "text-red-600" : ""} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="px-3 py-4 border-t border-white/10 space-y-1">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 w-full px-3 py-3 rounded-lg text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-all"
        >
          <ArrowLeftRight size={18} />
          Trocar Sistema
        </Link>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 w-full px-3 py-3 rounded-lg text-sm font-medium text-white/70 hover:bg-white/10 hover:text-white transition-all"
        >
          <LogOut size={18} />
          Sair do Sistema
        </button>
        <p className="text-xs text-white/40 text-center pt-2">Grupo Ykedin © {new Date().getFullYear()}</p>
      </div>
    </div>
  );

  return (
    <>
      <button
        className="fixed top-3 left-3 z-50 lg:hidden text-white p-2.5 rounded-xl shadow-lg"
        style={{ backgroundColor: "var(--brand-red)" }}
        onClick={() => setMobileOpen(!mobileOpen)}
        aria-label="Menu"
      >
        {mobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute left-0 top-0 bottom-0 w-72" style={{ background: "linear-gradient(to bottom, var(--brand-red), var(--brand-black))" }}>
            <SidebarContent />
          </div>
        </div>
      )}

      <aside
        className="hidden lg:flex lg:flex-col lg:w-60 min-h-screen fixed left-0 top-0 bottom-0 z-30"
        style={{ background: "linear-gradient(to bottom, var(--brand-red) 0%, var(--brand-red-dark) 40%, var(--brand-black) 100%)" }}
      >
        <SidebarContent />
      </aside>
    </>
  );
}
