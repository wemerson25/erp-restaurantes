"use client";
import { useState, useCallback, useEffect } from "react";
import {
  RefreshCw, Plus, Trash2, ChevronDown, ChevronUp,
  Check, Loader2, X, Store, CheckSquare, Square, Tag,
  Pencil, RotateCcw, Settings2, Ban, FileText, AlertTriangle, Boxes,
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

type Instancia = {
  id: string;
  restaurante: string;
  setor: string;
  metaSemanal: number;
  qtdPorPacote: number;
  ativo: boolean;
};

type ProdutoCatalogo = {
  nome: string;
  categoria: string;
  unidade: string;
  descricao: string;
  pedidoAgregado: boolean;
  ordemCategoria: number;
  instancias: Instancia[];
};

type Fornecedor = { id: string; nome: string; ativo: number; ordem: number; aviso: string | null };

// ─── Constants ────────────────────────────────────────────────────────────────

const RESTAURANTES = [
  "Ykedin Jacobina",
  "Ykedin Capim Grosso",
  "Deck Steakhouse",
  "Depósito",
];

const SETORES = ["Geral", "Cozinha", "Atendimento", "Sushibar", "Bar", "Limpeza"];

// ─── Main Component ───────────────────────────────────────────────────────────

export function CatalogoTab() {
  const [catalogo, setCatalogo] = useState<ProdutoCatalogo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [addModal, setAddModal] = useState<{ nome: string; categoria: string; unidade: string } | null>(null);
  const [newProductModal, setNewProductModal] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCat, setBulkCat] = useState("");
  const [bulkSaving, setBulkSaving] = useState(false);
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([]);
  const [manageFornModal, setManageFornModal] = useState(false);
  const [desativarCatModal, setDesativarCatModal] = useState(false);

  const fornecedoresAtivos = fornecedores.filter((f) => f.ativo).map((f) => f.nome);

  const loadFornecedores = useCallback(() => {
    fetch("/api/compras/fornecedores")
      .then((r) => r.json())
      .then((d: Fornecedor[]) => {
        setFornecedores(Array.isArray(d) ? d : []);
        setBulkCat((prev) => prev || d.find((f) => f.ativo)?.nome || "");
      });
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    fetch("/api/compras/catalogo")
      .then((r) => r.json())
      .then((d) => setCatalogo(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(load, [load]);
  useEffect(loadFornecedores, [loadFornecedores]);

  const sync = async () => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const res = await fetch("/api/compras/catalogo/sync", { method: "POST" });
      const data = await res.json();
      setSyncMsg(`${data.inserted} itens inseridos · ${data.deduped} duplicatas removidas`);
      load();
    } finally {
      setSyncing(false);
    }
  };

  const toggleExpand = (nome: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(nome)) next.delete(nome);
      else next.add(nome);
      return next;
    });
  };

  const updateCategoria = async (produto: ProdutoCatalogo, cat: string) => {
    const firstId = produto.instancias[0]?.id;
    if (!firstId) return;
    // Atualiza estado local imediatamente — sem reload
    setCatalogo((prev) =>
      prev.map((p) => p.nome === produto.nome ? { ...p, categoria: cat } : p),
    );
    fetch(`/api/compras/catalogo/${firstId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoria: cat }),
    }).catch(() => {});
  };

  const updateMeta = async (id: string, meta: number) => {
    // Atualiza estado local imediatamente — sem reload
    setCatalogo((prev) =>
      prev.map((p) => ({
        ...p,
        instancias: p.instancias.map((i) => i.id === id ? { ...i, metaSemanal: meta } : i),
      })),
    );
    fetch(`/api/compras/catalogo/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metaSemanal: meta }),
    }).catch(() => {});
  };

  const removeInstancia = async (id: string) => {
    if (!confirm("Desativar este item nesta loja/setor? Ele deixa de aparecer na contagem, mas pode ser reativado depois.")) return;
    // Atualiza estado local imediatamente
    setCatalogo((prev) =>
      prev.map((p) => ({
        ...p,
        instancias: p.instancias.map((i) => i.id === id ? { ...i, ativo: false } : i),
      })),
    );
    await fetch(`/api/compras/catalogo/${id}`, { method: "DELETE" });
  };

  const reativarInstancia = async (id: string) => {
    setCatalogo((prev) =>
      prev.map((p) => ({
        ...p,
        instancias: p.instancias.map((i) => i.id === id ? { ...i, ativo: true } : i),
      })),
    );
    await fetch(`/api/compras/catalogo/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: true }),
    }).catch(() => {});
  };

  const updateNome = async (produto: ProdutoCatalogo, novoNome: string) => {
    const firstId = produto.instancias[0]?.id;
    if (!firstId || !novoNome.trim() || novoNome.trim() === produto.nome) return;
    setCatalogo((prev) =>
      prev.map((p) => p.nome === produto.nome ? { ...p, nome: novoNome.trim() } : p),
    );
    await fetch(`/api/compras/catalogo/${firstId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: novoNome.trim() }),
    }).catch(() => {});
  };

  const updateDescricao = async (produto: ProdutoCatalogo, descricao: string) => {
    const firstId = produto.instancias[0]?.id;
    if (!firstId) return;
    setCatalogo((prev) =>
      prev.map((p) => p.nome === produto.nome ? { ...p, descricao } : p),
    );
    await fetch(`/api/compras/catalogo/${firstId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ descricao }),
    }).catch(() => {});
  };

  const togglePedidoAgregado = async (produto: ProdutoCatalogo) => {
    const firstId = produto.instancias[0]?.id;
    if (!firstId) return;
    const novoValor = !produto.pedidoAgregado;
    setCatalogo((prev) =>
      prev.map((p) => p.nome === produto.nome ? { ...p, pedidoAgregado: novoValor } : p),
    );
    await fetch(`/api/compras/catalogo/${firstId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pedidoAgregado: novoValor }),
    }).catch(() => {});
  };

  const toggleSelection = (nome: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(nome)) next.delete(nome);
      else next.add(nome);
      return next;
    });
  };

  const toggleSelectAll = (nomes: string[]) => {
    setSelected((prev) => {
      const allSelected = nomes.every((n) => prev.has(n));
      const next = new Set(prev);
      if (allSelected) nomes.forEach((n) => next.delete(n));
      else nomes.forEach((n) => next.add(n));
      return next;
    });
  };

  const exitSelection = () => {
    setSelectionMode(false);
    setSelected(new Set());
  };

  const applyBulkCategoria = async () => {
    if (selected.size === 0) return;
    setBulkSaving(true);
    const produtosSelecionados = catalogo.filter((p) => selected.has(p.nome));
    // Atualiza estado local imediatamente
    setCatalogo((prev) =>
      prev.map((p) => selected.has(p.nome) ? { ...p, categoria: bulkCat } : p),
    );
    // Envia PATCHes em paralelo (um por produto, usando o primeiro id de cada)
    await Promise.all(
      produtosSelecionados.map((p) => {
        const id = p.instancias[0]?.id;
        if (!id) return Promise.resolve();
        return fetch(`/api/compras/catalogo/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ categoria: bulkCat }),
        }).catch(() => {});
      }),
    );
    setBulkSaving(false);
    exitSelection();
  };

  const desativarCategoriaNaLoja = async (categoria: string, restaurante: string) => {
    const ids: string[] = [];
    for (const p of catalogo) {
      if (p.categoria !== categoria) continue;
      for (const inst of p.instancias) {
        if (inst.restaurante === restaurante && inst.ativo) ids.push(inst.id);
      }
    }
    if (ids.length === 0) return 0;
    setCatalogo((prev) =>
      prev.map((p) => ({
        ...p,
        instancias: p.instancias.map((i) => ids.includes(i.id) ? { ...i, ativo: false } : i),
      })),
    );
    await Promise.all(ids.map((id) => fetch(`/api/compras/catalogo/${id}`, { method: "DELETE" }).catch(() => {})));
    return ids.length;
  };

  const filtrado = catalogo.filter((p) =>
    p.nome.toLowerCase().includes(busca.toLowerCase()) ||
    p.categoria.toLowerCase().includes(busca.toLowerCase()),
  );

  // Group by categoria for display
  const grupos = filtrado.reduce<Record<string, ProdutoCatalogo[]>>((acc, p) => {
    const cat = p.categoria || "OUTROS";
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(p);
    return acc;
  }, {});

  const catOrdenadas = Object.keys(grupos).sort((a, b) => {
    const oa = (filtrado.find((p) => p.categoria === a)?.ordemCategoria ?? 99);
    const ob = (filtrado.find((p) => p.categoria === b)?.ordemCategoria ?? 99);
    return oa - ob || a.localeCompare(b);
  });

  return (
    <div>
      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-5 flex-wrap">
        <input
          type="search"
          placeholder="Buscar produto ou fornecedor..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="flex-1 min-w-[180px] border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          onClick={() => { setSelectionMode((v) => !v); setSelected(new Set()); }}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
            selectionMode
              ? "bg-amber-100 border-amber-400 text-amber-800"
              : "border-gray-200 text-gray-700 hover:bg-gray-50"
          }`}
        >
          <CheckSquare size={15} /> Selecionar
        </button>
        <button
          onClick={() => setNewProductModal(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          <Plus size={15} /> Novo Produto
        </button>
        <button
          onClick={() => setManageFornModal(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          <Settings2 size={15} /> Categorias/Fornecedores
        </button>
        <button
          onClick={() => setDesativarCatModal(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          <Ban size={15} /> Desativar categoria numa loja
        </button>
        <button
          onClick={sync}
          disabled={syncing}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-60 transition-colors"
        >
          {syncing ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
          Sincronizar Catálogo
        </button>
      </div>

      {/* Barra de ação em massa */}
      {selectionMode && (
        <div className="mb-4 flex items-center gap-3 flex-wrap px-4 py-3 bg-amber-50 border border-amber-200 rounded-xl">
          <span className="text-sm font-semibold text-amber-800">
            {selected.size === 0 ? "Selecione produtos abaixo" : `${selected.size} produto${selected.size !== 1 ? "s" : ""} selecionado${selected.size !== 1 ? "s" : ""}`}
          </span>
          {selected.size > 0 && (
            <>
              <div className="flex items-center gap-2 ml-auto">
                <Tag size={14} className="text-amber-600 shrink-0" />
                <span className="text-sm text-amber-700 font-medium whitespace-nowrap">Mover para:</span>
                <select
                  value={bulkCat}
                  onChange={(e) => setBulkCat(e.target.value)}
                  className="border border-amber-300 rounded-lg px-2 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-700"
                >
                  {fornecedoresAtivos.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button
                  onClick={applyBulkCategoria}
                  disabled={bulkSaving}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 disabled:opacity-60 transition-colors"
                >
                  {bulkSaving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                  Aplicar
                </button>
              </div>
            </>
          )}
          <button onClick={exitSelection} className="text-amber-600 hover:text-amber-800 transition-colors ml-1">
            <X size={16} />
          </button>
        </div>
      )}

      {syncMsg && (
        <div className="mb-4 flex items-center gap-2 px-4 py-2.5 bg-green-50 border border-green-200 rounded-lg text-sm text-green-700">
          <Check size={15} /> {syncMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-48 text-gray-400">
          <Loader2 size={24} className="animate-spin mr-2" /> Carregando catálogo...
        </div>
      ) : filtrado.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p className="font-medium">Nenhum produto encontrado.</p>
          <p className="text-sm mt-1">Use "Sincronizar Catálogo" para importar os produtos cadastrados.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {catOrdenadas.map((cat) => (
            <div key={cat}>
              <div className="flex items-center gap-2 mb-2 px-1">
                {selectionMode && (
                  <button
                    onClick={() => toggleSelectAll(grupos[cat].map((p) => p.nome))}
                    className="text-gray-300 hover:text-amber-500 transition-colors"
                    title="Selecionar todos desta categoria"
                  >
                    {grupos[cat].every((p) => selected.has(p.nome))
                      ? <CheckSquare size={14} className="text-amber-500" />
                      : <Square size={14} />}
                  </button>
                )}
                <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                  {cat}
                </h3>
              </div>
              <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
                {grupos[cat].map((produto) => (
                  <ProdutoCard
                    key={produto.nome}
                    produto={produto}
                    fornecedores={fornecedoresAtivos}
                    expanded={expanded.has(produto.nome)}
                    onToggle={() => toggleExpand(produto.nome)}
                    onCategoriaChange={(cat) => updateCategoria(produto, cat)}
                    onMetaChange={updateMeta}
                    onRemoveInstancia={removeInstancia}
                    onReativarInstancia={reativarInstancia}
                    onNomeChange={(nome) => updateNome(produto, nome)}
                    onDescricaoChange={(desc) => updateDescricao(produto, desc)}
                    onTogglePedidoAgregado={() => togglePedidoAgregado(produto)}
                    onAddInstancia={() => setAddModal({
                      nome: produto.nome,
                      categoria: produto.categoria,
                      unidade: produto.unidade,
                    })}
                    selectionMode={selectionMode}
                    isSelected={selected.has(produto.nome)}
                    onToggleSelect={() => toggleSelection(produto.nome)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add instance modal */}
      {addModal && (
        <AddInstanciaModal
          nome={addModal.nome}
          categoria={addModal.categoria}
          unidade={addModal.unidade}
          onClose={() => setAddModal(null)}
          onSaved={() => { setAddModal(null); load(); }}
        />
      )}

      {/* New product modal */}
      {newProductModal && (
        <NovoProductModal
          fornecedores={fornecedoresAtivos}
          onClose={() => setNewProductModal(false)}
          onSaved={() => { setNewProductModal(false); load(); }}
        />
      )}

      {/* Manage fornecedores/categorias modal */}
      {manageFornModal && (
        <FornecedoresModal
          fornecedores={fornecedores}
          onClose={() => setManageFornModal(false)}
          onChanged={loadFornecedores}
        />
      )}

      {/* Deactivate category in a specific store modal */}
      {desativarCatModal && (
        <DesativarCategoriaModal
          categorias={[...new Set(catalogo.map((p) => p.categoria))].sort()}
          restaurantes={RESTAURANTES}
          onClose={() => setDesativarCatModal(false)}
          onConfirm={async (cat, rest) => {
            const n = await desativarCategoriaNaLoja(cat, rest);
            setDesativarCatModal(false);
            setSyncMsg(n > 0 ? `${n} item${n !== 1 ? "s" : ""} desativado${n !== 1 ? "s" : ""} em ${rest}` : "Nenhum item ativo encontrado para essa combinação.");
          }}
        />
      )}
    </div>
  );
}

// ─── ProdutoCard ──────────────────────────────────────────────────────────────

function ProdutoCard({
  produto, fornecedores, expanded, onToggle, onCategoriaChange,
  onMetaChange, onRemoveInstancia, onReativarInstancia,
  onNomeChange, onDescricaoChange, onTogglePedidoAgregado, onAddInstancia,
  selectionMode, isSelected, onToggleSelect,
}: {
  produto: ProdutoCatalogo;
  fornecedores: string[];
  expanded: boolean;
  onToggle: () => void;
  onCategoriaChange: (cat: string) => void;
  onMetaChange: (id: string, meta: number) => Promise<void>;
  onRemoveInstancia: (id: string) => void;
  onReativarInstancia: (id: string) => void;
  onNomeChange: (nome: string) => void;
  onDescricaoChange: (descricao: string) => void;
  onTogglePedidoAgregado: () => void;
  onAddInstancia: () => void;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: () => void;
}) {
  const [savingMeta, setSavingMeta] = useState<string | null>(null);
  const [localMetas, setLocalMetas] = useState<Record<string, string>>({});
  const [editingNome, setEditingNome] = useState(false);
  const [nomeInput, setNomeInput] = useState(produto.nome);
  const [editingDesc, setEditingDesc] = useState(false);
  const [descInput, setDescInput] = useState(produto.descricao);

  const ativos = produto.instancias.filter((i) => i.ativo);
  const inativos = produto.instancias.filter((i) => !i.ativo);

  const handleMetaBlur = async (inst: Instancia) => {
    const raw = localMetas[inst.id];
    if (raw === undefined) return;
    const val = Number(raw);
    if (isNaN(val)) return;
    setSavingMeta(inst.id);
    await onMetaChange(inst.id, val);
    setSavingMeta(null);
    setLocalMetas((prev) => { const n = { ...prev }; delete n[inst.id]; return n; });
  };

  const salvarNome = () => {
    setEditingNome(false);
    if (nomeInput.trim() && nomeInput.trim() !== produto.nome) onNomeChange(nomeInput.trim());
    else setNomeInput(produto.nome);
  };

  const salvarDesc = () => {
    setEditingDesc(false);
    if (descInput !== produto.descricao) onDescricaoChange(descInput);
  };

  return (
    <div className={isSelected ? "bg-amber-50" : undefined}>
      {/* Header row */}
      <div
        className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-amber-50/60 transition-colors"
        onClick={selectionMode ? onToggleSelect : onToggle}
      >
        {selectionMode && (
          <div onClick={(e) => { e.stopPropagation(); onToggleSelect?.(); }}>
            {isSelected
              ? <CheckSquare size={17} className="text-amber-500 shrink-0" />
              : <Square size={17} className="text-gray-300 shrink-0" />}
          </div>
        )}

        <div className="flex-1 min-w-0">
          {editingNome ? (
            <input
              autoFocus
              value={nomeInput}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setNomeInput(e.target.value)}
              onBlur={salvarNome}
              onKeyDown={(e) => { if (e.key === "Enter") salvarNome(); if (e.key === "Escape") { setNomeInput(produto.nome); setEditingNome(false); } }}
              className="w-full border border-amber-300 rounded-md px-2 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-medium text-gray-900 truncate">{produto.nome}</p>
              <button
                onClick={(e) => { e.stopPropagation(); setEditingNome(true); }}
                className="text-gray-300 hover:text-amber-500 transition-colors shrink-0"
                title="Editar nome"
              >
                <Pencil size={12} />
              </button>
              {inativos.length > 0 && (
                <span className="text-[10px] font-semibold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full shrink-0">
                  {inativos.length} inativo{inativos.length !== 1 ? "s" : ""}
                </span>
              )}
            </div>
          )}
          <p className="text-xs text-gray-400 truncate">
            {ativos.length} loja{ativos.length !== 1 ? "s" : ""} · {produto.unidade}
            {produto.descricao && !editingNome && <span className="text-gray-400"> · {produto.descricao}</span>}
          </p>
        </div>

        {/* Fornecedor / categoria selector */}
        <div onClick={(e) => e.stopPropagation()}>
          <select
            value={produto.categoria}
            onChange={(e) => onCategoriaChange(e.target.value)}
            className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-gray-600"
          >
            {fornecedores.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
            {!fornecedores.includes(produto.categoria) && (
              <option value={produto.categoria}>{produto.categoria}</option>
            )}
          </select>
        </div>

        <div className="flex items-center gap-1 text-gray-400">
          <Store size={13} />
          <span className="text-xs">{ativos.length}</span>
          {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </div>
      </div>

      {/* Expanded instances */}
      {expanded && (
        <div className="bg-gray-50 border-t border-gray-100">
          {/* Descrição */}
          <div className="px-6 py-2.5 border-b border-gray-100">
            {editingDesc ? (
              <input
                autoFocus
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                onBlur={salvarDesc}
                onKeyDown={(e) => { if (e.key === "Enter") salvarDesc(); if (e.key === "Escape") { setDescInput(produto.descricao); setEditingDesc(false); } }}
                placeholder="Ex: sempre comprar a marca X"
                className="w-full border border-amber-300 rounded-md px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            ) : (
              <button
                onClick={() => setEditingDesc(true)}
                className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-amber-600 transition-colors w-full text-left"
              >
                <FileText size={12} className="shrink-0" />
                {produto.descricao || "Adicionar descrição/observação"}
              </button>
            )}
          </div>

          {/* Pedido agregado (15 dias, soma entre lojas) */}
          <div className="px-6 py-2.5 border-b border-gray-100">
            <button
              onClick={onTogglePedidoAgregado}
              className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors ${
                produto.pedidoAgregado
                  ? "bg-purple-100 text-purple-700 hover:bg-purple-200"
                  : "bg-gray-100 text-gray-400 hover:bg-gray-200"
              }`}
            >
              <Boxes size={12} className="shrink-0" />
              {produto.pedidoAgregado ? "No pedido agregado (15 dias)" : "Adicionar ao pedido agregado (15 dias)"}
            </button>
          </div>

          {produto.instancias.map((inst) => (
            <div
              key={inst.id}
              className={`flex items-center gap-3 px-6 py-2.5 border-b border-gray-100 last:border-b-0 ${!inst.ativo ? "opacity-50" : ""}`}
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800">{inst.restaurante}</p>
                <p className="text-xs text-gray-400">{inst.setor}{!inst.ativo && " · inativo nesta loja"}</p>
              </div>

              {inst.ativo && (
                <div className="flex items-center gap-1.5">
                  <label className="text-xs text-gray-400 whitespace-nowrap">Meta/sem:</label>
                  <input
                    type="number"
                    min={0}
                    className="w-16 text-center border border-gray-200 rounded-md px-1.5 py-1 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                    value={localMetas[inst.id] !== undefined ? localMetas[inst.id] : inst.metaSemanal}
                    onChange={(e) => setLocalMetas((prev) => ({ ...prev, [inst.id]: e.target.value }))}
                    onBlur={() => handleMetaBlur(inst)}
                  />
                  {savingMeta === inst.id && <Loader2 size={12} className="animate-spin text-amber-500" />}
                </div>
              )}

              {inst.ativo ? (
                <button
                  onClick={() => onRemoveInstancia(inst.id)}
                  className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 transition-colors"
                  title="Desativar nesta loja/setor"
                >
                  <Trash2 size={13} />
                </button>
              ) : (
                <button
                  onClick={() => onReativarInstancia(inst.id)}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg text-green-600 hover:bg-green-50 transition-colors text-xs font-medium"
                  title="Reativar nesta loja/setor"
                >
                  <RotateCcw size={13} /> Reativar
                </button>
              )}
            </div>
          ))}

          {/* Add to store-sector */}
          <div className="px-6 py-2.5">
            <button
              onClick={onAddInstancia}
              className="flex items-center gap-1.5 text-xs text-amber-600 hover:text-amber-700 font-medium transition-colors"
            >
              <Plus size={13} /> Adicionar em outra loja/setor
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── AddInstanciaModal ────────────────────────────────────────────────────────

function AddInstanciaModal({
  nome, categoria, unidade, onClose, onSaved,
}: {
  nome: string;
  categoria: string;
  unidade: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [restaurante, setRestaurante] = useState(RESTAURANTES[0]);
  const [setor, setSetor] = useState("Geral");
  const [meta, setMeta] = useState("0");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    const res = await fetch("/api/compras/catalogo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome, categoria, unidade, restaurante, setor, metaSemanal: Number(meta) }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error ?? "Erro ao salvar");
      return;
    }
    onSaved();
  };

  return (
    <Modal title={`Adicionar "${nome}" em loja/setor`} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Restaurante</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            value={restaurante}
            onChange={(e) => setRestaurante(e.target.value)}
          >
            {RESTAURANTES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Setor</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            value={setor}
            onChange={(e) => setSetor(e.target.value)}
          >
            {SETORES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Meta semanal</label>
          <input
            type="number"
            min={0}
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            value={meta}
            onChange={(e) => setMeta(e.target.value)}
          />
        </div>
        {err && <p className="text-sm text-red-500">{err}</p>}
      </div>
      <ModalFooter onClose={onClose} onSave={save} saving={saving} label="Adicionar" />
    </Modal>
  );
}

// ─── NovoProductModal ─────────────────────────────────────────────────────────

// lojas → { restaurante → { setor → meta } }
type LojaSetores = Record<string, Record<string, string>>;

function NovoProductModal({ fornecedores, onClose, onSaved }: { fornecedores: string[]; onClose: () => void; onSaved: () => void }) {
  const [nome, setNome] = useState("");
  const [categoria, setCategoria] = useState(fornecedores[0] ?? "OUTROS");
  const [unidade, setUnidade] = useState("un");
  const [lojas, setLojas] = useState<LojaSetores>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleLoja = (r: string) => {
    setLojas((prev) => {
      const next = { ...prev };
      if (next[r]) delete next[r];
      else next[r] = { Geral: "0" };
      return next;
    });
  };

  const toggleSetor = (r: string, s: string) => {
    setLojas((prev) => {
      const setores = { ...prev[r] };
      if (setores[s]) delete setores[s];
      else setores[s] = "0";
      return { ...prev, [r]: setores };
    });
  };

  const setMeta = (r: string, s: string, val: string) => {
    setLojas((prev) => ({ ...prev, [r]: { ...prev[r], [s]: val } }));
  };

  const save = async () => {
    if (!nome.trim()) { setErr("Nome é obrigatório"); return; }
    const linhas: { restaurante: string; setor: string; meta: number }[] = [];
    for (const [restaurante, setores] of Object.entries(lojas)) {
      for (const [setor, meta] of Object.entries(setores)) {
        linhas.push({ restaurante, setor, meta: Number(meta) });
      }
    }
    if (linhas.length === 0) { setErr("Selecione ao menos uma loja e um setor"); return; }
    setSaving(true);
    setErr(null);

    const results = await Promise.all(
      linhas.map((l) =>
        fetch("/api/compras/catalogo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nome: nome.trim(), categoria, unidade, ...l, metaSemanal: l.meta }),
        })
      )
    );

    setSaving(false);
    const failed = results.find((r) => !r.ok);
    if (failed) {
      const data = await failed.json();
      setErr(data.error ?? "Erro ao salvar");
      return;
    }
    onSaved();
  };

  return (
    <Modal title="Novo Produto" onClose={onClose}>
      <div className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
          <input
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Arroz japonês"
            autoFocus
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Fornecedor</label>
            <select
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              {fornecedores.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Unidade</label>
            <input
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              value={unidade}
              onChange={(e) => setUnidade(e.target.value)}
              placeholder="kg, un, cx..."
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-600 mb-2">Lojas e Setores *</label>
          <div className="space-y-2">
            {RESTAURANTES.map((r) => {
              const lojaAtiva = !!lojas[r];
              return (
                <div key={r} className={`rounded-lg border transition-colors ${lojaAtiva ? "border-amber-400 bg-amber-50" : "border-gray-200 bg-white"}`}>
                  {/* Loja header */}
                  <label className="flex items-center gap-3 px-3 py-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={lojaAtiva}
                      onChange={() => toggleLoja(r)}
                      className="w-4 h-4 rounded accent-amber-500 shrink-0"
                    />
                    <span className="text-sm font-medium text-gray-800">{r}</span>
                  </label>

                  {/* Setores quando loja ativa */}
                  {lojaAtiva && (
                    <div className="px-3 pb-3 space-y-1.5">
                      {SETORES.map((s) => {
                        const setorAtivo = s in lojas[r];
                        return (
                          <div key={s} className={`rounded-md border ${setorAtivo ? "border-amber-300 bg-white" : "border-gray-100 bg-gray-50"}`}>
                            <label className="flex items-center gap-2.5 px-2.5 py-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={setorAtivo}
                                onChange={() => toggleSetor(r, s)}
                                className="w-3.5 h-3.5 rounded accent-amber-500 shrink-0"
                              />
                              <span className="text-xs font-medium text-gray-700 flex-1">{s}</span>
                              {setorAtivo && (
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs text-gray-400">Meta/sem:</span>
                                  <input
                                    type="number"
                                    min={0}
                                    className="w-14 text-center border border-gray-200 rounded px-1 py-0.5 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                                    value={lojas[r][s]}
                                    onChange={(e) => setMeta(r, s, e.target.value)}
                                    onClick={(e) => e.preventDefault()}
                                  />
                                </div>
                              )}
                            </label>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {err && <p className="text-sm text-red-500">{err}</p>}
      </div>
      <ModalFooter onClose={onClose} onSave={save} saving={saving} label="Criar" />
    </Modal>
  );
}

// ─── FornecedoresModal ────────────────────────────────────────────────────────

function FornecedoresModal({
  fornecedores, onClose, onChanged,
}: {
  fornecedores: Fornecedor[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [novoNome, setNovoNome] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [editingAvisoId, setEditingAvisoId] = useState<string | null>(null);
  const [avisoValue, setAvisoValue] = useState("");

  const criar = async () => {
    if (!novoNome.trim()) return;
    setSaving(true);
    setErr(null);
    const res = await fetch("/api/compras/fornecedores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: novoNome }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json();
      setErr(data.error ?? "Erro ao criar");
      return;
    }
    setNovoNome("");
    onChanged();
  };

  const salvarEdicao = async (id: string) => {
    setEditingId(null);
    if (!editValue.trim()) return;
    await fetch(`/api/compras/fornecedores/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: editValue.trim() }),
    });
    onChanged();
  };

  const toggleAtivo = async (f: Fornecedor) => {
    await fetch(`/api/compras/fornecedores/${f.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: !f.ativo }),
    });
    onChanged();
  };

  const salvarAviso = async (id: string) => {
    setEditingAvisoId(null);
    await fetch(`/api/compras/fornecedores/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aviso: avisoValue }),
    });
    onChanged();
  };

  return (
    <Modal title="Categorias / Fornecedores" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-gray-500">
          Renomear afeta todos os produtos que usam essa categoria/fornecedor. Desativar só tira da lista de novos produtos — os já cadastrados continuam como estão.
        </p>
        <div className="flex gap-2">
          <input
            value={novoNome}
            onChange={(e) => setNovoNome(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && criar()}
            placeholder="Novo fornecedor/categoria"
            className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            onClick={criar}
            disabled={saving || !novoNome.trim()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          </button>
        </div>
        {err && <p className="text-xs text-red-500">{err}</p>}

        <div className="space-y-1.5 max-h-96 overflow-y-auto">
          {fornecedores.map((f) => (
            <div key={f.id} className={`px-3 py-2 rounded-lg border ${f.ativo ? "border-gray-200" : "border-gray-100 bg-gray-50"}`}>
              <div className="flex items-center gap-2">
                {editingId === f.id ? (
                  <input
                    autoFocus
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onBlur={() => salvarEdicao(f.id)}
                    onKeyDown={(e) => e.key === "Enter" && salvarEdicao(f.id)}
                    className="flex-1 border border-amber-300 rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                ) : (
                  <span className={`flex-1 text-sm ${f.ativo ? "text-gray-800" : "text-gray-400 line-through"}`}>{f.nome}</span>
                )}
                <button
                  onClick={() => { setEditingId(f.id); setEditValue(f.nome); }}
                  className="text-gray-300 hover:text-amber-500 transition-colors"
                  title="Renomear"
                >
                  <Pencil size={13} />
                </button>
                <button
                  onClick={() => { setEditingAvisoId(f.id); setAvisoValue(f.aviso ?? ""); }}
                  className={`transition-colors ${f.aviso ? "text-amber-500" : "text-gray-300 hover:text-amber-500"}`}
                  title="Aviso exibido abaixo da categoria na contagem e na impressão"
                >
                  <AlertTriangle size={13} />
                </button>
                <button
                  onClick={() => toggleAtivo(f)}
                  className={`text-xs font-medium px-2 py-1 rounded-md transition-colors ${
                    f.ativo ? "text-red-500 hover:bg-red-50" : "text-green-600 hover:bg-green-50"
                  }`}
                >
                  {f.ativo ? "Desativar" : "Reativar"}
                </button>
              </div>
              {editingAvisoId === f.id ? (
                <input
                  autoFocus
                  value={avisoValue}
                  onChange={(e) => setAvisoValue(e.target.value)}
                  onBlur={() => salvarAviso(f.id)}
                  onKeyDown={(e) => e.key === "Enter" && salvarAviso(f.id)}
                  placeholder="Ex: conferir validade antes de contar"
                  className="w-full mt-1.5 border border-amber-300 rounded-md px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              ) : f.aviso ? (
                <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
                  <AlertTriangle size={11} className="shrink-0" /> {f.aviso}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end pt-4 border-t border-gray-100 mt-4">
        <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors">
          Fechar
        </button>
      </div>
    </Modal>
  );
}

// ─── DesativarCategoriaModal ──────────────────────────────────────────────────

function DesativarCategoriaModal({
  categorias, restaurantes, onClose, onConfirm,
}: {
  categorias: string[];
  restaurantes: string[];
  onClose: () => void;
  onConfirm: (categoria: string, restaurante: string) => Promise<void>;
}) {
  const [categoria, setCategoria] = useState(categorias[0] ?? "");
  const [restaurante, setRestaurante] = useState(restaurantes[0] ?? "");
  const [saving, setSaving] = useState(false);

  const confirmar = async () => {
    if (!categoria || !restaurante) return;
    if (!confirm(`Desativar todos os itens de "${categoria}" em "${restaurante}"? Eles somem da contagem dessa loja, mas podem ser reativados depois.`)) return;
    setSaving(true);
    await onConfirm(categoria, restaurante);
    setSaving(false);
  };

  return (
    <Modal title="Desativar categoria numa loja" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs text-gray-500">
          Desativa de uma vez todos os itens já cadastrados dessa categoria/fornecedor numa loja específica. Eles deixam de aparecer na contagem dessa loja, mas continuam ativos nas outras.
        </p>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Categoria / Fornecedor</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            value={categoria}
            onChange={(e) => setCategoria(e.target.value)}
          >
            {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Loja</label>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            value={restaurante}
            onChange={(e) => setRestaurante(e.target.value)}
          >
            {restaurantes.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>
      <ModalFooter onClose={onClose} onSave={confirmar} saving={saving} label="Desativar" />
    </Modal>
  );
}

// ─── Shared Modal Shell ───────────────────────────────────────────────────────

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors">
            <X size={16} />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

function ModalFooter({
  onClose, onSave, saving, label,
}: { onClose: () => void; onSave: () => void; saving: boolean; label: string }) {
  return (
    <div className="flex gap-3 justify-end pt-4 border-t border-gray-100 mt-4">
      <button onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors">
        Cancelar
      </button>
      <button
        onClick={onSave}
        disabled={saving}
        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-50 transition-colors"
      >
        {saving ? <><Loader2 size={14} className="animate-spin" /> Salvando...</> : <><Check size={14} /> {label}</>}
      </button>
    </div>
  );
}
