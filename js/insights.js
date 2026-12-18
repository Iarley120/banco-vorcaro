// Análises e relatórios puros sobre as movimentações da conta (simulação educacional).
// Nenhum valor é alterado aqui: apenas agregações para a Home, o extrato e a IA.

function toDate(value) {
  if (value instanceof Date) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function txDate(tx) {
  return toDate(tx?.createdAt || tx?.date || tx?.criado_em);
}

export function getMonthKey(value) {
  const date = toDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function summarizeMonth(transactions = [], referenceDate = new Date()) {
  const reference = toDate(referenceDate) || new Date();
  const currentKey = getMonthKey(reference);
  const previousDate = new Date(reference.getFullYear(), reference.getMonth() - 1, 1);
  const previousKey = getMonthKey(previousDate);
  const list = Array.isArray(transactions) ? transactions : [];

  const empty = () => ({ incomeCents: 0, expenseCents: 0 });
  const current = empty();
  const previous = empty();
  const categoryTotals = new Map();

  for (const tx of list) {
    const date = txDate(tx);
    if (!date) continue;
    const key = getMonthKey(date);
    const amount = Math.round(Number(tx.amountCents) || 0);
    if (amount <= 0) continue;
    if (key === currentKey) {
      if (tx.type === 'entrada') current.incomeCents += amount;
      if (tx.type === 'saida') {
        current.expenseCents += amount;
        const category = tx.category || 'Outros';
        categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
      }
    } else if (key === previousKey) {
      if (tx.type === 'entrada') previous.incomeCents += amount;
      if (tx.type === 'saida') previous.expenseCents += amount;
    }
  }

  const byCategory = [...categoryTotals.entries()]
    .map(([category, cents]) => ({
      category,
      cents,
      percent: current.expenseCents > 0 ? Math.round((cents / current.expenseCents) * 100) : 0,
    }))
    .sort((a, b) => b.cents - a.cents);

  let expenseChangePercent = null;
  if (previous.expenseCents > 0) {
    expenseChangePercent = Math.round(((current.expenseCents - previous.expenseCents) / previous.expenseCents) * 100);
  }

  return {
    monthKey: currentKey,
    incomeCents: current.incomeCents,
    expenseCents: current.expenseCents,
    resultCents: current.incomeCents - current.expenseCents,
    byCategory,
    previous,
    expenseChangePercent,
  };
}

function matchesSearch(tx, search) {
  const term = String(search || '').trim().toLowerCase();
  if (!term) return true;
  const amount = (Math.round(Number(tx.amountCents) || 0) / 100).toFixed(2);
  const amountComma = amount.replace('.', ',');
  const haystack = `${tx.title || ''} ${tx.category || ''} ${amount} ${amountComma}`.toLowerCase();
  return haystack.includes(term);
}

export const HISTORY_PERIODS = ['tudo', '7d', '30d', 'mes'];

export function filterTransactions(transactions = [], { type = 'todas', search = '', period = 'tudo', now = new Date() } = {}) {
  const reference = toDate(now) || new Date();
  const list = Array.isArray(transactions) ? transactions : [];
  let startDate = null;
  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30;
    startDate = new Date(reference.getTime() - days * 24 * 60 * 60 * 1000);
  } else if (period === 'mes') {
    startDate = new Date(reference.getFullYear(), reference.getMonth(), 1, 0, 0, 0, 0);
  }

  return list
    .filter(tx => {
      if (type !== 'todas' && tx.type !== type) return false;
      if (!matchesSearch(tx, search)) return false;
      if (startDate) {
        const date = txDate(tx);
        if (!date || date < startDate) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const da = txDate(a)?.getTime() || 0;
      const db = txDate(b)?.getTime() || 0;
      return db - da;
    });
}

const MONTH_NAMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function formatMonthLabel(monthKey) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return 'Sem data';
  return `${MONTH_NAMES[month - 1][0].toUpperCase()}${MONTH_NAMES[month - 1].slice(1)} de ${year}`;
}

export function groupTransactionsByMonth(transactions = []) {
  const groups = new Map();
  for (const tx of Array.isArray(transactions) ? transactions : []) {
    const date = txDate(tx);
    const key = date ? getMonthKey(date) : 'sem-data';
    if (!groups.has(key)) {
      groups.set(key, { key, label: date ? formatMonthLabel(key) : 'Sem data', items: [], incomeCents: 0, expenseCents: 0 });
    }
    const group = groups.get(key);
    group.items.push(tx);
    const amount = Math.round(Number(tx.amountCents) || 0);
    if (tx.type === 'entrada') group.incomeCents += amount;
    if (tx.type === 'saida') group.expenseCents += amount;
  }
  return [...groups.values()].sort((a, b) => String(b.key).localeCompare(String(a.key)));
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function transactionsToCsv(transactions = []) {
  const lines = ['Data;Descrição;Categoria;Tipo;Valor (R$)'];
  for (const tx of Array.isArray(transactions) ? transactions : []) {
    const date = txDate(tx);
    const formattedDate = date
      ? date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '';
    const amount = ((Number(tx.amountCents) || 0) / 100).toFixed(2).replace('.', ',');
    const typeLabel = tx.type === 'entrada' ? 'Entrada' : 'Saída';
    lines.push([formattedDate, tx.title || '', tx.category || 'Outros', typeLabel, amount].map(csvCell).join(';'));
  }
  return lines.join('\r\n');
}

function daysUntil(dateValue, now) {
  const date = toDate(dateValue);
  if (!date) return null;
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((target - start) / (24 * 60 * 60 * 1000));
}

export function buildFinancialAlerts({ installments = [], insurances = [], transactions = [], bankingState = {}, now = new Date() } = {}) {
  const alerts = [];
  const fmt = value => ((Number(value) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const reference = toDate(now) || new Date();

  for (const installment of Array.isArray(installments) ? installments : []) {
    if (installment.status !== 'pendente') continue;
    const days = daysUntil(installment.dueDate, reference);
    if (days === null || days > 7) continue;
    const when = days < 0 ? `atrasada há ${Math.abs(days)} dia(s)` : days === 0 ? 'vence hoje' : `vence em ${days} dia(s)`;
    alerts.push({
      id: `installment-${installment.id}`,
      level: days <= 1 ? 'danger' : 'warning',
      icon: 'calendar',
      title: `Parcela ${installment.number}/${installment.total} ${when}`,
      message: `${fmt(installment.amountCents)} — pague na aba Banco > Cartão ou Empréstimo.`,
    });
  }

  for (const insurance of Array.isArray(insurances) ? insurances : []) {
    if (insurance.status !== 'ativo') continue;
    const days = daysUntil(insurance.nextChargeAt, reference);
    if (days === null || days > 3 || days < 0) continue;
    alerts.push({
      id: `insurance-${insurance.id}`,
      level: 'info',
      icon: 'shield-check',
      title: `Seguro "${insurance.name}" será cobrado ${days === 0 ? 'hoje' : `em ${days} dia(s)`}`,
      message: `Cobrança mensal de ${fmt(insurance.monthlyPriceCents)}.`,
    });
  }

  const summary = summarizeMonth(transactions, reference);
  if (summary.expenseCents > 0 && summary.incomeCents > 0 && summary.expenseCents > summary.incomeCents) {
    alerts.push({
      id: 'month-negative',
      level: 'warning',
      icon: 'trending-up',
      title: 'As saídas do mês superaram as entradas',
      message: `Entradas ${fmt(summary.incomeCents)} • Saídas ${fmt(summary.expenseCents)}. Que tal revisar as categorias com mais gastos?`,
    });
  }

  if (Number(bankingState.cardInvoiceCents) > 0) {
    alerts.push({
      id: 'card-invoice',
      level: 'info',
      icon: 'landmark',
      title: 'Fatura do cartão em aberto',
      message: `Valor atual: ${fmt(bankingState.cardInvoiceCents)}. Pague ou parcele na aba Banco > Cartão.`,
    });
  }

  return alerts;
}
