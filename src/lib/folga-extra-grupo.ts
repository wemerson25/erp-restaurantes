/**
 * Folgas benefício extras de vários dias são gravadas como uma linha por dia
 * (`motivo` com sufixo " (1/6)", " (2/6)"…). Para exibição elas são agrupadas
 * por colaborador + motivo base, e o grupo vai "diminuindo" conforme os usos.
 */

const SUFIXO = /\s*\((\d+)\/(\d+)\)\s*$/;

export function motivoBase(motivo: string): string {
  return motivo.replace(SUFIXO, "").trim();
}

export function indiceMotivo(motivo: string): number {
  const m = motivo.match(SUFIXO);
  return m ? Number(m[1]) : 0;
}

export function chaveGrupoExtra(funcionarioId: string, motivo: string): string {
  return `${funcionarioId}|${motivoBase(motivo).toLowerCase()}`;
}

export interface FolgaExtraLike {
  id: string;
  funcionarioId: string;
  motivo: string;
  status: string;
}

export interface GrupoFolgaExtra<T extends FolgaExtraLike> {
  chave: string;
  motivo: string;
  itens: T[]; // ordenados pelo índice (1/6, 2/6…)
  total: number; // exclui canceladas
  disponiveis: T[];
  usadas: T[];
}

export function agruparFolgasExtra<T extends FolgaExtraLike>(folgas: T[]): GrupoFolgaExtra<T>[] {
  const map = new Map<string, T[]>();
  for (const f of folgas) {
    const k = chaveGrupoExtra(f.funcionarioId, f.motivo);
    const arr = map.get(k);
    if (arr) arr.push(f);
    else map.set(k, [f]);
  }
  return [...map.entries()].map(([chave, itens]) => {
    itens.sort((a, b) => indiceMotivo(a.motivo) - indiceMotivo(b.motivo));
    return {
      chave,
      motivo: motivoBase(itens[0].motivo),
      itens,
      total: itens.filter((i) => i.status !== "CANCELADA").length,
      disponiveis: itens.filter((i) => i.status === "DISPONIVEL"),
      usadas: itens.filter((i) => i.status === "UTILIZADA"),
    };
  });
}
