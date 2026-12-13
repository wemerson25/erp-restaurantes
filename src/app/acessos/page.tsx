"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft, Shield, ShieldOff, Loader2, RefreshCw,
  ChevronDown, ChevronUp, Check, Users, ShoppingCart,
} from "lucide-react";
import Image from "next/image";

// ─── Definição de páginas ─────────────────────────────────────────────────────

const RH_PAGES = [
  { slug: "dashboard",    label: "Dashboard" },
  { slug: "funcionarios", label: "Funcionários" },
  { slug: "restaurantes", label: "Restaurantes" },
  { slug: "ponto",        label: "Controle de Ponto" },
  { slug: "ferias",       label: "Férias" },
  { slug: "ausencias",    label: "Atestados & Faltas" },
  { slug: "exames",       label: "Exames ocupacionais (ASO)" },
  { slug: "folha",        label: "Folha de Pagamento" },
  { slug: "beneficios",   label: "Benefícios" },
  { slug: "feriados",     label: "Feriados e Datas Importantes" },
  { slug: "escala",       label: "Escala" },
  { slug: "vagas",        label: "Recrutamento" },
  { slug: "cargos",       label: "Cargos" },
  { slug: "configuracoes",label: "Configurações" },
];

const COMPRAS_PAGES = [
  { slug: "compras",             label: "Compras / Dashboard" },
  { slug: "compras/requisicoes", label: "Requisições de Compra" },
  { slug: "compras/servicos",    label: "Serviços & Reparos" },
  { slug: "compras/estoque",     label: "Controle de Estoque" },
];

const ALL_SLUGS = [...RH_PAGES.map((p) => p.slug), ...COMPRAS_PAGES.map((p) => p.slug)];

// ─── Tipos ────────────────────────────────────────────────────────────────────

type UserRow = { id: string; name: string; email: string; role: string; pages: string | null; source: "user" };
type RespRow = { id: string; nome: string; login: string | null; cargo: string | null; permissao: string | null; ativo: number; pages: string | null; source: "responsavel" };

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrador", GERENTE: "Gerente", RH: "RH",
  COMPRAS: "Compras", ESTOQUE: "Estoque", BLOQUEADO: "Bloqueado",
};
const ROLE_COLORS: Record<string, string> = {
  ADMIN: "bg-purple-100 text-purple-700", GERENTE: "bg-blue-100 text-blue-700",
  RH: "bg-green-100 text-green-700", COMPRAS: "bg-orange-100 text-orange-700",
  ESTOQUE: "bg-yellow-100 text-yellow-700", BLOQUEADO: "bg-red-100 text-red-600",
};
const USER_ROLES = ["ADMIN", "RH", "GERENTE", "COMPRAS", "ESTOQUE", "BLOQUEADO"];
const RESP_ROLES = ["COMPRAS", "ESTOQUE", "GERENTE", "ADMIN", "BLOQUEADO"];

function parsePages(raw: string | null): string[] {
  if (!raw) return [];
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a : []; } catch { return []; }
}

// ─── Seção de checkboxes de módulo ───────────────────────────────────────────

function ModuleSection({
  title, icon: Icon, color, pages, selected, onChange,
}: {
  title: string;
  icon: React.ElementType;
  color: string;
  pages: { slug: string; label: string }[];
  selected: string[];
  onChange: (slugs: string[]) => void;
}) {
  const moduleSlugs = pages.map((p) => p.slug);
  const checkedInModule = selected.filter((s) => moduleSlugs.includes(s));
  const allChecked = checkedInModule.length === pages.length;
  const noneChecked = checkedInModule.length === 0;

  function togglePage(slug: string) {
    onChange(
      selected.includes(slug)
        ? selected.filter((s) => s !== slug)
        : [...selected, slug]
    );
  }
  function selectAll() { onChange([...selected.filter((s) => !moduleSlugs.includes(s)), ...moduleSlugs]); }
  function clearAll()  { onChange(selected.filter((s) => !moduleSlugs.includes(s))); }

  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <div className={`flex items-center justify-between px-3 py-2 ${color}`}>
        <div className="flex items-center gap-2">
          <Icon size={14} />
          <span className="text-xs font-bold uppercase tracking-wide">{title}</span>
          <span className="text-xs opacity-70">
            {noneChecked ? "acesso completo" : `${checkedInModule.length}/${pages.length} liberadas`}
          </span>
        </div>
        <div className="flex gap-1.5">
          <button onClick={clearAll} className={`text-xs px-2 py-0.5 rounded transition-colors ${noneChecked ? "bg-white/30 font-semibold" : "hover:bg-white/20"}`}>
            Completo
          </button>
          <button onClick={selectAll} className={`text-xs px-2 py-0.5 rounded transition-colors ${allChecked ? "bg-white/30 font-semibold" : "hover:bg-white/20"}`}>
            Todas
          </button>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 p-2">
        {pages.map(({ slug, label }) => {
          const checked = selected.includes(slug);
          return (
            <button
              key={slug}
              onClick={() => togglePage(slug)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-left transition-colors ${
                checked
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                  : "bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10 hover:text-white"
              }`}
            >
              <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${checked ? "bg-emerald-500" : "border border-white/30"}`}>
                {checked && <Check size={10} className="text-white" />}
              </div>
              {label}
            </button>
          );
        })}
      </div>
      {noneChecked && (
        <p className="px-3 pb-2 text-xs text-slate-500">
          Nenhuma seleção = acesso livre a todas as funções deste módulo
        </p>
      )}
    </div>
  );
}

// ─── Card de usuário ──────────────────────────────────────────────────────────

function UserCard({
  id, displayName, subtitle, role, pagesRaw, ativo, source, roleOptions,
  onUpdate,
}: {
  id: string; displayName: string; subtitle: string; role: string;
  pagesRaw: string | null; ativo?: number; source: "user" | "responsavel";
  roleOptions: string[];
  onUpdate: (id: string, source: "user" | "responsavel", patch: Record<string, unknown>) => Promise<void>;
}) {
  const [expanded, setExpanded]       = useState(false);
  const [localRole, setLocalRole]     = useState(role);
  const [selectedPages, setSelectedPages] = useState<string[]>(parsePages(pagesRaw));
  const [novaSenha, setNovaSenha]     = useState("");
  const [saving, setSaving]           = useState(false);

  const blocked = source === "user" ? localRole === "BLOQUEADO" : ativo === 0;
  const pagesCount = selectedPages.filter((s) => ALL_SLUGS.includes(s)).length;

  async function save() {
    setSaving(true);
    const pages = selectedPages.length > 0 ? selectedPages : null;
    const patch: Record<string, unknown> = { role: localRole, pages };
    if (source === "responsavel" && novaSenha.trim()) patch.senha = novaSenha.trim();
    await onUpdate(id, source, patch);
    setNovaSenha("");
    setSaving(false);
    setExpanded(false);
  }

  async function toggleBlock() {
    if (source === "user") {
      const newRole = localRole === "BLOQUEADO" ? "COMPRAS" : "BLOQUEADO";
      setLocalRole(newRole);
      await onUpdate(id, "user", { role: newRole, pages: null });
    } else {
      await onUpdate(id, "responsavel", { ativo: ativo === 0 ? 1 : 0 });
    }
  }

  return (
    <div className={`border-b border-white/5 last:border-0 ${blocked ? "opacity-50" : ""}`}>
      {/* Linha principal */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${source === "user" ? "bg-purple-500/20 text-purple-300" : "bg-blue-500/20 text-blue-300"}`}>
          {displayName.charAt(0).toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white text-sm font-medium truncate">
            {displayName}
            {blocked && <span className="ml-2 text-xs text-red-400 font-normal">bloqueado</span>}
          </p>
          <p className="text-slate-400 text-xs truncate">{subtitle}</p>
          {!blocked && pagesCount > 0 && (
            <p className="text-slate-500 text-xs mt-0.5">{pagesCount} função{pagesCount > 1 ? "ões" : ""} liberada{pagesCount > 1 ? "s" : ""}</p>
          )}
          {!blocked && pagesCount === 0 && (
            <p className="text-slate-600 text-xs mt-0.5">Acesso completo ao módulo</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold hidden sm:inline ${ROLE_COLORS[localRole] ?? "bg-gray-100 text-gray-600"}`}>
            {ROLE_LABELS[localRole] ?? localRole}
          </span>
          <button
            onClick={() => setExpanded((v) => !v)}
            className="p-1.5 rounded-lg bg-white/10 text-white/70 hover:bg-white/20 transition-colors"
            title="Editar permissões"
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
          <button
            onClick={toggleBlock}
            title={blocked ? "Reativar acesso" : "Bloquear acesso"}
            className={`p-1.5 rounded-lg transition-colors ${blocked ? "bg-green-500/20 text-green-400 hover:bg-green-500/30" : "bg-red-500/20 text-red-400 hover:bg-red-500/30"}`}
          >
            {blocked ? <Shield size={14} /> : <ShieldOff size={14} />}
          </button>
        </div>
      </div>

      {/* Painel expandido */}
      {expanded && (
        <div className="mx-4 mb-4 rounded-xl bg-white/5 border border-white/10 p-4 space-y-4">
          {/* Nível de acesso */}
          <div>
            <label className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2 block">Nível de acesso</label>
            <div className="flex flex-wrap gap-2">
              {roleOptions.map((r) => (
                <button
                  key={r}
                  onClick={() => setLocalRole(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    localRole === r
                      ? (ROLE_COLORS[r] ?? "bg-white text-black") + " ring-2 ring-white/30"
                      : "bg-white/10 text-white/60 hover:bg-white/20"
                  }`}
                >
                  {ROLE_LABELS[r] ?? r}
                </button>
              ))}
            </div>
          </div>

          {/* Funções dos módulos */}
          {localRole !== "BLOQUEADO" && localRole !== "ADMIN" && (
            <div className="space-y-3">
              <div>
                <label className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-1 block">
                  Funções permitidas por módulo
                </label>
                <p className="text-slate-500 text-xs mb-3">
                  Selecione as funções liberadas. Deixar um módulo sem seleção = acesso completo a ele.
                  O usuário poderá acessar funções de ambos os módulos.
                </p>
              </div>

              <ModuleSection
                title="RH & Gestão"
                icon={Users}
                color="bg-red-900/40 text-red-200"
                pages={RH_PAGES}
                selected={selectedPages}
                onChange={setSelectedPages}
              />

              <ModuleSection
                title="Compras & Estoque"
                icon={ShoppingCart}
                color="bg-blue-900/40 text-blue-200"
                pages={COMPRAS_PAGES}
                selected={selectedPages}
                onChange={setSelectedPages}
              />
            </div>
          )}

          {localRole === "ADMIN" && (
            <p className="text-slate-400 text-xs">Administradores têm acesso total — sem restrições.</p>
          )}

          {/* Senha de acesso (só responsáveis de compras) */}
          {source === "responsavel" && localRole !== "BLOQUEADO" && (
            <div>
              <label className="text-slate-400 text-xs font-semibold uppercase tracking-wide mb-2 block">
                Definir/redefinir senha
              </label>
              <input
                type="text"
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                placeholder="Deixe em branco para manter a atual"
                className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}

          {/* Botões */}
          <div className="flex justify-end gap-2 pt-1">
            <button
              onClick={() => { setExpanded(false); setLocalRole(role); setSelectedPages(parsePages(pagesRaw)); setNovaSenha(""); }}
              className="px-4 py-2 rounded-lg border border-white/20 text-white/60 text-sm hover:bg-white/10 transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={save}
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold disabled:opacity-50 flex items-center gap-2 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              Salvar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Página ───────────────────────────────────────────────────────────────────

export default function AcessosPage() {
  const router = useRouter();
  const [users, setUsers]             = useState<UserRow[]>([]);
  const [responsaveis, setResponsaveis] = useState<RespRow[]>([]);
  const [loading, setLoading]         = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/admin/usuarios");
    if (res.status === 403) { router.replace("/"); return; }
    const data = await res.json();
    setUsers(data.users ?? []);
    setResponsaveis(data.responsaveis ?? []);
    setLoading(false);
  }, [router]);

  useEffect(() => { load(); }, [load]);

  async function updateUser(id: string, source: "user" | "responsavel", patch: Record<string, unknown>) {
    await fetch(`/api/admin/usuarios/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, ...patch }),
    });
    await load();
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <button onClick={() => router.push("/")} className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors">
            <ArrowLeft size={18} />
          </button>
          <Image src="/logo-ykedin-transparent.png" alt="Grupo Ykedin" width={140} height={51}
            className="object-contain" style={{ filter: "brightness(0) invert(1)" }} />
          <button onClick={load} className="ml-auto p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors">
            <RefreshCw size={16} />
          </button>
        </div>

        <h1 className="text-white text-2xl font-bold mb-1">Gerenciar Acessos</h1>
        <p className="text-slate-400 text-sm mb-8">
          Clique em <ChevronDown size={12} className="inline" /> para definir as funções permitidas. Um mesmo login pode ter acesso a funções dos dois módulos.
        </p>

        {loading ? (
          <div className="flex justify-center py-20"><Loader2 size={28} className="animate-spin text-white/40" /></div>
        ) : (
          <div className="space-y-8">
            {/* Usuários do sistema */}
            <section>
              <h2 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3">
                Usuários do sistema ({users.length})
              </h2>
              <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
                {users.map((u) => (
                  <UserCard
                    key={u.id} id={u.id} displayName={u.name} subtitle={u.email}
                    role={u.role} pagesRaw={u.pages} source="user"
                    roleOptions={USER_ROLES} onUpdate={updateUser}
                  />
                ))}
              </div>
            </section>

            {/* Responsáveis */}
            <section>
              <h2 className="text-slate-300 text-xs font-bold uppercase tracking-widest mb-3">
                Responsáveis de compras ({responsaveis.length})
              </h2>
              <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
                {responsaveis.length === 0 ? (
                  <p className="px-4 py-8 text-center text-slate-500 text-sm">Nenhum responsável cadastrado.</p>
                ) : responsaveis.map((r) => (
                  <UserCard
                    key={r.id} id={r.id}
                    displayName={r.nome}
                    subtitle={r.login ? `login: ${r.login}${r.cargo ? ` · ${r.cargo}` : ""}` : r.cargo ?? ""}
                    role={r.permissao ?? "COMPRAS"} pagesRaw={r.pages} ativo={r.ativo}
                    source="responsavel" roleOptions={RESP_ROLES} onUpdate={updateUser}
                  />
                ))}
              </div>
            </section>

            {/* Legenda */}
            <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-3">
              <p className="text-slate-400 text-xs font-semibold uppercase tracking-wide">Como funciona</p>
              <ul className="text-slate-500 text-xs space-y-1.5">
                <li>• <strong className="text-slate-400">Nível de acesso</strong> define a base do usuário (exibição e permissões de API)</li>
                <li>• <strong className="text-slate-400">Funções liberadas</strong> controlam quais abas são acessíveis — abas bloqueadas aparecem com cadeado no menu</li>
                <li>• <strong className="text-slate-400">Sem seleção</strong> em um módulo = acesso completo a todas as funções daquele módulo</li>
                <li>• Um login pode ter funções de ambos os módulos (RH e Compras) ao mesmo tempo</li>
                <li>• Alterações entram em vigor no próximo login do usuário</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
