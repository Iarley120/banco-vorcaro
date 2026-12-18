import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  EXCHANGE_RATE_PROVIDERS,
  parseAwesomeExchangeRates,
  parseOpenExchangeRates,
  fetchExchangeQuotes,
} from '../js/exchange.js';

test('interpreta cotações diretas da AwesomeAPI em centavos de BRL', () => {
  assert.deepEqual(parseAwesomeExchangeRates({
    USDBRL: { bid: '5.7753' },
    EURBRL: { bid: '6.1547' },
  }), { quoteUSDCents: 578, quoteEURCents: 615 });
});

test('inverte corretamente as taxas da API aberta baseada em BRL', () => {
  assert.deepEqual(parseOpenExchangeRates({
    result: 'success',
    rates: { USD: 0.2, EUR: 0.25 },
  }), { quoteUSDCents: 500, quoteEURCents: 400 });
});

test('rejeita respostas incompletas, inválidas ou com erro', () => {
  for (const payload of [
    null,
    {},
    { USDBRL: { bid: '0' }, EURBRL: { bid: '6.10' } },
    { USDBRL: { bid: '5.70' } },
    { USDBRL: { bid: 'abc' }, EURBRL: { bid: '6.10' } },
  ]) {
    assert.throws(() => parseAwesomeExchangeRates(payload));
  }
  assert.throws(() => parseOpenExchangeRates({ result: 'error', rates: { USD: 0.2, EUR: 0.2 } }));
  assert.throws(() => parseOpenExchangeRates({ result: 'success', rates: { USD: 0, EUR: 0.2 } }));
});

test('usa a segunda fonte quando a primeira falha e informa origem/data', async () => {
  const calls = [];
  const quotes = await fetchExchangeQuotes({
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      if (url.includes('awesomeapi')) return { ok: false, status: 503 };
      return {
        ok: true,
        json: async () => ({ result: 'success', rates: { USD: 0.2, EUR: 0.25 } }),
      };
    },
    now: () => new Date('2026-12-16T12:00:00.000Z'),
  });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options.cache, 'no-store');
  assert.deepEqual(quotes, {
    quoteUSDCents: 500,
    quoteEURCents: 400,
    source: 'ExchangeRate-API (aberta)',
    fetchedAt: '2026-12-16T12:00:00.000Z',
  });
});

test('não retorna cotação parcial quando todas as fontes falham', async () => {
  await assert.rejects(
    fetchExchangeQuotes({ fetchImpl: async () => { throw new Error('offline'); } }),
    /editá-las manualmente/i,
  );
  await assert.rejects(fetchExchangeQuotes({ fetchImpl: null }), /indisponível/i);
});

test('as fontes configuradas são públicas e não contém credenciais', () => {
  assert.equal(EXCHANGE_RATE_PROVIDERS.length, 2);
  for (const provider of EXCHANGE_RATE_PROVIDERS) {
    assert.match(provider.url, /^https:\/\//);
    assert.doesNotMatch(provider.url, /key|token|secret/i);
  }
});
