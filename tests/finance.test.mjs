import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INVESTMENT_PRODUCTS,
  INVESTMENT_BANKS,
  calculateInvestmentGrowth,
  calculateCofrinhoYieldCents,
  calculateInstallmentCents,
  calculateExchangeBrlCents,
  canClaimCashback,
  summarizeInvestments,
} from '../js/finance.js';

test('catálogo de investimentos tem 5 bancos com 3 produtos cada (15 total)', () => {
  assert.equal(INVESTMENT_BANKS.length, 5);
  assert.equal(INVESTMENT_PRODUCTS.length, 15);
  
  // Verifica que cada banco tem CDB, Tesouro e Fundo
  const banks = ['bb', 'itau', 'bradesco', 'caixa', 'santander'];
  banks.forEach(bankSlug => {
    const products = INVESTMENT_PRODUCTS.filter(p => p.bank === bankSlug);
    assert.equal(products.length, 3);
    const types = products.map(p => p.type).sort();
    assert.deepEqual(types, ['cdb', 'fundo', 'tesouro']);
  });
  
  assert.ok(INVESTMENT_PRODUCTS.every(product => product.minCents > 0 && product.annualRate > 0));
});

test('CDB e Tesouro crescem com juros compostos e não rendem no dia zero', () => {
  assert.equal(calculateInvestmentGrowth('CDB Banco do Brasil', 100000, 0), 100000);
  // CDB 110% do CDI (10%) = 11% ao ano: 100000 * 1.11 = 111000 (aprox, floor pode dar 110999)
  const cdb365 = calculateInvestmentGrowth('CDB Banco do Brasil', 100000, 365, 0.10);
  assert.ok(cdb365 >= 110999 && cdb365 <= 111000);
  // Tesouro Direto Itaú 10.2% ao ano: 100000 * 1.102 = 110200
  const tesouro365 = calculateInvestmentGrowth('Tesouro Direto Itaú', 100000, 365);
  assert.equal(tesouro365, 110200);
  assert.ok(calculateInvestmentGrowth('CDB Banco do Brasil', 100000, 30, 0.10) > 100000);
});

test('Fundo tem trajetória determinística, inclusive possibilidade de queda', () => {
  const principal = 100000;
  assert.equal(calculateInvestmentGrowth('Fundo Multimercado BB', principal, 1), 100040);
  assert.equal(calculateInvestmentGrowth('Fundo Multimercado BB', principal, 2), 100030);
  assert.equal(
    calculateInvestmentGrowth('Fundo Multimercado BB', principal, 10),
    calculateInvestmentGrowth('Fundo Multimercado BB', principal, 10),
  );
});

test('cálculos financeiros tratam produto desconhecido e entradas inválidas', () => {
  assert.equal(calculateInvestmentGrowth('Produto inexistente', 10000, 30), 10000);
  assert.equal(calculateInvestmentGrowth('CDB Banco do Brasil', -100, 30), 0);
  assert.equal(calculateCofrinhoYieldCents(100000, 0), 0);
  assert.equal(calculateCofrinhoYieldCents(100000, 365, 0.10), 10000);
  assert.equal(calculateCofrinhoYieldCents(-100, 365), 0);
});

test('Tabela PRICE produz parcela fixa coerente e cobre taxa zero', () => {
  const installment = calculateInstallmentCents(100000, 0.02, 12);
  assert.equal(installment, 9456);
  assert.equal(calculateInstallmentCents(100001, 0, 3), 33334);
  assert.equal(calculateInstallmentCents(0, 0.02, 12), 0);
});

test('conversão de câmbio usa centavos sem floating point na resposta', () => {
  assert.equal(calculateExchangeBrlCents(10000, 577), 57700);
  assert.equal(calculateExchangeBrlCents(1050, 545), 5723);
  assert.equal(calculateExchangeBrlCents(1050, 545, 'buy'), 5723);
  assert.equal(calculateExchangeBrlCents(1050, 545, 'sell'), 5722);
  assert.equal(calculateExchangeBrlCents(-1, 545), 0);
  assert.equal(calculateExchangeBrlCents(1000, 0), 0);
});

test('cashback só pode ser resgatado quando está disponível', () => {
  assert.equal(canClaimCashback({ status: 'disponivel' }), true);
  assert.equal(canClaimCashback({ status: 'resgatado' }), false);
  assert.equal(canClaimCashback(null), false);
});

test('resumo da carteira considera apenas investimentos ativos', () => {
  const summary = summarizeInvestments([
    { status: 'ativo', principalCents: 10000, currentCents: 10500 },
    { status: 'ativo', principalCents: 25000, currentCents: 24000 },
    { status: 'resgatado', principalCents: 99999, currentCents: 99999 },
  ]);
  assert.deepEqual(summary, {
    investedCents: 35000,
    currentCents: 34500,
    profitCents: -500,
    count: 2,
  });
  assert.deepEqual(summarizeInvestments(null), { investedCents: 0, currentCents: 0, profitCents: 0, count: 0 });
});
