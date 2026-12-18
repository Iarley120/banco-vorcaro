export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCents(cents) {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  return (safeCents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatForeignCents(cents, currency) {
  const safeCents = Number.isFinite(cents) ? Math.round(cents) : 0;
  const symbol = currency === 'EUR' ? '€' : 'US$';
  return `${symbol} ${(safeCents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function parseAmountToCents(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.round(value * 100) : NaN;
  }
  if (typeof value !== 'string') return NaN;
  const cleaned = value.trim().replace(/[R$\s]/gi, '');
  if (!cleaned) return NaN;
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return NaN;
  return Math.round(parsed * 100);
}

export function convertForeignToBrlCents(foreignCents, quoteCents, side = 'estimate') {
  const value = (foreignCents * quoteCents) / 100;
  if (side === 'buy' || side === 'comprar') return Math.ceil(value);
  if (side === 'sell' || side === 'vender') return Math.floor(value);
  return Math.round(value);
}

export function isValidEmail(value) {
  const email = String(value ?? '').trim();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function onlyDigits(value) {
  return String(value ?? '').replace(/\D/g, '');
}

export function isValidPixKey(value) {
  const key = String(value ?? '').trim();
  if (!key) return false;
  if (isValidEmail(key)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) return true;
  const digits = onlyDigits(key);
  if (/^\+?\d[\d\s()-]{7,}$/.test(key) && digits.length >= 10 && digits.length <= 13) return true;
  if (digits.length === 11 && !key.includes('@')) return true;
  if (digits.length === 14 && !key.includes('@')) return true;
  return false;
}

export function isValidName(value) {
  return String(value ?? '').trim().length >= 3;
}

export function formatDateTimeBR(date) {
  const target = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(target.getTime())) return '';
  return target.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

export function getInitials(name) {
  const clean = String(name ?? 'BV').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Avalia a força da senha em níveis: 'weak' | 'medium' | 'strong'.
 * Regra Verde (Seguro): 8+ caracteres com maiúscula, número e símbolo.
 */
export function evaluatePasswordStrength(password) {
  const value = String(password ?? '');
  if (!value) return 'weak';
  let score = 0;
  if (value.length >= 6) score += 1;
  if (value.length >= 8) score += 1;
  if (/[A-Z]/.test(value)) score += 1;
  if (/[0-9]/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  if (score >= 4 && value.length >= 8) return 'strong';
  if (score >= 2 && value.length >= 6) return 'medium';
  return 'weak';
}
