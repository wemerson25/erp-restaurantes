"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus, Loader2, Clock, Edit2, Users, Trash2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

interface HorarioDia {
  diaSemana: number;
  entrada1: string | null; saida1: string | null;
  entrada2: string | null; saida2: string | null;
  entrada3: string | null; saida3: string | null;
  cargaMinutos: number;
}

interface Horario {
  id: string;
  nome: string;
  descricao: string | null;
  dias: HorarioDia[];
  _count: { funcionarios: number };
}

function diaVazio(diaSemana: number): HorarioDia {
  return { diaSemana, entrada1: null, saida1: null, entrada2: null, saida2: null, entrada3: null, saida3: null, cargaMinutos: 0 };
}

function toMin(hhmm: string | null): number | null {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function calcCarga(dia: HorarioDia): number {
  const pares: [string | null, string | null][] = [[dia.entrada1, dia.saida1], [dia.entrada2, dia.saida2], [dia.entrada3, dia.saida3]];
  let total = 0;
  for (const [e, s] of pares) {
    const em = toMin(e), sm = toMin(s);
    if (em == null || sm == null) continue;
    let diff = sm - em;
    if (diff < 0) diff += 24 * 60;
    total += diff;
  }
  return total;
}

function fmtCarga(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return `${h}h${String(m).padStart(2, "0")}`;
}

export function HorariosContent() {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Horario | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [dias, setDias] = useState<HorarioDia[]>(() => DIAS_SEMANA.map((_, i) => diaVazio(i)));

  const fetchHorarios = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/horarios");
    setHorarios(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { fetchHorarios(); }, [fetchHorarios]);

  function openNew() {
    setEditTarget(null);
    setNome("");
    setDescricao("");
    setDias(DIAS_SEMANA.map((_, i) => diaVazio(i)));
    setError("");
    setModalOpen(true);
  }

  function openEdit(h: Horario) {
    setEditTarget(h);
    setNome(h.nome);
    setDescricao(h.descricao ?? "");
    setDias(DIAS_SEMANA.map((_, i) => h.dias.find((d) => d.diaSemana === i) ?? diaVazio(i)));
    setError("");
    setModalOpen(true);
  }

  function updateDia(idx: number, patch: Partial<HorarioDia>) {
    setDias((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  }

  function copiarSegundaParaTodos() {
    const base = dias[1];
    setDias((prev) => prev.map((d, i) => (i === 0 || i === 6 ? d : { ...base, diaSemana: i })));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const payload = {
        nome, descricao,
        dias: dias.map((d) => ({ ...d, cargaMinutos: calcCarga(d) })),
      };
      const url = editTarget ? `/api/horarios/${editTarget.id}` : "/api/horarios";
      const method = editTarget ? "PUT" : "POST";
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!res.ok) { setError((await res.json()).error ?? "Erro"); return; }
      setModalOpen(false);
      fetchHorarios();
    } catch { setError("Erro de conexão"); }
    finally { setSaving(false); }
  }

  async function handleDelete(h: Horario) {
    if (h._count.funcionarios > 0) {
      alert(`Não é possível excluir: ${h._count.funcionarios} funcionário(s) vinculado(s) a este horário.`);
      return;
    }
    if (!confirm(`Excluir o horário "${h.nome}"?`)) return;
    setDeletingId(h.id);
    try {
      const res = await fetch(`/api/horarios/${h.id}`, { method: "DELETE" });
      if (!res.ok) { alert((await res.json()).error ?? "Erro ao excluir"); return; }
      fetchHorarios();
    } finally { setDeletingId(null); }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-500">{horarios.length} horários cadastrados</p>
        <Button onClick={openNew}>
          <Plus size={16} /> Novo Horário
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <Loader2 size={24} className="animate-spin text-orange-500" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {horarios.map((h) => (
            <Card key={h.id} className="hover:shadow-md transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-orange-50 rounded-lg flex items-center justify-center">
                      <Clock size={16} className="text-orange-500" />
                    </div>
                    <p className="font-semibold text-gray-900 text-sm">{h.nome}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="icon" variant="ghost" onClick={() => openEdit(h)}>
                      <Edit2 size={13} />
                    </Button>
                    <Button
                      size="icon" variant="ghost"
                      className="text-red-500 hover:text-red-600 hover:bg-red-50"
                      disabled={deletingId === h.id}
                      onClick={() => handleDelete(h)}
                    >
                      {deletingId === h.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                    </Button>
                  </div>
                </div>
                {h.descricao && <p className="text-xs text-gray-500 mb-2">{h.descricao}</p>}
                <div className="grid grid-cols-7 gap-1 text-center mb-2">
                  {DIAS_SEMANA.map((nomeDia, i) => {
                    const dia = h.dias.find((d) => d.diaSemana === i);
                    return (
                      <div key={i} className="text-[10px]">
                        <p className="text-gray-400">{nomeDia.slice(0, 3)}</p>
                        <p className={dia && dia.cargaMinutos > 0 ? "font-medium text-gray-700" : "text-gray-300"}>
                          {dia && dia.cargaMinutos > 0 ? fmtCarga(dia.cargaMinutos) : "—"}
                        </p>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-1 text-xs text-gray-500">
                  <Users size={12} />
                  <span className="font-medium text-gray-700">{h._count.funcionarios}</span> funcionários
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editTarget ? "Editar Horário" : "Novo Horário"} size="xl">
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nome do Horário *</label>
              <Input value={nome} onChange={(e) => setNome(e.target.value)} required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
              <Input value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Opcional" />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-gray-600">Jornada por dia da semana (até 3 intervalos)</p>
            <Button type="button" size="sm" variant="outline" onClick={copiarSegundaParaTodos}>
              <Copy size={12} /> Copiar segunda p/ dias úteis
            </Button>
          </div>

          <div className="space-y-2">
            {dias.map((dia, i) => (
              <div key={i} className="border border-gray-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">{DIAS_SEMANA[i]}</span>
                  <span className="text-xs text-gray-400">Carga: {fmtCarga(calcCarga(dia))}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {([1, 2, 3] as const).map((n) => {
                    const eKey = `entrada${n}` as keyof HorarioDia;
                    const sKey = n === 1 ? "saida1" : n === 2 ? "saida2" : "saida3";
                    return (
                      <div key={n} className="flex items-center gap-1">
                        <Input
                          type="time"
                          value={(dia[eKey] as string) ?? ""}
                          onChange={(e) => updateDia(i, { [eKey]: e.target.value || null } as Partial<HorarioDia>)}
                          className="text-xs"
                        />
                        <span className="text-gray-300 text-xs">–</span>
                        <Input
                          type="time"
                          value={(dia[sKey as keyof HorarioDia] as string) ?? ""}
                          onChange={(e) => updateDia(i, { [sKey]: e.target.value || null } as Partial<HorarioDia>)}
                          className="text-xs"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {error && <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">{error}</div>}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 size={14} className="animate-spin" />}
              {editTarget ? "Salvar" : "Cadastrar"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
