# Banco Vorcaro — Simulação Educacional de Banco Digital

Simulação completa de banco digital com **Pix**, **Câmbio (USD/EUR)**, **Cofrinho (100% CDI)**, **Investimentos (CDB, Tesouro, Fundo)**, **Empréstimo**, **Seguros**, **Cashback**, **Metas**, **Cartão/Boletos** e **Assistente IA**.

> ⚠️ **Simulação educacional** — nenhum valor é real. Dados salvos localmente no dispositivo (ou no Supabase se configurado).

---

## 🚀 Início Rápido

### Pré-requisitos
- Node.js 18+
- Conta no [Supabase](https://supabase.com) (gratuito)

### Configuração

1. **Clone e instale dependências**
```bash
git clone <repo>
cd banco-vorcaro
npm install
```

2. **Configure o Supabase**
   - Crie um projeto no [Supabase Dashboard](https://app.supabase.com)
   - Execute o SQL em `supabase/schema.sql` no **SQL Editor**
   - Copie `.env.example` para `.env` e preencha:
   ```env
   VITE_SUPABASE_URL=https://seu-projeto.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-anon-aqui
   ```

3. **Desenvolvimento**
```bash
npm run dev
# Abre em http://localhost:5173
```

4. **Build de Produção**
```bash
npm run build
# Gera arquivos em /dist
```

---

## 📱 Funcionalidades

| Área | Funcionalidades |
|------|----------------|
| **Conta** | Saldo, extrato, depósitos/despesas, categorias |
| **Pix** | Transferir, receber, chaves, QR Code, Copia e Cola, limites diários |
| **Cofrinho** | Aplicar/resgatar, rendimento 100% CDI, simulação temporal (1d/1m/1a) |
| **Câmbio** | Comprar/vender USD/EUR, carteira multi-moeda, cotação real (API) ou manual |
| **Investimentos** | CDB (110% CDI), Tesouro (IPCA+6%), Fundo Multimercado (variável), resgate total/parcial, gráfico evolução |
| **Cartão** | Compras, fatura, parcelamento 3x (1ª paga, 2/3 e 3/3 futuras) |
| **Boletos** | Pagamento por descrição/código |
| **Empréstimo** | Contratação, Tabela PRICE 2% a.m., parcelas fixas, pagamento parcial/total, quitação |
| **Seguros** | Pix & Celular (R$ 14,90/mês), Assistência Residencial 24h (R$ 19,90/mês), cobrança mensal automática, cancelamento |
| **Cashback** | Resgate único por recompensa (Boas-vindas R$ 10, Compras QR R$ 5) |
| **Metas** | Criar, acompanhar progresso, aportes rápidos |
| **Extrato** | Filtros por tipo/período, busca por descrição/categoria/valor, agrupamento por mês, paginação e exportação CSV |
| **Insights** | Resumo mensal, comparativo com mês anterior, gastos por categoria, orçamento mensal local e alertas de parcelas/seguros/fatura |
| **Simuladores** | Juros compostos, financiamento PRICE x SAC, aposentadoria e comparador de investimentos (sem movimentar saldo) |
| **Backup** | Exportação JSON dos dados da conta (sem senhas/tokens) |
| **IA** | Assistente contextual (saldo, investimentos, empréstimos, etc.), memória de contexto (5 min), segurança (bloqueia senhas/dados sensíveis), copiar resposta, feedback, sugestões contextuais e entrada por voz (quando o navegador suporta) |

---

## 🗄️ Banco de Dados (Supabase)

### Tabelas
- `perfis` — nome, e-mail, foto, tema, limite Pix
- `contas` — saldo, cofrinho, carteira USD/EUR, cotações, fatura, limite empréstimo
- `transacoes` — lançamentos (entrada/saída), categorias, soft delete
- `metas` — título, valor alvo/atual, ícone, conclusão
- `investimentos` — produto, principal, atual, rendimento, taxa, status, datas
- `emprestimos` — principal, saldo devedor, taxa, parcelas, status
- `parcelas` — número, total, valor, vencimento, status (empréstimo ou cartão)
- `seguros` — nome, preço mensal, próxima cobrança, status (ativo/atrasado/cancelado)
- `cashbacks` — recompensa, valor, status (disponível/resgatado)
- `perguntas_ia` — histórico de perguntas não entendidas (sanitizado)

### Segurança
- **Row Level Security (RLS)** em todas as tabelas — cada usuário acessa só seus dados
- Operações financeiras via **RPCs atômicas** (`SECURITY DEFINER`) — validação de saldo no servidor
- Navegador **nunca altera saldo diretamente** — apenas chama RPCs
- Senhas ficam **apenas no Supabase Auth** (bcrypt), nunca no app

### RPCs Principais
| RPC | Descrição |
|-----|-----------|
| `registrar_transacao` | Lançamento entrada/saída com validação de saldo |
| `investir` / `resgatar_investimento` | Investimentos com taxa por produto |
| `operar_cofrinho` / `simular_cofrinho` | Cofrinho 100% CDI com juros compostos |
| `contratar_emprestimo` / `pagar_emprestimo` | Tabela PRICE 2% a.m. |
| `parcelar_fatura` / `pagar_parcela` | Fatura 3x e parcelas empréstimo |
| `contratar_seguro` / `cancelar_seguro` / `cobrar_seguros_mensais` | Seguros com cobrança automática |
| `resgatar_cashback` | Resgate único por recompensa |
| `operar_cambio` / `atualizar_cotacoes` | Câmbio com verificação de cotação |
| `excluir_transacao` | Soft delete de lançamento do próprio usuário |
| `registrar_pergunta_ia` | Registro sanitizado das perguntas do fallback (somente autenticados) |
| `resetar_conta` | Reset completo (transações, metas, produtos) |

---

## 🤖 Assistente IA (Vorcaro IA)

### Capacidades
- **34 intenções treinadas** (35 com o fallback), com dezenas de frases cada
- **Vocabulário 690+** gírias, abreviações, erros de digitação, expressões regionais
- **Contexto real** — responde com dados da conta (saldo, investimentos, empréstimos, etc.)
- **Memória de contexto (5 min)** — entende perguntas seguidas (ex: "quanto rende o CDB?" → "e o Tesouro?")
- **Segurança** — bloqueia senhas, CPF, cartão, prompt injection; salva perguntas não entendidas em `perguntas_ia`
- **Modo offline/local** — funciona sem IA online; fallback educado com sugestões contextuais
- **Modo online (opcional)** — proxy serverless `api/ai.js` (Vercel Function): defina `VITE_AI_PROXY_URL=/api/ai`; a chave do provedor (`AI_API_KEY`/`OPENAI_API_KEY`, `AI_MODEL`, `AI_BASE_URL`) fica somente no servidor. O proxy valida a origem da requisição (same-origin ou `AI_ALLOWED_ORIGINS`), aplica rate limit por IP (`AI_RATE_LIMIT_MAX`, padrão 20/min) e, quando `SUPABASE_URL`/`SUPABASE_ANON_KEY` estão definidos no servidor, exige o JWT da sessão Supabase enviado pelo app (`Authorization: Bearer ...`)
- **Aprendizado contínuo** — somente perguntas que caem no fallback são enviadas em segundo plano ao RPC `registrar_pergunta_ia`: exige sessão autenticada, reaplica os bloqueios de segurança no cliente e no banco, e nunca atrasa ou interrompe o atendimento

### Exemplos de Perguntas
```
"Qual meu saldo?"
"Quanto rende o CDB?"
"Como resgatar meu investimento?"
"Ver minha carteira de investimentos"
"Como fazer um empréstimo?"
"Quais seguros tem?"
"Resgatar cashback boas-vindas"
"Cotação do dólar"
"Simular 1 mês no Cofrinho"
```

---

## 🧪 Testes

```bash
npm test
# Executa 92 testes: IA, contratos, aprendizado do fallback, utilitários, integração, Pix, finanças, câmbio, investimentos, insights, simuladores e análise de extratos

npm run test:mobile
# E2E Playwright (Chromium, viewport de celular). Primeira execução: npx playwright install chromium
```

---

## 📦 Build & Deploy

### PWA (iOS/Android)
```bash
npm run build
# Abra dist/index.html no celular
# iOS: Safari > Compartilhar > Adicionar à Tela de Início
# Android: Banner de instalação ou botão "Instalar app"
```

### Android APK (Capacitor)
```bash
npm run cap:sync
npm run apk:debug
# APK em android/app/build/outputs/apk/debug/
```

### Vercel/Netlify
- Build command: `npm run build`
- Output directory: `dist`
- Environment variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` e, se ativar a IA online, `VITE_AI_PROXY_URL=/api/ai`, `AI_API_KEY` (ou `OPENAI_API_KEY`), `AI_MODEL`, `AI_BASE_URL`, `AI_ALLOWED_ORIGINS`, `AI_RATE_LIMIT_MAX` e, para exigir login na IA, `SUPABASE_URL`/`SUPABASE_ANON_KEY` no servidor
- Segurança: `vercel.json` aplica headers `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` e `Permissions-Policy`; o service worker recebe versão de cache (`CACHE_NAME`) gerada a cada build e avisa quando há atualização
- CI: `.github/workflows/ci.yml` roda `npm test`, `npm run build` e os testes E2E Playwright a cada push/PR

---

## 📁 Estrutura do Projeto

```
banco-vorcaro/
├── index.html              # App principal (todas as telas)
├── api/
│   ├── ai.js               # Proxy serverless da IA online (Vercel Function)
│   └── vorcaro-system-prompt.js  # System prompt (somente backend)
├── supabase/schema.sql     # Schema completo + RPCs + RLS
├── .env.example            # Template de variáveis
├── js/
│   ├── app.js              # Lógica principal + navegação + IA
│   ├── ai-knowledge.js     # Base de conhecimento IA (34 intenções treinadas)
│   ├── ai-assistant.js     # Orquestrador IA (histórico, segurança, online/offline)
│   ├── ai-contract.js      # Contrato de segurança IA
│   ├── ai-learning.js      # Registro seguro de fallbacks (registrar_pergunta_ia)
│   ├── database.js         # Cliente Supabase + RPCs
│   ├── exchange.js         # Cotações USD/EUR de fontes públicas
│   ├── finance.js          # Regras financeiras puras
│   ├── insights.js         # Resumo mensal, filtros do extrato, CSV e alertas
│   ├── simulators.js       # Simuladores financeiros educacionais
│   ├── pix.js              # BR Code Pix (gerar/parsear)
│   └── utils.js            # Utilitários (formatação, validação)
├── css/                    # Tailwind + estilos customizados
├── tests/                  # 92 testes automatizados + E2E Playwright
├── scripts/                # Build, ícones, APK, geração da base da IA
└── public/                 # PWA manifest, service worker, ícones
```

---

## 🗄️ Configuração do Supabase

Documentação detalhada em `supabase/README.md`: schema, RLS, RPCs financeiras, câmbio, Auth, `perguntas_ia` e checklist de validação.

---

## ⚖️ Licença

MIT — uso educacional. **Não use para transações reais.**