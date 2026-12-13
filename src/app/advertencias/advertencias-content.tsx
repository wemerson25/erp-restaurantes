"use client";
import { useEffect, useState, useCallback } from "react";
import {
  ShieldAlert, Plus, Loader2, X, Pencil, Download,
  Paperclip, AlertTriangle, Trash2,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { compressImage } from "@/lib/compress-image";

// ── constants ────────────────────────────────────────────────────────────────

const TIPOS = [
  { value: "ADVERTENCIA_VERBAL",   label: "Advertência Verbal",       cor: "bg-yellow-100 text-yellow-800 border-yellow-200" },
  { value: "ADVERTENCIA_ESCRITA",  label: "Advertência Escrita",      cor: "bg-orange-100 text-orange-800 border-orange-200" },
  { value: "SUSPENSAO",            label: "Suspensão",                 cor: "bg-red-100    text-red-800    border-red-200" },
  { value: "DEMISSAO_JUSTA_CAUSA", label: "Demissão por Justa Causa", cor: "bg-red-200    text-red-900    border-red-300" },
];
const TIPO_MAP = new Map(TIPOS.map((t) => [t.value, t]));

// ── types ────────────────────────────────────────────────────────────────────

interface FuncionarioLite {
  id: string; nome: string; matricula: string;
  cargo: { nome: string } | null;
}
interface Advertencia {
  id: string; funcionarioId: string; tipo: string; motivo: string;
  descricao: string; data: string; temDocumento: boolean;
  funcionario: {
    nome: string; matricula: string;
    cargo: { nome: string } | null;
    restaurante: { nome: string } | null;
  };
}

// ── helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
}
function today() { return new Date().toISOString().slice(0, 10); }

// ── component ────────────────────────────────────────────────────────────────

export function AdvertenciasContent() {
  const [advertencias, setAdvertencias] = useState<Advertencia[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // filters
  const [filterFunc, setFilterFunc] = useState("");
  const [filterTipo, setFilterTipo] = useState("");

  // modal
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Advertencia | null>(null);

  // form
  const [fFuncId, setFFuncId]     = useState("");
  const [fTipo, setFTipo]         = useState("ADVERTENCIA_ESCRITA");
  const [fData, setFData]         = useState(today);
  const [fMotivo, setFMotivo]     = useState("");
  const [fDescricao, setFDescricao] = useState("");
  const [fDoc, setFDoc]           = useState<{ nome: string; tipo: string; dados: string } | null>(null);
  const [fDocNome, setFDocNome]   = useState("");
  const [saving, setSaving]       = useState(false);
  const [formError, setFormError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // ── data fetch ──────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try {
      const p = new URLSearchParams();
      if (filterFunc) p.set("funcionarioId", filterFunc);
      if (filterTipo) p.set("tipo", filterTipo);
      const res = await fetch(`/api/advertencias?${p}`);
      const json = await res.json();
      if (!res.ok) { setLoadError(json.error ?? "Erro ao carregar"); return; }
      setAdvertencias(json);
    } catch { setLoadError("Erro de conexão"); }
    finally { setLoading(false); }
  }, [filterFunc, filterTipo]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    fetch("/api/funcionarios")
      .then((r) => r.json())
      .then((d) => {
        const raw: (FuncionarioLite & { status?: string })[] = Array.isArray(d) ? d : (d.funcionarios ?? []);
        setFuncionarios(raw.filter((f) => !f.status || f.status === "ATIVO"));
      })
      .catch(() => {});
  }, []);

  // ── modal helpers ───────────────────────────────────────────────────────────

  function openAdd() {
    setEditing(null);
    setFFuncId(funcionarios[0]?.id ?? "");
    setFTipo("ADVERTENCIA_ESCRITA");
    setFData(today());
    setFMotivo(""); setFDescricao("");
    setFDoc(null); setFDocNome("");
    setFormError(""); setModal(true);
  }

  function openEdit(a: Advertencia) {
    setEditing(a);
    setFFuncId(a.funcionarioId);
    setFTipo(a.tipo);
    setFData(a.data.slice(0, 10));
    setFMotivo(a.motivo);
    setFDescricao(a.descricao ?? "");
    setFDoc(null);
    setFDocNome(a.temDocumento ? "— documento existente mantido —" : "");
    setFormError(""); setModal(true);
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { setFormError("Arquivo maior que 8 MB"); return; }
    setFormError("");
    try {
      let dataUrl: string;
      let tipo = file.type;
      if (file.type.startsWith("image/")) {
        dataUrl = await compressImage(file);
        tipo = "image/jpeg";
      } else {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target!.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      }
      const base64 = dataUrl.split(",")[1];
      // Corpo da requisição tem limite de ~4.5MB na hospedagem — base64 infla ~33%.
      if (base64.length > 3.2 * 1024 * 1024) {
        setFormError("Arquivo grande demais mesmo após compactar. Tente uma imagem menor ou um PDF mais leve.");
        return;
      }
      setFDoc({ nome: file.name, tipo, dados: base64 });
      setFDocNome(file.name);
    } catch {
      setFormError("Não foi possível ler esse arquivo. Tente outro.");
    }
  }

  async function handleSave() {
    if (!fFuncId || !fTipo || !fMotivo.trim() || !fData) {
      setFormError("Funcionário, tipo, motivo e data são obrigatórios"); return;
    }
    setSaving(true); setFormError("");
    try {
      const body: Record<string, unknown> = {
        funcionarioId: fFuncId, tipo: fTipo,
        motivo: fMotivo.trim(), descricao: fDescricao.trim() || null, data: fData,
      };
      if (fDoc) body.documento = JSON.stringify(fDoc);

      const url    = editing ? `/api/advertencias/${editing.id}` : "/api/advertencias";
      const method = editing ? "PUT" : "POST";
      const res  = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      let json: { error?: string } = {};
      try { json = await res.json(); } catch { /* resposta não-JSON (ex.: erro 413 da hospedagem) */ }
      if (!res.ok) { setFormError(json.error ?? `Erro ao salvar (HTTP ${res.status})`); return; }
      setModal(false);
      load();
    } catch {
      setFormError("Erro de conexão ao salvar a advertência.");
    } finally { setSaving(false); }
  }

  async function handleDelete(id: string) {
    if (!confirm("Confirmar exclusão desta advertência?")) return;
    setDeletingId(id);
    await fetch(`/api/advertencias/${id}`, { method: "DELETE" });
    setDeletingId(null);
    load();
  }

  // ── render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center shrink-0">
          <ShieldAlert size={20} className="text-red-600" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Advertências</h1>
          <p className="text-xs sm:text-sm text-gray-500">Registro disciplinar com anexo de cópia do documento</p>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap gap-2 items-center">
        <Select value={filterFunc} onChange={(e) => setFilterFunc(e.target.value)} className="w-52">
          <option value="">Todos os colaboradores</option>
          {funcionarios.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
        </Select>
        <Select value={filterTipo} onChange={(e) => setFilterTipo(e.target.value)} className="w-48">
          <option value="">Todos os tipos</option>
          {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </Select>
        <Button onClick={openAdd} className="ml-auto">
          <Plus size={14} /> Nova Advertência
        </Button>
      </div>

      {/* Table card */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 size={24} className="animate-spin text-red-500" />
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center h-32 gap-2 text-sm text-red-500">
            <AlertTriangle size={20} /><span>{loadError}</span>
            <button onClick={load} className="text-xs text-gray-500 underline">Tentar novamente</button>
          </div>
        ) : advertencias.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-gray-400">
            <ShieldAlert size={40} className="opacity-20" />
            <p className="text-sm font-medium">Nenhuma advertência registrada</p>
            <p className="text-xs text-gray-300">Clique em &quot;Nova Advertência&quot; para adicionar</p>
          </div>
        ) : (
          <>
            {/* ── DESKTOP ── */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wide">Colaborador</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wide">Tipo</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wide whitespace-nowrap">Data</th>
                    <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase tracking-wide">Motivo</th>
                    <th className="px-4 py-3 text-center text-xs font-bold text-gray-600 uppercase tracking-wide">Documento</th>
                    <th className="px-4 py-3 w-[80px]" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {advertencias.map((a) => {
                    const tipo = TIPO_MAP.get(a.tipo);
                    return (
                      <tr key={a.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-gray-900">{a.funcionario.nome}</p>
                          <p className="text-xs text-gray-400">
                            {a.funcionario.cargo?.nome ?? "—"} · {a.funcionario.restaurante?.nome ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center border rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${tipo?.cor ?? "bg-gray-100 text-gray-700 border-gray-200"}`}>
                            {tipo?.label ?? a.tipo}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{fmtDate(a.data)}</td>
                        <td className="px-4 py-3 max-w-[280px]">
                          <p className="text-sm text-gray-800 truncate">{a.motivo}</p>
                          {a.descricao && <p className="text-xs text-gray-400 truncate mt-0.5">{a.descricao}</p>}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {a.temDocumento ? (
                            <a href={`/api/advertencias/${a.id}/documento`} target="_blank" rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800 font-medium transition-colors">
                              <Download size={12} /> Baixar
                            </a>
                          ) : (
                            <span className="text-gray-300 text-xs">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1 justify-end">
                            <button onClick={() => openEdit(a)}
                              className="p-1.5 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors">
                              <Pencil size={14} />
                            </button>
                            <button onClick={() => handleDelete(a.id)} disabled={deletingId === a.id}
                              className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors">
                              {deletingId === a.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* ── MOBILE ── */}
            <div className="sm:hidden divide-y divide-gray-100">
              {advertencias.map((a) => {
                const tipo = TIPO_MAP.get(a.tipo);
                return (
                  <div key={a.id} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900 text-sm truncate">{a.funcionario.nome}</p>
                        <p className="text-xs text-gray-400">{a.funcionario.cargo?.nome ?? "—"}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => openEdit(a)} className="p-1.5 text-gray-400 hover:text-indigo-600 rounded">
                          <Pencil size={13} />
                        </button>
                        <button onClick={() => handleDelete(a.id)} className="p-1.5 text-gray-400 hover:text-red-600 rounded">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`inline-flex items-center border rounded-full px-2 py-0.5 text-xs font-semibold ${tipo?.cor ?? ""}`}>
                        {tipo?.label ?? a.tipo}
                      </span>
                      <span className="text-xs text-gray-400">{fmtDate(a.data)}</span>
                    </div>
                    <p className="text-sm text-gray-700">{a.motivo}</p>
                    {a.descricao && <p className="text-xs text-gray-500">{a.descricao}</p>}
                    {a.temDocumento && (
                      <a href={`/api/advertencias/${a.id}/documento`} target="_blank" rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-indigo-600 font-medium">
                        <Download size={12} /> Baixar documento
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* ── MODAL ADD/EDIT ── */}
      <Modal open={modal} onClose={() => setModal(false)} title={editing ? "Editar Advertência" : "Nova Advertência"} size="sm">
        <div className="p-4 sm:p-6 space-y-4">
          <div className="space-y-3">

            {/* Funcionário */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Colaborador *</label>
              <Select value={fFuncId} onChange={(e) => setFFuncId(e.target.value)} disabled={!!editing}>
                {funcionarios.map((f) => (
                  <option key={f.id} value={f.id}>{f.nome}{f.cargo ? ` · ${f.cargo.nome}` : ""}</option>
                ))}
              </Select>
            </div>

            {/* Tipo */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Tipo *</label>
              <Select value={fTipo} onChange={(e) => setFTipo(e.target.value)}>
                {TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </div>

            {/* Data */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data *</label>
              <input type="date" value={fData} onChange={(e) => setFData(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400" />
            </div>

            {/* Motivo */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Motivo *</label>
              <input type="text" value={fMotivo} onChange={(e) => setFMotivo(e.target.value)}
                placeholder="Ex: Atraso recorrente, descumprimento de normas..."
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400" />
            </div>

            {/* Descrição */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Descrição detalhada (opcional)</label>
              <textarea value={fDescricao} onChange={(e) => setFDescricao(e.target.value)} rows={3}
                placeholder="Detalhes adicionais do ocorrido..."
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 resize-none" />
            </div>

            {/* Documento */}
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Cópia do documento (opcional)</label>
              {fDocNome && (
                <div className="flex items-center gap-2 mb-2 bg-indigo-50 border border-indigo-200 rounded-lg px-3 py-2">
                  <Paperclip size={13} className="text-indigo-500 shrink-0" />
                  <span className="text-xs text-indigo-700 flex-1 truncate">{fDocNome}</span>
                  <button onClick={() => { setFDoc(null); setFDocNome(""); }} className="text-gray-400 hover:text-red-500 transition-colors">
                    <X size={13} />
                  </button>
                </div>
              )}
              <label className="flex items-center gap-2 cursor-pointer border border-dashed border-gray-300 rounded-lg px-3 py-2.5 hover:bg-gray-50 transition-colors">
                <Paperclip size={14} className="text-gray-400 shrink-0" />
                <span className="text-xs text-gray-500">
                  {fDocNome ? "Trocar arquivo" : "Selecionar arquivo"} (PDF, imagem — máx. 5 MB)
                </span>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" onChange={handleFile} className="hidden" />
              </label>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setModal(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {editing ? "Salvar" : "Registrar"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
