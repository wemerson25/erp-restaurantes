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
  if (!dt) return "—";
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

type MsgParams = {
  nome: string;
  titulo: string;
  urgencia: string;
  tipo: "tarefa" | "compra" | "servico";
  createdAt: string | null | undefined;
  updatedAt: string | null | undefined;
  isReminder?: boolean;
};

export function buildWhatsappMsg(p: MsgParams): string {
  const emoji = TIPO_EMOJI[p.tipo] ?? "📋";
  const urg   = URGENCIA_LABEL[p.urgencia] ?? p.urgencia;

  const linhas = p.isReminder
    ? [
        `🔔 *Lembrete!* Olá, ${p.nome}! 👋`,
        "",
        "A seguinte tarefa ainda aguarda atualização:",
        "",
        `${emoji} *${p.titulo}*`,
        "",
        `⚠️ Urgência: ${urg}`,
        "",
        "Por favor, acesse o sistema para conferir os detalhes e atualizar o status conforme o andamento:",
        "",
        "• Pendente → Em andamento",
        "• Em andamento → Concluído",
        "",
        "No sistema você também poderá visualizar observações, anexos e demais tarefas pendentes.",
        "",
        `📅 Criado em: ${formatDate(p.createdAt)}`,
        `🔄 Última atualização: ${formatDate(p.updatedAt)}`,
      ]
    : [
        `Olá, ${p.nome}! 👋`,
        "",
        "Você foi atribuído como responsável pela conclusão da seguinte tarefa:",
        "",
        `${emoji} *${p.titulo}*`,
        "",
        `⚠️ Urgência: ${urg}`,
        "",
        "Por favor, acesse o sistema para conferir os detalhes da tarefa e atualizar o status conforme o andamento:",
        "",
        "• Pendente → Em andamento",
        "• Em andamento → Concluído",
        "",
        "No sistema você também poderá visualizar observações, anexos e demais tarefas pendentes.",
        "",
        `📅 Criado em: ${formatDate(p.createdAt)}`,
        `🔄 Última atualização: ${formatDate(p.updatedAt)}`,
      ];

  return linhas.join("\n");
}
