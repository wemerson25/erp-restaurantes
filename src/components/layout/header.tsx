"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bell, User, X, Calendar, Gift, Star, PartyPopper, Briefcase, AlertTriangle, Loader2,
  Send, CheckCircle, AlertCircle, FileBarChart2, Building2, ChevronDown, ChevronUp,
} from "lucide-react";
import Image from "next/image";

/* ─── Types ─────────────────────────────────────────────────────── */
interface Notificacao {
  id: string; tipo: string; titulo: string; descricao: string;
  prioridade: "alta" | "media" | "baixa"; data?: string; funcionarioNome?: string;
}
interface Gestor { id: string; nome: string; telefone: string; ativo: boolean }
type InsightNivel = "critico" | "atencao" | "info";
interface RelatorioColaborador {
  nome: string; cargo: string; horasExtras: number;
  faltasInjust: number; faltasJust: number; atestados: number;
  ausencias: number; atrasos: number; saidasAnt: number; advertencias: number;
  advHistTotal: number; advHistTemSuspensao: boolean;
  faltasHist6m: number; atrasosHist6m: number;
  insights: { texto: string; solucao: string; nivel: InsightNivel }[];
  nivel: InsightNivel;
}
interface RelatorioLoja {
  restaurante: string;
  resumo: {
    totalHorasExtras: number; totalFaltas: number; totalFaltasInj: number;
    totalAtestados: number; totalAusencias: number; totalAtrasos: number;
    totalSaidasAnt: number; totalAdvertencias: number;
  };
  colaboradores: RelatorioColaborador[];
}
interface RelatorioData {
  mes: string;
  porLoja: RelatorioLoja[];
  destaques: {
    maisHorasExtras:  { nome: string; cargo: string; restaurante: string; valor: number }[];
    maisFaltas:       { nome: string; cargo: string; restaurante: string; valor: number }[];
    maisAdvertencias: { nome: string; cargo: string; restaurante: string; valor: number }[];
    maisAtrasos:      { nome: string; cargo: string; restaurante: string; valor: number }[];
  };
}

/* ─── Helpers ────────────────────────────────────────────────────── */
function tipoIcon(tipo: string) {
  const cls = "shrink-0";
  switch (tipo) {
    case "FERIAS_INICIANDO":            return <Calendar size={13} className={cls} />;
    case "FERIAS_VENCENDO":             return <AlertTriangle size={13} className={cls} />;
    case "FOLGA_ANIVERSARIO_EXPIRANDO": return <Gift size={13} className={cls} />;
    case "FOLGA_EXTRA_EXPIRANDO":       return <Star size={13} className={cls} />;
    case "ANIVERSARIO_HOJE":            return <PartyPopper size={13} className={cls} />;
    case "ANIVERSARIO_SEMANA":          return <Gift size={13} className={cls} />;
    case "ANIVERSARIO_ADMISSAO":        return <Briefcase size={13} className={cls} />;
    default:                            return <Bell size={13} className={cls} />;
  }
}
const ICON_COLOR = { alta: "bg-red-100 text-red-600", media: "bg-amber-100 text-amber-600", baixa: "bg-blue-100 text-blue-600" };
const BORDER_COLOR = { alta: "#ef4444", media: "#f59e0b", baixa: "#3b82f6" };
const ROW_BG = { alta: "hover:bg-red-50/60", media: "hover:bg-amber-50/60", baixa: "hover:bg-blue-50/60" };

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" });
}
function currentMonth() { return new Date().toISOString().slice(0, 7); }
function currentMonday() {
  const d = new Date(); const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

/* ─── Props ──────────────────────────────────────────────────────── */
interface HeaderProps { title: string; subtitle?: string; user?: { name: string; role: string } | null }

export function Header({ title, subtitle, user }: HeaderProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"alertas" | "enviar" | "relatorio">("alertas");

  // Notificações
  const [notificacoes, setNotificacoes] = useState<Notificacao[]>([]);
  const [loading, setLoading] = useState(true);

  // Gestores
  const [gestores, setGestores] = useState<Gestor[]>([]);
  const [gestoresSel, setGestoresSel] = useState<Set<string>>(new Set());
  const [gestorEscalaSel, setGestorEscalaSel] = useState("");
  const [gestoresRelSel, setGestoresRelSel] = useState<Set<string>>(new Set());

  // Tipos de alerta
  const ALL_TIPOS = ["ferias", "aniversarios", "folgas", "admissoes", "demissoes", "vagas", "experiencia"] as const;
  const [tiposSel, setTiposSel] = useState<Set<string>>(new Set(ALL_TIPOS));

  // Envio alertas
  const [sending, setSending] = useState(false);
  const [sendResult, setSendResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Envio escala
  const [sendingEscala, setSendingEscala] = useState(false);
  const [sendResultEscala, setSendResultEscala] = useState<{ ok: boolean; msg: string } | null>(null);
  const [semanaEscala, setSemanaEscala] = useState(currentMonday);

  // Relatório
  const [relatorioMes, setRelatorioMes] = useState(currentMonth);
  const [relatorioData, setRelatorioData] = useState<RelatorioData | null>(null);
  const [relatorioLoading, setRelatorioLoading] = useState(false);
  const [relatorioError, setRelatorioError] = useState("");
  const [sendingRel, setSendingRel] = useState(false);
  const [sendResultRel, setSendResultRel] = useState<{ ok: boolean; msg: string } | null>(null);
  const [lojaAberta, setLojaAberta] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/notificacoes")
      .then(r => r.json()).then((d) => { if (Array.isArray(d)) setNotificacoes(d); })
      .catch(() => {}).finally(() => setLoading(false));
    fetch("/api/gestores")
      .then(r => r.json()).then((d: Gestor[]) => {
        if (Array.isArray(d)) {
          const ativos = d.filter(g => g.ativo);
          setGestores(ativos);
          setGestoresSel(new Set(ativos.map(g => g.telefone)));
          setGestoresRelSel(new Set(ativos.map(g => g.telefone)));
        }
      }).catch(() => {});
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  const altasCount = notificacoes.filter(n => n.prioridade === "alta").length;
  const badgeCount = altasCount > 0 ? altasCount : notificacoes.length;

  async function handleEnviarWhatsApp() {
    setSending(true); setSendResult(null);
    try {
      const res = await fetch("/api/alertas/enviar", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gestorTelefones: Array.from(gestoresSel), grupos: Array.from(tiposSel) }),
      });
      const data = await res.json() as { enviados?: number; erros?: string[]; message?: string; error?: string; detail?: string };
      if (!res.ok) setSendResult({ ok: false, msg: data.detail ?? data.error ?? "Erro ao enviar" });
      else if (data.message) setSendResult({ ok: true, msg: data.message });
      else {
        const nErros = data.erros?.length ?? 0;
        setSendResult({ ok: nErros === 0, msg: nErros === 0 ? `${data.enviados} mensagem(ns) enviada(s) ✓` : `Erro: ${data.erros?.[0] ?? "falha"}` });
      }
    } catch { setSendResult({ ok: false, msg: "Erro de conexão" }); }
    finally { setSending(false); }
  }

  async function handleEnviarEscala() {
    setSendingEscala(true); setSendResultEscala(null);
    try {
      const res = await fetch("/api/alertas/escala", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semanaInicio: semanaEscala, gestorTelefone: gestorEscalaSel || undefined }),
      });
      const data = await res.json() as { enviados?: number; total?: number; erros?: string[]; message?: string; error?: string; detail?: string };
      if (!res.ok) setSendResultEscala({ ok: false, msg: data.detail ?? data.error ?? "Erro ao enviar" });
      else if (data.message) setSendResultEscala({ ok: true, msg: data.message });
      else {
        const nErros = data.erros?.length ?? 0;
        setSendResultEscala({ ok: nErros === 0, msg: nErros === 0 ? `Escala enviada para ${data.total ?? "?"} colaborador(es) ✓` : `Erro: ${data.erros?.[0] ?? "falha"}` });
      }
    } catch { setSendResultEscala({ ok: false, msg: "Erro de conexão" }); }
    finally { setSendingEscala(false); }
  }

  async function handleGerarRelatorio() {
    setRelatorioLoading(true); setRelatorioError(""); setRelatorioData(null);
    try {
      const res = await fetch(`/api/relatorio/ponto?mes=${relatorioMes}`);
      if (!res.ok) { setRelatorioError("Erro ao gerar relatório"); return; }
      const data = await res.json() as RelatorioData;
      setRelatorioData(data);
      if (data.porLoja.length > 0) setLojaAberta(data.porLoja[0].restaurante);
    } catch { setRelatorioError("Erro de conexão"); }
    finally { setRelatorioLoading(false); }
  }

  async function handleEnviarRelatorio() {
    if (!relatorioData) return;
    setSendingRel(true); setSendResultRel(null);
    try {
      const res = await fetch("/api/relatorio/ponto", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mes: relatorioMes, telefones: Array.from(gestoresRelSel), relatorio: relatorioData }),
      });
      const data = await res.json() as { ok: boolean; enviados: number; erros: string[] };
      setSendResultRel({ ok: data.ok, msg: data.ok ? `Relatório enviado para ${data.enviados} gestor(es) ✓` : `Erro: ${data.erros[0] ?? "falha"}` });
    } catch { setSendResultRel({ ok: false, msg: "Erro de conexão" }); }
    finally { setSendingRel(false); }
  }

  function toggleTipo(key: string) {
    setTiposSel(prev => { const n = new Set(prev); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  }
  function toggleGestor(tel: string) {
    setGestoresSel(prev => { const n = new Set(prev); if (n.has(tel)) n.delete(tel); else n.add(tel); return n; });
  }
  function toggleGestorRel(tel: string) {
    setGestoresRelSel(prev => { const n = new Set(prev); if (n.has(tel)) n.delete(tel); else n.add(tel); return n; });
  }

  const TIPOS_LABELS = [
    { key: "ferias", label: "Férias" }, { key: "aniversarios", label: "Aniversários" },
    { key: "folgas", label: "Folgas" }, { key: "admissoes", label: "Admissões" },
    { key: "demissoes", label: "Demissões" }, { key: "vagas", label: "Vagas" },
    { key: "experiencia", label: "Experiência" },
  ];

  return (
    <header className="bg-white border-b-2 border-red-600 px-4 sm:px-6 py-3 pl-16 lg:pl-6 flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div className="hidden lg:flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0" style={{ backgroundColor: "var(--brand-red)" }}>
          <Image src="/logo-ykedin.png" alt="" width={24} height={24} className="object-contain brightness-0 invert" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">{title}</h1>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5 hidden sm:block">{subtitle}</p>}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Bell + Dropdown */}
        <div ref={dropdownRef} className="relative">
          <button
            onClick={() => setOpen(v => !v)}
            className={`relative p-2 rounded-lg transition-colors ${open ? "text-red-600 bg-red-50" : "text-gray-400 hover:text-red-600 hover:bg-red-50"}`}
            aria-label="Notificações"
          >
            <Bell size={18} />
            {!loading && badgeCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-0.5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center leading-none">
                {badgeCount > 99 ? "99+" : badgeCount}
              </span>
            )}
            {loading && <span className="absolute -top-0.5 -right-0.5 w-[17px] h-[17px] flex items-center justify-center"><Loader2 size={10} className="animate-spin text-gray-400" /></span>}
          </button>

          {open && (
            <div className="absolute right-0 top-full mt-2 w-[22rem] sm:w-[28rem] bg-white rounded-xl shadow-2xl border border-gray-200 z-50 flex flex-col" style={{ maxHeight: "88vh" }}>

              {/* Header */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 shrink-0">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-gray-900 text-sm">Notificações & Alertas</h3>
                  {badgeCount > 0 && <span className="bg-red-100 text-red-700 text-[10px] font-bold px-1.5 py-0.5 rounded-full">{badgeCount}</span>}
                </div>
                <button onClick={() => setOpen(false)} className="p-1 text-gray-400 hover:text-gray-600 rounded transition-colors"><X size={14} /></button>
              </div>

              {/* Tabs */}
              <div className="flex border-b border-gray-100 shrink-0">
                {[
                  { key: "alertas", label: "Alertas", badge: badgeCount },
                  { key: "enviar", label: "Enviar" },
                  { key: "relatorio", label: "Relatório" },
                ].map(t => (
                  <button
                    key={t.key}
                    onClick={() => setTab(t.key as typeof tab)}
                    className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors border-b-2 ${tab === t.key ? "border-red-500 text-red-600 bg-red-50/40" : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50"}`}
                  >
                    {t.label}
                    {t.badge != null && t.badge > 0 && tab !== t.key && (
                      <span className="bg-red-500 text-white text-[9px] font-bold min-w-[15px] h-[15px] px-0.5 rounded-full flex items-center justify-center">{t.badge}</span>
                    )}
                  </button>
                ))}
              </div>

              {/* ── ABA ALERTAS ─────────────────────────────────── */}
              {tab === "alertas" && (
                <div className="overflow-y-auto flex-1">
                  {loading ? (
                    <div className="flex items-center justify-center gap-2 py-10 text-gray-400 text-sm"><Loader2 size={16} className="animate-spin" /> Carregando...</div>
                  ) : notificacoes.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-14 gap-2 text-gray-400">
                      <Bell size={32} className="opacity-20" />
                      <p className="text-sm font-medium">Nenhuma notificação</p>
                      <p className="text-xs text-gray-300">Tudo em dia!</p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 px-4 py-2 bg-gray-50/60 text-[10px] text-gray-400 border-b border-gray-50">
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" />Urgente</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block" />Atenção</span>
                        <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400 inline-block" />Informativo</span>
                      </div>
                      <div className="divide-y divide-gray-50">
                        {notificacoes.map(n => (
                          <div key={n.id} className={`flex gap-3 px-4 py-3 transition-colors ${ROW_BG[n.prioridade]}`} style={{ borderLeft: `3px solid ${BORDER_COLOR[n.prioridade]}` }}>
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${ICON_COLOR[n.prioridade]}`}>{tipoIcon(n.tipo)}</div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-gray-900 leading-tight">{n.titulo}</p>
                              <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{n.descricao}</p>
                              {n.data && <p className="text-[10px] text-gray-400 mt-1 font-mono">{fmtDate(n.data)}</p>}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* ── ABA ENVIAR ──────────────────────────────────── */}
              {tab === "enviar" && (
                <div className="overflow-y-auto flex-1 px-4 py-3 space-y-4">
                  {/* Alertas RH */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Alertas RH — o que enviar</p>
                    <div className="flex flex-wrap gap-1.5">
                      {TIPOS_LABELS.map(({ key, label }) => {
                        const sel = tiposSel.has(key);
                        return (
                          <button key={key} onClick={() => toggleTipo(key)}
                            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors ${sel ? "bg-indigo-100 text-indigo-700 border-indigo-300" : "bg-gray-100 text-gray-400 border-gray-200"}`}>
                            {label}
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide pt-1">Enviar para</p>
                    {gestores.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {gestores.map(g => {
                          const sel = gestoresSel.has(g.telefone);
                          return (
                            <button key={g.id} onClick={() => toggleGestor(g.telefone)}
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors ${sel ? "bg-green-100 text-green-700 border-green-300" : "bg-gray-100 text-gray-400 border-gray-200"}`}>
                              {g.nome}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button onClick={handleEnviarWhatsApp} disabled={sending || tiposSel.size === 0 || gestoresSel.size === 0}
                      className="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold rounded-lg px-3 py-2 transition-colors">
                      {sending ? <><Loader2 size={13} className="animate-spin" /> Enviando...</> : <><Send size={13} /> Enviar alertas via WhatsApp</>}
                    </button>
                    {sendResult && (
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium rounded-md px-2 py-1.5 ${sendResult.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                        {sendResult.ok ? <CheckCircle size={12} className="shrink-0" /> : <AlertCircle size={12} className="shrink-0" />}
                        {sendResult.msg}
                      </div>
                    )}
                  </div>

                  {/* Escala semanal */}
                  <div className="space-y-2 border-t border-gray-100 pt-3">
                    <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Escala semanal</p>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-gray-500 shrink-0">Semana:</label>
                      <input type="date" value={semanaEscala} onChange={e => setSemanaEscala(e.target.value)}
                        className="flex-1 text-[11px] border border-gray-200 rounded-md px-2 py-1 text-gray-700 focus:outline-none focus:ring-1 focus:ring-green-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-gray-500 shrink-0">Enviar para:</label>
                      <select value={gestorEscalaSel} onChange={e => setGestorEscalaSel(e.target.value)}
                        className="flex-1 text-[11px] border border-gray-200 rounded-md px-2 py-1 text-gray-700 focus:outline-none focus:ring-1 focus:ring-green-400">
                        <option value="">— selecione —</option>
                        {gestores.map(g => <option key={g.id} value={g.telefone}>{g.nome}</option>)}
                      </select>
                    </div>
                    <button onClick={handleEnviarEscala} disabled={sendingEscala || !gestorEscalaSel}
                      className="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold rounded-lg px-3 py-2 transition-colors">
                      {sendingEscala ? <><Loader2 size={13} className="animate-spin" /> Enviando...</> : <><Send size={13} /> Enviar escala via WhatsApp</>}
                    </button>
                    {sendResultEscala && (
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium rounded-md px-2 py-1.5 ${sendResultEscala.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                        {sendResultEscala.ok ? <CheckCircle size={12} className="shrink-0" /> : <AlertCircle size={12} className="shrink-0" />}
                        {sendResultEscala.msg}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── ABA RELATÓRIO ───────────────────────────────── */}
              {tab === "relatorio" && (
                <div className="overflow-y-auto flex-1 flex flex-col">
                  {/* Controles */}
                  <div className="px-4 py-3 border-b border-gray-100 space-y-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-gray-500 shrink-0 font-medium">Mês:</label>
                      <input type="month" value={relatorioMes} onChange={e => { setRelatorioMes(e.target.value); setRelatorioData(null); }}
                        className="flex-1 text-[11px] border border-gray-200 rounded-md px-2 py-1.5 text-gray-700 focus:outline-none focus:ring-1 focus:ring-red-400" />
                      <button onClick={handleGerarRelatorio} disabled={relatorioLoading}
                        className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-200 disabled:text-gray-400 text-white text-[11px] font-semibold rounded-lg px-3 py-1.5 transition-colors shrink-0">
                        {relatorioLoading ? <Loader2 size={12} className="animate-spin" /> : <FileBarChart2 size={12} />}
                        Gerar
                      </button>
                    </div>
                    {relatorioError && <p className="text-[11px] text-red-500">{relatorioError}</p>}
                  </div>

                  {/* Resultado */}
                  {relatorioLoading && (
                    <div className="flex items-center justify-center gap-2 py-12 text-gray-400 text-sm flex-1">
                      <Loader2 size={16} className="animate-spin" /> Gerando relatório...
                    </div>
                  )}

                  {relatorioData && !relatorioLoading && (
                    <div className="flex-1 overflow-y-auto">
                      {relatorioData.porLoja.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400">
                          <FileBarChart2 size={28} className="opacity-20" />
                          <p className="text-sm font-medium">Nenhum dado no período</p>
                        </div>
                      ) : (
                        <div className="divide-y divide-gray-100">
                          {relatorioData.porLoja.map(loja => {
                            const aberta = lojaAberta === loja.restaurante;
                            const { resumo, colaboradores } = loja;
                            const comProblemas = colaboradores.filter(c => c.insights.length > 0);
                            return (
                              <div key={loja.restaurante}>
                                {/* Header da loja */}
                                <button
                                  onClick={() => setLojaAberta(aberta ? null : loja.restaurante)}
                                  className="w-full flex items-center gap-2 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
                                >
                                  <Building2 size={14} className="text-gray-400 shrink-0" />
                                  <div className="flex-1 min-w-0">
                                    <p className="text-xs font-semibold text-gray-900 truncate">{loja.restaurante}</p>
                                    <div className="flex flex-wrap gap-x-2.5 mt-0.5">
                                      {resumo.totalHorasExtras > 0 && <span className="text-[10px] text-amber-600">⏱️ {resumo.totalHorasExtras}h extra</span>}
                                      {resumo.totalFaltasInj > 0 && <span className="text-[10px] text-red-600 font-semibold">❌ {resumo.totalFaltasInj} inj.</span>}
                                      {resumo.totalFaltas > resumo.totalFaltasInj && <span className="text-[10px] text-orange-500">❕ {resumo.totalFaltas - resumo.totalFaltasInj} just.</span>}
                                      {resumo.totalAtestados > 0 && <span className="text-[10px] text-blue-500">🏥 {resumo.totalAtestados} atest.</span>}
                                      {resumo.totalAtrasos > 0 && <span className="text-[10px] text-orange-500">🕐 {resumo.totalAtrasos} atr.</span>}
                                      {resumo.totalSaidasAnt > 0 && <span className="text-[10px] text-gray-500">↩️ {resumo.totalSaidasAnt} s.ant.</span>}
                                      {resumo.totalAdvertencias > 0 && <span className="text-[10px] text-red-700 font-semibold">🚫 {resumo.totalAdvertencias} adv.</span>}
                                    </div>
                                  </div>
                                  {comProblemas.length > 0 && (
                                    <span className="bg-red-100 text-red-600 text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0">{comProblemas.length} alerta{comProblemas.length > 1 ? "s" : ""}</span>
                                  )}
                                  {aberta ? <ChevronUp size={13} className="text-gray-400 shrink-0" /> : <ChevronDown size={13} className="text-gray-400 shrink-0" />}
                                </button>

                                {/* Colaboradores */}
                                {aberta && colaboradores.length > 0 && (
                                  <div className="bg-gray-50/60 border-t border-gray-100 divide-y divide-gray-100">
                                    {colaboradores.map((c, i) => {
                                      const nivelBorder = c.nivel === "critico" ? "border-l-red-500" : c.nivel === "atencao" ? "border-l-amber-400" : "border-l-blue-300";
                                      const nivelBadge  = c.nivel === "critico" ? "bg-red-100 text-red-700" : c.nivel === "atencao" ? "bg-amber-100 text-amber-700" : "bg-blue-50 text-blue-600";
                                      const nivelLabel  = c.nivel === "critico" ? "Crítico" : c.nivel === "atencao" ? "Atenção" : "Info";
                                      return (
                                        <div key={i} className={`px-4 py-2.5 border-l-2 ${nivelBorder}`}>
                                          <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                              <div className="flex items-center gap-1.5">
                                                <p className="text-xs font-semibold text-gray-800">{c.nome}</p>
                                                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${nivelBadge}`}>{nivelLabel}</span>
                                              </div>
                                              <p className="text-[10px] text-gray-400">{c.cargo}</p>
                                              {c.advHistTotal > 0 && (
                                                <p className="text-[10px] text-red-500 font-medium mt-0.5">
                                                  {c.advHistTotal} advertência{c.advHistTotal > 1 ? "s" : ""} acum.{c.advHistTemSuspensao ? " (incl. suspensão)" : ""}
                                                </p>
                                              )}
                                            </div>
                                            <div className="flex gap-1 flex-wrap justify-end shrink-0">
                                              {c.horasExtras > 0 && <span className="text-[9px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded font-semibold">{c.horasExtras}h+</span>}
                                              {c.faltasInjust > 0 && <span className="text-[9px] bg-red-200 text-red-700 px-1.5 py-0.5 rounded font-semibold">{c.faltasInjust}FI</span>}
                                              {c.faltasJust > 0 && <span className="text-[9px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-semibold">{c.faltasJust}FJ</span>}
                                              {c.atestados > 0 && <span className="text-[9px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded font-semibold">{c.atestados}AT</span>}
                                              {c.atrasos > 0 && <span className="text-[9px] bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded font-semibold">{c.atrasos}ARR</span>}
                                              {c.saidasAnt > 0 && <span className="text-[9px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-semibold">{c.saidasAnt}SA</span>}
                                              {c.advertencias > 0 && <span className="text-[9px] bg-red-300 text-red-800 px-1.5 py-0.5 rounded font-semibold">{c.advertencias}ADV</span>}
                                            </div>
                                          </div>
                                          {c.insights.length > 0 && (
                                            <div className="mt-2 space-y-1">
                                              {c.insights.map((ins, j) => {
                                                const ibg = ins.nivel === "critico" ? "bg-red-50 border-red-200 text-red-800" : ins.nivel === "atencao" ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-blue-50 border-blue-100 text-blue-800";
                                                return (
                                                  <div key={j} className={`border rounded px-2 py-1 ${ibg}`}>
                                                    <p className="text-[10px] font-semibold leading-tight">{ins.texto}</p>
                                                    <p className="text-[10px] mt-0.5 opacity-90">→ {ins.solucao}</p>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Enviar relatório */}
                      {relatorioData.porLoja.length > 0 && (
                        <div className="border-t border-gray-100 px-4 py-3 space-y-2 bg-gray-50/50">
                          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide">Enviar relatório para</p>
                          {gestores.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {gestores.map(g => {
                                const sel = gestoresRelSel.has(g.telefone);
                                return (
                                  <button key={g.id} onClick={() => toggleGestorRel(g.telefone)}
                                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-colors ${sel ? "bg-green-100 text-green-700 border-green-300" : "bg-gray-100 text-gray-400 border-gray-200"}`}>
                                    {g.nome}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                          <button onClick={handleEnviarRelatorio} disabled={sendingRel || gestoresRelSel.size === 0}
                            className="w-full flex items-center justify-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white text-xs font-semibold rounded-lg px-3 py-2 transition-colors">
                            {sendingRel ? <><Loader2 size={13} className="animate-spin" /> Enviando...</> : <><Send size={13} /> Enviar relatório via WhatsApp</>}
                          </button>
                          {sendResultRel && (
                            <div className={`flex items-center gap-1.5 text-[11px] font-medium rounded-md px-2 py-1.5 ${sendResultRel.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-600"}`}>
                              {sendResultRel.ok ? <CheckCircle size={12} className="shrink-0" /> : <AlertCircle size={12} className="shrink-0" />}
                              {sendResultRel.msg}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {!relatorioData && !relatorioLoading && (
                    <div className="flex flex-col items-center justify-center py-12 gap-2 text-gray-400 flex-1">
                      <FileBarChart2 size={32} className="opacity-20" />
                      <p className="text-sm font-medium">Selecione o mês e clique em Gerar</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* User pill */}
        <div className="flex items-center gap-2 bg-gray-50 rounded-lg px-2 sm:px-3 py-1.5 sm:py-2 border border-gray-200">
          <div className="w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: "var(--brand-red)" }}>
            <User size={14} className="text-white" />
          </div>
          <div className="text-xs hidden sm:block">
            <p className="font-semibold text-gray-800 leading-tight">{user?.name ?? "Usuário"}</p>
            <p className="text-gray-400">{user?.role ?? "RH"}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
