import { prisma } from "./prisma";
import { ensureFuncionarioColumns } from "./funcionario-setup";
import { ensureFeriasColumns } from "./ferias-setup";
import { calcularAvisoPrevio } from "./aviso-previo";
import { calcularPeriodos } from "./ferias-periodos";
import { calcularRemuneracaoMedia } from "./remuneracao-media";
import { calcularFolhaCompetencia } from "./folha-competencia";
import { calcularRescisao } from "./verbas-rescisorias";

export interface RescisaoParams {
  funcionarioId: string;
  /** aviso indenizado (true) ou trabalhado (false) */
  avisoIndenizado?: boolean;
  /** último dia trabalhado (YYYY-MM-DD) — padrão: fim do aviso se trabalhado, data da demissão se indenizado */
  afastamento?: string;
  /** saldo do extrato do FGTS para a multa */
  saldoFgts?: number | null;
}

export async function calcularRescisaoFuncionario(p: RescisaoParams) {
  await Promise.all([ensureFuncionarioColumns(), ensureFeriasColumns()]);
  const f = await prisma.funcionario.findUnique({
    where: { id: p.funcionarioId },
    select: {
      id: true, nome: true, status: true, dataAdmissao: true, dataDemissao: true, tipoDemissao: true,
      tipoContrato: true, salario: true,
      cargo: { select: { nome: true } }, restaurante: { select: { nome: true } },
      componentesSalariais: { where: { ativo: true, natureza: "SALARIAL" }, select: { valor: true } },
      dependentes: { select: { deduzIrrf: true } },
      ferias: { select: { id: true, dataInicio: true, dataFim: true, diasCorridos: true, diasVendidos: true, status: true, periodoReferencia: true } },
    },
  });
  if (!f) throw new Error("Funcionário não encontrado");
  if (!f.dataDemissao || !f.tipoDemissao) throw new Error("Registre a demissão (data e tipo) antes de calcular a rescisão");

  const aviso = calcularAvisoPrevio(f.dataAdmissao, f.dataDemissao, f.tipoDemissao);
  const justa = f.tipoDemissao === "JUSTA_CAUSA";
  // Padrão: em AVISO_PREVIO o aviso está sendo trabalhado (fluxo do sistema). Já DEMITIDO antes do fim
  // projetado do aviso = saiu na hora → aviso indenizado. O RH pode trocar na tela.
  const jaSaiuAntesDoFim = f.status === "DEMITIDO" && !!aviso.dataFim && aviso.dataFim.getTime() > Date.now();
  const avisoIndenizado = justa ? false : (p.avisoIndenizado ?? jaSaiuAntesDoFim);
  const afastStr = p.afastamento
    ?? (avisoIndenizado || justa || !aviso.dataFim ? f.dataDemissao.toISOString().slice(0, 10) : aviso.dataFim.toISOString().slice(0, 10));
  const afastamento = new Date(`${afastStr}T00:00:00.000Z`);

  const ano = afastamento.getUTCFullYear();
  const mes = afastamento.getUTCMonth() + 1;
  const competencia = `${ano}-${String(mes).padStart(2, "0")}`;

  // Base: média do ano até o mês anterior (o mês da rescisão entra como variável própria)
  const medias = await calcularRemuneracaoMedia(mes > 1 ? ano : ano - 1, mes > 1 ? mes - 1 : 12, [f.id]);
  const media = medias.get(f.id)!;

  // Variáveis do mês da rescisão (HE, adicional noturno, DSR) a partir do ponto
  const { itens } = await calcularFolhaCompetencia(competencia, { funcionarioIds: [f.id] });
  const mesAtual = itens[0];
  const variaveisMes = mesAtual?.temPonto
    ? mesAtual.resultado.valorHorasExtras + mesAtual.resultado.adicionalNoturno + mesAtual.resultado.dsrReflexos
    : 0;

  const periodos = calcularPeriodos(new Date(f.dataAdmissao), afastamento, f.ferias.map((x) => ({ ...x, periodoReferencia: x.periodoReferencia ?? null })));
  const primeira13 = await prisma.folhaPagamento.findFirst({ where: { funcionarioId: f.id, competencia: `${ano}-11`, tipo: "DECIMO_1" } });

  const horista = f.tipoContrato === "HORISTA";
  const resultado = calcularRescisao({
    tipoDemissao: f.tipoDemissao,
    admissao: f.dataAdmissao,
    dataDemissao: f.dataDemissao,
    diasAviso: aviso.dias,
    avisoIndenizado,
    afastamento,
    base: media.base,
    salarioMensal: horista ? media.base : media.fixo,
    variaveisMes: horista ? 0 : variaveisMes,
    periodosFerias: periodos.map((x) => ({
      numero: x.numero, inicioAquisitivo: x.inicioAquisitivo, fimAquisitivo: x.fimAquisitivo,
      fimConcessivo: x.fimConcessivo, diasSaldo: x.diasSaldo,
    })),
    adiantamento13: primeira13?.salarioBruto ?? 0,
    saldoFgts: p.saldoFgts ?? null,
    dependentesIrrf: f.dependentes.filter((d) => d.deduzIrrf).length,
  });
  if (horista) resultado.avisos.unshift("Horista: saldo de salário calculado pela média mensal — confira com as horas do ponto do mês.");

  return {
    funcionario: {
      id: f.id, nome: f.nome, cargo: f.cargo.nome, restaurante: f.restaurante.nome, status: f.status,
      dataAdmissao: f.dataAdmissao, dataDemissao: f.dataDemissao, tipoDemissao: f.tipoDemissao, tipoContrato: f.tipoContrato,
    },
    parametros: { avisoIndenizado, afastamento: afastStr, diasAviso: aviso.dias, fimAviso: aviso.dataFim, saldoFgts: p.saldoFgts ?? null },
    base: media,
    competencia,
    resultado,
  };
}

