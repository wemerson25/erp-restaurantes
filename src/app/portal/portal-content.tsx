"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { LogOut, User, MapPin, Umbrella, DollarSign, Loader2, Gift, Star, CalendarCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatCurrency } from "@/lib/utils";

interface MeData {
  nome: string; matricula: string; email?: string; telefone: string;
  endereco: string; cidade: string; estado: string; cep: string;
  dataAdmissao: string; salario: number; tipoContrato: string; turno: string; status: string;
  cargo: { nome: string; departamento: string };
  restaurante: { nome: string; cidade: string };
  ferias: Array<{ id: string; dataInicio: string; dataFim: string; diasCorridos: number; diasVendidos: number; status: string }>;
}

interface HoleriteItem { id: string; competencia: string; nome: string; mimeType: string; createdAt: string }

interface FolgaAniversario {
  anoReferencia: number; dataConcessao: string; dataValidade: string;
  folgasUsadas: number; folgasDisponiveis: number;
  usos: Array<{ id: string; data: string }>;
}
interface FolgaExtra {
  id: string; motivo: string; dataConcessao: string; dataValidade: string | null;
  dataUso: string | null; status: string;
}
interface BeneficiosData { folgaAniversario: FolgaAniversario | null; folgasExtra: FolgaExtra[] }

function competenciaLabel(comp: string) {
  const [y, m] = comp.split("-");
  const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const mi = Number(m) - 1;
  return meses[mi] ? `${meses[mi]} de ${y}` : comp;
}

const statusFeriasLabel: Record<string, string> = {
  AGENDADA: "Agendada", EM_ANDAMENTO: "Em andamento", CONCLUIDA: "Concluída", CANCELADA: "Cancelada",
};

const turnoLabel: Record<string, string> = { MANHA: "Manhã", TARDE: "Tarde", NOITE: "Noite", MISTO: "Misto" };
const tipoContratoLabel: Record<string, string> = { CLT: "CLT", PJ: "PJ", TEMPORARIO: "Temporário", ESTAGIO: "Estágio", HORISTA: "Horista" };

export function PortalContent({ nome }: { nome: string }) {
  const router = useRouter();
  const [data, setData] = useState<MeData | null>(null);
  const [holerites, setHolerites] = useState<HoleriteItem[]>([]);
  const [beneficios, setBeneficios] = useState<BeneficiosData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/portal/me").then((r) => r.json()),
      fetch("/api/portal/holerites").then((r) => r.json()),
      fetch("/api/portal/beneficios").then((r) => r.json()),
    ]).then(([me, hol, ben]) => {
      setData(me);
      setHolerites(Array.isArray(hol) ? hol : []);
      setBeneficios(ben);
    }).finally(() => setLoading(false));
  }, []);

  async function handleLogout() {
    await fetch("/api/portal/auth/logout", { method: "POST" });
    router.push("/portal/login");
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b-2 border-red-600 px-4 sm:px-6 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0" style={{ backgroundColor: "var(--brand-red)" }}>
            <Image src="/logo-ykedin.png" alt="" width={24} height={24} className="object-contain brightness-0 invert" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900">Portal do Colaborador</h1>
            <p className="text-xs text-gray-400">{nome}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-gray-500 text-sm hover:bg-gray-50 transition-colors"
        >
          <LogOut size={15} /> <span className="hidden sm:inline">Sair</span>
        </button>
      </header>

      <main className="p-4 sm:p-6 max-w-3xl mx-auto space-y-6">
        {loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 size={24} className="animate-spin text-orange-500" />
          </div>
        ) : !data ? (
          <p className="text-gray-500">Não foi possível carregar seus dados.</p>
        ) : (
          <>
            {/* Dados pessoais */}
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><User size={16} /> Meus Dados</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between flex-wrap gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">{data.nome}</h2>
                    <p className="text-gray-500 text-sm">{data.cargo.nome} · {data.restaurante.nome}</p>
                    <p className="text-xs text-gray-400 mt-0.5">Matrícula: {data.matricula}</p>
                  </div>
                  <Badge variant="outline">{tipoContratoLabel[data.tipoContrato] ?? data.tipoContrato}</Badge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: "Admissão", value: formatDate(data.dataAdmissao) },
                    { label: "Salário", value: formatCurrency(data.salario) },
                    { label: "Turno", value: turnoLabel[data.turno] ?? data.turno },
                    { label: "Telefone", value: data.telefone },
                  ].map(({ label, value }) => (
                    <div key={label}>
                      <p className="text-xs text-gray-400">{label}</p>
                      <p className="font-semibold text-gray-800 text-sm">{value}</p>
                    </div>
                  ))}
                </div>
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
                    <span className="font-medium text-gray-800">{value || "—"}</span>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Férias */}
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Umbrella size={16} /> Férias</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {(() => {
                  const agendadas = data.ferias.filter((f) => f.status === "AGENDADA");
                  return agendadas.length > 0 && (
                    <div className="space-y-2">
                      {agendadas.map((f) => (
                        <div key={f.id} className="flex items-center gap-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3">
                          <CalendarCheck size={18} className="text-blue-600 flex-shrink-0" />
                          <div className="flex-1">
                            <p className="text-xs font-semibold text-blue-600 uppercase tracking-wide">Férias agendadas</p>
                            <p className="text-sm font-bold text-gray-900">{formatDate(f.dataInicio)} → {formatDate(f.dataFim)}</p>
                            <p className="text-xs text-gray-500">{f.diasCorridos} dias corridos{f.diasVendidos > 0 ? ` · ${f.diasVendidos} vendidos` : ""}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {data.ferias.length === 0 ? (
                  <p className="text-sm text-gray-400">Nenhum registro de férias.</p>
                ) : (
                  <div className="space-y-2">
                    {data.ferias.map((f) => (
                      <div key={f.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                        <div>
                          <p className="text-sm font-medium text-gray-800">{formatDate(f.dataInicio)} → {formatDate(f.dataFim)}</p>
                          <p className="text-xs text-gray-400">{f.diasCorridos} dias corridos{f.diasVendidos > 0 ? ` · ${f.diasVendidos} vendidos` : ""}</p>
                        </div>
                        <Badge variant={f.status === "CONCLUIDA" ? "success" : f.status === "AGENDADA" ? "blue" as never : "secondary"}>
                          {statusFeriasLabel[f.status] ?? f.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Folgas Benefício */}
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><Gift size={16} /> Folgas Benefício</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {/* Folga aniversário */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Folga - Ano Completo na Empresa</p>
                  {!beneficios?.folgaAniversario ? (
                    <p className="text-sm text-gray-400">Nenhuma folga de ano completo disponível no momento.</p>
                  ) : (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Star size={16} className="text-amber-600" />
                          <span className="text-sm font-bold text-gray-900">
                            {beneficios.folgaAniversario.folgasDisponiveis} disponível{beneficios.folgaAniversario.folgasDisponiveis !== 1 ? "eis" : ""}
                          </span>
                        </div>
                        <span className="text-xs text-gray-500">Válida até {formatDate(beneficios.folgaAniversario.dataValidade)}</span>
                      </div>
                      {beneficios.folgaAniversario.usos.length > 0 && (
                        <div className="pt-1 border-t border-amber-100">
                          <p className="text-xs text-gray-500 mb-1">Usadas:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {beneficios.folgaAniversario.usos.map((u) => (
                              <span key={u.id} className="text-xs bg-white border border-amber-200 rounded-full px-2 py-0.5 text-gray-600">
                                {formatDate(u.data)}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Folgas extra */}
                <div>
                  <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">Folgas Extra</p>
                  {!beneficios || beneficios.folgasExtra.length === 0 ? (
                    <p className="text-sm text-gray-400">Nenhuma folga benefício extra registrada.</p>
                  ) : (
                    <div className="space-y-2">
                      {beneficios.folgasExtra.map((f) => (
                        <div key={f.id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                          <div>
                            <p className="text-sm font-medium text-gray-800">{f.motivo}</p>
                            <p className="text-xs text-gray-400">
                              Concedida em {formatDate(f.dataConcessao)}
                              {f.dataValidade ? ` · válida até ${formatDate(f.dataValidade)}` : ""}
                              {f.dataUso ? ` · usada em ${formatDate(f.dataUso)}` : ""}
                            </p>
                          </div>
                          <Badge variant={f.status === "DISPONIVEL" ? "success" : "secondary"}>
                            {f.status === "DISPONIVEL" ? "Disponível" : f.status === "UTILIZADA" ? "Utilizada" : f.status}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Holerites */}
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-2"><DollarSign size={16} /> Holerites</CardTitle></CardHeader>
              <CardContent>
                {holerites.length === 0 ? (
                  <p className="text-sm text-gray-400">Nenhum holerite disponível ainda.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {holerites.map((h) => (
                      <a
                        key={h.id}
                        href={`/api/portal/holerites/${h.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
                      >
                        <DollarSign size={14} />
                        {competenciaLabel(h.competencia)}
                      </a>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
