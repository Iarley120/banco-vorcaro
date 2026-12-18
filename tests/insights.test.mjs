import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeMonth,
  filterTransactions,
  groupTransactionsByMonth,
  transactionsToCsv,
  buildFinancialAlerts,
  getMonthKey,
  formatMonthLabel,
} from '../js/insights.js';

const now = new Date(2026, 11, 18, 12, 0, 0); // 18/12/2026

const transactions = [
  { id: '1', title: 'Salário', amountCents: 300000, type: 'entrada', category: 'Salário', createdAt: '2026-12-01T12:00:00.000Z' },
  { id: '2', title: 'Mercado', amountCents: 80000, type: 'saida', category: 'Alimentação', createdAt: '2026-12-10T12:00:00.000Z' },
  { id: '3', title: 'Ônibus', amountCents: 20000, type: 'saida', category: 'Transporte', createdAt: '2026-12-12T12:00:00.000Z' },
  { id: '4', title: 'Mercado', amountCents: 50000, type: 'saida', category: 'Alimentação', createdAt: '2026-12-15T12:00:00.000Z' },
  { id: '5', title: 'Freela', amountCents: 100000, type: 'entrada', category: 'Outros', createdAt: '2026-11-20T12:00:00.000Z' },
  { id: '6', title: 'Aluguel', amountCents: 100000, type: 'saida', category: 'Outros', createdAt: '2026-11-05T12:00:00.000Z' },
  { id: '7', title: 'Antigo', amountCents: 9999, type: 'saida', category: 'Outros', createdAt: '2026-06-01T12:00:00.000Z' },
];

test('summarizeMonth calcula receitas, despesas, categorias e comparativo', () => {
  const summary = summarizeMonth(transactions, now);
  assert.equal(summary.monthKey, '2026-12');
  assert.equal(summary.incomeCents, 300000);
  assert.equal(summary.expenseCents, 150000);
  assert.equal(summary.resultCents, 150000);
  assert.equal(summary.previous.incomeCents, 100000);
  assert.equal(summary.previous.expenseCents, 100000);
  assert.equal(summary.expenseChangePercent, 50);
  assert.equal(summary.byCategory[0].category, 'Alimentação');
  assert.equal(summary.byCategory[0].cents, 130000);
  assert.equal(summary.byCategory[0].percent, 87);
  assert.equal(summary.byCategory[1].category, 'Transporte');
});

test('summarizeMonth lida com lista vazia e mês anterior zerado', () => {
  const empty = summarizeMonth([], now);
  assert.equal(empty.incomeCents, 0);
  assert.equal(empty.expenseCents, 0);
  assert.deepEqual(empty.byCategory, []);
  assert.equal(empty.expenseChangePercent, null);
});

test('filterTransactions filtra por tipo, busca (título, categoria e valor) e período', () => {
  assert.equal(filterTransactions(transactions, { type: 'entrada', now }).length, 2);
  assert.equal(filterTransactions(transactions, { search: 'mercado', now }).length, 2);
  assert.equal(filterTransactions(transactions, { search: '800,00', now }).length, 1);
  assert.equal(filterTransactions(transactions, { search: 'transporte', now }).length, 1);
  assert.equal(filterTransactions(transactions, { period: 'mes', now }).length, 4);
  assert.equal(filterTransactions(transactions, { period: '30d', now }).length, 5);
  assert.equal(filterTransactions(transactions, { period: '7d', now }).length, 2);
  // Ordenação: mais recente primeiro
  const sorted = filterTransactions(transactions, { period: 'mes', now });
  assert.equal(sorted[0].id, '4');
});

test('groupTransactionsByMonth agrupa e ordena do mês mais recente para o mais antigo', () => {
  const groups = groupTransactionsByMonth(transactions);
  assert.equal(groups[0].key, '2026-12');
  assert.equal(groups[0].items.length, 4);
  assert.equal(groups[0].expenseCents, 150000);
  assert.equal(groups[1].key, '2026-11');
  assert.equal(groups[0].label, 'Dezembro de 2026');
  assert.equal(formatMonthLabel('2026-01'), 'Janeiro de 2026');
  assert.equal(getMonthKey('2026-12-18T12:00:00.000Z'), '2026-12');
});

test('transactionsToCsv gera CSV com cabeçalho, separador ; e escape', () => {
  const csv = transactionsToCsv([
    { title: 'Livro; "JavaScript"', amountCents: 12345, type: 'saida', category: 'Estudos', createdAt: '2026-12-10T12:00:00.000Z' },
  ]);
  const lines = csv.split('\r\n');
  assert.equal(lines[0], 'Data;Descrição;Categoria;Tipo;Valor (R$)');
  assert.match(lines[1], /"Livro; ""JavaScript"""/);
  assert.match(lines[1], /Estudos;Saída;123,45$/);
});

test('buildFinancialAlerts cria avisos de parcelas, seguro, mês negativo e fatura', () => {
  const alerts = buildFinancialAlerts({
    now,
    installments: [
      { id: 'p1', status: 'pendente', number: 1, total: 3, amountCents: 10000, dueDate: '2026-12-20T12:00:00.000Z' },
      { id: 'p2', status: 'pendente', number: 2, total: 3, amountCents: 10000, dueDate: '2027-01-20T12:00:00.000Z' },
      { id: 'p3', status: 'paga', number: 3, total: 3, amountCents: 10000, dueDate: '2026-12-19T12:00:00.000Z' },
    ],
    insurances: [
      { id: 's1', status: 'ativo', name: 'Pix & Celular', monthlyPriceCents: 1490, nextChargeAt: '2026-12-19T12:00:00.000Z' },
      { id: 's2', status: 'cancelado', name: 'Antigo', monthlyPriceCents: 1490, nextChargeAt: '2026-12-19T12:00:00.000Z' },
    ],
    transactions: [
      { title: 'Salário', amountCents: 100000, type: 'entrada', category: 'Salário', createdAt: '2026-12-01T12:00:00.000Z' },
      { title: 'Compras', amountCents: 150000, type: 'saida', category: 'Outros', createdAt: '2026-12-02T12:00:00.000Z' },
    ],
    bankingState: { cardInvoiceCents: 5000 },
  });
  const ids = alerts.map(alert => alert.id);
  assert.ok(ids.includes('installment-p1'));
  assert.ok(!ids.includes('installment-p2'));
  assert.ok(!ids.includes('installment-p3'));
  assert.ok(ids.includes('insurance-s1'));
  assert.ok(!ids.includes('insurance-s2'));
  assert.ok(ids.includes('month-negative'));
  assert.ok(ids.includes('card-invoice'));
  assert.equal(alerts.find(alert => alert.id === 'installment-p1').level, 'warning');
});
