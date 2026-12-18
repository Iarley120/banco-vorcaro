import fs from 'fs';

const vocab = JSON.parse(fs.readFileSync('scripts/vocab.json', 'utf8'));

// Helper to escape strings for JS template literals
function esc(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

const vocabStr = JSON.stringify(vocab, null, 2);

const header = `// ==========================================================================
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
const VOCABULARIO_TREINADO = ` + JSON.stringify(vocab, null, 2) + `;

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

// Intent definitions will be inserted here
const intents = [];

// Helper functions for intent matching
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

fs.writeFileSync('js/ai-knowledge-base.js', header, 'utf8');
console.log('Base file written');
console.log('Length:', header.length);