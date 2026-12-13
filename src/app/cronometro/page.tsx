"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Play, Check, Loader2, ChefHat, Clock, User, Search, X, History, AlertCircle, MapPin } from "lucide-react";
import Image from "next/image";

type Prato = { id: string; nome: string; categoria: string; restaurante: string; tempoAlvoMinutos: number; ativo: number };
type Registro = {
  id: string; pratoId: string; pratoNome: string; pratoCategoria: string;
  tempoAlvoMinutos: number; inicio: string; fim: string | null; tempoMinutos: number | null;
  responsavel: string | null; mesa: string | null; status: string;
};

function elapsedMinutes(inicio: string) {
  return (Date.now() - new Date(inicio).getTime()) / 60000;
}

function formatHora(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

// Converte um Date pra valor aceito por <input type="datetime-local"> (hora local, sem timezone)
function toLocalInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Um <input type="datetime-local"> representa hora LOCAL do dispositivo (sem timezone).
// new Date(valor) o navegador interpreta como hora local — .toISOString() daí vira UTC
// inequívoco. Isso evita mandar string "solta" pro servidor (que roda em UTC na Vercel
// e interpretaria errado, gerando desvio de fuso).
function localInputToIso(value: string) {
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// Faixa de progresso do card KDS vs meta de tempo
function progressoClasses(min: number, alvo: number) {
  if (alvo <= 0) return { border: "border-gray-100", bg: "bg-white", text: "text-gray-500", badge: "" };
  const pct = min / alvo;
  if (pct > 1) return { border: "border-red-300", bg: "bg-red-50/40", text: "text-red-600 font-semibold", badge: "bg-red-100 text-red-700" };
  if (pct >= 0.8) return { border: "border-amber-300", bg: "bg-amber-50/40", text: "text-amber-700 font-semibold", badge: "bg-amber-100 text-amber-700" };
  return { border: "border-gray-100", bg: "bg-white", text: "text-gray-500", badge: "bg-emerald-50 text-emerald-700" };
}

function CronometroPublico() {
  const params = useSearchParams();
  const router = useRouter();
  const restauranteUrl = params.get("restaurante") ?? "";

  const [nameChecked, setNameChecked] = useState(false);
  const [responsavel, setResponsavel] = useState("");
  const [nomeInput, setNomeInput] = useState("");
  const [restauranteInput, setRestauranteInput] = useState(restauranteUrl);
  const [restaurantesDisponiveis, setRestaurantesDisponiveis] = useState<string[]>([]);

  const [pratos, setPratos] = useState<Prato[]>([]);
  const [emAndamento, setEmAndamento] = useState<Registro[]>([]);
  const [historico, setHistorico] = useState<Registro[]>([]);
  const [loading, setLoading] = useState(false);
  const [, forceTick] = useState(0);

  // Busca estilo PDV
  const [busca, setBusca] = useState("");
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [selecionado, setSelecionado] = useState<Prato | null>(null);
  const [mesa, setMesa] = useState("");
  const [modoRetroativo, setModoRetroativo] = useState(false);
  const [retroInicio, setRetroInicio] = useState("");
  const [retroFim, setRetroFim] = useState("");
  const [lancando, setLancando] = useState(false);
  const [erroLancamento, setErroLancamento] = useState<string | null>(null);
  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [finishing, setFinishing] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("cronometro_responsavel");
    if (saved) setResponsavel(saved);
    setNameChecked(true);
  }, []);

  useEffect(() => {
    fetch("/api/producao/pratos")
      .then((r) => r.json())
      .then((d: Prato[]) => {
        const rs = Array.from(new Set(Array.isArray(d) ? d.filter((p) => p.ativo).map((p) => p.restaurante).filter(Boolean) : []));
        setRestaurantesDisponiveis(rs);
        if (!restauranteUrl && rs.length === 1) setRestauranteInput(rs[0]);
      });
  }, [restauranteUrl]);

  const restaurante = restauranteUrl || restauranteInput;

  const load = useCallback(async () => {
    if (!responsavel || !restaurante) return;
    setLoading(true);
    const [prodRes, regRes, histRes] = await Promise.all([
      fetch(`/api/producao/pratos?restaurante=${encodeURIComponent(restaurante)}`).then((r) => r.json()),
      fetch(`/api/producao/registros?restaurante=${encodeURIComponent(restaurante)}&status=EM_ANDAMENTO`).then((r) => r.json()),
      fetch(`/api/producao/registros?restaurante=${encodeURIComponent(restaurante)}&status=CONCLUIDO&limit=20`).then((r) => r.json()),
    ]);
    setPratos(Array.isArray(prodRes) ? prodRes.filter((p: Prato) => p.ativo) : []);
    setEmAndamento(Array.isArray(regRes) ? regRes : []);
    setHistorico(Array.isArray(histRes) ? histRes : []);
    setLoading(false);
  }, [responsavel, restaurante]);

  useEffect(() => { load(); }, [load]);

  // Live tick pra atualizar o cronômetro visível a cada segundo
  useEffect(() => {
    const id = setInterval(() => forceTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, []);

  // Fecha o dropdown de busca ao clicar fora
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setBuscaAberta(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    if (!sucessoMsg) return;
    const t = setTimeout(() => setSucessoMsg(null), 3000);
    return () => clearTimeout(t);
  }, [sucessoMsg]);

  const confirmName = () => {
    if (!nomeInput.trim()) return;
    localStorage.setItem("cronometro_responsavel", nomeInput.trim());
    setResponsavel(nomeInput.trim());
  };

  const resultados = busca.trim()
    ? pratos.filter((p) =>
        p.nome.toLowerCase().includes(busca.trim().toLowerCase()) ||
        p.categoria.toLowerCase().includes(busca.trim().toLowerCase()),
      )
    : pratos;

  const selecionarPrato = (p: Prato) => {
    setSelecionado(p);
    setBusca(p.nome);
    setBuscaAberta(false);
    setModoRetroativo(false);
    setMesa("");
    setErroLancamento(null);
    const agora = toLocalInputValue(new Date());
    setRetroInicio(agora);
    setRetroFim(agora);
  };

  const limparSelecao = () => {
    setSelecionado(null);
    setBusca("");
    setMesa("");
    setModoRetroativo(false);
    setErroLancamento(null);
  };

  const iniciarAgora = async () => {
    if (!selecionado) return;
    setLancando(true);
    setErroLancamento(null);
    const res = await fetch("/api/producao/registros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pratoId: selecionado.id, restaurante, responsavel, mesa }),
    });
    setLancando(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErroLancamento(data.error ?? "Erro ao iniciar");
      return;
    }
    setSucessoMsg(`"${selecionado.nome}" iniciado`);
    limparSelecao();
    load();
  };

  const confirmarRetroativo = async () => {
    if (!selecionado || !retroInicio || !retroFim) return;
    const inicioIso = localInputToIso(retroInicio);
    const fimIso = localInputToIso(retroFim);
    if (!inicioIso || !fimIso) { setErroLancamento("Horários inválidos"); return; }

    setLancando(true);
    setErroLancamento(null);
    const res = await fetch("/api/producao/registros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pratoId: selecionado.id, restaurante, responsavel, mesa, inicio: inicioIso, fim: fimIso }),
    });
    setLancando(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setErroLancamento(data.error ?? "Erro ao lançar");
      return;
    }
    setSucessoMsg(`"${selecionado.nome}" lançado (retroativo)`);
    limparSelecao();
    load();
  };

  const concluir = async (registroId: string, nome: string) => {
    setFinishing(registroId);
    await fetch(`/api/producao/registros/${registroId}`, { method: "PATCH" });
    setFinishing(null);
    setSucessoMsg(`"${nome}" concluído`);
    load();
  };

  const retroValido = retroInicio && retroFim && new Date(retroFim).getTime() > new Date(retroInicio).getTime();

  if (!nameChecked) return null;

  if (!responsavel) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 w-full max-w-sm text-center">
          <Image src="/logo-ykedin-transparent.png" alt="Grupo Ykedin" width={140} height={50} className="object-contain mx-auto mb-4" />
          <ChefHat size={28} className="mx-auto mb-2 text-emerald-600" />
          <h1 className="font-bold text-gray-900 mb-1">Cronômetro da Cozinha</h1>
          <p className="text-sm text-gray-500 mb-4">Digite seu nome pra começar</p>
          <input
            autoFocus
            value={nomeInput}
            onChange={(e) => setNomeInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && confirmName()}
            placeholder="Seu nome"
            className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-3"
          />
          <button
            onClick={confirmName}
            disabled={!nomeInput.trim()}
            className="w-full bg-emerald-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
          >
            Continuar
          </button>
        </div>
      </div>
    );
  }

  if (!restaurante) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 w-full max-w-sm text-center">
          <ChefHat size={28} className="mx-auto mb-2 text-emerald-600" />
          <h1 className="font-bold text-gray-900 mb-1">Qual unidade?</h1>
          <select
            className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 mt-3 bg-white"
            value={restauranteInput}
            onChange={(e) => {
              setRestauranteInput(e.target.value);
              router.replace(`/cronometro?restaurante=${encodeURIComponent(e.target.value)}`);
            }}
          >
            <option value="">Selecione...</option>
            {restaurantesDisponiveis.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-20">
        <div className="flex items-center justify-between gap-3 max-w-5xl mx-auto">
          <div className="min-w-0">
            <h1 className="font-bold text-gray-900 truncate">{restaurante}</h1>
            <p className="text-xs text-gray-400 flex items-center gap-1">
              <User size={11} /> Operador: {responsavel}
              <button
                onClick={() => { localStorage.removeItem("cronometro_responsavel"); setResponsavel(""); }}
                className="text-gray-300 hover:text-gray-500 underline ml-1"
              >
                trocar
              </button>
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-sm font-semibold text-gray-900 tabular-nums">
              {new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </p>
            <p className="text-xs text-gray-400 capitalize">
              {new Date().toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })}
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-6 max-w-5xl mx-auto">
        {sucessoMsg && (
          <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">
            <Check size={15} /> {sucessoMsg}
          </div>
        )}

        {/* Busca estilo PDV */}
        <div ref={searchBoxRef} className="relative">
          <div className="relative">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={busca}
              onChange={(e) => { setBusca(e.target.value); setBuscaAberta(true); if (selecionado) setSelecionado(null); }}
              onFocus={() => setBuscaAberta(true)}
              placeholder="Buscar prato pra lançar..."
              className="w-full border border-gray-200 rounded-xl pl-10 pr-10 py-3.5 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white shadow-sm"
            />
            {busca && (
              <button
                onClick={limparSelecao}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500"
              >
                <X size={17} />
              </button>
            )}
          </div>

          {buscaAberta && !selecionado && (
            <div className="absolute z-30 mt-1.5 w-full bg-white rounded-xl border border-gray-100 shadow-lg max-h-80 overflow-y-auto">
              {resultados.length === 0 ? (
                <p className="text-sm text-gray-400 text-center py-6">Nenhum prato encontrado.</p>
              ) : (
                resultados.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => selecionarPrato(p)}
                    className="flex items-center justify-between w-full px-4 py-3 text-left hover:bg-emerald-50 transition-colors border-b border-gray-50 last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">{p.nome}</p>
                      <p className="text-xs text-gray-400">{p.categoria}</p>
                    </div>
                    <span className="text-xs text-gray-400 shrink-0 ml-3">meta {p.tempoAlvoMinutos}min</span>
                  </button>
                ))
              )}
            </div>
          )}

          {/* Painel do prato selecionado */}
          {selecionado && (
            <div className="mt-3 bg-white rounded-xl border border-emerald-200 p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="font-semibold text-gray-900">{selecionado.nome}</p>
                  <p className="text-xs text-gray-400">{selecionado.categoria} · meta {selecionado.tempoAlvoMinutos}min</p>
                </div>
                <button onClick={limparSelecao} className="text-gray-300 hover:text-gray-500">
                  <X size={18} />
                </button>
              </div>

              <div className="mb-3">
                <label className="block text-xs font-medium text-gray-600 mb-1">Mesa / Delivery / Balcão</label>
                <div className="relative">
                  <MapPin size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    value={mesa}
                    onChange={(e) => setMesa(e.target.value)}
                    placeholder="Nº da mesa, Delivery, Balcão..."
                    className="w-full border border-gray-200 rounded-lg pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {!modoRetroativo ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    onClick={iniciarAgora}
                    disabled={lancando}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    {lancando ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
                    Iniciar preparo agora
                  </button>
                  <button
                    onClick={() => setModoRetroativo(true)}
                    disabled={lancando}
                    className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-gray-100 text-gray-700 font-medium hover:bg-gray-200 disabled:opacity-50 transition-colors"
                  >
                    <History size={16} />
                    Já pronto — lançar retroativo
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Início do preparo</label>
                      <input
                        type="datetime-local"
                        value={retroInicio}
                        onChange={(e) => setRetroInicio(e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-600 mb-1">Término do preparo</label>
                      <input
                        type="datetime-local"
                        value={retroFim}
                        onChange={(e) => setRetroFim(e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>
                  {!retroValido && retroInicio && retroFim && (
                    <p className="text-xs text-red-500 flex items-center gap-1"><AlertCircle size={12} /> Término deve ser depois do início.</p>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={confirmarRetroativo}
                      disabled={lancando || !retroValido}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                      {lancando ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                      Confirmar lançamento
                    </button>
                    <button
                      onClick={() => setModoRetroativo(false)}
                      disabled={lancando}
                      className="px-4 py-3 rounded-lg text-gray-500 hover:bg-gray-100 font-medium transition-colors"
                    >
                      Voltar
                    </button>
                  </div>
                </div>
              )}

              {erroLancamento && <p className="text-sm text-red-500 mt-2">{erroLancamento}</p>}
            </div>
          )}
        </div>

        {/* Quadro KDS — pratos em andamento */}
        <div>
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1.5">
              <Clock size={12} /> Em andamento
            </h2>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-gray-300" /> Dentro do tempo</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Perto da meta</span>
              <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-400" /> Passou da meta</span>
            </div>
          </div>
          {loading ? (
            <div className="flex items-center justify-center h-32 text-gray-400">
              <Loader2 size={22} className="animate-spin mr-2" /> Carregando...
            </div>
          ) : emAndamento.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">Nenhum prato em preparo no momento.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {emAndamento.map((r) => {
                const min = elapsedMinutes(r.inicio);
                const cls = progressoClasses(min, r.tempoAlvoMinutos);
                return (
                  <div key={r.id} className={`rounded-xl border-2 p-4 flex flex-col gap-2 ${cls.border} ${cls.bg}`}>
                    <div>
                      <p className="font-bold text-gray-900 leading-tight">{r.pratoNome}</p>
                      {r.mesa && (
                        <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1 mt-0.5">
                          <MapPin size={11} /> {r.mesa}
                        </p>
                      )}
                      {r.responsavel && <p className="text-xs text-gray-400 truncate">{r.responsavel}</p>}
                    </div>
                    <p className={`text-3xl font-mono tabular-nums ${cls.text}`}>
                      {Math.floor(min)}:{String(Math.floor((min % 1) * 60)).padStart(2, "0")}
                    </p>
                    {r.tempoAlvoMinutos > 0 && (
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full w-fit ${cls.badge}`}>
                        meta {r.tempoAlvoMinutos}min
                      </span>
                    )}
                    <button
                      onClick={() => concluir(r.id, r.pratoNome)}
                      disabled={finishing === r.id}
                      className="mt-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                    >
                      {finishing === r.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                      Concluir
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Histórico — pratos concluídos recentemente (inclui lançamentos retroativos) */}
        <div>
          <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <History size={12} /> Histórico
          </h2>
          {!loading && historico.length === 0 ? (
            <p className="text-sm text-gray-400 py-6 text-center">Nenhum prato concluído ainda.</p>
          ) : (
            <div className="bg-white rounded-xl border border-gray-100 divide-y divide-gray-50 overflow-hidden">
              {historico.map((r) => {
                const cls = progressoClasses(r.tempoMinutos ?? 0, r.tempoAlvoMinutos);
                return (
                  <div key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 truncate">
                        {r.pratoNome}
                        {r.mesa && <span className="text-emerald-700 font-semibold"> · {r.mesa}</span>}
                      </p>
                      <p className="text-xs text-gray-400 truncate">
                        {r.responsavel ? `${r.responsavel} · ` : ""}
                        {formatHora(r.inicio)}{r.fim ? ` – ${formatHora(r.fim)}` : ""}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold px-2 py-1 rounded-full shrink-0 ${cls.badge || "bg-gray-100 text-gray-500"}`}>
                      {r.tempoMinutos != null ? `${Math.round(r.tempoMinutos)}min` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CronometroPage() {
  return (
    <Suspense fallback={null}>
      <CronometroPublico />
    </Suspense>
  );
}
