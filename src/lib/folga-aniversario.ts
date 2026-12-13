function addYears(date: Date, years: number) {
  const d = new Date(date);
  d.setFullYear(d.getFullYear() + years);
  return d;
}

interface FolgaAniversarioRecord {
  id: string;
  anoReferencia: number;
  dataConcessao: Date;
  dataValidade: Date;
  folgasUsadas: number;
  usos: { id: string; data: Date }[];
}

export interface FolgaAtual {
  id: string | null;
  anoReferencia: number;
  dataConcessao: Date;
  dataValidade: Date;
  folgasUsadas: number;
  folgasDisponiveis: number;
  usos: { id: string; data: Date }[];
}

/** Calcula o benefício de folga-aniversário vigente (2 por ano de empresa, válido por 1 ano) para um único colaborador. */
export function computeFolgaAniversario(
  dataAdmissao: Date,
  existingPorAno: Map<number, FolgaAniversarioRecord>,
  today: Date = new Date(),
): { anosCompletos: number; proximoAniversario: Date; folgaAtual: FolgaAtual | null } {
  const adm = new Date(dataAdmissao);

  let anosCompletos = 0;
  while (addYears(adm, anosCompletos + 1) <= today) anosCompletos++;

  let folgaAtual: FolgaAtual | null = null;
  for (let ano = anosCompletos; ano >= 1; ano--) {
    const dataConcessao = addYears(adm, ano);
    const dataValidade = addYears(adm, ano + 1);
    if (dataValidade <= today) break;

    const rec = existingPorAno.get(ano);
    if (rec) {
      folgaAtual = {
        id: rec.id,
        anoReferencia: rec.anoReferencia,
        dataConcessao: rec.dataConcessao,
        dataValidade: rec.dataValidade,
        folgasUsadas: rec.folgasUsadas,
        folgasDisponiveis: 2 - rec.folgasUsadas,
        usos: rec.usos,
      };
    } else if (dataConcessao <= today) {
      folgaAtual = {
        id: null, anoReferencia: ano, dataConcessao, dataValidade,
        folgasUsadas: 0, folgasDisponiveis: 2, usos: [],
      };
    }
    break;
  }

  return { anosCompletos, proximoAniversario: addYears(adm, anosCompletos + 1), folgaAtual };
}
