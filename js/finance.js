// Regras financeiras puras (simulação educacional). As mesmas taxas são
// revalidadas no Supabase por funções atômicas; o navegador nunca decide saldo.

// Bancos disponíveis para investimentos (simulando agregador tipo app bancário)
export const INVESTMENT_BANKS = [
  { slug: 'bb', name: 'Banco do Brasil', short: 'BB', color: '#FCD116', darkColor: '#B8960A' },
  { slug: 'itau', name: 'Itaú Unibanco', short: 'ITÚ', color: '#FF5722', darkColor: '#CC451C' },
  { slug: 'bradesco', name: 'Bradesco', short: 'BBD', color: '#E60012', darkColor: '#B8000E' },
  { slug: 'caixa', name: 'Caixa Econômica Federal', short: 'CEF', color: '#0056A0', darkColor: '#003D7A' },
  { slug: 'santander', name: 'Santander Brasil', short: 'SAN', color: '#EC0000', darkColor: '#B80000' },
];

// Produtos de investimento por banco
export const INVESTMENT_PRODUCTS = [
  // Banco do Brasil
  { slug: 'cdb-bb', name: 'CDB Banco do Brasil', bank: 'bb', rateLabel: '110% do CDI', annualRate: 0.11, minCents: 10000, type: 'cdb' },
  { slug: 'tesouro-bb', name: 'Tesouro Direto BB', bank: 'bb', rateLabel: 'IPCA + 5,5% (simulado)', annualRate: 0.105, minCents: 25000, type: 'tesouro' },
  { slug: 'fundo-bb', name: 'Fundo Multimercado BB', bank: 'bb', rateLabel: 'Moderado • pode variar', annualRate: 0.085, minCents: 50000, type: 'fundo' },
  // Itaú
  { slug: 'cdb-itau', name: 'CDB Itaú', bank: 'itau', rateLabel: '108% do CDI', annualRate: 0.108, minCents: 10000, type: 'cdb' },
  { slug: 'tesouro-itau', name: 'Tesouro Direto Itaú', bank: 'itau', rateLabel: 'IPCA + 5,8% (simulado)', annualRate: 0.102, minCents: 25000, type: 'tesouro' },
  { slug: 'fundo-itau', name: 'Fundo Multimercado Itaú', bank: 'itau', rateLabel: 'Moderado • pode variar', annualRate: 0.082, minCents: 50000, type: 'fundo' },
  // Bradesco
  { slug: 'cdb-bradesco', name: 'CDB Bradesco', bank: 'bradesco', rateLabel: '112% do CDI', annualRate: 0.112, minCents: 10000, type: 'cdb' },
  { slug: 'tesouro-bradesco', name: 'Tesouro Direto Bradesco', bank: 'bradesco', rateLabel: 'IPCA + 6,2% (simulado)', annualRate: 0.098, minCents: 25000, type: 'tesouro' },
  { slug: 'fundo-bradesco', name: 'Fundo Multimercado Bradesco', bank: 'bradesco', rateLabel: 'Moderado • pode variar', annualRate: 0.088, minCents: 50000, type: 'fundo' },
  // Caixa
  { slug: 'cdb-caixa', name: 'CDB Caixa', bank: 'caixa', rateLabel: '115% do CDI', annualRate: 0.115, minCents: 5000, type: 'cdb' },
  { slug: 'tesouro-caixa', name: 'Tesouro Direto Caixa', bank: 'caixa', rateLabel: 'IPCA + 5,2% (simulado)', annualRate: 0.108, minCents: 10000, type: 'tesouro' },
  { slug: 'fundo-caixa', name: 'Fundo Multimercado Caixa', bank: 'caixa', rateLabel: 'Conservador • baixa volatilidade', annualRate: 0.075, minCents: 10000, type: 'fundo' },
  // Santander
  { slug: 'cdb-santander', name: 'CDB Santander', bank: 'santander', rateLabel: '110% do CDI', annualRate: 0.11, minCents: 10000, type: 'cdb' },
  { slug: 'tesouro-santander', name: 'Tesouro Direto Santander', bank: 'santander', rateLabel: 'IPCA + 5,7% (simulado)', annualRate: 0.103, minCents: 25000, type: 'tesouro' },
  { slug: 'fundo-santander', name: 'Fundo Multimercado Santander', bank: 'santander', rateLabel: 'Moderado • pode variar', annualRate: 0.083, minCents: 50000, type: 'fundo' },
];

export function getInvestmentBank(slug) {
  return INVESTMENT_BANKS.find(bank => bank.slug === slug) || null;
}

export function getInvestmentProductsByBank(bankSlug) {
  return INVESTMENT_PRODUCTS.filter(product => product.bank === bankSlug);
}

// Pequena variação diária determinística, usada apenas para o gráfico do app.
// O backend aplica a variação real por dia do produto Fundo.
const FUNDO_DAILY_VARIATIONS = [0.0004, -0.0001, 0.0002, -0.0002, 0.0003];

export function getInvestmentProduct(name) {
  return INVESTMENT_PRODUCTS.find(product => product.name === name) || null;
}

function dailyFactorFromAnnual(annualRate, days) {
  if (days <= 0 || annualRate <= 0) return 1;
  return Math.pow(1 + annualRate, days / 365);
}

/**
 * Valor projetado de um produto no dia `days` após a aplicação.
 * CDB/Tesouro são positivos; Fundo usa variações determinísticas com dias negativos.
 */
export function calculateInvestmentGrowth(productName, principalCents, days, cdiAnnualRate = 0.10) {
  const product = getInvestmentProduct(productName);
  const principal = Math.max(0, Math.round(Number(principalCents) || 0));
  const elapsedDays = Math.max(0, Math.floor(Number(days) || 0));
  if (!product || principal === 0 || elapsedDays === 0) return principal;

  // CDB products - use CDI multiplier
  if (product.type === 'cdb') {
    const multiplier = product.annualRate / cdiAnnualRate; // e.g., 0.11 / 0.10 = 1.10
    return Math.floor(principal * dailyFactorFromAnnual(cdiAnnualRate * multiplier, elapsedDays));
  }
  // Tesouro products - use fixed annual rate
  if (product.type === 'tesouro') {
    return Math.floor(principal * dailyFactorFromAnnual(product.annualRate, elapsedDays));
  }
  // Fundo products - use deterministic daily variations
  let value = principal;
  for (let day = 1; day <= elapsedDays; day += 1) {
    const variation = FUNDO_DAILY_VARIATIONS[(day - 1) % FUNDO_DAILY_VARIATIONS.length];
    value = Math.max(0, Math.round(value * (1 + variation)));
  }
  return value;
}

/** Rendimento proporcional ao tempo, 100% de um CDI anual informado. */
export function calculateCofrinhoYieldCents(balanceCents, days, cdiAnnualRate = 0.10) {
  const balance = Math.max(0, Math.round(Number(balanceCents) || 0));
  const elapsedDays = Math.max(0, Number(days) || 0);
  if (balance === 0 || elapsedDays <= 0 || cdiAnnualRate <= 0) return 0;
  return Math.floor(balance * (Math.pow(1 + cdiAnnualRate, elapsedDays / 365) - 1));
}

/** Tabela PRICE, arredondada para cima por parcela. */
export function calculateInstallmentCents(principalCents, monthlyRate = 0.02, installmentCount = 1) {
  const principal = Math.max(0, Math.round(Number(principalCents) || 0));
  const total = Math.max(1, Math.round(Number(installmentCount) || 1));
  const rate = Number(monthlyRate) || 0;
  if (principal === 0) return 0;
  if (rate <= 0) return Math.ceil(principal / total);
  const factor = Math.pow(1 + rate, total);
  return Math.ceil((principal * rate * factor) / (factor - 1));
}

export function calculateExchangeBrlCents(foreignCents, quoteCents, side = 'estimate') {
  const foreign = Math.max(0, Math.round(Number(foreignCents) || 0));
  const quote = Math.max(0, Math.round(Number(quoteCents) || 0));
  const value = (foreign * quote) / 100;
  if (side === 'buy' || side === 'comprar') return Math.ceil(value);
  if (side === 'sell' || side === 'vender') return Math.floor(value);
  return Math.round(value);
}

export function canClaimCashback(cashback) {
  return Boolean(cashback) && cashback.status === 'disponivel';
}

export function summarizeInvestments(investments = []) {
  const active = (Array.isArray(investments) ? investments : []).filter(item => item?.status === 'ativo');
  const investedCents = active.reduce((total, item) => total + (Number(item.principalCents) || 0), 0);
  const currentCents = active.reduce((total, item) => total + (Number(item.currentCents) || 0), 0);
  return {
    investedCents,
    currentCents,
    profitCents: currentCents - investedCents,
    count: active.length,
  };
}
