"use client";
import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import { Plus, Search, Eye, Edit2, UserX, Loader2, Pencil, AlertTriangle, Link2, Copy, CheckCheck, Trash2, FileText, X, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Card } from "@/components/ui/card";
import { FuncionarioForm } from "./funcionario-form";
import { formatDate, formatCurrency, formatCPF } from "@/lib/utils";
import { formatarTempoEmpresa } from "@/lib/tempo-empresa";
import { calcularAvisoPrevio, TIPO_DEMISSAO_OPTIONS } from "@/lib/aviso-previo";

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
  return { periodo, diasRestantes, dataFim };
}

const PERIODO_STYLE = [
  "",
  "bg-blue-50 text-blue-700 border border-blue-200",
  "bg-amber-50 text-amber-700 border border-amber-200",
  "bg-orange-50 text-orange-700 border border-orange-200",
];

interface Funcionario {
  id: string;
  matricula: string;
  nome: string;
  cpf: string;
  telefone: string;
  dataAdmissao: string;
  dataDemissao?: string;
  tipoDemissao?: string;
  salario: number;
  status: string;
  turno: string;
  tipoContrato: string;
  cargo: { nome: string; departamento: string };
  restaurante: { nome: string };
  restauranteContratacao?: { nome: string } | null;
}

const statusVariant: Record<string, "success" | "warning" | "destructive" | "secondary" | "default" | "outline" | "blue"> = {
  ATIVO: "success",
  FERIAS: "blue",
  AFASTADO: "warning",
  AVISO_PREVIO: "default",
  DEMITIDO: "destructive",
};

const statusLabel: Record<string, string> = {
  ATIVO: "Ativo", FERIAS: "Férias", AFASTADO: "Afastado", AVISO_PREVIO: "Cumprindo Aviso", DEMITIDO: "Demitido",
};

const turnoLabel: Record<string, string> = {
  MANHA: "Manhã", TARDE: "Tarde", NOITE: "Noite", MISTO: "Misto",
};

const tipoLabel: Record<string, string> = {
  SEM_JUSTA_CAUSA: "Sem Justa Causa",
  JUSTA_CAUSA:     "Justa Causa",
  ACORDO:          "Acordo",
  PEDIU_DEMISSAO:  "Pediu Demissão",
};

interface IntegracaoRow {
  id: string; dataNascimento: string; celular: string; email: string;
  pis: string; temDependente: number; status: string; createdAt: string; docCount: number;
}
interface IntegracaoDetail extends IntegracaoRow {
  cpfDependente: string | null;
  dependentes?: string | null; // JSON [{nome,cpf,dataNascimento,invalido}]
  docs: { id: string; tipo: string; nome: string; mimeType: string }[];
}
const DOC_LABEL: Record<string, string> = {
  RG_FRENTE: "RG — Frente", RG_VERSO: "RG — Verso",
  COMPROVANTE: "Comprovante de Residência", CERTIDAO: "Certidão de Nascimento",
};

const tipoVariant: Record<string, string> = {
  SEM_JUSTA_CAUSA: "warning",
  JUSTA_CAUSA:     "destructive",
  ACORDO:          "secondary",
  PEDIU_DEMISSAO:  "default",
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function FuncionariosContent() {
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"ativos" | "inativos">("ativos");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterRestaurante, setFilterRestaurante] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Funcionario | null>(null);

  // Integrações
  const [showInteg, setShowInteg] = useState(false);
  const [integracoes, setIntegracoes] = useState<IntegracaoRow[]>([]);
  const [loadingInteg, setLoadingInteg] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expandedInteg, setExpandedInteg] = useState<string | null>(null);
  const [integDetail, setIntegDetail] = useState<IntegracaoDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Ativação de colaborador a partir de integração
  const [activateSource, setActivateSource] = useState<IntegracaoDetail | null>(null);
  const [activateCargos, setActivateCargos] = useState<{id:string;nome:string;departamento:string;salarioBase:number}[]>([]);
  const [activateRestaurantes, setActivateRestaurantes] = useState<{id:string;nome:string}[]>([]);
  const [activateForm, setActivateForm] = useState({
    nome: "", cpf: "", dataAdmissao: "", restauranteId: "",
    tipoContrato: "CLT", cargoId: "", salario: "", turno: "MANHA",
  });
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState("");
  const af = (k: string, v: string) => setActivateForm((p) => ({ ...p, [k]: v }));

  async function openActivate(detail: IntegracaoDetail) {
    setActivateSource(detail);
    setActivateError("");
    setActivateForm({ nome: "", cpf: "", dataAdmissao: todayISO(), restauranteId: "", tipoContrato: "CLT", cargoId: "", salario: "", turno: "MANHA" });
    const [cargos, restaurantes] = await Promise.all([
      fetch("/api/cargos").then(r => r.json()),
      fetch("/api/restaurantes").then(r => r.json()),
    ]);
    setActivateCargos(cargos);
    setActivateRestaurantes(restaurantes);
  }

  async function handleActivate() {
    if (!activateSource) return;
    if (!activateForm.nome.trim()) { setActivateError("Informe o nome completo."); return; }
    if (!activateForm.cpf.replace(/\D/g,"") || activateForm.cpf.replace(/\D/g,"").length < 11) { setActivateError("Informe um CPF válido."); return; }
    if (!activateForm.restauranteId) { setActivateError("Selecione a loja."); return; }
    if (!activateForm.cargoId) { setActivateError("Selecione o cargo."); return; }
    if (!activateForm.salario || isNaN(Number(activateForm.salario))) { setActivateError("Informe o salário."); return; }

    setActivating(true);
    setActivateError("");
    try {
      const res = await fetch("/api/funcionarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: activateForm.nome.trim(),
          cpf: activateForm.cpf.replace(/\D/g,""),
          dataNascimento: activateSource.dataNascimento,
          telefone: activateSource.celular,
          email: activateSource.email,
          pisPassep: activateSource.pis,
          dataAdmissao: activateForm.dataAdmissao || todayISO(),
          salario: activateForm.salario,
          tipoContrato: activateForm.tipoContrato,
          turno: activateForm.turno,
          status: "ATIVO",
          restauranteId: activateForm.restauranteId,
          cargoId: activateForm.cargoId,
          sexo: "M", estadoCivil: "SOLTEIRO",
          endereco: "", cidade: "", estado: "", cep: "",
        }),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error ?? "Erro ao criar colaborador."); }
      const created = await res.json();
      // Copia documentos da integração para o funcionário
      if (activateSource.docs.length > 0) {
        await fetch(`/api/funcionarios/${created.id}/docs/from-integracao`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ integracaoId: activateSource.id }),
        });
      }
      // Marca integração como concluída
      await fetch(`/api/integracao/${activateSource.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "CONCLUIDO" }),
      });
      setActivateSource(null);
      loadIntegracoes();
      fetchFuncionarios();
    } catch (e) {
      setActivateError(e instanceof Error ? e.message : "Erro ao ativar colaborador.");
    } finally {
      setActivating(false);
    }
  }

  async function loadIntegracoes() {
    setLoadingInteg(true);
    const r = await fetch("/api/integracao");
    setIntegracoes(await r.json());
    setLoadingInteg(false);
  }

  async function openInteg() {
    setShowInteg(true);
    loadIntegracoes();
  }

  async function loadDetail(id: string) {
    if (expandedInteg === id) { setExpandedInteg(null); setIntegDetail(null); return; }
    setExpandedInteg(id);
    setLoadingDetail(true);
    const r = await fetch(`/api/integracao/${id}`);
    setIntegDetail(await r.json());
    setLoadingDetail(false);
  }

  async function deleteInteg(id: string) {
    if (!confirm("Excluir este cadastro de integração?")) return;
    await fetch(`/api/integracao/${id}`, { method: "DELETE" });
    setExpandedInteg(null); setIntegDetail(null);
    loadIntegracoes();
  }

  async function markDone(id: string) {
    await fetch(`/api/integracao/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CONCLUIDO" }),
    });
    loadIntegracoes();
  }

  function copyLink() {
    const url = `${window.location.origin}/integracao`;
    navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  // Demissão modal
  const [demitirTarget, setDemitirTarget] = useState<Funcionario | null>(null);
  const [demitirMode, setDemitirMode] = useState<"demitir" | "editar">("demitir");
  const [demitirForm, setDemitirForm] = useState({ dataDemissao: todayISO(), tipoDemissao: "SEM_JUSTA_CAUSA" });
  const [demitirSaving, setDemitirSaving] = useState(false);

  const fetchFuncionarios = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    const res = await fetch(`/api/funcionarios?${params}`);
    setFuncionarios(await res.json());
    setLoading(false);
  }, [search]);

  useEffect(() => { fetchFuncionarios(); }, [fetchFuncionarios]);

  const restaurantesList = useMemo(() => {
    const names = new Set(funcionarios.map((f) => f.restaurante.nome));
    return Array.from(names).sort();
  }, [funcionarios]);

  const displayedFuncionarios = useMemo(() => {
    return funcionarios.filter((f) => {
      if (tab === "inativos") {
        if (f.status !== "DEMITIDO") return false;
      } else {
        if (f.status === "DEMITIDO") return false;
        if (filterStatus && f.status !== filterStatus) return false;
      }
      if (filterRestaurante && f.restaurante.nome !== filterRestaurante) return false;
      return true;
    });
  }, [funcionarios, tab, filterStatus, filterRestaurante]);

  function openDemitir(f: Funcionario) {
    setDemitirTarget(f);
    setDemitirMode("demitir");
    setDemitirForm({ dataDemissao: todayISO(), tipoDemissao: "SEM_JUSTA_CAUSA" });
  }

  function openEditarDemissao(f: Funcionario) {
    setDemitirTarget(f);
    setDemitirMode("editar");
    setDemitirForm({
      dataDemissao: f.dataDemissao ? f.dataDemissao.slice(0, 10) : todayISO(),
      tipoDemissao: f.tipoDemissao ?? "SEM_JUSTA_CAUSA",
    });
  }

  async function handleConfirmDemissao() {
    if (!demitirTarget) return;
    setDemitirSaving(true);
    const ap = calcularAvisoPrevio(demitirTarget.dataAdmissao, demitirForm.dataDemissao, demitirForm.tipoDemissao);
    const statusDemissao = ap.aplicavel && ap.dias > 0 ? "AVISO_PREVIO" : "DEMITIDO";
    const payload =
      demitirMode === "demitir"
        ? { status: statusDemissao, dataDemissao: demitirForm.dataDemissao, tipoDemissao: demitirForm.tipoDemissao }
        : { dataDemissao: demitirForm.dataDemissao, tipoDemissao: demitirForm.tipoDemissao };
    await fetch(`/api/funcionarios/${demitirTarget.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setDemitirTarget(null);
    setDemitirSaving(false);
    fetchFuncionarios();
  }

  async function handleDesfazerDesligamento(f: Funcionario) {
    if (!confirm(`Desfazer o desligamento de ${f.nome}? O colaborador volta a ficar ativo e tudo que foi inativado (setores, escalas, benefícios) é restaurado.`)) return;
    await fetch(`/api/funcionarios/${f.id}/desfazer-desligamento`, { method: "POST" });
    fetchFuncionarios();
  }

  return (
    <div className="space-y-4">
      {/* Tabs + New button */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
          {(["ativos", "inativos"] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setFilterStatus(""); }}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                tab === t ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {t === "ativos" ? "Ativos" : "Inativos"}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button
            onClick={openInteg}
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-violet-200 bg-violet-50 text-violet-700 text-sm font-semibold hover:bg-violet-100 transition-colors"
          >
            <Link2 size={15} /> Integrações
          </button>
          <Button onClick={() => { setEditTarget(null); setModalOpen(true); }}>
            <Plus size={16} /> Novo Funcionário
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 max-w-sm">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Buscar por nome..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        {tab === "ativos" && (
          <Select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="w-40">
            <option value="">Todos os status</option>
            <option value="ATIVO">Ativo</option>
            <option value="FERIAS">Férias</option>
            <option value="AFASTADO">Afastado</option>
            <option value="AVISO_PREVIO">Cumprindo Aviso</option>
          </Select>
        )}
        <Select value={filterRestaurante} onChange={(e) => setFilterRestaurante(e.target.value)} className="w-48">
          <option value="">Todos os restaurantes</option>
          {restaurantesList.map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
      </div>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 size={24} className="animate-spin text-orange-500" />
          </div>
        ) : displayedFuncionarios.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <p className="font-medium">Nenhum funcionário encontrado</p>
            {tab === "ativos" && (
              <p className="text-sm">Cadastre o primeiro funcionário clicando em &quot;Novo Funcionário&quot;</p>
            )}
          </div>
        ) : (
          <>
            {/* Mobile: cards */}
            <div className="sm:hidden divide-y divide-gray-100">
              {displayedFuncionarios.map((f) => (
                <div key={f.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-semibold text-gray-900 text-sm">{f.nome}</p>
                      <Badge variant={statusVariant[f.status] ?? "secondary"}>
                        {statusLabel[f.status] ?? f.status}
                      </Badge>
                      {f.status !== "DEMITIDO" && (() => {
                        const p = calcPeriodoExp(f.dataAdmissao);
                        if (!p) return null;
                        const urgente = p.diasRestantes <= 7;
                        return (
                          <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${urgente ? "bg-red-50 text-red-700 border border-red-200" : PERIODO_STYLE[p.periodo]}`}>
                            {urgente && <AlertTriangle size={10} />}
                            {p.periodo}° Per.
                            {urgente && ` ${p.diasRestantes}d`}
                          </span>
                        );
                      })()}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">{f.matricula} · {f.cargo.nome}</p>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {f.restaurante.nome} · {turnoLabel[f.turno] ?? f.turno}
                      {f.restauranteContratacao && f.restauranteContratacao.nome !== f.restaurante.nome && (
                        <span className="text-amber-600"> · cedido(a) por {f.restauranteContratacao.nome}</span>
                      )}
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatarTempoEmpresa(f.dataAdmissao)} de empresa</p>
                    <p className="text-xs font-medium text-gray-700 mt-1">{formatCurrency(f.salario)}{f.tipoContrato === "HORISTA" ? "/h" : ""}</p>
                    {(f.status === "DEMITIDO" || f.status === "AVISO_PREVIO") && (
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {f.dataDemissao && (
                          <p className="text-xs text-red-500">
                            {f.status === "AVISO_PREVIO" ? "Aviso desde" : "Demitido em"} {formatDate(f.dataDemissao)}
                          </p>
                        )}
                        {f.tipoDemissao && (
                          <Badge variant={tipoVariant[f.tipoDemissao] as never ?? "secondary"}>
                            {tipoLabel[f.tipoDemissao] ?? f.tipoDemissao}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Link href={`/funcionarios/${f.id}`}>
                      <Button size="icon" variant="ghost"><Eye size={15} /></Button>
                    </Link>
                    <Button size="icon" variant="ghost" onClick={() => { setEditTarget(f); setModalOpen(true); }}>
                      <Edit2 size={15} />
                    </Button>
                    {f.status === "DEMITIDO" || f.status === "AVISO_PREVIO" ? (
                      <>
                        <Button size="icon" variant="ghost" title="Editar demissão" className="text-orange-500 hover:text-orange-700 hover:bg-orange-50" onClick={() => openEditarDemissao(f)}>
                          <Pencil size={15} />
                        </Button>
                        <Button size="icon" variant="ghost" title="Desfazer desligamento" className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => handleDesfazerDesligamento(f)}>
                          <RotateCcw size={15} />
                        </Button>
                      </>
                    ) : (
                      <Button size="icon" variant="ghost" title="Demitir" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => openDemitir(f)}>
                        <UserX size={15} />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop: table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Matricula / Nome</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Cargo</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Restaurante</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Turno</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Admissão</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Salário</th>
                    {tab === "inativos" ? (
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Demissão</th>
                    ) : (
                      <th className="px-4 py-3 text-left font-semibold text-gray-600">Status</th>
                    )}
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {displayedFuncionarios.map((f) => (
                    <tr key={f.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-semibold text-gray-900">{f.nome}</p>
                          <p className="text-xs text-gray-400">{f.matricula} · {formatCPF(f.cpf)}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-gray-700">{f.cargo.nome}</p>
                          <p className="text-xs text-gray-400">{f.cargo.departamento}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-700">
                        {f.restaurante.nome}
                        {f.restauranteContratacao && f.restauranteContratacao.nome !== f.restaurante.nome && (
                          <p className="text-xs text-amber-600">cedido(a) por {f.restauranteContratacao.nome}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">{turnoLabel[f.turno] ?? f.turno}</td>
                      <td className="px-4 py-3 text-gray-600">
                        {formatDate(f.dataAdmissao)}
                        <p className="text-xs text-gray-400">{formatarTempoEmpresa(f.dataAdmissao)}</p>
                      </td>
                      <td className="px-4 py-3 font-medium text-gray-900">{formatCurrency(f.salario)}{f.tipoContrato === "HORISTA" ? "/h" : ""}</td>
                      {tab === "inativos" ? (
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {f.dataDemissao && (
                              <p className="text-sm text-red-600 font-medium">{formatDate(f.dataDemissao)}</p>
                            )}
                            {f.tipoDemissao ? (
                              <Badge variant={tipoVariant[f.tipoDemissao] as never ?? "secondary"}>
                                {tipoLabel[f.tipoDemissao] ?? f.tipoDemissao}
                              </Badge>
                            ) : (
                              <span className="text-xs text-gray-400">—</span>
                            )}
                          </div>
                        </td>
                      ) : (
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <Badge variant={statusVariant[f.status] ?? "secondary"}>
                              {statusLabel[f.status] ?? f.status}
                            </Badge>
                            {(() => {
                              const p = calcPeriodoExp(f.dataAdmissao);
                              if (!p) return null;
                              const urgente = p.diasRestantes <= 7;
                              return (
                                <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium w-fit ${urgente ? "bg-red-50 text-red-700 border border-red-200" : PERIODO_STYLE[p.periodo]}`}>
                                  {urgente && <AlertTriangle size={10} />}
                                  {p.periodo}° Período
                                  {urgente && ` — ${p.diasRestantes}d`}
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link href={`/funcionarios/${f.id}`}>
                            <Button size="icon" variant="ghost" title="Ver detalhes"><Eye size={15} /></Button>
                          </Link>
                          <Button size="icon" variant="ghost" title="Editar" onClick={() => { setEditTarget(f); setModalOpen(true); }}>
                            <Edit2 size={15} />
                          </Button>
                          {f.status === "DEMITIDO" || f.status === "AVISO_PREVIO" ? (
                            <>
                              <Button size="icon" variant="ghost" title="Editar demissão" className="text-orange-500 hover:text-orange-700 hover:bg-orange-50" onClick={() => openEditarDemissao(f)}>
                                <Pencil size={15} />
                              </Button>
                              <Button size="icon" variant="ghost" title="Desfazer desligamento" className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50" onClick={() => handleDesfazerDesligamento(f)}>
                                <RotateCcw size={15} />
                              </Button>
                            </>
                          ) : (
                            <Button size="icon" variant="ghost" title="Demitir" className="text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => openDemitir(f)}>
                              <UserX size={15} />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {!loading && displayedFuncionarios.length > 0 && (
          <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-500">
            {displayedFuncionarios.length} registro(s) encontrado(s)
          </div>
        )}
      </Card>

      {/* Funcionário create/edit modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editTarget ? "Editar Funcionário" : "Novo Funcionário"}
        size="xl"
      >
        <FuncionarioForm
          funcionario={editTarget}
          onSuccess={() => { setModalOpen(false); fetchFuncionarios(); }}
          onCancel={() => setModalOpen(false)}
        />
      </Modal>

      {/* Demissão modal */}
      <Modal
        open={!!demitirTarget}
        onClose={() => setDemitirTarget(null)}
        title={demitirMode === "demitir" ? "Registrar Demissão" : "Editar Demissão"}
        size="sm"
      >
        <div className="p-6 space-y-4">
          {demitirMode === "demitir" && (
            <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3">
              <p className="text-sm text-red-700 font-medium">
                Demitir: <span className="font-bold">{demitirTarget?.nome}</span>
              </p>
              <p className="text-xs text-red-500 mt-0.5">Esta ação moverá o colaborador para inativos.</p>
            </div>
          )}
          {demitirMode === "editar" && (
            <p className="text-sm text-gray-600">
              Editando demissão de <span className="font-bold text-gray-900">{demitirTarget?.nome}</span>
            </p>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Data da Demissão *</label>
            <input
              type="date"
              value={demitirForm.dataDemissao}
              onChange={(e) => setDemitirForm(p => ({ ...p, dataDemissao: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Formato da Demissão *</label>
            <Select
              value={demitirForm.tipoDemissao}
              onChange={(e) => setDemitirForm(p => ({ ...p, tipoDemissao: e.target.value }))}
            >
              {TIPO_DEMISSAO_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </Select>
          </div>

          {demitirTarget && demitirForm.dataDemissao && (() => {
            const ap = calcularAvisoPrevio(demitirTarget.dataAdmissao, demitirForm.dataDemissao, demitirForm.tipoDemissao);
            return (
              <div className={`rounded-lg px-4 py-3 border ${ap.aplicavel ? "bg-blue-50 border-blue-200" : "bg-gray-50 border-gray-200"}`}>
                <p className={`text-sm font-bold ${ap.aplicavel ? "text-blue-800" : "text-gray-600"}`}>
                  Aviso prévio: {ap.aplicavel ? `${ap.dias} dias` : "não aplicável"}
                </p>
                <p className={`text-xs mt-0.5 ${ap.aplicavel ? "text-blue-600" : "text-gray-500"}`}>{ap.motivo}</p>
                {ap.aplicavel && ap.dataFim && (
                  <p className="text-xs font-semibold text-blue-800 mt-1.5 pt-1.5 border-t border-blue-100">
                    Termina em {formatDate(ap.dataFim)} — último dia de trabalho
                  </p>
                )}
              </div>
            );
          })()}

          <div className="flex justify-end gap-3 pt-2 border-t">
            <Button variant="outline" onClick={() => setDemitirTarget(null)}>Cancelar</Button>
            <Button
              disabled={demitirSaving || !demitirForm.dataDemissao}
              onClick={handleConfirmDemissao}
              className={demitirMode === "demitir" ? "bg-red-600 hover:bg-red-700" : ""}
            >
              {demitirSaving && <Loader2 size={14} className="animate-spin" />}
              {demitirMode === "demitir" ? "Confirmar Demissão" : "Salvar"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Modal de Ativação de Colaborador ── */}
      {activateSource && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="font-bold text-gray-900">Ativar como Colaborador</h3>
                <p className="text-xs text-gray-400 mt-0.5">Preencha os dados para criar o registro no sistema</p>
              </div>
              <button onClick={() => setActivateSource(null)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {/* Dados pré-preenchidos (somente leitura) */}
              <div className="bg-gray-50 rounded-xl border border-gray-100 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Dados da integração (pré-preenchidos)</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                  <div><span className="text-gray-400">Dt. Nascimento:</span> <span className="font-medium">{new Date(activateSource.dataNascimento + "T12:00:00").toLocaleDateString("pt-BR")}</span></div>
                  <div><span className="text-gray-400">Celular:</span> <span className="font-medium">{activateSource.celular}</span></div>
                  <div><span className="text-gray-400">E-mail:</span> <span className="font-medium">{activateSource.email}</span></div>
                  <div><span className="text-gray-400">PIS:</span> <span className="font-medium font-mono">{activateSource.pis}</span></div>
                </div>
              </div>

              {/* Nome e CPF */}
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Nome completo <span className="text-red-500">*</span></label>
                  <input
                    value={activateForm.nome} onChange={(e) => af("nome", e.target.value)}
                    placeholder="Nome completo do colaborador"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">CPF <span className="text-red-500">*</span></label>
                  <input
                    value={activateForm.cpf} onChange={(e) => af("cpf", e.target.value)}
                    placeholder="000.000.000-00" inputMode="numeric" maxLength={14}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>

              {/* Loja e Tipo de contrato */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Loja / Restaurante <span className="text-red-500">*</span></label>
                  <select
                    value={activateForm.restauranteId} onChange={(e) => af("restauranteId", e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                  >
                    <option value="">Selecionar...</option>
                    {activateRestaurantes.map(r => <option key={r.id} value={r.id}>{r.nome}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Tipo de contrato <span className="text-red-500">*</span></label>
                  <select
                    value={activateForm.tipoContrato} onChange={(e) => af("tipoContrato", e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                  >
                    <option value="CLT">CLT</option>
                    <option value="PJ">PJ</option>
                    <option value="TEMPORARIO">Temporário</option>
                    <option value="ESTAGIO">Estágio</option>
                    <option value="HORISTA">Horista</option>
                  </select>
                </div>
              </div>

              {/* Cargo e Salário */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Cargo <span className="text-red-500">*</span></label>
                  <select
                    value={activateForm.cargoId} onChange={(e) => {
                      const cargo = activateCargos.find(c => c.id === e.target.value);
                      af("cargoId", e.target.value);
                      if (cargo && !activateForm.salario) af("salario", String(cargo.salarioBase));
                    }}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                  >
                    <option value="">Selecionar...</option>
                    {activateCargos.map(c => <option key={c.id} value={c.id}>{c.nome} — {c.departamento}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">{activateForm.tipoContrato === "HORISTA" ? "Valor da hora (R$)" : "Salário (R$)"} <span className="text-red-500">*</span></label>
                  <input
                    value={activateForm.salario} onChange={(e) => af("salario", e.target.value)}
                    placeholder="0,00" inputMode="decimal"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>

              {/* Turno e Data de admissão */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Turno</label>
                  <select
                    value={activateForm.turno} onChange={(e) => af("turno", e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 bg-white"
                  >
                    <option value="MANHA">Manhã</option>
                    <option value="TARDE">Tarde</option>
                    <option value="NOITE">Noite</option>
                    <option value="MISTO">Misto</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-gray-600 block mb-1">Data de admissão <span className="text-gray-400 font-normal">(opcional)</span></label>
                  <input
                    type="date" value={activateForm.dataAdmissao} onChange={(e) => af("dataAdmissao", e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500"
                  />
                </div>
              </div>

              {activateError && (
                <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-xs text-red-700">
                  <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                  {activateError}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-gray-100 flex gap-3 flex-shrink-0">
              <button
                onClick={() => setActivateSource(null)}
                className="px-4 py-2.5 rounded-xl border border-gray-200 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleActivate}
                disabled={activating}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-bold disabled:opacity-50 transition-colors"
              >
                {activating ? <><Loader2 size={15} className="animate-spin" /> Ativando...</> : <><Plus size={15} /> Ativar Colaborador</>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal de Integrações ── */}
      {showInteg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between flex-shrink-0">
              <div>
                <h3 className="font-bold text-gray-900">Integrações de Colaboradores</h3>
                <p className="text-xs text-gray-400 mt-0.5">Formulários enviados por novos colaboradores</p>
              </div>
              <button onClick={() => { setShowInteg(false); setExpandedInteg(null); setIntegDetail(null); }} className="text-gray-400 hover:text-gray-600">
                <X size={18} />
              </button>
            </div>

            {/* Link de compartilhamento */}
            <div className="px-5 py-3 bg-violet-50 border-b border-violet-100 flex-shrink-0">
              <p className="text-xs text-violet-600 font-semibold mb-2">Link para enviar ao novo colaborador:</p>
              <div className="flex items-center gap-2">
                <code className="flex-1 text-xs bg-white border border-violet-200 rounded-lg px-3 py-2 text-violet-800 truncate">
                  {typeof window !== "undefined" ? `${window.location.origin}/integracao` : "…/integracao"}
                </code>
                <button
                  onClick={copyLink}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors flex-shrink-0 ${
                    copied ? "bg-emerald-500 text-white" : "bg-violet-600 text-white hover:bg-violet-700"
                  }`}
                >
                  {copied ? <><CheckCheck size={13} /> Copiado!</> : <><Copy size={13} /> Copiar</>}
                </button>
              </div>
            </div>

            {/* Lista */}
            <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
              {loadingInteg ? (
                <div className="flex justify-center py-12"><Loader2 size={24} className="animate-spin text-gray-300" /></div>
              ) : integracoes.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-sm">Nenhuma integração recebida ainda.</div>
              ) : integracoes.map((int) => (
                <div key={int.id}>
                  <div className="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 cursor-pointer" onClick={() => loadDetail(int.id)}>
                    <div className="w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center text-violet-700 font-bold text-sm flex-shrink-0">
                      {int.email.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{int.email}</p>
                      <p className="text-xs text-gray-400">
                        {int.celular} · {int.docCount} doc{Number(int.docCount) !== 1 ? "s" : ""}
                        · {new Date(int.createdAt).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        int.status === "CONCLUIDO" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                      }`}>
                        {int.status === "CONCLUIDO" ? "Concluído" : "Pendente"}
                      </span>
                      <Eye size={14} className="text-gray-400" />
                    </div>
                  </div>

                  {/* Detalhes expandidos */}
                  {expandedInteg === int.id && (
                    <div className="bg-gray-50 px-5 pb-4 pt-2 border-t border-gray-100">
                      {loadingDetail ? (
                        <div className="flex justify-center py-4"><Loader2 size={18} className="animate-spin text-gray-300" /></div>
                      ) : integDetail ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div><span className="text-gray-400">Data nasc.:</span> <span className="font-medium">{new Date(integDetail.dataNascimento + "T12:00:00").toLocaleDateString("pt-BR")}</span></div>
                            <div><span className="text-gray-400">PIS:</span> <span className="font-medium font-mono">{integDetail.pis}</span></div>
                            <div><span className="text-gray-400">Celular:</span> <span className="font-medium">{integDetail.celular}</span></div>
                            <div><span className="text-gray-400">E-mail:</span> <span className="font-medium">{integDetail.email}</span></div>
                            <div><span className="text-gray-400">Dependente:</span> <span className="font-medium">{integDetail.temDependente ? "Sim" : "Não"}</span></div>
                            {integDetail.cpfDependente && !integDetail.dependentes && (
                              <div><span className="text-gray-400">CPF dep.:</span> <span className="font-medium font-mono">{integDetail.cpfDependente}</span></div>
                            )}
                          </div>
                          {(() => {
                            let deps: { nome: string; cpf: string | null; dataNascimento: string; invalido: boolean }[] = [];
                            try { deps = integDetail.dependentes ? JSON.parse(integDetail.dependentes) : []; } catch { deps = []; }
                            if (deps.length === 0) return null;
                            return (
                              <div>
                                <p className="text-xs font-semibold text-gray-500 mb-1">Dependentes (vão para o cadastro ao ativar):</p>
                                <ul className="text-xs space-y-0.5">
                                  {deps.map((d, i) => (
                                    <li key={i}>
                                      <span className="font-medium">{d.nome}</span>
                                      <span className="text-gray-400"> · nasc. {new Date(d.dataNascimento + "T12:00:00").toLocaleDateString("pt-BR")}{d.cpf ? ` · CPF ${d.cpf}` : ""}{d.invalido ? " · inválido" : ""}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            );
                          })()}

                          {integDetail.docs.length > 0 && (
                            <div>
                              <p className="text-xs font-semibold text-gray-500 mb-2">Documentos enviados:</p>
                              <div className="flex flex-wrap gap-2">
                                {integDetail.docs.map((doc) => (
                                  <a
                                    key={doc.id}
                                    href={`/api/integracao/${integDetail.id}/doc/${doc.tipo}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 hover:bg-violet-50 hover:border-violet-300 hover:text-violet-700 transition-colors"
                                  >
                                    <FileText size={12} />
                                    {DOC_LABEL[doc.tipo] ?? doc.tipo}
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              onClick={() => integDetail && openActivate(integDetail)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600 text-white text-xs font-semibold hover:bg-violet-700 transition-colors"
                            >
                              <Plus size={13} /> Ativar como colaborador
                            </button>
                            {int.status !== "CONCLUIDO" && (
                              <button
                                onClick={() => markDone(int.id)}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                              >
                                <CheckCheck size={13} /> Concluído (sem ativar)
                              </button>
                            )}
                            <button
                              onClick={() => deleteInteg(int.id)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-colors"
                            >
                              <Trash2 size={13} /> Excluir
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
