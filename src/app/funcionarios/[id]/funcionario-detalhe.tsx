"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, User, MapPin, Briefcase, Clock, Umbrella, DollarSign, AlertTriangle, Loader2, GraduationCap, FileText, Trash2, Upload, Plus, X, ArrowLeftRight, Building2, Edit2, CalendarClock, RotateCcw } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { formatDate, formatCurrency, formatCPF } from "@/lib/utils";
import { formatarTempoEmpresa } from "@/lib/tempo-empresa";
import { calcularAvisoPrevio, TIPO_DEMISSAO_OPTIONS } from "@/lib/aviso-previo";
import { DependentesCard } from "./dependentes-card";
import { ExamesCard, BancoHorasCard, EpiCard, HistoricoCard } from "./rh-extras-cards";
import { RUBRICAS_SALARIAIS, getRubrica } from "@/lib/rubricas-salariais";
import { compressImage } from "@/lib/compress-image";

const DOC_TIPOS: Record<string, string> = {
  rg_frente: "RG — Frente",
  rg_verso: "RG — Verso",
  comprovante: "Comprovante de Residência",
  certidao_dependente: "Certidão de Nascimento",
  certidao_dependente_2: "Certidão de Nascimento (2º dependente)",
  certidao_dependente_3: "Certidão de Nascimento (3º dependente)",
  certidao_dependente_4: "Certidão de Nascimento (4º dependente)",
  // documentos copiados da integração antes da padronização dos tipos
  RG_FRENTE: "RG — Frente",
  RG_VERSO: "RG — Verso",
  COMPROVANTE: "Comprovante de Residência",
  CERTIDAO: "Certidão de Nascimento",
  ctps: "CTPS",
  exame_admissional: "Exame Admissional",
  aso: "ASO (Atestado de Saúde)",
  foto: "Foto 3x4",
  contrato: "Contrato de Trabalho",
  outro: "Outro",
};

interface DocItem { id: string; tipo: string; nome: string; mimeType: string; }
interface HoleriteItem { id: string; competencia: string; nome: string; mimeType: string; }
interface ComponenteSalarialItem { id: string; tipo: string; valor: number; natureza: "SALARIAL" | "INDENIZATORIA"; observacoes: string | null; }

function competenciaLabel(comp: string) {
  const [y, m] = comp.split("-");
  const meses = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const mi = Number(m) - 1;
  return meses[mi] ? `${meses[mi]}/${y}` : comp;
}


function calcPeriodoExp(dataAdmissao: string) {
  const adm = new Date(dataAdmissao);
  const hoje = new Date();
  adm.setHours(0, 0, 0, 0);
  hoje.setHours(0, 0, 0, 0);
  const dias = Math.floor((hoje.getTime() - adm.getTime()) / 86400000);
  if (dias < 0 || dias >= 90) return null;
  const periodo = dias < 30 ? 1 : dias < 60 ? 2 : 3;
  const dataFim = new Date(adm.getTime() + periodo * 30 * 86400000);
  const diasRestantes = Math.ceil((dataFim.getTime() - hoje.getTime()) / 86400000);
  const progresso = Math.min(100, Math.round((dias / 90) * 100));
  return { periodo, diasRestantes, dataFim, diasDesde: dias, progresso };
}

type PeriodoExpInfo = NonNullable<ReturnType<typeof calcPeriodoExp>>;

function PeriodoExpCard({ p }: { p: PeriodoExpInfo }) {
  const urgente = p.diasRestantes <= 7;

  const PERIODOS = [
    { n: 1, label: "1° Período", range: "1 – 30 dias" },
    { n: 2, label: "2° Período", range: "31 – 60 dias" },
    { n: 3, label: "3° Período", range: "61 – 90 dias" },
  ];

  function segFill(n: number) {
    const start = (n - 1) * 30;
    const end = n * 30;
    if (p.diasDesde >= end) return 100;
    if (p.diasDesde < start) return 0;
    return Math.round(((p.diasDesde - start) / 30) * 100);
  }

  return (
    <div className={`rounded-2xl border overflow-hidden shadow-sm ${urgente ? "border-red-300" : "border-indigo-200"}`}>

      {/* Faixa gradiente no topo */}
      <div className={`h-1.5 w-full ${urgente ? "bg-gradient-to-r from-red-400 to-red-600" : "bg-gradient-to-r from-indigo-400 to-violet-500"}`} />

      <div className="bg-white p-5 space-y-5">

        {/* Cabeçalho */}
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${urgente ? "bg-red-100" : "bg-indigo-100"}`}>
              <GraduationCap size={20} className={urgente ? "text-red-600" : "text-indigo-600"} />
            </div>
            <div>
              <p className="font-bold text-gray-900 text-sm">Período de Experiência</p>
              <p className="text-xs text-gray-400 mt-0.5">Dia {p.diasDesde + 1} de 90 · {p.progresso}% concluído</p>
            </div>
          </div>

          {urgente ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-red-600 bg-red-100 border border-red-200 px-3 py-1.5 rounded-full">
              <AlertTriangle size={12} />
              Vence em {p.diasRestantes} dia{p.diasRestantes !== 1 ? "s" : ""}!
            </span>
          ) : (
            <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-full">
              {p.periodo}° período ativo
            </span>
          )}
        </div>

        {/* Três cards de período */}
        <div className="grid grid-cols-3 gap-3">
          {PERIODOS.map(({ n, label, range }) => {
            const ativo = n === p.periodo;
            const concluido = n < p.periodo;

            let boxCls = "bg-gray-50 border-gray-200 text-gray-400";
            let circleCls = "bg-gray-200 text-gray-400";
            let labelCls = "text-gray-400";
            let statusText = "Aguardando";
            let statusCls = "text-gray-300";

            if (concluido) {
              boxCls = "bg-emerald-50 border-emerald-200";
              circleCls = "bg-emerald-500 text-white";
              labelCls = "text-emerald-800";
              statusText = "Concluído";
              statusCls = "text-emerald-600";
            } else if (ativo && urgente) {
              boxCls = "bg-red-50 border-red-300 ring-2 ring-red-200";
              circleCls = "bg-red-500 text-white";
              labelCls = "text-red-800";
              statusText = "Em andamento";
              statusCls = "text-red-500";
            } else if (ativo) {
              boxCls = "bg-indigo-50 border-indigo-300 ring-2 ring-indigo-200";
              circleCls = "bg-indigo-500 text-white";
              labelCls = "text-indigo-800";
              statusText = "Em andamento";
              statusCls = "text-indigo-500";
            }

            return (
              <div key={n} className={`rounded-xl p-3 border text-center ${boxCls}`}>
                <div className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center text-sm font-black mb-2 ${circleCls}`}>
                  {concluido ? "✓" : n}
                </div>
                <p className={`text-xs font-bold ${labelCls}`}>{label}</p>
                <p className="text-[10px] text-gray-400 mt-0.5">{range}</p>
                <p className={`text-[10px] font-semibold mt-2 ${statusCls}`}>{statusText}</p>
              </div>
            );
          })}
        </div>

        {/* Barra de progresso segmentada */}
        <div>
          <div className="flex gap-1.5 h-3 mb-2">
            {[1, 2, 3].map((n) => {
              const fill = segFill(n);
              const ativo = n === p.periodo;
              let barColor = "bg-gray-200";
              if (fill === 100) barColor = "bg-emerald-400";
              else if (ativo && urgente) barColor = "bg-red-500";
              else if (ativo) barColor = "bg-indigo-500";

              return (
                <div key={n} className="flex-1 bg-gray-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${fill}%` }} />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] text-gray-400 px-0.5">
            <span>Admissão</span><span>30d</span><span>60d</span><span>90d</span>
          </div>
        </div>

        {/* Rodapé */}
        <div className={`flex items-center justify-between rounded-xl px-4 py-3 ${urgente ? "bg-red-50 border border-red-100" : "bg-indigo-50 border border-indigo-100"}`}>
          <div>
            <p className="text-[10px] uppercase tracking-wider font-semibold text-gray-400 mb-0.5">Vencimento do período</p>
            <p className={`text-sm font-bold ${urgente ? "text-red-700" : "text-indigo-800"}`}>
              {p.dataFim.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
            </p>
          </div>
          <div className="text-right">
            <p className={`text-3xl font-black leading-none ${urgente ? "text-red-600" : "text-indigo-600"}`}>{p.diasRestantes}</p>
            <p className="text-[10px] text-gray-500 mt-0.5">dias restantes</p>
          </div>
        </div>

      </div>
    </div>
  );
}

interface FuncionarioData {
  id: string;
  matricula: string;
  nome: string;
  cpf: string;
  rg?: string;
  dataNascimento: string;
  sexo: string;
  estadoCivil: string;
  email?: string;
  telefone: string;
  endereco: string;
  cidade: string;
  estado: string;
  cep: string;
  dataAdmissao: string;
  dataDemissao?: string;
  tipoDemissao?: string;
  salario: number;
  tipoContrato: string;
  status: string;
  turno: string;
  ctps?: string;
  pisPassep?: string;
  observacoes?: string;
  cargo: { nome: string; departamento: string };
  restaurante: { nome: string; cidade: string };
  restauranteContratacao?: { nome: string; cidade: string } | null;
  registrosPonto: Array<{ id: string; data: string; entrada?: string; saida?: string; horasTrabalhadas?: number; horasExtras?: number; ocorrencia?: string }>;
  ferias: Array<{ id: string; dataInicio: string; dataFim: string; diasCorridos: number; status: string }>;
  folhas: Array<{ id: string; competencia: string; salarioBruto: number; salarioLiquido: number; status: string }>;
  advertencias: Array<{ id: string; tipo: string; motivo: string; data: string }>;
  transferencias: Array<{ id: string; restauranteOrigemId: string; restauranteDestinoId: string; tipo: string; motivo?: string; data: string }>;
}

interface RestauranteOpt { id: string; nome: string }

const statusMap: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "secondary" | "blue" | "default" }> = {
  ATIVO: { label: "Ativo", variant: "success" },
  FERIAS: { label: "Férias", variant: "blue" },
  AFASTADO: { label: "Afastado", variant: "warning" },
  AVISO_PREVIO: { label: "Cumprindo Aviso", variant: "default" },
  DEMITIDO: { label: "Demitido", variant: "destructive" },
};

export function FuncionarioDetalhe({ id }: { id: string }) {
  const [data, setData] = useState<FuncionarioData | null>(null);
  const [loading, setLoading] = useState(true);
  const [docs, setDocs] = useState<DocItem[]>([]);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadTipo, setUploadTipo] = useState("rg_frente");
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [holerites, setHolerites] = useState<HoleriteItem[]>([]);
  const [showUploadHolerite, setShowUploadHolerite] = useState(false);
  const [uploadCompetencia, setUploadCompetencia] = useState(() => new Date().toISOString().slice(0, 7));
  const [uploadingHolerite, setUploadingHolerite] = useState(false);
  const [resetandoSenha, setResetandoSenha] = useState(false);
  const holeriteFileRef = useRef<HTMLInputElement>(null);

  const [restaurantes, setRestaurantes] = useState<RestauranteOpt[]>([]);
  const [showTransferir, setShowTransferir] = useState(false);
  const [transferForm, setTransferForm] = useState({ restauranteTrabalhoId: "", restauranteContratacaoId: "", motivo: "" });
  const [transferindo, setTransferindo] = useState(false);
  const [transferError, setTransferError] = useState("");

  const [componentes, setComponentes] = useState<ComponenteSalarialItem[]>([]);
  const [showAddComponente, setShowAddComponente] = useState(false);
  const [editComponente, setEditComponente] = useState<ComponenteSalarialItem | null>(null);
  const [componenteForm, setComponenteForm] = useState({ tipo: RUBRICAS_SALARIAIS[0].tipo, valor: "", observacoes: "" });
  const [savingComponente, setSavingComponente] = useState(false);
  const [componenteError, setComponenteError] = useState("");
  const [deletingComponenteId, setDeletingComponenteId] = useState<string | null>(null);

  const [simDataDemissao, setSimDataDemissao] = useState(() => new Date().toISOString().slice(0, 10));
  const [simTipoDemissao, setSimTipoDemissao] = useState("SEM_JUSTA_CAUSA");

  useEffect(() => {
    // Pré-preenche o simulador com os valores reais quando o colaborador já foi demitido
    // ou está cumprindo aviso prévio
    if ((data?.status === "DEMITIDO" || data?.status === "AVISO_PREVIO") && data.dataDemissao) {
      setSimDataDemissao(data.dataDemissao.slice(0, 10));
      if (data.tipoDemissao) setSimTipoDemissao(data.tipoDemissao);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.status, data?.dataDemissao, data?.tipoDemissao]);

  function reload() {
    fetch(`/api/funcionarios/${id}`)
      .then((r) => r.json())
      .then(setData)
      .finally(() => setLoading(false));
  }

  const [desfazendoDesligamento, setDesfazendoDesligamento] = useState(false);

  async function handleDesfazerDesligamento() {
    if (!data) return;
    if (!confirm(`Desfazer o desligamento de ${data.nome}? O colaborador volta a ficar ativo e tudo que foi inativado (setores, escalas, benefícios) é restaurado.`)) return;
    setDesfazendoDesligamento(true);
    try {
      await fetch(`/api/funcionarios/${id}/desfazer-desligamento`, { method: "POST" });
      reload();
      loadComponentes();
    } finally {
      setDesfazendoDesligamento(false);
    }
  }

  useEffect(() => {
    reload();
    loadDocs();
    loadHolerites();
    loadComponentes();
    fetch("/api/restaurantes").then((r) => r.json()).then(setRestaurantes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function loadComponentes() {
    fetch(`/api/funcionarios/${id}/componentes-salariais`)
      .then((r) => r.json())
      .then(setComponentes)
      .catch(() => {});
  }

  function openAddComponente() {
    setEditComponente(null);
    setComponenteForm({ tipo: RUBRICAS_SALARIAIS[0].tipo, valor: "", observacoes: "" });
    setComponenteError("");
    setShowAddComponente(true);
  }

  function openEditComponente(c: ComponenteSalarialItem) {
    setEditComponente(c);
    setComponenteForm({ tipo: c.tipo, valor: String(c.valor), observacoes: c.observacoes ?? "" });
    setComponenteError("");
    setShowAddComponente(true);
  }

  async function handleSaveComponente(e: React.FormEvent) {
    e.preventDefault();
    setComponenteError("");
    setSavingComponente(true);
    try {
      const url = editComponente
        ? `/api/funcionarios/${id}/componentes-salariais/${editComponente.id}`
        : `/api/funcionarios/${id}/componentes-salariais`;
      const method = editComponente ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(componenteForm),
      });
      if (!res.ok) {
        const d = await res.json();
        setComponenteError(d.error ?? "Erro ao salvar");
        return;
      }
      setShowAddComponente(false);
      loadComponentes();
    } catch {
      setComponenteError("Erro de conexão");
    } finally {
      setSavingComponente(false);
    }
  }

  async function handleDeleteComponente(componenteId: string) {
    if (!confirm("Remover essa rubrica da composição salarial?")) return;
    setDeletingComponenteId(componenteId);
    try {
      await fetch(`/api/funcionarios/${id}/componentes-salariais/${componenteId}`, { method: "DELETE" });
      loadComponentes();
    } finally {
      setDeletingComponenteId(null);
    }
  }

  function openTransferir() {
    if (!data) return;
    setTransferForm({
      restauranteTrabalhoId: "",
      restauranteContratacaoId: "",
      motivo: "",
    });
    setTransferError("");
    setShowTransferir(true);
  }

  async function handleTransferir() {
    if (!data) return;
    const { restauranteTrabalhoId, restauranteContratacaoId, motivo } = transferForm;
    if (!restauranteTrabalhoId && !restauranteContratacaoId) {
      setTransferError("Selecione ao menos uma unidade de destino.");
      return;
    }
    setTransferindo(true);
    setTransferError("");
    try {
      const res = await fetch(`/api/funcionarios/${id}/transferir`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restauranteTrabalhoId, restauranteContratacaoId, motivo }),
      });
      if (!res.ok) {
        const d = await res.json();
        setTransferError(d.error ?? "Erro ao transferir");
        return;
      }
      setShowTransferir(false);
      reload();
    } catch {
      setTransferError("Erro de conexão");
    } finally {
      setTransferindo(false);
    }
  }

  function nomeUnidade(restauranteId: string) {
    return restaurantes.find((r) => r.id === restauranteId)?.nome ?? restauranteId;
  }

  function loadDocs() {
    fetch(`/api/funcionarios/${id}/docs`)
      .then((r) => r.json())
      .then(setDocs)
      .catch(() => {});
  }

  async function handleUpload(file: File) {
    setUploadingDoc(true);
    try {
      let dados: string;
      if (file.type.startsWith("image/")) {
        dados = await compressImage(file);
      } else {
        dados = await new Promise<string>((res, rej) => {
          const r = new FileReader();
          r.onload = (e) => res(e.target!.result as string);
          r.onerror = rej;
          r.readAsDataURL(file);
        });
      }
      const tipo = uploadTipo;
      const nome = DOC_TIPOS[tipo] ? `${DOC_TIPOS[tipo]}` : file.name;
      await fetch(`/api/funcionarios/${id}/docs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo, nome, dados, mimeType: file.type.startsWith("image/") ? "image/jpeg" : file.type }),
      });
      loadDocs();
      setShowUpload(false);
      if (fileRef.current) fileRef.current.value = "";
    } finally {
      setUploadingDoc(false);
    }
  }

  async function deleteDoc(docId: string) {
    if (!confirm("Excluir este documento?")) return;
    await fetch(`/api/funcionarios/${id}/docs/${docId}`, { method: "DELETE" });
    loadDocs();
  }

  function loadHolerites() {
    fetch(`/api/funcionarios/${id}/holerites`)
      .then((r) => r.json())
      .then(setHolerites)
      .catch(() => {});
  }

  async function handleUploadHolerite(file: File) {
    setUploadingHolerite(true);
    try {
      const dados = await new Promise<string>((res, rej) => {
        const r = new FileReader();
        r.onload = (e) => res(e.target!.result as string);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      await fetch(`/api/funcionarios/${id}/holerites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ competencia: uploadCompetencia, nome: file.name, dados, mimeType: file.type }),
      });
      loadHolerites();
      setShowUploadHolerite(false);
      if (holeriteFileRef.current) holeriteFileRef.current.value = "";
    } finally {
      setUploadingHolerite(false);
    }
  }

  async function deleteHolerite(holeriteId: string) {
    if (!confirm("Excluir este holerite?")) return;
    await fetch(`/api/funcionarios/${id}/holerites/${holeriteId}`, { method: "DELETE" });
    loadHolerites();
  }

  async function resetarSenhaPortal() {
    if (!confirm("Isso vai apagar a senha do portal do colaborador. Ele(a) precisará fazer o primeiro acesso novamente. Confirma?")) return;
    setResetandoSenha(true);
    try {
      await fetch(`/api/funcionarios/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senhaPortal: null }),
      });
      reload();
    } finally {
      setResetandoSenha(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 size={24} className="animate-spin text-orange-500" />
      </div>
    );
  }

  if (!data) return <p className="text-gray-500">Funcionário não encontrado.</p>;

  const st = statusMap[data.status] ?? { label: data.status, variant: "secondary" as const };
  const periodoExp = data.status === "ATIVO" ? calcPeriodoExp(data.dataAdmissao) : null;
  const totalSalarialAdicional = componentes.filter((c) => c.natureza === "SALARIAL").reduce((s, c) => s + c.valor, 0);
  const totalIndenizatorio = componentes.filter((c) => c.natureza === "INDENIZATORIA").reduce((s, c) => s + c.valor, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/funcionarios">
          <Button variant="outline" size="sm"><ArrowLeft size={14} /> Voltar</Button>
        </Link>
      </div>

      {/* Header card */}
      <Card>
        <CardContent className="p-6">
          <div className="flex items-start gap-5">
            <div className="w-16 h-16 bg-orange-100 rounded-2xl flex items-center justify-center flex-shrink-0">
              <User size={28} className="text-orange-600" />
            </div>
            <div className="flex-1">
              <div className="flex items-start justify-between flex-wrap gap-3">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">{data.nome}</h2>
                  <p className="text-gray-500">{data.cargo.nome} · {data.restaurante.nome}</p>
                  <p className="text-sm text-gray-400 mt-0.5">Matrícula: {data.matricula}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={st.variant as never}>{st.label}</Badge>
                  <Badge variant="outline">{data.tipoContrato}</Badge>
                  {data.status !== "DEMITIDO" && (
                    <Button size="sm" variant="outline" onClick={openTransferir}>
                      <ArrowLeftRight size={14} /> Transferir
                    </Button>
                  )}
                  {(data.status === "DEMITIDO" || data.status === "AVISO_PREVIO") && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                      onClick={handleDesfazerDesligamento}
                      disabled={desfazendoDesligamento}
                    >
                      {desfazendoDesligamento ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />}
                      Desfazer Desligamento
                    </Button>
                  )}
                </div>
              </div>

              {data.restauranteContratacao && data.restauranteContratacao.nome !== data.restaurante.nome && (
                <div className="mt-3 flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs text-amber-800 w-fit">
                  <Building2 size={14} className="flex-shrink-0" />
                  <span>Contratado(a) por <strong>{data.restauranteContratacao.nome}</strong>, trabalha em <strong>{data.restaurante.nome}</strong></span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5">
                {[
                  { label: "CPF", value: formatCPF(data.cpf) },
                  { label: "Admissão", value: formatDate(data.dataAdmissao) },
                  { label: "Tempo de empresa", value: formatarTempoEmpresa(data.dataAdmissao) },
                  { label: data.tipoContrato === "HORISTA" ? "Valor da hora" : "Salário", value: data.tipoContrato === "HORISTA" ? `${formatCurrency(data.salario)}/h` : formatCurrency(data.salario) },
                  { label: "Turno", value: { MANHA: "Manhã", TARDE: "Tarde", NOITE: "Noite", MISTO: "Misto" }[data.turno] ?? data.turno },
                ].map(({ label, value }) => (
                  <div key={label}>
                    <p className="text-xs text-gray-400">{label}</p>
                    <p className="font-semibold text-gray-800">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {data.tipoContrato === "HORISTA" && data.salario > 100 && (
        <div className="flex items-start gap-2 bg-yellow-50 border border-yellow-300 rounded-xl px-4 py-3 text-sm text-yellow-800">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>
            Contrato <strong>horista</strong> com {formatCurrency(data.salario)} no campo de valor da hora — parece ser o salário mensal.
            Enquanto não for corrigido, a folha usa {formatCurrency(data.salario / 220)}/h (salário ÷ 220). Edite o cadastro e informe o valor da hora.
          </span>
        </div>
      )}

      {/* Composição Salarial */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><DollarSign size={16} /> Composição Salarial</CardTitle>
            <Button size="sm" variant="outline" onClick={openAddComponente}>
              <Plus size={14} /> Adicionar rubrica
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-gray-50">
            <div>
              <p className="text-sm font-medium text-gray-800">{data.tipoContrato === "HORISTA" ? "Valor da hora (horista)" : "Dias Normais"}</p>
              <p className="text-xs text-gray-400">{data.tipoContrato === "HORISTA" ? "Salário do mês = horas do ponto × valor da hora + DSR (domingos e feriados)" : "Salário base"}</p>
            </div>
            <p className="font-semibold text-gray-900">{formatCurrency(data.salario)}{data.tipoContrato === "HORISTA" ? "/h" : ""}</p>
          </div>

          {componentes.map((c) => {
            const rubrica = getRubrica(c.tipo);
            return (
              <div key={c.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-100">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium text-gray-800">{c.tipo}</p>
                    <Badge variant={c.natureza === "SALARIAL" ? "success" : "secondary"} className="text-[10px]">
                      {c.natureza === "SALARIAL" ? "Salarial" : "Indenizatória"}
                    </Badge>
                  </div>
                  {rubrica && <p className="text-xs text-gray-400">{rubrica.baseLegal} — {rubrica.nota}</p>}
                  {c.observacoes && <p className="text-xs text-gray-500 mt-0.5">{c.observacoes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <p className="font-semibold text-gray-900 mr-1">{formatCurrency(c.valor)}</p>
                  <Button size="icon" variant="ghost" onClick={() => openEditComponente(c)}>
                    <Edit2 size={13} />
                  </Button>
                  <Button
                    size="icon" variant="ghost"
                    className="text-red-500 hover:text-red-600 hover:bg-red-50"
                    disabled={deletingComponenteId === c.id}
                    onClick={() => handleDeleteComponente(c.id)}
                  >
                    {deletingComponenteId === c.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                  </Button>
                </div>
              </div>
            );
          })}

          {componentes.length === 0 && (
            <p className="text-xs text-gray-400 italic px-3 py-2">Nenhuma rubrica adicional cadastrada.</p>
          )}

          <div className="flex items-center justify-between px-3 pt-3 mt-2 border-t border-gray-100 text-sm">
            {data.tipoContrato === "HORISTA" ? (
              <>
                <span className="text-gray-500">Rubricas salariais fixas no mês (+ horas do ponto)</span>
                <span className="font-semibold text-gray-900">{formatCurrency(totalSalarialAdicional)}</span>
              </>
            ) : (
              <>
                <span className="text-gray-500">Total salarial (base p/ INSS, IRRF, FGTS, 13º e férias)</span>
                <span className="font-semibold text-gray-900">{formatCurrency(data.salario + totalSalarialAdicional)}</span>
              </>
            )}
          </div>
          {totalIndenizatorio > 0 && (
            <div className="flex items-center justify-between px-3 text-sm">
              <span className="text-gray-500">Total indenizatório (pago, sem desconto)</span>
              <span className="font-semibold text-gray-900">{formatCurrency(totalIndenizatorio)}</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal — Adicionar/Editar Rubrica Salarial */}
      <Modal
        open={showAddComponente}
        onClose={() => setShowAddComponente(false)}
        title={editComponente ? "Editar Rubrica" : "Adicionar Rubrica Salarial"}
        size="sm"
      >
        <form onSubmit={handleSaveComponente} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tipo *</label>
            <Select
              value={componenteForm.tipo}
              onChange={(e) => setComponenteForm((p) => ({ ...p, tipo: e.target.value }))}
              disabled={!!editComponente}
            >
              {RUBRICAS_SALARIAIS.map((r) => (
                <option key={r.tipo} value={r.tipo}>{r.tipo} ({r.natureza === "SALARIAL" ? "salarial" : "indenizatória"})</option>
              ))}
            </Select>
            {(() => {
              const r = getRubrica(componenteForm.tipo);
              return r ? <p className="text-xs text-gray-400 mt-1">{r.baseLegal} — {r.nota}</p> : null;
            })()}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Valor (R$) *</label>
            <Input
              type="number" step="0.01" min="0.01" required
              value={componenteForm.valor}
              onChange={(e) => setComponenteForm((p) => ({ ...p, valor: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Observações</label>
            <Input
              value={componenteForm.observacoes}
              onChange={(e) => setComponenteForm((p) => ({ ...p, observacoes: e.target.value }))}
              placeholder="Opcional"
            />
          </div>
          {componenteError && <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">{componenteError}</div>}
          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button type="button" variant="outline" onClick={() => setShowAddComponente(false)}>Cancelar</Button>
            <Button type="submit" disabled={savingComponente}>
              {savingComponente && <Loader2 size={14} className="animate-spin" />}
              {editComponente ? "Salvar" : "Adicionar"}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Período de Experiência */}
      {periodoExp && (() => {
        const urgente = periodoExp.diasRestantes <= 7;
        const PERIODOS = [
          { n: 1, label: "1° Período", range: "1–30 dias" },
          { n: 2, label: "2° Período", range: "31–60 dias" },
          { n: 3, label: "3° Período", range: "61–90 dias" },
        ];
        return (
          <div className={`rounded-2xl border overflow-hidden shadow-sm ${urgente ? "border-red-200" : "border-indigo-100"}`}>
            {/* Faixa de cor no topo */}
            <div className={`h-1.5 ${urgente ? "bg-gradient-to-r from-red-400 via-red-500 to-red-600" : "bg-gradient-to-r from-indigo-400 via-indigo-500 to-violet-500"}`} />

            <div className="bg-white p-5 space-y-5">
              {/* Cabeçalho */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${urgente ? "bg-red-100" : "bg-indigo-100"}`}>
                    <GraduationCap size={18} className={urgente ? "text-red-600" : "text-indigo-600"} />
                  </div>
                  <div>
                    <p className="font-bold text-gray-900 text-sm leading-tight">Período de Experiência</p>
                    <p className="text-[11px] text-gray-400">Dia {periodoExp.diasDesde + 1} de 90 · {periodoExp.progresso}% concluído</p>
                  </div>
                </div>
                {urgente ? (
                  <span className="flex items-center gap-1.5 text-xs font-bold text-red-600 bg-red-100 border border-red-200 px-3 py-1.5 rounded-full animate-pulse">
                    <AlertTriangle size={12} />
                    Vence em {periodoExp.diasRestantes} dia{periodoExp.diasRestantes !== 1 ? "s" : ""}!
                  </span>
                ) : (
                  <span className="text-[11px] text-indigo-500 bg-indigo-50 border border-indigo-100 px-2.5 py-1 rounded-full font-medium">
                    {periodoExp.periodo}° período ativo
                  </span>
                )}
              </div>

              {/* Cards dos 3 períodos */}
              <div className="grid grid-cols-3 gap-2.5">
                {PERIODOS.map(({ n, label, range }) => {
                  const ativo = n === periodoExp.periodo;
                  const concluido = n < periodoExp.periodo;
                  return (
                    <div key={n} className={`relative rounded-xl p-3 border text-center transition-all ${
                      concluido
                        ? "bg-emerald-50 border-emerald-200"
                        : ativo
                          ? urgente
                            ? "bg-red-50 border-red-300 ring-2 ring-red-200 ring-offset-1"
                            : "bg-indigo-50 border-indigo-300 ring-2 ring-indigo-200 ring-offset-1"
                          : "bg-gray-50 border-gray-100"
                    }`}>
                      {/* Ícone/número */}
                      <div className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center text-xs font-black mb-2 ${
                        concluido ? "bg-emerald-500 text-white"
                        : ativo ? (urgente ? "bg-red-500 text-white" : "bg-indigo-500 text-white")
                        : "bg-gray-200 text-gray-400"
                      }`}>
                        {concluido ? "✓" : n}
                      </div>

                      <p className={`text-xs font-bold leading-tight ${
                        concluido ? "text-emerald-700"
                        : ativo ? (urgente ? "text-red-700" : "text-indigo-700")
                        : "text-gray-400"
                      }`}>{label}</p>

                      <p className="text-[10px] text-gray-400 mt-0.5">{range}</p>

                      <p className={`text-[10px] font-semibold mt-1.5 ${
                        concluido ? "text-emerald-600"
                        : ativo ? (urgente ? "text-red-500" : "text-indigo-500")
                        : "text-gray-300"
                      }`}>
                        {concluido ? "✔ Concluído" : ativo ? "● Em andamento" : "○ Aguardando"}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Barra de progresso segmentada */}
              <div>
                <div className="flex gap-1.5 h-2.5 rounded-full overflow-hidden mb-1.5">
                  {[1, 2, 3].map((n) => {
                    const segStart = (n - 1) * 30;
                    const segEnd = n * 30;
                    const dias = periodoExp.diasDesde;
                    let fill: number;
                    if (dias >= segEnd) fill = 100;
                    else if (dias < segStart) fill = 0;
                    else fill = Math.round(((dias - segStart) / 30) * 100);
                    const ativo = n === periodoExp.periodo;
                    return (
                      <div key={n} className="flex-1 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            fill === 100 ? "bg-emerald-400"
                            : ativo ? (urgente ? "bg-red-500" : "bg-indigo-500")
                            : "bg-gray-200"
                          }`}
                          style={{ width: `${fill}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[10px] text-gray-400 px-0.5">
                  <span>Admissão</span>
                  <span>30d</span>
                  <span>60d</span>
                  <span>90d</span>
                </div>
              </div>

              {/* Rodapé: data e contagem */}
              <div className={`flex items-center justify-between rounded-xl px-4 py-3 ${urgente ? "bg-red-50 border border-red-100" : "bg-indigo-50 border border-indigo-100"}`}>
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-gray-400 mb-0.5">Vencimento do período</p>
                  <p className={`text-sm font-bold ${urgente ? "text-red-700" : "text-indigo-800"}`}>
                    {periodoExp.dataFim.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`text-3xl font-black leading-none ${urgente ? "text-red-600" : "text-indigo-600"}`}>
                    {periodoExp.diasRestantes}
                  </p>
                  <p className="text-[10px] text-gray-500 mt-0.5">dias restantes</p>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Simulador de Aviso Prévio */}
      {(() => {
        const ap = calcularAvisoPrevio(data.dataAdmissao, simDataDemissao, simTipoDemissao);
        const jaDemitido = data.status === "DEMITIDO" || data.status === "AVISO_PREVIO";
        return (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><CalendarClock size={16} /> Aviso Prévio {jaDemitido ? "" : "— Simulador"}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-gray-500 mb-4">
                {jaDemitido
                  ? "Cálculo com base na demissão registrada. Você pode ajustar os campos abaixo pra simular outro cenário."
                  : "Simule quantos dias de aviso prévio o colaborador teria caso fosse desligado, sem precisar registrar a demissão de verdade."}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Data da demissão (simulação)</label>
                  <input
                    type="date"
                    value={simDataDemissao}
                    onChange={(e) => setSimDataDemissao(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Formato da demissão (simulação)</label>
                  <Select value={simTipoDemissao} onChange={(e) => setSimTipoDemissao(e.target.value)}>
                    {TIPO_DEMISSAO_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className={`rounded-xl px-4 py-3 border ${ap.aplicavel ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200"}`}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className={`text-sm font-bold ${ap.aplicavel ? "text-blue-800" : "text-gray-600"}`}>
                      {ap.aplicavel ? "Direito a aviso prévio" : "Sem direito a aviso prévio"}
                    </p>
                    <p className={`text-xs mt-0.5 ${ap.aplicavel ? "text-blue-600" : "text-gray-500"}`}>{ap.motivo}</p>
                  </div>
                  <p className={`text-3xl font-black leading-none shrink-0 ${ap.aplicavel ? "text-blue-700" : "text-gray-400"}`}>
                    {ap.dias}
                    <span className="text-xs font-medium block text-center mt-0.5">dias</span>
                  </p>
                </div>
                {ap.aplicavel && ap.dataFim && (
                  <p className="text-xs font-semibold text-blue-800 mt-2 pt-2 border-t border-blue-100">
                    Termina em {formatDate(ap.dataFim)} — último dia de trabalho
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })()}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Dados pessoais */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><User size={16} /> Dados Pessoais</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              ["Data de Nascimento", formatDate(data.dataNascimento)],
              ["Sexo", { M: "Masculino", F: "Feminino", O: "Outro" }[data.sexo] ?? data.sexo],
              ["Estado Civil", data.estadoCivil],
              ["E-mail", data.email || "—"],
              ["Telefone", data.telefone],
              ["RG", data.rg || "—"],
              ["CTPS", data.ctps || "—"],
              ["PIS/PASEP", data.pisPassep || "—"],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between py-1 border-b border-gray-50 last:border-0">
                <span className="text-gray-500">{label}</span>
                <span className="font-medium text-gray-800">{value}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Endereço */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><MapPin size={16} /> Endereço</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {[
              ["Logradouro", data.endereco],
              ["Cidade", data.cidade],
              ["Estado", data.estado],
              ["CEP", data.cep],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between py-1 border-b border-gray-50 last:border-0">
                <span className="text-gray-500">{label}</span>
                <span className="font-medium text-gray-800">{value}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Registros de ponto recentes */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Clock size={16} /> Registros de Ponto Recentes</CardTitle></CardHeader>
        <CardContent>
          {data.registrosPonto.length === 0 ? (
            <p className="text-sm text-gray-400">Nenhum registro de ponto.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Data</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Entrada</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Saída</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">H. Trabalhadas</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">H. Extras</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Ocorrência</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.registrosPonto.slice(0, 10).map((r) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="py-2 text-gray-700">{formatDate(r.data)}</td>
                      <td className="py-2 text-gray-600">{r.entrada ? new Date(r.entrada).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                      <td className="py-2 text-gray-600">{r.saida ? new Date(r.saida).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                      <td className="py-2 text-gray-700">{r.horasTrabalhadas ? `${r.horasTrabalhadas}h` : "—"}</td>
                      <td className="py-2">{r.horasExtras ? <span className="text-orange-600 font-medium">{r.horasExtras}h</span> : "—"}</td>
                      <td className="py-2"><Badge variant={r.ocorrencia === "NORMAL" ? "success" : "warning"} className="text-xs">{r.ocorrencia ?? "—"}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Férias */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Umbrella size={16} /> Histórico de Férias</CardTitle></CardHeader>
          <CardContent>
            {data.ferias.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhum registro de férias.</p>
            ) : (
              <div className="space-y-2">
                {data.ferias.map((f) => (
                  <div key={f.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <div>
                      <p className="text-sm font-medium text-gray-800">{formatDate(f.dataInicio)} → {formatDate(f.dataFim)}</p>
                      <p className="text-xs text-gray-400">{f.diasCorridos} dias corridos</p>
                    </div>
                    <Badge variant={f.status === "CONCLUIDA" ? "success" : f.status === "AGENDADA" ? "blue" as never : "secondary"}>{f.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Advertências */}
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-red-600"><AlertTriangle size={16} /> Advertências</CardTitle></CardHeader>
          <CardContent>
            {data.advertencias.length === 0 ? (
              <p className="text-sm text-gray-400">Nenhuma advertência registrada.</p>
            ) : (
              <div className="space-y-2">
                {data.advertencias.map((a) => (
                  <div key={a.id} className="py-2 border-b border-gray-50 last:border-0">
                    <div className="flex items-center justify-between mb-1">
                      <Badge variant="destructive">{a.tipo}</Badge>
                      <span className="text-xs text-gray-400">{formatDate(a.data)}</span>
                    </div>
                    <p className="text-sm text-gray-700">{a.motivo}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Histórico de Transferências */}
      {data.transferencias.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ArrowLeftRight size={16} /> Histórico de Transferências</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.transferencias.map((t) => (
                <div key={t.id} className="py-2 border-b border-gray-50 last:border-0">
                  <div className="flex items-center justify-between mb-1">
                    <Badge variant="outline">{t.tipo === "TRABALHO" ? "Unidade de trabalho" : "Unidade de contratação"}</Badge>
                    <span className="text-xs text-gray-400">{formatDate(t.data)}</span>
                  </div>
                  <p className="text-sm text-gray-700">
                    {nomeUnidade(t.restauranteOrigemId)} → <strong>{nomeUnidade(t.restauranteDestinoId)}</strong>
                  </p>
                  {t.motivo && <p className="text-xs text-gray-400 mt-0.5">{t.motivo}</p>}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Folhas */}
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><DollarSign size={16} /> Folhas de Pagamento</CardTitle></CardHeader>
        <CardContent>
          {data.folhas.length === 0 ? (
            <p className="text-sm text-gray-400">Nenhuma folha gerada.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Competência</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Bruto</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Líquido</th>
                    <th className="py-2 text-left text-xs font-semibold text-gray-500">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.folhas.map((f) => (
                    <tr key={f.id} className="hover:bg-gray-50">
                      <td className="py-2 font-medium text-gray-800">{f.competencia}</td>
                      <td className="py-2 text-gray-600">{formatCurrency(f.salarioBruto)}</td>
                      <td className="py-2 font-semibold text-gray-900">{formatCurrency(f.salarioLiquido)}</td>
                      <td className="py-2"><Badge variant={f.status === "PAGA" ? "success" : f.status === "APROVADA" ? "blue" as never : "secondary"}>{f.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {data.observacoes && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Briefcase size={16} /> Observações</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-gray-700">{data.observacoes}</p></CardContent>
        </Card>
      )}

      {/* Holerites — Portal do Colaborador */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2"><DollarSign size={16} /> Holerites</CardTitle>
              <p className="text-xs text-gray-400 mt-0.5">Disponíveis para o colaborador no Portal</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" disabled={resetandoSenha} onClick={resetarSenhaPortal}>
                {resetandoSenha && <Loader2 size={13} className="animate-spin" />}
                Resetar senha do portal
              </Button>
              <button
                onClick={() => setShowUploadHolerite((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
              >
                {showUploadHolerite ? <X size={13} /> : <Plus size={13} />}
                {showUploadHolerite ? "Cancelar" : "Adicionar"}
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {showUploadHolerite && (
            <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-dashed border-emerald-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-500 block mb-1">Competência</label>
                  <input
                    type="month"
                    value={uploadCompetencia}
                    onChange={(e) => setUploadCompetencia(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 block mb-1">Arquivo (PDF)</label>
                  <input
                    ref={holeriteFileRef}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUploadHolerite(f); }}
                    disabled={uploadingHolerite}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white cursor-pointer file:mr-2 file:border-0 file:bg-emerald-50 file:text-emerald-700 file:px-2 file:py-0.5 file:rounded file:text-xs file:font-semibold"
                  />
                </div>
              </div>
              {uploadingHolerite && (
                <div className="flex items-center gap-2 text-sm text-emerald-600">
                  <Loader2 size={14} className="animate-spin" /> Enviando...
                </div>
              )}
            </div>
          )}

          {holerites.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-gray-300 gap-2">
              <DollarSign size={32} />
              <p className="text-sm">Nenhum holerite anexado</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {holerites.map((h) => (
                <div key={h.id} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                  <DollarSign size={14} className="text-emerald-500 flex-shrink-0" />
                  <span className="text-sm font-medium text-gray-700">{competenciaLabel(h.competencia)}</span>
                  <a
                    href={`/api/funcionarios/${id}/holerites/${h.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-emerald-600 hover:text-emerald-800 font-semibold underline"
                  >
                    Ver
                  </a>
                  <button
                    onClick={() => deleteHolerite(h.id)}
                    className="text-red-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Dependentes / Salário-família */}
      <DependentesCard funcionarioId={id} />

      {/* ASO, banco de horas, EPI/uniformes */}
      <ExamesCard funcionarioId={id} />
      <BancoHorasCard funcionarioId={id} />
      <EpiCard funcionarioId={id} nome={data.nome} cargo={data.cargo.nome} restaurante={data.restaurante.nome} />

      {/* Documentos */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><FileText size={16} /> Documentos</CardTitle>
            <button
              onClick={() => setShowUpload((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 transition-colors"
            >
              {showUpload ? <X size={13} /> : <Plus size={13} />}
              {showUpload ? "Cancelar" : "Adicionar"}
            </button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {showUpload && (
            <div className="bg-gray-50 rounded-xl p-4 space-y-3 border border-dashed border-violet-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-500 block mb-1">Tipo do documento</label>
                  <select
                    value={uploadTipo}
                    onChange={(e) => setUploadTipo(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    {Object.entries(DOC_TIPOS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-500 block mb-1">Arquivo</label>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,.pdf"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleUpload(f); }}
                    disabled={uploadingDoc}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white cursor-pointer file:mr-2 file:border-0 file:bg-violet-50 file:text-violet-700 file:px-2 file:py-0.5 file:rounded file:text-xs file:font-semibold"
                  />
                </div>
              </div>
              {uploadingDoc && (
                <div className="flex items-center gap-2 text-sm text-violet-600">
                  <Loader2 size={14} className="animate-spin" /> Enviando...
                </div>
              )}
            </div>
          )}

          {docs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-gray-300 gap-2">
              <FileText size={32} />
              <p className="text-sm">Nenhum documento anexado</p>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {docs.map((doc) => (
                <div key={doc.id} className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                  <FileText size={14} className="text-violet-500 flex-shrink-0" />
                  <span className="text-sm font-medium text-gray-700">
                    {DOC_TIPOS[doc.tipo] ?? doc.tipo}
                  </span>
                  <a
                    href={`/api/funcionarios/${id}/docs/${doc.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-violet-600 hover:text-violet-800 font-semibold underline"
                  >
                    Ver
                  </a>
                  <button
                    onClick={() => deleteDoc(doc.id)}
                    className="text-red-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Transferir de unidade */}
      <Modal open={showTransferir} onClose={() => setShowTransferir(false)} title="Transferir de Unidade" size="sm">
        <div className="p-6 space-y-4">
          <p className="text-sm text-gray-600">
            Transferindo <span className="font-bold text-gray-900">{data.nome}</span>. Preencha apenas a(s) unidade(s) que devem mudar.
          </p>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Nova unidade de trabalho <span className="text-gray-400 font-normal">(atual: {data.restaurante.nome})</span>
            </label>
            <Select
              value={transferForm.restauranteTrabalhoId}
              onChange={(e) => setTransferForm((p) => ({ ...p, restauranteTrabalhoId: e.target.value }))}
            >
              <option value="">Manter atual</option>
              {restaurantes.filter((r) => r.nome !== data.restaurante.nome).map((r) => (
                <option key={r.id} value={r.id}>{r.nome}</option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Nova unidade de contratação <span className="text-gray-400 font-normal">(atual: {data.restauranteContratacao?.nome ?? data.restaurante.nome})</span>
            </label>
            <Select
              value={transferForm.restauranteContratacaoId}
              onChange={(e) => setTransferForm((p) => ({ ...p, restauranteContratacaoId: e.target.value }))}
            >
              <option value="">Manter atual</option>
              {restaurantes.filter((r) => r.nome !== (data.restauranteContratacao?.nome ?? data.restaurante.nome)).map((r) => (
                <option key={r.id} value={r.id}>{r.nome}</option>
              ))}
            </Select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Motivo</label>
            <input
              value={transferForm.motivo}
              onChange={(e) => setTransferForm((p) => ({ ...p, motivo: e.target.value }))}
              placeholder="Ex.: cedido para cobrir a unidade de Capim Grosso"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>

          {transferError && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">{transferError}</div>
          )}

          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setShowTransferir(false)}>Cancelar</Button>
            <Button disabled={transferindo} onClick={handleTransferir}>
              {transferindo && <Loader2 size={14} className="animate-spin" />}
              Confirmar Transferência
            </Button>
          </div>
        </div>
      </Modal>
      <HistoricoCard funcionarioId={id} />
    </div>
  );
}
