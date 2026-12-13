"use client";
import { useEffect, useState, useRef, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Loader2, CheckCircle2, Package, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, User, Printer, AlertTriangle, MessageCircle, X, Save, Check, Copy, CheckCheck } from "lucide-react";
import { getSemanaRef, formatarSemana, navegarSemana, calcularPedido } from "@/lib/calculos-estoque";
import { buildContagemMsg } from "@/lib/whatsapp-templates";
import Image from "next/image";

type Produto = {
  id: string; nome: string; categoria: string; unidade: string;
  metaSemanal: number; qtdPorPacote: number; ilimitado: number;
  quantidadeMinima: number; descricao: string | null;
  sacaThresholdCheia: number | null; sacaThresholdMeia: number | null;
  restaurante: string | null; setor: string;
};

type ContagemEntry = { qtdContada: number; qtdDeposito: number; naoPrecisa?: boolean; saving?: boolean; saved?: boolean };
type ContagemMap = Record<string, ContagemEntry>;

function ContagemPublica() {
  const params = useSearchParams();
  const router = useRouter();
  const restaurante  = params.get("restaurante") ?? "";
  const setorUrl     = params.get("setor")       ?? "";
  const semana       = params.get("semana")       ?? getSemanaRef();

  const [nameChecked, setNameChecked]       = useState(false);
  const [responsavel, setResponsavel]       = useState("");
  const [nomeInput, setNomeInput]           = useState("");
  const [setorSelecionado, setSetorSelecionado] = useState("");
  const [setoresDisponiveis, setSetoresDisponiveis] = useState<string[]>([]);
  const [loadingSetores, setLoadingSetores] = useState(false);

  const setor = setorUrl || setorSelecionado;

  const mudarSemana = (delta: number) => {
    const nova = navegarSemana(semana, delta);
    const p = new URLSearchParams();
    if (restaurante) p.set("restaurante", restaurante);
    const setorAtual = setorUrl || setorSelecionado;
    if (setorAtual) p.set("setor", setorAtual);
    p.set("semana", nova);
    router.replace(`/contagem?${p.toString()}`);
  };

  const [produtos, setProdutos]           = useState<Produto[]>([]);
  const [contagens, setContagens]         = useState<ContagemMap>({});
  const [loading, setLoading]             = useState(false);
  const [collapsedCats, setCollapsedCats] = useState<Set<string>>(new Set());
  const [avisos, setAvisos]               = useState<Record<string, string>>({});
  const debounce = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const contagensRef = useRef<ContagemMap>({});

  useEffect(() => { contagensRef.current = contagens; }, [contagens]);

  useEffect(() => {
    const saved = localStorage.getItem("contagem_responsavel");
    if (saved) setResponsavel(saved);
    setNameChecked(true);
  }, []);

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

  // Fetch available setores when name is confirmed and no setor in URL
  useEffect(() => {
    if (!responsavel || setorUrl || !restaurante) return;
    setLoadingSetores(true);
    fetch("/api/compras/estoque")
      .then((r) => r.json())
      .then((d: Produto[]) => {
        const prods = Array.isArray(d) ? d.filter((p) => p.restaurante === restaurante) : [];
        const setores = [...new Set(prods.map((p) => p.setor).filter((s) => s && s !== "Geral"))].sort();
        setSetoresDisponiveis(setores);
        if (setores.length === 1) setSetorSelecionado(setores[0]);
      })
      .finally(() => setLoadingSetores(false));
  }, [responsavel, setorUrl, restaurante]);

  const load = useCallback(async () => {
    if (!responsavel || !setor) return;
    setLoading(true);
    const [prodRes, contRes] = await Promise.all([
      fetch("/api/compras/estoque").then((r) => r.json()),
      fetch(`/api/compras/contagem?semana=${semana}&restaurante=${encodeURIComponent(restaurante)}`).then((r) => r.json()),
    ]);

    let prods: Produto[] = Array.isArray(prodRes) ? prodRes : [];
    if (restaurante) prods = prods.filter((p) => p.restaurante === restaurante);
    if (setor !== "todos") prods = prods.filter((p) => p.setor === setor);

    const map: ContagemMap = {};
    if (Array.isArray(contRes)) {
      contRes.forEach((c: { produtoId: string; qtdContada: number; qtdDeposito: number; naoPrecisa?: number }) => {
        map[c.produtoId] = { qtdContada: c.qtdContada, qtdDeposito: c.qtdDeposito, naoPrecisa: !!c.naoPrecisa };
      });
    }

    // Categorias sempre iniciam fechadas ao abrir a lista
    const allKeys = setor === "todos"
      ? [...new Set(prods.map((p) => p.setor))].flatMap((s) =>
          [...new Set(prods.filter((p) => p.setor === s).map((p) => p.categoria))].map((cat) => `${s}::${cat}`)
        )
      : [...new Set(prods.map((p) => p.categoria))];

    setProdutos(prods);
    setContagens(map);
    setCollapsedCats(new Set(allKeys));
    setLoading(false);
  }, [responsavel, setor, restaurante, semana]);

  useEffect(() => { load(); }, [load]);

  const confirmarNome = () => {
    const nome = nomeInput.trim();
    if (!nome) return;
    localStorage.setItem("contagem_responsavel", nome);
    setResponsavel(nome);
  };

  const handleChange = (produtoId: string, field: "qtdContada" | "qtdDeposito", val: number) => {
    setContagens((prev) => ({
      ...prev,
      [produtoId]: { ...prev[produtoId] ?? { qtdContada: 0, qtdDeposito: 0 }, [field]: val, saved: false, saving: false },
    }));

    clearTimeout(debounce.current[produtoId]);
    debounce.current[produtoId] = setTimeout(async () => {
      setContagens((prev) => ({ ...prev, [produtoId]: { ...prev[produtoId], saving: true } }));

      const cur = contagensRef.current[produtoId] ?? { qtdContada: 0, qtdDeposito: 0 };
      await fetch("/api/compras/contagem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          produtoId, semanaRef: semana, restaurante,
          qtdContada: cur.qtdContada, qtdDeposito: cur.qtdDeposito,
          responsavel,
        }),
      });

      setContagens((prev) => ({ ...prev, [produtoId]: { ...prev[produtoId], saving: false, saved: true } }));
      setTimeout(() => setContagens((prev) => ({ ...prev, [produtoId]: { ...prev[produtoId], saved: false } })), 2000);
    }, 700);
  };

  const toggleNaoPrecisa = async (produtoId: string) => {
    const cur = contagensRef.current[produtoId] ?? { qtdContada: 0, qtdDeposito: 0 };
    const novoValor = !cur.naoPrecisa;
    setContagens((prev) => ({ ...prev, [produtoId]: { ...cur, naoPrecisa: novoValor } }));
    await fetch("/api/compras/contagem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        produtoId, semanaRef: semana, restaurante,
        qtdContada: cur.qtdContada, qtdDeposito: cur.qtdDeposito,
        responsavel, naoPrecisa: novoValor,
      }),
    });
  };

  const [showWaModal, setShowWaModal] = useState(false);
  const [waPhone, setWaPhone] = useState("");
  const [waSending, setWaSending] = useState(false);
  const [waMsg, setWaMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [waCopied, setWaCopied] = useState(false);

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
    const telefone = waPhone.trim();
    if (!telefone) return;
    const itens = itensContagemAtual();
    if (itens.length === 0) { setWaMsg({ ok: false, text: "Nenhum item contado ainda." }); return; }
    setWaSending(true);
    setWaMsg(null);
    const res = await fetch("/api/compras/contagem/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ telefone, restaurante, setor, semanaRef: semana, responsavel, itens }),
    });
    const data = await res.json();
    setWaSending(false);
    if (data.ok) { setShowWaModal(false); setWaPhone(""); setWaMsg({ ok: true, text: "Contagem enviada por WhatsApp!" }); }
    else setWaMsg({ ok: false, text: data.error || "Erro ao enviar" });
  };

  const copiarTextoContagem = async () => {
    const itens = itensContagemAtual();
    if (itens.length === 0) { setWaMsg({ ok: false, text: "Nenhum item contado ainda." }); return; }
    const msg = buildContagemMsg(restaurante, setor, semana, responsavel, itens);
    await navigator.clipboard.writeText(msg);
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 2500);
  };

  // Capim Grosso: copia a contagem sem a categoria de bebidas
  const isCapimGrosso = /capim\s*grosso/i.test(restaurante);
  const [copiaSemBebidas, setCopiaSemBebidas] = useState<"ok" | "vazio" | null>(null);
  const copiarContagemSemBebidas = async () => {
    const itens = itensContagemAtual().filter((i) => !/^bebida/i.test((i.categoria ?? "").trim()));
    if (itens.length === 0) {
      setCopiaSemBebidas("vazio");
    } else {
      await navigator.clipboard.writeText(buildContagemMsg(restaurante, setor, semana, responsavel, itens));
      setCopiaSemBebidas("ok");
    }
    setTimeout(() => setCopiaSemBebidas(null), 2500);
  };

  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [showZeroConfirm, setShowZeroConfirm] = useState(false);
  const contagemCompleta = produtos.length > 0 && produtos.every((p) => p.id in contagens);

  const itensZerados = produtos.filter((p) => !p.ilimitado && (contagens[p.id]?.qtdContada ?? 0) === 0);

  const executarSalvar = async () => {
    setSalvando(true);
    await Promise.all(
      produtos.map((p) => {
        const c = contagensRef.current[p.id];
        if (!c) return Promise.resolve();
        clearTimeout(debounce.current[p.id]);
        return fetch("/api/compras/contagem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            produtoId: p.id, semanaRef: semana, restaurante,
            qtdContada: c.qtdContada, qtdDeposito: c.qtdDeposito,
            responsavel, naoPrecisa: c.naoPrecisa,
          }),
        });
      }),
    );
    setSalvando(false);
    setShowZeroConfirm(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 4000);
  };

  const salvarContagem = () => {
    if (!contagemCompleta || salvando) return;
    if (itensZerados.length > 0) { setShowZeroConfirm(true); return; }
    executarSalvar();
  };

  const toggleCat = (cat: string) => {
    setCollapsedCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat); else next.add(cat);
      return next;
    });
  };

  const setoresList = [...new Set(produtos.map((p) => p.setor))].sort();
  const categorias = setor === "todos" ? [] : [...new Set(produtos.map((p) => p.categoria))].sort();
  const totalContados = produtos.filter((p) => p.id in contagens).length;

  const handlePrint = () => {
    const now = new Date();
    const dataStr = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    const horaStr = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const setorLabel = setor === "todos" ? "Todos os setores" : setor;

    const makeRow = (p: Produto) => `<div class="row"><div class="nome">${p.nome} <span class="unid">(${p.unidade})</span>${p.descricao ? `<div class="desc">${p.descricao}</div>` : ""}</div><div class="lns"><div class="ln"></div><div class="ln"></div></div></div>`;

    let rows = "";
    if (setor === "todos") {
      for (const s of setoresList) {
        const sp = produtos.filter((p) => p.setor === s);
        const scats = [...new Set(sp.map((p) => p.categoria))].sort();
        rows += `<div class="setor-hdr">${s}</div>`;
        for (const cat of scats) {
          rows += `<div class="cat-hdr">${cat}</div>`;
          if (avisos[cat]) rows += `<div class="cat-aviso">⚠ ${avisos[cat]}</div>`;
          for (const p of sp.filter((p) => p.categoria === cat)) rows += makeRow(p);
        }
      }
    } else {
      for (const cat of categorias) {
        rows += `<div class="cat-hdr">${cat}</div>`;
        if (avisos[cat]) rows += `<div class="cat-aviso">⚠ ${avisos[cat]}</div>`;
        for (const p of produtos.filter((p) => p.categoria === cat)) rows += makeRow(p);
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
  <p>${restaurante}${restaurante && setorLabel ? " &middot; " : ""}${setorLabel}</p>
  <p>${dataStr} ${horaStr} &middot; Resp: ${responsavel}</p>
</div>
${rows}
<div class="ftr">Grupo Ykedin &middot; ${dataStr} ${horaStr}</div>
<script>window.onload=function(){window.print();window.onafterprint=function(){window.close();}}</script>
</body></html>`;

    const win = window.open("", "_blank", "width=420,height=700");
    if (win) { win.document.write(html); win.document.close(); }
  };

  if (!nameChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 size={28} className="animate-spin text-blue-600" />
      </div>
    );
  }

  // Setor selection screen (after name, when restaurante is set but setor not in URL)
  if (responsavel && !setor && restaurante) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="px-4 py-5 text-white" style={{ background: "linear-gradient(135deg, #1e40af 0%, #1e3a8a 60%, #0f172a 100%)" }}>
          <div className="max-w-lg mx-auto">
            <Image src="/logo-ykedin-transparent.png" alt="Grupo Ykedin" width={100} height={36} className="object-contain" style={{ filter: "brightness(0) invert(1)" }} />
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-sm p-8">
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <Package size={28} className="text-blue-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-900 mb-1">Qual é o seu setor?</h1>
              <p className="text-sm text-gray-500">Olá, {responsavel}! Selecione o setor que você vai contar.</p>
            </div>
            {loadingSetores ? (
              <div className="flex justify-center py-4"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
            ) : setoresDisponiveis.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-4">Nenhum setor encontrado para esta unidade.</p>
            ) : (
              <div className="space-y-3">
                {setoresDisponiveis.length > 1 && (
                  <button
                    onClick={() => setSetorSelecionado("todos")}
                    className="w-full py-4 rounded-xl border-2 border-blue-400 bg-blue-50 text-blue-700 font-semibold text-base hover:border-blue-600 hover:bg-blue-100 active:bg-blue-200 transition-colors"
                  >
                    Todos os setores
                  </button>
                )}
                {setoresDisponiveis.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSetorSelecionado(s)}
                    className="w-full py-4 rounded-xl border-2 border-gray-200 text-gray-800 font-semibold text-base hover:border-blue-500 hover:bg-blue-50 active:bg-blue-100 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => { localStorage.removeItem("contagem_responsavel"); setResponsavel(""); setNomeInput(""); }}
              className="w-full mt-4 text-xs text-gray-400 hover:text-gray-600 underline"
            >
              Trocar usuário
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Name entry screen
  if (!responsavel) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div
          className="px-4 py-5 text-white"
          style={{ background: "linear-gradient(135deg, #1e40af 0%, #1e3a8a 60%, #0f172a 100%)" }}
        >
          <div className="max-w-lg mx-auto">
            <Image
              src="/logo-ykedin-transparent.png"
              alt="Grupo Ykedin"
              width={100}
              height={36}
              className="object-contain"
              style={{ filter: "brightness(0) invert(1)" }}
            />
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 w-full max-w-sm p-8">
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mx-auto mb-4">
                <User size={28} className="text-blue-600" />
              </div>
              <h1 className="text-xl font-bold text-gray-900 mb-2">Identificação</h1>
              <p className="text-sm text-gray-500">Quem está fazendo a contagem?</p>
              {(restaurante || setor) && (
                <div className="mt-3 inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 text-xs font-medium px-3 py-1.5 rounded-full">
                  {restaurante && <span>{restaurante}</span>}
                  {restaurante && setor && <span className="text-blue-400">·</span>}
                  {setor && <span>{setor}</span>}
                </div>
              )}
            </div>
            <div className="space-y-4">
              <input
                type="text"
                autoFocus
                placeholder="Seu nome..."
                value={nomeInput}
                onChange={(e) => setNomeInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && confirmarNome()}
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-4 text-base focus:outline-none focus:border-blue-500 transition-colors"
              />
              <button
                onClick={confirmarNome}
                disabled={!nomeInput.trim()}
                className="w-full py-4 rounded-xl bg-blue-600 text-white font-bold text-base disabled:opacity-40 hover:bg-blue-700 active:bg-blue-800 transition-colors"
              >
                Começar contagem
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Counting screen
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div
        className="px-4 py-5 text-white"
        style={{ background: "linear-gradient(135deg, #1e40af 0%, #1e3a8a 60%, #0f172a 100%)" }}
      >
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between mb-3">
            <Image
              src="/logo-ykedin-transparent.png"
              alt="Grupo Ykedin"
              width={100}
              height={36}
              className="object-contain"
              style={{ filter: "brightness(0) invert(1)" }}
            />
            <div className="flex items-center gap-3">
            {!setorUrl && setorSelecionado && (
              <button onClick={() => setSetorSelecionado("")} className="text-blue-300 text-xs hover:text-white transition-colors underline">
                Trocar setor
              </button>
            )}
            {produtos.length > 0 && (
              <button
                onClick={() => { setShowWaModal(true); setWaMsg(null); }}
                title="Enviar contagem por WhatsApp"
                className="flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <MessageCircle size={13} />
                <span>WhatsApp</span>
              </button>
            )}
            {produtos.length > 0 && isCapimGrosso && (
              <button
                onClick={copiarContagemSemBebidas}
                title="Copiar contagem (sem bebidas)"
                className="flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
              >
                {copiaSemBebidas === "ok" ? <CheckCheck size={13} /> : <Copy size={13} />}
                <span>{copiaSemBebidas === "ok" ? "Copiado!" : copiaSemBebidas === "vazio" ? "Nada contado" : "Copiar"}</span>
              </button>
            )}
            {produtos.length > 0 && (
              <button
                onClick={handlePrint}
                title="Imprimir lista (Bematech MP 4200)"
                className="flex items-center gap-1 bg-white/10 hover:bg-white/20 text-white text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors"
              >
                <Printer size={13} />
                <span>Imprimir</span>
              </button>
            )}
            <button
              onClick={() => { localStorage.removeItem("contagem_responsavel"); setResponsavel(""); setNomeInput(""); }}
              className="text-blue-300 text-xs hover:text-white transition-colors underline"
            >
              Trocar usuário
            </button>
          </div>
          </div>
          <h1 className="text-xl font-bold">Contagem de Estoque</h1>
          {(restaurante || setor) && (
            <p className="text-blue-200 text-sm font-medium mt-0.5">
              {restaurante}{restaurante && setor && " · "}{setor === "todos" ? "Todos os setores" : setor}
            </p>
          )}
          <div className="flex items-center justify-between mt-2">
            <div className="flex items-center gap-0.5 bg-white/10 rounded-xl pr-1">
              <button
                onClick={() => mudarSemana(-1)}
                className="p-2.5 rounded-l-xl text-white hover:bg-white/20 active:bg-white/30 transition-colors"
              >
                <ChevronLeft size={20} />
              </button>
              <p className="text-white text-sm font-bold px-1 whitespace-nowrap">{formatarSemana(semana)}</p>
              <button
                onClick={() => mudarSemana(1)}
                className="p-2.5 rounded-r-xl text-white hover:bg-white/20 active:bg-white/30 transition-colors"
              >
                <ChevronRight size={20} />
              </button>
            </div>
            <p className="text-blue-300 text-xs font-medium">{responsavel}</p>
          </div>
        </div>
      </div>

      {/* Aviso Capim Grosso: copiar contagem e enviar para a Quecia */}
      {!loading && produtos.length > 0 && isCapimGrosso && (
        <div className="max-w-lg mx-auto px-4 pt-4">
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3">
            <AlertTriangle size={18} className="shrink-0 mt-0.5" />
            <div className="flex-1 text-sm">
              <p className="font-bold">Atenção!</p>
              <p>
                Ao terminar, toque em <b>Copiar</b> e envie a contagem pelo <b>WhatsApp para a Quecia</b>.
              </p>
              <button
                onClick={copiarContagemSemBebidas}
                className={`mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  copiaSemBebidas === "ok" ? "bg-green-600 text-white" : "bg-amber-500 text-white hover:bg-amber-600"
                }`}
              >
                {copiaSemBebidas === "ok" ? <><CheckCheck size={13} /> Copiado!</> : copiaSemBebidas === "vazio" ? <><Copy size={13} /> Nada contado</> : <><Copy size={13} /> Copiar contagem</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Botão de salvar contagem */}
      {!loading && produtos.length > 0 && (
        <div className="max-w-lg mx-auto px-4 pt-4">
          <button
            onClick={salvarContagem}
            disabled={!contagemCompleta || salvando}
            title={contagemCompleta ? "Salvar contagem" : "Conte todos os itens para poder salvar"}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-green-600 text-white font-bold text-sm disabled:bg-gray-200 disabled:text-gray-400 hover:bg-green-700 active:bg-green-800 transition-colors"
          >
            {salvando ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}
            {contagemCompleta ? "Salvar contagem" : `Salvar contagem (${totalContados}/${produtos.length} contados)`}
          </button>
          {salvo && (
            <p className="text-center text-xs text-green-600 font-medium mt-2 flex items-center justify-center gap-1">
              <CheckCircle2 size={13} /> Contagem salva com sucesso!
            </p>
          )}
        </div>
      )}

      {/* Sticky progress bar */}
      {!loading && produtos.length > 0 && (
        <div className="bg-white border-b border-gray-100 px-4 py-3 sticky top-0 z-10 shadow-sm">
          <div className="max-w-lg mx-auto flex items-center justify-between text-xs text-gray-500 mb-1.5">
            <span>{totalContados} de {produtos.length} contados</span>
            <span className="font-semibold text-gray-700">{Math.round((totalContados / produtos.length) * 100)}%</span>
          </div>
          <div className="max-w-lg mx-auto bg-gray-100 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-500"
              style={{ width: `${(totalContados / produtos.length) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Content */}
      <div className="max-w-lg mx-auto px-4 py-5 space-y-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400 gap-3">
            <Loader2 size={28} className="animate-spin text-blue-600" />
            <p className="text-sm">Carregando produtos...</p>
          </div>
        ) : produtos.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
            <Package size={40} className="mx-auto text-gray-300 mb-3" />
            <p className="text-gray-500 font-medium">Nenhum produto encontrado</p>
            <p className="text-gray-400 text-sm mt-1">Verifique o link ou contate o administrador.</p>
          </div>
        ) : (
          <>
            {setor === "todos" ? (
              setoresList.map((s) => {
                const setorProds = produtos.filter((p) => p.setor === s);
                const setorCats = [...new Set(setorProds.map((p) => p.categoria))].sort();
                return (
                  <div key={s}>
                    <div className="flex items-center gap-3 py-1 mb-1">
                      <div className="h-px flex-1 bg-gray-300" />
                      <span className="text-xs font-bold uppercase tracking-widest text-gray-600 px-1">{s}</span>
                      <div className="h-px flex-1 bg-gray-300" />
                    </div>
                    {setorCats.map((cat) => {
                      const catKey = `${s}::${cat}`;
                      const isCollapsed = collapsedCats.has(catKey);
                      const catProds = setorProds.filter((p) => p.categoria === cat);
                      const catContados = catProds.filter((p) => p.id in contagens).length;
                      const catDone = catContados === catProds.length;
                      const catZerados = catProds.filter((p) => !p.ilimitado && (contagens[p.id]?.qtdContada ?? 0) === 0 && p.id in contagens).length;
                      return (
                        <div key={catKey} className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm mb-3">
                          <button
                            onClick={() => toggleCat(catKey)}
                            className={`w-full px-4 py-3.5 flex items-center justify-between transition-colors ${
                              catDone ? "bg-green-50 border-b border-green-100" : "bg-blue-50 border-b border-blue-100"
                            }`}
                          >
                            <p className={`text-xs font-bold uppercase tracking-wider ${catDone ? "text-green-700" : "text-blue-700"}`}>
                              {cat}
                            </p>
                            <div className="flex items-center gap-2">
                              {catZerados > 0 && (
                                <span className="flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                  <AlertTriangle size={11} /> {catZerados} zerado{catZerados > 1 ? "s" : ""}
                                </span>
                              )}
                              {catDone && <CheckCircle2 size={14} className="text-green-600" />}
                              <span className={`text-xs font-medium ${catDone ? "text-green-600" : "text-blue-500"}`}>
                                {catContados}/{catProds.length}
                              </span>
                              {isCollapsed
                                ? <ChevronDown size={15} className="text-gray-400" />
                                : <ChevronUp size={15} className="text-gray-400" />
                              }
                            </div>
                          </button>
                          {avisos[cat] && (
                            <div className="flex items-start gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100 text-amber-700 text-xs">
                              <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                              <span>{avisos[cat]}</span>
                            </div>
                          )}
                          {!isCollapsed && (
                            <div className="divide-y divide-gray-50">
                              {catProds.map((p) => {
                                const c = contagens[p.id] ?? { qtdContada: 0, qtdDeposito: 0 };
                                const { qtd } = calcularPedido(p, c.qtdContada, 0, p.unidade);
                                const contado = p.id in contagens;
                                return (
                                  <div key={p.id} className={`px-4 py-4 ${c.naoPrecisa ? "opacity-50" : ""}`}>
                                    <div className="flex items-center justify-between mb-3 gap-2">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <p className="font-semibold text-gray-900 truncate">{p.nome}</p>
                                        {c.saving && <Loader2 size={13} className="animate-spin text-blue-400 flex-shrink-0" />}
                                        {c.saved && <CheckCircle2 size={13} className="text-green-500 flex-shrink-0" />}
                                      </div>
                                      {!p.ilimitado && contado && !c.naoPrecisa && (
                                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                                          qtd > 0 ? "bg-red-100 text-red-700" :
                                          "bg-green-100 text-green-700"
                                        }`}>
                                          {qtd > 0 ? `pedir ${qtd} ${p.unidade}` : "OK ✓"}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => toggleNaoPrecisa(p.id)}
                                      className={`w-full flex items-center justify-center gap-1.5 py-2 mb-3 rounded-xl text-sm font-semibold transition-colors ${
                                        c.naoPrecisa ? "bg-gray-700 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                      }`}
                                    >
                                      {c.naoPrecisa && <Check size={14} />} Não precisa
                                    </button>
                                    {p.descricao && (
                                      <p className="text-xs text-gray-400 mb-2 -mt-2">{p.descricao}</p>
                                    )}
                                    <div>
                                      <label className="block text-xs font-medium text-gray-500 mb-1.5">
                                        Contagem <span className="text-gray-400">({p.unidade})</span>
                                      </label>
                                      <input
                                        type="number"
                                        inputMode="decimal"
                                        min={0}
                                        step="any"
                                        className="w-full border-2 border-gray-200 rounded-xl px-3 py-3.5 text-xl font-bold text-center text-gray-900 focus:outline-none focus:border-blue-500 transition-colors"
                                        value={c.qtdContada || ""}
                                        onChange={(e) => handleChange(p.id, "qtdContada", Number(e.target.value) || 0)}
                                        placeholder="0"
                                      />
                                    </div>
                                    {p.metaSemanal > 0 && (
                                      <p className="text-xs text-gray-400 mt-2 text-right">
                                        meta: {p.metaSemanal} {p.unidade}/semana
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            ) : (
              categorias.map((cat) => {
                const isCollapsed = collapsedCats.has(cat);
                const catProds = produtos.filter((p) => p.categoria === cat);
                const catContados = catProds.filter((p) => p.id in contagens).length;
                const catDone = catContados === catProds.length;
                const catZerados = catProds.filter((p) => !p.ilimitado && (contagens[p.id]?.qtdContada ?? 0) === 0 && p.id in contagens).length;

                return (
                  <div key={cat} className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
                    <button
                      onClick={() => toggleCat(cat)}
                      className={`w-full px-4 py-3.5 flex items-center justify-between transition-colors ${
                        catDone ? "bg-green-50 border-b border-green-100" : "bg-blue-50 border-b border-blue-100"
                      }`}
                    >
                      <p className={`text-xs font-bold uppercase tracking-wider ${catDone ? "text-green-700" : "text-blue-700"}`}>
                        {cat}
                      </p>
                      <div className="flex items-center gap-2">
                        {catZerados > 0 && (
                          <span className="flex items-center gap-1 text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                            <AlertTriangle size={11} /> {catZerados} zerado{catZerados > 1 ? "s" : ""}
                          </span>
                        )}
                        {catDone && <CheckCircle2 size={14} className="text-green-600" />}
                        <span className={`text-xs font-medium ${catDone ? "text-green-600" : "text-blue-500"}`}>
                          {catContados}/{catProds.length}
                        </span>
                        {isCollapsed
                          ? <ChevronDown size={15} className="text-gray-400" />
                          : <ChevronUp size={15} className="text-gray-400" />
                        }
                      </div>
                    </button>
                    {avisos[cat] && (
                      <div className="flex items-start gap-2 px-4 py-2 bg-amber-50 border-b border-amber-100 text-amber-700 text-xs">
                        <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                        <span>{avisos[cat]}</span>
                      </div>
                    )}

                    {!isCollapsed && (
                      <div className="divide-y divide-gray-50">
                        {catProds.map((p) => {
                          const c = contagens[p.id] ?? { qtdContada: 0, qtdDeposito: 0 };
                          const { qtd } = calcularPedido(p, c.qtdContada, 0, p.unidade);
                          const contado = p.id in contagens;
                          return (
                            <div key={p.id} className={`px-4 py-4 ${c.naoPrecisa ? "opacity-50" : ""}`}>
                              <div className="flex items-center justify-between mb-3 gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <p className="font-semibold text-gray-900 truncate">{p.nome}</p>
                                  {c.saving && <Loader2 size={13} className="animate-spin text-blue-400 flex-shrink-0" />}
                                  {c.saved && <CheckCircle2 size={13} className="text-green-500 flex-shrink-0" />}
                                </div>
                                {!p.ilimitado && contado && !c.naoPrecisa && (
                                  <span className={`text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0 ${
                                    qtd > 0 ? "bg-red-100 text-red-700" :
                                    "bg-green-100 text-green-700"
                                  }`}>
                                    {qtd > 0 ? `pedir ${qtd} ${p.unidade}` : "OK ✓"}
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => toggleNaoPrecisa(p.id)}
                                className={`w-full flex items-center justify-center gap-1.5 py-2 mb-3 rounded-xl text-sm font-semibold transition-colors ${
                                  c.naoPrecisa ? "bg-gray-700 text-white" : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                                }`}
                              >
                                {c.naoPrecisa && <Check size={14} />} Não precisa
                              </button>
                              {p.descricao && (
                                <p className="text-xs text-gray-400 mb-2 -mt-2">{p.descricao}</p>
                              )}
                              <div>
                                <label className="block text-xs font-medium text-gray-500 mb-1.5">
                                  Contagem <span className="text-gray-400">({p.unidade})</span>
                                </label>
                                <input
                                  type="number"
                                  inputMode="decimal"
                                  min={0}
                                  step="any"
                                  className="w-full border-2 border-gray-200 rounded-xl px-3 py-3.5 text-xl font-bold text-center text-gray-900 focus:outline-none focus:border-blue-500 transition-colors"
                                  value={c.qtdContada || ""}
                                  onChange={(e) => handleChange(p.id, "qtdContada", Number(e.target.value) || 0)}
                                  placeholder="0"
                                />
                              </div>
                              {p.metaSemanal > 0 && (
                                <p className="text-xs text-gray-400 mt-2 text-right">
                                  meta: {p.metaSemanal} {p.unidade}/semana
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {totalContados === produtos.length && totalContados > 0 && (
              <div className="bg-green-50 border border-green-200 rounded-2xl px-5 py-4 flex items-center gap-3">
                <CheckCircle2 size={24} className="text-green-600 flex-shrink-0" />
                <div>
                  <p className="font-semibold text-green-800">Contagem completa!</p>
                  <p className="text-sm text-green-600">Todos os {produtos.length} produtos foram contados.</p>
                </div>
              </div>
            )}

            <p className="text-center text-xs text-gray-400 pb-8">
              Os dados são salvos automaticamente. Pode fechar a página a qualquer momento.
            </p>
          </>
        )}
      </div>

      {/* Confirmação de itens zerados antes de salvar */}
      {showZeroConfirm && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-amber-50 flex items-center justify-center flex-shrink-0">
                <AlertTriangle size={18} className="text-amber-500" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Confirmar itens zerados</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  {itensZerados.length} {itensZerados.length === 1 ? "item está zerado" : "itens estão zerados"}. Confere se não foi esquecimento antes de salvar.
                </p>
              </div>
            </div>
            <div className="px-5 py-3 overflow-y-auto divide-y divide-gray-50">
              {itensZerados.map((p) => (
                <div key={p.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="text-sm text-gray-800">{p.nome}</span>
                  <span className="text-xs text-gray-400">{p.categoria}</span>
                </div>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-gray-100 flex gap-2">
              <button
                onClick={() => setShowZeroConfirm(false)}
                className="flex-1 py-3 rounded-xl border-2 border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50 transition-colors"
              >
                Revisar
              </button>
              <button
                onClick={executarSalvar}
                disabled={salvando}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-amber-500 text-white text-sm font-bold hover:bg-amber-600 disabled:opacity-50 transition-colors"
              >
                {salvando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                Confirmar e salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp send modal */}
      {showWaModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900">Enviar contagem por WhatsApp</h3>
                <p className="text-xs text-gray-400 mt-0.5">{totalContados} {totalContados === 1 ? "item contado" : "itens contados"}</p>
              </div>
              <button onClick={() => setShowWaModal(false)} className="text-gray-400 hover:text-gray-600">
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
                onKeyDown={(e) => e.key === "Enter" && enviarContagemWhatsapp()}
                className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-base focus:outline-none focus:border-blue-500 transition-colors"
              />
              {waMsg && !waMsg.ok && (
                <p className="text-xs text-red-600">{waMsg.text}</p>
              )}
              <button
                onClick={enviarContagemWhatsapp}
                disabled={!waPhone.trim() || waSending}
                className="w-full py-3 rounded-xl bg-green-600 text-white font-bold text-sm disabled:opacity-40 hover:bg-green-700 active:bg-green-800 transition-colors flex items-center justify-center gap-2"
              >
                {waSending ? <Loader2 size={16} className="animate-spin" /> : <MessageCircle size={16} />}
                Enviar contagem
              </button>
              <button
                onClick={copiarTextoContagem}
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

      {/* Toast */}
      {waMsg?.ok && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 bg-green-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2">
          <CheckCircle2 size={16} /> {waMsg.text}
        </div>
      )}
    </div>
  );
}

export default function ContagemPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 size={28} className="animate-spin text-blue-600" />
      </div>
    }>
      <ContagemPublica />
    </Suspense>
  );
}
