import { prisma } from "./prisma";
import { randomUUID } from "crypto";
import {
  calcularFicha, resolverBases, tipoDe, TIPOS_PADRAO, unidadeCompativel,
  type FichaBase, type InsumoCusto, type TipoCmv, type UnidadeBase, type UnidadeItem,
} from "./cmv";

// Tabelas do módulo de CMV: insumos, lançamentos de preço, fichas técnicas (pratos, bebidas e
// bases/sub-receitas) e tipos de CMV com metas.

let ready: Promise<void> | null = null;

export function ensureCmvTables() {
  ready ??= (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CmvInsumo" (
        "id"             TEXT PRIMARY KEY,
        "nome"           TEXT NOT NULL,
        "categoria"      TEXT NOT NULL DEFAULT 'Geral',
        "unidade"        TEXT NOT NULL DEFAULT 'kg',
        "fatorCorrecao"  REAL NOT NULL DEFAULT 1,
        "fichaBaseId"    TEXT,
        "ativo"          INTEGER NOT NULL DEFAULT 1,
        "createdAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CmvPrecoInsumo" (
        "id"            TEXT PRIMARY KEY,
        "insumoId"      TEXT NOT NULL,
        "data"          TEXT NOT NULL,
        "quantidade"    REAL NOT NULL,
        "valorTotal"    REAL NOT NULL,
        "custoUnitario" REAL NOT NULL,
        "fornecedor"    TEXT,
        "observacao"    TEXT,
        "usuario"       TEXT,
        "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CmvPrecoInsumo_insumo" ON "CmvPrecoInsumo" ("insumoId", "data")`);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CmvFicha" (
        "id"                TEXT PRIMARY KEY,
        "nome"              TEXT NOT NULL,
        "tipo"              TEXT NOT NULL DEFAULT 'COMIDA',
        "ehBase"            INTEGER NOT NULL DEFAULT 0,
        "categoria"         TEXT NOT NULL DEFAULT 'Geral',
        "restauranteId"     TEXT,
        "precoVenda"        REAL NOT NULL DEFAULT 0,
        "porcoes"           REAL NOT NULL DEFAULT 1,
        "margemSeguranca"   REAL NOT NULL DEFAULT 0,
        "rendimento"        REAL,
        "modoPreparo"       TEXT NOT NULL DEFAULT '',
        "custoNaRevisao"    REAL,
        "precoAtualizadoEm" TEXT,
        "ativo"             INTEGER NOT NULL DEFAULT 1,
        "createdAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CmvFichaItem" (
        "id"            TEXT PRIMARY KEY,
        "fichaId"       TEXT NOT NULL,
        "insumoId"      TEXT NOT NULL,
        "quantidade"    REAL NOT NULL,
        "unidade"       TEXT NOT NULL,
        "fatorCorrecao" REAL,
        "ordem"         INTEGER NOT NULL DEFAULT 0
      )
    `);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "CmvFichaItem_ficha" ON "CmvFichaItem" ("fichaId")`);
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "CmvTipo" (
        "codigo"  TEXT PRIMARY KEY,
        "nome"    TEXT NOT NULL,
        "meta"    REAL NOT NULL,
        "critico" REAL NOT NULL,
        "bebida"  INTEGER NOT NULL DEFAULT 0,
        "ordem"   INTEGER NOT NULL DEFAULT 99
      )
    `);
    // colunas da primeira versão do módulo (tabelas criadas antes desta estrutura)
    await Promise.allSettled([
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvInsumo" ADD COLUMN "fatorCorrecao" REAL NOT NULL DEFAULT 1`),
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvInsumo" ADD COLUMN "fichaBaseId" TEXT`),
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvFicha" ADD COLUMN "ehBase" INTEGER NOT NULL DEFAULT 0`),
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvFicha" ADD COLUMN "margemSeguranca" REAL NOT NULL DEFAULT 0`),
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvFicha" ADD COLUMN "rendimento" REAL`),
      prisma.$executeRawUnsafe(`ALTER TABLE "CmvFichaItem" ADD COLUMN "fatorCorrecao" REAL`),
    ]);
    const n = await prisma.$queryRawUnsafe<{ n: number }[]>(`SELECT COUNT(*) AS n FROM "CmvTipo"`);
    if (Number(n[0]?.n ?? 0) === 0) {
      for (const t of TIPOS_PADRAO) {
        await prisma.$executeRawUnsafe(
          `INSERT OR IGNORE INTO "CmvTipo" (codigo, nome, meta, critico, bebida, ordem) VALUES (?,?,?,?,?,?)`,
          t.codigo, t.nome, t.meta, t.critico, t.bebida ? 1 : 0, t.ordem,
        );
      }
    }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

export function hojeBR(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

const num = (v: unknown) => Number(String(v ?? "").replace(",", "."));
const txt = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

// ── Tipos de CMV (metas) ────────────────────────────────────────────────────

export async function listarTipos(): Promise<TipoCmv[]> {
  await ensureCmvTables();
  const rows = await prisma.$queryRawUnsafe<{ codigo: string; nome: string; meta: number; critico: number; bebida: number; ordem: number }[]>(
    `SELECT codigo, nome, meta, critico, bebida, ordem FROM "CmvTipo" ORDER BY ordem, nome`,
  );
  return rows.map((r) => ({ codigo: r.codigo, nome: r.nome, meta: Number(r.meta), critico: Number(r.critico), bebida: Number(r.bebida) === 1, ordem: Number(r.ordem) }));
}

/** Grava a lista inteira de tipos (os que sumirem da lista e não estiverem em uso são removidos). */
export async function salvarTipos(lista: Record<string, unknown>[]): Promise<string | null> {
  await ensureCmvTables();
  const tipos: TipoCmv[] = [];
  for (const [i, b] of lista.entries()) {
    const nome = txt(b.nome, 40);
    if (!nome) return "Informe o nome de todos os tipos";
    const meta = num(b.meta), critico = num(b.critico);
    if (!(meta > 0 && meta < 100 && critico > meta && critico <= 100)) return `${nome}: a meta deve ser entre 1% e 99% e o limite crítico maior que a meta`;
    const codigo = typeof b.codigo === "string" && b.codigo ? b.codigo
      : nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 30) || `TIPO_${i}`;
    if (tipos.some((t) => t.codigo === codigo)) return `Tipo repetido: ${nome}`;
    tipos.push({ codigo, nome, meta, critico, bebida: b.bebida === true, ordem: i + 1 });
  }
  if (tipos.length === 0) return "Mantenha pelo menos um tipo";
  const emUso = await prisma.$queryRawUnsafe<{ tipo: string }[]>(`SELECT DISTINCT tipo FROM "CmvFicha"`);
  const faltando = emUso.map((r) => r.tipo).filter((c) => !tipos.some((t) => t.codigo === c));
  if (faltando.length) return "Um tipo em uso por fichas não pode ser removido — mude as fichas antes";
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`DELETE FROM "CmvTipo"`);
    for (const t of tipos) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "CmvTipo" (codigo, nome, meta, critico, bebida, ordem) VALUES (?,?,?,?,?,?)`,
        t.codigo, t.nome, t.meta, t.critico, t.bebida ? 1 : 0, t.ordem,
      );
    }
  });
  return null;
}

// ── Insumos ─────────────────────────────────────────────────────────────────

export interface InsumoLista extends InsumoCusto {
  categoria: string;
  ativo: boolean;
  custoAnterior: number | null;
  fornecedor: string | null;
  lancamentos: number;
  usadoEm: number;
}

/** Insumos com o último preço lançado (o custo das bases ainda não está resolvido aqui). */
async function lerInsumos(incluirInativos: boolean): Promise<InsumoLista[]> {
  await ensureCmvTables();
  const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
    SELECT i.id, i.nome, i.categoria, i.unidade, i.fatorCorrecao, i.fichaBaseId, i.ativo,
      (SELECT COUNT(*) FROM "CmvPrecoInsumo" p WHERE p.insumoId = i.id) AS lancamentos,
      (SELECT COUNT(DISTINCT it.fichaId) FROM "CmvFichaItem" it JOIN "CmvFicha" f ON f.id = it.fichaId AND f.ativo = 1 WHERE it.insumoId = i.id) AS usadoEm
    FROM "CmvInsumo" i ${incluirInativos ? "" : "WHERE i.ativo = 1"} ORDER BY i.categoria, i.nome
  `);
  // dois últimos lançamentos de cada insumo (atual e anterior, para a variação)
  const precos = await prisma.$queryRawUnsafe<{ insumoId: string; data: string; custoUnitario: number; fornecedor: string | null }[]>(
    `SELECT insumoId, data, custoUnitario, fornecedor FROM "CmvPrecoInsumo" ORDER BY insumoId, data DESC, createdAt DESC`,
  );
  const ultimos = new Map<string, typeof precos>();
  for (const p of precos) {
    const l = ultimos.get(p.insumoId) ?? [];
    if (l.length < 2) { l.push(p); ultimos.set(p.insumoId, l); }
  }
  return rows.map((r) => {
    const [atual, anterior] = ultimos.get(String(r.id)) ?? [];
    return {
      id: String(r.id), nome: String(r.nome), categoria: String(r.categoria),
      unidade: (["kg", "L", "un"].includes(String(r.unidade)) ? r.unidade : "kg") as UnidadeBase,
      fatorCorrecao: Number(r.fatorCorrecao) > 0 ? Number(r.fatorCorrecao) : 1,
      fichaBaseId: r.fichaBaseId ? String(r.fichaBaseId) : null,
      ativo: Number(r.ativo) === 1,
      custoUnitario: atual ? Number(atual.custoUnitario) : null,
      dataPreco: atual?.data ?? null,
      fornecedor: atual?.fornecedor ?? null,
      custoAnterior: anterior ? Number(anterior.custoUnitario) : null,
      lancamentos: Number(r.lancamentos), usadoEm: Number(r.usadoEm),
    };
  });
}

/** Insumos com o custo final (bases já calculadas pela ficha delas). */
export async function listarInsumos(incluirInativos = false): Promise<InsumoLista[]> {
  const { insumos } = await carregarTudo({ incluirInativas: true, incluirInsumosInativos: incluirInativos });
  return insumos;
}

export interface InsumoInput { nome: string; categoria: string; unidade: UnidadeBase; fatorCorrecao: number }

export function validarInsumo(b: Record<string, unknown>): InsumoInput | string {
  const nome = txt(b.nome, 80);
  if (!nome) return "Informe o nome do insumo";
  const unidade = String(b.unidade);
  if (!["kg", "L", "un"].includes(unidade)) return "Unidade deve ser kg, L ou un";
  const fatorCorrecao = num(b.fatorCorrecao ?? 1);
  if (!Number.isFinite(fatorCorrecao) || fatorCorrecao < 1 || fatorCorrecao > 10) return "Fator de correção deve ser entre 1 e 10 (1 = sem perda)";
  return { nome, categoria: txt(b.categoria, 40) || "Geral", unidade: unidade as UnidadeBase, fatorCorrecao };
}

export async function salvarInsumo(id: string | null, i: InsumoInput) {
  await ensureCmvTables();
  const dup = await prisma.$queryRawUnsafe<{ id: string }[]>(`SELECT id FROM "CmvInsumo" WHERE lower(nome)=lower(?) AND id<>?`, i.nome, id ?? "");
  if (dup.length) return "Já existe um insumo com esse nome";
  if (id) {
    // trocar a unidade-base quebraria as fichas e o histórico de preços
    const atual = await prisma.$queryRawUnsafe<{ unidade: string; lancamentos: number; fichaBaseId: string | null }[]>(
      `SELECT unidade, fichaBaseId, (SELECT COUNT(*) FROM "CmvPrecoInsumo" WHERE insumoId=?) AS lancamentos FROM "CmvInsumo" WHERE id=?`, id, id,
    );
    if (!atual[0]) return "Insumo não encontrado";
    if (atual[0].unidade !== i.unidade && (Number(atual[0].lancamentos) > 0 || atual[0].fichaBaseId)) {
      return "Não dá para trocar a unidade de um insumo que já tem preços lançados ou vem de uma base";
    }
    await prisma.$executeRawUnsafe(
      `UPDATE "CmvInsumo" SET nome=?, categoria=?, unidade=?, fatorCorrecao=?, updatedAt=CURRENT_TIMESTAMP WHERE id=?`,
      i.nome, i.categoria, i.unidade, i.fatorCorrecao, id,
    );
    return null;
  }
  await prisma.$executeRawUnsafe(
    `INSERT INTO "CmvInsumo" (id, nome, categoria, unidade, fatorCorrecao) VALUES (?,?,?,?,?)`,
    randomUUID(), i.nome, i.categoria, i.unidade, i.fatorCorrecao,
  );
  return null;
}

export async function desativarInsumo(id: string, ativo: boolean) {
  await ensureCmvTables();
  await prisma.$executeRawUnsafe(`UPDATE "CmvInsumo" SET ativo=?, updatedAt=CURRENT_TIMESTAMP WHERE id=?`, ativo ? 1 : 0, id);
}

export interface LancamentoInput { data: string; quantidade: number; valorTotal: number; fornecedor: string | null; observacao: string | null }

export function validarLancamento(b: Record<string, unknown>): LancamentoInput | string {
  const data = String(b.data ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return "Informe a data da compra";
  if (data > hojeBR()) return "A data não pode ser no futuro";
  const quantidade = num(b.quantidade), valorTotal = num(b.valorTotal);
  if (!Number.isFinite(quantidade) || quantidade <= 0) return "Informe a quantidade comprada";
  if (!Number.isFinite(valorTotal) || valorTotal <= 0) return "Informe o valor pago";
  return { data, quantidade, valorTotal, fornecedor: txt(b.fornecedor, 120) || null, observacao: txt(b.observacao, 120) || null };
}

export async function lancarPreco(insumoId: string, l: LancamentoInput, usuario: string | null): Promise<string | null> {
  await ensureCmvTables();
  const ins = await prisma.$queryRawUnsafe<{ fichaBaseId: string | null }[]>(`SELECT fichaBaseId FROM "CmvInsumo" WHERE id=?`, insumoId);
  if (!ins[0]) return "Insumo não encontrado";
  if (ins[0].fichaBaseId) return "O custo deste insumo vem da ficha da base — atualize os insumos da base";
  await prisma.$executeRawUnsafe(
    `INSERT INTO "CmvPrecoInsumo" (id, insumoId, data, quantidade, valorTotal, custoUnitario, fornecedor, observacao, usuario) VALUES (?,?,?,?,?,?,?,?,?)`,
    randomUUID(), insumoId, l.data, l.quantidade, l.valorTotal, l.valorTotal / l.quantidade, l.fornecedor, l.observacao, usuario,
  );
  return null;
}

export async function historicoPrecos(insumoId: string) {
  await ensureCmvTables();
  return prisma.$queryRawUnsafe<{ id: string; data: string; quantidade: number; valorTotal: number; custoUnitario: number; fornecedor: string | null; observacao: string | null; usuario: string | null }[]>(
    `SELECT id, data, quantidade, valorTotal, custoUnitario, fornecedor, observacao, usuario FROM "CmvPrecoInsumo" WHERE insumoId=? ORDER BY data DESC, createdAt DESC LIMIT 50`,
    insumoId,
  );
}

export async function excluirLancamento(id: string) {
  await ensureCmvTables();
  await prisma.$executeRawUnsafe(`DELETE FROM "CmvPrecoInsumo" WHERE id=?`, id);
}

// ── Fichas técnicas ─────────────────────────────────────────────────────────

type FichaRow = {
  id: string; nome: string; tipo: string; ehBase: number; categoria: string; restauranteId: string | null; precoVenda: number; porcoes: number;
  margemSeguranca: number; rendimento: number | null; modoPreparo: string; custoNaRevisao: number | null; precoAtualizadoEm: string | null; ativo: number;
};

const paraBase = (f: FichaRow, itens: { fichaId: string; insumoId: string; quantidade: number; unidade: string; fatorCorrecao: number | null }[]): FichaBase => ({
  id: f.id, nome: f.nome, tipo: f.tipo, ehBase: Number(f.ehBase) === 1,
  precoVenda: Number(f.precoVenda), porcoes: Number(f.porcoes), margemSeguranca: Number(f.margemSeguranca) || 0,
  rendimento: f.rendimento == null ? null : Number(f.rendimento),
  custoNaRevisao: f.custoNaRevisao == null ? null : Number(f.custoNaRevisao), precoAtualizadoEm: f.precoAtualizadoEm,
  itens: itens.filter((i) => i.fichaId === f.id).map((i) => ({
    insumoId: i.insumoId, quantidade: Number(i.quantidade), unidade: i.unidade as UnidadeItem,
    fatorCorrecao: i.fatorCorrecao == null ? null : Number(i.fatorCorrecao),
  })),
});

/** Carrega fichas, insumos (com o custo das bases resolvido) e tipos, e calcula o CMV de tudo. */
async function carregarTudo(opts: { incluirInativas?: boolean; incluirInsumosInativos?: boolean } = {}) {
  await ensureCmvTables();
  const [fichas, itens, insumosBrutos, tipos] = await Promise.all([
    prisma.$queryRawUnsafe<FichaRow[]>(`SELECT * FROM "CmvFicha" ORDER BY ehBase, tipo, categoria, nome`),
    prisma.$queryRawUnsafe<{ fichaId: string; insumoId: string; quantidade: number; unidade: string; fatorCorrecao: number | null; ordem: number }[]>(
      `SELECT fichaId, insumoId, quantidade, unidade, fatorCorrecao, ordem FROM "CmvFichaItem" ORDER BY fichaId, ordem`,
    ),
    lerInsumos(true),
    listarTipos(),
  ]);
  const bases = new Map(fichas.filter((f) => Number(f.ehBase) === 1).map((f) => [f.id, paraBase(f, itens)]));
  const resolvidos = resolverBases(insumosBrutos, bases);
  const insumos = insumosBrutos
    .filter((i) => opts.incluirInsumosInativos || i.ativo)
    .map((i) => ({ ...i, custoUnitario: resolvidos.get(i.id)?.custoUnitario ?? null, dataPreco: i.fichaBaseId ? null : i.dataPreco }));
  const hoje = hojeBR();
  const calculadas = fichas
    .filter((f) => opts.incluirInativas || Number(f.ativo) === 1)
    .map((f) => {
      const base = paraBase(f, itens);
      return {
        ...base, categoria: f.categoria, restauranteId: f.restauranteId, modoPreparo: f.modoPreparo, ativo: Number(f.ativo) === 1,
        insumoProduzidoId: insumosBrutos.find((i) => i.fichaBaseId === f.id)?.id ?? null,
        calculo: calcularFicha(base, resolvidos, tipoDe(tipos, f.tipo), hoje),
      };
    });
  return { fichas: calculadas, insumos, tipos };
}

export type FichaCalculada = Awaited<ReturnType<typeof carregarTudo>>["fichas"][number];

export async function listarFichas(opts: { restauranteId?: string | null; fichaIds?: string[]; incluirInativas?: boolean } = {}) {
  const { fichas } = await carregarTudo({ incluirInativas: opts.incluirInativas });
  return fichas.filter((f) =>
    (!opts.restauranteId || !f.restauranteId || f.restauranteId === opts.restauranteId) &&
    (!opts.fichaIds || opts.fichaIds.includes(f.id)));
}

export interface FichaInput {
  nome: string; tipo: string; ehBase: boolean; categoria: string; restauranteId: string | null; precoVenda: number; porcoes: number;
  margemSeguranca: number; rendimento: number | null; unidadeRendimento: UnidadeBase; modoPreparo: string;
  itens: { insumoId: string; quantidade: number; unidade: UnidadeItem; fatorCorrecao: number | null }[];
}

export async function validarFicha(b: Record<string, unknown>, id: string | null): Promise<FichaInput | string> {
  const nome = txt(b.nome, 100);
  if (!nome) return "Informe o nome";
  const ehBase = b.ehBase === true;
  const tipos = await listarTipos();
  const tipo = typeof b.tipo === "string" && tipos.some((t) => t.codigo === b.tipo) ? b.tipo : tipos[0]?.codigo ?? "COMIDA";
  const precoVenda = ehBase ? 0 : num(b.precoVenda || 0);
  if (!Number.isFinite(precoVenda) || precoVenda < 0) return "Preço de venda inválido";
  const porcoes = num(b.porcoes || 1);
  if (!Number.isFinite(porcoes) || porcoes <= 0) return "Rendimento (porções) deve ser maior que zero";
  const margemSeguranca = num(b.margemSeguranca || 0);
  if (!Number.isFinite(margemSeguranca) || margemSeguranca < 0 || margemSeguranca > 50) return "Margem de segurança deve ser entre 0% e 50%";
  const unidadeRendimento = (["kg", "L", "un"].includes(String(b.unidadeRendimento)) ? b.unidadeRendimento : "kg") as UnidadeBase;
  let rendimento: number | null = null;
  if (ehBase) {
    rendimento = num(b.rendimento);
    if (!Number.isFinite(rendimento) || rendimento <= 0) return "Informe quanto a base rende (ex.: 2,5 kg)";
  }
  const lista = Array.isArray(b.itens) ? (b.itens as Record<string, unknown>[]) : [];
  const insumos = new Map((await lerInsumos(true)).map((i) => [i.id, i]));
  const itens: FichaInput["itens"] = [];
  for (const it of lista) {
    const ins = insumos.get(String(it.insumoId));
    if (!ins) return "Escolha o insumo de todas as linhas";
    if (id && ins.fichaBaseId === id) return `A base não pode usar o próprio resultado (${ins.nome})`;
    const quantidade = num(it.quantidade);
    if (!Number.isFinite(quantidade) || quantidade <= 0) return `Informe a quantidade de ${ins.nome}`;
    const unidade = String(it.unidade) as UnidadeItem;
    if (!unidadeCompativel(ins.unidade, unidade)) return `Unidade inválida para ${ins.nome} (use ${ins.unidade === "kg" ? "g ou kg" : ins.unidade === "L" ? "ml ou L" : "un"})`;
    const fcTxt = String(it.fatorCorrecao ?? "").trim();
    const fc = fcTxt ? num(fcTxt) : null;
    if (fc != null && (!Number.isFinite(fc) || fc < 1 || fc > 10)) return `Fator de correção de ${ins.nome} deve ser entre 1 e 10`;
    itens.push({ insumoId: ins.id, quantidade, unidade, fatorCorrecao: fc != null && fc !== ins.fatorCorrecao ? fc : null });
  }
  return {
    nome, tipo, ehBase, categoria: txt(b.categoria, 40) || (ehBase ? "Bases" : "Geral"),
    restauranteId: typeof b.restauranteId === "string" && b.restauranteId ? b.restauranteId : null,
    precoVenda, porcoes, margemSeguranca, rendimento, unidadeRendimento, modoPreparo: typeof b.modoPreparo === "string" ? b.modoPreparo.slice(0, 4000) : "", itens,
  };
}

/** Grava a ficha e os itens. Uma base cria (ou mantém) o insumo que ela produz, com o mesmo nome.
 *  Quando o preço de venda muda (ou é a criação), guarda o custo do momento — é a base do aviso
 *  "o custo subiu desde a última atualização do preço". */
export async function salvarFicha(id: string | null, f: FichaInput): Promise<string> {
  await ensureCmvTables();
  const fichaId = id ?? randomUUID();
  const anterior = id
    ? (await prisma.$queryRawUnsafe<{ precoVenda: number; ehBase: number }[]>(`SELECT precoVenda, ehBase FROM "CmvFicha" WHERE id=?`, id))[0]
    : null;
  if (id && !anterior) throw new Error("Ficha não encontrada");

  await prisma.$transaction(async (tx) => {
    const vals = [f.nome, f.tipo, f.ehBase ? 1 : 0, f.categoria, f.restauranteId, f.precoVenda, f.porcoes, f.margemSeguranca, f.rendimento, f.modoPreparo];
    if (id) {
      await tx.$executeRawUnsafe(
        `UPDATE "CmvFicha" SET nome=?, tipo=?, ehBase=?, categoria=?, restauranteId=?, precoVenda=?, porcoes=?, margemSeguranca=?, rendimento=?, modoPreparo=?, updatedAt=CURRENT_TIMESTAMP WHERE id=?`,
        ...vals, id,
      );
      await tx.$executeRawUnsafe(`DELETE FROM "CmvFichaItem" WHERE fichaId=?`, id);
    } else {
      await tx.$executeRawUnsafe(
        `INSERT INTO "CmvFicha" (id, nome, tipo, ehBase, categoria, restauranteId, precoVenda, porcoes, margemSeguranca, rendimento, modoPreparo) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        fichaId, ...vals,
      );
    }
    let ordem = 0;
    for (const it of f.itens) {
      await tx.$executeRawUnsafe(
        `INSERT INTO "CmvFichaItem" (id, fichaId, insumoId, quantidade, unidade, fatorCorrecao, ordem) VALUES (?,?,?,?,?,?,?)`,
        randomUUID(), fichaId, it.insumoId, it.quantidade, it.unidade, it.fatorCorrecao, ordem++,
      );
    }
    // insumo produzido pela base
    const produzido = await tx.$queryRawUnsafe<{ id: string }[]>(`SELECT id FROM "CmvInsumo" WHERE fichaBaseId=?`, fichaId);
    if (f.ehBase) {
      if (produzido[0]) {
        await tx.$executeRawUnsafe(`UPDATE "CmvInsumo" SET nome=?, unidade=?, ativo=1, updatedAt=CURRENT_TIMESTAMP WHERE id=?`, f.nome, f.unidadeRendimento, produzido[0].id);
      } else {
        const mesmoNome = await tx.$queryRawUnsafe<{ id: string; fichaBaseId: string | null }[]>(`SELECT id, fichaBaseId FROM "CmvInsumo" WHERE lower(nome)=lower(?)`, f.nome);
        if (mesmoNome[0] && !mesmoNome[0].fichaBaseId) {
          await tx.$executeRawUnsafe(`UPDATE "CmvInsumo" SET fichaBaseId=?, unidade=?, ativo=1, updatedAt=CURRENT_TIMESTAMP WHERE id=?`, fichaId, f.unidadeRendimento, mesmoNome[0].id);
        } else {
          await tx.$executeRawUnsafe(
            `INSERT INTO "CmvInsumo" (id, nome, categoria, unidade, fatorCorrecao, fichaBaseId) VALUES (?,?,?,?,1,?)`,
            randomUUID(), f.nome, "Bases", f.unidadeRendimento, fichaId,
          );
        }
      }
    } else if (produzido[0]) {
      // deixou de ser base: o insumo fica, mas passa a precisar de preço lançado
      await tx.$executeRawUnsafe(`UPDATE "CmvInsumo" SET fichaBaseId=NULL, updatedAt=CURRENT_TIMESTAMP WHERE id=?`, produzido[0].id);
    }
  });

  if (!f.ehBase && (!anterior || Number(anterior.precoVenda) !== f.precoVenda)) await registrarRevisaoPreco(fichaId);
  return fichaId;
}

/** Marca o custo atual como base da revisão do preço de venda. */
export async function registrarRevisaoPreco(fichaId: string) {
  const [f] = await listarFichas({ fichaIds: [fichaId], incluirInativas: true });
  if (!f) return;
  await prisma.$executeRawUnsafe(
    `UPDATE "CmvFicha" SET custoNaRevisao=?, precoAtualizadoEm=? WHERE id=?`,
    f.calculo.custoPorcao > 0 ? f.calculo.custoPorcao : null, hojeBR(), fichaId,
  );
}

/** Atualiza só o preço de venda (botão "aplicar preço sugerido"). */
export async function atualizarPrecoVenda(fichaId: string, precoVenda: number) {
  await ensureCmvTables();
  await prisma.$executeRawUnsafe(`UPDATE "CmvFicha" SET precoVenda=?, updatedAt=CURRENT_TIMESTAMP WHERE id=? AND ehBase=0`, precoVenda, fichaId);
  await registrarRevisaoPreco(fichaId);
}

export async function ativarFicha(id: string, ativo: boolean) {
  await ensureCmvTables();
  await prisma.$executeRawUnsafe(`UPDATE "CmvFicha" SET ativo=?, updatedAt=CURRENT_TIMESTAMP WHERE id=?`, ativo ? 1 : 0, id);
}

/** Fichas ativas afetadas por um insumo — direto ou através de bases que o usam. */
export async function fichasQueUsam(insumoId: string) {
  const { fichas, insumos } = await carregarTudo({ incluirInsumosInativos: true });
  const afetados = new Set([insumoId]);
  let mudou = true;
  while (mudou) { // sobe pelas bases: insumo → base que usa → insumo produzido pela base → …
    mudou = false;
    for (const f of fichas) {
      if (!f.ehBase || !f.itens.some((i) => afetados.has(i.insumoId))) continue;
      const prod = insumos.find((i) => i.fichaBaseId === f.id);
      if (prod && !afetados.has(prod.id)) { afetados.add(prod.id); mudou = true; }
    }
  }
  return fichas.filter((f) => !f.ehBase && f.itens.some((i) => afetados.has(i.insumoId)));
}

/** Tudo de uma vez para a tela (uma leitura só). */
export async function painelCompleto() {
  const { fichas, insumos, tipos } = await carregarTudo({ incluirInativas: true, incluirInsumosInativos: true });
  return { fichas, insumos, tipos };
}
