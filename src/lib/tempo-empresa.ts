export function calcularTempoEmpresa(dataAdmissao: Date | string, hoje: Date = new Date()): { anos: number; meses: number; dias: number } {
  const adm = new Date(dataAdmissao);
  let anos = hoje.getFullYear() - adm.getFullYear();
  let meses = hoje.getMonth() - adm.getMonth();
  let dias = hoje.getDate() - adm.getDate();

  if (dias < 0) {
    meses -= 1;
    const mesAnterior = new Date(hoje.getFullYear(), hoje.getMonth(), 0);
    dias += mesAnterior.getDate();
  }
  if (meses < 0) {
    anos -= 1;
    meses += 12;
  }
  return { anos: Math.max(0, anos), meses: Math.max(0, meses), dias: Math.max(0, dias) };
}

export function formatarTempoEmpresa(dataAdmissao: Date | string, hoje: Date = new Date()): string {
  const { anos, meses } = calcularTempoEmpresa(dataAdmissao, hoje);
  if (anos === 0 && meses === 0) return "menos de 1 mês";
  const partes: string[] = [];
  if (anos > 0) partes.push(`${anos} ano${anos > 1 ? "s" : ""}`);
  if (meses > 0) partes.push(`${meses} ${meses > 1 ? "meses" : "mês"}`);
  return partes.join(" e ");
}
