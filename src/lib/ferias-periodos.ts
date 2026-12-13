// Períodos aquisitivos/concessivos de férias (CLT art. 130/134) e alocação das férias
// registradas em cada período.
//
// Regra de alocação:
//  - Férias com `periodoReferencia` (escolhido pelo RH no cadastro) descontam daquele período.
//  - As demais descontam do período MAIS ANTIGO que ainda tem saldo (o "mais vencido"),
//    em ordem cronológica — inclusive férias de períodos antigos tiradas anos depois
//    (ex.: férias de 2021 gozadas em 2023). Se não couber tudo num período, o restante
//    vai para o próximo.
//  - Férias gozadas depois do fim do período concessivo ficam marcadas `foraDoPrazo`
//    (situação "fora do normal" — CLT art. 137 prevê pagamento em dobro).

export interface FeriasPeriodoInput {
  id: string;
  dataInicio: Date;
  dataFim: Date;
  diasCorridos: number;
  diasVendidos: number;
  status: string;
  periodoReferencia?: number | null;
}

export interface FeriasNoPeriodo {
  id: string;
  dataInicio: string;
  dataFim: string;
  diasCorridos: number;
  diasVendidos: number;
  status: string;
  /** dias (gozo + abono) deste registro descontados deste período */
  diasNoPeriodo: number;
  /** gozada depois do fim do período concessivo */
  foraDoPrazo: boolean;
  /** período escolhido manualmente no cadastro (não automático) */
  referenciaManual: boolean;
}

export interface PeriodoInfo {
  numero: number;
  label: string;
  inicioAquisitivo: string;
  fimAquisitivo: string;
  inicioConcessivo: string;
  fimConcessivo: string;
  diasDevidos: number;
  diasUsados: number;
  diasSaldo: number;
  status: "ADQUIRINDO" | "ADQUIRIDO" | "PARCIAL" | "VENCENDO" | "VENCIDO" | "CONCEDIDO";
  diasParaVencer: number;
  ferias: FeriasNoPeriodo[];
}

function addYears(date: Date, years: number): Date {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

const DIAS_DEVIDOS = 30;

export function calcularPeriodos(dataAdmissao: Date, hoje: Date, ferias: FeriasPeriodoInput[]): PeriodoInfo[] {
  // 1) Esqueleto dos períodos
  const base: Omit<PeriodoInfo, "diasUsados" | "diasSaldo" | "status" | "ferias">[] = [];
  for (let n = 1; n <= 50; n++) {
    const inicioAq = addYears(dataAdmissao, n - 1);
    inicioAq.setHours(0, 0, 0, 0);
    // Stop when acquisition starts more than 12 months in the future
    if (inicioAq.getTime() > hoje.getTime() + 366 * 86400000) break;

    const fimAq = new Date(addYears(dataAdmissao, n).getTime() - 86400000);
    fimAq.setHours(23, 59, 59, 999);
    const inicioConc = addYears(dataAdmissao, n);
    inicioConc.setHours(0, 0, 0, 0);
    const fimConc = new Date(addYears(dataAdmissao, n + 1).getTime() - 86400000);
    fimConc.setHours(23, 59, 59, 999);

    const anoInicio = inicioAq.getFullYear();
    const anoFim = fimAq.getFullYear();
    base.push({
      numero: n,
      label: anoInicio === anoFim ? `${n}º Período (${anoInicio})` : `${n}º Período (${anoInicio}/${anoFim})`,
      inicioAquisitivo: inicioAq.toISOString(),
      fimAquisitivo: fimAq.toISOString(),
      inicioConcessivo: inicioConc.toISOString(),
      fimConcessivo: fimConc.toISOString(),
      diasDevidos: DIAS_DEVIDOS,
      diasParaVencer: Math.ceil((fimConc.getTime() - hoje.getTime()) / 86400000),
    });
  }

  // 2) Alocação
  const usados = base.map(() => 0);
  const alocadas: FeriasNoPeriodo[][] = base.map(() => []);

  const validas = ferias
    .filter((f) => f.status !== "CANCELADA")
    .sort((a, b) => new Date(a.dataInicio).getTime() - new Date(b.dataInicio).getTime());

  function alocar(idx: number, f: FeriasPeriodoInput, dias: number, manual: boolean) {
    usados[idx] += dias;
    const di = new Date(f.dataInicio);
    alocadas[idx].push({
      id: f.id,
      dataInicio: new Date(f.dataInicio).toISOString(),
      dataFim: new Date(f.dataFim).toISOString(),
      diasCorridos: f.diasCorridos,
      diasVendidos: f.diasVendidos ?? 0,
      status: f.status,
      diasNoPeriodo: dias,
      foraDoPrazo: di.getTime() > new Date(base[idx].fimConcessivo).getTime(),
      referenciaManual: manual,
    });
  }

  // 2a) referência manual primeiro — "reserva" o saldo daquele período
  const automaticas: FeriasPeriodoInput[] = [];
  for (const f of validas) {
    const idx = f.periodoReferencia ? base.findIndex((p) => p.numero === f.periodoReferencia) : -1;
    if (idx >= 0) alocar(idx, f, f.diasCorridos + (f.diasVendidos ?? 0), true);
    else automaticas.push(f);
  }

  // 2b) automáticas: do período mais antigo com saldo (já iniciado na data das férias)
  for (const f of automaticas) {
    let restante = f.diasCorridos + (f.diasVendidos ?? 0);
    const di = new Date(f.dataInicio);
    di.setHours(0, 0, 0, 0);
    const elegiveis = base.map((p, i) => ({ p, i })).filter(({ p }) => new Date(p.inicioAquisitivo) <= di);
    if (elegiveis.length === 0) continue;
    for (const { i } of elegiveis) {
      if (restante <= 0) break;
      const saldo = DIAS_DEVIDOS - usados[i];
      if (saldo <= 0) continue;
      const dias = Math.min(saldo, restante);
      alocar(i, f, dias, false);
      restante -= dias;
    }
    // sobrou (todos os períodos elegíveis já cheios) — registra no último elegível
    if (restante > 0) alocar(elegiveis[elegiveis.length - 1].i, f, restante, false);
  }

  // 3) Status
  return base.map((p, i) => {
    const diasUsados = usados[i];
    const diasSaldo = Math.max(0, DIAS_DEVIDOS - diasUsados);
    let status: PeriodoInfo["status"];
    if (hoje <= new Date(p.fimAquisitivo)) status = "ADQUIRINDO";
    else if (diasSaldo === 0) status = "CONCEDIDO";
    else if (hoje > new Date(p.fimConcessivo)) status = "VENCIDO";
    else if (p.diasParaVencer <= 60) status = "VENCENDO";
    else if (diasUsados > 0) status = "PARCIAL";
    else status = "ADQUIRIDO";
    return { ...p, diasUsados, diasSaldo, status, ferias: alocadas[i] };
  });
}
