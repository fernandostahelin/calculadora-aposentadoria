# Calculadora de aposentadoria com IR (Brasil)

Site estático que estima quanto precisa estar guardado para viver de retiradas até uma idade escolhida e zerar o patrimônio no fim. A simulação é mês a mês e desconta o imposto de renda brasileiro: renda fixa regressiva, LCI/LCA novos a 5% (Lei 15.588/2026) ou isentos até 2026, fundos com come-cotas, ações, FIIs, ETFs no exterior (VOO, VEA, VWO), PGBL/VGBL, a tabela mensal de 2026 com a redução da Lei 15.270/2025, o IRPFM para altas rendas, a parcela isenta de 65 anos e a custódia da B3. A carteira pode ficar em um só investimento ou ser dividida em fatias.

Os valores aparecem em reais. A renda desejada, a outra renda (por exemplo o INSS) e os aportes são corrigidos pelo IPCA.

## Como rodar localmente

É preciso o Node.js 22.

```bash
npm ci
npm run dev
```

O site abre em [http://localhost:5173](http://localhost:5173).

```bash
npm test
npm run build
npm run preview
```

`npm test` roda os testes com Vitest. `npm run build` gera o site em `dist/`. `npm run preview` serve essa pasta.

## Cloudflare Pages

Conecte este repositório no painel do Cloudflare Pages. Não há workflow de deploy no GitHub: a Pages faz o build a partir do branch.

| Configuração | Valor |
| --- | --- |
| Branch de produção | `main` |
| Comando de build | `npm run build` |
| Diretório de saída | `dist` |
| Diretório raiz | `/` |
| Versão do Node.js | `22` |

O repositório inclui `.nvmrc` e `.node-version` com `22`. Se o painel não detectar o arquivo, defina a variável de ambiente `NODE_VERSION` como `22`.

Não é necessário configurar segredo, variável de API nem comando de deploy.
