const TZ = "America/Sao_Paulo";

/** "YYYY-MM-DD" do dia atual em BRT */
export function todayStrBRT(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: TZ });
}

/** Dia e mês atuais em BRT */
export function todayBRT(): { year: number; month: number; day: number } {
  const [year, month, day] = todayStrBRT().split("-").map(Number);
  return { year, month, day };
}

/** "DD/MM/YYYY" do dia atual em BRT */
export function dataHojeBRT(): string {
  return new Date().toLocaleDateString("pt-BR", {
    timeZone: TZ,
    day: "2-digit", month: "2-digit", year: "numeric",
  });
}

// Datas como dataInicio/dataNascimento/dataAdmissao são "calendar dates" sem
// hora real — vêm de inputs "YYYY-MM-DD", que o JS interpreta como meia-noite
// UTC. Formatar isso com timeZone America/Sao_Paulo (UTC-3) subtrai 3h e volta
// para o dia anterior. Por isso aqui usamos UTC: preserva o dia exatamente
// como foi digitado, independente do fuso de quem está lendo.
/** Formata uma data (calendar date, sem hora) para exibição em pt-BR */
export function fmtBRT(
  d: Date | string,
  opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit" },
): string {
  return new Date(d).toLocaleDateString("pt-BR", { timeZone: "UTC", ...opts });
}
