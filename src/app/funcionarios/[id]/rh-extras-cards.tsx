"use client";
import { useCallback, useEffect, useState } from "react";
import { Stethoscope, Plus, Edit2, Trash2, Loader2, Timer, HardHat, Printer, History, RotateCcw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { TIPOS_EXAME, LABEL_EXAME, situacaoAso, validadePadrao } from "@/lib/exames";

const hoje = () => new Date().toISOString().slice(0, 10);
const br = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const fmtH = (h: number) => {
  const neg = h < 0; const t = Math.round(Math.abs(h) * 60);
  return `${neg ? "-" : ""}${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}h`;
};

function Erro({ msg }: { msg: string }) {
  return msg ? <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{msg}</p> : null;
}

/* ═══════════════ ASO ═══════════════ */

interface Exame { id: string; tipo: string; dataExame: string; dataValidade: string | null; resultado: string; clinica: string | null; medico: string | null; observacoes: string | null }

export function ExamesCard({ funcionarioId }: { funcionarioId: string }) {
  const [lista, setLista] = useState<Exame[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ id: string | null } | null>(null);
  const vazio = { tipo: "PERIODICO", dataExame: hoje(), dataValidade: validadePadrao("PERIODICO", hoje()) ?? "", resultado: "APTO", clinica: "", medico: "", observacoes: "" };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await fetch(`/api/funcionarios/${funcionarioId}/exames`); setLista(r.ok ? await r.json() : []); }
    finally { setLoading(false); }
  }, [funcionarioId]);
  useEffect(() => { load(); }, [load]);

  const s = situacaoAso(lista);
  const badge = {
    EM_DIA: <Badge variant="success">Em dia até {br(s.validade)}</Badge>,
    VENCENDO: <Badge variant="warning">Vence em {s.dias} dia(s)</Badge>,
    VENCIDO: <Badge variant="destructive">Vencido desde {br(s.validade)}</Badge>,
    SEM_ASO: <Badge variant="secondary">Sem ASO cadastrado</Badge>,
  }[s.situacao];

  function setTipoOuData(patch: Partial<typeof vazio>) {
    setForm((f) => {
      const n = { ...f, ...patch };
      if (patch.tipo !== undefined || patch.dataExame !== undefined) n.dataValidade = n.dataExame ? validadePadrao(n.tipo, n.dataExame) ?? "" : "";
      return n;
    });
  }

  async function salvar() {
    setSaving(true); setErro("");
    try {
      const url = modal?.id ? `/api/funcionarios/${funcionarioId}/exames/${modal.id}` : `/api/funcionarios/${funcionarioId}/exames`;
      const r = await fetch(url, { method: modal?.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro ao salvar"); return; }
      setModal(null); load();
    } finally { setSaving(false); }
  }
  async function excluir(id: string) {
    if (!confirm("Excluir este exame?")) return;
    await fetch(`/api/funcionarios/${funcionarioId}/exames/${id}`, { method: "DELETE" }); load();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base"><Stethoscope size={18} className="text-teal-600" /> Exames ocupacionais (ASO)</CardTitle>
        <div className="flex items-center gap-2">{!loading && badge}
          <Button size="sm" variant="outline" onClick={() => { setForm(vazio); setErro(""); setModal({ id: null }); }}><Plus size={14} /> Exame</Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? <Loader2 size={18} className="animate-spin text-gray-400" /> : lista.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhum exame registrado. O ASO admissional é obrigatório antes do início das atividades (NR-7).</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {lista.map((e) => (
              <div key={e.id} className="py-2 flex items-start justify-between gap-2 text-sm">
                <div>
                  <p className="font-medium text-gray-800">{LABEL_EXAME[e.tipo] ?? e.tipo} · {br(e.dataExame)}
                    {e.resultado === "INAPTO" && <span className="ml-2 text-xs font-semibold text-red-600">INAPTO</span>}</p>
                  <p className="text-xs text-gray-500">
                    {e.dataValidade ? `Válido até ${br(e.dataValidade)}` : "Sem validade"}{e.clinica ? ` · ${e.clinica}` : ""}{e.medico ? ` · Dr(a). ${e.medico}` : ""}
                  </p>
                  {e.observacoes && <p className="text-xs text-gray-400 italic">{e.observacoes}</p>}
                </div>
                <div className="flex gap-1 shrink-0">
                  <button className="p-1 text-gray-400 hover:text-blue-600" title="Editar" onClick={() => { setForm({ tipo: e.tipo, dataExame: e.dataExame, dataValidade: e.dataValidade ?? "", resultado: e.resultado, clinica: e.clinica ?? "", medico: e.medico ?? "", observacoes: e.observacoes ?? "" }); setErro(""); setModal({ id: e.id }); }}><Edit2 size={14} /></button>
                  <button className="p-1 text-gray-400 hover:text-red-600" title="Excluir" onClick={() => excluir(e.id)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? "Editar exame" : "Novo exame (ASO)"} size="sm">
        <div className="p-4 sm:p-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Tipo *</label>
              <Select value={form.tipo} onChange={(e) => setTipoOuData({ tipo: e.target.value })}>
                {TIPOS_EXAME.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data do exame *</label>
              <Input type="date" value={form.dataExame} onChange={(e) => setTipoOuData({ dataExame: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Válido até</label>
              <Input type="date" value={form.dataValidade} onChange={(e) => setForm({ ...form, dataValidade: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Resultado</label>
              <Select value={form.resultado} onChange={(e) => setForm({ ...form, resultado: e.target.value })}>
                <option value="APTO">Apto</option><option value="INAPTO">Inapto</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Clínica</label>
              <Input value={form.clinica} onChange={(e) => setForm({ ...form, clinica: e.target.value })} />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Médico / observações</label>
              <Input placeholder="Médico" value={form.medico} onChange={(e) => setForm({ ...form, medico: e.target.value })} className="mb-2" />
              <Input placeholder="Observações" value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </div>
          </div>
          <p className="text-xs text-gray-400">Validade padrão de 12 meses — ajuste conforme o PCMSO. O arquivo do ASO continua em Documentos.</p>
          <Erro msg={erro} />
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={() => setModal(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Salvar</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

/* ═══════════════ Banco de horas ═══════════════ */

interface Lanc { id: string; data: string; horas: number; tipo: string; competencia: string | null; observacao: string | null; usuario: string | null }
interface BH {
  config: { ativo: boolean; desde: string; prazoMeses: number } | null;
  lancamentos: Lanc[];
  resumo: { saldo: number; vencidas: number; vencendo30: number; abertos: { data: string; horas: number; vence: string; diasParaVencer: number }[] };
}
const TIPO_LANC: Record<string, string> = {
  CREDITO_FOLHA: "Crédito — HE do mês", CREDITO_MANUAL: "Crédito manual", COMPENSACAO: "Compensação (folga/saída)", PAGAMENTO: "Pago em folha", AJUSTE: "Ajuste",
};

export function BancoHorasCard({ funcionarioId }: { funcionarioId: string }) {
  const [d, setD] = useState<BH | null>(null);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ data: hoje(), tipo: "COMPENSACAO", horas: "", competencia: "", observacao: "" });
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await fetch(`/api/funcionarios/${funcionarioId}/banco-horas`); setD(r.ok ? await r.json() : null); }
    finally { setLoading(false); }
  }, [funcionarioId]);
  useEffect(() => { load(); }, [load]);

  async function toggle(ativo: boolean) {
    if (ativo && !confirm("Ativar banco de horas? A partir da folha deste mês, as HE 50% deste colaborador vão para o banco em vez de serem pagas (exige acordo individual escrito — CLT art. 59 §5º; compensação em até 6 meses).")) return;
    await fetch(`/api/funcionarios/${funcionarioId}/banco-horas`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo, desde: d?.config?.desde ?? hoje().slice(0, 8) + "01", prazoMeses: 6 }) });
    load();
  }
  async function lancar() {
    const horas = Number(form.horas.replace(",", "."));
    if (!horas) { setErro("Informe as horas (ex.: 4 ou 1,5)"); return; }
    setSaving(true); setErro("");
    try {
      const r = await fetch(`/api/funcionarios/${funcionarioId}/banco-horas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, horas }) });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro"); return; }
      setModal(false); load();
    } finally { setSaving(false); }
  }
  async function excluir(id: string) {
    if (!confirm("Excluir este lançamento?")) return;
    await fetch(`/api/funcionarios/${funcionarioId}/banco-horas?lancamentoId=${id}`, { method: "DELETE" }); load();
  }

  const ativo = !!d?.config?.ativo;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base"><Timer size={18} className="text-indigo-600" /> Banco de horas</CardTitle>
        <div className="flex items-center gap-2">
          {ativo ? <Badge variant="success">Ativo desde {br(d?.config?.desde)}</Badge> : <Badge variant="secondary">Não participa</Badge>}
          <Button size="sm" variant="outline" onClick={() => toggle(!ativo)}>{ativo ? "Desativar" : "Ativar"}</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <Loader2 size={18} className="animate-spin text-gray-400" /> : !d ? null : (
          <>
            {!ativo && d.lancamentos.length === 0 ? (
              <p className="text-sm text-gray-400">Sem banco de horas: todas as horas extras são pagas na folha.</p>
            ) : (
              <>
                <div className="flex flex-wrap gap-3 items-center">
                  <div className={`rounded-lg px-3 py-2 ${d.resumo.saldo >= 0 ? "bg-indigo-50 text-indigo-700" : "bg-red-50 text-red-700"}`}>
                    <p className="text-[11px] font-medium">Saldo</p><p className="text-xl font-bold">{fmtH(d.resumo.saldo)}</p>
                  </div>
                  {d.resumo.vencidas > 0 && <div className="rounded-lg px-3 py-2 bg-red-50 text-red-700"><p className="text-[11px] font-medium">Vencidas — pagar</p><p className="text-lg font-bold">{fmtH(d.resumo.vencidas)}</p></div>}
                  {d.resumo.vencendo30 > 0 && <div className="rounded-lg px-3 py-2 bg-amber-50 text-amber-700"><p className="text-[11px] font-medium">Vencem em 30 dias</p><p className="text-lg font-bold">{fmtH(d.resumo.vencendo30)}</p></div>}
                  <Button size="sm" variant="outline" onClick={() => { setForm({ data: hoje(), tipo: "COMPENSACAO", horas: "", competencia: hoje().slice(0, 7), observacao: "" }); setErro(""); setModal(true); }}><Plus size={14} /> Lançamento</Button>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-gray-100">
                  {d.lancamentos.map((l) => (
                    <div key={l.id} className="py-1.5 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <span className="text-gray-500 text-xs mr-2">{br(l.data)}</span>
                        <span className="text-gray-800">{TIPO_LANC[l.tipo] ?? l.tipo}</span>
                        {l.competencia && l.tipo === "PAGAMENTO" && <span className="text-xs text-gray-400"> · folha {l.competencia}</span>}
                        {l.observacao && <span className="text-xs text-gray-400"> · {l.observacao}</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`font-mono font-semibold ${l.horas >= 0 ? "text-indigo-700" : "text-red-600"}`}>{l.horas > 0 ? "+" : ""}{fmtH(l.horas)}</span>
                        {l.tipo !== "CREDITO_FOLHA" && <button className="p-1 text-gray-300 hover:text-red-600" onClick={() => excluir(l.id)}><Trash2 size={13} /></button>}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-gray-400">HE 50% do mês entram automaticamente ao gerar a folha. HE 100% (folga/feriado) continuam pagas. Saldo não compensado em {d.config?.prazoMeses ?? 6} meses deve ser pago — lance &quot;Pago em folha&quot; com a competência.</p>
              </>
            )}
          </>
        )}
      </CardContent>

      <Modal open={modal} onClose={() => setModal(false)} title="Lançamento no banco de horas" size="sm">
        <div className="p-4 sm:p-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Tipo</label>
              <Select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                <option value="COMPENSACAO">Compensação — folga / saída antecipada (débito)</option>
                <option value="PAGAMENTO">Pagar horas na folha (débito)</option>
                <option value="CREDITO_MANUAL">Crédito manual</option>
                <option value="AJUSTE">Ajuste (+ ou −)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data</label>
              <Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Horas</label>
              <Input placeholder="ex.: 4 ou 1,5" value={form.horas} onChange={(e) => setForm({ ...form, horas: e.target.value })} />
            </div>
            {form.tipo === "PAGAMENTO" && (
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Pagar na folha de (AAAA-MM)</label>
                <Input type="month" value={form.competencia} onChange={(e) => setForm({ ...form, competencia: e.target.value })} />
              </div>
            )}
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Observação</label>
              <Input value={form.observacao} onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
            </div>
          </div>
          <Erro msg={erro} />
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={() => setModal(false)}>Cancelar</Button>
            <Button onClick={lancar} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Lançar</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

/* ═══════════════ EPI / Uniformes ═══════════════ */

interface Entrega { id: string; data: string; categoria: string; item: string; quantidade: number; tamanho: string | null; ca: string | null; devolvidoEm: string | null; observacoes: string | null }

const ITENS_SUGERIDOS = ["Avental", "Touca / rede de cabelo", "Luva térmica", "Luva de malha de aço", "Sapato antiderrapante", "Bota de PVC", "Camisa / dólmã", "Calça", "Máscara", "Protetor auricular"];

export function EpiCard({ funcionarioId, nome, cargo, restaurante }: { funcionarioId: string; nome: string; cargo: string; restaurante: string }) {
  const [lista, setLista] = useState<Entrega[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ id: string | null } | null>(null);
  const vazio = { data: hoje(), categoria: "EPI", item: "", quantidade: "1", tamanho: "", ca: "", devolvidoEm: "", observacoes: "" };
  const [form, setForm] = useState(vazio);
  const [erro, setErro] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { const r = await fetch(`/api/funcionarios/${funcionarioId}/epi`); setLista(r.ok ? await r.json() : []); }
    finally { setLoading(false); }
  }, [funcionarioId]);
  useEffect(() => { load(); }, [load]);

  async function salvar() {
    setSaving(true); setErro("");
    try {
      const url = `/api/funcionarios/${funcionarioId}/epi${modal?.id ? `?entregaId=${modal.id}` : ""}`;
      const r = await fetch(url, { method: modal?.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, quantidade: Number(form.quantidade) || 1 }) });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro"); return; }
      setModal(null); load();
    } finally { setSaving(false); }
  }
  async function excluir(id: string) {
    if (!confirm("Excluir esta entrega?")) return;
    await fetch(`/api/funcionarios/${funcionarioId}/epi?entregaId=${id}`, { method: "DELETE" }); load();
  }

  function imprimir() {
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
    const linhas = lista.map((e) => `<tr><td>${br(e.data)}</td><td>${e.categoria === "UNIFORME" ? "Uniforme" : "EPI"}</td><td>${esc(e.item)}${e.tamanho ? ` (${esc(e.tamanho)})` : ""}</td><td>${e.quantidade}</td><td>${esc(e.ca ?? "")}</td><td>${br(e.devolvidoEm) === "—" ? "" : br(e.devolvidoEm)}</td><td class="ass"></td></tr>`).join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Ficha de EPI — ${esc(nome)}</title>
      <style>body{font-family:Arial,sans-serif;font-size:12px;margin:24px;color:#111}h1{font-size:16px;margin:0 0 4px}table{width:100%;border-collapse:collapse;margin-top:12px}
      th,td{border:1px solid #444;padding:6px;text-align:left}th{background:#eee}td.ass{width:160px}.termo{margin-top:14px;line-height:1.5}.assin{margin-top:48px;display:flex;justify-content:space-between}
      .assin div{width:45%;border-top:1px solid #000;text-align:center;padding-top:4px}</style></head><body>
      <h1>Ficha de Controle de Entrega de EPI e Uniformes</h1>
      <div>Colaborador: <b>${esc(nome)}</b> · Função: ${esc(cargo)} · Unidade: ${esc(restaurante)}</div>
      <table><thead><tr><th>Data</th><th>Tipo</th><th>Item</th><th>Qtd.</th><th>CA</th><th>Devolução</th><th>Assinatura do colaborador</th></tr></thead><tbody>${linhas}</tbody></table>
      <p class="termo">Declaro ter recebido os equipamentos e uniformes acima, gratuitamente, e ter sido orientado(a) sobre o uso correto, a guarda e a conservação,
      comprometendo-me a usá-los apenas para a finalidade a que se destinam e a comunicar qualquer dano ou extravio (NR-6, item 6.7.1, e CLT art. 158).
      A recusa injustificada ao uso do EPI constitui ato faltoso.</p>
      <div class="assin"><div>${esc(nome)}</div><div>Responsável pela entrega</div></div>
      <script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-base"><HardHat size={18} className="text-amber-600" /> EPI e uniformes</CardTitle>
        <div className="flex gap-2">
          {lista.length > 0 && <Button size="sm" variant="outline" onClick={imprimir}><Printer size={14} /> Ficha p/ assinar</Button>}
          <Button size="sm" variant="outline" onClick={() => { setForm(vazio); setErro(""); setModal({ id: null }); }}><Plus size={14} /> Entrega</Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? <Loader2 size={18} className="animate-spin text-gray-400" /> : lista.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhuma entrega registrada.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {lista.map((e) => (
              <div key={e.id} className="py-2 flex items-center justify-between gap-2 text-sm">
                <div>
                  <p className="text-gray-800"><span className="text-xs text-gray-500 mr-2">{br(e.data)}</span>{e.quantidade}× {e.item}{e.tamanho ? ` (${e.tamanho})` : ""}
                    <span className={`ml-2 text-[10px] font-semibold rounded px-1.5 py-0.5 ${e.categoria === "UNIFORME" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-700"}`}>{e.categoria === "UNIFORME" ? "Uniforme" : "EPI"}</span></p>
                  <p className="text-xs text-gray-400">{e.ca ? `CA ${e.ca}` : ""}{e.devolvidoEm ? `${e.ca ? " · " : ""}Devolvido em ${br(e.devolvidoEm)}` : ""}{e.observacoes ? ` · ${e.observacoes}` : ""}</p>
                </div>
                <div className="flex gap-1 shrink-0">
                  {!e.devolvidoEm && (
                    <button className="p-1 text-gray-400 hover:text-green-600" title="Registrar devolução"
                      onClick={async () => { await fetch(`/api/funcionarios/${funcionarioId}/epi?entregaId=${e.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...e, devolvidoEm: hoje() }) }); load(); }}>
                      <RotateCcw size={14} />
                    </button>
                  )}
                  <button className="p-1 text-gray-400 hover:text-blue-600" title="Editar" onClick={() => { setForm({ data: e.data, categoria: e.categoria, item: e.item, quantidade: String(e.quantidade), tamanho: e.tamanho ?? "", ca: e.ca ?? "", devolvidoEm: e.devolvidoEm ?? "", observacoes: e.observacoes ?? "" }); setErro(""); setModal({ id: e.id }); }}><Edit2 size={14} /></button>
                  <button className="p-1 text-gray-400 hover:text-red-600" title="Excluir" onClick={() => excluir(e.id)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal?.id ? "Editar entrega" : "Entrega de EPI / uniforme"} size="sm">
        <div className="p-4 sm:p-6 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Data</label>
              <Input type="date" value={form.data} onChange={(e) => setForm({ ...form, data: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Tipo</label>
              <Select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                <option value="EPI">EPI</option><option value="UNIFORME">Uniforme</option>
              </Select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Item *</label>
              <Input list="epi-itens" value={form.item} onChange={(e) => setForm({ ...form, item: e.target.value })} />
              <datalist id="epi-itens">{ITENS_SUGERIDOS.map((i) => <option key={i} value={i} />)}</datalist>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Quantidade</label>
              <Input type="number" min={1} value={form.quantidade} onChange={(e) => setForm({ ...form, quantidade: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Tamanho</label>
              <Input value={form.tamanho} onChange={(e) => setForm({ ...form, tamanho: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">CA (só EPI)</label>
              <Input placeholder="nº do certificado" value={form.ca} onChange={(e) => setForm({ ...form, ca: e.target.value })} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Devolvido em</label>
              <Input type="date" value={form.devolvidoEm} onChange={(e) => setForm({ ...form, devolvidoEm: e.target.value })} />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
              <Input value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
            </div>
          </div>
          <Erro msg={erro} />
          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button variant="outline" onClick={() => setModal(null)}>Cancelar</Button>
            <Button onClick={salvar} disabled={saving}>{saving && <Loader2 size={14} className="animate-spin" />} Salvar</Button>
          </div>
        </div>
      </Modal>
    </Card>
  );
}

/* ═══════════════ Histórico ═══════════════ */

interface Log { id: string; data: string; usuario: string | null; entidade: string; acao: string; resumo: string }
const ENTIDADE: Record<string, string> = { Funcionario: "Cadastro", Folha: "Folha", Ferias: "Férias", Ausencia: "Ausência", Advertencia: "Advertência", Exame: "ASO", BancoHoras: "Banco de horas", EPI: "EPI", FolgaAnual: "Folga" };

export function HistoricoCard({ funcionarioId }: { funcionarioId: string }) {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [todos, setTodos] = useState(false);
  useEffect(() => {
    (async () => {
      try { const r = await fetch(`/api/funcionarios/${funcionarioId}/historico?limit=200`); setLogs(r.ok ? await r.json() : []); }
      finally { setLoading(false); }
    })();
  }, [funcionarioId]);
  const vis = todos ? logs : logs.slice(0, 8);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><History size={18} className="text-gray-600" /> Histórico de alterações</CardTitle></CardHeader>
      <CardContent>
        {loading ? <Loader2 size={18} className="animate-spin text-gray-400" /> : logs.length === 0 ? (
          <p className="text-sm text-gray-400">Nenhuma alteração registrada ainda (o histórico começou a ser gravado em 24/11/2026).</p>
        ) : (
          <>
            <ol className="space-y-2">
              {vis.map((l) => (
                <li key={l.id} className="text-sm border-l-2 border-gray-200 pl-3">
                  <p className="text-xs text-gray-400">
                    {new Date(l.data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                    {" · "}{l.usuario ?? "sistema"} · <span className="font-medium text-gray-500">{ENTIDADE[l.entidade] ?? l.entidade}</span>
                  </p>
                  <p className="text-gray-800">{l.resumo}</p>
                </li>
              ))}
            </ol>
            {logs.length > 8 && <button className="mt-2 text-xs text-blue-600 hover:underline" onClick={() => setTodos(!todos)}>{todos ? "Mostrar menos" : `Ver todos (${logs.length})`}</button>}
          </>
        )}
      </CardContent>
    </Card>
  );
}
