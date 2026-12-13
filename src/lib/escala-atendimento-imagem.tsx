import { ImageResponse } from "next/og";
import { readFileSync } from "fs";
import { join } from "path";
import type { ReactNode } from "react";
import type { carregarSemana } from "./escala-atendimento-semana";

// Imagem da escala do atendimento para mandar no WhatsApp (1080px de largura, retrato).
// Topo: almoço por pessoa ("Kailane — Seg Ter Qua") e folgas por pessoa; embaixo um card por
// dia com a equipe do jantar e as tarefas (limpeza + adicionais). Satori não mede texto antes
// de desenhar, então as alturas são estimadas pelo tamanho do texto (com folga).

type Semana = Awaited<ReturnType<typeof carregarSemana>>;
type Dia = Semana["dias"][number];

const DOW = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const DOW_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const COR_DIA = ["#2563EB", "#059669", "#D97706", "#DC2626", "#7C3AED", "#DB2777", "#475569"]; // seg → dom

const W = 1080, PAD = 32, GAP = 16;
const CONTEUDO = W - PAD * 2;
const COL = (CONTEUDO - GAP) / 2;

const dow = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();
const dm = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** largura aproximada do texto em px (Inter) */
const largura = (t: string, size: number, bold = false) => t.length * size * (bold ? 0.6 : 0.54);
const linhas = (t: string, size: number, max: number, bold = false) => Math.max(1, Math.ceil(largura(t, size, bold) / max));

let fontes: { name: string; data: ArrayBuffer; weight: 400 | 600 | 800; style: "normal" }[] | null = null;
function carregarFontes() {
  if (fontes) return fontes;
  try {
    fontes = ([400, 600, 800] as const).map((w) => {
      const b = readFileSync(join(process.cwd(), "src/assets/fonts", `inter-${w}.woff`));
      return { name: "Inter", data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, weight: w, style: "normal" as const };
    });
  } catch { fontes = []; }
  return fontes;
}

/** Nome curto e único na imagem: primeiro nome (+ inicial do sobrenome se repetir). */
function nomesCurtos(s: Semana) {
  const completo = (id: string) => s.nomeDe.get(id) ?? (id.startsWith("D:") ? id.slice(2) : "?");
  const ids = new Set<string>();
  for (const d of s.dias) {
    for (const id of [...d.almoco.ids, ...d.jantar.ids, ...d.folgas.map((f) => f.funcionarioId)]) ids.add(id);
    for (const a of [...d.atribuicoes, ...d.adicionais]) ids.add(a.funcionarioId);
  }
  const primeiro = (id: string) => cap(completo(id).split(" ")[0]);
  const contagem = new Map<string, number>();
  for (const id of ids) contagem.set(primeiro(id), (contagem.get(primeiro(id)) ?? 0) + 1);
  return (id: string) => {
    const partes = completo(id).split(" ");
    let n = primeiro(id);
    if ((contagem.get(n) ?? 0) > 1 && partes[1]) n += ` ${partes[partes.length - 1][0].toUpperCase()}.`;
    if (id.startsWith("D:")) n += " (diarista)";
    else if (s.nomes[id]?.tipo === "OUTRA_LOJA") n += " (outra loja)";
    return n;
  };
}

// ── medidas ─────────────────────────────────────────────────────────────────
const CARD_PAD = 16, CARD_INNER = COL - CARD_PAD * 2;
const HDR_DIA = 52, ROTULO = 30, LINHA = 26, LINHA_PAD = 10, LINHA_GAP = 5;
const TXT = 19, TXT_EQUIPE = 18;

interface LinhaTarefa { desc: string; quem: string; extra: boolean; aviso?: boolean }
interface Bloco { titulo: string; equipe?: string; linhas: LinhaTarefa[] }

/** coluna do nome do tamanho do maior nome do card — sobra mais espaço para a tarefa */
const nomeW = (blocos: Bloco[]) => Math.min(190, Math.max(80, ...blocos.flatMap((b) => b.linhas.map((l) => largura(l.quem, TXT, true) + 12))));

function blocosDoDia(d: Dia, nome: (id: string) => string): Bloco[] {
  const blocos: Bloco[] = [];
  const equipe = (e: { ids: string[]; caixa: string | null }) =>
    e.ids.length ? e.ids.map((id) => `${nome(id)}${id === e.caixa ? " (caixa)" : ""}`).join(", ") : "ninguém escalado";
  const extras = (p: string) => d.adicionais.filter((a) => a.periodo === p)
    .map((a) => ({ desc: a.nome, quem: nome(a.funcionarioId), extra: true, aviso: !!a.aviso }));

  if (d.temAlmoco) {
    const linhasAlmoco: LinhaTarefa[] = [
      ...d.atribuicoes.filter((a) => a.periodo === "ALMOCO").map((a) => ({ desc: `${a.descricao} (início)`, quem: nome(a.funcionarioId), extra: false })),
      ...extras("ALMOCO"),
    ];
    if (linhasAlmoco.length) blocos.push({ titulo: "ALMOÇO", linhas: linhasAlmoco });
  }
  const kids = d.atribuicoes.filter((a) => a.periodo === "JANTAR" && a.tarefaCodigo === "KIDS");
  const fech = d.atribuicoes.filter((a) => a.periodo === "JANTAR" && a.tarefaCodigo !== "KIDS").sort((a, b) => b.peso - a.peso);
  blocos.push({
    titulo: "JANTAR",
    equipe: equipe(d.jantar),
    linhas: [
      ...kids.map((a) => ({ desc: `${a.descricao} (início)`, quem: nome(a.funcionarioId), extra: false })),
      ...extras("JANTAR"),
      ...fech.map((a) => ({ desc: a.descricao, quem: nome(a.funcionarioId), extra: false })),
    ],
  });
  return blocos;
}

const alturaLinha = (l: LinhaTarefa, nw: number) => linhas(l.desc, TXT, CARD_INNER - nw - LINHA_PAD * 2 - (l.extra ? 58 : 0)) * LINHA + LINHA_PAD;
function alturaCard(blocos: Bloco[]) {
  let h = HDR_DIA + CARD_PAD;
  for (const b of blocos) {
    h += ROTULO;
    if (b.equipe !== undefined) h += linhas(`Equipe: ${b.equipe}`, TXT_EQUIPE, CARD_INNER) * 25 + 8;
    if (b.linhas.length === 0) h += LINHA;
    for (const l of b.linhas) h += alturaLinha(l, nomeW(blocos)) + LINHA_GAP;
    h += 8;
  }
  return h + CARD_PAD;
}

// ── componentes ─────────────────────────────────────────────────────────────

function Chip({ texto, fundo, borda, cor }: { texto: string; fundo: string; borda: string; cor: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", height: 34, padding: "0 12px", borderRadius: 8, background: fundo, border: `1.5px solid ${borda}`, color: cor, fontSize: 18, fontWeight: 600 }}>
      {texto}
    </div>
  );
}

function CardDia({ d, blocos, altura, cor }: { d: Dia; blocos: Bloco[]; altura: number; cor: string }) {
  const nw = nomeW(blocos);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: COL, height: altura, background: "white", borderRadius: 14, border: "1.5px solid #E2E8F0", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", height: HDR_DIA, background: cor, padding: `0 ${CARD_PAD}px`, gap: 12 }}>
        <span style={{ fontSize: 24, fontWeight: 800, color: "white" }}>{DOW[dow(d.data)]}</span>
        <span style={{ fontSize: 20, fontWeight: 600, color: "rgba(255,255,255,0.8)" }}>{dm(d.data)}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: `${CARD_PAD}px ${CARD_PAD}px 0` }}>
        {blocos.map((b) => (
          <div key={b.titulo} style={{ display: "flex", flexDirection: "column", marginBottom: 8 }}>
            <span style={{ display: "flex", height: ROTULO, fontSize: 15, fontWeight: 800, color: b.titulo === "ALMOÇO" ? "#B45309" : "#5B21B6", letterSpacing: 1 }}>{b.titulo}</span>
            {b.equipe !== undefined && (
              <div style={{ display: "flex", fontSize: TXT_EQUIPE, color: "#334155", lineHeight: "25px", marginBottom: 8 }}>
                <span style={{ fontWeight: 600, marginRight: 6 }}>Equipe:</span>
                <span style={{ flex: 1 }}>{b.equipe}</span>
              </div>
            )}
            {b.linhas.length === 0 && <span style={{ display: "flex", height: LINHA, fontSize: 17, color: "#94A3B8" }}>Tarefas ainda não distribuídas</span>}
            {b.linhas.map((l, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "center", minHeight: alturaLinha(l, nw), marginBottom: LINHA_GAP,
                padding: `0 ${LINHA_PAD}px`, borderRadius: 8,
                background: l.extra ? "#ECFEFF" : "#F8FAFC", border: `1.5px solid ${l.aviso ? "#F59E0B" : l.extra ? "#A5F3FC" : "#EEF2F6"}`,
              }}>
                {l.extra && (
                  <span style={{ display: "flex", fontSize: 12, fontWeight: 800, color: "white", background: "#0891B2", borderRadius: 5, padding: "2px 6px", marginRight: 8 }}>EXTRA</span>
                )}
                <span style={{ display: "flex", flex: 1, fontSize: TXT, color: "#1E293B", lineHeight: `${LINHA}px` }}>{l.desc}</span>
                <span style={{ display: "flex", justifyContent: "flex-end", width: nw, fontSize: TXT, fontWeight: 800, color: "#0F172A", textAlign: "right" }}>{l.quem}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

// ── imagem ──────────────────────────────────────────────────────────────────

export function imagemEscalaAtendimento(s: Semana, semanaInicio: string, restauranteNome: string) {
  const nome = nomesCurtos(s);

  // almoço por pessoa: dias em que trabalha (verde = caixa)
  const almoco = new Map<string, { dow: number; caixa: boolean }[]>();
  for (const d of s.dias) if (d.temAlmoco) for (const id of d.almoco.ids) {
    almoco.set(id, [...(almoco.get(id) ?? []), { dow: dow(d.data), caixa: id === d.almoco.caixa }]);
  }
  const almocoLista = [...almoco.entries()].map(([id, dias]) => ({ nome: nome(id), dias })).sort((a, b) => a.nome.localeCompare(b.nome));

  // folgas por pessoa
  const folgas = new Map<string, { data: string; motivo: string }[]>();
  for (const d of s.dias) for (const f of d.folgas) folgas.set(f.funcionarioId, [...(folgas.get(f.funcionarioId) ?? []), { data: d.data, motivo: f.motivo }]);
  const folgasLista = [...folgas.entries()].map(([id, dias]) => ({ nome: nome(id), dias })).sort((a, b) => a.nome.localeCompare(b.nome));

  // ── alturas ──
  const TITULO_H = 104;
  const SEC_HDR = 46, PESSOA_NOME = 30, CHIP_LINHA = 40, PESSOA_GAP = 12, SEC_PAD = 18;
  const chipsAltura = (larguras: number[]) => {
    let l = 1, x = 0;
    for (const w of larguras) { if (x + w > COL - SEC_PAD * 2) { l++; x = 0; } x += w + 8; }
    return l * CHIP_LINHA;
  };
  const chipW = (t: string) => largura(t, 18, true) + 28;
  const textoFolga = (f: { data: string; motivo: string }) => `${DOW_CURTO[dow(f.data)]} ${dm(f.data)}${f.motivo !== "Folga" ? ` · ${f.motivo}` : ""}`;
  const alturaAlmoco = SEC_HDR + SEC_PAD + (almocoLista.length
    ? almocoLista.reduce((h, p) => h + PESSOA_NOME + chipsAltura(p.dias.map((x) => chipW(DOW_CURTO[x.dow] + (x.caixa ? " caixa" : "")))) + PESSOA_GAP, 0)
    : 40) + SEC_PAD;
  const alturaFolgas = SEC_HDR + SEC_PAD + (folgasLista.length
    ? folgasLista.reduce((h, p) => h + PESSOA_NOME + chipsAltura(p.dias.map((f) => chipW(textoFolga(f)))) + PESSOA_GAP, 0)
    : 40) + SEC_PAD;
  const topoH = Math.max(alturaAlmoco, alturaFolgas);

  const cards = s.dias.map((d) => { const blocos = blocosDoDia(d, nome); return { d, blocos, altura: alturaCard(blocos) }; });
  const pares: (typeof cards)[] = [];
  for (let i = 0; i < cards.length; i += 2) pares.push(cards.slice(i, i + 2));
  const alturaPar = (p: typeof cards) => Math.max(...p.map((c) => c.altura));
  const cardsH = pares.reduce((h, p) => h + alturaPar(p), 0) + GAP * (pares.length - 1);

  const RODAPE = 40;
  const H = Math.ceil(PAD + TITULO_H + GAP + topoH + GAP + cardsH + RODAPE + PAD);
  const fim = s.semanaFim;

  const Secao = ({ titulo, sub, cor, altura, children }: { titulo: string; sub: string; cor: string; altura: number; children: ReactNode }) => (
    <div style={{ display: "flex", flexDirection: "column", width: COL, height: altura, background: "white", borderRadius: 14, border: "1.5px solid #E2E8F0", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: SEC_HDR, background: cor, padding: `0 ${SEC_PAD}px` }}>
        <span style={{ fontSize: 22, fontWeight: 800, color: "white", letterSpacing: 0.5 }}>{titulo}</span>
        <span style={{ fontSize: 15, fontWeight: 600, color: "rgba(255,255,255,0.85)" }}>{sub}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: SEC_PAD }}>{children}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", width: W, height: H, padding: PAD, background: "#EEF2F7", fontFamily: "Inter" }}>
        {/* Título */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: TITULO_H, background: "#0F172A", borderRadius: 16, padding: "0 28px", marginBottom: GAP }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 34, fontWeight: 800, color: "white" }}>Escala do Atendimento</span>
            <span style={{ fontSize: 19, fontWeight: 400, color: "#CBD5E1", marginTop: 4 }}>{restauranteNome}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: "#94A3B8", letterSpacing: 1 }}>SEMANA</span>
            <span style={{ fontSize: 30, fontWeight: 800, color: "white" }}>{dm(semanaInicio)} a {dm(fim)}</span>
          </div>
        </div>

        {/* Almoço por pessoa + folgas */}
        <div style={{ display: "flex", gap: GAP, marginBottom: GAP }}>
          <Secao titulo="ALMOÇO" sub="seg a sex · verde = caixa" cor="#D97706" altura={topoH}>
            {almocoLista.length === 0 && <span style={{ fontSize: 18, color: "#94A3B8" }}>Ninguém escalado no almoço</span>}
            {almocoLista.map((p) => (
              <div key={p.nome} style={{ display: "flex", flexDirection: "column", marginBottom: PESSOA_GAP }}>
                <span style={{ display: "flex", height: PESSOA_NOME, fontSize: 21, fontWeight: 800, color: "#0F172A" }}>{p.nome}</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {p.dias.map((x) => x.caixa
                    ? <Chip key={x.dow} texto={`${DOW_CURTO[x.dow]} caixa`} fundo="#DCFCE7" borda="#86EFAC" cor="#166534" />
                    : <Chip key={x.dow} texto={DOW_CURTO[x.dow]} fundo="#FFF7ED" borda="#FED7AA" cor="#9A3412" />)}
                </div>
              </div>
            ))}
          </Secao>
          <Secao titulo="FOLGAS" sub="confira o seu dia" cor="#475569" altura={topoH}>
            {folgasLista.length === 0 && <span style={{ fontSize: 18, color: "#94A3B8" }}>Nenhuma folga nesta semana</span>}
            {folgasLista.map((p) => (
              <div key={p.nome} style={{ display: "flex", flexDirection: "column", marginBottom: PESSOA_GAP }}>
                <span style={{ display: "flex", height: PESSOA_NOME, fontSize: 21, fontWeight: 800, color: "#0F172A" }}>{p.nome}</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {p.dias.map((f) => f.motivo === "Folga"
                    ? <Chip key={f.data} texto={textoFolga(f)} fundo="#F1F5F9" borda="#CBD5E1" cor="#334155" />
                    : <Chip key={f.data} texto={textoFolga(f)} fundo="#FEF2F2" borda="#FECACA" cor="#991B1B" />)}
                </div>
              </div>
            ))}
          </Secao>
        </div>

        {/* Dias */}
        <div style={{ display: "flex", flexDirection: "column", gap: GAP }}>
          {pares.map((p) => (
            <div key={p[0].d.data} style={{ display: "flex", gap: GAP, height: alturaPar(p) }}>
              {p.map((c) => <CardDia key={c.d.data} d={c.d} blocos={c.blocos} altura={alturaPar(p)} cor={COR_DIA[(dow(c.d.data) + 6) % 7]} />)}
            </div>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: RODAPE, fontSize: 15, color: "#64748B" }}>
          <span>EXTRA = tarefa adicional da semana · (início) = no começo do turno</span>
          <span>ERP Restaurantes</span>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: carregarFontes(),
      headers: { "Cache-Control": "no-store" },
    },
  );
}
