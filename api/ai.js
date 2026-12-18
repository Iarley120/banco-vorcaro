// ==========================================================================
// VORCARO IA — PROXY SERVERLESS (Vercel Function)
// ==========================================================================
// A chave do provedor fica SOMENTE aqui, no servidor. O app chama este
// endpoint via VITE_AI_PROXY_URL (ex.: "/api/ai" na Vercel). O system prompt
// nunca é enviado ao cliente e o contrato (js/ai-contract.js) sanitiza tanto
// a entrada quanto a saída.
//
// Variáveis de ambiente (backend):
//   AI_API_KEY | OPENAI_API_KEY  — chave do provedor compatível com OpenAI
//   AI_BASE_URL                  — padrão https://api.openai.com/v1
//   AI_MODEL                     — padrão gpt-4o-mini
//   AI_ALLOWED_ORIGINS           — origens separadas por vírgula (CORS opcional)
//   SUPABASE_URL | VITE_SUPABASE_URL
//   SUPABASE_ANON_KEY | VITE_SUPABASE_ANON_KEY
//                                 — quando definidas, exigem JWT válido do Supabase
//   AI_RATE_LIMIT_MAX            — requisições por minuto por IP (padrão 20)
// ==========================================================================

import {
  VORCARO_AI_CONTRACT,
  sanitizeVorcaroAIContext,
  sanitizeVorcaroAIHistory,
  sanitizeVorcaroAIResponse,
} from '../js/ai-contract.js';
import { VORCARO_SYSTEM_PROMPT } from './vorcaro-system-prompt.js';

const MAX_BODY_BYTES = 64 * 1024;
const UPSTREAM_TIMEOUT_MS = 20000;

const API_KEY = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
const API_BASE = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const MODEL = process.env.AI_MODEL || 'gpt-4o-mini';
const ALLOWED_ORIGINS = (process.env.AI_ALLOWED_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const SUPABASE_URL = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '');
const REQUIRE_SUPABASE_AUTH = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const RATE_LIMIT_MAX = Math.max(1, Number(process.env.AI_RATE_LIMIT_MAX) || 20);
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_BUCKETS = new Map();

function applyCors(res, origin) {
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
}

function isOriginAllowed(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  try {
    const host = String(req.headers?.host || '').trim();
    return Boolean(host) && new URL(origin).host === host;
  } catch {
    return false;
  }
}

function getClientIp(req) {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || String(req.headers?.['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
}

function checkRateLimit(req) {
  const now = Date.now();
  const key = getClientIp(req);
  const bucket = RATE_LIMIT_BUCKETS.get(key);
  if (!bucket || now - bucket.start >= RATE_LIMIT_WINDOW_MS) {
    RATE_LIMIT_BUCKETS.set(key, { start: now, count: 1 });
    if (RATE_LIMIT_BUCKETS.size > 5000) {
      for (const [bucketKey, value] of RATE_LIMIT_BUCKETS) {
        if (now - value.start >= RATE_LIMIT_WINDOW_MS) RATE_LIMIT_BUCKETS.delete(bucketKey);
      }
    }
    return { allowed: true, retryAfter: 0 };
  }
  bucket.count += 1;
  if (bucket.count > RATE_LIMIT_MAX) {
    return { allowed: false, retryAfter: Math.ceil((RATE_LIMIT_WINDOW_MS - (now - bucket.start)) / 1000) };
  }
  return { allowed: true, retryAfter: 0 };
}

async function verifySupabaseToken(req) {
  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return false;
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) return false;
    const user = await response.json();
    return Boolean(user?.id);
  } catch {
    return false;
  }
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error('Corpo da requisição muito grande.');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8') || '{}';
  return JSON.parse(raw);
}

function parseModelJson(content) {
  const text = String(content)
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  return JSON.parse(text);
}

async function callModel(messages) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.3,
        max_tokens: 700,
        response_format: { type: 'json_object' },
        messages,
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`provedor respondeu HTTP ${response.status}`);
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) throw new Error('provedor retornou resposta vazia');
    return parseModelJson(content);
  } finally {
    clearTimeout(timeout);
  }
}

export default async function handler(req, res) {
  applyCors(res, req.headers.origin);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método não permitido.' });
  }
  if (!isOriginAllowed(req)) {
    return sendJson(res, 403, { error: 'Origem não autorizada.' });
  }
  if (!API_KEY) {
    return sendJson(res, 503, { error: 'IA online não configurada neste ambiente.' });
  }
  const rate = checkRateLimit(req);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfter));
    return sendJson(res, 429, { error: 'Muitas solicitações. Aguarde alguns instantes e tente novamente.' });
  }
  if (REQUIRE_SUPABASE_AUTH) {
    const authenticated = await verifySupabaseToken(req);
    if (!authenticated) {
      return sendJson(res, 401, { error: 'Faça login para usar a IA online.' });
    }
  }

  try {
    const body = await readJsonBody(req);
    if (body.contract && body.contract !== VORCARO_AI_CONTRACT) {
      return sendJson(res, 400, { error: 'Contrato incompatível.' });
    }

    const question = String(body.question || '').trim().slice(0, 1200);
    if (!question) {
      return sendJson(res, 400, { error: 'Pergunta obrigatória.' });
    }

    const context = sanitizeVorcaroAIContext(body.context || {});
    const history = sanitizeVorcaroAIHistory(body.messages || []);

    const messages = [
      { role: 'system', content: VORCARO_SYSTEM_PROMPT },
      {
        role: 'system',
        content:
          'DADOS ATUAIS DA CONTA (use apenas o que existir; nunca invente valores; se isLogged for false, não exiba dados pessoais):\n' +
          JSON.stringify(context),
      },
      ...history,
      { role: 'user', content: question },
    ];

    const modelOutput = await callModel(messages);
    const safeResponse = sanitizeVorcaroAIResponse(modelOutput);
    return sendJson(res, 200, safeResponse);
  } catch {
    // Nunca ecoamos detalhes do provedor ao cliente.
    return sendJson(res, 502, { error: 'Falha ao consultar a IA online.' });
  }
}
