"use client";
import { useEffect, useState, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line,
} from "recharts";
import {
  Loader2, Clock, TrendingUp, AlertTriangle, Lightbulb, Trophy, Share2, Copy, CheckCheck, X,
  Rabbit, Turtle, LayoutGrid, ListFilter, History, Trash2,
} from "lucide-react";

type PratoStat = {
  pratoId: string;
  nome: string;
  categoria: string;
  tempoAlvoMinutos: number;
  mediaMinutos: number;
  minMinutos: number;
  maxMinutos: number;
  registros: number;
  desvioPercent: number;
};

type Prato = { id: string; nome: string; categoria: string; restaurante: string; ativo: number };

type RegistroDetalhe = { id: string; inicio: string; tempoMinutos: number; responsavel: string | null; mesa: string | null };

type PratoDetalhe = {
  pratoId: string; nome: string; categoria: string; tempoAlvoMinutos: number;
  mediaMinutos: number; medianaMinutos: number; minMinutos: number; maxMinutos: number;
  registros: RegistroDetalhe[]; totalRegistros: number;
};

type Analises = {
  mediaGeral: number;
  totalRegistros: number;
  pratos: PratoStat[];
  ranking: PratoStat[];
  maioresTempos: PratoStat[];
  menoresTempos: PratoStat[];
  categorias: { categoria: string; mediaMinutos: number; registros: number }[];
  serieDiaria: { dia: string; mediaMinutos: number; registros: number }[];
  recomendacoes: string[];
  pratoDetalhe: PratoDetalhe | null;
};

type Periodo = "TUDO" | "HOJE" | "7D" | "30D" | "CUSTOM";

function localDateToIsoStart(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}
function localDateToIsoEnd(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}
function todayLocalStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
function daysAgoLocalStr(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtHorario(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
const round1 = (n: number) => Math.round(n * 10) / 10;
const media = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
function fmtHora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}
function diaLocalKey(iso: string) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
function fmtDiaHeader(diaKey: string) {
  const [y, m, d] = diaKey.split("-").map(Number);
  const local = new Date(y, m - 1, d);
  return local.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
}

type RegistroHistorico = {
  id: string; inicio: string; pratoNome: string; pratoCategoria: string;
  tempoMinutos: number; tempoAlvoMinutos: number; responsavel: string | null; mesa: string | null;
};

const PERIODO_LABEL: Record<Periodo, string> = { TUDO: "Tudo", HOJE: "Hoje", "7D": "7 dias", "30D": "30 dias", CUSTOM: "Personalizado" };

export default function ProducaoDashboard() {
  const [restaurante, setRestaurante] = useState("");
  const [restaurantes, setRestaurantes] = useState<string[]>([]);
  const [pratosAll, setPratosAll] = useState<Prato[]>([]);
  const [pratoId, setPratoId] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("TUDO");
  const [customInicio, setCustomInicio] = useState(daysAgoLocalStr(7));
  const [customFim, setCustomFim] = useState(todayLocalStr());
  const [data, setData] = useState<Analises | null>(null);
  const [registros, setRegistros] = useState<RegistroHistorico[]>([]);
  const [loading, setLoading] = useState(true);
  const [showShare, setShowShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [confirmarExclusao, setConfirmarExclusao] = useState<string | null>(null);
  const [excluindo, setExcluindo] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/producao/pratos")
      .then((r) => r.json())
      .then((d: Prato[]) => {
        const lista = Array.isArray(d) ? d : [];
        setPratosAll(lista);
        const rs = Array.from(new Set(lista.filter((p) => p.ativo).map((p) => p.restaurante).filter(Boolean)));
        setRestaurantes(rs);
        if (rs.length === 1) setRestaurante(rs[0]);
      });
  }, []);

  useEffect(() => { setPratoId(""); }, [restaurante]);

  const pratosDaUnidade = pratosAll
    .filter((p) => p.ativo && (!restaurante || p.restaurante === restaurante))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));

  const load = useCallback(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (restaurante) params.set("restaurante", restaurante);
    if (pratoId) params.set("pratoId", pratoId);
    if (periodo === "HOJE") {
      const hoje = todayLocalStr();
      params.set("desde", localDateToIsoStart(hoje));
      params.set("ate", localDateToIsoEnd(hoje));
    } else if (periodo === "7D") {
      params.set("desde", localDateToIsoStart(daysAgoLocalStr(6)));
      params.set("ate", localDateToIsoEnd(todayLocalStr()));
    } else if (periodo === "30D") {
      params.set("desde", localDateToIsoStart(daysAgoLocalStr(29)));
      params.set("ate", localDateToIsoEnd(todayLocalStr()));
    } else if (periodo === "CUSTOM" && customInicio && customFim) {
      params.set("desde", localDateToIsoStart(customInicio));
      params.set("ate", localDateToIsoEnd(customFim));
    }
    const registrosParams = new URLSearchParams(params);
    registrosParams.set("status", "CONCLUIDO");
    registrosParams.set("limit", "300");
    Promise.all([
      fetch(`/api/producao/analises?${params.toString()}`).then((r) => r.json()),
      fetch(`/api/producao/registros?${registrosParams.toString()}`).then((r) => r.json()),
    ])
      .then(([analisesData, registrosData]) => {
        setData(analisesData);
        setRegistros(Array.isArray(registrosData) ? registrosData : []);
      })
      .finally(() => setLoading(false));
  }, [restaurante, pratoId, periodo, customInicio, customFim]);

  useEffect(load, [load]);

  const excluirRegistro = async (id: string) => {
    setExcluindo(id);
    await fetch(`/api/producao/registros/${id}`, { method: "DELETE" });
    setConfirmarExclusao(null);
    setExcluindo(null);
    load();
  };

  const registrosPorDia = registros.reduce<Record<string, RegistroHistorico[]>>((acc, r) => {
    const dia = diaLocalKey(r.inicio);
    (acc[dia] ??= []).push(r);
    return acc;
  }, {});
  const diasOrdenados = Object.keys(registrosPorDia).sort((a, b) => b.localeCompare(a));

  const getCronometroUrl = (r: string) =>
    typeof window !== "undefined"
      ? `${window.location.origin}/cronometro?restaurante=${encodeURIComponent(r)}`
      : "";

  const copyLink = (r: string) => {
    navigator.clipboard.writeText(getCronometroUrl(r));
    setCopiedLink(r);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Tempo de Preparo — Análises</h1>
            <p className="text-gray-500 text-sm">Média, tendência e recomendações por prato</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              value={restaurante}
              onChange={(e) => setRestaurante(e.target.value)}
            >
              <option value="">Todas as unidades</option>
              {restaurantes.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button
              onClick={() => setShowShare(true)}
              disabled={restaurantes.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border-2 border-dashed border-emerald-200 text-emerald-700 text-sm font-medium hover:border-emerald-400 hover:bg-emerald-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <Share2 size={14} /> Compartilhar link
            </button>
          </div>
        </div>

        {/* Filtros: prato + período */}
        <div className="flex items-center gap-2 flex-wrap mt-3">
          <div className="flex items-center gap-1.5">
            <ListFilter size={13} className="text-gray-400" />
            <select
              className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white max-w-[220px]"
              value={pratoId}
              onChange={(e) => setPratoId(e.target.value)}
            >
              <option value="">Todos os pratos</option>
              {pratosDaUnidade.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
            {(["TUDO", "HOJE", "7D", "30D"] as Periodo[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriodo(p)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  periodo === p ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {PERIODO_LABEL[p]}
              </button>
            ))}
            <button
              onClick={() => setPeriodo("CUSTOM")}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                periodo === "CUSTOM" ? "bg-white text-emerald-700 shadow-sm" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              Personalizado
            </button>
          </div>

          {periodo === "CUSTOM" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date" value={customInicio} onChange={(e) => setCustomInicio(e.target.value)}
                className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
              <span className="text-gray-300 text-xs">até</span>
              <input
                type="date" value={customFim} onChange={(e) => setCustomFim(e.target.value)}
                className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              />
            </div>
          )}
        </div>
      </div>

      {/* Share modal — link do cronômetro pra cozinha preencher, sem login */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Link do cronômetro</h3>
                <p className="text-xs text-gray-400 mt-0.5">Envie pra quem vai preencher na cozinha — não precisa de login</p>
              </div>
              <button onClick={() => setShowShare(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-5 space-y-2">
              {restaurantes.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">
                  Cadastre pelo menos um prato pra gerar o link da unidade.
                </p>
              ) : (
                (restaurante ? [restaurante] : restaurantes).map((r) => (
                  <div key={r} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{r}</p>
                      <p className="text-xs text-gray-400 truncate font-mono">{getCronometroUrl(r)}</p>
                    </div>
                    <button
                      onClick={() => copyLink(r)}
                      className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        copiedLink === r
                          ? "bg-green-500 text-white"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {copiedLink === r ? <><CheckCheck size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <div className="p-4 sm:p-6 space-y-6">
        {loading || !data ? (
          <div className="flex items-center justify-center h-48 text-gray-400">
            <Loader2 size={24} className="animate-spin mr-2" /> Carregando análises...
          </div>
        ) : data.totalRegistros === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <Clock size={32} className="mx-auto mb-2 text-gray-300" />
            <p className="font-medium">Nenhum registro de tempo concluído ainda.</p>
            <p className="text-sm mt-1">Use a tela de cronômetro na cozinha pra começar a coletar dados.</p>
          </div>
        ) : (
          <>
            {/* Cards resumo */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <p className="text-xs text-gray-400 font-medium">Tempo médio geral</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{data.mediaGeral} min</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <p className="text-xs text-gray-400 font-medium">Registros concluídos</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{data.totalRegistros}</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <p className="text-xs text-gray-400 font-medium">Pratos monitorados</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{data.pratos.length}</p>
              </div>
            </div>

            {/* Detalhe do prato selecionado (drill-down) */}
            {data.pratoDetalhe && (
              <div className="bg-white rounded-xl border border-emerald-100 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <LayoutGrid size={15} className="text-emerald-600" />
                  <h3 className="text-sm font-semibold text-gray-800">{data.pratoDetalhe.nome}</h3>
                  <span className="text-xs text-gray-400">· {data.pratoDetalhe.categoria}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
                  <MiniStat label="Média" value={`${data.pratoDetalhe.mediaMinutos}min`} />
                  <MiniStat label="Mediana" value={`${data.pratoDetalhe.medianaMinutos}min`} />
                  <MiniStat label="Mínimo" value={`${data.pratoDetalhe.minMinutos}min`} />
                  <MiniStat label="Máximo" value={`${data.pratoDetalhe.maxMinutos}min`} />
                  <MiniStat label="Meta" value={data.pratoDetalhe.tempoAlvoMinutos > 0 ? `${data.pratoDetalhe.tempoAlvoMinutos}min` : "—"} />
                </div>
                {data.pratoDetalhe.registros.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-gray-400 border-b border-gray-100">
                          <th className="text-left py-1.5 pr-3 font-medium">Quando</th>
                          <th className="text-left py-1.5 pr-3 font-medium">Responsável</th>
                          <th className="text-left py-1.5 pr-3 font-medium">Mesa</th>
                          <th className="text-right py-1.5 font-medium">Tempo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50">
                        {data.pratoDetalhe.registros.map((r) => (
                          <tr key={r.id}>
                            <td className="py-1.5 pr-3 text-gray-600">{fmtHorario(r.inicio)}</td>
                            <td className="py-1.5 pr-3 text-gray-500">{r.responsavel || "—"}</td>
                            <td className="py-1.5 pr-3 text-gray-500">{r.mesa || "—"}</td>
                            <td
                              className={`py-1.5 text-right font-semibold ${
                                data.pratoDetalhe!.tempoAlvoMinutos > 0 && r.tempoMinutos > data.pratoDetalhe!.tempoAlvoMinutos
                                  ? "text-red-600" : "text-gray-700"
                              }`}
                            >
                              {r.tempoMinutos}min
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {data.pratoDetalhe.totalRegistros > data.pratoDetalhe.registros.length && (
                      <p className="text-[11px] text-gray-400 mt-2">Mostrando os {data.pratoDetalhe.registros.length} mais recentes de {data.pratoDetalhe.totalRegistros} registros.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Gráfico de tendência */}
            {data.serieDiaria.length > 1 && (
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <TrendingUp size={15} className="text-emerald-600" />
                  <h3 className="text-sm font-semibold text-gray-800">Tendência {periodo === "TUDO" ? "diária" : `— ${PERIODO_LABEL[periodo].toLowerCase()}`}</h3>
                </div>
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={data.serieDiaria} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="dia" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ borderRadius: "8px", border: "1px solid #e5e7eb", fontSize: "12px" }}
                      formatter={(value) => [`${value} min`, "Média do dia"]}
                    />
                    <Line type="monotone" dataKey="mediaMinutos" stroke="#059669" strokeWidth={2} dot={{ r: 3 }} name="Média do dia" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Média por prato */}
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <h3 className="text-sm font-semibold text-gray-800 mb-3">Média por prato</h3>
              <div className="divide-y divide-gray-50">
                {data.pratos.map((p) => (
                  <button
                    key={p.pratoId}
                    onClick={() => setPratoId(p.pratoId)}
                    className="w-full flex items-center gap-3 py-2 text-left hover:bg-gray-50 rounded-lg px-1.5 -mx-1.5 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-800 truncate">{p.nome}</p>
                      <p className="text-xs text-gray-400">{p.registros} registro{p.registros !== 1 ? "s" : ""}{p.tempoAlvoMinutos > 0 ? ` · meta ${p.tempoAlvoMinutos}min` : ""}</p>
                    </div>
                    <span className="text-sm font-bold text-gray-700 shrink-0">{p.mediaMinutos}min</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Maiores e menores tempos absolutos */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Turtle size={15} className="text-red-500" />
                  <h3 className="text-sm font-semibold text-gray-800">Pratos com maiores tempos</h3>
                </div>
                <div className="divide-y divide-gray-50">
                  {data.maioresTempos.map((p, i) => (
                    <div key={p.pratoId} className="flex items-center gap-3 py-2">
                      <span className="text-xs font-bold text-gray-300 w-4">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{p.nome}</p>
                        <p className="text-xs text-gray-400">{p.registros} registro{p.registros !== 1 ? "s" : ""} · min {p.minMinutos} / máx {p.maxMinutos}</p>
                      </div>
                      <span className="text-xs font-bold text-red-600">{p.mediaMinutos}min</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Rabbit size={15} className="text-emerald-600" />
                  <h3 className="text-sm font-semibold text-gray-800">Pratos com menores tempos</h3>
                </div>
                <div className="divide-y divide-gray-50">
                  {data.menoresTempos.map((p, i) => (
                    <div key={p.pratoId} className="flex items-center gap-3 py-2">
                      <span className="text-xs font-bold text-gray-300 w-4">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{p.nome}</p>
                        <p className="text-xs text-gray-400">{p.registros} registro{p.registros !== 1 ? "s" : ""} · min {p.minMinutos} / máx {p.maxMinutos}</p>
                      </div>
                      <span className="text-xs font-bold text-emerald-600">{p.mediaMinutos}min</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Média por categoria */}
            {data.categorias.length > 1 && (
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <h3 className="text-sm font-semibold text-gray-800 mb-3">Média por categoria</h3>
                <ResponsiveContainer width="100%" height={Math.max(140, data.categorias.length * 36)}>
                  <BarChart data={data.categorias} layout="vertical" margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="categoria" width={110} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ borderRadius: "8px", border: "1px solid #e5e7eb", fontSize: "12px" }}
                      formatter={(value) => [`${value} min`, "Tempo médio"]}
                    />
                    <Bar dataKey="mediaMinutos" fill="#0d9488" radius={[0, 4, 4, 0]} name="Tempo médio" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Ranking dos mais lentos */}
            {data.ranking.length > 0 && (
              <div className="bg-white rounded-xl border border-gray-100 p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Trophy size={15} className="text-amber-600" />
                  <h3 className="text-sm font-semibold text-gray-800">Ranking — mais acima da meta</h3>
                </div>
                <div className="divide-y divide-gray-50">
                  {data.ranking.map((p, i) => (
                    <div key={p.pratoId} className="flex items-center gap-3 py-2.5">
                      <span className="text-xs font-bold text-gray-300 w-5">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800 truncate">{p.nome}</p>
                        <p className="text-xs text-gray-400">{p.mediaMinutos}min vs {p.tempoAlvoMinutos}min de alvo · {p.registros} registro{p.registros !== 1 ? "s" : ""}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold px-2 py-1 rounded-full ${
                          p.desvioPercent > 20 ? "bg-red-50 text-red-600" : p.desvioPercent > 0 ? "bg-amber-50 text-amber-600" : "bg-green-50 text-green-600"
                        }`}
                      >
                        {p.desvioPercent > 0 ? "+" : ""}{p.desvioPercent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recomendações */}
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <div className="flex items-center gap-2 mb-3">
                <Lightbulb size={15} className="text-emerald-600" />
                <h3 className="text-sm font-semibold text-gray-800">Recomendações</h3>
              </div>
              {data.recomendacoes.length === 0 ? (
                <p className="text-sm text-gray-400">Nenhum ponto de atenção no momento — tempos dentro da meta.</p>
              ) : (
                <ul className="space-y-2">
                  {data.recomendacoes.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <AlertTriangle size={14} className="text-amber-500 mt-0.5 shrink-0" />
                      {r}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Histórico de registros por dia */}
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <div className="flex items-center gap-2 mb-3">
                <History size={15} className="text-gray-500" />
                <h3 className="text-sm font-semibold text-gray-800">Histórico de registros</h3>
                {registros.length > 0 && <span className="text-xs text-gray-400">· {registros.length} registro{registros.length !== 1 ? "s" : ""}</span>}
              </div>
              {diasOrdenados.length === 0 ? (
                <p className="text-sm text-gray-400">Nenhum registro no período selecionado.</p>
              ) : (
                <div className="space-y-4">
                  {diasOrdenados.map((dia) => {
                    const doDia = registrosPorDia[dia];
                    const mediaDia = round1(media(doDia.map((r) => r.tempoMinutos)));
                    return (
                      <div key={dia}>
                        <div className="flex items-center justify-between mb-1.5 px-1">
                          <p className="text-xs font-semibold text-gray-600 capitalize">{fmtDiaHeader(dia)}</p>
                          <p className="text-xs text-gray-400">{doDia.length} registro{doDia.length !== 1 ? "s" : ""} · média {mediaDia}min</p>
                        </div>
                        <div className="divide-y divide-gray-50 bg-gray-50/60 rounded-lg">
                          {doDia.map((r) => (
                            <div key={r.id} className="flex items-center gap-3 px-3 py-2">
                              <span className="text-xs text-gray-400 w-11 shrink-0">{fmtHora(r.inicio)}</span>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-gray-800 truncate">{r.pratoNome}</p>
                                <p className="text-xs text-gray-400">
                                  {r.responsavel || "—"}{r.mesa ? ` · ${r.mesa}` : ""}
                                </p>
                              </div>
                              <span
                                className={`text-sm font-semibold shrink-0 ${
                                  r.tempoAlvoMinutos > 0 && r.tempoMinutos > r.tempoAlvoMinutos ? "text-red-600" : "text-gray-700"
                                }`}
                              >
                                {r.tempoMinutos}min
                              </span>
                              {confirmarExclusao === r.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => excluirRegistro(r.id)}
                                    disabled={excluindo === r.id}
                                    className="text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded px-2 py-1 disabled:opacity-50"
                                  >
                                    {excluindo === r.id ? <Loader2 size={11} className="animate-spin" /> : "Excluir"}
                                  </button>
                                  <button
                                    onClick={() => setConfirmarExclusao(null)}
                                    className="text-[11px] text-gray-500 hover:text-gray-700 px-1.5 py-1"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmarExclusao(r.id)}
                                  className="text-gray-300 hover:text-red-500 shrink-0 p-1"
                                  title="Excluir registro"
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-2.5 text-center">
      <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wide">{label}</p>
      <p className="text-sm font-bold text-gray-800 mt-0.5">{value}</p>
    </div>
  );
}
