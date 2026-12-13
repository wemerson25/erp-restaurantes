import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

let migrated = false;

export async function ensurePontoColumns() {
  if (migrated) return;

  await Promise.allSettled([
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HorarioTrabalho" (
        "id"          TEXT PRIMARY KEY,
        "nome"        TEXT NOT NULL,
        "descricao"   TEXT,
        "createdAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `),
    prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "HorarioTrabalhoDia" (
        "id"           TEXT PRIMARY KEY,
        "horarioId"    TEXT NOT NULL,
        "diaSemana"    INTEGER NOT NULL,
        "entrada1"     TEXT,
        "saida1"       TEXT,
        "entrada2"     TEXT,
        "saida2"       TEXT,
        "entrada3"     TEXT,
        "saida3"       TEXT,
        "cargaMinutos" INTEGER NOT NULL DEFAULT 0,
        UNIQUE("horarioId","diaSemana")
      )
    `),
  ]);

  await Promise.allSettled([
    prisma.$executeRawUnsafe(`ALTER TABLE "Funcionario" ADD COLUMN "horarioTrabalhoId" TEXT`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "horasNormais" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "horasFaltas" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "horasNoturnas" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "horasExtraNoturnas" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "carga" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "dsr" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "ajuste" REAL`),
    prisma.$executeRawUnsafe(`ALTER TABLE "RegistroPonto" ADD COLUMN "origemImportacao" TEXT`),
  ]);

  await seedHorarios();

  migrated = true;
}

type DiaSeed = {
  diaSemana: number;
  entrada1?: string; saida1?: string;
  entrada2?: string; saida2?: string;
  entrada3?: string; saida3?: string;
  cargaMinutos: number;
};

async function seedHorarios() {
  const count = await prisma.$queryRawUnsafe<{ c: number }[]>(`SELECT COUNT(*) as c FROM "HorarioTrabalho"`);
  if ((count[0]?.c ?? 0) > 0) return;

  const SEMANA_LONGA: Omit<DiaSeed, "diaSemana"> = {
    entrada1: "11:00", saida1: "14:30", entrada2: "18:00", saida2: "18:30", entrada3: "19:00", saida3: "23:00",
    cargaMinutos: 480,
  };
  const FDS_CURTO: Omit<DiaSeed, "diaSemana"> = {
    entrada1: "17:30", saida1: "18:30", entrada2: "19:00", saida2: "00:00",
    cargaMinutos: 360,
  };
  const horario1Dias: DiaSeed[] = [
    { diaSemana: 1, ...SEMANA_LONGA }, { diaSemana: 2, ...SEMANA_LONGA }, { diaSemana: 3, ...SEMANA_LONGA },
    { diaSemana: 4, ...SEMANA_LONGA }, { diaSemana: 5, ...SEMANA_LONGA },
    { diaSemana: 6, ...FDS_CURTO }, { diaSemana: 0, ...FDS_CURTO },
  ];

  const CAPIM_GROSSO_DIA: Omit<DiaSeed, "diaSemana"> = {
    entrada1: "17:00", saida1: "18:30", entrada2: "19:00", saida2: "00:50",
    cargaMinutos: 440,
  };
  const horario2Dias: DiaSeed[] = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({ diaSemana, ...CAPIM_GROSSO_DIA }));

  await inserirHorario("Horário 1", "Seg-sex 11:00-14:30/18:00-18:30/19:00-23:00 (8h) · Sáb-dom 17:30-18:30/19:00-00:00 (6h)", horario1Dias);
  await inserirHorario("Horário 2 - Capim Grosso", "Todos os dias 17:00-18:30/19:00-00:50 (7h20)", horario2Dias);
}

async function inserirHorario(nome: string, descricao: string, dias: DiaSeed[]) {
  const horarioId = randomUUID();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "HorarioTrabalho" ("id","nome","descricao") VALUES (?,?,?)`,
    horarioId, nome, descricao,
  );
  for (const d of dias) {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "HorarioTrabalhoDia"
        ("id","horarioId","diaSemana","entrada1","saida1","entrada2","saida2","entrada3","saida3","cargaMinutos")
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      randomUUID(), horarioId, d.diaSemana,
      d.entrada1 ?? null, d.saida1 ?? null, d.entrada2 ?? null, d.saida2 ?? null, d.entrada3 ?? null, d.saida3 ?? null,
      d.cargaMinutos,
    );
  }
  return horarioId;
}
