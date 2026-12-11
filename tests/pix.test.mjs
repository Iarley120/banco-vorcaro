import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPixPayload, parsePixPayload } from '../js/pix.js';
import { evaluatePasswordStrength } from '../js/utils.js';

test('crc16 do payload Pix termina com 6304 + CRC válido', () => {
  const payload = buildPixPayload({
    key: 'cliente@vorcaro.com',
    merchantName: 'MARIA OLIVEIRA',
    merchantCity: 'PORTO VELHO',
    amountCents: 2500,
  });
  assert.match(payload, /^000201/);
  assert.ok(payload.includes('BR.GOV.BCB.PIX'), 'deve conter o GUI do Pix');
  assert.ok(payload.includes('cliente@vorcaro.com'), 'deve conter a chave');
  assert.ok(payload.includes('25.00'), 'deve conter o valor');
  assert.match(payload, /6304[0-9A-F]{4}$/);

  // O CRC calculado pela própria função deve validar no parser.
  const parsed = parsePixPayload(payload);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.key, 'cliente@vorcaro.com');
  assert.equal(parsed.amountCents, 2500);
  assert.equal(parsed.name, 'MARIA OLIVEIRA');
  assert.equal(parsed.city, 'PORTO VELHO');
});

test('payload sem valor não inclui tag 54 e parse mantém amountCents 0', () => {
  const payload = buildPixPayload({
    key: 'chave-aleatoria-vorcaro',
    merchantName: 'BANCO VORCARO',
    merchantCity: 'VORCARO',
  });
  assert.doesNotMatch(payload, /5406/);
  const parsed = parsePixPayload(payload);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.amountCents, 0);
});

test('parse ignora espaços e quebras de linha do Copia e Cola', () => {
  const payload = buildPixPayload({
    key: 'cliente@vorcaro.com',
    merchantName: 'LOJA TESTE',
    merchantCity: 'SAO PAULO',
    amountCents: 1099,
  });
  const broken = payload.match(/.{1,8}/g).join('\n');
  const parsed = parsePixPayload(broken);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.amountCents, 1099);
});

test('parse rejeita código sem chave ou com CRC inválido', () => {
  assert.equal(parsePixPayload('texto qualquer sem formato').valid, false);
  assert.equal(parsePixPayload('').valid, false);

  const payload = buildPixPayload({
    key: 'cliente@vorcaro.com',
    merchantName: 'MARIA',
    merchantCity: 'RIO',
    amountCents: 100,
  });
  const tampered = payload.slice(0, -4) + '0000';
  assert.equal(parsePixPayload(tampered).valid, false);
});

test('nomes com acento e símbolos são sanitizados no BR Code', () => {
  const payload = buildPixPayload({
    key: 'cliente@vorcaro.com',
    merchantName: 'José Café & Cia Ltda.',
    merchantCity: 'São Paulo',
    amountCents: 500,
  });
  const parsed = parsePixPayload(payload);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.name, 'JOSE CAFE CIA LTDA');
  assert.equal(parsed.city, 'SAO PAULO');
});

test('força da senha: fraco, mediano e seguro', () => {
  assert.equal(evaluatePasswordStrength(''), 'weak');
  assert.equal(evaluatePasswordStrength('abc'), 'weak');
  assert.equal(evaluatePasswordStrength('abcdef'), 'weak');
  assert.equal(evaluatePasswordStrength('abcdef1'), 'medium');
  assert.equal(evaluatePasswordStrength('Abc123'), 'medium');
  assert.equal(evaluatePasswordStrength('Abc123!x'), 'strong');
  assert.equal(evaluatePasswordStrength('SenhaForte@2026'), 'strong');
});
