export const TIPOS_EXAME = [
  { value: "ADMISSIONAL", label: "Admissional" },
  { value: "PERIODICO", label: "Periódico" },
  { value: "RETORNO", label: "Retorno ao trabalho" },
  { value: "MUDANCA_FUNCAO", label: "Mudança de função" },
  { value: "DEMISSIONAL", label: "Demissional" },
] as const;

export const LABEL_EXAME: Record<string, string> = Object.fromEntries(TIPOS_EXAME.map((t) => [t.value, t.label]));

/** Validade padrão (NR-7: periodicidade definida no PCMSO; em restaurante normalmente anual). */
export const MESES_VALIDADE_PADRAO = 12;

export function validadePadrao(tipo: string, dataExame: string): string | null {
  if (tipo === "DEMISSIONAL") return null;
  const [y, m, d] = dataExame.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + MESES_VALIDADE_PADRAO, d));
  return dt.toISOString().slice(0, 10);
}

export type SituacaoAso = "EM_DIA" | "VENCENDO" | "VENCIDO" | "SEM_ASO";

/** Situação do colaborador pelo ASO mais recente com validade (vencendo = até 30 dias). */
export function situacaoAso(exames: { tipo: string; dataExame: string; dataValidade: string | null }[], hoje = new Date()): { situacao: SituacaoAso; validade: string | null; dias: number | null } {
  const validos = exames.filter((e) => e.tipo !== "DEMISSIONAL" && e.dataValidade).sort((a, b) => b.dataExame.localeCompare(a.dataExame));
  if (validos.length === 0) return { situacao: "SEM_ASO", validade: null, dias: null };
  const v = validos[0].dataValidade!;
  const hojeStr = hoje.toISOString().slice(0, 10);
  const dias = Math.round((Date.parse(v) - Date.parse(hojeStr)) / 86400000);
  return { situacao: dias < 0 ? "VENCIDO" : dias <= 30 ? "VENCENDO" : "EM_DIA", validade: v, dias };
}
