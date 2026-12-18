// Cotações públicas de referência para a simulação de câmbio.
// Nenhuma fonte exige chave de API. O app sempre mantém a edição manual como
// contingência e só substitui valores depois de validar USD e EUR.

export const EXCHANGE_RATE_PROVIDERS = Object.freeze([
  Object.freeze({
    id: 'awesomeapi',
    label: 'AwesomeAPI',
    url: 'https://economia.awesomeapi.com.br/json/last/USD-BRL,EUR-BRL',
  }),
  Object.freeze({
    id: 'open-er-api',
    label: 'ExchangeRate-API (aberta)',
    url: 'https://open.er-api.com/v6/latest/BRL',
  }),
]);

function rateToCents(value) {
  const rate = typeof value === 'string' ? Number(value.replace(',', '.')) : Number(value);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 1000000) return null;
  const cents = Math.round(rate * 100);
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

function makeQuotes(usdRate, eurRate) {
  const quoteUSDCents = rateToCents(usdRate);
  const quoteEURCents = rateToCents(eurRate);
  if (!quoteUSDCents || !quoteEURCents) {
    throw new Error('A fonte não retornou cotações válidas para USD e EUR.');
  }
  return { quoteUSDCents, quoteEURCents };
}

/** AwesomeAPI já informa quantos reais valem 1 USD e 1 EUR. */
export function parseAwesomeExchangeRates(payload) {
  return makeQuotes(payload?.USDBRL?.bid, payload?.EURBRL?.bid);
}

/** A API aberta informa o inverso: quantos USD/EUR valem 1 BRL. */
export function parseOpenExchangeRates(payload) {
  if (payload?.result && payload.result !== 'success') {
    throw new Error('A fonte alternativa de câmbio respondeu com erro.');
  }
  const usdPerBrl = Number(payload?.rates?.USD);
  const eurPerBrl = Number(payload?.rates?.EUR);
  if (!Number.isFinite(usdPerBrl) || usdPerBrl <= 0 || !Number.isFinite(eurPerBrl) || eurPerBrl <= 0) {
    throw new Error('A fonte alternativa não retornou cotações válidas.');
  }
  return makeQuotes(1 / usdPerBrl, 1 / eurPerBrl);
}

function parseProviderPayload(providerId, payload) {
  return providerId === 'awesomeapi'
    ? parseAwesomeExchangeRates(payload)
    : parseOpenExchangeRates(payload);
}

/**
 * Busca as fontes em sequência. Uma resposta HTTP inválida, timeout ou payload
 * incompleto faz tentar a próxima; nenhum valor parcial é retornado.
 */
export async function fetchExchangeQuotes({
  fetchImpl = globalThis.fetch?.bind(globalThis),
  timeoutMs = 8000,
  providers = EXCHANGE_RATE_PROVIDERS,
  now = () => new Date(),
} = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('Consulta de câmbio indisponível neste dispositivo.');

  for (const provider of providers) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), Math.max(1, Number(timeoutMs) || 8000));
    try {
      const response = await fetchImpl(provider.url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response?.ok) throw new Error(`Fonte de câmbio respondeu HTTP ${response?.status || 0}.`);
      const payload = await response.json();
      const quotes = parseProviderPayload(provider.id, payload);
      const fetchedAt = now();
      return {
        ...quotes,
        source: provider.label,
        fetchedAt: fetchedAt instanceof Date ? fetchedAt.toISOString() : new Date(fetchedAt).toISOString(),
      };
    } catch {
      // A próxima fonte é tentada sem expor detalhes técnicos ao cliente.
    } finally {
      clearTimeout(timeout);
    }
  }

  throw new Error('Não foi possível obter as cotações agora. Você pode editá-las manualmente.');
}
