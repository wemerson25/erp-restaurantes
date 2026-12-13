"use client";
import { useEffect, useState, useCallback } from "react";
import { Loader2, Gift, CalendarDays, AlertCircle, X, Plus, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { validateFolgaDay, type FeriadoLite } from "@/lib/feriados";
import { agruparFolgasExtra, indiceMotivo, motivoBase, type GrupoFolgaExtra } from "@/lib/folga-extra-grupo";

/* ─── Types ───────────────────────────────────────────────────── */

interface Uso { id: string; data: string }

interface FolgaAtual {
  id: string | null;
  anoReferencia: number;
  dataConcessao: string;
  dataValidade: string;
  folgasUsadas: number;
  folgasDisponiveis: number;
  usos: Uso[];
}

interface BeneficioEmployee {
  funcionarioId: string;
  nome: string;
  matricula: string;
  cargo: string;
  restaurante: string;
  dataAdmissao: string;
  anosCompletos: number;
  proximoAniversario: string;
  folgaAtual: FolgaAtual | null;
}

interface FolgaExtra {
  id: string;
  funcionarioId: string;
  nome: string;
  cargo: string;
  restaurante: string;
  motivo: string;
  dataConcessao: string;
  dataValidade: string | null;
  dataUso: string | null;
  status: string;
  observacoes: string | null;
}

interface FuncionarioSimples { id: string; nome: string; restaurante: { nome: string }; cargo: { nome: string } }

/* ─── Helpers ─────────────────────────────────────────────────── */

function fmtDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
}

function extraStatusBadge(status: string) {
  if (status === "DISPONIVEL") return <Badge variant="success">Disponível</Badge>;
  if (status === "UTILIZADA") return <Badge variant="secondary">Utilizada</Badge>;
  if (status === "CANCELADA") return <Badge variant="destructive">Cancelada (desligamento)</Badge>;
  return <Badge variant="secondary">{status}</Badge>;
}

/* ─── Main component ──────────────────────────────────────────── */

export function BeneficiosContent() {
  /* Folgas Aniversário */
  const [beneficios, setBeneficios] = useState<BeneficioEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [usarModal, setUsarModal] = useState(false);
  const [selected, setSelected] = useState<BeneficioEmployee | null>(null);
  const [folgaDate1, setFolgaDate1] = useState("");
  const [folgaDate2, setFolgaDate2] = useState("");
  const [folgaError, setFolgaError] = useState("");
  const [folgaSaving, setFolgaSaving] = useState(false);
  const [feriados, setFeriados] = useState<FeriadoLite[]>([]);

  useEffect(() => {
    fetch("/api/feriados")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { data: string; recorrente: boolean }[]) =>
        setFeriados(Array.isArray(list) ? list.map((f) => ({ data: f.data, recorrente: f.recorrente })) : []))
      .catch(() => setFeriados([]));
  }, []);

  const avisoFolga = (dateStr: string) => {
    if (!dateStr) return null;
    const v = validateFolgaDay(dateStr, feriados);
    return v.valid ? null : v.reason ?? "Data fora da regra estabelecida.";
  };
  const avisoFolga1 = avisoFolga(folgaDate1);
  const avisoFolga2 = avisoFolga(folgaDate2);

  /* Folgas Benefício Extra */
  const [extras, setExtras] = useState<FolgaExtra[]>([]);
  const [extrasLoading, setExtrasLoading] = useState(true);
  const [addExtraModal, setAddExtraModal] = useState(false);
  const [usarExtraModal, setUsarExtraModal] = useState(false);
  const [selectedExtra, setSelectedExtra] = useState<FolgaExtra | null>(null);
  const [funcionarios, setFuncionarios] = useState<FuncionarioSimples[]>([]);
  const [extraForm, setExtraForm] = useState({ funcionarioId: "", motivo: "", dataConcessao: "", dataValidade: "", observacoes: "", quantidadeDias: "1" });
  const [extraUsoDate, setExtraUsoDate] = useState("");
  const [extraError, setExtraError] = useState("");
  const [extraSaving, setExtraSaving] = useState(false);
  const [editExtraModal, setEditExtraModal] = useState(false);
  const [editForm, setEditForm] = useState({ motivo: "", dataConcessao: "", dataValidade: "", dataUso: "", observacoes: "" });

  /* ── Fetchers ── */
  const fetchBeneficios = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/beneficios/folgas-aniversario");
    setBeneficios(await res.json());
    setLoading(false);
  }, []);

  const fetchExtras = useCallback(async () => {
    setExtrasLoading(true);
    const res = await fetch("/api/beneficios/folgas-extra");
    setExtras(await res.json());
    setExtrasLoading(false);
  }, []);

  const fetchFuncionarios = useCallback(async () => {
    const res = await fetch("/api/funcionarios?status=ATIVO");
    const data = await res.json();
    setFuncionarios(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    fetchBeneficios();
    fetchExtras();
    fetchFuncionarios();
  }, [fetchBeneficios, fetchExtras, fetchFuncionarios]);

  /* ── Folga Aniversário handlers ── */
  async function handleUsarFolga() {
    if (!selected?.folgaAtual || !folgaDate1) return;
    setFolgaError("");
    setFolgaSaving(true);
    try {
      const payload = { funcionarioId: selected.funcionarioId, anoReferencia: selected.folgaAtual.anoReferencia };

      const res1 = await fetch("/api/beneficios/folgas-aniversario/usar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, data: folgaDate1 }),
      });
      const data1 = await res1.json();
      if (!res1.ok) { setFolgaError(data1.error ?? "Erro ao registrar 1ª folga"); return; }

      if (folgaDate2) {
        const res2 = await fetch("/api/beneficios/folgas-aniversario/usar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, data: folgaDate2 }),
        });
        const data2 = await res2.json();
        if (!res2.ok) { setFolgaError(data2.error ?? "Erro ao registrar 2ª folga"); fetchBeneficios(); return; }
      }

      setUsarModal(false);
      setFolgaDate1("");
      setFolgaDate2("");
      fetchBeneficios();
    } finally {
      setFolgaSaving(false);
    }
  }

  /* ── Editar data de uma folga anual já registrada ── */
  const [editUso, setEditUso] = useState<{ id: string; nome: string; dataOriginal: string } | null>(null);
  const [editUsoDate, setEditUsoDate] = useState("");
  const [editUsoError, setEditUsoError] = useState("");
  const [editUsoSaving, setEditUsoSaving] = useState(false);
  const avisoEditUso = avisoFolga(editUsoDate);

  function openEditUso(b: BeneficioEmployee, u: Uso) {
    const d = new Date(u.data).toISOString().slice(0, 10);
    setEditUso({ id: u.id, nome: b.nome, dataOriginal: d });
    setEditUsoDate(d);
    setEditUsoError("");
  }

  async function handleEditUso() {
    if (!editUso || !editUsoDate) return;
    setEditUsoError("");
    setEditUsoSaving(true);
    try {
      const res = await fetch(`/api/beneficios/folgas-aniversario/uso/${editUso.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: editUsoDate }),
      });
      const data = await res.json();
      if (!res.ok) { setEditUsoError(data.error ?? "Erro ao editar folga"); return; }
      setEditUso(null);
      fetchBeneficios();
    } finally {
      setEditUsoSaving(false);
    }
  }

  async function handleCancelarUso(usoId: string) {
    if (!confirm("Cancelar o uso dessa folga?")) return;
    await fetch(`/api/beneficios/folgas-aniversario/uso/${usoId}`, { method: "DELETE" });
    fetchBeneficios();
  }

  /* ── WhatsApp send state ── */
  const [whatsappSending, setWhatsappSending] = useState<Record<string, boolean>>({});
  const [whatsappResult, setWhatsappResult] = useState<Record<string, { ok: boolean; msg: string }>>({});

  async function sendBeneficioWhatsApp(key: string, tipo: "ANIVERSARIO" | "EXTRA", payload: object) {
    setWhatsappSending(p => ({ ...p, [key]: true }));
    setWhatsappResult(p => { const n = { ...p }; delete n[key]; return n; });
    try {
      const res = await fetch("/api/alertas/beneficio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo, ...payload }),
      });
      const data = await res.json() as { error?: string };
      setWhatsappResult(p => ({ ...p, [key]: res.ok ? { ok: true, msg: "Enviado!" } : { ok: false, msg: data.error ?? "Erro" } }));
    } catch {
      setWhatsappResult(p => ({ ...p, [key]: { ok: false, msg: "Erro de conexão" } }));
    } finally {
      setWhatsappSending(p => ({ ...p, [key]: false }));
    }
  }

  const canUse = (b: BeneficioEmployee) => {
    const f = b.folgaAtual;
    if (!f) return false;
    if (new Date(f.dataValidade) <= new Date()) return false;
    return f.folgasDisponiveis > 0;
  };

  function openModal(b: BeneficioEmployee) {
    setSelected(b);
    setFolgaDate1("");
    setFolgaDate2("");
    setFolgaError("");
    setUsarModal(true);
  }

  /* ── Folga Extra handlers ── */
  function openAddExtra() {
    setExtraForm({ funcionarioId: "", motivo: "", dataConcessao: "", dataValidade: "", observacoes: "", quantidadeDias: "1" });
    setExtraError("");
    setAddExtraModal(true);
  }

  async function handleAddExtra() {
    if (!extraForm.funcionarioId || !extraForm.motivo || !extraForm.dataConcessao) {
      setExtraError("Colaborador, motivo e data de concessão são obrigatórios");
      return;
    }
    setExtraError("");
    setExtraSaving(true);
    try {
      const res = await fetch("/api/beneficios/folgas-extra", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(extraForm),
      });
      const data = await res.json();
      if (!res.ok) { setExtraError(data.error ?? "Erro ao criar folga"); return; }
      setAddExtraModal(false);
      fetchExtras();
    } finally {
      setExtraSaving(false);
    }
  }

  function openUsarExtra(extra: FolgaExtra) {
    setSelectedExtra(extra);
    setExtraUsoDate("");
    setExtraError("");
    setUsarExtraModal(true);
  }

  async function handleUsarExtra() {
    if (!selectedExtra || !extraUsoDate) return;
    setExtraError("");
    setExtraSaving(true);
    try {
      const res = await fetch(`/api/beneficios/folgas-extra/${selectedExtra.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUso: extraUsoDate }),
      });
      const data = await res.json();
      if (!res.ok) { setExtraError(data.error ?? "Erro ao registrar uso"); return; }
      setUsarExtraModal(false);
      fetchExtras();
    } finally {
      setExtraSaving(false);
    }
  }

  /* Folgas de vários dias (ex.: mesário 1/6…6/6) aparecem juntas num card só */
  const gruposExtras = agruparFolgasExtra(extras).sort(
    (a, b) => Number(b.disponiveis.length > 0) - Number(a.disponiveis.length > 0) || a.itens[0].nome.localeCompare(b.itens[0].nome),
  );
  const [grupoEdit, setGrupoEdit] = useState<GrupoFolgaExtra<FolgaExtra> | null>(null);
  const grupoDoExtra = (e: FolgaExtra | null) =>
    e ? gruposExtras.find((g) => g.itens.some((i) => i.id === e.id)) ?? null : null;

  const putExtra = (e: FolgaExtra, patch: Partial<{ motivo: string; dataConcessao: string; dataValidade: string; dataUso: string; observacoes: string }>) =>
    fetch(`/api/beneficios/folgas-extra/${e.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        motivo: e.motivo,
        dataConcessao: e.dataConcessao.slice(0, 10),
        dataValidade: e.dataValidade?.slice(0, 10) ?? "",
        dataUso: e.dataUso?.slice(0, 10) ?? "",
        observacoes: e.observacoes ?? "",
        ...patch,
      }),
    });

  function openEditGrupo(g: GrupoFolgaExtra<FolgaExtra>) {
    const p = g.itens[0];
    setGrupoEdit(g);
    setSelectedExtra(p);
    setEditForm({
      motivo: g.motivo,
      dataConcessao: p.dataConcessao.slice(0, 10),
      dataValidade: (g.disponiveis[0] ?? p).dataValidade?.slice(0, 10) ?? "",
      dataUso: "",
      observacoes: p.observacoes ?? "",
    });
    setExtraError("");
    setEditExtraModal(true);
  }

  async function handleEditExtra() {
    if (!grupoEdit) return;
    if (!editForm.motivo.trim() || !editForm.dataConcessao) {
      setExtraError("Motivo e data de concessão são obrigatórios");
      return;
    }
    setExtraError("");
    setExtraSaving(true);
    try {
      const n = grupoEdit.itens.length;
      for (const [pos, item] of grupoEdit.itens.entries()) {
        const idx = indiceMotivo(item.motivo) || pos + 1;
        const res = await putExtra(item, {
          motivo: n > 1 ? `${editForm.motivo.trim()} (${idx}/${n})` : editForm.motivo.trim(),
          dataConcessao: editForm.dataConcessao,
          dataValidade: editForm.dataValidade,
          observacoes: editForm.observacoes,
        });
        if (!res.ok) { setExtraError((await res.json()).error ?? "Erro ao editar folga"); return; }
      }
      setEditExtraModal(false);
    } finally {
      setExtraSaving(false);
      fetchExtras();
    }
  }

  async function handleDeleteGrupo(g: GrupoFolgaExtra<FolgaExtra>) {
    const n = g.itens.length;
    if (!confirm(n > 1 ? `Excluir as ${n} folgas de "${g.motivo}" de ${g.itens[0].nome}?` : "Excluir esta folga benefício?")) return;
    for (const i of g.itens) await fetch(`/api/beneficios/folgas-extra/${i.id}`, { method: "DELETE" });
    fetchExtras();
  }

  /* Editar / desfazer um dia já usado dentro do grupo */
  const [usoExtraEdit, setUsoExtraEdit] = useState<FolgaExtra | null>(null);
  const [usoExtraDate, setUsoExtraDate] = useState("");

  function openEditUsoExtra(e: FolgaExtra) {
    setUsoExtraEdit(e);
    setUsoExtraDate(e.dataUso?.slice(0, 10) ?? "");
    setExtraError("");
  }

  async function handleSalvarUsoExtra() {
    if (!usoExtraEdit || !usoExtraDate) return;
    setExtraSaving(true);
    setExtraError("");
    try {
      const res = await putExtra(usoExtraEdit, { dataUso: usoExtraDate });
      if (!res.ok) { setExtraError((await res.json()).error ?? "Erro ao editar data"); return; }
      setUsoExtraEdit(null);
      fetchExtras();
    } finally {
      setExtraSaving(false);
    }
  }

  async function handleDesfazerUsoExtra(e: FolgaExtra) {
    if (!confirm(`Desfazer o uso de ${e.dataUso ? fmtDate(e.dataUso) : "—"}? A folga volta a ficar disponível.`)) return;
    await putExtra(e, { dataUso: "" });
    fetchExtras();
  }

  /* ── Visão unificada: um card por colaborador com TODAS as folgas (anual + benefícios) ── */
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"disponiveis" | "todos">("disponiveis");

  const colaboradores = (() => {
    const map = new Map<string, {
      funcionarioId: string; nome: string; cargo: string; restaurante: string;
      b: BeneficioEmployee | null; grupos: GrupoFolgaExtra<FolgaExtra>[];
    }>();
    for (const b of beneficios) {
      map.set(b.funcionarioId, { funcionarioId: b.funcionarioId, nome: b.nome, cargo: b.cargo, restaurante: b.restaurante, b, grupos: [] });
    }
    for (const g of gruposExtras) {
      const p = g.itens[0];
      const cur = map.get(p.funcionarioId) ?? { funcionarioId: p.funcionarioId, nome: p.nome, cargo: p.cargo, restaurante: p.restaurante, b: null, grupos: [] };
      cur.grupos.push(g);
      map.set(p.funcionarioId, cur);
    }
    const termo = busca.trim().toLowerCase();
    return [...map.values()]
      .map((c) => {
        const anual = c.b && canUse(c.b) ? c.b.folgaAtual!.folgasDisponiveis : 0;
        const extrasDisp = c.grupos.reduce((s, g) => s + g.disponiveis.length, 0);
        const usadas = (c.b?.folgaAtual?.usos.length ?? 0) + c.grupos.reduce((s, g) => s + g.usadas.length, 0);
        const temAlgo = !!c.b?.folgaAtual || c.grupos.length > 0;
        return { ...c, anual, extrasDisp, total: anual + extrasDisp, usadas, temAlgo };
      })
      .filter((c) => (filtro === "disponiveis" ? c.total > 0 : c.temAlgo || !!c.b))
      .filter((c) => !termo || c.nome.toLowerCase().includes(termo) || c.restaurante.toLowerCase().includes(termo))
      .sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
  })();
  const totalGeral = colaboradores.reduce((s, c) => s + c.total, 0);

  /** Barrinha de N partes: âmbar/roxo = disponível, cinza = usada */
  const barra = (usadas: number, total: number, cor: string) => (
    <div className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`h-1.5 flex-1 rounded-full ${i < usadas ? "bg-gray-300" : cor}`} />
      ))}
    </div>
  );

  /* ── Render ── */
  return (
    <div className="space-y-8">

      {/* ── Cabeçalho ── */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center shrink-0">
            <Gift size={20} className="text-purple-600" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Folgas Benefício</h1>
            <p className="text-xs sm:text-sm text-gray-500">
              Anual (2 por ano de empresa) + benefícios especiais ·{" "}
              <span className="font-semibold text-gray-700">{totalGeral} folga{totalGeral === 1 ? "" : "s"} disponíve{totalGeral === 1 ? "l" : "is"}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <Input placeholder="Buscar colaborador ou loja..." value={busca} onChange={(e) => setBusca(e.target.value)} className="w-full sm:w-60" />
          <select
            value={filtro}
            onChange={(e) => setFiltro(e.target.value as "disponiveis" | "todos")}
            className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="disponiveis">Com folgas disponíveis</option>
            <option value="todos">Todos os colaboradores</option>
          </select>
          <Button onClick={openAddExtra} size="sm">
            <Plus size={14} /> Adicionar folga benefício
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-purple-400" /> Benefício anual</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Folga benefício (ocasiões especiais)</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gray-300" /> Já usada</span>
      </div>

      {/* ── Cards por colaborador ── */}
      {loading || extrasLoading ? (
        <Card className="flex items-center justify-center h-48">
          <Loader2 size={24} className="animate-spin text-purple-500" />
        </Card>
      ) : colaboradores.length === 0 ? (
        <Card className="flex items-center justify-center h-32 text-gray-400 text-sm">
          {filtro === "disponiveis" ? "Nenhum colaborador com folga disponível" : "Nenhum colaborador encontrado"}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {colaboradores.map((c) => {
            const b = c.b;
            const fa = b?.folgaAtual ?? null;
            const anualValida = !!fa && new Date(fa.dataValidade) > new Date();
            const wKey = `colab-${c.funcionarioId}`;
            const wRes = whatsappResult[wKey];
            return (
              <Card key={c.funcionarioId} className="overflow-hidden">
                {/* Cabeçalho do colaborador */}
                <div className="flex items-start justify-between gap-3 px-4 py-3 bg-gray-50 border-b border-gray-100">
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900 truncate">{c.nome}</p>
                    <p className="text-xs text-gray-400 truncate">
                      {c.cargo} · {c.restaurante}
                      {b && <> · {b.anosCompletos} ano{b.anosCompletos === 1 ? "" : "s"} de empresa</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => sendBeneficioWhatsApp(wKey, "ANIVERSARIO", { funcionarioId: c.funcionarioId })}
                      disabled={whatsappSending[wKey]}
                      title="Enviar todas as folgas do colaborador via WhatsApp"
                      className={`flex items-center gap-1 text-[11px] font-semibold border rounded-md px-2 py-1 transition-colors disabled:opacity-50 bg-white ${wRes ? (wRes.ok ? "text-green-600 border-green-300" : "text-red-500 border-red-300") : "text-green-600 border-green-200 hover:border-green-400"}`}
                    >
                      {whatsappSending[wKey] ? <Loader2 size={11} className="animate-spin" /> : <MessageCircle size={11} />}
                      {wRes ? (wRes.ok ? "Enviado" : wRes.msg) : "WhatsApp"}
                    </button>
                    <div className={`text-center rounded-lg px-3 py-1 ${c.total > 0 ? "bg-blue-50 text-blue-700" : "bg-gray-100 text-gray-400"}`}>
                      <p className="text-xl font-bold leading-none">{c.total}</p>
                      <p className="text-[10px] font-medium">disponíve{c.total === 1 ? "l" : "is"}</p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-gray-100">
                  {/* Bloco: Benefício anual */}
                  {b && (
                    <div className="px-4 py-3 space-y-2 border-l-4 border-purple-400">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-gray-800">
                            Benefício anual{fa ? ` — ${fa.anoReferencia}º ano` : ""}
                          </p>
                          <p className="text-xs text-gray-500">
                            {fa && anualValida
                              ? <>Válido até {fmtDate(fa.dataValidade)}</>
                              : fa ? <>Expirou em {fmtDate(fa.dataValidade)}</>
                              : <>Ainda sem benefício · próximo em {fmtDate(b.proximoAniversario)}</>}
                          </p>
                        </div>
                        {fa && anualValida && (
                          <span className="text-xs text-gray-500 whitespace-nowrap">
                            <span className="text-lg font-bold text-purple-700">{fa.folgasDisponiveis}</span> de 2
                          </span>
                        )}
                      </div>
                      {fa && anualValida && barra(fa.folgasUsadas, 2, "bg-purple-400")}
                      {fa && fa.usos.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {fa.usos.map((u) => (
                            <span key={u.id} className="flex items-center gap-0.5 text-xs font-mono bg-gray-100 text-gray-700 rounded-md pl-2 pr-1 py-0.5">
                              {fmtDate(u.data)}
                              <button onClick={() => openEditUso(b, u)} className="p-0.5 text-gray-400 hover:text-blue-600" title="Editar data">
                                <Pencil size={11} />
                              </button>
                              <button onClick={() => handleCancelarUso(u.id)} className="p-0.5 text-gray-400 hover:text-red-500" title="Cancelar uso">
                                <X size={11} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      {canUse(b) && (
                        <Button size="sm" variant="outline" onClick={() => openModal(b)}>
                          <CalendarDays size={14} /> Registrar folga anual
                        </Button>
                      )}
                    </div>
                  )}

                  {/* Blocos: Folgas benefício (agrupadas por motivo) */}
                  {c.grupos.map((g) => {
                    const primeiro = g.itens[0];
                    const disp = g.disponiveis.length;
                    const cancelado = g.total === 0;
                    const validade = (g.disponiveis[0] ?? primeiro).dataValidade;
                    return (
                      <div key={g.chave} className="px-4 py-3 space-y-2 border-l-4 border-amber-400">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-gray-800">{g.motivo}</p>
                            <p className="text-xs text-gray-500">
                              Concedida em {fmtDate(primeiro.dataConcessao)} · {validade ? `válida até ${fmtDate(validade)}` : "sem validade"}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {cancelado ? extraStatusBadge("CANCELADA") : (
                              <span className="text-xs text-gray-500 whitespace-nowrap">
                                <span className="text-lg font-bold text-amber-700">{disp}</span> de {g.total}
                              </span>
                            )}
                            <button onClick={() => openEditGrupo(g)} className="p-1 text-gray-400 hover:text-blue-600" title="Editar">
                              <Pencil size={14} />
                            </button>
                            <button onClick={() => handleDeleteGrupo(g)} className="p-1 text-gray-400 hover:text-red-500" title="Excluir">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {!cancelado && barra(g.usadas.length, g.total, "bg-amber-400")}
                        {g.usadas.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {[...g.usadas].sort((x, y) => (x.dataUso ?? "").localeCompare(y.dataUso ?? "")).map((u) => (
                              <span key={u.id} className="flex items-center gap-0.5 text-xs font-mono bg-gray-100 text-gray-700 rounded-md pl-2 pr-1 py-0.5">
                                {u.dataUso ? fmtDate(u.dataUso) : "—"}
                                <button onClick={() => openEditUsoExtra(u)} className="p-0.5 text-gray-400 hover:text-blue-600" title="Editar data">
                                  <Pencil size={11} />
                                </button>
                                <button onClick={() => handleDesfazerUsoExtra(u)} className="p-0.5 text-gray-400 hover:text-red-500" title="Desfazer uso (volta a ficar disponível)">
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                        {primeiro.observacoes && <p className="text-xs text-gray-400 italic">{primeiro.observacoes}</p>}
                        {disp > 0 && (
                          <Button size="sm" variant="outline" onClick={() => openUsarExtra(g.disponiveis[0])}>
                            <CalendarDays size={14} /> Registrar uso
                          </Button>
                        )}
                      </div>
                    );
                  })}

                  {!b?.folgaAtual && c.grupos.length === 0 && (
                    <p className="px-4 py-3 text-xs text-gray-400">Nenhuma folga registrada.</p>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ── MODAL: Registrar Folga Aniversário ── */}
      <Modal open={usarModal} onClose={() => setUsarModal(false)} title="Registrar Folga de Benefício" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          {selected && (
            <div className="bg-purple-50 rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold text-purple-900">{selected.nome}</p>
              <p className="text-purple-600 text-xs mt-0.5">
                {selected.folgaAtual?.folgasDisponiveis} folga(s) disponível(is) · válido até {selected.folgaAtual ? fmtDate(selected.folgaAtual.dataValidade) : "—"}
              </p>
            </div>
          )}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">1ª folga *</label>
              <Input type="date" value={folgaDate1} onChange={(e) => setFolgaDate1(e.target.value)} />
            </div>
            {selected?.folgaAtual && selected.folgaAtual.folgasDisponiveis === 2 && (
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">2ª folga <span className="text-gray-400 font-normal">(opcional)</span></label>
                <Input type="date" value={folgaDate2} onChange={(e) => setFolgaDate2(e.target.value)} />
              </div>
            )}
            <p className="text-xs text-gray-400">Regra: segunda a quinta, sem feriados ou vésperas. Fora disso é permitido, mas fica como exceção.</p>
          </div>
          {(avisoFolga1 || avisoFolga2) && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-sm text-amber-800">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <div className="space-y-0.5">
                <p className="font-semibold">Atenção: folga fora das regras estabelecidas</p>
                {avisoFolga1 && <p>1ª folga: {avisoFolga1}</p>}
                {avisoFolga2 && <p>2ª folga: {avisoFolga2}</p>}
              </div>
            </div>
          )}
          {folgaError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {folgaError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setUsarModal(false)}>Cancelar</Button>
            <Button onClick={handleUsarFolga} disabled={folgaSaving || !folgaDate1}>
              {folgaSaving && <Loader2 size={14} className="animate-spin" />}
              {avisoFolga1 || avisoFolga2 ? "Registrar mesmo assim" : "Registrar"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── MODAL: Editar data da Folga Anual ── */}
      <Modal open={!!editUso} onClose={() => setEditUso(null)} title="Editar Folga Benefício Anual" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          {editUso && (
            <div className="bg-purple-50 rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold text-purple-900">{editUso.nome}</p>
              <p className="text-purple-600 text-xs mt-0.5">Data registrada: {fmtDate(`${editUso.dataOriginal}T12:00:00Z`)}</p>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Nova data *</label>
            <Input type="date" value={editUsoDate} onChange={(e) => setEditUsoDate(e.target.value)} />
            <p className="text-xs text-gray-400 mt-1">O registro de folga no ponto também é movido para a nova data.</p>
          </div>
          {avisoEditUso && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-sm text-amber-800">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Atenção: folga fora das regras estabelecidas</p>
                <p>{avisoEditUso}</p>
              </div>
            </div>
          )}
          {editUsoError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {editUsoError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setEditUso(null)}>Cancelar</Button>
            <Button onClick={handleEditUso} disabled={editUsoSaving || !editUsoDate || editUsoDate === editUso?.dataOriginal}>
              {editUsoSaving && <Loader2 size={14} className="animate-spin" />}
              {avisoEditUso ? "Salvar mesmo assim" : "Salvar"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── MODAL: Adicionar Folga Extra ── */}
      <Modal open={addExtraModal} onClose={() => setAddExtraModal(false)} title="Adicionar Folga Benefício" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Colaborador *</label>
              <select
                value={extraForm.funcionarioId}
                onChange={(e) => setExtraForm((f) => ({ ...f, funcionarioId: e.target.value }))}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Selecione...</option>
                {funcionarios.map((f) => (
                  <option key={f.id} value={f.id}>{f.nome} — {f.restaurante?.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Motivo *</label>
              <Input
                placeholder="Ex: Dia das Mães, Dia dos Pais..."
                value={extraForm.motivo}
                onChange={(e) => setExtraForm((f) => ({ ...f, motivo: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data de concessão *</label>
              <Input type="date" value={extraForm.dataConcessao} onChange={(e) => setExtraForm((f) => ({ ...f, dataConcessao: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Quantidade de dias de folga</label>
              <Input
                type="number" min={1} max={30}
                value={extraForm.quantidadeDias}
                onChange={(e) => setExtraForm((f) => ({ ...f, quantidadeDias: e.target.value }))}
              />
              <p className="text-xs text-gray-400 mt-1">Cria um registro pra cada dia, todos com o mesmo motivo e concessão.</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Validade <span className="text-gray-400 font-normal">(opcional)</span></label>
              <Input type="date" value={extraForm.dataValidade} onChange={(e) => setExtraForm((f) => ({ ...f, dataValidade: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Observações <span className="text-gray-400 font-normal">(opcional)</span></label>
              <Input
                placeholder="Observações adicionais..."
                value={extraForm.observacoes}
                onChange={(e) => setExtraForm((f) => ({ ...f, observacoes: e.target.value }))}
              />
            </div>
          </div>
          {extraError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {extraError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setAddExtraModal(false)}>Cancelar</Button>
            <Button onClick={handleAddExtra} disabled={extraSaving}>
              {extraSaving && <Loader2 size={14} className="animate-spin" />}
              Adicionar
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── MODAL: Editar Folga Extra ── */}
      <Modal open={editExtraModal} onClose={() => setEditExtraModal(false)} title="Editar Folga Benefício" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          {selectedExtra && (
            <div className="bg-amber-50 rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold text-amber-900">{selectedExtra.nome}</p>
              <p className="text-amber-700 text-xs mt-0.5">{selectedExtra.cargo} · {selectedExtra.restaurante}</p>
              {grupoEdit && grupoEdit.itens.length > 1 && (
                <p className="text-amber-700 text-xs mt-1">As alterações valem para as {grupoEdit.itens.length} folgas deste benefício. Os dias já usados se editam no próprio card.</p>
              )}
            </div>
          )}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Motivo *</label>
              <Input value={editForm.motivo} onChange={(e) => setEditForm((f) => ({ ...f, motivo: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data de concessão *</label>
              <Input type="date" value={editForm.dataConcessao} onChange={(e) => setEditForm((f) => ({ ...f, dataConcessao: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Validade <span className="text-gray-400 font-normal">(opcional)</span></label>
              <Input type="date" value={editForm.dataValidade} onChange={(e) => setEditForm((f) => ({ ...f, dataValidade: e.target.value }))} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Observações <span className="text-gray-400 font-normal">(opcional)</span></label>
              <Input value={editForm.observacoes} onChange={(e) => setEditForm((f) => ({ ...f, observacoes: e.target.value }))} />
            </div>
          </div>
          {extraError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {extraError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setEditExtraModal(false)}>Cancelar</Button>
            <Button onClick={handleEditExtra} disabled={extraSaving}>
              {extraSaving && <Loader2 size={14} className="animate-spin" />}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── MODAL: Registrar Uso Folga Extra ── */}
      <Modal open={usarExtraModal} onClose={() => setUsarExtraModal(false)} title="Registrar Uso da Folga" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          {selectedExtra && (
            <div className="bg-amber-50 rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold text-amber-900">{selectedExtra.nome}</p>
              <p className="text-amber-700 text-xs mt-0.5">{motivoBase(selectedExtra.motivo)}</p>
              {(() => {
                const g = grupoDoExtra(selectedExtra);
                return g && g.total > 1 ? (
                  <p className="text-amber-700 text-xs mt-1">
                    Restam <span className="font-bold">{g.disponiveis.length} de {g.total}</span> — após registrar, ficam {g.disponiveis.length - 1}.
                  </p>
                ) : null;
              })()}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Data de uso *</label>
            <Input type="date" value={extraUsoDate} onChange={(e) => setExtraUsoDate(e.target.value)} />
          </div>
          {extraError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {extraError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setUsarExtraModal(false)}>Cancelar</Button>
            <Button onClick={handleUsarExtra} disabled={extraSaving || !extraUsoDate}>
              {extraSaving && <Loader2 size={14} className="animate-spin" />}
              Registrar
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── MODAL: Editar data de um dia usado (folga benefício) ── */}
      <Modal open={!!usoExtraEdit} onClose={() => setUsoExtraEdit(null)} title="Editar Data de Uso" size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          {usoExtraEdit && (
            <div className="bg-amber-50 rounded-lg px-4 py-3 text-sm">
              <p className="font-semibold text-amber-900">{usoExtraEdit.nome}</p>
              <p className="text-amber-700 text-xs mt-0.5">{motivoBase(usoExtraEdit.motivo)}</p>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Data de uso *</label>
            <Input type="date" value={usoExtraDate} onChange={(e) => setUsoExtraDate(e.target.value)} />
          </div>
          {extraError && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              {extraError}
            </div>
          )}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setUsoExtraEdit(null)}>Cancelar</Button>
            <Button onClick={handleSalvarUsoExtra} disabled={extraSaving || !usoExtraDate}>
              {extraSaving && <Loader2 size={14} className="animate-spin" />}
              Salvar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
