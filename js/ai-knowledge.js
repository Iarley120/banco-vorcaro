// ==========================================================================
// BANCO VORCARO — BASE DE CONHECIMENTO DO ASSISTENTE VIRTUAL (IA TREINADA)
// ==========================================================================
// Este módulo é o "cérebro" treinado do assistente do Banco Vorcaro.
// Ele funciona como o atendimento digital de um banco real:
//   1. VOCABULÁRIO: dicionário de sinônimos, gírias, abreviações e erros de
//      digitação (o cliente escreve "qro fzer pix" e a IA entende).
//   2. INTENÇÕES: cada intenção (saldo, pix, cofrinho...) é treinada com
//      frases e palavras-chave, com pesos, como um modelo de classificação.
//   3. MOTOR: pontua cada intenção, aplica prioridade e escolhe a resposta.
//   4. RESPOSTAS: atendimento educado, claro e seguro (padrão bancário),
//      com dados reais da conta injetados pelo app via contexto.
// ==========================================================================

// --------------------------------------------------------------------------
// 1) NORMALIZAÇÃO DE TEXTO
// --------------------------------------------------------------------------
const ACCENT_MAP_REGEX = /[\u0300-\u036f]/g;

function normalizeText(input) {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(ACCENT_MAP_REGEX, '')
    .replace(/[^a-z0-9\s@.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// --------------------------------------------------------------------------
// 2) VOCABULÁRIO TREINADO
//    Mapeia gírias, abreviações e erros de digitação para a palavra oficial.
// --------------------------------------------------------------------------
const VOCABULARIO_TREINADO = {
  // Gírias e abreviações de chat
  vc: 'voce',
  vcs: 'voces',
  qro: 'quero',
  quro: 'quero',
  kero: 'quero',
  keria: 'queria',
  qnd: 'quando',
  cmg: 'comigo',
  pq: 'porque',
  tbm: 'tambem',
  tb: 'tambem',
  td: 'tudo',
  hj: 'hoje',
  hjj: 'hoje',
  aki: 'aqui',
  dps: 'depois',
  blz: 'beleza',
  obg: 'obrigado',
  vlw: 'obrigado',
  flw: 'tchau',
  eai: 'e ai',
  oq: 'o que',
  naum: 'nao',
  nn: 'nao',
  mto: 'muito',
  mt: 'muito',

  // Erros de digitação — produtos e serviços
  sado: 'saldo',
  slado: 'saldo',
  salldo: 'saldo',
  sald: 'saldo',
  saldoo: 'saldo',
  salado: 'saldo',
  salgo: 'saldo',
  sldo: 'saldo',
  cofrino: 'cofrinho',
  cofriho: 'cofrinho',
  cofrinhow: 'cofrinho',
  cofrin: 'cofrinho',
  emprestmo: 'emprestimo',
  imprestimo: 'emprestimo',
  emprestio: 'emprestimo',
  empretimo: 'emprestimo',
  cratao: 'cartao',
  cartaoo: 'cartao',
  crataoo: 'cartao',
  dolr: 'dolar',
  doolar: 'dolar',
  dola: 'dolar',
  uds: 'usd',
  euru: 'euro',
  picx: 'pix',
  pixs: 'pix',
  pies: 'pix',
  estrato: 'extrato',
  extato: 'extrato',
  faturra: 'fatura',
  fatua: 'fatura',
  boletoo: 'boleto',
  bolet: 'boleto',
  seguru: 'seguro',
  seguruo: 'seguro',
  senah: 'senha',
  senhas: 'senha',
  golpy: 'golpe',
  golpea: 'golpe',
  fraudea: 'fraude',
  cancio: 'cambio',
  canbio: 'cambio',
  cotassao: 'cotacao',
  cotaassao: 'cotacao',
  instalr: 'instalar',
  instalaro: 'instalar',
  baixae: 'baixar',
  tranferir: 'transferir',
  trnasferir: 'transferir',
  tranferencia: 'transferencia',
  transferiria: 'transferencia',
  depositr: 'depositar',
  deposito2: 'deposito',
  metas2: 'metas',
  objtivo: 'objetivo',
  objtetivo: 'objetivo',
  atendimeto: 'atendimento',
  atendimetno: 'atendimento',
  supote: 'suporte',
  sopote: 'suporte',
  tarifa2: 'tarifa',
  tarifaas: 'tarifa',
};

function applyVocabulary(tokens) {
  return tokens.map(token => VOCABULARIO_TREINADO[token] || token);
}

// --------------------------------------------------------------------------
// 3) RESPOSTAS PADRÃO (utilidades de formatação — sobrescritas pelo app)
// --------------------------------------------------------------------------
function defaultFormatBRL(cents) {
  const value = (Number(cents) || 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function defaultFormatForeign(cents, currency) {
  const value = (Number(cents) || 0) / 100;
  const symbol = currency === 'EUR' ? '€' : 'US$';
  return `${symbol} ${value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function firstName(fullName) {
  return String(fullName || '').trim().split(/\s+/)[0] || '';
}

// O app informa explicitamente quando não há sessão ativa; undefined mantém
// compatibilidade com testes e contextos legados que já trazem os dados.
function hasAccountContext(ctx) {
  return ctx.isLogged !== false;
}

function loginRequiredReply() {
  return 'Para ver os **dados da sua conta**, entre na sua conta primeiro. 🔐\n\n• Na tela inicial, toque em **Entrar** (ou **Criar conta**, se for a primeira vez).\n• Depois volte aqui que eu consulto **saldo**, **extrato**, **Cofrinho** e mais.\n\nEnquanto isso, posso ajudar com dúvidas sobre **Pix**, **Cofrinho**, **Câmbio** ou **segurança**. 💜';
}

function pixLimitFrom(ctx) {
  const value = Number(ctx.pixDailyLimitCents ?? ctx.dailyPixLimitCents);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

// --------------------------------------------------------------------------
// 4b) CONTEXTO DE CONVERSA (memória de intenção anterior)
// --------------------------------------------------------------------------
let lastIntent = null;
let lastIntentTime = 0;
const INTENT_CONTEXT_WINDOW_MS = 5 * 60 * 1000; // 5 minutos

function setLastIntent(intentId) {
  lastIntent = intentId;
  lastIntentTime = Date.now();
}

function getLastIntent() {
  if (Date.now() - lastIntentTime > INTENT_CONTEXT_WINDOW_MS) {
    lastIntent = null;
    return null;
  }
  return lastIntent;
}

function clearLastIntent() {
  lastIntent = null;
  lastIntentTime = 0;
}

// --------------------------------------------------------------------------
// 5) CATÁLOGO DE INTENÇÕES TREINADAS
//    - phrases:   frases exatas (peso 3 — altíssima confiança)
//    - strong:    palavras decisivas (peso 2 — identificam o produto)
//    - keywords:  palavras de apoio (peso 1 — dão contexto)
//    - priority:  desempate (menor = ganha)
//    - answer(ctx): atendimento educado, com dados da conta quando cabível
// --------------------------------------------------------------------------
const intents = [
  {
    id: 'greeting',
    priority: 1,
    phrases: ['bom dia', 'boa tarde', 'boa noite', 'tudo bem', 'como vai', 'e ai'],
    strong: ['oi', 'ola', 'opa', 'salve', 'eae', 'fala'],
    keywords: ['bom', 'dia', 'tarde', 'noite'],
    answer(ctx) {
      const name = firstName(ctx.userName);
      const hora = new Date().getHours();
      const periodo = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite';
      return `${periodo}${name ? `, **${name}**` : ''}! 😊 Seja muito bem-vindo(a) ao atendimento do **Banco Vorcaro**!\n\nSou a **Vorcaro IA**, seu assistente virtual 💜 e será um enorme prazer te ajudar.\n\nPosso te ajudar com:\n• 💰 **Saldo e extrato** da sua conta\n• ⚡ **Pix**, QR Code e Copia e Cola\n• 🐖 **Cofrinho** (100% CDI), 🌎 **Câmbio**, 💳 **Cartão**\n• 🧾 **Boletos**, 🏦 **Empréstimo** e 🛡️ **Seguros**\n• 🎯 **Metas** de economia e 🔒 **segurança** da conta\n\nSobre o que você gostaria de saber hoje? 😊`;
    },
  },
  {
    id: 'farewell',
    priority: 1,
    phrases: ['ate logo', 'ate mais', 'ate amanha', 'boa noite fico'],
    strong: ['tchau', 'adeus', 'falou', 'fui'],
    keywords: ['ate'],
    answer() {
      return 'Foi um imenso prazer ajudar você! 💜🙏\n\nO **Banco Vorcaro** está sempre à sua disposição — **24 horas**, todos os dias ✨\nSe surgir qualquer dúvida sobre sua conta, Pix, Cofrinho ou investimentos, estarei aqui para te atender.\n\n**Até logo!** 👋😊';
    },
  },
  {
    id: 'thanks',
    priority: 1,
    phrases: ['muito obrigado', 'muito obrigada', 'valeu demais', 'muito grato'],
    strong: ['obrigado', 'obrigada', 'valeu', 'grato', 'gratidao'],
    keywords: [],
    answer() {
      return 'Eu que agradeço a sua confiança! 💜😊\n\nFoi um prazer atender você. Estou sempre à disposição, a qualquer hora do dia ✨\nÉ só me chamar para perguntar sobre **saldo**, **Pix**, **Cofrinho**, **Câmbio** ou qualquer serviço do **Banco Vorcaro**. 🤝';
    },
  },
  {
    id: 'about',
    priority: 2,
    phrases: ['quem e voce', 'o que e voce', 'voce e uma ia', 'voce e humano', 'como te chamo', 'qual seu nome', 'quem te criou'],
    strong: ['assistente', 'chatbot', 'robo', 'virtual'],
    keywords: ['inteligencia', 'artificial'],
    answer() {
      return 'Prazer, eu sou a **Vorcaro IA**! 🤖💜\n\n• Atendo você **24 horas por dia**, todos os dias, direto no app ✨\n• Conheço todos os produtos do banco: conta, ⚡ **Pix**, 🐖 **Cofrinho**, 🌎 **Câmbio**, 💳 **Cartão**, 🧾 **Boletos**, 🏦 **Empréstimo**, 🛡️ **Seguros** e 🎯 **Metas**\n• Respondo com base na sua conta **em tempo real**, quando você está logado\n\n⚠️ **Importante:** sou uma simulação educacional e, por segurança, **nunca peço sua senha** nem dados sensíveis pelo chat. 🔒';
    },
  },
  {
    id: 'capabilities',
    priority: 2,
    phrases: ['o que voce faz', 'como pode ajudar', 'o que posso perguntar', 'me ajude', 'preciso de ajuda', 'lista de servicos'],
    strong: ['ajuda', 'duvidas'],
    keywords: ['pode', 'funcoes', 'perguntar'],
    answer() {
      return 'Com imenso prazer! 😊 Posso te ajudar com **tudo** no Banco Vorcaro:\n\n**💰 Conta**\n• Saldo, extrato, lançamentos e categorias.\n**⚡ Pix**\n• Transferir, receber, chaves, QR Code e Copia e Cola, limites diários.\n**🐖 Cofrinho**\n• Aplicar, resgatar e render 100% do CDI.\n**🌎 Câmbio**\n• Comprar/vender **Dólar (USD)** e **Euro (EUR)**, cotações e carteira.\n**💳 Banco**\n• Cartão e fatura, boletos, empréstimo pessoal e seguros.\n**🎯 Metas**\n• Criar metas, acompanhar progresso e guardar dinheiro.\n**🔒 Segurança**\n• Senha forte, golpes e boas práticas.\n\nÉ só perguntar, por favor 😊 — por exemplo: *"Como faço um Pix?"* ou *"Quanto tenho no Cofrinho?"* 💜';
    },
  },
  {
    id: 'balance',
    priority: 3,
    phrases: ['qual meu saldo', 'meu saldo', 'quanto tenho', 'quanto dinheiro tenho', 'saldo da conta', 'consultar saldo', 'saldo atual'],
    strong: ['saldo'],
    keywords: ['conta', 'disponivel', 'total'],
    answer(ctx) {
      if (!hasAccountContext(ctx)) return loginRequiredReply();
      const fmt = ctx.formatCents || defaultFormatBRL;
      const totalIn = (ctx.transactions || []).filter(tx => tx.type === 'entrada').reduce((t, tx) => t + (Number(tx.amountCents) || 0), 0);
      const totalOut = (ctx.transactions || []).filter(tx => tx.type === 'saida').reduce((t, tx) => t + (Number(tx.amountCents) || 0), 0);
      return 'Claro! 😊 Com prazer, aqui está o resumo da sua conta: 💰\n\n• Saldo disponível: **' + fmt(ctx.balanceCents) + '**\n• Total de entradas: **' + fmt(totalIn) + '** 🟢\n• Total de saídas: **' + fmt(totalOut) + '** 🔴\n• Cofrinho (separado do saldo): **' + fmt(ctx.cofrinhoBalanceCents) + '** 🐖\n\n💡 Dica: toque no **olho** no topo da tela para ocultar ou exibir o saldo. Para ver o detalhe, acesse **Extrato**. Se precisar de mais alguma coisa, estou por aqui! 💜';
    },
  },
  {
    id: 'hide_balance',
    priority: 2,
    phrases: ['esconder saldo', 'ocultar saldo', 'mostrar saldo', 'esconder o valor', 'privacidade saldo'],
    strong: ['esconder', 'ocultar'],
    keywords: ['saldo', 'olho', 'mostrar'],
    answer() {
      return 'Ótima preocupação com a sua privacidade! 👏😊\n\nPara proteger seus valores:\n• Toque no **ícone de olho** 👁️ no topo da tela inicial para **ocultar** o saldo.\n• Toque novamente para **exibir** quando quiser.\n\nAssim, ninguém ao seu lado vê seus valores. 🔐💜';
    },
  },
  {
    id: 'statement',
    priority: 3,
    phrases: ['ver extrato', 'meu extrato', 'historico de transacoes', 'minhas transacoes', 'meus lancamentos', 'extrato da conta', 'entradas e saidas'],
    strong: ['extrato', 'historico', 'transacoes', 'lancamentos'],
    keywords: ['movimentacoes', 'compras', 'detalhes'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      const recentes = (ctx.transactions || []).slice(-5).reverse().map(tx =>
        `• ${tx.type === 'entrada' ? '🟢' : '🔴'} **${tx.title}** — ${tx.type === 'entrada' ? '+' : '-'}${fmt(tx.amountCents)} (${tx.category || 'Outros'})`
      ).join('\n');
      return 'Claro! 😊 Segue seu extrato: 📋\n\nAcesse a aba **Extrato** no menu inferior para ver todas as movimentações, filtrar por **Entradas** 🟢 ou **Saídas** 🔴 e conferir o resumo por categoria.\n\n**Seus últimos lançamentos:**\n' + (recentes || 'Você ainda não tem movimentações registradas. Faça seu primeiro depósito — será um prazer te orientar! 💰') + '\n\nSe quiser, posso te explicar qualquer lançamento. 💜';
    },
  },
  {
    id: 'deposit',
    priority: 3,
    phrases: ['como depositar', 'fazer um deposito', 'colocar dinheiro', 'adicionar dinheiro', 'depositar dinheiro', 'recarga de saldo'],
    strong: ['depositar', 'deposito', 'recarga'],
    keywords: ['dinheiro', 'saldo', 'valor'],
    answer() {
      return 'Com prazer! 😊 Depositar é rapidinho: 💵\n\n**Como depositar (entrada):**\n1. Toque em **Depositar** no carrossel ou no botão **Lançar (+)**.\n2. Selecione **Depositar (Entrada)**.\n3. Informe o **valor** e uma **descrição** (ex.: "Salário", "Venda").\n4. Escolha a **categoria** e confirme. ✅\n\nO valor entra imediatamente no seu saldo disponível. 💰💜';
    },
  },
  {
    id: 'withdraw',
    priority: 3,
    phrases: ['como sacar', 'fazer um saque', 'sacar dinheiro', 'levantar dinheiro', 'saque no caixa'],
    strong: ['sacar', 'saque'],
    keywords: ['dinheiro', 'caixa', '24h'],
    answer() {
      return 'Obrigado pela sua pergunta! 😊 Aqui vai uma explicação importante:\n\n**Sobre saques:** 🏧\nO Banco Vorcaro é uma **simulação educacional** e não possui saque em dinheiro físico ou caixa eletrônico.\n\nMas não se preocupe! Com seu saldo você pode:\n• ⚡ **Transferir via Pix** para outra conta.\n• 🐖 **Aplicar no Cofrinho** para render 100% do CDI.\n• 🌎 **Comprar Dólar/Euro** na aba Câmbio.\n• 🧾 **Pagar boletos** e a **fatura do cartão**.\n\nPosso te ajudar com algum desses? 💜';
    },
  },
  {
    id: 'pix_transfer',
    priority: 3,
    phrases: ['como fazer um pix', 'fazer pix', 'enviar pix', 'mandar dinheiro', 'fazer uma transferencia', 'como transferir', 'pix para alguem', 'enviar dinheiro'],
    strong: ['pix', 'transferir', 'transferencia'],
    keywords: ['enviar', 'mandar', 'pagar', 'chave'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      const limite = fmt(ctx.dailyPixLimitCents);
      const usado = fmt(ctx.usedPixTodayCents);
      return 'Claro! 😊 Vou te ensinar o passo a passo do Pix: ⚡\n\n**Como fazer um Pix:**\n1. Toque em **Transferir** no carrossel ou acesse a aba **Pix**.\n2. Informe o **destinatário** e uma **chave Pix válida** (CPF/CNPJ, celular, e-mail ou chave aleatória).\n3. Digite o **valor** e confirme. ✅\n\n**Dados da sua conta:**\n• Saldo disponível: **' + fmt(ctx.balanceCents) + '** 💰\n• Limite diário Pix: **' + limite + '** (utilizado hoje: **' + usado + '**) 📏\n\n💡 Dica: ajuste seu limite diário em **Perfil > Limite Diário Pix**. Qualquer dúvida, estou por aqui! 💜';
    },
  },
  {
    id: 'pix_receive',
    priority: 3,
    phrases: ['receber um pix', 'receber pix', 'minha chave pix', 'qual minha chave', 'cadastrar chave pix', 'criar chave pix', 'cobrar alguem', 'receber cobranca'],
    strong: ['chave'],
    keywords: ['pix', 'receber', 'cobrar', 'cadastrar', 'copiar'],
    answer() {
      return 'Com prazer! 😊 Receber Pix no Banco Vorcaro é assim: 📥\n\n• Sua **chave Pix aleatória Vorcaro** fica disponível na aba **Pix > Receber** — toque para **copiar** 🔑 e enviar a quem vai te pagar.\n• Também é possível **gerar um QR Code** de cobrança 📷 com valor e descrição.\n• Chaves válidas: **CPF/CNPJ**, **celular**, **e-mail** e **chave aleatória**.\n\nQuando alguém te pagar, o valor cai direto no seu saldo e aparece no extrato. ⚡💜';
    },
  },
  {
    id: 'pix_qr',
    priority: 3,
    phrases: ['qr code', 'ler qr code', 'escanear qr', 'codigo copia e cola', 'copia e cola', 'código copia e cola', 'pagar com qr code', 'ler codigo pix'],
    strong: ['qr', 'escanear', 'scanear'],
    keywords: ['code', 'qrcode', 'camera', 'codigo', 'cola', 'galeria'],
    answer() {
      return 'Claro! 😊 Te explico os dois jeitos de pagar com QR Code Pix: 📷\n\n**📷 Pagar com QR Code:**\n1. Abra **Pix > Ler QR Code**.\n2. Use a **câmera** (traseira ou frontal), **leia da galeria** ou **simule uma leitura**.\n3. Confira os dados e confirme o pagamento. ✅\n\n**📋 Pagar com Copia e Cola:**\n1. Copie o código EMV do Pix (começa com "000201...").\n2. Acesse **Pix > Copia e Cola** e cole o código.\n3. O sistema valida o BR Code e usa o valor embutido, se houver.\n\n💡 Dica: o botão **Preencher Exemplo** carrega um código de teste da Cafeteria Vorcaro Express. Qualquer dúvida, estou por aqui! 💜';
    },
  },
  {
    id: 'pix_limit',
    priority: 2,
    phrases: ['limite pix', 'limite diario pix', 'limite de transferencia', 'mudar limite pix', 'aumentar limite pix', 'limite de valor'],
    strong: [],
    keywords: ['pix', 'limite', 'diario'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      return 'Com prazer! 😊 Aqui estão as informações do seu limite Pix: 📏\n\n• Seu limite atual: **' + fmt(ctx.dailyPixLimitCents) + '** por dia.\n• Utilizado hoje: **' + fmt(ctx.usedPixTodayCents) + '** 📊\n\n**Para ajustar:**\n1. Acesse **Perfil**.\n2. Toque em **Limite Diário Pix**.\n3. Escolha um valor entre **R$ 500,00** e **R$ 5.000,00**. ✅\n\n⚠️ Pagamentos que excederem o limite disponível do dia serão bloqueados — é uma proteção para você. 🔒💜';
    },
  },
  {
    id: 'cofrinho',
    priority: 3,
    phrases: ['como render dinheiro', 'render no cofrinho', 'como funciona o cofrinho', 'cofrinho vorcaro', 'aplicar no cofrinho', 'resgatar do cofrinho', 'simular rendimento', 'render como poupanca'],
    strong: ['cofrinho', 'render', 'rendimento', 'cdi'],
    keywords: ['aplicar', 'resgatar', 'investir', 'poupanca', 'juros'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      return 'Ótima escolha! 😊 Investir no Cofrinho é um dos melhores hábitos financeiros: 🐖✨\n\n**Cofrinho do Banco Vorcaro — 100% CDI:**\n\n**Como funciona:**\n1. Acesse **Banco > Render (Cofrinho)** ou toque em **Render** no carrossel.\n2. Informe o valor e escolha **Aplicar** (envia do saldo para o Cofrinho) ou **Resgatar** (devolve ao saldo).\n3. Use **Simular Rendimento Agora** para ver o dinheiro crescer. 📈\n\n**Seu Cofrinho agora:**\n• Valor aplicado: **' + fmt(ctx.cofrinhoBalanceCents) + '** 💰\n• Rendimentos acumulados: **' + fmt(ctx.cofrinhoEarnedCents) + '** 🌱\n\n💡 O Cofrinho rende **100% do CDI** — historicamente muito mais que a poupança — e o resgate é imediato. Qualquer dúvida, estou por aqui! 💜';
    },
  },
  {
    id: 'exchange',
    priority: 3,
    phrases: ['comprar dolar', 'comprar euro', 'vender dolar', 'vender euro', 'cotacao do dolar', 'cotacao do euro', 'carteira de moedas', 'como funciona o cambio', 'converter moeda', 'dolar e euro'],
    strong: ['dolar', 'euro', 'usd', 'eur', 'cambio', 'cotacao'],
    keywords: ['moeda', 'carteira', 'comprar', 'vender', 'converter', 'divisa', 'internacional'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      const fmtF = ctx.formatForeignCents || defaultFormatForeign;
      return 'Claro! 😊 Aqui estão as informações de câmbio: 🌎💱\n\n**Cotações atuais:**\n• 1 USD = **' + fmt(ctx.quoteUSDCents) + '** 💵\n• 1 EUR = **' + fmt(ctx.quoteEURCents) + '** 💶\n\n**Sua carteira:**\n• Dólares: **' + fmtF(ctx.walletUSDCents, 'USD') + '**\n• Euros: **' + fmtF(ctx.walletEURCents, 'EUR') + '**\n\n**Como operar:**\n1. Acesse a aba **Câmbio** (ou **Dólar/Euro** no carrossel).\n2. Escolha **Comprar** ou **Vender**.\n3. Informe o valor e confirme — a conversão usa a cotação vigente. ✅\n\n💡 A carteira em moeda estrangeira fica separada do saldo em reais. Se precisar de mais alguma coisa, estou por aqui! 💜';
    },
  },
  {
    id: 'card',
    priority: 3,
    phrases: ['cartao de credito', 'limite do cartao', 'pagar fatura', 'minha fatura', 'compra no cartao', 'bloquear cartao', 'cartao vorcaro', 'fechar fatura'],
    strong: ['cartao', 'fatura'],
    keywords: ['credito', 'debito', 'compra', 'compras', 'limite', 'bloquear', 'pagar'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      return 'Com prazer! 😊 Aqui está tudo sobre o seu cartão: 💳\n\n**Condições:**\n• Limite total: **R$ 5.000,00** 📏\n• Sem anuidade e sem tarifas. 🆓💜\n\n**Sua fatura atual:** **' + fmt(ctx.cardInvoiceCents) + '** 🧾\n\n**Como usar:**\n1. Na aba **Banco > Cartão**, registre uma **compra** (o valor entra na fatura).\n2. Pague a fatura com o saldo da conta em **Pagar Fatura**. ✅\n3. A fatura excede o limite? O sistema bloqueia novas compras — é uma proteção para você. 🔒\n\n⚠️ Esta é uma simulação educacional — não há cartão físico.';
    },
  },
  {
    id: 'boleto',
    priority: 3,
    phrases: ['pagar boleto', 'pagar um boleto', 'como pagar boleto', 'codigo de barras', 'pagar contas', 'boleto de conta'],
    strong: ['boleto'],
    keywords: ['pagar', 'conta', 'codigo', 'barras', 'contas'],
    answer() {
      return 'Claro! 😊 Pagar boleto é simples e rápido: 🧾\n\n**Como pagar um boleto:**\n1. Acesse **Banco > Boletos**.\n2. Informe a **descrição** ou o **código** do boleto.\n3. Digite o **valor** e confirme. ✅\n\nO valor é debitado do saldo na hora e a conta aparece no extrato como "Boleto: <descrição>". 📋\n\n⚠️ Por favor, confira sempre o saldo antes de pagar — se for insuficiente, a operação é bloqueada para sua segurança. 🔒💜';
    },
  },
  {
    id: 'loan',
    priority: 3,
    phrases: ['fazer um emprestimo', 'pegar emprestimo', 'emprestimo pessoal', 'quero um emprestimo', 'como funciona o emprestimo', 'credito pessoal', 'pedir dinheiro emprestado'],
    strong: ['emprestimo', 'financiamento'],
    keywords: ['credito', 'parcelas', 'juros', 'pegar'],
    answer() {
      return 'Com prazer! 😊 Vou te explicar como funciona o empréstimo: 🏦\n\n**Empréstimo pessoal Vorcaro:**\n1. Acesse **Banco > Empréstimo**.\n2. Informe o valor desejado — o **mínimo é R$ 10,00**.\n3. Confirme e o valor cai direto no seu saldo. ✅\n\n**Dicas do seu banco:** 💜\n• Pegue apenas o necessário — todo empréstimo gera compromisso futuro.\n• Use o **Cofrinho** 🐖 para criar reserva e depender menos de crédito.\n\n⚠️ Simulação educacional: nenhum valor real é movimentado.';
    },
  },
  {
    id: 'insurance',
    priority: 3,
    phrases: ['contratar seguro', 'os seguros', 'como funcionam os seguros', 'seguro vorcaro', 'tipos de seguro', 'protecao vorcaro'],
    strong: ['seguro', 'seguros'],
    keywords: ['contratar', 'protecao', 'assinatura', 'seguradora'],
    answer() {
      return 'Com prazer! 😊 Proteção é sempre uma boa ideia: 🛡️\n\n**Seguros do Banco Vorcaro:**\n\nNa aba **Banco > Seguros** você encontra as proteções disponíveis para contratar:\n• Escolha o seguro desejado e toque em **Contratar**.\n• O valor da assinatura é debitado do saldo na hora. ✅\n• A contratação aparece no seu extrato. 📋\n\n💡 Seguro é proteção financeira contra imprevistos: avalie cobertura e custo antes de contratar.\n\n⚠️ Simulação educacional — não há apólice real. 💜';
    },
  },
  {
    id: 'goals',
    priority: 3,
    phrases: ['minhas metas', 'como criar uma meta', 'como funciona as metas', 'criar meta', 'guardar dinheiro numa meta', 'concluir meta', 'reserva de emergencia', 'planejamento financeiro'],
    strong: ['metas', 'meta'],
    keywords: ['objetivo', 'guardar', 'economia', 'sonho', 'planejar', 'progresso'],
    answer(ctx) {
      const fmt = ctx.formatCents || defaultFormatBRL;
      const lista = (ctx.goals || []).map(g => {
        const pct = g.targetCents > 0 ? Math.min(100, Math.round((g.currentCents / g.targetCents) * 100)) : 0;
        return `• 🎯 **${g.title}**: ${fmt(g.currentCents)} / ${fmt(g.targetCents)} (${pct}%)`;
      }).join('\n');
      return 'Que bom te ver planejando o futuro! 😊✨ Aqui estão suas metas:\n\n' + (lista || 'Você ainda não tem metas cadastradas — será um prazer te ajudar a criar a primeira! 🎯') + '\n\n**Como usar:**\n1. Acesse a aba **Metas**.\n2. Toque em **+ R$ 100** para guardar rapidinho ou crie uma **nova meta** com valor alvo.\n3. Acompanhe a barra de progresso até concluir. 🏆\n\n💡 Dica do banco: comece pela **Reserva de Emergência** — o ideal é acumular de 3 a 6 meses dos seus gastos. 💜';
    },
  },
  {
    id: 'security',
    priority: 2,
    phrases: ['meu pagamento caiu', 'fui enganado', 'perdi minha senha', 'esqueci a senha', 'conta invadida', 'clonaram meu cartao', 'como criar senha forte', 'dicas de seguranca', 'nao compartilhe'],
    strong: ['golpe', 'golpista', 'fraude', 'fraudes', 'phishing', 'scam', 'roubo', 'invasao', 'phising'],
    keywords: ['senha', 'seguranca', 'bloquear', 'suspeito', 'desconhecido', 'engano', 'violada'],
    answer() {
      return 'Sua segurança é a nossa prioridade. Obrigado por perguntar! 🙏🔒\n\n**Sua senha:**\n• Use **8+ caracteres**, com **maiúscula**, **número** e **símbolo** (o cadastro só aprova senha nível Verde/Seguro). ✅\n• **Nunca compartilhe** — nenhum banco solicita senha por telefone, e-mail ou chat. 🚫\n\n**Golpes mais comuns — fique atento(a):** ⚠️\n• **Phishing:** links falsos que imitam o banco. Por favor, desconfie e nunca clique.\n• **Falsa central de atendimento:** ligações pedindo "confirmação de dados". Desligue. 📵\n• **Pix falso (enganação):** golpistas pressionam para pagamento urgente. Confira sempre o destinatário.\n• **Engenharia social:** emocionam ou apressam você para agir sem pensar.\n\n**Em caso de suspeita, por gentileza:**\n1. Troque sua senha imediatamente. 🔐\n2. Revise seu extrato em busca de movimentações estranhas. 📋\n3. Não realize novos pagamentos até se certificar da situação.\n\n💡 Regra de ouro: **se hesitou, não pagou certo.** Desconfie sempre de urgência. Estou aqui para o que precisar! 💜';
    },
  },
  {
    id: 'support',
    priority: 2,
    phrases: ['falar com atendente', 'falar com humano', 'atendimento humano', 'central de atendimento', 'telefone do banco', 'horario de atendimento', 'sac vorcaro', 'ouvidoria'],
    strong: ['atendimento', 'atendente', 'suporte', 'ouvidoria', 'sac'],
    keywords: ['humano', 'pessoa', 'telefone', 'horario', 'contato', 'falar'],
    answer() {
      return 'Será um prazer te atender! 😊🎧\n\n**Atendimento Banco Vorcaro:**\n\n• **Vorcaro IA (eu!):** disponível **24 horas**, todos os dias, direto no chat. 💜\n• **Atendimento humano:** neste projeto de simulação, todo atendimento é feito por mim — sem centrais telefônicas.\n\n**Canais disponíveis:**\n• 💬 Este chat, para dúvidas sobre produtos e serviços.\n• 👤 Aba **Perfil**, para ajustar dados, tema e limite Pix.\n\n⚠️ Por favor, nunca informe sua senha para ninguém — nem para o "atendimento". 🔒';
    },
  },
  {
    id: 'install',
    priority: 3,
    phrases: ['como instalar o app', 'instalar no celular', 'adicionar a tela de inicio', 'gerar o apk', 'baixar o aplicativo', 'instalar no iphone', 'instalar no android', 'virar aplicativo'],
    strong: ['instalar', 'instalacao', 'apk', 'pwa'],
    keywords: ['baixar', 'android', 'iphone', 'ios', 'capacitor', 'celular', 'tela', 'aplicativo', 'app'],
    answer() {
      return 'Com prazer! 😊 Vou te ensinar a instalar o app: 📲\n\n**iPhone (PWA):**\n• Abra o app no **Safari**, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**. 📱✨\n\n**Android (PWA):**\n• Use o botão **Instalar app** ou o banner de instalação no topo. 🤖\n\n**Gerar o .APK (desenvolvedores):**\n```bash\nnpm run build\nnpx cap sync android\nnpm run apk:debug\n```\nO APK é gerado para testes no Android. ✅\n\nQualquer dúvida no processo, estou por aqui! 💜';
    },
  },
  {
    id: 'themes',
    priority: 4,
    phrases: ['mudar o visual', 'mudar o tema', 'modo escuro', 'tema escuro', 'trocar a cor', 'estilo do banco'],
    strong: ['tema', 'temas', 'nubank', 'inter', 'itau', 'escuro'],
    keywords: ['visual', 'cor', 'cores', 'modo', 'claro', 'aparencia'],
    answer() {
      return 'Com prazer! 😊 Deixar o app com a sua cara é fácil: 🎨\n\n**Estilo visual:**\n• No topo da tela, escolha entre **Nubank** 💜 (roxo), **Inter** 🧡 (laranja) e **Itaú** 💙 (azul).\n\n**Modo claro/escuro:**\n• Em **Perfil**, alterne entre **Modo Claro** ☀️ e **Modo Escuro** 🌙.\n\nA preferência fica salva na sua conta e é aplicada automaticamente quando você entra. ✨💜';
    },
  },
  {
    id: 'reset',
    priority: 3,
    phrases: ['resetar os dados', 'zerar a conta', 'limpar os dados', 'comecar de novo', 'resetar demonstracao', 'apagar transacoes'],
    strong: ['resetar', 'reset', 'zerar'],
    keywords: ['dados', 'limpar', 'demonstracao', 'transacoes', 'apagar'],
    answer() {
      return 'Claro! 😊 Vou te orientar com atenção, pois esta ação apaga dados: 🔄\n\n**Resetar dados da demonstração:**\n1. Acesse **Perfil**.\n2. Toque em **Resetar dados**.\n3. Confirme — todas as **transações**, **metas** e **produtos** da conta voltam ao estado inicial. ♻️\n\n⚠️ Por favor, tenha em mente: a ação **não pode ser desfeita**. Seus dados ficam salvos apenas neste dispositivo (armazenamento local). 🔒💜';
    },
  },
  {
    id: 'profile',
    priority: 3,
    phrases: ['meus dados', 'dados da conta', 'meu perfil', 'alterar avatar', 'meu email', 'foto de perfil'],
    strong: ['perfil'],
    keywords: ['dados', 'conta', 'avatar', 'email', 'foto', 'nome'],
    answer() {
      return 'Com prazer! 😊 Aqui está tudo sobre o seu perfil: 👤\n\n• Em **Perfil** você visualiza e ajusta seus dados: **nome**, **e-mail** e **avatar** (as iniciais aparecem no topo). ✨\n• Também ajusta o **Limite Diário Pix** 📏, o **tema** 🎨 e o **modo claro/escuro** ☀️🌙.\n• Use **Sair da conta** para encerrar a sessão neste dispositivo.\n\n🔒 Fique tranquilo(a): seus dados ficam salvos apenas localmente, no seu aparelho. 💜';
    },
  },
  {
    id: 'simulation',
    priority: 2,
    phrases: ['isso e real', 'dinheiro de verdade', 'os valores sao reais', 'e uma simulacao', 'posso usar de verdade', 'dinheiro ficticio', 'e confiavel', 'e seguro usar'],
    strong: ['real', 'verdade', 'verdadeiro', 'ficticio', 'simulacao', 'educacional'],
    keywords: ['dinheiro', 'valores', 'confiavel', 'seguro'],
    answer() {
      return 'Ótima pergunta — é muito importante ter essa clareza! 😊🎓\n\n**O Banco Vorcaro é uma simulação educacional.**\n\n• Nenhum valor é real: **saldo, Pix, câmbio, empréstimos e produtos são fictícios**.\n• Todos os dados ficam **apenas no seu dispositivo** (armazenamento local do navegador) — nada é enviado para servidores. 🔒\n• O objetivo é **praticar educação financeira** sem risco: depósitos, transferências, rendimento, metas e câmbio.\n\n💡 Use para treinar hábitos reais — depois aplique no seu banco de verdade, com toda a segurança. 💜';
    },
  },
  {
    id: 'tariffs',
    priority: 3,
    phrases: ['quais as tarifas', 'cobra alguma taxa', 'tem taxas', 'e de graca', 'quanto custa', 'anuidade', 'tem cobranca'],
    strong: ['tarifa', 'tarifas'],
    keywords: ['taxa', 'taxas', 'custo', 'gratis', 'graca', 'anuidade', 'cobranca', 'caro'],
    answer() {
      return 'Ótima notícia: é tudo gratuito! 😊💜\n\n**Tarifas do Banco Vorcaro:**\n\n• **Conta digital:** 100% gratuita. 🆓\n• **Pix:** sem tarifa. ⚡\n• **Cofrinho:** sem tarifa, rende 100% do CDI. 🐖\n• **Cartão:** sem anuidade, limite de R$ 5.000,00. 💳\n• **Boletos:** sem tarifa. 🧾\n• **Câmbio:** conversão direta pela cotação vigente. 🌎\n\n💡 A ideia da conta digital é simples: menos tarifas, mais controle do seu dinheiro. 💜';
    },
  },
  {
    id: 'education_cdi',
    priority: 4,
    phrases: ['o que e o cdi', 'o que significa cdi', 'cdi e rendimento', 'para que serve o cdi'],
    strong: ['cdi'],
    keywords: ['rendimento', 'taxa', 'juros', 'investimento'],
    answer() {
      return 'Que ótima pergunta! 😊 Vou explicar com prazer: 📚\n\n**O que é o CDI?** 📈\n\n• **CDI** (Certificado de Depósito Interbancário) é a taxa que os bancos usam para emprestar dinheiro entre si, de um dia para o outro.\n• Ela acompanha de perto a **Selic**, a taxa básica de juros do Brasil.\n• Investimentos "100% CDI" rendem exatamente essa taxa — é o caso do **Cofrinho do Banco Vorcaro**. 🐖\n\n**Por que isso importa para você:**\n• Historicamente, o CDI rende **mais que a poupança**.\n• É ótimo para **reserva de emergência**: liquidez imediata e rendimento diário. ✨\n\nSe quiser, posso te ajudar a aplicar no Cofrinho — é só pedir! 💜';
    },
  },
  {
    id: 'education_pix',
    priority: 4,
    phrases: ['o que e o pix', 'o que significa pix', 'para que serve o pix', 'pix e seguro'],
    strong: [],
    keywords: ['pix', 'pagamento', 'instantaneo', 'banco central'],
    answer() {
      return 'Com prazer! 😊 Vou explicar: 📚⚡\n\n**O que é o Pix?**\n\n• O Pix é o **pagamento instantâneo** criado pelo Banco Central do Brasil: o dinheiro cai em **segundos**, 24h por dia, inclusive fins de semana e feriados. ⏰\n• A transferência é identificada por uma **chave Pix** (CPF/CNPJ, celular, e-mail ou chave aleatória) ou por **QR Code / Copia e Cola**. 🔑📷\n\n**Boas práticas — por favor, fique atento(a):** ⚠️\n• Confira sempre o **nome do recebedor** antes de confirmar.\n• Desconfie de cobranças com **urgência** — é o golpe mais comum. 🔒\n\n💜 Estou aqui se quiser aprender a fazer seu primeiro Pix!';
    },
  },
  {
    id: 'education_exchange',
    priority: 4,
    phrases: ['o que e cambio', 'o que e a cotacao', 'como funciona a cotacao', 'o que e moeda estrangeira'],
    strong: [],
    keywords: ['cambio', 'cotacao', 'moeda', 'estrangeira', 'dolar', 'euro'],
    answer() {
      return 'Excelente pergunta! 😊 Vou explicar com prazer: 📚🌎\n\n**O que é câmbio?** 💱\n\n• Câmbio é a **troca de uma moeda por outra** — por exemplo, reais por **dólares (USD)** ou **euros (EUR)**.\n• A **cotação** é o preço de 1 unidade da moeda estrangeira em reais: se **1 USD = R$ 5,45**, cada dólar custa R$ 5,45.\n• A cotação muda constantemente, conforme a economia mundial e a oferta/procura da moeda. 📊\n\n**No Banco Vorcaro:**\n• Na aba **Câmbio** você compra e vende USD/EUR pela cotação vigente e acompanha sua carteira em moeda estrangeira. ✨\n\n💜 Posso te mostrar as cotações atuais, se quiser!';
    },
  },
  {
    id: 'education_juros',
    priority: 4,
    phrases: ['o que e juros', 'o que e inflacao', 'como funcionam os juros', 'juros compostos'],
    strong: ['juros', 'inflacao'],
    keywords: ['compostos', 'rendimento', 'preco', 'economia'],
    answer() {
      return 'Ótimo tema! 😊 Conhecer isso muda sua vida financeira: 📚💡\n\n**Juros** são o "preço do dinheiro ao longo do tempo": 💸\n• **No empréstimo:** você paga juros por usar o dinheiro do banco.\n• **No investimento:** o banco paga juros a você (é o caso do **Cofrinho 100% CDI**). 🐖\n• **Juros compostos** fazem o rendimento render sobre o rendimento — por isso começar cedo vale muito. 🌱✨\n\n**Inflação** é o aumento geral dos preços: 📈\n• Com inflação, seu dinheiro compra menos com o passar do tempo.\n• Por isso, deixar dinheiro parado sob "colchão" faz você **perder poder de compra** — investir é uma forma de proteger. 🔒\n\n💜 Qualquer dúvida, pode perguntar!';
    },
  },
  {
    id: 'education_budget',
    priority: 4,
    phrases: ['como economizar dinheiro', 'dicas de economia', 'como guardar dinheiro', 'organizar as financas', 'controle financeiro', 'como gastar menos'],
    strong: ['economizar', 'financas'],
    keywords: ['economia', 'guardar', 'dinheiro', 'gastos', 'orcamento', 'controlar', 'dicas'],
    answer() {
      return 'Adorei a sua iniciativa! 😊 Organizar o dinheiro é o primeiro passo para realizar sonhos: 📚💡\n\n**Educação financeira — como organizar seu dinheiro:**\n\n**1. Conheça seus números** 📊\n• Anote tudo no extrato e acompanhe o resumo por **categoria** (Alimentação, Transporte, Estudos...).\n\n**2. Regra 50/30/20** ⚖️\n• **50%** necessidades • **30%** desejos • **20%** poupança e metas.\n\n**3. Monte sua reserva** 🛡️\n• Use as **Metas** para criar a Reserva de Emergência (3 a 6 meses de gastos) e deixe rendendo no **Cofrinho 100% CDI**. 🐖\n\n**4. Corte o invisível** ✂️\n• Assinaturas e taxas pequenas somadas pesam mais do que parece.\n\n**5. Pague-se primeiro** 💰\n• Guardou? Deixe guardado. Use o Cofrinho para o dinheiro "sumir" do saldo.\n\n💜 Estou torcendo por você! Qualquer dúvida, estarei aqui.';
    },
  },
  {
    id: 'fallback',
    priority: 99,
    phrases: [],
    strong: [],
    keywords: [],
    answer(ctx) {
      const name = firstName(ctx.userName);
      return `Desculpe${name ? `, **${name}**` : ''}, ainda **não treinei uma resposta** para isso. 😅🙏\n\nMas será um prazer te ajudar com:\n\n• 💰 **Saldo**, **extrato** e **depósitos**\n• ⚡ **Pix**: transferir, receber, QR Code, Copia e Cola e limites\n• 🐖 **Cofrinho** 100% CDI e 🌎 **Câmbio** (Dólar/Euro)\n• 💳 **Cartão**, 🧾 **boletos**, 🏦 **empréstimo** e 🛡️ **seguros**\n• 🎯 **Metas**, 🔒 **segurança** e 📲 **instalação** do app\n\nPor gentileza, tente perguntar de outra forma 😊 — por exemplo: *"Como faço um Pix?"* ou *"Quanto rende o Cofrinho?"* 💜`;
    },
  },
];

// --------------------------------------------------------------------------
// 5) MOTOR DE INTENÇÕES (scoring com pesos)
// --------------------------------------------------------------------------
const MIN_SCORE = 2;

function tokenize(normalizedText) {
  return normalizedText.split(' ').filter(Boolean);
}

function matchesKeyword(token, keyword) {
  if (token === keyword) return true;
  // Stem simples: aceita variações (plural/conjugação) para palavras >= 4 letras
  return keyword.length >= 4 && token.startsWith(keyword);
}

function scoreIntent(intent, normalizedText, tokens) {
  let score = 0;

  for (const phrase of intent.phrases) {
    if (normalizedText.includes(phrase)) score += 3;
  }

  const matchedStrong = new Set();
  for (const strong of intent.strong) {
    if (tokens.some(token => matchesKeyword(token, strong))) matchedStrong.add(strong);
  }
  score += matchedStrong.size * 2;

  for (const keyword of intent.keywords) {
    if (tokens.some(token => matchesKeyword(token, keyword))) score += 1;
  }

  return score;
}

function matchVorcaroIntent(question) {
  const normalized = normalizeText(question);
  if (!normalized) return { intent: getFallbackIntent(), score: 0, normalized };

  let tokens = tokenize(normalized);
  tokens = applyVocabulary(tokens);

  const normalizedAfterVocab = tokens.join(' ');

  let best = null;
  let bestScore = 0;

  for (const intent of intents) {
    const score = Math.max(
      scoreIntent(intent, normalized, tokens),
      scoreIntent(intent, normalizedAfterVocab, tokens)
    );
    if (score > bestScore || (score === bestScore && best && intent.priority < best.priority)) {
      if (score > 0) {
        best = intent;
        bestScore = score;
      }
    }
  }

  if (!best || bestScore < MIN_SCORE) {
    return { intent: getFallbackIntent(), score: bestScore, normalized: normalizedAfterVocab };
  }
  setLastIntent(best.id);
  return { intent: best, score: bestScore, normalized: normalizedAfterVocab };
}

function getFallbackIntent() {
  return intents.find(intent => intent.id === 'fallback');
}

// --------------------------------------------------------------------------
// 6) API PÚBLICA
// --------------------------------------------------------------------------

/**
 * Responde uma pergunta do cliente com o padrão de atendimento do Banco Vorcaro.
 * @param {string} question Pergunta em linguagem natural (pt-BR).
 * @param {object} ctx Contexto da conta: saldos, transações, metas e formatadores.
 * @returns {string} Resposta formatada (markdown leve: **negrito** e quebras).
 */
function answerVorcaroQuestion(question, ctx = {}) {
  const { intent } = matchVorcaroIntent(question);
  try {
    return intent.answer(ctx || {}) || getFallbackIntent().answer(ctx || {});
  } catch {
    return getFallbackIntent().answer(ctx || {});
  }
}

/**
 * Estatísticas do treinamento — observabilidade da base de conhecimento.
 * @returns {{intents: number, keywords: number, strong: number, phrases: number, vocabulary: number}}
 */
function getVorcaroTrainingStats() {
  return intents.reduce(
    (stats, intent) => ({
      intents: stats.intents + 1,
      keywords: stats.keywords + intent.keywords.length,
      strong: stats.strong + intent.strong.length,
      phrases: stats.phrases + intent.phrases.length,
      vocabulary: stats.vocabulary,
    }),
    { intents: 0, keywords: 0, strong: 0, phrases: 0, vocabulary: Object.keys(VOCABULARIO_TREINADO).length }
  );
}

function clearVorcaroIntentContext() {
  clearLastIntent();
}

export { answerVorcaroQuestion, matchVorcaroIntent, getVorcaroTrainingStats, clearVorcaroIntentContext };
