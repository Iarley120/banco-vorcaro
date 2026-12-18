import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VorcaroAIAssistant } from '../js/ai-assistant.js';

const remoteOk = () => new Response(JSON.stringify({
  reply: 'Ok',
  intent: 'balance',
  confidence: 0.9,
  suggestions: [],
  actions: [],
}), { status: 200, headers: { 'Content-Type': 'application/json' } });

test('requestRemote envia Authorization quando getAuthToken fornece token', async () => {
  const captured = {};
  const assistant = new VorcaroAIAssistant({
    proxyUrl: 'https://api.test/ai',
    fetchImpl: async (_url, options) => {
      captured.headers = options.headers;
      return remoteOk();
    },
    getAuthToken: async () => 'token-de-teste',
  });

  await assistant.ask('Qual meu saldo?', { isLogged: true });
  assert.equal(captured.headers.Authorization, 'Bearer token-de-teste');
});

test('requestRemote omit o header quando não há token disponível', async () => {
  const captured = {};
  const assistant = new VorcaroAIAssistant({
    proxyUrl: 'https://api.test/ai',
    fetchImpl: async (_url, options) => {
      captured.headers = options.headers;
      return remoteOk();
    },
    getAuthToken: async () => '',
  });

  await assistant.ask('Qual meu saldo?', { isLogged: false });
  assert.equal(captured.headers.Authorization, undefined);
});

test('getAuthToken que lança erro não quebra a chamada da IA', async () => {
  const captured = {};
  const assistant = new VorcaroAIAssistant({
    proxyUrl: 'https://api.test/ai',
    fetchImpl: async (_url, options) => {
      captured.headers = options.headers;
      return remoteOk();
    },
    getAuthToken: async () => {
      throw new Error('sessão indisponível');
    },
  });

  const response = await assistant.ask('Qual meu saldo?', {});
  assert.equal(response.reply, 'Ok');
  assert.equal(captured.headers.Authorization, undefined);
});
