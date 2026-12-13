import { prisma } from "./prisma";

const DEFAULT_TEMPLATE_GESTORES =
`🎂 *Aniversário de Colaborador*
_{data}_

{lista}

Aproveite para parabenizá-lo(a)! 🎉

_Mensagem automática — Sistema de RH do Grupo Ykedin_`;

const DEFAULT_TEMPLATE_COLABORADOR =
`🎂 *Feliz Aniversário, {nome}!*

Toda a equipe do Grupo Ykedin deseja um dia muito especial para você! 🎉🎊

_Mensagem automática — Sistema de RH do Grupo Ykedin_`;

let ready = false;

export async function ensureAniversarioNotifConfig() {
  if (ready) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "AniversarioNotifConfig" (
      "id"                  TEXT PRIMARY KEY DEFAULT 'main',
      "ativo"               INTEGER NOT NULL DEFAULT 1,
      "horaDisparo"         TEXT NOT NULL DEFAULT '09:00',
      "templateGestores"    TEXT NOT NULL DEFAULT '',
      "templateColaborador" TEXT NOT NULL DEFAULT '',
      "enviarColaborador"   INTEGER NOT NULL DEFAULT 1,
      "gestorIds"           TEXT NOT NULL DEFAULT '[]',
      "ultimoEnvio"         TEXT
    )
  `);
  await prisma.$executeRawUnsafe(
    `INSERT OR IGNORE INTO "AniversarioNotifConfig"
       (id, ativo, horaDisparo, templateGestores, templateColaborador, enviarColaborador, gestorIds)
     VALUES ('main', 1, '09:00', ?, ?, 1, '[]')`,
    DEFAULT_TEMPLATE_GESTORES,
    DEFAULT_TEMPLATE_COLABORADOR,
  );
  ready = true;
}

export interface AniversarioConfig {
  ativo: boolean;
  horaDisparo: string;
  templateGestores: string;
  templateColaborador: string;
  enviarColaborador: boolean;
  gestorIds: string[];
  ultimoEnvio: string | null;
}

export async function getAniversarioConfig(): Promise<AniversarioConfig> {
  await ensureAniversarioNotifConfig();
  const rows = await prisma.$queryRawUnsafe<{
    ativo: number; horaDisparo: string;
    templateGestores: string; templateColaborador: string;
    enviarColaborador: number; gestorIds: string; ultimoEnvio: string | null;
  }[]>(`SELECT * FROM "AniversarioNotifConfig" WHERE id='main'`);
  const r = rows[0];
  return {
    ativo: r.ativo === 1,
    horaDisparo: r.horaDisparo,
    templateGestores: r.templateGestores || DEFAULT_TEMPLATE_GESTORES,
    templateColaborador: r.templateColaborador || DEFAULT_TEMPLATE_COLABORADOR,
    enviarColaborador: r.enviarColaborador === 1,
    gestorIds: JSON.parse(r.gestorIds ?? "[]"),
    ultimoEnvio: r.ultimoEnvio,
  };
}

export async function updateAniversarioConfig(
  patch: Partial<Omit<AniversarioConfig, "ultimoEnvio">>,
) {
  await ensureAniversarioNotifConfig();
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (patch.ativo !== undefined)               { sets.push(`"ativo"=?`);               vals.push(patch.ativo ? 1 : 0); }
  if (patch.horaDisparo !== undefined)         { sets.push(`"horaDisparo"=?`);         vals.push(patch.horaDisparo); }
  if (patch.templateGestores !== undefined)    { sets.push(`"templateGestores"=?`);    vals.push(patch.templateGestores); }
  if (patch.templateColaborador !== undefined) { sets.push(`"templateColaborador"=?`); vals.push(patch.templateColaborador); }
  if (patch.enviarColaborador !== undefined)   { sets.push(`"enviarColaborador"=?`);   vals.push(patch.enviarColaborador ? 1 : 0); }
  if (patch.gestorIds !== undefined)           { sets.push(`"gestorIds"=?`);           vals.push(JSON.stringify(patch.gestorIds)); }
  if (sets.length === 0) return;
  vals.push("main");
  await prisma.$executeRawUnsafe(
    `UPDATE "AniversarioNotifConfig" SET ${sets.join(",")} WHERE id=?`,
    ...vals,
  );
}

export async function markAniversarioEnviado(dateStr: string) {
  await prisma.$executeRawUnsafe(
    `UPDATE "AniversarioNotifConfig" SET ultimoEnvio=? WHERE id='main'`,
    dateStr,
  );
}
