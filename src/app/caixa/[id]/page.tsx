"use client";
import { useEffect, useState } from "react";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, Lock, LockOpen, Paperclip } from "lucide-react";

type ResultadoDinheiro = { inicial: number; vendas: number; entradas: number; saidas: number; esperado: number; contado: number | null; quebra: number | null };
type LinhaCartao = { esperado: number; conferido: number; diferenca: number };
type ResultadoCartao = {
  debito: LinhaCartao; credito: LinhaCartao; pix: LinhaCartao; voucher: LinhaCartao;
  esperadoTotal: number; conferidoTotal: number; diferencaTotal: number;
  creditoOnlineTotal: number; ifoodOnlineTotal: number; pedeaiOnlineTotal: number; pixViaChaveTotal: number; outroRestauranteTotal: number;
};

type Operacao = {
  id: string; numero: number; observacao: string | null; numeroControle: string | null;
  dinheiro: number; debito: number; credito: number; creditoOnline: number; ifoodOnline: number; pedeaiOnline: number;
  refeicao: number; alimentacao: number; valePresente: number; depositoPix: number;
  pixViaChave: number; anexoPix: string | null;
};
type Movimento = { id: string; tipo: "ENTRADA" | "SAIDA"; descricao: string | null; valor: number; horario: string | null; anexo: string | null };
type Apontamento = {
  id: string; momento: "ABERTURA" | "FECHAMENTO"; tipo: string; descricao: string | null; responsavel: string | null; data: string | null; valor: number;
  status: "ABERTA" | "PAGA";
};
type Contagem = { id: string; momento: "ABERTURA" | "FECHAMENTO"; local: "SEPARADO" | "GAVETA" } & Record<string, number>;
type ConciliacaoMaquina = {
  id: string; maquinaId: string | null; snManual: string | null;
  valorDebito: number; valorCredito: number; valorPix: number; valorVoucher: number;
  outroRestauranteNome: string | null; outroDebito: number; outroCredito: number; outroPix: number; outroVoucher: number;
};

type Detalhe = {
  conferencia: {
    id: string; restaurante: string; data: string; turno: "ALMOCO" | "JANTAR"; status: "ABERTO" | "FECHADO";
    responsavelAbertura: string | null; responsavelFechamento: string | null;
  };
  operacoes: Operacao[]; movimentos: Movimento[]; apontamentos: Apontamento[]; contagens: Contagem[];
  conciliacoesMaquinas: ConciliacaoMaquina[];
  dinheiro: ResultadoDinheiro;
  cartao: ResultadoCartao;
  totaisSemCarteira: Record<string, number>;
};

const TURNO_LABEL: Record<string, string> = { ALMOCO: "Almoço", JANTAR: "Jantar" };

function fmtMoeda(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export default function ConferenciaDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Detalhe | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/caixa/conferencias/${id}`).then((r) => r.json()).then(setData).finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <main className="flex-1 bg-gray-50 min-h-screen flex items-center justify-center text-gray-400">
        <Loader2 size={24} className="animate-spin mr-2" /> Carregando...
      </main>
    );
  }

  if (!data) {
    return <main className="flex-1 bg-gray-50 min-h-screen flex items-center justify-center text-gray-400">Conferência não encontrada.</main>;
  }

  const { conferencia, operacoes, movimentos, apontamentos, contagens, conciliacoesMaquinas, dinheiro, cartao, totaisSemCarteira } = data;

  return (
    <main className="flex-1 bg-gray-50 min-h-screen">
      <div className="bg-white border-b border-gray-200 px-4 sm:px-6 py-4">
        <Link href="/caixa" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 mb-2">
          <ArrowLeft size={14} /> Voltar
        </Link>
        <div className="flex items-center gap-3 flex-wrap">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${conferencia.status === "ABERTO" ? "bg-amber-50 text-amber-600" : "bg-gray-100 text-gray-500"}`}>
            {conferencia.status === "ABERTO" ? <LockOpen size={18} /> : <Lock size={18} />}
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{conferencia.restaurante} · {TURNO_LABEL[conferencia.turno]}</h1>
            <p className="text-sm text-gray-500">
              {new Date(conferencia.data + "T12:00:00").toLocaleDateString("pt-BR")} ·
              {" "}Aberto por {conferencia.responsavelAbertura ?? "—"}
              {conferencia.responsavelFechamento && ` · Fechado por ${conferencia.responsavelFechamento}`}
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap gap-6">
          {/* Caixa físico (dinheiro) */}
          <div className="bg-white rounded-xl border border-gray-100 p-4 w-full max-w-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Caixa (dinheiro)</h3>
            <div className="space-y-1 text-sm">
              <Row label="Inicial (contagem)" value={dinheiro.inicial} />
              <Row label="Vendas" value={dinheiro.vendas} />
              <Row label="Entradas" value={dinheiro.entradas} />
              <Row label="Saídas" value={-dinheiro.saidas} />
              <div className="border-t border-gray-100 pt-1 mt-1">
                <Row label="Esperado" value={dinheiro.esperado} bold />
              </div>
              {dinheiro.contado != null && <Row label="Contado" value={dinheiro.contado} bold />}
              {dinheiro.quebra != null && (
                <div className={`flex justify-between font-bold ${dinheiro.quebra === 0 ? "text-gray-500" : dinheiro.quebra > 0 ? "text-emerald-600" : "text-red-600"}`}>
                  <span>Quebra</span><span>{fmtMoeda(dinheiro.quebra)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Cartão / PIX máquina */}
          <div className="bg-white rounded-xl border border-gray-100 p-4 w-full max-w-sm">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Cartão / PIX máquina</h3>
            <div className="space-y-1 text-sm">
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
              <div className={`flex justify-between font-bold border-t border-gray-100 pt-1 mt-1 ${cartao.diferencaTotal === 0 ? "text-gray-500" : cartao.diferencaTotal > 0 ? "text-emerald-600" : "text-red-600"}`}>
                <span>Diferença total</span><span>{fmtMoeda(cartao.diferencaTotal)}</span>
              </div>
              {(cartao.creditoOnlineTotal > 0 || cartao.ifoodOnlineTotal > 0 || cartao.pedeaiOnlineTotal > 0 || cartao.pixViaChaveTotal > 0 || cartao.outroRestauranteTotal > 0) && (
                <div className="border-t border-gray-100 pt-1 mt-1 space-y-0.5">
                  {cartao.creditoOnlineTotal > 0 && <Row label="Crédito online (fora da conciliação)" value={cartao.creditoOnlineTotal} />}
                  {cartao.ifoodOnlineTotal > 0 && <Row label="iFood (fora da conciliação)" value={cartao.ifoodOnlineTotal} />}
                  {cartao.pedeaiOnlineTotal > 0 && <Row label="Pede.aí (fora da conciliação)" value={cartao.pedeaiOnlineTotal} />}
                  {cartao.pixViaChaveTotal > 0 && <Row label="PIX via chave (fora da conciliação)" value={cartao.pixViaChaveTotal} />}
                  {cartao.outroRestauranteTotal > 0 && (
                    <div className="flex justify-between text-amber-600"><span>Sobra explicada (outro restaurante)</span><span>{fmtMoeda(cartao.outroRestauranteTotal)}</span></div>
                  )}
                </div>
              )}
            </div>
            {conciliacoesMaquinas.length > 0 && (
              <div className="mt-3 pt-2 border-t border-gray-100 space-y-1">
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
          </div>
        </div>

        {/* Totais sem carteira */}
        <div className="bg-white rounded-xl border border-gray-100 p-4">
          <h3 className="text-sm font-semibold text-gray-800 mb-3">Outras formas de pagamento</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <Row label="Débito" value={totaisSemCarteira.debito} />
            <Row label="Crédito" value={totaisSemCarteira.credito} />
            <Row label="Crédito Online" value={totaisSemCarteira.creditoOnline} />
            <Row label="iFood" value={totaisSemCarteira.ifoodOnline} />
            <Row label="Pede.aí" value={totaisSemCarteira.pedeaiOnline} />
            <Row label="PIX" value={totaisSemCarteira.depositoPix} />
            <Row label="Refeição" value={totaisSemCarteira.refeicao} />
            <Row label="Alimentação" value={totaisSemCarteira.alimentacao} />
            <Row label="Vale Presente" value={totaisSemCarteira.valePresente} />
          </div>
        </div>

        {/* Ledger de operações */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <h3 className="text-sm font-semibold text-gray-800 px-4 pt-4 pb-2">Vendas ({operacoes.length})</h3>
          {operacoes.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">Nenhuma venda lançada.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-gray-50 border-y border-gray-100 text-gray-500">
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Controle</th>
                    <th className="px-3 py-2 text-right">Dinheiro</th>
                    <th className="px-3 py-2 text-right">Débito</th>
                    <th className="px-3 py-2 text-right">Crédito</th>
                    <th className="px-3 py-2 text-right">Créd. Online</th>
                    <th className="px-3 py-2 text-right">iFood</th>
                    <th className="px-3 py-2 text-right">Pede.aí</th>
                    <th className="px-3 py-2 text-right">Refeição</th>
                    <th className="px-3 py-2 text-right">Alimentação</th>
                    <th className="px-3 py-2 text-right">Vale Pres.</th>
                    <th className="px-3 py-2 text-right">PIX</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {operacoes.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 text-gray-500">{o.numero}</td>
                      <td className="px-3 py-2 text-gray-700">{o.numeroControle || "—"}</td>
                      <td className="px-3 py-2 text-right">{o.dinheiro ? fmtMoeda(o.dinheiro) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.debito ? fmtMoeda(o.debito) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.credito ? fmtMoeda(o.credito) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.creditoOnline ? fmtMoeda(o.creditoOnline) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.ifoodOnline ? fmtMoeda(o.ifoodOnline) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.pedeaiOnline ? fmtMoeda(o.pedeaiOnline) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.refeicao ? fmtMoeda(o.refeicao) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.alimentacao ? fmtMoeda(o.alimentacao) : "—"}</td>
                      <td className="px-3 py-2 text-right">{o.valePresente ? fmtMoeda(o.valePresente) : "—"}</td>
                      <td className="px-3 py-2 text-right">
                        {o.depositoPix ? (
                          <span className="inline-flex items-center gap-1 justify-end">
                            {fmtMoeda(o.depositoPix)}
                            {o.pixViaChave ? <span className="text-[9px] text-gray-400">(chave)</span> : null}
                            {o.anexoPix && (
                              <a href={`/api/caixa/operacoes/${o.id}/anexo-pix`} target="_blank" rel="noopener noreferrer" className="text-teal-600 hover:text-teal-700">
                                <Paperclip size={12} />
                              </a>
                            )}
                          </span>
                        ) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Movimentos */}
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <h3 className="text-sm font-semibold text-gray-800 px-4 pt-4 pb-2">Entradas/Saídas de dinheiro ({movimentos.length})</h3>
          {movimentos.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">Nenhum lançamento.</p>
          ) : (
            <div className="divide-y divide-gray-50">
              {movimentos.map((m) => (
                <div key={m.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-gray-800">{m.tipo === "ENTRADA" ? "Entrada" : "Saída"}</span>
                    {m.descricao && <span className="text-gray-400"> · {m.descricao}</span>}
                    {m.horario && <span className="text-gray-300 text-xs"> · {m.horario}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    {m.anexo && (
                      <a href={`/api/caixa/movimentos/${m.id}/anexo`} target="_blank" rel="noopener noreferrer" className="text-teal-600 hover:text-teal-700">
                        <Paperclip size={13} />
                      </a>
                    )}
                    <span className={`font-semibold ${m.tipo === "ENTRADA" ? "text-emerald-600" : "text-red-500"}`}>
                      {m.tipo === "ENTRADA" ? "+" : "-"}{fmtMoeda(m.valor)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Apontamentos */}
        {apontamentos.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <h3 className="text-sm font-semibold text-gray-800 px-4 pt-4 pb-2">Saídas não lançadas e pendências</h3>
            <div className="divide-y divide-gray-50">
              {apontamentos.map((a) => (
                <div key={a.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-gray-800">{a.descricao || "—"}</span>
                    <span className="text-gray-400"> · {a.responsavel || "—"} · {a.momento === "ABERTURA" ? "Abertura" : "Fechamento"}</span>
                    <span className={`ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${a.tipo === "PENDENCIA" ? "bg-amber-50 text-amber-700" : "bg-gray-100 text-gray-500"}`}>
                      {a.tipo === "PENDENCIA" ? "Pendência" : "Saída não lançada"}
                    </span>
                    <span className={`ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${a.status === "PAGA" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
                      {a.status === "PAGA" ? "Paga" : "Em aberto"}
                    </span>
                  </div>
                  <span className="font-semibold text-gray-700">{fmtMoeda(a.valor)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Contagens */}
        {contagens.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 p-4">
            <h3 className="text-sm font-semibold text-gray-800 mb-3">Contagem de cédulas e moedas</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {contagens.map((c) => (
                <div key={c.id} className="bg-gray-50 rounded-lg p-3 text-sm">
                  <p className="font-medium text-gray-700 mb-1">
                    {c.momento === "ABERTURA" ? "Abertura" : "Fechamento"} · {c.local === "SEPARADO" ? "Separado" : "Gaveta"}
                  </p>
                  <p className="text-gray-500 text-xs">
                    Notas: 200×{c.notas200} 100×{c.notas100} 50×{c.notas50} 20×{c.notas20} 10×{c.notas10} 5×{c.notas5} 2×{c.notas2}
                  </p>
                  <p className="text-gray-500 text-xs">
                    Moedas: 1×{c.moedas1} 0,50×{c.moedas050} 0,25×{c.moedas025} 0,10×{c.moedas010} 0,05×{c.moedas005} · guardado {fmtMoeda(c.moedasGuardadas)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function Row({ label, value, bold }: { label: string; value: number; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-bold text-gray-800" : "text-gray-500"}`}>
      <span>{label}</span>
      <span>{fmtMoeda(value)}</span>
    </div>
  );
}
