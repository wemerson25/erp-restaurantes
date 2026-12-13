import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { detectOcorrencia, criarResolvedorHorario } from "@/lib/schedule";
import { calcularDiaPonto } from "@/lib/ponto-calculo";
import { criarVerificadorFeriadoLegal } from "@/lib/feriados";
import { ensurePontoColumns } from "@/lib/ponto-setup";
import * as XLSX from "xlsx";

export const maxDuration = 60;

// ─── helpers ────────────────────────────────────────────────────────────────

const SKIP_VALUES = new Set(["folga", "ferias", "férias", "atesta", "atestad", "atestado", "falta", "ausen", "mat", "pat", "acid", ""]);

function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

/** Parse time cell → "HH:MM" */
function parseTime(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") {
    const totalMin = Math.round(v * 24 * 60);
    const hh = Math.floor(totalMin / 60) % 24;
    const mm = totalMin % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  if (typeof v === "string") {
    const clean = v.trim().replace(/[*^]+$/, "").trim();
    const m = clean.match(/^(\d{1,2}):(\d{2})$/);
    if (m) return `${m[1].padStart(2, "0")}:${m[2]}`;
  }
  return null;
}

/** Parse date cell → "YYYY-MM-DD" */
function parseDate(v: unknown): string | null {
  if (v == null || v === "") return null;
  if (typeof v === "string") {
    const s = v.trim();
    const m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2})\s*-/);
    if (m1) {
      const year = 2000 + parseInt(m1[3]);
      return `${year}-${m1[2].padStart(2, "0")}-${m1[1].padStart(2, "0")}`;
    }
    const m2 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m2) return `${m2[3]}-${m2[2].padStart(2,"0")}-${m2[1].padStart(2,"0")}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  }
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return `${d.y}-${String(d.m).padStart(2,"0")}-${String(d.d).padStart(2,"0")}`;
  }
  return null;
}

function cellStr(row: unknown[], col: number): string {
  return String(row[col] ?? "").trim();
}

/** Map a flat punch array to the 6 named DB fields (E1,S1,E2,S2,E3,S3) */
function punchesToFields(punches: Date[]) {
  const n = punches.length;
  return {
    entrada:       punches[0]                              ?? null,
    saida1:        n === 6 ? punches[1]                   : null,
    entrada2:      n === 6 ? punches[2]                   : null,
    saidaAlmoco:   n >= 4  ? (n === 6 ? punches[3] : punches[1]) : null,
    retornoAlmoco: n >= 4  ? (n === 6 ? punches[4] : punches[2]) : null,
    saida:         n >= 2  ? punches[n - 1]               : null,
  };
}

// ─── Detect Cartão Ponto format ──────────────────────────────────────────────

function isCartaoPonto(rows: unknown[][]): boolean {
  return String(rows[0]?.[0] ?? "").trim().toUpperCase().includes("CARTÃO PONTO") ||
         String(rows[0]?.[0] ?? "").trim().toUpperCase().includes("CARTAO PONTO");
}

// ─── Parse Cartão Ponto format ───────────────────────────────────────────────

interface ParsedRecord {
  nomeFuncionario: string;
  dateStr: string;
  tempos?: { e1: string|null; s1: string|null; e2: string|null; s2: string|null; e3: string|null; s3: string|null };
  batidas?: string[];
  tipo?: "FOLGA" | "ATESTADO";
}

function parseCartaoPonto(rows: unknown[][]): ParsedRecord[] {
  let nomeFuncionario = "";
  let dataStartRow = -1;

  for (let i = 0; i < rows.length; i++) {
    const a = cellStr(rows[i], 0).toLowerCase();
    if (a === "nome") nomeFuncionario = cellStr(rows[i], 1);
    if (a === "data") { dataStartRow = i + 2; break; }
  }

  if (!nomeFuncionario || dataStartRow < 0) return [];

  const records: ParsedRecord[] = [];

  for (let i = dataStartRow; i < rows.length; i++) {
    const row = rows[i];
    const dateStr = parseDate(row[0]);
    if (!dateStr) break;

    const b1 = cellStr(row, 1).toLowerCase().replace(/[*^]+$/, "").trim();
    if (b1 === "folga") {
      records.push({ nomeFuncionario, dateStr, tipo: "FOLGA" });
      continue;
    }
    if (b1.startsWith("atesta")) {
      records.push({ nomeFuncionario, dateStr, tipo: "ATESTADO" });
      continue;
    }
    if (SKIP_VALUES.has(b1)) continue;

    const tempos = {
      e1: parseTime(row[1]),
      s1: parseTime(row[2]),
      e2: parseTime(row[3]),
      s2: parseTime(row[4]),
      e3: parseTime(row[5]),
      s3: parseTime(row[6]),
    };

    if (!tempos.e1 && !tempos.s3) continue;
    records.push({ nomeFuncionario, dateStr, tempos });
  }

  return records;
}

// ─── Parse simple format (Nome | Data | Batida 1-6) ─────────────────────────

function parseSimpleFormat(rows: unknown[][]): ParsedRecord[] {
  const headerRow = rows[0].map((h) => String(h).toLowerCase().trim());
  const col = (names: string[]) => headerRow.findIndex((h) => names.some((n) => h.includes(n)));

  const iNome = col(["nome"]);
  const iData = col(["data"]);
  const iBat  = [1, 2, 3, 4, 5, 6].map((n) => col([`batida ${n}`, `batida${n}`]));

  if (iNome < 0 || iData < 0) return [];

  const records: ParsedRecord[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const nome = cellStr(row, iNome);
    if (!nome) continue;
    const dateStr = parseDate(row[iData]);
    if (!dateStr) continue;

    const batidas: string[] = [];
    for (const idx of iBat) {
      if (idx < 0) continue;
      const t = parseTime(row[idx]);
      if (t) batidas.push(t);
    }

    if (batidas.length === 0) continue;
    records.push({ nomeFuncionario: nome, dateStr, batidas });
  }

  return records;
}

// ─── Group consecutive dates into spans ─────────────────────────────────────

function groupConsecutiveDates(dates: string[]): { start: string; end: string; days: number }[] {
  const sorted = [...dates].sort();
  const spans: { start: string; end: string; days: number }[] = [];
  let spanStart = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    const diffDays = Math.round(
      (new Date(sorted[i] + "T12:00:00").getTime() - new Date(prev + "T12:00:00").getTime()) / 86_400_000
    );
    if (diffDays === 1) {
      prev = sorted[i];
    } else {
      const days = Math.round((new Date(prev + "T12:00:00").getTime() - new Date(spanStart + "T12:00:00").getTime()) / 86_400_000) + 1;
      spans.push({ start: spanStart, end: prev, days });
      spanStart = sorted[i];
      prev = sorted[i];
    }
  }
  const days = Math.round((new Date(prev + "T12:00:00").getTime() - new Date(spanStart + "T12:00:00").getTime()) / 86_400_000) + 1;
  spans.push({ start: spanStart, end: prev, days });
  return spans;
}

// ─── GET — download blank template ──────────────────────────────────────────

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });

  const wb = XLSX.utils.book_new();
  const headers = ["Nome", "Data", "Entrada 1", "Saída 1", "Entrada 2", "Saída 2", "Entrada 3", "Saída 3"];
  const example = ["NOME DO FUNCIONÁRIO", "01/03/2026", "11:00", "", "", "14:30", "15:00", "23:00"];
  const ws = XLSX.utils.aoa_to_sheet([headers, example]);
  ws["!cols"] = [{ wch: 40 }, { wch: 14 }, ...Array(6).fill({ wch: 12 })];
  XLSX.utils.book_append_sheet(wb, ws, "Ponto");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="template_ponto.xlsx"',
    },
  });
}

// ─── POST — import Excel file ────────────────────────────────────────────────

type PontoPayload = {
  funcionarioId: string;
  data: Date;
  entrada: Date | null;
  saida1: Date | null;
  entrada2: Date | null;
  saidaAlmoco: Date | null;
  retornoAlmoco: Date | null;
  saida: Date | null;
  horasTrabalhadas: number;
  horasExtras: number;
  horasNormais: number;
  horasFaltas: number;
  horasNoturnas: number;
  horasExtraNoturnas: number;
  ocorrencia: string;
};

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
  await ensurePontoColumns();

  const form = await req.formData();
  const file = form.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "Arquivo não enviado" }, { status: 400 });

  const arrayBuffer = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: "array", cellDates: false });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });

  if (rows.length < 2) {
    return NextResponse.json({ error: "Planilha vazia ou sem dados" }, { status: 400 });
  }

  const records = isCartaoPonto(rows) ? parseCartaoPonto(rows) : parseSimpleFormat(rows);

  if (records.length === 0) {
    return NextResponse.json({ error: "Nenhum registro encontrado na planilha" }, { status: 400 });
  }

  const [funcionarios, feriados, horarioDias] = await Promise.all([
    prisma.funcionario.findMany({
      select: { id: true, nome: true, horarioTrabalhoId: true, restaurante: { select: { nome: true } } },
    }),
    prisma.feriado.findMany(),
    prisma.horarioTrabalhoDia.findMany(),
  ]);
  const byName = new Map(funcionarios.map((f) => [normalizeName(f.nome), f]));
  const ehFeriado = criarVerificadorFeriadoLegal(feriados);
  const resolverHorario = criarResolvedorHorario(horarioDias);

  function resolveFuncionario(nome: string) {
    const norm = normalizeName(nome);
    return byName.get(norm) ?? [...byName.entries()].find(([k]) => k.includes(norm) || norm.includes(k))?.[1];
  }

  const unmatched = new Set<string>();
  const errors: string[] = [];

  // ─── Phase 1: Build all payloads (no DB) ─────────────────────────────────

  const payloads: PontoPayload[] = [];
  const atestadoGroups = new Map<string, { nome: string; dates: string[] }>();

  for (const rec of records) {
    const funcionario = resolveFuncionario(rec.nomeFuncionario);
    if (!funcionario) { unmatched.add(rec.nomeFuncionario); continue; }

    if (rec.tipo === "ATESTADO") {
      if (!atestadoGroups.has(funcionario.id)) atestadoGroups.set(funcionario.id, { nome: rec.nomeFuncionario, dates: [] });
      atestadoGroups.get(funcionario.id)!.dates.push(rec.dateStr);
      continue;
    }

    const dataDate = new Date(`${rec.dateStr}T00:00:00`);

    if (rec.tipo === "FOLGA") {
      payloads.push({
        funcionarioId: funcionario.id, data: dataDate,
        entrada: null, saida1: null, entrada2: null, saidaAlmoco: null, retornoAlmoco: null, saida: null,
        horasTrabalhadas: 0, horasExtras: 0, horasNormais: 0, horasFaltas: 0, horasNoturnas: 0, horasExtraNoturnas: 0,
        ocorrencia: "FOLGA",
      });
      continue;
    }

    let entrada: Date | null = null, saida1: Date | null = null, entrada2: Date | null = null;
    let saidaAlmoco: Date | null = null, retornoAlmoco: Date | null = null, saida: Date | null = null;

    if (rec.tempos) {
      const t = rec.tempos;
      const toD = (s: string | null) => s ? new Date(`${rec.dateStr}T${s}:00`) : null;
      entrada = toD(t.e1); saida1 = toD(t.s1); entrada2 = toD(t.e2);
      saidaAlmoco = toD(t.s2); retornoAlmoco = toD(t.e3); saida = toD(t.s3);
    } else if (rec.batidas && rec.batidas.length > 0) {
      const dates = rec.batidas.map(t => new Date(`${rec.dateStr}T${t}:00`));
      const paired = dates.length % 2 === 0 ? dates : dates.slice(0, -1);
      const f = punchesToFields(paired);
      entrada = f.entrada; saida1 = f.saida1; entrada2 = f.entrada2;
      saidaAlmoco = f.saidaAlmoco; retornoAlmoco = f.retornoAlmoco; saida = f.saida;
    }

    const horario = resolverHorario(funcionario, dataDate);
    const isFeriado = ehFeriado(dataDate);
    const resultado = calcularDiaPonto(
      { entrada, saida1, entrada2, saidaAlmoco, retornoAlmoco, saida },
      horario,
      { isFolga: false, isFeriado, isAtestado: false },
    );
    const ocorrencia = detectOcorrencia(entrada ?? undefined, dataDate, resultado.horasTrabalhadas, funcionario.restaurante.nome);

    payloads.push({
      funcionarioId: funcionario.id, data: dataDate, entrada, saida1, entrada2, saidaAlmoco, retornoAlmoco, saida,
      horasTrabalhadas: resultado.horasTrabalhadas, horasExtras: resultado.horasExtras,
      horasNormais: resultado.horasNormais, horasFaltas: resultado.horasFaltas,
      horasNoturnas: resultado.horasNoturnas, horasExtraNoturnas: resultado.horasExtraNoturnas,
      ocorrencia,
    });
  }

  // ─── Phase 2: Batch DB operations for RegistroPonto ──────────────────────

  let imported = 0;
  let updated = 0;

  if (payloads.length > 0) {
    const funcionarioIds = [...new Set(payloads.map(p => p.funcionarioId))];
    const timestamps = payloads.map(p => p.data.getTime());
    const minDate = new Date(Math.min(...timestamps));
    const maxDate = new Date(Math.max(...timestamps));

    // Single query to find all existing records in the date range
    const existingRecords = await prisma.registroPonto.findMany({
      where: { funcionarioId: { in: funcionarioIds }, data: { gte: minDate, lte: maxDate } },
      select: { id: true, funcionarioId: true, data: true },
    });

    const existingMap = new Map(
      existingRecords.map(r => [`${r.funcionarioId}|${r.data.toISOString()}`, r.id])
    );

    const toCreate: PontoPayload[] = [];
    const toUpdate: Array<{ id: string; payload: PontoPayload }> = [];

    for (const p of payloads) {
      const key = `${p.funcionarioId}|${p.data.toISOString()}`;
      const existingId = existingMap.get(key);
      if (existingId) {
        toUpdate.push({ id: existingId, payload: p });
      } else {
        toCreate.push(p);
      }
    }

    // createMany in batches of 100 to stay within SQLite parameter limits
    const CREATE_BATCH = 100;
    for (let i = 0; i < toCreate.length; i += CREATE_BATCH) {
      try {
        const batch = toCreate.slice(i, i + CREATE_BATCH);
        await prisma.registroPonto.createMany({ data: batch });
        imported += batch.length;
      } catch (e) {
        errors.push(`Erro ao criar registros (lote ${Math.floor(i / CREATE_BATCH) + 1}): ${e instanceof Error ? e.message : "unknown"}`);
      }
    }

    // Parallel updates in chunks of 50
    const UPDATE_CHUNK = 50;
    for (let i = 0; i < toUpdate.length; i += UPDATE_CHUNK) {
      await Promise.all(
        toUpdate.slice(i, i + UPDATE_CHUNK).map(({ id, payload }) =>
          prisma.registroPonto.update({ where: { id }, data: payload })
            .then(() => { updated++; })
            .catch(e => { errors.push(`Erro ao atualizar ${id}: ${e instanceof Error ? e.message : "unknown"}`); })
        )
      );
    }
  }

  // ─── Phase 3: Atestados ───────────────────────────────────────────────────

  for (const [funcionarioId, { nome, dates }] of atestadoGroups) {
    const sortedDates = [...dates].sort();
    const rangeStart = new Date(`${sortedDates[0]}T00:00:00`);
    const rangeEnd   = new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00`);
    try {
      await prisma.ausencia.deleteMany({
        where: { funcionarioId, tipo: "ATESTADO_MEDICO", dataInicio: { lte: rangeEnd }, dataFim: { gte: rangeStart } },
      });
      const spans = groupConsecutiveDates(sortedDates);
      for (const span of spans) {
        await prisma.ausencia.create({
          data: {
            funcionarioId,
            tipo: "ATESTADO_MEDICO",
            dataInicio: new Date(`${span.start}T00:00:00`),
            dataFim:    new Date(`${span.end}T00:00:00`),
            diasAfastamento: span.days,
            status: "APROVADO",
            motivo: "Importado via planilha",
          },
        });
        imported++;
      }
    } catch { errors.push(`${nome}: erro ao salvar atestado`); }
  }

  return NextResponse.json({ imported, updated, unmatched: Array.from(unmatched), errors, total: imported + updated });
}
