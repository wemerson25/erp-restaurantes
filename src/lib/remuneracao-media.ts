import { prisma } from "./prisma";
import { calcularFolhaCompetencia } from "./folha-competencia";
import { valorHoraHorista } from "./folha-calculo";

export interface RemuneracaoMedia {
  funcionarioId: string;
  /** remuneração-base mensal para 13º/férias/rescisão */
  base: number;
  /** salário fixo mensal (mensalista: salário + adicionais · horista: valor/hora × 220) */
  fixo: number;
  mediaVariaveis: number;
  mesesComPonto: number;
  referencia: string;
}

/**
 * Remuneração-base para 13º, férias e rescisão: fixo + média das parcelas variáveis
 * (HE 50/100%, adicional noturno, DSR sobre elas) dos meses do ano com ponto importado.
 * Horista: média da remuneração mensal completa (horas + DSR + variáveis).
 * Meses sem ponto não entram na média (não dá pra saber as variáveis).
 */
export async function calcularRemuneracaoMedia(
  ano: number, ateMes: number, funcionarioIds: string[],
): Promise<Map<string, RemuneracaoMedia>> {
  const out = new Map<string, RemuneracaoMedia>();
  if (funcionarioIds.length === 0) return out;

  const funcs = await prisma.funcionario.findMany({
    where: { id: { in: funcionarioIds } },
    select: {
      id: true, salario: true, tipoContrato: true,
      componentesSalariais: { where: { ativo: true, natureza: "SALARIAL" }, select: { valor: true } },
    },
  });

  const acc = new Map<string, { variaveis: number; remHorista: number; meses: number }>();
  const meses = await Promise.all(
    Array.from({ length: ateMes }, (_, k) =>
      calcularFolhaCompetencia(`${ano}-${String(k + 1).padStart(2, "0")}`, { funcionarioIds })),
  );
  for (const { itens } of meses) {
    for (const it of itens) {
      if (!it.temPonto) continue;
      const r = it.resultado;
      const variaveis = r.valorHorasExtras + r.adicionalNoturno + r.dsrReflexos;
      const a = acc.get(it.funcionarioId) ?? { variaveis: 0, remHorista: 0, meses: 0 };
      a.variaveis += variaveis;
      a.remHorista += r.salarioBase + r.dsr + variaveis;
      a.meses += 1;
      acc.set(it.funcionarioId, a);
    }
  }

  for (const f of funcs) {
    const a = acc.get(f.id) ?? { variaveis: 0, remHorista: 0, meses: 0 };
    const adicionais = f.componentesSalariais.reduce((s, c) => s + c.valor, 0);
    const horista = f.tipoContrato === "HORISTA";
    const fixo = horista ? valorHoraHorista(f.salario).valorHora * 220 + adicionais : f.salario + adicionais;
    const mediaVariaveis = a.meses ? a.variaveis / a.meses : 0;
    const base = horista
      ? (a.meses ? a.remHorista / a.meses : fixo)
      : fixo + mediaVariaveis;
    out.set(f.id, {
      funcionarioId: f.id,
      base: Math.round(base * 100) / 100,
      fixo: Math.round(fixo * 100) / 100,
      mediaVariaveis: Math.round(mediaVariaveis * 100) / 100,
      mesesComPonto: a.meses,
      referencia: a.meses
        ? horista ? `média de ${a.meses} mês(es) com ponto` : `fixo + média de variáveis de ${a.meses} mês(es)`
        : horista ? "sem ponto no ano — 220h × valor/hora" : "sem ponto no ano — só salário fixo",
    });
  }
  return out;
}
