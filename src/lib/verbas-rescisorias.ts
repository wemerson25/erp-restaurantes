// 13º salário e verbas rescisórias (cálculo puro, sem banco).
//
// 13º (Lei 4.090/62 e 4.749/65): 1/12 por mês do ano com 15+ dias de vínculo.
//   1ª parcela até 30/11 = metade, sem INSS/IRRF (FGTS incide).
//   2ª parcela até 20/12 = valor integral com INSS e IRRF (tributação exclusiva) − 1ª parcela.
//   Base: salário + adicionais fixos + MÉDIA das variáveis do ano (HE, adicional noturno, DSR
//   sobre eles). Horista: média da remuneração mensal.
//
// Rescisão: saldo de salário, aviso prévio indenizado, 13º proporcional, férias vencidas e
// proporcionais + 1/3, multa do FGTS — conforme o tipo de desligamento:
//   SEM_JUSTA_CAUSA  tudo + multa 40%
//   ACORDO (484-A)   aviso indenizado e multa pela METADE (20%); demais verbas integrais
//   PEDIU_DEMISSAO   saldo, 13º prop., férias vencidas e prop. (Súmula 261 TST); sem multa
//   JUSTA_CAUSA      saldo e férias vencidas + 1/3 apenas (Súmula 171 TST)

import { calcularINSS, calcularIRRF, calcularFGTS } from "./utils";
import type { Rubrica } from "./folha-calculo";

const DIA = 86400000;
const r2 = (n: number) => Math.round(n * 100) / 100;

function utcDia(d: Date | string): Date {
  const x = new Date(d);
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
}

export function addDias(d: Date, dias: number): Date {
  return new Date(utcDia(d).getTime() + dias * DIA);
}

/** Avos de 13º no ano: meses com 15 ou mais dias de vínculo entre `admissao` e `ate`. */
export function avos13(admissao: Date | string, ano: number, ate: Date | string): number {
  const adm = utcDia(admissao), fim = utcDia(ate);
  let avos = 0;
  for (let m = 0; m < 12; m++) {
    const ini = new Date(Date.UTC(ano, m, 1));
    const ult = new Date(Date.UTC(ano, m + 1, 0));
    const a = adm > ini ? adm : ini;
    const b = fim < ult ? fim : ult;
    if (b < a) continue;
    const dias = Math.round((b.getTime() - a.getTime()) / DIA) + 1;
    if (dias >= 15) avos++;
  }
  return avos;
}

/** Avos de férias proporcionais: meses (fração de 15+ dias = 1) do início do período aquisitivo até `ate`. */
export function avosFerias(inicioAquisitivo: Date | string, ate: Date | string): number {
  const ini = utcDia(inicioAquisitivo), fim = utcDia(ate);
  if (fim < ini) return 0;
  let avos = 0;
  let cursor = ini;
  while (avos < 12) {
    const prox = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate()));
    if (prox.getTime() - DIA <= fim.getTime()) { avos++; cursor = prox; continue; }
    const dias = Math.round((fim.getTime() - cursor.getTime()) / DIA) + 1;
    if (dias >= 15) avos++;
    break;
  }
  return avos;
}

// ─── 13º ─────────────────────────────────────────────────────────────────────────

export interface Decimo13Input {
  /** remuneração-base mensal (salário + fixos + média das variáveis) */
  base: number;
  avos: number;
  parcela: 1 | 2;
  /** 1ª parcela já paga (abatida na 2ª) */
  adiantamento?: number;
  dependentesIrrf: number;
  /** texto de como a média foi feita (para a rubrica) */
  referenciaBase?: string;
}

export interface Decimo13Resultado {
  bruto: number;
  inss: number;
  irrf: number;
  adiantamento: number;
  fgts: number;
  liquido: number;
  rubricas: Rubrica[];
}

export function calcularDecimo13(i: Decimo13Input): Decimo13Resultado {
  const integral = r2((i.base * i.avos) / 12);
  if (i.parcela === 1) {
    const bruto = r2(integral / 2);
    const fgts = calcularFGTS(bruto);
    return {
      bruto, inss: 0, irrf: 0, adiantamento: 0, fgts, liquido: bruto,
      rubricas: [
        { descricao: "13º salário — 1ª parcela (50%)", referencia: `${i.avos}/12 avos`, provento: bruto },
        { descricao: "FGTS (depósito da empresa)", info: fgts },
      ],
    };
  }
  const adiantamento = r2(i.adiantamento ?? 0);
  const inss = calcularINSS(integral);
  const irrf = calcularIRRF(integral - inss, i.dependentesIrrf);
  const fgts = calcularFGTS(Math.max(0, integral - adiantamento));
  const liquido = r2(integral - inss - irrf - adiantamento);
  return {
    bruto: integral, inss, irrf, adiantamento, fgts, liquido,
    rubricas: [
      { descricao: "13º salário integral", referencia: `${i.avos}/12 avos${i.referenciaBase ? ` · ${i.referenciaBase}` : ""}`, provento: integral },
      { descricao: "Adiantamento (1ª parcela)", desconto: adiantamento },
      { descricao: "INSS sobre 13º", desconto: inss },
      { descricao: "IRRF sobre 13º", desconto: irrf },
      { descricao: "FGTS (depósito da empresa)", info: fgts },
    ].filter((r) => (r.provento ?? 0) > 0 || (r.desconto ?? 0) > 0 || (r.info ?? 0) > 0),
  };
}

// ─── Rescisão ────────────────────────────────────────────────────────────────────

export interface FeriasPeriodoSaldo {
  numero: number;
  inicioAquisitivo: string;
  fimAquisitivo: string;
  fimConcessivo: string;
  diasSaldo: number;
}

export interface RescisaoInput {
  tipoDemissao: string;
  admissao: Date | string;
  /** data da comunicação do desligamento */
  dataDemissao: Date | string;
  /** dias de aviso (Lei 12.506 — já calculado) */
  diasAviso: number;
  avisoIndenizado: boolean;
  /** último dia efetivamente trabalhado */
  afastamento: Date | string;
  /** remuneração-base mensal (salário + fixos + média das variáveis) */
  base: number;
  /** remuneração do saldo de salário (sem média de variáveis — as variáveis do mês vêm do ponto) */
  salarioMensal: number;
  /** HE / adicional noturno / DSR do mês da rescisão, já em R$ */
  variaveisMes?: number;
  periodosFerias: FeriasPeriodoSaldo[];
  /** 1ª parcela do 13º já paga no ano */
  adiantamento13?: number;
  /** saldo da conta do FGTS para a multa (null = estimativa) */
  saldoFgts?: number | null;
  /** meses de vínculo (para estimar o saldo do FGTS) */
  dependentesIrrf: number;
}

export interface RescisaoResultado {
  projecao: string;
  diasSaldo: number;
  avos13: number;
  totalProventos: number;
  totalDescontos: number;
  liquido: number;
  fgtsRescisao: number;
  multaFgts: number;
  saldoFgtsUsado: number;
  saldoFgtsEstimado: boolean;
  rubricas: Rubrica[];
  avisos: string[];
}

export function calcularRescisao(i: RescisaoInput): RescisaoResultado {
  const tipo = i.tipoDemissao;
  const justa = tipo === "JUSTA_CAUSA";
  const acordo = tipo === "ACORDO";
  const semJusta = tipo === "SEM_JUSTA_CAUSA";
  const pediu = tipo === "PEDIU_DEMISSAO";
  const avisos: string[] = [];

  const afast = utcDia(i.afastamento);
  // Projeção do aviso indenizado conta como tempo de serviço (CLT art. 487 §1º, OJ 82 SDI-1)
  const projecao = i.avisoIndenizado && !justa ? addDias(utcDia(i.dataDemissao), i.diasAviso) : afast;

  const rub: Rubrica[] = [];
  const add = (r: Rubrica) => { if ((r.provento ?? 0) > 0.004 || (r.desconto ?? 0) > 0.004 || (r.info ?? 0) > 0.004) rub.push(r); };

  // 1) Saldo de salário (mês comercial de 30 dias)
  const diasSaldo = Math.min(30, afast.getUTCDate());
  const saldo = r2((i.salarioMensal / 30) * diasSaldo);
  add({ descricao: "Saldo de salário", referencia: `${diasSaldo} dia(s)`, provento: saldo });
  const variaveis = r2(i.variaveisMes ?? 0);
  add({ descricao: "HE / adic. noturno / DSR do mês", provento: variaveis });

  // 2) Aviso prévio indenizado
  let avisoInd = 0;
  if (i.avisoIndenizado && (semJusta || acordo)) {
    const dias = acordo ? Math.floor(i.diasAviso / 2) : i.diasAviso;
    avisoInd = r2((i.base / 30) * dias);
    add({ descricao: `Aviso prévio indenizado${acordo ? " (50% — acordo)" : ""}`, referencia: `${dias} dia(s)`, provento: avisoInd });
  } else if (pediu && i.avisoIndenizado) {
    avisos.push("Pedido de demissão sem cumprir o aviso: a empresa pode descontar até 30 dias (CLT art. 487 §2º) — não descontado automaticamente.");
  }

  // 3) 13º proporcional
  const ano = projecao.getUTCFullYear();
  const av13 = justa ? 0 : avos13(i.admissao, ano, projecao);
  const decimo = r2((i.base * av13) / 12);
  add({ descricao: "13º salário proporcional", referencia: `${av13}/12 avos`, provento: decimo });
  const adiant13 = justa ? 0 : r2(Math.min(i.adiantamento13 ?? 0, decimo));
  add({ descricao: "Adiantamento de 13º já pago", desconto: adiant13 });

  // 4) Férias vencidas (período aquisitivo completo com saldo) e proporcionais
  let feriasTotal = 0;
  for (const p of i.periodosFerias) {
    const completo = utcDia(p.fimAquisitivo) <= projecao;
    if (!completo || p.diasSaldo <= 0) continue;
    const dobro = utcDia(p.fimConcessivo) < afast; // CLT art. 137
    const valor = r2((i.base / 30) * p.diasSaldo * (dobro ? 2 : 1));
    feriasTotal += valor;
    add({ descricao: `Férias vencidas — ${p.numero}º período${dobro ? " (em dobro)" : ""}`, referencia: `${p.diasSaldo} dia(s)`, provento: valor });
  }
  if (!justa) {
    const atual = i.periodosFerias.find((p) => utcDia(p.inicioAquisitivo) <= projecao && utcDia(p.fimAquisitivo) > projecao);
    if (atual) {
      const avF = avosFerias(atual.inicioAquisitivo, projecao);
      const valor = r2((i.base * avF) / 12);
      feriasTotal += valor;
      add({ descricao: "Férias proporcionais", referencia: `${avF}/12 avos`, provento: valor });
    }
  }
  const umTerco = r2(feriasTotal / 3);
  add({ descricao: "1/3 constitucional de férias", provento: umTerco });

  // Encargos: INSS/IRRF sobre saldo + variáveis (como salário) e, separado, sobre o 13º.
  // Aviso indenizado e férias indenizadas + 1/3 não têm INSS nem IRRF.
  const baseSalario = saldo + variaveis;
  const inssSal = calcularINSS(baseSalario);
  const irrfSal = calcularIRRF(baseSalario - inssSal, i.dependentesIrrf);
  const inss13 = calcularINSS(decimo);
  const irrf13 = calcularIRRF(decimo - inss13, i.dependentesIrrf);
  add({ descricao: "INSS sobre salário", desconto: inssSal });
  add({ descricao: "IRRF sobre salário", desconto: irrfSal });
  add({ descricao: "INSS sobre 13º", desconto: inss13 });
  add({ descricao: "IRRF sobre 13º", desconto: irrf13 });

  const totalProventos = r2(rub.reduce((s, x) => s + (x.provento ?? 0), 0));
  const totalDescontos = r2(rub.reduce((s, x) => s + (x.desconto ?? 0), 0));
  const liquido = r2(totalProventos - totalDescontos);

  // FGTS do mês rescisório (saldo, variáveis, aviso indenizado, 13º) + multa
  const fgtsRescisao = calcularFGTS(baseSalario + avisoInd + decimo);
  add({ descricao: "FGTS sobre verbas rescisórias (depósito)", info: fgtsRescisao });

  let saldoFgtsUsado = 0, multaFgts = 0, saldoFgtsEstimado = false;
  if (semJusta || acordo) {
    if (i.saldoFgts != null && i.saldoFgts >= 0) saldoFgtsUsado = i.saldoFgts;
    else {
      // Estimativa: 8% da remuneração por mês de vínculo, incluindo 13º e 1/3 de férias
      const meses = Math.max(0, (projecao.getTime() - utcDia(i.admissao).getTime()) / (30.4375 * DIA));
      saldoFgtsUsado = r2(i.base * 0.08 * meses * (1 + 1 / 12 + 1 / 36));
      saldoFgtsEstimado = true;
      avisos.push("Saldo do FGTS estimado — informe o valor do extrato da Caixa para a multa exata.");
    }
    multaFgts = r2((saldoFgtsUsado + fgtsRescisao) * (acordo ? 0.2 : 0.4));
    add({ descricao: `Multa FGTS ${acordo ? "20% (acordo)" : "40%"} (depósito via GRRF)`, referencia: saldoFgtsEstimado ? "estimada" : undefined, info: multaFgts });
  }
  if (acordo) avisos.push("Acordo (art. 484-A): o colaborador saca 80% do FGTS e não tem direito ao seguro-desemprego.");
  if (semJusta) avisos.push("Entregar as guias do seguro-desemprego e a chave de saque do FGTS.");
  avisos.push("Prazo de pagamento: até 10 dias corridos após o término do contrato (CLT art. 477 §6º).");

  return {
    projecao: projecao.toISOString().slice(0, 10),
    diasSaldo, avos13: av13, totalProventos, totalDescontos, liquido,
    fgtsRescisao, multaFgts, saldoFgtsUsado, saldoFgtsEstimado, rubricas: rub, avisos,
  };
}
