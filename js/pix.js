// ==========================================
// PIX BR CODE (EMV QRCPS-MPM) — puro e testável
// Gera e interpreta payloads "Pix Copia e Cola".
// ==========================================

function emvFormat(id, value) {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

function crc16CCITT(payload) {
  let crc = 0xFFFF;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function sanitizeEmvText(value, maxLength = 25) {
  // Remove acentos e caracteres fora do padrão do BR Code; preserva espaços simples.
  const normalized = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .replace(/\s+/g, ' ');
  return normalized.slice(0, maxLength);
}

function sanitizePixKey(value) {
  // Chaves Pix preservam @ . _ + - (e-mail, EVP, CPF/CNPJ etc.).
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9@._+-]/g, '')
    .trim()
    .slice(0, 77);
}

/**
 * Monta o payload Pix Copia e Cola (BR Code).
 * @param {object} options
 * @param {string} options.key        Chave Pix do recebedor (e-mail, CPF, aleatória...).
 * @param {string} options.merchantName  Nome do recebedor (máx. 25).
 * @param {string} options.merchantCity  Cidade do recebedor (máx. 15).
 * @param {number} [options.amountCents] Valor em centavos (opcional; 0 = QR livre).
 * @param {string} [options.txid]     Identificador (máx. 25; "***" = livre).
 * @returns {string} Payload completo com CRC16 válido.
 */
export function buildPixPayload({ key, merchantName, merchantCity, amountCents = 0, txid = '***' }) {
  const safeKey = sanitizePixKey(key);
  const safeName = (sanitizeEmvText(merchantName, 25) || 'BANCO VORCARO').toUpperCase();
  const safeCity = (sanitizeEmvText(merchantCity, 15) || 'SAO PAULO').toUpperCase();
  const safeTxid = sanitizeEmvText(txid, 25) || '***';

  if (!safeKey) return '';

  const amount = Math.max(0, Math.round(Number(amountCents) || 0)) / 100;

  let payload = '';
  payload += emvFormat('00', '01'); // Payload Format Indicator
  payload += emvFormat('26', emvFormat('00', 'BR.GOV.BCB.PIX') + emvFormat('01', safeKey)); // Merchant Account Info
  payload += emvFormat('52', '0000'); // Merchant Category Code
  payload += emvFormat('53', '986'); // Moeda BRL
  if (amount > 0) payload += emvFormat('54', amount.toFixed(2));
  payload += emvFormat('58', 'BR'); // País
  payload += emvFormat('59', safeName);
  payload += emvFormat('60', safeCity);
  payload += emvFormat('62', emvFormat('05', safeTxid)); // Additional Data / TXID
  payload += '6304'; // CRC placeholder (comprimento fixo 4)
  return payload + crc16CCITT(payload);
}

/**
 * Interpreta um payload Pix Copia e Cola.
 * @param {string} raw Código EMV (com ou sem espaços/quebras).
 * @returns {{valid:boolean, key:string, amountCents:number, name:string, city:string, txid:string}}
 */
export function parsePixPayload(raw) {
  const result = parsePixCode(String(raw ?? '').replace(/[\r\n]+/g, '').trim());
  if (result.valid) return result;
  // Tentativa alternativa: códigos colados com espaços/quebras inseridos em todo lugar.
  return parsePixCode(String(raw ?? '').replace(/\s+/g, '').trim());
}

function parsePixCode(code) {
  const result = { valid: false, key: '', amountCents: 0, name: '', city: '', txid: '' };
  if (code.length < 20) return result;

  let cursor = 0;
  let crcValid = null;
  while (cursor + 4 <= code.length) {
    const id = code.slice(cursor, cursor + 2);
    const len = parseInt(code.slice(cursor + 2, cursor + 4), 10);
    if (!Number.isFinite(len) || cursor + 4 + len > code.length) break;
    const value = code.slice(cursor + 4, cursor + 4 + len);

    if (id === '26' || id === '62') {
      let innerCursor = 0;
      while (innerCursor + 4 <= value.length) {
        const innerId = value.slice(innerCursor, innerCursor + 2);
        const innerLen = parseInt(value.slice(innerCursor + 2, innerCursor + 4), 10);
        if (!Number.isFinite(innerLen) || innerCursor + 4 + innerLen > value.length) break;
        const innerValue = value.slice(innerCursor + 4, innerCursor + 4 + innerLen);
        if (id === '26' && innerId === '01') result.key = innerValue;
        if (id === '62' && innerId === '05') result.txid = innerValue;
        innerCursor += 4 + innerLen;
      }
    } else if (id === '54') {
      const amount = Number(value);
      if (Number.isFinite(amount)) result.amountCents = Math.round(amount * 100);
    } else if (id === '59') {
      result.name = value;
    } else if (id === '60') {
      result.city = value;
    } else if (id === '63' && len === 4) {
      // CRC: recalcular sobre tudo até "6304" inclusive.
      const payloadNoCrc = code.slice(0, cursor + 4);
      crcValid = crc16CCITT(payloadNoCrc) === value.toUpperCase();
      break;
    }
    cursor += 4 + len;
  }

  // Válido somente com chave presente E CRC verificado (padrão BR Code exige CRC).
  result.valid = Boolean(result.key) && crcValid === true;
  return result;
}
