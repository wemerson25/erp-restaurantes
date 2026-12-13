"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Loader2, Share2, Copy, CheckCheck, X, Lock, LockOpen, ClipboardList } from "lucide-react";

type RestauranteOpt = { id: string; nome: string };
type Conferencia = {
  id: string; restaurante: string; data: string; turno: "ALMOCO" | "JANTAR"; status: "ABERTO" | "FECHADO";
  responsavelAbertura: string | null; responsavelFechamento: string | null;
  saldoFinalDinheiroConferido: number | null;
};

const TURNO_LABEL: Record<string, string> = { ALMOCO: "Almoço", JANTAR: "Jantar" };

function fmtMoeda(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function CaixaDashboard() {
  const [restaurantes, setRestaurantes] = useState<RestauranteOpt[]>([]);
  const [restauranteFiltro, setRestauranteFiltro] = useState("");
  const [conferencias, setConferencias] = useState<Conferencia[]>([]);
  const [loading, setLoading] = useState(true);
  const [showShare, setShowShare] = useState(false);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/restaurantes").then((r) => r.json()).then((d: RestauranteOpt[]) => setRestaurantes(Array.isArray(d) ? d : []));
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    const qs = restauranteFiltro ? `?restaurante=${encodeURIComponent(restauranteFiltro)}` : "";
    fetch(`/api/caixa/conferencias${qs}`)
      .then((r) => r.json())
      .then((d) => setConferencias(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [restauranteFiltro]);

  useEffect(load, [load]);

  const getShareUrl = (nomeRestaurante: string) =>
    typeof window !== "undefined" ? `${window.location.origin}/conferencia-caixa?restaurante=${encodeURIComponent(nomeRestaurante)}` : "";

  const copyLink = (nomeRestaurante: string) => {
    navigator.clipboard.writeText(getShareUrl(nomeRestaurante));
    setCopiedLink(nomeRestaurante);
    setTimeout(() => setCopiedLink(null), 2500);
  };

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Conferência de Caixa</h1>
            <p className="text-gray-500 text-sm">{conferencias.length} conferência(s)</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
              value={restauranteFiltro}
              onChange={(e) => setRestauranteFiltro(e.target.value)}
            >
              <option value="">Todas as unidades</option>
              {restaurantes.map((r) => <option key={r.id} value={r.nome}>{r.nome}</option>)}
            </select>
            <button
              onClick={() => setShowShare(true)}
              disabled={restaurantes.length === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border-2 border-dashed border-teal-200 text-teal-700 text-sm font-medium hover:border-teal-400 hover:bg-teal-50 disabled:opacity-40 disabled:pointer-events-none transition-colors"
            >
              <Share2 size={14} /> Compartilhar link
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {loading ? (
          <div className="flex items-center justify-center h-48 text-gray-400">
            <Loader2 size={24} className="animate-spin mr-2" /> Carregando...
          </div>
        ) : conferencias.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <ClipboardList size={32} className="mx-auto mb-2 text-gray-300" />
            <p className="font-medium">Nenhuma conferência registrada ainda.</p>
            <p className="text-sm mt-1">Compartilhe o link com os operadores pra começar.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
            {conferencias.map((c) => {
              const quebraDinheiro = c.saldoFinalDinheiroConferido;
              return (
                <Link
                  key={c.id}
                  href={`/caixa/${c.id}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${c.status === "ABERTO" ? "bg-amber-50 text-amber-600" : "bg-gray-100 text-gray-500"}`}>
                    {c.status === "ABERTO" ? <LockOpen size={16} /> : <Lock size={16} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900 truncate">{c.restaurante} · {TURNO_LABEL[c.turno]}</p>
                    <p className="text-xs text-gray-400">
                      {new Date(c.data + "T12:00:00").toLocaleDateString("pt-BR")}
                      {c.responsavelAbertura ? ` · ${c.responsavelAbertura}` : ""}
                    </p>
                  </div>
                  <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${c.status === "ABERTO" ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-600"}`}>
                    {c.status === "ABERTO" ? "Em andamento" : "Fechado"}
                  </span>
                  {quebraDinheiro != null && (
                    <span className="text-xs text-gray-400 shrink-0 hidden sm:inline">{fmtMoeda(quebraDinheiro)}</span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {showShare && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Link da conferência de caixa</h3>
                <p className="text-xs text-gray-400 mt-0.5">Envie pro operador da unidade — não precisa de login</p>
              </div>
              <button onClick={() => setShowShare(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-5 space-y-2">
              {restaurantes.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">Nenhum restaurante cadastrado.</p>
              ) : (
                (restauranteFiltro ? restaurantes.filter((r) => r.nome === restauranteFiltro) : restaurantes).map((r) => (
                  <div key={r.id} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900">{r.nome}</p>
                      <p className="text-xs text-gray-400 truncate font-mono">{getShareUrl(r.nome)}</p>
                    </div>
                    <button
                      onClick={() => copyLink(r.nome)}
                      className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        copiedLink === r.nome ? "bg-green-500 text-white" : "bg-teal-600 text-white hover:bg-teal-700"
                      }`}
                    >
                      {copiedLink === r.nome ? <><CheckCheck size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
