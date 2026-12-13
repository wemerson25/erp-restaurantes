import { prisma } from "./prisma";
import { ensureFuncionarioColumns } from "./funcionario-setup";
import { calcularAvisoPrevio } from "./aviso-previo";
import { getConfigsBanco, horasPagamentoBanco } from "./banco-horas";
import {
  calendarioMes, horasPrevistasMes, fracaoVinculoMes, calcularFolhaFuncionario,
  elegivelSalarioFamilia, TOLERANCIA_FALTA_DIA_H, type FolhaResultado, type CalendarioMes,
} from "./folha-calculo";

export interface FolhaFuncionarioCalc {
  funcionarioId: string;
  nome: string;
  restauranteId: string;
  restaurante: string;
  /** empresa que contratou e paga a folha (pode ser diferente de onde trabalha) */
  empregadorId: string;
  empregador: string;
  tipoContrato: string;
  /** true quando não havia ponto do mês e as horas (horista) ou HE vieram de estimativa */
  estimado: boolean;
  resultado: FolhaResultado;
  totalIndenizatorio: number;
  /** havia ponto do colaborador no mês */
  temPonto: boolean;
  /** HE 50% creditadas no banco de horas (não pagas) */
  horasBanco: number;
  /** horas do banco pagas nesta competência (já incluídas nas HE 50%) */
  horasPagasBanco: number;
  /** fim do vínculo (demissão ou fim do aviso prévio), null se ativo */
  fimVinculo: Date | null;
  /** dias de férias gozados no mês (já descontados do salário do mensalista) */
  diasFeriasNoMes: number;
  /** dias de falta injustificada inteira, descontados (YYYY-MM-DD) */
  diasFalta: string[];
  /** dias com jornada prevista e sem nenhuma batida — NÃO descontados, só aviso */
  diasSemBatida: string[];
  /** atrasos/saídas antecipadas do ponto acima da tolerância — NÃO descontados, só aviso */
  horasAtrasoPonto: number;
}

/**
 * Calcula a folha de uma competência ("YYYY-MM") para os colaboradores do filtro, usando:
 * ponto do mês (horas normais/extras), rubricas, dependentes (salário-família e IRRF),
 * feriados do mês (DSR do horista e horas previstas) e admissão/demissão no meio do mês.
 *
 * `estimarSemPonto`: quando o colaborador ainda não tem ponto no mês (ex.: mês corrente
 * no dashboard), horista usa as horas previstas pelo horário e HE usa a do mês anterior.
 */
export async function calcularFolhaCompetencia(
  competencia: string,
  opts: {
    restauranteId?: string | null; status?: string[]; estimarSemPonto?: boolean; incluirDesligadosNoMes?: boolean;
    /** calcula só estes colaboradores, independentemente do status atual (13º / rescisão) */
    funcionarioIds?: string[];
  } = {},
): Promise<{ cal: CalendarioMes; itens: FolhaFuncionarioCalc[] }> {
  await ensureFuncionarioColumns();
  const [y, m] = competencia.split("-").map(Number);
  const inicio = new Date(Date.UTC(y, m - 1, 1));
  const fim = new Date(Date.UTC(y, m, 1));
  const inicioAnt = new Date(Date.UTC(y, m - 2, 1));

  const [funcionarios, feriados] = await Promise.all([
    prisma.funcionario.findMany({
      where: opts.funcionarioIds ? {
        id: { in: opts.funcionarioIds },
        dataAdmissao: { lt: fim },
        OR: [{ dataDemissao: null }, { dataDemissao: { gte: inicio } }, { status: "AVISO_PREVIO" }],
      } : {
        dataAdmissao: { lt: fim },
        OR: [
          { status: { in: opts.status ?? ["ATIVO"] } },
          // desligados no próprio mês ainda recebem o saldo de salário
          ...(opts.incluirDesligadosNoMes ? [{ status: "DEMITIDO", dataDemissao: { gte: inicio, lt: fim } }] : []),
        ],
        ...(opts.restauranteId ? { restauranteId: opts.restauranteId } : {}),
      },
      select: {
        id: true, nome: true, tipoContrato: true, salario: true, dataAdmissao: true, dataDemissao: true,
        status: true, tipoDemissao: true,
        restaurante: { select: { id: true, nome: true } },
        restauranteContratacao: { select: { id: true, nome: true } },
        horarioTrabalho: { select: { dias: { select: { diaSemana: true, cargaMinutos: true } } } },
        componentesSalariais: { where: { ativo: true }, select: { valor: true, natureza: true } },
        dependentes: { select: { dataNascimento: true, parentesco: true, invalido: true, deduzIrrf: true } },
      },
    }),
    prisma.feriado.findMany({ select: { data: true, recorrente: true } }),
  ]);

  // Todos os feriados cadastrados (nacional/estadual/municipal) contam para DSR e horas previstas
  const ehFeriado = (d: Date) => feriados.some((f) => {
    const fd = new Date(f.data);
    return fd.getUTCMonth() === d.getUTCMonth() && fd.getUTCDate() === d.getUTCDate() &&
      (f.recorrente || fd.getUTCFullYear() === d.getUTCFullYear());
  });
  const cal = calendarioMes(competencia, ehFeriado);

  const ids = funcionarios.map((f) => f.id);
  const [pontos, ausencias, ferias] = ids.length === 0 ? [[], [], []] : await Promise.all([
    prisma.registroPonto.findMany({
      where: { funcionarioId: { in: ids }, data: { gte: opts.estimarSemPonto ? inicioAnt : inicio, lt: fim } },
      select: {
        funcionarioId: true, data: true, horasNormais: true, horasTrabalhadas: true, horasExtras: true,
        horasFaltas: true, horasNoturnas: true, horasExtraNoturnas: true, carga: true, ocorrencia: true,
      },
    }),
    prisma.ausencia.findMany({
      where: { funcionarioId: { in: ids }, status: { not: "REPROVADO" }, dataInicio: { lt: fim }, dataFim: { gte: inicio } },
      select: { funcionarioId: true, tipo: true, dataInicio: true, dataFim: true },
    }),
    prisma.ferias.findMany({
      where: { funcionarioId: { in: ids }, status: { not: "CANCELADA" }, dataInicio: { lt: fim }, dataFim: { gte: inicio } },
      select: { funcionarioId: true, dataInicio: true, dataFim: true },
    }),
  ]);

  const [configsBanco, pagamentosBanco] = await Promise.all([getConfigsBanco(ids), horasPagamentoBanco(competencia, ids)]);
  const fimMesStr = new Date(fim.getTime() - 86400000).toISOString().slice(0, 10);

  const diaKey = (d: Date) => d.toISOString().slice(0, 10);
  /** chave da semana (domingo que a inicia) — o DSR perdido é 1 por semana */
  const semanaKey = (d: Date) => diaKey(new Date(d.getTime() - d.getUTCDay() * 86400000));
  const cobre = (ini: Date, fimP: Date, d: Date) => {
    const k = diaKey(d);
    return k >= diaKey(new Date(ini)) && k <= diaKey(new Date(fimP));
  };

  const itens = funcionarios.map((f) => {
    const doMes = pontos.filter((p) => p.funcionarioId === f.id && p.data >= inicio);
    const doMesAnt = pontos.filter((p) => p.funcionarioId === f.id && p.data < inicio);
    const temPonto = doMes.length > 0;

    const horasNormaisPonto = doMes.reduce(
      (s, p) => s + (p.horasNormais ?? Math.max(0, (p.horasTrabalhadas ?? 0) - (p.horasExtras ?? 0))), 0);

    // HE 100%: dia sem jornada prevista (folga semanal) ou feriado/domingo quando o registro não tem carga
    let horasExtras50 = 0, horasExtras100 = 0, horasNoturnas = 0;
    for (const p of doMes) {
      const he = p.horasExtras ?? 0;
      const dia = new Date(p.data);
      const descanso = p.carga != null ? p.carga === 0 && p.ocorrencia !== "ATESTADO" : dia.getUTCDay() === 0 || ehFeriado(dia);
      if (descanso) horasExtras100 += he; else horasExtras50 += he;
      horasNoturnas += (p.horasNoturnas ?? 0) + (p.horasExtraNoturnas ?? 0);
    }
    // Banco de horas: HE 50% do participante vão para o banco; pagamentos do banco viram HE 50% pagas
    const cfgBanco = configsBanco.get(f.id);
    let horasBanco = 0;
    if (cfgBanco?.ativo && cfgBanco.desde <= fimMesStr && temPonto) { horasBanco = horasExtras50; horasExtras50 = 0; }
    const horasPagasBanco = pagamentosBanco.get(f.id) ?? 0;
    horasExtras50 += horasPagasBanco;
    let horasExtras = horasExtras50 + horasExtras100;
    let estimado = false;
    if (!temPonto && opts.estimarSemPonto) {
      horasExtras = doMesAnt.reduce((s, p) => s + (p.horasExtras ?? 0), 0);
      horasExtras50 = horasExtras; horasExtras100 = 0;
      horasNoturnas = doMesAnt.reduce((s, p) => s + (p.horasNoturnas ?? 0) + (p.horasExtraNoturnas ?? 0), 0);
      estimado = true;
    }

    // Em aviso prévio o vínculo segue até o fim do aviso (dataDemissao é a data da comunicação)
    let fimVinculo: Date | null = f.status === "DEMITIDO" ? f.dataDemissao : null;
    if (f.status === "AVISO_PREVIO" && f.dataDemissao && f.tipoDemissao) {
      fimVinculo = calcularAvisoPrevio(f.dataAdmissao, f.dataDemissao, f.tipoDemissao).dataFim;
    }
    const { fracao, de, ate } = fracaoVinculoMes(cal, f.dataAdmissao, fimVinculo);
    const carga = f.horarioTrabalho?.dias?.length
      ? new Map(f.horarioTrabalho.dias.map((d) => [d.diaSemana, d.cargaMinutos]))
      : null;
    const horasPrevistas = horasPrevistasMes(cal, carga, de, ate);

    // ── Faltas injustificadas ──
    // DESCONTA só falta de DIA INTEIRO registrada: Ausência "Falta Injustificada" (não reprovada)
    // ou ocorrência FALTA no ponto — e com ela o DSR da semana (Lei 605/49 art. 6º).
    // Atrasos/saídas antecipadas do ponto e dias com jornada prevista sem nenhuma batida NÃO são
    // descontados automaticamente (o ponto importado marca "saída antecipada" quase todo dia porque
    // a jornada cadastrada é maior que a real) — só aparecem como aviso para o RH conferir.
    // Nunca desconta: atestado/licença/falta justificada, férias, folgas.
    const ausF = ausencias.filter((a) => a.funcionarioId === f.id);
    const ferF = ferias.filter((x) => x.funcionarioId === f.id);
    const pontoPorDia = new Map(doMes.map((p) => [diaKey(new Date(p.data)), p]));
    const cargaDia = (d: Date) => carga ? (carga.get(d.getUTCDay()) ?? 0) / 60 : d.getUTCDay() === 0 ? 0 : 44 / 6;
    let horasFaltas = 0, horasAtrasoPonto = 0;
    const semanasFalta = new Set<string>();
    const diasFalta: string[] = [];
    const diasSemBatida: string[] = [];
    for (const { data: d, feriado } of cal.dias) {
      if (de && d < de) continue;
      if (ate && d > ate) continue;
      if (ferF.some((x) => cobre(x.dataInicio, x.dataFim, d))) continue;
      const aus = ausF.filter((a) => cobre(a.dataInicio, a.dataFim, d));
      if (aus.some((a) => a.tipo !== "FALTA_INJUSTIFICADA")) continue; // justificada
      const injustificada = aus.length > 0;
      const p = pontoPorDia.get(diaKey(d));
      const c = p?.carga ?? cargaDia(d);
      const semBatida = !p || (p.horasTrabalhadas ?? 0) === 0;

      if (p?.ocorrencia === "FALTA" || (injustificada && semBatida && !feriado && c > 0)) {
        horasFaltas += c;
        semanasFalta.add(semanaKey(d));
        diasFalta.push(diaKey(d));
        continue;
      }
      if (!p || (p.ocorrencia && !["NORMAL", "ATRASO", "SAIDA_ANTECIPADA"].includes(p.ocorrencia))) continue;
      if (semBatida && c > 0 && !feriado) { diasSemBatida.push(diaKey(d)); continue; }
      const hf = p.horasFaltas ?? 0;
      if (hf > TOLERANCIA_FALTA_DIA_H) horasAtrasoPonto += hf;
    }

    const adicionaisSalariais = f.componentesSalariais.filter((c) => c.natureza === "SALARIAL").reduce((s, c) => s + c.valor, 0);
    const totalIndenizatorio = f.componentesSalariais.filter((c) => c.natureza === "INDENIZATORIA").reduce((s, c) => s + c.valor, 0);

    // Dias de férias no mês: pagos antecipadamente no recibo de férias, saem do salário do mês
    const diasFeriasNoMes = cal.dias.filter(({ data: d }) =>
      (!de || d >= de) && (!ate || d <= ate) && ferF.some((x) => cobre(x.dataInicio, x.dataFim, d))).length;
    const fracaoFolha = f.tipoContrato === "HORISTA" ? fracao : Math.max(0, fracao - Math.min(30, diasFeriasNoMes) / 30);

    const resultado = calcularFolhaFuncionario({
      tipoContrato: f.tipoContrato,
      salario: f.salario,
      adicionaisSalariais,
      indenizatorios: totalIndenizatorio,
      horasNormais: temPonto ? horasNormaisPonto : null,
      horasPrevistas,
      horasExtras,
      horasExtras50,
      horasExtras100,
      horasNoturnas,
      horasFaltas,
      semanasDsrPerdido: semanasFalta.size,
      cal,
      fracaoMes: fracaoFolha,
      dependentesSalarioFamilia: f.dependentes.filter((d) => elegivelSalarioFamilia(d, competencia)).length,
      dependentesIrrf: f.dependentes.filter((d) => d.deduzIrrf).length,
    });

    return {
      funcionarioId: f.id,
      nome: f.nome,
      restauranteId: f.restaurante.id,
      restaurante: f.restaurante.nome,
      empregadorId: (f.restauranteContratacao ?? f.restaurante).id,
      empregador: (f.restauranteContratacao ?? f.restaurante).nome,
      tipoContrato: f.tipoContrato,
      estimado: estimado || (f.tipoContrato === "HORISTA" && !temPonto),
      resultado,
      totalIndenizatorio,
      temPonto,
      horasBanco: Math.round(horasBanco * 100) / 100,
      horasPagasBanco,
      fimVinculo,
      diasFeriasNoMes,
      diasFalta,
      diasSemBatida,
      horasAtrasoPonto: Math.round(horasAtrasoPonto * 100) / 100,
    };
  });

  return { cal, itens };
}
