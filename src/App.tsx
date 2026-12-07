import { useId, useMemo, useState } from "react";
import { BalanceChart } from "./Chart.tsx";
import {
  computePlan,
  DEFAULT_FEE,
  DEFAULT_RATE,
  parseNum,
  VEH_OPTIONS,
  type RetMode,
  type Veh,
} from "./calc.ts";
import { compact, formatPct, money } from "./format.ts";

type TableMode = "5" | "1";

const IR_ROWS: string[][] = [
  [
    "Tesouro Direto / CDB",
    "IR só sobre o ganho: 22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima de 720 dias. Padrão 15%. Custódia B3 de 0,20% ao ano no Tesouro (Tesouro Selic isento até R$ 10 mil).",
    "Lei 11.033/2004; B3",
  ],
  [
    "LCI / LCA",
    "Isentas de IR para pessoa física. Normalmente pagam taxa menor: ajuste o rendimento.",
    "Lei 11.033/2004, art. 3º",
  ],
  [
    "PGBL / VGBL regressivo",
    "35% até 2 anos, caindo 5 pontos a cada 2 anos, até 10% acima de 10 anos. Padrão 10%. VGBL: só sobre o ganho; PGBL: sobre todo o resgate.",
    "Lei 11.053/2004",
  ],
  [
    "Tabela progressiva mensal",
    "Isento até R$ 2.428,80; 7,5% (−R$ 182,16); 15% (−R$ 394,16); 22,5% (−R$ 675,49); 27,5% acima de R$ 4.664,68 (−R$ 908,73).",
    "Receita Federal, tabelas 2026",
  ],
  [
    "Redução 2026",
    "Imposto zerado até R$ 5.000/mês; de R$ 5.000,01 a R$ 7.350, redução de R$ 978,62 − 0,133145 × renda; acima disso, sem redução.",
    "Lei 15.270/2025",
  ],
  [
    "Maiores de 65 anos",
    "Parcela isenta adicional de R$ 1.903,98/mês sobre aposentadoria e pensão, inclusive de previdência complementar, somada entre as fontes.",
    "Lei 7.713/1988, art. 6º, XV; Receita Federal",
  ],
];

const ASSUMPTIONS = [
  "Renda fixa: o IR é cobrado só no resgate (como se os títulos fossem longos). Na prática, vencimentos e cupons antecipam o imposto, então o custo real pode ser um pouco maior.",
  "Alíquota regressiva fixa (15% ou 10%): aportes feitos poucos anos antes da retirada pagariam mais no PGBL/VGBL regressivo. Ajuste a alíquota se quiser ser mais conservador.",
  "IR progressivo calculado mês a mês, como retenção na fonte. Não modela 13º, ajuste anual, deduções do PGBL na fase de aportes (até 12% da renda) nem dependentes.",
  "Parcela isenta 65+ em previdência privada: a Receita cita benefícios de entidade de previdência complementar, mas há leituras de que resgates avulsos de PGBL/VGBL não entram. Por isso é opcional.",
  "Correção das faixas do IR pela inflação é uma hipótese: a lei não garante reajuste. Desligue para ver o cenário com faixas congeladas.",
  "A outra renda (INSS) é tratada como bruta e tributada pela tabela progressiva com a parcela isenta 65+.",
  "Se o saldo atual já basta, o capital necessário supõe a mesma proporção de ganho embutido do saldo projetado.",
];

const SOURCES: { title: string; site: string; href: string }[] = [
  {
    title: "Tributação de 2026 – tabela mensal e redução",
    site: "Receita Federal",
    href: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026",
  },
  {
    title: "Lei nº 15.270/2025 (isenção até R$ 5 mil)",
    site: "Planalto",
    href: "https://planalto.gov.br/ccivil_03/_ato2023-2026/2025/lei/l15270.htm",
  },
  {
    title: "Exemplos de aplicação da Lei 15.270/2025",
    site: "Receita Federal",
    href: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/exemplos-de-aplicacao-da-lei-15-270-2025",
  },
  {
    title: "Parcela isenta do declarante com 65 anos ou mais",
    site: "Receita Federal",
    href: "https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/preenchimento/isencao65",
  },
  {
    title: "Lei nº 7.713/1988, art. 6º, XV",
    site: "Planalto",
    href: "https://www.planalto.gov.br/ccivil_03/leis/l7713.htm",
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
    title: "Tarifas do Tesouro Direto",
    site: "B3",
    href: "https://www.b3.com.br/pt_br/produtos-e-servicos/tarifas/tarifas-de-tesouro-direto/",
  },
];

export default function App() {
  const uid = useId();
  const [idade, setIdade] = useState("50");
  const [idadeApos, setIdadeApos] = useState("60");
  const [expectativa, setExpectativa] = useState("85");
  const [renda, setRenda] = useState("8000");
  const [retMode, setRetMode] = useState<RetMode>("anual");
  const [ret, setRet] = useState("10");
  const [ipca, setIpca] = useState("4");
  const [saldo, setSaldo] = useState("300000");
  const [aporte, setAporte] = useState("2000");
  const [inss, setInss] = useState("3000");
  const [inssIdade, setInssIdade] = useState("65");
  const [veh, setVeh] = useState<Veh>("rendafixa");
  const [rate, setRate] = useState("15");
  const [fee, setFee] = useState("0,2");
  const [indexBrackets, setIndexBrackets] = useState(true);
  const [ex65prev, setEx65prev] = useState(true);
  const [simplified, setSimplified] = useState(true);
  const [tableMode, setTableMode] = useState<TableMode>("5");

  const changeVeh = (value: Veh) => {
    setVeh(value);
    setRate(String(DEFAULT_RATE[value]));
    setFee(String(DEFAULT_FEE[value]).replace(".", ","));
  };

  const changeRetMode = (mode: RetMode) => {
    const v = parseNum(ret) / 100;
    const conv = mode === "mensal" ? Math.pow(1 + v, 1 / 12) - 1 : Math.pow(1 + v, 12) - 1;
    setRet((conv * 100).toFixed(mode === "mensal" ? 3 : 2).replace(".", ","));
    setRetMode(mode);
  };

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
    ],
  );

  const isProg = veh === "pgbl_prog" || veh === "vgbl_prog";
  const showRate = veh === "rendafixa" || veh === "vgbl_reg" || veh === "pgbl_reg";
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

  return (
    <div className="page">
      <a className="skip" href="#resultado">
        Ir para o resultado
      </a>
      <header className="masthead">
        <h1>Calculadora de aposentadoria com IR (Brasil)</h1>
        <p className="summary">
          Quanto precisa estar guardado para viver de retiradas até a idade escolhida e zerar o patrimônio no fim, já
          descontando o imposto de renda brasileiro.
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
                label="Expectativa de vida (patrimônio zera aqui)"
                value={expectativa}
                onChange={setExpectativa}
              />
            </fieldset>
            <fieldset className="card">
              <legend>
                <h3>Renda na aposentadoria</h3>
              </legend>
              <Field
                id={`${uid}-renda`}
                label="Renda mensal desejada, líquida de IR (R$ de hoje)"
                value={renda}
                onChange={setRenda}
              />
              <Field
                id={`${uid}-inss`}
                label="Outra renda bruta mensal, ex.: INSS (R$ de hoje)"
                value={inss}
                onChange={setInss}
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
              <Field id={`${uid}-saldo`} label="Saldo já investido hoje (R$)" value={saldo} onChange={setSaldo} />
              <Field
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
              <Field
                id={`${uid}-ret`}
                label={retMode === "anual" ? "Rendimento nominal (% ao ano)" : "Rendimento nominal (% ao mês)"}
                value={ret}
                onChange={setRet}
              />
              <p className="note">{otherRet}</p>
              <Field id={`${uid}-ipca`} label="Inflação esperada – IPCA (% ao ano)" value={ipca} onChange={setIpca} />
              <p className="note">{`Rendimento real líquido de custos: ${formatPct(plan.realAnnual * 100)}% ao ano.`}</p>
            </fieldset>

            <fieldset className="card">
              <legend>
                <h3>Investimento e tributação</h3>
              </legend>
              <div className="field">
                <label htmlFor={`${uid}-veh`}>Onde o dinheiro fica investido</label>
                <select
                  id={`${uid}-veh`}
                  value={veh}
                  onChange={(event) => changeVeh(event.target.value as Veh)}
                >
                  {VEH_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              {showRate ? (
                <Field id={`${uid}-rate`} label="Alíquota de IR aplicada (%)" value={rate} onChange={setRate} />
              ) : null}
              <Field
                id={`${uid}-fee`}
                label="Custos anuais: custódia ou taxa de administração (% ao ano)"
                value={fee}
                onChange={setFee}
              />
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
          <p className={plan.enough ? "status status-ok" : "status status-bad"}>{status}</p>
          <ul className="metrics">
            <li className="metric">
              <p className="metric-value">{money(KReal)}</p>
              <p className="metric-label">{`Capital necessário aos ${Math.round(plan.R)} anos`}</p>
              <p className="metric-detail">em R$ de hoje</p>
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
          </dl>
        </section>

        <section className="block" aria-labelledby="grafico-heading">
          <h2 id="grafico-heading">Saldo ao longo do tempo (R$ de hoje)</h2>
          <p>Acumulação até a aposentadoria e depois retiradas até zerar na expectativa de vida.</p>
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
            <p className="equation">
              retirada bruta ={" "}
              <span className="frac">
                <span className="num">necessidade líquida</span>
                <span className="visually-hidden"> dividido por </span>
                <span className="den">(1 − alíquota × fração de ganho)</span>
              </span>
            </p>
          </div>
          <p>
            Simulação mês a mês com juros compostos mensais, em valores nominais corrigidos pelo IPCA. A renda desejada,
            a outra renda e o aporte sobem com a inflação todo mês, então mantêm o poder de compra. O capital necessário
            é encontrado por busca numérica até o saldo terminar exatamente em zero na idade da expectativa de vida.
          </p>
          <p>
            A fração de ganho de cada retirada vem do custo de aquisição acompanhado na simulação: cada resgate leva a
            mesma proporção de principal e rendimento da carteira. No PGBL o imposto incide sobre todo o resgate; nas
            opções progressivas o resgate soma com a outra renda (INSS) e passa pela tabela mensal.
          </p>
        </section>

        <section className="block" aria-labelledby="regras-heading">
          <h2 id="regras-heading">Regras de IR usadas (2026)</h2>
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

function Field({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={id}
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
