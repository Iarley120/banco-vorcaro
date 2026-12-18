import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  simulateCompoundInterest,
  simulateLoan,
  projectRetirement,
  compareInvestmentProducts,
} from '../js/simulators.js';

test('simulateCompoundInterest cresce com juros compostos e aportes mensais', () => {
  const result = simulateCompoundInterest({ initialCents: 100000, monthlyCents: 10000, annualRate: 0.10, months: 12 });
  assert.equal(result.months, 12);
  assert.equal(result.investedCents, 220000);
  assert.ok(result.finalCents > result.investedCents);
  assert.equal(result.finalCents - result.investedCents, result.interestCents);
  // Aproximação: 1000 * 1.10 + 12 aportes de 100 ≈ 2310
  assert.ok(result.finalCents > 225000 && result.finalCents < 240000, `final inesperado: ${result.finalCents}`);
});

test('simulateCompoundInterest trata entradas inválidas e taxa zero', () => {
  const zero = simulateCompoundInterest({ initialCents: 50000, monthlyCents: 5000, annualRate: 0, months: 10 });
  assert.equal(zero.finalCents, 100000);
  assert.equal(zero.interestCents, 0);
  const invalid = simulateCompoundInterest({ initialCents: -50, monthlyCents: -10, annualRate: -1, months: 10000 });
  assert.equal(invalid.months, 600);
  assert.equal(invalid.finalCents, 0);
});

test('simulateLoan PRICE tem parcela fixa e SAC tem parcela decrescente', () => {
  const price = simulateLoan({ principalCents: 1000000, monthlyRate: 0.02, months: 12 });
  assert.equal(price.system, 'price');
  assert.equal(price.firstInstallmentCents, price.lastInstallmentCents);
  assert.equal(price.totalCents, price.firstInstallmentCents * 12);
  assert.equal(price.interestCents, price.totalCents - 1000000);
  assert.ok(price.firstInstallmentCents > 90000);

  const sac = simulateLoan({ principalCents: 1000000, monthlyRate: 0.02, months: 12, system: 'sac' });
  assert.equal(sac.system, 'sac');
  assert.ok(sac.firstInstallmentCents > sac.lastInstallmentCents);
  assert.ok(sac.interestCents > 0);
  assert.equal(sac.interestCents, sac.totalCents - 1000000);

  const free = simulateLoan({ principalCents: 120000, monthlyRate: 0, months: 12 });
  assert.equal(free.totalCents, 120000);
  assert.equal(free.interestCents, 0);
  assert.equal(free.firstInstallmentCents, 10000);
});

test('projectRetirement projeta até a idade alvo', () => {
  const result = projectRetirement({ currentAge: 30, retirementAge: 40, monthlyCents: 50000, annualRate: 0.10 });
  assert.equal(result.years, 10);
  assert.equal(result.months, 120);
  assert.equal(result.investedCents, 6000000);
  assert.ok(result.finalCents > result.investedCents);
});

test('compareInvestmentProducts ordena do maior rendimento para o menor', () => {
  const ranked = compareInvestmentProducts({ principalCents: 100000, months: 12 });
  assert.equal(ranked.length, 15);
  for (let i = 1; i < ranked.length; i += 1) {
    assert.ok(ranked[i - 1].finalCents >= ranked[i].finalCents);
  }
  assert.ok(ranked[0].profitCents >= 0);
});
