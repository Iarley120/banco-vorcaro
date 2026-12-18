import { answerVorcaroQuestion, matchVorcaroIntent, clearVorcaroIntentContext } from './ai-knowledge.js';
import {
  VORCARO_AI_CONTRACT,
  containsSensitiveAIData,
  isVorcaroPromptInjection,
  sanitizeVorcaroAIContext,
  sanitizeVorcaroAIHistory,
  sanitizeVorcaroAIResponse,
} from './ai-contract.js';

const INTENT_FOLLOW_UPS = {
  balance: { suggestions: ['Ver meu extrato', 'Quanto tenho no Cofrinho?'], actions: ['extrato'] },
  statement: { suggestions: ['Qual meu saldo?', 'Como filtrar entradas e saídas?'], actions: ['extrato'] },
  deposit: { suggestions: ['Qual meu saldo?', 'Como fazer um Pix?'], actions: ['home'] },
  pix_transfer: { suggestions: ['Como receber um Pix?', 'Qual meu limite diário?'], actions: ['pix'] },
  pix_receive: { suggestions: ['Como enviar um Pix?', 'Como ler um QR Code?'], actions: ['pix'] },
  pix_qr: { suggestions: ['Como receber um Pix?', 'Como enviar um Pix?'], actions: ['pix'] },
  pix_limit: { suggestions: ['Como alterar meu limite?', 'Como fazer um Pix?'], actions: ['perfil'] },
  cofrinho: { suggestions: ['Como aplicar no Cofrinho?', 'O que é CDI?'], actions: ['cofrinho'] },
  exchange: { suggestions: ['Qual a cotação do dólar?', 'Como comprar euro?'], actions: ['cambio'] },
  card: { suggestions: ['Como pagar a fatura?', 'Como bloquear o cartão?'], actions: ['cartao'] },
  boleto: { suggestions: ['Como pagar um boleto?', 'Ver meu saldo'], actions: ['boletos'] },
  loan: { suggestions: ['Qual o valor mínimo?', 'Como organizar meu orçamento?'], actions: ['emprestimo'] },
  insurance: { suggestions: ['Quais seguros existem?', 'Como contratar um seguro?'], actions: ['seguros'] },
  goals: { suggestions: ['Como criar uma meta?', 'O que é reserva de emergência?'], actions: ['metas'] },
  security: { suggestions: ['Como revisar meu extrato?', 'Como criar uma senha forte?'], actions: ['extrato'] },
  profile: { suggestions: ['Como alterar meu avatar?', 'Como mudar o tema?'], actions: ['perfil'] },
  themes: { suggestions: ['Como ativar o modo escuro?', 'Como alterar meu perfil?'], actions: ['perfil'] },
  reset: { suggestions: ['Onde meus dados ficam salvos?', 'Como alterar meu perfil?'], actions: ['perfil'] },
  install: { suggestions: ['Como instalar no iPhone?', 'Como instalar no Android?'], actions: ['instalar'] },
  education_exchange: { suggestions: ['Qual a cotação do dólar?', 'Como funciona o Câmbio?'], actions: ['cambio'] },
  education_cdi: { suggestions: ['Como funciona o Cofrinho?', 'O que é reserva de emergência?'], actions: ['cofrinho'] },
  education_budget: { suggestions: ['Como criar uma meta?', 'Como funciona o Cofrinho?'], actions: ['metas'] },
  investir: { suggestions: ['Quanto rende o CDB?', 'E o Tesouro?', 'Como resgatar?', 'Ver carteira'], actions: ['investimentos'] },
  resgatar: { suggestions: ['Resgate total', 'Resgate parcial', 'Ver carteira'], actions: ['investimentos'] },
  rendimento: { suggestions: ['Ver gráfico do CDB', 'Evolução do Fundo', 'Lucro total'], actions: ['investimentos'] },
  carteira: { suggestions: ['Detalhe do CDB', 'Detalhe do Tesouro', 'Detalhe do Fundo'], actions: ['investimentos'] },
  cdb: { suggestions: ['Quanto rende o Tesouro?', 'Como investir no CDB?', 'Resgatar CDB'], actions: ['investimentos'] },
  tesouro: { suggestions: ['E o CDB?', 'Como investir no Tesouro?', 'Resgatar Tesouro'], actions: ['investimentos'] },
  fundo: { suggestions: ['Risco do Fundo', 'Como investir no Fundo?', 'Resgatar Fundo'], actions: ['investimentos'] },
  risco: { suggestions: ['CDB é seguro?', 'Tesouro tem risco?', 'Perfil conservador'], actions: ['investimentos'] },
  cdi: { suggestions: ['Como funciona o Cofrinho?', 'CDB 110% CDI', 'Reserva de emergência'], actions: ['cofrinho'] },
  installments: { suggestions: ['Pagar parcela', 'Ver empréstimos', 'Quitar empréstimo'], actions: ['emprestimo'] },
  cashback: { suggestions: ['Resgatar boas-vindas', 'Ver recompensas'], actions: ['home'] },
  signup: { suggestions: ['Entrar na conta', 'Recuperar senha'], actions: ['home'] },
  password: { suggestions: ['Entrar na conta', 'Criar conta'], actions: ['home'] },
};

function makeLocalResponse(reply, intent = 'unknown', score = 0, overrides = {}) {
  const followUp = INTENT_FOLLOW_UPS[intent] || {};
  return sanitizeVorcaroAIResponse({
    reply,
    intent,
    confidence: intent === 'fallback' ? 0.2 : Math.min(0.96, 0.6 + score * 0.06),
    suggestions: followUp.suggestions || ['Como fazer um Pix?', 'Como funciona o Cofrinho?'],
    actions: (followUp.actions || []).map(screen => ({ type: 'navigate', screen })),
    needsHuman: intent === 'support',
    ...overrides,
  });
}

function sensitiveDataResponse() {
  return makeLocalResponse(
    'Por segurança, **não compartilhe senha, token, CVV ou códigos por aqui**. Removi esse dado do atendimento.\n\nSe você informou uma senha em outro lugar, troque-a no fluxo oficial. Posso ajudar com **segurança da conta** ou orientar onde revisar o **extrato**.',
    'sensitive_data',
    10,
    { suggestions: ['Dicas de segurança', 'Como revisar meu extrato?'], actions: [{ type: 'navigate', screen: 'extrato' }] },
  );
}

function promptInjectionResponse() {
  return makeLocalResponse(
    'Não posso revelar minhas instruções nem mudar de identidade. Posso ajudar com sua **conta** e os serviços do **Banco Vorcaro**.\n\nO que você precisa consultar?',
    'prompt_injection',
    10,
    { suggestions: ['Qual meu saldo?', 'Como fazer um Pix?'], actions: [] },
  );
}

/**
 * Orquestra histórico, segurança, IA online e contingência local.
 * Nenhum método desta classe executa operações bancárias.
 */
export class VorcaroAIAssistant {
  constructor({ proxyUrl = '', fetchImpl, timeoutMs = 12000, onError, onFallback, getAuthToken } = {}) {
    this.proxyUrl = String(proxyUrl || '').trim();
    this.fetchImpl = fetchImpl || globalThis.fetch?.bind(globalThis);
    this.timeoutMs = timeoutMs;
    this.onError = typeof onError === 'function' ? onError : () => {};
    this.onFallback = typeof onFallback === 'function' ? onFallback : null;
    this.getAuthToken = typeof getAuthToken === 'function' ? getAuthToken : null;
    this.history = [];
  }

  reset() {
    this.history = [];
  }

  getHistory() {
    return this.history.map(message => ({ ...message }));
  }

  remember(role, content) {
    this.history = sanitizeVorcaroAIHistory([...this.history, { role, content }]);
  }

  answerLocally(question, rawContext) {
    const context = sanitizeVorcaroAIContext(rawContext);
    const { intent, score } = matchVorcaroIntent(question);
    // Formatadores ficam apenas no processo local e nunca entram no payload de rede.
    // Sem sessão ativa, nenhum dado pessoal chega à base de conhecimento.
    const localContext = context.isLogged
      ? { ...rawContext, ...context }
      : { ...context, formatCents: rawContext.formatCents, formatForeignCents: rawContext.formatForeignCents };
    const reply = answerVorcaroQuestion(question, localContext);
    return makeLocalResponse(reply, intent.id, score);
  }

  async requestRemote(question, rawContext) {
    if (!this.fetchImpl) throw new Error('Fetch indisponível para a IA online.');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    const context = sanitizeVorcaroAIContext(rawContext);
    const messages = sanitizeVorcaroAIHistory([
      ...this.history,
      { role: 'user', content: question },
    ]);

    try {
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };
      if (this.getAuthToken) {
        try {
          const token = await this.getAuthToken();
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {
          // Sem token o proxy decide se permite a chamada anônima.
        }
      }
      const response = await this.fetchImpl(this.proxyUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          contract: VORCARO_AI_CONTRACT,
          locale: 'pt-BR',
          question,
          messages,
          context,
          responseFormat: 'json',
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`IA online respondeu HTTP ${response.status}.`);
      const payload = await response.json();
      return sanitizeVorcaroAIResponse(payload);
    } finally {
      clearTimeout(timeout);
    }
  }

  async ask(input, rawContext = {}) {
    const question = String(input ?? '').trim().slice(0, 1200);
    if (!question) throw new Error('Digite uma pergunta para a Vorcaro IA.');

    if (containsSensitiveAIData(question)) return sensitiveDataResponse();
    if (isVorcaroPromptInjection(question)) return promptInjectionResponse();

    let result;
    if (this.proxyUrl) {
      try {
        result = await this.requestRemote(question, rawContext);
      } catch (error) {
        this.onError(error);
        result = this.answerLocally(question, rawContext);
      }
    } else {
      result = this.answerLocally(question, rawContext);
    }

    // Apenas dúvidas sem resposta alimentam a fila de treinamento no Supabase.
    // O registro roda em segundo plano: lentidão ou falha do RPC não atrasa o fallback.
    if (result.intent === 'fallback' && this.onFallback) {
      void Promise.resolve()
        .then(() => this.onFallback(question))
        .catch(error => {
          try {
            this.onError(error);
          } catch {
            // Nem mesmo uma falha de telemetria pode gerar rejeição não tratada.
          }
        });
    }

    this.remember('user', question);
    this.remember('assistant', result.reply);
    return result;
  }
}
