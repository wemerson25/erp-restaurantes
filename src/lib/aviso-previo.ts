import { calcularTempoEmpresa } from "@/lib/tempo-empresa";

export const TIPO_DEMISSAO_OPTIONS = [
  { value: "SEM_JUSTA_CAUSA", label: "Sem Justa Causa" },
  { value: "JUSTA_CAUSA",     label: "Justa Causa" },
  { value: "ACORDO",          label: "Acordo" },
  { value: "PEDIU_DEMISSAO",  label: "Pediu Demissão" },
];

export type ResultadoAvisoPrevio = {
  dias: number;
  aplicavel: boolean;
  anosConsiderados: number;
  motivo: string;
  /** Data de projeção do aviso — último dia de trabalho. null quando não aplicável. */
  dataFim: Date | null;
};

// Data de projeção do aviso prévio: soma os dias corridos de aviso à data da
// demissão (comunicação), sem contar essa data como "dia 1" à parte — é a
// mesma convenção usada nas calculadoras trabalhistas (validado contra
// exemplo oficial: carta entregue 01/07, 51 dias de aviso, termina 21/08 —
// 01/07 + 51 dias corridos = 21/08). Aritmética em UTC pra evitar qualquer
// problema de fuso, já que é contagem de dias corridos, não hora do dia.
function projetarDataFim(dataDemissao: Date | string, dias: number): Date {
  return new Date(new Date(dataDemissao).getTime() + dias * 86400000);
}

/**
 * Calcula os dias de aviso prévio conforme a Lei 12.506/2011.
 *
 * - JUSTA_CAUSA: sem direito a aviso prévio (art. 482 CLT).
 * - PEDIU_DEMISSAO: fixo em 30 dias — a proporcionalidade da Lei 12.506/2011 é
 *   direito exclusivo de quem é demitido, não se estende ao pedido de demissão do
 *   próprio empregado (entendimento pacificado do TST).
 * - SEM_JUSTA_CAUSA / ACORDO / demais: proporcional — 30 dias + 3 dias por ano
 *   completo de empresa, limitado a 90 dias no total (ou seja, até 20 anos).
 *   O acréscimo de cada ano só passa a contar a partir do dia SEGUINTE ao
 *   aniversário de admissão daquele ano (não no próprio dia do aniversário) —
 *   por isso o cálculo de "anos completos" usa a data de demissão menos 1 dia
 *   como referência.
 */
export function calcularAvisoPrevio(
  dataAdmissao: Date | string,
  dataDemissao: Date | string,
  tipoDemissao: string,
): ResultadoAvisoPrevio {
  if (tipoDemissao === "JUSTA_CAUSA") {
    return {
      dias: 0,
      aplicavel: false,
      anosConsiderados: 0,
      motivo: "Demissão por justa causa não dá direito a aviso prévio (art. 482 da CLT).",
      dataFim: null,
    };
  }

  if (tipoDemissao === "PEDIU_DEMISSAO") {
    const dias = 30;
    return {
      dias,
      aplicavel: true,
      anosConsiderados: 0,
      motivo: "Pedido de demissão: aviso prévio fixo de 30 dias — a proporcionalidade não se aplica ao empregado.",
      dataFim: projetarDataFim(dataDemissao, dias),
    };
  }

  const demissao = new Date(dataDemissao);
  const referencia = new Date(demissao.getTime() - 86400000);
  const { anos } = calcularTempoEmpresa(dataAdmissao, referencia);
  const dias = Math.min(30 + anos * 3, 90);

  return {
    dias,
    aplicavel: true,
    anosConsiderados: anos,
    motivo: `Proporcional (Lei 12.506/2011): 30 dias + 3 dias por ano completo de empresa (${anos} ano${anos !== 1 ? "s" : ""} considerado${anos !== 1 ? "s" : ""}), limitado a 90 dias.`,
    dataFim: projetarDataFim(dataDemissao, dias),
  };
}
