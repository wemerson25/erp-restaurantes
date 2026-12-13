import { config } from "dotenv";
config({ path: ".env.local" });
config({ path: ".env" });
import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import { readFileSync } from "fs";

const adapter = new PrismaLibSql({ url: process.env.DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
const prisma = new PrismaClient({ adapter });

const nomes = ["curaçau blue","curaçau triplo sec","vodca smirnoff","whiskey ballantines 8 anos","rum","gin",
  "cachaça","tequila","monin capim limão","monin limão siciliano","monin manga","monin pêssego",
  "whiskey old parr 12 anos","aperol"];

const produtos = await prisma.$queryRawUnsafe(
  `SELECT id, nome, restaurante, quantidadeMinima, metaSemanal FROM "ProdutoEstoque" WHERE ativo=1`
);
const relevantes = produtos.filter(p => nomes.includes(p.nome.toLowerCase().trim()));

console.log("=== HistoricoEstoque (semanas finalizadas) ===");
const histCount = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as c FROM "HistoricoEstoque"`);
console.log("total linhas na tabela HistoricoEstoque (todo o sistema):", histCount[0].c);

console.log("\n=== ContagemSemanal por item (todas as semanas) ===");
const porNome = {};
for (const p of relevantes) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT semanaRef, qtdContada FROM "ContagemSemanal" WHERE produtoId=? ORDER BY semanaRef`,
    p.id
  );
  if (!porNome[p.nome]) porNome[p.nome] = [];
  porNome[p.nome].push({ restaurante: p.restaurante, quantidadeMinima: p.quantidadeMinima, contagens: rows });
}

for (const [nome, instancias] of Object.entries(porNome)) {
  console.log(`\n--- ${nome} ---`);
  for (const inst of instancias) {
    console.log(`  ${inst.restaurante}: ${inst.contagens.length} semanas contadas ->`, inst.contagens.map(c => `${c.semanaRef}=${c.qtdContada}`).join(", "));
  }
}

await prisma.$disconnect();
