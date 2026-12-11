import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import { createIcons } from 'lucide';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  ArrowUpRight,
  BatteryFull,
  Bot,
  Briefcase,
  Bus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Image,
  KeyRound,
  Landmark,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Moon,
  Package,
  Plus,
  PlusCircle,
  QrCode,
  RefreshCw,
  Repeat,
  Scan,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  User,
  UserCog,
  UserPlus,
  Users,
  Utensils,
  Wifi,
  X,
  XCircle,
} from 'lucide';
import jsQR from 'jsqr';
import QRCode from 'qrcode';

import {
  escapeHTML,
  formatCents,
  formatForeignCents,
  parseAmountToCents,
  convertForeignToBrlCents,
  isValidEmail,
  isValidPixKey,
  isValidName,
  formatDateTimeBR,
  getInitials,
  evaluatePasswordStrength,
} from './utils.js';
import { buildPixPayload, parsePixPayload } from './pix.js';
import { answerVorcaroQuestion } from './ai-knowledge.js';

const iconMap = {
  AlertCircle,
  AlertTriangle,
  ArrowDownCircle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  ArrowUpRight,
  BatteryFull,
  Bot,
  Briefcase,
  Bus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Image,
  KeyRound,
  Landmark,
  Laptop,
  Lock,
  LogOut,
  Mail,
  Moon,
  Package,
  Plus,
  PlusCircle,
  QrCode,
  RefreshCw,
  Repeat,
  Scan,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Tag,
  Target,
  Trash2,
  TrendingUp,
  User,
  UserCog,
  UserPlus,
  Users,
  Utensils,
  Wifi,
  X,
  XCircle,
};

const STORAGE_KEY = 'banco_vorcaro_accounts_v3';
const LEGACY_STORAGE_KEY = 'banco_vorcaro_accounts_v2';
const AI_PROXY_URL = String(import.meta.env?.VITE_AI_PROXY_URL || '').trim();

const THEMES = {
  nubank: { bg: 'bg-[#820AD1]', badge: 'Vorcaro • Estilo Nu', tag: 'Vorcaro • Nu' },
  inter: { bg: 'bg-[#C24100]', badge: 'Vorcaro • Estilo Inter', tag: 'Vorcaro • Inter' },
  itau: { bg: 'bg-[#003399]', badge: 'Vorcaro • Estilo Itaú', tag: 'Vorcaro • Itaú' },
};

const categories = [
  { name: 'Salário', icon: 'briefcase' },
  { name: 'Transferência', icon: 'send' },
  { name: 'Alimentação', icon: 'utensils' },
  { name: 'Transporte', icon: 'bus' },
  { name: 'Estudos', icon: 'graduation-cap' },
  { name: 'Outros', icon: 'tag' },
];

let currentTheme = 'nubank';
let currentDisplayMode = 'light';
let currentScreen = 'login';
let currentAuthTab = 'login';
let isBalanceHidden = false;
let historyFilter = 'todas';
let selectedType = 'entrada';
let selectedCategory = 'Salário';
let isSavedAccountsOpen = true;
let isAITyping = false;
let accounts = {};
let userProfile = { name: '', email: '', photoUrl: '', pixDailyLimitCents: 500000 };
let transactions = [];
let goals = [];
let bankingState = getDefaultBankingState();
let deferredInstallPrompt = null;

// Estado do Scanner QR Code
let qrSessionToken = 0;
let qrScanInterval = null;
let qrCameraStream = null;
let qrFacingMode = 'environment';

const PIX_RANDOM_KEY = '7790b4c1-vorcaro-99a2-pix';
const DEFAULT_PIX_DAILY_LIMIT_CENTS = 500000;

function getDefaultBankingState() {
  return {
    cofrinhoBalanceCents: 0,
    cofrinhoEarnedCents: 0,
    walletUSDCents: 0,
    walletEURCents: 0,
    quoteUSDCents: 545,
    quoteEURCents: 590,
    cardInvoiceCents: 0,
  };
}

function getDefaultGoals() {
  return [
    { id: 1, title: 'Reserva de Emergência', currentCents: 0, targetCents: 100000, icon: 'shield-check' },
    { id: 2, title: 'Notebook Novo', currentCents: 0, targetCents: 300000, icon: 'laptop' },
  ];
}

function toCents(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

function normalizeTransaction(tx) {
  const amountCents = Number.isFinite(tx?.amountCents)
    ? Math.round(tx.amountCents)
    : Math.round(Number(tx?.amount ?? 0) * 100);
  return {
    ...tx,
    amountCents: Number.isFinite(amountCents) ? amountCents : 0,
    amount: undefined,
  };
}

function normalizeGoal(goal) {
  const currentCents = Number.isFinite(goal?.currentCents)
    ? Math.round(goal.currentCents)
    : Math.round(Number(goal?.current ?? 0) * 100);
  const targetCents = Number.isFinite(goal?.targetCents)
    ? Math.round(goal.targetCents)
    : Math.round(Number(goal?.target ?? 0) * 100);
  return {
    ...goal,
    currentCents,
    targetCents,
    current: undefined,
    target: undefined,
  };
}

function normalizeBankingState(state) {
  const base = getDefaultBankingState();
  if (!state || typeof state !== 'object') return base;
  const pick = (key, legacyKey) => {
    if (Number.isFinite(state[key])) return Math.round(state[key]);
    const legacy = Number(state[legacyKey]);
    return Number.isFinite(legacy) ? Math.round(legacy * 100) : base[key];
  };
  return {
    cofrinhoBalanceCents: pick('cofrinhoBalanceCents', 'cofrinhoBalance'),
    cofrinhoEarnedCents: pick('cofrinhoEarnedCents', 'cofrinhoEarned'),
    walletUSDCents: pick('walletUSDCents', 'walletUSD'),
    walletEURCents: pick('walletEURCents', 'walletEUR'),
    quoteUSDCents: pick('quoteUSDCents', 'quoteUSD'),
    quoteEURCents: pick('quoteEURCents', 'quoteEUR'),
    cardInvoiceCents: pick('cardInvoiceCents', 'cardInvoice'),
  };
}

function normalizeAccount(account) {
  const safeAccount = account && typeof account === 'object' ? account : {};
  const photoUrl = typeof safeAccount.photoUrl === 'string' ? safeAccount.photoUrl : '';
  const pixDailyLimitCents = Number.isFinite(Number(safeAccount.pixDailyLimitCents))
    ? Math.round(Number(safeAccount.pixDailyLimitCents))
    : Number.isFinite(Number(safeAccount.pixDailyLimit))
      ? Math.round(Number(safeAccount.pixDailyLimit) * 100)
      : DEFAULT_PIX_DAILY_LIMIT_CENTS;
  return {
    ...safeAccount,
    photoUrl,
    pixDailyLimitCents: Math.min(500000, Math.max(50000, pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS)),
    displayMode: safeAccount.displayMode === 'dark' ? 'dark' : 'light',
    transactions: Array.isArray(safeAccount.transactions) ? safeAccount.transactions.map(normalizeTransaction) : [],
    goals: Array.isArray(safeAccount.goals) && safeAccount.goals.length > 0 ? safeAccount.goals.map(normalizeGoal) : getDefaultGoals(),
    bankingState: normalizeBankingState(safeAccount.bankingState),
  };
}

function loadAccountsMap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).map(([email, account]) => [String(email).toLowerCase(), normalizeAccount(account)])
    );
  } catch {
    return {};
  }
}

function saveAccountsMap(accountsMap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accountsMap));
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return true;
  } catch {
    showToast('Não foi possível salvar no armazenamento local.', true);
    return false;
  }
}

function getCurrentAccount() {
  const emailKey = userProfile.email.toLowerCase().trim();
  return accounts[emailKey] || null;
}

function persistCurrentUserData() {
  const account = getCurrentAccount();
  if (!account) return false;
  account.name = userProfile.name;
  account.photoUrl = userProfile.photoUrl || '';
  account.pixDailyLimitCents = userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS;
  account.displayMode = currentDisplayMode;
  account.theme = currentTheme;
  account.transactions = transactions;
  account.goals = goals;
  account.bankingState = bankingState;
  return saveAccountsMap(accounts);
}

async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function createSalt() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function migrateLegacyPasswords() {
  let changed = false;
  for (const account of Object.values(accounts)) {
    if (!account.passwordHash && typeof account.password === 'string' && account.password) {
      try {
        const salt = createSalt();
        account.passwordHash = await hashPassword(account.password, salt);
        account.passwordSalt = salt;
        delete account.password;
        changed = true;
      } catch {
        showToast('Não foi possível proteger uma senha salva neste ambiente.', true);
      }
    }
  }
  if (changed) saveAccountsMap(accounts);
}

async function verifyPassword(account, password) {
  if (!account) return false;
  if (account.passwordHash) {
    try {
      const hash = await hashPassword(password, account.passwordSalt || '');
      return hash === account.passwordHash;
    } catch {
      showToast('Não foi possível validar a senha neste ambiente.', true);
      return false;
    }
  }
  if (typeof account.password === 'string') return account.password === password;
  return false;
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast-message');
  const toastText = document.getElementById('toast-text');
  const iconWrapper = document.getElementById('toast-icon-wrapper');
  const icon = document.getElementById('toast-icon');
  if (!toast || !toastText || !iconWrapper || !icon) return;

  toastText.textContent = message;
  iconWrapper.className = isError
    ? 'w-7 h-7 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0'
    : 'w-7 h-7 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0';
  icon.setAttribute('data-lucide', isError ? 'alert-circle' : 'check');
  toast.classList.remove('hidden');
  renderIcons();
  clearTimeout(showToast._timeout);
  showToast._timeout = setTimeout(() => toast.classList.add('hidden'), 3200);
}

function renderIcons() {
  createIcons({ icons: iconMap });
}

function formatAmountForInput(cents) {
  return (cents / 100).toFixed(2).replace('.', ',');
}

function getCategoryIcon(categoryName) {
  const found = categories.find(category => category.name === categoryName);
  return found ? found.icon : 'tag';
}

function getCurrentBalanceCents() {
  return transactions.reduce((total, tx) => (
    tx.type === 'entrada' ? total + toCents(tx.amountCents) : total - toCents(tx.amountCents)
  ), 0);
}

function createTransactionId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function addTransaction({ title, amountCents, type, category = 'Outros' }) {
  const now = new Date();
  transactions.unshift({
    id: createTransactionId(),
    title,
    amountCents,
    type,
    category,
    createdAt: now.toISOString(),
    date: formatDateTimeBR(now),
  });
}

function switchAuthTab(tab, prefillEmail = '') {
  currentAuthTab = tab;
  clearAuthFeedback();

  const tabLogin = document.getElementById('tab-auth-login');
  const tabRegister = document.getElementById('tab-auth-register');
  const formLogin = document.getElementById('login-form');
  const formRegister = document.getElementById('register-form');
  const heading = document.getElementById('auth-heading');
  const subheading = document.getElementById('auth-subheading');
  const activeClasses = 'py-2 rounded-xl text-xs font-bold transition bg-primary text-white shadow-xs';
  const inactiveClasses = 'py-2 rounded-xl text-xs font-bold transition text-slate-600 hover:bg-slate-100';

  if (tab === 'login') {
    tabLogin.className = activeClasses;
    tabRegister.className = inactiveClasses;
    formLogin.classList.remove('hidden');
    formRegister.classList.add('hidden');
    heading.textContent = 'Bem-vindo ao Banco Vorcaro';
    subheading.textContent = 'Acesse sua conta digital ou abra uma conta gratuita.';
    if (prefillEmail) {
      document.getElementById('login-email').value = prefillEmail;
      document.getElementById('login-password').value = '';
      document.getElementById('login-password').focus();
    }
  } else {
    tabRegister.className = activeClasses;
    tabLogin.className = inactiveClasses;
    formRegister.classList.remove('hidden');
    formLogin.classList.add('hidden');
    heading.textContent = 'Abra sua conta no Banco Vorcaro';
    subheading.textContent = 'Preencha seus dados abaixo. Saldo inicial: R$ 0,00.';
    if (prefillEmail) document.getElementById('register-email').value = prefillEmail;
    checkEmailAvailability();
    evaluatePasswordSecurity();
  }
  renderIcons();
}

function showAuthFeedback(message, type = 'error', actionLabel = '', actionCallback = null) {
  const box = document.getElementById('auth-feedback-box');
  const msgEl = document.getElementById('auth-feedback-msg');
  const iconEl = document.getElementById('auth-feedback-icon');
  const actionBtn = document.getElementById('auth-feedback-action');

  msgEl.textContent = message;
  box.classList.remove('hidden');
  if (type === 'warning') {
    box.className = 'mt-4 p-3 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 text-xs space-y-2';
    iconEl.setAttribute('data-lucide', 'alert-triangle');
    actionBtn.className = 'w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs transition';
  } else {
    box.className = 'mt-4 p-3 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs space-y-2';
    iconEl.setAttribute('data-lucide', 'alert-circle');
    actionBtn.className = 'w-full py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition';
  }

  if (actionLabel && typeof actionCallback === 'function') {
    actionBtn.textContent = actionLabel;
    actionBtn.onclick = actionCallback;
    actionBtn.classList.remove('hidden');
  } else {
    actionBtn.classList.add('hidden');
    actionBtn.onclick = null;
  }
  renderIcons();
}

function clearAuthFeedback() {
  const box = document.getElementById('auth-feedback-box');
  if (box) box.classList.add('hidden');
}

function renderEmailStatus({ available, message, actionLabel, onAction }) {
  const statusEl = document.getElementById('email-availability-status');
  const emailInput = document.getElementById('register-email');
  statusEl.classList.remove('hidden');
  statusEl.textContent = '';
  emailInput.classList.toggle('border-rose-400', !available);
  emailInput.classList.toggle('border-emerald-400', available);

  const item = document.createElement('div');
  item.className = available
    ? 'text-emerald-600 flex items-center gap-1'
    : 'text-rose-600 flex items-center gap-1';
  const icon = document.createElement('i');
  icon.setAttribute('data-lucide', available ? 'check-circle-2' : 'x-circle');
  icon.className = 'w-3.5 h-3.5';
  const text = document.createElement('span');
  text.textContent = message;
  item.append(icon, text);
  statusEl.appendChild(item);

  if (actionLabel && typeof onAction === 'function') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-primary underline font-bold hover:opacity-80';
    button.textContent = actionLabel;
    button.addEventListener('click', onAction);
    statusEl.appendChild(button);
  }
  renderIcons();
}

function checkEmailAvailability() {
  const emailInput = document.getElementById('register-email');
  const statusEl = document.getElementById('email-availability-status');
  const email = emailInput.value.toLowerCase().trim();

  if (!isValidEmail(email)) {
    statusEl.classList.add('hidden');
    emailInput.classList.remove('border-rose-400', 'border-emerald-400');
    return false;
  }

  const exists = Boolean(accounts[email]);
  renderEmailStatus({
    available: !exists,
    message: exists ? 'E-mail já cadastrado no Vorcaro!' : 'E-mail disponível para abertura de conta',
    actionLabel: exists ? 'Ir para Entrar' : '',
    onAction: exists ? () => switchAuthTab('login', email) : null,
  });
  return exists;
}

function checkPasswordMatch() {
  const passInput = document.getElementById('register-password');
  const confirmInput = document.getElementById('register-confirm-password');
  const statusEl = document.getElementById('password-match-status');
  if (!passInput || !confirmInput || !statusEl) return true;

  const pass = passInput.value;
  const confirmPass = confirmInput.value;

  if (!confirmPass) {
    statusEl.classList.add('hidden');
    confirmInput.classList.remove('border-rose-400', 'border-emerald-400');
    return false;
  }

  statusEl.classList.remove('hidden');
  if (pass === confirmPass) {
    confirmInput.classList.remove('border-rose-400');
    confirmInput.classList.add('border-emerald-400');
    statusEl.className = 'mt-1 text-[11px] font-semibold px-1 text-emerald-600 flex items-center gap-1';
    statusEl.innerHTML = '<i data-lucide="check-circle-2" class="w-3.5 h-3.5"></i> Senhas conferem!';
    renderIcons();
    return true;
  }
  confirmInput.classList.remove('border-emerald-400');
  confirmInput.classList.add('border-rose-400');
  statusEl.className = 'mt-1 text-[11px] font-semibold px-1 text-rose-600 flex items-center gap-1';
  statusEl.innerHTML = '<i data-lucide="x-circle" class="w-3.5 h-3.5"></i> As senhas não coincidem.';
  renderIcons();
  return false;
}

function evaluatePasswordSecurity() {
  const passInput = document.getElementById('register-password');
  const box = document.getElementById('password-strength-box');
  const label = document.getElementById('password-strength-label');
  const seg1 = document.getElementById('strength-seg-1');
  const seg2 = document.getElementById('strength-seg-2');
  const seg3 = document.getElementById('strength-seg-3');
  const hint = document.getElementById('password-strength-hint');
  const submitBtn = document.getElementById('btn-submit-register');
  if (!passInput || !box) return 'weak';

  const val = passInput.value;
  if (!val) {
    box.classList.add('hidden');
    if (submitBtn) submitBtn.classList.add('opacity-60');
    checkPasswordMatch();
    return 'weak';
  }
  box.classList.remove('hidden');

  const strength = evaluatePasswordStrength(val);
  if (strength === 'strong') {
    if (label) { label.textContent = 'Seguro'; label.className = 'text-emerald-600'; }
    if (seg1) seg1.className = 'rounded-full bg-emerald-500 transition-all duration-300';
    if (seg2) seg2.className = 'rounded-full bg-emerald-500 transition-all duration-300';
    if (seg3) seg3.className = 'rounded-full bg-emerald-500 transition-all duration-300';
    if (hint) hint.textContent = 'Senha aprovada! Nível Verde (Seguro) liberado para criar conta.';
    if (submitBtn) submitBtn.classList.remove('opacity-60');
  } else if (strength === 'medium') {
    if (label) { label.textContent = 'Mediano'; label.className = 'text-amber-500'; }
    if (seg1) seg1.className = 'rounded-full bg-amber-400 transition-all duration-300';
    if (seg2) seg2.className = 'rounded-full bg-amber-400 transition-all duration-300';
    if (seg3) seg3.className = 'rounded-full bg-slate-200 transition-all duration-300';
    if (hint) hint.textContent = 'Bloqueado (Amarelo): adicione 8+ caracteres, maiúscula, número e símbolo para ficar Verde.';
    if (submitBtn) submitBtn.classList.add('opacity-60');
  } else {
    if (label) { label.textContent = 'Fraco'; label.className = 'text-rose-600'; }
    if (seg1) seg1.className = 'rounded-full bg-rose-500 transition-all duration-300';
    if (seg2) seg2.className = 'rounded-full bg-slate-200 transition-all duration-300';
    if (seg3) seg3.className = 'rounded-full bg-slate-200 transition-all duration-300';
    if (hint) hint.textContent = 'Bloqueado (Vermelho): senha fraca! Só é permitido concluir quando estiver Verde (Seguro).';
    if (submitBtn) submitBtn.classList.add('opacity-60');
  }
  checkPasswordMatch();
  return strength;
}

async function handleRegister(event) {
  event.preventDefault();
  clearAuthFeedback();

  const name = document.getElementById('register-name').value.trim();
  const emailRaw = document.getElementById('register-email').value.trim();
  const emailKey = emailRaw.toLowerCase();
  const password = document.getElementById('register-password').value;
  const confirmPasswordEl = document.getElementById('register-confirm-password');
  const confirmPassword = confirmPasswordEl ? confirmPasswordEl.value : password;

  if (!isValidName(name)) {
    showAuthFeedback('Digite seu nome completo (mínimo 3 letras).', 'error');
    return;
  }
  if (!isValidEmail(emailRaw)) {
    showAuthFeedback('Informe um e-mail válido, como nome@dominio.com.', 'error');
    return;
  }
  if (evaluatePasswordStrength(password) !== 'strong') {
    const strength = evaluatePasswordStrength(password);
    const levelName = strength === 'medium' ? 'Amarelo (Mediano)' : 'Vermelho (Fraco)';
    showAuthFeedback(
      `A senha está em ${levelName}. Só é permitido concluir o cadastro quando a senha estiver em Verde (Seguro): 8+ caracteres, maiúscula, número e símbolo.`,
      'error'
    );
    showToast(`Senha em ${levelName}! Deixe em Verde (Seguro) para concluir.`, true);
    return;
  }
  if (password !== confirmPassword) {
    checkPasswordMatch();
    showAuthFeedback('A confirmação de senha não corresponde à senha digitada.', 'error');
    showToast('As senhas precisam ser iguais!', true);
    return;
  }
  if (accounts[emailKey]) {
    showAuthFeedback(
      'Este e-mail já está cadastrado no Banco Vorcaro. Faça login ou use outro e-mail.',
      'warning',
      'Ir para a aba Entrar com este e-mail',
      () => switchAuthTab('login', emailRaw)
    );
    showToast('Este e-mail já possui cadastro!', true);
    return;
  }

  try {
    const salt = createSalt();
    const passwordHash = await hashPassword(password, salt);
    accounts[emailKey] = {
      name,
      email: emailRaw,
      passwordHash,
      passwordSalt: salt,
      theme: currentTheme,
      transactions: [],
      goals: getDefaultGoals(),
      bankingState: getDefaultBankingState(),
      createdAt: new Date().toISOString(),
    };
    if (!saveAccountsMap(accounts)) return;
    renderSavedAccountsList();
    document.getElementById('register-form').reset();
    document.getElementById('email-availability-status').classList.add('hidden');
    document.getElementById('password-strength-box')?.classList.add('hidden');
    document.getElementById('password-match-status')?.classList.add('hidden');
    document.getElementById('btn-submit-register')?.classList.remove('opacity-60');
    await loadUserSession(accounts[emailKey]);
    showToast(`Conta Banco Vorcaro aberta! Bem-vindo(a), ${name.split(' ')[0]}!`);
  } catch {
    showAuthFeedback('Não foi possível criar a conta neste ambiente. Tente novamente.', 'error');
  }
}

async function handleLogin(event) {
  event.preventDefault();
  clearAuthFeedback();

  const emailRaw = document.getElementById('login-email').value.trim();
  const emailKey = emailRaw.toLowerCase();
  const password = document.getElementById('login-password').value;

  if (!isValidEmail(emailRaw)) {
    showAuthFeedback('Informe um e-mail válido para entrar.', 'error');
    return;
  }
  if (!password) {
    showAuthFeedback('Digite sua senha para continuar.', 'error');
    return;
  }

  const account = accounts[emailKey];
  if (!account) {
    showAuthFeedback(
      'E-mail não encontrado no Banco Vorcaro. Abra uma conta primeiro.',
      'error',
      'Criar conta com este e-mail agora',
      () => switchAuthTab('register', emailRaw)
    );
    showToast('E-mail não encontrado neste dispositivo.', true);
    return;
  }

  const valid = await verifyPassword(account, password);
  if (!valid) {
    showAuthFeedback('Senha incorreta. Verifique sua senha e tente novamente.', 'error');
    showToast('Senha incorreta.', true);
    return;
  }

  if (!account.passwordHash && typeof account.password === 'string') {
    try {
      const salt = createSalt();
      account.passwordHash = await hashPassword(account.password, salt);
      account.passwordSalt = salt;
      delete account.password;
      saveAccountsMap(accounts);
    } catch {
      // Mantém a conta acessível mesmo se o ambiente não suportar Web Crypto.
    }
  }

  document.getElementById('login-password').value = '';
  await loadUserSession(account);
  showToast(`Bem-vindo(a) ao Banco Vorcaro, ${account.name.split(' ')[0]}!`);
}

async function loadUserSession(account) {
  userProfile = {
    name: account.name,
    email: account.email,
    photoUrl: account.photoUrl || '',
    pixDailyLimitCents: account.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS,
  };
  transactions = account.transactions.map(tx => ({ ...tx }));
  goals = account.goals.map(goal => ({ ...goal }));
  bankingState = normalizeBankingState(account.bankingState);
  if (account.theme) setTheme(account.theme, false);
  setDisplayMode(account.displayMode || 'light', false);

  syncProfileUI();
  syncBankingUI();
  updateSummaryUI();
  updatePixLimitUI();
  renderGoals();
  renderRecentTransactions();
  renderHistory();

  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screens-container').classList.remove('hidden');
  document.getElementById('bottom-nav').classList.remove('hidden');
  document.getElementById('floating-ai-btn').classList.remove('hidden');
  switchScreen('home', { replaceHistory: true });
}

function logout() {
  flushPendingPersist();
  userProfile = { name: '', email: '', photoUrl: '', pixDailyLimitCents: DEFAULT_PIX_DAILY_LIMIT_CENTS };
  transactions = [];
  goals = [];
  bankingState = getDefaultBankingState();

  closeQRScannerModal();
  toggleAIChat(false);
  document.getElementById('screens-container').classList.add('hidden');
  document.getElementById('bottom-nav').classList.add('hidden');
  document.getElementById('floating-ai-btn').classList.add('hidden');
  document.getElementById('screen-login').classList.remove('hidden');
  currentScreen = 'login';
  clearAuthFeedback();
  renderSavedAccountsList();
  history.replaceState({ screen: 'login' }, '', '#login');
  renderIcons();
  showToast('Você saiu da sua conta Banco Vorcaro.');
}

function toggleSavedAccountsList() {
  isSavedAccountsOpen = !isSavedAccountsOpen;
  const panel = document.getElementById('saved-accounts-panel');
  const chevron = document.getElementById('saved-accounts-chevron');
  panel.classList.toggle('hidden', !isSavedAccountsOpen);
  chevron.style.transform = isSavedAccountsOpen ? 'rotate(0deg)' : 'rotate(-90deg)';
}

function renderSavedAccountsList() {
  const list = Object.values(accounts);
  const countEl = document.getElementById('saved-accounts-count');
  const panel = document.getElementById('saved-accounts-panel');
  countEl.textContent = list.length;
  panel.textContent = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'p-3 rounded-xl bg-white/70 border border-dashed border-slate-200 text-center';
    const text = document.createElement('p');
    text.className = 'text-[11px] text-slate-500';
    text.textContent = 'Nenhuma conta cadastrada ainda. Use a aba Criar conta acima.';
    empty.appendChild(text);
    panel.appendChild(empty);
    return;
  }

  list.forEach(account => {
    const row = document.createElement('div');
    row.className = 'p-2.5 rounded-xl bg-white border border-slate-200/80 flex items-center justify-between gap-2 shadow-2xs';

    const left = document.createElement('div');
    left.className = 'flex items-center gap-2.5 min-w-0';
    const avatar = document.createElement('div');
    avatar.className = 'w-7 h-7 rounded-full bg-primary-light text-primary text-[11px] font-bold flex items-center justify-center shrink-0';
    avatar.textContent = getInitials(account.name);
    const info = document.createElement('div');
    info.className = 'min-w-0';
    const nameEl = document.createElement('p');
    nameEl.className = 'text-xs font-bold text-slate-800 truncate';
    nameEl.textContent = account.name;
    const emailEl = document.createElement('p');
    emailEl.className = 'text-[10px] text-slate-500 truncate';
    emailEl.textContent = account.email;
    info.append(nameEl, emailEl);
    left.append(avatar, info);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'px-2.5 py-1 rounded-lg bg-primary-light text-primary text-[11px] font-bold hover:opacity-80 shrink-0 transition';
    button.textContent = 'Preencher';
    button.addEventListener('click', () => quickFillLogin(account.email));
    row.append(left, button);
    panel.appendChild(row);
  });
}

function quickFillLogin(email) {
  switchAuthTab('login', email);
  showToast('E-mail preenchido! Digite sua senha para entrar.');
}

function syncProfileUI() {
  const initials = getInitials(userProfile.name);
  const firstName = userProfile.name.split(' ')[0] || 'Cliente';
  const avatarMarkup = userProfile.photoUrl
    ? `<img src="${escapeHTML(userProfile.photoUrl)}" alt="Foto de perfil" class="w-full h-full object-cover" />`
    : escapeHTML(initials);

  document.getElementById('header-avatar').innerHTML = avatarMarkup;
  document.getElementById('header-user-name').textContent = `Olá, ${firstName}`;
  document.getElementById('profile-avatar-large').innerHTML = avatarMarkup;
  document.getElementById('profile-display-name').textContent = userProfile.name;
  document.getElementById('profile-display-email').textContent = userProfile.email;
  document.getElementById('profile-pix-key').textContent = userProfile.email;
  document.getElementById('profile-edit-name').value = userProfile.name;
  document.getElementById('card-holder-name').textContent = userProfile.name.toUpperCase();

  const limitLabel = document.getElementById('profile-pix-limit-label');
  const limitRange = document.getElementById('profile-pix-limit-range');
  if (limitLabel) limitLabel.textContent = formatCents(userProfile.pixDailyLimitCents);
  if (limitRange) limitRange.value = String(userProfile.pixDailyLimitCents);

  const pixKeyItem = document.getElementById('pix-key-email-item');
  if (pixKeyItem) pixKeyItem.textContent = userProfile.email;
  const chargeKeyDisplay = document.getElementById('charge-pix-key-display');
  if (chargeKeyDisplay) chargeKeyDisplay.textContent = userProfile.email;
  updatePixLimitUI();
  renderIcons();
}

function updatePixLimitUI() {
  const info = document.getElementById('pix-limit-info');
  const used = document.getElementById('pix-limit-used-info');
  if (!info || !used) return;
  if (!userProfile.email) {
    info.classList.add('hidden');
    return;
  }
  info.classList.remove('hidden');
  const limitCents = userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS;
  const usedCents = getUsedPixTodayCents();
  used.textContent = `${formatCents(usedCents)} de ${formatCents(limitCents)} usados hoje`;
}

function getUsedPixTodayCents() {
  const today = new Date();
  return transactions.reduce((total, tx) => {
    if (tx.type !== 'saida' || tx.category !== 'Transferência') return total;
    const txDate = new Date(tx.createdAt || tx.date);
    if (Number.isNaN(txDate.getTime())) return total;
    const sameDay = txDate.getDate() === today.getDate()
      && txDate.getMonth() === today.getMonth()
      && txDate.getFullYear() === today.getFullYear();
    return sameDay ? total + toCents(tx.amountCents) : total;
  }, 0);
}

function handleUpdateProfile(event) {
  event.preventDefault();
  const newName = document.getElementById('profile-edit-name').value.trim();
  if (!isValidName(newName)) {
    showToast('Digite um nome com pelo menos 3 letras.', true);
    return;
  }
  userProfile.name = newName;
  syncProfileUI();
  persistCurrentUserData();
  renderSavedAccountsList();
  showToast('Nome atualizado no Banco Vorcaro!');
}

async function copyPixKey() {
  const text = userProfile.email;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const tempInput = document.createElement('input');
      tempInput.value = text;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
    }
    showToast('Chave Pix Vorcaro copiada!');
  } catch {
    showToast('Não foi possível copiar automaticamente.', true);
  }
}

async function copyTextToClipboard(text, successMessage) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const tempInput = document.createElement('input');
      tempInput.value = text;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand('copy');
      document.body.removeChild(tempInput);
    }
    showToast(successMessage);
  } catch {
    showToast('Não foi possível copiar automaticamente.', true);
  }
}

// ==========================================
// FOTO DE PERFIL
// ==========================================
function handleProfilePhotoChange(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Escolha uma foto de até 2 MB.', true);
    event.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = e => {
    userProfile.photoUrl = e.target?.result || '';
    syncProfileUI();
    persistCurrentUserData();
    showToast('Foto de perfil atualizada no Banco Vorcaro!');
  };
  reader.readAsDataURL(file);
  event.target.value = '';
}

function removeProfilePhoto() {
  userProfile.photoUrl = '';
  syncProfileUI();
  persistCurrentUserData();
  showToast('Foto removida! Exibindo iniciais do perfil.');
}

// ==========================================
// LIMITE DIÁRIO PIX
// ==========================================
function updatePixDailyLimit(value) {
  const cents = Math.min(500000, Math.max(50000, Math.round(Number(value) || DEFAULT_PIX_DAILY_LIMIT_CENTS)));
  userProfile.pixDailyLimitCents = cents;
  const label = document.getElementById('profile-pix-limit-label');
  if (label) label.textContent = formatCents(cents);
  updatePixLimitUI();
  persistDebounced();
}

// ==========================================
// MODO CLARO / ESCURO
// ==========================================
function setDisplayMode(mode, shouldPersist = true) {
  currentDisplayMode = mode === 'dark' ? 'dark' : 'light';
  document.body.setAttribute('data-mode', currentDisplayMode);

  const lightBtn = document.getElementById('btn-mode-light');
  const darkBtn = document.getElementById('btn-mode-dark');
  if (lightBtn && darkBtn) {
    if (currentDisplayMode === 'dark') {
      darkBtn.className = 'py-2.5 px-3 rounded-xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-2xs';
      lightBtn.className = 'py-2.5 px-3 rounded-xl bg-card-sec text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition hover:ring-2 hover:ring-primary';
    } else {
      lightBtn.className = 'py-2.5 px-3 rounded-xl bg-primary text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-2xs';
      darkBtn.className = 'py-2.5 px-3 rounded-xl bg-card-sec text-slate-700 text-xs font-bold flex items-center justify-center gap-2 transition hover:ring-2 hover:ring-primary';
    }
  }

  if (shouldPersist) {
    persistCurrentUserData();
    showToast(currentDisplayMode === 'dark' ? 'Modo Escuro ativado nas configurações!' : 'Modo Claro ativado nas configurações!');
  }
  renderIcons();
}

// ==========================================
// ÁREA PIX: ABAS
// ==========================================
function openPixTab(tabName) {
  switchScreen('transfer');
  const panels = ['transfer', 'copiacola', 'cobrar', 'chaves'];
  panels.forEach(panel => {
    const panelEl = document.getElementById(`pix-panel-${panel}`);
    if (panelEl) panelEl.classList.toggle('hidden', panel !== tabName);
  });
  if (tabName === 'cobrar') updateMyChargeQR();
  renderIcons();
}

// ==========================================
// SCANNER QR CODE
// ==========================================
function openQRScannerModal() {
  const modal = document.getElementById('qr-scanner-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  renderIcons();
  startRealCameraScan(false);
}

function closeQRScannerModal() {
  qrSessionToken += 1;
  stopRealCameraScan();
  document.getElementById('qr-scanner-modal')?.classList.add('hidden');
}

function parseAndApplyScannedQR(rawCode) {
  const text = String(rawCode || '').trim();
  if (!text) return;
  closeQRScannerModal();

  const parsed = parsePixPayload(text);
  if (parsed.valid && parsed.key) {
    openPixTab('copiacola');
    document.getElementById('pix-emv-code').value = text;
    document.getElementById('pix-cc-recipient').value = parsed.name || 'Recebedor QR Code Pix';
    if (parsed.amountCents > 0) {
      document.getElementById('pix-cc-amount').value = formatAmountForInput(parsed.amountCents);
    }
    document.getElementById('pix-cc-info')?.classList.remove('hidden');
    showToast('QR Code Pix válido lido com sucesso!');
    return;
  }

  // Chave Pix avulsa (e-mail, celular, CPF...) em vez de BR Code.
  openPixTab('transfer');
  document.getElementById('transfer-recipient').value = 'Recebedor QR Code';
  document.getElementById('transfer-pix-key').value = text.slice(0, 60);
  document.getElementById('transfer-note').value = 'Leitura via Câmera QR';
  showToast('Código lido! Confira os dados e confirme o Pix.');
}

function startQRFrameLoop(videoEl, sessionToken) {
  stopQRFrameLoop();
  const canvas = document.getElementById('qr-scan-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const barcodeDetector = ('BarcodeDetector' in window)
    ? new window.BarcodeDetector({ formats: ['qr_code'] })
    : null;

  qrScanInterval = setInterval(async () => {
    if (sessionToken !== qrSessionToken) {
      stopQRFrameLoop();
      return;
    }
    if (!videoEl || videoEl.readyState < 2) return;
    try {
      if (barcodeDetector) {
        const barcodes = await barcodeDetector.detect(videoEl);
        if (barcodes?.length > 0 && barcodes[0].rawValue) {
          parseAndApplyScannedQR(barcodes[0].rawValue);
          return;
        }
      }
      if (typeof jsQR === 'function' && videoEl.videoWidth > 0) {
        canvas.width = videoEl.videoWidth;
        canvas.height = videoEl.videoHeight;
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (decoded?.data) parseAndApplyScannedQR(decoded.data);
      }
    } catch {
      // Ignora frames inválidos durante o scan.
    }
  }, 350);
}

function stopQRFrameLoop() {
  if (qrScanInterval) {
    clearInterval(qrScanInterval);
    qrScanInterval = null;
  }
}

async function startRealCameraScan(toggleCamera = false) {
  const currentToken = ++qrSessionToken;
  const videoEl = document.getElementById('qr-camera-video');
  const previewEl = document.getElementById('qr-simulated-preview');
  const statusText = document.getElementById('qr-camera-status-text');
  const toggleLabel = document.getElementById('qr-toggle-camera-label');

  if (toggleCamera) {
    qrFacingMode = qrFacingMode === 'environment' ? 'user' : 'environment';
  }
  if (toggleLabel) {
    toggleLabel.textContent = qrFacingMode === 'environment' ? 'Câmera Frontal' : 'Câmera Traseira';
  }

  stopRealCameraScan();

  if (!navigator.mediaDevices?.getUserMedia) {
    if (statusText) statusText.textContent = 'Câmera indisponível neste navegador. Use "Ler da Galeria/Foto" ou "Simular Leitura".';
    return;
  }

  const modeLabel = qrFacingMode === 'environment' ? 'traseira' : 'frontal';
  if (statusText) statusText.textContent = `Abrindo câmera ${modeLabel}...`;

  try {
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: qrFacingMode } },
        audio: false,
      });
    } catch (idealErr) {
      if (idealErr?.name === 'AbortError') return;
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }

    if (currentToken !== qrSessionToken) {
      stream.getTracks().forEach(track => { try { track.stop(); } catch { /* noop */ } });
      return;
    }

    qrCameraStream = stream;
    if (videoEl) {
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch (playErr) {
        if (playErr?.name === 'AbortError') return;
        throw playErr;
      }
      if (currentToken !== qrSessionToken) return;
      videoEl.classList.remove('hidden');
      if (previewEl) previewEl.classList.add('hidden');
      startQRFrameLoop(videoEl, currentToken);
      if (toggleCamera) showToast(`Câmera ${modeLabel} ativada!`);
    }
  } catch (err) {
    if (currentToken !== qrSessionToken) return;
    if (err?.name === 'AbortError') return;
    if (statusText) {
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        statusText.textContent = 'Permissão de câmera negada ou bloqueada. Use "Ler da Galeria/Foto" ou "Simular Leitura".';
      } else if (err?.name === 'NotFoundError') {
        statusText.textContent = 'Nenhuma câmera encontrada no dispositivo. Use "Ler da Galeria/Foto" ou "Simular Leitura".';
      } else {
        statusText.textContent = 'Não foi possível iniciar a câmera. Use "Ler da Galeria/Foto" ou "Simular Leitura".';
      }
    }
  }
}

function stopRealCameraScan() {
  stopQRFrameLoop();
  if (qrCameraStream) {
    qrCameraStream.getTracks().forEach(track => { try { track.stop(); } catch { /* noop */ } });
    qrCameraStream = null;
  }
  const videoEl = document.getElementById('qr-camera-video');
  const previewEl = document.getElementById('qr-simulated-preview');
  if (videoEl) {
    try { videoEl.pause(); } catch { /* noop */ }
    videoEl.srcObject = null;
    videoEl.classList.add('hidden');
  }
  if (previewEl) previewEl.classList.remove('hidden');
}

function handleQRImageUpload(event) {
  const file = event.target?.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.getElementById('qr-scan-canvas');
      const ctx = canvas.getContext('2d');
      canvas.width = img.width;
      canvas.height = img.height;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height);
      if (decoded?.data) {
        parseAndApplyScannedQR(decoded.data);
      } else {
        showToast('Nenhum QR Code válido encontrado nesta imagem.', true);
      }
      event.target.value = '';
    };
    img.onerror = () => {
      showToast('Não foi possível ler esta imagem.', true);
      event.target.value = '';
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function simulateQRReadSuccess() {
  closeQRScannerModal();
  openPixTab('transfer');
  document.getElementById('transfer-recipient').value = 'Loja Parceira QR Vorcaro';
  document.getElementById('transfer-pix-key').value = 'qr.pagamento@vorcaro.com';
  document.getElementById('transfer-amount').value = '25,00';
  document.getElementById('transfer-note').value = 'Pagamento via QR Code Pix';
  showToast('QR Code lido! Confira os dados e confirme o Pix.');
}

function goToPixCopiaColaFromScanner() {
  closeQRScannerModal();
  openPixTab('copiacola');
}

function goToHistoryFromScanner() {
  closeQRScannerModal();
  switchScreen('history');
}

// ==========================================
// PIX COPIA E COLA (PAGAR)
// ==========================================
function fillSamplePixCode() {
  const samplePayload = buildPixPayload({
    key: 'vorcaro-qr-7790-pagamento',
    merchantName: 'CAFETERIA VORCARO EXPRESS',
    merchantCity: 'PORTO VELHO',
    amountCents: 1850,
  });
  document.getElementById('pix-emv-code').value = samplePayload;
  document.getElementById('pix-cc-recipient').value = 'Cafeteria Vorcaro Express';
  document.getElementById('pix-cc-amount').value = '18,50';
  document.getElementById('pix-cc-info')?.classList.remove('hidden');
  showToast('Código Pix Copia e Cola de exemplo preenchido!');
}

function handlePixCopiaCola(event) {
  event.preventDefault();
  const code = document.getElementById('pix-emv-code').value.trim();
  const recipient = document.getElementById('pix-cc-recipient').value.trim();
  const amountCents = parseAmountToCents(document.getElementById('pix-cc-amount').value);

  if (!code || !recipient) {
    showToast('Preencha o código Pix e o recebedor.', true);
    return;
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido maior que zero.', true);
    return;
  }

  // Valida o BR Code e, se houver valor embutido, usa o valor do código.
  const parsed = parsePixPayload(code);
  let finalCents = amountCents;
  if (parsed.valid && parsed.amountCents > 0) finalCents = parsed.amountCents;

  if (finalCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para pagar este Pix Copia e Cola.', true);
    return;
  }
  if (finalCents + getUsedPixTodayCents() > (userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS)) {
    showToast('Pagamento excede seu limite diário Pix. Ajuste em Perfil > Limite Diário Pix.', true);
    return;
  }

  const now = new Date();
  const dateLabel = formatDateTimeBR(now);
  transactions.unshift({
    id: createTransactionId(),
    title: `Pix QR / Copia e Cola: ${recipient}`,
    amountCents: finalCents,
    type: 'saida',
    category: 'Transferência',
    createdAt: now.toISOString(),
    date: dateLabel,
  });

  document.getElementById('receipt-amount').textContent = formatCents(finalCents);
  document.getElementById('receipt-recipient').textContent = recipient;
  document.getElementById('receipt-key').textContent = parsed.valid ? 'Pix Copia e Cola (BR Code validado)' : 'Pix Copia e Cola / EMV';
  document.getElementById('receipt-date').textContent = dateLabel;
  document.getElementById('transfer-receipt').classList.remove('hidden');

  document.getElementById('pix-emv-code').value = '';
  document.getElementById('pix-cc-amount').value = '';
  document.getElementById('pix-cc-info')?.classList.add('hidden');

  persistCurrentUserData();
  updateSummaryUI();
  updateTransferBalanceUI();
  updatePixLimitUI();
  renderRecentTransactions();
  renderHistory();
  renderIcons();
  showToast(`Pix Copia e Cola de ${formatCents(finalCents)} pago!`);
}

// ==========================================
// RECEBER / COBRAR (GERAR QR)
// ==========================================
function renderMyChargeQR(payload) {
  const canvas = document.getElementById('my-charge-qr-canvas');
  if (!canvas) return;
  QRCode.toCanvas(canvas, payload, {
    width: 220,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#0f172a', light: '#ffffff' },
  }).catch(() => {
    showToast('Não foi possível gerar o QR Code desta cobrança.', true);
  });
}

function getMyChargePayload() {
  const amountCents = parseAmountToCents(document.getElementById('pix-charge-amount')?.value || '');
  return buildPixPayload({
    key: userProfile.email || PIX_RANDOM_KEY,
    merchantName: userProfile.name || 'BANCO VORCARO',
    merchantCity: 'VORCARO',
    amountCents: Number.isFinite(amountCents) && amountCents > 0 ? amountCents : 0,
  });
}

function updateMyChargeQR() {
  const valCents = parseAmountToCents(document.getElementById('pix-charge-amount')?.value || '');
  const label = document.getElementById('my-charge-qr-label');
  if (label) {
    const hasAmount = Number.isFinite(valCents) && valCents > 0;
    label.innerHTML = hasAmount
      ? `Cobrança de <strong class="text-emerald-600">${escapeHTML(formatCents(valCents))}</strong> • Chave: <span class="text-primary font-bold">${escapeHTML(userProfile.email)}</span>`
      : `Chave: <span class="text-primary font-bold">${escapeHTML(userProfile.email)}</span>`;
  }
  const payload = getMyChargePayload();
  if (payload) renderMyChargeQR(payload);
}

async function copyGeneratedPixPayload() {
  const payload = getMyChargePayload();
  if (!payload) {
    showToast('Configure uma chave Pix válida para gerar o código.', true);
    return;
  }
  await copyTextToClipboard(payload, 'Código Pix Copia e Cola de cobrança copiado!');
}

function simulateReceiveChargePix() {
  const amountCents = parseAmountToCents(document.getElementById('pix-charge-amount')?.value || '');
  const receivedCents = Number.isFinite(amountCents) && amountCents > 0 ? amountCents : 5000;

  const now = new Date();
  transactions.unshift({
    id: createTransactionId(),
    title: 'Pix Recebido via QR Code',
    amountCents: receivedCents,
    type: 'entrada',
    category: 'Transferência',
    createdAt: now.toISOString(),
    date: formatDateTimeBR(now),
  });

  persistCurrentUserData();
  updateSummaryUI();
  updateTransferBalanceUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`Você recebeu ${formatCents(receivedCents)} via QR Code Pix!`);
}

async function copyRandomPixKey() {
  await copyTextToClipboard(PIX_RANDOM_KEY, 'Chave aleatória Pix copiada!');
}

function setTheme(theme, shouldPersist = true) {
  currentTheme = theme;
  document.body.setAttribute('data-theme', theme);
  Object.keys(THEMES).forEach(key => {
    const btn = document.getElementById(`btn-theme-${key}`);
    if (!btn) return;
    btn.className = key === theme
      ? `theme-btn px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${THEMES[key].bg} text-white shadow-sm`
      : 'theme-btn px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 text-slate-300 hover:text-white';
  });

  document.getElementById('bank-badge').textContent = THEMES[theme].badge;
  const loginTag = document.getElementById('login-bank-tag');
  if (loginTag) loginTag.textContent = THEMES[theme].tag;

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', getComputedStyle(document.documentElement).getPropertyValue('--primary').trim());
  }
  updateNativeStatusBar();
  if (shouldPersist) persistCurrentUserData();
  renderGoals();
  updateFilterPillsUI();
}

async function updateNativeStatusBar() {
  try {
    if (!window.Capacitor?.isNativePlatform()) return;
    const [{ StatusBar }, { Style }] = await Promise.all([
      import('@capacitor/status-bar'),
      import('@capacitor/status-bar'),
    ]);
    const primary = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim();
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: primary });
  } catch {
    // Não é um erro visível para o usuário.
  }
}

function switchScreen(screenName, { replaceHistory = false } = {}) {
  const screens = ['home', 'transfer', 'add', 'exchange', 'services', 'history', 'profile', 'mobile'];
  screens.forEach(screen => {
    const el = document.getElementById(`screen-${screen}`);
    const nav = document.getElementById(`nav-${screen}`);
    if (el) el.classList.toggle('hidden', screen !== screenName);
    if (nav) {
      nav.classList.toggle('text-slate-400', screen !== screenName);
      nav.classList.toggle('text-primary', screen === screenName);
    }
  });

  // Fecha o scanner se o usuário navegar para outra tela.
  if (screenName !== 'transfer' || currentScreen !== 'transfer') {
    closeQRScannerModal();
  }

  if (screenName !== currentScreen) {
    if (replaceHistory) {
      history.replaceState({ screen: screenName }, '', `#${screenName}`);
    } else {
      history.pushState({ screen: screenName }, '', `#${screenName}`);
    }
  } else if (replaceHistory) {
    history.replaceState({ screen: screenName }, '', `#${screenName}`);
  }
  currentScreen = screenName;
  document.getElementById('screens-container').scrollTo({ top: 0, behavior: 'smooth' });

  if (screenName === 'transfer') updateTransferBalanceUI();
  if (screenName === 'history') renderHistory();
  if (screenName === 'exchange') {
    syncBankingUI();
    updateExchangePreview();
  }
  if (screenName === 'services') syncBankingUI();
  renderIcons();
}

function openNewTransaction(type) {
  selectTransactionType(type);
  switchScreen('add');
}

function openServicesTab(tabName) {
  switchScreen('services');
  const tabs = ['cofrinho', 'cartao', 'boleto', 'emprestimo', 'seguros', 'investimentos', 'cashback'];
  tabs.forEach(tab => {
    const tabBtn = document.getElementById(`srv-tab-${tab}`);
    const panel = document.getElementById(`srv-panel-${tab}`);
    const isActive = tab === tabName;
    tabBtn.className = `srv-tab px-3.5 py-1.5 rounded-full text-xs font-bold ${isActive ? 'bg-white text-slate-900' : 'bg-white/15 text-white'} shrink-0 transition`;
    panel.classList.toggle('hidden', !isActive);
  });
  syncBankingUI();
  renderIcons();
}

function syncBankingUI() {
  document.getElementById('home-cofrinho-summary').textContent = formatCents(bankingState.cofrinhoBalanceCents);
  document.getElementById('cofrinho-balance-display').textContent = formatCents(bankingState.cofrinhoBalanceCents);
  document.getElementById('cofrinho-earned-display').textContent = formatCents(bankingState.cofrinhoEarnedCents);
  document.getElementById('wallet-usd-display').textContent = formatForeignCents(bankingState.walletUSDCents, 'USD');
  document.getElementById('wallet-eur-display').textContent = formatForeignCents(bankingState.walletEURCents, 'EUR');
  document.getElementById('exchange-brl-balance').textContent = formatCents(getCurrentBalanceCents());
  document.getElementById('quote-usd-input').value = formatAmountForInput(bankingState.quoteUSDCents);
  document.getElementById('quote-eur-input').value = formatAmountForInput(bankingState.quoteEURCents);
  document.getElementById('home-usd-quote').textContent = `USD: ${formatCents(bankingState.quoteUSDCents)}`;
  document.getElementById('home-eur-quote').textContent = `EUR: ${formatCents(bankingState.quoteEURCents)}`;
  document.getElementById('card-invoice-display').textContent = formatCents(bankingState.cardInvoiceCents);
}

function handleCofrinhoAction(event) {
  event.preventDefault();
  const action = document.getElementById('cofrinho-action-type').value;
  const amountCents = parseAmountToCents(document.getElementById('cofrinho-amount').value);

  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido maior que zero.', true);
    return;
  }

  if (action === 'invest') {
    if (amountCents > getCurrentBalanceCents()) {
      showToast('Saldo insuficiente na conta para aplicar no Cofrinho.', true);
      return;
    }
    bankingState.cofrinhoBalanceCents += amountCents;
    addTransaction({ title: 'Aplicação Cofrinho (100% CDI)', amountCents, type: 'saida' });
    showToast(`${formatCents(amountCents)} aplicado para render no Cofrinho!`);
  } else {
    if (amountCents > bankingState.cofrinhoBalanceCents) {
      showToast('Saldo insuficiente no Cofrinho para resgate.', true);
      return;
    }
    bankingState.cofrinhoBalanceCents -= amountCents;
    addTransaction({ title: 'Resgate Cofrinho Vorcaro', amountCents, type: 'entrada' });
    showToast(`${formatCents(amountCents)} resgatado para sua conta!`);
  }

  document.getElementById('cofrinho-amount').value = '';
  persistCurrentUserData();
  syncBankingUI();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
}

function simulateYieldNow() {
  if (bankingState.cofrinhoBalanceCents <= 0) {
    showToast('Aplique algum valor no Cofrinho primeiro para simular o rendimento!', true);
    return;
  }
  const yieldCents = Math.round(bankingState.cofrinhoBalanceCents * 0.05);
  bankingState.cofrinhoBalanceCents += yieldCents;
  bankingState.cofrinhoEarnedCents += yieldCents;
  persistCurrentUserData();
  syncBankingUI();
  showToast(`Rendimento simulado: +${formatCents(yieldCents)} no seu Cofrinho!`);
}

function handleCardCharge(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('card-charge-amount').value);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido para a compra.', true);
    return;
  }
  if (bankingState.cardInvoiceCents + amountCents > 500000) {
    showToast('Limite do cartão de R$ 5.000,00 excedido!', true);
    return;
  }
  bankingState.cardInvoiceCents += amountCents;
  document.getElementById('card-charge-amount').value = '';
  persistCurrentUserData();
  syncBankingUI();
  showToast(`Compra de ${formatCents(amountCents)} lançada na fatura do cartão.`);
}

function payCardInvoice() {
  if (bankingState.cardInvoiceCents <= 0) {
    showToast('Sua fatura já está zerada!');
    return;
  }
  if (bankingState.cardInvoiceCents > getCurrentBalanceCents()) {
    showToast('Saldo em conta insuficiente para pagar a fatura.', true);
    return;
  }
  const paidCents = bankingState.cardInvoiceCents;
  bankingState.cardInvoiceCents = 0;
  addTransaction({ title: 'Pagamento Fatura Cartão Vorcaro', amountCents: paidCents, type: 'saida' });
  persistCurrentUserData();
  syncBankingUI();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`Fatura de ${formatCents(paidCents)} paga com sucesso!`);
}

function parcelCardInvoice() {
  const invoiceCents = bankingState.cardInvoiceCents;
  if (invoiceCents <= 0) {
    showToast('Sua fatura está zerada. Nada para parcelar!');
    return;
  }
  if (invoiceCents < 5000) {
    showToast('O parcelamento em 3x exige fatura mínima de R$ 50,00.', true);
    return;
  }
  const installmentCents = Math.ceil(invoiceCents / 3);
  if (installmentCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para pagar a 1ª parcela agora.', true);
    return;
  }
  bankingState.cardInvoiceCents = Math.max(0, invoiceCents - installmentCents);
  addTransaction({ title: 'Parcelamento Fatura Cartão (1/3)', amountCents: installmentCents, type: 'saida' });
  persistCurrentUserData();
  syncBankingUI();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`1ª parcela de ${formatCents(installmentCents)} paga! Restaram 2x de ${formatCents(installmentCents)} na fatura.`);
}

function investProduct(productName, amount) {
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) return;
  if (amountCents > getCurrentBalanceCents()) {
    showToast(`Saldo insuficiente para investir em ${productName}.`, true);
    return;
  }
  addTransaction({ title: `Investimento: ${productName}`, amountCents, type: 'saida' });
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`${formatCents(amountCents)} investidos em ${productName}!`);
}

function claimCashbackReward(rewardName, amount) {
  const amountCents = Math.round(Number(amount) * 100);
  if (!Number.isFinite(amountCents) || amountCents <= 0) return;
  addTransaction({ title: `Cashback: ${rewardName}`, amountCents, type: 'entrada' });
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`Cashback de ${formatCents(amountCents)} creditado: ${rewardName}!`);
}

function handlePayBoleto(event) {
  event.preventDefault();
  const desc = document.getElementById('boleto-desc').value.trim();
  const amountCents = parseAmountToCents(document.getElementById('boleto-amount').value);
  if (!desc) {
    showToast('Informe a descrição ou código do boleto.', true);
    return;
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido maior que zero.', true);
    return;
  }
  if (amountCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para pagar este boleto.', true);
    return;
  }
  addTransaction({ title: `Boleto: ${desc}`, amountCents, type: 'saida' });
  document.getElementById('boleto-desc').value = '';
  document.getElementById('boleto-amount').value = '';
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`Boleto "${desc}" de ${formatCents(amountCents)} pago!`);
}

function handleLoanRequest(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('loan-amount').value);
  if (!Number.isFinite(amountCents) || amountCents < 1000) {
    showToast('O empréstimo mínimo é R$ 10,00.', true);
    return;
  }
  addTransaction({ title: 'Crédito Pessoal Banco Vorcaro', amountCents, type: 'entrada' });
  document.getElementById('loan-amount').value = '';
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`${formatCents(amountCents)} creditado na sua conta Vorcaro!`);
}

function hireInsurance(name, monthlyPrice) {
  const priceCents = Math.round(Number(monthlyPrice) * 100);
  if (priceCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para assinar este seguro agora.', true);
    return;
  }
  addTransaction({ title: name, amountCents: priceCents, type: 'saida' });
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`${name} ativado (${formatCents(priceCents)}).`);
}

let persistDebounceTimeout = null;

function persistDebounced() {
  clearTimeout(persistDebounceTimeout);
  persistDebounceTimeout = setTimeout(() => persistCurrentUserData(), 500);
}

function flushPendingPersist() {
  clearTimeout(persistDebounceTimeout);
  if (userProfile.email) persistCurrentUserData();
}

function updateExchangeQuotes() {
  const usdCents = parseAmountToCents(document.getElementById('quote-usd-input').value);
  const eurCents = parseAmountToCents(document.getElementById('quote-eur-input').value);
  if (Number.isFinite(usdCents) && usdCents > 0) bankingState.quoteUSDCents = usdCents;
  if (Number.isFinite(eurCents) && eurCents > 0) bankingState.quoteEURCents = eurCents;
  document.getElementById('home-usd-quote').textContent = `USD: ${formatCents(bankingState.quoteUSDCents)}`;
  document.getElementById('home-eur-quote').textContent = `EUR: ${formatCents(bankingState.quoteEURCents)}`;
  persistDebounced();
  updateExchangePreview();
}

function resetExchangeQuotes() {
  bankingState.quoteUSDCents = 545;
  bankingState.quoteEURCents = 590;
  document.getElementById('quote-usd-input').value = '5,45';
  document.getElementById('quote-eur-input').value = '5,90';
  updateExchangeQuotes();
  showToast('Cotações restauradas para USD R$ 5,45 e EUR R$ 5,90.');
}

function updateExchangePreview() {
  const currency = document.getElementById('exchange-currency').value;
  const foreignCents = parseAmountToCents(document.getElementById('exchange-foreign-amount').value);
  const quoteCents = currency === 'EUR' ? bankingState.quoteEURCents : bankingState.quoteUSDCents;
  const totalCents = Number.isFinite(foreignCents) && foreignCents > 0
    ? convertForeignToBrlCents(foreignCents, quoteCents)
    : 0;
  document.getElementById('exchange-brl-preview').textContent = formatCents(totalCents);
}

function handleExchangeOperation(event) {
  event.preventDefault();
  const currency = document.getElementById('exchange-currency').value;
  const side = document.getElementById('exchange-side').value;
  const foreignCents = parseAmountToCents(document.getElementById('exchange-foreign-amount').value);

  if (!Number.isFinite(foreignCents) || foreignCents <= 0) {
    showToast('Digite uma quantidade válida em moeda estrangeira.', true);
    return;
  }

  const quoteCents = currency === 'EUR' ? bankingState.quoteEURCents : bankingState.quoteUSDCents;
  const brlCents = convertForeignToBrlCents(foreignCents, quoteCents);
  const formattedForeign = formatForeignCents(foreignCents, currency);

  if (side === 'buy') {
    if (brlCents > getCurrentBalanceCents()) {
      showToast(`Saldo insuficiente em Reais (${formatCents(brlCents)} necessários).`, true);
      return;
    }
    if (currency === 'USD') bankingState.walletUSDCents += foreignCents;
    else bankingState.walletEURCents += foreignCents;
    addTransaction({
      title: `Compra de ${formattedForeign} (Cot. ${formatCents(quoteCents)})`,
      amountCents: brlCents,
      type: 'saida',
    });
    showToast(`Você comprou ${formattedForeign} por ${formatCents(brlCents)}!`);
  } else {
    const currentForeignCents = currency === 'USD' ? bankingState.walletUSDCents : bankingState.walletEURCents;
    if (foreignCents > currentForeignCents) {
      showToast(`Você não possui ${formattedForeign} suficientes na carteira.`, true);
      return;
    }
    if (currency === 'USD') bankingState.walletUSDCents -= foreignCents;
    else bankingState.walletEURCents -= foreignCents;
    addTransaction({
      title: `Venda de ${formattedForeign} (Cot. ${formatCents(quoteCents)})`,
      amountCents: brlCents,
      type: 'entrada',
    });
    showToast(`Você vendeu ${formattedForeign} e recebeu ${formatCents(brlCents)}!`);
  }

  document.getElementById('exchange-foreign-amount').value = '';
  persistCurrentUserData();
  syncBankingUI();
  updateSummaryUI();
  updateExchangePreview();
  renderRecentTransactions();
  renderHistory();
}

function updateTransferBalanceUI() {
  const balance = getCurrentBalanceCents();
  document.getElementById('transfer-available-balance').textContent = formatCents(balance);
  document.getElementById('transfer-warning').classList.toggle('hidden', balance > 0);
}

function fillTransferContact(name, pixKey) {
  document.getElementById('transfer-recipient').value = name;
  document.getElementById('transfer-pix-key').value = pixKey;
  showToast(`Destinatário ${name} selecionado.`);
}

function handleTransfer(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('transfer-amount').value);
  const recipient = document.getElementById('transfer-recipient').value.trim();
  const pixKey = document.getElementById('transfer-pix-key').value.trim();
  const note = document.getElementById('transfer-note').value.trim();

  if (!recipient) {
    showToast('Informe o nome do destinatário.', true);
    return;
  }
  if (!isValidPixKey(pixKey)) {
    showToast('Informe uma chave Pix válida: CPF/CNPJ, celular, e-mail ou chave aleatória.', true);
    return;
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido para transferir.', true);
    return;
  }
  if (amountCents > getCurrentBalanceCents()) {
    document.getElementById('transfer-warning').classList.remove('hidden');
    showToast('Saldo insuficiente! Deposite dinheiro antes de transferir.', true);
    return;
  }

  const limitCents = userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS;
  const usedTodayCents = getUsedPixTodayCents();
  if (amountCents + usedTodayCents > limitCents) {
    showToast(`Limite diário Pix excedido! Você já usou ${formatCents(usedTodayCents)} de ${formatCents(limitCents)} hoje. Ajuste em Perfil > Limite Diário Pix.`, true);
    return;
  }

  const now = new Date();
  const dateLabel = formatDateTimeBR(now);
  transactions.unshift({
    id: createTransactionId(),
    title: `Pix para ${recipient}${note ? ` (${note})` : ''}`,
    amountCents,
    type: 'saida',
    category: 'Transferência',
    createdAt: now.toISOString(),
    date: dateLabel,
  });

  document.getElementById('receipt-amount').textContent = formatCents(amountCents);
  document.getElementById('receipt-recipient').textContent = recipient;
  document.getElementById('receipt-key').textContent = pixKey;
  document.getElementById('receipt-date').textContent = dateLabel;
  document.getElementById('transfer-receipt').classList.remove('hidden');

  document.getElementById('transfer-amount').value = '';
  document.getElementById('transfer-recipient').value = '';
  document.getElementById('transfer-pix-key').value = '';
  document.getElementById('transfer-note').value = '';

  persistCurrentUserData();
  updateSummaryUI();
  updateTransferBalanceUI();
  updatePixLimitUI();
  renderRecentTransactions();
  renderHistory();
  renderIcons();
  showToast(`Pix de ${formatCents(amountCents)} enviado pelo Banco Vorcaro!`);
}

function toggleBalanceVisibility() {
  isBalanceHidden = !isBalanceHidden;
  document.getElementById('eye-icon').setAttribute('data-lucide', isBalanceHidden ? 'eye-off' : 'eye');
  updateSummaryUI();
  renderIcons();
}

function updateSummaryUI() {
  const totalIncomeCents = transactions
    .filter(tx => tx.type === 'entrada')
    .reduce((total, tx) => total + toCents(tx.amountCents), 0);
  const totalExpenseCents = transactions
    .filter(tx => tx.type === 'saida')
    .reduce((total, tx) => total + toCents(tx.amountCents), 0);
  const balanceCents = totalIncomeCents - totalExpenseCents;

  document.getElementById('balance-display').textContent = isBalanceHidden ? '••••••' : formatCents(balanceCents);
  document.getElementById('income-display').textContent = isBalanceHidden ? '••••' : formatCents(totalIncomeCents);
  document.getElementById('expense-display').textContent = isBalanceHidden ? '••••' : formatCents(totalExpenseCents);
}

function renderGoals() {
  const container = document.getElementById('goals-list');
  container.textContent = '';

  if (!goals.length) {
    const empty = document.createElement('div');
    empty.className = 'bg-card theme-transition p-4 rounded-2xl text-center';
    empty.innerHTML = '<p class="text-xs font-semibold text-slate-600">Nenhuma meta cadastrada.</p>';
    container.appendChild(empty);
    return;
  }

  goals.forEach(goal => {
    const percent = goal.targetCents > 0
      ? Math.min(100, Math.round((goal.currentCents / goal.targetCents) * 100))
      : 0;
    const card = document.createElement('div');
    card.className = 'bg-card theme-transition p-4 rounded-2xl shadow-xs';
    card.innerHTML = `
      <div class="flex items-center justify-between mb-2">
        <div class="flex items-center gap-2.5">
          <div class="w-9 h-9 rounded-xl bg-primary-light text-primary flex items-center justify-center">
            <i data-lucide="${escapeHTML(goal.icon)}" class="w-4 h-4"></i>
          </div>
          <div>
            <h3 class="text-sm font-bold text-slate-800">${escapeHTML(goal.title)}</h3>
            <p class="text-[11px] text-slate-500">
              <span class="font-semibold text-slate-700">${formatCents(goal.currentCents)}</span> de ${formatCents(goal.targetCents)}
            </p>
          </div>
        </div>
        <button type="button" aria-label="Guardar R$ 100 na meta ${escapeHTML(goal.title)}"
          class="px-2.5 py-1.5 rounded-xl bg-primary-light hover:opacity-80 active:scale-95 transition text-primary text-xs font-bold flex items-center gap-1">
          <i data-lucide="plus" class="w-3.5 h-3.5"></i>
          R$ 100
        </button>
      </div>
      <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mt-2">
        <div class="h-full bg-primary theme-transition rounded-full transition-all duration-500" style="width: ${percent}%"></div>
      </div>
      <div class="flex justify-between items-center mt-1.5">
        <span class="text-[10px] font-semibold text-slate-400">Progresso</span>
        <span class="text-[11px] font-bold text-primary">${percent}% concluído</span>
      </div>
    `;
    card.querySelector('button').addEventListener('click', () => addGoalProgress(goal.id, 10000));
    container.appendChild(card);
  });
  renderIcons();
}

function addGoalProgress(goalId, amountCents = 10000) {
  const goal = goals.find(item => item.id === goalId);
  if (!goal) return;
  const remainingCents = goal.targetCents - goal.currentCents;
  if (remainingCents <= 0) {
    showToast('Esta meta já foi concluída!', true);
    return;
  }
  const depositCents = Math.min(amountCents, remainingCents);
  if (depositCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para guardar na meta. Deposite primeiro!', true);
    return;
  }
  goal.currentCents += depositCents;
  addTransaction({ title: `Guardado: ${goal.title}`, amountCents: depositCents, type: 'saida' });
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderGoals();
  showToast(`+ ${formatCents(depositCents)} guardado em "${goal.title}"!`);
}

function createTransactionRow(tx, allowDelete = false) {
  const isIncome = tx.type === 'entrada';
  const amountClass = isIncome ? 'text-emerald-600' : 'text-rose-600';
  const prefix = isIncome ? '+' : '-';
  const iconName = getCategoryIcon(tx.category);
  const row = document.createElement('div');
  row.className = 'p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition';
  row.innerHTML = `
    <div class="flex items-center gap-3 min-w-0">
      <div class="w-10 h-10 rounded-full bg-card-sec theme-transition text-primary flex items-center justify-center shrink-0">
        <i data-lucide="${iconName}" class="w-4 h-4"></i>
      </div>
      <div class="min-w-0">
        <p class="text-sm font-bold text-slate-800 truncate">${escapeHTML(tx.title)}</p>
        <p class="text-[11px] text-slate-500">${escapeHTML(tx.category)} • ${escapeHTML(tx.date || formatDateTimeBR(tx.createdAt))}</p>
      </div>
    </div>
    <div class="flex items-center gap-2 shrink-0">
      <span class="text-sm font-bold ${amountClass}">${prefix} ${formatCents(tx.amountCents)}</span>
      ${allowDelete ? `
        <button type="button" aria-label="Excluir lançamento ${escapeHTML(tx.title)}"
          class="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      ` : ''}
    </div>
  `;
  if (allowDelete) {
    row.querySelector('button').addEventListener('click', () => deleteTransaction(tx.id));
  }
  return row;
}

function renderRecentTransactions() {
  const container = document.getElementById('recent-transactions-list');
  const recent = transactions.slice(0, 3);
  container.textContent = '';

  if (recent.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'p-6 text-center space-y-2.5';
    empty.innerHTML = `
      <p class="text-xs font-semibold text-slate-600">Seu saldo no Banco Vorcaro está zerado (R$ 0,00)</p>
      <p class="text-[11px] text-slate-400">Faça seu primeiro depósito para começar a movimentar.</p>
      <button type="button" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold shadow-xs hover:opacity-95 transition">
        <i data-lucide="plus-circle" class="w-4 h-4"></i>
        Fazer primeiro depósito
      </button>
    `;
    empty.querySelector('button').addEventListener('click', () => openNewTransaction('entrada'));
    container.appendChild(empty);
    renderIcons();
    return;
  }

  recent.forEach(tx => container.appendChild(createTransactionRow(tx, false)));
  renderIcons();
}

function setHistoryFilter(filter) {
  historyFilter = filter;
  updateFilterPillsUI();
  renderHistory();
}

function updateFilterPillsUI() {
  ['todas', 'entrada', 'saida'].forEach(filter => {
    const btn = document.getElementById(`filter-${filter}`);
    if (!btn) return;
    btn.className = filter === historyFilter
      ? 'filter-pill px-4 py-1.5 rounded-full text-xs font-bold bg-primary text-white shadow-xs transition'
      : 'filter-pill px-4 py-1.5 rounded-full text-xs font-bold bg-card text-slate-600 hover:bg-slate-100 transition';
  });
}

function renderHistory() {
  const searchTerm = document.getElementById('search-input').value.toLowerCase().trim();
  const container = document.getElementById('full-history-list');
  const badge = document.getElementById('history-count-badge');
  const filtered = transactions.filter(tx => {
    const matchesType = historyFilter === 'todas' || tx.type === historyFilter;
    const haystack = `${tx.title} ${tx.category}`.toLowerCase();
    return matchesType && haystack.includes(searchTerm);
  });

  badge.textContent = `${filtered.length} ${filtered.length === 1 ? 'item' : 'itens'}`;
  container.textContent = '';

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'p-8 text-center';
    empty.innerHTML = `
      <p class="text-sm font-semibold text-slate-600">Nenhuma movimentação encontrada</p>
      <p class="text-xs text-slate-400 mt-1">Seu extrato está vazio ou sem resultados para o filtro.</p>
    `;
    container.appendChild(empty);
    return;
  }

  filtered.forEach(tx => container.appendChild(createTransactionRow(tx, true)));
  renderIcons();
}

function deleteTransaction(id) {
  const initialBalance = getCurrentBalanceCents();
  const removed = transactions.find(tx => tx.id === id);
  transactions = transactions.filter(tx => tx.id !== id);
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  const delta = getCurrentBalanceCents() - initialBalance;
  showToast(delta === 0 ? 'Lançamento removido do extrato.' : `Lançamento removido. Saldo ajustado em ${formatCents(delta)}.`);
}

function setQuickAmount(amount) {
  const input = document.getElementById('input-amount');
  const currentCents = parseAmountToCents(input.value) || 0;
  const nextCents = currentCents + Math.round(Number(amount) * 100);
  input.value = formatAmountForInput(nextCents);
}

function selectTransactionType(type) {
  selectedType = type;
  const btnEntrada = document.getElementById('type-btn-entrada');
  const btnSaida = document.getElementById('type-btn-saida');
  if (type === 'entrada') {
    btnEntrada.className = 'py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition bg-emerald-600 text-white shadow-xs';
    btnSaida.className = 'py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition text-slate-600 hover:bg-slate-100';
  } else {
    btnSaida.className = 'py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition bg-rose-600 text-white shadow-xs';
    btnEntrada.className = 'py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition text-slate-600 hover:bg-slate-100';
  }
}

function renderCategorySelector() {
  const grid = document.getElementById('category-grid');
  grid.textContent = '';
  categories.forEach(category => {
    const isSelected = category.name === selectedCategory;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 transition ${
      isSelected
        ? 'border-primary bg-primary-light text-primary font-bold'
        : 'border-slate-200 bg-card-sec text-slate-600 hover:border-slate-300 font-medium'
    }`;
    button.innerHTML = `<i data-lucide="${category.icon}" class="w-4 h-4"></i><span class="text-[11px]">${category.name}</span>`;
    button.addEventListener('click', () => selectCategory(category.name));
    grid.appendChild(button);
  });
  renderIcons();
}

function selectCategory(categoryName) {
  selectedCategory = categoryName;
  renderCategorySelector();
}

function handleAddTransaction(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('input-amount').value);
  const title = document.getElementById('input-title').value.trim();

  if (!title) {
    showToast('Informe uma descrição para o lançamento.', true);
    return;
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido maior que zero.', true);
    return;
  }
  if (selectedType === 'saida' && amountCents > getCurrentBalanceCents()) {
    showToast('Saldo insuficiente para esta despesa!', true);
    return;
  }

  addTransaction({ title, amountCents, type: selectedType, category: selectedCategory });
  document.getElementById('input-amount').value = '';
  document.getElementById('input-title').value = '';
  persistCurrentUserData();
  updateSummaryUI();
  renderRecentTransactions();
  renderHistory();
  showToast(`${selectedType === 'entrada' ? 'Depósito' : 'Despesa'} registrado(a) no Banco Vorcaro!`);
  switchScreen('home');
}

function resetDemoData() {
  if (!userProfile.email) {
    showToast('Entre na conta para resetar os dados.', true);
    return;
  }
  if (!window.confirm('Resetar todas as transações, metas e produtos desta conta de demonstração?')) return;

  transactions = [];
  goals = getDefaultGoals();
  bankingState = getDefaultBankingState();
  persistCurrentUserData();
  syncBankingUI();
  updateSummaryUI();
  renderGoals();
  renderRecentTransactions();
  renderHistory();
  updateTransferBalanceUI();
  showToast('Dados de demonstração resetados.');
}

function toggleAIChat(open) {
  const modal = document.getElementById('ai-chat-modal');
  modal.classList.toggle('hidden', !open);
  if (open) {
    renderIcons();
    setTimeout(() => document.getElementById('ai-chat-input').focus(), 150);
  }
}

function sendQuickAIQuestion(questionText) {
  document.getElementById('ai-chat-input').value = questionText;
  handleAIChatSubmit(new Event('submit', { cancelable: true }));
}

function appendAIChatMessage(text, isUser = false) {
  const container = document.getElementById('ai-chat-messages');
  const wrapper = document.createElement('div');

  if (isUser) {
    wrapper.className = 'flex items-end justify-end';
    wrapper.innerHTML = `
      <div class="bg-primary text-white rounded-2xl rounded-br-xs px-3.5 py-2.5 text-xs shadow-2xs max-w-[85%] leading-relaxed">
        ${escapeHTML(text)}
      </div>
    `;
  } else {
    wrapper.className = 'flex items-start gap-2.5';
    const formatted = escapeHTML(text)
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');
    wrapper.innerHTML = `
      <div class="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
        <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
      </div>
      <div class="bg-white border border-slate-200/80 rounded-2xl rounded-tl-xs px-3.5 py-2.5 text-xs text-slate-700 shadow-2xs max-w-[85%] leading-relaxed">
        ${formatted}
      </div>
    `;
  }

  container.appendChild(wrapper);
  container.scrollTop = container.scrollHeight;
  renderIcons();
}

function showAITypingIndicator() {
  const container = document.getElementById('ai-chat-messages');
  const typing = document.createElement('div');
  typing.id = 'ai-typing-indicator';
  typing.className = 'flex items-start gap-2.5';
  typing.innerHTML = `
    <div class="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
      <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
    </div>
    <div class="bg-white border border-slate-200/80 rounded-2xl rounded-tl-xs px-4 py-3 flex items-center gap-1.5 shadow-2xs">
      <span class="w-1.5 h-1.5 rounded-full bg-primary typing-dot"></span>
      <span class="w-1.5 h-1.5 rounded-full bg-primary typing-dot"></span>
      <span class="w-1.5 h-1.5 rounded-full bg-primary typing-dot"></span>
    </div>
  `;
  container.appendChild(typing);
  container.scrollTop = container.scrollHeight;
  renderIcons();
}

function removeAITypingIndicator() {
  document.getElementById('ai-typing-indicator')?.remove();
}

function buildVorcaroAIContext() {
  return {
    userName: userProfile.name,
    isLogged: Boolean(userProfile.email),
    balanceCents: getCurrentBalanceCents(),
    cofrinhoBalanceCents: bankingState.cofrinhoBalanceCents,
    cofrinhoEarnedCents: bankingState.cofrinhoEarnedCents,
    walletUSDCents: bankingState.walletUSDCents,
    walletEURCents: bankingState.walletEURCents,
    quoteUSDCents: bankingState.quoteUSDCents,
    quoteEURCents: bankingState.quoteEURCents,
    cardInvoiceCents: bankingState.cardInvoiceCents,
    dailyPixLimitCents: userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS,
    usedPixTodayCents: getUsedPixTodayCents(),
    goals,
    transactions,
    formatCents,
    formatForeignCents,
  };
}

// Fallback local: responde com a base de conhecimento treinada da Vorcaro IA.
function getLocalVorcaroFallbackResponse(question) {
  return answerVorcaroQuestion(question, buildVorcaroAIContext());
}

async function callVorcaroAI(question) {
  if (!AI_PROXY_URL) {
    await new Promise(resolve => setTimeout(resolve, 300));
    return getLocalVorcaroFallbackResponse(question);
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const response = await fetch(AI_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        locale: 'pt-BR',
        context: {
          balanceCents: getCurrentBalanceCents(),
          cofrinhoBalanceCents: bankingState.cofrinhoBalanceCents,
          walletUSDCents: bankingState.walletUSDCents,
          walletEURCents: bankingState.walletEURCents,
          goalsCount: goals.length,
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const reply = data.reply || data.text || data.message;
    if (!reply) throw new Error('Resposta vazia');
    return String(reply);
  } catch {
    return getLocalVorcaroFallbackResponse(question);
  }
}

async function handleAIChatSubmit(event) {
  event?.preventDefault?.();
  if (isAITyping) return;
  const input = document.getElementById('ai-chat-input');
  const question = input.value.trim();
  if (!question) return;

  input.value = '';
  appendAIChatMessage(question, true);
  isAITyping = true;
  showAITypingIndicator();
  const reply = await callVorcaroAI(question);
  removeAITypingIndicator();
  appendAIChatMessage(reply, false);
  isAITyping = false;
  input.focus();
}

function setupInstallPrompt() {
  const banner = document.getElementById('install-banner');
  const installButton = document.getElementById('install-app-button');
  const helpText = document.getElementById('install-help');
  const dismissButton = document.getElementById('dismiss-install-button');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isMobile = window.matchMedia('(max-width: 639px), (hover: none), (pointer: coarse)').matches;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (sessionStorage.getItem('vorcaro-install-dismissed') === '1') return;
  if (isStandalone || !isMobile) return;

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (helpText) helpText.textContent = 'Adicione o Banco Vorcaro à tela inicial.';
    installButton?.classList.remove('hidden');
    banner.classList.remove('hidden');
  });

  if (isIOS && helpText) {
    helpText.textContent = 'Toque em Compartilhar > Adicionar à Tela de Início.';
    setTimeout(() => banner.classList.remove('hidden'), 1800);
  }

  installButton?.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    banner.classList.add('hidden');
  });

  dismissButton?.addEventListener('click', () => {
    sessionStorage.setItem('vorcaro-install-dismissed', '1');
    banner.classList.add('hidden');
  });
}

function setupInputEnhancements() {
  document.querySelectorAll('input[type="number"]').forEach(input => {
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
  });

  const emailFields = ['login-email', 'register-email'];
  emailFields.forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      input.inputMode = 'email';
      input.autocomplete = 'email';
      input.spellcheck = false;
    }
  });

  const loginPassword = document.getElementById('login-password');
  if (loginPassword) loginPassword.autocomplete = 'current-password';
  const registerPassword = document.getElementById('register-password');
  if (registerPassword) registerPassword.autocomplete = 'new-password';
  const registerName = document.getElementById('register-name');
  if (registerName) registerName.autocomplete = 'name';
  const pixKey = document.getElementById('transfer-pix-key');
  if (pixKey) pixKey.autocomplete = 'off';
}

function setupBackNavigation() {
  window.addEventListener('popstate', event => {
    if (!userProfile.email) {
      currentScreen = 'login';
      return;
    }
    const screen = event.state?.screen;
    if (screen && screen !== currentScreen) {
      const screens = ['home', 'transfer', 'add', 'exchange', 'services', 'history', 'profile', 'mobile'];
      if (screens.includes(screen)) {
        currentScreen = screen;
        switchScreen(screen, { replaceHistory: true });
      }
    }
  });

  window.addEventListener('load', async () => {
    if (!window.Capacitor?.isNativePlatform()) return;
    try {
      const { App } = await import('@capacitor/app');
      App.addListener('backButton', () => {
        if (currentScreen === 'home') {
          App.exitApp();
          return;
        }
        history.back();
      });
    } catch {
      // Plugin indisponível.
    }
  });
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (window.Capacitor?.isNativePlatform()) return;
  if (!/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href).catch(() => {
      // O app continua funcionando mesmo se o service worker não registrar.
    });
  });
}

function setupDataSafetyNet() {
  // Garante que nada do usuário se perca se a aba/app for fechado sem logout.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingPersist();
  });
  window.addEventListener('pagehide', flushPendingPersist);
}

function applyMobileViewportFixes() {
  const setViewportHeight = () => {
    const height = window.visualViewport?.height || window.innerHeight;
    document.documentElement.style.setProperty('--app-viewport-height', `${height}px`);
  };
  setViewportHeight();
  window.visualViewport?.addEventListener('resize', setViewportHeight);
  window.visualViewport?.addEventListener('scroll', setViewportHeight);
}

window.setTheme = setTheme;
window.switchAuthTab = switchAuthTab;
window.logout = logout;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.checkEmailAvailability = checkEmailAvailability;
window.toggleSavedAccountsList = toggleSavedAccountsList;
window.switchScreen = switchScreen;
window.openNewTransaction = openNewTransaction;
window.openServicesTab = openServicesTab;
window.fillTransferContact = fillTransferContact;
window.handleTransfer = handleTransfer;
window.toggleAIChat = toggleAIChat;
window.sendQuickAIQuestion = sendQuickAIQuestion;
window.handleAIChatSubmit = handleAIChatSubmit;
window.selectTransactionType = selectTransactionType;
window.setQuickAmount = setQuickAmount;
window.handleAddTransaction = handleAddTransaction;
window.resetExchangeQuotes = resetExchangeQuotes;
window.updateExchangeQuotes = updateExchangeQuotes;
window.updateExchangePreview = updateExchangePreview;
window.handleExchangeOperation = handleExchangeOperation;
window.handleCofrinhoAction = handleCofrinhoAction;
window.simulateYieldNow = simulateYieldNow;
window.handleCardCharge = handleCardCharge;
window.payCardInvoice = payCardInvoice;
window.handlePayBoleto = handlePayBoleto;
window.handleLoanRequest = handleLoanRequest;
window.hireInsurance = hireInsurance;
window.toggleBalanceVisibility = toggleBalanceVisibility;
window.copyPixKey = copyPixKey;
window.handleUpdateProfile = handleUpdateProfile;
window.addGoalProgress = addGoalProgress;
window.deleteTransaction = deleteTransaction;
window.setHistoryFilter = setHistoryFilter;
window.renderHistory = renderHistory;
window.selectCategory = selectCategory;
window.resetDemoData = resetDemoData;
window.checkPasswordMatch = checkPasswordMatch;
window.evaluatePasswordSecurity = evaluatePasswordSecurity;
window.handleProfilePhotoChange = handleProfilePhotoChange;
window.removeProfilePhoto = removeProfilePhoto;
window.updatePixDailyLimit = updatePixDailyLimit;
window.setDisplayMode = setDisplayMode;
window.openPixTab = openPixTab;
window.openQRScannerModal = openQRScannerModal;
window.closeQRScannerModal = closeQRScannerModal;
window.parseAndApplyScannedQR = parseAndApplyScannedQR;
window.startRealCameraScan = startRealCameraScan;
window.handleQRImageUpload = handleQRImageUpload;
window.simulateQRReadSuccess = simulateQRReadSuccess;
window.goToPixCopiaColaFromScanner = goToPixCopiaColaFromScanner;
window.goToHistoryFromScanner = goToHistoryFromScanner;
window.fillSamplePixCode = fillSamplePixCode;
window.handlePixCopiaCola = handlePixCopiaCola;
window.updateMyChargeQR = updateMyChargeQR;
window.copyGeneratedPixPayload = copyGeneratedPixPayload;
window.simulateReceiveChargePix = simulateReceiveChargePix;
window.copyRandomPixKey = copyRandomPixKey;
window.parcelCardInvoice = parcelCardInvoice;
window.investProduct = investProduct;
window.claimCashbackReward = claimCashbackReward;

window.addEventListener('DOMContentLoaded', async () => {
  accounts = loadAccountsMap();
  await migrateLegacyPasswords();
  setDisplayMode('light', false);
  renderSavedAccountsList();
  syncBankingUI();
  updateSummaryUI();
  updatePixLimitUI();
  renderGoals();
  renderRecentTransactions();
  renderCategorySelector();
  renderHistory();
  setupInputEnhancements();
  setupInstallPrompt();
  setupBackNavigation();
  registerServiceWorker();
  setupDataSafetyNet();
  applyMobileViewportFixes();
  history.replaceState({ screen: 'login' }, '', '#login');
  renderIcons();
  await updateNativeStatusBar();

  if (window.Capacitor?.isNativePlatform()) {
    try {
      const { SplashScreen } = await import('@capacitor/splash-screen');
      await SplashScreen.hide();
    } catch {
      // Sem splash plugin.
    }
  }
});
