const URGENCIA_LABEL: Record<string, string> = {
  BAIXA: "BAIXA",
  MEDIA: "MÉDIA",
  ALTA: "ALTA",
  URGENTE: "URGENTE",
};

const TIPO_EMOJI: Record<string, string> = {
  tarefa:  "📋",
  compra:  "🛒",
  servico: "🔧",
};

function formatDate(dt: string | null | undefined): string {
  if (!dt) return "";
  try {
    return new Date(dt).toLocaleString("pt-BR", {
      timeZone: "America/Sao_Paulo",
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return String(dt);
  }
}

function formatPrazo(prazo: string | null | undefined): string {
  if (!prazo) return "";
  try {
    const [y, m, d] = prazo.split("-");
    return `${d}/${m}/${y}`;
  } catch {
    return String(prazo);
  }
}

type MsgParams = {
  nome: string;
  titulo: string;
  urgencia: string;
  tipo: "tarefa" | "compra" | "servico";
  createdAt: string | null | undefined;
  updatedAt: string | null | undefined;
  isReminder?: boolean;
  prazo?: string | null;
  login?: string | null;
  senha?: string | null;
  cardUrl?: string;
};

export function buildWhatsappMsg(p: MsgParams): string {
  const emoji = TIPO_EMOJI[p.tipo] ?? "📋";
  const urg   = URGENCIA_LABEL[p.urgencia] ?? p.urgencia;
  const url   = p.cardUrl ?? "https://erp-restaurantes.vercel.app/compras";

  const saudacao = p.isReminder
    ? `🔔 Olá, ${p.nome}. Essa é uma mensagem automática do sistema do *Grupo Ykedin*.`
    : `Olá, ${p.nome}. Essa é uma mensagem automática do sistema do *Grupo Ykedin*.`;

  const intro = p.isReminder
    ? "A seguinte tarefa ainda aguarda atualização:"
    : "Você foi atribuído como responsável pela conclusão da seguinte tarefa:";

  const linhas = [
    saudacao,
    "",
    intro,
    "",
    `${emoji} *${p.titulo}*`,
    "",
    `⚠️ Urgência: ${urg}`,
    ...(p.prazo ? [`📅 Prazo: ${formatPrazo(p.prazo)}`] : []),
    "",
    "Acesse o sistema para conferir os detalhes e atualizar o status:",
    `🔗 ${url}`,
    "",
    ...(p.login && p.senha ? [
      "Suas informações para acessar o sistema:",
      `Login: ${p.login}`,
      `Senha: ${p.senha}`,
      "",
    ] : []),
    "",
    `📅 Criado em: ${formatDate(p.createdAt)}`,
    `🔄 Última atualização: ${formatDate(p.updatedAt)}`,
  ];

  return linhas.join("\n");
}

type ItemContagemMsg = { nome: string; categoria: string; unidade: string; qtdContada: number; naoPrecisa: boolean };

export function buildContagemMsg(
  restaurante: string,
  setor: string,
  semanaRef: string,
  responsavel: string,
  itens: ItemContagemMsg[],
): string {
  const catGroups: Record<string, ItemContagemMsg[]> = {};
  for (const item of itens) {
    if (!catGroups[item.categoria]) catGroups[item.categoria] = [];
    catGroups[item.categoria].push(item);
  }

  const linhas = [
    `📋 *Contagem de Estoque*`,
    `📍 ${restaurante || "Geral"}${setor && setor !== "todos" ? ` · ${setor}` : ""}`,
    `📅 Semana ${semanaRef}`,
    responsavel ? `👤 ${responsavel}` : "",
    "",
  ].filter(Boolean);

  for (const [categoria, items] of Object.entries(catGroups)) {
    linhas.push(`*${categoria}*`);
    // itens marcados "não precisa" vão pro final da lista da categoria
    const ordenados = [...items].sort((a, b) => Number(a.naoPrecisa) - Number(b.naoPrecisa));
    for (const { nome, qtdContada, unidade, naoPrecisa } of ordenados) {
      const prefixo = naoPrecisa ? "· " : "• ";
      linhas.push(`${prefixo}${nome} — ${qtdContada} ${unidade}${naoPrecisa ? " _(não precisa)_" : ""}`);
    }
    linhas.push("");
  }

  linhas.push(`_Total: ${itens.length} ${itens.length === 1 ? "item contado" : "itens contados"}_`);
  return linhas.join("\n");
}

type ItemPedidoMsg = { nome: string; qtdPedido: number; unidadeExibida: string; categoria: string };

export function buildPedidoMsg(restaurante: string, semanaRef: string, itens: ItemPedidoMsg[]): string {
  const catGroups: Record<string, ItemPedidoMsg[]> = {};
  for (const item of itens) {
    if (!catGroups[item.categoria]) catGroups[item.categoria] = [];
    catGroups[item.categoria].push(item);
  }

  const linhas = [
    `🛒 *Lista de Pedido*`,
    `📍 ${restaurante || "Geral"}`,
    `📅 Semana ${semanaRef}`,
    "",
  ];

  for (const [categoria, items] of Object.entries(catGroups)) {
    linhas.push(`*${categoria}*`);
    for (const { nome, qtdPedido, unidadeExibida } of items) {
      linhas.push(`• ${nome} — ${qtdPedido} ${unidadeExibida}`);
    }
    linhas.push("");
  }

  linhas.push(`_Total: ${itens.length} ${itens.length === 1 ? "item" : "itens"}_`);
  return linhas.join("\n");
}
