"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LABEL_EXAME } from "@/lib/exames";

interface Linha {
  funcionarioId: string; nome: string; cargo: string; restaurante: string; dataAdmissao: string;
  situacao: "EM_DIA" | "VENCENDO" | "VENCIDO" | "SEM_ASO"; validade: string | null; dias: number | null;
  ultimoTipo: string | null; ultimaData: string | null;
}

const br = (d?: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("/") : "—");
const ORDEM = { VENCIDO: 0, SEM_ASO: 1, VENCENDO: 2, EM_DIA: 3 };

export function ExamesContent() {
  const [lista, setLista] = useState<Linha[]>([]);
  const [loading, setLoading] = useState(true);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState("PENDENTES");

  useEffect(() => {
    fetch("/api/exames").then((r) => (r.ok ? r.json() : [])).then(setLista).finally(() => setLoading(false));
  }, []);

  const conta = (s: Linha["situacao"]) => lista.filter((l) => l.situacao === s).length;
  const termo = busca.trim().toLowerCase();
  const vis = lista
    .filter((l) => filtro === "TODOS" || (filtro === "PENDENTES" ? l.situacao !== "EM_DIA" : l.situacao === filtro))
    .filter((l) => !termo || l.nome.toLowerCase().includes(termo) || l.restaurante.toLowerCase().includes(termo))
    .sort((a, b) => ORDEM[a.situacao] - ORDEM[b.situacao] || (a.dias ?? 0) - (b.dias ?? 0) || a.nome.localeCompare(b.nome));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {([["VENCIDO", "Vencidos", "text-red-700 bg-red-50"], ["SEM_ASO", "Sem ASO", "text-gray-700 bg-gray-100"], ["VENCENDO", "Vencem em 30 dias", "text-amber-700 bg-amber-50"], ["EM_DIA", "Em dia", "text-green-700 bg-green-50"]] as const).map(([k, label, cls]) => (
          <button key={k} onClick={() => setFiltro(k)} className={`rounded-xl p-3 text-left ${cls} ${filtro === k ? "ring-2 ring-offset-1 ring-current" : ""}`}>
            <p className="text-2xl font-bold">{loading ? "…" : conta(k)}</p>
            <p className="text-xs font-medium">{label}</p>
          </button>
        ))}
      </div>
      <div className="flex flex-col sm:flex-row gap-2">
        <Input placeholder="Buscar colaborador ou loja..." value={busca} onChange={(e) => setBusca(e.target.value)} className="sm:w-72" />
        <Select value={filtro} onChange={(e) => setFiltro(e.target.value)} className="sm:w-56">
          <option value="PENDENTES">Pendentes (vencido, sem ASO, vencendo)</option>
          <option value="TODOS">Todos</option>
          <option value="VENCIDO">Vencidos</option>
          <option value="SEM_ASO">Sem ASO</option>
          <option value="VENCENDO">Vencendo</option>
          <option value="EM_DIA">Em dia</option>
        </Select>
      </div>
      <Card className="overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="animate-spin text-teal-500" /></div>
        ) : vis.length === 0 ? (
          <p className="text-center text-sm text-gray-400 py-10">Nada por aqui 🎉</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600">
                  <th className="px-4 py-3 text-left font-semibold">Colaborador</th>
                  <th className="px-4 py-3 text-left font-semibold">Situação</th>
                  <th className="px-4 py-3 text-left font-semibold hidden sm:table-cell">Último exame</th>
                  <th className="px-4 py-3 text-left font-semibold">Validade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {vis.map((l) => (
                  <tr key={l.funcionarioId} className="hover:bg-gray-50">
                    <td className="px-4 py-2.5">
                      <Link href={`/funcionarios/${l.funcionarioId}`} className="font-medium text-gray-900 hover:text-teal-700">{l.nome}</Link>
                      <p className="text-xs text-gray-400">{l.cargo} · {l.restaurante} · admissão {br(l.dataAdmissao)}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      {l.situacao === "VENCIDO" && <Badge variant="destructive">Vencido há {Math.abs(l.dias ?? 0)} dia(s)</Badge>}
                      {l.situacao === "SEM_ASO" && <Badge variant="secondary">Sem ASO</Badge>}
                      {l.situacao === "VENCENDO" && <Badge variant="warning">Vence em {l.dias} dia(s)</Badge>}
                      {l.situacao === "EM_DIA" && <Badge variant="success">Em dia</Badge>}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-gray-600 hidden sm:table-cell">{l.ultimoTipo ? `${LABEL_EXAME[l.ultimoTipo] ?? l.ultimoTipo} · ${br(l.ultimaData)}` : "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-600">{br(l.validade)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="text-xs text-gray-400">Para lançar um exame, abra a ficha do colaborador → card “Exames ocupacionais (ASO)”. Alertas automáticos: 30 e 7 dias antes do vencimento, e resumo de pendências toda segunda (Configurações → ASO_VENCENDO).</p>
    </div>
  );
}
