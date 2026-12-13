export interface FeriadoLite { data: string; recorrente: boolean }

export interface FeriadoRef { data: Date; recorrente: boolean; tipo: string }

/**
 * Só feriado NACIONAL zera a carga do dia no cálculo de ponto. Facultativo (opcional,
 * depende se o estabelecimento fecha) e municipal (só vale pra uma unidade específica)
 * ficam apenas informativos no calendário — não afetam hora extra/falta de ninguém.
 * Comemorativo (Dia das Mães etc.) e eventos de empresa (jogos, datas internas) também
 * não são feriado de verdade.
 */
export function criarVerificadorFeriadoLegal(feriados: FeriadoRef[]) {
  const legais = feriados.filter((f) => f.tipo === "NACIONAL");
  return (data: Date): boolean =>
    legais.some((f) => {
      const fd = f.data;
      return f.recorrente
        ? fd.getUTCMonth() === data.getUTCMonth() && fd.getUTCDate() === data.getUTCDate()
        : fd.getUTCFullYear() === data.getUTCFullYear() && fd.getUTCMonth() === data.getUTCMonth() && fd.getUTCDate() === data.getUTCDate();
    });
}

function parseUTC(dateStr: string) {
  // dateStr is ISO from DB, e.g. "2026-07-09T12:00:00.000Z"
  const d = new Date(dateStr);
  return { m: d.getUTCMonth() + 1, d: d.getUTCDate(), y: d.getUTCFullYear() };
}

function parseDateStr(dateStr: string) {
  // dateStr like "YYYY-MM-DD"
  const [y, m, d] = dateStr.split("-").map(Number);
  return { y, m, d };
}

export function isHolidayDate(dateStr: string, feriados: FeriadoLite[]): boolean {
  const { y, m, d } = parseDateStr(dateStr);
  return feriados.some((f) => {
    const fd = parseUTC(f.data);
    return f.recorrente ? fd.m === m && fd.d === d : fd.y === y && fd.m === m && fd.d === d;
  });
}

export function isEveOfHoliday(dateStr: string, feriados: FeriadoLite[]): boolean {
  const [y, m, d] = dateStr.split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  const nextStr = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-${String(next.getUTCDate()).padStart(2, "0")}`;
  return isHolidayDate(nextStr, feriados);
}

const NOME_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta-feira", "sábado"];

/**
 * Regra da folga benefício: segunda a quinta, sem feriados ou vésperas.
 * Não bloqueia — `valid: false` só significa que a data FOGE da regra (o RH pode
 * registrar mesmo assim, mas a tela/notificação mostram o aviso com `reason`).
 */
export function validateFolgaDay(
  dateStr: string,
  feriados: FeriadoLite[]
): { valid: boolean; reason?: string } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun 1=Mon … 6=Sat
  if (dow === 0 || dow === 5 || dow === 6)
    return { valid: false, reason: `Folga em ${dow === 0 ? "um" : "uma"} ${NOME_DIA[dow]} — foge da regra (só segunda a quinta).` };
  if (isHolidayDate(dateStr, feriados))
    return { valid: false, reason: "Essa data é um feriado — foge da regra estabelecida." };
  if (isEveOfHoliday(dateStr, feriados))
    return { valid: false, reason: "Esse dia é véspera de feriado — foge da regra estabelecida." };
  return { valid: true };
}
