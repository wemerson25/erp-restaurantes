"use client";
import { useEffect, useState, useCallback } from "react";
import {
  Plus, Users, ChevronRight, ChevronLeft, X, Loader2, Check,
  ShoppingCart, Wrench, ClipboardList, User, Phone, Briefcase,
  Pencil, Trash2, CalendarDays, Flag,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────

type Responsavel = { id: string; nome: string; telefone: string; cargo: string | null; login: string | null; senha: string | null; permissao: string | null; categorias: string | null };

type ColKey = "PENDENTE" | "EM_ANDAMENTO" | "CONCLUIDO";

type KanbanItem = {
  id: string;
  tipo: "tarefa" | "compra" | "servico";
  titulo: string;
  descricao: string;
  rawStatus: string;
  coluna: ColKey;
  prioridade: string;
  responsavelId: string | null;
  responsavelNome: string | null;
  restaurante?: string | null;
  prazo?: string | null;
  categoria?: string | null;
  createdAt: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const PRIORIDADE_COLOR: Record<string, string> = {
  URGENTE: "bg-red-100 text-red-700 border-red-200",
  ALTA:    "bg-orange-100 text-orange-700 border-orange-200",
  MEDIA:   "bg-yellow-100 text-yellow-700 border-yellow-200",
  BAIXA:   "bg-green-100 text-green-700 border-green-200",
};

const TIPO_CONFIG = {
  tarefa:  { label: "Tarefa",    color: "bg-violet-100 text-violet-700", icon: ClipboardList },
  compra:  { label: "Compra",    color: "bg-blue-100 text-blue-700",     icon: ShoppingCart },
  servico: { label: "Serviço",   color: "bg-amber-100 text-amber-700",   icon: Wrench },
};

const COLUMNS: { key: ColKey; label: string; headerColor: string }[] = [
  { key: "PENDENTE",     label: "Pendente",      headerColor: "border-t-amber-400" },
  { key: "EM_ANDAMENTO", label: "Em Andamento",  headerColor: "border-t-blue-500" },
  { key: "CONCLUIDO",    label: "Concluído",      headerColor: "border-t-green-500" },
];

function toColuna(tipo: string, status: string): ColKey {
  if (["CONCLUIDA", "CONCLUIDO"].includes(status)) return "CONCLUIDO";
  if (status === "EM_ANDAMENTO" || (tipo === "compra" && ["APROVADA", "EM_COMPRA"].includes(status))) return "EM_ANDAMENTO";
  return "PENDENTE";
}

function nextStatus(tipo: string, coluna: ColKey): string {
  if (coluna === "PENDENTE") return tipo === "compra" ? "APROVADA" : "EM_ANDAMENTO";
  return "CONCLUIDA";
}

function prevStatus(tipo: string, coluna: ColKey): string {
  if (coluna === "CONCLUIDO") return tipo === "compra" ? "APROVADA" : "EM_ANDAMENTO";
  return "PENDENTE";
}

function apiBase(tipo: string, id: string) {
  if (tipo === "compra") return `/api/compras/requisicoes/${id}`;
  if (tipo === "servico") return `/api/compras/servicos/${id}`;
  return `/api/compras/tarefas/${id}`;
}

function normalize(raw: Record<string, unknown>, tipo: "tarefa" | "compra" | "servico"): KanbanItem {
  const status = String(raw.status ?? "PENDENTE");
  const prio = String(raw.prioridade ?? raw.urgencia ?? "MEDIA");
  return {
    id: String(raw.id),
    tipo,
    titulo: String(raw.titulo ?? "(sem título)"),
    descricao: String(raw.descricao ?? ""),
    rawStatus: status,
    coluna: toColuna(tipo, status),
    prioridade: prio,
    responsavelId: (raw.responsavelId as string | null) ?? null,
    responsavelNome: (raw.responsavelNome as string | null) ?? null,
    restaurante: (raw.restaurante as string | null) ?? null,
    prazo: (raw.prazo as string | null) ?? null,
    categoria: (raw.categoria as string | null) ?? null,
    createdAt: String(raw.createdAt ?? ""),
  };
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function ComprasKanban() {
  const [items, setItems]             = useState<KanbanItem[]>([]);
  const [responsaveis, setResponsaveis] = useState<Responsavel[]>([]);
  const [loading, setLoading]         = useState(true);
  const [selected, setSelected]       = useState<KanbanItem | null>(null);
  const [showNovaTarefa, setShowNovaTarefa]     = useState(false);
  const [showResponsaveis, setShowResponsaveis] = useState(false);
  const [mobileCol, setMobileCol]     = useState<ColKey>("PENDENTE");

  const load = useCallback(async () => {
    setLoading(true);
    const [tarefas, compras, servicos, resps] = await Promise.all([
      fetch("/api/compras/tarefas").then((r) => r.json()),
      fetch("/api/compras/requisicoes").then((r) => r.json()),
      fetch("/api/compras/servicos").then((r) => r.json()),
      fetch("/api/compras/responsaveis").then((r) => r.json()),
    ]);
    const all: KanbanItem[] = [
      ...(Array.isArray(tarefas)  ? tarefas.map((x: Record<string, unknown>)  => normalize(x, "tarefa"))  : []),
      ...(Array.isArray(compras)  ? compras.map((x: Record<string, unknown>)   => normalize(x, "compra"))  : []),
      ...(Array.isArray(servicos) ? servicos.map((x: Record<string, unknown>)  => normalize(x, "servico")) : []),
    ].filter((i) => i.coluna !== "CONCLUIDO" ? true : true); // show all
    setItems(all);
    setResponsaveis(Array.isArray(resps) ? resps : []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const moveItem = async (item: KanbanItem, direction: "next" | "prev") => {
    const newStatus = direction === "next"
      ? nextStatus(item.tipo, item.coluna)
      : prevStatus(item.tipo, item.coluna);
    setItems((prev) => prev.map((i) =>
      i.id === item.id ? { ...i, rawStatus: newStatus, coluna: toColuna(item.tipo, newStatus) } : i
    ));
    await fetch(apiBase(item.tipo, item.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (selected?.id === item.id) setSelected((s) => s ? { ...s, rawStatus: newStatus, coluna: toColuna(item.tipo, newStatus) } : s);
  };

  const assignResponsavel = async (item: KanbanItem, resp: Responsavel | null) => {
    const responsavelId   = resp?.id   ?? null;
    const responsavelNome = resp?.nome ?? null;
    setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, responsavelId, responsavelNome } : i));
    if (selected?.id === item.id) setSelected((s) => s ? { ...s, responsavelId, responsavelNome } : s);
    await fetch(apiBase(item.tipo, item.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responsavelId, responsavelNome }),
    });
  };

  const deleteItem = async (item: KanbanItem) => {
    if (!confirm(`Excluir "${item.titulo}"?`)) return;
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    setSelected(null);
    await fetch(apiBase(item.tipo, item.id), { method: "DELETE" });
  };

  const updatePrazo = async (item: KanbanItem, prazo: string | null) => {
    setItems((prev) => prev.map((i) => i.id === item.id ? { ...i, prazo } : i));
    if (selected?.id === item.id) setSelected((s) => s ? { ...s, prazo } : s);
    await fetch(apiBase(item.tipo, item.id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prazo }),
    });
  };

  const grouped = COLUMNS.reduce<Record<ColKey, KanbanItem[]>>(
    (acc, col) => {
      acc[col.key] = items.filter((i) => i.coluna === col.key);
      return acc;
    },
    { PENDENTE: [], EM_ANDAMENTO: [], CONCLUIDO: [] },
  );

  return (
    <main className="flex-1 bg-gray-50 min-h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kanban de Tarefas</h1>
          <p className="text-gray-500 text-sm">{items.length} itens no total</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowResponsaveis(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Users size={15} /> Responsáveis
          </button>
          <button
            onClick={() => setShowNovaTarefa(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 text-white text-sm font-medium hover:bg-violet-700 transition-colors"
          >
            <Plus size={15} /> Nova Tarefa
          </button>
        </div>
      </div>

      {/* Kanban board */}
      {loading ? (
        <div className="flex-1 flex items-center justify-center text-gray-400">
          <Loader2 size={24} className="animate-spin mr-2" /> Carregando...
        </div>
      ) : (
        <>
          {/* ── Mobile: column tabs ── */}
          <div className="sm:hidden flex border-b border-gray-200 bg-white sticky top-0 z-10">
            {COLUMNS.map((col) => (
              <button
                key={col.key}
                onClick={() => setMobileCol(col.key)}
                className={`flex-1 py-3 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                  mobileCol === col.key
                    ? "border-violet-600 text-violet-700"
                    : "border-transparent text-gray-500"
                }`}
              >
                {col.label}
                <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold ${
                  mobileCol === col.key ? "bg-violet-100 text-violet-700" : "bg-gray-100 text-gray-500"
                }`}>
                  {grouped[col.key].length}
                </span>
              </button>
            ))}
          </div>

          {/* ── Mobile: single column ── */}
          <div className="sm:hidden flex-1 p-4 space-y-3 overflow-y-auto">
            {grouped[mobileCol].map((item) => (
              <KanbanCard key={item.id} item={item} onMove={moveItem} onClick={() => setSelected(item)} />
            ))}
            {grouped[mobileCol].length === 0 && (
              <div className="border-2 border-dashed border-gray-200 rounded-xl p-10 text-center text-gray-400 text-sm">
                Nenhum item nesta coluna
              </div>
            )}
            {mobileCol === "PENDENTE" && (
              <button
                onClick={() => setShowNovaTarefa(true)}
                className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl border-2 border-dashed border-violet-200 text-violet-500 text-sm font-medium hover:border-violet-400 hover:bg-violet-50 transition-colors"
              >
                <Plus size={15} /> Nova tarefa
              </button>
            )}
          </div>

          {/* ── Desktop: 3 columns ── */}
          <div className="hidden sm:flex flex-1 overflow-x-auto p-4 sm:p-6">
            <div className="flex gap-4 min-w-[720px] h-full items-start w-full">
              {COLUMNS.map((col) => {
                const colItems = grouped[col.key];
                return (
                  <div key={col.key} className="flex-1 min-w-[220px] flex flex-col gap-3">
                    <div className={`bg-white rounded-xl border border-gray-200 border-t-4 ${col.headerColor} px-4 py-3 flex items-center justify-between`}>
                      <span className="font-bold text-gray-800 text-sm">{col.label}</span>
                      <span className="text-xs font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full">{colItems.length}</span>
                    </div>
                    <div className="space-y-3">
                      {colItems.map((item) => (
                        <KanbanCard key={item.id} item={item} onMove={moveItem} onClick={() => setSelected(item)} />
                      ))}
                      {colItems.length === 0 && (
                        <div className="bg-white/60 border-2 border-dashed border-gray-200 rounded-xl p-6 text-center text-gray-400 text-xs">
                          Nenhum item
                        </div>
                      )}
                    </div>
                    {col.key === "PENDENTE" && (
                      <button
                        onClick={() => setShowNovaTarefa(true)}
                        className="flex items-center justify-center gap-1.5 py-2 rounded-xl border-2 border-dashed border-violet-200 text-violet-500 text-xs font-medium hover:border-violet-400 hover:bg-violet-50 transition-colors"
                      >
                        <Plus size={13} /> Nova tarefa
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Detail panel */}
      {selected && (
        <DetailPanel
          item={selected}
          responsaveis={responsaveis}
          onClose={() => setSelected(null)}
          onMove={moveItem}
          onAssign={assignResponsavel}
          onDelete={deleteItem}
          onPrazo={updatePrazo}
        />
      )}

      {/* Nova Tarefa modal */}
      {showNovaTarefa && (
        <NovaTarefaModal
          responsaveis={responsaveis}
          onClose={() => setShowNovaTarefa(false)}
          onCreated={() => { setShowNovaTarefa(false); load(); }}
        />
      )}

      {/* Responsáveis modal */}
      {showResponsaveis && (
        <ResponsaveisModal
          responsaveis={responsaveis}
          onClose={() => setShowResponsaveis(false)}
          onRefresh={load}
        />
      )}
    </main>
  );
}

// ─── Kanban Card ──────────────────────────────────────────────────────────────

function KanbanCard({ item, onMove, onClick }: {
  item: KanbanItem;
  onMove: (item: KanbanItem, dir: "next" | "prev") => void;
  onClick: () => void;
}) {
  const tipo = TIPO_CONFIG[item.tipo];
  const TipoIcon = tipo.icon;

  return (
    <div
      className="bg-white rounded-xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
      onClick={onClick}
    >
      <div className="p-3">
        <div className="flex items-center gap-1.5 mb-2 flex-wrap">
          <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${tipo.color}`}>
            <TipoIcon size={11} /> {tipo.label}
          </span>
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${PRIORIDADE_COLOR[item.prioridade] ?? ""}`}>
            {item.prioridade}
          </span>
        </div>
        <p className="text-sm font-semibold text-gray-900 leading-snug mb-2">{item.titulo}</p>
        {item.responsavelNome && (
          <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-1">
            <User size={11} className="text-gray-400" />
            <span>{item.responsavelNome}</span>
          </div>
        )}
        {item.restaurante && (
          <p className="text-xs text-gray-400">{item.restaurante}</p>
        )}
        {item.prazo && (
          <div className="flex items-center gap-1 text-xs text-gray-400 mt-1">
            <CalendarDays size={11} /> {item.prazo}
          </div>
        )}
      </div>
      <div
        className="flex items-center justify-between px-3 py-2 border-t border-gray-50"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          disabled={item.coluna === "PENDENTE"}
          onClick={() => onMove(item, "prev")}
          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-20"
        >
          <ChevronLeft size={15} />
        </button>
        <span className="text-xs text-gray-300">{item.coluna === "PENDENTE" ? "→ mover" : item.coluna === "EM_ANDAMENTO" ? "← →" : "← mover"}</span>
        <button
          disabled={item.coluna === "CONCLUIDO"}
          onClick={() => onMove(item, "next")}
          className="p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors disabled:opacity-20"
        >
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  );
}

// ─── Detail Panel ─────────────────────────────────────────────────────────────

function DetailPanel({ item, responsaveis, onClose, onMove, onAssign, onDelete, onPrazo }: {
  item: KanbanItem;
  responsaveis: Responsavel[];
  onClose: () => void;
  onMove: (item: KanbanItem, dir: "next" | "prev") => void;
  onAssign: (item: KanbanItem, resp: Responsavel | null) => void;
  onDelete: (item: KanbanItem) => void;
  onPrazo: (item: KanbanItem, prazo: string | null) => void;
}) {
  const tipo = TIPO_CONFIG[item.tipo];
  const TipoIcon = tipo.icon;
  const [assigning, setAssigning] = useState(false);

  const handleAssign = async (respId: string) => {
    setAssigning(true);
    const resp = respId ? responsaveis.find((r) => r.id === respId) ?? null : null;
    await onAssign(item, resp);
    setAssigning(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${tipo.color}`}>
              <TipoIcon size={11} /> {tipo.label}
            </span>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full border ${PRIORIDADE_COLOR[item.prioridade] ?? ""}`}>
              {item.prioridade}
            </span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        <div className="px-5 py-5 space-y-4">
          <div>
            <p className="font-bold text-gray-900 text-lg">{item.titulo}</p>
            {item.descricao && <p className="text-sm text-gray-500 mt-1">{item.descricao}</p>}
          </div>

          {(item.restaurante || item.categoria) && (
            <div className="flex flex-wrap gap-2 text-xs text-gray-500">
              {item.restaurante && <span className="bg-gray-100 px-2 py-1 rounded-lg">{item.restaurante}</span>}
              {item.categoria && <span className="bg-gray-100 px-2 py-1 rounded-lg">{item.categoria}</span>}
            </div>
          )}

          {/* Prazo editável */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2 flex items-center gap-1">
              <CalendarDays size={11} /> Prazo
            </label>
            <input
              type="date"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              value={item.prazo ?? ""}
              onChange={(e) => onPrazo(item, e.target.value || null)}
            />
          </div>

          {/* Responsável assignment */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
              Responsável
              {assigning && <Loader2 size={11} className="inline animate-spin ml-2" />}
            </label>
            <select
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
              value={item.responsavelId ?? ""}
              onChange={(e) => handleAssign(e.target.value)}
            >
              <option value="">— Nenhum —</option>
              {responsaveis.map((r) => (
                <option key={r.id} value={r.id}>{r.nome}{r.cargo ? ` · ${r.cargo}` : ""}</option>
              ))}
            </select>
            {item.responsavelNome && (
              <p className="text-xs text-violet-600 mt-1.5 font-medium">
                ✓ {item.responsavelNome} será notificado via WhatsApp ao ser atribuído
              </p>
            )}
          </div>

          {/* Status navigation */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Status</label>
            <div className="flex gap-2">
              {["PENDENTE", "EM_ANDAMENTO", "CONCLUIDO"].map((col) => (
                <button
                  key={col}
                  onClick={() => {
                    const dir = ["PENDENTE","EM_ANDAMENTO","CONCLUIDO"].indexOf(col) > ["PENDENTE","EM_ANDAMENTO","CONCLUIDO"].indexOf(item.coluna)
                      ? "next" : "prev";
                    if (col !== item.coluna) onMove(item, dir);
                  }}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                    item.coluna === col
                      ? "bg-gray-900 text-white border-gray-900"
                      : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  {col === "PENDENTE" ? "Pendente" : col === "EM_ANDAMENTO" ? "Em Andamento" : "Concluído"}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="px-5 pb-5">
          <button
            onClick={() => onDelete(item)}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-200 text-red-500 text-sm hover:bg-red-50 transition-colors"
          >
            <Trash2 size={14} /> Excluir
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Nova Tarefa Modal ────────────────────────────────────────────────────────

function NovaTarefaModal({ responsaveis, onClose, onCreated }: {
  responsaveis: Responsavel[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    titulo: "", descricao: "", prioridade: "MEDIA",
    responsavelId: "", categoria: "", prazo: "",
  });
  const [saving, setSaving] = useState(false);
  const f = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (!form.titulo) return;
    setSaving(true);
    const resp = responsaveis.find((r) => r.id === form.responsavelId);
    await fetch("/api/compras/tarefas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        titulo: form.titulo, descricao: form.descricao,
        prioridade: form.prioridade,
        responsavelId: form.responsavelId || null,
        responsavelNome: resp?.nome ?? null,
        categoria: form.categoria || null,
        prazo: form.prazo || null,
      }),
    });
    setSaving(false);
    onCreated();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Nova Tarefa</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>
        <div className="px-5 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Título *</label>
            <input
              autoFocus
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
              value={form.titulo} onChange={(e) => f("titulo", e.target.value)}
              placeholder="O que precisa ser feito?"
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
            <textarea
              rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
              value={form.descricao} onChange={(e) => f("descricao", e.target.value)}
              placeholder="Detalhes opcionais..."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Prioridade</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                value={form.prioridade} onChange={(e) => f("prioridade", e.target.value)}
              >
                <option value="BAIXA">Baixa</option>
                <option value="MEDIA">Média</option>
                <option value="ALTA">Alta</option>
                <option value="URGENTE">Urgente</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Prazo</label>
              <input
                type="date"
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                value={form.prazo} onChange={(e) => f("prazo", e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Responsável</label>
              <select
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                value={form.responsavelId} onChange={(e) => f("responsavelId", e.target.value)}
              >
                <option value="">— Nenhum —</option>
                {responsaveis.map((r) => (
                  <option key={r.id} value={r.id}>{r.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                value={form.categoria} onChange={(e) => f("categoria", e.target.value)}
                placeholder="Ex: Operacional"
              />
            </div>
          </div>
        </div>
        <div className="px-5 pb-5 flex gap-3">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
            Cancelar
          </button>
          <button
            onClick={save}
            disabled={!form.titulo || saving}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold disabled:opacity-40 hover:bg-violet-700 transition-colors"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            Criar tarefa
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Responsáveis Modal ───────────────────────────────────────────────────────

function ResponsaveisModal({ responsaveis, onClose, onRefresh }: {
  responsaveis: Responsavel[];
  onClose: () => void;
  onRefresh: () => void;
}) {
  const [form, setForm] = useState({ nome: "", telefone: "", cargo: "", categorias: "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const f = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (!form.nome) return;
    setSaving(true);
    if (editId) {
      await fetch(`/api/compras/responsaveis/${editId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
    } else {
      await fetch("/api/compras/responsaveis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
    }
    setSaving(false);
    setForm({ nome: "", telefone: "", cargo: "", categorias: "" });
    setEditId(null);
    onRefresh();
  };

  const remove = async (id: string) => {
    if (!confirm("Remover responsável?")) return;
    await fetch(`/api/compras/responsaveis/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const startEdit = (r: Responsavel) => {
    setForm({ nome: r.nome, telefone: r.telefone, cargo: r.cargo ?? "", categorias: r.categorias ?? "" });
    setEditId(r.id);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Responsáveis</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>

        {/* Form */}
        <div className="px-5 py-4 border-b border-gray-50 space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            {editId ? "Editar" : "Novo responsável"}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <div className="relative">
                <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  className="w-full border border-gray-200 rounded-xl pl-8 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  placeholder="Nome *"
                  value={form.nome} onChange={(e) => f("nome", e.target.value)}
                />
              </div>
            </div>
            <div className="relative">
              <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="w-full border border-gray-200 rounded-xl pl-8 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                placeholder="Telefone (WhatsApp)"
                value={form.telefone} onChange={(e) => f("telefone", e.target.value)}
              />
            </div>
            <div className="relative">
              <Briefcase size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="w-full border border-gray-200 rounded-xl pl-8 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                placeholder="Cargo"
                value={form.cargo} onChange={(e) => f("cargo", e.target.value)}
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs text-gray-500 mb-1">Fornecedores / categorias (WhatsApp)</label>
              <input
                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                placeholder="Ex: PAPELARIA, CLORO E CIA"
                value={form.categorias} onChange={(e) => f("categorias", e.target.value)}
              />
              <p className="text-xs text-gray-400 mt-1">Separe por vírgula · usado para envio de pedidos por WhatsApp</p>
            </div>
          </div>
          <div className="flex gap-2">
            {editId && (
              <button onClick={() => { setEditId(null); setForm({ nome: "", telefone: "", cargo: "", categorias: "" }); }}
                className="px-3 py-2 rounded-xl border border-gray-200 text-sm text-gray-500 hover:bg-gray-50 transition-colors">
                Cancelar
              </button>
            )}
            <button
              onClick={save}
              disabled={!form.nome || saving}
              className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-violet-600 text-white text-sm font-semibold disabled:opacity-40 hover:bg-violet-700 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              {editId ? "Salvar" : "Adicionar"}
            </button>
          </div>
        </div>

        <p className="px-5 pt-3 text-xs text-gray-400">
          Login, senha e nível de permissão agora são gerenciados em{" "}
          <a href="/acessos" className="text-violet-600 font-medium hover:underline">Controle de Acesso</a>.
        </p>

        {/* List */}
        <div className="divide-y divide-gray-50">
          {responsaveis.length === 0 ? (
            <p className="px-5 py-8 text-center text-gray-400 text-sm">Nenhum responsável cadastrado.</p>
          ) : responsaveis.map((r) => (
            <div key={r.id} className="flex items-center gap-3 px-5 py-3">
              <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold text-sm flex-shrink-0">
                {r.nome.charAt(0).toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-900 text-sm">{r.nome}</p>
                <p className="text-xs text-gray-400">
                  {r.telefone && <span className="mr-2">{r.telefone}</span>}
                  {r.cargo && <span className="text-gray-300">· {r.cargo}</span>}
                </p>
                {r.login && (
                  <p className="text-xs text-violet-500 font-mono mt-0.5">login: {r.login}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                <button onClick={() => startEdit(r)} className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 transition-colors">
                  <Pencil size={13} />
                </button>
                <button onClick={() => remove(r.id)} className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 transition-colors">
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
