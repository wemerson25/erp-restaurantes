"use client";
import { useCallback, useEffect, useState } from "react";
import { Baby, Plus, Edit2, Trash2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatDate, formatCurrency, formatCPF } from "@/lib/utils";
import { PARENTESCO_OPTIONS } from "@/lib/folha-calculo";

interface Dependente {
  id: string; nome: string; cpf: string | null; dataNascimento: string;
  parentesco: string; invalido: boolean; deduzIrrf: boolean; elegivelSalarioFamilia: boolean;
}
interface SalarioFamiliaInfo {
  competencia: string; cota: number; limite: number; elegiveis: number;
  remuneracao: number | null; dentroDoLimite: boolean | null; valorMensal: number | null; ativo: boolean;
}

const vazio = { nome: "", cpf: "", dataNascimento: "", parentesco: "FILHO", invalido: false, deduzIrrf: true };

function idade(dataNascimento: string): number {
  const n = new Date(dataNascimento);
  const h = new Date();
  let a = h.getUTCFullYear() - n.getUTCFullYear();
  if (h.getUTCMonth() < n.getUTCMonth() || (h.getUTCMonth() === n.getUTCMonth() && h.getUTCDate() < n.getUTCDate())) a--;
  return a;
}

export function DependentesCard({ funcionarioId }: { funcionarioId: string }) {
  const [deps, setDeps] = useState<Dependente[]>([]);
  const [sf, setSf] = useState<SalarioFamiliaInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ id: string | null } | null>(null);
  const [form, setForm] = useState(vazio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`/api/funcionarios/${funcionarioId}/dependentes`);
      const d = await r.json();
      setDeps(d.dependentes ?? []);
      setSf(d.salarioFamilia ?? null);
    } finally { setLoading(false); }
  }, [funcionarioId]);

  useEffect(() => { load(); }, [load]);

  function openNovo() { setForm(vazio); setError(""); setModal({ id: null }); }
  function openEditar(d: Dependente) {
    setForm({
      nome: d.nome, cpf: d.cpf ?? "", dataNascimento: new Date(d.dataNascimento).toISOString().slice(0, 10),
      parentesco: d.parentesco, invalido: d.invalido, deduzIrrf: d.deduzIrrf,
    });
    setError(""); setModal({ id: d.id });
  }

  async function salvar() {
    if (!form.nome.trim() || !form.dataNascimento) { setError("Informe nome e data de nascimento."); return; }
    setSaving(true); setError("");
    try {
      const url = modal?.id ? `/api/funcionarios/${funcionarioId}/dependentes/${modal.id}` : `/api/funcionarios/${funcionarioId}/dependentes`;
      const r = await fetch(url, { method: modal?.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!r.ok) { setError((await r.json()).error ?? "Erro ao salvar"); return; }
      setModal(null); load();
    } finally { setSaving(false); }
  }

  async function excluir(id: string) {
    if (!confirm("Remover este dependente?")) return;
    setDeletingId(id);
    try { await fetch(`/api/funcionarios/${funcionarioId}/dependentes/${id}`, { method: "DELETE" }); load(); }
    finally { setDeletingId(null); }
  }

  const parentescoLabel = (v: string) => PARENTESCO_OPTIONS.find((p) => p.value === v)?.label ?? v;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center gap-2"><Baby size={16} /> Dependentes e Salário-Família</CardTitle>
          <Button size="sm" variant="outline" onClick={openNovo}><Plus size={14} /> Adicionar dependente</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {sf && (
          <div className={`rounded-xl border px-4 py-3 text-sm ${sf.elegiveis > 0 && sf.dentroDoLimite !== false ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-gray-50 border-gray-200 text-gray-600"}`}>
            {sf.elegiveis === 0 ? (
              <p>Sem dependente com direito a salário-família (filho/enteado/tutelado até 14 anos, ou inválido).</p>
            ) : sf.dentroDoLimite === false ? (
              <p>
                {sf.elegiveis} dependente(s) elegível(is), mas a remuneração ({formatCurrency(sf.remuneracao ?? 0)}) passa do limite de {formatCurrency(sf.limite)} — <strong>sem direito</strong> ao salário-família.
              </p>
            ) : sf.dentroDoLimite === null ? (
              <p>
                {sf.elegiveis} dependente(s) elegível(is) · {formatCurrency(sf.cota)} por dependente. Horista: o direito é conferido na folha, com a remuneração real do mês (limite {formatCurrency(sf.limite)}).
              </p>
            ) : (
              <p>
                <strong>Recebe salário-família:</strong> {sf.elegiveis} × {formatCurrency(sf.cota)} = <strong>{formatCurrency(sf.valorMensal ?? 0)}/mês</strong>
                <span className="block text-xs mt-0.5 opacity-80">Entra automaticamente na folha (proporcional no mês de admissão e de demissão) e para no mês seguinte ao 14º aniversário.</span>
              </p>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-4"><Loader2 size={18} className="animate-spin text-gray-400" /></div>
        ) : deps.length === 0 ? (
          <p className="text-xs text-gray-400 italic px-1">Nenhum dependente cadastrado.</p>
        ) : (
          deps.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-100">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-sm font-medium text-gray-800">{d.nome}</p>
                  <span className="text-xs text-gray-400">{parentescoLabel(d.parentesco)} · {idade(d.dataNascimento)} anos</span>
                  {d.elegivelSalarioFamilia && <Badge variant="success" className="text-[10px]">Salário-família</Badge>}
                  {d.invalido && <Badge variant="secondary" className="text-[10px]">Inválido</Badge>}
                  {d.deduzIrrf && <Badge variant="outline" className="text-[10px]">Dedução IRRF</Badge>}
                </div>
                <p className="text-xs text-gray-400">
                  Nasc. {formatDate(d.dataNascimento)}{d.cpf ? ` · CPF ${formatCPF(d.cpf)}` : " · sem CPF"}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Button size="icon" variant="ghost" onClick={() => openEditar(d)}><Edit2 size={13} /></Button>
                <Button size="icon" variant="ghost" className="text-red-500 hover:text-red-600 hover:bg-red-50"
                  disabled={deletingId === d.id} onClick={() => excluir(d.id)}>
                  {deletingId === d.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                </Button>
              </div>
            </div>
          ))
        )}
        <p className="text-[11px] text-gray-400 px-1">
          Para manter o salário-família, o INSS exige certidão de nascimento, carteira de vacinação (até 6 anos) e comprovante de frequência escolar (a partir de 7 anos) — anexe em Documentos.
        </p>
      </CardContent>

      {modal && (
        <Modal open onClose={() => setModal(null)} title={modal.id ? "Editar dependente" : "Novo dependente"}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nome completo *</label>
              <Input value={form.nome} onChange={(e) => setForm((p) => ({ ...p, nome: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Data de nascimento *</label>
                <Input type="date" value={form.dataNascimento} onChange={(e) => setForm((p) => ({ ...p, dataNascimento: e.target.value }))} />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">CPF</label>
                <Input value={form.cpf} inputMode="numeric" maxLength={14} onChange={(e) => setForm((p) => ({ ...p, cpf: e.target.value }))} />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Parentesco</label>
              <Select value={form.parentesco} onChange={(e) => setForm((p) => ({ ...p, parentesco: e.target.value }))}>
                {PARENTESCO_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </Select>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.invalido} onChange={(e) => setForm((p) => ({ ...p, invalido: e.target.checked }))} className="w-4 h-4" />
              Inválido (salário-família sem limite de idade)
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.deduzIrrf} onChange={(e) => setForm((p) => ({ ...p, deduzIrrf: e.target.checked }))} className="w-4 h-4" />
              Deduzir no IRRF (R$ 189,59 por dependente)
            </label>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="outline" onClick={() => setModal(null)}>Cancelar</Button>
              <Button onClick={salvar} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Salvar</Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
