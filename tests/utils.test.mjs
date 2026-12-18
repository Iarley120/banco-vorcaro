import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCents,
  formatForeignCents,
  parseAmountToCents,
  convertForeignToBrlCents,
  isValidEmail,
  isValidPixKey,
  isValidName,
  formatDateTimeBR,
  getInitials,
  escapeHTML,
  onlyDigits,
} from '../js/utils.js';

test('formata valores em reais', () => {
  assert.equal(formatCents(123456), 'R$\u00A01.234,56');
  assert.equal(formatCents(0), 'R$\u00A00,00');
  assert.equal(formatCents(-5), '-R$\u00A00,05');
  assert.equal(formatCents(NaN), 'R$\u00A00,00');
});

test('formata moedas estrangeiras', () => {
  assert.equal(formatForeignCents(123456, 'USD'), 'US$ 1.234,56');
  assert.equal(formatForeignCents(123456, 'EUR'), '€ 1.234,56');
  assert.equal(formatForeignCents(NaN, 'USD'), 'US$ 0,00');
});

test('converte valores digitados para centavos', () => {
  assert.equal(parseAmountToCents('1.234,56'), 123456);
  assert.equal(parseAmountToCents('1234.56'), 123456);
  assert.equal(parseAmountToCents('R$ 10,00'), 1000);
  assert.equal(parseAmountToCents(''), NaN);
  assert.equal(parseAmountToCents('abc'), NaN);
  assert.equal(parseAmountToCents(null), NaN);
  assert.equal(parseAmountToCents(12.5), 1250);
  assert.equal(parseAmountToCents(Infinity), NaN);
  assert.equal(parseAmountToCents('1.234.567,89'), 123456789);
  assert.equal(parseAmountToCents(' 7,90 '), 790);
});

test('converte moeda estrangeira para centavos de BRL', () => {
  assert.equal(convertForeignToBrlCents(100, 545), 545);
  assert.equal(convertForeignToBrlCents(1050, 545), 5723); // estimativa: arredonda em .5
  assert.equal(convertForeignToBrlCents(1050, 545, 'buy'), 5723); // compra: ceil, como no RPC
  assert.equal(convertForeignToBrlCents(1050, 545, 'sell'), 5722); // venda: floor, como no RPC
  assert.equal(convertForeignToBrlCents(0, 545), 0);
});

test('valida e-mails', () => {
  assert.equal(isValidEmail('pessoa@teste.com'), true);
  assert.equal(isValidEmail('pessoa@teste'), false);
  assert.equal(isValidEmail(''), false);
  assert.equal(isValidEmail(null), false);
  assert.equal(isValidEmail('a@b.co'), true);
  assert.equal(isValidEmail('a b@c.com'), false);
});

test('extrai apenas dígitos', () => {
  assert.equal(onlyDigits('(11) 98888-7777'), '11988887777');
  assert.equal(onlyDigits(null), '');
});

test('valida chaves Pix', () => {
  assert.equal(isValidPixKey('12345678909'), true); // CPF (11 dígitos)
  assert.equal(isValidPixKey('pessoa@teste.com'), true);
  assert.equal(isValidPixKey('123e4567-e89b-42d3-a456-426614174000'), true);
  assert.equal(isValidPixKey('chave invalida'), false);
  assert.equal(isValidPixKey(''), false);
  assert.equal(isValidPixKey(null), false);
  assert.equal(isValidPixKey('(69) 99988-1122'), true); // celular
  assert.equal(isValidPixKey('12.345.678/0001-99'), true); // CNPJ (14 dígitos)
  assert.equal(isValidPixKey('119888877'), false); // poucos dígitos
  assert.equal(isValidPixKey('119888877777777777'), false); // dígitos demais
});

test('valida nomes', () => {
  assert.equal(isValidName('Maria Oliveira'), true);
  assert.equal(isValidName('ab'), false);
  assert.equal(isValidName('  Ana  '), true);
  assert.equal(isValidName(''), false);
});

test('formata data e hora em pt-BR', () => {
  const date = new Date('2025-03-15T12:30:00Z');
  const formatted = formatDateTimeBR(date);
  assert.match(formatted, /15\/03\/2025/);
  assert.equal(formatDateTimeBR('data-inválida'), '');
});

test('gera iniciais corretamente', () => {
  assert.equal(getInitials('Maria Oliveira'), 'MO');
  assert.equal(getInitials('Ana'), 'AN');
  assert.equal(getInitials(''), 'BV');
  assert.equal(getInitials(null), 'BV');
});

test('escapa dados do usuário', () => {
  assert.equal(escapeHTML('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(escapeHTML('"><script>'), '&quot;&gt;&lt;script&gt;');
  assert.equal(escapeHTML(null), '');
  assert.equal(escapeHTML("it's"), 'it&#39;s');
});
