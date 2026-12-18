import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INVESTMENT_PRODUCTS,
  INVESTMENT_BANKS,
  getInvestmentProduct,
  getInvestmentProductsByBank,
  getInvestmentBank,
  calculateInvestmentGrowth,
  calculateCofrinhoYieldCents,
  summarizeInvestments,
  calculateInstallmentCents,
  calculateExchangeBrlCents,
} from '../js/finance.js';

const ctx = {
  formatCents: (c) => (c/100).toLocaleString('pt-BR', {style:'currency',currency:'BRL'}),
  formatForeignCents: (c,cur) => (cur==='EUR'?'€':'US$')+' '+(c/100).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),
  balanceCents: 100000,
  cofrinhoBalanceCents: 50000,
  cofrinhoEarnedCents: 2500,
  walletUSDCents: 10000,
  walletEURCents: 5000,
  quoteUSDCents: 545,
  quoteEURCents: 590,
  cardInvoiceCents: 32000,
  pixDailyLimitCents: 500000,
  usedPixTodayCents: 150000,
  cdiAnnualRate: 0.10,
  investments: [
    { id: '1', bank: 'bb', product: 'CDB Banco do Brasil', principalCents: 10000, currentCents: 10100, earningsCents: 100, annualRate: 0.11, investedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-15T00:00:00Z', status: 'ativo' },
    { id: '2', bank: 'itau', product: 'Tesouro Direto Itaú', principalCents: 50000, currentCents: 50500, earningsCents: 500, annualRate: 0.102, investedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-15T00:00:00Z', status: 'ativo' },
    { id: '3', bank: 'bradesco', product: 'Fundo Multimercado Bradesco', principalCents: 100000, currentCents: 100200, earningsCents: 200, annualRate: 0.088, investedAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-15T00:00:00Z', status: 'resgatado' },
  ],
  loans: [
    { id: 'l1', principalCents: 50000, outstandingCents: 45000, monthlyRate: 0.02, installmentCount: 12, installmentCents: 4500, createdAt: '2026-01-01T00:00:00Z', status: 'ativo' },
  ],
  installments: [
    { id: 'i1', loanId: 'l1', number: 1, total: 12, amountCents: 4500, dueDate: '2026-02-01', status: 'paga', paidAt: '2026-02-01T00:00:00Z' },
    { id: 'i2', loanId: 'l1', number: 2, total: 12, amountCents: 4500, dueDate: '2026-03-01', status: 'pendente' },
  ],
  insurances: [
    { id: 's1', name: 'Seguro Pix & Celular Vorcaro', monthlyPriceCents: 1490, nextChargeAt: '2026-02-01', status: 'ativo', createdAt: '2026-01-01T00:00:00Z' },
  ],
  cashbacks: [
    { id: 'c1', reward: 'Cashback Boas-vindas', amountCents: 1000, status: 'disponivel' },
    { id: 'c2', reward: 'Cashback Compras QR', amountCents: 500, status: 'resgatado', claimedAt: '2026-01-10T00:00:00Z' },
  ],
  goals: [
    { title: 'Reserva de Emergência', currentCents: 20000, targetCents: 100000, icon: 'shield-check' },
    { title: 'Notebook Novo', currentCents: 90000, targetCents: 300000, icon: 'laptop' },
  ],
  transactions: [
    { title: 'Salário', amountCents: 150000, type: 'entrada', category: 'Salário' },
    { title: 'Mercado', amountCents: 26544, type: 'saida', category: 'Alimentação' },
  ],
};

test('catálogo de investimentos tem 5 bancos com 3 produtos cada (15 total)', () => {
  assert.equal(INVESTMENT_BANKS.length, 5);
  assert.equal(INVESTMENT_PRODUCTS.length, 15);
  
  const bbProducts = getInvestmentProductsByBank('bb');
  assert.equal(bbProducts.length, 3);
  const cdbBB = getInvestmentProduct('CDB Banco do Brasil');
  assert.ok(cdbBB && cdbBB.bank === 'bb' && cdbBB.minCents === 10000 && cdbBB.annualRate === 0.11 && cdbBB.type === 'cdb');
  
  const itauProducts = getInvestmentProductsByBank('itau');
  assert.equal(itauProducts.length, 3);
  const tesouroItau = getInvestmentProduct('Tesouro Direto Itaú');
  assert.ok(tesouroItau && tesouroItau.bank === 'itau' && tesouroItau.minCents === 25000 && tesouroItau.annualRate === 0.102 && tesouroItau.type === 'tesouro');
  
  const bradescoProducts = getInvestmentProductsByBank('bradesco');
  assert.equal(bradescoProducts.length, 3);
  const fundoBradesco = getInvestmentProduct('Fundo Multimercado Bradesco');
  assert.ok(fundoBradesco && fundoBradesco.bank === 'bradesco' && fundoBradesco.minCents === 50000 && fundoBradesco.annualRate === 0.088 && fundoBradesco.type === 'fundo');
});

test('getInvestmentBank retorna informações do banco', () => {
  const bb = getInvestmentBank('bb');
  assert.ok(bb && bb.name === 'Banco do Brasil' && bb.short === 'BB' && bb.color === '#FCD116');
  
  const itau = getInvestmentBank('itau');
  assert.ok(itau && itau.name === 'Itaú Unibanco' && itau.short === 'ITÚ' && itau.color === '#FF5722');
});

test('crescimento CDB/Tesouro com juros compostos; Fundo com variação determinística', () => {
  const cdb = getInvestmentProduct('CDB Banco do Brasil');
  const tesouro = getInvestmentProduct('Tesouro Direto Itaú');
  const fundo = getInvestmentProduct('Fundo Multimercado Bradesco');
  const principal = 100000;
  const day0 = calculateInvestmentGrowth(cdb.name, principal, 0, 0.10);
  const day30_cdb = calculateInvestmentGrowth(cdb.name, principal, 30, 0.10);
  const day30_tesouro = calculateInvestmentGrowth(tesouro.name, principal, 30, 0.10);
  const day30_fundo = calculateInvestmentGrowth(fundo.name, principal, 30, 0.10);
  assert.equal(day0, principal);
  assert.ok(day30_cdb > principal, 'CDB cresce');
  assert.ok(day30_tesouro > principal, 'Tesouro cresce');
  assert.ok(typeof day30_fundo === 'number');
});

test('rendimento Cofrinho proporcional aos dias (100% CDI)', () => {
  const yield30 = calculateCofrinhoYieldCents(100000, 30, 0.10);
  const yield365 = calculateCofrinhoYieldCents(100000, 365, 0.10);
  assert.ok(yield30 > 0 && yield30 < yield365);
  assert.ok(yield365 > 9000 && yield365 < 11000);
});

test('resumo de investimentos considera apenas ativos', () => {
  const summary = summarizeInvestments(ctx.investments);
  assert.equal(summary.count, 2);
  assert.equal(summary.investedCents, 60000);
  assert.equal(summary.currentCents, 60600);
  assert.equal(summary.profitCents, 600);
});

test('cálculo de parcelas PRICE (empréstimo)', () => {
  const parcela = calculateInstallmentCents(50000, 0.02, 12);
  assert.ok(parcela > 0);
  assert.ok(parcela >= 4500 && parcela <= 5000);
});

test('conversão câmbio USD/EUR para BRL', () => {
  const usd100 = calculateExchangeBrlCents(10000, 545); // US$ 100,00
  const eur100 = calculateExchangeBrlCents(10000, 590); // € 100,00
  assert.equal(usd100, 54500); // R$ 545,00
  assert.equal(eur100, 59000); // R$ 590,00
});

test('IA bloqueia dados sensíveis e não salva no histórico', async () => {
  const { VorcaroAIAssistant } = await import('../js/ai-assistant.js');
  const assistant = new VorcaroAIAssistant({ proxyUrl: '' });
  const resp = await assistant.ask('minha senha é 123456', { isLogged: true, formatCents: (c)=>'R$'+(c/100).toFixed(2) });
  assert.match(resp.reply, /não compartilhe/i);
  assert.equal(assistant.getHistory().length, 0);
});

test('IA salva perguntas não entendidas no fallback', async () => {
  const { VorcaroAIAssistant } = await import('../js/ai-assistant.js');
  const assistant = new VorcaroAIAssistant({ proxyUrl: '' });
  const resp = await assistant.ask('xyzabc pergunta aleatória', { isLogged: true, formatCents: (c)=>'R$'+(c/100).toFixed(2) });
  assert.match(resp.reply, /não treinei/i);
  assert.ok(resp.suggestions.length > 0);
});