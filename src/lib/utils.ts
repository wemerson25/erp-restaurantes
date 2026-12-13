import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

// Campos como dataAdmissao/dataNascimento/dataInicio vêm de inputs "YYYY-MM-DD",
// que o JS interpreta como meia-noite UTC. Sem forçar timeZone: "UTC" aqui, o
// Intl formata no fuso local do navegador (ex.: America/Sao_Paulo, UTC-3) e
// o dia "volta" 3h — exibindo o dia anterior ao que foi realmente cadastrado.
export function formatDate(date: string | Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(date));
}

export function formatCPF(cpf: string): string {
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// Tabela INSS 2026 — progressiva por faixa, com parcela a deduzir (método oficial:
// alíquota da faixa aplicada sobre o teto dessa faixa, não sobre o salário inteiro).
const INSS_TETO = 8475.55;

export function calcularINSS(salario: number): number {
  const base = Math.min(Math.max(0, salario), INSS_TETO);
  if (base <= 1621.0) return round2(base * 0.075);
  if (base <= 2902.84) return round2(base * 0.09 - 24.32);
  if (base <= 4354.27) return round2(base * 0.12 - 111.4);
  return round2(base * 0.14 - 198.49);
}

// Tabela IRRF 2026 (base = salário tributável já descontado o INSS e a dedução por
// dependente), com o redutor da Lei 15.270/2025 aplicado por cima: isenta renda
// tributável até R$5.000 e reduz progressivamente até R$7.350.
const IRRF_DEDUCAO_DEPENDENTE = 189.59;

export function calcularIRRF(baseCalculo: number, numeroDependentes = 0): number {
  const base = Math.max(0, baseCalculo - IRRF_DEDUCAO_DEPENDENTE * numeroDependentes);

  let imposto: number;
  if (base <= 2428.8) imposto = 0;
  else if (base <= 2826.65) imposto = base * 0.075 - 182.16;
  else if (base <= 3751.05) imposto = base * 0.15 - 394.16;
  else if (base <= 4664.68) imposto = base * 0.225 - 675.49;
  else imposto = base * 0.275 - 908.73;
  imposto = Math.max(0, imposto);

  if (base <= 5000) {
    imposto = 0;
  } else if (base <= 7350) {
    const redutor = 978.62 - 0.133145 * base;
    imposto = Math.max(0, imposto - redutor);
  }

  return round2(imposto);
}

export function calcularFGTS(salarioBruto: number): number {
  return round2(salarioBruto * 0.08);
}
