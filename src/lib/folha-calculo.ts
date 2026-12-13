import { calcularINSS, calcularIRRF, calcularFGTS } from "./utils";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ─── Salário-família 2026 (Portaria Interministerial MPS/MF nº 13/2026) ─────────
// Cota por filho/equiparado até 14 anos (ou inválido de qualquer idade), devida a quem
// tem remuneração mensal até o limite. Proporcional aos dias no mês de admissão/demissão.
export const SALARIO_FAMILIA_COTA = 67.54;
export const SALARIO_FAMILIA_LIMITE = 1980.38;

export const PARENTESCO_OPTIONS = [
  { value: "FILHO",    label: "Filho(a)" },
  { value: "ENTEADO",  label: "Enteado(a)" },
  { value: "TUTELADO", label: "Menor tutelado" },
  { value: "CONJUGE",  label: "Cônjuge/companheiro(a)" },
  { value: "OUTRO",    label: "Outro" },
];

const PARENTESCO_SALARIO_FAMILIA = new Set(["FILHO", "ENTEADO", "TUTELADO"]);

export interface DependenteLite {
  dataNascimento: Date | string;
  parentesco: string;
  invalido: boolean | number;
  deduzIrrf?: boolean | number;
}

/**
 * A cota é devida até o mês em que o filho completa 14 anos (cessa a partir do mês
 * seguinte ao aniversário — Decreto 3.048/99, art. 88), salvo se inválido.
 */
export function elegivelSalarioFamilia(dep: DependenteLite, competencia: string): boolean {
  if (!PARENTESCO_SALARIO_FAMILIA.has(dep.parentesco)) return false;
  if (dep.invalido) return true;
  const nasc = new Date(dep.dataNascimento);
  const [y, m] = competencia.split("-").map(Number);
  const mes14 = (nasc.getUTCFullYear() + 14) * 12 + nasc.getUTCMonth();
  const mesRef = y * 12 + (m - 1);
  const mesNasc = nasc.getUTCFullYear() * 12 + nasc.getUTCMonth();
  return mesRef >= mesNasc && mesRef <= mes14;
}

export function calcularSalarioFamilia(remuneracaoMensal: number, qtdElegiveis: number, fracaoMes = 1): number {
  if (qtdElegiveis <= 0 || remuneracaoMensal > SALARIO_FAMILIA_LIMITE) return 0;
  return round2(SALARIO_FAMILIA_COTA * qtdElegiveis * fracaoMes);
}

// ─── Calendário do mês ───────────────────────────────────────────────────────────

export interface CalendarioMes {
  competencia: string;
  diasNoMes: number;
  domingos: number;
  /** feriados nacionais que não caem no domingo */
  feriados: number;
  /** seg–sáb que não são feriado (base do DSR do horista) */
  diasUteis: number;
  /** datas (UTC) de cada dia do mês com flag de feriado */
  dias: { data: Date; diaSemana: number; feriado: boolean }[];
}

export function calendarioMes(competencia: string, ehFeriado: (d: Date) => boolean): CalendarioMes {
  const [y, m] = competencia.split("-").map(Number);
  const diasNoMes = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dias: CalendarioMes["dias"] = [];
  let domingos = 0, feriados = 0;
  for (let d = 1; d <= diasNoMes; d++) {
    const data = new Date(Date.UTC(y, m - 1, d));
    const diaSemana = data.getUTCDay();
    const feriado = ehFeriado(data);
    if (diaSemana === 0) domingos++;
    else if (feriado) feriados++;
    dias.push({ data, diaSemana, feriado });
  }
  return { competencia, diasNoMes, domingos, feriados, diasUteis: diasNoMes - domingos - feriados, dias };
}

/**
 * Horas previstas no mês para um horista: soma a carga do horário de trabalho em cada dia
 * do mês que não é feriado. Sem horário cadastrado, usa 44h semanais em 6 dias (seg–sáb).
 */
export function horasPrevistasMes(
  cal: CalendarioMes,
  cargaPorDiaSemana?: Map<number, number> | null,
  de?: Date | null,
  ate?: Date | null,
): number {
  let total = 0;
  for (const d of cal.dias) {
    if (d.feriado) continue;
    if (de && d.data < de) continue;
    if (ate && d.data > ate) continue;
    if (cargaPorDiaSemana && cargaPorDiaSemana.size > 0) total += (cargaPorDiaSemana.get(d.diaSemana) ?? 0) / 60;
    else if (d.diaSemana !== 0) total += 44 / 6;
  }
  return Math.round(total * 100) / 100;
}

/** Fração do mês efetivamente vinculado (admissão/demissão no meio do mês). */
export function fracaoVinculoMes(cal: CalendarioMes, admissao: Date, demissao?: Date | null): { fracao: number; de: Date | null; ate: Date | null } {
  const ini = cal.dias[0].data;
  const fim = cal.dias[cal.dias.length - 1].data;
  const adm = new Date(admissao); adm.setUTCHours(0, 0, 0, 0);
  const dem = demissao ? new Date(demissao) : null; dem?.setUTCHours(0, 0, 0, 0);
  const de = adm > ini ? adm : null;
  const ate = dem && dem < fim ? dem : null;
  const a = de ?? ini, b = ate ?? fim;
  if (b < a) return { fracao: 0, de, ate };
  // CLT: mês comercial de 30 dias
  const dias = Math.min(30, Math.round((b.getTime() - a.getTime()) / 86400000) + 1);
  const fracao = de || ate ? dias / 30 : 1;
  return { fracao, de, ate };
}

// ─── Cálculo por colaborador ────────────────────────────────────────────────────

// Percentuais legais mínimos (CLT). Se a convenção coletiva do sindicato prever
// percentuais maiores, ajuste aqui.
/** HE em dia útil (CF art. 7º XVI) */
export const ADICIONAL_HE_NORMAL = 0.5;
/** HE em domingo/folga semanal ou feriado não compensado (Lei 605/49 art. 9º, Súmula 146 TST) */
export const ADICIONAL_HE_DESCANSO = 1.0;
/** Adicional noturno urbano 22h–5h (CLT art. 73) */
export const ADICIONAL_NOTURNO = 0.2;
/** Hora noturna reduzida: 52min30s (CLT art. 73 §1º) */
export const FATOR_HORA_NOTURNA = 60 / 52.5;
/** Atrasos/saídas de até 10 min no dia não são descontados (CLT art. 58 §1º) */
export const TOLERANCIA_FALTA_DIA_H = 10 / 60;

export interface Rubrica {
  descricao: string;
  referencia?: string;
  provento?: number;
  desconto?: number;
  /** só informativo (FGTS), não soma no líquido */
  info?: number;
}

export interface FolhaInput {
  tipoContrato: string;
  /** mensalista: salário do mês · HORISTA: valor da hora */
  salario: number;
  /** rubricas de natureza salarial (entram na base de INSS/FGTS) */
  adicionaisSalariais: number;
  /** rubricas indenizatórias (pagas, fora da base) */
  indenizatorios: number;
  /** horas normais trabalhadas (horista) — null = usar horas previstas */
  horasNormais: number | null;
  horasPrevistas: number;
  /** total de HE (= horasExtras50 + horasExtras100 quando informados) */
  horasExtras: number;
  /** HE em dia útil (50%) — se omitido, todas as HE contam como 50% */
  horasExtras50?: number;
  /** HE em folga semanal/domingo/feriado (100%) */
  horasExtras100?: number;
  /** horas noturnas trabalhadas (relógio, NOT + EXNOT) */
  horasNoturnas?: number;
  /** horas de falta/atraso injustificadas, já sem a tolerância diária */
  horasFaltas?: number;
  /** semanas com falta injustificada de dia inteiro (perde o DSR — Lei 605/49 art. 6º) */
  semanasDsrPerdido?: number;
  cal: CalendarioMes;
  fracaoMes: number;
  dependentesSalarioFamilia: number;
  dependentesIrrf: number;
}

/**
 * Horista cadastrado antes de o tipo HORISTA mudar o cálculo pode ter o salário MENSAL no campo
 * (ex.: R$ 1.621). Nenhum horista de restaurante ganha mais de R$ 100/h, então acima disso o valor
 * é tratado como mensal de referência (hora = salário ÷ 220) e sinalizado para corrigir o cadastro.
 */
export const LIMITE_VALOR_HORA = 100;

export function valorHoraHorista(salario: number): { valorHora: number; derivado: boolean } {
  return salario > LIMITE_VALOR_HORA ? { valorHora: salario / 220, derivado: true } : { valorHora: salario, derivado: false };
}

export interface FolhaResultado {
  horista: boolean;
  /** horista com salário mensal no cadastro — hora calculada como salário ÷ 220 */
  valorHoraDerivado: boolean;
  horasExtras: number;
  horasExtras50: number;
  horasExtras100: number;
  horasConsideradas: number;
  valorHora: number;
  salarioBase: number;
  /** DSR do horista (sobre as horas normais) */
  dsr: number;
  valorHorasExtras: number;
  horasNoturnas: number;
  adicionalNoturno: number;
  /** reflexo de HE + adicional noturno no DSR (Súmula 172 TST) */
  dsrReflexos: number;
  horasFaltas: number;
  semanasDsrPerdido: number;
  /** faltas/atrasos + DSR perdido */
  descontoFaltas: number;
  /** total de proventos salariais (antes dos descontos) */
  salarioBruto: number;
  descontoINSS: number;
  descontoIRRF: number;
  valorFGTS: number;
  salarioFamilia: number;
  salarioLiquido: number;
  /** remuneração líquida de faltas + indenizatórios + FGTS + provisões de 13º e férias (+1/3) com FGTS */
  custoEmpresa: number;
  rubricas: Rubrica[];
}

export function fmtHoras(h: number): string {
  const tot = Math.round(h * 60);
  return `${Math.floor(tot / 60)}:${String(tot % 60).padStart(2, "0")}h`;
}

export function calcularFolhaFuncionario(i: FolhaInput): FolhaResultado {
  const horista = i.tipoContrato === "HORISTA";
  let salarioBase: number, dsr = 0, valorHora: number, horasConsideradas = 0, valorHoraDerivado = false;
  const diasDescanso = i.cal.domingos + i.cal.feriados;
  const semanasDsr = Math.max(0, Math.min(i.semanasDsrPerdido ?? 0, diasDescanso));
  const horasFaltas = Math.max(0, i.horasFaltas ?? 0);
  let descFaltasHoras = 0, descDsrPerdido = 0;

  if (horista) {
    // Horista: horas × valor/hora + DSR (Lei 605/49): média diária das horas × domingos e feriados
    ({ valorHora, derivado: valorHoraDerivado } = valorHoraHorista(i.salario));
    horasConsideradas = i.horasNormais ?? i.horasPrevistas;
    const valorHoras = horasConsideradas * valorHora;
    const dsrDia = i.cal.diasUteis > 0 ? valorHoras / i.cal.diasUteis : 0;
    dsr = dsrDia * diasDescanso;
    salarioBase = valorHoras + i.adicionaisSalariais * i.fracaoMes;
    // horista já não recebe a hora não trabalhada; falta de dia inteiro só tira o DSR da semana
    descDsrPerdido = dsrDia * semanasDsr;
  } else {
    valorHora = (i.salario + i.adicionaisSalariais) / 220;
    salarioBase = (i.salario + i.adicionaisSalariais) * i.fracaoMes;
    descFaltasHoras = horasFaltas * valorHora;
    descDsrPerdido = semanasDsr * ((i.salario + i.adicionaisSalariais) / 30);
  }

  const he100 = Math.max(0, i.horasExtras100 ?? 0);
  const he50 = Math.max(0, i.horasExtras50 ?? i.horasExtras - he100);
  const valorHE50 = he50 * valorHora * (1 + ADICIONAL_HE_NORMAL);
  const valorHE100 = he100 * valorHora * (1 + ADICIONAL_HE_DESCANSO);
  const valorHorasExtras = valorHE50 + valorHE100;

  const horasNoturnas = Math.max(0, i.horasNoturnas ?? 0);
  const adicionalNoturno = horasNoturnas * FATOR_HORA_NOTURNA * valorHora * ADICIONAL_NOTURNO;

  // Reflexo das parcelas variáveis no DSR (Lei 605/49 art. 7º, Súmula 172 TST)
  const dsrReflexos = i.cal.diasUteis > 0 ? ((valorHorasExtras + adicionalNoturno) / i.cal.diasUteis) * diasDescanso : 0;

  const salarioBruto = round2(salarioBase + dsr + valorHorasExtras + adicionalNoturno + dsrReflexos);
  const descontoFaltas = round2(Math.min(descFaltasHoras + descDsrPerdido, salarioBruto));
  const baseTributavel = salarioBruto - descontoFaltas;

  const descontoINSS = calcularINSS(baseTributavel);
  const descontoIRRF = calcularIRRF(baseTributavel - descontoINSS, i.dependentesIrrf);
  const valorFGTS = calcularFGTS(baseTributavel);

  // Limite do salário-família considera a remuneração do mês cheio, não a proporcional
  const remuneracaoMesCheio = i.fracaoMes > 0 && i.fracaoMes < 1 && !horista ? baseTributavel / i.fracaoMes : baseTributavel;
  const salarioFamilia = calcularSalarioFamilia(remuneracaoMesCheio, i.dependentesSalarioFamilia, i.fracaoMes);

  const salarioLiquido = round2(baseTributavel - descontoINSS - descontoIRRF + i.indenizatorios + salarioFamilia);

  const prov13 = baseTributavel / 12;
  const provFerias = (baseTributavel / 12) * (4 / 3);
  // salário-família é reembolsado pelo INSS (compensado na guia) — não entra no custo
  const custoEmpresa = round2(baseTributavel + i.indenizatorios + valorFGTS + prov13 + provFerias + (prov13 + provFerias) * 0.08);

  // Rubricas no formato de holerite
  const rubricas: Rubrica[] = [];
  const add = (r: Rubrica) => {
    if ((r.provento ?? 0) > 0.004 || (r.desconto ?? 0) > 0.004 || (r.info ?? 0) > 0.004) rubricas.push(r);
  };
  if (horista) {
    add({ descricao: "Horas normais", referencia: `${fmtHoras(horasConsideradas)} × R$ ${valorHora.toFixed(2)}`, provento: round2(horasConsideradas * valorHora) });
    add({ descricao: "DSR horista", referencia: `${diasDescanso} dia(s)`, provento: round2(dsr) });
  } else {
    add({ descricao: "Salário", referencia: `${Math.round(i.fracaoMes * 30)} dias`, provento: round2(i.salario * i.fracaoMes) });
  }
  add({ descricao: "Adicionais salariais", provento: round2(i.adicionaisSalariais * i.fracaoMes) });
  add({ descricao: `Hora extra ${Math.round(ADICIONAL_HE_NORMAL * 100)}%`, referencia: fmtHoras(he50), provento: round2(valorHE50) });
  add({ descricao: `Hora extra ${Math.round(ADICIONAL_HE_DESCANSO * 100)}% (folga/feriado)`, referencia: fmtHoras(he100), provento: round2(valorHE100) });
  add({ descricao: `Adicional noturno ${Math.round(ADICIONAL_NOTURNO * 100)}%`, referencia: `${fmtHoras(horasNoturnas)} (relógio)`, provento: round2(adicionalNoturno) });
  add({ descricao: "DSR s/ HE e adic. noturno", referencia: `${diasDescanso} dia(s)`, provento: round2(dsrReflexos) });
  add({ descricao: "Faltas / atrasos", referencia: fmtHoras(horasFaltas), desconto: round2(Math.min(descFaltasHoras, descontoFaltas)) });
  add({ descricao: "DSR perdido (falta injustificada)", referencia: `${semanasDsr} semana(s)`, desconto: round2(Math.max(0, descontoFaltas - descFaltasHoras)) });
  add({ descricao: "INSS", desconto: descontoINSS });
  add({ descricao: "IRRF", referencia: i.dependentesIrrf ? `${i.dependentesIrrf} dependente(s)` : undefined, desconto: descontoIRRF });
  add({ descricao: "Indenizatórios", provento: round2(i.indenizatorios) });
  add({ descricao: "Salário-família", referencia: `${i.dependentesSalarioFamilia} filho(s)`, provento: salarioFamilia });
  add({ descricao: "FGTS (depósito da empresa)", info: valorFGTS });

  return {
    horista,
    valorHoraDerivado,
    horasExtras: round2(he50 + he100),
    horasExtras50: round2(he50),
    horasExtras100: round2(he100),
    horasConsideradas: round2(horasConsideradas),
    valorHora: round2(valorHora),
    salarioBase: round2(salarioBase),
    dsr: round2(dsr),
    valorHorasExtras: round2(valorHorasExtras),
    horasNoturnas: round2(horasNoturnas),
    adicionalNoturno: round2(adicionalNoturno),
    dsrReflexos: round2(dsrReflexos),
    horasFaltas: round2(horasFaltas),
    semanasDsrPerdido: semanasDsr,
    descontoFaltas,
    salarioBruto,
    descontoINSS,
    descontoIRRF,
    valorFGTS,
    salarioFamilia,
    salarioLiquido,
    custoEmpresa,
    rubricas,
  };
}
