"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Loader2, Check, Plus, Trash2, Paperclip, X,
  AlertTriangle, ClipboardList, Lock, LockOpen, Sun, Moon, ChevronDown, ChevronUp,
} from "lucide-react";

// ─── Tipos ──────────────────────────────────────────────────────────────────

type Turno = "ALMOCO" | "JANTAR";
type Momento = "ABERTURA" | "FECHAMENTO";
type Local = "SEPARADO" | "GAVETA";

type ContagemState = {
  moedasGuardadas: string;
  notas200: string; notas100: string; notas50: string; notas20: string; notas10: string; notas5: string; notas2: string;
  moedas1: string; moedas050: string; moedas025: string; moedas010: string; moedas005: string;
};

type ApontamentoItem = { tipo: "SAIDA_NAO_LANCADA" | "PENDENCIA"; descricao: string; responsavel: string; data: string; valor: string };

type Anexo = { nome: string; mimeType: string; dados: string };

type Operacao = {
  id: string; numero: number; observacao: string | null; numeroControle: string | null;
  dinheiro: number; debito: number; credito: number; creditoOnline: number; ifoodOnline: number; pedeaiOnline: number;
  refeicao: number; alimentacao: number; valePresente: number; depositoPix: number;
  pixViaChave: number; anexoPix: string | null;
};
type Movimento = { id: string; tipo: "ENTRADA" | "SAIDA"; descricao: string | null; valor: number; horario: string | null; anexo: string | null };
type Apontamento = { id: string; momento: Momento; tipo: string; descricao: string | null; responsavel: string | null; data: string | null; valor: number };
type Contagem = { id: string; momento: Momento; local: Local } & Record<string, number>;
type ResultadoDinheiro = { inicial: number; vendas: number; entradas: number; saidas: number; esperado: number; contado: number | null; quebra: number | null };
type LinhaCartao = { esperado: number; conferido: number; diferenca: number };
type ResultadoCartao = {
  debito: LinhaCartao; credito: LinhaCartao; pix: LinhaCartao; voucher: LinhaCartao;
  esperadoTotal: number; conferidoTotal: number; diferencaTotal: number;
  creditoOnlineTotal: number; ifoodOnlineTotal: number; pedeaiOnlineTotal: number; pixViaChaveTotal: number; outroRestauranteTotal: number;
};
type Maquina = { id: string; sn: string; apelido: string | null };
type ConciliacaoMaquina = {
  id: string; maquinaId: string | null; snManual: string | null;
  valorDebito: number; valorCredito: number; valorPix: number; valorVoucher: number;
  outroRestauranteNome: string | null; outroDebito: number; outroCredito: number; outroPix: number; outroVoucher: number;
};

type ConferenciaDetalhe = {
  conferencia: {
    id: string; restaurante: string; data: string; turno: Turno; status: "ABERTO" | "FECHADO";
    responsavelAbertura: string | null; responsavelFechamento: string | null; abertoEm: string; fechadoEm: string | null;
  };
  operacoes: Operacao[];
  movimentos: Movimento[];
  apontamentos: Apontamento[];
  contagens: Contagem[];
  conciliacoesMaquinas: ConciliacaoMaquina[];
  dinheiro: ResultadoDinheiro;
  cartao: ResultadoCartao;
  totaisSemCarteira: Record<string, number>;
};

// ─── Constantes ─────────────────────────────────────────────────────────────

const NOTAS = [
  { key: "notas200", valor: 200 }, { key: "notas100", valor: 100 }, { key: "notas50", valor: 50 },
  { key: "notas20", valor: 20 }, { key: "notas10", valor: 10 }, { key: "notas5", valor: 5 }, { key: "notas2", valor: 2 },
] as const;
const MOEDAS = [
  { key: "moedas1", valor: 1, label: "R$1" }, { key: "moedas050", valor: 0.5, label: "R$0,50" },
  { key: "moedas025", valor: 0.25, label: "R$0,25" }, { key: "moedas010", valor: 0.1, label: "R$0,10" },
  { key: "moedas005", valor: 0.05, label: "R$0,05" },
] as const;

const emptyContagem = (): ContagemState => ({
  moedasGuardadas: "0",
  notas200: "0", notas100: "0", notas50: "0", notas20: "0", notas10: "0", notas5: "0", notas2: "0",
  moedas1: "0", moedas050: "0", moedas025: "0", moedas010: "0", moedas005: "0",
});

function valorContagem(c: ContagemState): number {
  const n = (v: string) => Number(v) || 0;
  return (
    n(c.moedasGuardadas)
    + NOTAS.reduce((s, x) => s + n(c[x.key as keyof ContagemState]) * x.valor, 0)
    + MOEDAS.reduce((s, x) => s + n(c[x.key as keyof ContagemState]) * x.valor, 0)
  );
}

function valorContagemRow(c: Contagem): number {
  const n = (k: string) => Number(c[k]) || 0;
  return (
    n("moedasGuardadas")
    + NOTAS.reduce((s, x) => s + n(x.key) * x.valor, 0)
    + MOEDAS.reduce((s, x) => s + n(x.key) * x.valor, 0)
  );
}

function numerizar(c: ContagemState) {
  const n = (v: string) => Number(v) || 0;
  return {
    moedasGuardadas: n(c.moedasGuardadas),
    notas200: n(c.notas200), notas100: n(c.notas100), notas50: n(c.notas50), notas20: n(c.notas20),
    notas10: n(c.notas10), notas5: n(c.notas5), notas2: n(c.notas2),
    moedas1: n(c.moedas1), moedas050: n(c.moedas050), moedas025: n(c.moedas025), moedas010: n(c.moedas010), moedas005: n(c.moedas005),
  };
}

function fmtMoeda(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

// Comprime foto antes de anexar (evita estourar o limite de corpo da Vercel com foto de
// celular); PDF passa direto sem compressão (mesmo padrão de src/app/integracao/page.tsx).
async function arquivoParaAnexo(file: File): Promise<Anexo> {
  if (!file.type.startsWith("image/")) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    return { nome: file.name, mimeType: file.type || "application/pdf", dados: dataUrl.split(",")[1] };
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) { height = Math.round((height * maxDim) / width); width = maxDim; }
          else { width = Math.round((width * maxDim) / height); height = maxDim; }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width; canvas.height = height;
        canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.onerror = reject;
      img.src = e.target!.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  return { nome: file.name, mimeType: "image/jpeg", dados: dataUrl.split(",")[1] };
}

function AnexoField({ label, value, onChange }: { label: string; value: Anexo | null; onChange: (a: Anexo | null) => void }) {
  const [loading, setLoading] = useState(false);
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      {value ? (
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 text-xs text-emerald-700">
          <Paperclip size={12} className="shrink-0" />
          <span className="flex-1 min-w-0 truncate">{value.nome}</span>
          <button onClick={() => onChange(null)} className="text-emerald-600 hover:text-emerald-800 shrink-0"><X size={13} /></button>
        </div>
      ) : (
        <label className="flex items-center justify-center gap-1.5 border-2 border-dashed border-gray-300 rounded-lg py-2 text-xs text-gray-500 hover:border-emerald-400 hover:text-emerald-600 cursor-pointer transition-colors">
          {loading ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}
          {loading ? "Processando..." : "Anexar foto/PDF"}
          <input
            type="file" accept="image/*,.pdf" className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              setLoading(true);
              try { onChange(await arquivoParaAnexo(f)); }
              catch { alert("Erro ao processar o arquivo. Tente outro."); }
              finally { setLoading(false); }
            }}
          />
        </label>
      )}
    </div>
  );
}

const TURNO_LABEL: Record<Turno, string> = { ALMOCO: "Almoço", JANTAR: "Jantar" };

// ─── Sub-componente: contagem de cédulas/moedas ────────────────────────────

function ContagemFields({ title, value, onChange }: { title: string; value: ContagemState; onChange: (v: ContagemState) => void }) {
  const set = (key: keyof ContagemState, val: string) => onChange({ ...value, [key]: val });
  return (
    <div className="bg-gray-50 rounded-xl border border-gray-100 p-3.5">
      <div className="flex items-center justify-between mb-2.5">
        <p className="text-sm font-semibold text-gray-800">{title}</p>
        <p className="text-sm font-bold text-emerald-700">{fmtMoeda(valorContagem(value))}</p>
      </div>
      <div className="mb-2.5">
        <label className="block text-xs text-gray-500 mb-1">Moedas guardadas (R$)</label>
        <input
          type="number" inputMode="decimal" value={value.moedasGuardadas}
          onChange={(e) => set("moedasGuardadas", e.target.value)}
          className="w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 mb-2">
        {NOTAS.map((n) => (
          <div key={n.key}>
            <label className="block text-[10px] text-gray-400 text-center mb-0.5">R${n.valor}</label>
            <input
              type="number" inputMode="numeric" min={0} value={value[n.key as keyof ContagemState]}
              onChange={(e) => set(n.key as keyof ContagemState, e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-1 py-1.5 text-sm text-center bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {MOEDAS.map((m) => (
          <div key={m.key}>
            <label className="block text-[10px] text-gray-400 text-center mb-0.5">{m.label}</label>
            <input
              type="number" inputMode="numeric" min={0} value={value[m.key as keyof ContagemState]}
              onChange={(e) => set(m.key as keyof ContagemState, e.target.value)}
              className="w-full border border-gray-200 rounded-lg px-1 py-1.5 text-sm text-center bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Sub-componente: lista de apontamentos (saídas não lançadas / pendências) ──

function ApontamentosList({
  title, tipo, items, onChange,
}: { title: string; tipo: "SAIDA_NAO_LANCADA" | "PENDENCIA"; items: ApontamentoItem[]; onChange: (items: ApontamentoItem[]) => void }) {
  const add = () => onChange([...items, { tipo, descricao: "", responsavel: "", data: new Date().toISOString().slice(0, 10), valor: "" }]);
  const update = (i: number, patch: Partial<ApontamentoItem>) => onChange(items.map((it, idx) => idx === i ? { ...it, ...patch } : it));
  const remove = (i: number) => onChange(items.filter((_, idx) => idx !== i));

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <p className="text-xs font-semibold text-gray-600">{title}</p>
        <button onClick={add} className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 font-medium">
          <Plus size={12} /> Adicionar
        </button>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-gray-400">Nenhum lançamento.</p>
      ) : (
        <div className="space-y-1.5">
          {items.map((it, i) => (
            <div key={i} className="flex items-center gap-1.5 bg-gray-50 rounded-lg p-1.5">
              <input
                placeholder="Motivo (obrigatório)" value={it.descricao} onChange={(e) => update(i, { descricao: e.target.value })}
                className="flex-1 min-w-0 border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <input
                placeholder="Responsável" value={it.responsavel} onChange={(e) => update(i, { responsavel: e.target.value })}
                className="w-24 border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <input
                type="number" inputMode="decimal" placeholder="Valor" value={it.valor} onChange={(e) => update(i, { valor: e.target.value })}
                className="w-20 border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button onClick={() => remove(i)} className="text-red-400 hover:text-red-600 shrink-0"><Trash2 size={13} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="bg-white rounded-xl border border-gray-100 p-4">{children}</div>;
}

/** Toda linha preenchida (com valor ou descrição) precisa ter motivo — linhas em branco são ignoradas. */
function apontamentoSemMotivo(items: ApontamentoItem[]): boolean {
  return items.some((it) => (it.descricao || it.valor) && !it.descricao.trim());
}

// ─── Sub-componente: pendências em aberto da unidade (saídas não lançadas/devendo,       ──
// ─── carregadas de qualquer turno anterior, até serem marcadas como pagas) ──────────────

const TIPO_PENDENCIA_LABEL: Record<string, string> = { SAIDA_NAO_LANCADA: "Saída não lançada", PENDENCIA: "Devendo" };

type PendenciaItem = {
  id: string; tipo: string; descricao: string | null; responsavel: string | null; data: string | null; valor: number;
  conferenciaData: string | null; conferenciaTurno: string | null;
};

function PendenciasAbertas({ restaurante }: { restaurante: string }) {
  const [itens, setItens] = useState<PendenciaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagando, setPagando] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch(`/api/caixa/pendencias?restaurante=${encodeURIComponent(restaurante)}&status=ABERTA`)
      .then((r) => r.json())
      .then((d) => setItens(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [restaurante]);

  useEffect(load, [load]);

  const marcarPaga = async (id: string) => {
    setPagando(id);
    await fetch(`/api/caixa/pendencias/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "PAGA" }),
    });
    setPagando(null);
    load();
  };

  if (loading || itens.length === 0) return null;

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle size={15} className="text-amber-500" />
        <h2 className="font-bold text-gray-900">Pendências em aberto</h2>
        <span className="text-xs text-gray-400">· {itens.length}</span>
      </div>
      <div className="divide-y divide-gray-50">
        {itens.map((p) => (
          <div key={p.id} className="flex items-center gap-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm text-gray-800 truncate">{p.descricao}</p>
              <p className="text-xs text-gray-400">
                {TIPO_PENDENCIA_LABEL[p.tipo] ?? p.tipo}
                {p.responsavel ? ` · ${p.responsavel}` : ""}
                {p.conferenciaData ? ` · ${new Date(p.conferenciaData + "T12:00:00").toLocaleDateString("pt-BR")}` : ""}
              </p>
            </div>
            <span className="text-sm font-semibold text-gray-700 shrink-0">{fmtMoeda(p.valor)}</span>
            <button
              onClick={() => marcarPaga(p.id)} disabled={pagando === p.id}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 disabled:opacity-50 shrink-0"
            >
              {pagando === p.id ? <Loader2 size={13} className="animate-spin" /> : "Marcar paga"}
            </button>
          </div>
        ))}
      </div>
    </Card>
  );
}

// ─── Componente principal ───────────────────────────────────────────────────

function CaixaPublico() {
  const params = useSearchParams();
  const restaurante = params.get("restaurante") ?? "";

  const [nameChecked, setNameChecked] = useState(false);
  const [responsavel, setResponsavel] = useState("");
  const [nomeInput, setNomeInput] = useState("");

  const [turno, setTurno] = useState<Turno | null>(null);
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));

  const [loading, setLoading] = useState(false);
  const [detalhe, setDetalhe] = useState<ConferenciaDetalhe | null>(null);
  const [naoExiste, setNaoExiste] = useState(false);

  const [sucessoMsg, setSucessoMsg] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("caixa_responsavel");
    if (saved) setResponsavel(saved);
    setNameChecked(true);
  }, []);

  useEffect(() => {
    if (!sucessoMsg) return;
    const t = setTimeout(() => setSucessoMsg(null), 3000);
    return () => clearTimeout(t);
  }, [sucessoMsg]);

  const load = useCallback(async () => {
    if (!responsavel || !restaurante || !turno) return;
    setLoading(true);
    setErro(null);
    const lista = await fetch(`/api/caixa/conferencias?restaurante=${encodeURIComponent(restaurante)}&data=${data}&turno=${turno}`).then((r) => r.json());
    if (Array.isArray(lista) && lista.length > 0) {
      setNaoExiste(false);
      const full = await fetch(`/api/caixa/conferencias/${lista[0].id}`).then((r) => r.json());
      setDetalhe(full);
    } else {
      setNaoExiste(true);
      setDetalhe(null);
    }
    setLoading(false);
  }, [responsavel, restaurante, turno, data]);

  useEffect(() => { load(); }, [load]);

  const confirmName = () => {
    if (!nomeInput.trim()) return;
    localStorage.setItem("caixa_responsavel", nomeInput.trim());
    setResponsavel(nomeInput.trim());
  };

  if (!nameChecked) return null;

  if (!restaurante) {
    return (
      <ShellCentro>
        <ClipboardList size={28} className="mx-auto mb-2 text-emerald-600" />
        <h1 className="font-bold text-gray-900 mb-1">Conferência de Caixa</h1>
        <p className="text-sm text-gray-500">Peça o link de acesso pro seu gestor — ele é específico da sua unidade.</p>
      </ShellCentro>
    );
  }

  if (!responsavel) {
    return (
      <ShellCentro>
        <ClipboardList size={28} className="mx-auto mb-2 text-emerald-600" />
        <h1 className="font-bold text-gray-900 mb-1">Conferência de Caixa</h1>
        <p className="text-sm text-gray-500 mb-4">Digite seu nome pra começar</p>
        <input
          autoFocus value={nomeInput} onChange={(e) => setNomeInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && confirmName()}
          placeholder="Seu nome"
          className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-emerald-500 mb-3"
        />
        <button
          onClick={confirmName} disabled={!nomeInput.trim()}
          className="w-full bg-emerald-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 transition-colors"
        >
          Continuar
        </button>
      </ShellCentro>
    );
  }

  // ── Etapa 1: turno + data (inalterada) ──────────────────────────────────
  if (!turno) {
    return (
      <ShellCentro>
        <ClipboardList size={28} className="mx-auto mb-2 text-emerald-600" />
        <h1 className="font-bold text-gray-900 mb-1">{restaurante}</h1>
        <p className="text-sm text-gray-500 mb-4">Operador: {responsavel}</p>
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-600 mb-1">Data</label>
          <input
            type="date" value={data} onChange={(e) => setData(e.target.value)}
            className="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => setTurno("ALMOCO")}
            className="flex flex-col items-center gap-1.5 border-2 border-gray-200 rounded-xl py-4 hover:border-emerald-400 hover:bg-emerald-50 transition-colors"
          >
            <Sun size={20} className="text-amber-500" /> <span className="text-sm font-semibold text-gray-700">Almoço</span>
          </button>
          <button
            onClick={() => setTurno("JANTAR")}
            className="flex flex-col items-center gap-1.5 border-2 border-gray-200 rounded-xl py-4 hover:border-emerald-400 hover:bg-emerald-50 transition-colors"
          >
            <Moon size={20} className="text-indigo-500" /> <span className="text-sm font-semibold text-gray-700">Jantar</span>
          </button>
        </div>
      </ShellCentro>
    );
  }

  // ── Etapa 2: tudo numa tela só ───────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-20">
        <div className="flex items-center justify-between gap-3 max-w-3xl mx-auto">
          <div className="min-w-0">
            <h1 className="font-bold text-gray-900 truncate">{restaurante}</h1>
            <p className="text-xs text-gray-400">{TURNO_LABEL[turno]} · {new Date(data + "T12:00:00").toLocaleDateString("pt-BR")} · {responsavel}</p>
          </div>
          <button onClick={() => setTurno(null)} className="text-xs text-gray-400 hover:text-gray-600 shrink-0">Trocar turno</button>
        </div>
      </div>

      <div className="p-4 max-w-3xl mx-auto space-y-4">
        {sucessoMsg && (
          <div className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-700">
            <Check size={15} /> {sucessoMsg}
          </div>
        )}
        {erro && (
          <div className="flex items-center gap-2 px-4 py-2.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
            <AlertTriangle size={15} /> {erro}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center h-32 text-gray-400">
            <Loader2 size={22} className="animate-spin mr-2" /> Carregando...
          </div>
        ) : naoExiste ? (
          <AberturaCompleta
            restaurante={restaurante} data={data} turno={turno} responsavel={responsavel}
            onSuccess={() => { setSucessoMsg("Caixa aberto!"); load(); }}
            onError={setErro}
          />
        ) : detalhe ? (
          <TelaUnica detalhe={detalhe} responsavel={responsavel} onReload={load} onSuccess={setSucessoMsg} onError={setErro} />
        ) : null}
      </div>
    </div>
  );
}

function ShellCentro({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 w-full max-w-sm text-center">
        {children}
      </div>
    </div>
  );
}

// ─── Abertura (antes de existir a conferência) ─────────────────────────────

function AberturaCompleta({
  restaurante, data, turno, responsavel, onSuccess, onError,
}: { restaurante: string; data: string; turno: Turno; responsavel: string; onSuccess: () => void; onError: (e: string) => void }) {
  const [contagemSeparado, setContagemSeparado] = useState(emptyContagem());
  const [contagemGaveta, setContagemGaveta] = useState(emptyContagem());
  const [saidasNaoLancadas, setSaidasNaoLancadas] = useState<ApontamentoItem[]>([]);
  const [pendencias, setPendencias] = useState<ApontamentoItem[]>([]);
  const [saving, setSaving] = useState(false);

  const total = valorContagem(contagemSeparado) + valorContagem(contagemGaveta);

  const abrir = async () => {
    onError("");
    if (apontamentoSemMotivo(saidasNaoLancadas) || apontamentoSemMotivo(pendencias)) {
      onError("Motivo é obrigatório em saída não lançada / devendo");
      return;
    }
    setSaving(true);
    const contagens = [
      { momento: "ABERTURA", local: "SEPARADO", ...numerizar(contagemSeparado) },
      { momento: "ABERTURA", local: "GAVETA", ...numerizar(contagemGaveta) },
    ];
    const apontamentos = [
      ...saidasNaoLancadas.filter((a) => a.descricao || a.valor).map((a) => ({ ...a, momento: "ABERTURA", valor: Number(a.valor) || 0 })),
      ...pendencias.filter((a) => a.descricao || a.valor).map((a) => ({ ...a, momento: "ABERTURA", valor: Number(a.valor) || 0 })),
    ];
    const res = await fetch("/api/caixa/conferencias", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurante, data, turno, responsavelAbertura: responsavel, contagens, apontamentos }),
    });
    setSaving(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      onError(d.error ?? "Erro ao abrir o caixa");
      return;
    }
    onSuccess();
  };

  return (
    <div className="space-y-4">
      <PendenciasAbertas restaurante={restaurante} />
      <Card>
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <LockOpen size={15} className="text-emerald-600" />
          <h2 className="font-bold text-gray-900">Abertura de Caixa</h2>
        </div>
        <p className="text-sm font-bold text-emerald-700">{fmtMoeda(total)}</p>
      </div>

      <p className="text-xs font-semibold text-gray-600 mb-2">Contagem de cédulas e moedas</p>
      <div className="space-y-2 mb-4">
        <ContagemFields title="Separado / guardado" value={contagemSeparado} onChange={setContagemSeparado} />
        <ContagemFields title="Na gaveta" value={contagemGaveta} onChange={setContagemGaveta} />
      </div>

      <div className="space-y-3 mb-4">
        <ApontamentosList title="Saídas não lançadas" tipo="SAIDA_NAO_LANCADA" items={saidasNaoLancadas} onChange={setSaidasNaoLancadas} />
        <ApontamentosList title="Devendo (fica em aberto até ser pago)" tipo="PENDENCIA" items={pendencias} onChange={setPendencias} />
      </div>

      <button
        onClick={abrir} disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-emerald-600 text-white rounded-lg py-3 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
      >
        {saving ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
        Abrir Caixa
      </button>
      </Card>
    </div>
  );
}

// ─── Tela única (caixa já existe — abertura resumida + vendas + movimentos + fechamento) ──

function TelaUnica({
  detalhe, responsavel, onReload, onSuccess, onError,
}: { detalhe: ConferenciaDetalhe; responsavel: string; onReload: () => void; onSuccess: (m: string) => void; onError: (e: string) => void }) {
  const { conferencia, dinheiro } = detalhe;
  const aberto = conferencia.status === "ABERTO";
  const contagensAbertura = detalhe.contagens.filter((c) => c.momento === "ABERTURA");
  const apontamentosAbertura = detalhe.apontamentos.filter((a) => a.momento === "ABERTURA");
  const apontamentosFechamento = detalhe.apontamentos.filter((a) => a.momento === "FECHAMENTO");
  const contagensFechamento = detalhe.contagens.filter((c) => c.momento === "FECHAMENTO");

  return (
    <div className="space-y-4">
      <PendenciasAbertas restaurante={conferencia.restaurante} />
      <AberturaResumo conferencia={conferencia} inicial={dinheiro.inicial} contagens={contagensAbertura} apontamentos={apontamentosAbertura} />

      <VendasSection conferenciaId={conferencia.id} operacoes={detalhe.operacoes} totaisSemCarteira={detalhe.totaisSemCarteira} podeEditar={aberto} onReload={onReload} onSuccess={onSuccess} onError={onError} />

      <MovimentosSection conferenciaId={conferencia.id} movimentos={detalhe.movimentos} podeEditar={aberto} onReload={onReload} onSuccess={onSuccess} onError={onError} />

      {aberto ? (
        <FechamentoForm
          conferenciaId={conferencia.id} restaurante={conferencia.restaurante} responsavel={responsavel} dinheiro={dinheiro}
          cartao={detalhe.cartao}
          onSuccess={() => { onSuccess("Caixa fechado!"); onReload(); }} onError={onError}
        />
      ) : (
        <FechamentoResumo conferencia={conferencia} dinheiro={dinheiro} cartao={detalhe.cartao} contagens={contagensFechamento} apontamentos={apontamentosFechamento} conciliacoesMaquinas={detalhe.conciliacoesMaquinas} />
      )}
    </div>
  );
}

// ─── Resumo da abertura (compacto, expansível) ─────────────────────────────

function AberturaResumo({
  conferencia, inicial, contagens, apontamentos,
}: { conferencia: ConferenciaDetalhe["conferencia"]; inicial: number; contagens: Contagem[]; apontamentos: Apontamento[] }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Card>
      <button onClick={() => setAberto((v) => !v)} className="w-full flex items-center justify-between">
        <div className="flex items-center gap-2">
          <LockOpen size={15} className="text-emerald-600" />
          <div className="text-left">
            <p className="font-bold text-gray-900 text-sm">Abertura</p>
            <p className="text-xs text-gray-400">{conferencia.responsavelAbertura} · {new Date(conferencia.abertoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <p className="text-sm font-bold text-emerald-700">{fmtMoeda(inicial)}</p>
          {aberto ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
        </div>
      </button>
      {aberto && (
        <div className="mt-3 pt-3 border-t border-gray-100 space-y-2">
          {contagens.map((c) => (
            <p key={c.id} className="text-xs text-gray-500">
              {c.local === "SEPARADO" ? "Separado" : "Gaveta"}: {fmtMoeda(valorContagemRow(c))}
            </p>
          ))}
          {apontamentos.length > 0 && (
            <div className="pt-1">
              {apontamentos.map((a) => (
                <p key={a.id} className="text-xs text-gray-500">
                  {a.tipo === "PENDENCIA" ? "Pendência" : "Saída não lançada"}: {a.descricao} — {fmtMoeda(a.valor)} ({a.responsavel})
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ─── Vendas ─────────────────────────────────────────────────────────────────

const CAMPOS_OPERACAO = [
  { key: "dinheiro", label: "Dinheiro" }, { key: "debito", label: "Débito" }, { key: "credito", label: "Crédito" },
  { key: "creditoOnline", label: "Créd. Online" }, { key: "ifoodOnline", label: "iFood" }, { key: "pedeaiOnline", label: "Pede.aí" },
  { key: "refeicao", label: "Refeição" }, { key: "alimentacao", label: "Alimentação" },
  { key: "valePresente", label: "Vale Pres." }, { key: "depositoPix", label: "PIX" },
] as const;

function VendasSection({
  conferenciaId, operacoes, totaisSemCarteira, podeEditar, onReload, onSuccess, onError,
}: {
  conferenciaId: string; operacoes: Operacao[]; totaisSemCarteira: Record<string, number>; podeEditar: boolean;
  onReload: () => void; onSuccess: (m: string) => void; onError: (e: string) => void;
}) {
  const [numeroControle, setNumeroControle] = useState("");
  const [observacao, setObservacao] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [pixViaChave, setPixViaChave] = useState(false);
  const [anexoPix, setAnexoPix] = useState<Anexo | null>(null);
  const [saving, setSaving] = useState(false);

  const totalNovaVenda = CAMPOS_OPERACAO.reduce((s, c) => s + (Number(valores[c.key]) || 0), 0);
  const temPix = (Number(valores.depositoPix) || 0) > 0;
  const precisaAnexoPix = temPix && pixViaChave;

  const lancar = async () => {
    if (precisaAnexoPix && !anexoPix) { onError("Anexe o comprovante do PIX via chave"); return; }
    setSaving(true);
    const res = await fetch(`/api/caixa/conferencias/${conferenciaId}/operacoes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        numeroControle: numeroControle || null, observacao: observacao || null,
        ...Object.fromEntries(CAMPOS_OPERACAO.map((c) => [c.key, Number(valores[c.key]) || 0])),
        pixViaChave: temPix ? pixViaChave : false,
        anexoPix: precisaAnexoPix ? anexoPix : null,
      }),
    });
    setSaving(false);
    if (!res.ok) { const d = await res.json().catch(() => ({})); onError(d.error ?? "Erro ao lançar venda"); return; }
    setNumeroControle(""); setObservacao(""); setValores({}); setPixViaChave(false); setAnexoPix(null);
    onSuccess("Venda lançada");
    onReload();
  };

  return (
    <Card>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-bold text-gray-900 text-sm">Vendas ({operacoes.length})</h3>
        <p className="text-xs text-gray-400">
          Déb. {fmtMoeda(totaisSemCarteira.debito || 0)} · Créd. {fmtMoeda(totaisSemCarteira.credito || 0)} · PIX {fmtMoeda(totaisSemCarteira.depositoPix || 0)}
        </p>
      </div>

      {podeEditar && (
        <div className="bg-gray-50 rounded-xl border border-gray-100 p-3 mb-3">
          <div className="grid grid-cols-2 gap-2 mb-2">
            <input placeholder="Nº controle/comanda" value={numeroControle} onChange={(e) => setNumeroControle(e.target.value)} className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <input placeholder="Observação" value={observacao} onChange={(e) => setObservacao(e.target.value)} className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <div className="grid grid-cols-4 gap-1.5 mb-2">
            {CAMPOS_OPERACAO.map((c) => (
              <div key={c.key}>
                <label className="block text-[10px] text-gray-400 mb-0.5 truncate">{c.label}</label>
                <input
                  type="number" inputMode="decimal" value={valores[c.key] ?? ""}
                  onChange={(e) => setValores((v) => ({ ...v, [c.key]: e.target.value }))}
                  placeholder="0" className="w-full border border-gray-200 rounded-lg px-1.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            ))}
          </div>
          {temPix && (
            <div className="mb-2">
              <label className="block text-[10px] text-gray-400 mb-1">PIX recebido via</label>
              <div className="flex gap-2">
                <button onClick={() => setPixViaChave(false)} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border-2 ${!pixViaChave ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 text-gray-500 bg-white"}`}>Máquina</button>
                <button onClick={() => setPixViaChave(true)} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border-2 ${pixViaChave ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 text-gray-500 bg-white"}`}>Chave PIX</button>
              </div>
              {pixViaChave && (
                <div className="mt-2">
                  <AnexoField label="Comprovante do PIX" value={anexoPix} onChange={setAnexoPix} />
                </div>
              )}
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-gray-700">Total: {fmtMoeda(totalNovaVenda)}</p>
            <button
              onClick={lancar} disabled={saving || totalNovaVenda <= 0 || (precisaAnexoPix && !anexoPix)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Lançar venda
            </button>
          </div>
        </div>
      )}

      {operacoes.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-3">Nenhuma venda lançada ainda.</p>
      ) : (
        <div className="divide-y divide-gray-50 max-h-52 overflow-y-auto">
          {operacoes.slice().reverse().map((o) => {
            const total = o.dinheiro + o.debito + o.credito + o.creditoOnline + o.ifoodOnline + o.pedeaiOnline + o.refeicao + o.alimentacao + o.valePresente + o.depositoPix;
            return (
              <div key={o.id} className="flex items-center justify-between py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-gray-800 flex items-center gap-1.5">
                    #{o.numero} {o.numeroControle ? `· ${o.numeroControle}` : ""}
                    {!!o.pixViaChave && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">PIX chave</span>
                    )}
                    {o.anexoPix && (
                      <a href={`/api/caixa/operacoes/${o.id}/anexo-pix`} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:text-emerald-800">
                        <Paperclip size={12} />
                      </a>
                    )}
                  </p>
                  {o.observacao && <p className="text-xs text-gray-400 truncate">{o.observacao}</p>}
                </div>
                <p className="font-semibold text-gray-900 shrink-0">{fmtMoeda(total)}</p>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

// ─── Movimentos ─────────────────────────────────────────────────────────────

function MovimentosSection({
  conferenciaId, movimentos, podeEditar, onReload, onSuccess, onError,
}: { conferenciaId: string; movimentos: Movimento[]; podeEditar: boolean; onReload: () => void; onSuccess: (m: string) => void; onError: (e: string) => void }) {
  const [tipo, setTipo] = useState<"ENTRADA" | "SAIDA">("SAIDA");
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [anexo, setAnexo] = useState<Anexo | null>(null);
  const [saving, setSaving] = useState(false);

  const lancar = async () => {
    if (!valor || isNaN(Number(valor)) || Number(valor) <= 0) { onError("Informe um valor válido"); return; }
    if (!anexo) { onError("Anexe a nota/comprovante do lançamento"); return; }
    setSaving(true);
    const res = await fetch(`/api/caixa/conferencias/${conferenciaId}/movimentos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, descricao: descricao || null, valor: Number(valor), horario: new Date().toTimeString().slice(0, 5), anexo }),
    });
    setSaving(false);
    if (!res.ok) { const d = await res.json().catch(() => ({})); onError(d.error ?? "Erro ao lançar"); return; }
    setDescricao(""); setValor(""); setAnexo(null);
    onSuccess("Lançamento registrado");
    onReload();
  };

  return (
    <Card>
      <h3 className="font-bold text-gray-900 text-sm mb-3">Entradas/Saídas de dinheiro ({movimentos.length})</h3>

      {podeEditar && (
        <div className="bg-gray-50 rounded-xl border border-gray-100 p-3 mb-3">
          <div className="flex gap-2 mb-2">
            <button onClick={() => setTipo("ENTRADA")} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border-2 ${tipo === "ENTRADA" ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 text-gray-500 bg-white"}`}>Entrada</button>
            <button onClick={() => setTipo("SAIDA")} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border-2 ${tipo === "SAIDA" ? "border-red-400 bg-red-50 text-red-600" : "border-gray-200 text-gray-500 bg-white"}`}>Saída</button>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-1">
            <input placeholder="Descrição" value={descricao} onChange={(e) => setDescricao(e.target.value)} className="col-span-2 border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
            <input type="number" inputMode="decimal" placeholder="Valor" value={valor} onChange={(e) => setValor(e.target.value)} className="border border-gray-200 rounded-lg px-2.5 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </div>
          <p className="text-xs font-bold text-gray-700 mb-2">Nesse campo coloque os itens/serviços que foram pagos, e nome de quem pagou/comprou.</p>
          <AnexoField label="Nota/comprovante" value={anexo} onChange={setAnexo} />
          <button
            onClick={lancar} disabled={saving || !anexo}
            className="w-full mt-2 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-gray-800 text-white text-xs font-semibold hover:bg-gray-900 disabled:opacity-50 transition-colors"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Lançar
          </button>
        </div>
      )}

      {movimentos.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-3">Nenhum lançamento ainda.</p>
      ) : (
        <div className="divide-y divide-gray-50 max-h-52 overflow-y-auto">
          {movimentos.slice().reverse().map((m) => (
            <div key={m.id} className="flex items-center justify-between py-2 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-gray-800 flex items-center gap-1.5">
                  {m.tipo === "ENTRADA" ? "↑ Entrada" : "↓ Saída"}
                  {m.anexo && (
                    <a href={`/api/caixa/movimentos/${m.id}/anexo`} target="_blank" rel="noopener noreferrer" className="text-emerald-600 hover:text-emerald-800">
                      <Paperclip size={12} />
                    </a>
                  )}
                </p>
                {m.descricao && <p className="text-xs text-gray-400 truncate">{m.descricao}</p>}
              </div>
              <p className={`font-semibold shrink-0 ${m.tipo === "ENTRADA" ? "text-emerald-600" : "text-red-500"}`}>
                {m.tipo === "ENTRADA" ? "+" : "-"}{fmtMoeda(m.valor)}
              </p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// ─── Fechamento (formulário, enquanto ABERTO) ──────────────────────────────

type ConciliacaoRow = {
  maquinaId: string | null; snManual: string; label: string;
  valorDebito: string; valorCredito: string; valorPix: string; valorVoucher: string;
  temOutro: boolean; outroNome: string;
  outroDebito: string; outroCredito: string; outroPix: string; outroVoucher: string;
};

const novaConciliacaoRow = (maquinaId: string | null, label: string): ConciliacaoRow => ({
  maquinaId, snManual: "", label,
  valorDebito: "", valorCredito: "", valorPix: "", valorVoucher: "",
  temOutro: false, outroNome: "", outroDebito: "", outroCredito: "", outroPix: "", outroVoucher: "",
});

const CATEGORIAS_CARTAO = [
  { key: "valorDebito", outroKey: "outroDebito", campo: "debito", label: "Débito" },
  { key: "valorCredito", outroKey: "outroCredito", campo: "credito", label: "Crédito" },
  { key: "valorPix", outroKey: "outroPix", campo: "pix", label: "PIX" },
  { key: "valorVoucher", outroKey: "outroVoucher", campo: "voucher", label: "Voucher (refeição)" },
] as const;

function FechamentoForm({
  conferenciaId, restaurante, responsavel, dinheiro, cartao, onSuccess, onError,
}: {
  conferenciaId: string; restaurante: string; responsavel: string; dinheiro: ResultadoDinheiro; cartao: ResultadoCartao;
  onSuccess: () => void; onError: (e: string) => void;
}) {
  const [contagemSeparado, setContagemSeparado] = useState(emptyContagem());
  const [contagemGaveta, setContagemGaveta] = useState(emptyContagem());
  const [saidasNaoLancadas, setSaidasNaoLancadas] = useState<ApontamentoItem[]>([]);
  const [pendencias, setPendencias] = useState<ApontamentoItem[]>([]);
  const [maquinas, setMaquinas] = useState<Maquina[]>([]);
  const [conciliacoes, setConciliacoes] = useState<ConciliacaoRow[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/caixa/maquinas?restaurante=${encodeURIComponent(restaurante)}&ativas=1`)
      .then((r) => r.json())
      .then((d: Maquina[]) => {
        const lista = Array.isArray(d) ? d : [];
        setMaquinas(lista);
        setConciliacoes(lista.map((m) => novaConciliacaoRow(m.id, m.apelido || m.sn)));
      });
  }, [restaurante]);

  const addMaquinaAvulsa = () => setConciliacoes((prev) => [...prev, novaConciliacaoRow(null, "")]);
  const updateConciliacao = (i: number, patch: Partial<ConciliacaoRow>) =>
    setConciliacoes((prev) => prev.map((c, idx) => idx === i ? { ...c, ...patch } : c));
  const removeConciliacao = (i: number) => setConciliacoes((prev) => prev.filter((_, idx) => idx !== i));

  const contado = valorContagem(contagemSeparado) + valorContagem(contagemGaveta);
  const quebra = contado - dinheiro.esperado;

  const conferidoLiquidoPorCategoria = (valorKey: keyof ConciliacaoRow, outroKey: keyof ConciliacaoRow) =>
    conciliacoes.reduce((s, c) => s + (Number(c[valorKey]) || 0) - (c.temOutro ? (Number(c[outroKey]) || 0) : 0), 0);
  const conferidoDebito = conferidoLiquidoPorCategoria("valorDebito", "outroDebito");
  const conferidoCredito = conferidoLiquidoPorCategoria("valorCredito", "outroCredito");
  const conferidoPix = conferidoLiquidoPorCategoria("valorPix", "outroPix");
  const conferidoVoucher = conferidoLiquidoPorCategoria("valorVoucher", "outroVoucher");
  const conferidoTotal = conferidoDebito + conferidoCredito + conferidoPix + conferidoVoucher;
  const diferencaTotal = conferidoTotal - cartao.esperadoTotal;
  const outroRestauranteTotal = conciliacoes.reduce((s, c) => s + (c.temOutro
    ? (Number(c.outroDebito) || 0) + (Number(c.outroCredito) || 0) + (Number(c.outroPix) || 0) + (Number(c.outroVoucher) || 0)
    : 0), 0);

  const fechar = async () => {
    if (apontamentoSemMotivo(saidasNaoLancadas) || apontamentoSemMotivo(pendencias)) {
      onError("Motivo é obrigatório em saída não lançada / devendo");
      return;
    }
    setSaving(true);
    const contagens = [
      { momento: "FECHAMENTO", local: "SEPARADO", ...numerizar(contagemSeparado) },
      { momento: "FECHAMENTO", local: "GAVETA", ...numerizar(contagemGaveta) },
    ];
    const apontamentos = [
      ...saidasNaoLancadas.filter((a) => a.descricao || a.valor).map((a) => ({ ...a, momento: "FECHAMENTO", valor: Number(a.valor) || 0 })),
      ...pendencias.filter((a) => a.descricao || a.valor).map((a) => ({ ...a, momento: "FECHAMENTO", valor: Number(a.valor) || 0 })),
    ];
    const conciliacoesMaquinas = conciliacoes
      .filter((c) => c.maquinaId || c.snManual)
      .map((c) => ({
        maquinaId: c.maquinaId, snManual: c.snManual || null,
        valorDebito: Number(c.valorDebito) || 0, valorCredito: Number(c.valorCredito) || 0,
        valorPix: Number(c.valorPix) || 0, valorVoucher: Number(c.valorVoucher) || 0,
        outroRestauranteNome: c.temOutro ? (c.outroNome.trim() || null) : null,
        outroDebito: c.temOutro ? Number(c.outroDebito) || 0 : 0,
        outroCredito: c.temOutro ? Number(c.outroCredito) || 0 : 0,
        outroPix: c.temOutro ? Number(c.outroPix) || 0 : 0,
        outroVoucher: c.temOutro ? Number(c.outroVoucher) || 0 : 0,
      }));
    const res = await fetch(`/api/caixa/conferencias/${conferenciaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ responsavelFechamento: responsavel, contagens, apontamentos, conciliacoesMaquinas }),
    });
    setSaving(false);
    if (!res.ok) { const d = await res.json().catch(() => ({})); onError(d.error ?? "Erro ao fechar"); return; }
    onSuccess();
  };

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Lock size={15} className="text-gray-700" />
        <h2 className="font-bold text-gray-900">Fechamento</h2>
      </div>

      <p className="text-xs font-semibold text-gray-600 mb-2">Contagem de cédulas e moedas</p>
      <div className="space-y-2 mb-3">
        <ContagemFields title="Separado / guardado" value={contagemSeparado} onChange={setContagemSeparado} />
        <ContagemFields title="Na gaveta" value={contagemGaveta} onChange={setContagemGaveta} />
      </div>

      <div className="bg-gray-50 rounded-lg p-3 mb-4 space-y-1 text-sm">
        <div className="flex justify-between text-gray-500"><span>Esperado</span><span>{fmtMoeda(dinheiro.esperado)}</span></div>
        <div className="flex justify-between text-gray-500"><span>Contado agora</span><span>{fmtMoeda(contado)}</span></div>
        <div className={`flex justify-between font-bold ${quebra === 0 ? "text-gray-600" : quebra > 0 ? "text-emerald-600" : "text-red-600"}`}>
          <span>Quebra</span><span>{quebra === 0 ? "OK" : fmtMoeda(quebra)}</span>
        </div>
      </div>

      <p className="text-xs font-semibold text-gray-600 mb-2">Conciliação de máquinas de cartão</p>
      <p className="text-[11px] text-gray-400 mb-2 -mt-1">Preencha exatamente como sai no relatório da maquininha: Débito, Crédito, PIX e Voucher (refeição).</p>
      <div className="bg-gray-50 rounded-xl border border-gray-100 p-3 mb-4">
        {maquinas.length === 0 && conciliacoes.length === 0 && (
          <p className="text-xs text-gray-400 mb-2">Nenhuma máquina cadastrada pra essa unidade ainda.</p>
        )}
        <div className="space-y-3 mb-3">
          {conciliacoes.map((c, i) => (
            <div key={i} className="bg-white rounded-lg border border-gray-100 p-2.5">
              <div className="flex items-center gap-1.5 mb-2">
                {c.maquinaId ? (
                  <span className="flex-1 text-xs font-semibold text-gray-700 truncate">{c.label}</span>
                ) : (
                  <input
                    placeholder="SN da máquina (outra unidade)" value={c.snManual}
                    onChange={(e) => updateConciliacao(i, { snManual: e.target.value })}
                    className="flex-1 min-w-0 border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                )}
                {!c.maquinaId && (
                  <button onClick={() => removeConciliacao(i)} className="text-red-400 hover:text-red-600 shrink-0"><Trash2 size={13} /></button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {CATEGORIAS_CARTAO.map(({ key, label }) => (
                  <label key={key} className="block">
                    <span className="text-[10px] text-gray-400">{label}</span>
                    <input
                      type="number" inputMode="decimal" placeholder="0,00"
                      value={c[key]}
                      onChange={(e) => updateConciliacao(i, { [key]: e.target.value } as Partial<ConciliacaoRow>)}
                      className="w-full border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </label>
                ))}
              </div>

              {c.temOutro ? (
                <div className="mt-2 pt-2 border-t border-dashed border-gray-200">
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <input
                      placeholder="Qual restaurante?" value={c.outroNome}
                      onChange={(e) => updateConciliacao(i, { outroNome: e.target.value })}
                      className="flex-1 min-w-0 border border-gray-200 rounded-md px-2 py-1 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                    <button onClick={() => updateConciliacao(i, { temOutro: false })} className="text-[11px] text-gray-400 hover:text-gray-600 shrink-0">
                      remover
                    </button>
                  </div>
                  <p className="text-[10px] text-amber-600 mb-1.5">Quanto do valor acima é conta de outro restaurante:</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {CATEGORIAS_CARTAO.map(({ outroKey, label }) => (
                      <label key={outroKey} className="block">
                        <span className="text-[10px] text-gray-400">{label}</span>
                        <input
                          type="number" inputMode="decimal" placeholder="0,00"
                          value={c[outroKey]}
                          onChange={(e) => updateConciliacao(i, { [outroKey]: e.target.value } as Partial<ConciliacaoRow>)}
                          className="w-full border border-amber-200 rounded-md px-2 py-1 text-xs bg-amber-50 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => updateConciliacao(i, { temOutro: true })}
                  className="mt-2 text-[11px] text-amber-600 hover:text-amber-700 font-medium"
                >
                  + Passei conta de outro restaurante nessa máquina
                </button>
              )}
            </div>
          ))}
        </div>
        <button onClick={addMaquinaAvulsa} className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 font-medium mb-3">
          <Plus size={12} /> Usei uma máquina de outra unidade
        </button>
        <div className="pt-2 border-t border-gray-200 text-xs space-y-1">
          {([
            ["Débito", cartao.debito.esperado, conferidoDebito],
            ["Crédito", cartao.credito.esperado, conferidoCredito],
            ["PIX (máquina)", cartao.pix.esperado, conferidoPix],
            ["Voucher (refeição)", cartao.voucher.esperado, conferidoVoucher],
          ] as const).map(([label, esperado, conferido]) => {
            const dif = conferido - esperado;
            return (
              <div key={label} className="flex justify-between items-center">
                <span className="text-gray-500">{label}</span>
                <span className="text-gray-400">{fmtMoeda(esperado)} → {fmtMoeda(conferido)}</span>
                <span className={`font-semibold w-16 text-right ${dif === 0 ? "text-gray-600" : dif > 0 ? "text-emerald-600" : "text-red-600"}`}>
                  {dif === 0 ? "OK" : fmtMoeda(dif)}
                </span>
              </div>
            );
          })}
          <div className={`flex justify-between font-bold pt-1 border-t border-gray-200 ${diferencaTotal === 0 ? "text-gray-700" : diferencaTotal > 0 ? "text-emerald-600" : "text-red-600"}`}>
            <span>Diferença total</span><span>{diferencaTotal === 0 ? "OK" : fmtMoeda(diferencaTotal)}</span>
          </div>
          {(cartao.creditoOnlineTotal > 0 || cartao.ifoodOnlineTotal > 0 || cartao.pedeaiOnlineTotal > 0 || cartao.pixViaChaveTotal > 0 || outroRestauranteTotal > 0) && (
            <div className="pt-1.5 mt-1.5 border-t border-gray-200 text-[11px] text-gray-400 space-y-0.5">
              {cartao.creditoOnlineTotal > 0 && <div className="flex justify-between"><span>Crédito online (fora da conciliação)</span><span>{fmtMoeda(cartao.creditoOnlineTotal)}</span></div>}
              {cartao.ifoodOnlineTotal > 0 && <div className="flex justify-between"><span>iFood (fora da conciliação)</span><span>{fmtMoeda(cartao.ifoodOnlineTotal)}</span></div>}
              {cartao.pedeaiOnlineTotal > 0 && <div className="flex justify-between"><span>Pede.aí (fora da conciliação)</span><span>{fmtMoeda(cartao.pedeaiOnlineTotal)}</span></div>}
              {cartao.pixViaChaveTotal > 0 && <div className="flex justify-between"><span>PIX via chave (fora da conciliação)</span><span>{fmtMoeda(cartao.pixViaChaveTotal)}</span></div>}
              {outroRestauranteTotal > 0 && <div className="flex justify-between text-amber-600"><span>Sobra explicada (conta de outro restaurante)</span><span>{fmtMoeda(outroRestauranteTotal)}</span></div>}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3 mb-4">
        <ApontamentosList title="Saídas não lançadas" tipo="SAIDA_NAO_LANCADA" items={saidasNaoLancadas} onChange={setSaidasNaoLancadas} />
        <ApontamentosList title="Devendo (fica em aberto até ser pago)" tipo="PENDENCIA" items={pendencias} onChange={setPendencias} />
      </div>

      <button
        onClick={fechar} disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-gray-900 text-white rounded-lg py-3 text-sm font-semibold hover:bg-gray-800 disabled:opacity-50 transition-colors"
      >
        {saving ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
        Fechar Caixa
      </button>
    </Card>
  );
}

// ─── Fechamento (resumo, quando já FECHADO) ────────────────────────────────

function FechamentoResumo({
  conferencia, dinheiro, cartao, contagens, apontamentos, conciliacoesMaquinas,
}: {
  conferencia: ConferenciaDetalhe["conferencia"]; dinheiro: ResultadoDinheiro; cartao: ResultadoCartao;
  contagens: Contagem[]; apontamentos: Apontamento[]; conciliacoesMaquinas: ConciliacaoMaquina[];
}) {
  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Lock size={15} className="text-gray-700" />
        <div>
          <h2 className="font-bold text-gray-900">Fechamento</h2>
          <p className="text-xs text-gray-400">
            {conferencia.responsavelFechamento} · {conferencia.fechadoEm && new Date(conferencia.fechadoEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
      </div>

      <div className="bg-gray-50 rounded-lg p-3 mb-3 space-y-1 text-sm">
        <div className="flex justify-between text-gray-500"><span>Inicial</span><span>{fmtMoeda(dinheiro.inicial)}</span></div>
        <div className="flex justify-between text-gray-500"><span>Vendas em dinheiro</span><span>{fmtMoeda(dinheiro.vendas)}</span></div>
        <div className="flex justify-between text-gray-500"><span>Entradas</span><span>{fmtMoeda(dinheiro.entradas)}</span></div>
        <div className="flex justify-between text-gray-500"><span>Saídas</span><span>-{fmtMoeda(dinheiro.saidas)}</span></div>
        <div className="flex justify-between font-semibold text-gray-800 pt-1 border-t border-gray-200"><span>Esperado</span><span>{fmtMoeda(dinheiro.esperado)}</span></div>
        <div className="flex justify-between font-semibold text-gray-800"><span>Contado</span><span>{fmtMoeda(dinheiro.contado ?? 0)}</span></div>
        {dinheiro.quebra != null && (
          <div className={`flex justify-between font-bold ${dinheiro.quebra === 0 ? "text-gray-600" : dinheiro.quebra > 0 ? "text-emerald-600" : "text-red-600"}`}>
            <span>Quebra</span><span>{dinheiro.quebra === 0 ? "OK" : fmtMoeda(dinheiro.quebra)}</span>
          </div>
        )}
      </div>

      {contagens.length > 0 && (
        <div className="space-y-1 mb-2">
          {contagens.map((c) => (
            <p key={c.id} className="text-xs text-gray-500">{c.local === "SEPARADO" ? "Separado" : "Gaveta"}: {fmtMoeda(valorContagemRow(c))}</p>
          ))}
        </div>
      )}

      <p className="text-xs font-semibold text-gray-600 mb-2">Cartão / PIX máquina</p>
      <div className="bg-gray-50 rounded-lg p-3 mb-3 space-y-1 text-sm">
        {([
          ["Débito", cartao.debito],
          ["Crédito", cartao.credito],
          ["PIX (máquina)", cartao.pix],
          ["Voucher (refeição)", cartao.voucher],
        ] as const).map(([label, linha]) => (
          <div key={label} className="flex justify-between items-center text-xs">
            <span className="text-gray-500">{label}</span>
            <span className="text-gray-400">{fmtMoeda(linha.esperado)} → {fmtMoeda(linha.conferido)}</span>
            <span className={`font-semibold w-16 text-right ${linha.diferenca === 0 ? "text-gray-600" : linha.diferenca > 0 ? "text-emerald-600" : "text-red-600"}`}>
              {linha.diferenca === 0 ? "OK" : fmtMoeda(linha.diferenca)}
            </span>
          </div>
        ))}
        <div className={`flex justify-between font-bold pt-1 border-t border-gray-200 ${cartao.diferencaTotal === 0 ? "text-gray-600" : cartao.diferencaTotal > 0 ? "text-emerald-600" : "text-red-600"}`}>
          <span>Diferença total</span><span>{cartao.diferencaTotal === 0 ? "OK" : fmtMoeda(cartao.diferencaTotal)}</span>
        </div>
        {(cartao.creditoOnlineTotal > 0 || cartao.ifoodOnlineTotal > 0 || cartao.pedeaiOnlineTotal > 0 || cartao.pixViaChaveTotal > 0 || cartao.outroRestauranteTotal > 0) && (
          <div className="pt-1 border-t border-gray-200 space-y-0.5">
            {cartao.creditoOnlineTotal > 0 && <div className="flex justify-between text-gray-500"><span>Crédito online (fora da conciliação)</span><span>{fmtMoeda(cartao.creditoOnlineTotal)}</span></div>}
            {cartao.ifoodOnlineTotal > 0 && <div className="flex justify-between text-gray-500"><span>iFood (fora da conciliação)</span><span>{fmtMoeda(cartao.ifoodOnlineTotal)}</span></div>}
            {cartao.pedeaiOnlineTotal > 0 && <div className="flex justify-between text-gray-500"><span>Pede.aí (fora da conciliação)</span><span>{fmtMoeda(cartao.pedeaiOnlineTotal)}</span></div>}
            {cartao.pixViaChaveTotal > 0 && <div className="flex justify-between text-gray-500"><span>PIX via chave (comprovante anexado)</span><span>{fmtMoeda(cartao.pixViaChaveTotal)}</span></div>}
            {cartao.outroRestauranteTotal > 0 && <div className="flex justify-between text-amber-600"><span>Sobra explicada (conta de outro restaurante)</span><span>{fmtMoeda(cartao.outroRestauranteTotal)}</span></div>}
          </div>
        )}
      </div>
      {conciliacoesMaquinas.length > 0 && (
        <div className="space-y-1 mb-2">
          {conciliacoesMaquinas.map((c) => {
            const total = c.valorDebito + c.valorCredito + c.valorPix + c.valorVoucher;
            const outroTotal = c.outroDebito + c.outroCredito + c.outroPix + c.outroVoucher;
            return (
              <p key={c.id} className="text-xs text-gray-500">
                {c.maquinaId ? "Máquina cadastrada" : `SN ${c.snManual} (outra unidade)`}: {fmtMoeda(total)}
                {" "}<span className="text-gray-400">(Déb {fmtMoeda(c.valorDebito)} · Créd {fmtMoeda(c.valorCredito)} · PIX {fmtMoeda(c.valorPix)} · Vouch {fmtMoeda(c.valorVoucher)})</span>
                {outroTotal > 0 && (
                  <span className="text-amber-600"> — {fmtMoeda(outroTotal)} era de {c.outroRestauranteNome || "outro restaurante"}</span>
                )}
              </p>
            );
          })}
        </div>
      )}
      {apontamentos.length > 0 && (
        <div className="space-y-1">
          {apontamentos.map((a) => (
            <p key={a.id} className="text-xs text-gray-500">
              {a.tipo === "PENDENCIA" ? "Pendência" : "Saída não lançada"}: {a.descricao} — {fmtMoeda(a.valor)} ({a.responsavel})
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function ConferenciaCaixaPage() {
  return (
    <Suspense fallback={null}>
      <CaixaPublico />
    </Suspense>
  );
}
