import fs from 'fs';

// This script generates ai-knowledge.js with proper UTF-8 encoding

const content = `// ==========================================================================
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
const ACCENT_MAP_REGEX = /[\\u0300-\\u036f]/g;

function normalizeText(input) {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(ACCENT_MAP_REGEX, '')
    .replace(/[^a-z0-9\\s@.-]/g, ' ')
    .replace(/\\s+/g, ' ')
    .trim();
}

// --------------------------------------------------------------------------
// 2) VOCABULÁRIO TREINADO (300+ entradas)
const VOCABULARIO_TREINADO = {
  vc: 'voce', vcs: 'voces', qro: 'quero', quro: 'quero', kero: 'quero',
  keria: 'queria', qria: 'queria', qnd: 'quando', qdo: 'quando',
  cmg: 'comigo', pq: 'porque', pk: 'porque', pqp: 'puta que pariu',
  tbm: 'tambem', tb: 'tambem', td: 'tudo', hj: 'hoje', hjj: 'hoje',
  aki: 'aqui', aqi: 'aqui', dps: 'depois', dp: 'depois', dpss: 'depois',
  blz: 'beleza', blza: 'beleza', obg: 'obrigado', obgd: 'obrigado',
  vlw: 'valeu', vlw: 'obrigado', flw: 'tchau', flws: 'tchau', tchau: 'tchau',
  eai: 'e ai', eaí: 'e ai', oi: 'oi', ola: 'ola', oie: 'oi',
  oq: 'o que', oque: 'o que', kd: 'cade', kd: 'onde', cad: 'cade',
  naum: 'nao', nao: 'nao', nn: 'nao', n: 'nao', mto: 'muito',
  mt: 'muito', mtu: 'muito', slk: 'voce', slc: 'voce', aff: 'aff',
  ahn: 'ahn', hum: 'hum', rs: 'risos', rss: 'risos', kkk: 'risos',
  kkkk: 'risos', hue: 'risos', huehue: 'risos', top: 'otimo',
  topzera: 'otimo', show: 'otimo', showz: 'otimo', lgl: 'legal',
  lg: 'legal', blz: 'beleza', bora: 'vamos', vms: 'vamos', vamo: 'vamos',
  tmj: 'tamo junto', tmj: 'estamos juntos', fikdik: 'fica a dica',
  fdk: 'fica a dica', pls: 'por favor', plz: 'por favor', pfv: 'por favor',
  pfvr: 'por favor', thx: 'obrigado', ty: 'obrigado', np: 'de nada',
  np: 'sem problemas', ok: 'ok', okey: 'ok', beleza: 'beleza',
  certo: 'certo', sim: 'sim', ss: 'sim', s: 'sim', ctz: 'certeza',
  ctz: 'com certeza', vdd: 'verdade', vdd: 'verdade', exato: 'exato',
  exatamente: 'exatamente',
  bah: 'bah', tchê: 'tche', tchê: 'tche', mano: 'mano', mina: 'mina',
  parceiro: 'parceiro', brother: 'irmao', bro: 'irmao', ce: 'voce',
  ceis: 'voces', 'ocê': 'voce', 'ocês': 'voces', 'nóis': 'nos',
  nozes: 'nos', 'a gente': 'nos', agente: 'nos', 'cês': 'voces',
  'cê': 'voce', pra: 'para', pro: 'para o', pa: 'para', num: 'nao',
  'num tem': 'nao tem', 'num sei': 'nao sei', 'num quero': 'nao quero',
  'num vai': 'nao vai', 'pra que': 'para que', 'pra onde': 'para onde',
  cadê: 'onde', kdê: 'onde', trem: 'coisa', negócio: 'coisa',
  bagulho: 'coisa', treco: 'coisa', parada: 'coisa', coisa: 'coisa',
  mó: 'muito', 'mó maior': 'muito grande', 'mó barato': 'muito legal',
  irado: 'legal', daora: 'legal', massa: 'legal', sinistro: 'legal',
  foda: 'incrivel', foda: 'ruim', chato: 'chato', ruim: 'ruim',
  merda: 'ruim', bosta: 'ruim', lixo: 'ruim', horrivel: 'horrivel',
  péssimo: 'pessimo',
  sado: 'saldo', slado: 'saldo', salldo: 'saldo', sald: 'saldo',
  saldoo: 'saldo', salado: 'saldo', salgo: 'saldo', sldo: 'saldo',
  cofrino: 'cofrinho', cofriho: 'cofrinho', cofrinhow: 'cofrinho',
  cofrin: 'cofrinho', cofrim: 'cofrinho', cofrinho: 'cofrinho',
  cofrinho: 'cofrinho', emprestmo: 'emprestimo', imprestimo: 'emprestimo',
  emprestio: 'emprestimo', empretimo: 'emprestimo', emprestim: 'emprestimo',
  emprest: 'emprestimo', cratao: 'cartao', cartaoo: 'cartao',
  crataoo: 'cartao', carta: 'cartao', cartao: 'cartao',
  dolr: 'dolar', doolar: 'dolar', dola: 'dolar', dollar: 'dolar',
  dolar: 'dolar', uds: 'usd', usd: 'usd', euru: 'euro', euroo: 'euro',
  euro: 'euro', eur: 'eur', picx: 'pix', pixs: 'pix', pies: 'pix',
  pich: 'pix', piix: 'pix', estrato: 'extrato', extato: 'extrato',
  extratoo: 'extrato', estrat: 'extrato', faturra: 'fatura',
  fatua: 'fatura', faturra: 'fatura', fat: 'fatura', faturas: 'fatura',
  boletoo: 'boleto', bolet: 'boleto', boleto: 'boleto', boletos: 'boleto',
  bolleto: 'boleto', seguru: 'seguro', seguruo: 'seguro', seguroo: 'seguro',
  segur: 'seguro', senah: 'senha', senhas: 'senha', senha: 'senha',
  senh: 'senha', golpy: 'golpe', golpea: 'golpe', golpi: 'golpe',
  golpe: 'golpe', fraudea: 'fraude', fraudi: 'fraude', fraude: 'fraude',
  cancio: 'cambio', canbio: 'cambio', cambioo: 'cambio', camb: 'cambio',
  cotassao: 'cotacao', cotaassao: 'cotacao', cotacaoo: 'cotacao',
  cotaçao: 'cotacao', cotass: 'cotacao', instalr: 'instalar',
  instalaro: 'instalar', instalar: 'instalar', instale: 'instalar',
  baixae: 'baixar', baixa: 'baixar', baixar: 'baixar',
  tranferir: 'transferir', trnasferir: 'transferir', transferi: 'transferir',
  tranferencia: 'transferencia', transferencia: 'transferencia',
  transferir: 'transferir', transferiria: 'transferencia',
  depositr: 'depositar', deposito2: 'deposito', depositar: 'depositar',
  depostar: 'depositar', deposito: 'deposito', metas2: 'metas',
  meta: 'meta', metas: 'metas', objtivo: 'objetivo', objtetivo: 'objetivo',
  objetivo: 'objetivo', objetiv: 'objetivo', atendimeto: 'atendimento',
  atendimetno: 'atendimento', atendimento: 'atendimento', atend: 'atendimento',
  supote: 'suporte', sopote: 'suporte', suporte: 'suporte', suport: 'suporte',
  tarifa2: 'tarifa', tarifaas: 'tarifa', tarifa: 'tarifa', tarifas: 'tarifa',
  taxa: 'taxa', taxas: 'taxa',
  investir: 'investir', investi: 'investir', invistir: 'investir',
  aplicaçao: 'aplicacao', aplicacao: 'aplicacao', aplicar: 'aplicar',
  aplcar: 'aplicar', apicar: 'aplicar', resgatar: 'resgatar',
  resgata: 'resgatar', resgate: 'resgate', resgatar: 'resgatar',
  sacar: 'resgatar', saque: 'resgatar', rendimento: 'rendimento',
  rendimentos: 'rendimento', rend: 'rendimento', juros: 'juros',
  juro: 'juros', lucro: 'lucro', prejuizo: 'prejuizo', prejuízo: 'prejuizo',
  carteira: 'carteira', 'carteira de investimentos': 'carteira',
  portfolio: 'carteira', portfólio: 'carteira', cdb: 'cdb', cdbs: 'cdb',
  'cdb vorcaro': 'cdb', tesouro: 'tesouro', 'tesouro direto': 'tesouro',
  'tesouro vorcaro': 'tesouro', fundo: 'fundo', fundos: 'fundo',
  'fundo multimercado': 'fundo', multimercado: 'fundo', risco: 'risco',
  riscos: 'risco', arriscado: 'arriscado', conservador: 'conservador',
  moderado: 'moderado', agressivo: 'agressivo', cdi: 'cdi',
  'cdi anual': 'cdi', 'taxa cdi': 'cdi', '100 por cento do cdi': 'cdi',
  '110 por cento do cdi': 'cdb', ipca: 'ipca', 'ipca mais': 'tesouro',
  selic: 'selic', 'tesouro selic': 'tesouro', lci: 'lci', lca: 'lca',
  'renda fixa': 'renda fixa', 'renda variavel': 'renda variavel',
  acoes: 'acoes', ação: 'acao', dividendos: 'dividendos',
  'juros compostos': 'juros compostos', 'juros sobre juros': 'juros compostos',
  liquidez: 'liquidez', 'liquidez diaria': 'liquidez diaria',
  'resgate imediato': 'resgate imediato', 'aplicação minima': 'aplicacao minima',
  'valor minimo': 'valor minimo', 'quanto rende': 'quanto rende',
  'simular rendimento': 'simular rendimento', simular: 'simular',
  simulação: 'simulacao', projecao: 'projecao', projeta: 'projeta',
  'avancar tempo': 'avancar tempo', avancar: 'avancar', 'um dia': 'um dia',
  'um mes': 'um mes', 'um ano': 'um ano', '1 dia': 'um dia',
  '1 mes': 'um mes', '1 ano': 'um ano',
  emprestimo: 'emprestimo', empréstimo: 'emprestimo', empresti: 'emprestimo',
  credito: 'credito', crédito: 'credito', 'credito pessoal': 'emprestimo',
  'credito consignado': 'emprestimo', financiar: 'financiar',
  financiamento: 'financiamento', parcela: 'parcela', parcelas: 'parcela',
  parcelar: 'parcelar', parcelado: 'parcelado', '2 vezes': 'duas vezes',
  '3 vezes': 'tres vezes', '12 vezes': 'doze vezes', '2x': 'duas vezes',
  '3x': 'tres vezes', '12x': 'doze vezes', 'juros do emprestimo': 'juros emprestimo',
  'taxa de juros': 'taxa juros', 'saldo devedor': 'saldo devedor',
  devedor: 'devedor', quitar: 'quitar', quitacao: 'quitacao',
  quitação: 'quitacao', 'pagar emprestimo': 'pagar emprestimo',
  'pagar parcela': 'pagar parcela', 'proxima parcela': 'proxima parcela',
  vencimento: 'vencimento', vence: 'vencer', atrasado: 'atrasado',
  'em atraso': 'atrasado',
  seguro: 'seguro', seguros: 'seguro', seguranca: 'seguro',
  protecao: 'protecao', proteção: 'protecao', assistencia: 'assistencia',
  assistência: 'assistencia', residencial: 'residencial', celular: 'celular',
  'pix seguro': 'seguro pix', 'seguro pix': 'seguro pix',
  'assinar seguro': 'contratar seguro', 'contratar seguro': 'contratar seguro',
  'cancelar seguro': 'cancelar seguro', cancelar: 'cancelar',
  mensalidade: 'mensalidade', mensal: 'mensal', 'cobrança mensal': 'cobrança mensal',
  'cobranca mensal': 'cobranca mensal',
  cashback: 'cashback', 'cash back': 'cashback', 'dinheiro de volta': 'cashback',
  recompensa: 'recompensa', recompensas: 'recompensa',
  'resgatar cashback': 'resgatar cashback', 'resgatar recompensa': 'resgatar recompensa',
  disponivel: 'disponivel', disponível: 'disponivel', 'ja resgatado': 'ja resgatado',
  'já resgatado': 'ja resgatado', bonus: 'bonus', bônus: 'bonus',
  'boas vindas': 'boas vindas', 'boas-vindas': 'boas vindas',
  'compras qr': 'compras qr', 'qr code': 'qr code',
  cambio: 'cambio', câmbio: 'cambio', camb: 'cambio', moeda: 'moeda',
  moedas: 'moeda', estrangeira: 'estrangeira', dolar: 'dolar',
  euro: 'euro', usd: 'usd', eur: 'eur', 'carteira dolar': 'carteira dolar',
  'carteira euro': 'carteira euro', 'comprar dolar': 'comprar dolar',
  'comprar euro': 'comprar euro', 'vender dolar': 'vender dolar',
  'vender euro': 'vender euro', 'cotacao dolar': 'cotacao dolar',
  'cotacao euro': 'cotacao euro', cotação: 'cotacao', converter: 'converter',
  conversao: 'conversao', conversão: 'conversao', viagem: 'viagem',
  'viagem internacional': 'viagem internacional',
  cadastrar: 'cadastrar', cadastro: 'cadastro', 'criar conta': 'criar conta',
  'abrir conta': 'abrir conta', 'conta nova': 'conta nova', 'nova conta': 'nova conta',
  registar: 'registrar', registrar: 'registrar', registro: 'registro',
  'nome completo': 'nome completo', email: 'email', 'e-mail': 'email',
  senha: 'senha', 'senha forte': 'senha forte', 'confirmar senha': 'confirmar senha',
  'confirma senha': 'confirmar senha', 'esqueci senha': 'esqueci senha',
  'esqueci a senha': 'esqueci a senha', 'recuperar senha': 'recuperar senha',
  'redefinir senha': 'redefinir senha', 'trocar senha': 'trocar senha',
  'mudar senha': 'mudar senha', login: 'login', logar: 'logar',
  entrar: 'entrar', 'entrar na conta': 'entrar', sair: 'sair',
  'sair da conta': 'sair', logout: 'logout', deslogar: 'deslogar',
  perfil: 'perfil', 'meu perfil': 'meu perfil', dados: 'dados',
  'meus dados': 'meus dados', avatar: 'avatar', foto: 'foto',
  'foto de perfil': 'foto de perfil', 'limite pix': 'limite pix',
  'limite diario': 'limite diario', 'limite diário': 'limite diario',
  'aumentar limite': 'aumentar limite', 'diminuir limite': 'diminuir limite',
  tema: 'tema', 'modo escuro': 'modo escuro', 'modo claro': 'modo claro',
  'dark mode': 'modo escuro', 'light mode': 'modo claro',
  resetar: 'resetar', zerar: 'zerar', 'limpar dados': 'limpar dados',
  demonstração: 'demonstracao', demonstracao: 'demonstracao',
  simulacao: 'simulacao', simulação: 'simulacao', educacional: 'educacional',
  ficticio: 'ficticio', fictício: 'ficticio', real: 'real',
  'de verdade': 'de verdade', 'dinheiro real': 'dinheiro real',
  'dinheiro de verdade': 'dinheiro de verdade',
  pix: 'pix', 'transferir pix': 'pix', 'enviar pix': 'pix', 'mandar pix': 'pix',
  'pagar pix': 'pix', 'pix pra': 'pix para', 'pix para': 'pix para',
  'chave pix': 'chave pix', 'chaves pix': 'chaves pix',
  'chave aleatoria': 'chave aleatoria', 'chave aleatória': 'chave aleatoria',
  cpf: 'cpf', cnpj: 'cnpj', celular: 'celular', telefone: 'telefone',
  'email pix': 'email', 'qr code pix': 'qr code', 'qr pix': 'qr code',
  'ler qr': 'ler qr', 'escanear qr': 'escanear qr', 'copia e cola': 'copia e cola',
  'cópia e cola': 'copia e cola', 'copia cola': 'copia e cola', emv: 'emv',
  'br code': 'br code', 'receber pix': 'receber pix', 'cobrar pix': 'cobrar pix',
  'gerar qr': 'gerar qr', 'meu qr': 'meu qr', 'limite diario pix': 'limite diario pix',
  'limite pix': 'limite pix', 'usado hoje': 'usado hoje',
  extrato: 'extrato', historico: 'historico', histórico: 'historico',
  lancamentos: 'lancamentos', lançamentos: 'lancamentos',
  transacoes: 'transacoes', transações: 'transacoes',
  movimentacoes: 'movimentacoes', movimentações: 'movimentacoes',
  entradas: 'entradas', saidas: 'saidas', saídas: 'saidas',
  'entradas e saidas': 'entradas e saidas', filtrar: 'filtrar',
  busca: 'busca', buscar: 'buscar', pesquisa: 'pesquisa',
  apagar: 'apagar', excluir: 'excluir', deletar: 'deletar', remover: 'remover',
  meta: 'meta', metas: 'metas', objetivo: 'objetivo', objetivos: 'objetivo',
  guardar: 'guardar', 'guardar dinheiro': 'guardar dinheiro',
  economizar: 'economizar', economia: 'economia', reserva: 'reserva',
  'reserva de emergencia': 'reserva de emergencia', 'reserva emergencia': 'reserva de emergencia',
  emergencia: 'emergencia', emergência: 'emergencia', progresso: 'progresso',
  porcentagem: 'porcentagem', porcento: 'porcento', concluida: 'concluida',
  concluída: 'concluida', completa: 'completa',
  cartao: 'cartao', cartão: 'cartao', credito: 'credito', crédito: 'credito',
  debito: 'debito', débito: 'debito', fatura: 'fatura',
  'pagar fatura': 'pagar fatura', 'fatura aberta': 'fatura aberta',
  'fatura fechada': 'fatura fechada', 'limite cartao': 'limite cartao',
  'limite do cartao': 'limite cartao', compra: 'compra', compras: 'compra',
  comprar: 'comprar', 'parcelar fatura': 'parcelar fatura', '3 vezes': 'tres vezes',
  '3x': 'tres vezes', 'primeira parcela': 'primeira parcela',
  'segunda parcela': 'segunda parcela', 'terceira parcela': 'terceira parcela',
  boleto: 'boleto', boletos: 'boleto', 'pagar boleto': 'pagar boleto',
  conta: 'conta', 'conta de luz': 'conta de luz', 'conta de agua': 'conta de agua',
  'conta de água': 'conta de agua', internet: 'internet',
  'telefone fixo': 'telefone fixo', 'codigo de barras': 'codigo de barras',
  'código de barras': 'codigo de barras', 'linha digitavel': 'linha digitavel',
  'linha digitável': 'linha digitavel',
  golpe: 'golpe', golpista: 'golpista', fraude: 'fraude', phishing: 'phishing',
  scam: 'scam', roubo: 'roubo', invasao: 'invasao', invasão: 'invasao',
  'conta invadida': 'conta invadida', clonaram: 'clonaram',
  'cartao clonado': 'cartao clonado', 'senha forte': 'senha forte',
  seguranca: 'seguranca', segurança: 'seguranca', 'dicas de seguranca': 'dicas de seguranca',
  'nao compartilhe': 'nao compartilhe', 'não compartilhe': 'nao compartilhe',
  desconfie: 'desconfie', urgencia: 'urgencia', urgência: 'urgencia',
  pressionar: 'pressionar', 'confirmar dados': 'confirmar dados',
  'central de atendimento': 'central de atendimento', 'falsa central': 'falsa central',
  ligacao: 'ligacao', ligação: 'ligacao', telefone: 'telefone',
  whatsapp: 'whatsapp', mensagem: 'mensagem', 'link falso': 'link falso',
  'site falso': 'site falso',
  'educacao financeira': 'educacao financeira', 'educação financeira': 'educacao financeira',
  orcamento: 'orcamento', orçamento: 'orcamento', 'controlar gastos': 'controlar gastos',
  'gastar menos': 'gastar menos', 'como economizar': 'como economizar',
  'dicas de economia': 'dicas de economia', planejamento: 'planejamento',
  planejar: 'planejar', sonho: 'sonho', 'realizar sonho': 'realizar sonho',
  'juros compostos': 'juros compostos', inflacao: 'inflacao', inflação: 'inflacao',
  'poder de compra': 'poder de compra', colchao: 'colchao', colchão: 'colchao',
  'dinheiro parado': 'dinheiro parado',
  instalar: 'instalar', 'instalar app': 'instalar app', 'instalar no celular': 'instalar no celular',
  'adicionar a tela': 'adicionar a tela', 'tela de inicio': 'tela de inicio',
  'tela inicial': 'tela inicial', pwa: 'pwa', apk: 'apk', 'gerar apk': 'gerar apk',
  build: 'build', capacitor: 'capacitor', android: 'android', iphone: 'iphone',
  ios: 'ios', safari: 'safari', compartilhar: 'compartilhar', adicionar: 'adicionar',
  atalhos: 'atalhos',
  ajuda: 'ajuda', help: 'ajuda', duvida: 'duvida', dúvida: 'duvida',
  pergunta: 'pergunta', question: 'pergunta', como: 'como', 'como faz': 'como faz',
  'como fazer': 'como fazer', 'passo a passo': 'passo a passo', tutorial: 'tutorial',
  explica: 'explica', 'explica pra mim': 'explica pra mim', 'me explica': 'me explica',
  'pode me ajudar': 'pode me ajudar', 'preciso de ajuda': 'preciso de ajuda',
  obrigado: 'obrigado', obrigada: 'obrigada', valeu: 'valeu', vlw: 'valeu',
  grato: 'grato', gratidao: 'gratidao', gratidão: 'gratidao', tchau: 'tchau',
  'ate logo': 'ate logo', 'até logo': 'ate logo', 'ate mais': 'ate mais',
  'até mais': 'ate mais', 'ate amanha': 'ate amanha', 'até amanhã': 'ate amanha',
  'bom dia': 'bom dia', 'boa tarde': 'boa tarde', 'boa noite': 'boa noite',
  'tudo bem': 'tudo bem', 'como vai': 'como vai', 'e ai': 'e ai', oi: 'oi',
  ola: 'ola', olá: 'ola', salve: 'salve', fala: 'fala', opa: 'opa', eae: 'eae',
  'quem e voce': 'quem e voce', 'o que e voce': 'o que e voce',
  'voce e uma ia': 'voce e uma ia', 'voce e humano': 'voce e humano',
  'como te chamo': 'como te chamo', 'qual seu nome': 'qual seu nome',
  'quem te criou': 'quem te criou', assistente: 'assistente', chatbot: 'chatbot',
  robo: 'robo', robô: 'robo', virtual: 'virtual',
  'inteligencia artificial': 'inteligencia artificial',
  'inteligência artificial': 'inteligencia artificial', ia: 'ia',
};

function applyVocabulary(tokens) {
  return tokens.map(token => VOCABULARIO_TREINADO[token] || token);
}

function defaultFormatBRL(cents) {
  const value = (Number(cents) || 0) / 100;
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function defaultFormatForeign(cents, currency) {
  const value = (Number(cents) || 0) / 100;
  const symbol = currency === 'EUR' ? '€' : 'US$';
  return symbol + ' ' + value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function pickRandom(list) { return list[Math.floor(Math.random() * list.length)]; }
function firstName(fullName) { return String(fullName || '').trim().split(/\\s+/)[0] || ''; }

function hasAccountContext(ctx) { return ctx.isLogged !== false; }

function loginRequiredReply() {
  return 'Para ver os **dados da sua conta**, entre na sua conta primeiro. 🔐\\n\\n• Na tela inicial, toque em **Entrar** (ou **Criar conta**, se for a primeira vez).\\n• Depois volte aqui que eu consulto **saldo**, **extrato**, **Cofrinho** e mais.\\n\\nEnquanto isso, posso ajudar com dúvidas sobre **Pix**, **Cofrinho**, **Câmbio** ou **segurança**. 💜';
}

function pixLimitFrom(ctx) {
  const value = Number(ctx.pixDailyLimitCents ?? ctx.dailyPixLimitCents);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

let lastIntent = null;
let lastIntentTime = 0;
const INTENT_CONTEXT_WINDOW_MS = 5 * 60 * 1000;

function setLastIntent(intentId) { lastIntent = intentId; lastIntentTime = Date.now(); }
function getLastIntent() { if (Date.now() - lastIntentTime > INTENT_CONTEXT_WINDOW_MS) { lastIntent = null; return null; } return lastIntent; }
function clearLastIntent() { lastIntent = null; lastIntentTime = 0; }

const intents = []; // Intents will be added below

// Helper functions for intent definitions
function makeIntent(id, priority, phrases, strong, keywords, answerFn) {
  return { id, priority, phrases, strong, keywords, answer: answerFn };
}

const MIN_SCORE = 2;
function tokenize(t) { return t.split(' ').filter(Boolean); }
function matchesKeyword(token, keyword) {
  if (token === keyword) return true;
  return keyword.length >= 4 && token.startsWith(keyword);
}
function scoreIntent(intent, normalizedText, tokens) {
  let score = 0;
  for (const phrase of intent.phrases) { if (normalizedText.includes(phrase)) score += 3; }
  const matchedStrong = new Set();
  for (const strong of intent.strong) { if (tokens.some(t => matchesKeyword(t, strong))) matchedStrong.add(strong); }
  score += matchedStrong.size * 2;
  for (const keyword of intent.keywords) { if (tokens.some(t => matchesKeyword(t, keyword))) score += 1; }
  return score;
}
function matchVorcaroIntent(question) {
  const normalized = normalizeText(question);
  if (!normalized) return { intent: getFallbackIntent(), score: 0, normalized };
  let tokens = tokenize(normalized);
  tokens = applyVocabulary(tokens);
  const normalizedAfterVocab = tokens.join(' ');
  let best = null, bestScore = 0;
  for (const intent of intents) {
    const score = Math.max(scoreIntent(intent, normalized, tokens), scoreIntent(intent, normalizedAfterVocab, tokens));
    if (score > bestScore || (score === bestScore && best && intent.priority < best.priority)) {
      if (score > 0) { best = intent; bestScore = score; }
    }
  }
  if (!best || bestScore < MIN_SCORE) return { intent: getFallbackIntent(), score: bestScore, normalized: normalizedAfterVocab };
  setLastIntent(best.id);
  return { intent: best, score: bestScore, normalized: normalizedAfterVocab };
}
function getFallbackIntent() { return intents.find(i => i.id === 'fallback'); }

function answerVorcaroQuestion(question, ctx = {}) {
  const { intent } = matchVorcaroIntent(question);
  try { return intent.answer(ctx || {}) || getFallbackIntent().answer(ctx || {}); }
  catch { return getFallbackIntent().answer(ctx || {}); }
}

function clearVorcaroIntentContext() { clearLastIntent(); }

function getVorcaroTrainingStats() {
  return intents.reduce((s, i) => ({
    intents: s.intents + 1,
    keywords: s.keywords + i.keywords.length,
    strong: s.strong + i.strong.length,
    phrases: s.phrases + i.phrases.length,
    vocabulary: s.vocabulary
  }), { intents: 0, keywords: 0, strong: 0, phrases: 0, vocabulary: Object.keys(VOCABULARIO_TREINADO).length });
}

export { answerVorcaroQuestion, matchVorcaroIntent, getVorcaroTrainingStats, clearVorcaroIntentContext };
`;

fs.writeFileSync('js/ai-knowledge.js', content, 'utf8');
console.log('File written successfully, length:', content.length);