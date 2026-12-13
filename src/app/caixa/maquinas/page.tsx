"use client";
import { useEffect, useState, useCallback } from "react";
import { Loader2, Plus, CreditCard, Ban, RotateCcw } from "lucide-react";

type RestauranteOpt = { id: string; nome: string };
type Maquina = { id: string; restaurante: string; sn: string; apelido: string | null; ativo: number };

export default function MaquinasCartaoPage() {
  const [restaurantes, setRestaurantes] = useState<RestauranteOpt[]>([]);
  const [restaurante, setRestaurante] = useState("");
  const [maquinas, setMaquinas] = useState<Maquina[]>([]);
  const [loading, setLoading] = useState(true);
  const [sn, setSn] = useState("");
  const [apelido, setApelido] = useState("");
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    fetch("/api/restaurantes").then((r) => r.json()).then((d: RestauranteOpt[]) => {
      const lista = Array.isArray(d) ? d : [];
      setRestaurantes(lista);
      setRestaurante((cur) => cur || lista[0]?.nome || "");
    });
  }, []);

  const load = useCallback(() => {
    if (!restaurante) { setMaquinas([]); setLoading(false); return; }
    setLoading(true);
    fetch(`/api/caixa/maquinas?restaurante=${encodeURIComponent(restaurante)}`)
      .then((r) => r.json())
      .then((d) => setMaquinas(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [restaurante]);

  useEffect(load, [load]);

  const cadastrar = async () => {
    setErro("");
    if (!sn.trim()) { setErro("Informe o SN da máquina"); return; }
    setSaving(true);
    const res = await fetch("/api/caixa/maquinas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurante, sn: sn.trim(), apelido: apelido.trim() || null }),
    });
    setSaving(false);
    if (!res.ok) { const d = await res.json().catch(() => ({})); setErro(d.error ?? "Erro ao cadastrar"); return; }
    setSn(""); setApelido("");
    load();
  };

  const toggleAtivo = async (m: Maquina) => {
    await fetch(`/api/caixa/maquinas/${m.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: m.ativo ? 0 : 1 }),
    });
    load();
  };

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Máquinas de Cartão</h1>
            <p className="text-gray-500 text-sm">Cadastro por SN, usado na conciliação de fechamento</p>
          </div>
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 bg-white"
            value={restaurante}
            onChange={(e) => setRestaurante(e.target.value)}
          >
            {restaurantes.map((r) => <option key={r.id} value={r.nome}>{r.nome}</option>)}
          </select>
        </div>
      </div>

      <div className="p-4 sm:p-6 max-w-2xl">
        <div className="bg-white rounded-xl border border-gray-100 p-4 mb-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Cadastrar nova máquina</p>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              placeholder="Número de série (SN)" value={sn} onChange={(e) => setSn(e.target.value)}
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <input
              placeholder="Apelido (opcional)" value={apelido} onChange={(e) => setApelido(e.target.value)}
              className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
            <button
              onClick={cadastrar} disabled={saving || !restaurante}
              className="flex items-center justify-center gap-1.5 bg-teal-600 text-white rounded-lg px-4 py-2 text-sm font-semibold hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Cadastrar
            </button>
          </div>
          {erro && <p className="text-xs text-red-600 mt-2">{erro}</p>}
        </div>

        {loading ? (
          <div className="flex items-center justify-center h-32 text-gray-400">
            <Loader2 size={22} className="animate-spin mr-2" /> Carregando...
          </div>
        ) : maquinas.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <CreditCard size={28} className="mx-auto mb-2 text-gray-300" />
            <p className="font-medium text-sm">Nenhuma máquina cadastrada pra essa unidade.</p>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
            {maquinas.map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${m.ativo ? "bg-teal-50 text-teal-600" : "bg-gray-100 text-gray-400"}`}>
                  <CreditCard size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 truncate">{m.apelido || m.sn}</p>
                  <p className="text-xs text-gray-400 font-mono">SN {m.sn}</p>
                </div>
                <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${m.ativo ? "bg-teal-50 text-teal-700" : "bg-gray-100 text-gray-500"}`}>
                  {m.ativo ? "Ativa" : "Inativa"}
                </span>
                <button
                  onClick={() => toggleAtivo(m)}
                  className="text-gray-400 hover:text-gray-700 shrink-0"
                  title={m.ativo ? "Desativar" : "Reativar"}
                >
                  {m.ativo ? <Ban size={16} /> : <RotateCcw size={16} />}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
