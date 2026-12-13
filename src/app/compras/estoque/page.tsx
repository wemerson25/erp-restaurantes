"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import {
  ClipboardList, ShoppingCart, BarChart3, Settings2,
  ChevronLeft, ChevronRight, AlertTriangle, Check, Loader2,
  Plus, Pencil, Trash2, X, TrendingUp, TrendingDown, Minus,
  Share2, Copy, CheckCheck, MessageCircle, Send, ListPlus, Printer,
  Warehouse, ArrowRight, Boxes,
} from "lucide-react";
import { CatalogoTab } from "./CatalogoTab";
import {
  calcularPedido, getSemanaRef, formatarSemana, navegarSemana,
  calcularUsoReal, calcularMedias,
} from "@/lib/calculos-estoque";
import { buildContagemMsg, buildPedidoMsg } from "@/lib/whatsapp-templates";

const DEPOSITO = "Depósito";

// ─── Types ──────────────────────────────────────────────────────────────────

type Produto = {
  id: string; nome: string; categoria: string; unidade: string;
  quantidadeAtual: number; quantidadeMinima: number; descricao: string | null;
  metaSemanal: number; qtdPorPacote: number; ilimitado: number; pedidoAgregado: number;
  sacaThresholdCheia: number | null; sacaThresholdMeia: number | null;
  restaurante: string | null; ordemCategoria: number; ativo: number; setor: string;
};

type ContagemMap = Record<string, { qtdContada: number; qtdDeposito: number; naoPrecisa?: boolean }>;

type HistoricoProduto = {
  id: string; nome: string; unidade: string; categoria: string;
  metaSemanal: number;
  medias: { diaria: number; semanal: number; mensal: number };
  alerta: boolean;
  historicos: { semanaRef: string; estoqueInicial: number; comprasDia: number; contagemFim: number; usoReal: number }[];
};

type Tab = "contagem" | "pedidos" | "deposito" | "agregado" | "historico" | "produtos";

const emptyProduto = () => ({
  nome: "", categoria: "GERAL", unidade: "un",
  quantidadeAtual: 0, quantidadeMinima: 0,
  metaSemanal: 0, qtdPorPacote: 1, ilimitado: false,
  sacaThresholdCheia: "", sacaThresholdMeia: "",
  restaurante: "", ordemCategoria: 0, setor: "Geral",
});

// ─── Main Component ──────────────────────────────────────────────────────────

export default function EstoquePage() {
  const [tab, setTab] = useState<Tab>("contagem");
  const [produtos, setProdutos] = useState<Produto[]>([]);
  const [semana, setSemana] = useState(getSemanaRef());
  const [restaurante, setRestaurante] = useState("");
  const [loadingProd, setLoadingProd] = useState(true);

  const loadProdutos = useCallback(() => {
    setLoadingProd(true);
    fetch("/api/compras/estoque")
      .then((r) => r.json())
      .then((d) => setProdutos(Array.isArray(d) ? d : []))
      .finally(() => setLoadingProd(false));
  }, []);

  useEffect(loadProdutos, [loadProdutos]);

  // All distinct restaurante values from products
  const restaurantes = Array.from(new Set(produtos.map((p) => p.restaurante ?? "").filter(Boolean)));

  const tabBtns: { key: Tab; label: string; icon: React.ElementType }[] = [
    { key: "contagem", label: "Contagem", icon: ClipboardList },
    { key: "pedidos",  label: "Pedidos",  icon: ShoppingCart },
    { key: "deposito", label: "Depósito", icon: Warehouse },
    { key: "agregado", label: "Pedido Agregado", icon: Boxes },
    { key: "historico", label: "Histórico", icon: BarChart3 },
    { key: "produtos",  label: "Produtos",  icon: Settings2 },
  ];

  const produtosFiltrados = restaurante
    ? produtos.filter((p) => p.restaurante === restaurante)
    : produtos;

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      {/* Page header */}
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Controle de Estoque</h1>
            <p className="text-gray-500 text-sm">{produtos.length} produtos cadastrados</p>
          </div>
          {/* Restaurante selector */}
          <select
            className="border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            value={restaurante}
            onChange={(e) => setRestaurante(e.target.value)}
          >
            <option value="">Todas as unidades</option>
            {restaurantes.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mt-4 overflow-x-auto">
          {tabBtns.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                tab === key
                  ? "bg-amber-500 text-white"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab content */}
      <div className="p-4 sm:p-6">
        {loadingProd && tab !== "historico" ? (
          <div className="flex items-center justify-center h-48 text-gray-400">
            <Loader2 size={24} className="animate-spin mr-2" /> Carregando produtos...
          </div>
        ) : (
          <>
            {tab === "contagem" && (
              <ContagemTab
                produtos={produtosFiltrados}
                semana={semana}
                restaurante={restaurante}
                onSemanaChange={setSemana}
              />
            )}
            {tab === "pedidos" && (
              <PedidosTab
                semana={semana}
                restaurante={restaurante}
                onSemanaChange={setSemana}
              />
            )}
            {tab === "deposito" && (
              <DepositoTab produtos={produtos} semana={semana} onSemanaChange={setSemana} />
            )}
            {tab === "agregado" && (
              <PedidoAgregadoTab produtos={produtos} semana={semana} onSemanaChange={setSemana} />
            )}
            {tab === "historico" && (
              <HistoricoTab restaurante={restaurante} />
            )}
            {tab === "produtos" && (
              <CatalogoTab />
            )}
          </>
        )}
      </div>
    </main>
  );
}

// ─── Contagem Tab ────────────────────────────────────────────────────────────

function ContagemTab({
  produtos, semana, restaurante, onSemanaChange,
}: {
  produtos: Produto[]; semana: string; restaurante: string; onSemanaChange: (s: string) => void;
}) {
  const [contagens, setContagens] = useState<ContagemMap>({});
  const [loadingContagem, setLoadingContagem] = useState(true);
  const [finalizando, setFinalizando] = useState(false);
  const [finalizado, setFinalizado] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copiedSetor, setCopiedSetor] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<Record<string, string>>({});
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    fetch("/api/compras/fornecedores")
      .then((r) => r.json())
      .then((d: { nome: string; aviso: string | null }[]) => {
        const map: Record<string, string> = {};
        if (Array.isArray(d)) d.forEach((f) => { if (f.aviso) map[f.nome] = f.aviso; });
        setAvisos(map);
      })
      .catch(() => {});
  }, []);

  const setores = [...new Set(
    produtos.filter((p) => p.setor && p.setor !== "Geral").map((p) => p.setor)
  )].sort();

  // Sem "semana" no link: a página pública sempre usa a semana atual automaticamente,
  // então o mesmo link continua valendo depois da virada de semana (não precisa gerar um novo toda semana).
  const getSetorUrl = (s: string) =>
    typeof window !== "undefined"
      ? `${window.location.origin}/contagem?${restaurante ? `restaurante=${encodeURIComponent(restaurante)}&` : ""}setor=${encodeURIComponent(s)}`
      : "";

  const copySetorLink = (s: string) => {
    navigator.clipboard.writeText(getSetorUrl(s));
    setCopiedSetor(s);
    setTimeout(() => setCopiedSetor(null), 2500);
  };

  const loadContagens = useCallback(() => {
    setLoadingContagem(true);
    fetch(`/api/compras/contagem?semana=${semana}&restaurante=${encodeURIComponent(restaurante)}`)
      .then((r) => r.json())
      .then((d: { produtoId: string; qtdContada: number; qtdDeposito: number; naoPrecisa?: number }[]) => {
        const map: ContagemMap = {};
        if (Array.isArray(d)) d.forEach((c) => { map[c.produtoId] = { qtdContada: c.qtdContada, qtdDeposito: c.qtdDeposito, naoPrecisa: !!c.naoPrecisa }; });
        setContagens(map);
      })
      .finally(() => setLoadingContagem(false));
  }, [semana, restaurante]);

  useEffect(loadContagens, [loadContagens]);

  const saveContagem = (produtoId: string, qtdContada: number, qtdDeposito: number, naoPrecisa?: boolean) => {
    clearTimeout(debounceTimers.current[produtoId]);
    debounceTimers.current[produtoId] = setTimeout(() => {
      fetch("/api/compras/contagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ produtoId, semanaRef: semana, restaurante, qtdContada, qtdDeposito, naoPrecisa }),
      });
    }, 600);
  };

  const handleContagem = (produtoId: string, field: "qtdContada" | "qtdDeposito", val: number) => {
    setContagens((prev) => {
      const cur = prev[produtoId] ?? { qtdContada: 0, qtdDeposito: 0 };
      const next = { ...cur, [field]: val };
      saveContagem(produtoId, next.qtdContada, next.qtdDeposito, cur.naoPrecisa);
      return { ...prev, [produtoId]: next };
    });
  };

  const toggleNaoPrecisa = (produtoId: string) => {
    setContagens((prev) => {
      const cur = prev[produtoId] ?? { qtdContada: 0, qtdDeposito: 0 };
      const next = { ...cur, naoPrecisa: !cur.naoPrecisa };
      saveContagem(produtoId, next.qtdContada, next.qtdDeposito, next.naoPrecisa);
      return { ...prev, [produtoId]: next };
    });
  };

  const [showWaContagem, setShowWaContagem] = useState(false);
  const [waContagemPhone, setWaContagemPhone] = useState("");
  const [waContagemSending, setWaContagemSending] = useState(false);
  const [waContagemMsg, setWaContagemMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [waContagemCopied, setWaContagemCopied] = useState(false);

  const itensContagemAtual = () =>
    produtos
      .filter((p) => p.id in contagens)
      .map((p) => {
        const c = contagens[p.id];
        return {
          nome: p.nome, categoria: p.categoria, unidade: p.unidade,
          qtdContada: c.qtdContada,
          naoPrecisa: !!c.naoPrecisa,
        };
      });

  const enviarContagemWhatsapp = async () => {
    const telefone = waContagemPhone.trim();
    if (!telefone) return;
    const itens = itensContagemAtual();
    if (itens.length === 0) { setWaContagemMsg({ ok: false, text: "Nenhum item contado ainda." }); return; }
    setWaContagemSending(true);
    setWaContagemMsg(null);
    const res = await fetch("/api/compras/contagem/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telefone, restaurante, semanaRef: semana, itens }),
    });
    const data = await res.json();
    setWaContagemSending(false);
    if (data.ok) { setShowWaContagem(false); setWaContagemPhone(""); setWaContagemMsg({ ok: true, text: "Contagem enviada por WhatsApp!" }); }
    else setWaContagemMsg({ ok: false, text: data.error || "Erro ao enviar" });
  };

  const copiarTextoContagem = async () => {
    const itens = itensContagemAtual();
    if (itens.length === 0) { setWaContagemMsg({ ok: false, text: "Nenhum item contado ainda." }); return; }
    const msg = buildContagemMsg(restaurante, "", semana, "", itens);
    await navigator.clipboard.writeText(msg);
    setWaContagemCopied(true);
    setTimeout(() => setWaContagemCopied(false), 2500);
  };

  // Capim Grosso: copia a contagem sem a categoria de bebidas
  const isCapimGrosso = /capim\s*grosso/i.test(restaurante);
  const [copiaSemBebidas, setCopiaSemBebidas] = useState<"ok" | "vazio" | null>(null);
  const copiarContagemSemBebidas = async () => {
    const itens = itensContagemAtual().filter((i) => !/^bebida/i.test((i.categoria ?? "").trim()));
    if (itens.length === 0) {
      setCopiaSemBebidas("vazio");
    } else {
      await navigator.clipboard.writeText(buildContagemMsg(restaurante, "", semana, "", itens));
      setCopiaSemBebidas("ok");
    }
    setTimeout(() => setCopiaSemBebidas(null), 2500);
  };

  const finalizar = async () => {
    if (!confirm(`Finalizar a semana ${semana}? Isso salvará o histórico.`)) return;
    setFinalizando(true);
    const res = await fetch("/api/compras/finalizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ semanaRef: semana, restaurante }),
    });
    setFinalizando(false);
    if (res.ok) setFinalizado(true);
  };

  const categorias = [...new Set(produtos.map((p) => p.categoria))].sort();

  const handlePrint = () => {
    const now = new Date();
    const dataStr = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const horaStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

    const setoresList = setores.length > 0 ? setores : ["Geral"];
    let rows = "";
    for (const s of setoresList) {
      const prodSetor = produtos.filter((p) => p.setor === s || (!p.setor && s === "Geral"));
      if (prodSetor.length === 0) continue;
      const catsSetor = [...new Set(prodSetor.map((p) => p.categoria))].sort();
      rows += `<div class="setor-hdr">${s}</div>`;
      for (const cat of catsSetor) {
        const prods = prodSetor.filter((p) => p.categoria === cat);
        rows += `<div class="cat-hdr">${cat}</div>`;
        if (avisos[cat]) rows += `<div class="cat-aviso">⚠ ${avisos[cat]}</div>`;
        for (const p of prods) {
          rows += `<div class="row"><div class="nome">${p.nome} <span class="unid">(${p.unidade})</span>${p.descricao ? `<div class="desc">${p.descricao}</div>` : ""}</div><div class="lns"><div class="ln"></div><div class="ln"></div></div></div>`;
        }
      }
    }

    const html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
@page{size:80mm auto;margin:2mm 4mm}
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:'Courier New',Courier,monospace;font-size:9pt;font-weight:bold;width:72mm}
.hdr{text-align:center;padding-bottom:1.5mm;margin-bottom:1.5mm;border-bottom:2px solid #000}
.hdr h1{font-size:11pt}
.hdr p{font-size:7.5pt}
.setor-hdr{margin-top:2mm;font-size:10pt;border-bottom:2px solid #000;padding-bottom:0.5mm;text-transform:uppercase;letter-spacing:1px}
.cat-hdr{margin-top:2mm;background:#000;color:#fff;font-size:10.5pt;padding:1mm 2mm;text-transform:uppercase;letter-spacing:0.5px}
.cat-aviso{font-size:7.5pt;padding:0.8mm 2mm;border-left:2.5px solid #000;margin:0.5mm 0 1mm;background:#f2f2f2}
.row{display:flex;align-items:flex-end;padding:0.5mm 0;border-bottom:1px solid #ccc;gap:2mm}
.nome{flex:1;font-size:8.5pt;line-height:1.2}
.unid{font-size:7.5pt}
.desc{font-size:7pt;margin-top:0.3mm}
.lns{display:flex;gap:3mm;flex-shrink:0;padding-bottom:1mm}
.ln{width:13mm;border-bottom:2px solid #000}
.ftr{margin-top:2mm;border-top:1px dashed #000;padding-top:1mm;text-align:center;font-size:7.5pt}
</style></head><body>
<div class="hdr">
  <h1>CONTAGEM DE ESTOQUE</h1>
  <p>${restaurante || "Todas as unidades"}</p>
  <p>${dataStr} ${horaStr} &middot; Semana ${semana}</p>
</div>
${rows}
<div class="ftr">Grupo Ykedin &middot; ${dataStr} ${horaStr}</div>
<script>window.onload=function(){window.print();window.onafterprint=function(){window.close();}}</script>
</body></html>`;

    const win = window.open("", "_blank", "width=420,height=700");
    if (win) { win.document.write(html); win.document.close(); }
  };

  return (
    <div>
      {/* Week navigation */}
      <div className="flex items-center justify-between mb-3 bg-white rounded-xl border border-gray-100 px-4 py-3">
        <button
          onClick={() => onSemanaChange(navegarSemana(semana, -1))}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="font-semibold text-gray-900">{formatarSemana(semana)}</p>
          <p className="text-xs text-gray-400">{semana}</p>
        </div>
        <button
          onClick={() => onSemanaChange(navegarSemana(semana, 1))}
          disabled={semana > getSemanaRef()}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-30"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Share + Print buttons */}
      <div className="flex gap-2 mb-6">
        <button
          onClick={() => setShowShare(true)}
          className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border-2 border-dashed border-blue-200 text-blue-600 text-sm font-medium hover:border-blue-400 hover:bg-blue-50 transition-colors"
        >
          <Share2 size={15} /> Compartilhar link
        </button>
        <button
          onClick={() => { setShowWaContagem(true); setWaContagemMsg(null); }}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-dashed border-green-200 text-green-700 text-sm font-medium hover:border-green-400 hover:bg-green-50 transition-colors"
        >
          <MessageCircle size={15} /> Enviar contagem
        </button>
        {isCapimGrosso && (
          <button
            onClick={copiarContagemSemBebidas}
            title="Copiar contagem (sem bebidas)"
            className={`flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-dashed text-sm font-medium transition-colors ${
              copiaSemBebidas === "ok" ? "border-green-400 text-green-700 bg-green-50" : "border-amber-200 text-amber-700 hover:border-amber-400 hover:bg-amber-50"
            }`}
          >
            {copiaSemBebidas === "ok" ? <><CheckCheck size={15} /> Copiado!</> : copiaSemBebidas === "vazio" ? <><Copy size={15} /> Nada contado</> : <><Copy size={15} /> Copiar contagem</>}
          </button>
        )}
        <button
          onClick={handlePrint}
          title="Imprimir lista de contagem (Bematech MP 4200)"
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-dashed border-gray-200 text-gray-600 text-sm font-medium hover:border-gray-400 hover:bg-gray-50 transition-colors"
        >
          <Printer size={15} /> Imprimir
        </button>
      </div>

      {/* Share modal */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Links para contagem</h3>
                <p className="text-xs text-gray-400 mt-0.5">{semana} · {restaurante || "Todas as unidades"}</p>
              </div>
              <button onClick={() => setShowShare(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-5 space-y-3">
              {!restaurante ? (
                <p className="text-sm text-gray-500 text-center py-4">
                  Selecione uma unidade para gerar os links de contagem por setor.
                </p>
              ) : setores.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">
                  Nenhum setor encontrado. Cadastre produtos com setor definido.
                </p>
              ) : (
                <>
                  <p className="text-xs text-gray-500">
                    Envie cada link para o responsável do setor. Não é necessário login.
                  </p>
                  <div className="space-y-2">
                    {setores.map((s) => (
                      <div key={s} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3 border border-gray-100">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-900">{s}</p>
                          <p className="text-xs text-gray-400 truncate font-mono">{getSetorUrl(s)}</p>
                        </div>
                        <button
                          onClick={() => copySetorLink(s)}
                          className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            copiedSetor === s
                              ? "bg-green-500 text-white"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                        >
                          {copiedSetor === s ? <><CheckCheck size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}
                        </button>
                      </div>
                    ))}
                    <div className="pt-1 border-t border-gray-100">
                      <div className="flex items-center gap-3 bg-blue-50 rounded-xl px-4 py-3 border border-blue-100">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-gray-900">Todos os setores</p>
                          <p className="text-xs text-gray-400 truncate font-mono">{getSetorUrl("todos")}</p>
                        </div>
                        <button
                          onClick={() => copySetorLink("todos")}
                          className={`flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                            copiedSetor === "todos"
                              ? "bg-green-500 text-white"
                              : "bg-blue-600 text-white hover:bg-blue-700"
                          }`}
                        >
                          {copiedSetor === "todos" ? <><CheckCheck size={13} /> Copiado</> : <><Copy size={13} /> Copiar</>}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enviar contagem por WhatsApp modal */}
      {showWaContagem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Enviar contagem por WhatsApp</h3>
                <p className="text-xs text-gray-400 mt-0.5">{semana} · {restaurante || "Todas as unidades"}</p>
              </div>
              <button onClick={() => setShowWaContagem(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-5 space-y-3">
              <label className="block text-xs font-medium text-gray-500">Número do WhatsApp</label>
              <input
                type="tel"
                autoFocus
                placeholder="(74) 99999-9999"
                value={waContagemPhone}
                onChange={(e) => setWaContagemPhone(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && enviarContagemWhatsapp()}
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-green-500 transition-colors"
              />
              {waContagemMsg && !waContagemMsg.ok && (
                <p className="text-xs text-red-600">{waContagemMsg.text}</p>
              )}
              <button
                onClick={enviarContagemWhatsapp}
                disabled={!waContagemPhone.trim() || waContagemSending}
                className="w-full py-3 rounded-xl bg-green-600 text-white font-bold text-sm disabled:opacity-40 hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
              >
                {waContagemSending ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
                Enviar contagem
              </button>
              <button
                onClick={copiarTextoContagem}
                className={`w-full py-3 rounded-xl border-2 font-bold text-sm transition-colors flex items-center justify-center gap-2 ${
                  waContagemCopied ? "border-green-500 text-green-600 bg-green-50" : "border-gray-200 text-gray-600 hover:border-gray-400 hover:bg-gray-50"
                }`}
              >
                {waContagemCopied ? <><CheckCheck size={16} /> Texto copiado!</> : <><Copy size={16} /> Copiar texto</>}
              </button>
              <p className="text-[11px] text-gray-400 text-center">
                Use o "Copiar texto" para enviar manualmente se o WhatsApp automático falhar.
              </p>
            </div>
          </div>
        </div>
      )}
      {waContagemMsg?.ok && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-green-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
          <Check size={16} /> {waContagemMsg.text}
        </div>
      )}

      {loadingContagem ? (
        <div className="flex items-center justify-center h-32 text-gray-400">
          <Loader2 size={20} className="animate-spin mr-2" /> Carregando contagens...
        </div>
      ) : produtos.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <ClipboardList size={40} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500">Nenhum produto cadastrado. Adicione produtos na aba Produtos.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {categorias.map((cat) => {
            const prods = produtos.filter((p) => p.categoria === cat);
            return (
              <div key={cat} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{cat}</p>
                </div>
                {avisos[cat] && (
                  <div className="flex items-start gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100 text-amber-700 text-xs">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                    <span>{avisos[cat]}</span>
                  </div>
                )}
                <div className="divide-y divide-gray-50">
                  {prods.map((p) => {
                    const c = contagens[p.id] ?? { qtdContada: 0, qtdDeposito: 0 };
                    const { qtd, unidadeExibida } = calcularPedido(p, c.qtdContada, 0, p.unidade);
                    const apedir = p.ilimitado ? "—" : qtd > 0 ? `${qtd} ${unidadeExibida}` : "OK ✓";
                    return (
                      <div key={p.id} className={`px-4 py-3 ${c.naoPrecisa ? "opacity-50" : ""}`}>
                        <div className="flex items-center gap-2 mb-2">
                          <p className="font-medium text-gray-900 flex-1 text-sm">{p.nome}</p>
                          {!c.naoPrecisa && (
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                              p.ilimitado ? "bg-gray-100 text-gray-400" :
                              qtd > 0 ? "bg-red-100 text-red-700" :
                              "bg-green-100 text-green-700"
                            }`}>
                              {apedir}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => toggleNaoPrecisa(p.id)}
                          className={`w-full flex items-center justify-center gap-1.5 py-1.5 mb-2 rounded-lg text-xs font-semibold transition-colors ${
                            c.naoPrecisa ? "bg-gray-700 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                          }`}
                        >
                          {c.naoPrecisa && <Check size={12} />} Não precisa
                        </button>
                        {p.descricao && (
                          <p className="text-xs text-gray-400 -mt-1 mb-2">{p.descricao}</p>
                        )}
                        <div className="flex items-center gap-3">
                          <div className="flex-1">
                            <label className="text-xs text-gray-400 block mb-1">Contagem ({p.unidade})</label>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm font-mono text-center focus:outline-none focus:ring-2 focus:ring-amber-500"
                              inputMode="decimal"
                              value={c.qtdContada || ""}
                              onChange={(e) => handleContagem(p.id, "qtdContada", Number(e.target.value) || 0)}
                              placeholder="0"
                            />
                          </div>
                          <div className="text-right min-w-[64px]">
                            <p className="text-xs text-gray-400">Meta</p>
                            <p className="text-sm font-semibold text-gray-600">{p.metaSemanal} {p.unidade}</p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="pt-2">
            {finalizado ? (
              <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-green-50 text-green-700 font-medium">
                <Check size={18} /> Semana finalizada com sucesso!
              </div>
            ) : (
              <button
                onClick={finalizar}
                disabled={finalizando || semana > getSemanaRef()}
                className="w-full py-3 rounded-xl bg-amber-500 text-white font-semibold text-sm hover:bg-amber-600 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
              >
                {finalizando ? <><Loader2 size={16} className="animate-spin" /> Finalizando...</> : "Finalizar Semana e Salvar Histórico"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Pedidos Tab ─────────────────────────────────────────────────────────────

type ProdutoPedido = {
  id: string;
  nome: string;
  unidade: string;
  metaSemanal: number;
  qtdPorPacote: number;
  ilimitado: number;
  sacaThresholdCheia: number | null;
  sacaThresholdMeia: number | null;
  ordemCategoria: number;
  contagemAtual: number;
  depositoAtual: number;
  naoPrecisa: boolean;
};

type CategoriaInfo = {
  categoria: string;
  ordemCategoria: number;
  itens: ProdutoPedido[];
};

type LojaGroup = { restaurante: string; categorias: CategoriaInfo[] };
type ResponsavelItem = { id: string; nome: string; telefone: string; categorias?: string | null };

function PedidosTab({
  semana, restaurante, onSemanaChange,
}: {
  semana: string; restaurante: string; onSemanaChange: (s: string) => void;
}) {
  const [lojas, setLojas] = useState<LojaGroup[]>([]);
  const [responsaveis, setResponsaveis] = useState<ResponsavelItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [inputs, setInputs] = useState<Record<string, number>>({});
  const debounceRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [waLoja, setWaLoja] = useState<string | null>(null);
  const [wpPhone, setWpPhone] = useState("");
  const [wpCustom, setWpCustom] = useState("");
  const [waSending, setWaSending] = useState(false);
  const [waMode, setWaMode] = useState<"total" | "categoria">("total");
  const [catPhones, setCatPhones] = useState<Record<string, string>>({});
  const [waCopied, setWaCopied] = useState(false);
  const [catCopied, setCatCopied] = useState<string | null>(null);
  const [kanbanModal, setKanbanModal] = useState<string | null>(null);
  const [kanbanSending, setKanbanSending] = useState(false);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const showBanner = (ok: boolean, text: string) => {
    setBanner({ ok, text });
    setTimeout(() => setBanner(null), 4000);
  };

  const fetchLojas = useCallback(() => {
    return fetch(`/api/compras/pedidos?semana=${semana}&restaurante=${encodeURIComponent(restaurante)}`)
      .then((r) => r.json())
      .then((d: LojaGroup[]) => {
        if (!Array.isArray(d)) return;
        setLojas(d);
        // Initialise inputs from saved contagem
        const init: Record<string, number> = {};
        for (const loja of d) {
          for (const cat of loja.categorias) {
            for (const item of cat.itens) {
              init[`${loja.restaurante}|${item.nome}`] = item.contagemAtual;
            }
          }
        }
        setInputs((prev) => ({ ...prev, ...init }));
      });
  }, [semana, restaurante]);

  useEffect(() => {
    setLoading(true);
    setInputs({});
    Promise.all([
      fetchLojas(),
      fetch("/api/compras/responsaveis").then((r) => r.json()).then((d) => setResponsaveis(Array.isArray(d) ? d : [])),
    ]).finally(() => setLoading(false));
  }, [fetchLojas]);

  const handleInput = (loja: string, item: ProdutoPedido, val: number) => {
    const key = `${loja}|${item.nome}`;
    setInputs((prev) => ({ ...prev, [key]: val }));
    clearTimeout(debounceRef.current[key]);
    debounceRef.current[key] = setTimeout(() => {
      fetch("/api/compras/contagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          produtoId: item.id, semanaRef: semana, restaurante: loja,
          qtdContada: val, qtdDeposito: item.depositoAtual,
        }),
      });
    }, 600);
  };

  const calcItem = (loja: string, item: ProdutoPedido) => {
    if (item.naoPrecisa) return { qtd: 0, unidadeExibida: item.unidade };
    const tenho = inputs[`${loja}|${item.nome}`] ?? item.contagemAtual;
    return calcularPedido(
      { metaSemanal: item.metaSemanal, qtdPorPacote: item.qtdPorPacote, ilimitado: item.ilimitado,
        sacaThresholdCheia: item.sacaThresholdCheia, sacaThresholdMeia: item.sacaThresholdMeia },
      tenho, item.depositoAtual, item.unidade,
    );
  };

  const abrirWa = (loja: string) => {
    setWaLoja(loja);
    setWpPhone("");
    setWpCustom("");
    setWaMode("total");
    setWaCopied(false);
    setCatCopied(null);
    // Pré-preencher por categoria a partir do campo "categorias" de cada responsável
    const lojaData = lojas.find((l) => l.restaurante === loja);
    const init: Record<string, string> = {};
    if (lojaData) {
      for (const { categoria, itens } of lojaData.categorias) {
        if (!itens.some((item) => calcItem(loja, item).qtd > 0)) continue;
        const resp = responsaveis.find((r) =>
          (r.categorias ?? "").split(",").map((c) => c.trim().toUpperCase()).includes(categoria.toUpperCase())
        );
        init[categoria] = resp?.telefone ?? "";
      }
    }
    setCatPhones(init);
  };

  const enviarWhatsapp = async () => {
    const telefone = wpCustom.trim() || wpPhone;
    if (!telefone || waLoja === null) return;
    const lojaData = lojas.find((l) => l.restaurante === waLoja);
    if (!lojaData) return;

    const itensParaEnviar: { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string }[] = [];
    for (const cat of lojaData.categorias) {
      for (const item of cat.itens) {
        const { qtd, unidadeExibida } = calcItem(waLoja, item);
        if (qtd > 0) itensParaEnviar.push({ nome: item.nome, qtdPedido: qtd, unidadeExibida, categoria: cat.categoria });
      }
    }
    if (itensParaEnviar.length === 0) {
      showBanner(false, "Nenhum item a pedir para esta loja."); return;
    }
    setWaSending(true);
    const res = await fetch("/api/compras/pedidos/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ semanaRef: semana, restaurante: waLoja, telefone, itens: itensParaEnviar }),
    });
    const data = await res.json();
    setWaSending(false);
    if (data.ok) { setWaLoja(null); showBanner(true, "Pedido enviado por WhatsApp!"); }
    else showBanner(false, data.error || "Erro ao enviar");
  };

  const enviarWhatsappPorCategoria = async () => {
    if (!waLoja) return;
    const lojaData = lojas.find((l) => l.restaurante === waLoja);
    if (!lojaData) return;

    // Agrupa itens por telefone
    const byPhone: Record<string, { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string }[]> = {};
    for (const { categoria, itens } of lojaData.categorias) {
      const tel = catPhones[categoria];
      if (!tel) continue;
      if (!byPhone[tel]) byPhone[tel] = [];
      for (const item of itens) {
        const { qtd, unidadeExibida } = calcItem(waLoja, item);
        if (qtd > 0) byPhone[tel].push({ nome: item.nome, qtdPedido: qtd, unidadeExibida, categoria });
      }
    }

    const entries = Object.entries(byPhone).filter(([, itens]) => itens.length > 0);
    if (entries.length === 0) { showBanner(false, "Nenhuma categoria com responsável definido."); return; }

    setWaSending(true);
    let ok = 0, fail = 0;
    for (const [telefone, itens] of entries) {
      const res = await fetch("/api/compras/pedidos/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ semanaRef: semana, restaurante: waLoja, telefone, itens }),
      });
      (await res.json()).ok ? ok++ : fail++;
    }
    setWaSending(false);
    setWaLoja(null);
    showBanner(
      fail === 0,
      fail === 0
        ? `${ok} mensage${ok !== 1 ? "ns" : "m"} enviada${ok !== 1 ? "s" : ""}!`
        : `${ok} enviada${ok !== 1 ? "s" : ""}, ${fail} falhou.`,
    );
  };

  const copiarTextoPedido = async () => {
    if (waLoja === null) return;
    const lojaData = lojas.find((l) => l.restaurante === waLoja);
    if (!lojaData) return;
    const itensParaEnviar: { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string }[] = [];
    for (const cat of lojaData.categorias) {
      for (const item of cat.itens) {
        const { qtd, unidadeExibida } = calcItem(waLoja, item);
        if (qtd > 0) itensParaEnviar.push({ nome: item.nome, qtdPedido: qtd, unidadeExibida, categoria: cat.categoria });
      }
    }
    if (itensParaEnviar.length === 0) { showBanner(false, "Nenhum item a pedir para esta loja."); return; }
    const msg = buildPedidoMsg(waLoja, semana, itensParaEnviar);
    await navigator.clipboard.writeText(msg);
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 2500);
  };

  const copiarTextoCategoria = async (categoria: string) => {
    if (waLoja === null) return;
    const lojaData = lojas.find((l) => l.restaurante === waLoja);
    if (!lojaData) return;
    const cat = lojaData.categorias.find((c) => c.categoria === categoria);
    if (!cat) return;
    const itensParaEnviar: { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string }[] = [];
    for (const item of cat.itens) {
      const { qtd, unidadeExibida } = calcItem(waLoja, item);
      if (qtd > 0) itensParaEnviar.push({ nome: item.nome, qtdPedido: qtd, unidadeExibida, categoria });
    }
    if (itensParaEnviar.length === 0) return;
    const msg = buildPedidoMsg(waLoja, semana, itensParaEnviar);
    await navigator.clipboard.writeText(msg);
    setCatCopied(categoria);
    setTimeout(() => setCatCopied(null), 2500);
  };

  const enviarKanban = async () => {
    if (!kanbanModal) return;
    const loja = kanbanModal;
    const lojaData = lojas.find((l) => l.restaurante === loja);
    if (!lojaData) return;

    type ItemKanban = { nome: string; quantidade: number; unidade: string };
    const categoriesWithItems: { categoria: string; itens: ItemKanban[] }[] = [];
    for (const cat of lojaData.categorias) {
      const itens: ItemKanban[] = [];
      for (const item of cat.itens) {
        const { qtd, unidadeExibida } = calcItem(loja, item);
        if (qtd > 0) itens.push({ nome: item.nome, quantidade: qtd, unidade: unidadeExibida });
      }
      if (itens.length > 0) categoriesWithItems.push({ categoria: cat.categoria, itens });
    }
    if (categoriesWithItems.length === 0) {
      showBanner(false, "Nenhum item a pedir para esta loja."); setKanbanModal(null); return;
    }

    setKanbanSending(true);
    let success = 0, failed = 0;
    for (const { categoria, itens } of categoriesWithItems) {
      const descricao = itens.map((i) => `• ${i.nome} — ${i.quantidade} ${i.unidade}`).join("\n");
      const res = await fetch("/api/compras/requisicoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: `${categoria} — ${loja}`,
          descricao,
          categoria,
          urgencia: "MEDIA",
          solicitante: "Pedidos",
          restaurante: loja,
          itens,
        }),
      });
      res.ok ? success++ : failed++;
    }
    setKanbanSending(false);
    setKanbanModal(null);
    showBanner(
      failed === 0,
      failed === 0
        ? `${success} card${success > 1 ? "s" : ""} criado${success > 1 ? "s" : ""} no Kanban!`
        : `${success} criados, ${failed} falharam.`,
    );
  };

  const totalAPedir = lojas.reduce((acc, loja) =>
    acc + loja.categorias.reduce((a, cat) =>
      a + cat.itens.filter((item) => calcItem(loja.restaurante, item).qtd > 0).length, 0), 0);

  return (
    <div>
      {/* Week nav */}
      <div className="flex items-center justify-between mb-4 bg-white rounded-xl border border-gray-100 px-4 py-3">
        <button onClick={() => onSemanaChange(navegarSemana(semana, -1))} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="font-semibold text-gray-900">{formatarSemana(semana)}</p>
          <p className="text-xs text-gray-400">{loading ? "Calculando..." : `${totalAPedir} itens a pedir`}</p>
        </div>
        <button onClick={() => onSemanaChange(navegarSemana(semana, 1))} disabled={semana > getSemanaRef()} className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-30">
          <ChevronRight size={18} />
        </button>
      </div>

      {banner && (
        <div className={`mb-4 flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium ${banner.ok ? "bg-green-50 text-green-700 border border-green-200" : "bg-red-50 text-red-700 border border-red-200"}`}>
          {banner.ok ? <Check size={15} /> : <X size={15} />} {banner.text}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32 text-gray-400"><Loader2 size={20} className="animate-spin mr-2" /> Carregando...</div>
      ) : lojas.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <Check size={40} className="mx-auto text-green-500 mb-3" />
          <p className="text-gray-600 font-medium">Nenhum produto com meta definida.</p>
          <p className="text-gray-400 text-sm mt-1">Configure as metas na aba Produtos.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {lojas.map(({ restaurante: loja, categorias }) => {
            const itensPedido = categorias.reduce((a, c) =>
              a + c.itens.filter((item) => calcItem(loja, item).qtd > 0).length, 0);
            return (
              <div key={loja} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                {/* Loja header */}
                <div className="px-4 py-3 bg-amber-50 border-b border-amber-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShoppingCart size={15} className="text-amber-600 flex-shrink-0" />
                    <p className="font-bold text-amber-800 text-sm uppercase tracking-wide truncate">{loja || "Sem unidade"}</p>
                    <span className="text-xs font-semibold text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full flex-shrink-0">
                      {itensPedido} a pedir
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => setKanbanModal(loja)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 transition-colors"
                    >
                      <ListPlus size={13} /> Kanban
                    </button>
                    <button
                      onClick={() => abrirWa(loja)}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition-colors"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </button>
                  </div>
                </div>

                {/* Categorias */}
                {categorias.map(({ categoria, itens }) => (
                  <div key={categoria}>
                    <div className="px-4 py-2 bg-gray-50 border-b border-t border-gray-100">
                      <p className="text-xs font-bold text-gray-500 uppercase tracking-wide">{categoria}</p>
                    </div>
                    <div className="divide-y divide-gray-50">
                      {itens.map((item) => {
                        const tenho = inputs[`${loja}|${item.nome}`] ?? item.contagemAtual;
                        const { qtd, unidadeExibida } = calcItem(loja, item);
                        const urgente = qtd > 0;
                        return (
                          <div key={item.id} className={`px-4 py-3 ${urgente ? "" : "opacity-60"}`}>
                            <div className="flex items-center gap-2 mb-2">
                              <p className="font-medium text-gray-900 flex-1 text-sm">{item.nome}</p>
                              <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                                urgente ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                              }`}>
                                {urgente ? `Pedir ${qtd} ${unidadeExibida}` : "OK ✓"}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex-1">
                                <label className="text-xs text-gray-400 block mb-1">Tenho ({item.unidade})</label>
                                <input
                                  type="number"
                                  min={0}
                                  step="any"
                                  className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm font-mono text-center focus:outline-none focus:ring-2 focus:ring-amber-500"
                                  inputMode="decimal"
                                  value={tenho || ""}
                                  placeholder="0"
                                  onChange={(e) => handleInput(loja, item, Number(e.target.value) || 0)}
                                />
                              </div>
                              <div className="text-right min-w-[72px]">
                                <p className="text-xs text-gray-400">Meta</p>
                                <p className="text-sm font-semibold text-gray-700">{item.metaSemanal} {item.unidade}</p>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {/* Kanban Modal */}
      {kanbanModal !== null && (() => {
        const lojaData = lojas.find((l) => l.restaurante === kanbanModal);
        const cats = lojaData?.categorias
          .map((cat) => ({
            categoria: cat.categoria,
            count: cat.itens.filter((item) => calcItem(kanbanModal, item).qtd > 0).length,
          }))
          .filter((c) => c.count > 0) ?? [];
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-gray-900">Enviar para Kanban</h3>
                  <p className="text-xs text-gray-400 mt-0.5">{kanbanModal} · {semana}</p>
                </div>
                <button onClick={() => setKanbanModal(null)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
              </div>
              <div className="px-5 py-4">
                {cats.length === 0 ? (
                  <p className="text-sm text-gray-500 text-center py-4">Nenhum item a pedir para esta loja.</p>
                ) : (
                  <>
                    <p className="text-sm text-gray-500 mb-3">
                      Será criado <span className="font-semibold text-gray-800">{cats.length} card{cats.length > 1 ? "s" : ""}</span> no Kanban, um por categoria:
                    </p>
                    <div className="space-y-2">
                      {cats.map(({ categoria, count }) => (
                        <div key={categoria} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-2.5 border border-gray-100">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-violet-400" />
                            <p className="text-sm font-semibold text-gray-800">{categoria}</p>
                          </div>
                          <span className="text-xs text-gray-500 bg-white border border-gray-200 px-2 py-0.5 rounded-full">
                            {count} {count === 1 ? "item" : "itens"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div className="px-5 pb-5 flex gap-3">
                <button onClick={() => setKanbanModal(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                  Cancelar
                </button>
                <button
                  onClick={enviarKanban}
                  disabled={kanbanSending || cats.length === 0}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 text-white text-sm font-semibold disabled:opacity-40 hover:bg-violet-700 transition-colors"
                >
                  {kanbanSending ? <Loader2 size={15} className="animate-spin" /> : <ListPlus size={15} />}
                  {kanbanSending ? "Criando..." : `Criar ${cats.length} card${cats.length > 1 ? "s" : ""}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* WhatsApp Modal */}
      {waLoja !== null && (() => {
        const lojaData = lojas.find((l) => l.restaurante === waLoja);
        const catsComItens = (lojaData?.categorias ?? []).filter(({ itens }) =>
          itens.some((item) => calcItem(waLoja, item).qtd > 0)
        );
        const mensagensAEnviar = new Set(
          Object.entries(catPhones)
            .filter(([cat, tel]) => tel && catsComItens.some((c) => c.categoria === cat))
            .map(([, tel]) => tel)
        ).size;
        return (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
              <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-gray-900">Enviar pedido por WhatsApp</h3>
                  <p className="text-xs text-gray-400 mt-0.5">{waLoja || "Geral"} · {semana}</p>
                </div>
                <button onClick={() => setWaLoja(null)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
              </div>

              {/* Mode toggle */}
              <div className="px-5 pt-4 flex gap-2">
                <button
                  onClick={() => setWaMode("total")}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                    waMode === "total" ? "bg-green-600 text-white border-green-600" : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  Tudo para um número
                </button>
                <button
                  onClick={() => setWaMode("categoria")}
                  className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                    waMode === "categoria" ? "bg-green-600 text-white border-green-600" : "bg-white text-gray-500 border-gray-200 hover:border-gray-400"
                  }`}
                >
                  Por categoria
                </button>
              </div>

              {waMode === "total" ? (
                <div className="px-5 py-4 space-y-4">
                  {responsaveis.filter((r) => r.telefone).length > 0 && (
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Responsável cadastrado</label>
                      <select
                        className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
                        value={wpPhone}
                        onChange={(e) => { setWpPhone(e.target.value); setWpCustom(""); }}
                      >
                        <option value="">Selecione...</option>
                        {responsaveis.filter((r) => r.telefone).map((r) => (
                          <option key={r.id} value={r.telefone}>{r.nome} · {r.telefone}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      {responsaveis.filter((r) => r.telefone).length > 0 ? "Ou outro número" : "Número do WhatsApp"}
                    </label>
                    <input
                      type="tel"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
                      placeholder="Ex: 74991234567"
                      value={wpCustom}
                      onChange={(e) => { setWpCustom(e.target.value); setWpPhone(""); }}
                    />
                  </div>
                  {banner && !banner.ok && waLoja !== null && (
                    <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{banner.text}</p>
                  )}
                  <button
                    onClick={copiarTextoPedido}
                    className={`w-full py-2.5 rounded-xl border-2 font-semibold text-sm transition-colors flex items-center justify-center gap-2 ${
                      waCopied ? "border-green-500 text-green-600 bg-green-50" : "border-gray-200 text-gray-600 hover:border-gray-400 hover:bg-gray-50"
                    }`}
                  >
                    {waCopied ? <><CheckCheck size={15} /> Texto copiado!</> : <><Copy size={15} /> Copiar texto</>}
                  </button>
                  <p className="text-[11px] text-gray-400 text-center -mt-2">
                    Use para enviar manualmente se o WhatsApp automático falhar.
                  </p>
                </div>
              ) : (
                <div className="px-5 py-4 space-y-3">
                  <p className="text-xs text-gray-500">
                    Defina qual responsável recebe cada categoria. Configure as categorias de cada responsável em <span className="font-semibold">Tarefas → Responsáveis</span>.
                  </p>
                  {catsComItens.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-4">Nenhum item a pedir.</p>
                  ) : (
                    <div className="space-y-2">
                      {catsComItens.map(({ categoria, itens }) => {
                        const count = itens.filter((item) => calcItem(waLoja, item).qtd > 0).length;
                        return (
                          <div key={categoria} className="bg-gray-50 rounded-xl border border-gray-100 px-4 py-3">
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-sm font-bold text-gray-800">{categoria}</p>
                              <span className="text-xs text-gray-400">{count} {count === 1 ? "item" : "itens"}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <select
                                className="flex-1 border border-gray-200 rounded-lg px-2 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-500"
                                value={catPhones[categoria] ?? ""}
                                onChange={(e) => setCatPhones((prev) => ({ ...prev, [categoria]: e.target.value }))}
                              >
                                <option value="">— Sem responsável —</option>
                                {responsaveis.filter((r) => r.telefone).map((r) => (
                                  <option key={r.id} value={r.telefone}>{r.nome} · {r.telefone}</option>
                                ))}
                              </select>
                              <button
                                onClick={() => copiarTextoCategoria(categoria)}
                                title="Copiar texto desta categoria"
                                className={`flex-shrink-0 p-2 rounded-lg border transition-colors ${
                                  catCopied === categoria ? "border-green-500 text-green-600 bg-green-50" : "border-gray-200 text-gray-500 hover:border-gray-400 hover:bg-gray-50"
                                }`}
                              >
                                {catCopied === categoria ? <CheckCheck size={15} /> : <Copy size={15} />}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {mensagensAEnviar > 0 && (
                    <p className="text-xs text-green-700 font-medium">
                      {mensagensAEnviar} mensage{mensagensAEnviar !== 1 ? "ns" : "m"} será{mensagensAEnviar !== 1 ? "ão" : ""} enviada{mensagensAEnviar !== 1 ? "s" : ""} (agrupadas por responsável)
                    </p>
                  )}
                </div>
              )}

              <div className="px-5 pb-5 flex gap-3">
                <button onClick={() => setWaLoja(null)} className="flex-1 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                  Cancelar
                </button>
                {waMode === "total" ? (
                  <button
                    onClick={enviarWhatsapp}
                    disabled={(!wpPhone && !wpCustom.trim()) || waSending}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold disabled:opacity-40 hover:bg-green-700 transition-colors"
                  >
                    {waSending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    Enviar
                  </button>
                ) : (
                  <button
                    onClick={enviarWhatsappPorCategoria}
                    disabled={mensagensAEnviar === 0 || waSending}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold disabled:opacity-40 hover:bg-green-700 transition-colors"
                  >
                    {waSending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    {waSending ? "Enviando..." : `Enviar ${mensagensAEnviar > 0 ? `(${mensagensAEnviar})` : ""}`}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Depósito Tab ─────────────────────────────────────────────────────────────
// O Depósito é tratado como se fosse mais uma loja (tem seu próprio link de contagem,
// com uma única contagem compartilhada por item — não uma fatia por loja). Aqui cruzamos
// essa contagem com a meta de cada loja pra sugerir pra onde o estoque do depósito deve ir,
// priorizando quem está mais longe da própria meta.

type SugestaoLoja = {
  restaurante: string;
  metaSemanal: number;
  contagemAtual: number;
  necessidade: number;
  sugestao: number;
};

type ItemDeposito = {
  nome: string;
  unidade: string;
  categoria: string;
  qtdDeposito: number;
  lojas: SugestaoLoja[];
};

function DepositoTab({
  produtos, semana, onSemanaChange,
}: {
  produtos: Produto[]; semana: string; onSemanaChange: (s: string) => void;
}) {
  const [rows, setRows] = useState<{ produtoId: string; qtdContada: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/compras/contagem?semana=${semana}`)
      .then((r) => r.json())
      .then((d) => setRows(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [semana]);

  const contagemPorProduto = new Map<string, number>();
  rows.forEach((r) => contagemPorProduto.set(r.produtoId, r.qtdContada));

  const porNome = new Map<string, Produto[]>();
  for (const p of produtos) {
    const key = p.nome.toLowerCase().trim();
    if (!porNome.has(key)) porNome.set(key, []);
    porNome.get(key)!.push(p);
  }

  const itens: ItemDeposito[] = [];
  for (const instancias of porNome.values()) {
    const depositoInst = instancias.find((p) => p.restaurante === DEPOSITO);
    if (!depositoInst) continue;
    const qtdDeposito = contagemPorProduto.get(depositoInst.id) ?? 0;
    if (qtdDeposito <= 0) continue;

    const lojas: SugestaoLoja[] = instancias
      .filter((p) => p.restaurante && p.restaurante !== DEPOSITO)
      .map((p) => {
        const contagemAtual = contagemPorProduto.get(p.id) ?? 0;
        const necessidade = Math.max(0, p.metaSemanal - contagemAtual);
        return { restaurante: p.restaurante as string, metaSemanal: p.metaSemanal, contagemAtual, necessidade, sugestao: 0 };
      })
      .sort((a, b) => b.necessidade - a.necessidade);

    let disponivel = qtdDeposito;
    for (const loja of lojas) {
      if (disponivel <= 0) break;
      const qty = Math.min(loja.necessidade, disponivel);
      loja.sugestao = qty;
      disponivel -= qty;
    }

    itens.push({ nome: depositoInst.nome, unidade: depositoInst.unidade, categoria: depositoInst.categoria, qtdDeposito, lojas });
  }
  itens.sort((a, b) => a.nome.localeCompare(b.nome));

  const linkDeposito = typeof window !== "undefined"
    ? `${window.location.origin}/contagem?restaurante=${encodeURIComponent(DEPOSITO)}&setor=Geral`
    : "";

  const copiarLink = () => {
    navigator.clipboard.writeText(linkDeposito);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div>
      {/* Week navigation */}
      <div className="flex items-center justify-between mb-3 bg-white rounded-xl border border-gray-100 px-4 py-3">
        <button onClick={() => onSemanaChange(navegarSemana(semana, -1))} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="font-semibold text-gray-900">{formatarSemana(semana)}</p>
          <p className="text-xs text-gray-400">{semana}</p>
        </div>
        <button
          onClick={() => onSemanaChange(navegarSemana(semana, 1))}
          disabled={semana > getSemanaRef()}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-30"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <button
        onClick={copiarLink}
        className="w-full flex items-center justify-center gap-2 py-2.5 mb-6 rounded-xl border-2 border-dashed border-blue-200 text-blue-600 text-sm font-medium hover:border-blue-400 hover:bg-blue-50 transition-colors"
      >
        {copied ? <CheckCheck size={15} /> : <Copy size={15} />}
        {copied ? "Link copiado!" : "Copiar link de contagem do Depósito"}
      </button>

      {loading ? (
        <div className="flex items-center justify-center h-32 text-gray-400">
          <Loader2 size={20} className="animate-spin mr-2" /> Carregando...
        </div>
      ) : itens.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <Warehouse size={40} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500">Nenhum item contado no Depósito nesta semana.</p>
          <p className="text-gray-400 text-sm mt-1">Compartilhe o link acima com a equipe do depósito.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {itens.map((item) => (
            <div key={item.nome} className="bg-white rounded-xl border border-gray-100 overflow-hidden">
              <div className="px-4 py-3 bg-gray-50 border-b border-gray-100 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 text-sm truncate">{item.nome}</p>
                  <p className="text-xs text-gray-400">{item.categoria}</p>
                </div>
                <span className="text-sm font-bold text-blue-700 bg-blue-100 px-2.5 py-1 rounded-full whitespace-nowrap">
                  {item.qtdDeposito} {item.unidade} no depósito
                </span>
              </div>
              <div className="divide-y divide-gray-50">
                {item.lojas.map((loja) => (
                  <div key={loja.restaurante} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm text-gray-800 truncate">{loja.restaurante}</span>
                      <span className="text-xs text-gray-400 whitespace-nowrap">{loja.contagemAtual}/{loja.metaSemanal} {item.unidade}</span>
                    </div>
                    {loja.sugestao > 0 ? (
                      <span className="flex items-center gap-1 text-xs font-bold text-white bg-amber-500 px-2.5 py-1 rounded-full whitespace-nowrap">
                        <ArrowRight size={11} /> enviar {loja.sugestao} {item.unidade}
                      </span>
                    ) : (
                      <span className="text-xs text-gray-300 whitespace-nowrap">sem necessidade</span>
                    )}
                  </div>
                ))}
                {item.lojas.length === 0 && (
                  <p className="px-4 py-3 text-xs text-gray-400">Nenhuma loja cadastrada com esse item.</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Pedido Agregado Tab ──────────────────────────────────────────────────────
// Para itens marcados como "pedido agregado" no catálogo (ex: destilados, Monins) —
// o pedido é feito a cada 15 dias somando a contagem das 3 lojas, não loja por loja.
// Quando qualquer item do grupo bate a meta combinada, a lista inteira entra no pedido.

type ItemAgregado = {
  nome: string;
  unidade: string;
  categoria: string;
  metaCombinada: number;
  contagemCombinada: number;
  necessidade: number;
  porLoja: { restaurante: string; contagem: number; meta: number }[];
};

function PedidoAgregadoTab({
  produtos, semana, onSemanaChange,
}: {
  produtos: Produto[]; semana: string; onSemanaChange: (s: string) => void;
}) {
  const [rows, setRows] = useState<{ produtoId: string; qtdContada: number; naoPrecisa?: number | boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWa, setShowWa] = useState(false);
  const [waPhone, setWaPhone] = useState("");
  const [waSending, setWaSending] = useState(false);
  const [waMsg, setWaMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [waCopied, setWaCopied] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/compras/contagem?semana=${semana}`)
      .then((r) => r.json())
      .then((d) => setRows(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [semana]);

  const contagemPorProduto = new Map<string, number>();
  const naoPrecisaPorProduto = new Set<string>();
  rows.forEach((r) => {
    contagemPorProduto.set(r.produtoId, r.qtdContada);
    if (r.naoPrecisa) naoPrecisaPorProduto.add(r.produtoId);
  });

  const porNome = new Map<string, Produto[]>();
  for (const p of produtos) {
    if (!p.pedidoAgregado) continue;
    const key = p.nome.toLowerCase().trim();
    if (!porNome.has(key)) porNome.set(key, []);
    porNome.get(key)!.push(p);
  }

  const itens: ItemAgregado[] = [...porNome.values()].map((instancias) => {
    const metaCombinada = instancias.reduce((s, p) => s + p.metaSemanal, 0);
    const contagemCombinada = instancias.reduce((s, p) => s + (contagemPorProduto.get(p.id) ?? 0), 0);
    // Só exclui a linha combinada se TODAS as lojas com contagem nessa semana marcaram "não precisa".
    const contadosNestaSemana = instancias.filter((p) => contagemPorProduto.has(p.id));
    const todosNaoPrecisa = contadosNestaSemana.length > 0 && contadosNestaSemana.every((p) => naoPrecisaPorProduto.has(p.id));
    return {
      nome: instancias[0].nome,
      unidade: instancias[0].unidade,
      categoria: instancias[0].categoria,
      metaCombinada,
      contagemCombinada,
      necessidade: todosNaoPrecisa ? 0 : Math.max(0, metaCombinada - contagemCombinada),
      porLoja: instancias.map((p) => ({
        restaurante: p.restaurante ?? "",
        contagem: contagemPorProduto.get(p.id) ?? 0,
        meta: p.metaSemanal,
      })),
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome));

  const precisaPedir = itens.some((i) => i.necessidade > 0);
  const itensParaPedir = itens.filter((i) => i.necessidade > 0);

  const enviarWhatsapp = async () => {
    const telefone = waPhone.trim();
    if (!telefone) return;
    setWaSending(true);
    setWaMsg(null);
    const res = await fetch("/api/compras/pedidos/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        semanaRef: semana,
        restaurante: "Pedido Agregado (15 dias)",
        telefone,
        itens: itensParaPedir.map((i) => ({
          nome: i.nome, qtdPedido: i.necessidade, unidadeExibida: i.unidade, categoria: i.categoria,
        })),
      }),
    });
    const data = await res.json();
    setWaSending(false);
    if (data.ok) { setShowWa(false); setWaPhone(""); setWaMsg({ ok: true, text: "Pedido enviado por WhatsApp!" }); }
    else setWaMsg({ ok: false, text: data.error || "Erro ao enviar" });
  };

  const copiarTextoPedido = async () => {
    if (itensParaPedir.length === 0) return;
    const msg = buildPedidoMsg(
      "Pedido Agregado (15 dias)",
      semana,
      itensParaPedir.map((i) => ({ nome: i.nome, qtdPedido: i.necessidade, unidadeExibida: i.unidade, categoria: i.categoria })),
    );
    await navigator.clipboard.writeText(msg);
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 2500);
  };

  return (
    <div>
      {/* Week navigation */}
      <div className="flex items-center justify-between mb-3 bg-white rounded-xl border border-gray-100 px-4 py-3">
        <button onClick={() => onSemanaChange(navegarSemana(semana, -1))} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
          <ChevronLeft size={18} />
        </button>
        <div className="text-center">
          <p className="font-semibold text-gray-900">{formatarSemana(semana)}</p>
          <p className="text-xs text-gray-400">{semana}</p>
        </div>
        <button
          onClick={() => onSemanaChange(navegarSemana(semana, 1))}
          disabled={semana > getSemanaRef()}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-30"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      <p className="text-xs text-gray-400 mb-4">
        Itens marcados como "pedido agregado" na aba Produtos. A contagem das 3 lojas é somada — quando um item bate a meta combinada, a lista inteira entra no pedido de uma vez.
      </p>

      {loading ? (
        <div className="flex items-center justify-center h-32 text-gray-400">
          <Loader2 size={20} className="animate-spin mr-2" /> Carregando...
        </div>
      ) : itens.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <Boxes size={40} className="mx-auto text-gray-300 mb-3" />
          <p className="text-gray-500">Nenhum item marcado como pedido agregado.</p>
          <p className="text-gray-400 text-sm mt-1">Marque os itens na aba Produtos (dentro de cada card, botão "Adicionar ao pedido agregado").</p>
        </div>
      ) : (
        <>
          <div className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 mb-4 ${
            precisaPedir ? "bg-amber-50 border border-amber-200" : "bg-green-50 border border-green-200"
          }`}>
            <div className="flex items-center gap-2">
              {precisaPedir
                ? <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                : <Check size={18} className="text-green-600 shrink-0" />}
              <p className={`text-sm font-semibold ${precisaPedir ? "text-amber-800" : "text-green-800"}`}>
                {precisaPedir
                  ? `Hora de pedir: ${itensParaPedir.length} de ${itens.length} itens abaixo da meta combinada`
                  : "Tudo dentro da meta combinada — nenhum pedido necessário"}
              </p>
            </div>
            {precisaPedir && (
              <button
                onClick={() => { setShowWa(true); setWaMsg(null); setWaCopied(false); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 transition-colors flex-shrink-0"
              >
                <MessageCircle size={13} /> Enviar pedido
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
            {itens.map((item) => (
              <div key={item.nome} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <p className="font-medium text-gray-900 text-sm">{item.nome}</p>
                  {item.necessidade > 0 ? (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 whitespace-nowrap">
                      pedir {item.necessidade} {item.unidade}
                    </span>
                  ) : (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-green-100 text-green-700 whitespace-nowrap">OK ✓</span>
                  )}
                </div>
                <p className="text-xs text-gray-400">
                  {item.contagemCombinada}/{item.metaCombinada} {item.unidade} combinado
                  {" · "}
                  {item.porLoja.map((l) => `${l.restaurante}: ${l.contagem}`).join(" · ")}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      {/* WhatsApp modal */}
      {showWa && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Enviar pedido agregado</h3>
                <p className="text-xs text-gray-400 mt-0.5">{itensParaPedir.length} itens</p>
              </div>
              <button onClick={() => setShowWa(false)} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>
            <div className="px-5 py-5 space-y-3">
              <label className="block text-xs font-medium text-gray-500">Número do WhatsApp</label>
              <input
                type="tel"
                autoFocus
                placeholder="(74) 99999-9999"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && enviarWhatsapp()}
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-amber-500 transition-colors"
              />
              {waMsg && !waMsg.ok && <p className="text-xs text-red-600">{waMsg.text}</p>}
              <button
                onClick={enviarWhatsapp}
                disabled={!waPhone.trim() || waSending}
                className="w-full py-3 rounded-xl bg-amber-500 text-white font-bold text-sm disabled:opacity-40 hover:bg-amber-600 transition-colors flex items-center justify-center gap-2"
              >
                {waSending ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
                Enviar pedido
              </button>
              <button
                onClick={copiarTextoPedido}
                className={`w-full py-3 rounded-xl border-2 font-bold text-sm transition-colors flex items-center justify-center gap-2 ${
                  waCopied ? "border-green-500 text-green-600 bg-green-50" : "border-gray-200 text-gray-600 hover:border-gray-400 hover:bg-gray-50"
                }`}
              >
                {waCopied ? <><CheckCheck size={16} /> Texto copiado!</> : <><Copy size={16} /> Copiar texto</>}
              </button>
              <p className="text-[11px] text-gray-400 text-center">
                Use o "Copiar texto" para enviar manualmente se o WhatsApp automático falhar.
              </p>
            </div>
          </div>
        </div>
      )}
      {waMsg?.ok && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-green-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
          <Check size={16} /> {waMsg.text}
        </div>
      )}
    </div>
  );
}

// ─── Histórico Tab ────────────────────────────────────────────────────────────

function HistoricoTab({ restaurante }: { restaurante: string }) {
  const [todos, setTodos] = useState<HistoricoProduto[]>([]);
  const [selected, setSelected] = useState<HistoricoProduto | null>(null);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    setLoading(true);
    fetch(`/api/compras/historico?restaurante=${encodeURIComponent(restaurante)}`)
      .then((r) => r.json())
      .then((d) => setTodos(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [restaurante]);

  const alertas = todos.filter((p) => p.alerta);
  const filtrados = todos.filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase()));

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 mb-4">
        <input
          type="search"
          placeholder="Buscar produto..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="w-full px-3 py-2 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
      </div>

      {alertas.length > 0 && !busca && (
        <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle size={15} className="text-amber-600" />
            <p className="text-sm font-semibold text-amber-700">{alertas.length} produto(s) com meta desajustada (&gt;20%)</p>
          </div>
          <div className="space-y-0.5">
            {alertas.slice(0, 3).map((p) => (
              <button key={p.id} onClick={() => setSelected(p)} className="text-xs text-amber-600 underline block">
                {p.nome} — meta: {p.metaSemanal}, média: {p.medias.semanal.toFixed(1)}/semana
              </button>
            ))}
          </div>
        </div>
      )}

      {selected && (
        <div className="mb-4 bg-white rounded-xl border border-gray-200 p-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="font-bold text-gray-900">{selected.nome}</p>
              <p className="text-xs text-gray-400">{selected.categoria} · {selected.unidade}</p>
            </div>
            <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600"><X size={16} /></button>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-4">
            {[
              { l: "Média/dia", v: selected.medias.diaria },
              { l: "Média/semana", v: selected.medias.semanal },
              { l: "Média/mês", v: selected.medias.mensal },
            ].map(({ l, v }) => (
              <div key={l} className="bg-gray-50 rounded-lg p-2 text-center">
                <p className="text-xs text-gray-400">{l}</p>
                <p className="text-sm font-bold text-gray-900">{v.toFixed(1)} {selected.unidade}</p>
              </div>
            ))}
          </div>
          {selected.historicos.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-gray-400">
                    <th className="text-left py-2">Semana</th>
                    <th className="text-right py-2">Inicial</th>
                    <th className="text-right py-2">Compras</th>
                    <th className="text-right py-2">Fim</th>
                    <th className="text-right py-2 font-bold text-gray-700">Uso</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.historicos.map((h, i) => (
                    <tr key={h.semanaRef} className={i % 2 === 0 ? "" : "bg-gray-50"}>
                      <td className="py-1.5 font-medium text-gray-700">{h.semanaRef}</td>
                      <td className="text-right py-1.5 text-gray-500">{h.estoqueInicial}</td>
                      <td className="text-right py-1.5 text-gray-500">{h.comprasDia}</td>
                      <td className="text-right py-1.5 text-gray-500">{h.contagemFim}</td>
                      <td className="text-right py-1.5 font-bold text-amber-700">{h.usoReal.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-32 text-gray-400"><Loader2 size={20} className="animate-spin mr-2" /> Carregando...</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {filtrados.length === 0 ? (
            <p className="p-8 text-center text-gray-400 text-sm">Nenhum produto com histórico.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {filtrados.map((p) => {
                const diff = p.medias.semanal > 0 && p.metaSemanal > 0
                  ? (p.medias.semanal - p.metaSemanal) / p.metaSemanal : 0;
                const Icon = diff > 0.1 ? TrendingUp : diff < -0.1 ? TrendingDown : Minus;
                const color = diff > 0.1 ? "text-red-500" : diff < -0.1 ? "text-blue-500" : "text-gray-400";
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelected((prev) => prev?.id === p.id ? null : p)}
                    className={`w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors text-left ${selected?.id === p.id ? "bg-amber-50" : ""}`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-gray-900 truncate">{p.nome}</p>
                        {p.alerta && <AlertTriangle size={13} className="text-amber-500 flex-shrink-0" />}
                      </div>
                      <p className="text-xs text-gray-400">{p.categoria}</p>
                    </div>
                    <div className="flex items-center gap-3 ml-3">
                      <div className="text-right">
                        <p className="text-xs text-gray-400">Média/sem</p>
                        <p className="text-sm font-semibold text-gray-900">{p.medias.semanal.toFixed(1)} {p.unidade}</p>
                      </div>
                      <Icon size={16} className={color} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Produtos Tab ─────────────────────────────────────────────────────────────

function ProdutosTab({ produtos, onRefresh }: { produtos: Produto[]; onRefresh: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyProduto());
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busca, setBusca] = useState("");

  const f = (k: string, v: unknown) => setForm((prev) => ({ ...prev, [k]: v }));

  const save = async () => {
    if (!form.nome) return alert("Nome é obrigatório.");
    setSaving(true);
    const body = {
      ...form,
      ilimitado: form.ilimitado,
      sacaThresholdCheia: form.sacaThresholdCheia === "" ? null : Number(form.sacaThresholdCheia),
      sacaThresholdMeia: form.sacaThresholdMeia === "" ? null : Number(form.sacaThresholdMeia),
    };
    if (editId) {
      await fetch(`/api/compras/estoque/${editId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } else {
      await fetch("/api/compras/estoque", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    }
    setSaving(false);
    setShowForm(false);
    setEditId(null);
    setForm(emptyProduto());
    onRefresh();
  };

  const startEdit = (p: Produto) => {
    setForm({
      nome: p.nome, categoria: p.categoria, unidade: p.unidade,
      quantidadeAtual: p.quantidadeAtual, quantidadeMinima: p.quantidadeMinima,
      metaSemanal: p.metaSemanal, qtdPorPacote: p.qtdPorPacote,
      ilimitado: Boolean(p.ilimitado),
      sacaThresholdCheia: p.sacaThresholdCheia != null ? String(p.sacaThresholdCheia) : "",
      sacaThresholdMeia: p.sacaThresholdMeia != null ? String(p.sacaThresholdMeia) : "",
      restaurante: p.restaurante ?? "", ordemCategoria: p.ordemCategoria,
      setor: p.setor ?? "Geral",
    });
    setEditId(p.id);
    setShowForm(true);
  };

  const remove = async (id: string) => {
    if (!confirm("Arquivar este produto?")) return;
    await fetch(`/api/compras/estoque/${id}`, { method: "DELETE" });
    onRefresh();
  };

  const filtrados = produtos.filter((p) => p.nome.toLowerCase().includes(busca.toLowerCase()));

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <input
          type="search"
          placeholder="Buscar produto..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className="flex-1 min-w-[180px] border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          onClick={() => { setForm(emptyProduto()); setEditId(null); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors"
        >
          <Plus size={15} /> Novo Produto
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden overflow-x-auto">
        <table className="w-full text-sm min-w-[600px]">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100 text-xs text-gray-500 uppercase tracking-wide">
              <th className="text-left px-4 py-3">Produto</th>
              <th className="text-left px-3 py-3">Categoria</th>
              <th className="text-center px-3 py-3">Meta/sem</th>
              <th className="text-center px-3 py-3">Qtd/pacote</th>
              <th className="text-center px-3 py-3">Unidade</th>
              <th className="px-3 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {filtrados.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-12 text-gray-400">Nenhum produto cadastrado.</td></tr>
            ) : filtrados.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <p className="font-medium text-gray-900">{p.nome}</p>
                  {p.restaurante && (
                    <p className="text-xs text-gray-400">
                      {p.restaurante}{p.setor && p.setor !== "Geral" && ` · ${p.setor}`}
                    </p>
                  )}
                  {Boolean(p.ilimitado) && <span className="text-xs bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">ilimitado</span>}
                </td>
                <td className="px-3 py-3 text-gray-600">{p.categoria}</td>
                <td className="px-3 py-3 text-center text-gray-700 font-mono">{p.metaSemanal}</td>
                <td className="px-3 py-3 text-center text-gray-600 font-mono">{p.qtdPorPacote}</td>
                <td className="px-3 py-3 text-center text-gray-500">{p.unidade}</td>
                <td className="px-3 py-3">
                  <div className="flex items-center justify-end gap-1">
                    <button onClick={() => startEdit(p)} className="p-1.5 rounded-lg text-blue-500 hover:bg-blue-50 transition-colors"><Pencil size={14} /></button>
                    <button onClick={() => remove(p.id)} className="p-1.5 rounded-lg text-red-400 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-5 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900">{editId ? "Editar" : "Novo"} Produto</h2>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Nome *</label>
                <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  value={form.nome} onChange={(e) => f("nome", e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
                  <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.categoria} onChange={(e) => f("categoria", e.target.value)} placeholder="Ex: CARNES, LATICÍNIOS..." />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Unidade</label>
                  <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.unidade} onChange={(e) => f("unidade", e.target.value)} placeholder="kg, L, un, cx..." />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Meta semanal</label>
                  <input type="number" min={0} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.metaSemanal} onChange={(e) => f("metaSemanal", Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Qtd por pacote</label>
                  <input type="number" min={0.1} step="any" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.qtdPorPacote} onChange={(e) => f("qtdPorPacote", Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Ordem na categoria</label>
                  <input type="number" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.ordemCategoria} onChange={(e) => f("ordemCategoria", Number(e.target.value))} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Restaurante (opcional)</label>
                  <input className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.restaurante} onChange={(e) => f("restaurante", e.target.value)} placeholder="Ex: YKEDIN, DECK..." />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Setor</label>
                  <select
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                    value={form.setor}
                    onChange={(e) => f("setor", e.target.value)}
                  >
                    <option value="Geral">Geral</option>
                    <option value="Cozinha">Cozinha</option>
                    <option value="Atendimento">Atendimento</option>
                    <option value="Sushibar">Sushibar</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Threshold saca (cheia)</label>
                  <input type="number" step="any" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.sacaThresholdCheia} onChange={(e) => f("sacaThresholdCheia", e.target.value)} placeholder="Deixe vazio se não aplicável" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Threshold saca (meia)</label>
                  <input type="number" step="any" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                    value={form.sacaThresholdMeia} onChange={(e) => f("sacaThresholdMeia", e.target.value)} placeholder="Deixe vazio se não aplicável" />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={Boolean(form.ilimitado)} onChange={(e) => f("ilimitado", e.target.checked)}
                  className="w-4 h-4 rounded accent-amber-500" />
                <span className="text-sm text-gray-700">Produto ilimitado (não precisa pedir)</span>
              </label>
            </div>
            <div className="px-6 py-4 border-t border-gray-100 flex gap-3 justify-end">
              <button onClick={() => { setShowForm(false); setEditId(null); }} className="px-4 py-2 rounded-lg text-sm text-gray-600 hover:bg-gray-100 transition-colors">
                Cancelar
              </button>
              <button onClick={save} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 disabled:opacity-50 transition-colors">
                {saving ? <><Loader2 size={14} className="animate-spin" /> Salvando...</> : <><Check size={14} /> {editId ? "Salvar" : "Criar"}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
