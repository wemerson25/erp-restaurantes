"use client";
import { useEffect, useState, useCallback, Fragment } from "react";
import { Play, Loader2, DollarSign, CheckCircle, Trash2, ChevronDown, ChevronRight, AlertTriangle, Calculator, Save, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatCurrency, formatDate } from "@/lib/utils";

interface Rubrica { descricao: string; referencia?: string; provento?: number; desconto?: number; info?: number }

interface Folha {
  id: string;
  competencia: string;
  tipo?: string;
  salarioBruto: number;
  horasExtras: number;
  valorHorasExtras: number;
  descontoINSS: number;
  descontoIRRF: number;
  valorFGTS: number;
  outrosDescontos: number;
  outrosBeneficios: number;
  salarioFamilia?: number;
  salarioLiquido: number;
  status: string;
  observacoes?: string | null;
  detalhes?: string | null;
  funcionario: { nome: string; matricula: string; cargo: { nome: string }; restaurante: { nome: string } };
}

const statusVariant: Record<string, string> = { PENDENTE: "secondary", APROVADA: "blue", PAGA: "success" };
const TIPO_LABEL: Record<string, string> = { MENSAL: "Mensal", DECIMO_1: "13º — 1ª parcela", DECIMO_2: "13º — 2ª parcela", RESCISAO: "Rescisão" };
const TIPO_DEMISSAO: Record<string, string> = { SEM_JUSTA_CAUSA: "Sem justa causa", JUSTA_CAUSA: "Justa causa", ACORDO: "Acordo", PEDIU_DEMISSAO: "Pediu demissão" };

function getMeses() {
  const meses = [];
  const now = new Date();
  for (let i = -1; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    meses.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }
  return meses;
}

function parseRubricas(f: { detalhes?: string | null }): Rubrica[] {
  try { return f.detalhes ? JSON.parse(f.detalhes) : []; } catch { return []; }
}

/** Tabela no formato de holerite */
export function RubricasTabela({ rubricas, liquido }: { rubricas: Rubrica[]; liquido?: number }) {
  const prov = rubricas.reduce((s, r) => s + (r.provento ?? 0), 0);
  const desc = rubricas.reduce((s, r) => s + (r.desconto ?? 0), 0);
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-gray-500 border-b border-gray-200">
          <th className="text-left py-1.5 font-medium">Rubrica</th>
          <th className="text-left py-1.5 font-medium">Ref.</th>
          <th className="text-right py-1.5 font-medium">Proventos</th>
          <th className="text-right py-1.5 font-medium">Descontos</th>
        </tr>
      </thead>
      <tbody>
        {rubricas.filter((r) => r.info == null).map((r, i) => (
          <tr key={i} className="border-b border-gray-50">
            <td className="py-1 text-gray-800">{r.descricao}</td>
            <td className="py-1 text-gray-500">{r.referencia ?? ""}</td>
            <td className="py-1 text-right text-gray-800">{r.provento ? formatCurrency(r.provento) : ""}</td>
            <td className="py-1 text-right text-red-600">{r.desconto ? formatCurrency(r.desconto) : ""}</td>
          </tr>
        ))}
        <tr className="font-semibold">
          <td className="pt-2" colSpan={2}>Totais</td>
          <td className="pt-2 text-right">{formatCurrency(prov)}</td>
          <td className="pt-2 text-right text-red-600">{formatCurrency(desc)}</td>
        </tr>
        <tr className="font-bold text-green-700">
          <td className="pt-1" colSpan={3}>Líquido a receber</td>
          <td className="pt-1 text-right">{formatCurrency(liquido ?? prov - desc)}</td>
        </tr>
        {rubricas.filter((r) => r.info != null).map((r, i) => (
          <tr key={`i${i}`} className="text-gray-500">
            <td className="pt-1" colSpan={3}>{r.descricao}{r.referencia ? ` — ${r.referencia}` : ""}</td>
            <td className="pt-1 text-right">{formatCurrency(r.info ?? 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Observacoes({ texto }: { texto?: string | null }) {
  if (!texto) return null;
  return (
    <ul className="space-y-0.5 mt-2">
      {texto.split(" · ").map((o, i) => (
        <li key={i} className={`text-xs ${o.startsWith("⚠") ? "text-amber-700" : "text-gray-500"}`}>{o}</li>
      ))}
    </ul>
  );
}

/* ─── Lista de folhas (compartilhada pelas abas Mensal e 13º) ─── */

function ListaFolhas({ folhas, loading, vazio, onChange }: { folhas: Folha[]; loading: boolean; vazio: string; onChange: () => void }) {
  const [aberta, setAberta] = useState<string | null>(null);

  async function atualizarStatus(id: string, status: string) {
    await fetch(`/api/folha/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    onChange();
  }
  async function excluir(id: string, nome: string) {
    if (!confirm(`Excluir folha de ${nome}?`)) return;
    await fetch(`/api/folha/${id}`, { method: "DELETE" });
    onChange();
  }

  const totalBruto = folhas.reduce((a, f) => a + f.salarioBruto, 0);
  const totalLiquido = folhas.reduce((a, f) => a + f.salarioLiquido, 0);
  const totalINSS = folhas.reduce((a, f) => a + f.descontoINSS, 0);
  const totalFGTS = folhas.reduce((a, f) => a + f.valorFGTS, 0);

  return (
    <>
      {folhas.length > 0 && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: "Total Bruto", value: totalBruto, color: "bg-blue-100", text: "text-blue-700" },
            { label: "Total INSS", value: totalINSS, color: "bg-orange-100", text: "text-orange-700" },
            { label: "Total FGTS", value: totalFGTS, color: "bg-purple-100", text: "text-purple-700" },
            { label: "Total Líquido", value: totalLiquido, color: "bg-green-100", text: "text-green-700" },
          ].map(({ label, value, color, text }) => (
            <Card key={label}>
              <CardContent className="p-4 flex items-center gap-3">
                <div className={`w-10 h-10 ${color} rounded-xl flex items-center justify-center`}><DollarSign size={18} className={text} /></div>
                <div>
                  <p className="text-xs text-gray-500">{label}</p>
                  <p className={`text-lg font-bold ${text}`}>{formatCurrency(value)}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48"><Loader2 size={24} className="animate-spin text-orange-500" /></div>
        ) : folhas.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <DollarSign size={32} className="mb-2 text-gray-300" />
            <p className="font-medium">{vazio}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-3 py-3 w-6" />
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Funcionário</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600">Bruto</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600 hidden md:table-cell">H. Extras</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600 hidden md:table-cell">Faltas/outros</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600 hidden md:table-cell">INSS</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600 hidden lg:table-cell">IRRF</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600 hidden lg:table-cell">FGTS</th>
                  <th className="px-3 py-3 text-right font-semibold text-green-700">Líquido</th>
                  <th className="px-3 py-3 text-left font-semibold text-gray-600">Status</th>
                  <th className="px-3 py-3 text-right font-semibold text-gray-600">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {folhas.map((f) => {
                  const rub = parseRubricas(f);
                  const alerta = (f.observacoes ?? "").includes("⚠");
                  const open = aberta === f.id;
                  return (
                    <Fragment key={f.id}>
                      <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setAberta(open ? null : f.id)}>
                        <td className="px-3 py-3 text-gray-400">{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
                        <td className="px-3 py-3">
                          <p className="font-medium text-gray-900 flex items-center gap-1">
                            {f.funcionario.nome}
                            {alerta && <AlertTriangle size={13} className="text-amber-500" />}
                          </p>
                          <p className="text-xs text-gray-400">{f.funcionario.cargo.nome} · {f.funcionario.restaurante.nome}{f.tipo && f.tipo !== "MENSAL" ? ` · ${TIPO_LABEL[f.tipo]}` : ""}</p>
                        </td>
                        <td className="px-3 py-3 text-right text-gray-700">{formatCurrency(f.salarioBruto)}</td>
                        <td className="px-3 py-3 text-right text-orange-600 hidden md:table-cell">{f.valorHorasExtras > 0 ? formatCurrency(f.valorHorasExtras) : "—"}</td>
                        <td className="px-3 py-3 text-right text-red-600 hidden md:table-cell">{f.outrosDescontos > 0 ? `-${formatCurrency(f.outrosDescontos)}` : "—"}</td>
                        <td className="px-3 py-3 text-right text-red-600 hidden md:table-cell">-{formatCurrency(f.descontoINSS)}</td>
                        <td className="px-3 py-3 text-right text-red-600 hidden lg:table-cell">-{formatCurrency(f.descontoIRRF)}</td>
                        <td className="px-3 py-3 text-right text-purple-600 hidden lg:table-cell">{formatCurrency(f.valorFGTS)}</td>
                        <td className="px-3 py-3 text-right font-bold text-green-700">{formatCurrency(f.salarioLiquido)}</td>
                        <td className="px-3 py-3"><Badge variant={statusVariant[f.status] as never}>{f.status}</Badge></td>
                        <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-2">
                            {f.status === "PENDENTE" && <Button size="sm" variant="outline" onClick={() => atualizarStatus(f.id, "APROVADA")}>Aprovar</Button>}
                            {f.status === "APROVADA" && <Button size="sm" variant="success" onClick={() => atualizarStatus(f.id, "PAGA")}><CheckCircle size={13} /> Pagar</Button>}
                            <button onClick={() => excluir(f.id, f.funcionario.nome)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg" title="Excluir folha">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                      {open && (
                        <tr className="bg-gray-50/60">
                          <td />
                          <td colSpan={10} className="px-3 pb-4 pt-1">
                            <div className="max-w-2xl">
                              {rub.length > 0
                                ? <RubricasTabela rubricas={rub} liquido={f.salarioLiquido} />
                                : <p className="text-xs text-gray-400">Folha gerada antes do detalhamento por rubrica — exclua e gere de novo para ver o detalhe.</p>}
                              <Observacoes texto={f.observacoes} />
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && folhas.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-100 flex items-center justify-between">
            <span className="text-xs text-gray-500">{folhas.length} colaborador(es) · clique numa linha para ver o holerite</span>
            <span className="text-sm font-semibold text-green-700">Total a pagar: {formatCurrency(totalLiquido)}</span>
          </div>
        )}
      </Card>
    </>
  );
}

/* ─── Aba Mensal ─── */

function AbaMensal() {
  const [folhas, setFolhas] = useState<Folha[]>([]);
  const [loading, setLoading] = useState(true);
  const [gerando, setGerando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [competencia, setCompetencia] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const fetchFolhas = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/folha?${new URLSearchParams({ competencia, tipo: "MENSAL" })}`);
    setFolhas(await res.json());
    setLoading(false);
  }, [competencia]);

  useEffect(() => { fetchFolhas(); }, [fetchFolhas]);

  async function gerar() {
    if (!confirm(`Gerar folha de pagamento para ${competencia}?`)) return;
    setGerando(true); setAviso(null);
    try {
      const res = await fetch("/api/folha", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ competencia }) });
      const data = await res.json() as { geradas?: number; paraRescisao?: string[]; error?: string };
      if (!res.ok) { setAviso(data.error ?? "Erro ao gerar"); return; }
      const msgs = [`${data.geradas} folha(s) processada(s).`];
      if (data.paraRescisao?.length) msgs.push(`Desligamento neste mês (saldo de salário vai na rescisão): ${data.paraRescisao.join(", ")}.`);
      setAviso(msgs.join(" "));
      fetchFolhas();
    } finally { setGerando(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <Select value={competencia} onChange={(e) => setCompetencia(e.target.value)} className="w-44">
          {getMeses().map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <div className="flex gap-2">
          <a href={`/api/folha/exportar?competencia=${competencia}`} download>
            <Button variant="outline" type="button"><Download size={16} /> Exportar p/ contabilidade</Button>
          </a>
          <Button onClick={gerar} disabled={gerando}>
            {gerando ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Gerar Folha
          </Button>
        </div>
      </div>
      <p className="text-xs text-gray-500">
        Inclui HE 50% (dia útil) e 100% (folga/feriado), adicional noturno 20% com hora reduzida, DSR sobre variáveis e desconto
        de faltas injustificadas de dia inteiro (com perda do DSR). Atrasos do ponto aparecem como ⚠ aviso, sem desconto.
      </p>
      {aviso && <div className="text-sm bg-blue-50 border border-blue-200 text-blue-800 rounded-lg px-3 py-2">{aviso}</div>}
      <ListaFolhas folhas={folhas} loading={loading} vazio={`Nenhuma folha para ${competencia} — clique em "Gerar Folha"`} onChange={fetchFolhas} />
    </div>
  );
}

/* ─── Aba 13º ─── */

function AbaDecimo() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [folhas, setFolhas] = useState<Folha[]>([]);
  const [loading, setLoading] = useState(true);
  const [gerando, setGerando] = useState<1 | 2 | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const fetchFolhas = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/folha?${new URLSearchParams({ ano: String(ano), tipo: "DECIMO_1,DECIMO_2" })}`);
    setFolhas(await res.json());
    setLoading(false);
  }, [ano]);
  useEffect(() => { fetchFolhas(); }, [fetchFolhas]);

  async function gerar(parcela: 1 | 2) {
    if (!confirm(`Gerar a ${parcela}ª parcela do 13º de ${ano}?`)) return;
    setGerando(parcela); setAviso(null);
    try {
      const res = await fetch("/api/folha/decimo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ano, parcela }) });
      const d = await res.json() as { geradas?: number; jaExistiam?: number; semAvos?: string[]; emAviso?: string[]; error?: string };
      if (!res.ok) { setAviso(d.error ?? "Erro"); return; }
      const msgs = [`${d.geradas} gerada(s)${d.jaExistiam ? `, ${d.jaExistiam} já existiam` : ""}.`];
      if (d.emAviso?.length) msgs.push(`Em aviso prévio (13º vai na rescisão): ${d.emAviso.join(", ")}.`);
      if (d.semAvos?.length) msgs.push(`Sem avos no período: ${d.semAvos.join(", ")}.`);
      setAviso(msgs.join(" "));
      fetchFolhas();
    } finally { setGerando(null); }
  }

  const parcela1 = folhas.filter((f) => f.tipo === "DECIMO_1");
  const parcela2 = folhas.filter((f) => f.tipo === "DECIMO_2");

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
        <Select value={String(ano)} onChange={(e) => setAno(Number(e.target.value))} className="w-32">
          {[anoAtual + 1, anoAtual, anoAtual - 1].map((a) => <option key={a} value={a}>{a}</option>)}
        </Select>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => gerar(1)} disabled={!!gerando}>
            {gerando === 1 ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} 1ª parcela (até 30/11)
          </Button>
          <Button onClick={() => gerar(2)} disabled={!!gerando}>
            {gerando === 2 ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} 2ª parcela (até 20/12)
          </Button>
        </div>
      </div>
      <p className="text-xs text-gray-500">
        1/12 por mês com 15+ dias trabalhados. Base = salário + adicionais fixos + média de HE/adicional noturno/DSR dos meses com ponto
        (horista: média da remuneração). 1ª parcela: metade, sem INSS/IRRF. 2ª: integral com INSS e IRRF, abatendo a 1ª. O cálculo pode levar alguns segundos.
      </p>
      {aviso && <div className="text-sm bg-blue-50 border border-blue-200 text-blue-800 rounded-lg px-3 py-2">{aviso}</div>}
      <h3 className="font-semibold text-gray-800">1ª parcela</h3>
      <ListaFolhas folhas={parcela1} loading={loading} vazio="1ª parcela não gerada" onChange={fetchFolhas} />
      <h3 className="font-semibold text-gray-800">2ª parcela</h3>
      <ListaFolhas folhas={parcela2} loading={loading} vazio="2ª parcela não gerada" onChange={fetchFolhas} />
    </div>
  );
}

/* ─── Aba Rescisão ─── */

interface Candidato { id: string; nome: string; status: string; dataDemissao: string | null; tipoDemissao: string | null; restaurante: string; rescisao: { id: string; status: string } | null }
interface CalculoRescisao {
  funcionario: { nome: string; cargo: string; restaurante: string; dataAdmissao: string; dataDemissao: string; tipoDemissao: string; tipoContrato: string };
  parametros: { avisoIndenizado: boolean; afastamento: string; diasAviso: number; fimAviso: string | null; saldoFgts: number | null };
  base: { base: number; fixo: number; mediaVariaveis: number; referencia: string };
  resultado: { projecao: string; liquido: number; multaFgts: number; saldoFgtsUsado: number; saldoFgtsEstimado: boolean; rubricas: Rubrica[]; avisos: string[] };
}

function AbaRescisao() {
  const [lista, setLista] = useState<Candidato[]>([]);
  const [sel, setSel] = useState("");
  const [avisoIndenizado, setAvisoIndenizado] = useState(false);
  const [afastamento, setAfastamento] = useState("");
  const [saldoFgts, setSaldoFgts] = useState("");
  const [calc, setCalc] = useState<CalculoRescisao | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  const [salvas, setSalvas] = useState<Folha[]>([]);
  const [loadingSalvas, setLoadingSalvas] = useState(true);
  const carregarLista = useCallback(async () => {
    const [r, f] = await Promise.all([fetch("/api/folha/rescisao"), fetch("/api/folha?tipo=RESCISAO")]);
    setLista(r.ok ? await r.json() : []);
    setSalvas(f.ok ? await f.json() : []);
    setLoadingSalvas(false);
  }, []);
  useEffect(() => { carregarLista(); }, [carregarLista]);

  async function calcular(opts?: { reset?: boolean; id?: string }) {
    const id = opts?.id ?? sel;
    if (!id) return;
    setLoading(true); setErro(null); setSalvo(null);
    const p = new URLSearchParams({ funcionarioId: id });
    if (!opts?.reset) {
      p.set("avisoIndenizado", avisoIndenizado ? "1" : "0");
      if (afastamento) p.set("afastamento", afastamento);
      if (saldoFgts) p.set("saldoFgts", saldoFgts.replace(",", "."));
    }
    try {
      const r = await fetch(`/api/folha/rescisao?${p}`);
      const d = await r.json();
      if (!r.ok) { setErro(d.error ?? "Erro"); setCalc(null); return; }
      setCalc(d);
      setAvisoIndenizado(d.parametros.avisoIndenizado);
      setAfastamento(d.parametros.afastamento);
    } finally { setLoading(false); }
  }

  async function salvar() {
    if (!calc || !sel) return;
    setLoading(true);
    try {
      const r = await fetch("/api/folha/rescisao", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ funcionarioId: sel, avisoIndenizado, afastamento, saldoFgts: saldoFgts ? Number(saldoFgts.replace(",", ".")) : null }),
      });
      const d = await r.json();
      if (!r.ok) { setErro(d.error ?? "Erro ao salvar"); return; }
      setSalvo("Rescisão salva (status PENDENTE) — aprove e marque como paga na lista abaixo.");
      carregarLista();
    } finally { setLoading(false); }
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Colaborador (aviso prévio ou desligado nos últimos 180 dias)</label>
              <Select value={sel} onChange={(e) => { setSel(e.target.value); setCalc(null); setSaldoFgts(""); if (e.target.value) calcular({ reset: true, id: e.target.value }); }}>
                <option value="">Selecione...</option>
                {lista.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} — {c.status === "AVISO_PREVIO" ? "em aviso" : "desligado"}{c.tipoDemissao ? ` (${TIPO_DEMISSAO[c.tipoDemissao] ?? c.tipoDemissao})` : ""}{c.rescisao ? " · rescisão salva" : ""}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Aviso prévio</label>
              <Select value={avisoIndenizado ? "1" : "0"} onChange={(e) => setAvisoIndenizado(e.target.value === "1")} disabled={!calc || calc.funcionario.tipoDemissao === "JUSTA_CAUSA"}>
                <option value="0">Trabalhado</option>
                <option value="1">Indenizado</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Último dia trabalhado</label>
              <Input type="date" value={afastamento} onChange={(e) => setAfastamento(e.target.value)} disabled={!calc} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Saldo FGTS (extrato) <span className="text-gray-400">opcional</span></label>
              <Input placeholder="estimar" value={saldoFgts} onChange={(e) => setSaldoFgts(e.target.value)} disabled={!calc} />
            </div>
            <div className="flex items-end gap-2 md:col-span-3">
              <Button variant="outline" onClick={() => calcular()} disabled={!sel || loading}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Calculator size={14} />} Recalcular
              </Button>
              <Button onClick={salvar} disabled={!calc || loading}><Save size={14} /> Salvar rescisão na folha</Button>
            </div>
          </div>
          {lista.length === 0 && <p className="text-xs text-gray-400">Ninguém em aviso prévio ou desligado recentemente.</p>}
        </CardContent>
      </Card>

      {erro && <div className="text-sm bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2">{erro}</div>}
      {salvo && <div className="text-sm bg-green-50 border border-green-200 text-green-800 rounded-lg px-3 py-2">{salvo}</div>}
      {loading && !calc && <div className="flex justify-center py-10"><Loader2 size={24} className="animate-spin text-orange-500" /></div>}

      {calc && (
        <Card>
          <CardContent className="p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                <p className="font-bold text-gray-900">{calc.funcionario.nome}</p>
                <p className="text-xs text-gray-500">{calc.funcionario.cargo} · {calc.funcionario.restaurante}</p>
              </div>
              <div className="text-xs text-gray-600 grid grid-cols-2 gap-x-4 gap-y-0.5">
                <span>Admissão</span><span className="font-medium">{formatDate(calc.funcionario.dataAdmissao)}</span>
                <span>Comunicação</span><span className="font-medium">{formatDate(calc.funcionario.dataDemissao)}</span>
                <span>Tipo</span><span className="font-medium">{TIPO_DEMISSAO[calc.funcionario.tipoDemissao] ?? calc.funcionario.tipoDemissao}</span>
                <span>Aviso</span><span className="font-medium">{calc.parametros.diasAviso} dias · {calc.parametros.avisoIndenizado ? "indenizado" : "trabalhado"}</span>
                <span>Projeção</span><span className="font-medium">{formatDate(calc.resultado.projecao)}</span>
                <span>Base</span><span className="font-medium">{formatCurrency(calc.base.base)}</span>
              </div>
            </div>
            <p className="text-xs text-gray-500">Base de cálculo: {calc.base.referencia} (fixo {formatCurrency(calc.base.fixo)} + variáveis {formatCurrency(calc.base.mediaVariaveis)}).</p>
            <RubricasTabela rubricas={calc.resultado.rubricas} liquido={calc.resultado.liquido} />
            <ul className="space-y-1">
              {calc.resultado.avisos.map((a, i) => (
                <li key={i} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">{a}</li>
              ))}
            </ul>
            <p className="text-[11px] text-gray-400">
              Conferência recomendada com a contabilidade antes do pagamento. Não considera: descontos de aviso não cumprido, faltas que reduzem
              férias (art. 130), adiantamentos e empréstimos.
            </p>
          </CardContent>
        </Card>
      )}

      <h3 className="font-semibold text-gray-800">Rescisões salvas</h3>
      <ListaFolhas folhas={salvas} loading={loadingSalvas} vazio="Nenhuma rescisão salva" onChange={carregarLista} />
    </div>
  );
}

/* ─── Página ─── */

export function FolhaContent() {
  const [aba, setAba] = useState<"mensal" | "decimo" | "rescisao">("mensal");
  return (
    <div className="space-y-5">
      <div className="flex gap-1 border-b border-gray-200">
        {([["mensal", "Folha mensal"], ["decimo", "13º salário"], ["rescisao", "Rescisão"]] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setAba(k)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${aba === k ? "border-orange-500 text-orange-600" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {aba === "mensal" && <AbaMensal />}
      {aba === "decimo" && <AbaDecimo />}
      {aba === "rescisao" && <AbaRescisao />}
    </div>
  );
}
