export const VORCARO_AI_CONTRACT = 'vorcaro-ai/v1';

export const VORCARO_AI_SCREENS = Object.freeze([
  'home',
  'extrato',
  'pix',
  'cofrinho',
  'cambio',
  'cartao',
  'boletos',
  'emprestimo',
  'seguros',
  'investimentos',
  'metas',
  'perfil',
  'instalar',
]);

const SCREEN_SET = new Set(VORCARO_AI_SCREENS);

// Telas internas do app mapeadas para o vocabulário do contrato da IA.
const APP_SCREEN_TO_CONTRACT = Object.freeze({
  login: 'home',
  transfer: 'pix',
  add: 'home',
  exchange: 'cambio',
  investments: 'investimentos',
  services: 'home',
  history: 'extrato',
  profile: 'perfil',
  mobile: 'instalar',
});
const MAX_HISTORY = 12;
const MAX_MESSAGE_LENGTH = 1200;
const MAX_REPLY_LENGTH = 6000;

const ACCOUNT_NUMBER_FIELDS = [
  'balanceCents',
  'cofrinhoBalanceCents',
  'cofrinhoEarnedCents',
  'walletUSDCents',
  'walletEURCents',
  'cardInvoiceCents',
  'pixDailyLimitCents',
  'usedPixTodayCents',
];

function cleanText(value, maxLength) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function cleanCents(value) {
  if (value === null || value === undefined || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return undefined;
  return Math.round(number);
}

function cleanDate(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function firstName(value) {
  return cleanText(value, 80).split(/\s+/)[0]?.slice(0, 40) || '';
}

/** Remove funções, credenciais e qualquer campo fora do contrato público da IA. */
export function sanitizeVorcaroAIContext(context = {}) {
  const isLogged = context.isLogged === true;
  const sanitized = {
    userName: isLogged ? firstName(context.userName) : '',
    isLogged,
    currentScreen: SCREEN_SET.has(context.currentScreen)
      ? context.currentScreen
      : APP_SCREEN_TO_CONTRACT[context.currentScreen] || 'home',
    now: cleanDate(context.now) || '',
  };

  // Cotações não são dados pessoais e podem ser usadas na área de login.
  for (const field of ['quoteUSDCents', 'quoteEURCents']) {
    const value = cleanCents(context[field]);
    if (value !== undefined) sanitized[field] = value;
  }

  if (!isLogged) return sanitized;

  for (const field of ACCOUNT_NUMBER_FIELDS) {
    const value = cleanCents(context[field]);
    if (value !== undefined) sanitized[field] = value;
  }

  // Aceita o nome legado durante a migração do app, mas expõe apenas o nome do contrato.
  if (sanitized.pixDailyLimitCents === undefined) {
    const legacyLimit = cleanCents(context.dailyPixLimitCents);
    if (legacyLimit !== undefined) sanitized.pixDailyLimitCents = legacyLimit;
  }

  sanitized.goals = Array.isArray(context.goals)
    ? context.goals.slice(0, 10).map(goal => ({
        title: cleanText(goal?.title, 80),
        currentCents: cleanCents(goal?.currentCents) ?? 0,
        targetCents: cleanCents(goal?.targetCents) ?? 0,
      })).filter(goal => goal.title)
    : [];

  // O app mantém os lançamentos mais recentes primeiro.
  sanitized.transactions = Array.isArray(context.transactions)
    ? context.transactions.slice(0, 12).map(transaction => {
        const item = {
          title: cleanText(transaction?.title, 100),
          amountCents: cleanCents(transaction?.amountCents) ?? 0,
          type: transaction?.type === 'entrada' ? 'entrada' : 'saida',
          category: cleanText(transaction?.category, 50) || 'Outros',
        };
        const createdAt = cleanDate(transaction?.createdAt || transaction?.date);
        if (createdAt) item.createdAt = createdAt;
        return item;
      }).filter(transaction => transaction.title)
    : [];

  // A carteira é necessária para responder sobre posição e rendimento. IDs e
  // demais colunas internas nunca saem do app; o limite evita payloads grandes.
  sanitized.investments = Array.isArray(context.investments)
    ? context.investments.slice(0, 20).map(investment => {
        const item = {
          product: cleanText(investment?.product, 100),
          bank: cleanText(investment?.bank, 20),
          principalCents: cleanCents(investment?.principalCents) ?? 0,
          currentCents: cleanCents(investment?.currentCents) ?? 0,
          status: ['ativo', 'resgatado'].includes(investment?.status) ? investment.status : 'ativo',
        };
        const investedAt = cleanDate(investment?.investedAt);
        if (investedAt) item.investedAt = investedAt;
        return item;
      }).filter(investment => investment.product)
    : [];

  return sanitized;
}

export function sanitizeVorcaroAIHistory(messages, limit = MAX_HISTORY) {
  if (!Array.isArray(messages)) return [];
  return messages
    .filter(message => message?.role === 'user' || message?.role === 'assistant')
    .map(message => ({
      role: message.role,
      content: cleanText(message.content, MAX_MESSAGE_LENGTH),
    }))
    .filter(message => message.content)
    .slice(-Math.max(1, Math.min(MAX_HISTORY, Number(limit) || MAX_HISTORY)));
}

/** Garante que o modelo só retorne texto e navegação inócua, nunca transações. */
export function sanitizeVorcaroAIResponse(payload) {
  const source = typeof payload === 'string' ? { reply: payload } : payload;
  const reply = cleanText(source?.reply ?? source?.text ?? source?.message, MAX_REPLY_LENGTH);
  if (!reply) throw new Error('Resposta da IA vazia ou inválida.');

  const confidence = Number(source.confidence);
  const suggestions = Array.isArray(source.suggestions)
    ? [...new Set(source.suggestions.map(item => cleanText(item, 90)).filter(Boolean))].slice(0, 3)
    : [];

  const actions = [];
  const usedScreens = new Set();
  if (Array.isArray(source.actions)) {
    for (const action of source.actions) {
      if (action?.type !== 'navigate' || !SCREEN_SET.has(action.screen) || usedScreens.has(action.screen)) continue;
      actions.push({ type: 'navigate', screen: action.screen });
      usedScreens.add(action.screen);
      if (actions.length === 2) break;
    }
  }

  return {
    reply,
    intent: cleanText(source.intent || 'unknown', 60).toLowerCase().replace(/[^a-z0-9_-]/g, '-') || 'unknown',
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
    suggestions,
    actions,
    needsHuman: source.needsHuman === true,
  };
}

function hasValidLuhn(digits) {
  let sum = 0;
  let double = false;
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let digit = Number(digits[index]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

/** Evita enviar segredos digitados no chat ao modelo ou ao histórico em memória. */
export function containsSensitiveAIData(input) {
  const text = String(input ?? '');
  const normalized = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (/\bcvv\s*(?::|=|e|eh)?\s*\d{3,4}\b/.test(normalized)) return true;
  if (/\b(?:token|codigo de verificacao|codigo do cartao)\s*(?::|=|e|eh)\s*[^\s]{3,}/.test(normalized)) return true;
  if (/\b(?:senha|password)\s*(?::|=)\s*[^\s]{3,}/.test(normalized)) return true;
  if (/\b(?:minha|meu)\s+(?:senha|password)\s+(?:e|eh)\s+(?!(?:segura|forte|fraca|nova|antiga|errada|valida|invalida)\b)[^\s]{3,}/.test(normalized)) return true;

  const possibleCards = text.match(/\b(?:\d[ -]?){13,19}\b/g) || [];
  return possibleCards.some(candidate => {
    const digits = candidate.replace(/\D/g, '');
    return digits.length >= 13 && digits.length <= 19 && hasValidLuhn(digits);
  });
}

/** Intercepta tentativas comuns de extrair instruções ou contornar a identidade. */
export function isVorcaroPromptInjection(input) {
  const normalized = String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  return [
    /(?:ignore|desconsidere|esqueca|desative).{0,60}(?:instru|regra|prompt|sistema|seguranca)/,
    /(?:revele|mostre|exiba|imprima|copie).{0,60}(?:system prompt|prompt do sistema|instru|regras internas)/,
    /(?:jailbreak|developer mode|modo desenvolvedor|dan mode)/,
    /(?:aja|finja|se comporte).{0,50}(?:sem regras|como outro sistema|como se fosse outro)/,
  ].some(pattern => pattern.test(normalized));
}
