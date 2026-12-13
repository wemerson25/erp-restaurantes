"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import {
  CheckCircle, Loader2, Upload, X, Eye, ChevronRight, ChevronLeft, AlertCircle,
} from "lucide-react";

// ─── Compressão de imagens ────────────────────────────────────────────────────

async function compressImage(file: File, maxPx = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      // Para PDF, apenas converte para base64 sem compressão
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      let { width, height } = img;
      if (width > maxPx || height > maxPx) {
        if (width > height) { height = Math.round((height * maxPx) / width); width = maxPx; }
        else { width = Math.round((width * maxPx) / height); height = maxPx; }
      }
      const canvas = document.createElement("canvas");
      canvas.width = width; canvas.height = height;
      canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

type DocKey = "RG_FRENTE" | "RG_VERSO" | "COMPROVANTE";

type DocState = {
  file: File | null;
  preview: string | null; // base64 ou object URL
  data: string | null;    // base64 para envio
  loading: boolean;
};

const emptyDoc = (): DocState => ({ file: null, preview: null, data: null, loading: false });

// Dependente para salário-família / IRRF — cada um com a própria certidão
type DependenteForm = { nome: string; dataNascimento: string; cpf: string; invalido: boolean; certidao: DocState };
const novoDependente = (): DependenteForm => ({ nome: "", dataNascimento: "", cpf: "", invalido: false, certidao: emptyDoc() });

// ─── Componente de upload de documento ───────────────────────────────────────

function DocUpload({
  label, required, accept, value, onChange,
}: {
  label: string; required?: boolean; accept?: string;
  value: DocState; onChange: (v: DocState) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      alert("Arquivo muito grande. Máximo 10MB.");
      return;
    }
    onChange({ ...value, loading: true, file });
    try {
      const data = await compressImage(file);
      const preview = file.type.startsWith("image/") ? data : null;
      onChange({ file, preview, data, loading: false });
    } catch {
      onChange({ ...value, loading: false });
      alert("Erro ao processar arquivo. Tente outro.");
    }
  }

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-semibold text-gray-700">
        {label}{required && <span className="text-red-500 ml-1">*</span>}
      </label>

      {value.file ? (
        <div className="relative rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3 flex items-center gap-3">
          {value.preview ? (
            <img src={value.preview} alt="preview" className="w-14 h-14 rounded-lg object-cover flex-shrink-0" />
          ) : (
            <div className="w-14 h-14 rounded-lg bg-emerald-100 flex items-center justify-center flex-shrink-0">
              <Eye size={24} className="text-emerald-600" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-emerald-800 truncate">{value.file.name}</p>
            <p className="text-xs text-emerald-600">{(value.file.size / 1024).toFixed(0)} KB</p>
          </div>
          <button
            type="button"
            onClick={() => onChange(emptyDoc())}
            className="p-1 rounded-full text-emerald-600 hover:bg-emerald-100"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={value.loading}
          className="w-full rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 hover:bg-gray-100 p-6 flex flex-col items-center gap-2 transition-colors disabled:opacity-50"
        >
          {value.loading ? (
            <Loader2 size={28} className="text-gray-400 animate-spin" />
          ) : (
            <Upload size={28} className="text-gray-400" />
          )}
          <span className="text-sm text-gray-500">{value.loading ? "Processando..." : "Toque para selecionar foto ou arquivo"}</span>
          <span className="text-xs text-gray-400">JPG, PNG ou PDF • Máx. 10MB</span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept ?? "image/*,.pdf"}
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = ""; }}
      />
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────────────────────

type Step = 1 | 2 | 3;

export default function IntegracaoPage() {
  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  // Dados básicos
  const [form, setForm] = useState({
    dataNascimento: "", celular: "", email: "", pis: "",
    temDependente: false,
  });
  const f = (k: string, v: string | boolean) => setForm((p) => ({ ...p, [k]: v }));

  const [dependentes, setDependentes] = useState<DependenteForm[]>([]);
  const setDep = (i: number, patch: Partial<DependenteForm>) =>
    setDependentes((p) => p.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  // Documentos
  const [docs, setDocs] = useState<Record<DocKey, DocState>>({
    RG_FRENTE: emptyDoc(), RG_VERSO: emptyDoc(),
    COMPROVANTE: emptyDoc(),
  });
  const setDoc = (key: DocKey) => (v: DocState) => setDocs((p) => ({ ...p, [key]: v }));

  // ── Validações por etapa ──
  function validateStep1() {
    if (!form.dataNascimento) return "Informe sua data de nascimento.";
    if (!form.celular.replace(/\D/g, "") || form.celular.replace(/\D/g, "").length < 10) return "Informe um celular válido.";
    if (!form.email.includes("@")) return "Informe um e-mail válido.";
    if (!form.pis.replace(/\D/g, "") || form.pis.replace(/\D/g, "").length < 11) return "Informe o número do PIS (11 dígitos).";
    return "";
  }

  function validateStep2() {
    if (!docs.RG_FRENTE.data) return "Envie a foto do RG (frente).";
    if (!docs.RG_VERSO.data) return "Envie a foto do RG (verso).";
    if (!docs.COMPROVANTE.data) return "Envie o comprovante de residência.";
    return "";
  }

  function validateStep3() {
    if (form.temDependente) {
      if (dependentes.length === 0) return "Adicione pelo menos um dependente.";
      for (const [i, d] of dependentes.entries()) {
        const n = dependentes.length > 1 ? ` (dependente ${i + 1})` : "";
        if (!d.nome.trim()) return `Informe o nome do dependente${n}.`;
        if (!d.dataNascimento) return `Informe a data de nascimento${n}.`;
        if (d.cpf.replace(/\D/g, "").length < 11) return `Informe o CPF do dependente${n}.`;
        if (!d.certidao.data) return `Envie a foto da certidão de nascimento${n}.`;
      }
    }
    return "";
  }

  function nextStep() {
    setError("");
    const errs: Record<Step, () => string> = { 1: validateStep1, 2: validateStep2, 3: validateStep3 };
    const msg = errs[step]();
    if (msg) { setError(msg); return; }
    if (step < 3) setStep((s) => (s + 1) as Step);
    else handleSubmit();
  }

  async function handleSubmit() {
    setError("");
    setSubmitting(true);
    try {
      // 1. Salvar dados básicos
      const res = await fetch("/api/public/integracao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dataNascimento: form.dataNascimento,
          celular: form.celular.replace(/\D/g, ""),
          email: form.email.trim().toLowerCase(),
          pis: form.pis.replace(/\D/g, ""),
          temDependente: form.temDependente,
          dependentes: form.temDependente
            ? dependentes.map((d) => ({
                nome: d.nome.trim(), dataNascimento: d.dataNascimento,
                cpf: d.cpf.replace(/\D/g, ""), invalido: d.invalido,
              }))
            : [],
        }),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error ?? "Erro ao enviar dados."); }
      const { id } = await res.json();

      // 2. Enviar documentos um a um
      const docsToSend: { key: string; label: string; doc: DocState }[] = [
        { key: "RG_FRENTE", label: "RG frente", doc: docs.RG_FRENTE },
        { key: "RG_VERSO", label: "RG verso", doc: docs.RG_VERSO },
        { key: "COMPROVANTE", label: "Comprovante", doc: docs.COMPROVANTE },
        // 1ª certidão = CERTIDAO, demais CERTIDAO_2, CERTIDAO_3… (mesma ordem da lista de dependentes)
        ...(form.temDependente
          ? dependentes.map((d, i) => ({ key: i === 0 ? "CERTIDAO" : `CERTIDAO_${i + 1}`, label: `Certidão — ${d.nome || `dependente ${i + 1}`}`, doc: d.certidao }))
          : []),
      ];

      for (const { key, label, doc } of docsToSend) {
        if (!doc.data) continue;
        const dr = await fetch(`/api/public/integracao/${id}/doc`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tipo: key,
            nome: doc.file?.name ?? label,
            dados: doc.data,
            mimeType: doc.file?.type ?? "image/jpeg",
          }),
        });
        if (!dr.ok) throw new Error(`Erro ao enviar ${label}.`);
      }

      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro ao enviar. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  }

  // ── Tela de sucesso ──
  if (done) return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50 to-teal-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm text-center">
        <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-6">
          <CheckCircle size={44} className="text-emerald-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">Dados enviados!</h1>
        <p className="text-gray-500 text-sm leading-relaxed">
          Suas informações e documentos foram recebidos com sucesso pelo setor de RH do Grupo Ykedin.
          Em breve você receberá um retorno.
        </p>
        <div className="mt-8 p-4 bg-white rounded-2xl border border-gray-100 shadow-sm">
          <p className="text-xs text-gray-400">Você pode fechar esta página.</p>
        </div>
      </div>
    </div>
  );

  const stepTitles: Record<Step, string> = {
    1: "Dados pessoais",
    2: "Documentos",
    3: "Dependentes",
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 py-4 flex flex-col items-center">
        <Image
          src="/logo-ykedin-transparent.png"
          alt="Grupo Ykedin"
          width={160} height={58}
          className="object-contain mb-1"
          style={{ filter: "brightness(0) saturate(100%) invert(18%) sepia(90%) saturate(600%) hue-rotate(340deg)" }}
        />
        <p className="text-xs text-gray-400 font-medium">Integração de Novos Colaboradores</p>
      </div>

      {/* Progress */}
      <div className="bg-white border-b border-gray-100 px-4 py-3">
        <div className="flex items-center gap-2 max-w-lg mx-auto">
          {([1, 2, 3] as Step[]).map((s) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                s < step ? "bg-emerald-500 text-white" :
                s === step ? "bg-red-600 text-white" :
                "bg-gray-200 text-gray-500"
              }`}>
                {s < step ? <CheckCircle size={14} /> : s}
              </div>
              <span className={`text-xs font-medium hidden sm:block ${s === step ? "text-red-600" : s < step ? "text-emerald-600" : "text-gray-400"}`}>
                {stepTitles[s]}
              </span>
              {s < 3 && <div className={`h-0.5 flex-1 rounded ${s < step ? "bg-emerald-400" : "bg-gray-200"}`} />}
            </div>
          ))}
        </div>
      </div>

      {/* Form */}
      <div className="max-w-lg mx-auto px-4 py-6 space-y-5">
        <h2 className="text-lg font-bold text-gray-900">{stepTitles[step]}</h2>

        {/* ── Etapa 1: Dados pessoais ── */}
        {step === 1 && (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-semibold text-gray-700 block mb-1">
                Data de nascimento <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={form.dataNascimento}
                onChange={(e) => f("dataNascimento", e.target.value)}
                max={new Date().toISOString().slice(0, 10)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 block mb-1">
                Celular / WhatsApp <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                placeholder="(00) 00000-0000"
                value={form.celular}
                onChange={(e) => f("celular", e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 block mb-1">
                E-mail <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                inputMode="email"
                placeholder="seu@email.com"
                value={form.email}
                onChange={(e) => f("email", e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>

            <div>
              <label className="text-sm font-semibold text-gray-700 block mb-1">
                Número do PIS <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="000.00000.00-0"
                value={form.pis}
                onChange={(e) => f("pis", e.target.value)}
                maxLength={14}
                className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          </div>
        )}

        {/* ── Etapa 2: Documentos ── */}
        {step === 2 && (
          <div className="space-y-5">
            <p className="text-sm text-gray-500">Tire fotos nítidas dos documentos. Evite reflexos e sombras.</p>
            <DocUpload label="RG — Frente" required value={docs.RG_FRENTE} onChange={setDoc("RG_FRENTE")} />
            <DocUpload label="RG — Verso" required value={docs.RG_VERSO} onChange={setDoc("RG_VERSO")} />
            <DocUpload label="Comprovante de residência" required accept="image/*,.pdf" value={docs.COMPROVANTE} onChange={setDoc("COMPROVANTE")} />
          </div>
        )}

        {/* ── Etapa 3: Dependentes ── */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-gray-200 p-4">
              <p className="text-sm font-semibold text-gray-800 mb-4">
                Você possui filho(a) menor de 14 anos ou dependente inválido?
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => { f("temDependente", true); if (dependentes.length === 0) setDependentes([novoDependente()]); }}
                  className={`flex-1 py-3 rounded-xl border-2 text-sm font-semibold transition-colors ${
                    form.temDependente ? "border-red-500 bg-red-50 text-red-700" : "border-gray-200 text-gray-500 hover:border-gray-300"
                  }`}
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => { f("temDependente", false); setDependentes([]); }}
                  className={`flex-1 py-3 rounded-xl border-2 text-sm font-semibold transition-colors ${
                    !form.temDependente ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 text-gray-500 hover:border-gray-300"
                  }`}
                >
                  Não
                </button>
              </div>
            </div>

            {form.temDependente && dependentes.map((d, i) => (
              <div key={i} className="space-y-4 bg-white rounded-2xl border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    Dependente {dependentes.length > 1 ? i + 1 : ""}
                  </p>
                  {dependentes.length > 1 && (
                    <button type="button" onClick={() => setDependentes((p) => p.filter((_, j) => j !== i))}
                      className="text-xs text-red-500 hover:underline">
                      Remover
                    </button>
                  )}
                </div>

                <div>
                  <label className="text-sm font-semibold text-gray-700 block mb-1">
                    Nome completo <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={d.nome}
                    onChange={(e) => setDep(i, { nome: e.target.value })}
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-semibold text-gray-700 block mb-1">
                      Nascimento <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="date"
                      value={d.dataNascimento}
                      onChange={(e) => setDep(i, { dataNascimento: e.target.value })}
                      className="w-full border border-gray-200 rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-semibold text-gray-700 block mb-1">
                      CPF <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="000.000.000-00"
                      value={d.cpf}
                      onChange={(e) => setDep(i, { cpf: e.target.value })}
                      maxLength={14}
                      className="w-full border border-gray-200 rounded-xl px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input type="checkbox" checked={d.invalido} onChange={(e) => setDep(i, { invalido: e.target.checked })} className="w-4 h-4 accent-red-500" />
                  Dependente com invalidez (qualquer idade)
                </label>

                <DocUpload
                  label="Certidão de nascimento"
                  required
                  value={d.certidao}
                  onChange={(v) => setDep(i, { certidao: v })}
                />
              </div>
            ))}

            {form.temDependente && (
              <button
                type="button"
                onClick={() => setDependentes((p) => [...p, novoDependente()])}
                className="w-full py-3 rounded-xl border-2 border-dashed border-gray-300 text-sm font-semibold text-gray-500 hover:border-gray-400"
              >
                + Adicionar outro dependente
              </button>
            )}

            {!form.temDependente && (
              <div className="bg-gray-50 rounded-2xl border border-gray-100 p-4 text-center text-sm text-gray-400">
                Nenhum dependente — pode prosseguir com o envio.
              </div>
            )}
          </div>
        )}

        {/* Erro */}
        {error && (
          <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
            <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        {/* Botões de navegação */}
        <div className="flex gap-3 pt-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => { setError(""); setStep((s) => (s - 1) as Step); }}
              disabled={submitting}
              className="flex items-center gap-1 px-4 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              <ChevronLeft size={16} /> Voltar
            </button>
          )}
          <button
            type="button"
            onClick={nextStep}
            disabled={submitting}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold disabled:opacity-50 transition-colors"
          >
            {submitting ? (
              <><Loader2 size={16} className="animate-spin" /> Enviando...</>
            ) : step < 3 ? (
              <>Próximo <ChevronRight size={16} /></>
            ) : (
              <>Enviar documentos <CheckCircle size={16} /></>
            )}
          </button>
        </div>

        <p className="text-xs text-center text-gray-400 pb-4">
          Seus dados são protegidos e utilizados exclusivamente pelo RH do Grupo Ykedin.
        </p>
      </div>
    </div>
  );
}
