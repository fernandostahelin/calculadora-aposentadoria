export interface GlossaryEntry {
  id: string;
  term: string;
  text: string;
}

export const GLOSSARY: GlossaryEntry[] = [
  {
    id: "nominal-real",
    term: "Rendimento nominal e rendimento real",
    text: "Rendimento nominal é o número que aparece no extrato, ainda com a inflação dentro. Rendimento real é o que sobra acima da inflação (IPCA no Brasil): é o que de fato aumenta o poder de compra. Os ETFs VOO, VEA e VWO já vêm em rendimento real. Não desconte o IPCA de novo desses números.",
  },
  {
    id: "come-cotas",
    term: "Come-cotas",
    text: "Antecipação de Imposto de Renda cobrada em maio e novembro nos fundos abertos, fechados e exclusivos. O fundo resgata uma parte das cotas para pagar 15% (prazo longo) ou 20% (prazo curto). Isso reduz o efeito dos juros compostos, porque o imposto sai antes do resgate final.",
  },
  {
    id: "regressiva-progressiva",
    term: "Tabela regressiva e tabela progressiva",
    text: "Na tabela regressiva a alíquota cai quanto mais tempo o dinheiro fica aplicado (renda fixa: de 22,5% até 15%; previdência: de 35% até 10%). Na tabela progressiva o imposto segue a tabela mensal do salário, de 0% a 27,5%, e soma com o INSS e outras rendas. Desde 2024 a escolha da previdência pode ser feita na hora do resgate.",
  },
  {
    id: "aliquota",
    term: "Alíquota efetiva e alíquota nominal",
    text: "A alíquota nominal (por exemplo 15%) incide só sobre o lucro ou rendimento, não sobre o dinheiro que você aplicou. Por isso o imposto efetivo sobre o resgate inteiro costuma ser bem menor que 15%. A exceção é o PGBL: ali o IR cai sobre todo o valor resgatado.",
  },
  {
    id: "irpfm",
    term: "IRPFM — imposto mínimo para altas rendas",
    text: "A partir de 2026, quem soma mais de R$ 600 mil de rendimentos no ano pode pagar um imposto mínimo (Lei 15.270/2025). A alíquota sobe de 0% a 10% entre R$ 600 mil e R$ 1,2 milhão. O IR já pago é abatido; o IRPFM só completa o que faltar. Poupança, LCI/LCA/CRI/CRA, debêntures incentivadas e rendimentos de FII/Fiagro qualificados ficam de fora da base.",
  },
  {
    id: "lei-15588",
    term: "Lei 15.588/2026 — 5% em LCI, LCA, CRI, CRA e LIG",
    text: "Papéis emitidos a partir de 1º de janeiro de 2027 pagam 5% de IR. Títulos emitidos e pagos até 31 de dezembro de 2026 continuam isentos, mesmo se vendidos depois. Poupança e debêntures incentivadas (Lei 12.431) seguem com 0%.",
  },
  {
    id: "etf-exterior",
    term: "ETFs no exterior (VOO, VEA, VWO)",
    text: "Pela Lei 14.754/2023 o ganho e o dividendo em reais pagam 15% na declaração anual, sem a antiga isenção de R$ 35 mil por mês. ETFs domiciliados nos EUA sofrem 30% de retenção americana sobre dividendos. O Brasil deixa abater até 15%; os outros 15 pontos se perdem e não abatem o imposto sobre o ganho de capital.",
  },
  {
    id: "usufruto",
    term: "Período de usufruto e esgotamento do patrimônio",
    text: "É o tempo em que você vive das retiradas, da aposentadoria até a idade final. Nesta calculadora o plano necessário gasta o patrimônio até zerar nessa idade: não deixa herança de propósito. Se o plano atual for suficiente, pode sobrar dinheiro; aí entra a nota sobre ITCMD.",
  },
  {
    id: "itcmd",
    term: "ITCMD — imposto sobre herança",
    text: "Imposto estadual sobre herança e doação. O teto nacional é 8%, mas cada estado define a tabela; alguns ainda usam alíquota única. A LC 227/2026 trata de bens no exterior, ainda dependente de lei estadual. VGBL e PGBL são isentos de ITCMD (STF Tema 1.214 e LC 227/2026, art. 150, III).",
  },
];

export const HELP = {
  idadeFinal:
    "Idade em que o plano necessário zera o patrimônio. É o fim do usufruto: gastar tudo até aqui, sem deixar sobra de propósito.",
  renda: "Quanto você quer receber por mês, já livre de Imposto de Renda, em poder de compra de hoje.",
  inss: "Valor bruto mensal de outra renda, como o INSS. A calculadora desconta o IR dessa renda pela tabela progressiva.",
  rendimento:
    "Nominal inclui inflação. Real já está acima da inflação. Se o campo estiver em real, o IPCA não é descontado outra vez.",
  ipca: "Inflação esperada. Serve para manter o poder de compra da renda, do INSS e dos aportes, e para converter rendimento real em nominal.",
  irpfm: "Imposto mínimo anual se a soma das rendas passar de R$ 600 mil. Só cobra a diferença se o IR já pago ficar abaixo do mínimo.",
  comeCotas: "Nos fundos, parte do IR sai em maio e novembro, antes do resgate.",
  etf: "Rendimento real histórico em dólar, usado como aproximação do ganho real em reais no longo prazo, antes do IR de 15% e da retenção americana nos dividendos.",
  vgblIof: "Desde 2026, aporte anual em VGBL acima de R$ 600 mil (somando todas as seguradoras) paga 5% de IOF sobre o excesso. PGBL não tem esse IOF.",
  particao: "A soma das fatias precisa ser 100%. Cada tipo rende e paga imposto do seu jeito; o resultado junta tudo.",
  itcmd: "Estimativa pelo teto de 8% sobre o que sobrar, sem incluir VGBL/PGBL. O valor real depende do estado.",
} as const;
