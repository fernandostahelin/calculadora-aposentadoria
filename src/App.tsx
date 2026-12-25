import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BalanceChart } from "./Chart.tsx";
import { HelpTip } from "./HelpTip.tsx";
import { PieChart } from "./PieChart.tsx";
import { PIE_COLORS, snapToIntegers } from "./pie.ts";
import {
  computePlan,
  parseNum,
  VEH_OPTIONS,
  type AssetId,
  type EtfScenario,
  type RetMode,
} from "./calc.ts";
import { applyBrlInput, blurBrl, compact, focusBrl, formatBrl, formatPct, money } from "./format.ts";
import { GLOSSARY, HELP } from "./glossary.ts";
import {
  ASSET_BY_ID,
  ASSETS,
  ETF_RETURNS,
  ETF_SOURCE,
  PRESETS,
  activeAllocations,
  allocationTotal,
  applyEtfScenario,
  defaultAllocation,
  etfTicker,
  isEtf,
  isVgbl,
  normalizeAllocations,
  presetAllocations,
  type Allocation,
  type PresetId,
} from "./portfolio.ts";

type TableMode = "5" | "1";

const IR_ROWS: string[][] = [
  [
    "Tesouro Direto / CDB / debêntures comuns",
    "IR só sobre o ganho: 22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima de 720 dias. Padrão 15%. Custódia B3 de 0,20% ao ano no Tesouro.",
    "Lei 11.033/2004; B3",
  ],
  [
    "LCI / LCA / CRI / CRA / LIG novos",
    "5% de IR sobre o rendimento dos papéis emitidos a partir de 1º/01/2027. Fora da base do IRPFM.",
    "Lei 15.588/2026",
  ],
  [
    "Isentos (0%)",
    "Poupança, debêntures incentivadas e LCI/LCA/CRI/CRA emitidos e pagos até 31/12/2026.",
    "Lei 12.431/2011; Lei 15.588/2026, regra de transição",
  ],
  [
    "Fundos com come-cotas",
    "Tabela regressiva e antecipação de 15% (prazo longo) ou 20% (prazo curto) em maio e novembro, inclusive em fundo fechado ou exclusivo.",
    "Lei 14.754/2023",
  ],
  [
    "ETFs no exterior (VOO, VEA, VWO)",
    "15% sobre ganho e dividendo em reais, na declaração anual, sem isenção de R$ 35 mil. ETF americano: 30% retidos nos EUA sobre dividendos; o Brasil abate até 15% e os 15 pontos extras se perdem.",
    "Lei 14.754/2023; Cosit 130/2026",
  ],
  [
    "Ações no Brasil",
    "15% sobre o ganho. Vendas até R$ 20 mil no mês são isentas. Dividendo acima de R$ 50 mil no mês, da mesma empresa, sofre 10% na fonte e entra no IRPFM.",
    "Lei 11.033/2004; Lei 15.270/2025, art. 6º-A",
  ],
  [
    "FIIs / Fiagro listados",
    "Rendimentos isentos se o fundo tiver pelo menos 100 cotistas. 20% sobre o ganho na venda da cota. Rendimentos fora do IRPFM.",
    "Lei 11.033/2004; Lei 15.270/2025",
  ],
  [
    "PGBL / VGBL regressivo",
    "35% até 2 anos, caindo até 10% acima de 10 anos. VGBL: só sobre o ganho; PGBL: sobre todo o resgate. A escolha da tabela pode ser feita no resgate.",
    "Lei 11.053/2004; Lei 14.803/2024",
  ],
  [
    "Tabela progressiva mensal",
    "Isento até R$ 2.428,80; 7,5% (−R$ 182,16); 15% (−R$ 394,16); 22,5% (−R$ 675,49); 27,5% acima de R$ 4.664,68 (−R$ 908,73).",
    "Receita Federal, tabelas 2026",
  ],
  [
    "Redução 2026",
    "Imposto zerado até R$ 5.000/mês (redução de até R$ 312,89); de R$ 5.000,01 a R$ 7.350, redução de R$ 978,62 − 0,133145 × renda. No ano: zero até R$ 60 mil, redução até R$ 88.200.",
    "Lei 15.270/2025",
  ],
  [
    "IRPFM (altas rendas)",
    "Se a soma das rendas passar de R$ 600 mil no ano, alíquota mínima = (renda ÷ 60.000) − 10, até 10% a partir de R$ 1,2 milhão. O IR já pago é abatido.",
    "Lei 15.270/2025, art. 16-A",
  ],
  [
    "Maiores de 65 anos",
    "Parcela isenta adicional de R$ 1.903,98/mês sobre aposentadoria e pensão, inclusive de previdência complementar, somada entre as fontes.",
    "Lei 7.713/1988, art. 6º, XV; Receita Federal",
  ],
  [
    "ITCMD (herança)",
    "Teto de 8%, com tabela de cada estado. VGBL e PGBL são isentos. Bens no exterior dependem de lei estadual após a LC 227/2026.",
    "EC 132/2023; LC 227/2026; STF Tema 1.214",
  ],
];

const ASSUMPTIONS = [
  "Renda fixa tributada: o IR é cobrado só no resgate (como se os títulos fossem longos). Vencimentos e cupons podem antecipar o imposto.",
  "Come-cotas dos fundos é aplicado em maio e novembro da simulação, com alíquota de prazo longo (15%), porque o horizonte da aposentadoria passa de 2 anos.",
  "ETFs no exterior: o rendimento informado já é real, acima da inflação em dólar. No longo prazo isso aproxima o ganho real em reais, antes do IR de 15% e da retenção americana nos dividendos. A calculadora não desconta o IPCA outra vez.",
  "A retenção de 30% nos EUA usa um dividendo anual estimado (VOO 1,25%, VEA 3,0%, VWO 3,2%). Os 15 pontos que o Brasil não consegue abater saem todo mês; o ganho de capital paga 15% no resgate.",
  "Ações: o rendimento padrão é real (8% ao ano acima da inflação) e pode ser alterado. A isenção de R$ 20 mil vale para o total vendido no mês. O dividendo de 10% só entra se uma única empresa pagar mais de R$ 50 mil no mês; a simulação usa um rendimento de dividendo estimado de 4% ao ano.",
  "FIIs: rendimentos tratados como isentos e fora do IRPFM; o ganho na venda da cota paga 20%.",
  "IR progressivo calculado mês a mês, como retenção na fonte. Não modela 13º, ajuste anual completo, dedução do PGBL na fase de aportes (até 12% da renda) nem dependentes.",
  "Parcela isenta 65+ em previdência privada é opcional, porque há leituras de que resgates avulsos não entram.",
  "Correção das faixas do IR pela inflação é uma hipótese: a lei não garante reajuste. Desligue para ver o cenário com faixas congeladas.",
  "A outra renda (INSS) é tratada como bruta e tributada pela tabela progressiva com a parcela isenta 65+.",
  "Na carteira dividida, cada aporte e cada retirada seguem a fatia atual de cada investimento. Os percentuais precisam somar 100%.",
  "Rendimentos passados dos ETFs não garantem rendimentos futuros.",
  "ITCMD é só uma estimativa pelo teto de 8% sobre o que sobrar no plano atual, sem incluir VGBL/PGBL.",
];

const SOURCES: { title: string; site: string; href: string }[] = [
  {
    title: "Tributação de 2026 – tabela mensal e redução",
    site: "Receita Federal",
    href: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026",
  },
  {
    title: "Lei nº 15.270/2025 (isenção até R$ 5 mil e IRPFM)",
    site: "Planalto",
    href: "https://planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15270.htm",
  },
  {
    title: "Lei nº 14.754/2023 (exterior, ETFs e come-cotas)",
    site: "Planalto",
    href: "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2023/lei/l14754.htm",
  },
  {
    title: "Lei nº 15.588/2026 (5% em LCI/LCA/CRI/CRA/LIG a partir de 2027)",
    site: "Planalto",
    href: "https://www.gov.br/planalto/pt-br/acompanhe-o-planalto/noticias/2026/12/governo-sanciona-pl-que-avanca-no-equilibrio-fiscal-e-corrige-distorcoes-tributarias",
  },
  {
    title: "Lei nº 14.803/2024 (escolha da tabela no resgate)",
    site: "Planalto",
    href: "https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2024/lei/l14803.htm",
  },
  {
    title: "Lei nº 11.053/2004 – previdência regressiva",
    site: "Planalto",
    href: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l11053.htm",
  },
  {
    title: "Lei nº 11.033/2004 – renda fixa e isenções",
    site: "Planalto",
    href: "https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2004/lei/l11033compilado.htm",
  },
  {
    title: "Parcela isenta do declarante com 65 anos ou mais",
    site: "Receita Federal",
    href: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/preenchimento/isencao65",
  },
  {
    title: "Tarifas do Tesouro Direto",
    site: "B3",
    href: "https://www.b3.com.br/pt_br/produtos-e-servicos/tarifas/tarifas-de-tesouro-direto/",
  },
];

function formatInput(value: number, digits = 2): string {
  return value.toFixed(digits).replace(".", ",");
}

function displayNum(value: number): string {
  if (!Number.isFinite(value)) return "";
  return String(value).replace(".", ",");
}

export default function App() {
  const uid = useId();
  const [idade, setIdade] = useState("50");
  const [idadeApos, setIdadeApos] = useState("60");
  const [expectativa, setExpectativa] = useState("85");
  const [renda, setRenda] = useState(formatBrl(8000));
  const [retMode, setRetMode] = useState<RetMode>("anual");
  const [ret, setRet] = useState("10");
  const [ipca, setIpca] = useState("4");
  const [saldo, setSaldo] = useState(formatBrl(300000));
  const [aporte, setAporte] = useState(formatBrl(2000));
  const [inss, setInss] = useState(formatBrl(3000));
  const [inssIdade, setInssIdade] = useState("65");
  const [veh, setVeh] = useState<AssetId>("rendafixa");
  const [rate, setRate] = useState("15");
  const [fee, setFee] = useState("0,2");
  const [indexBrackets, setIndexBrackets] = useState(true);
  const [ex65prev, setEx65prev] = useState(true);
  const [simplified, setSimplified] = useState(true);
  const [tableMode, setTableMode] = useState<TableMode>("5");
  const [partition, setPartition] = useState(false);
  const [preset, setPreset] = useState<PresetId>("rendafixa");
  const [etfScenario, setEtfScenario] = useState<EtfScenario>("realista");
  const [allocations, setAllocations] = useState<Allocation[]>([defaultAllocation("rendafixa", 100)]);

  const applyPreset = (next: PresetId) => {
    setPreset(next);
    if (next === "custom") {
      setPartition(true);
      return;
    }
    const rows = presetAllocations(next, etfScenario);
    setAllocations(rows);
    setPartition(next !== "rendafixa");
    if (rows.length === 1) {
      setVeh(rows[0].id);
      setRet(formatInput(rows[0].retPct, rows[0].retKind === "real" ? 1 : 2));
      setRate(String(rows[0].ratePct));
      setFee(formatInput(rows[0].feePct, 2));
    }
  };

  const changeVeh = (value: AssetId) => {
    const row = defaultAllocation(value, 100, etfScenario);
    setVeh(value);
    setRet(formatInput(row.retPct, row.retKind === "real" ? 1 : 2));
    setRate(String(row.ratePct).replace(".", ","));
    setFee(formatInput(row.feePct, 2));
    setAllocations([row]);
    setPreset("custom");
  };

  const changeScenario = (scenario: EtfScenario) => {
    setEtfScenario(scenario);
    setAllocations((rows) => applyEtfScenario(rows, scenario));
    if (isEtf(veh)) {
      const ticker = etfTicker(veh);
      if (ticker) setRet(formatInput(ETF_RETURNS[ticker][scenario].realAnnualPct, 1));
    }
  };

  const changeRetMode = (mode: RetMode) => {
    const v = parseNum(ret) / 100;
    const conv = mode === "mensal" ? Math.pow(1 + v, 1 / 12) - 1 : Math.pow(1 + v, 12) - 1;
    setRet((conv * 100).toFixed(mode === "mensal" ? 3 : 2).replace(".", ","));
    setRetMode(mode);
  };

  const liveAllocations = useMemo(() => {
    if (!partition) {
      const row = defaultAllocation(veh, 100, etfScenario);
      return [
        {
          ...row,
          retPct: parseNum(ret),
          ratePct: parseNum(rate),
          feePct: parseNum(fee),
        },
      ];
    }
    return allocations;
  }, [partition, veh, etfScenario, ret, rate, fee, allocations]);

  const totalWeight = allocationTotal(liveAllocations);
  const weightOk = Math.abs(totalWeight - 100) < 0.05;

  const plan = useMemo(
    () =>
      computePlan({
        idade: parseNum(idade),
        idadeApos: parseNum(idadeApos),
        expectativa: parseNum(expectativa),
        renda: parseNum(renda),
        retMode,
        retPct: parseNum(ret),
        ipcaPct: parseNum(ipca),
        saldo: parseNum(saldo),
        aporte: parseNum(aporte),
        inss: parseNum(inss),
        inssIdade: parseNum(inssIdade),
        veh,
        ratePct: parseNum(rate),
        feePct: parseNum(fee),
        indexBrackets,
        ex65prev,
        simplified,
        allocations: activeAllocations(liveAllocations),
        etfScenario,
      }),
    [
      idade,
      idadeApos,
      expectativa,
      renda,
      retMode,
      ret,
      ipca,
      saldo,
      aporte,
      inss,
      inssIdade,
      veh,
      rate,
      fee,
      indexBrackets,
      ex65prev,
      simplified,
      liveAllocations,
      etfScenario,
    ],
  );

  const isProg = liveAllocations.some((row) => row.id === "pgbl_prog" || row.id === "vgbl_prog");
  const showRate = !partition && (veh === "rendafixa" || veh === "vgbl_reg" || veh === "pgbl_reg" || veh === "fundos");
  const hasEtf = liveAllocations.some((row) => isEtf(row.id) && row.weight > 0);
  const hasVgbl = liveAllocations.some((row) => isVgbl(row.id) && row.weight > 0);
  const retKind = partition ? "misto" : ASSET_BY_ID[veh].defaultRetKind;
  const retV = parseNum(ret) / 100;
  const otherRet =
    retMode === "anual"
      ? `Equivale a ${formatPct((Math.pow(1 + retV, 1 / 12) - 1) * 100)}% ao mês.`
      : `Equivale a ${formatPct((Math.pow(1 + retV, 12) - 1) * 100)}% ao ano.`;

  const KReal = plan.K / plan.kRet;
  const projReal = plan.current.balRetNom / plan.kRet;
  const gapReal = Math.max(0, KReal - projReal);
  const aporteAtual = parseNum(aporte);

  const points = plan.required.rows.map((year, index) => ({
    age: year.age,
    label:
      index === 0 || index === plan.required.rows.length - 1 || year.age % 5 === 0 ? String(year.age) : "",
    required: Math.round(year.balReal),
    current: Math.round(plan.current.rows[index]?.balReal ?? 0),
  }));
  const series = points.flatMap((point) => [point.required, point.current]).filter((value) => Number.isFinite(value));
  const ceiling = Math.max(1, ...series) * 1.1;
  const retIdx = plan.required.rows.findIndex((year) => year.age >= plan.R);

  const tableRows = plan.required.rows
    .filter(
      (year, index) =>
        tableMode === "1" ||
        index === plan.required.rows.length - 1 ||
        (year.age - plan.A) % 5 === 0 ||
        year.age === plan.R,
    )
    .map((year) => [
      String(year.age),
      money(year.balReal),
      year.gReal > 0 ? money(year.gReal) : "—",
      year.gReal > 0 ? money(year.taxReal) : "—",
      year.gReal > 0 || year.netReal > 0 ? money(year.netReal) : "—",
    ]);

  const status = plan.enough
    ? `O plano atual é suficiente: com o aporte de hoje, o dinheiro dura até os ${Math.round(plan.E)} anos.`
    : `O plano atual não é suficiente${
        plan.current.depletionAge !== null
          ? `: o dinheiro acaba por volta dos ${plan.current.depletionAge} anos.`
          : "."
      }`;

  const updateAlloc = (id: AssetId, patch: Partial<Allocation>) => {
    setAllocations((rows) => {
      const exists = rows.some((row) => row.id === id);
      const next = exists ? rows.map((row) => (row.id === id ? { ...row, ...patch } : row)) : [...rows, { ...defaultAllocation(id, 0, etfScenario), ...patch, id }];
      return next;
    });
  };

  return (
    <div className="page">
      <a className="skip" href="#resultado">
        Ir para o resultado
      </a>
      <header className="masthead">
        <h1>Calculadora de aposentadoria com IR (Brasil)</h1>
        <p className="summary">
          Quanto precisa estar guardado para viver de retiradas até a idade escolhida e zerar o patrimônio no fim, já
          descontando o imposto de renda brasileiro. Dá para usar um só investimento ou dividir a carteira.
        </p>
      </header>

      <main>
        <section className="block" aria-labelledby="dados-heading">
          <h2 id="dados-heading">Seus dados</h2>
          <div className="grid-3">
            <fieldset className="card">
              <legend>
                <h3>Idades</h3>
              </legend>
              <Field id={`${uid}-idade`} label="Idade atual" value={idade} onChange={setIdade} />
              <Field id={`${uid}-apos`} label="Idade de aposentadoria" value={idadeApos} onChange={setIdadeApos} />
              <Field
                id={`${uid}-expect`}
                label="Idade final: o patrimônio zera aqui (fim do usufruto)"
                value={expectativa}
                onChange={setExpectativa}
                help={HELP.idadeFinal}
              />
            </fieldset>
            <fieldset className="card">
              <legend>
                <h3>Renda na aposentadoria</h3>
              </legend>
              <CurrencyField
                id={`${uid}-renda`}
                label="Renda mensal desejada, já descontado o IR (R$ de hoje)"
                value={renda}
                onChange={setRenda}
                help={HELP.renda}
              />
              <CurrencyField
                id={`${uid}-inss`}
                label="Outra renda bruta mensal, ex.: INSS (R$ de hoje)"
                value={inss}
                onChange={setInss}
                help={HELP.inss}
              />
              <Field
                id={`${uid}-inss-idade`}
                label="Idade em que essa outra renda começa"
                value={inssIdade}
                onChange={setInssIdade}
              />
            </fieldset>
            <fieldset className="card">
              <legend>
                <h3>Patrimônio e aportes</h3>
              </legend>
              <CurrencyField
                id={`${uid}-saldo`}
                label="Saldo já investido hoje (R$)"
                value={saldo}
                onChange={setSaldo}
              />
              <CurrencyField
                id={`${uid}-aporte`}
                label="Aporte mensal atual até a aposentadoria (R$ de hoje)"
                value={aporte}
                onChange={setAporte}
              />
            </fieldset>
          </div>

          <div className="grid-2">
            <fieldset className="card">
              <legend>
                <h3>Rendimento e inflação</h3>
              </legend>
              <fieldset className="choices">
                <legend>Como o rendimento é informado</legend>
                <ModeOption
                  name={`${uid}-ret-mode`}
                  checked={retMode === "anual"}
                  label="% ao ano"
                  onSelect={() => changeRetMode("anual")}
                />
                <ModeOption
                  name={`${uid}-ret-mode`}
                  checked={retMode === "mensal"}
                  label="% ao mês"
                  onSelect={() => changeRetMode("mensal")}
                />
              </fieldset>
              {!partition ? (
                <>
                  <Field
                    id={`${uid}-ret`}
                    label={
                      retKind === "real"
                        ? retMode === "anual"
                          ? "Rendimento real, acima da inflação (% ao ano)"
                          : "Rendimento real, acima da inflação (% ao mês)"
                        : retMode === "anual"
                          ? "Rendimento nominal, ainda com inflação (% ao ano)"
                          : "Rendimento nominal, ainda com inflação (% ao mês)"
                    }
                    value={ret}
                    onChange={setRet}
                    help={HELP.rendimento}
                  />
                  <p className="note">{otherRet}</p>
                </>
              ) : (
                <p className="note">Na carteira dividida, o rendimento de cada investimento aparece abaixo.</p>
              )}
              <Field
                id={`${uid}-ipca`}
                label="Inflação esperada – IPCA (% ao ano)"
                value={ipca}
                onChange={setIpca}
                help={HELP.ipca}
              />
              <p className="note">{`Rendimento real médio da carteira, líquido de custos: ${formatPct(plan.realAnnual * 100)}% ao ano.`}</p>
            </fieldset>

            <fieldset className="card">
              <legend>
                <h3>Investimento e tributação</h3>
              </legend>
              <fieldset className="choices">
                <legend>Atalhos de carteira</legend>
                {PRESETS.map((item) => (
                  <ModeOption
                    key={item.id}
                    name={`${uid}-preset`}
                    checked={preset === item.id}
                    label={item.label}
                    onSelect={() => applyPreset(item.id)}
                  />
                ))}
                <ModeOption
                  name={`${uid}-preset`}
                  checked={preset === "custom"}
                  label="Dividir em vários investimentos"
                  onSelect={() => applyPreset("custom")}
                />
              </fieldset>

              {hasEtf ? (
                <fieldset className="choices">
                  <legend>
                    Cenário dos ETFs no exterior
                    <HelpTip label="O que são os cenários realista e pessimista" text={HELP.etf} />
                  </legend>
                  <ModeOption
                    name={`${uid}-etf`}
                    checked={etfScenario === "realista"}
                    label="Realista (média real de 10 anos)"
                    onSelect={() => changeScenario("realista")}
                  />
                  <ModeOption
                    name={`${uid}-etf`}
                    checked={etfScenario === "pessimista"}
                    label="Pessimista (média real de 5 anos)"
                    onSelect={() => changeScenario("pessimista")}
                  />
                </fieldset>
              ) : null}

              {!partition ? (
                <>
                  <div className="field">
                    <label htmlFor={`${uid}-veh`}>Onde o dinheiro fica investido</label>
                    <select id={`${uid}-veh`} value={veh} onChange={(event) => changeVeh(event.target.value as AssetId)}>
                      {VEH_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {showRate ? (
                    <Field
                      id={`${uid}-rate`}
                      label="Alíquota de IR sobre o ganho (%)"
                      value={rate}
                      onChange={setRate}
                      help="O imposto incide só sobre o lucro, não sobre o valor aplicado. No PGBL a alíquota cai sobre o resgate inteiro."
                    />
                  ) : null}
                  <Field
                    id={`${uid}-fee`}
                    label="Custos anuais: custódia ou taxa de administração (% ao ano)"
                    value={fee}
                    onChange={setFee}
                  />
                </>
              ) : (
                <AllocationEditor
                  uid={uid}
                  allocations={allocations}
                  totalWeight={totalWeight}
                  weightOk={weightOk}
                  etfScenario={etfScenario}
                  onChange={updateAlloc}
                  onReplace={setAllocations}
                  onNormalize={() =>
                    setAllocations((rows) => {
                      const normalized = normalizeAllocations(rows);
                      const live = normalized.filter((row) => row.weight > 0);
                      const snapped = snapToIntegers(live.map((row) => row.weight));
                      let index = 0;
                      return normalized.map((row) => {
                        if (row.weight <= 0) return { ...row, weight: 0 };
                        const weight = snapped[index] ?? 0;
                        index += 1;
                        return { ...row, weight };
                      });
                    })
                  }
                />
              )}

              {hasEtf ? (
                <p className="note">
                  {ETF_SOURCE} Os números dos ETFs já são reais (acima da inflação). Rentabilidade passada não garante
                  rentabilidade futura.
                </p>
              ) : null}
              {hasVgbl ? (
                <p className={plan.vgblIofAnnual > 0 ? "warn" : "note"}>
                  {plan.vgblIofAnnual > 0
                    ? `Atenção: o aporte anual em VGBL passa de R$ 600 mil. IOF estimado de 5% sobre o excesso: ${money(plan.vgblIofAnnual)} no primeiro ano.`
                    : HELP.vgblIof}
                </p>
              ) : null}

              <Check
                checked={indexBrackets}
                onChange={setIndexBrackets}
                label="Corrigir faixas do IR pela inflação"
              />
              <Check
                checked={simplified}
                onChange={setSimplified}
                label="Usar desconto simplificado mensal (R$ 607,20)"
              />
              {isProg ? (
                <Check
                  checked={ex65prev}
                  onChange={setEx65prev}
                  label="Parcela isenta 65+ também sobre a previdência"
                />
              ) : null}
            </fieldset>
          </div>
        </section>

        <section className="block" id="resultado" aria-labelledby="resultado-heading">
          <h2 id="resultado-heading">Resultado</h2>
          {!weightOk && partition ? (
            <p className="status status-bad">{`A soma das fatias está em ${formatPct(totalWeight)}%. Use “Normalizar para 100%” ou ajuste os percentuais.`}</p>
          ) : null}
          <p className={plan.enough ? "status status-ok" : "status status-bad"}>{status}</p>
          <ul className="metrics">
            <li className="metric">
              <p className="metric-value">{money(KReal)}</p>
              <p className="metric-label">{`Capital necessário aos ${Math.round(plan.R)} anos`}</p>
              <p className="metric-detail">em R$ de hoje, para zerar na idade final</p>
            </li>
            <li className="metric">
              <p className="metric-value">{money(plan.K)}</p>
              <p className="metric-label">Mesmo capital em R$ nominais</p>
              <p className="metric-detail">valor da época, com IPCA</p>
            </li>
            <li className="metric">
              <p className="metric-value">{money(plan.cNeed)}</p>
              <p className="metric-label">Aporte mensal necessário</p>
              <p className="metric-detail">R$ de hoje, corrigido pelo IPCA todo mês</p>
            </li>
            {plan.enough ? (
              <li className="metric" data-tone="success">
                <p className="metric-value">Suficiente</p>
                <p className="metric-label">Plano atual</p>
                <p className="metric-detail">{`sobra ${money(Math.max(0, projReal - KReal))} (R$ de hoje)`}</p>
              </li>
            ) : (
              <li className="metric" data-tone="danger">
                <p className="metric-value">{money(gapReal)}</p>
                <p className="metric-label">Falta no plano atual</p>
                <p className="metric-detail">{`faltam ${money(Math.max(0, plan.cNeed - aporteAtual))}/mês de aporte`}</p>
              </li>
            )}
          </ul>
          <dl className="facts">
            <div>
              <dt>{`Patrimônio projetado aos ${Math.round(plan.R)} anos (plano atual)`}</dt>
              <dd>{`${money(projReal)} em R$ de hoje`}</dd>
            </div>
            <div>
              <dt>Retirada bruta no 1º ano de aposentadoria</dt>
              <dd>{plan.firstRet ? `${money(plan.firstRet.gReal)}/mês` : "—"}</dd>
            </div>
            <div>
              <dt>IR sobre essa retirada</dt>
              <dd>{plan.firstRet ? `${money(plan.firstRet.taxReal)}/mês` : "—"}</dd>
            </div>
            <div>
              <dt>Renda líquida total (com a outra renda)</dt>
              <dd>{plan.firstRet ? `${money(plan.firstRet.netReal)}/mês` : "—"}</dd>
            </div>
            <div>
              <dt>
                Imposto mínimo para altas rendas (IRPFM)
                <HelpTip label="O que é o IRPFM" text={HELP.irpfm} />
              </dt>
              <dd>{plan.irpfmAnnual > 1 ? `${money(plan.irpfmAnnual)}/ano` : "Não se aplica neste plano"}</dd>
            </div>
            <div>
              <dt>
                Estimativa de ITCMD se sobrar patrimônio
                <HelpTip label="O que é o ITCMD" text={HELP.itcmd} />
              </dt>
              <dd>
                {plan.leftoverReal > 1
                  ? `até ${money(plan.itcmd.ceilingTax)} (teto de 8% sobre ${money(plan.current.leftoverTaxable)}; VGBL/PGBL isentos)`
                  : "O plano necessário zera o patrimônio; não há herança a estimar"}
              </dd>
            </div>
          </dl>
        </section>

        <section className="block" aria-labelledby="carteira-heading">
          <h2 id="carteira-heading">De onde vem o dinheiro, por investimento</h2>
          <p>Fatia, rendimento real, retirada e IR de cada tipo no primeiro ano do plano necessário.</p>
          <DataTable
            labelledBy="carteira-heading"
            columns={["Investimento", "Fatia", "Rendimento real", "Retirada/mês", "IR/mês"]}
            rows={plan.buckets.map((bucket) => [
              bucket.label,
              `${formatPct(bucket.weight)}%`,
              `${formatPct(bucket.realAnnual * 100)}%`,
              money(bucket.withdrawReal),
              money(bucket.taxReal),
            ])}
            numericFrom={1}
          />
        </section>

        <section className="block" aria-labelledby="grafico-heading">
          <h2 id="grafico-heading">Saldo ao longo do tempo (R$ de hoje)</h2>
          <p>Acumulação até a aposentadoria e depois retiradas até zerar na idade final.</p>
          <BalanceChart points={points} ceiling={ceiling} retireIndex={retIdx} format={compact} />
        </section>

        <section className="block" aria-labelledby="tabela-heading">
          <h2 id="tabela-heading">Tabela do plano necessário (R$ de hoje)</h2>
          <fieldset className="choices">
            <legend>Intervalo das linhas</legend>
            <ModeOption
              name={`${uid}-table`}
              checked={tableMode === "5"}
              label="A cada 5 anos"
              onSelect={() => setTableMode("5")}
            />
            <ModeOption
              name={`${uid}-table`}
              checked={tableMode === "1"}
              label="Ano a ano"
              onSelect={() => setTableMode("1")}
            />
          </fieldset>
          <DataTable
            labelledBy="tabela-heading"
            className="table-ages"
            columns={["Idade", "Saldo no início do ano", "Retirada bruta/mês", "IR/mês", "Renda líquida/mês"]}
            rows={tableRows}
            numericFrom={1}
          />
        </section>

        <section className="block" aria-labelledby="glossario-heading">
          <h2 id="glossario-heading">Glossário — entenda os termos</h2>
          <p>Toque no termo para ler a explicação em linguagem simples.</p>
          <div className="glossary">
            {GLOSSARY.map((entry) => (
              <details key={entry.id} className="glossary-item">
                <summary>{entry.term}</summary>
                <p>{entry.text}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="block" aria-labelledby="como-heading">
          <h2 id="como-heading">Como o cálculo funciona</h2>
          <div className="equations" tabIndex={0} role="region" aria-label="Fórmulas do cálculo">
            <p className="equation">
              taxa real ={" "}
              <span className="frac">
                <span className="num">(1 + rendimento nominal)</span>
                <span className="visually-hidden"> dividido por </span>
                <span className="den">(1 + IPCA)</span>
              </span>{" "}
              − 1
            </p>
            <p className="equation">retirada bruta = necessidade líquida ÷ (1 − alíquota × fração de ganho)</p>
          </div>
          <p>
            Simulação mês a mês com juros compostos mensais, em valores nominais corrigidos pelo IPCA. A renda desejada,
            a outra renda e o aporte sobem com a inflação todo mês, então mantêm o poder de compra. O capital necessário
            é encontrado por busca numérica até o saldo terminar exatamente em zero na idade final.
          </p>
          <p>
            Se o rendimento já for real (caso dos ETFs), a calculadora primeiro recoloca a inflação para simular em
            reais nominais e só então compara com o IPCA. Assim o rendimento real não é descontado duas vezes.
          </p>
          <p>
            A fração de ganho de cada retirada vem do custo de aquisição acompanhado na simulação: cada resgate leva a
            mesma proporção de principal e rendimento da carteira. No PGBL o imposto incide sobre todo o resgate; nas
            opções progressivas o resgate soma com a outra renda (INSS) e passa pela tabela mensal.
          </p>
        </section>

        <section className="block" aria-labelledby="regras-heading">
          <h2 id="regras-heading">Regras de IR usadas (2026/2027)</h2>
          <DataTable
            labelledBy="regras-heading"
            columns={["Opção", "Regra aplicada", "Fonte"]}
            rows={IR_ROWS}
            numericFrom={99}
          />
        </section>

        <section className="block" aria-labelledby="premissas-heading">
          <h2 id="premissas-heading">Premissas e limites</h2>
          <aside className="callout">
            <p className="callout-lead">Estimativa simplificada, não é recomendação de investimento.</p>
            <p>Rendimento real constante e imposto aproximado. Confira com um planejador ou contador antes de decidir.</p>
          </aside>
          <ul className="assumptions">
            {ASSUMPTIONS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="block" aria-labelledby="fontes-heading">
          <h2 id="fontes-heading">Fontes</h2>
          <ul className="sources">
            {SOURCES.map((source) => (
              <li key={source.href}>
                <a href={source.href}>
                  <span className="source-title">{source.title}</span>
                  <span className="source-site">{source.site}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}

function AllocationEditor({
  uid,
  allocations,
  totalWeight,
  weightOk,
  etfScenario,
  onChange,
  onReplace,
  onNormalize,
}: {
  uid: string;
  allocations: Allocation[];
  totalWeight: number;
  weightOk: boolean;
  etfScenario: EtfScenario;
  onChange: (id: AssetId, patch: Partial<Allocation>) => void;
  onReplace: (rows: Allocation[]) => void;
  onNormalize: () => void;
}) {
  const byId = new Map(allocations.map((row) => [row.id, row]));
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const shown = (key: string, value: number) => draft[key] ?? displayNum(value);
  const pieItems = ASSETS.map((asset, index) => ({
    id: asset.id,
    label: asset.shortLabel,
    weight: byId.get(asset.id)?.weight ?? 0,
    color: PIE_COLORS[index % PIE_COLORS.length],
  }));
  const focusBucket = (id: string) => {
    setSelectedId(id);
    const field = document.getElementById(`${uid}-${id}-w`);
    field?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    field?.focus();
  };
  return (
    <div className="alloc">
      <PieChart
        items={pieItems}
        selectedId={selectedId}
        onSelect={focusBucket}
        onChange={(weights) => {
          setDraft({});
          onReplace(
            ASSETS.map((asset) => {
              const current = byId.get(asset.id) ?? defaultAllocation(asset.id, 0, etfScenario);
              const hit = weights.find((row) => row.id === asset.id);
              return hit ? { ...current, weight: hit.weight } : { ...current, weight: current.weight > 0 ? 0 : current.weight };
            }),
          );
        }}
      />
      <p className={weightOk ? "note" : "warn"}>
        {`Soma das fatias: ${formatPct(totalWeight)}%`}
        {!weightOk ? " Enquanto a soma não for 100%, o cálculo usa as fatias em proporção." : ""}
        <HelpTip label="Como dividir a carteira" text={HELP.particao} />
      </p>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setDraft({});
          onNormalize();
        }}
      >
        Normalizar para 100%
      </button>
      {ASSETS.map((asset) => {
        const row = byId.get(asset.id) ?? defaultAllocation(asset.id, 0, etfScenario);
        return (
          <fieldset key={asset.id} className={selectedId === asset.id ? "alloc-row alloc-row-on" : "alloc-row"}>
            <legend>
              {asset.shortLabel}
              <HelpTip label={`O que é ${asset.shortLabel}`} text={asset.help} />
            </legend>
            <Field
              id={`${uid}-${asset.id}-w`}
              label="Fatia da carteira (%)"
              value={shown(`${asset.id}-w`, row.weight)}
              onChange={(value) => {
                setDraft((prev) => ({ ...prev, [`${asset.id}-w`]: value }));
                onChange(asset.id, { weight: parseNum(value) });
              }}
            />
            <Field
              id={`${uid}-${asset.id}-r`}
              label={row.retKind === "real" ? "Rendimento real (% ao ano)" : "Rendimento nominal (% ao ano)"}
              value={shown(`${asset.id}-r`, row.retPct)}
              onChange={(value) => {
                setDraft((prev) => ({ ...prev, [`${asset.id}-r`]: value }));
                onChange(asset.id, { retPct: parseNum(value) });
              }}
            />
          </fieldset>
        );
      })}
    </div>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {help ? <HelpTip label={`Ajuda: ${label}`} text={help} /> : null}
      </label>
      <input
        id={id}
        name={id}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode="decimal"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="next"
      />
    </div>
  );
}

function CurrencyField({
  id,
  label,
  value,
  onChange,
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    const input = inputRef.current;
    const caret = caretRef.current;
    if (!input || caret === null) return;
    input.setSelectionRange(caret, caret);
    caretRef.current = null;
  });

  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {help ? <HelpTip label={`Ajuda: ${label}`} text={help} /> : null}
      </label>
      <input
        ref={inputRef}
        id={id}
        name={id}
        className="currency"
        type="text"
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          const caret = event.target.selectionStart ?? next.length;
          const edited = applyBrlInput(value, next, caret);
          caretRef.current = edited.caret;
          onChange(edited.value);
        }}
        onFocus={() => {
          const next = focusBrl(value);
          if (next !== value) onChange(next);
        }}
        onBlur={() => {
          caretRef.current = null;
          onChange(blurBrl(value));
        }}
        inputMode="decimal"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="next"
      />
    </div>
  );
}

function Check({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  );
}

function ModeOption({
  name,
  checked,
  label,
  onSelect,
}: {
  name: string;
  checked: boolean;
  label: string;
  onSelect: () => void;
}) {
  return (
    <label>
      <input type="radio" name={name} checked={checked} onChange={onSelect} />
      <span>{label}</span>
    </label>
  );
}

function DataTable({
  labelledBy,
  className,
  columns,
  rows,
  numericFrom,
}: {
  labelledBy: string;
  className?: string;
  columns: string[];
  rows: string[][];
  numericFrom: number;
}) {
  const style: Record<string, string> = {};
  columns.forEach((column, index) => {
    if (index === 0) return;
    style[`--label-${index + 1}`] = JSON.stringify(`${column}: `);
  });

  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-labelledby={labelledBy}>
      <table className={className} style={style}>
        <thead>
          <tr>
            {columns.map((column, index) => (
              <th key={column} scope="col" className={index >= numericFrom ? "num" : undefined}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${row[0]}-${rowIndex}`}>
              {row.map((cell, cellIndex) =>
                cellIndex === 0 ? (
                  <th key={cellIndex} scope="row">
                    {cell}
                  </th>
                ) : (
                  <td key={cellIndex} className={cellIndex >= numericFrom ? "num" : undefined}>
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
