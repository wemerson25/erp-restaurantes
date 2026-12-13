"use client";
import { useEffect, useState, useCallback } from "react";
import { Loader2, AlertTriangle, History, CheckCircle2, RotateCcw } from "lucide-react";

type RestauranteOpt = { id: string; nome: string };
type Pendencia = {
  id: string; tipo: string; descricao: string | null; responsavel: string | null; valor: number;
  restaurante: string; status: "ABERTA" | "PAGA"; pagoEm: string | null; pagoPor: string | null;
  conferenciaData: string | null; conferenciaTurno: string | null;
};

const TIPO_LABEL: Record<string, string> = { SAIDA_NAO_LANCADA: "Saída não lançada", PENDENCIA: "Devendo" };

function fmtMoeda(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function PendenciasPage() {
  const [restaurantes, setRestaurantes] = useState<RestauranteOpt[]>([]);
  const [restaurante, setRestaurante] = useState("");
  const [abertas, setAbertas] = useState<Pendencia[]>([]);
  const [historico, setHistorico] = useState<Pendencia[]>([]);
  const [mes, setMes] = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading] = useState(true);
  const [acao, setAcao] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/restaurantes").then((r) => r.json()).then((d: RestauranteOpt[]) => setRestaurantes(Array.isArray(d) ? d : []));
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const qs = restaurante ? `&restaurante=${encodeURIComponent(restaurante)}` : "";
    Promise.all([
      fetch(`/api/caixa/pendencias?status=ABERTA${qs}`).then((r) => r.json()),
      fetch(`/api/caixa/pendencias?status=PAGA&mes=${mes}${qs}`).then((r) => r.json()),
    ])
      .then(([ab, hist]) => {
        setAbertas(Array.isArray(ab) ? ab : []);
        setHistorico(Array.isArray(hist) ? hist : []);
      })
      .finally(() => setLoading(false));
  }, [restaurante, mes]);

  useEffect(load, [load]);

  const alterarStatus = async (id: string, status: "ABERTA" | "PAGA") => {
    setAcao(id);
    await fetch(`/api/caixa/pendencias/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setAcao(null);
    load();
  };

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Pendências</h1>
            <p className="text-gray-500 text-sm">Saídas não lançadas e valores devendo, até serem pagos</p>
          </div>
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
            value={restaurante}
            onChange={(e) => setRestaurante(e.target.value)}
          >
            <option value="">Todas as unidades</option>
            {restaurantes.map((r) => <option key={r.id} value={r.nome}>{r.nome}</option>)}
          </select>
        </div>
      </div>

      <div className="p-4 sm:p-6 max-w-3xl space-y-6">
        {loading ? (
          <div className="flex items-center justify-center h-32 text-gray-400">
            <Loader2 size={22} className="animate-spin mr-2" /> Carregando...
          </div>
        ) : (
          <>
            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <div className="flex items-center gap-2 mb-3">
                <AlertTriangle size={15} className="text-amber-500" />
                <h2 className="font-bold text-gray-900 text-sm">Em aberto</h2>
                <span className="text-xs text-gray-400">· {abertas.length}</span>
              </div>
              {abertas.length === 0 ? (
                <p className="text-sm text-gray-400">Nenhuma pendência em aberto.</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  {abertas.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 py-2.5">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-800 truncate">{p.descricao}</p>
                        <p className="text-xs text-gray-400">
                          {TIPO_LABEL[p.tipo] ?? p.tipo} · {p.restaurante}
                          {p.responsavel ? ` · ${p.responsavel}` : ""}
                          {p.conferenciaData ? ` · ${new Date(p.conferenciaData + "T12:00:00").toLocaleDateString("pt-BR")}` : ""}
                        </p>
                      </div>
                      <span className="text-sm font-semibold text-gray-700 shrink-0">{fmtMoeda(p.valor)}</span>
                      <button
                        onClick={() => alterarStatus(p.id, "PAGA")} disabled={acao === p.id}
                        className="flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 disabled:opacity-50 shrink-0"
                      >
                        {acao === p.id ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Marcar paga
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-100 p-4">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <History size={15} className="text-gray-500" />
                  <h2 className="font-bold text-gray-900 text-sm">Histórico</h2>
                  <span className="text-xs text-gray-400">· {historico.length}</span>
                </div>
                <input
                  type="month" value={mes} onChange={(e) => setMes(e.target.value)}
                  className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
                />
              </div>
              {historico.length === 0 ? (
                <p className="text-sm text-gray-400">Nenhuma pendência paga nesse mês.</p>
              ) : (
                <div className="divide-y divide-gray-50">
                  {historico.map((p) => (
                    <div key={p.id} className="flex items-center gap-3 py-2.5">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-600 truncate">{p.descricao}</p>
                        <p className="text-xs text-gray-400">
                          {TIPO_LABEL[p.tipo] ?? p.tipo} · {p.restaurante}
                          {p.pagoEm ? ` · pago em ${new Date(p.pagoEm).toLocaleDateString("pt-BR")}` : ""}
                        </p>
                      </div>
                      <span className="text-sm font-medium text-gray-500 shrink-0">{fmtMoeda(p.valor)}</span>
                      <button
                        onClick={() => alterarStatus(p.id, "ABERTA")} disabled={acao === p.id}
                        className="text-gray-300 hover:text-gray-600 shrink-0"
                        title="Reabrir"
                      >
                        {acao === p.id ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
