"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft, ChevronRight, Loader2, Shuffle, AlertTriangle, Users, Scale, Sun, Moon, Hand, ArrowLeft,
  ImageIcon, ListPlus, Download, Share2, Pencil, Trash2, Plus,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";

// ── Tipos ───────────────────────────────────────────────────────────────────

type Periodo = "ALMOCO" | "JANTAR";
interface Funcionario { id: string; nome: string; status: string; cargo: string; setores: string[] }
interface Tarefa { codigo: string; nome: string; peso: number; momento: string }
interface Atribuicao { id: string; data: string; periodo: Periodo; tarefaCodigo: string; parte: string; descricao: string; funcionarioId: string; peso: number; manual: number }
interface Equipe { ids: string[]; caixa: string | null }
type PeriodoTarefa = Periodo | "QUALQUER";
interface TarefaAdicional {
  id: string; nome: string; peso: number; dias: number[]; periodo: PeriodoTarefa;
  caixaPode: boolean; permiteDupla: boolean; ativo: boolean; minimoEquipe: number;
}
interface AtribAdicional {
  id: string; tarefaId: string; diaAlvo: number; data: string; periodo: Periodo; nome: string;
  funcionarioId: string; peso: number; manual: boolean; aviso: string;
}
interface ResumoAdicional { funcionarioId: string; nome: string; quantidade: number; pesoTotal: number; porTarefa: Record<string, number> }
interface Dia {
  data: string; temAlmoco: boolean; almoco: Equipe; jantar: Equipe;
  indisponiveis: Record<string, string>; atribuicoes: Atribuicao[]; adicionais: AtribAdicional[]; desatualizado: boolean; alertas: string[];
  folgas: { funcionarioId: string; motivo: string }[];
}
interface OutraLoja { id: string; nome: string; cargo: string; restaurante: string }
type NomeExtra = { nome: string; tipo: "DIARISTA" | "OUTRA_LOJA"; restaurante?: string };
interface ResumoItem { funcionarioId: string; nome: string; pesoTotal: number; dias: number; mediaPorDia: number; porTarefa: Record<string, number> }
interface Dados {
  restaurante: { id: string; nome: string };
  semanaInicio: string; semanaFim: string; resumoInicio: string; resumoFim: string;
  tarefas: Tarefa[]; funcionarios: Funcionario[]; dias: Dia[]; resumo: ResumoItem[];
  outrasLojas: OutraLoja[]; nomes: Record<string, NomeExtra>;
  tarefasAdicionais: TarefaAdicional[]; alertasAdicionais: string[]; resumoAdicionais: ResumoAdicional[];
}

// ── Datas ───────────────────────────────────────────────────────────────────

const DOW = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DOW_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const ORDEM_SEMANA = [1, 2, 3, 4, 5, 6, 0];
function addDias(data: string, n: number) {
  const d = new Date(`${data}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
function segundaDe(data: string) {
  const dow = new Date(`${data}T12:00:00Z`).getUTCDay();
  return addDias(data, dow === 0 ? -6 : 1 - dow);
}
function hojeLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const dm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
const dowDe = (data: string) => DOW[new Date(`${data}T12:00:00Z`).getUTCDay()];
const primeiroNome = (n: string) => n.split(" ")[0][0] + n.split(" ")[0].slice(1).toLowerCase();
const doisNomes = (n: string) => n.split(/\s+/).slice(0, 2).map((p) => p[0] + p.slice(1).toLowerCase()).join(" ");
const lojaCurta =(n: string) => (n.includes(" - ") ? n.split(" - ").pop()! : n.split(" ")[0]);
// mesmo id do servidor: "D:" + nome sem acento em maiúsculas
const idDiarista = (nome: string) => "D:" + nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toUpperCase().replace(/\s+/g, " ");

const TAREFA_COR: Record<string, string> = {
  SALAO2: "bg-rose-50 text-rose-700 border-rose-200",
  SALAO1: "bg-amber-50 text-amber-700 border-amber-200",
  CORREDOR: "bg-sky-50 text-sky-700 border-sky-200",
  KIDS: "bg-violet-50 text-violet-700 border-violet-200",
  APOIO: "bg-gray-50 text-gray-600 border-gray-200",
};

function momentoLabel(a: Atribuicao) {
  if (a.tarefaCodigo === "KIDS") return a.periodo === "ALMOCO" ? "Início do almoço" : "Início do jantar";
  return "Fim do jantar";
}

// ── Página ──────────────────────────────────────────────────────────────────

export function AtendimentoContent() {
  const [semana, setSemana] = useState(() => segundaDe(hojeLocal()));
  const [resumoModo, setResumoModo] = useState<"semana" | "mes">("semana");
  const [dados, setDados] = useState<Dados | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [editando, setEditando] = useState<{ dia: Dia; periodo: Periodo } | null>(null);
  const [pesosAberto, setPesosAberto] = useState(false);
  const [adicionaisAberto, setAdicionaisAberto] = useState(false);
  const [imagemAberta, setImagemAberta] = useState(false);

  const carregar = useCallback(async () => {
    setErro("");
    const p = new URLSearchParams({ semanaInicio: semana });
    if (resumoModo === "mes") {
      const mes = semana.slice(0, 7);
      const ultimo = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).getUTCDate();
      p.set("resumoInicio", `${mes}-01`); p.set("resumoFim", `${mes}-${String(ultimo).padStart(2, "0")}`);
    }
    try {
      const r = await fetch(`/api/escala/atendimento?${p}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail ?? d.error ?? "Erro");
      setDados(d);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    } finally { setLoading(false); }
  }, [semana, resumoModo]);

  useEffect(() => { setLoading(true); carregar(); }, [carregar]);

  const nomeDe = useMemo(() => {
    const m = new Map((dados?.funcionarios ?? []).map((f) => [f.id, primeiroNome(f.nome)]));
    for (const o of dados?.outrasLojas ?? []) m.set(o.id, `${primeiroNome(o.nome)} (${lojaCurta(o.restaurante)})`);
    for (const [id, n] of Object.entries(dados?.nomes ?? {})) {
      m.set(id, n.tipo === "DIARISTA" ? `${n.nome} (diarista)` : `${primeiroNome(n.nome)}${n.restaurante ? ` (${lojaCurta(n.restaurante)})` : " (outra loja)"}`);
    }
    return (id: string) => m.get(id) ?? (id.startsWith("D:") ? `${id.slice(2)} (diarista)` : "?");
  }, [dados]);

  async function gerar(body: Record<string, unknown>, chave: string) {
    setOcupado(chave);
    try {
      const r = await fetch("/api/escala/atendimento/gerar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) { const d = await r.json(); setErro(d.detail ?? d.error ?? "Erro ao atribuir"); }
      await carregar();
    } finally { setOcupado(null); }
  }

  async function reatribuir(a: { id: string }, funcionarioId: string, adicional = false) {
    setOcupado(a.id);
    try {
      await fetch(adicional ? "/api/escala/atendimento/adicionais/atribuicao" : "/api/escala/atendimento/atribuicao", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: a.id, funcionarioId }) });
      await carregar();
    } finally { setOcupado(null); }
  }

  const alertasSemana = dados?.dias.flatMap((d) => d.alertas.map((a) => `${dowDe(d.data).slice(0, 3)} ${dm(d.data)}: ${a}`)) ?? [];

  return (
    <div className="space-y-5">
      {/* Barra superior */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2">
          <Link href="/escala" className="text-sm text-gray-500 hover:text-gray-800 flex items-center gap-1 mr-2">
            <ArrowLeft size={14} /> Escala semanal
          </Link>
          <Button size="icon" variant="outline" onClick={() => setSemana(addDias(semana, -7))}><ChevronLeft size={16} /></Button>
          <span className="text-sm font-semibold text-gray-800 min-w-[150px] text-center">{dm(semana)} — {dm(addDias(semana, 6))}</span>
          <Button size="icon" variant="outline" onClick={() => setSemana(addDias(semana, 7))}><ChevronRight size={16} /></Button>
          <Button size="sm" variant="ghost" onClick={() => setSemana(segundaDe(hojeLocal()))}>Esta semana</Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setPesosAberto(true)}><Scale size={14} /> Pesos</Button>
          <Button size="sm" variant="outline" disabled={!dados} onClick={() => setAdicionaisAberto(true)}><ListPlus size={14} /> Tarefas adicionais</Button>
          <Button size="sm" variant="outline" disabled={!dados} onClick={() => setImagemAberta(true)}><ImageIcon size={14} /> Imagem para WhatsApp</Button>
          <Button size="sm" disabled={!!ocupado} onClick={() => gerar({ semanaInicio: semana, refazerTudo: true }, "semana")}>
            {ocupado === "semana" ? <Loader2 size={14} className="animate-spin" /> : <Shuffle size={14} />} Distribuir tarefas da semana
          </Button>
        </div>
      </div>

      <p className="text-xs text-gray-500 -mt-2">
        {dados?.restaurante.nome ?? "Ykedin Jacobina"} · Você define quem trabalha em cada período; o sistema distribui as tarefas de limpeza com rodízio por peso.
        &quot;Distribuir tarefas da semana&quot; atualiza a semana inteira com as equipes atuais (limpeza e tarefas adicionais) — os ajustes manuais (✋) são mantidos.
      </p>

      {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">{erro}</div>}

      {alertasSemana.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 space-y-0.5">
          <p className="font-semibold flex items-center gap-1.5"><AlertTriangle size={15} /> Equipe abaixo do mínimo</p>
          {alertasSemana.map((a) => <p key={a} className="text-xs">{a}</p>)}
        </div>
      )}

      {dados && dados.alertasAdicionais.length > 0 && (
        <div className="bg-cyan-50 border border-cyan-200 rounded-xl px-4 py-3 text-sm text-cyan-900 space-y-0.5">
          <p className="font-semibold flex items-center gap-1.5"><ListPlus size={15} /> Tarefas adicionais</p>
          {dados.alertasAdicionais.map((a) => <p key={a} className="text-xs">{a}</p>)}
        </div>
      )}

      {loading || !dados ? (
        <div className="flex justify-center py-16"><Loader2 size={22} className="animate-spin text-gray-400" /></div>
      ) : (
        <>
          <GradeSemana key={dados.semanaInicio} dados={dados} nomeDe={nomeDe} onSalvou={carregar} />

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {dados.dias.map((d) => (
              <DiaCard
                key={d.data}
                dia={d}
                tarefasAdicionais={dados.tarefasAdicionais}
                nomeDe={nomeDe}
                ocupado={ocupado}
                hoje={d.data === hojeLocal()}
                onEditar={(periodo) => setEditando({ dia: d, periodo })}
                onReatribuir={reatribuir}
              />
            ))}
          </div>

          <ResumoCard dados={dados} modo={resumoModo} setModo={setResumoModo} />
        </>
      )}

      {editando && dados && (
        <EquipeModal
          dia={editando.dia}
          periodo={editando.periodo}
          funcionarios={dados.funcionarios}
          outrasLojas={dados.outrasLojas}
          nomes={dados.nomes}
          onClose={() => setEditando(null)}
          onSalvo={async () => { setEditando(null); await carregar(); }}
        />
      )}
      {adicionaisAberto && dados && (
        <AdicionaisModal
          tarefas={dados.tarefasAdicionais}
          semanaInicio={dados.semanaInicio}
          onClose={() => setAdicionaisAberto(false)}
          onMudou={carregar}
        />
      )}
      {imagemAberta && dados && (
        <ImagemModal semanaInicio={dados.semanaInicio} semanaFim={dados.semanaFim} onClose={() => setImagemAberta(false)} />
      )}
      {pesosAberto && dados && (
        <PesosModal tarefas={dados.tarefas} onClose={() => setPesosAberto(false)} onSalvo={async () => { setPesosAberto(false); await carregar(); }} />
      )}
    </div>
  );
}

// ── Card do dia ─────────────────────────────────────────────────────────────

function DiaCard({ dia, tarefasAdicionais, nomeDe, ocupado, hoje, onEditar, onReatribuir }: {
  dia: Dia; tarefasAdicionais: TarefaAdicional[]; nomeDe: (id: string) => string; ocupado: string | null; hoje: boolean;
  onEditar: (p: Periodo) => void; onReatribuir: (a: { id: string }, id: string, adicional?: boolean) => void;
}) {
  const grupos = ["Início do almoço", "Início do jantar", "Fim do jantar"]
    .map((g) => ({ g, itens: dia.atribuicoes.filter((a) => momentoLabel(a) === g) }))
    .filter((x) => x.itens.length > 0);

  const linhaEquipe = (p: Periodo, e: Equipe) => (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-500 flex items-center gap-1">
          {p === "ALMOCO" ? <Sun size={12} /> : <Moon size={12} />} {p === "ALMOCO" ? "Almoço" : "Jantar"}
          <span className="font-normal text-gray-400">({e.ids.length})</span>
        </p>
        {e.ids.length === 0 ? (
          <p className="text-xs text-gray-400 italic">ninguém escalado</p>
        ) : (
          <div className="flex flex-wrap gap-1 mt-1">
            {e.ids.map((id) => (
              <span key={id} className={`text-xs px-2 py-0.5 rounded-full border ${id === e.caixa ? "bg-emerald-50 border-emerald-200 text-emerald-800 font-semibold" : "bg-gray-50 border-gray-200 text-gray-700"}`}>
                {nomeDe(id)}{id === e.caixa ? " · caixa" : ""}
                {dia.indisponiveis[id] && <span className="text-red-600"> ⚠ {dia.indisponiveis[id]}</span>}
              </span>
            ))}
          </div>
        )}
      </div>
      <Button size="sm" variant="ghost" className="shrink-0 h-7 px-2 text-xs" onClick={() => onEditar(p)}><Users size={12} /> Equipe</Button>
    </div>
  );

  return (
    <Card className={hoje ? "ring-2 ring-indigo-300" : ""}>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {dowDe(dia.data)} <span className="text-gray-400 font-normal">{dm(dia.data)}</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-3">
        {dia.temAlmoco ? linhaEquipe("ALMOCO", dia.almoco) : <p className="text-xs text-gray-400">Sem almoço (fim de semana)</p>}
        {linhaEquipe("JANTAR", dia.jantar)}
        <p className="text-xs text-gray-500">
          <span className="font-semibold">Folga:</span>{" "}
          {dia.folgas.length ? dia.folgas.map((f) => `${nomeDe(f.funcionarioId)}${f.motivo !== "Folga" ? ` (${f.motivo})` : ""}`).join(", ") : "ninguém"}
        </p>

        {dia.alertas.map((a) => (
          <p key={a} className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1 flex items-center gap-1">
            <AlertTriangle size={12} className="shrink-0" /> {a}
          </p>
        ))}

        <div className="border-t pt-2 space-y-2">
          {grupos.length === 0 ? (
            <p className="text-xs text-gray-400 italic">Tarefas ainda não atribuídas</p>
          ) : grupos.map(({ g, itens }) => (
            <div key={g}>
              <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-1">{g}</p>
              <div className="space-y-1">
                {itens.map((a) => {
                  const equipe = (a.periodo === "ALMOCO" ? dia.almoco : dia.jantar).ids;
                  const opcoes = equipe.includes(a.funcionarioId) ? equipe : [a.funcionarioId, ...equipe];
                  return (
                    <div key={a.id} className={`flex items-center gap-2 border rounded-lg px-2 py-1 ${TAREFA_COR[a.tarefaCodigo] ?? TAREFA_COR.APOIO}`}>
                      <span className="text-xs flex-1 min-w-0 truncate" title={`peso ${a.peso}`}>{a.descricao}</span>
                      {a.manual === 1 && <span title="Ajustado manualmente"><Hand size={11} className="shrink-0 opacity-60" /></span>}
                      <select
                        value={a.funcionarioId}
                        disabled={ocupado === a.id}
                        onChange={(e) => onReatribuir(a, e.target.value)}
                        className="text-xs font-semibold bg-white/80 border border-black/10 rounded px-1 py-0.5 max-w-[110px]"
                      >
                        {opcoes.map((id) => <option key={id} value={id}>{nomeDe(id)}</option>)}
                      </select>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {dia.adicionais.length > 0 && (
          <div className="border-t pt-2">
            <p className="text-[11px] font-semibold text-cyan-700 uppercase tracking-wide mb-1">Tarefas adicionais</p>
            <div className="space-y-1">
              {dia.adicionais.map((a) => {
                const e = a.periodo === "ALMOCO" ? dia.almoco : dia.jantar;
                const t = tarefasAdicionais.find((x) => x.id === a.tarefaId);
                const podem = t && !t.caixaPode ? e.ids.filter((id) => id !== e.caixa) : e.ids;
                const opcoes = podem.includes(a.funcionarioId) ? podem : [a.funcionarioId, ...podem];
                const movida = new Date(`${a.data}T12:00:00Z`).getUTCDay() !== a.diaAlvo;
                return (
                  <div key={a.id} className={`border rounded-lg px-2 py-1 bg-cyan-50 text-cyan-800 ${a.aviso ? "border-amber-400" : "border-cyan-200"}`}>
                    <div className="flex items-center gap-2">
                      <span className="text-xs flex-1 min-w-0 truncate" title={`peso ${a.peso}`}>
                        {a.nome} <span className="opacity-60">· {a.periodo === "ALMOCO" ? "almoço" : "jantar"}</span>
                      </span>
                      {a.manual && <span title="Ajustado manualmente"><Hand size={11} className="shrink-0 opacity-60" /></span>}
                      <select
                        value={a.funcionarioId}
                        disabled={ocupado === a.id}
                        onChange={(ev) => onReatribuir(a, ev.target.value, true)}
                        className="text-xs font-semibold bg-white/80 border border-black/10 rounded px-1 py-0.5 max-w-[110px]"
                      >
                        {opcoes.map((id) => <option key={id} value={id}>{nomeDe(id)}</option>)}
                      </select>
                    </div>
                    {movida && !a.aviso && <p className="text-[10px] opacity-70">dia-alvo era {DOW_CURTO[a.diaAlvo]} (equipe pequena) — veio para o dia mais próximo</p>}
                    {a.aviso && <p className="text-[10px] text-amber-700">⚠ {a.aviso}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {dia.desatualizado && (
          <Badge variant="warning" className="text-[10px]">Equipe mudou — clique em &quot;Distribuir tarefas da semana&quot;</Badge>
        )}
      </CardContent>
    </Card>
  );
}

// ── Grade da semana (montar equipes) ────────────────────────────────────────
// Um clique marca/desmarca a pessoa no turno. Salva sozinho em segundo plano (sem abrir janela
// nem recarregar a tela); quando tudo estiver salvo, atualiza os cards dos dias em silêncio.

function GradeSemana({ dados, nomeDe, onSalvou }: {
  dados: Dados; nomeDe: (id: string) => string; onSalvou: () => Promise<void>;
}) {
  const [aberta, setAberta] = useState(true);
  const [overrides, setOverrides] = useState<Record<string, Equipe>>({});
  const [status, setStatus] = useState<"" | "pendente" | "salvando" | "salvo" | "erro">("");
  const [erro, setErro] = useState("");
  const pendentes = useRef(new Map<string, Equipe>());
  const versoes = useRef(new Map<string, number>());
  const salvando = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const idsLoja = useMemo(() => new Set(dados.funcionarios.map((f) => f.id)), [dados.funcionarios]);
  const doServidor = useMemo(() => {
    const m: Record<string, Equipe> = {};
    for (const d of dados.dias) { m[`${d.data}|ALMOCO`] = d.almoco; m[`${d.data}|JANTAR`] = d.jantar; }
    return m;
  }, [dados.dias]);
  const equipe = (data: string, p: Periodo): Equipe => overrides[`${data}|${p}`] ?? doServidor[`${data}|${p}`] ?? { ids: [], caixa: null };

  // linhas: equipe da loja (atendimento/caixa primeiro) + quem é de fora e já está na semana
  const linhas = useMemo(() => {
    const doAt = (f: Funcionario) => f.setores.includes("ATENDIMENTO") || f.setores.includes("CAIXA");
    const loja = [...dados.funcionarios]
      .sort((a, b) => Number(doAt(b)) - Number(doAt(a)) || a.nome.localeCompare(b.nome))
      .map((f) => ({ id: f.id, nome: f.nome, sub: f.cargo, externo: false }));
    const externos = new Set<string>();
    for (const e of Object.values(doServidor)) for (const id of e.ids) if (!idsLoja.has(id)) externos.add(id);
    return [...loja, ...[...externos].map((id) => ({ id, nome: nomeDe(id), sub: id.startsWith("D:") ? "diarista" : "outra loja", externo: true }))];
  }, [dados.funcionarios, doServidor, idsLoja, nomeDe]);

  async function salvarPendentes() {
    if (salvando.current) return;
    salvando.current = true;
    setStatus("salvando"); setErro("");
    let falhou = false;
    try {
      while (pendentes.current.size > 0) {
        const lote = [...pendentes.current.entries()];
        pendentes.current.clear();
        const resultados = await Promise.all(lote.map(async ([k, e]) => {
          const [data, periodo] = k.split("|");
          const r = await fetch("/api/escala/atendimento/equipe", {
            method: "PUT", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              data, periodo, caixaId: e.caixa,
              daLoja: e.ids.filter((id) => idsLoja.has(id)),
              outrasLojas: e.ids.filter((id) => !idsLoja.has(id) && !id.startsWith("D:")),
              diaristas: e.ids.filter((id) => id.startsWith("D:")).map((id) => dados.nomes[id]?.nome ?? id.slice(2)),
            }),
          }).catch(() => null);
          if (!r?.ok) {
            const d = await r?.json().catch(() => ({}));
            setErro(`${dowDe(data)} ${dm(data)} (${periodo === "ALMOCO" ? "almoço" : "jantar"}): ${d?.detail ?? d?.error ?? "erro ao salvar"}`);
            return false;
          }
          return true;
        }));
        if (resultados.includes(false)) { falhou = true; break; }
      }
    } finally { salvando.current = false; }
    if (desmontado.current) return; // trocou de semana: só garante que salvou
    if (falhou) { setStatus("erro"); return; }
    if (pendentes.current.size > 0) { void salvarPendentes(); return; }
    // tudo salvo: atualiza os cards e solta as alterações locais que não mudaram desde então
    const vistas = new Map(versoes.current);
    await onSalvou();
    setOverrides((o) => {
      const n = { ...o };
      for (const [k, v] of vistas) if (versoes.current.get(k) === v && !pendentes.current.has(k)) delete n[k];
      return n;
    });
    setStatus(pendentes.current.size > 0 || salvando.current ? "salvando" : "salvo");
  }

  function aplicar(data: string, p: Periodo, nova: Equipe) {
    const k = `${data}|${p}`;
    setOverrides((o) => ({ ...o, [k]: nova }));
    pendentes.current.set(k, nova);
    versoes.current.set(k, (versoes.current.get(k) ?? 0) + 1);
    setStatus("pendente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { void salvarPendentes(); }, 600);
  }

  function alternar(data: string, p: Periodo, id: string) {
    const e = equipe(data, p);
    if (e.ids.includes(id)) aplicar(data, p, { ids: e.ids.filter((x) => x !== id), caixa: e.caixa === id ? null : e.caixa });
    else aplicar(data, p, { ids: [...e.ids, id], caixa: e.caixa });
  }

  // salva o que faltar se a pessoa sair da página/semana logo após clicar
  const desmontado = useRef(false);
  const salvarRef = useRef(salvarPendentes);
  useEffect(() => { salvarRef.current = salvarPendentes; });
  useEffect(() => () => {
    desmontado.current = true;
    if (timer.current) { clearTimeout(timer.current); void salvarRef.current(); }
  }, []);

  const turnosDe = (id: string) => dados.dias.reduce((s, d) =>
    s + (d.temAlmoco && equipe(d.data, "ALMOCO").ids.includes(id) ? 1 : 0) + (equipe(d.data, "JANTAR").ids.includes(id) ? 1 : 0), 0);

  const botao = (data: string, p: Periodo, id: string) => {
    const e = equipe(data, p);
    const on = e.ids.includes(id);
    const cx = e.caixa === id;
    return (
      <button
        type="button"
        onClick={() => alternar(data, p, id)}
        title={`${p === "ALMOCO" ? "Almoço" : "Jantar"}: ${on ? (cx ? "trabalha (caixa)" : "trabalha") : "não trabalha"} — clique para ${on ? "tirar" : "colocar"}`}
        className={`w-7 h-7 rounded-md text-[11px] font-bold border transition-colors ${
          cx ? "bg-emerald-600 border-emerald-600 text-white"
            : on ? "bg-indigo-600 border-indigo-600 text-white"
            : "bg-white border-gray-200 text-gray-300 hover:border-indigo-300 hover:text-indigo-400"}`}
      >
        {p === "ALMOCO" ? "A" : "J"}
      </button>
    );
  };

  const seletorCaixa = (data: string, p: Periodo) => {
    const e = equipe(data, p);
    const falta = p === "ALMOCO" && e.ids.length > 0 && !e.caixa;
    return (
      <select
        value={e.caixa ?? ""}
        onChange={(ev) => aplicar(data, p, { ids: e.ids, caixa: ev.target.value || null })}
        disabled={e.ids.length === 0}
        title={`Caixa do ${p === "ALMOCO" ? "almoço" : "jantar"}`}
        className={`w-full text-[11px] rounded border px-0.5 py-0.5 ${falta ? "border-amber-400 bg-amber-50 text-amber-800" : "border-gray-200 bg-white text-gray-700"} disabled:opacity-40`}
      >
        <option value="">{p === "ALMOCO" ? "A: caixa?" : "J: caixa"}</option>
        {e.ids.map((id) => <option key={id} value={id}>{p === "ALMOCO" ? "A: " : "J: "}{nomeDe(id)}</option>)}
      </select>
    );
  };

  const statusTxt = { "": "", pendente: "alterações pendentes…", salvando: "salvando…", salvo: "tudo salvo", erro: "erro ao salvar" }[status];

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between flex-wrap gap-2 text-base">
          <button className="flex items-center gap-2" onClick={() => setAberta(!aberta)}>
            <Users size={16} /> Montar equipes da semana
            <ChevronRight size={14} className={`transition-transform ${aberta ? "rotate-90" : ""}`} />
          </button>
          <span className={`text-xs font-normal flex items-center gap-1 ${status === "erro" ? "text-red-600" : status === "salvo" ? "text-emerald-600" : "text-gray-400"}`}>
            {(status === "salvando" || status === "pendente") && <Loader2 size={12} className="animate-spin" />}
            {statusTxt}
          </span>
        </CardTitle>
        {aberta && (
          <p className="text-xs text-gray-500">
            Clique em <b>A</b> (almoço) ou <b>J</b> (jantar) para colocar ou tirar a pessoa do turno — desmarcado nos dois é folga.
            Escolha o caixa na última linha (<span className="text-emerald-700 font-semibold">verde</span> = caixa). Salva sozinho.
            Diaristas e gente de outra loja: botão &quot;Equipe&quot; no card do dia.
          </p>
        )}
      </CardHeader>
      {aberta && (
        <CardContent className="pt-0 overflow-x-auto">
          {erro && (
            <div className="mb-2 bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700 flex items-center justify-between gap-2">
              <span>{erro}</span>
              <Button size="sm" variant="outline" className="h-7" onClick={() => {
                // reenvia o estado local dos turnos alterados
                for (const [k, e] of Object.entries(overrides)) pendentes.current.set(k, e);
                void salvarPendentes();
              }}>Tentar de novo</Button>
            </div>
          )}
          <table className="w-full text-sm border-separate border-spacing-0">
            <thead>
              <tr>
                <th className="sticky left-0 bg-white z-10 text-left text-xs text-gray-500 font-semibold py-1.5 pr-3 min-w-[150px]">Colaborador</th>
                {dados.dias.map((d) => {
                  const a = equipe(d.data, "ALMOCO").ids.length, j = equipe(d.data, "JANTAR").ids.length;
                  const baixo = (d.temAlmoco && a > 0 && a < 2) || j < 2;
                  return (
                    <th key={d.data} className={`text-center text-xs font-semibold px-1 py-1.5 min-w-[78px] ${d.data === hojeLocal() ? "text-indigo-700" : "text-gray-600"}`}>
                      {DOW_CURTO[new Date(`${d.data}T12:00:00Z`).getUTCDay()]} <span className="font-normal text-gray-400">{dm(d.data)}</span>
                      <div className={`text-[10px] font-normal ${baixo ? "text-amber-600" : "text-gray-400"}`}>
                        {d.temAlmoco ? `A ${a} · ` : ""}J {j}
                      </div>
                    </th>
                  );
                })}
                <th className="text-right text-xs text-gray-500 font-semibold pl-2">Turnos</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className="hover:bg-gray-50/70">
                  <td className="sticky left-0 bg-white z-10 py-1 pr-3 border-t border-gray-100">
                    <p className="text-sm font-medium text-gray-800 truncate max-w-[180px]">{l.externo ? l.nome : doisNomes(l.nome)}</p>
                    <p className="text-[10px] text-gray-400 truncate max-w-[180px]">{l.sub}</p>
                  </td>
                  {dados.dias.map((d) => {
                    const folga = !equipe(d.data, "ALMOCO").ids.includes(l.id) && !equipe(d.data, "JANTAR").ids.includes(l.id);
                    const indisp = d.indisponiveis[l.id];
                    return (
                      <td key={d.data} className={`text-center px-1 py-1 border-t border-gray-100 ${folga ? "bg-gray-50" : ""}`} title={indisp ? `⚠ ${indisp}` : undefined}>
                        <div className="flex items-center justify-center gap-1">
                          {d.temAlmoco ? botao(d.data, "ALMOCO", l.id) : <span className="w-7" />}
                          {botao(d.data, "JANTAR", l.id)}
                        </div>
                        {indisp && <p className="text-[9px] text-red-600 leading-tight mt-0.5 truncate">{indisp}</p>}
                      </td>
                    );
                  })}
                  <td className="text-right pl-2 text-xs text-gray-600 border-t border-gray-100">{turnosDe(l.id)}</td>
                </tr>
              ))}
              <tr>
                <td className="sticky left-0 bg-white z-10 py-1.5 pr-3 border-t text-xs font-semibold text-emerald-700">Caixa</td>
                {dados.dias.map((d) => (
                  <td key={d.data} className="px-1 py-1.5 border-t align-top">
                    <div className="space-y-1">
                      {d.temAlmoco && seletorCaixa(d.data, "ALMOCO")}
                      {seletorCaixa(d.data, "JANTAR")}
                    </div>
                  </td>
                ))}
                <td className="border-t" />
              </tr>
            </tbody>
          </table>
          <p className="text-[11px] text-gray-400 mt-2">Depois de montar as equipes, clique em &quot;Distribuir tarefas da semana&quot;.</p>
        </CardContent>
      )}
    </Card>
  );
}

// ── Modal de equipe ─────────────────────────────────────────────────────────

function EquipeModal({ dia, periodo, funcionarios, outrasLojas, nomes, onClose, onSalvo }: {
  dia: Dia; periodo: Periodo; funcionarios: Funcionario[]; outrasLojas: OutraLoja[]; nomes: Record<string, NomeExtra>;
  onClose: () => void; onSalvo: () => void;
}) {
  const atual = periodo === "ALMOCO" ? dia.almoco : dia.jantar;
  const idsLoja = new Set(funcionarios.map((f) => f.id));
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set(atual.ids.filter((id) => idsLoja.has(id))));
  const [outras, setOutras] = useState<string[]>(atual.ids.filter((id) => !idsLoja.has(id) && !id.startsWith("D:")));
  const [diaristas, setDiaristas] = useState<string[]>(atual.ids.filter((id) => id.startsWith("D:")).map((id) => nomes[id]?.nome ?? id.slice(2)));
  const [caixa, setCaixa] = useState<string>(atual.caixa ?? "");
  const [novaOutra, setNovaOutra] = useState("");
  const [novoDiarista, setNovoDiarista] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  // a API já manda só atendimento/caixa (cozinha e sushibar ficam fora); marcados no setor primeiro
  const doAtendimento = (f: Funcionario) => f.setores.includes("ATENDIMENTO") || f.setores.includes("CAIXA");
  const lista = [...funcionarios].sort((a, b) => Number(doAtendimento(b)) - Number(doAtendimento(a)));
  const nomeOutra = (id: string) => {
    const o = outrasLojas.find((x) => x.id === id);
    return o ? `${o.nome} — ${lojaCurta(o.restaurante)}` : nomes[id]?.nome ?? "Colaborador de outra loja";
  };

  function alternar(id: string) {
    const s = new Set(selecionados);
    if (s.has(id)) { s.delete(id); if (caixa === id) setCaixa(""); } else s.add(id);
    setSelecionados(s);
  }
  function addOutra() {
    if (novaOutra && !outras.includes(novaOutra)) setOutras([...outras, novaOutra]);
    setNovaOutra("");
  }
  function addDiarista() {
    const n = novoDiarista.trim().replace(/\s+/g, " ");
    if (n && !diaristas.some((d) => idDiarista(d) === idDiarista(n))) setDiaristas([...diaristas, n]);
    setNovoDiarista("");
  }
  function removerOutra(id: string) { setOutras(outras.filter((x) => x !== id)); if (caixa === id) setCaixa(""); }
  function removerDiarista(n: string) { setDiaristas(diaristas.filter((x) => x !== n)); if (caixa === idDiarista(n)) setCaixa(""); }

  const n = selecionados.size + outras.length + diaristas.length;

  async function salvar() {
    if (periodo === "ALMOCO" && n > 0 && !caixa) { setErro("Defina quem fica no caixa do almoço."); return; }
    setSalvando(true); setErro("");
    try {
      const r = await fetch("/api/escala/atendimento/equipe", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: dia.data, periodo, caixaId: caixa || null, daLoja: [...selecionados], outrasLojas: outras, diaristas }),
      });
      if (!r.ok) { const d = await r.json(); setErro(d.detail ?? d.error ?? "Erro"); return; }
      onSalvo();
    } finally { setSalvando(false); }
  }

  const radioCaixa = (id: string) => (
    <label className="flex items-center gap-1 text-xs text-gray-700 shrink-0">
      <input type="radio" name="caixa" checked={caixa === id} onChange={() => setCaixa(id)} /> Caixa
    </label>
  );
  const nomeCaixa = caixa
    ? caixa.startsWith("D:") ? diaristas.find((d) => idDiarista(d) === caixa)
      : funcionarios.find((f) => f.id === caixa)?.nome.split(" ")[0] ?? nomeOutra(caixa).split(" ")[0]
    : null;

  return (
    <Modal open onClose={onClose} title={`${periodo === "ALMOCO" ? "Almoço" : "Jantar"} — ${dowDe(dia.data)} ${dm(dia.data)}`}>
      <div className="space-y-3">
        <p className="text-xs text-gray-500">
          Marque quem trabalha e escolha o caixa. {periodo === "ALMOCO" ? "Mínimo: 1 no caixa + 1 no atendimento." : "Mínimo: 2 pessoas. O caixa do jantar também entra no rodízio da limpeza."}
        </p>

        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Equipe da loja</p>
        <div className="max-h-64 overflow-y-auto divide-y border rounded-lg">
          {lista.map((f) => {
            const sel = selecionados.has(f.id);
            const indisp = dia.indisponiveis[f.id];
            return (
              <div key={f.id} className={`flex items-center gap-3 px-3 py-2 ${sel ? "bg-indigo-50/50" : ""}`}>
                <input type="checkbox" checked={sel} onChange={() => alternar(f.id)} className="w-4 h-4" />
                <div className="flex-1 min-w-0" onClick={() => alternar(f.id)} role="button">
                  <p className="text-sm font-medium text-gray-800 truncate">{f.nome}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {f.cargo}{f.setores.length ? ` · ${f.setores.join(", ").toLowerCase()}` : ""}
                    {indisp && <span className="text-red-600 font-medium"> · ⚠ {indisp} neste dia</span>}
                  </p>
                </div>
                {sel ? radioCaixa(f.id) : <span className="text-xs text-gray-300 shrink-0">Caixa</span>}
              </div>
            );
          })}
        </div>

        {/* Colaborador de outra loja */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Colaborador de outra loja</p>
          {outras.map((id) => (
            <div key={id} className="flex items-center gap-2 border rounded-lg px-3 py-1.5 bg-sky-50/50">
              <span className="text-sm flex-1 min-w-0 truncate">{nomeOutra(id)}</span>
              {radioCaixa(id)}
              <button className="text-xs text-red-500 hover:underline shrink-0" onClick={() => removerOutra(id)}>remover</button>
            </div>
          ))}
          <div className="flex gap-2">
            <Select value={novaOutra} onChange={(e) => setNovaOutra(e.target.value)} className="flex-1">
              <option value="">Selecione…</option>
              {outrasLojas.filter((o) => !outras.includes(o.id)).map((o) => (
                <option key={o.id} value={o.id}>{o.nome} — {lojaCurta(o.restaurante)} ({o.cargo})</option>
              ))}
            </Select>
            <Button variant="outline" size="sm" className="h-9" disabled={!novaOutra} onClick={addOutra}>Adicionar</Button>
          </div>
        </div>

        {/* Diarista */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">Diarista</p>
          {diaristas.map((d) => (
            <div key={d} className="flex items-center gap-2 border rounded-lg px-3 py-1.5 bg-amber-50/50">
              <span className="text-sm flex-1 min-w-0 truncate">{d} <span className="text-xs text-gray-400">(diarista)</span></span>
              {radioCaixa(idDiarista(d))}
              <button className="text-xs text-red-500 hover:underline shrink-0" onClick={() => removerDiarista(d)}>remover</button>
            </div>
          ))}
          <div className="flex gap-2">
            <Input
              placeholder="Nome do diarista"
              value={novoDiarista}
              maxLength={80}
              onChange={(e) => setNovoDiarista(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addDiarista(); } }}
            />
            <Button variant="outline" size="sm" className="h-9" disabled={!novoDiarista.trim()} onClick={addDiarista}>Adicionar</Button>
          </div>
          <p className="text-[11px] text-gray-400">Use sempre o mesmo nome para o mesmo diarista — assim o rodízio das tarefas reconhece a pessoa nos outros dias.</p>
        </div>

        <p className={`text-xs ${n < 2 ? "text-amber-700" : "text-gray-500"}`}>
          {n} pessoa(s){nomeCaixa ? ` · caixa: ${nomeCaixa}` : ""}{n < 2 ? " — abaixo do mínimo de 2" : ""}
        </p>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={14} className="animate-spin" />} Salvar equipe</Button>
        </div>
        <p className="text-[11px] text-gray-400">
          Cozinha e sushibar não entram na escala do atendimento. A equipe da loja é gravada na Escala Semanal; diaristas e gente de outra loja ficam só nesta escala.
          Depois de mudar a equipe, clique em &quot;Distribuir tarefas da semana&quot;.
        </p>
      </div>
    </Modal>
  );
}

// ── Pesos ───────────────────────────────────────────────────────────────────

function PesosModal({ tarefas, onClose, onSalvo }: { tarefas: Tarefa[]; onClose: () => void; onSalvo: () => void }) {
  const [pesos, setPesos] = useState<Record<string, string>>(Object.fromEntries(tarefas.map((t) => [t.codigo, String(t.peso)])));
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    setSalvando(true);
    try {
      await fetch("/api/escala/atendimento/tarefas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pesos: Object.fromEntries(Object.entries(pesos).map(([k, v]) => [k, Number(v.replace(",", "."))])) }) });
      onSalvo();
    } finally { setSalvando(false); }
  }
  return (
    <Modal open onClose={onClose} title="Peso das tarefas">
      <div className="space-y-3">
        <p className="text-xs text-gray-500">Quanto maior o peso, mais a tarefa &quot;conta&quot; no equilíbrio entre os colaboradores. Vale para as próximas distribuições.</p>
        {tarefas.map((t) => (
          <div key={t.codigo} className="flex items-center gap-3">
            <span className="text-sm flex-1">{t.nome} <span className="text-xs text-gray-400">({t.momento === "FECHAMENTO" ? "fim do jantar" : "início do turno"})</span></span>
            <Input className="w-20" type="number" min={0.5} max={10} step={0.5} value={pesos[t.codigo]} onChange={(e) => setPesos({ ...pesos, [t.codigo]: e.target.value })} />
          </div>
        ))}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={14} className="animate-spin" />} Salvar</Button>
        </div>
      </div>
    </Modal>
  );
}

// ── Resumo ──────────────────────────────────────────────────────────────────

function ResumoCard({ dados, modo, setModo }: { dados: Dados; modo: "semana" | "mes"; setModo: (m: "semana" | "mes") => void }) {
  const cols = dados.tarefas.map((t) => t.codigo).concat(dados.resumo.some((r) => r.porTarefa.APOIO) ? ["APOIO"] : []);
  const nomeTarefa = (c: string) => c === "APOIO" ? "Apoio" : dados.tarefas.find((t) => t.codigo === c)?.nome.replace(" e banheiros dos clientes", " + banh.").replace("Corredor e banheiro dos colaboradores", "Corredor") ?? c;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between flex-wrap gap-2 text-base">
          <span className="flex items-center gap-2"><Scale size={16} /> Resumo por colaborador</span>
          <div className="flex rounded-lg border overflow-hidden text-xs font-normal">
            {(["semana", "mes"] as const).map((m) => (
              <button key={m} onClick={() => setModo(m)} className={`px-3 py-1 ${modo === m ? "bg-indigo-600 text-white" : "text-gray-600 hover:bg-gray-50"}`}>
                {m === "semana" ? "Semana" : "Mês"}
              </button>
            ))}
          </div>
        </CardTitle>
        <p className="text-xs text-gray-400">{dm(dados.resumoInicio)} a {dm(dados.resumoFim)} · tarefas realizadas (partes divididas contam como 1) e peso acumulado</p>
      </CardHeader>
      <CardContent className="pt-0 overflow-x-auto">
        {dados.resumo.length === 0 ? (
          <p className="text-sm text-gray-400 italic py-4 text-center">Nenhuma tarefa atribuída no período</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b">
                <th className="text-left py-2 pr-2">Colaborador</th>
                <th className="text-right px-2">Dias</th>
                {cols.map((c) => <th key={c} className="text-right px-2 whitespace-nowrap">{nomeTarefa(c)}</th>)}
                <th className="text-right px-2">Peso total</th>
                <th className="text-right pl-2">Média/dia</th>
              </tr>
            </thead>
            <tbody>
              {dados.resumo.map((r) => (
                <tr key={r.funcionarioId} className="border-b border-gray-50">
                  <td className="py-1.5 pr-2 font-medium text-gray-800">{r.nome}</td>
                  <td className="text-right px-2 text-gray-600">{r.dias}</td>
                  {cols.map((c) => <td key={c} className="text-right px-2 text-gray-600">{r.porTarefa[c] ?? "—"}</td>)}
                  <td className="text-right px-2 font-semibold">{r.pesoTotal}</td>
                  <td className="text-right pl-2 text-gray-600">{r.mediaPorDia}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {dados.resumoAdicionais.length > 0 && (
          <div className="mt-5">
            <p className="text-xs font-semibold text-cyan-700 uppercase tracking-wide mb-1">Tarefas adicionais (equilíbrio à parte)</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-gray-500 border-b">
                  <th className="text-left py-2 pr-2">Colaborador</th>
                  <th className="text-left px-2">Tarefas</th>
                  <th className="text-right px-2">Qtd.</th>
                  <th className="text-right pl-2">Peso total</th>
                </tr>
              </thead>
              <tbody>
                {dados.resumoAdicionais.map((r) => (
                  <tr key={r.funcionarioId} className="border-b border-gray-50">
                    <td className="py-1.5 pr-2 font-medium text-gray-800">{r.nome}</td>
                    <td className="px-2 text-xs text-gray-600">{Object.entries(r.porTarefa).map(([n, q]) => `${n}${q > 1 ? ` ×${q}` : ""}`).join(", ")}</td>
                    <td className="text-right px-2 text-gray-600">{r.quantidade}</td>
                    <td className="text-right pl-2 font-semibold">{r.pesoTotal}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ── Tarefas adicionais ──────────────────────────────────────────────────────

const TAREFA_VAZIA = { nome: "", peso: "1", dias: [] as number[], periodo: "QUALQUER" as PeriodoTarefa, caixaPode: true, permiteDupla: true, ativo: true };

function AdicionaisModal({ tarefas, semanaInicio, onClose, onMudou }: {
  tarefas: TarefaAdicional[]; semanaInicio: string; onClose: () => void; onMudou: () => Promise<void>;
}) {
  const [editando, setEditando] = useState<string | "nova" | null>(tarefas.length === 0 ? "nova" : null);
  const [form, setForm] = useState(TAREFA_VAZIA);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  function abrir(t: TarefaAdicional | null) {
    setErro("");
    setEditando(t ? t.id : "nova");
    setForm(t ? { nome: t.nome, peso: String(t.peso), dias: t.dias, periodo: t.periodo, caixaPode: t.caixaPode, permiteDupla: t.permiteDupla, ativo: t.ativo } : TAREFA_VAZIA);
  }
  function alternarDia(d: number) {
    setForm({ ...form, dias: form.dias.includes(d) ? form.dias.filter((x) => x !== d) : [...form.dias, d] });
  }

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const r = await fetch("/api/escala/atendimento/adicionais", {
        method: editando === "nova" ? "POST" : "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...(editando !== "nova" ? { id: editando } : { semanaInicio }) }),
      });
      const d = await r.json();
      if (!r.ok) { setErro(d.error ?? "Erro ao salvar"); return; }
      setEditando(null);
      await onMudou();
    } finally { setSalvando(false); }
  }

  async function excluir(t: TarefaAdicional) {
    if (!window.confirm(`Excluir "${t.nome}" desta semana?`)) return;
    setSalvando(true);
    try {
      await fetch(`/api/escala/atendimento/adicionais?id=${encodeURIComponent(t.id)}`, { method: "DELETE" });
      await onMudou();
    } finally { setSalvando(false); }
  }

  const descricao = (t: TarefaAdicional) => [
    ORDEM_SEMANA.filter((d) => t.dias.includes(d)).map((d) => DOW_CURTO[d]).join(", "),
    t.periodo === "QUALQUER" ? "almoço ou jantar" : t.periodo === "ALMOCO" ? "almoço" : "jantar",
    t.permiteDupla ? "equipe de 2+" : "equipe de 3+",
    t.caixaPode ? "caixa pode" : "caixa não faz",
    `peso ${t.peso}`,
  ].join(" · ");

  return (
    <Modal open onClose={onClose} title="Tarefas adicionais">
      <div className="space-y-3">
        <p className="text-xs text-gray-500">
          Tarefas além da limpeza (ex.: porcionar maracujá). Têm rodízio e equilíbrio próprios — não mexem na escala de limpeza.
          O sistema coloca cada tarefa no dia mais próximo do dia-alvo em que a equipe tem o tamanho necessário e escolhe quem
          tem menos tarefas adicionais, evitando repetir quem fez da última vez.
        </p>
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2.5 py-1.5">
          Estas tarefas valem só para a semana de {semanaInicio.slice(8, 10)}/{semanaInicio.slice(5, 7)}. Na próxima semana, cadastre de novo as que precisarem ser feitas.
        </p>

        {editando === null ? (
          <>
            <div className="divide-y border rounded-lg">
              {tarefas.length === 0 && <p className="text-sm text-gray-400 italic p-3">Nenhuma tarefa adicional cadastrada nesta semana</p>}
              {tarefas.map((t) => (
                <div key={t.id} className={`flex items-center gap-2 px-3 py-2 ${t.ativo ? "" : "opacity-50"}`}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">{t.nome}{!t.ativo && <span className="text-xs text-gray-400"> (pausada)</span>}</p>
                    <p className="text-[11px] text-gray-500">{descricao(t)}</p>
                  </div>
                  <button className="p-1 text-gray-400 hover:text-gray-700" title="Editar" onClick={() => abrir(t)}><Pencil size={14} /></button>
                  <button className="p-1 text-gray-400 hover:text-red-600" title="Excluir" disabled={salvando} onClick={() => excluir(t)}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            <div className="flex justify-between gap-2 pt-2 border-t">
              <Button variant="outline" size="sm" onClick={() => abrir(null)}><Plus size={14} /> Nova tarefa</Button>
              <Button onClick={onClose}>Fechar</Button>
            </div>
            <p className="text-[11px] text-gray-400">Depois de criar ou mudar uma tarefa, clique em &quot;Distribuir tarefas da semana&quot;.</p>
          </>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-gray-600">Nome da tarefa</label>
              <Input value={form.nome} maxLength={80} placeholder="Ex.: Porcionar maracujá" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold text-gray-600">Dia-alvo (fazer o mais próximo possível de)</label>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {ORDEM_SEMANA.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => alternarDia(d)}
                    className={`text-xs px-2.5 py-1 rounded-full border ${form.dias.includes(d) ? "bg-indigo-600 text-white border-indigo-600" : "bg-white text-gray-600 border-gray-300 hover:bg-gray-50"}`}
                  >
                    {DOW_CURTO[d]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-400 mt-1">Cada dia marcado = a tarefa é feita uma vez na semana perto daquele dia.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600">Período</label>
                <Select value={form.periodo} onChange={(e) => setForm({ ...form, periodo: e.target.value as PeriodoTarefa })}>
                  <option value="QUALQUER">Almoço ou jantar</option>
                  <option value="ALMOCO">Almoço</option>
                  <option value="JANTAR">Jantar</option>
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Peso</label>
                <Input type="number" min={0.5} max={10} step={0.5} value={form.peso} onChange={(e) => setForm({ ...form, peso: e.target.value })} />
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.caixaPode} onChange={(e) => setForm({ ...form, caixaPode: e.target.checked })} />
              <span>O caixa pode fazer esta tarefa</span>
            </label>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.permiteDupla} onChange={(e) => setForm({ ...form, permiteDupla: e.target.checked })} />
              <span>Pode ser feita com equipe de 2 pessoas <span className="block text-[11px] text-gray-400">Desmarcado: o sistema procura o dia mais próximo com 3 ou mais pessoas no período.</span></span>
            </label>
            {editando !== "nova" && (
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
                <span>Ativa <span className="text-[11px] text-gray-400">(desmarque para pausar sem perder o histórico)</span></span>
              </label>
            )}
            {erro && <p className="text-sm text-red-600">{erro}</p>}
            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button variant="outline" onClick={() => setEditando(null)}>Voltar</Button>
              <Button onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={14} className="animate-spin" />} Salvar</Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ── Imagem para WhatsApp ────────────────────────────────────────────────────

function ImagemModal({ semanaInicio, semanaFim, onClose }: { semanaInicio: string; semanaFim: string; onClose: () => void }) {
  // `v` força uma imagem nova a cada abertura (a escala pode ter mudado)
  const [v] = useState(() => Date.now());
  const url = `/api/escala/atendimento/imagem?semanaInicio=${semanaInicio}&v=${v}`;
  const arquivo = `escala-atendimento-${semanaInicio.slice(8, 10)}-${semanaInicio.slice(5, 7)}_a_${semanaFim.slice(8, 10)}-${semanaFim.slice(5, 7)}.png`;
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  // o modal só abre no navegador (depois de um clique), então dá para olhar o navigator aqui
  const [podeCompartilhar] = useState(() =>
    typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File([], "x.png", { type: "image/png" })] }));

  async function compartilhar() {
    setErro("");
    try {
      const blob = await (await fetch(url)).blob();
      await navigator.share({ files: [new File([blob], arquivo, { type: "image/png" })], title: "Escala do atendimento" });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setErro("Não foi possível compartilhar — use Baixar e envie pelo WhatsApp.");
    }
  }

  return (
    <Modal open onClose={onClose} title={`Escala ${dm(semanaInicio)} a ${dm(semanaFim)}`}>
      <div className="space-y-3">
        <div className="border rounded-lg bg-gray-50 max-h-[60vh] overflow-y-auto flex justify-center">
          {carregando && <div className="py-16"><Loader2 size={22} className="animate-spin text-gray-400" /></div>}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt="Escala do atendimento"
            className={`w-full ${carregando ? "hidden" : ""}`}
            onLoad={() => setCarregando(false)}
            onError={() => { setCarregando(false); setErro("Erro ao gerar a imagem"); }}
          />
        </div>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <Button variant="outline" onClick={onClose}>Fechar</Button>
          <a href={url} download={arquivo}>
            <Button variant="outline"><Download size={14} /> Baixar</Button>
          </a>
          {podeCompartilhar && <Button onClick={compartilhar}><Share2 size={14} /> Compartilhar</Button>}
        </div>
        <p className="text-[11px] text-gray-400">No celular, &quot;Compartilhar&quot; abre direto o WhatsApp. No computador, baixe e arraste a imagem para a conversa.</p>
      </div>
    </Modal>
  );
}
