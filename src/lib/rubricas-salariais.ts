// Catálogo fixo de rubricas salariais autorizadas pela CLT — a natureza (salarial ou
// indenizatória) vem do tipo, não é escolha livre do usuário, pra evitar erro de
// classificação que afetaria a base de INSS/IRRF/FGTS na folha.

export type NaturezaRubrica = "SALARIAL" | "INDENIZATORIA";

export type RubricaSalarial = {
  tipo: string;
  natureza: NaturezaRubrica;
  baseLegal: string;
  nota: string;
};

export const RUBRICAS_SALARIAIS: RubricaSalarial[] = [
  // ── Salariais: entram na base de INSS, IRRF, FGTS, 13º e férias ──
  {
    tipo: "Gratificação de Função / Cargo de Confiança",
    natureza: "SALARIAL",
    baseLegal: "Art. 457, §1º CLT · Súmula 372 TST",
    nota: "Paga com habitualidade, integra o salário. Após ~10 anos pode não ser mais revogável.",
  },
  {
    tipo: "Comissão",
    natureza: "SALARIAL",
    baseLegal: "Art. 457, caput CLT",
    nota: "Integra o salário como qualquer verba fixa habitual.",
  },
  {
    tipo: "Quebra de Caixa",
    natureza: "SALARIAL",
    baseLegal: "Jurisprudência TST",
    nota: "Compensa o risco de operar caixa/valores — entendimento pacífico como salarial.",
  },
  {
    tipo: "Adicional de Insalubridade",
    natureza: "SALARIAL",
    baseLegal: "Art. 192 CLT",
    nota: "10%, 20% ou 40% do salário mínimo conforme grau de exposição.",
  },
  {
    tipo: "Adicional de Periculosidade",
    natureza: "SALARIAL",
    baseLegal: "Art. 193 CLT",
    nota: "30% sobre o salário base, sem os demais adicionais.",
  },
  {
    tipo: "Prêmio Habitual",
    natureza: "SALARIAL",
    baseLegal: "Art. 457, §4º CLT (a contrario sensu)",
    nota: "Se pago de forma habitual/contratual (não por liberalidade pontual), integra o salário.",
  },
  // ── Indenizatórias: pagas, mas fora da base de INSS/IRRF/FGTS ──
  {
    tipo: "Ajuda de Custo",
    natureza: "INDENIZATORIA",
    baseLegal: "Art. 457, §2º CLT",
    nota: "Precisa ser pagamento não-habitual, ligado a um custo real. Se virar rotina, a lei reclassifica como salarial.",
  },
  {
    tipo: "Diária de Viagem",
    natureza: "INDENIZATORIA",
    baseLegal: "Art. 457, §2º CLT",
    nota: "Só fica indenizatória até 50% do salário do mês — acima disso, o valor inteiro vira salarial.",
  },
  {
    tipo: "Prêmio por Liberalidade",
    natureza: "INDENIZATORIA",
    baseLegal: "Art. 457, §4º CLT",
    nota: "Pago sem habitualidade, por mérito/desempenho pontual — não contratual.",
  },
  {
    tipo: "Vale-Transporte",
    natureza: "INDENIZATORIA",
    baseLegal: "Lei 7.418/85",
    nota: "Benefício, não salário — pode gerar desconto de até 6% do salário base do empregado.",
  },
  {
    tipo: "Vale-Alimentação / Refeição",
    natureza: "INDENIZATORIA",
    baseLegal: "Lei 6.321/76 (PAT)",
    nota: "Quando concedido via convênio/PAT, não integra o salário.",
  },
  {
    tipo: "PLR — Participação nos Lucros",
    natureza: "INDENIZATORIA",
    baseLegal: "Lei 10.101/2000",
    nota: "Não pode ser paga com periodicidade menor que semestral.",
  },
  {
    tipo: "Auxílio-Creche",
    natureza: "INDENIZATORIA",
    baseLegal: "Art. 389, §1º e 397 CLT",
    nota: "Reembolso de despesa, não é contraprestação de trabalho.",
  },
];

export function getRubrica(tipo: string): RubricaSalarial | undefined {
  return RUBRICAS_SALARIAIS.find((r) => r.tipo === tipo);
}
