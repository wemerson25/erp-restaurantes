// CMV (custo da mercadoria vendida) de pratos e bebidas. Funções puras — o banco fica em "cmv-db.ts".
//
// Insumo: unidade-base (kg, L ou un), fator de correção padrão (FC) e o último custo lançado.
//   Um insumo pode ser o resultado de uma BASE (sub-receita, ex.: shari, molho): aí o custo dele
//   não é lançado, sai da ficha da base (custo da receita ÷ rendimento).
// Ficha técnica: itens com quantidade LÍQUIDA (o que vai no prato) e FC (o da linha ou o do insumo).
//   Custo do item = quantidade líquida × FC × custo do insumo.
//   Custo da receita = Σ itens × (1 + margem de segurança).  Custo da porção = receita ÷ porções.
//   CMV % = custo da porção ÷ preço de venda.
// Tipo de CMV (Comida, Doses, …): cada um com meta e limite crítico próprios.
// Status: OK (até a meta) · ATENCAO (acima da meta) · CRITICO (acima do limite crítico).
// Preço sugerido = custo da porção ÷ meta, arredondado para cima em R$ 0,50.

export type UnidadeBase = "kg" | "L" | "un";
export type UnidadeItem = "g" | "kg" | "ml" | "L" | "un";
export type StatusCmv = "OK" | "ATENCAO" | "CRITICO" | "SEM_PRECO" | "INCOMPLETA" | "BASE";

export const UNIDADES_ITEM: Record<UnidadeBase, UnidadeItem[]> = { kg: ["g", "kg"], L: ["ml", "L"], un: ["un"] };
const FATOR: Record<UnidadeItem, number> = { g: 0.001, kg: 1, ml: 0.001, L: 1, un: 1 };

export const DIAS_PRECO_ANTIGO = 60;
/** Custo da porção subiu mais que isso desde a última revisão do preço de venda → avisa. */
export const ALTA_CUSTO_AVISO = 0.05;

export interface TipoCmv { codigo: string; nome: string; meta: number; critico: number; bebida: boolean; ordem: number }
export const TIPOS_PADRAO: TipoCmv[] = [
  { codigo: "COMIDA", nome: "Comida", meta: 33, critico: 38, bebida: false, ordem: 1 },
  { codigo: "BEBIDAS_ENLATADAS", nome: "Bebidas enlatadas", meta: 50, critico: 55, bebida: true, ordem: 2 },
  { codigo: "CERVEJAS_VINHOS", nome: "Cervejas e vinhos", meta: 50, critico: 55, bebida: true, ordem: 3 },
  { codigo: "DRINKS_SUCOS", nome: "Drinks e sucos", meta: 35, critico: 40, bebida: true, ordem: 4 },
  { codigo: "DOSES", nome: "Doses", meta: 25, critico: 30, bebida: true, ordem: 5 },
];

export interface InsumoCusto {
  id: string;
  nome: string;
  unidade: UnidadeBase;
  fatorCorrecao: number; // FC padrão (≥ 1)
  custoUnitario: number | null; // por unidade-base: último lançamento, ou o da base
  dataPreco: string | null; // YYYY-MM-DD do último lançamento (null para base)
  fichaBaseId: string | null; // insumo produzido por uma base
}

export interface ItemFicha { insumoId: string; quantidade: number; unidade: UnidadeItem; fatorCorrecao: number | null }

export interface FichaBase {
  id: string;
  nome: string;
  tipo: string;
  ehBase: boolean;
  precoVenda: number;
  porcoes: number;
  margemSeguranca: number; // %
  rendimento: number | null; // bases: quanto a receita rende, na unidade do insumo produzido
  custoNaRevisao: number | null; // custo da porção quando o preço de venda foi definido
  precoAtualizadoEm: string | null;
  itens: ItemFicha[];
}

export interface ItemCalculado extends ItemFicha {
  nome: string;
  fcUsado: number;
  custo: number | null; // custo do item na receita (sem margem)
  semPreco: boolean;
}

export interface Alerta { nivel: "critico" | "atencao" | "info"; texto: string }

export interface CmvCalculado {
  custoIngredientes: number;
  custoTotal: number; // com margem de segurança
  custoPorcao: number;
  custoPorUnidade: number | null; // bases: custo por kg/L/un produzido
  cmv: number | null; // %
  status: StatusCmv;
  meta: number;
  critico: number;
  precoSugerido: number | null; // preço para voltar à meta (só quando acima dela)
  itens: ItemCalculado[];
  alertas: Alerta[];
}

export function fatorUnidade(un: UnidadeItem): number {
  return FATOR[un] ?? 1;
}

export function unidadeCompativel(base: UnidadeBase, un: UnidadeItem): boolean {
  return UNIDADES_ITEM[base]?.includes(un) ?? false;
}

export function arredondarPreco(v: number): number {
  return Math.ceil(v * 2 - 1e-9) / 2;
}

const fcValido = (fc: number | null | undefined) => (fc != null && Number.isFinite(fc) && fc > 0 ? fc : null);

function diasEntre(a: string, b: string): number {
  return Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pctTxt = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

export function tipoDe(tipos: TipoCmv[], codigo: string): TipoCmv {
  return tipos.find((t) => t.codigo === codigo) ?? tipos.find((t) => t.codigo === "COMIDA") ?? TIPOS_PADRAO[0];
}

export function calcularFicha(
  ficha: FichaBase,
  insumos: Map<string, InsumoCusto>,
  tipo: Pick<TipoCmv, "meta" | "critico">,
  hoje: string,
): CmvCalculado {
  const alertas: Alerta[] = [];
  const itens: ItemCalculado[] = ficha.itens.map((it) => {
    const ins = insumos.get(it.insumoId);
    const fcUsado = fcValido(it.fatorCorrecao) ?? fcValido(ins?.fatorCorrecao) ?? 1;
    const custoUn = ins?.custoUnitario ?? null;
    return {
      ...it,
      nome: ins?.nome ?? "(insumo removido)",
      fcUsado,
      custo: custoUn == null ? null : it.quantidade * fatorUnidade(it.unidade) * fcUsado * custoUn,
      semPreco: custoUn == null,
    };
  });

  const custoIngredientes = itens.reduce((s, i) => s + (i.custo ?? 0), 0);
  const margem = ficha.margemSeguranca > 0 ? ficha.margemSeguranca : 0;
  const custoTotal = custoIngredientes * (1 + margem / 100);
  const porcoes = ficha.porcoes > 0 ? ficha.porcoes : 1;
  const custoPorcao = custoTotal / porcoes;
  const custoPorUnidade = ficha.ehBase && ficha.rendimento && ficha.rendimento > 0 ? custoTotal / ficha.rendimento : null;
  const cmv = !ficha.ehBase && ficha.precoVenda > 0 ? (custoPorcao / ficha.precoVenda) * 100 : null;

  const semPreco = itens.filter((i) => i.semPreco);
  let status: StatusCmv;
  if (ficha.ehBase) status = "BASE";
  else if (itens.length === 0 || semPreco.length > 0) status = "INCOMPLETA";
  else if (cmv == null) status = "SEM_PRECO";
  else if (cmv > tipo.critico) status = "CRITICO";
  else if (cmv > tipo.meta) status = "ATENCAO";
  else status = "OK";

  const precoSugerido = (status === "ATENCAO" || status === "CRITICO") && tipo.meta > 0
    ? arredondarPreco(custoPorcao / (tipo.meta / 100))
    : null;

  if (itens.length === 0) alertas.push({ nivel: "atencao", texto: "Ficha sem insumos" });
  for (const i of semPreco) alertas.push({ nivel: "atencao", texto: `${i.nome} sem preço lançado — o custo está incompleto` });
  if (ficha.ehBase && !(ficha.rendimento && ficha.rendimento > 0)) alertas.push({ nivel: "atencao", texto: "Informe quanto a base rende para calcular o custo por unidade" });
  if (status === "SEM_PRECO") alertas.push({ nivel: "atencao", texto: "Preço de venda não informado" });
  if (status === "CRITICO" && cmv != null && precoSugerido != null) {
    alertas.push({ nivel: "critico", texto: `CMV crítico: ${pctTxt(cmv)} (limite ${tipo.critico}%). Atualize o preço para ${brl(precoSugerido)} ou revise a ficha` });
  } else if (status === "ATENCAO" && cmv != null && precoSugerido != null) {
    alertas.push({ nivel: "atencao", texto: `CMV acima da meta: ${pctTxt(cmv)} (meta ${tipo.meta}%). Preço sugerido: ${brl(precoSugerido)}` });
  }
  if (!ficha.ehBase && ficha.custoNaRevisao && ficha.custoNaRevisao > 0 && custoPorcao > ficha.custoNaRevisao * (1 + ALTA_CUSTO_AVISO)) {
    const alta = (custoPorcao / ficha.custoNaRevisao - 1) * 100;
    const quando = ficha.precoAtualizadoEm ? ` (${ficha.precoAtualizadoEm.slice(8, 10)}/${ficha.precoAtualizadoEm.slice(5, 7)})` : "";
    alertas.push({ nivel: status === "OK" ? "info" : "atencao", texto: `Custo subiu ${alta.toFixed(0)}% desde a última atualização do preço de venda${quando}` });
  }
  for (const it of ficha.itens) {
    const ins = insumos.get(it.insumoId);
    if (ins?.dataPreco && diasEntre(ins.dataPreco, hoje) > DIAS_PRECO_ANTIGO) {
      alertas.push({ nivel: "info", texto: `Preço de ${ins.nome} sem atualização há ${diasEntre(ins.dataPreco, hoje)} dias` });
    }
  }

  return {
    custoIngredientes, custoTotal, custoPorcao, custoPorUnidade, cmv, status,
    meta: tipo.meta, critico: tipo.critico, precoSugerido, itens, alertas,
  };
}

/**
 * Preenche o custo dos insumos que vêm de bases (sub-receitas), em cascata: uma base pode usar
 * outra. Devolve um mapa novo; insumos de base em ciclo ou sem rendimento ficam sem custo.
 */
export function resolverBases(
  insumos: InsumoCusto[],
  fichasBase: Map<string, FichaBase>,
): Map<string, InsumoCusto> {
  const mapa = new Map(insumos.map((i) => [i.id, { ...i }]));
  const estado = new Map<string, "calculando" | "pronto">();

  const resolver = (insumoId: string): number | null => {
    const ins = mapa.get(insumoId);
    if (!ins) return null;
    if (!ins.fichaBaseId) return ins.custoUnitario;
    if (estado.get(insumoId) === "pronto") return ins.custoUnitario;
    if (estado.get(insumoId) === "calculando") return null; // ciclo
    estado.set(insumoId, "calculando");
    const base = fichasBase.get(ins.fichaBaseId);
    let custo: number | null = null;
    if (base && base.rendimento && base.rendimento > 0) {
      for (const it of base.itens) resolver(it.insumoId);
      const c = calcularFicha(base, mapa, { meta: 0, critico: 0 }, "2000-01-01");
      custo = c.itens.some((i) => i.semPreco) || c.itens.length === 0 ? null : c.custoPorUnidade;
    }
    ins.custoUnitario = custo;
    ins.dataPreco = null;
    estado.set(insumoId, "pronto");
    return custo;
  };

  for (const id of mapa.keys()) resolver(id);
  return mapa;
}
