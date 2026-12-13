import { randomUUID } from "crypto";

export const CAT_ORDER: Record<string, number> = {
  "FEIRA": 1, "VERDURÃO": 2, "DR SHAPE": 3, "ATACADÃO": 4, "MERCADO": 5,
  "VÂNIA": 6, "CLORO E CIA": 7, "BEBIDAS": 8, "OUTROS": 9, "DEPOSITO": 10,
  "PEDRO": 11, "DINE": 12, "CARNES": 13, "LUIZ": 14, "SERTÃO NATURAL": 15,
  "ESTOQUE DE INSUMOS": 16, "PAPELARIA": 17,
};

export type ProdutoSeed = {
  nome: string; categoria: string; unidade: string;
  meta: number; restaurante: string; setor: string;
};

type Item = { nome: string; categoria: string; unidade: string; meta: number };

function b(restaurante: string, setor: string, itens: Item[]): ProdutoSeed[] {
  return itens.map((p) => ({ ...p, restaurante, setor }));
}

const j = "Ykedin Jacobina";
const cg = "Ykedin Capim Grosso";
const dk = "Deck Steakhouse";

// ─── Ykedin Jacobina ──────────────────────────────────────────────────────────

export const JACOBINA: ProdutoSeed[] = [
  ...b(j, "Cozinha", [
    // FEIRA
    { nome:"Laranja",                        categoria:"FEIRA",       unidade:"KG",      meta:1  },
    { nome:"Repolho branco",                 categoria:"FEIRA",       unidade:"UNI",     meta:15 },
    { nome:"Repolho roxo",                   categoria:"FEIRA",       unidade:"UNI",     meta:10 },
    { nome:"Cenoura",                        categoria:"FEIRA",       unidade:"KG",      meta:1  },
    { nome:"Banana da terra",                categoria:"FEIRA",       unidade:"UNI",     meta:12 },
    { nome:"Cebola branca",                  categoria:"FEIRA",       unidade:"KG",      meta:1  },
    { nome:"Tomate maduros e firmes",        categoria:"FEIRA",       unidade:"UNI",     meta:40 },
    { nome:"Batatinha",                      categoria:"FEIRA",       unidade:"UNI",     meta:40 },
    { nome:"Brócolis",                       categoria:"FEIRA",       unidade:"UNI",     meta:8  },
    { nome:"Morango fresco",                 categoria:"FEIRA",       unidade:"KG",      meta:2  },
    // VERDURÃO
    { nome:"Coentro",                        categoria:"VERDURÃO",    unidade:"PÉS",     meta:3  },
    { nome:"Pimentão vermelho",              categoria:"VERDURÃO",    unidade:"UNI",     meta:8  },
    { nome:"Pimentão verde",                 categoria:"VERDURÃO",    unidade:"UNI",     meta:10 },
    { nome:"Alface",                         categoria:"VERDURÃO",    unidade:"PÉS",     meta:3  },
    // DR SHAPE
    { nome:"Castanha",                       categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    { nome:"Castanha triturada",             categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:400 },
    { nome:"Cominho",                        categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    { nome:"Orégano",                        categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    { nome:"Pimenta do reino",               categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    { nome:"Canela em pó",                   categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    { nome:"Lemon pepper",                   categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:200 },
    { nome:"Corante",                        categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:300 },
    // ATACADÃO
    { nome:"Açúcar",                         categoria:"ATACADÃO",    unidade:"UNI",     meta:30 },
    { nome:"Óleo",                           categoria:"ATACADÃO",    unidade:"UNI",     meta:24 },
    { nome:"Farinha de trigo",               categoria:"ATACADÃO",    unidade:"UNI",     meta:15 },
    { nome:"Arroz",                          categoria:"ATACADÃO",    unidade:"UNI",     meta:8  },
    { nome:"Papel toalha",                   categoria:"ATACADÃO",    unidade:"UNI",     meta:24 },
    { nome:"Bombril",                        categoria:"ATACADÃO",    unidade:"UNI",     meta:1  },
    { nome:"Leite",                          categoria:"ATACADÃO",    unidade:"UNI",     meta:20 },
    // MERCADO
    { nome:"Presunto",                       categoria:"MERCADO",     unidade:"UNI",     meta:1  },
    { nome:"Extrato elefante",               categoria:"MERCADO",     unidade:"UNI",     meta:6  },
    { nome:"Maionese",                       categoria:"MERCADO",     unidade:"UNI",     meta:4  },
    { nome:"Café",                           categoria:"MERCADO",     unidade:"UNI",     meta:6  },
    { nome:"Macarrão ninho",                 categoria:"MERCADO",     unidade:"UNI",     meta:5  },
    { nome:"Sorvete",                        categoria:"MERCADO",     unidade:"UNI",     meta:8  },
    { nome:"Ovos",                           categoria:"MERCADO",     unidade:"PLACAS",  meta:2  },
    { nome:"Veja",                           categoria:"MERCADO",     unidade:"UNI",     meta:2  },
    { nome:"Vinagre",                        categoria:"MERCADO",     unidade:"UNI",     meta:2  },
    { nome:"Isqueiro",                       categoria:"MERCADO",     unidade:"UNI",     meta:1  },
    { nome:"Feijão",                         categoria:"MERCADO",     unidade:"UNI",     meta:2  },
    { nome:"Caldo de legumes",               categoria:"MERCADO",     unidade:"UNI",     meta:1  },
    { nome:"Nescal",                         categoria:"MERCADO",     unidade:"UNI",     meta:3  },
    { nome:"Sal",                            categoria:"MERCADO",     unidade:"UNI",     meta:4  },
    { nome:"Caldo de galinha Knorr",         categoria:"MERCADO",     unidade:"TABLETS", meta:12 },
    { nome:"Fermento químico",               categoria:"MERCADO",     unidade:"UNI",     meta:1  },
    // VÂNIA
    { nome:"Embalagem rolinho",              categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Saco de congelamento 1kg",       categoria:"VÂNIA",       unidade:"BOBINA",  meta:2  },
    { nome:"Saco de congelamento 5kg",       categoria:"VÂNIA",       unidade:"BOBINA",  meta:2  },
    { nome:"Calda de chocolate para sorvete",categoria:"VÂNIA",       unidade:"UNI",     meta:1  },
    { nome:"Plástico filme grande",          categoria:"VÂNIA",       unidade:"BOBINA",  meta:1  },
    { nome:"Cereja",                         categoria:"VÂNIA",       unidade:"UNI",     meta:2  },
    { nome:"Bicarbonato de sódio",           categoria:"VÂNIA",       unidade:"UNI",     meta:1  },
    { nome:"Toucas",                         categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Luva P",                         categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Luvas M",                        categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Luvas G",                        categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Luvas GG",                       categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Doce de leite",                  categoria:"VÂNIA",       unidade:"UNI",     meta:2  },
    { nome:"Corante vermelho bordô em pó",   categoria:"VÂNIA",       unidade:"UNI",     meta:2  },
    { nome:"Chocolate em barra",             categoria:"VÂNIA",       unidade:"BARRA",   meta:4  },
    { nome:"Chocolate ao leite em barra",    categoria:"VÂNIA",       unidade:"BARRA",   meta:1  },
    { nome:"Amido de milho",                 categoria:"VÂNIA",       unidade:"KG",      meta:6  },
    { nome:"Essência de baunilha",           categoria:"VÂNIA",       unidade:"UNI",     meta:1  },
    { nome:"Chocolate 70%",                  categoria:"VÂNIA",       unidade:"BARRA",   meta:2  },
    { nome:"Papel manteiga",                 categoria:"VÂNIA",       unidade:"ROLO",    meta:1  },
    { nome:"Saco de confeiteiro",            categoria:"VÂNIA",       unidade:"UNI",     meta:5  },
    { nome:"Açúcar refinado",                categoria:"VÂNIA",       unidade:"UNI",     meta:5  },
    { nome:"Catchup",                        categoria:"VÂNIA",       unidade:"UNI",     meta:1  },
    { nome:"Garfo descartável reforçado",    categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Faca descartável reforçado",     categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Pote de 530ml com tampa",        categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Caneta em gel",                  categoria:"VÂNIA",       unidade:"UNI",     meta:2  },
    // CLORO E CIA
    { nome:"Desengordurante",                categoria:"CLORO E CIA", unidade:"UNI",     meta:1  },
    { nome:"Desincrustante",                 categoria:"CLORO E CIA", unidade:"UNI",     meta:1  },
    { nome:"Fibraço",                        categoria:"CLORO E CIA", unidade:"UNI",     meta:2  },
    // PEDRO
    { nome:"Carne",                          categoria:"PEDRO",       unidade:"KG",      meta:10 },
    { nome:"Berço para shoyu",               categoria:"PEDRO",       unidade:"CAIXA",   meta:1  },
    { nome:"Queijo mussarela da região",     categoria:"PEDRO",       unidade:"BARRA",   meta:2  },
    { nome:"Manteiga",                       categoria:"PEDRO",       unidade:"KG",      meta:6  },
    { nome:"Macarrão Ykedin",                categoria:"PEDRO",       unidade:"UNI",     meta:32 },
    { nome:"Shoyu sachê",                    categoria:"PEDRO",       unidade:"CAIXA",   meta:3  },
    { nome:"Tonkatsu",                       categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Panko",                          categoria:"PEDRO",       unidade:"UNI",     meta:10 },
    { nome:"Shimeji",                        categoria:"PEDRO",       unidade:"PLACAS",  meta:20 },
    { nome:"Alho descascado",                categoria:"PEDRO",       unidade:"PACOTE",  meta:4  },
    { nome:"Óleo de algodão",                categoria:"PEDRO",       unidade:"UNI",     meta:1  },
    { nome:"Óleo de gergelim",               categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Vela de aniversário",            categoria:"PEDRO",       unidade:"UNI",     meta:10 },
    // DINE
    { nome:"Batata palito",                  categoria:"DINE",        unidade:"UNI",     meta:5  },
    { nome:"Peito de frango",                categoria:"DINE",        unidade:"UNI",     meta:10 },
    { nome:"Pote para molho",                categoria:"DINE",        unidade:"CAIXA",   meta:1  },
    // LUIZ
    { nome:"Camarão com casca",              categoria:"LUIZ",        unidade:"KG",      meta:7  },
    { nome:"Pote para balls",                categoria:"LUIZ",        unidade:"PACOTE",  meta:4  },
    { nome:"Lacre Ykedin",                   categoria:"LUIZ",        unidade:"ROLO",    meta:2  },
    { nome:"Sacola craft Ykedin",            categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
    { nome:"Sacola craft Poke",              categoria:"LUIZ",        unidade:"PACOTE",  meta:1  },
    { nome:"Lacre Poke",                     categoria:"LUIZ",        unidade:"ROLO",    meta:1  },
    // PAPELARIA
    { nome:"Etiqueta",                       categoria:"PAPELARIA",   unidade:"UNI",     meta:4  },
    { nome:"Piloto para quadro branco",      categoria:"PAPELARIA",   unidade:"UNI",     meta:2  },
    { nome:"Folha de ofício",                categoria:"PAPELARIA",   unidade:"UNI",     meta:1  },
  ]),

  ...b(j, "Atendimento", [
    // FEIRA
    { nome:"Limão taiti",                    categoria:"FEIRA",       unidade:"KG",      meta:1  },
    { nome:"Abacaxi",                        categoria:"FEIRA",       unidade:"UNI",     meta:0  },
    { nome:"Maracujá",                       categoria:"FEIRA",       unidade:"KG",      meta:0  },
    { nome:"Uva verde",                      categoria:"FEIRA",       unidade:"GRAMAS",  meta:500 },
    { nome:"Morango fresco atend.",          categoria:"FEIRA",       unidade:"PLACAS",  meta:0  },
    // VERDURÃO
    { nome:"Hortelã",                        categoria:"VERDURÃO",    unidade:"PÉS",     meta:3  },
    // DR SHAPE
    { nome:"Canela lasca",                   categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:0  },
    { nome:"Anis estrelado",                 categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:200 },
    // ATACADÃO
    { nome:"Bucha",                          categoria:"ATACADÃO",    unidade:"UNI",     meta:15 },
    { nome:"Água sanitária",                 categoria:"ATACADÃO",    unidade:"UNI",     meta:30 },
    { nome:"Sabão em pó",                    categoria:"ATACADÃO",    unidade:"UNI",     meta:10 },
    { nome:"Detergente",                     categoria:"ATACADÃO",    unidade:"UNI",     meta:20 },
    // MERCADO
    { nome:"Chocolate para café cliente",    categoria:"MERCADO",     unidade:"UNI",     meta:0  },
    { nome:"Cápsula de café",               categoria:"MERCADO",     unidade:"UNI",     meta:15 },
    // VÂNIA
    { nome:"Colher de sobremesa desc.",      categoria:"VÂNIA",       unidade:"PACOTE",  meta:2  },
    { nome:"Prato de sobremesa desc.",       categoria:"VÂNIA",       unidade:"PACOTE",  meta:2  },
    { nome:"Copo descartável",               categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Canudo de suco",                 categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Canudo de drink",                categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Sacola para refri 50x50",        categoria:"VÂNIA",       unidade:"PACOTE",  meta:2  },
    { nome:"Sachê de açúcar",               categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Sachê de sal",                   categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Sachê de adoçante",             categoria:"VÂNIA",       unidade:"CAIXA",   meta:1  },
    { nome:"Palito empacotado",              categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    { nome:"Colher para café",              categoria:"VÂNIA",       unidade:"PACOTE",  meta:1  },
    // CLORO E CIA
    { nome:"Papel higiênico",               categoria:"CLORO E CIA", unidade:"ROLOS",   meta:4  },
    { nome:"Saco de lixo 200L",             categoria:"CLORO E CIA", unidade:"FARDO",   meta:1  },
    { nome:"Saco de lixo 15L",              categoria:"CLORO E CIA", unidade:"FARDO",   meta:1  },
    { nome:"Álcool em gel",                 categoria:"CLORO E CIA", unidade:"LITROS",  meta:1  },
    { nome:"Álcool líquido",                categoria:"CLORO E CIA", unidade:"LITROS",  meta:10 },
    { nome:"Multiuso perfumado",             categoria:"CLORO E CIA", unidade:"UNI",     meta:1  },
    { nome:"Papel toalha banheiro",          categoria:"CLORO E CIA", unidade:"PACOTE",  meta:1  },
    { nome:"Sabonete líquido",              categoria:"CLORO E CIA", unidade:"LITROS",  meta:2  },
    { nome:"Guardanapo mesa",                categoria:"CLORO E CIA", unidade:"CAIXA",   meta:1  },
    { nome:"Inseticida",                     categoria:"CLORO E CIA", unidade:"UNI",     meta:1  },
    // BEBIDAS
    { nome:"Água sem gás",                  categoria:"BEBIDAS",     unidade:"UNI",     meta:48 },
    { nome:"Água com gás",                  categoria:"BEBIDAS",     unidade:"UNI",     meta:48 },
    { nome:"Coca pet 1L",                    categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Coca cola LS 1L",               categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Coca zero pet 1L",              categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Coca lata",                      categoria:"BEBIDAS",     unidade:"UNI",     meta:48 },
    { nome:"Coca zero lata",                categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Fanta laranja lata",            categoria:"BEBIDAS",     unidade:"UNI",     meta:36 },
    { nome:"Kuat lata",                     categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Sprite lata",                   categoria:"BEBIDAS",     unidade:"UNI",     meta:36 },
    { nome:"Schweppes citrus",              categoria:"BEBIDAS",     unidade:"UNI",     meta:36 },
    { nome:"Schweppes tônica",             categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Energético Monster",            categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Del valle uva",                 categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Sprite lemon fresh",            categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Amstel 600ml",                  categoria:"BEBIDAS",     unidade:"UNI",     meta:72 },
    { nome:"Heineken 600ml",                categoria:"BEBIDAS",     unidade:"UNI",     meta:96 },
    { nome:"Heineken long neck",            categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Heineken zero long neck",       categoria:"BEBIDAS",     unidade:"UNI",     meta:24 },
    { nome:"Sakê garrafa",                 categoria:"BEBIDAS",     unidade:"UNI",     meta:1  },
    { nome:"Rum",                            categoria:"BEBIDAS",     unidade:"UNI",     meta:2  },
    { nome:"Aperol",                         categoria:"BEBIDAS",     unidade:"UNI",     meta:2  },
    { nome:"Whiskey Old Parr 12 anos",      categoria:"BEBIDAS",     unidade:"UNI",     meta:2  },
    { nome:"Whiskey Ballantines 8 anos",    categoria:"BEBIDAS",     unidade:"UNI",     meta:1  },
    { nome:"Vodca Smirnoff",                categoria:"BEBIDAS",     unidade:"UNI",     meta:1  },
    { nome:"Gin",                            categoria:"BEBIDAS",     unidade:"UNI",     meta:2  },
    { nome:"Cachaça",                       categoria:"BEBIDAS",     unidade:"UNI",     meta:1  },
    { nome:"Curaçau blue",                 categoria:"BEBIDAS",     unidade:"UNI",     meta:1  },
    { nome:"Espumante demi sec",            categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Espumante moscatel",            categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    { nome:"Espumante brut rosé",          categoria:"BEBIDAS",     unidade:"UNI",     meta:12 },
    // OUTROS
    { nome:"Hashi",                          categoria:"OUTROS",      unidade:"PCT",     meta:0  },
    { nome:"Amora congelada",               categoria:"OUTROS",      unidade:"PCT",     meta:0  },
    { nome:"Framboesa congelada",           categoria:"OUTROS",      unidade:"PCT",     meta:0  },
    { nome:"Morango congelado",             categoria:"OUTROS",      unidade:"PCT",     meta:0  },
    { nome:"Porções de frutas vermelhas",   categoria:"OUTROS",      unidade:"PORÇÃO",  meta:0  },
    { nome:"Porções de morango",            categoria:"OUTROS",      unidade:"PORÇÃO",  meta:0  },
    { nome:"Porções de maracujá",           categoria:"OUTROS",      unidade:"PORÇÃO",  meta:0  },
    { nome:"Porções de abacaxi",            categoria:"OUTROS",      unidade:"PORÇÃO",  meta:0  },
    { nome:"Abacaxi sem porcionar",         categoria:"OUTROS",      unidade:"UNI",     meta:0  },
    { nome:"Maracujá sem porcionar",        categoria:"OUTROS",      unidade:"KG",      meta:0  },
    // PEDRO
    { nome:"Wasabi",                         categoria:"PEDRO",       unidade:"UNI",     meta:1  },
    { nome:"Gengibre em conserva",           categoria:"PEDRO",       unidade:"UNI",     meta:1  },
    { nome:"Espuma de gengibre",             categoria:"PEDRO",       unidade:"UNI",     meta:3  },
    { nome:"Adaptador de hashi",             categoria:"PEDRO",       unidade:"PCT",     meta:2  },
    // DINE
    { nome:"Embalagem de talher (pct com 100)", categoria:"DINE",    unidade:"PCT",     meta:2  },
    // PAPELARIA
    { nome:"Bobina de impressora",           categoria:"PAPELARIA",   unidade:"UNI",     meta:6  },
    { nome:"Bobina de máquina de cartão",   categoria:"PAPELARIA",   unidade:"UNI",     meta:7  },
    { nome:"Piloto",                         categoria:"PAPELARIA",   unidade:"UNI",     meta:4  },
    { nome:"Caneta",                         categoria:"PAPELARIA",   unidade:"UNI",     meta:4  },
    { nome:"Marca texto",                    categoria:"PAPELARIA",   unidade:"UNI",     meta:2  },
    { nome:"Grampo",                         categoria:"PAPELARIA",   unidade:"CAIXA",   meta:1  },
  ]),

  ...b(j, "Sushibar", [
    // FEIRA
    { nome:"Acelga",                         categoria:"FEIRA",       unidade:"UNI",     meta:4  },
    { nome:"Chuchu",                         categoria:"FEIRA",       unidade:"UNI",     meta:20 },
    { nome:"Pepino japonês",                categoria:"FEIRA",       unidade:"UNI",     meta:10 },
    { nome:"Manga",                          categoria:"FEIRA",       unidade:"UNI",     meta:10 },
    { nome:"Maçã verde",                    categoria:"FEIRA",       unidade:"UNI",     meta:15 },
    // VERDURÃO
    { nome:"Cebola roxa",                    categoria:"VERDURÃO",    unidade:"UNI",     meta:20 },
    { nome:"Couve pés",                      categoria:"VERDURÃO",    unidade:"PÉS",     meta:10 },
    { nome:"Couve sacos",                    categoria:"VERDURÃO",    unidade:"SACOS",   meta:10 },
    { nome:"Salsa",                          categoria:"VERDURÃO",    unidade:"PÉS",     meta:1  },
    { nome:"Manjericão",                     categoria:"VERDURÃO",    unidade:"PÉS",     meta:1  },
    { nome:"Cebolinha",                      categoria:"VERDURÃO",    unidade:"PÉS",     meta:15 },
    // DR SHAPE
    { nome:"Chips de banana",               categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:400 },
    { nome:"Chips de batata",               categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:400 },
    { nome:"Chips de mandioca",             categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:400 },
    { nome:"Mix de castanha",               categoria:"DR SHAPE",    unidade:"GRAMAS",  meta:400 },
    // MERCADO
    { nome:"Gengibre",                       categoria:"MERCADO",     unidade:"GRAMAS",  meta:300 },
    { nome:"Azeite",                         categoria:"MERCADO",     unidade:"UNI",     meta:2  },
    { nome:"Pimenta de cheiro",             categoria:"MERCADO",     unidade:"GRAMAS",  meta:200 },
    { nome:"Doritos",                        categoria:"MERCADO",     unidade:"UNI",     meta:5  },
    // VÂNIA
    { nome:"Goiabada em barra",             categoria:"VÂNIA",       unidade:"UNI",     meta:3  },
    // OUTROS
    { nome:"Folha de ouro",                  categoria:"OUTROS",      unidade:"UNI",     meta:1  },
    // PEDRO
    { nome:"Arroz japonês",                 categoria:"PEDRO",       unidade:"UNI",     meta:12 },
    { nome:"Massa de harumaki",             categoria:"PEDRO",       unidade:"UNI",     meta:12 },
    { nome:"Nori",                           categoria:"PEDRO",       unidade:"UNI",     meta:12 },
    { nome:"Pimenta sriracha",              categoria:"PEDRO",       unidade:"UNI",     meta:3  },
    { nome:"Gergelim preto",                categoria:"PEDRO",       unidade:"UNI",     meta:1  },
    { nome:"Gergelim branco",               categoria:"PEDRO",       unidade:"UNI",     meta:1  },
    { nome:"Hondashi",                       categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Rolo de perfex",                categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Glutamato",                      categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Sakê culinário",               categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Vinagre de arroz 20L",          categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Shoyu 20L",                     categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Gás para maçarico",            categoria:"PEDRO",       unidade:"UNI",     meta:2  },
    { nome:"Pimenta biquinho",              categoria:"PEDRO",       unidade:"UNI",     meta:3  },
    { nome:"Geleia de pimenta biquinho",    categoria:"PEDRO",       unidade:"UNI",     meta:3  },
    { nome:"Cream cheese balde",            categoria:"PEDRO",       unidade:"UNI",     meta:10 },
    { nome:"Barca plástica M",             categoria:"PEDRO",       unidade:"UNI",     meta:20 },
    { nome:"Barca plástica G",             categoria:"PEDRO",       unidade:"UNI",     meta:20 },
    // DINE
    { nome:"Embalagem de poke",             categoria:"DINE",        unidade:"CAIXA",   meta:1  },
    { nome:"Embalagem de temaki",           categoria:"DINE",        unidade:"PACOTE",  meta:2  },
    // LUIZ
    { nome:"Camarão sem casca",             categoria:"LUIZ",        unidade:"KG",      meta:30 },
    { nome:"Salmão",                        categoria:"LUIZ",        unidade:"UNI",     meta:28 },
    { nome:"Kani",                           categoria:"LUIZ",        unidade:"UNI",     meta:7  },
    { nome:"Ovas de massago",               categoria:"LUIZ",        unidade:"UNI",     meta:8  },
    { nome:"Peixe branco",                  categoria:"LUIZ",        unidade:"UNI",     meta:3  },
    { nome:"Embalagem de ceviche",          categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
    { nome:"Caixa n1",                      categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
    { nome:"Caixa n2",                      categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
    { nome:"Caixa n3",                      categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
    { nome:"Caixa n4",                      categoria:"LUIZ",        unidade:"PACOTE",  meta:2  },
  ]),
];

// ─── Ykedin Capim Grosso ──────────────────────────────────────────────────────

export const CG: ProdutoSeed[] = [
  ...b(cg, "Cozinha", [
    { nome:"Laranja",                   categoria:"FEIRA",       unidade:"KG",     meta:10  },
    { nome:"Repolho branco",            categoria:"FEIRA",       unidade:"UNI",    meta:10  },
    { nome:"Repolho roxo",              categoria:"FEIRA",       unidade:"UNI",    meta:15  },
    { nome:"Cenoura",                   categoria:"FEIRA",       unidade:"KG",     meta:12  },
    { nome:"Banana da terra",           categoria:"FEIRA",       unidade:"UNI",    meta:12  },
    { nome:"Cebola branca",             categoria:"FEIRA",       unidade:"KG",     meta:10  },
    { nome:"Tomate maduros e firmes",   categoria:"FEIRA",       unidade:"UNI",    meta:40  },
    { nome:"Batatinha",                 categoria:"FEIRA",       unidade:"UNI",    meta:30  },
    { nome:"Brócolis",                  categoria:"FEIRA",       unidade:"UNI",    meta:6   },
    { nome:"Morango fresco",            categoria:"FEIRA",       unidade:"KG",     meta:5   },
    { nome:"Coentro",                   categoria:"VERDURÃO",    unidade:"PÉS",    meta:3   },
    { nome:"Pimentão vermelho",         categoria:"VERDURÃO",    unidade:"UNI",    meta:6   },
    { nome:"Pimentão verde",            categoria:"VERDURÃO",    unidade:"UNI",    meta:8   },
    { nome:"Alface",                    categoria:"VERDURÃO",    unidade:"PÉS",    meta:2   },
    { nome:"Castanha",                  categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Castanha triturada",        categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Cominho",                   categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Orégano",                   categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Pimenta do reino",          categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Canela em pó",              categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Lemon pepper",              categoria:"DR SHAPE",    unidade:"GRAMAS", meta:200 },
    { nome:"Corante",                   categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Açúcar",                    categoria:"ATACADÃO",    unidade:"UNI",    meta:20  },
    { nome:"Óleo",                      categoria:"ATACADÃO",    unidade:"UNI",    meta:12  },
    { nome:"Farinha de trigo",          categoria:"ATACADÃO",    unidade:"UNI",    meta:10  },
    { nome:"Arroz",                     categoria:"ATACADÃO",    unidade:"UNI",    meta:8   },
    { nome:"Papel toalha",              categoria:"ATACADÃO",    unidade:"UNI",    meta:24  },
    { nome:"Bombril",                   categoria:"ATACADÃO",    unidade:"UNI",    meta:1   },
    { nome:"Leite",                     categoria:"ATACADÃO",    unidade:"UNI",    meta:15  },
    { nome:"Presunto",                  categoria:"MERCADO",     unidade:"UNI",    meta:1   },
    { nome:"Extrato elefante",          categoria:"MERCADO",     unidade:"UNI",    meta:4   },
    { nome:"Maionese",                  categoria:"MERCADO",     unidade:"UNI",    meta:4   },
    { nome:"Café",                      categoria:"MERCADO",     unidade:"UNI",    meta:6   },
    { nome:"Macarrão ninho",            categoria:"MERCADO",     unidade:"UNI",    meta:3   },
    { nome:"Sorvete",                   categoria:"MERCADO",     unidade:"UNI",    meta:8   },
    { nome:"Ovos",                      categoria:"MERCADO",     unidade:"PLACAS", meta:2   },
    { nome:"Veja",                      categoria:"MERCADO",     unidade:"UNI",    meta:2   },
    { nome:"Vinagre",                   categoria:"MERCADO",     unidade:"UNI",    meta:2   },
    { nome:"Isqueiro",                  categoria:"MERCADO",     unidade:"UNI",    meta:4   },
    { nome:"Feijão",                    categoria:"MERCADO",     unidade:"UNI",    meta:2   },
    { nome:"Caldo de legumes",          categoria:"MERCADO",     unidade:"UNI",    meta:1   },
    { nome:"Nescal",                    categoria:"MERCADO",     unidade:"UNI",    meta:2   },
    { nome:"Sal",                       categoria:"MERCADO",     unidade:"UNI",    meta:4   },
    { nome:"Caldo de galinha Knorr",    categoria:"MERCADO",     unidade:"UNI",    meta:12  },
    { nome:"Fermento químico",          categoria:"MERCADO",     unidade:"UNI",    meta:1   },
    { nome:"Embalagem rolinho",         categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Saco de congelamento 1kg",  categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Saco de congelamento 5kg",  categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Calda de chocolate para sorvete", categoria:"VÂNIA", unidade:"UNI",    meta:1   },
    { nome:"Plástico filme grande",     categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Cereja",                    categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Bicarbonato de sódio",      categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Toucas",                    categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Luva P",                    categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Luvas M",                   categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Luvas G",                   categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Luvas GG",                  categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Doce de leite",             categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Corante vermelho bordô em pó", categoria:"VÂNIA",    unidade:"UNI",    meta:2   },
    { nome:"Chocolate em barra",        categoria:"VÂNIA",       unidade:"UNI",    meta:4   },
    { nome:"Amido de milho",            categoria:"VÂNIA",       unidade:"UNI",    meta:6   },
    { nome:"Essência de baunilha",      categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Chocolate 70%",             categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Papel manteiga",            categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Saco de confeiteiro",       categoria:"VÂNIA",       unidade:"UNI",    meta:5   },
    { nome:"Açúcar refinado",           categoria:"VÂNIA",       unidade:"UNI",    meta:5   },
    { nome:"Catchup",                   categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Garfo descartável reforçado", categoria:"VÂNIA",     unidade:"UNI",    meta:1   },
    { nome:"Faca descartável reforçado",  categoria:"VÂNIA",     unidade:"UNI",    meta:1   },
    { nome:"Pote de 530ml com tampa",   categoria:"VÂNIA",       unidade:"UNI",    meta:1   },
    { nome:"Caneta em gel",             categoria:"VÂNIA",       unidade:"UNI",    meta:2   },
    { nome:"Desengordurante",           categoria:"CLORO E CIA", unidade:"UNI",    meta:1   },
    { nome:"Desincrustante",            categoria:"CLORO E CIA", unidade:"UNI",    meta:1   },
    { nome:"Fibraço",                   categoria:"CLORO E CIA", unidade:"UNI",    meta:2   },
    { nome:"Carne",                     categoria:"PEDRO",       unidade:"KG",     meta:0   },
    { nome:"Manteiga",                  categoria:"PEDRO",       unidade:"KG",     meta:0   },
    { nome:"Queijo mussarela da região",categoria:"PEDRO",       unidade:"BARRA",  meta:0   },
    { nome:"Macarrão Ykedin",           categoria:"PEDRO",       unidade:"UNI",    meta:10  },
    { nome:"Shoyu sachê",               categoria:"PEDRO",       unidade:"CAIXA",  meta:1   },
    { nome:"Berço para shoyu",          categoria:"PEDRO",       unidade:"CAIXA",  meta:1   },
    { nome:"Tonkatsu",                  categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Panko",                     categoria:"PEDRO",       unidade:"UNI",    meta:6   },
    { nome:"Alho descascado",           categoria:"PEDRO",       unidade:"UNI",    meta:0   },
    { nome:"Óleo de algodão",           categoria:"PEDRO",       unidade:"UNI",    meta:0   },
    { nome:"Óleo de gergelim",          categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Shimeji",                   categoria:"PEDRO",       unidade:"PLACAS", meta:10  },
    { nome:"Batata palito",             categoria:"DINE",        unidade:"UNI",    meta:5   },
    { nome:"Peito de frango",           categoria:"DINE",        unidade:"KG",     meta:10  },
    { nome:"Camarão com casca",         categoria:"LUIZ",        unidade:"KG",     meta:5   },
    { nome:"Pote para balls",           categoria:"LUIZ",        unidade:"PACOTE", meta:4   },
    { nome:"Lacre Ykedin",              categoria:"LUIZ",        unidade:"ROLO",   meta:2   },
    { nome:"Sacola craft Ykedin",       categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
    { nome:"Sacola craft poke",         categoria:"LUIZ",        unidade:"PACOTE", meta:1   },
    { nome:"Lacre Poke",                categoria:"LUIZ",        unidade:"ROLO",   meta:1   },
  ]),

  ...b(cg, "Atendimento", [
    { nome:"Limão taiti",               categoria:"FEIRA",       unidade:"KG",     meta:15   },
    { nome:"Abacaxi",                   categoria:"FEIRA",       unidade:"UNI",    meta:0    },
    { nome:"Maracujá",                  categoria:"FEIRA",       unidade:"KG",     meta:0    },
    { nome:"Uva verde",                 categoria:"FEIRA",       unidade:"GRAMAS", meta:1000 },
    { nome:"Morango fresco atend.",     categoria:"FEIRA",       unidade:"PLACAS", meta:0    },
    { nome:"Hortelã",                   categoria:"VERDURÃO",    unidade:"PÉS",    meta:3    },
    { nome:"Canela lasca",              categoria:"DR SHAPE",    unidade:"GRAMAS", meta:0    },
    { nome:"Albumina",                  categoria:"DR SHAPE",    unidade:"GRAMAS", meta:100  },
    { nome:"Anis estrelado",            categoria:"DR SHAPE",    unidade:"GRAMAS", meta:200  },
    { nome:"Bucha",                     categoria:"ATACADÃO",    unidade:"UNI",    meta:10   },
    { nome:"Água sanitária",            categoria:"ATACADÃO",    unidade:"UNI",    meta:30   },
    { nome:"Sabão em pó",               categoria:"ATACADÃO",    unidade:"UNI",    meta:10   },
    { nome:"Detergente",                categoria:"ATACADÃO",    unidade:"UNI",    meta:20   },
    { nome:"Chocolate para café cliente", categoria:"MERCADO",   unidade:"UNI",    meta:0    },
    { nome:"Cápsula de café",           categoria:"MERCADO",     unidade:"UNI",    meta:15   },
    { nome:"Colher de sobremesa desc.", categoria:"VÂNIA",       unidade:"PACOTE", meta:2    },
    { nome:"Prato de sobremesa desc.",  categoria:"VÂNIA",       unidade:"PACOTE", meta:2    },
    { nome:"Copo descartável",          categoria:"VÂNIA",       unidade:"PACOTE", meta:1    },
    { nome:"Canudo de suco",            categoria:"VÂNIA",       unidade:"PACOTE", meta:1    },
    { nome:"Canudo de drink",           categoria:"VÂNIA",       unidade:"PACOTE", meta:1    },
    { nome:"Sacola para refri 50x50",   categoria:"VÂNIA",       unidade:"PACOTE", meta:2    },
    { nome:"Sachê de açúcar",           categoria:"VÂNIA",       unidade:"CAIXA",  meta:1    },
    { nome:"Sachê de sal",              categoria:"VÂNIA",       unidade:"CAIXA",  meta:1    },
    { nome:"Sachê de adoçante",         categoria:"VÂNIA",       unidade:"CAIXA",  meta:1    },
    { nome:"Palito empacotado",         categoria:"VÂNIA",       unidade:"CAIXA",  meta:1    },
    { nome:"Colher para café",          categoria:"VÂNIA",       unidade:"PACOTE", meta:1    },
    { nome:"Papel higiênico",           categoria:"CLORO E CIA", unidade:"ROLOS",  meta:4    },
    { nome:"Saco de lixo 200L",         categoria:"CLORO E CIA", unidade:"FARDO",  meta:1    },
    { nome:"Saco de lixo 15L",          categoria:"CLORO E CIA", unidade:"FARDO",  meta:1    },
    { nome:"Álcool em gel",             categoria:"CLORO E CIA", unidade:"LITROS", meta:1    },
    { nome:"Álcool líquido",            categoria:"CLORO E CIA", unidade:"LITROS", meta:10   },
    { nome:"Multiuso perfumado",        categoria:"CLORO E CIA", unidade:"UNI",    meta:1    },
    { nome:"Papel toalha banheiro",     categoria:"CLORO E CIA", unidade:"PACOTE", meta:1    },
    { nome:"Sabonete líquido",          categoria:"CLORO E CIA", unidade:"LITROS", meta:2    },
    { nome:"Guardanapo mesa",           categoria:"CLORO E CIA", unidade:"CAIXA",  meta:1    },
    { nome:"Inseticida",                categoria:"CLORO E CIA", unidade:"UNI",    meta:1    },
    { nome:"Água sem gás",              categoria:"BEBIDAS",     unidade:"UNI",    meta:36   },
    { nome:"Água com gás",              categoria:"BEBIDAS",     unidade:"UNI",    meta:36   },
    { nome:"Coca pet 1L",               categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Coca cola LS 1L",           categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Coca zero pet 1L",          categoria:"BEBIDAS",     unidade:"UNI",    meta:0    },
    { nome:"Coca lata",                 categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Coca zero lata",            categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Fanta laranja lata",        categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Kuat lata",                 categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Sprite lata",               categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Schweppes citrus",          categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Schweppes tônica",          categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Energético Monster",        categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Del valle uva",             categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Sprite lemon fresh",        categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Amstel 600ml",              categoria:"BEBIDAS",     unidade:"UNI",    meta:50   },
    { nome:"Heineken 600ml",            categoria:"BEBIDAS",     unidade:"UNI",    meta:50   },
    { nome:"Heineken long neck",        categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Heineken zero long neck",   categoria:"BEBIDAS",     unidade:"UNI",    meta:24   },
    { nome:"Sakê garrafa",              categoria:"BEBIDAS",     unidade:"UNI",    meta:3    },
    { nome:"Rum",                       categoria:"BEBIDAS",     unidade:"UNI",    meta:2    },
    { nome:"Aperol",                    categoria:"BEBIDAS",     unidade:"UNI",    meta:2    },
    { nome:"Whiskey Old Parr 12 anos",  categoria:"BEBIDAS",     unidade:"UNI",    meta:2    },
    { nome:"Whiskey Ballantines 8 anos",categoria:"BEBIDAS",     unidade:"UNI",    meta:1    },
    { nome:"Vodca Smirnoff",            categoria:"BEBIDAS",     unidade:"UNI",    meta:1    },
    { nome:"Gin",                       categoria:"BEBIDAS",     unidade:"UNI",    meta:2    },
    { nome:"Cachaça",                   categoria:"BEBIDAS",     unidade:"UNI",    meta:1    },
    { nome:"Curaçau blue",              categoria:"BEBIDAS",     unidade:"UNI",    meta:1    },
    { nome:"Espumante demi sec",        categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Espumante moscatel",        categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Espumante brut rosé",       categoria:"BEBIDAS",     unidade:"UNI",    meta:12   },
    { nome:"Hashi",                     categoria:"OUTROS",      unidade:"PCT",    meta:0    },
    { nome:"Embalagem de talher (c/100)",categoria:"OUTROS",     unidade:"PCT",    meta:0    },
    { nome:"Espuma de gengibre",        categoria:"OUTROS",      unidade:"UNI",    meta:0    },
    { nome:"Amora congelada",           categoria:"OUTROS",      unidade:"PCT",    meta:2    },
    { nome:"Framboesa congelada",       categoria:"OUTROS",      unidade:"PCT",    meta:2    },
    { nome:"Morango congelado",         categoria:"OUTROS",      unidade:"PCT",    meta:10   },
    { nome:"Porções de frutas vermelhas",categoria:"OUTROS",     unidade:"PORÇÃO", meta:0    },
    { nome:"Porções de morango",        categoria:"OUTROS",      unidade:"PORÇÃO", meta:0    },
    { nome:"Adaptador de hashi",        categoria:"PEDRO",       unidade:"PCT",    meta:0    },
    { nome:"Wasabi",                    categoria:"PEDRO",       unidade:"UNI",    meta:1    },
    { nome:"Gengibre em conserva",      categoria:"PEDRO",       unidade:"UNI",    meta:1    },
  ]),

  ...b(cg, "Sushibar", [
    { nome:"Acelga",                    categoria:"FEIRA",       unidade:"UNI",    meta:4   },
    { nome:"Chuchu",                    categoria:"FEIRA",       unidade:"UNI",    meta:20  },
    { nome:"Pepino japonês",            categoria:"FEIRA",       unidade:"UNI",    meta:10  },
    { nome:"Manga",                     categoria:"FEIRA",       unidade:"UNI",    meta:10  },
    { nome:"Maçã verde",                categoria:"FEIRA",       unidade:"UNI",    meta:15  },
    { nome:"Cebola roxa",               categoria:"VERDURÃO",    unidade:"UNI",    meta:10  },
    { nome:"Couve pés",                 categoria:"VERDURÃO",    unidade:"PÉS",    meta:10  },
    { nome:"Couve sacos",               categoria:"VERDURÃO",    unidade:"SACOS",  meta:10  },
    { nome:"Salsa",                     categoria:"VERDURÃO",    unidade:"PÉS",    meta:1   },
    { nome:"Manjericão",                categoria:"VERDURÃO",    unidade:"PÉS",    meta:1   },
    { nome:"Cebolinha",                 categoria:"VERDURÃO",    unidade:"PÉS",    meta:15  },
    { nome:"Chips de banana",           categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Chips de batata",           categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Chips de mandioca",         categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Mix de castanha",           categoria:"DR SHAPE",    unidade:"GRAMAS", meta:300 },
    { nome:"Gengibre",                  categoria:"MERCADO",     unidade:"GRAMAS", meta:300 },
    { nome:"Azeite",                    categoria:"MERCADO",     unidade:"UNI",    meta:2   },
    { nome:"Pimenta de cheiro",         categoria:"MERCADO",     unidade:"GRAMAS", meta:200 },
    { nome:"Goiabada em barra",         categoria:"VÂNIA",       unidade:"UNI",    meta:3   },
    { nome:"Folha de ouro",             categoria:"OUTROS",      unidade:"UNI",    meta:1   },
    { nome:"Queijo mussarela sushi",    categoria:"PEDRO",       unidade:"BARRA",  meta:0   },
    { nome:"Arroz japonês",             categoria:"PEDRO",       unidade:"UNI",    meta:2   },
    { nome:"Massa de harumaki",         categoria:"PEDRO",       unidade:"UNI",    meta:10  },
    { nome:"Nori",                      categoria:"PEDRO",       unidade:"UNI",    meta:6   },
    { nome:"Pimenta sriracha",          categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Gergelim preto",            categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Gergelim branco",           categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Hondashi",                  categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Rolo de perfex",            categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Glutamato",                 categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Sakê culinário",            categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Vinagre de arroz 20L",      categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Shoyu 20L",                 categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Gás para maçarico",         categoria:"PEDRO",       unidade:"UNI",    meta:2   },
    { nome:"Pimenta biquinho",          categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Geleia de pimenta biquinho",categoria:"PEDRO",       unidade:"UNI",    meta:1   },
    { nome:"Cream cheese",              categoria:"PEDRO",       unidade:"UNI",    meta:7   },
    { nome:"Barca plástica M",          categoria:"PEDRO",       unidade:"UNI",    meta:0   },
    { nome:"Barca plástica G",          categoria:"PEDRO",       unidade:"UNI",    meta:0   },
    { nome:"Embalagem de poke",         categoria:"PEDRO",       unidade:"CAIXA",  meta:0   },
    { nome:"Doritos",                   categoria:"DINE",        unidade:"UNI",    meta:5   },
    { nome:"Camarão sem casca",         categoria:"LUIZ",        unidade:"KG",     meta:15  },
    { nome:"Salmão",                    categoria:"LUIZ",        unidade:"UNI",    meta:17  },
    { nome:"Kani",                      categoria:"LUIZ",        unidade:"UNI",    meta:7   },
    { nome:"Ovas de massago",           categoria:"LUIZ",        unidade:"UNI",    meta:2   },
    { nome:"Peixe branco",              categoria:"LUIZ",        unidade:"UNI",    meta:2   },
    { nome:"Embalagem de temaki",       categoria:"LUIZ",        unidade:"PACOTE", meta:3   },
    { nome:"Embalagem de ceviche",      categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
    { nome:"Caixa n1",                  categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
    { nome:"Caixa n2",                  categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
    { nome:"Caixa n3",                  categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
    { nome:"Caixa n4",                  categoria:"LUIZ",        unidade:"PACOTE", meta:2   },
  ]),
];

// ─── Deck Steakhouse ──────────────────────────────────────────────────────────

export const DECK: ProdutoSeed[] = [
  ...b(dk, "Cozinha", [
    // FEIRA
    { nome:"Alface americano",            categoria:"FEIRA",          unidade:"PÉS",    meta:20  },
    { nome:"Alho",                        categoria:"FEIRA",          unidade:"KG",     meta:2   },
    { nome:"Banana da terra",             categoria:"FEIRA",          unidade:"UNI",    meta:24  },
    { nome:"Batata doce branca",          categoria:"FEIRA",          unidade:"KG",     meta:1   },
    { nome:"Batata doce roxa",            categoria:"FEIRA",          unidade:"KG",     meta:2   },
    { nome:"Batatinha",                   categoria:"FEIRA",          unidade:"KG",     meta:50  },
    { nome:"Brócolis",                    categoria:"FEIRA",          unidade:"KG",     meta:8   },
    { nome:"Cebola branca",               categoria:"FEIRA",          unidade:"KG",     meta:1   },
    { nome:"Cebola roxa",                 categoria:"FEIRA",          unidade:"KG",     meta:3   },
    { nome:"Cebolinha",                   categoria:"FEIRA",          unidade:"PÉS",    meta:4   },
    { nome:"Coentro",                     categoria:"FEIRA",          unidade:"PÉS",    meta:5   },
    { nome:"Hortelã",                     categoria:"FEIRA",          unidade:"PÉS",    meta:4   },
    { nome:"Laranja",                     categoria:"FEIRA",          unidade:"KG",     meta:6   },
    { nome:"Pimentão verde",              categoria:"FEIRA",          unidade:"KG",     meta:3   },
    { nome:"Pimentão vermelho",           categoria:"FEIRA",          unidade:"KG",     meta:3   },
    { nome:"Salsa",                       categoria:"FEIRA",          unidade:"PÉS",    meta:6   },
    { nome:"Tomate",                      categoria:"FEIRA",          unidade:"KG",     meta:3   },
    { nome:"Tomate cereja",               categoria:"FEIRA",          unidade:"BANDEJA",meta:1   },
    { nome:"Limão taiti",                 categoria:"FEIRA",          unidade:"KG",     meta:1   },
    { nome:"Morango fresco",              categoria:"FEIRA",          unidade:"KG",     meta:5   },
    // VERDURÃO
    { nome:"Rúcula",                      categoria:"VERDURÃO",       unidade:"PÉS",    meta:0   },
    // SERTÃO NATURAL
    { nome:"Alho em pó",                  categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:300  },
    { nome:"Canela em pó",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:50   },
    { nome:"Lemon pepper",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:1500 },
    { nome:"Louro em folhas",             categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:30   },
    { nome:"Pimenta rosa",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:200  },
    { nome:"Cúrcuma pura",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:400  },
    { nome:"Páprica picante",             categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:400  },
    { nome:"Páprica doce",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:200  },
    { nome:"Pimenta do reino moída",      categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:100  },
    { nome:"Orégano",                     categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:100  },
    // MERCADO
    { nome:"Açúcar mascavo",              categoria:"MERCADO",        unidade:"PACOTE", meta:2   },
    { nome:"Açúcar cristal",              categoria:"MERCADO",        unidade:"UNI",    meta:3   },
    { nome:"Biscoito maisena",            categoria:"MERCADO",        unidade:"PACOTE", meta:1   },
    { nome:"Sorvete de creme",            categoria:"MERCADO",        unidade:"UNI",    meta:8   },
    { nome:"Café",                        categoria:"MERCADO",        unidade:"UNI",    meta:2   },
    { nome:"Farinha de rosca",            categoria:"MERCADO",        unidade:"UNI",    meta:4   },
    { nome:"Extrato de tomate elefante",  categoria:"MERCADO",        unidade:"UNI",    meta:2   },
    { nome:"Macarrão fettucine",          categoria:"MERCADO",        unidade:"UNI",    meta:8   },
    { nome:"Sal",                         categoria:"MERCADO",        unidade:"UNI",    meta:1   },
    { nome:"Azeite de oliva",             categoria:"MERCADO",        unidade:"LITROS", meta:1   },
    { nome:"Farinha de mandioca branca",  categoria:"MERCADO",        unidade:"UNI",    meta:2   },
    { nome:"Nescal",                      categoria:"MERCADO",        unidade:"UNI",    meta:0   },
    { nome:"Calabresa",                   categoria:"MERCADO",        unidade:"UNI",    meta:4   },
    { nome:"Queijo estepe",               categoria:"MERCADO",        unidade:"GRAMAS", meta:200 },
    { nome:"Vinho Chardonnay",            categoria:"MERCADO",        unidade:"UNI",    meta:1   },
    { nome:"Ovos",                        categoria:"MERCADO",        unidade:"PLACA",  meta:4   },
    { nome:"Isqueiro",                    categoria:"MERCADO",        unidade:"UNI",    meta:2   },
    { nome:"Alecrim seco",                categoria:"MERCADO",        unidade:"UNI",    meta:9   },
    // VÂNIA
    { nome:"Açúcar impalpável",           categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Base para chantilly",         categoria:"VÂNIA",          unidade:"UNI",    meta:3   },
    { nome:"Chocolate em pó 50%",         categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Chocolate meio amargo barra", categoria:"VÂNIA",          unidade:"BARRA",  meta:2   },
    { nome:"Cobertura de chocolate",      categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Cobertura de morango",        categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Doce de leite",               categoria:"VÂNIA",          unidade:"UNI",    meta:3   },
    { nome:"Essência de baunilha",        categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Farofa crocante amendoim",    categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Ganache meio amargo",         categoria:"VÂNIA",          unidade:"UNI",    meta:3   },
    { nome:"Açúcar refinado",             categoria:"VÂNIA",          unidade:"UNI",    meta:5   },
    { nome:"Fermento químico",            categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Toucas",                      categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Garfo descartável reforçado", categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Faca descartável reforçado",  categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Saco de congelamento 1kg",    categoria:"VÂNIA",          unidade:"BOBINA", meta:2   },
    { nome:"Saco de congelamento 3kg",    categoria:"VÂNIA",          unidade:"BOBINA", meta:1   },
    { nome:"Saco de congelamento 5kg",    categoria:"VÂNIA",          unidade:"BOBINA", meta:2   },
    { nome:"Luva G",                      categoria:"VÂNIA",          unidade:"CAIXA",  meta:3   },
    { nome:"Palito de picolé",            categoria:"VÂNIA",          unidade:"PACOTE", meta:2   },
    { nome:"Papel alumínio",              categoria:"VÂNIA",          unidade:"ROLO",   meta:2   },
    { nome:"Plástico filme",              categoria:"VÂNIA",          unidade:"BOBINA", meta:0   },
    { nome:"Pote de 500g com tampa",      categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Tampa de pote acompanhamento",categoria:"VÂNIA",          unidade:"PACOTE", meta:2   },
    { nome:"Ovo maltine chocolate crocante", categoria:"VÂNIA",       unidade:"PACOTE", meta:1   },
    // ATACADÃO
    { nome:"Farinha de trigo",            categoria:"ATACADÃO",       unidade:"UNI",    meta:8   },
    { nome:"Feijão preto",                categoria:"ATACADÃO",       unidade:"UNI",    meta:4   },
    { nome:"Leite integral",              categoria:"ATACADÃO",       unidade:"UNI",    meta:10  },
    { nome:"Arroz",                       categoria:"ATACADÃO",       unidade:"UNI",    meta:5   },
    { nome:"Óleo de soja",                categoria:"ATACADÃO",       unidade:"UNI",    meta:7   },
    { nome:"Vinagre de álcool",           categoria:"ATACADÃO",       unidade:"UNI",    meta:2   },
    { nome:"Papel toalha",                categoria:"ATACADÃO",       unidade:"UNI",    meta:12  },
    { nome:"Detergente",                  categoria:"ATACADÃO",       unidade:"UNI",    meta:20  },
    { nome:"Água sanitária",              categoria:"ATACADÃO",       unidade:"UNI",    meta:10  },
    { nome:"Bucha",                       categoria:"ATACADÃO",       unidade:"UNI",    meta:12  },
    { nome:"Bombril",                     categoria:"ATACADÃO",       unidade:"UNI",    meta:3   },
    { nome:"Sabão em pó",                 categoria:"ATACADÃO",       unidade:"UNI",    meta:10  },
    // CLORO E CIA
    { nome:"Fibraço",                     categoria:"CLORO E CIA",    unidade:"UNI",    meta:2   },
    { nome:"Detergente alcalino",         categoria:"CLORO E CIA",    unidade:"UNI",    meta:2   },
    { nome:"Limpa alumínio",              categoria:"CLORO E CIA",    unidade:"UNI",    meta:1   },
    // DINE
    { nome:"Bacon manta",                 categoria:"DINE",           unidade:"UNI",    meta:6   },
    { nome:"Picles",                      categoria:"DINE",           unidade:"UNI",    meta:1   },
    { nome:"Sobrepaleta suína",           categoria:"DINE",           unidade:"KG",     meta:20  },
    { nome:"Costela suína",               categoria:"DINE",           unidade:"KG",     meta:0   },
    { nome:"Sobrecoxa",                   categoria:"DINE",           unidade:"KG",     meta:8   },
    { nome:"Peito de frango",             categoria:"DINE",           unidade:"KG",     meta:24  },
    { nome:"Batata canoa",                categoria:"DINE",           unidade:"UNI",    meta:30  },
    { nome:"Batata Johny's",              categoria:"DINE",           unidade:"UNI",    meta:4   },
    { nome:"Bacon fatiado",               categoria:"DINE",           unidade:"KG",     meta:4   },
    { nome:"Pote P molho",                categoria:"DINE",           unidade:"CAIXA",  meta:1   },
    // CARNES
    { nome:"Baby beef",                   categoria:"CARNES",         unidade:"UNI",    meta:25  },
    { nome:"Bife ancho",                  categoria:"CARNES",         unidade:"UNI",    meta:25  },
    { nome:"Maminha",                     categoria:"CARNES",         unidade:"UNI",    meta:15  },
    { nome:"Carne moída",                 categoria:"CARNES",         unidade:"KG",     meta:39  },
    { nome:"Picanha",                     categoria:"CARNES",         unidade:"UNI",    meta:15  },
    { nome:"Prime rib",                   categoria:"CARNES",         unidade:"UNI",    meta:12  },
    { nome:"Short rib",                   categoria:"CARNES",         unidade:"UNI",    meta:12  },
    { nome:"Flat iron",                   categoria:"CARNES",         unidade:"UNI",    meta:15  },
    // PEDRO
    { nome:"Creme culinário",             categoria:"PEDRO",          unidade:"UNI",    meta:10  },
    { nome:"Geleia de morango",           categoria:"PEDRO",          unidade:"UNI",    meta:1   },
    { nome:"Nutella",                     categoria:"PEDRO",          unidade:"UNI",    meta:4   },
    { nome:"Sachê de catchup",            categoria:"PEDRO",          unidade:"CAIXA",  meta:4   },
    { nome:"Molho Barbecue",              categoria:"PEDRO",          unidade:"UNI",    meta:7   },
    { nome:"Molho Chipotle",              categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Molho Sweet Chilli",          categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Molho Baconaise",             categoria:"PEDRO",          unidade:"UNI",    meta:7   },
    { nome:"Molho Ranch",                 categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Molho Maionese temperada",    categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Molho Caesar",                categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Honey Mustard",               categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Manteiga",                    categoria:"PEDRO",          unidade:"KG",     meta:6   },
    { nome:"Cream cheese",                categoria:"PEDRO",          unidade:"UNI",    meta:11  },
    { nome:"Parmesão",                    categoria:"PEDRO",          unidade:"KG",     meta:6   },
    { nome:"Mussarela de búfala",         categoria:"PEDRO",          unidade:"BARRA",  meta:2   },
    { nome:"Cheddar",                     categoria:"PEDRO",          unidade:"PACOTE", meta:5   },
    { nome:"Queijo coalho",               categoria:"PEDRO",          unidade:"KG",     meta:3   },
    { nome:"Queijo prato",                categoria:"PEDRO",          unidade:"KG",     meta:2   },
    { nome:"Prato Pollemgui",             categoria:"PEDRO",          unidade:"PACOTE", meta:4   },
    { nome:"Queijo mussarela da região",  categoria:"PEDRO",          unidade:"BARRA",  meta:1   },
    { nome:"Farinha panko",               categoria:"PEDRO",          unidade:"UNI",    meta:4   },
    { nome:"Cogumelo champignon",         categoria:"PEDRO",          unidade:"PLACAS", meta:9   },
    { nome:"Papel hambúrguer Deck",       categoria:"PEDRO",          unidade:"PACOTE", meta:1   },
    { nome:"Papel hambúrguer Johny's",    categoria:"PEDRO",          unidade:"PACOTE", meta:1   },
    { nome:"Embalagem de fritas Johny's", categoria:"PEDRO",          unidade:"PACOTE", meta:1   },
    { nome:"Palmito inteiro",             categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Óleo composto",               categoria:"PEDRO",          unidade:"UNI",    meta:3   },
    { nome:"Óleo de algodão",             categoria:"PEDRO",          unidade:"BALDE",  meta:5   },
    { nome:"Tomate pelado",               categoria:"PEDRO",          unidade:"UNI",    meta:2   },
    { nome:"Perfex",                      categoria:"PEDRO",          unidade:"ROLO",   meta:2   },
    { nome:"Pimenta sriracha",            categoria:"PEDRO",          unidade:"UNI",    meta:1   },
    { nome:"Pimenta biquinho",            categoria:"PEDRO",          unidade:"UNI",    meta:1   },
    { nome:"Tempero Birds",               categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Tempero Pork",                categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Tempero Parrilla",            categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Tempero Parrilla Defumada",   categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Tempero Mexican Chili",       categoria:"PEDRO",          unidade:"UNI",    meta:5   },
    { nome:"Tempero Garlic Onion",        categoria:"PEDRO",          unidade:"UNI",    meta:4   },
    { nome:"Tempero Cajun",               categoria:"PEDRO",          unidade:"UNI",    meta:4   },
    { nome:"Tempero NY Steak",            categoria:"PEDRO",          unidade:"UNI",    meta:4   },
    { nome:"Avocado",                     categoria:"PEDRO",          unidade:"PACOTE", meta:2   },
    { nome:"Jalapeno",                    categoria:"PEDRO",          unidade:"PACOTE", meta:1   },
    { nome:"Tortillas chips",             categoria:"PEDRO",          unidade:"PACOTE", meta:3   },
    { nome:"Tortillas milho n6",          categoria:"PEDRO",          unidade:"PACOTE", meta:1   },
    { nome:"Tortillas n6",                categoria:"PEDRO",          unidade:"PACOTE", meta:2   },
    { nome:"Tortillas n10",               categoria:"PEDRO",          unidade:"PACOTE", meta:5   },
    { nome:"Tortillas n12",               categoria:"PEDRO",          unidade:"PACOTE", meta:5   },
    { nome:"Vela de aniversário",         categoria:"PEDRO",          unidade:"UNIDADE",meta:10  },
    { nome:"Gás G",                       categoria:"PEDRO",          unidade:"UNI",    meta:1   },
    // LUIZ (embalagens)
    { nome:"Lacre Deck",                  categoria:"LUIZ",           unidade:"ROLO",   meta:1   },
    { nome:"Embalagem de hambúrguer",     categoria:"LUIZ",           unidade:"PACOTE", meta:4   },
    { nome:"Embalagem de fritas",         categoria:"LUIZ",           unidade:"PACOTE", meta:2   },
    { nome:"Suporte taco",                categoria:"LUIZ",           unidade:"PACOTE", meta:3   },
    { nome:"Embalagem de cheesecake",     categoria:"LUIZ",           unidade:"PACOTE", meta:1   },
    { nome:"Pote médio",                  categoria:"LUIZ",           unidade:"PACOTE", meta:6   },
    { nome:"Pote grande",                 categoria:"LUIZ",           unidade:"PACOTE", meta:7   },
    { nome:"Tampa de pote médio",         categoria:"LUIZ",           unidade:"PACOTE", meta:8   },
    { nome:"Sacola craft Deck",           categoria:"LUIZ",           unidade:"PACOTE", meta:2   },
    { nome:"Sacola craft Johny's",        categoria:"LUIZ",           unidade:"PACOTE", meta:2   },
    { nome:"Lacre Johny's",               categoria:"LUIZ",           unidade:"ROLO",   meta:1   },
    { nome:"Caixa grande",                categoria:"LUIZ",           unidade:"PACOTE", meta:3   },
    { nome:"Caixa pequena",               categoria:"LUIZ",           unidade:"PACOTE", meta:3   },
  ]),

  ...b(dk, "Bar", [
    // FEIRA
    { nome:"Morango fresco",              categoria:"FEIRA",          unidade:"KG",     meta:5   },
    { nome:"Abacaxi",                     categoria:"FEIRA",          unidade:"UNI",    meta:0   },
    { nome:"Gengibre",                    categoria:"FEIRA",          unidade:"GRAMAS", meta:400 },
    { nome:"Hortelã",                     categoria:"FEIRA",          unidade:"PÉS",    meta:4   },
    { nome:"Manga",                       categoria:"FEIRA",          unidade:"UNI",    meta:0   },
    { nome:"Maracujá",                    categoria:"FEIRA",          unidade:"KG",     meta:0   },
    { nome:"Limão taiti",                 categoria:"FEIRA",          unidade:"KG",     meta:1   },
    // SERTÃO NATURAL
    { nome:"Anis estrelado",              categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:100 },
    { nome:"Zimbro",                      categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:100 },
    { nome:"Pimenta rosa",                categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:200 },
    { nome:"Limão desidratado",           categoria:"SERTÃO NATURAL", unidade:"GRAMAS", meta:100 },
    // MERCADO
    { nome:"Sorvete de creme",            categoria:"MERCADO",        unidade:"UNI",    meta:8   },
    { nome:"Sorvete de chocolate Chicabom",categoria:"MERCADO",       unidade:"UNI",    meta:4   },
    { nome:"Limão siciliano",             categoria:"MERCADO",        unidade:"KG",     meta:6   },
    { nome:"Leite condensado",            categoria:"MERCADO",        unidade:"UNI",    meta:6   },
    { nome:"Mel",                         categoria:"MERCADO",        unidade:"UNI",    meta:1   },
    { nome:"Leite de coco",               categoria:"MERCADO",        unidade:"UNI",    meta:1   },
    // VÂNIA
    { nome:"Cobertura de chocolate",      categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Cobertura de morango",        categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Cobertura de caramelo",       categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    { nome:"Base para chantilly",         categoria:"VÂNIA",          unidade:"UNI",    meta:3   },
    { nome:"Canudo empacotado de suco",   categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Canudo empacotado de milkshake",categoria:"VÂNIA",        unidade:"PACOTE", meta:1   },
    { nome:"Canudo empacotado de drink",  categoria:"VÂNIA",          unidade:"PACOTE", meta:1   },
    { nome:"Essência de baunilha",        categoria:"VÂNIA",          unidade:"UNI",    meta:1   },
    // BEBIDAS
    { nome:"Água sem gás",                categoria:"BEBIDAS",        unidade:"UNI",    meta:60  },
    { nome:"Água com gás",                categoria:"BEBIDAS",        unidade:"UNI",    meta:60  },
    { nome:"Coca pet 1L",                 categoria:"BEBIDAS",        unidade:"UNI",    meta:36  },
    { nome:"Coca cola LS 1L",             categoria:"BEBIDAS",        unidade:"UNI",    meta:36  },
    { nome:"Coca zero pet 1L",            categoria:"BEBIDAS",        unidade:"UNI",    meta:36  },
    { nome:"Coca lata",                   categoria:"BEBIDAS",        unidade:"UNI",    meta:48  },
    { nome:"Coca zero lata",              categoria:"BEBIDAS",        unidade:"UNI",    meta:48  },
    { nome:"Fanta laranja lata",          categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Kuat lata",                   categoria:"BEBIDAS",        unidade:"UNI",    meta:6   },
    { nome:"Sprite lata",                 categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Schweppes citrus",            categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Schweppes tônica",            categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Energético Monster",          categoria:"BEBIDAS",        unidade:"UNI",    meta:12  },
    { nome:"Del valle uva",               categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Sprite lemon fresh",          categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"H2O Limão",                   categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"H2O Limoneto",                categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Pepsi",                       categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Pepsi black",                 categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Guaraná lata",                categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Guaraná zero lata",           categoria:"BEBIDAS",        unidade:"UNI",    meta:18  },
    { nome:"Amstel 600ml",                categoria:"BEBIDAS",        unidade:"UNI",    meta:72  },
    { nome:"Heineken 600ml",              categoria:"BEBIDAS",        unidade:"UNI",    meta:140 },
    { nome:"Heineken long neck",          categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Heineken zero long neck",     categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Corona long neck",            categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Corona cero long neck",       categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Stella long neck",            categoria:"BEBIDAS",        unidade:"UNI",    meta:24  },
    { nome:"Whiskey Old Parr 12 anos",    categoria:"BEBIDAS",        unidade:"UNI",    meta:1   },
    { nome:"Whiskey Ballantines 8 anos",  categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Vodca Smirnoff",              categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Rum",                         categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Tequila",                     categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Gin",                         categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Cachaça",                     categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Curaçau blue",                categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Curaçau triplo sec",          categoria:"BEBIDAS",        unidade:"UNI",    meta:2   },
    { nome:"Espumante demi sec",          categoria:"BEBIDAS",        unidade:"UNI",    meta:12  },
    { nome:"Espumante moscatel",          categoria:"BEBIDAS",        unidade:"UNI",    meta:12  },
    { nome:"Espumante brut rosé",         categoria:"BEBIDAS",        unidade:"UNI",    meta:12  },
    // PEDRO (Monin — fornecidos por Pedro, usados no bar)
    { nome:"Monin limão siciliano",       categoria:"PEDRO",          unidade:"UNI",    meta:2   },
    { nome:"Monin manga",                 categoria:"PEDRO",          unidade:"UNI",    meta:2   },
    { nome:"Monin pêssego",               categoria:"PEDRO",          unidade:"UNI",    meta:2   },
    { nome:"Monin capim limão",           categoria:"PEDRO",          unidade:"UNI",    meta:2   },
    // OUTROS
    { nome:"Gás de sifão",                categoria:"OUTROS",         unidade:"CAIXA",  meta:0   },
    { nome:"Amora congelada",             categoria:"OUTROS",         unidade:"PACOTE", meta:3   },
    { nome:"Framboesa congelada",         categoria:"OUTROS",         unidade:"PACOTE", meta:2   },
    { nome:"Morango congelado",           categoria:"OUTROS",         unidade:"PACOTE", meta:18  },
    { nome:"Porções de frutas vermelhas", categoria:"OUTROS",         unidade:"PORÇÃO", meta:0   },
    { nome:"Porções de morango",          categoria:"OUTROS",         unidade:"PORÇÃO", meta:0   },
    { nome:"Porções de maracujá",         categoria:"OUTROS",         unidade:"PORÇÃO", meta:0   },
    { nome:"Porções de abacaxi",          categoria:"OUTROS",         unidade:"PORÇÃO", meta:0   },
    { nome:"Porções de manga",            categoria:"OUTROS",         unidade:"PORÇÃO", meta:0   },
    { nome:"Abacaxi sem porcionar",       categoria:"OUTROS",         unidade:"UNI",    meta:0   },
    { nome:"Maracujá sem porcionar",      categoria:"OUTROS",         unidade:"KG",     meta:0   },
    { nome:"Manga sem porcionar",         categoria:"OUTROS",         unidade:"UNI",    meta:0   },
  ]),

  ...b(dk, "Atendimento", [
    // VÂNIA
    { nome:"Colher de sobremesa desc. reforçado", categoria:"VÂNIA",  unidade:"PACOTE", meta:2 },
    { nome:"Prato de sobremesa desc.",    categoria:"VÂNIA",          unidade:"PACOTE", meta:3 },
    { nome:"Copo descartável 330ml",      categoria:"VÂNIA",          unidade:"PACOTE", meta:1 },
    { nome:"Sachê de açúcar",             categoria:"VÂNIA",          unidade:"CAIXA",  meta:1 },
    { nome:"Sachê de sal",                categoria:"VÂNIA",          unidade:"CAIXA",  meta:1 },
    { nome:"Sachê de adoçante",           categoria:"VÂNIA",          unidade:"CAIXA",  meta:1 },
    { nome:"Sacola para refri 50x50",     categoria:"VÂNIA",          unidade:"PACOTE", meta:1 },
    { nome:"Palito empacotado",           categoria:"VÂNIA",          unidade:"CAIXA",  meta:1 },
    // CLORO E CIA
    { nome:"Guardanapo mesa",             categoria:"CLORO E CIA",    unidade:"CAIXA",  meta:1 },
    { nome:"Saco de lixo 200L",           categoria:"CLORO E CIA",    unidade:"FARDO",  meta:1 },
    { nome:"Saco de lixo 15L",            categoria:"CLORO E CIA",    unidade:"FARDO",  meta:1 },
    { nome:"Álcool líquido",              categoria:"CLORO E CIA",    unidade:"LITROS", meta:10 },
    { nome:"Álcool em gel",               categoria:"CLORO E CIA",    unidade:"LITROS", meta:1  },
    { nome:"Multiuso perfumado",          categoria:"CLORO E CIA",    unidade:"UNI",    meta:1  },
    { nome:"Papel higiênico",             categoria:"CLORO E CIA",    unidade:"ROLOS",  meta:4  },
    { nome:"Sabonete líquido",            categoria:"CLORO E CIA",    unidade:"LITROS", meta:2  },
    { nome:"Inseticida",                  categoria:"CLORO E CIA",    unidade:"UNI",    meta:1  },
    // PEDRO
    { nome:"Embalagem de talher (pct c/100)", categoria:"PEDRO",      unidade:"PACOTE", meta:2  },
    // PAPELARIA
    { nome:"Piloto preto",                categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Piloto quadro branco",        categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Caneta azul",                 categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Folha de ofício",             categoria:"PAPELARIA",      unidade:"PACOTE", meta:0 },
    { nome:"Etiqueta para validade",      categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Grampo",                      categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Bobina impressora",           categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Tinta do piloto quadro",      categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Marca texto",                 categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
    { nome:"Durex",                       categoria:"PAPELARIA",      unidade:"UNI",    meta:0 },
  ]),
];

// ─── Seed function ────────────────────────────────────────────────────────────

type DB = {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
};

async function insertAll(db: DB, products: ProdutoSeed[]) {
  for (const p of products) {
    const id = randomUUID();
    await db.$executeRawUnsafe(
      `INSERT OR IGNORE INTO "ProdutoEstoque"
         ("id","nome","categoria","unidade","quantidadeAtual","quantidadeMinima",
          "metaSemanal","qtdPorPacote","ilimitado","sacaThresholdCheia","sacaThresholdMeia",
          "restaurante","ordemCategoria","setor")
       VALUES (?,?,?,?,0,0,?,1,0,null,null,?,?,?)`,
      id, p.nome, p.categoria, p.unidade, p.meta,
      p.restaurante, CAT_ORDER[p.categoria] ?? 99, p.setor,
    );
  }
}

async function migrateDeckMetas(db: DB): Promise<void> {
  const seen = new Set<string>();
  for (const p of DECK) {
    const key = p.nome.toLowerCase().trim();
    if (seen.has(key)) continue;
    seen.add(key);
    await db.$executeRawUnsafe(
      `UPDATE "ProdutoEstoque"
       SET metaSemanal=?, categoria=?, ordemCategoria=?
       WHERE restaurante='Deck Steakhouse' AND LOWER(TRIM(nome))=LOWER(TRIM(?))`,
      p.meta, p.categoria, CAT_ORDER[p.categoria] ?? 99, p.nome,
    );
  }
}

async function insertMissingDeck(db: DB): Promise<number> {
  const existing = await db.$queryRawUnsafe<{ k: string }[]>(
    `SELECT LOWER(TRIM(nome)) || '||' || LOWER(TRIM(setor)) as k
     FROM "ProdutoEstoque" WHERE restaurante='Deck Steakhouse' AND ativo=1`,
  );
  const existingSet = new Set(existing.map((r) => r.k));
  const toInsert = DECK.filter(
    (p) => !existingSet.has(`${p.nome.toLowerCase().trim()}||${p.setor.toLowerCase().trim()}`),
  );
  await insertAll(db, toInsert);
  return toInsert.length;
}

async function updateJacobinaIfNeeded(db: DB) {
  const rows = await db.$queryRawUnsafe<{ total: unknown; placeholder: unknown }[]>(
    `SELECT COUNT(*) as total, SUM(CASE WHEN metaSemanal=1 THEN 1 ELSE 0 END) as placeholder
     FROM "ProdutoEstoque" WHERE restaurante='Ykedin Jacobina' AND ativo=1`,
  );
  const total = Number(rows[0]?.total ?? 0);
  const placeholder = Number(rows[0]?.placeholder ?? 0);
  if (total === 0 || placeholder < total) return;

  // All Jacobina products still have placeholder meta=1 — replace with real data
  const ids = await db.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "ProdutoEstoque" WHERE restaurante='Ykedin Jacobina'`,
  );
  if (ids.length > 0) {
    const idList = ids.map((r) => `'${r.id}'`).join(",");
    await db.$executeRawUnsafe(`DELETE FROM "ContagemSemanal" WHERE produtoId IN (${idList})`);
    await db.$executeRawUnsafe(`DELETE FROM "HistoricoEstoque" WHERE produtoId IN (${idList})`);
  }
  await db.$executeRawUnsafe(`DELETE FROM "ProdutoEstoque" WHERE restaurante='Ykedin Jacobina'`);
  await insertAll(db, JACOBINA);
}

export async function seedProdutos(db: DB) {
  const counts = await db.$queryRawUnsafe<{ restaurante: string | null; total: unknown }[]>(
    `SELECT restaurante, COUNT(*) as total FROM "ProdutoEstoque" WHERE ativo=1 GROUP BY restaurante`,
  );
  const existing = Object.fromEntries(counts.map((r) => [r.restaurante ?? "", Number(r.total)]));
  const total = Object.values(existing).reduce((s, v) => s + v, 0);

  // If all existing products still have default setor, wipe and reseed with correct setores
  if (total > 0) {
    const semSetor = await db.$queryRawUnsafe<{ n: unknown }[]>(
      `SELECT COUNT(*) as n FROM "ProdutoEstoque" WHERE ativo=1 AND setor='Geral'`,
    );
    const countSemSetor = Number(semSetor[0]?.n ?? 0);
    if (countSemSetor === total) {
      await db.$executeRawUnsafe(`DELETE FROM "ContagemSemanal"`);
      await db.$executeRawUnsafe(`DELETE FROM "HistoricoEstoque"`);
      await db.$executeRawUnsafe(`DELETE FROM "ProdutoEstoque"`);
      await insertAll(db, [...JACOBINA, ...CG, ...DECK]);
      return JACOBINA.length + CG.length + DECK.length;
    }
  }

  // Rename old "Deck" rows to "Deck Steakhouse"
  await db.$executeRawUnsafe(
    `UPDATE "ProdutoEstoque" SET restaurante='Deck Steakhouse' WHERE restaurante='Deck'`,
  );

  // Normal first-time seed — only insert missing restaurants
  const toInsert: ProdutoSeed[] = [];
  if (!existing["Ykedin Jacobina"]) toInsert.push(...JACOBINA);
  if (!existing["Ykedin Capim Grosso"]) toInsert.push(...CG);

  await insertAll(db, toInsert);

  // Insert only new Deck Steakhouse products (dedup by nome+setor)
  const deckInserted = await insertMissingDeck(db);

  // Update metas + categories for all existing Deck Steakhouse products
  await migrateDeckMetas(db);

  // Migrate Jacobina if still on placeholder metas
  if (existing["Ykedin Jacobina"]) {
    await updateJacobinaIfNeeded(db);
  }

  return toInsert.length + deckInserted;
}
