import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { detectOcorrencia, criarResolvedorHorario } from "@/lib/schedule";
import { calcularDiaPonto } from "@/lib/ponto-calculo";
import { criarVerificadorFeriadoLegal } from "@/lib/feriados";
import { ensurePontoColumns } from "@/lib/ponto-setup";
import { normalizeName, groupConsecutiveDates, type ParsedRecord } from "@/lib/parse-excel-ponto";

export const maxDuration = 60;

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
  carga: number | null;
  dsr: number | null;
  ajuste: number | null;
  origemImportacao: string | null;
  ocorrencia: string;
};

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    await ensurePontoColumns();

    const body = await req.json();
    const records: ParsedRecord[] = body?.records ?? [];

    if (records.length === 0) {
      return NextResponse.json({ imported: 0, updated: 0, total: 0, unmatched: [], errors: [] });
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

      if (rec.tipo === "FOLGA" || rec.tipo === "FALTA") {
        const horario = resolverHorario(funcionario, dataDate);
        const resultado = calcularDiaPonto(
          { entrada: null, saida1: null, entrada2: null, saidaAlmoco: null, retornoAlmoco: null, saida: null },
          horario,
          { isFolga: rec.tipo === "FOLGA", isFeriado: ehFeriado(dataDate), isAtestado: false },
        );
        payloads.push({
          funcionarioId: funcionario.id, data: dataDate,
          entrada: null, saida1: null, entrada2: null, saidaAlmoco: null, retornoAlmoco: null, saida: null,
          horasTrabalhadas: 0, horasExtras: resultado.horasExtras,
          horasNormais: resultado.horasNormais, horasFaltas: resultado.horasFaltas,
          horasNoturnas: 0, horasExtraNoturnas: 0,
          carga: null, dsr: null, ajuste: null, origemImportacao: null,
          ocorrencia: rec.tipo,
        });
        continue;
      }

      let entrada: Date | null = null, saida1: Date | null = null, entrada2: Date | null = null;
      let saidaAlmoco: Date | null = null, retornoAlmoco: Date | null = null, saida: Date | null = null;

      if (rec.tempos) {
        const t = rec.tempos;
        const toD = (s: string | null) => {
          if (!s) return null;
          const d = new Date(`${rec.dateStr}T${s}:00`);
          return isNaN(d.getTime()) ? null : d;
        };
        entrada = toD(t.e1); saida1 = toD(t.s1); entrada2 = toD(t.e2);
        saidaAlmoco = toD(t.s2); retornoAlmoco = toD(t.e3); saida = toD(t.s3);
      } else if (rec.batidas && rec.batidas.length > 0) {
        const dates = rec.batidas.map(t => new Date(`${rec.dateStr}T${t}:00`));
        const paired = dates.length % 2 === 0 ? dates : dates.slice(0, -1);
        const f = punchesToFields(paired);
        entrada = f.entrada; saida1 = f.saida1; entrada2 = f.entrada2;
        saidaAlmoco = f.saidaAlmoco; retornoAlmoco = f.retornoAlmoco; saida = f.saida;
      }

      if (rec.computado) {
        // Relatório já vem com os valores prontos do relógio (ex.: Secullum) — só armazena, sem recalcular.
        const c = rec.computado;
        const pares: [Date | null, Date | null][] = [[entrada, saida1], [entrada2, saidaAlmoco], [retornoAlmoco, saida]];
        let horasTrabalhadas = 0;
        for (const [a, b] of pares) {
          if (!a || !b) continue;
          let diff = b.getTime() - a.getTime();
          if (diff < 0) diff += 24 * 3_600_000;
          horasTrabalhadas += diff / 3_600_000;
        }
        // Os valores de hora/extra vêm prontos do relógio, mas a classificação de atraso/saída
        // antecipada ainda é derivada aqui (não afeta os valores já calculados, só o rótulo).
        // Usa a batida mais cedo entre os 6 campos — em dias de escala curta (1-2 períodos) a
        // primeira batida real pode não estar no campo "entrada" (ex.: ENT.1 fica vazio e o
        // período do dia começa em entrada2/saidaAlmoco).
        const candidatosBatida = [entrada, saida1, entrada2, saidaAlmoco, retornoAlmoco, saida].filter((d): d is Date => d != null);
        const primeiraBatida = candidatosBatida.length ? candidatosBatida.reduce((a, b) => (a < b ? a : b)) : null;
        const ocorrencia = horasTrabalhadas > 0 && primeiraBatida
          ? detectOcorrencia(primeiraBatida, dataDate, horasTrabalhadas, funcionario.restaurante.nome)
          : (c.faltas ?? 0) > 0 ? "FALTA" : "NORMAL";

        payloads.push({
          funcionarioId: funcionario.id, data: dataDate, entrada, saida1, entrada2, saidaAlmoco, retornoAlmoco, saida,
          horasTrabalhadas: Math.round(horasTrabalhadas * 100) / 100,
          horasExtras: c.extras ?? 0, horasNormais: c.normais ?? 0, horasFaltas: c.faltas ?? 0,
          horasNoturnas: c.not ?? 0, horasExtraNoturnas: c.exnot ?? 0,
          carga: c.carga, dsr: c.dsr, ajuste: c.ajuste, origemImportacao: "SECULLUM",
          ocorrencia,
        });
        continue;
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
        carga: null, dsr: null, ajuste: null, origemImportacao: null,
        ocorrencia,
      });
    }

    let imported = 0;
    let updated = 0;

    if (payloads.length > 0) {
      const funcionarioIds = [...new Set(payloads.map(p => p.funcionarioId))];
      const timestamps = payloads.map(p => p.data.getTime());
      const minDate = new Date(Math.min(...timestamps));
      const maxDate = new Date(Math.max(...timestamps));

      const existingRecords = await prisma.registroPonto.findMany({
        where: { funcionarioId: { in: funcionarioIds }, data: { gte: minDate, lte: maxDate } },
        select: { id: true, funcionarioId: true, data: true },
      });
      const existingMap = new Map(
        existingRecords.map(r => [`${r.funcionarioId}|${r.data.toISOString()}`, r.id])
      );

      // Bulk upsert via INSERT OR REPLACE — single round-trip per 100-row batch
      // Uses existing id for updates (replace in-place) and new UUID for creates
      const COLS = `id,"funcionarioId",data,entrada,saida1,entrada2,"saidaAlmoco","retornoAlmoco",saida,"horasTrabalhadas","horasExtras","horasNormais","horasFaltas","horasNoturnas","horasExtraNoturnas",carga,dsr,ajuste,"origemImportacao",ocorrencia,"createdAt","updatedAt"`;
      const BULK = 100;
      const now = new Date().toISOString();
      for (let i = 0; i < payloads.length; i += BULK) {
        const batch = payloads.slice(i, i + BULK);
        const placeholders = batch.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").join(",");
        const params = batch.flatMap(p => {
          const existingId = existingMap.get(`${p.funcionarioId}|${p.data.toISOString()}`);
          return [
            existingId ?? randomUUID(), p.funcionarioId, p.data.toISOString(),
            p.entrada?.toISOString() ?? null, p.saida1?.toISOString() ?? null,
            p.entrada2?.toISOString() ?? null, p.saidaAlmoco?.toISOString() ?? null,
            p.retornoAlmoco?.toISOString() ?? null, p.saida?.toISOString() ?? null,
            p.horasTrabalhadas, p.horasExtras, p.horasNormais, p.horasFaltas, p.horasNoturnas, p.horasExtraNoturnas,
            p.carga, p.dsr, p.ajuste, p.origemImportacao,
            p.ocorrencia, now, now,
          ];
        });
        try {
          await prisma.$executeRawUnsafe(
            `INSERT OR REPLACE INTO "RegistroPonto" (${COLS}) VALUES ${placeholders}`,
            ...params
          );
          for (const p of batch) {
            if (existingMap.has(`${p.funcionarioId}|${p.data.toISOString()}`)) updated++;
            else imported++;
          }
        } catch (e) {
          errors.push(`Erro lote ${Math.floor(i / BULK) + 1}: ${e instanceof Error ? e.message : String(e)}`);
          break;
        }
      }
    }

    // Atestados
    for (const [funcionarioId, { nome, dates }] of atestadoGroups) {
      const sortedDates = [...dates].sort();
      const rangeStart = new Date(`${sortedDates[0]}T00:00:00`);
      const rangeEnd   = new Date(`${sortedDates[sortedDates.length - 1]}T00:00:00`);
      try {
        await prisma.ausencia.deleteMany({
          where: { funcionarioId, tipo: "ATESTADO_MEDICO", dataInicio: { lte: rangeEnd }, dataFim: { gte: rangeStart } },
        });
        await prisma.registroPonto.deleteMany({
          where: { funcionarioId, data: { gte: rangeStart, lte: rangeEnd } },
        });
        const spans = groupConsecutiveDates(sortedDates);
        for (const span of spans) {
          await prisma.ausencia.create({
            data: {
              funcionarioId, tipo: "ATESTADO_MEDICO",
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

    return NextResponse.json({ imported, updated, unmatched: Array.from(unmatched), errors, total: imported + updated, debug: { received: records.length, payloads: payloads.length, unmatched: unmatched.size } });
  } catch (e) {
    console.error("[POST /api/ponto/excel/batch]", e);
    return NextResponse.json(
      { error: "Erro interno no servidor", detail: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  }
}
