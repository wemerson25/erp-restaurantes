"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, X, Check, Loader2, ChefHat, RotateCcw } from "lucide-react";

type Prato = {
  id: string;
  nome: string;
  categoria: string;
  restaurante: string;
  tempoAlvoMinutos: number;
  ativo: number;
};

const emptyForm = { nome: "", categoria: "GERAL", restaurante: "", tempoAlvoMinutos: "10" };

export default function PratosPage() {
  const [pratos, setPratos] = useState<Prato[]>([]);
  const [loading, setLoading] = useState(true);
  const [restauranteFiltro, setRestauranteFiltro] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Prato | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch("/api/producao/pratos")
      .then((r) => r.json())
      .then((d) => setPratos(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);

  const restaurantes = Array.from(new Set(pratos.map((p) => p.restaurante).filter(Boolean)));
  const filtrados = pratos.filter((p) => (restauranteFiltro ? p.restaurante === restauranteFiltro : true));
  const grupos = filtrados.reduce<Record<string, Prato[]>>((acc, p) => {
    const cat = p.categoria || "GERAL";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  const openNew = () => {
    setEditing(null);
    setForm({ ...emptyForm, restaurante: restauranteFiltro || restaurantes[0] || "" });
    setErr(null);
    setModalOpen(true);
  };

  const openEdit = (p: Prato) => {
    setEditing(p);
    setForm({
      nome: p.nome,
      categoria: p.categoria,
      restaurante: p.restaurante,
      tempoAlvoMinutos: String(p.tempoAlvoMinutos),
    });
    setErr(null);
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.nome.trim()) { setErr("Nome é obrigatório"); return; }
    if (!form.restaurante.trim()) { setErr("Restaurante é obrigatório"); return; }
    setSaving(true);
    setErr(null);

    const payload = {
      nome: form.nome.trim(),
      categoria: form.categoria.trim() || "GERAL",
      restaurante: form.restaurante.trim(),
      tempoAlvoMinutos: Number(form.tempoAlvoMinutos) || 0,
    };

    const res = editing
      ? await fetch(`/api/producao/pratos/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      : await fetch("/api/producao/pratos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

    setSaving(false);
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error ?? "Erro ao salvar");
      return;
    }
    setModalOpen(false);
    load();
  };

  const desativar = async (p: Prato) => {
    if (!confirm(`Desativar "${p.nome}"? Ele deixa de aparecer no cronômetro, mas o histórico é mantido.`)) return;
    await fetch(`/api/producao/pratos/${p.id}`, { method: "DELETE" });
    load();
  };

  const reativar = async (p: Prato) => {
    await fetch(`/api/producao/pratos/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: true }),
    });
    load();
  };

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Cardápio</h1>
            <p className="text-gray-500 text-sm">{pratos.length} pratos cadastrados</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              value={restauranteFiltro}
              onChange={(e) => setRestauranteFiltro(e.target.value)}
            >
              <option value="">Todas as unidades</option>
              {restaurantes.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button
              onClick={openNew}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors"
            >
              <Plus size={15} /> Novo Prato
            </button>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {loading ? (
          <div className="flex items-center justify-center h-48 text-gray-400">
            <Loader2 size={24} className="animate-spin mr-2" /> Carregando cardápio...
          </div>
        ) : filtrados.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <ChefHat size={32} className="mx-auto mb-2 text-gray-300" />
            <p className="font-medium">Nenhum prato cadastrado ainda.</p>
            <p className="text-sm mt-1">Cadastre o cardápio do restaurante piloto pra começar a cronometrar.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.keys(grupos).sort().map((cat) => (
              <div key={cat}>
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 px-1">{cat}</h3>
                <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
                  {grupos[cat].map((p) => (
                    <div key={p.id} className={`flex items-center gap-3 px-4 py-3 ${!p.ativo ? "opacity-50" : ""}`}>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900 truncate">{p.nome}</p>
                        <p className="text-xs text-gray-400 truncate">
                          {p.restaurante} · meta {p.tempoAlvoMinutos}min{!p.ativo && " · inativo"}
                        </p>
                      </div>
                      {p.ativo ? (
                        <>
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-emerald-600 transition-colors"
                            title="Editar"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => desativar(p)}
                            className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 transition-colors"
                            title="Desativar"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      ) : (
                        <button
                          onClick={() => reativar(p)}
                          className="flex items-center gap-1 px-2 py-1 rounded-lg text-green-600 hover:bg-green-50 transition-colors text-xs font-medium"
                        >
                          <RotateCcw size={13} /> Reativar
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">{editing ? "Editar Prato" : "Novo Prato"}</h2>
              <button onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors">
                <X size={16} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input
                  autoFocus
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.nome}
                  onChange={(e) => setForm({ ...form, nome: e.target.value })}
                  placeholder="Ex: Picanha na chapa"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Restaurante *</label>
                <input
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={form.restaurante}
                  onChange={(e) => setForm({ ...form, restaurante: e.target.value })}
                  placeholder="Ex: Ykedin Jacobina"
                  list="restaurantes-list"
                />
                <datalist id="restaurantes-list">
                  {restaurantes.map((r) => <option key={r} value={r} />)}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
                  <input
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.categoria}
                    onChange={(e) => setForm({ ...form, categoria: e.target.value })}
                    placeholder="Ex: Grelhados"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Tempo alvo (min)</label>
                  <input
                    type="number"
                    min={0}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    value={form.tempoAlvoMinutos}
                    onChange={(e) => setForm({ ...form, tempoAlvoMinutos: e.target.value })}
                  />
                </div>
              </div>
              {err && <p className="text-sm text-red-500">{err}</p>}
            </div>
            <div className="flex gap-3 justify-end px-6 pb-5 pt-4 border-t border-gray-100">
              <button onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors">
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
              >
                {saving ? <><Loader2 size={14} className="animate-spin" /> Salvando...</> : <><Check size={14} /> {editing ? "Salvar" : "Criar"}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
