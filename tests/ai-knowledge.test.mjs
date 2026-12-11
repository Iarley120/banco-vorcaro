import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answerVorcaroQuestion,
  matchVorcaroIntent,
  getVorcaroTrainingStats,
} from '../js/ai-knowledge.js';

const ctx = {
  userName: 'Maria Oliveira',
  balanceCents: 123456,
  cofrinhoBalanceCents: 50000,
  cofrinhoEarnedCents: 2500,
  walletUSDCents: 10000,
  walletEURCents: 5000,
  quoteUSDCents: 545,
  quoteEURCents: 590,
  cardInvoiceCents: 32000,
  dailyPixLimitCents: 500000,
  usedPixTodayCents: 150000,
  goals: [
    { title: 'Reserva de Emergência', currentCents: 20000, targetCents: 100000 },
    { title: 'Notebook Novo', currentCents: 90000, targetCents: 300000 },
  ],
  transactions: [
    { title: 'Salário', amountCents: 150000, type: 'entrada', category: 'Salário' },
    { title: 'Mercado', amountCents: 26544, type: 'saida', category: 'Alimentação' },
  ],
};

function expectIntent(question, intentId) {
  const { intent, score } = matchVorcaroIntent(question);
  assert.equal(intent.id, intentId, `"${question}" deveria ser ${intentId} (score: ${score})`);
  assert.ok(score >= 2, `score >= 2 para "${question}"`);
}

test('estatísticas do treinamento são consistentes', () => {
  const stats = getVorcaroTrainingStats();
  assert.ok(stats.intents >= 25, `muitas intenções treinadas (got ${stats.intents})`);
  assert.ok(stats.keywords >= 120, `vocabulário amplo de apoio (got ${stats.keywords})`);
  assert.ok(stats.strong >= 60, `palavras decisivas treinadas (got ${stats.strong})`);
  assert.ok(stats.phrases >= 60, `frases de treino cadastradas (got ${stats.phrases})`);
  assert.ok(stats.vocabulary >= 50, `dicionário de gírias/erros alimentado (got ${stats.vocabulary})`);
});

test('responde sempre com texto definido (nunca undefined)', () => {
  const perguntas = ['oi', 'saldo', 'pix', 'xyzabc 123', '???', 'como instalar'];
  for (const pergunta of perguntas) {
    const resposta = answerVorcaroQuestion(pergunta, ctx);
    assert.equal(typeof resposta, 'string');
    assert.ok(resposta.length > 20, `resposta substantiva para "${pergunta}"`);
    assert.ok(!resposta.includes('undefined'), `sem "undefined" em "${pergunta}"`);
  }
});

test('reconhece perguntas diretas', () => {
  expectIntent('oi', 'greeting');
  expectIntent('bom dia', 'greeting');
  expectIntent('obrigado', 'thanks');
  expectIntent('tchau', 'farewell');
  expectIntent('quem é você?', 'about');
  expectIntent('o que você faz?', 'capabilities');
});

test('reconhece produtos do banco', () => {
  expectIntent('qual meu saldo?', 'balance');
  expectIntent('como depositar dinheiro?', 'deposit');
  expectIntent('como fazer um pix?', 'pix_transfer');
  expectIntent('qual minha chave pix?', 'pix_receive');
  expectIntent('como funciona o QR Code e o copia e cola?', 'pix_qr');
  expectIntent('limite diário pix', 'pix_limit');
  expectIntent('como render dinheiro no cofrinho?', 'cofrinho');
  expectIntent('cotação do dólar e do euro', 'exchange');
  expectIntent('pagar fatura do cartão', 'card');
  expectIntent('quero pagar um boleto', 'boleto');
  expectIntent('como fazer um empréstimo?', 'loan');
  expectIntent('quais seguros existem?', 'insurance');
  expectIntent('minhas metas', 'goals');
  expectIntent('pagar boleto de luz', 'boleto');
});

test('reconhece temas de segurança e atendimento', () => {
  expectIntent('caí num golpe, e agora?', 'security');
  expectIntent('acredito que houve uma fraude', 'security');
  expectIntent('quero falar com atendente humano', 'support');
  expectIntent('horário de atendimento', 'support');
});

test('reconhece app, visual e simulação', () => {
  expectIntent('como instalar o app no android?', 'install');
  expectIntent('como gerar o apk?', 'install');
  expectIntent('mudar o tema para itau', 'themes');
  expectIntent('esse dinheiro é de verdade?', 'simulation');
  expectIntent('quais as tarifas do banco?', 'tariffs');
});

test('entende educação financeira', () => {
  expectIntent('o que é o CDI?', 'education_cdi');
  expectIntent('o que é o pix?', 'education_pix');
  expectIntent('o que é câmbio?', 'education_exchange');
  expectIntent('o que são juros compostos?', 'education_juros');
  expectIntent('como economizar dinheiro?', 'education_budget');
});

test('entende gírias, abreviações e erros de digitação', () => {
  expectIntent('vc sabe meu salldo?', 'balance');
  expectIntent('qro fzer um picx', 'pix_transfer');
  expectIntent('meu salado ta quanto', 'balance');
  expectIntent('qro render no cofrino', 'cofrinho');
  expectIntent('qro um emprestmo', 'loan');
  expectIntent('cotassao do dolr', 'exchange');
  expectIntent('meu cratao tem limite?', 'card');
  expectIntent('obg!', 'thanks');
  expectIntent('vlw demais', 'thanks');
});

test('responde com dados reais da conta via contexto', () => {
  const saldo = answerVorcaroQuestion('qual meu saldo?', ctx);
  assert.match(saldo, /1\.234,56/, 'saldo formatado em BRL');

  const cofrinho = answerVorcaroQuestion('como funciona o cofrinho?', ctx);
  assert.match(cofrinho, /500,00/, 'valor do cofrinho no contexto');

  const cambio = answerVorcaroQuestion('cotação do dólar?', ctx);
  assert.match(cambio, /5,45/, 'cotação USD no contexto');

  const metas = answerVorcaroQuestion('minhas metas', ctx);
  assert.match(metas, /Reserva de Emerg/, 'nome da meta no contexto');
  assert.match(metas, /20%/, 'percentual calculado da meta');

  const limite = answerVorcaroQuestion('limite pix', ctx);
  assert.match(limite, /5\.000,00/, 'limite pix formatado');

  const extrato = answerVorcaroQuestion('ver extrato', ctx);
  assert.match(extrato, /Sal[áa]rio/, 'lançamento recente no extrato');
});

test('responde cumprimentando pelo nome do cliente', () => {
  const resposta = answerVorcaroQuestion('oi', ctx);
  assert.match(resposta, /Maria/, 'usa o primeiro nome do cliente');
});

test('fallback educado quando não entende', () => {
  const resposta = answerVorcaroQuestion('abcdef xyz', ctx);
  assert.match(resposta, /não treinei|Posso ajudar/i);
});

test('pergunta ambígua entre pix enviar e receber resolve sem erro', () => {
  const resposta = answerVorcaroQuestion('pix', ctx);
  assert.ok(resposta.length > 30);
  const { intent } = matchVorcaroIntent('quero receber um pix');
  assert.equal(intent.id, 'pix_receive');
  const { intent: intentEnvio } = matchVorcaroIntent('quero enviar um pix');
  assert.equal(intentEnvio.id, 'pix_transfer');
});
