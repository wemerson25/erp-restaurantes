"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, CheckCircle2, Loader2, Plus, Pencil, Search, Settings2, Trash2, History, TrendingUp, TrendingDown,
  Wine, UtensilsCrossed, PackagePlus, Calculator, X, Archive, RotateCcw, Layers,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import {
  calcularFicha, tipoDe, UNIDADES_ITEM, DIAS_PRECO_ANTIGO,
  type CmvCalculado, type InsumoCusto, type StatusCmv, type TipoCmv, type UnidadeBase, type UnidadeItem,
} from "@/lib/cmv";

// ── Tipos ───────────────────────────────────────────────────────────────────

interface Insumo extends InsumoCusto {
  categoria: string; ativo: boolean; custoAnterior: number | null; fornecedor: string | null; lancamentos: number; usadoEm: number;
}
interface Ficha {
  id: string; nome: string; tipo: string; ehBase: boolean; categoria: string; restauranteId: string | null; precoVenda: number; porcoes: number;
  margemSeguranca: number; rendimento: number | null; modoPreparo: string; ativo: boolean; custoNaRevisao: number | null; precoAtualizadoEm: string | null;
  insumoProduzidoId: string | null;
  itens: { insumoId: string; quantidade: number; unidade: UnidadeItem; fatorCorrecao: number | null }[];
  calculo: CmvCalculado;
}
interface Restaurante { id: string; nome: string; ativo?: boolean }
type Aba = "painel" | "fichas" | "insumos";

// ── Helpers ─────────────────────────────────────────────────────────────────

const brl = (v: number | null | undefined) => v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number | null | undefined) => v == null ? "—" : `${v.toFixed(1).replace(".", ",")}%`;
const dm = (d: string | null) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "—";
const num = (s: string) => Number(String(s).replace(",", "."));
const dec = (v: number | null | undefined) => v == null ? "" : String(v).replace(".", ",");
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const diasDesde = (d: string) => Math.round((new Date(`${hoje()}T12:00:00Z`).getTime() - new Date(`${d}T12:00:00Z`).getTime()) / 86_400_000);
const fmtQtd = (q: number) => q.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

const STATUS: Record<StatusCmv, { label: string; cls: string; ordem: number }> = {
  CRITICO: { label: "Crítico", cls: "bg-red-600 text-white", ordem: 0 },
  ATENCAO: { label: "Acima da meta", cls: "bg-amber-100 text-amber-800", ordem: 1 },
  INCOMPLETA: { label: "Incompleta", cls: "bg-gray-200 text-gray-700", ordem: 2 },
  SEM_PRECO: { label: "Sem preço de venda", cls: "bg-gray-200 text-gray-700", ordem: 3 },
  OK: { label: "OK", cls: "bg-emerald-100 text-emerald-800", ordem: 4 },
  BASE: { label: "Base", cls: "bg-sky-100 text-sky-800", ordem: 5 },
};

const input = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white";
const btnPri = "inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50";
const btnSec = "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-sm font-medium hover:bg-gray-50 disabled:opacity-50";

function StatusBadge({ s }: { s: StatusCmv }) {
  return <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${STATUS[s].cls}`}>
    {s === "CRITICO" && <AlertTriangle size={11} />}{STATUS[s].label}
  </span>;
}

function IconeFicha({ f, tipos }: { f: Pick<Ficha, "ehBase" | "tipo">; tipos: TipoCmv[] }) {
  if (f.ehBase) return <Layers size={13} className="text-sky-600 shrink-0" />;
  return tipoDe(tipos, f.tipo).bebida ? <Wine size={13} className="text-purple-500 shrink-0" /> : <UtensilsCrossed size={13} className="text-orange-500 shrink-0" />;
}

/** Barra do CMV com marcas da meta e do limite crítico. */
function BarraCmv({ c }: { c: CmvCalculado }) {
  if (c.cmv == null) return <span className="text-xs text-gray-400">—</span>;
  const escala = Math.max(c.critico * 1.4, c.cmv * 1.05);
  const cor = c.status === "CRITICO" ? "bg-red-500" : c.status === "ATENCAO" ? "bg-amber-400" : "bg-emerald-500";
  return (
    <div className="min-w-[110px]">
      <span className={`text-xs font-bold ${c.status === "CRITICO" ? "text-red-600" : c.status === "ATENCAO" ? "text-amber-700" : "text-emerald-700"}`}>{pct(c.cmv)}</span>
      <div className="relative h-1.5 bg-gray-100 rounded-full mt-1">
        <div className={`absolute inset-y-0 left-0 rounded-full ${cor}`} style={{ width: `${Math.min(100, (c.cmv / escala) * 100)}%` }} />
        <div className="absolute -top-0.5 h-2.5 w-px bg-gray-500" style={{ left: `${(c.meta / escala) * 100}%` }} title={`Meta ${c.meta}%`} />
        <div className="absolute -top-0.5 h-2.5 w-px bg-red-600" style={{ left: `${(c.critico / escala) * 100}%` }} title={`Crítico ${c.critico}%`} />
      </div>
    </div>
  );
}

function Kpi({ titulo, valor, sub, cor = "text-gray-900" }: { titulo: string; valor: string; sub?: string; cor?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 px-4 py-3">
      <p className="text-xs text-gray-500">{titulo}</p>
      <p className={`text-2xl font-bold ${cor}`}>{valor}</p>
      {sub && <p className="text-[11px] text-gray-400">{sub}</p>}
    </div>
  );
}

// ── Página ──────────────────────────────────────────────────────────────────

type Dados = { fichas: Ficha[]; insumos: Insumo[]; tipos: TipoCmv[] };

async function buscarTudo(): Promise<Dados | { erro: string }> {
  try {
    const r = await fetch("/api/producao/cmv");
    const d = await r.json();
    if (!r.ok || !Array.isArray(d.fichas)) return { erro: d.error ?? "Erro ao carregar" };
    return d;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Erro ao carregar" };
  }
}

export default function CmvPage() {
  const [aba, setAba] = useState<Aba>("painel");
  const [dados, setDados] = useState<Dados | null>(null);
  const [restaurantes, setRestaurantes] = useState<Restaurante[]>([]);
  const [restauranteId, setRestauranteId] = useState("");
  const [erro, setErro] = useState("");

  const [fichaAberta, setFichaAberta] = useState<Ficha | "nova" | "nova-base" | null>(null);
  const [insumoAberto, setInsumoAberto] = useState<Insumo | "novo" | null>(null);
  const [lancando, setLancando] = useState<Insumo | null>(null);
  const [historico, setHistorico] = useState<Insumo | null>(null);
  const [tiposAbertos, setTiposAbertos] = useState(false);

  const aplicar = useCallback((d: Dados | { erro: string }) => {
    if ("erro" in d) setErro(d.erro);
    else { setDados(d); setErro(""); }
  }, []);
  const carregar = useCallback(async () => { aplicar(await buscarTudo()); }, [aplicar]);

  useEffect(() => {
    let vivo = true;
    buscarTudo().then((d) => { if (vivo) aplicar(d); });
    fetch("/api/restaurantes").then((r) => r.json()).then((l) => {
      if (vivo && Array.isArray(l)) setRestaurantes(l.filter((r: Restaurante) => r.ativo !== false));
    }).catch(() => {});
    return () => { vivo = false; };
  }, [aplicar]);

  const fichas = useMemo(
    () => (dados?.fichas ?? []).filter((f) => !restauranteId || !f.restauranteId || f.restauranteId === restauranteId),
    [dados, restauranteId],
  );
  const ativas = fichas.filter((f) => f.ativo);
  const produtos = ativas.filter((f) => !f.ehBase);
  const nomeRest = (id: string | null) => id ? restaurantes.find((r) => r.id === id)?.nome ?? "" : "Todas as unidades";
  const abrirBaseDoInsumo = (i: Insumo) => {
    const f = dados?.fichas.find((x) => x.id === i.fichaBaseId);
    if (f) setFichaAberta(f);
  };

  async function aplicarPreco(f: Ficha, preco: number) {
    if (!window.confirm(`Atualizar o preço de venda de "${f.nome}" de ${brl(f.precoVenda)} para ${brl(preco)}?`)) return;
    const r = await fetch(`/api/producao/cmv/fichas/${f.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ precoVenda: preco }) });
    if (!r.ok) { setErro((await r.json()).error ?? "Erro ao atualizar"); return; }
    await carregar();
  }

  const criticas = produtos.filter((f) => f.calculo.status === "CRITICO").length;

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4 pl-16 lg:pl-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Calculator size={20} className="text-emerald-600" /> CMV & Fichas Técnicas</h1>
            <p className="text-gray-500 text-sm">Custo dos pratos e bebidas calculado pelas fichas técnicas e pelo último preço de cada insumo</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <select className={`${input} w-auto`} value={restauranteId} onChange={(e) => setRestauranteId(e.target.value)}>
              <option value="">Todas as unidades</option>
              {restaurantes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
            <button className={btnSec} onClick={() => setTiposAbertos(true)} disabled={!dados}><Settings2 size={15} /> Metas de CMV</button>
          </div>
        </div>
        <div className="flex gap-1 mt-4 -mb-4 overflow-x-auto">
          {([["painel", "Painel"], ["fichas", `Fichas técnicas (${ativas.length})`], ["insumos", `Insumos (${dados?.insumos.filter((i) => i.ativo).length ?? 0})`]] as [Aba, string][]).map(([k, l]) => (
            <button key={k} onClick={() => setAba(k)}
              className={`px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap ${aba === k ? "border-emerald-600 text-emerald-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}>
              {l}{k === "painel" && criticas > 0 && <span className="ml-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-[11px]">{criticas}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-4">
        {erro && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3 flex justify-between gap-2"><span>{erro}</span><button onClick={() => setErro("")}><X size={15} /></button></div>}
        {!dados ? (
          !erro && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-emerald-600" /></div>
        ) : aba === "painel" ? (
          <Painel fichas={produtos} bases={ativas.filter((f) => f.ehBase)} insumos={dados.insumos} tipos={dados.tipos} onAbrir={setFichaAberta} onAplicar={aplicarPreco} onIr={setAba} />
        ) : aba === "fichas" ? (
          <ListaFichas fichas={fichas} tipos={dados.tipos} nomeRest={nomeRest} onAbrir={setFichaAberta} onAplicar={aplicarPreco} />
        ) : (
          <ListaInsumos insumos={dados.insumos} onNovo={() => setInsumoAberto("novo")} onEditar={setInsumoAberto} onLancar={setLancando}
            onHistorico={setHistorico} onBase={abrirBaseDoInsumo} onMudou={carregar} />
        )}
      </div>

      {fichaAberta && dados && (
        <FichaModal
          ficha={typeof fichaAberta === "string" ? null : fichaAberta}
          novaBase={fichaAberta === "nova-base"}
          insumos={dados.insumos} tipos={dados.tipos} restaurantes={restaurantes} restauranteFiltro={restauranteId}
          onClose={() => setFichaAberta(null)}
          onSalvo={async () => { setFichaAberta(null); await carregar(); }}
          onNovoInsumo={() => setInsumoAberto("novo")}
        />
      )}
      {insumoAberto && dados && (
        <InsumoModal insumo={insumoAberto === "novo" ? null : insumoAberto} categorias={[...new Set(dados.insumos.map((i) => i.categoria))]}
          onClose={() => setInsumoAberto(null)} onSalvo={async () => { setInsumoAberto(null); await carregar(); }} />
      )}
      {lancando && <LancamentoModal insumo={lancando} onClose={() => setLancando(null)} onSalvo={carregar} />}
      {historico && <HistoricoModal insumo={historico} onClose={() => setHistorico(null)} onMudou={carregar} />}
      {tiposAbertos && dados && (
        <TiposModal tipos={dados.tipos} onClose={() => setTiposAbertos(false)} onSalvo={async () => { setTiposAbertos(false); await carregar(); }} />
      )}
    </main>
  );
}

// ── Painel ──────────────────────────────────────────────────────────────────

function Painel({ fichas, bases, insumos, tipos, onAbrir, onAplicar, onIr }: {
  fichas: Ficha[]; bases: Ficha[]; insumos: Insumo[]; tipos: TipoCmv[];
  onAbrir: (f: Ficha | "nova") => void; onAplicar: (f: Ficha, p: number) => void; onIr: (a: Aba) => void;
}) {
  const conta = (s: StatusCmv) => fichas.filter((f) => f.calculo.status === s).length;
  const problemas = fichas
    .filter((f) => f.calculo.status !== "OK" || f.calculo.alertas.some((a) => a.nivel !== "info"))
    .sort((a, b) => STATUS[a.calculo.status].ordem - STATUS[b.calculo.status].ordem || (b.calculo.cmv ?? 0) - (a.calculo.cmv ?? 0));
  const usados = new Set([...fichas, ...bases].flatMap((f) => f.itens.map((i) => i.insumoId)));
  const precosAntigos = insumos.filter((i) => i.ativo && !i.fichaBaseId && usados.has(i.id) && (!i.dataPreco || diasDesde(i.dataPreco) > DIAS_PRECO_ANTIGO));
  const basesIncompletas = bases.filter((b) => b.calculo.alertas.length > 0);

  if (fichas.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center space-y-3">
        <Calculator size={32} className="mx-auto text-emerald-600" />
        <p className="font-semibold text-gray-800">Comece pelo cadastro</p>
        <ol className="text-sm text-gray-600 space-y-1 max-w-md mx-auto text-left list-decimal pl-5">
          <li>Cadastre os <b>insumos</b> e lance o preço da última compra de cada um.</li>
          <li>Monte as <b>bases</b> (molhos, massas…) e a <b>ficha técnica</b> de cada prato ou bebida.</li>
          <li>O sistema calcula o CMV e avisa quando o preço precisa ser atualizado.</li>
        </ol>
        <div className="flex justify-center gap-2 pt-2">
          <button className={btnSec} onClick={() => onIr("insumos")}><PackagePlus size={15} /> Ir para insumos</button>
          <button className={btnPri} onClick={() => onAbrir("nova")}><Plus size={15} /> Nova ficha técnica</button>
        </div>
      </div>
    );
  }

  const medias = tipos.map((t) => {
    const l = fichas.filter((f) => f.tipo === t.codigo && f.calculo.cmv != null && f.calculo.status !== "INCOMPLETA");
    return { t, n: l.length, media: l.length ? l.reduce((s, f) => s + (f.calculo.cmv ?? 0), 0) / l.length : null };
  }).filter((m) => m.n > 0);
  const corMedia = (m: number | null, t: TipoCmv) => m == null ? "text-gray-400" : m > t.critico ? "text-red-600" : m > t.meta ? "text-amber-600" : "text-emerald-700";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Kpi titulo="Críticos" valor={String(conta("CRITICO"))} sub="CMV acima do limite" cor={conta("CRITICO") ? "text-red-600" : "text-gray-900"} />
        <Kpi titulo="Acima da meta" valor={String(conta("ATENCAO"))} sub="precisam de reajuste" cor={conta("ATENCAO") ? "text-amber-600" : "text-gray-900"} />
        <Kpi titulo="Incompletas" valor={String(conta("INCOMPLETA") + conta("SEM_PRECO"))} sub="sem preço de insumo ou de venda" />
        <Kpi titulo="Fichas ativas" valor={String(fichas.length)} sub={`+ ${bases.length} bases`} />
      </div>
      {medias.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {medias.map(({ t, n, media }) => (
            <Kpi key={t.codigo} titulo={`CMV médio — ${t.nome}`} valor={pct(media)} sub={`${n} itens · meta ${t.meta}% · crítico ${t.critico}%`} cor={corMedia(media, t)} />
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <p className="font-semibold text-gray-800">O que precisa de atenção</p>
          <span className="text-xs text-gray-400">{problemas.length} ficha(s)</span>
        </div>
        {problemas.length === 0 ? (
          <p className="p-6 text-sm text-emerald-700 flex items-center gap-2 justify-center"><CheckCircle2 size={16} /> Todas as fichas estão dentro da meta de CMV</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {problemas.map((f) => (
              <div key={f.id} className={`px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 ${f.calculo.status === "CRITICO" ? "bg-red-50/60" : ""}`}>
                <button className="flex-1 min-w-0 text-left" onClick={() => onAbrir(f)}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <IconeFicha f={f} tipos={tipos} />
                    <span className="font-semibold text-gray-900">{f.nome}</span>
                    <StatusBadge s={f.calculo.status} />
                    <span className="text-[11px] text-gray-400">{f.categoria}</span>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {f.calculo.alertas.filter((a) => a.nivel !== "info").map((a) => (
                      <li key={a.texto} className={`text-xs ${a.nivel === "critico" ? "text-red-700 font-medium" : "text-amber-800"}`}>• {a.texto}</li>
                    ))}
                  </ul>
                </button>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right text-xs text-gray-500">
                    <p>custo {brl(f.calculo.custoPorcao)}</p>
                    <p>venda {brl(f.precoVenda)}</p>
                  </div>
                  <BarraCmv c={f.calculo} />
                  {f.calculo.precoSugerido != null && (
                    <button className={`${btnPri} ${f.calculo.status === "CRITICO" ? "!bg-red-600 hover:!bg-red-700" : ""}`} onClick={() => onAplicar(f, f.calculo.precoSugerido!)}>
                      Aplicar {brl(f.calculo.precoSugerido)}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {basesIncompletas.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 text-sm text-sky-900">
          <p className="font-semibold flex items-center gap-1.5"><Layers size={15} /> Bases com pendência</p>
          <p className="text-xs mt-1">O custo destas bases está incompleto — e isso afeta as fichas que as usam:</p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
            {basesIncompletas.map((b) => (
              <button key={b.id} className="text-xs underline" onClick={() => onAbrir(b)} title={b.calculo.alertas.map((a) => a.texto).join("\n")}>{b.nome}</button>
            ))}
          </div>
        </div>
      )}

      {precosAntigos.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold flex items-center gap-1.5"><History size={15} /> Preços de insumos desatualizados</p>
          <p className="text-xs mt-1">Sem lançamento há mais de {DIAS_PRECO_ANTIGO} dias (ou nunca lançados) e usados em fichas — o CMV pode estar abaixo do real:</p>
          <p className="text-xs mt-1">{precosAntigos.slice(0, 60).map((i) => `${i.nome}${i.dataPreco ? ` (${diasDesde(i.dataPreco)} dias)` : " (sem preço)"}`).join(" · ")}{precosAntigos.length > 60 ? ` · e mais ${precosAntigos.length - 60}` : ""}</p>
          <button className="text-xs font-semibold text-amber-800 underline mt-1" onClick={() => onIr("insumos")}>Lançar preços</button>
        </div>
      )}
    </div>
  );
}

// ── Lista de fichas ─────────────────────────────────────────────────────────

function ListaFichas({ fichas, tipos, nomeRest, onAbrir, onAplicar }: {
  fichas: Ficha[]; tipos: TipoCmv[]; nomeRest: (id: string | null) => string;
  onAbrir: (f: Ficha | "nova" | "nova-base") => void; onAplicar: (f: Ficha, p: number) => void;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState(""); // "" = produtos · "_BASES" · código do tipo
  const [categoria, setCategoria] = useState("");
  const [inativas, setInativas] = useState(false);
  const verBases = filtro === "_BASES";
  const doFiltro = fichas.filter((f) => (inativas ? !f.ativo : f.ativo) && (verBases ? f.ehBase : !f.ehBase && (!filtro || f.tipo === filtro)));
  const categorias = [...new Set(doFiltro.map((f) => f.categoria))].sort();
  const b = busca.toLowerCase();
  const lista = doFiltro
    .filter((f) => (!categoria || f.categoria === categoria) && f.nome.toLowerCase().includes(b))
    .sort((a, c) => a.categoria.localeCompare(c.categoria) || a.nome.localeCompare(c.nome));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${input} pl-9`} placeholder="Buscar ficha…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select className={`${input} w-auto`} value={filtro} onChange={(e) => { setFiltro(e.target.value); setCategoria(""); }}>
          <option value="">Todos os produtos</option>
          {tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
          <option value="_BASES">Bases (sub-receitas)</option>
        </select>
        <select className={`${input} w-auto max-w-[200px]`} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-600"><input type="checkbox" checked={inativas} onChange={(e) => setInativas(e.target.checked)} /> Arquivadas</label>
        <button className={btnSec} onClick={() => onAbrir("nova-base")}><Layers size={15} /> Nova base</button>
        <button className={btnPri} onClick={() => onAbrir("nova")}><Plus size={15} /> Nova ficha</button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-gray-500 border-b bg-gray-50">
              <th className="text-left px-4 py-2.5">{verBases ? "Base" : "Ficha"}</th>
              {verBases ? <>
                <th className="text-right px-3">Custo da receita</th>
                <th className="text-right px-3">Rende</th>
                <th className="text-right px-3">Custo por unidade</th>
                <th className="text-right px-4">Usada em</th>
              </> : <>
                <th className="text-right px-3">Custo/porção</th>
                <th className="text-right px-3">Preço venda</th>
                <th className="text-left px-3">CMV</th>
                <th className="text-left px-3">Status</th>
                <th className="text-right px-4">Preço sugerido</th>
              </>}
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={6} className="text-center text-gray-400 py-10 text-sm">Nada encontrado</td></tr>}
            {lista.map((f) => {
              const usadaEm = verBases ? fichas.filter((x) => x.ativo && x.itens.some((i) => i.insumoId === f.insumoProduzidoId)).length : 0;
              return (
                <tr key={f.id} className={`border-b border-gray-50 hover:bg-gray-50 cursor-pointer ${f.calculo.status === "CRITICO" ? "bg-red-50/50" : ""}`} onClick={() => onAbrir(f)}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-gray-900 flex items-center gap-1.5"><IconeFicha f={f} tipos={tipos} />{f.nome}</p>
                    <p className="text-[11px] text-gray-400">
                      {f.categoria}{!f.ehBase && ` · ${tipoDe(tipos, f.tipo).nome}`} · {nomeRest(f.restauranteId)}{!f.ehBase && f.porcoes !== 1 ? ` · rende ${fmtQtd(f.porcoes)} porções` : ""}
                    </p>
                    {f.ehBase && f.calculo.alertas.length > 0 && <p className="text-[11px] text-amber-700">⚠ {f.calculo.alertas[0].texto}</p>}
                  </td>
                  {verBases ? <>
                    <td className="text-right px-3">{brl(f.calculo.custoTotal)}</td>
                    <td className="text-right px-3">{f.rendimento ? fmtQtd(f.rendimento) : "—"}</td>
                    <td className="text-right px-3 font-semibold">{brl(f.calculo.custoPorUnidade)}</td>
                    <td className="text-right px-4 text-gray-500">{usadaEm} ficha(s)</td>
                  </> : <>
                    <td className="text-right px-3">{brl(f.calculo.custoPorcao)}</td>
                    <td className="text-right px-3">{f.precoVenda ? brl(f.precoVenda) : "—"}</td>
                    <td className="px-3"><BarraCmv c={f.calculo} /></td>
                    <td className="px-3"><StatusBadge s={f.calculo.status} /></td>
                    <td className="text-right px-4" onClick={(e) => e.stopPropagation()}>
                      {f.calculo.precoSugerido != null
                        ? <button className="text-emerald-700 font-semibold hover:underline" title="Aplicar como novo preço de venda" onClick={() => onAplicar(f, f.calculo.precoSugerido!)}>{brl(f.calculo.precoSugerido)}</button>
                        : <span className="text-gray-300">—</span>}
                    </td>
                  </>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Lista de insumos ────────────────────────────────────────────────────────

function ListaInsumos({ insumos, onNovo, onEditar, onLancar, onHistorico, onBase, onMudou }: {
  insumos: Insumo[]; onNovo: () => void; onEditar: (i: Insumo) => void; onLancar: (i: Insumo) => void; onHistorico: (i: Insumo) => void;
  onBase: (i: Insumo) => void; onMudou: () => Promise<void>;
}) {
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [inativos, setInativos] = useState(false);
  const categorias = [...new Set(insumos.map((i) => i.categoria))].sort();
  const lista = insumos.filter((i) => (inativos ? !i.ativo : i.ativo) && (!categoria || i.categoria === categoria) && i.nome.toLowerCase().includes(busca.toLowerCase()));

  async function alternarAtivo(i: Insumo) {
    if (i.ativo && i.usadoEm > 0 && !window.confirm(`${i.nome} é usado em ${i.usadoEm} ficha(s). Arquivar mesmo assim? O custo continua contando nelas.`)) return;
    await fetch(`/api/producao/cmv/insumos/${i.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo: !i.ativo }) });
    await onMudou();
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${input} pl-9`} placeholder="Buscar insumo…" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>
        <select className={`${input} w-auto max-w-[200px]`} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-600"><input type="checkbox" checked={inativos} onChange={(e) => setInativos(e.target.checked)} /> Arquivados</label>
        <button className={btnPri} onClick={onNovo}><Plus size={15} /> Novo insumo</button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-gray-500 border-b bg-gray-50">
              <th className="text-left px-4 py-2.5">Insumo</th>
              <th className="text-right px-3">Custo</th>
              <th className="text-right px-3" title="Fator de correção padrão (perdas na limpeza/preparo)">FC</th>
              <th className="text-right px-3">Variação</th>
              <th className="text-left px-3">Última compra</th>
              <th className="text-right px-4">Ações</th>
            </tr>
          </thead>
          <tbody>
            {lista.length === 0 && <tr><td colSpan={6} className="text-center text-gray-400 py-10 text-sm">Nenhum insumo encontrado</td></tr>}
            {lista.map((i) => {
              const variacao = !i.fichaBaseId && i.custoUnitario != null && i.custoAnterior ? (i.custoUnitario / i.custoAnterior - 1) * 100 : null;
              const antigo = !i.fichaBaseId && (!i.dataPreco || diasDesde(i.dataPreco) > DIAS_PRECO_ANTIGO);
              return (
                <tr key={i.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-gray-900 flex items-center gap-1.5">{i.fichaBaseId && <Layers size={13} className="text-sky-600" />}{i.nome}</p>
                    <p className="text-[11px] text-gray-400">{i.categoria} · por {i.unidade} · {i.usadoEm} ficha(s)</p>
                  </td>
                  <td className="text-right px-3">{i.custoUnitario == null ? <span className="text-amber-600 text-xs font-medium">sem preço</span> : `${brl(i.custoUnitario)}/${i.unidade}`}</td>
                  <td className="text-right px-3 text-gray-600">{i.fatorCorrecao !== 1 ? fmtQtd(i.fatorCorrecao) : "—"}</td>
                  <td className="text-right px-3">
                    {variacao == null ? <span className="text-gray-300">—</span> : (
                      <span className={`inline-flex items-center gap-0.5 text-xs font-semibold ${variacao > 0.5 ? "text-red-600" : variacao < -0.5 ? "text-emerald-600" : "text-gray-500"}`}>
                        {variacao > 0.5 ? <TrendingUp size={12} /> : variacao < -0.5 ? <TrendingDown size={12} /> : null}{variacao > 0 ? "+" : ""}{variacao.toFixed(1).replace(".", ",")}%
                      </span>
                    )}
                  </td>
                  <td className="px-3">
                    {i.fichaBaseId ? <span className="text-[11px] text-sky-700">custo da base</span> : <>
                      <p className={`text-xs ${antigo && i.usadoEm > 0 ? "text-amber-700 font-medium" : "text-gray-600"}`}>{dm(i.dataPreco)}</p>
                      {i.fornecedor && <p className="text-[11px] text-gray-400 truncate max-w-[140px]">{i.fornecedor}</p>}
                    </>}
                  </td>
                  <td className="px-4 text-right whitespace-nowrap">
                    {i.fichaBaseId
                      ? <button className="text-xs font-semibold text-sky-700 hover:underline mr-3" onClick={() => onBase(i)}>Ver base</button>
                      : i.ativo && <button className="text-xs font-semibold text-emerald-700 hover:underline mr-3" onClick={() => onLancar(i)}>Lançar preço</button>}
                    {!i.fichaBaseId && <button className="p-1 text-gray-400 hover:text-gray-700" title="Histórico de preços" onClick={() => onHistorico(i)}><History size={15} /></button>}
                    <button className="p-1 text-gray-400 hover:text-gray-700" title="Editar" onClick={() => onEditar(i)}><Pencil size={15} /></button>
                    <button className="p-1 text-gray-400 hover:text-gray-700" title={i.ativo ? "Arquivar" : "Reativar"} onClick={() => alternarAtivo(i)}>{i.ativo ? <Archive size={15} /> : <RotateCcw size={15} />}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Ficha técnica (editor com cálculo ao vivo) ──────────────────────────────

type LinhaItem = { key: string; insumoId: string; quantidade: string; unidade: UnidadeItem; fc: string };
let seq = 0;
const novaLinha = (): LinhaItem => ({ key: `l${seq++}`, insumoId: "", quantidade: "", unidade: "kg", fc: "" });

function FichaModal({ ficha, novaBase, insumos, tipos, restaurantes, restauranteFiltro, onClose, onSalvo, onNovoInsumo }: {
  ficha: Ficha | null; novaBase: boolean; insumos: Insumo[]; tipos: TipoCmv[]; restaurantes: Restaurante[]; restauranteFiltro: string;
  onClose: () => void; onSalvo: () => Promise<void>; onNovoInsumo: () => void;
}) {
  const produzido = ficha?.insumoProduzidoId ? insumos.find((i) => i.id === ficha.insumoProduzidoId) : null;
  const [form, setForm] = useState({
    nome: ficha?.nome ?? "", tipo: ficha?.tipo ?? tipos[0]?.codigo ?? "COMIDA", ehBase: ficha?.ehBase ?? novaBase,
    categoria: ficha?.categoria ?? "", restauranteId: ficha ? ficha.restauranteId ?? "" : restauranteFiltro,
    precoVenda: dec(ficha?.precoVenda || null), porcoes: dec(ficha?.porcoes ?? 1),
    margemSeguranca: dec(ficha ? ficha.margemSeguranca : 5), rendimento: dec(ficha?.rendimento ?? null),
    unidadeRendimento: (produzido?.unidade ?? "kg") as UnidadeBase, modoPreparo: ficha?.modoPreparo ?? "",
  });
  const [linhas, setLinhas] = useState<LinhaItem[]>(() =>
    ficha?.itens.length
      ? ficha.itens.map((i) => ({ key: `l${seq++}`, insumoId: i.insumoId, quantidade: dec(i.quantidade), unidade: i.unidade, fc: dec(i.fatorCorrecao) }))
      : [novaLinha()],
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const mapa = useMemo(() => new Map(insumos.map((i) => [i.id, i])), [insumos]);
  const disponiveis = insumos.filter((i) => (i.ativo || linhas.some((l) => l.insumoId === i.id)) && (!ficha || i.fichaBaseId !== ficha.id));
  const porCategoria = [...new Set(disponiveis.map((i) => i.categoria))].sort();
  const tipo = tipoDe(tipos, form.tipo);

  // mesmo cálculo do servidor, ao vivo
  const calc = useMemo(() => calcularFicha({
    id: ficha?.id ?? "nova", nome: form.nome, tipo: form.tipo, ehBase: form.ehBase,
    precoVenda: form.ehBase ? 0 : num(form.precoVenda) || 0, porcoes: num(form.porcoes) || 1,
    margemSeguranca: num(form.margemSeguranca) || 0, rendimento: form.ehBase ? num(form.rendimento) || null : null,
    custoNaRevisao: ficha?.custoNaRevisao ?? null, precoAtualizadoEm: ficha?.precoAtualizadoEm ?? null,
    itens: linhas.filter((l) => l.insumoId && num(l.quantidade) > 0).map((l) => ({
      insumoId: l.insumoId, quantidade: num(l.quantidade), unidade: l.unidade, fatorCorrecao: l.fc.trim() ? num(l.fc) : null,
    })),
  }, mapa, tipo, hoje()), [form, linhas, mapa, tipo, ficha]);
  const custoLinha = (l: LinhaItem) => calc.itens.find((i) => i.insumoId === l.insumoId && i.quantidade === num(l.quantidade) && i.unidade === l.unidade);

  function setLinha(key: string, patch: Partial<LinhaItem>) {
    setLinhas((ls) => ls.map((l) => {
      if (l.key !== key) return l;
      const n = { ...l, ...patch };
      if (patch.insumoId) { // unidade padrão do insumo escolhido
        const base = mapa.get(patch.insumoId)?.unidade ?? "kg";
        if (!UNIDADES_ITEM[base].includes(n.unidade)) n.unidade = UNIDADES_ITEM[base].includes("kg") ? "kg" : UNIDADES_ITEM[base].includes("L") ? "L" : "un";
      }
      return n;
    }));
  }

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const body = {
        ...form,
        itens: linhas.filter((l) => l.insumoId || l.quantidade).map((l) => ({ insumoId: l.insumoId, quantidade: l.quantidade, unidade: l.unidade, fatorCorrecao: l.fc })),
      };
      const r = await fetch(ficha ? `/api/producao/cmv/fichas/${ficha.id}` : "/api/producao/cmv/fichas", {
        method: ficha ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro ao salvar"); return; }
      await onSalvo();
    } finally { setSalvando(false); }
  }

  async function arquivar() {
    if (!ficha) return;
    if (ficha.ativo && !window.confirm(`Arquivar "${ficha.nome}"? Ela sai do painel, mas pode ser reativada.`)) return;
    await fetch(`/api/producao/cmv/fichas/${ficha.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ativo: !ficha.ativo }) });
    await onSalvo();
  }

  const corResumo = calc.status === "CRITICO" ? "bg-red-50 border-red-200" : calc.status === "ATENCAO" ? "bg-amber-50 border-amber-200"
    : calc.status === "OK" ? "bg-emerald-50 border-emerald-200" : calc.status === "BASE" ? "bg-sky-50 border-sky-200" : "bg-gray-50 border-gray-200";

  return (
    <Modal open onClose={onClose} title={ficha ? `${ficha.ehBase ? "Base" : "Ficha técnica"} — ${ficha.nome}` : form.ehBase ? "Nova base (sub-receita)" : "Nova ficha técnica"} size="xl">
      <div className="p-4 sm:p-5 space-y-4">
        <label className="flex items-start gap-2 text-sm text-gray-700 bg-sky-50/60 border border-sky-100 rounded-lg px-3 py-2">
          <input type="checkbox" className="w-4 h-4 mt-0.5" checked={form.ehBase} onChange={(e) => setForm({ ...form, ehBase: e.target.checked })} />
          <span>
            <b>É uma base</b> (sub-receita: molho, shari, massa…)
            <span className="block text-[11px] text-gray-500">A base vira um insumo com o mesmo nome; o custo dela é recalculado sozinho e usado nas fichas que a levam.</span>
          </span>
        </label>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          <div className="col-span-2 sm:col-span-3">
            <label className="text-xs font-semibold text-gray-600">Nome</label>
            <input className={input} value={form.nome} maxLength={100} placeholder={form.ehBase ? "Ex.: BASE - MOLHO TARÊ" : "Ex.: Temaki de salmão"} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
          </div>
          {!form.ehBase && (
            <div className="col-span-1 sm:col-span-1">
              <label className="text-xs font-semibold text-gray-600">Tipo de CMV</label>
              <select className={input} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })}>
                {tipos.map((t) => <option key={t.codigo} value={t.codigo}>{t.nome}</option>)}
              </select>
            </div>
          )}
          <div className={form.ehBase ? "col-span-1 sm:col-span-3" : "col-span-1 sm:col-span-2"}>
            <label className="text-xs font-semibold text-gray-600">Categoria</label>
            <input className={input} value={form.categoria} maxLength={40} placeholder={form.ehBase ? "Bases" : "Ex.: Temakis"} onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
          </div>
          <div className="col-span-2 sm:col-span-2">
            <label className="text-xs font-semibold text-gray-600">Unidade</label>
            <select className={input} value={form.restauranteId} onChange={(e) => setForm({ ...form, restauranteId: e.target.value })}>
              <option value="">Todas as unidades</option>
              {restaurantes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </select>
          </div>
          {form.ehBase ? <>
            <div className="col-span-1 sm:col-span-2">
              <label className="text-xs font-semibold text-gray-600">Rende (quantidade pronta)</label>
              <input className={input} inputMode="decimal" value={form.rendimento} placeholder="Ex.: 2,5" onChange={(e) => setForm({ ...form, rendimento: e.target.value })} />
            </div>
            <div className="col-span-1 sm:col-span-1">
              <label className="text-xs font-semibold text-gray-600">em</label>
              <select className={input} value={form.unidadeRendimento} onChange={(e) => setForm({ ...form, unidadeRendimento: e.target.value as UnidadeBase })}>
                <option value="kg">kg</option><option value="L">L</option><option value="un">un</option>
              </select>
            </div>
          </> : <>
            <div className="col-span-1 sm:col-span-2">
              <label className="text-xs font-semibold text-gray-600">Preço de venda (R$)</label>
              <input className={input} inputMode="decimal" value={form.precoVenda} placeholder="0,00" onChange={(e) => setForm({ ...form, precoVenda: e.target.value })} />
            </div>
            <div className="col-span-1 sm:col-span-1">
              <label className="text-xs font-semibold text-gray-600">Porções</label>
              <input className={input} inputMode="decimal" value={form.porcoes} onChange={(e) => setForm({ ...form, porcoes: e.target.value })} />
            </div>
          </>}
          <div className="col-span-1 sm:col-span-1">
            <label className="text-xs font-semibold text-gray-600" title="Acréscimo sobre o custo dos ingredientes para cobrir variações">Margem seg. (%)</label>
            <input className={input} inputMode="decimal" value={form.margemSeguranca} onChange={(e) => setForm({ ...form, margemSeguranca: e.target.value })} />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">Ingredientes (quantidade líquida)</p>
            <button className="text-xs text-emerald-700 hover:underline" onClick={onNovoInsumo}>+ cadastrar insumo</button>
          </div>
          <div className="hidden sm:flex gap-2 px-2 text-[10px] text-gray-400 uppercase">
            <span className="flex-1">Insumo</span><span className="w-24">Qtd líquida</span><span className="w-20">Unid.</span><span className="w-16" title="Fator de correção (vazio = o do insumo)">FC</span><span className="w-24 text-right">Custo</span><span className="w-6" />
          </div>
          <div className="border rounded-lg divide-y">
            {linhas.map((l) => {
              const ins = mapa.get(l.insumoId);
              const c = custoLinha(l);
              return (
                <div key={l.key} className="flex flex-wrap sm:flex-nowrap items-center gap-2 px-2 py-2">
                  <select className={`${input} flex-1 min-w-[180px]`} value={l.insumoId} onChange={(e) => setLinha(l.key, { insumoId: e.target.value })}>
                    <option value="">Escolha o insumo…</option>
                    {porCategoria.map((cat) => (
                      <optgroup key={cat} label={cat}>
                        {disponiveis.filter((i) => i.categoria === cat).map((i) => <option key={i.id} value={i.id}>{i.nome}{i.custoUnitario == null ? " (sem preço)" : ""}</option>)}
                      </optgroup>
                    ))}
                  </select>
                  <input className={`${input} w-24`} inputMode="decimal" placeholder="Qtd" value={l.quantidade} onChange={(e) => setLinha(l.key, { quantidade: e.target.value })} />
                  <select className={`${input} w-20`} value={l.unidade} onChange={(e) => setLinha(l.key, { unidade: e.target.value as UnidadeItem })}>
                    {(ins ? UNIDADES_ITEM[ins.unidade] : (["g", "kg", "ml", "L", "un"] as UnidadeItem[])).map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                  <input className={`${input} w-16`} inputMode="decimal" placeholder={ins ? fmtQtd(ins.fatorCorrecao) : "FC"} title="Fator de correção desta receita (vazio = o padrão do insumo)" value={l.fc} onChange={(e) => setLinha(l.key, { fc: e.target.value })} />
                  <span className={`w-24 text-right text-sm ${c?.semPreco ? "text-amber-600 text-xs" : "text-gray-700"}`}>
                    {!l.insumoId || !num(l.quantidade) ? "" : c?.semPreco ? "sem preço" : brl(c?.custo ?? 0)}
                  </span>
                  <button className="p-1 text-gray-400 hover:text-red-600" title="Remover" onClick={() => setLinhas((ls) => ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [novaLinha()])}><Trash2 size={15} /></button>
                </div>
              );
            })}
          </div>
          <button className="mt-2 text-sm text-emerald-700 font-medium hover:underline" onClick={() => setLinhas((ls) => [...ls, novaLinha()])}>+ Adicionar ingrediente</button>
          <p className="text-[11px] text-gray-400 mt-1">Custo da linha = quantidade líquida × FC × custo do insumo. FC = quanto precisa comprar para obter 1 limpo (ex.: salmão 1,4).</p>
        </div>

        {/* resultado */}
        <div className={`rounded-xl border px-4 py-3 ${corResumo}`}>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
            <div><p className="text-[11px] text-gray-500">Ingredientes</p><p className="font-semibold">{brl(calc.custoIngredientes)}</p></div>
            <div><p className="text-[11px] text-gray-500">Custo da receita{num(form.margemSeguranca) > 0 ? ` (+${form.margemSeguranca}%)` : ""}</p><p className="font-semibold">{brl(calc.custoTotal)}</p></div>
            {form.ehBase ? <>
              <div className="col-span-2 sm:col-span-2"><p className="text-[11px] text-gray-500">Custo por {form.unidadeRendimento}</p><p className="text-xl font-bold text-sky-700">{brl(calc.custoPorUnidade)}</p></div>
              <div><StatusBadge s="BASE" /></div>
            </> : <>
              <div><p className="text-[11px] text-gray-500">CMV {num(form.porcoes) > 1 ? `(porção ${brl(calc.custoPorcao)})` : ""}</p><p className={`text-xl font-bold ${calc.status === "CRITICO" ? "text-red-600" : calc.status === "ATENCAO" ? "text-amber-700" : "text-emerald-700"}`}>{pct(calc.cmv)}</p></div>
              <div><p className="text-[11px] text-gray-500">{tipo.nome}: meta / crítico</p><p className="text-sm">{tipo.meta}% / {tipo.critico}%</p></div>
              <div><StatusBadge s={calc.status} /></div>
            </>}
          </div>
          {calc.precoSugerido != null && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
              <span className={calc.status === "CRITICO" ? "text-red-700 font-semibold" : "text-amber-800"}>
                {calc.status === "CRITICO" ? "⚠ CMV crítico — " : ""}Para voltar à meta de {tipo.meta}%, o preço deveria ser {brl(calc.precoSugerido)}
              </span>
              <button className="text-xs font-semibold text-emerald-700 underline" onClick={() => setForm({ ...form, precoVenda: calc.precoSugerido!.toFixed(2).replace(".", ",") })}>usar este preço</button>
            </div>
          )}
          {calc.alertas.filter((a) => !a.texto.startsWith("CMV")).map((a) => (
            <p key={a.texto} className={`text-xs mt-1 ${a.nivel === "info" ? "text-gray-500" : "text-amber-800"}`}>• {a.texto}</p>
          ))}
        </div>

        <div>
          <label className="text-xs font-semibold text-gray-600">Modo de preparo / observações</label>
          <textarea className={`${input} min-h-[80px]`} value={form.modoPreparo} maxLength={4000} onChange={(e) => setForm({ ...form, modoPreparo: e.target.value })} />
        </div>

        {erro && <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{erro}</p>}
        <div className="flex justify-between gap-2 pt-2 border-t">
          {ficha ? <button className={btnSec} onClick={arquivar}>{ficha.ativo ? <><Archive size={15} /> Arquivar</> : <><RotateCcw size={15} /> Reativar</>}</button> : <span />}
          <div className="flex gap-2">
            <button className={btnSec} onClick={onClose}>Cancelar</button>
            <button className={btnPri} onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={15} className="animate-spin" />} Salvar</button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ── Insumo ──────────────────────────────────────────────────────────────────

function InsumoModal({ insumo, categorias, onClose, onSalvo }: { insumo: Insumo | null; categorias: string[]; onClose: () => void; onSalvo: () => Promise<void> }) {
  const [form, setForm] = useState({
    nome: insumo?.nome ?? "", categoria: insumo?.categoria ?? "", unidade: (insumo?.unidade ?? "kg") as UnidadeBase,
    fatorCorrecao: dec(insumo?.fatorCorrecao ?? 1),
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const travaUnidade = !!insumo && (insumo.lancamentos > 0 || !!insumo.fichaBaseId);

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const r = await fetch(insumo ? `/api/producao/cmv/insumos/${insumo.id}` : "/api/producao/cmv/insumos", {
        method: insumo ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro ao salvar"); return; }
      await onSalvo();
    } finally { setSalvando(false); }
  }

  return (
    <Modal open onClose={onClose} title={insumo ? "Editar insumo" : "Novo insumo"} size="sm">
      <div className="p-4 sm:p-5 space-y-3">
        <div>
          <label className="text-xs font-semibold text-gray-600">Nome</label>
          <input className={input} value={form.nome} maxLength={80} placeholder="Ex.: Salmão" onChange={(e) => setForm({ ...form, nome: e.target.value })} />
        </div>
        <div>
          <label className="text-xs font-semibold text-gray-600">Categoria</label>
          <input className={input} list="cmv-categorias" value={form.categoria} maxLength={40} placeholder="Ex.: Peixes, Hortifruti, Bebidas" onChange={(e) => setForm({ ...form, categoria: e.target.value })} />
          <datalist id="cmv-categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-gray-600">Unidade de compra</label>
            <select className={input} value={form.unidade} onChange={(e) => setForm({ ...form, unidade: e.target.value as UnidadeBase })} disabled={travaUnidade}>
              <option value="kg">kg (peso)</option><option value="L">L (volume)</option><option value="un">un (unidade)</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-semibold text-gray-600">Fator de correção</label>
            <input className={input} inputMode="decimal" value={form.fatorCorrecao} onChange={(e) => setForm({ ...form, fatorCorrecao: e.target.value })} />
          </div>
        </div>
        <p className="text-[11px] text-gray-500">
          Fator de correção (FC): quanto precisa comprar para ter 1 limpo/pronto. Ex.: salmão inteiro 1,4 → para 1 kg de filé
          compra-se 1,4 kg. Use 1 quando não há perda. Cada ficha pode usar um FC diferente na linha do ingrediente.
          {travaUnidade && " A unidade não pode mudar porque já há preços lançados ou o insumo vem de uma base."}
        </p>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <button className={btnSec} onClick={onClose}>Cancelar</button>
          <button className={btnPri} onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={15} className="animate-spin" />} Salvar</button>
        </div>
      </div>
    </Modal>
  );
}

// ── Lançamento de preço ─────────────────────────────────────────────────────

type Afetada = { id: string; nome: string; cmv: number | null; status: StatusCmv; precoSugerido: number | null };

function LancamentoModal({ insumo, onClose, onSalvo }: { insumo: Insumo; onClose: () => void; onSalvo: () => Promise<void> }) {
  const [form, setForm] = useState({ data: hoje(), quantidade: "", valorTotal: "", fornecedor: insumo.fornecedor ?? "", observacao: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [afetadas, setAfetadas] = useState<Afetada[] | null>(null);

  const q = num(form.quantidade), v = num(form.valorTotal);
  const unit = q > 0 && v > 0 ? v / q : null;
  const variacao = unit != null && insumo.custoUnitario ? (unit / insumo.custoUnitario - 1) * 100 : null;

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const r = await fetch(`/api/producao/cmv/insumos/${insumo.id}/precos`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form),
      });
      const d = await r.json();
      if (!r.ok) { setErro(d.error ?? "Erro ao salvar"); return; }
      setAfetadas(d.afetadas ?? []);
      await onSalvo();
    } finally { setSalvando(false); }
  }

  return (
    <Modal open onClose={onClose} title={`Lançar preço — ${insumo.nome}`} size="sm">
      <div className="p-4 sm:p-5 space-y-3">
        {afetadas ? (
          <>
            <p className="text-sm text-emerald-700 font-semibold flex items-center gap-1.5"><CheckCircle2 size={16} /> Preço lançado: {brl(unit)}/{insumo.unidade}</p>
            {afetadas.length === 0 ? <p className="text-sm text-gray-500">Este insumo ainda não é usado em nenhuma ficha.</p> : (
              <div>
                <p className="text-xs font-semibold text-gray-600 mb-1">Fichas recalculadas ({afetadas.length}) — inclui as que usam bases com este insumo</p>
                <div className="border rounded-lg divide-y max-h-64 overflow-y-auto">
                  {[...afetadas].sort((a, b) => STATUS[a.status].ordem - STATUS[b.status].ordem).map((f) => (
                    <div key={f.id} className={`flex items-center justify-between gap-2 px-3 py-2 text-sm ${f.status === "CRITICO" ? "bg-red-50" : ""}`}>
                      <span className="truncate">{f.nome}</span>
                      <span className="flex items-center gap-2 shrink-0"><span className="font-semibold">{pct(f.cmv)}</span><StatusBadge s={f.status} /></span>
                    </div>
                  ))}
                </div>
                {afetadas.some((f) => f.precoSugerido != null) && <p className="text-xs text-amber-800 mt-2">Veja os preços sugeridos no Painel.</p>}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button className={btnSec} onClick={() => { setAfetadas(null); setForm({ ...form, quantidade: "", valorTotal: "", observacao: "" }); }}>Lançar outro</button>
              <button className={btnPri} onClick={onClose}>Fechar</button>
            </div>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-gray-600">Data da compra</label>
                <input type="date" className={input} value={form.data} max={hoje()} onChange={(e) => setForm({ ...form, data: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-600">Quantidade ({insumo.unidade})</label>
                <input className={input} inputMode="decimal" placeholder={insumo.unidade === "un" ? "Ex.: 12" : "Ex.: 5"} value={form.quantidade} onChange={(e) => setForm({ ...form, quantidade: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-gray-600">Valor total pago (R$)</label>
                <input className={input} inputMode="decimal" placeholder="0,00" value={form.valorTotal} onChange={(e) => setForm({ ...form, valorTotal: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-gray-600">Fornecedor (opcional)</label>
                <input className={input} value={form.fornecedor} maxLength={120} onChange={(e) => setForm({ ...form, fornecedor: e.target.value })} />
              </div>
            </div>
            <div className="bg-gray-50 rounded-lg px-3 py-2 text-sm">
              Custo: <b>{unit == null ? "—" : `${brl(unit)}/${insumo.unidade}`}</b>
              {variacao != null && <span className={`ml-2 text-xs font-semibold ${variacao > 0.5 ? "text-red-600" : variacao < -0.5 ? "text-emerald-600" : "text-gray-500"}`}>
                ({variacao > 0 ? "+" : ""}{variacao.toFixed(1).replace(".", ",")}% vs. {brl(insumo.custoUnitario)})
              </span>}
              {unit != null && insumo.fatorCorrecao > 1 && <p className="text-xs text-gray-500">Custo do limpo com FC {fmtQtd(insumo.fatorCorrecao)}: {brl(unit * insumo.fatorCorrecao)}/{insumo.unidade}</p>}
            </div>
            {erro && <p className="text-sm text-red-600">{erro}</p>}
            <div className="flex justify-end gap-2 pt-2 border-t">
              <button className={btnSec} onClick={onClose}>Cancelar</button>
              <button className={btnPri} onClick={salvar} disabled={salvando || unit == null}>{salvando && <Loader2 size={15} className="animate-spin" />} Lançar</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

// ── Histórico de preços ─────────────────────────────────────────────────────

type Lancamento = { id: string; data: string; quantidade: number; valorTotal: number; custoUnitario: number; fornecedor: string | null; usuario: string | null };

function HistoricoModal({ insumo, onClose, onMudou }: { insumo: Insumo; onClose: () => void; onMudou: () => Promise<void> }) {
  const [lista, setLista] = useState<Lancamento[] | null>(null);
  const buscar = useCallback(() => fetch(`/api/producao/cmv/insumos/${insumo.id}/precos`).then((r) => (r.ok ? r.json() : [])) as Promise<Lancamento[]>, [insumo.id]);
  const carregar = useCallback(async () => setLista(await buscar()), [buscar]);
  useEffect(() => {
    let vivo = true;
    buscar().then((l) => { if (vivo) setLista(l); });
    return () => { vivo = false; };
  }, [buscar]);

  async function excluir(l: Lancamento) {
    if (!window.confirm(`Excluir o lançamento de ${dm(l.data)} (${brl(l.custoUnitario)}/${insumo.unidade})?`)) return;
    await fetch(`/api/producao/cmv/precos/${l.id}`, { method: "DELETE" });
    await carregar(); await onMudou();
  }

  return (
    <Modal open onClose={onClose} title={`Histórico de preços — ${insumo.nome}`} size="lg">
      <div className="p-4 sm:p-5">
        {lista == null ? <div className="flex justify-center py-8"><Loader2 className="animate-spin text-emerald-600" /></div>
          : lista.length === 0 ? <p className="text-sm text-gray-400 text-center py-8">Nenhum preço lançado</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500 border-b"><th className="text-left py-2">Data</th><th className="text-right">Qtd</th><th className="text-right">Pago</th><th className="text-right">Custo/{insumo.unidade}</th><th className="text-left pl-3">Fornecedor</th><th /></tr></thead>
            <tbody>
              {lista.map((l, i) => {
                const ant = lista[i + 1];
                const v = ant ? (l.custoUnitario / ant.custoUnitario - 1) * 100 : null;
                return (
                  <tr key={l.id} className="border-b border-gray-50">
                    <td className="py-2">{dm(l.data)}{i === 0 && <span className="ml-1 text-[10px] text-emerald-700 font-semibold">ATUAL</span>}</td>
                    <td className="text-right">{fmtQtd(l.quantidade)}</td>
                    <td className="text-right">{brl(l.valorTotal)}</td>
                    <td className="text-right font-semibold">{brl(l.custoUnitario)}
                      {v != null && <span className={`block text-[10px] ${v > 0.5 ? "text-red-600" : v < -0.5 ? "text-emerald-600" : "text-gray-400"}`}>{v > 0 ? "+" : ""}{v.toFixed(1).replace(".", ",")}%</span>}
                    </td>
                    <td className="pl-3 text-xs text-gray-500">{l.fornecedor ?? "—"}{l.usuario && <span className="block text-[10px] text-gray-400">lançado por {l.usuario}</span>}</td>
                    <td className="text-right"><button className="p-1 text-gray-300 hover:text-red-600" title="Excluir lançamento" onClick={() => excluir(l)}><Trash2 size={14} /></button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Modal>
  );
}

// ── Tipos de CMV (metas) ────────────────────────────────────────────────────

function TiposModal({ tipos, onClose, onSalvo }: { tipos: TipoCmv[]; onClose: () => void; onSalvo: () => Promise<void> }) {
  const [lista, setLista] = useState(() => tipos.map((t) => ({ codigo: t.codigo, nome: t.nome, meta: dec(t.meta), critico: dec(t.critico), bebida: t.bebida })));
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const set = (i: number, p: Partial<(typeof lista)[number]>) => setLista((l) => l.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function salvar() {
    setSalvando(true); setErro("");
    try {
      const body = lista.map((t) => ({ ...t, codigo: t.codigo || undefined, meta: num(t.meta), critico: num(t.critico) }));
      const r = await fetch("/api/producao/cmv/tipos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!r.ok) { setErro((await r.json()).error ?? "Erro ao salvar"); return; }
      await onSalvo();
    } finally { setSalvando(false); }
  }

  return (
    <Modal open onClose={onClose} title="Metas de CMV por tipo" size="md">
      <div className="p-4 sm:p-5 space-y-3">
        <p className="text-xs text-gray-500">
          <b>Meta</b> (máximo desejado): acima dela a ficha aparece como &quot;acima da meta&quot; e o sistema sugere um novo preço.
          <b> Crítico</b>: acima dele o alerta fica vermelho.
        </p>
        <div className="grid grid-cols-[1fr_70px_70px_60px_28px] gap-2 text-[11px] text-gray-500 px-1">
          <span>Tipo</span><span>Meta %</span><span>Crítico %</span><span>Bebida</span><span />
        </div>
        {lista.map((t, i) => (
          <div key={t.codigo || `novo-${i}`} className="grid grid-cols-[1fr_70px_70px_60px_28px] gap-2 items-center">
            <input className={input} value={t.nome} maxLength={40} onChange={(e) => set(i, { nome: e.target.value })} />
            <input className={input} inputMode="decimal" value={t.meta} onChange={(e) => set(i, { meta: e.target.value })} />
            <input className={input} inputMode="decimal" value={t.critico} onChange={(e) => set(i, { critico: e.target.value })} />
            <input type="checkbox" className="w-4 h-4 mx-auto" checked={t.bebida} onChange={(e) => set(i, { bebida: e.target.checked })} title="Mostrar com ícone de bebida" />
            <button className="p-1 text-gray-400 hover:text-red-600" title="Remover" onClick={() => setLista((l) => l.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
          </div>
        ))}
        <button className="text-sm text-emerald-700 font-medium hover:underline" onClick={() => setLista((l) => [...l, { codigo: "", nome: "", meta: "30", critico: "35", bebida: false }])}>+ Adicionar tipo</button>
        {erro && <p className="text-sm text-red-600">{erro}</p>}
        <div className="flex justify-end gap-2 pt-2 border-t">
          <button className={btnSec} onClick={onClose}>Cancelar</button>
          <button className={btnPri} onClick={salvar} disabled={salvando}>{salvando && <Loader2 size={15} className="animate-spin" />} Salvar</button>
        </div>
      </div>
    </Modal>
  );
}
