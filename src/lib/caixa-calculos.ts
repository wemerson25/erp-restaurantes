export type Operacao = {
  dinheiro: number; debito: number; credito: number; creditoOnline: number;
  refeicao: number; alimentacao: number; valePresente: number; depositoPix: number;
  ifoodOnline: number; pedeaiOnline: number;
  pixViaChave?: boolean | number;
};

export type Movimento = { tipo: "ENTRADA" | "SAIDA"; valor: number };

export type Contagem = {
  moedasGuardadas: number;
  notas200: number; notas100: number; notas50: number; notas20: number; notas10: number; notas5: number; notas2: number;
  moedas1: number; moedas050: number; moedas025: number; moedas010: number; moedas005: number;
};

const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

/** Valor total de uma contagem física de cédulas/moedas. */
export function valorContagem(c: Contagem): number {
  return (
    c.moedasGuardadas
    + c.notas200 * 200 + c.notas100 * 100 + c.notas50 * 50 + c.notas20 * 20
    + c.notas10 * 10 + c.notas5 * 5 + c.notas2 * 2
    + c.moedas1 * 1 + c.moedas050 * 0.5 + c.moedas025 * 0.25 + c.moedas010 * 0.1 + c.moedas005 * 0.05
  );
}

export type ResultadoDinheiro = {
  inicial: number; vendas: number; entradas: number; saidas: number;
  esperado: number; contado: number | null; quebra: number | null;
};

/**
 * Calcula o caixa físico (dinheiro) — não existe mais "saldo de carteira" digitado: o valor
 * inicial vem 100% da contagem de cédulas/moedas feita na abertura (soma de Separado +
 * Gaveta), e o valor contado no fechamento vem da mesma contagem feita de novo no
 * fechamento. PIX, Cartão Pré-pago e as demais formas de pagamento não têm "carteira"
 * física pra contar — aparecem só como total simples em `totaisSemCarteira`.
 */
export function calcularDinheiro(
  contagensAbertura: Contagem[],
  contagensFechamento: Contagem[],
  operacoes: Operacao[],
  movimentos: Movimento[],
): ResultadoDinheiro {
  const inicial = sum(contagensAbertura.map(valorContagem));
  const vendas = sum(operacoes.map((o) => o.dinheiro));
  const entradas = sum(movimentos.filter((m) => m.tipo === "ENTRADA").map((m) => m.valor));
  const saidas = sum(movimentos.filter((m) => m.tipo === "SAIDA").map((m) => m.valor));
  const esperado = inicial + vendas + entradas - saidas;
  const contado = contagensFechamento.length > 0 ? sum(contagensFechamento.map(valorContagem)) : null;
  const quebra = contado != null ? contado - esperado : null;
  return { inicial, vendas, entradas, saidas, esperado, contado, quebra };
}

/** Totais simples das formas de pagamento sem carteira própria (inclui PIX e o que seria pré-pago). */
export function totaisSemCarteira(operacoes: Operacao[]) {
  return {
    debito: sum(operacoes.map((o) => o.debito)),
    credito: sum(operacoes.map((o) => o.credito)),
    creditoOnline: sum(operacoes.map((o) => o.creditoOnline)),
    ifoodOnline: sum(operacoes.map((o) => o.ifoodOnline)),
    pedeaiOnline: sum(operacoes.map((o) => o.pedeaiOnline)),
    refeicao: sum(operacoes.map((o) => o.refeicao)),
    alimentacao: sum(operacoes.map((o) => o.alimentacao)),
    valePresente: sum(operacoes.map((o) => o.valePresente)),
    depositoPix: sum(operacoes.map((o) => o.depositoPix)),
  };
}

export function totalOperacao(o: Operacao): number {
  return o.dinheiro + o.debito + o.credito + o.creditoOnline + o.ifoodOnline + o.pedeaiOnline
    + o.refeicao + o.alimentacao + o.valePresente + o.depositoPix;
}

export type Conciliacao = {
  valorDebito: number; valorCredito: number; valorPix: number; valorVoucher: number;
  outroDebito?: number; outroCredito?: number; outroPix?: number; outroVoucher?: number;
};

export type LinhaCartao = { esperado: number; conferido: number; diferenca: number };

export type ResultadoCartao = {
  debito: LinhaCartao; credito: LinhaCartao; pix: LinhaCartao; voucher: LinhaCartao;
  esperadoTotal: number; conferidoTotal: number; diferencaTotal: number;
  creditoOnlineTotal: number; ifoodOnlineTotal: number; pedeaiOnlineTotal: number; pixViaChaveTotal: number;
  outroRestauranteTotal: number;
};

const linha = (esperado: number, conferido: number): LinhaCartao => ({ esperado, conferido, diferenca: conferido - esperado });

/**
 * Concilia o relatório da máquina de cartão contra o sistema, categoria por categoria —
 * é assim que a própria máquina imprime (débito, crédito, PIX e voucher/refeição
 * discriminados). É uma conferência agregada por turno (soma de tudo que o sistema
 * registrou em cada categoria vs. soma dos relatórios das máquinas naquela categoria),
 * não uma atribuição venda-a-venda.
 *
 * Ficam de fora da conciliação (sem linha correspondente no relatório físico da máquina):
 * PIX lançado via chave (não pela máquina — verificado pelo comprovante anexado na venda),
 * Crédito Online, iFood e Pede.aí (pagos fora da maquininha, cada um cai numa conta/repasse
 * diferente) — todos só aparecem como total informativo.
 *
 * Às vezes a máquina daqui processa uma conta de outro restaurante (máquina emprestada,
 * ou confusão do operador) — o relatório sai maior que o esperado do próprio sistema.
 * Cada linha de conciliação pode informar quanto daquele valor é "de outro restaurante"
 * (por categoria); esse valor é abatido do conferido antes de comparar com o esperado,
 * então a diferença já sai líquida — sem contar como quebra o que é sobra explicada.
 */
export function calcularCartao(operacoes: Operacao[], conciliacoes: Conciliacao[]): ResultadoCartao {
  const pixViaChaveTotal = sum(operacoes.filter((o) => !!o.pixViaChave).map((o) => o.depositoPix));
  const pixViaMaquina = sum(operacoes.filter((o) => !o.pixViaChave).map((o) => o.depositoPix));
  const creditoOnlineTotal = sum(operacoes.map((o) => o.creditoOnline));
  const ifoodOnlineTotal = sum(operacoes.map((o) => o.ifoodOnline));
  const pedeaiOnlineTotal = sum(operacoes.map((o) => o.pedeaiOnline));

  const conferidoLiquido = (campo: keyof Conciliacao, outroCampo: keyof Conciliacao) =>
    sum(conciliacoes.map((c) => (c[campo] ?? 0) - (c[outroCampo] ?? 0)));

  const debito = linha(sum(operacoes.map((o) => o.debito)), conferidoLiquido("valorDebito", "outroDebito"));
  const credito = linha(sum(operacoes.map((o) => o.credito)), conferidoLiquido("valorCredito", "outroCredito"));
  const pix = linha(pixViaMaquina, conferidoLiquido("valorPix", "outroPix"));
  const voucher = linha(sum(operacoes.map((o) => o.refeicao)), conferidoLiquido("valorVoucher", "outroVoucher"));

  const esperadoTotal = debito.esperado + credito.esperado + pix.esperado + voucher.esperado;
  const conferidoTotal = debito.conferido + credito.conferido + pix.conferido + voucher.conferido;
  const outroRestauranteTotal = sum(
    conciliacoes.map((c) => (c.outroDebito ?? 0) + (c.outroCredito ?? 0) + (c.outroPix ?? 0) + (c.outroVoucher ?? 0)),
  );

  return {
    debito, credito, pix, voucher, outroRestauranteTotal,
    esperadoTotal, conferidoTotal, diferencaTotal: conferidoTotal - esperadoTotal,
    creditoOnlineTotal, ifoodOnlineTotal, pedeaiOnlineTotal, pixViaChaveTotal,
  };
}
