"use client";
import { useEffect, useState, useCallback } from "react";
import { Plus, Loader2, Trash2, Edit2, Phone, User, Check, X, Bell, Clock, Send, ChevronDown, ChevronUp } from "lucide-react";

interface Gestor {
  id: string;
  nome: string;
  telefone: string;
  ativo: boolean;
}

interface EventConfig {
  evento: string;
  ativo: boolean;
  incluiColaborador: boolean;
  gestorIds: string[];
}

interface AnivConfig {
  ativo: boolean;
  horaDisparo: string;
  templateGestores: string;
  templateColaborador: string;
  enviarColaborador: boolean;
  gestorIds: string[];
  ultimoEnvio: string | null;
}

const EVENT_LABELS: Record<string, string> = {
  FOLGA_USADA: "Folga benefício registrada",
  ADMISSAO: "Nova admissão",
  DEMISSAO: "Demissão registrada",
  TRANSFERENCIA: "Transferência de unidade",
  MUDANCA_CONTRATO: "Mudança contratual (cargo, tipo de contrato ou salário)",
  FERIAS_AGENDADA: "Férias agendadas",
  FERIAS_LEMBRETE_AVISO: "Lembrete: avisar colaborador (30 dias antes das férias)",
  FERIAS_LEMBRETE_PAGAMENTO: "Lembrete: pagamento de férias (2 dias antes)",
  PERIODO_EXPERIENCIA: "Período de experiência vencendo (automático: 7 dias antes e véspera)",
  ASO_VENCENDO: "Exame ocupacional (ASO) vencendo — 30 e 7 dias antes + pendências às segundas",
  BANCO_HORAS_VENCENDO: "Banco de horas: saldo vencendo (6 meses) — 30 dias antes",
};

function fmtPhone(t: string) {
  const d = t.replace(/\D/g, "");
  if (d.length === 13) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  return t;
}

export function ConfiguracoesContent() {
  const [gestores, setGestores] = useState<Gestor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<Gestor | null>(null);
  const [form, setForm] = useState({ nome: "", telefone: "" });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");

  const [configs, setConfigs] = useState<EventConfig[]>([]);
  const [configGestores, setConfigGestores] = useState<Gestor[]>([]);
  const [configLoading, setConfigLoading] = useState(true);

  // Aniversário notification config
  const [anivConfig, setAnivConfig] = useState<AnivConfig | null>(null);
  const [anivGestores, setAnivGestores] = useState<Gestor[]>([]);
  const [anivLoading, setAnivLoading] = useState(true);
  const [anivSaving, setAnivSaving] = useState(false);
  const [anivTesting, setAnivTesting] = useState(false);
  const [anivTestResult, setAnivTestResult] = useState<string | null>(null);
  const [anivTemplatesOpen, setAnivTemplatesOpen] = useState(false);
  const [anivDraft, setAnivDraft] = useState({ templateGestores: "", templateColaborador: "", horaDisparo: "09:00" });
  const [anivDirty, setAnivDirty] = useState(false);

  const fetchGestores = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/gestores");
    if (res.ok) setGestores(await res.json());
    setLoading(false);
  }, []);

  const fetchConfigs = useCallback(async () => {
    setConfigLoading(true);
    const res = await fetch("/api/notificacoes/config");
    if (res.ok) {
      const d = await res.json() as { configs: EventConfig[]; gestores: Gestor[] };
      setConfigs(d.configs);
      setConfigGestores(d.gestores);
    }
    setConfigLoading(false);
  }, []);

  const fetchAnivConfig = useCallback(async () => {
    setAnivLoading(true);
    const res = await fetch("/api/configuracoes/notificacao-aniversario");
    if (res.ok) {
      const d = await res.json() as { config: AnivConfig; gestores: Gestor[] };
      setAnivConfig(d.config);
      setAnivGestores(d.gestores);
      setAnivDraft({
        templateGestores: d.config.templateGestores,
        templateColaborador: d.config.templateColaborador,
        horaDisparo: d.config.horaDisparo,
      });
      setAnivDirty(false);
    }
    setAnivLoading(false);
  }, []);

  useEffect(() => { fetchGestores(); }, [fetchGestores]);
  useEffect(() => { fetchConfigs(); }, [fetchConfigs]);
  useEffect(() => { fetchAnivConfig(); }, [fetchAnivConfig]);

  async function patchConfig(patch: { evento: string; ativo?: boolean; incluiColaborador?: boolean; gestorIds?: string[] }) {
    await fetch("/api/notificacoes/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    setConfigs(prev => prev.map(c =>
      c.evento === patch.evento ? { ...c, ...patch } : c
    ));
  }

  async function patchAnivInstant(patch: Partial<AnivConfig>) {
    setAnivConfig(prev => prev ? { ...prev, ...patch } : prev);
    await fetch("/api/configuracoes/notificacao-aniversario", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  function toggleAnivGestor(gId: string) {
    if (!anivConfig) return;
    const allIds = anivGestores.map(g => g.id);
    const effective = anivConfig.gestorIds.length === 0 ? allIds : anivConfig.gestorIds;
    const next = effective.includes(gId) ? effective.filter(id => id !== gId) : [...effective, gId];
    const newIds = next.length === allIds.length ? [] : next;
    patchAnivInstant({ gestorIds: newIds });
  }

  async function saveAnivTemplates() {
    setAnivSaving(true);
    await fetch("/api/configuracoes/notificacao-aniversario", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateGestores: anivDraft.templateGestores,
        templateColaborador: anivDraft.templateColaborador,
        horaDisparo: anivDraft.horaDisparo,
      }),
    });
    setAnivConfig(prev => prev ? { ...prev, ...anivDraft } : prev);
    setAnivDirty(false);
    setAnivSaving(false);
  }

  async function sendAnivTest() {
    setAnivTesting(true);
    setAnivTestResult(null);
    try {
      const res = await fetch("/api/cron/aniversarios?test=true");
      const d = await res.json() as { enviados: number; erros: string[] };
      setAnivTestResult(d.erros?.length ? `Erro: ${d.erros[0]}` : `✓ ${d.enviados} mensagen(s) enviada(s)`);
    } catch {
      setAnivTestResult("Erro de conexão");
    }
    setAnivTesting(false);
  }

  function toggleGestor(evento: string, gId: string, currentIds: string[]) {
    const allIds = configGestores.map(g => g.id);
    const effective = currentIds.length === 0 ? allIds : currentIds;
    const next = effective.includes(gId) ? effective.filter(id => id !== gId) : [...effective, gId];
    const newIds = next.length === allIds.length ? [] : next;
    patchConfig({ evento, gestorIds: newIds });
  }

  function openAdd() {
    setEditTarget(null);
    setForm({ nome: "", telefone: "" });
    setError("");
    setShowForm(true);
  }

  function openEdit(g: Gestor) {
    setEditTarget(g);
    setForm({ nome: g.nome, telefone: g.telefone });
    setError("");
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditTarget(null);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.nome.trim() || !form.telefone.trim()) { setError("Preencha nome e telefone"); return; }
    setSaving(true);
    setError("");
    try {
      const url = editTarget ? `/api/gestores/${editTarget.id}` : "/api/gestores";
      const method = editTarget ? "PUT" : "POST";
      const res = await fetch(url, {
        method, headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const d = await res.json() as { error?: string };
        setError(d.error ?? "Erro ao salvar");
      } else {
        setShowForm(false);
        setEditTarget(null);
        await fetchGestores();
      }
    } catch {
      setError("Erro de conexão");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string, nome: string) {
    if (!confirm(`Remover ${nome}?`)) return;
    setDeleting(id);
    await fetch(`/api/gestores/${id}`, { method: "DELETE" });
    setDeleting(null);
    await fetchGestores();
  }

  async function toggleAtivo(g: Gestor) {
    await fetch(`/api/gestores/${g.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ativo: !g.ativo }),
    });
    await fetchGestores();
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Gestores card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div>
            <h2 className="font-semibold text-gray-900">Gestores & Responsáveis</h2>
            <p className="text-xs text-gray-400 mt-0.5">Números para envio de alertas via WhatsApp</p>
          </div>
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
          >
            <Plus size={14} /> Adicionar
          </button>
        </div>

        {/* Inline form */}
        {showForm && (
          <form onSubmit={handleSubmit} className="px-5 py-4 border-b border-gray-100 bg-gray-50">
            <p className="text-xs font-semibold text-gray-700 mb-3">
              {editTarget ? `Editar — ${editTarget.nome}` : "Novo gestor"}
            </p>
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-[11px] text-gray-500 mb-1 block">Nome</label>
                <input
                  type="text"
                  placeholder="Ex: Quecia"
                  value={form.nome}
                  onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-400"
                />
              </div>
              <div className="flex-1">
                <label className="text-[11px] text-gray-500 mb-1 block">Telefone (somente números)</label>
                <input
                  type="text"
                  placeholder="Ex: 74988585163"
                  value={form.telefone}
                  onChange={e => setForm(f => ({ ...f, telefone: e.target.value.replace(/\D/g, "") }))}
                  className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-400"
                />
              </div>
            </div>
            {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
            <div className="flex gap-2 mt-3">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
              >
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                {editTarget ? "Salvar" : "Adicionar"}
              </button>
              <button
                type="button"
                onClick={cancelForm}
                className="flex items-center gap-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
              >
                <X size={13} /> Cancelar
              </button>
            </div>
          </form>
        )}

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-gray-400 text-sm">
            <Loader2 size={16} className="animate-spin" /> Carregando...
          </div>
        ) : gestores.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2 text-gray-400">
            <User size={32} className="opacity-20" />
            <p className="text-sm font-medium">Nenhum gestor cadastrado</p>
            <p className="text-xs text-gray-300">Adicione gestores para enviar alertas via WhatsApp</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {gestores.map(g => (
              <li key={g.id} className={`flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-gray-50 ${!g.ativo ? "opacity-50" : ""}`}>
                <div className="w-9 h-9 rounded-full bg-red-100 flex items-center justify-center shrink-0">
                  <User size={16} className="text-red-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{g.nome}</p>
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <Phone size={11} /> {fmtPhone(g.telefone)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleAtivo(g)}
                    title={g.ativo ? "Desativar" : "Ativar"}
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full transition-colors ${g.ativo ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
                  >
                    {g.ativo ? "Ativo" : "Inativo"}
                  </button>
                  <button
                    onClick={() => openEdit(g)}
                    className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => handleDelete(g.id, g.nome)}
                    disabled={deleting === g.id}
                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    {deleting === g.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-xs text-gray-400 text-center">
        Os gestores ativos aparecem como opção de destinatário no envio de alertas e escalas via WhatsApp.
      </p>

      {/* Aniversário notification config */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <Bell size={16} className="text-red-600" />
            <div>
              <h2 className="font-semibold text-gray-900">Notificação de Aniversário</h2>
              <p className="text-xs text-gray-400 mt-0.5">Disparo automático diário para gestores e colaboradores</p>
            </div>
          </div>
          {anivConfig && (
            <button
              onClick={() => patchAnivInstant({ ativo: !anivConfig.ativo })}
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors ${anivConfig.ativo ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
            >
              {anivConfig.ativo ? "Ativo" : "Inativo"}
            </button>
          )}
        </div>

        {anivLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-gray-400 text-sm">
            <Loader2 size={15} className="animate-spin" /> Carregando...
          </div>
        ) : anivConfig ? (
          <div className="px-5 py-4 space-y-5">

            {/* Horário */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                <Clock size={12} /> Horário de disparo (BRT)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="time"
                  value={anivDraft.horaDisparo}
                  onChange={e => { setAnivDraft(d => ({ ...d, horaDisparo: e.target.value })); setAnivDirty(true); }}
                  className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-400 w-36"
                />
                <p className="text-xs text-gray-400">O sistema verifica a cada hora e dispara no horário configurado</p>
              </div>
            </div>

            {/* Destinatários */}
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Enviar para</p>
              <div className="flex flex-wrap gap-2">
                {anivGestores.map(g => {
                  const effectiveIds = anivConfig.gestorIds.length === 0 ? anivGestores.map(x => x.id) : anivConfig.gestorIds;
                  const checked = effectiveIds.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      onClick={() => toggleAnivGestor(g.id)}
                      className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${checked ? "bg-red-50 border-red-200 text-red-700" : "bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100"}`}
                    >
                      <User size={11} /> {g.nome} {checked && <Check size={11} />}
                    </button>
                  );
                })}
              </div>
              {anivConfig.gestorIds.length === 0 && (
                <p className="text-[11px] text-gray-400 mt-1.5">Todos os gestores ativos recebem</p>
              )}
            </div>

            {/* Notificar colaborador */}
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-700">Enviar mensagem também ao colaborador aniversariante</p>
              <button
                onClick={() => patchAnivInstant({ enviarColaborador: !anivConfig.enviarColaborador })}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors ${anivConfig.enviarColaborador ? "bg-blue-100 text-blue-700 hover:bg-blue-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
              >
                {anivConfig.enviarColaborador ? "Sim" : "Não"}
              </button>
            </div>

            {/* Templates (collapsible) */}
            <div className="border border-gray-100 rounded-xl overflow-hidden">
              <button
                onClick={() => setAnivTemplatesOpen(o => !o)}
                className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <span>Editar mensagens</span>
                {anivTemplatesOpen ? <ChevronUp size={15} className="text-gray-400" /> : <ChevronDown size={15} className="text-gray-400" />}
              </button>
              {anivTemplatesOpen && (
                <div className="px-4 pb-4 pt-1 space-y-4 border-t border-gray-100">
                  <div>
                    <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">
                      Mensagem para gestores
                    </label>
                    <p className="text-[11px] text-gray-400 mb-2">Variáveis: <code className="bg-gray-100 px-1 rounded">{"{lista}"}</code> (nomes), <code className="bg-gray-100 px-1 rounded">{"{data}"}</code> (data de hoje)</p>
                    <textarea
                      rows={7}
                      value={anivDraft.templateGestores}
                      onChange={e => { setAnivDraft(d => ({ ...d, templateGestores: e.target.value })); setAnivDirty(true); }}
                      className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-400 font-mono resize-none"
                    />
                  </div>
                  {anivConfig.enviarColaborador && (
                    <div>
                      <label className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide block mb-1.5">
                        Mensagem para o colaborador
                      </label>
                      <p className="text-[11px] text-gray-400 mb-2">Variável: <code className="bg-gray-100 px-1 rounded">{"{nome}"}</code></p>
                      <textarea
                        rows={5}
                        value={anivDraft.templateColaborador}
                        onChange={e => { setAnivDraft(d => ({ ...d, templateColaborador: e.target.value })); setAnivDirty(true); }}
                        className="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-400 font-mono resize-none"
                      />
                    </div>
                  )}
                  {anivDirty && (
                    <button
                      onClick={saveAnivTemplates}
                      disabled={anivSaving}
                      className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
                    >
                      {anivSaving ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                      Salvar alterações
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Test button */}
            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={sendAnivTest}
                disabled={anivTesting}
                className="flex items-center gap-1.5 bg-gray-800 hover:bg-gray-900 disabled:bg-gray-300 text-white text-xs font-semibold px-3 py-2 rounded-lg transition-colors"
              >
                {anivTesting ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                Enviar teste agora
              </button>
              {anivTestResult && (
                <p className={`text-xs font-medium ${anivTestResult.startsWith("✓") ? "text-green-600" : "text-red-500"}`}>
                  {anivTestResult}
                </p>
              )}
            </div>

            {anivConfig.ultimoEnvio && (
              <p className="text-[11px] text-gray-400">
                Último envio real: {new Date(anivConfig.ultimoEnvio + "T12:00:00Z").toLocaleDateString("pt-BR")}
              </p>
            )}
          </div>
        ) : null}
      </div>

      {/* Notificações Automáticas */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 px-5 py-4 border-b border-gray-100">
          <Bell size={16} className="text-red-600" />
          <div>
            <h2 className="font-semibold text-gray-900">Notificações Automáticas</h2>
            <p className="text-xs text-gray-400 mt-0.5">Escolha quem recebe cada tipo de alerta via WhatsApp</p>
          </div>
        </div>

        {configLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-gray-400 text-sm">
            <Loader2 size={15} className="animate-spin" /> Carregando...
          </div>
        ) : (
          <ul className="divide-y divide-gray-50">
            {configs.map(cfg => {
              const effectiveIds = cfg.gestorIds.length === 0
                ? configGestores.map(g => g.id)
                : cfg.gestorIds;
              return (
                <li key={cfg.evento} className="px-5 py-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-gray-900">
                      {EVENT_LABELS[cfg.evento] ?? cfg.evento}
                    </p>
                    <button
                      onClick={() => patchConfig({ evento: cfg.evento, ativo: !cfg.ativo })}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors ${cfg.ativo ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
                    >
                      {cfg.ativo ? "Ativo" : "Inativo"}
                    </button>
                  </div>

                  {cfg.ativo && (
                    <>
                      <div>
                        <p className="text-[11px] text-gray-400 mb-2 font-medium uppercase tracking-wide">Enviar para</p>
                        <div className="flex flex-wrap gap-2">
                          {configGestores.map(g => {
                            const checked = effectiveIds.includes(g.id);
                            return (
                              <button
                                key={g.id}
                                onClick={() => toggleGestor(cfg.evento, g.id, cfg.gestorIds)}
                                className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors ${checked ? "bg-red-50 border-red-200 text-red-700" : "bg-gray-50 border-gray-200 text-gray-400 hover:bg-gray-100"}`}
                              >
                                <User size={11} />
                                {g.nome}
                                {checked && <Check size={11} />}
                              </button>
                            );
                          })}
                        </div>
                        {cfg.gestorIds.length === 0 && (
                          <p className="text-[11px] text-gray-400 mt-1.5">Todos os gestores ativos recebem</p>
                        )}
                      </div>

                      {cfg.evento === "FOLGA_USADA" && (
                        <div className="flex items-center justify-between pt-1">
                          <p className="text-xs text-gray-600">Notificar também o colaborador</p>
                          <button
                            onClick={() => patchConfig({ evento: cfg.evento, incluiColaborador: !cfg.incluiColaborador })}
                            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full transition-colors ${cfg.incluiColaborador ? "bg-blue-100 text-blue-700 hover:bg-blue-200" : "bg-gray-100 text-gray-500 hover:bg-gray-200"}`}
                          >
                            {cfg.incluiColaborador ? "Sim" : "Não"}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
