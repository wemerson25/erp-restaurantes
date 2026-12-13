// Atribuição automática das tarefas de limpeza do atendimento (Ykedin Jacobina).
// Funções puras — o banco fica nas rotas. Quem trabalha é decidido pelo gestor; aqui só
// se distribui as tarefas entre a equipe do período, com rodízio por peso.
//
// Regras:
//  - Espaço kids: seg–sex no início do almoço (equipe do almoço, inclusive o caixa);
//    sáb/dom no início do jantar (equipe do jantar).
//  - Fechamento (fim do jantar, todo dia): 2º salão + banheiros clientes, 1º salão, corredor.
//    · 2 pessoas: uma no 2º salão, outra no 1º; corredor dividido (uma varre, outra passa pano).
//    · 3 pessoas: cada tarefa com uma pessoa.
//    · 4+: as tarefas mais pesadas são divididas para caber todo mundo
//      (2º salão | banheiros dos clientes → corredor varrer | pano → 1º salão em dupla → apoio).
//    · 1 pessoa: tudo com ela (e alerta de equipe abaixo do mínimo).
//  - Balanceamento: cada parte vai para quem tem MENOS carga no dia; empate → menor média de
//    peso por turno no histórico + penalidade por ter repetido a mesma tarefa recentemente.

export type Periodo = "ALMOCO" | "JANTAR";

export interface Tarefa { codigo: string; nome: string; peso: number; momento: string }

export interface Parte {
  tarefaCodigo: string;
  parte: string; // "" quando a tarefa é inteira
  descricao: string;
  peso: number;
}

export interface Atribuicao extends Parte {
  data: string; // YYYY-MM-DD
  periodo: Periodo;
  funcionarioId: string;
  manual: boolean;
}

export interface HistoricoItem { data: string; periodo: Periodo; tarefaCodigo: string; funcionarioId: string; peso: number }

/** 0 = domingo … 6 = sábado (data "YYYY-MM-DD" interpretada em UTC) */
export function diaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

export function temAlmoco(data: string): boolean {
  const d = diaSemana(data);
  return d >= 1 && d <= 5;
}

/** Divisões possíveis de cada tarefa, na ordem em que são aplicadas quando sobra gente. */
const DIVISOES: Record<string, [string, string, string, string]> = {
  // codigo: [parteA, descA, parteB, descB]
  SALAO2:   ["SALAO",    "2º salão",                    "BANHEIROS", "Banheiros dos clientes"],
  CORREDOR: ["VARRER",   "Corredor — varrer",           "PANO",      "Corredor — passar pano"],
  SALAO1:   ["LADO_A",   "1º salão (dupla — lado A)",   "LADO_B",    "1º salão (dupla — lado B)"],
};

function inteira(t: Tarefa): Parte {
  return { tarefaCodigo: t.codigo, parte: "", descricao: t.nome, peso: t.peso };
}

function dividir(partes: Parte[], codigo: string, tarefas: Tarefa[]): Parte[] {
  const idx = partes.findIndex((p) => p.tarefaCodigo === codigo && p.parte === "");
  const t = tarefas.find((x) => x.codigo === codigo);
  const div = DIVISOES[codigo];
  if (idx < 0 || !t || !div) return partes;
  const metade = Math.round((t.peso / 2) * 100) / 100;
  const novas = [...partes];
  novas.splice(idx, 1,
    { tarefaCodigo: codigo, parte: div[0], descricao: div[1], peso: metade },
    { tarefaCodigo: codigo, parte: div[2], descricao: div[3], peso: metade },
  );
  return novas;
}

/** Partes do fechamento para uma equipe de `n` pessoas. */
export function partesFechamento(tarefas: Tarefa[], n: number): Parte[] {
  const fech = tarefas.filter((t) => t.momento === "FECHAMENTO").sort((a, b) => b.peso - a.peso);
  let partes = fech.map(inteira);
  if (n <= 0) return [];
  if (n === 2) return dividir(partes, "CORREDOR", tarefas);
  for (const codigo of ["SALAO2", "CORREDOR", "SALAO1"]) {
    if (partes.length >= n) break;
    partes = dividir(partes, codigo, tarefas);
  }
  let k = 1;
  while (partes.length < n) {
    partes.push({ tarefaCodigo: "APOIO", parte: `APOIO_${k}`, descricao: "Apoio no fechamento (lixo, reposição, louça do salão)", peso: 0.5 });
    k++;
  }
  return partes;
}

export function parteKids(tarefas: Tarefa[]): Parte | null {
  const t = tarefas.find((x) => x.codigo === "KIDS");
  return t ? inteira(t) : null;
}

interface PerfilHist { somaPeso: number; dias: number; recentes: Map<string, number>; ultimoDia: Set<string> }

/** Histórico dos últimos `janela` dias antes de `data` (rodízio se adapta a mudanças de equipe). */
function perfis(historico: HistoricoItem[], data: string, janela = 30, diasRecentes = 7): Map<string, PerfilHist> {
  const desde = (dias: number) => { const d = new Date(`${data}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - dias); return d.toISOString().slice(0, 10); };
  const limJanela = desde(janela), limRecente = desde(diasRecentes);
  const diasPorFunc = new Map<string, Set<string>>();
  const m = new Map<string, PerfilHist>();
  for (const h of historico) {
    if (h.data >= data || h.data < limJanela) continue;
    const p = m.get(h.funcionarioId) ?? { somaPeso: 0, dias: 0, recentes: new Map(), ultimoDia: new Set() };
    p.somaPeso += h.peso;
    const ds = diasPorFunc.get(h.funcionarioId) ?? new Set<string>();
    ds.add(h.data);
    diasPorFunc.set(h.funcionarioId, ds);
    if (h.data >= limRecente) p.recentes.set(h.tarefaCodigo, (p.recentes.get(h.tarefaCodigo) ?? 0) + 1);
    m.set(h.funcionarioId, p);
  }
  for (const [id, ds] of diasPorFunc) {
    const p = m.get(id)!;
    p.dias = ds.size;
    // tarefas do último dia em que a pessoa teve tarefa
    const ultimo = [...ds].sort().pop()!;
    for (const h of historico) if (h.funcionarioId === id && h.data === ultimo) p.ultimoDia.add(h.tarefaCodigo);
  }
  return m;
}

/**
 * Distribui `partes` entre `equipe`.
 * `fixas`: atribuições manuais já existentes (mantidas, entram na carga do dia).
 * `cargaHoje`: peso que cada um já tem hoje (ex.: espaço kids no almoço).
 */
export function distribuir(
  partes: Parte[],
  equipe: string[],
  ctx: { data: string; periodo: Periodo; historico: HistoricoItem[]; cargaHoje?: Map<string, number>; fixas?: Atribuicao[] },
): Atribuicao[] {
  if (equipe.length === 0) return [];
  const hist = perfis(ctx.historico, ctx.data);
  const carga = new Map<string, number>(equipe.map((id) => [id, ctx.cargaHoje?.get(id) ?? 0]));
  const qtdPartes = new Map<string, number>(equipe.map((id) => [id, 0]));
  const tarefasDe = new Map<string, Set<string>>(equipe.map((id) => [id, new Set()]));
  const resultado: Atribuicao[] = [];

  const chave = (p: Parte) => `${p.tarefaCodigo}|${p.parte}`;
  const fixasValidas = (ctx.fixas ?? []).filter((f) => equipe.includes(f.funcionarioId) && partes.some((p) => chave(p) === chave(f)));
  for (const f of fixasValidas) {
    resultado.push({ ...f, manual: true });
    carga.set(f.funcionarioId, (carga.get(f.funcionarioId) ?? 0) + f.peso);
    qtdPartes.set(f.funcionarioId, (qtdPartes.get(f.funcionarioId) ?? 0) + 1);
    tarefasDe.get(f.funcionarioId)!.add(f.tarefaCodigo);
  }
  const ocupadas = new Set(fixasValidas.map(chave));

  const pendentes = partes.filter((p) => !ocupadas.has(chave(p))).sort((a, b) => b.peso - a.peso);
  for (const p of pendentes) {
    // Média de peso por dia trabalhado, contando o que a pessoa já tem hoje — junta o equilíbrio do
    // dia com o do histórico numa conta só (quem vem pegando pouco peso recebe a parte pesada).
    const score = (id: string) => {
      const h = hist.get(id);
      const media = ((h?.somaPeso ?? 0) + carga.get(id)!) / ((h?.dias ?? 0) + 1);
      const repetiuRecente = h?.recentes.get(p.tarefaCodigo) ?? 0;
      const repetiuOntem = h?.ultimoDia.has(p.tarefaCodigo) ? 1 : 0;
      // evita a mesma tarefa em dias seguidos e o acúmulo da mesma tarefa na semana
      return media + repetiuOntem * Math.max(p.peso, 1) * 1.5 + repetiuRecente * 0.4;
    };
    const candidatos = [...equipe].sort((a, b) =>
      // 1) não pegar duas metades da mesma tarefa, se der
      Number(tarefasDe.get(a)!.has(p.tarefaCodigo)) - Number(tarefasDe.get(b)!.has(p.tarefaCodigo)) ||
      // 2) todo mundo pega uma parte antes de alguém pegar a segunda
      qtdPartes.get(a)! - qtdPartes.get(b)! ||
      // 3) carga do dia + histórico + rodízio
      score(a) - score(b) ||
      a.localeCompare(b),
    );
    const escolhido = candidatos[0];
    resultado.push({ ...p, data: ctx.data, periodo: ctx.periodo, funcionarioId: escolhido, manual: false });
    carga.set(escolhido, carga.get(escolhido)! + p.peso);
    qtdPartes.set(escolhido, qtdPartes.get(escolhido)! + 1);
    tarefasDe.get(escolhido)!.add(p.tarefaCodigo);
  }
  return resultado;
}

export interface EquipeDia { data: string; almoco: string[]; jantar: string[] }

/**
 * Gera todas as atribuições de um dia: espaço kids (almoço seg–sex / jantar sáb–dom) e o
 * fechamento do jantar. `fixas` = atribuições manuais do dia que devem ser preservadas.
 */
export function gerarDia(tarefas: Tarefa[], equipe: EquipeDia, historico: HistoricoItem[], fixas: Atribuicao[] = []): Atribuicao[] {
  const out: Atribuicao[] = [];
  const kids = parteKids(tarefas);
  const fimDeSemana = !temAlmoco(equipe.data);
  const cargaHoje = new Map<string, number>();
  // ajustes manuais do fechamento já contam como carga do dia (quem já tem tarefa fixa não pega o kids)
  const fixasFechamento = fixas.filter((f) => f.periodo === "JANTAR" && f.tarefaCodigo !== "KIDS" && equipe.jantar.includes(f.funcionarioId));
  const cargaFixas = new Map<string, number>();
  for (const f of fixasFechamento) cargaFixas.set(f.funcionarioId, (cargaFixas.get(f.funcionarioId) ?? 0) + f.peso);

  if (kids) {
    const periodo: Periodo = fimDeSemana ? "JANTAR" : "ALMOCO";
    const time = fimDeSemana ? equipe.jantar : equipe.almoco;
    const r = distribuir([kids], time, {
      data: equipe.data, periodo, historico, cargaHoje: cargaFixas,
      fixas: fixas.filter((f) => f.periodo === periodo && f.tarefaCodigo === "KIDS"),
    });
    out.push(...r);
    for (const a of r) cargaHoje.set(a.funcionarioId, (cargaHoje.get(a.funcionarioId) ?? 0) + a.peso);
  }

  const partes = partesFechamento(tarefas, equipe.jantar.length);
  out.push(...distribuir(partes, equipe.jantar, {
    data: equipe.data, periodo: "JANTAR", historico, cargaHoje,
    fixas: fixas.filter((f) => f.periodo === "JANTAR" && f.tarefaCodigo !== "KIDS"),
  }));
  return out;
}

export interface AlertaEquipe { data: string; periodo: Periodo; mensagem: string }

export function alertasEquipe(dia: { data: string; almoco: string[]; jantar: string[]; caixaAlmoco: string | null }): AlertaEquipe[] {
  const a: AlertaEquipe[] = [];
  if (temAlmoco(dia.data)) {
    if (dia.almoco.length < 2) a.push({ data: dia.data, periodo: "ALMOCO", mensagem: `Almoço com ${dia.almoco.length} pessoa(s) — mínimo 2 (1 caixa + 1 atendimento)` });
    else if (!dia.caixaAlmoco) a.push({ data: dia.data, periodo: "ALMOCO", mensagem: "Almoço sem caixa definido" });
  }
  if (dia.jantar.length < 2) a.push({ data: dia.data, periodo: "JANTAR", mensagem: `Jantar com ${dia.jantar.length} pessoa(s) — mínimo 2` });
  return a;
}
