import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@libsql/client", "@prisma/adapter-libsql"],
  // fontes da imagem da escala do atendimento (lidas com readFileSync)
  outputFileTracingIncludes: {
    "/api/escala/atendimento/imagem": ["./src/assets/fonts/**/*"],
  },
};

export default nextConfig;
