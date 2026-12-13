"use client";
import { useEffect, useState, useCallback } from "react";
import { TrendingUp, Clock, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface EmployeeOT {
  funcionario: { id: string; nome: string; matricula: string; cargo: { nome: string }; restaurante: { nome: string } };
  diasTrabalhados: number;
  horasTrabalhadas: number;
  carga: number;
  horasNormais: number;
  horasFaltas: number;
  horasNoturnas: number;
  horasExtraNoturnas: number;
  horasExtras: number;
}

function fmtH(h: number) {
  const sign = h < 0 ? "-" : "";
  h = Math.abs(h);
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  return mins > 0 ? `${sign}${hrs}h${String(mins).padStart(2, "0")}` : `${sign}${hrs}h`;
}

export function HorasExtrasView({ filterMonth }: { filterMonth: string }) {
  const [data, setData] = useState<EmployeeOT[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/ponto/horas-extras?month=${filterMonth}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [filterMonth]);

  useEffect(() => { load(); }, [load]);

  const totalCarga = data.reduce((s, e) => s + e.carga, 0);
  const totalNormais = data.reduce((s, e) => s + e.horasNormais, 0);
  const totalFaltas = data.reduce((s, e) => s + e.horasFaltas, 0);
  const totalNot = data.reduce((s, e) => s + e.horasNoturnas, 0);
  const totalExnot = data.reduce((s, e) => s + e.horasExtraNoturnas, 0);
  const totalExtras = data.reduce((s, e) => s + e.horasExtras, 0);
  const comExtras = data.filter((e) => e.horasExtras > 0).length;

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <Card>
          <div className="p-4">
            <p className="text-xs text-gray-500">Carga</p>
            <p className="text-xl font-bold text-gray-700">{fmtH(totalCarga)}</p>
          </div>
        </Card>
        <Card>
          <div className="p-4">
            <p className="text-xs text-gray-500">Normais</p>
            <p className="text-xl font-bold text-blue-600">{fmtH(totalNormais)}</p>
          </div>
        </Card>
        <Card>
          <div className="p-4">
            <p className="text-xs text-gray-500">Faltas</p>
            <p className="text-xl font-bold text-red-500">{fmtH(totalFaltas)}</p>
          </div>
        </Card>
        <Card>
          <div className="p-4">
            <p className="text-xs text-gray-500">NOT</p>
            <p className="text-xl font-bold text-indigo-600">{fmtH(totalNot)}</p>
          </div>
        </Card>
        <Card>
          <div className="p-4">
            <p className="text-xs text-gray-500">EXNOT</p>
            <p className="text-xl font-bold text-purple-600">{fmtH(totalExnot)}</p>
          </div>
        </Card>
        <Card className="col-span-2 sm:col-span-1">
          <div className="p-4 flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center shrink-0">
              <TrendingUp size={18} className="text-orange-600" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Extras</p>
              <p className="text-xl font-bold text-orange-600">{fmtH(totalExtras)}</p>
            </div>
          </div>
        </Card>
      </div>

      <p className="text-xs text-gray-400">
        <Clock size={12} className="inline mr-1" />
        {comExtras} colaborador{comExtras === 1 ? "" : "es"} com horas extras no período
      </p>

      {/* Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 size={24} className="animate-spin text-orange-500" />
          </div>
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <TrendingUp size={36} className="mb-2 opacity-30" />
            <p className="font-medium">Nenhum dado para este período</p>
          </div>
        ) : (
          <>
            {/* Mobile cards */}
            <div className="sm:hidden divide-y divide-gray-100">
              {data.map((e) => (
                <div key={e.funcionario.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 text-sm truncate">{e.funcionario.nome}</p>
                      <p className="text-xs text-gray-400">{e.funcionario.cargo.nome} · {e.funcionario.restaurante.nome}</p>
                    </div>
                    <span className={cn(
                      "text-sm font-bold shrink-0",
                      e.horasExtras > 0 ? "text-orange-600" : "text-gray-400"
                    )}>
                      {e.horasExtras > 0 ? `+${fmtH(e.horasExtras)}` : "—"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span>Carga: {fmtH(e.carga)}</span>
                    <span>Normais: {fmtH(e.horasNormais)}</span>
                    <span className={e.horasFaltas > 0 ? "text-red-500 font-medium" : ""}>Faltas: {fmtH(e.horasFaltas)}</span>
                    <span>NOT: {fmtH(e.horasNoturnas)}</span>
                    <span>EXNOT: {fmtH(e.horasExtraNoturnas)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Funcionário</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-600">Restaurante</th>
                    <th className="px-4 py-3 text-right font-semibold text-gray-600">Carga</th>
                    <th className="px-4 py-3 text-right font-semibold text-blue-600">Normais</th>
                    <th className="px-4 py-3 text-right font-semibold text-red-500">Faltas</th>
                    <th className="px-4 py-3 text-right font-semibold text-indigo-600">NOT</th>
                    <th className="px-4 py-3 text-right font-semibold text-purple-600">EXNOT</th>
                    <th className="px-4 py-3 text-right font-semibold text-orange-600">Extras</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.map((e) => (
                    <tr key={e.funcionario.id} className={cn(
                      "hover:bg-gray-50",
                      e.horasExtras > 0 && "bg-orange-50/40 hover:bg-orange-50"
                    )}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-gray-900">{e.funcionario.nome}</p>
                        <p className="text-xs text-gray-400">{e.funcionario.matricula} · {e.funcionario.cargo.nome}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{e.funcionario.restaurante.nome}</td>
                      <td className="px-4 py-3 text-right font-mono text-gray-600">{fmtH(e.carga)}</td>
                      <td className="px-4 py-3 text-right font-mono text-blue-600">{fmtH(e.horasNormais)}</td>
                      <td className="px-4 py-3 text-right font-mono text-red-500">
                        {e.horasFaltas > 0 ? fmtH(e.horasFaltas) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-indigo-600">
                        {e.horasNoturnas > 0 ? fmtH(e.horasNoturnas) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-purple-600">
                        {e.horasExtraNoturnas > 0 ? fmtH(e.horasExtraNoturnas) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className={cn(
                          "font-bold font-mono",
                          e.horasExtras > 0 ? "text-orange-600" : "text-gray-300"
                        )}>
                          {e.horasExtras > 0 ? `+${fmtH(e.horasExtras)}` : "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 border-t-2 border-gray-200 font-semibold">
                    <td className="px-4 py-3 text-gray-700" colSpan={2}>Total</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-700">{fmtH(totalCarga)}</td>
                    <td className="px-4 py-3 text-right font-mono text-blue-600">{fmtH(totalNormais)}</td>
                    <td className="px-4 py-3 text-right font-mono text-red-500">{fmtH(totalFaltas)}</td>
                    <td className="px-4 py-3 text-right font-mono text-indigo-600">{fmtH(totalNot)}</td>
                    <td className="px-4 py-3 text-right font-mono text-purple-600">{fmtH(totalExnot)}</td>
                    <td className="px-4 py-3 text-right font-bold font-mono text-orange-600">
                      +{fmtH(totalExtras)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </Card>

      <p className="text-xs text-gray-400 text-center">
        Regra: horas extras = tempo trabalhado além da jornada prevista do dia, sem compensação entre dias.
        Feriado e folga prevista zeram a carga do dia (tudo o que for trabalhado vira extra).
        NOT/EXNOT: adicional de hora noturna (22h–05h, fator 60/52,5) dentro da jornada normal e dentro da hora extra, respectivamente.
      </p>
    </div>
  );
}
