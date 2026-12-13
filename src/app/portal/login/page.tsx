"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, ArrowLeft } from "lucide-react";
import Image from "next/image";

function formatCpfInput(v: string) {
  const d = v.replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
}

export default function PortalLoginPage() {
  const router = useRouter();
  const [modo, setModo] = useState<"login" | "primeiro-acesso">("login");
  const [cpf, setCpf] = useState("");
  const [senha, setSenha] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function trocarModo(m: "login" | "primeiro-acesso") {
    setModo(m);
    setError("");
    setSenha(""); setNovaSenha(""); setConfirmarSenha(""); setDataNascimento("");
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/portal/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cpf, senha }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Erro ao entrar"); return; }
      router.push("/portal");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handlePrimeiroAcesso(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (novaSenha !== confirmarSenha) { setError("As senhas não conferem"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/portal/auth/primeiro-acesso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cpf, dataNascimento, novaSenha }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "Erro ao cadastrar senha"); return; }
      router.push("/portal");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-6 relative overflow-hidden"
      style={{ background: "linear-gradient(135deg, var(--brand-red-light) 0%, var(--brand-red) 40%, var(--brand-red-dark) 70%, var(--brand-black) 100%)" }}
    >
      <div className="absolute top-0 right-0 w-[600px] h-[600px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(255,255,255,0.07), transparent 70%)", transform: "translate(20%, -20%)" }} />
      <div className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle, rgba(255,255,255,0.05), transparent 70%)", transform: "translate(-20%, 20%)" }} />

      <div className="relative z-10 mb-8">
        <Image
          src="/logo-ykedin-transparent.png"
          alt="Grupo Ykedin"
          width={280} height={102}
          className="object-contain"
          style={{ filter: "brightness(0) invert(1)" }}
          priority
        />
      </div>

      <div className="relative z-10 w-full max-w-sm">
        <div className="bg-white/10 backdrop-blur-sm rounded-2xl border border-white/20 overflow-hidden">
          <div className="px-8 py-8">
            <h1 className="text-2xl font-bold text-white mb-1">Portal do Colaborador</h1>
            <p className="text-red-200 text-sm mb-7">
              {modo === "login" ? "Entre com seu CPF e senha" : "Primeiro acesso — cadastre sua senha"}
            </p>

            {modo === "login" ? (
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">CPF</label>
                  <input
                    type="text" inputMode="numeric" placeholder="000.000.000-00"
                    value={cpf} onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                    required maxLength={14}
                    className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">Senha</label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"} placeholder="••••••••"
                      value={senha} onChange={(e) => setSenha(e.target.value)}
                      required autoComplete="current-password"
                      className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 pr-10 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white">
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="bg-black/30 border border-red-300/30 rounded-lg px-4 py-3 text-sm text-red-200">{error}</div>
                )}

                <button type="submit" disabled={loading}
                  className="w-full h-11 rounded-lg bg-white text-red-700 font-bold text-sm hover:bg-red-50 transition-colors disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2">
                  {loading ? <><Loader2 size={16} className="animate-spin" /> Entrando...</> : "Entrar"}
                </button>

                <button type="button" onClick={() => trocarModo("primeiro-acesso")}
                  className="w-full text-center text-xs text-white/70 hover:text-white underline">
                  É seu primeiro acesso? Cadastre sua senha
                </button>
              </form>
            ) : (
              <form onSubmit={handlePrimeiroAcesso} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">CPF</label>
                  <input
                    type="text" inputMode="numeric" placeholder="000.000.000-00"
                    value={cpf} onChange={(e) => setCpf(formatCpfInput(e.target.value))}
                    required maxLength={14}
                    className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">Data de nascimento</label>
                  <input
                    type="date" value={dataNascimento} onChange={(e) => setDataNascimento(e.target.value)} required
                    className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">Nova senha</label>
                  <input
                    type={showPassword ? "text" : "password"} placeholder="Mínimo 6 caracteres"
                    value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} required minLength={6}
                    className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-white/90 mb-1.5">Confirmar senha</label>
                  <input
                    type={showPassword ? "text" : "password"} placeholder="Repita a senha"
                    value={confirmarSenha} onChange={(e) => setConfirmarSenha(e.target.value)} required minLength={6}
                    className="flex h-10 w-full rounded-lg border border-white/30 bg-white/10 px-3 py-1 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/50 focus:border-transparent transition-colors"
                  />
                </div>

                {error && (
                  <div className="bg-black/30 border border-red-300/30 rounded-lg px-4 py-3 text-sm text-red-200">{error}</div>
                )}

                <button type="submit" disabled={loading}
                  className="w-full h-11 rounded-lg bg-white text-red-700 font-bold text-sm hover:bg-red-50 transition-colors disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2">
                  {loading ? <><Loader2 size={16} className="animate-spin" /> Cadastrando...</> : "Cadastrar senha e entrar"}
                </button>

                <button type="button" onClick={() => trocarModo("login")}
                  className="w-full flex items-center justify-center gap-1.5 text-xs text-white/70 hover:text-white underline">
                  <ArrowLeft size={12} /> Já tenho senha, voltar ao login
                </button>
              </form>
            )}

            <p className="mt-6 text-center text-xs text-white/40">
              Problemas de acesso? Fale com o RH.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
