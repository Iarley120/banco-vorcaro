// Simuladores financeiros educacionais (cálculos puros, sem movimentar saldo).
import { INVESTMENT_PRODUCTS, calculateInvestmentGrowth } from './finance.js';

function clampInt(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, number));
}

/** Juros compostos com aporte mensal. Retorna valores em centavos. */
export function simulateCompoundInterest({ initialCents = 0, monthlyCents = 0, annualRate = 0.10, months = 12 } = {}) {
  const initial = Math.max(0, Math.round(Number(initialCents) || 0));
  const monthly = Math.max(0, Math.round(Number(monthlyCents) || 0));
  const rate = clampNumber(annualRate, 0, 5, 0.10);
  const totalMonths = clampInt(months, 1, 600, 12);
  const monthlyRate = Math.pow(1 + rate, 1 / 12) - 1;

  let balance = initial;
  let investedCents = initial;
  for (let month = 0; month < totalMonths; month += 1) {
    balance = balance * (1 + monthlyRate) + monthly;
    investedCents += monthly;
  }
  const finalCents = Math.round(balance);
  return {
    months: totalMonths,
    monthlyRate,
    investedCents,
    finalCents,
    interestCents: finalCents - investedCents,
  };
}

/** Financiamento pelos sistemas PRICE (parcela fixa) ou SAC (parcela decrescente). */
export function simulateLoan({ principalCents = 0, monthlyRate = 0.02, months = 12, system = 'price' } = {}) {
  const principal = Math.max(0, Math.round(Number(principalCents) || 0));
  const rate = clampNumber(monthlyRate, 0, 1, 0.02);
  const totalMonths = clampInt(months, 1, 600, 12);
  if (principal === 0) {
    return { system, months: totalMonths, firstInstallmentCents: 0, lastInstallmentCents: 0, totalCents: 0, interestCents: 0 };
  }

  if (system === 'sac') {
    const amortization = principal / totalMonths;
    let total = 0;
    let first = 0;
    let last = 0;
    let remaining = principal;
    for (let month = 0; month < totalMonths; month += 1) {
      const interest = remaining * rate;
      const installment = amortization + interest;
      if (month === 0) first = installment;
      last = installment;
      total += installment;
      remaining -= amortization;
    }
    const totalCents = Math.round(total);
    return {
      system: 'sac',
      months: totalMonths,
      firstInstallmentCents: Math.ceil(first),
      lastInstallmentCents: Math.ceil(last),
      totalCents,
      interestCents: totalCents - principal,
    };
  }

  if (rate <= 0) {
    const installment = principal / totalMonths;
    return {
      system: 'price',
      months: totalMonths,
      firstInstallmentCents: Math.ceil(installment),
      lastInstallmentCents: Math.ceil(installment),
      totalCents: principal,
      interestCents: 0,
    };
  }

  const factor = Math.pow(1 + rate, totalMonths);
  const installment = (principal * rate * factor) / (factor - 1);
  const installmentCents = Math.ceil(installment);
  const totalCents = installmentCents * totalMonths;
  return {
    system: 'price',
    months: totalMonths,
    firstInstallmentCents: installmentCents,
    lastInstallmentCents: installmentCents,
    totalCents,
    interestCents: totalCents - principal,
  };
}

/** Projeção de aposentadoria/independência financeira usando juros compostos. */
export function projectRetirement({ currentAge = 25, retirementAge = 65, initialCents = 0, monthlyCents = 30000, annualRate = 0.10 } = {}) {
  const age = clampInt(currentAge, 0, 120, 25);
  const targetAge = clampInt(retirementAge, age + 1, 120, Math.max(age + 1, 65));
  const months = (targetAge - age) * 12;
  const projection = simulateCompoundInterest({ initialCents, monthlyCents, annualRate, months });
  return {
    currentAge: age,
    retirementAge: targetAge,
    years: targetAge - age,
    ...projection,
  };
}

/** Compara os produtos de investimento cadastrados para um valor e prazo (dias = meses * 30). */
export function compareInvestmentProducts({ principalCents = 100000, months = 12, cdiAnnualRate = 0.10 } = {}) {
  const principal = Math.max(0, Math.round(Number(principalCents) || 0));
  const totalMonths = clampInt(months, 1, 600, 12);
  const days = totalMonths * 30;
  return INVESTMENT_PRODUCTS.map(product => {
    const finalCents = calculateInvestmentGrowth(product.name, principal, days, cdiAnnualRate);
    return {
      name: product.name,
      bank: product.bank,
      type: product.type,
      rateLabel: product.rateLabel,
      finalCents,
      profitCents: finalCents - principal,
    };
  }).sort((a, b) => b.finalCents - a.finalCents);
}
