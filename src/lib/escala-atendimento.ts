import { prisma } from "./prisma";
import { randomUUID } from "crypto";
import { ensureLimpezaTables, getTarefas } from "./limpeza-setup";
import { gerarDia, type Atribuicao, type HistoricoItem, type Periodo } from "./limpeza-atribuicao";

export const SETORES_ATENDIMENTO = ["ATENDIMENTO", "CAIXA"];
const SETORES_PRODUCAO = ["COZINHA", "SUSHIBAR"];

/**
 * Quem pode entrar na equipe do atendimento (e nas tarefas de limpeza do salão):
 * marcado em Atendimento/Caixa na escala, ou sem setor marcado e com cargo fora da
 * cozinha/sushibar. Cozinha e sushibar não entram.
 */
export function elegivelAtendimento(setores: string[], departamento: string | null | undefined): boolean {
  if (setores.some((s) => SETORES_ATENDIMENTO.includes(s))) return true;
  if (setores.some((s) => SETORES_PRODUCAO.includes(s))) return false;
  return !/cozinha|sushi/i.test(departamento ?? "");
}

export async function idsElegiveisAtendimento(restauranteId: string): Promise<Set<string>> {
  const fs = await prisma.funcionario.findMany({
    where: { restauranteId },
    select: { id: true, cargo: { select: { departamento: true } }, setoresEscala: { select: { setor: true } } },
  });
  return new Set(fs.filter((f) => elegivelAtendimento(f.setoresEscala.map((s) => s.setor), f.cargo.departamento)).map((f) => f.id));
}

/** Atendimento de OUTRAS lojas que pode ser emprestado para a equipe (cozinha/sushibar fora). */
export async function elegiveisOutrasLojas(restauranteId: string) {
  const fs = await prisma.funcionario.findMany({
    where: { restauranteId: { not: restauranteId }, status: { in: ["ATIVO", "AVISO_PREVIO"] } },
    select: {
      id: true, nome: true, cargo: { select: { nome: true, departamento: true } },
      restaurante: { select: { nome: true } }, setoresEscala: { select: { setor: true } },
    },
    orderBy: { nome: "asc" },
  });
  return fs
    .filter((f) => elegivelAtendimento(f.setoresEscala.map((s) => s.setor), f.cargo.departamento))
    .map((f) => ({ id: f.id, nome: f.nome, cargo: f.cargo.nome, restaurante: f.restaurante.nome }));
}

// ─── Diaristas ───────────────────────────────────────────────────────────────
// Diarista não tem cadastro: o id na equipe/histórico é "D:" + nome normalizado, para o
// rodízio reconhecer a mesma pessoa em dias diferentes.
export function idDiarista(nome: string): string {
  return "D:" + nome.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase().replace(/\s+/g, " ");
}
export const isDiarista = (id: string) => id.startsWith("D:");

const TURNOS_AUSENCIA = ["FOLGA", "FOLGA_B", "FERIAS", "ATESTADO", "AUSENTE"];

export function addDias(data: string, n: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const diaUTC = (data: string) => ({ gte: new Date(`${data}T00:00:00Z`), lte: new Date(`${data}T23:59:59Z`) });

export interface EquipePeriodo { ids: string[]; caixa: string | null }

type ExtraRow = { data: string; periodo: Periodo; tipo: string; nome: string; funcionarioId: string | null; caixa: number };

/**
 * Equipe de atendimento de cada dia/período: funcionários da loja (Escala Semanal, setores
 * Atendimento/Caixa) + reforços (diaristas e colaboradores de outra loja).
 * `nomes`: nome de exibição de diaristas e de quem veio de outra loja.
 */
export async function lerEquipes(restauranteId: string, inicio: string, fim: string) {
  await ensureLimpezaTables();
  // lançamentos antigos podem ter alguém da cozinha/sushibar em "Atendimento" — fica fora
  const [elegiveis, rows, extras] = await Promise.all([
    idsElegiveisAtendimento(restauranteId),
    prisma.schedule.findMany({
      where: { restauranteId, data: { gte: new Date(`${inicio}T00:00:00Z`), lte: new Date(`${fim}T23:59:59Z`) } },
      select: { id: true, funcionarioId: true, data: true, setor: true, turno: true },
    }),
    prisma.$queryRawUnsafe<ExtraRow[]>(
      `SELECT data, periodo, tipo, nome, funcionarioId, caixa FROM "EquipeAtendimentoExtra" WHERE restauranteId=? AND data>=? AND data<=? ORDER BY createdAt`,
      restauranteId, inicio, fim,
    ),
  ]);
  const equipes = new Map<string, { ALMOCO: EquipePeriodo; JANTAR: EquipePeriodo; folgas: Map<string, string> }>();
  const get = (d: string) => {
    if (!equipes.has(d)) equipes.set(d, { ALMOCO: { ids: [], caixa: null }, JANTAR: { ids: [], caixa: null }, folgas: new Map() });
    return equipes.get(d)!;
  };
  for (const r of rows) {
    const d = r.data.toISOString().slice(0, 10);
    const e = get(d);
    if (TURNOS_AUSENCIA.includes(r.turno)) { e.folgas.set(r.funcionarioId, r.turno); continue; }
    if (!SETORES_ATENDIMENTO.includes(r.setor) || !elegiveis.has(r.funcionarioId)) continue;
    const periodos: Periodo[] = r.turno === "INTEGRAL" ? ["ALMOCO", "JANTAR"] : r.turno === "ALMOCO" || r.turno === "JANTAR" ? [r.turno] : [];
    for (const p of periodos) {
      if (!e[p].ids.includes(r.funcionarioId)) e[p].ids.push(r.funcionarioId);
      if (r.setor === "CAIXA") e[p].caixa = r.funcionarioId;
    }
  }
  const nomes: Record<string, { nome: string; tipo: "DIARISTA" | "OUTRA_LOJA" }> = {};
  for (const x of extras) {
    const id = x.tipo === "DIARISTA" ? idDiarista(x.nome) : x.funcionarioId;
    if (!id) continue;
    nomes[id] = { nome: x.nome, tipo: x.tipo === "DIARISTA" ? "DIARISTA" : "OUTRA_LOJA" };
    const e = get(x.data)[x.periodo];
    if (!e.ids.includes(id)) e.ids.push(id);
    if (Number(x.caixa) === 1) e.caixa = id;
  }
  return { equipes, get, nomes };
}

export interface MembroExtra { tipo: "DIARISTA" | "OUTRA_LOJA"; nome: string; funcionarioId?: string | null }

/**
 * Grava a equipe de um período. Funcionários da loja vão para a Escala Semanal (setor CAIXA
 * p/ o caixa, ATENDIMENTO p/ os demais); diaristas e gente de outra loja vão para
 * "EquipeAtendimentoExtra". `caixaId` pode ser de qualquer um deles (diarista = "D:NOME").
 */
export async function salvarEquipe(
  restauranteId: string, data: string, periodo: Periodo, caixaId: string | null,
  daLoja: string[], extras: MembroExtra[] = [],
) {
  await ensureLimpezaTables();
  const outro: Periodo = periodo === "ALMOCO" ? "JANTAR" : "ALMOCO";
  const existentes = await prisma.schedule.findMany({
    where: { restauranteId, data: diaUTC(data), setor: { in: SETORES_ATENDIMENTO }, turno: { in: [periodo, "INTEGRAL"] } },
  });
  // "Dia inteiro" vira lançamento só do outro período — o período editado é regravado do zero
  for (const r of existentes.filter((x) => x.turno === "INTEGRAL")) {
    await prisma.schedule.update({ where: { id: r.id }, data: { turno: outro } });
  }
  await prisma.schedule.deleteMany({ where: { id: { in: existentes.filter((x) => x.turno === periodo).map((x) => x.id) } } });

  const dataDate = new Date(`${data}T12:00:00Z`);
  for (const id of [...new Set(daLoja)]) {
    await prisma.schedule.create({
      data: { funcionarioId: id, restauranteId, data: dataDate, setor: id === caixaId ? "CAIXA" : "ATENDIMENTO", turno: periodo },
    });
  }

  await prisma.$executeRawUnsafe(`DELETE FROM "EquipeAtendimentoExtra" WHERE restauranteId=? AND data=? AND periodo=?`, restauranteId, data, periodo);
  const vistos = new Set<string>();
  for (const x of extras) {
    const id = x.tipo === "DIARISTA" ? idDiarista(x.nome) : x.funcionarioId;
    if (!id || vistos.has(id) || !x.nome.trim()) continue;
    vistos.add(id);
    await prisma.$executeRawUnsafe(
      `INSERT INTO "EquipeAtendimentoExtra" (id, restauranteId, data, periodo, tipo, nome, funcionarioId, caixa) VALUES (?,?,?,?,?,?,?,?)`,
      randomUUID(), restauranteId, data, periodo, x.tipo, x.nome.trim().slice(0, 80), x.tipo === "DIARISTA" ? null : id, id === caixaId ? 1 : 0,
    );
  }
}

type AtribRow = { id: string; data: string; periodo: Periodo; tarefaCodigo: string; parte: string; descricao: string; funcionarioId: string; peso: number; manual: number };

export async function lerAtribuicoes(restauranteId: string, inicio: string, fim: string): Promise<AtribRow[]> {
  await ensureLimpezaTables();
  const rows = await prisma.$queryRawUnsafe<AtribRow[]>(
    `SELECT id, data, periodo, tarefaCodigo, parte, descricao, funcionarioId, peso, manual FROM "AtribuicaoLimpeza"
     WHERE restauranteId=? AND data>=? AND data<=? ORDER BY data, periodo, peso DESC`,
    restauranteId, inicio, fim,
  );
  return rows.map((r) => ({ ...r, peso: Number(r.peso), manual: Number(r.manual) }));
}

/**
 * Gera as tarefas dos dias pedidos, em ordem cronológica, usando o histórico dos 30 dias anteriores.
 * `somenteVazios`: pula dias que já têm tarefas (não mexe no que já foi distribuído).
 * Atribuições manuais do dia são mantidas enquanto a pessoa continuar na equipe.
 */
export async function gerarTarefas(restauranteId: string, datas: string[], somenteVazios: boolean) {
  await ensureLimpezaTables();
  const ordenadas = [...new Set(datas)].sort();
  if (ordenadas.length === 0) return { gerados: [] as string[], pulados: [] as string[] };
  const tarefas = await getTarefas(restauranteId);
  const ini = ordenadas[0], fim = ordenadas[ordenadas.length - 1];

  const [{ get }, histRows] = await Promise.all([
    lerEquipes(restauranteId, ini, fim),
    lerAtribuicoes(restauranteId, addDias(ini, -30), fim),
  ]);
  const historico: HistoricoItem[] = histRows.map((r) => ({ data: r.data, periodo: r.periodo, tarefaCodigo: r.tarefaCodigo, funcionarioId: r.funcionarioId, peso: r.peso }));

  const gerados: string[] = [], pulados: string[] = [];
  for (const data of ordenadas) {
    const doDia = histRows.filter((r) => r.data === data);
    if (somenteVazios && doDia.length > 0) { pulados.push(data); continue; }
    const e = get(data);
    const fixas: Atribuicao[] = doDia.filter((r) => r.manual).map((r) => ({ ...r, manual: true }));
    const novas = gerarDia(tarefas, { data, almoco: e.ALMOCO.ids, jantar: e.JANTAR.ids }, historico.filter((h) => h.data !== data), fixas);

    // regrava o dia: remove automáticas antigas e manuais que não valem mais
    const manuaisMantidas = new Set(novas.filter((n) => n.manual).map((n) => `${n.periodo}|${n.tarefaCodigo}|${n.parte}|${n.funcionarioId}`));
    const remover = doDia.filter((r) => !r.manual || !manuaisMantidas.has(`${r.periodo}|${r.tarefaCodigo}|${r.parte}|${r.funcionarioId}`)).map((r) => r.id);
    if (remover.length) {
      await prisma.$executeRawUnsafe(`DELETE FROM "AtribuicaoLimpeza" WHERE id IN (${remover.map(() => "?").join(",")})`, ...remover);
    }
    for (const a of novas.filter((n) => !n.manual)) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO "AtribuicaoLimpeza" (id, restauranteId, data, periodo, tarefaCodigo, parte, descricao, funcionarioId, peso, manual) VALUES (?,?,?,?,?,?,?,?,?,0)`,
        randomUUID(), restauranteId, data, a.periodo, a.tarefaCodigo, a.parte, a.descricao, a.funcionarioId, a.peso,
      );
    }
    for (let i = historico.length - 1; i >= 0; i--) if (historico[i].data === data) historico.splice(i, 1);
    historico.push(...novas.map((n) => ({ data, periodo: n.periodo, tarefaCodigo: n.tarefaCodigo, funcionarioId: n.funcionarioId, peso: n.peso })));
    gerados.push(data);
  }
  return { gerados, pulados };
}
