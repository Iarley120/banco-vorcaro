# Banco Vorcaro — Supabase

Este documento explica como provisionar o backend do Banco Vorcaro. O app é uma simulação educacional: mesmo com banco real, **nenhum valor financeiro é real**. A senha nunca fica no app — ela é gerenciada pelo **Supabase Auth**.

## 1. Criar o projeto

1. Crie um projeto em [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. Anote em **Project Settings > API**:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public key` → `VITE_SUPABASE_ANON_KEY`
3. **Nunca use `service_role` no frontend** e nunca coloque `service_role`, chaves da IA ou segredos de provedor no bundle.

Copie o arquivo de exemplo:

```bash
cp .env.example .env
```

Exemplo:

```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=ey...
VITE_AI_PROXY_URL=/api/ai
```

`VITE_AI_PROXY_URL` é opcional; sem ele, a Vorcaro IA responde com a base local.

## 2. Executar o schema

No Supabase, abra **SQL Editor** e execute **todo o conteúdo** de `supabase/schema.sql` em um projeto **vazio antes do primeiro cadastro**.

O script é idempotente para um schema novo, mas **não é uma migração incremental**: `CREATE TABLE IF NOT EXISTS` não adiciona novas colunas nem altera checks em tabelas já criadas. Em banco existente, revise o diff em ambiente de teste e migre explicitamente.

O schema cria:

- Tabelas: `perfis`, `contas`, `transacoes`, `metas`, `investimentos`, `emprestimos`, `parcelas`, `seguros`, `cashbacks` e `perguntas_ia`.
- RLS em todas as tabelas: `authenticated` só lê as próprias linhas.
- 24 rotinas `SECURITY DEFINER` (23 RPCs usadas pelo app e 1 trigger de cadastro).
- Bootstrap automático do usuário: perfil, conta, duas metas e dois cashbacks.

O script faz `BEGIN` no início e `COMMIT` no fim. Se falhar no meio, rode novamente ou revalide o projeto antes de cadastrar usuários.

## 3. Configurar Auth

Em **Authentication > Providers > Email**:

- Ative o e-mail/senha.
- Se quiser exigir confirmação, deixe **Confirm email** habilitado. O app informa o usuário para confirmar antes de entrar.

Em **Authentication > URL Configuration**:

- **Site URL**: o domínio final (ex.: `https://banco-vorcaro.vercel.app`).
- **Redirect URLs**, inclua:
  - `http://localhost:5173` para `npm run dev`
  - `https://SEU-DOMINIO` para produção
  - `https://SEU-DOMINIO/#login` se seu domínio usa o hash de login do app

A recuperação de senha usa `origem#login`. Se o APK não receber o link, configure o domínio do app como Redirect URL ou oriente o fluxo pelo PWA.

## 4. Como o app acessa o banco

### Consultas diretas

O frontend pode apenas **ler** as próprias linhas, via RLS. As credenciais usadas são somente URL + chave anon.

Escritas diretas permitidas:

- `perfis`: `nome`, `foto_url`, `tema`, `modo` e `limite_pix_centavos`
- `metas`: `titulo`, `valor_alvo_centavos` e `icone`

### Operações financeiras

Todas passam por RPCs `SECURITY DEFINER`, sempre validando `auth.uid()` e bloqueando a conta do usuário antes de alterar saldo. As principais:

| RPC | Uso no app |
|---|---|
| `registrar_transacao` | Depósito, lançamento e Pix |
| `criar_meta` / `aportar_meta` | Metas |
| `investir` / `resgatar_investimento` / `atualizar_investimentos` | CDB, Tesouro e Fundo |
| `operar_cofrinho` / `simular_cofrinho` | Cofrinho 100% do CDI |
| `contratar_emprestimo` / `pagar_emprestimo` | Empréstimo |
| `comprar_cartao` / `pagar_fatura` / `parcelar_fatura` / `pagar_parcela` | Cartão e parcelas |
| `contratar_seguro` / `cancelar_seguro` / `cobrar_seguros_mensais` | Seguros |
| `resgatar_cashback` | Cashback único |
| `operar_cambio` / `atualizar_cotacoes` | Compra/venda USD e EUR |
| `excluir_transacao` / `resetar_conta` | Extrato e reset da simulação |
| `registrar_pergunta_ia` | Perguntas não reconhecidas pela IA |

Limite atual do Pix: de **R$ 50,00** a **R$ 5.000,00** por dia, valor salvo no perfil.

## 5. Câmbio

A tela de câmbio tem duas formas de cotação:

1. **Referência online, sem chave**: `js/exchange.js` consulta primeiro a **AwesomeAPI** e, se falhar, a **ExchangeRate-API aberta**. USD e EUR são validados em conjunto; se não houver um par válido, o app mantém a última cotação.
2. **Fallback manual**: os campos “1 Dólar (USD) em R$” e “1 Euro (EUR) em R$” podem ser editados a qualquer momento.

Antes de comprar/vender, o app salva a cotação com `atualizar_cotacoes`. O RPC `operar_cambio` compara a cotação da tela com a cotação travada na tabela `contas` e usa a cotação do banco para o cálculo. A compra arredonda para cima (`ceil`) e a venda para baixo (`floor`), exatamente como o preview da tela.

## 6. Perguntas para treinamento da IA

Quando a Vorcaro IA cai no fallback e o usuário está logado, o app envia a pergunta para `registrar_pergunta_ia`.

O RPC:

- salva somente texto de 1 a 1.000 caracteres em `perguntas_ia`;
- remove HTML e caracteres de controle;
- rejeita perguntas que parecem conter senha, CPF, cartão ou código de segurança;
- só aceita `authenticated` e grava `usuario_id` do próprio usuário.

Nenhuma resposta da IA é persistida nessa tabela.

## 7. Publicar na Vercel

Na Vercel, configure as variáveis de ambiente:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_AI_PROXY_URL` (opcional)

Segredos de backend, se a IA online for usada, ficam apenas nas variáveis da função:

- `AI_API_KEY` ou `OPENAI_API_KEY`
- `AI_BASE_URL`
- `AI_MODEL`
- `AI_ALLOWED_ORIGINS` (opcional)

O `vercel.json` já define build, rewrites do PWA e cache dos assets.

## 8. Checklist de validação

1. Rode `supabase/schema.sql` em projeto vazio.
2. Configure `.env` e reinicie `npm run dev`.
3. Cadastre um usuário novo.
4. Confirme, se a confirmação de e-mail estiver ativa, e entre.
5. Faça um depósito e um Pix.
6. Aplique no Cofrinho e simule rendimento.
7. Investir e resgatar um valor pequeno.
8. Atualize cotações online e execute compra/venda de USD.
9. Contrate e cancele um seguro.
10. Pergunte algo não reconhecido à IA e confirme que `perguntas_ia` recebe a pergunta.
11. Faça logout, feche o app e entre novamente para validar a sessão persistida.

## 9. Problemas comuns

- **“Supabase não configurado”**: `.env` ausente ou variáveis sem `VITE_`.
- **“Email not confirmed”**: confirme o e-mail ou desative a confirmação em ambiente de teste.
- **“Sua sessão não tem permissão…”**: sessão expirada ou o usuário logado não é dono da linha; entre novamente.
- **“Cotação desatualizada”**: alguém alterou a cotação em outro dispositivo; toque em buscar ou ajuste manualmente e opere de novo.
- **Novos campos não aparecem em banco antigo**: o schema inicial não é migração automática; rode o diff necessário em ambiente de teste.
- **Usuário criado antes do schema**: execute a versão atual de `supabase/schema.sql`. Ao final do trigger, o script recupera usuários existentes no Auth e cria somente os registros iniciais ausentes, sem apagar ou substituir dados.
