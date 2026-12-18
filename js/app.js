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
  Bell,
  Bot,
  Briefcase,
  Bus,
  Calculator,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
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
  Mic,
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
  ThumbsDown,
  ThumbsUp,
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
import {
  INVESTMENT_PRODUCTS,
  INVESTMENT_BANKS,
  getInvestmentProductsByBank,
  getInvestmentBank,
  calculateInvestmentGrowth,
  calculateInstallmentCents,
} from './finance.js';
import { fetchExchangeQuotes } from './exchange.js';
import {
  summarizeMonth,
  filterTransactions,
  groupTransactionsByMonth,
  transactionsToCsv,
  buildFinancialAlerts,
  formatMonthLabel,
} from './insights.js';
import {
  simulateCompoundInterest,
  simulateLoan,
  projectRetirement,
  compareInvestmentProducts,
} from './simulators.js';
import { VorcaroAIAssistant } from './ai-assistant.js';
import { containsSensitiveAIData } from './ai-contract.js';
import { createVorcaroFallbackRegistrar } from './ai-learning.js';
import { clearVorcaroIntentContext } from './ai-knowledge.js';
import {
  callSupabaseRpc,
  fetchRemoteAccount,
  getSupabaseConfigError,
  getSupabaseSession,
  isSupabaseConfigured,
  onSupabaseAuthStateChange,
  requestPasswordRecovery,
  signInWithSupabase,
  signOutFromSupabase,
  signUpWithSupabase,
  updateRemoteProfile,
  updateSupabaseEmail,
} from './database.js';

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
  Bell,
  Bot,
  Briefcase,
  Bus,
  Calculator,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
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
  Mic,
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
  ThumbsDown,
  ThumbsUp,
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

const AI_SCREEN_LABELS = {
  home: 'Início',
  extrato: 'Extrato',
  pix: 'Pix',
  cofrinho: 'Cofrinho',
  cambio: 'Câmbio',
  cartao: 'Cartão',
  boletos: 'Boletos',
  emprestimo: 'Empréstimo',
  seguros: 'Seguros',
  metas: 'Metas',
  perfil: 'Perfil',
  instalar: 'Instalar app',
  investimentos: 'Investimentos',
  simuladores: 'Simuladores',
};

// Orquestrador da IA: histórico, segurança, modo online e contingência local.
const registerVorcaroFallbackQuestion = createVorcaroFallbackRegistrar();
const vorcaroAI = new VorcaroAIAssistant({
  proxyUrl: AI_PROXY_URL,
  getAuthToken: async () => {
    try {
      const session = await getSupabaseSession();
      return session?.access_token || '';
    } catch {
      return '';
    }
  },
  onError: () => console.warn('[Vorcaro IA] IA online indisponível — respondendo com a base local.'),
  onFallback: async question => {
    try {
      await registerVorcaroFallbackQuestion(question);
    } catch {
      // Não expõe detalhes do erro nem interrompe o atendimento por telemetria.
      console.warn('[Vorcaro IA] Não foi possível registrar a pergunta para treinamento.');
    }
  },
});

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
let historyPeriod = 'tudo';
let historyVisibleCount = 10;
let monthlyBudgetCents = 0;
let activeAIResponse = null;
let aiVoiceRecognition = null;
let selectedType = 'entrada';
let selectedCategory = 'Salário';
let isSavedAccountsOpen = true;
let isAITyping = false;
let userProfile = { name: '', email: '', photoUrl: '', pixDailyLimitCents: 500000 };
let transactions = [];
let goals = [];
let investments = [];
let loans = [];
let installments = [];
let insurances = [];
let cashbacks = [];
let bankingState = getDefaultBankingState();
let legacyAccountsDetected = false;
let isFinancialOperationRunning = false;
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
    balanceCents: 0,
    cofrinhoBalanceCents: 0,
    cofrinhoEarnedCents: 0,
    cofrinhoUpdatedAt: null,
    cdiAnnualRate: 0.10,
    walletUSDCents: 0,
    walletEURCents: 0,
    quoteUSDCents: 545,
    quoteEURCents: 590,
    cardInvoiceCents: 0,
    loanLimitCents: 500000,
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
    ...base,
    balanceCents: Number.isFinite(state.balanceCents) ? Math.round(state.balanceCents) : 0,
    cofrinhoUpdatedAt: state.cofrinhoUpdatedAt || null,
    cdiAnnualRate: Number(state.cdiAnnualRate) || base.cdiAnnualRate,
    loanLimitCents: Number(state.loanLimitCents) || base.loanLimitCents,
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

function detectLegacyAccounts() {
  try {
    const found = Boolean(localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY));
    // Não lê nem envia senhas antigas: o cadastro precisa ser refeito no Supabase Auth.
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return found;
  } catch {
    return false;
  }
}

async function persistCurrentUserData() {
  if (!userProfile.email || !isSupabaseConfigured) return false;
  try {
    await updateRemoteProfile({
      ...userProfile,
      theme: currentTheme,
      displayMode: currentDisplayMode,
    });
    return true;
  } catch (error) {
    showToast(error.message || 'Não foi possível salvar o perfil.', true);
    return false;
  }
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
  return toCents(bankingState.balanceCents);
}

function createTransactionId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

async function runFinancialRpc(name, args = {}) {
  if (isFinancialOperationRunning) throw new Error('Aguarde a operação anterior terminar.');
  isFinancialOperationRunning = true;
  try {
    const result = await callSupabaseRpc(name, args);
    await refreshRemoteAccount();
    return result;
  } finally {
    isFinancialOperationRunning = false;
  }
}

async function addTransaction({ title, amountCents, type, category = 'Outros' }) {
  return runFinancialRpc('registrar_transacao', {
    p_titulo: title,
    p_valor_centavos: amountCents,
    p_tipo: type,
    p_categoria: category,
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
    subheading.textContent = '';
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

  renderEmailStatus({
    available: true,
    message: 'Formato válido. A disponibilidade será confirmada pelo Supabase Auth.',
  });
  return false;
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
  const email = document.getElementById('register-email').value.trim().toLowerCase();
  const password = document.getElementById('register-password').value;
  const confirmPassword = document.getElementById('register-confirm-password')?.value || '';

  if (!isValidName(name)) {
    showAuthFeedback('Digite seu nome completo (mínimo 3 letras).', 'error');
    return;
  }
  if (!isValidEmail(email)) {
    showAuthFeedback('Informe um e-mail válido, como nome@dominio.com.', 'error');
    return;
  }
  if (evaluatePasswordStrength(password) !== 'strong') {
    showAuthFeedback('Use uma senha segura: 8+ caracteres, maiúscula, número e símbolo.', 'error');
    return;
  }
  if (password !== confirmPassword) {
    checkPasswordMatch();
    showAuthFeedback('A confirmação de senha não corresponde à senha digitada.', 'error');
    return;
  }

  const submitButton = document.getElementById('btn-submit-register');
  if (submitButton) submitButton.disabled = true;
  try {
    const result = await signUpWithSupabase({ name, email, password });
    document.getElementById('register-form').reset();
    document.getElementById('password-strength-box')?.classList.add('hidden');
    document.getElementById('password-match-status')?.classList.add('hidden');
    if (result.session) {
      await loadUserSession(await fetchRemoteAccount());
      showToast(`Conta aberta! Bem-vindo(a), ${name.split(' ')[0]}!`);
    } else {
      switchAuthTab('login', email);
      showAuthFeedback('Cadastro criado. Confirme o e-mail enviado pelo Supabase e depois entre na sua conta.', 'warning');
    }
  } catch (error) {
    showAuthFeedback(error.message || 'Não foi possível criar a conta. Tente novamente.', 'error');
  } finally {
    if (submitButton) submitButton.disabled = false;
    document.getElementById('register-password').value = '';
    document.getElementById('register-confirm-password').value = '';
  }
}

async function handleLogin(event) {
  event.preventDefault();
  clearAuthFeedback();

  const email = document.getElementById('login-email').value.trim().toLowerCase();
  const password = document.getElementById('login-password').value;
  if (!isValidEmail(email)) {
    showAuthFeedback('Informe um e-mail válido para entrar.', 'error');
    return;
  }
  if (!password) {
    showAuthFeedback('Digite sua senha para continuar.', 'error');
    return;
  }

  const submitButton = event.submitter || document.querySelector('#login-form button[type="submit"]');
  if (submitButton) submitButton.disabled = true;
  try {
    await signInWithSupabase({ email, password });
    const account = await fetchRemoteAccount();
    await loadUserSession(account);
    showToast(`Bem-vindo(a), ${account.name.split(' ')[0]}!`);
  } catch (error) {
    showAuthFeedback(error.message || 'Não foi possível entrar. Tente novamente.', 'error');
  } finally {
    document.getElementById('login-password').value = '';
    if (submitButton) submitButton.disabled = false;
  }
}

async function handlePasswordRecovery() {
  const email = document.getElementById('login-email').value.trim().toLowerCase();
  if (!isValidEmail(email)) {
    showAuthFeedback('Digite seu e-mail no campo acima e toque novamente em “Esqueci minha senha”.', 'warning');
    return;
  }
  try {
    await requestPasswordRecovery(email);
    showAuthFeedback('Se o e-mail estiver cadastrado, você receberá um link seguro para redefinir a senha.', 'warning');
  } catch (error) {
    showAuthFeedback(error.message || 'Não foi possível solicitar a recuperação.', 'error');
  }
}

function applyRemoteAccount(account) {
  userProfile = {
    id: account.id,
    name: account.name,
    email: account.email,
    photoUrl: account.photoUrl || '',
    pixDailyLimitCents: account.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS,
  };
  transactions = (account.transactions || []).map(tx => ({ ...tx }));
  goals = (account.goals || []).map(goal => ({ ...goal }));
  investments = (account.investments || []).map(item => ({ ...item }));
  loans = (account.loans || []).map(item => ({ ...item }));
  installments = (account.installments || []).map(item => ({ ...item }));
  insurances = (account.insurances || []).map(item => ({ ...item }));
  cashbacks = (account.cashbacks || []).map(item => ({ ...item }));
  bankingState = normalizeBankingState(account.bankingState);
}

function renderFinancialUI() {
  syncBankingUI();
  updateSummaryUI();
  updatePixLimitUI();
  renderGoals();
  renderRecentTransactions();
  renderHistory();
  renderInvestments();
  renderLoans();
  renderInsurances();
  renderCashbacks();
  renderInstallments();
}

async function refreshRemoteAccount() {
  const account = await fetchRemoteAccount();
  applyRemoteAccount(account);
  renderFinancialUI();
  return account;
}

async function loadUserSession(account) {
  clearTimeout(updateExchangeQuotes._timeout);
  exchangeQuotesDirty = false;
  applyRemoteAccount(account);
  loadMonthlyBudget();
  if (account.theme) setTheme(account.theme, false);
  setDisplayMode(account.displayMode || 'light', false);
  syncProfileUI();
  renderFinancialUI();

  document.getElementById('screen-login').classList.add('hidden');
  document.getElementById('screens-container').classList.remove('hidden');
  document.getElementById('bottom-nav').classList.remove('hidden');
  document.getElementById('floating-ai-btn').classList.remove('hidden');
  switchScreen('home', { replaceHistory: true });
}

async function logout() {
  clearTimeout(persistDebounceTimeout);
  try {
    if (isSupabaseConfigured) await signOutFromSupabase();
  } catch (error) {
    showToast(error.message || 'Não foi possível encerrar a sessão remota.', true);
    return;
  }
  userProfile = { name: '', email: '', photoUrl: '', pixDailyLimitCents: DEFAULT_PIX_DAILY_LIMIT_CENTS };
  transactions = [];
  goals = [];
  investments = [];
  loans = [];
  installments = [];
  insurances = [];
  cashbacks = [];
  bankingState = getDefaultBankingState();
  monthlyBudgetCents = 0;
  activeAIResponse = null;
  clearTimeout(updateExchangeQuotes._timeout);
  exchangeQuotesDirty = false;

  closeQRScannerModal();
  toggleAIChat(false);
  resetAIChatUI();
  clearVorcaroIntentContext();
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
  const countEl = document.getElementById('saved-accounts-count');
  const panel = document.getElementById('saved-accounts-panel');
  if (countEl) countEl.textContent = '0';
  if (!panel) return;
  panel.textContent = '';
  const empty = document.createElement('div');
  empty.className = 'p-3 rounded-xl bg-white/70 border border-dashed border-slate-200 text-center space-y-2';
  const text = document.createElement('p');
  text.className = 'text-[11px] text-slate-500';
  text.textContent = legacyAccountsDetected
    ? 'Encontramos uma conta antiga neste aparelho. Por segurança, cadastre-se novamente; senhas antigas não foram lidas nem enviadas.'
    : 'As contas agora são protegidas pelo Supabase Auth. Entre ou crie uma conta acima.';
  empty.appendChild(text);
  if (legacyAccountsDetected) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'text-primary underline font-bold text-[11px]';
    button.textContent = 'Cadastrar novamente';
    button.addEventListener('click', () => switchAuthTab('register'));
    empty.appendChild(button);
  }
  panel.appendChild(empty);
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
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--primary').trim() || '#820AD1');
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
const modalReturnFocus = new Map();

function rememberModalTrigger(modalId) {
  const active = document.activeElement;
  if (active && active !== document.body && !active.closest?.(`#${modalId}`)) {
    modalReturnFocus.set(modalId, active);
  }
}

function restoreModalFocus(modalId) {
  const element = modalReturnFocus.get(modalId);
  modalReturnFocus.delete(modalId);
  if (element && document.contains(element)) {
    try {
      element.focus({ preventScroll: true });
    } catch {
      element.focus();
    }
  }
}

function getOpenModalElement() {
  return ['ai-chat-modal', 'qr-scanner-modal', 'investment-redeem-modal']
    .map(id => document.getElementById(id))
    .find(el => el && !el.classList.contains('hidden')) || null;
}

function closeModalById(modalId) {
  if (modalId === 'ai-chat-modal') toggleAIChat(false);
  else if (modalId === 'qr-scanner-modal') closeQRScannerModal();
  else if (modalId === 'investment-redeem-modal') closeInvestmentRedeemModal();
}

function setupAccessibility() {
  document.addEventListener('keydown', event => {
    const modal = getOpenModalElement();
    if (!modal) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModalById(modal.id);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function openQRScannerModal() {
  const modal = document.getElementById('qr-scanner-modal');
  if (!modal) return;
  rememberModalTrigger('qr-scanner-modal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  renderIcons();
  startRealCameraScan(false);
}

function closeQRScannerModal() {
  const modal = document.getElementById('qr-scanner-modal');
  const wasOpen = Boolean(modal && !modal.classList.contains('hidden'));
  qrSessionToken += 1;
  stopRealCameraScan();
  document.getElementById('qr-scanner-modal')?.classList.add('hidden');
  modal?.setAttribute('aria-hidden', 'true');
  if (wasOpen) restoreModalFocus('qr-scanner-modal');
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

async function handlePixCopiaCola(event) {
  event.preventDefault();
  const code = document.getElementById('pix-emv-code').value.trim();
  const recipient = document.getElementById('pix-cc-recipient').value.trim();
  const amountCents = parseAmountToCents(document.getElementById('pix-cc-amount').value);
  if (!code || !recipient) return showToast('Preencha o código Pix e o recebedor.', true);
  if (!Number.isFinite(amountCents) || amountCents <= 0) return showToast('Digite um valor válido maior que zero.', true);

  const parsed = parsePixPayload(code);
  const finalCents = parsed.valid && parsed.amountCents > 0 ? parsed.amountCents : amountCents;
  try {
    await addTransaction({
      title: `Pix QR / Copia e Cola: ${recipient}`,
      amountCents: finalCents,
      type: 'saida',
      category: 'Transferência',
    });
    const now = new Date();
    document.getElementById('receipt-amount').textContent = formatCents(finalCents);
    document.getElementById('receipt-recipient').textContent = recipient;
    document.getElementById('receipt-key').textContent = parsed.valid ? 'Pix Copia e Cola (BR Code validado)' : 'Pix Copia e Cola / EMV';
    document.getElementById('receipt-date').textContent = formatDateTimeBR(now);
    document.getElementById('transfer-receipt').classList.remove('hidden');
    document.getElementById('pix-emv-code').value = '';
    document.getElementById('pix-cc-amount').value = '';
    document.getElementById('pix-cc-info')?.classList.add('hidden');
    showToast(`Pix Copia e Cola de ${formatCents(finalCents)} pago!`);
  } catch (error) {
    showToast(error.message, true);
  }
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

async function simulateReceiveChargePix() {
  const amountCents = parseAmountToCents(document.getElementById('pix-charge-amount')?.value || '');
  const receivedCents = Number.isFinite(amountCents) && amountCents > 0 ? amountCents : 5000;
  try {
    await addTransaction({
      title: 'Pix Recebido via QR Code',
      amountCents: receivedCents,
      type: 'entrada',
      category: 'Transferência',
    });
    showToast(`Você recebeu ${formatCents(receivedCents)} via QR Code Pix!`);
  } catch (error) {
    showToast(error.message, true);
  }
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
    metaThemeColor.setAttribute('content', getComputedStyle(document.body).getPropertyValue('--primary').trim() || '#820AD1');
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
  const screens = ['home', 'transfer', 'add', 'exchange', 'services', 'investments', 'history', 'simulators', 'profile', 'mobile'];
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
  closeInvestmentRedeemModal();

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
  if (screenName === 'investments') {
    renderInvestments();
    renderInvestmentProducts('inv-invest-products-container');
  }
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
  if (tabName === 'investimentos') {
    renderInvestmentProducts('srv-invest-products-container');
  }
  syncBankingUI();
  renderIcons();
}

function syncBankingUI() {
  document.getElementById('home-cofrinho-summary').textContent = formatCents(bankingState.cofrinhoBalanceCents + bankingState.cofrinhoEarnedCents);
  document.getElementById('cofrinho-balance-display').textContent = formatCents(bankingState.cofrinhoBalanceCents + bankingState.cofrinhoEarnedCents);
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
  runFinancialRpc('operar_cofrinho', { p_acao: action === 'invest' ? 'aplicar' : 'resgatar', p_valor_centavos: amountCents })
    .then(() => {
      document.getElementById('cofrinho-amount').value = '';
      showToast(action === 'invest'
        ? `${formatCents(amountCents)} aplicado para render no Cofrinho!`
        : `${formatCents(amountCents)} resgatado para sua conta!`);
    })
    .catch(error => showToast(error.message, true));
}

async function simulateYieldNow(period = 'dia') {
  if (bankingState.cofrinhoBalanceCents <= 0) {
    showToast('Aplique algum valor no Cofrinho primeiro para simular o rendimento!', true);
    return;
  }
  try {
    const yieldCents = await runFinancialRpc('simular_cofrinho', { p_periodo: period });
    const label = { dia: '1 dia', mes: '1 mês', ano: '1 ano' }[period] || period;
    const currentTotal = bankingState.cofrinhoBalanceCents + bankingState.cofrinhoEarnedCents;
    const projectedTotal = currentTotal + Number(yieldCents || 0);
    showToast(
      `📈 Projeção ${label} (100% CDI):\n` +
      `Rendimento estimado: +${formatCents(Number(yieldCents) || 0)}\n` +
      `Saldo projetado no Cofrinho: ${formatCents(projectedTotal)}`,
      false
    );
  } catch (error) {
    showToast(error.message, true);
  }
}

async function handleCardCharge(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('card-charge-amount').value);
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    showToast('Digite um valor válido para a compra.', true);
    return;
  }
  try {
    await runFinancialRpc('comprar_cartao', { p_valor_centavos: amountCents });
    document.getElementById('card-charge-amount').value = '';
    showToast(`Compra de ${formatCents(amountCents)} lançada na fatura do cartão.`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function payCardInvoice() {
  if (bankingState.cardInvoiceCents <= 0) {
    showToast('Sua fatura já está zerada!');
    return;
  }
  try {
    await runFinancialRpc('pagar_fatura');
    showToast('Fatura paga com sucesso!');
  } catch (error) {
    showToast(error.message, true);
  }
}

async function parcelCardInvoice() {
  if (bankingState.cardInvoiceCents <= 0) {
    showToast('Sua fatura está zerada. Nada para parcelar!', true);
    return;
  }
  try {
    await runFinancialRpc('parcelar_fatura');
    showToast('Parcelamento criado: 1ª parcela paga e 2/3 e 3/3 registradas.');
  } catch (error) {
    showToast(error.message, true);
  }
}

function renderLoans() {
  const active = loans.filter(item => item.status === 'ativo');
  const container = document.getElementById('loans-list');
  if (container) {
    container.textContent = '';
    if (!active.length) {
      const empty = document.createElement('div');
      empty.className = 'p-4 rounded-2xl border border-dashed border-slate-200 text-center text-[11px] text-slate-500';
      empty.textContent = 'Nenhum empréstimo ativo.';
      container.appendChild(empty);
    }
    active.forEach(loan => {
      const projected = calculateInstallmentCents(loan.principalCents, loan.monthlyRate, loan.installmentCount);
      const card = document.createElement('div');
      card.className = 'bg-card theme-transition p-4 rounded-2xl shadow-xs space-y-2';
      card.innerHTML = `
        <div class="flex justify-between items-start gap-2">
          <div>
            <h4 class="text-xs font-bold text-slate-800">Crédito Pessoal • ${loan.installmentCount}x</h4>
            <p class="text-[10px] text-slate-500">Juros fictícios ${(Number(loan.monthlyRate) * 100).toFixed(1)}% a.m. • Parcela estimada ${formatCents(projected)}</p>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 shrink-0">Em aberto</span>
        </div>
        <p class="text-[11px] text-slate-600">Saldo devedor: <strong>${formatCents(loan.outstandingCents)}</strong></p>
        <button type="button" class="w-full py-2 rounded-xl bg-primary-light text-primary text-xs font-bold">Pagar / Quitar</button>`;
      card.querySelector('button').addEventListener('click', () => payLoan(loan.id));
      container.appendChild(card);
    });
    renderIcons();
  }
  const usedCents = active.reduce((total, loan) => total + loan.outstandingCents, 0);
  const display = document.getElementById('loan-limit-display');
  if (display) display.textContent = `${formatCents(Math.max(0, bankingState.loanLimitCents - usedCents))} disponíveis de ${formatCents(bankingState.loanLimitCents)}`;
}

function renderInsurances() {
  const container = document.getElementById('insurances-list');
  if (!container) return;
  const active = insurances.filter(item => item.status === 'ativo');
  container.textContent = '';
  if (!active.length) {
    const empty = document.createElement('div');
    empty.className = 'p-4 rounded-2xl border border-dashed border-slate-200 text-center text-[11px] text-slate-500';
    empty.textContent = 'Nenhum seguro ativo no momento.';
    container.appendChild(empty);
    return;
  }
  active.forEach(insurance => {
    const card = document.createElement('div');
    card.className = 'bg-card theme-transition p-4 rounded-2xl shadow-xs space-y-2';
    card.innerHTML = `
      <div class="flex justify-between items-start gap-2">
        <div>
          <h4 class="text-xs font-bold text-slate-800">${escapeHTML(insurance.name)}</h4>
          <p class="text-[10px] text-slate-500">${formatCents(insurance.monthlyPriceCents)}/mês • próxima cobrança ${escapeHTML(insurance.nextChargeAt ? formatDateTimeBR(insurance.nextChargeAt) : 'automática')}</p>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 shrink-0">Ativo</span>
      </div>
      <button type="button" class="w-full py-2 rounded-xl bg-rose-50 text-rose-600 text-xs font-bold">Cancelar</button>`;
    card.querySelector('button').addEventListener('click', () => cancelInsurance(insurance.id));
    container.appendChild(card);
  });
  renderIcons();
}

function renderCashbacks() {
  const available = cashbacks.filter(item => item.status === 'disponivel');
  const claimed = cashbacks.filter(item => item.status === 'resgatado');
  const container = document.getElementById('cashback-status-list');
  if (!container) return;
  container.textContent = '';
  const renderRow = item => {
    const card = document.createElement('div');
    card.className = 'bg-card theme-transition p-4 rounded-2xl shadow-xs flex items-center justify-between gap-3';
    const isClaimed = item.status === 'resgatado';
    card.innerHTML = `
      <div>
        <h3 class="text-xs font-bold text-slate-800">${escapeHTML(item.reward)}</h3>
        <p class="text-[11px] text-slate-500">${formatCents(item.amountCents)} • ${isClaimed ? 'já resgatado' : 'disponível'}</p>
      </div>
      <button type="button" ${isClaimed ? 'disabled' : ''}
        class="px-3 py-2 rounded-xl ${isClaimed ? 'bg-slate-100 text-slate-400' : 'bg-emerald-600 text-white'} text-xs font-bold shrink-0">
        ${isClaimed ? 'Resgatado' : 'Resgatar'}
      </button>`;
    if (!isClaimed) card.querySelector('button').addEventListener('click', () => claimCashbackReward(item.reward));
    container.appendChild(card);
  };
  if (!cashbacks.length) {
    const empty = document.createElement('div');
    empty.className = 'p-4 rounded-2xl border border-dashed border-slate-200 text-center text-[11px] text-slate-500';
    empty.textContent = 'Nenhuma recompensa cadastrada.';
    container.appendChild(empty);
    return;
  }
  available.forEach(renderRow);
  claimed.forEach(renderRow);
  renderIcons();
}

function renderInstallments() {
  const container = document.getElementById('installments-list');
  if (!container) return;
  const pending = installments.filter(item => item.status === 'pendente' && !item.loanId);
  container.textContent = '';
  if (!pending.length) {
    const empty = document.createElement('div');
    empty.className = 'p-3 rounded-xl bg-slate-50 text-center text-[11px] text-slate-500';
    empty.textContent = 'Nenhuma parcela de fatura pendente.';
    container.appendChild(empty);
    return;
  }
  pending.forEach(installment => {
    const row = document.createElement('div');
    row.className = 'p-3 rounded-xl bg-card-sec flex items-center justify-between gap-2';
    const due = installment.dueDate ? formatDateTimeBR(installment.dueDate).split(',')[0] : '';
    row.innerHTML = `
      <div>
        <p class="text-xs font-bold">Parcela ${installment.number}/${installment.total}</p>
        <p class="text-[10px] text-slate-500">Vence ${escapeHTML(due)}</p>
      </div>
      <button type="button" class="px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-bold">${formatCents(installment.amountCents)}</button>`;
    row.querySelector('button').addEventListener('click', () => payInstallment(installment.id));
    container.appendChild(row);
  });
  renderIcons();
}

async function payInstallment(id) {
  try {
    await runFinancialRpc('pagar_parcela', { p_parcela_id: id });
    showToast('Parcela paga com sucesso!');
  } catch (error) {
    showToast(error.message, true);
  }
}

// Renderiza produtos de investimento agrupados por banco (para abas de investimento)
function renderInvestmentProducts(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';

  INVESTMENT_BANKS.forEach(bank => {
    const products = getInvestmentProductsByBank(bank.slug);
    if (!products.length) return;

    const bankSection = document.createElement('div');
    bankSection.className = 'space-y-2';
    bankSection.innerHTML = `
      <h3 class="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">${escapeHTML(bank.name)}</h3>
      <div id="bank-products-${bank.slug}" class="space-y-2"></div>
    `;
    container.appendChild(bankSection);

    const productsContainer = bankSection.querySelector(`#bank-products-${bank.slug}`);
    products.forEach(product => {
      const typeLabels = {
        cdb: { label: 'Taxa Fixa', bg: 'bg-emerald-50', text: 'text-emerald-700' },
        tesouro: { label: 'Indexado', bg: 'bg-blue-50', text: 'text-blue-700' },
        fundo: { label: 'Variável', bg: 'bg-amber-50', text: 'text-amber-700' },
      };
      const typeInfo = typeLabels[product.type] || { label: product.type, bg: 'bg-slate-50', text: 'text-slate-700' };
      const minAmount = formatCents(product.minCents);

      const productEl = document.createElement('div');
      productEl.className = 'bg-card-sec theme-transition p-3 rounded-xl space-y-2 border border-slate-100';
      productEl.innerHTML = `
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-xs font-bold text-slate-800 flex items-center gap-1">${escapeHTML(product.name)}
              <span class="text-[9px] font-bold px-1.5 py-0.5 rounded ${typeInfo.bg} ${typeInfo.text} shrink-0">${typeInfo.label}</span>
            </h3>
            <p class="text-[10px] text-slate-500">${escapeHTML(product.rateLabel)} • Aplicação mínima: R$ ${minAmount}</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <label for="invest-amount-${product.slug}" class="text-xs font-semibold text-slate-500 shrink-0">Valor (R$)</label>
          <input type="number" id="invest-amount-${product.slug}" step="0.01" min="${product.minCents / 100}" placeholder="${minAmount}"
            class="w-28 px-3 py-2 rounded-xl bg-white text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary" />
          <button type="button" onclick="investProduct('${escapeHTML(product.name)}')"
            class="px-3 py-2 rounded-xl bg-primary text-white text-xs font-bold shrink-0 flex-1">
            Investir
          </button>
        </div>
      `;
      productsContainer.appendChild(productEl);
    });
  });

  renderIcons();
}

function getInvestmentProduct(name) {
  return INVESTMENT_PRODUCTS.find(product => product.name === name) || null;
}

async function investProduct(productName, amount) {
  const product = getInvestmentProduct(productName);
  let amountCents = Math.round(Number(amount) * 100);
  const input = document.getElementById(`invest-amount-${product?.slug || 'produto'}`);
  if (input) amountCents = parseAmountToCents(input.value);
  if (!product || !Number.isFinite(amountCents) || amountCents < product.minCents) {
    showToast(`Aplicação mínima em ${product?.name || productName}: ${formatCents(product?.minCents || 0)}.`, true);
    return;
  }
  try {
    await runFinancialRpc('investir', { p_produto: productName, p_valor_centavos: amountCents });
    if (input) input.value = '';
    showToast(`${formatCents(amountCents)} aplicados em ${productName}!`);
  } catch (error) {
    showToast(error.message, true);
  }
}

let currentRedeemInvestmentId = null;

function openInvestmentRedeemModal(investmentId) {
  const investment = investments.find(item => item.id === investmentId);
  if (!investment || investment.status !== 'ativo') return;
  currentRedeemInvestmentId = investmentId;

  const bank = investment.bank ? getInvestmentBank(investment.bank) : null;
  const productEl = document.getElementById('redeem-modal-product');
  const bankEl = document.getElementById('redeem-modal-bank');
  productEl.textContent = investment.product;
  if (bank && bankEl) {
    bankEl.textContent = bank.short;
    bankEl.style.background = `${bank.color}30`;
    bankEl.style.color = bank.darkColor;
    bankEl.classList.remove('hidden');
  } else if (bankEl) {
    bankEl.classList.add('hidden');
  }

  document.getElementById('redeem-invested').textContent = formatCents(investment.principalCents);
  document.getElementById('redeem-earnings').textContent = formatCents(investment.currentCents - investment.principalCents);
  document.getElementById('redeem-current').textContent = formatCents(investment.currentCents);
  document.getElementById('redeem-total-label').textContent = `TOTAL (${formatCents(investment.currentCents)})`;
  document.getElementById('redeem-partial-amount').value = '';
  document.getElementById('redeem-partial-amount').max = formatAmountForInput(investment.currentCents);
  document.getElementById('redeem-btn-partial').disabled = true;

  const modal = document.getElementById('investment-redeem-modal');
  rememberModalTrigger('investment-redeem-modal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
  renderIcons();
  setTimeout(() => document.getElementById('redeem-partial-amount').focus(), 100);
}

function closeInvestmentRedeemModal() {
  const modal = document.getElementById('investment-redeem-modal');
  const wasOpen = Boolean(modal && !modal.classList.contains('hidden'));
  currentRedeemInvestmentId = null;
  document.getElementById('investment-redeem-modal')?.classList.add('hidden');
  modal?.setAttribute('aria-hidden', 'true');
  if (wasOpen) restoreModalFocus('investment-redeem-modal');
}

function confirmRedeemInvestment(type) {
  if (!currentRedeemInvestmentId) return;
  const investment = investments.find(item => item.id === currentRedeemInvestmentId);
  if (!investment) return;

  let amountCents;
  if (type === 'total') {
    amountCents = investment.currentCents;
  } else {
    const input = document.getElementById('redeem-partial-amount');
    amountCents = parseAmountToCents(input.value);
    if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > investment.currentCents) {
      showToast('Valor de resgate inválido.', true);
      return;
    }
  }

  const investmentId = currentRedeemInvestmentId;
  closeInvestmentRedeemModal();

  runFinancialRpc('resgatar_investimento', {
    p_investimento_id: investmentId,
    p_valor_centavos: amountCents,
  })
    .then(() => {
      showToast(type === 'total'
        ? `Resgate total de ${formatCents(amountCents)} creditado na conta!`
        : `Resgate parcial de ${formatCents(amountCents)} creditado na conta!`);
    })
    .catch(error => showToast(error.message, true));
}

document.getElementById('redeem-partial-amount')?.addEventListener('input', function() {
  const btn = document.getElementById('redeem-btn-partial');
  const investment = investments.find(item => item.id === currentRedeemInvestmentId);
  if (investment && btn) {
    const amountCents = parseAmountToCents(this.value);
    btn.disabled = !Number.isFinite(amountCents) || amountCents <= 0 || amountCents > investment.currentCents;
  }
});

function renderInvestments() {
  const container = document.getElementById('investments-portfolio-list');
  const investedDisplay = document.getElementById('inv-summary-invested');
  const currentDisplay = document.getElementById('inv-summary-current');
  const profitDisplay = document.getElementById('inv-summary-profit');
  if (investedDisplay || currentDisplay || profitDisplay) {
    const invested = investments.reduce((total, item) => total + item.principalCents, 0);
    const current = investments.reduce((total, item) => total + item.currentCents, 0);
    const profit = current - invested;
    if (investedDisplay) investedDisplay.textContent = formatCents(invested);
    if (currentDisplay) currentDisplay.textContent = formatCents(current);
    if (profitDisplay) {
      profitDisplay.textContent = `${profit >= 0 ? '+' : '-'} ${formatCents(Math.abs(profit))}`;
      profitDisplay.classList.toggle('text-emerald-300', profit >= 0);
      profitDisplay.classList.toggle('text-rose-300', profit < 0);
    }
  }
  if (!container) return;
  container.textContent = '';
  const active = investments.filter(item => item.status === 'ativo');
  if (!active.length) {
    const empty = document.createElement('div');
    empty.className = 'p-4 rounded-2xl border border-dashed border-slate-200 text-center text-[11px] text-slate-500';
    empty.textContent = 'Você ainda não tem investimentos ativos. Escolha um produto acima.';
    container.appendChild(empty);
    return;
  }
  active.forEach(item => {
    const profit = item.currentCents - item.principalCents;
    const product = getInvestmentProduct(item.product);
    const bank = item.bank ? getInvestmentBank(item.bank) : null;
    const card = document.createElement('div');
    card.className = 'bg-card theme-transition p-4 rounded-2xl shadow-xs space-y-2';
    card.innerHTML = `
      <div class="flex items-start justify-between gap-2">
        <div>
          <h4 class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            ${escapeHTML(item.product)}
            ${bank ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full" style="background:${bank.color}20; color:${bank.darkColor}">${escapeHTML(bank.short)}</span>` : ''}
          </h4>
          <p class="text-[10px] text-slate-500">Desde ${escapeHTML(formatDateTimeBR(item.investedAt))} • ${(Number(item.annualRate) * 100).toFixed(1)}% a.a. (fictícia)</p>
        </div>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary-light text-primary shrink-0">Ativo</span>
      </div>
      <div class="grid grid-cols-3 gap-2 text-center">
        <div><p class="text-[9px] text-slate-400 font-bold uppercase">Aplicado</p><p class="text-[11px] font-bold">${formatCents(item.principalCents)}</p></div>
        <div><p class="text-[9px] text-slate-400 font-bold uppercase">Atual</p><p class="text-[11px] font-bold">${formatCents(item.currentCents)}</p></div>
        <div><p class="text-[9px] text-slate-400 font-bold uppercase">Resultado</p><p class="text-[11px] font-bold ${profit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${profit >= 0 ? '+' : '-'}${formatCents(Math.abs(profit))}</p></div>
      </div>
      ${renderInvestmentChart(item)}
      <button type="button" data-redeem="${escapeHTML(item.id)}" class="w-full py-2 rounded-xl bg-primary-light text-primary text-xs font-bold">Resgatar</button>
    `;
    card.querySelector('button').addEventListener('click', () => openInvestmentRedeemModal(item.id));
    container.appendChild(card);
  });
  renderIcons();
}

function renderInvestmentChart(investment) {
  const points = [];
  const investedAt = new Date(investment.investedAt);
  const updatedAt = new Date(investment.updatedAt || Date.now());
  const elapsedDays = Math.max(0, Math.floor((updatedAt - investedAt) / (24 * 60 * 60 * 1000)));
  const days = Math.min(180, elapsedDays || 1);
  for (let day = 0; day <= days; day += 1) {
    points.push(calculateInvestmentGrowth(
      investment.product,
      investment.principalCents,
      day,
      bankingState.cdiAnnualRate,
    ));
  }
  const max = Math.max(...points, investment.principalCents);
  const min = Math.min(...points);
  const range = Math.max(1, max - min);
  const coords = points.map((value, index) => {
    const x = points.length > 1 ? (index / (points.length - 1)) * 100 : 0;
    const y = 100 - ((value - min) / range) * 100;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
  const positive = investment.currentCents >= investment.principalCents;
  const color = positive ? '#059669' : '#e11d48';
  return `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="w-full h-16 rounded-xl bg-slate-50" aria-label="Evolução do investimento">
      <polyline points="${coords}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" />
    </svg>`;
}

async function claimCashbackReward(rewardName) {
  try {
    const credited = await runFinancialRpc('resgatar_cashback', { p_recompensa: rewardName });
    showToast(`Cashback de ${formatCents(Number(credited) || 0)} creditado: ${rewardName}!`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function handlePayBoleto(event) {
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
  try {
    await addTransaction({ title: `Boleto: ${desc}`, amountCents, type: 'saida' });
    document.getElementById('boleto-desc').value = '';
    document.getElementById('boleto-amount').value = '';
    showToast(`Boleto "${desc}" de ${formatCents(amountCents)} pago!`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function handleLoanRequest(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('loan-amount').value);
  const installmentCount = Number(document.getElementById('loan-installments').value) || 1;
  if (!Number.isFinite(amountCents) || amountCents < 1000) {
    showToast('O empréstimo mínimo é R$ 10,00.', true);
    return;
  }
  if (![1, 2, 3, 6, 9, 12].includes(installmentCount)) {
    showToast('Escolha 1, 2, 3, 6, 9 ou 12 parcelas.', true);
    return;
  }
  try {
    await runFinancialRpc('contratar_emprestimo', {
      p_valor_centavos: amountCents,
      p_numero_parcelas: installmentCount,
    });
    document.getElementById('loan-amount').value = '';
    showToast('Empréstimo contratado e creditado na conta!');
  } catch (error) {
    showToast(error.message, true);
  }
}

async function payLoan(id) {
  const loan = loans.find(item => item.id === id);
  if (!loan || loan.status !== 'ativo') return;
  const answer = window.prompt(
    `Pagamento do empréstimo. Saldo devedor: ${formatCents(loan.outstandingCents)}.\nDigite TUDO para quitar ou um valor em R$ para pagamento parcial:`,
    'TUDO'
  );
  if (answer === null) return;
  const normalized = answer.trim().toUpperCase();
  const amountCents = normalized === 'TUDO' ? loan.outstandingCents : parseAmountToCents(answer);
  if (!Number.isFinite(amountCents) || amountCents <= 0 || amountCents > loan.outstandingCents) {
    showToast('Valor de pagamento inválido.', true);
    return;
  }
  try {
    await runFinancialRpc('pagar_emprestimo', { p_emprestimo_id: id, p_valor_centavos: amountCents });
    showToast(normalized === 'TUDO' ? 'Empréstimo quitado com sucesso!' : 'Pagamento registrado no empréstimo.');
  } catch (error) {
    showToast(error.message, true);
  }
}

async function hireInsurance(name, monthlyPrice) {
  const priceCents = Math.round(Number(monthlyPrice) * 100);
  if (!window.confirm(`Contratar ${name} por ${formatCents(priceCents)} por mês? A 1ª mensalidade será debitada agora.`)) return;
  try {
    await runFinancialRpc('contratar_seguro', { p_nome: name, p_preco_mensal_centavos: priceCents });
    showToast(`${name} ativado (${formatCents(priceCents)}/mês).`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function cancelInsurance(id) {
  const insurance = insurances.find(item => item.id === id);
  if (!insurance || insurance.status !== 'ativo') return;
  if (!window.confirm(`Cancelar ${insurance.name}?`)) return;
  try {
    await callSupabaseRpc('cancelar_seguro', { p_seguro_id: id });
    await refreshRemoteAccount();
    showToast('Seguro cancelado.');
  } catch (error) {
    showToast(error.message, true);
  }
}

let persistDebounceTimeout = null;
let exchangeQuotesDirty = false;

function persistDebounced() {
  clearTimeout(persistDebounceTimeout);
  persistDebounceTimeout = setTimeout(() => persistCurrentUserData(), 500);
}

function flushPendingPersist() {
  clearTimeout(persistDebounceTimeout);
  if (userProfile.email) persistCurrentUserData();
}

function setExchangeQuoteStatus(message, isError = false) {
  const status = document.getElementById('exchange-quote-status');
  if (!status) return;
  status.textContent = message;
  status.classList.toggle('text-rose-600', isError);
  status.classList.toggle('text-slate-500', !isError);
}

async function updateExchangeQuotes() {
  const usdCents = parseAmountToCents(document.getElementById('quote-usd-input').value);
  const eurCents = parseAmountToCents(document.getElementById('quote-eur-input').value);
  if (!Number.isFinite(usdCents) || usdCents <= 0 || !Number.isFinite(eurCents) || eurCents <= 0) {
    setExchangeQuoteStatus('Informe duas cotações maiores que zero. A última cotação válida foi mantida.', true);
    return;
  }

  bankingState.quoteUSDCents = usdCents;
  bankingState.quoteEURCents = eurCents;
  exchangeQuotesDirty = true;
  document.getElementById('home-usd-quote').textContent = `USD: ${formatCents(usdCents)}`;
  document.getElementById('home-eur-quote').textContent = `EUR: ${formatCents(eurCents)}`;
  setExchangeQuoteStatus('Cotação manual. Os campos continuam disponíveis se a API estiver offline.');
  updateExchangePreview();

  clearTimeout(updateExchangeQuotes._timeout);
  updateExchangeQuotes._timeout = setTimeout(async () => {
    try {
      await callSupabaseRpc('atualizar_cotacoes', {
        p_usd_centavos: usdCents,
        p_eur_centavos: eurCents,
      });
      if (bankingState.quoteUSDCents === usdCents && bankingState.quoteEURCents === eurCents) {
        exchangeQuotesDirty = false;
        setExchangeQuoteStatus('Cotação manual salva nesta conta.');
      }
    } catch (error) {
      setExchangeQuoteStatus('Cotação alterada nesta tela, mas não foi possível salvá-la.', true);
      showToast(error.message, true);
    }
  }, 700);
}

async function fetchRealExchangeRates() {
  const btn = document.getElementById('btn-fetch-rates');
  clearTimeout(updateExchangeQuotes._timeout);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="refresh-cw" class="w-4 h-4 animate-spin"></i> Buscando...';
    renderIcons();
  }
  setExchangeQuoteStatus('Consultando fontes públicas de câmbio...');

  try {
    const quotes = await fetchExchangeQuotes();
    const { quoteUSDCents, quoteEURCents } = quotes;
    bankingState.quoteUSDCents = quoteUSDCents;
    bankingState.quoteEURCents = quoteEURCents;
    exchangeQuotesDirty = true;
    document.getElementById('quote-usd-input').value = formatAmountForInput(quoteUSDCents);
    document.getElementById('quote-eur-input').value = formatAmountForInput(quoteEURCents);
    document.getElementById('home-usd-quote').textContent = `USD: ${formatCents(quoteUSDCents)}`;
    document.getElementById('home-eur-quote').textContent = `EUR: ${formatCents(quoteEURCents)}`;
    updateExchangePreview();
    setExchangeQuoteStatus(`Referência ${quotes.source} • consultada em ${formatDateTimeBR(quotes.fetchedAt)}.`);

    try {
      await callSupabaseRpc('atualizar_cotacoes', {
        p_usd_centavos: quoteUSDCents,
        p_eur_centavos: quoteEURCents,
      });
      if (bankingState.quoteUSDCents === quoteUSDCents && bankingState.quoteEURCents === quoteEURCents) {
        exchangeQuotesDirty = false;
      }
      showToast(`Cotações atualizadas: USD ${formatCents(quoteUSDCents)}, EUR ${formatCents(quoteEURCents)}.`);
    } catch (error) {
      setExchangeQuoteStatus(`Referência ${quotes.source} aplicada nesta tela, mas não salva na conta.`, true);
      showToast(`Cotação obtida, mas não foi possível salvá-la: ${error.message}`, true);
    }
  } catch (error) {
    setExchangeQuoteStatus('Fontes indisponíveis. A última cotação foi mantida; edite os campos manualmente.', true);
    showToast(error.message, true);
    console.warn('[Câmbio] Erro ao buscar cotações:', error);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="refresh-cw" class="w-4 h-4"></i> Buscar cotações reais';
      renderIcons();
    }
  }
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
  const side = document.getElementById('exchange-side').value;
  const foreignCents = parseAmountToCents(document.getElementById('exchange-foreign-amount').value);
  const quoteCents = currency === 'EUR' ? bankingState.quoteEURCents : bankingState.quoteUSDCents;
  const totalCents = Number.isFinite(foreignCents) && foreignCents > 0
    ? convertForeignToBrlCents(foreignCents, quoteCents, side)
    : 0;
  document.getElementById('exchange-brl-preview').textContent = formatCents(totalCents);
}

async function handleExchangeOperation(event) {
  event.preventDefault();
  const currency = document.getElementById('exchange-currency').value;
  const side = document.getElementById('exchange-side').value;
  const foreignCents = parseAmountToCents(document.getElementById('exchange-foreign-amount').value);
  if (!Number.isFinite(foreignCents) || foreignCents <= 0) {
    showToast('Digite uma quantidade válida em moeda estrangeira.', true);
    return;
  }
  const quoteCents = currency === 'EUR' ? bankingState.quoteEURCents : bankingState.quoteUSDCents;
  const formattedForeign = formatForeignCents(foreignCents, currency);

  // O RPC compara a cotação da tela com a persistida; sincroniza antes de operar.
  if (exchangeQuotesDirty) {
    clearTimeout(updateExchangeQuotes._timeout);
    try {
      await callSupabaseRpc('atualizar_cotacoes', {
        p_usd_centavos: bankingState.quoteUSDCents,
        p_eur_centavos: bankingState.quoteEURCents,
      });
      exchangeQuotesDirty = false;
      setExchangeQuoteStatus('Cotação sincronizada com a conta.');
    } catch (error) {
      setExchangeQuoteStatus('Não foi possível sincronizar a cotação. Revise os campos e tente novamente.', true);
      showToast(error.message, true);
      return;
    }
  }

  try {
    const brlCents = await runFinancialRpc('operar_cambio', {
      p_moeda: currency,
      p_lado: side === 'buy' ? 'comprar' : 'vender',
      p_quantidade_estrangeira_centavos: foreignCents,
      p_cotacao_centavos: quoteCents,
    });
    document.getElementById('exchange-foreign-amount').value = '';
    showToast(side === 'buy'
      ? `Você comprou ${formattedForeign} por ${formatCents(Number(brlCents))}!`
      : `Você vendeu ${formattedForeign} e recebeu ${formatCents(Number(brlCents))}!`);
  } catch (error) {
    showToast(error.message, true);
  }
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

async function handleTransfer(event) {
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

  try {
    await addTransaction({
      title: `Pix para ${recipient}${note ? ` (${note})` : ''}`,
      amountCents,
      type: 'saida',
      category: 'Transferência',
    });

    const now = new Date();
    const dateLabel = formatDateTimeBR(now);
    document.getElementById('receipt-amount').textContent = formatCents(amountCents);
    document.getElementById('receipt-recipient').textContent = recipient;
    document.getElementById('receipt-key').textContent = pixKey;
    document.getElementById('receipt-date').textContent = dateLabel;
    document.getElementById('transfer-receipt').classList.remove('hidden');

    document.getElementById('transfer-amount').value = '';
    document.getElementById('transfer-recipient').value = '';
    document.getElementById('transfer-pix-key').value = '';
    document.getElementById('transfer-note').value = '';
    showToast(`Pix de ${formatCents(amountCents)} enviado pelo Banco Vorcaro!`);
  } catch (error) {
    showToast(error.message, true);
  }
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

  document.getElementById('balance-display').textContent = isBalanceHidden ? '••••••' : formatCents(getCurrentBalanceCents());
  document.getElementById('income-display').textContent = isBalanceHidden ? '••••' : formatCents(totalIncomeCents);
  document.getElementById('expense-display').textContent = isBalanceHidden ? '••••' : formatCents(totalExpenseCents);
  renderMonthInsights();
}

function getBudgetStorageKey() {
  return `banco_vorcaro_budget_v1:${String(userProfile.email || 'anon').toLowerCase()}`;
}

function loadMonthlyBudget() {
  try {
    const raw = localStorage.getItem(getBudgetStorageKey());
    monthlyBudgetCents = Math.max(0, Math.round(Number(raw) || 0));
  } catch {
    monthlyBudgetCents = 0;
  }
  syncBudgetInput();
}

function syncBudgetInput() {
  const input = document.getElementById('budget-input');
  if (input && document.activeElement !== input) {
    input.value = monthlyBudgetCents > 0 ? formatAmountForInput(monthlyBudgetCents) : '';
  }
  renderBudgetProgress();
}

function saveMonthlyBudget(event) {
  event?.preventDefault?.();
  const input = document.getElementById('budget-input');
  const raw = String(input?.value || '').trim();
  const cents = raw ? parseAmountToCents(raw) : 0;
  if (!Number.isFinite(cents) || cents < 0) {
    showToast('Informe um valor válido para o orçamento mensal.', true);
    return;
  }
  monthlyBudgetCents = Math.round(cents);
  try {
    if (monthlyBudgetCents > 0) localStorage.setItem(getBudgetStorageKey(), String(monthlyBudgetCents));
    else localStorage.removeItem(getBudgetStorageKey());
  } catch {
    // Sem localStorage o orçamento vale apenas para a sessão atual.
  }
  syncBudgetInput();
  renderMonthInsights();
  showToast(monthlyBudgetCents > 0
    ? `Orçamento mensal de ${formatCents(monthlyBudgetCents)} salvo neste aparelho.`
    : 'Orçamento mensal removido.');
}

function renderBudgetProgress(summary = summarizeMonth(transactions, new Date())) {
  const bar = document.getElementById('budget-progress-bar');
  const text = document.getElementById('budget-progress-text');
  if (!bar || !text) return;
  if (monthlyBudgetCents <= 0) {
    bar.style.width = '0%';
    bar.className = 'h-full rounded-full bg-primary theme-transition transition-all duration-500';
    text.textContent = 'Defina um orçamento mensal para acompanhar seus gastos.';
    return;
  }
  const percent = Math.min(150, Math.round((summary.expenseCents / monthlyBudgetCents) * 100));
  const remainingCents = monthlyBudgetCents - summary.expenseCents;
  bar.style.width = `${Math.min(100, percent)}%`;
  bar.className = `h-full rounded-full transition-all duration-500 ${percent > 100 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`;
  text.textContent = remainingCents >= 0
    ? `Você usou ${percent}% do orçamento — restam ${formatCents(remainingCents)} neste mês.`
    : `Você passou do orçamento em ${formatCents(Math.abs(remainingCents))} (${percent}% usado).`;
}

function renderHomeAlerts() {
  const section = document.getElementById('home-alerts-section');
  const list = document.getElementById('home-alerts-list');
  if (!section || !list) return;
  const alerts = buildFinancialAlerts({
    installments,
    insurances,
    transactions,
    bankingState,
    now: new Date(),
  });
  if (!alerts.length) {
    section.classList.add('hidden');
    list.innerHTML = '';
    return;
  }
  const styles = {
    danger: 'border-rose-200 bg-rose-50 text-rose-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    info: 'border-sky-200 bg-sky-50 text-sky-800',
  };
  section.classList.remove('hidden');
  list.innerHTML = alerts.slice(0, 4).map(alert => {
    const style = styles[alert.level] || styles.info;
    return `
      <div class="p-3 rounded-2xl border ${style} flex items-start gap-2.5">
        <i data-lucide="${escapeHTML(alert.icon)}" class="w-4 h-4 shrink-0 mt-0.5"></i>
        <div class="min-w-0">
          <p class="text-[11px] font-bold leading-snug">${escapeHTML(alert.title)}</p>
          <p class="text-[10px] leading-relaxed opacity-90 mt-0.5">${escapeHTML(alert.message)}</p>
        </div>
      </div>
    `;
  }).join('');
  renderIcons();
}

function renderMonthInsights() {
  const summary = summarizeMonth(transactions, new Date());
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const signedCents = cents => `${cents >= 0 ? '+' : '-'}${formatCents(Math.abs(cents))}`;

  setText('home-month-income', formatCents(summary.incomeCents));
  setText('home-month-expense', formatCents(summary.expenseCents));
  setText('home-month-result', `Resultado: ${signedCents(summary.resultCents)}`);

  const parts = [];
  if (summary.expenseChangePercent !== null) {
    const direction = summary.expenseChangePercent >= 0 ? 'aumentaram' : 'diminuíram';
    parts.push(`As saídas ${direction} ${Math.abs(summary.expenseChangePercent)}% em relação ao mês anterior.`);
  } else if (summary.expenseCents > 0) {
    parts.push('Este é o primeiro mês com gastos registrados.');
  } else {
    parts.push('Nenhum gasto registrado neste mês até agora.');
  }
  setText('home-month-comparison', parts.join(' '));

  const categoryEl = document.getElementById('home-category-insights');
  if (categoryEl) {
    categoryEl.textContent = '';
    if (!summary.byCategory.length) {
      const empty = document.createElement('p');
      empty.className = 'text-[10px] text-slate-400';
      empty.textContent = 'Sem gastos categorizados neste mês.';
      categoryEl.appendChild(empty);
    } else {
      summary.byCategory.slice(0, 4).forEach(item => {
        const row = document.createElement('div');
        row.innerHTML = `
          <div class="flex items-center justify-between text-[10px] font-semibold text-slate-600">
            <span>${escapeHTML(item.category)}</span>
            <span>${formatCents(item.cents)} • ${item.percent}%</span>
          </div>
          <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
            <div class="h-full bg-primary rounded-full" style="width: ${Math.min(100, Math.max(2, item.percent))}%"></div>
          </div>
        `;
        categoryEl.appendChild(row);
      });
    }
  }

  renderBudgetProgress(summary);
  renderHomeAlerts();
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

async function addGoalProgress(goalId, amountCents = 10000) {
  const goal = goals.find(item => item.id === goalId);
  if (!goal) return;
  const remainingCents = goal.targetCents - goal.currentCents;
  if (remainingCents <= 0) {
    showToast('Esta meta já foi concluída!', true);
    return;
  }
  const depositCents = Math.min(amountCents, remainingCents);
  try {
    await runFinancialRpc('aportar_meta', { p_meta_id: goalId, p_valor_centavos: depositCents });
    showToast(`+ ${formatCents(depositCents)} guardado em "${goal.title}"!`);
  } catch (error) {
    showToast(error.message, true);
  }
}

async function promptCreateGoal() {
  if (!userProfile.email) {
    showToast('Entre na conta para criar metas.', true);
    return;
  }
  const titleInput = window.prompt('Nome da nova meta (ex.: Viagem dos sonhos):');
  if (titleInput === null) return;
  const title = titleInput.trim();
  if (title.length < 2) {
    showToast('Informe um nome de meta com pelo menos 2 caracteres.', true);
    return;
  }
  const targetInput = window.prompt('Valor alvo da meta em R$ (ex.: 1500,00):', '1000,00');
  if (targetInput === null) return;
  const targetCents = parseAmountToCents(targetInput);
  if (!Number.isFinite(targetCents) || targetCents <= 0) {
    showToast('Informe um valor alvo válido maior que zero.', true);
    return;
  }
  try {
    await callSupabaseRpc('criar_meta', {
      p_titulo: title.slice(0, 120),
      p_valor_alvo_centavos: Math.round(targetCents),
      p_icone: 'target',
    });
    await refreshRemoteAccount();
    showToast(`Meta "${title}" criada com sucesso!`);
  } catch (error) {
    showToast(error.message, true);
  }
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
  historyFilter = ['todas', 'entrada', 'saida'].includes(filter) ? filter : 'todas';
  historyVisibleCount = 10;
  updateFilterPillsUI();
  renderHistory();
}

function setHistoryPeriod(period) {
  historyPeriod = ['tudo', '7d', '30d', 'mes'].includes(period) ? period : 'tudo';
  historyVisibleCount = 10;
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

function updateHistoryPeriodPillsUI() {
  ['tudo', '7d', '30d', 'mes'].forEach(period => {
    const btn = document.getElementById(`history-period-${period}`);
    if (!btn) return;
    btn.className = period === historyPeriod
      ? 'period-pill px-3 py-1.5 rounded-full text-[11px] font-bold bg-primary text-white shadow-xs transition shrink-0'
      : 'period-pill px-3 py-1.5 rounded-full text-[11px] font-bold bg-card text-slate-600 hover:bg-slate-100 transition shrink-0';
  });
}

function getFilteredHistoryTransactions() {
  const searchInput = document.getElementById('search-input');
  return filterTransactions(transactions, {
    type: historyFilter,
    search: searchInput ? searchInput.value : '',
    period: historyPeriod,
    now: new Date(),
  });
}

function renderHistory() {
  const container = document.getElementById('full-history-list');
  const badge = document.getElementById('history-count-badge');
  if (!container || !badge) return;
  updateFilterPillsUI();
  updateHistoryPeriodPillsUI();

  const filtered = getFilteredHistoryTransactions();
  badge.textContent = `${filtered.length} ${filtered.length === 1 ? 'item' : 'itens'}`;
  container.textContent = '';

  const loadMoreWrap = document.getElementById('history-load-more-wrap');
  const loadMoreBtn = document.getElementById('history-load-more-btn');

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'p-8 text-center';
    empty.innerHTML = `
      <p class="text-sm font-semibold text-slate-600">Nenhuma movimentação encontrada</p>
      <p class="text-xs text-slate-400 mt-1">Seu extrato está vazio ou sem resultados para os filtros escolhidos.</p>
    `;
    container.appendChild(empty);
    loadMoreWrap?.classList.add('hidden');
    return;
  }

  const groups = groupTransactionsByMonth(filtered);
  let remaining = Math.max(1, historyVisibleCount);
  let rendered = 0;

  for (const group of groups) {
    if (remaining <= 0) break;
    const items = group.items.slice(0, remaining);
    remaining -= items.length;

    const header = document.createElement('div');
    header.className = 'px-3.5 py-2.5 bg-card-sec theme-transition flex items-center justify-between gap-2 flex-wrap';
    header.innerHTML = `
      <span class="text-[11px] font-bold uppercase tracking-wider text-slate-500">${escapeHTML(group.label)}</span>
      <span class="text-[10px] font-semibold text-slate-400">+${formatCents(group.incomeCents)} • -${formatCents(group.expenseCents)}</span>
    `;
    container.appendChild(header);

    items.forEach(tx => {
      const row = createTransactionRow(tx, true);
      row.classList.add('border-b', 'border-slate-100');
      container.appendChild(row);
    });
    rendered += items.length;
  }

  const remainingCount = Math.max(0, filtered.length - rendered);
  if (loadMoreWrap && loadMoreBtn) {
    loadMoreWrap.classList.toggle('hidden', remainingCount <= 0);
    loadMoreBtn.textContent = remainingCount > 0
      ? `Carregar mais movimentações (${remainingCount} restantes)`
      : 'Carregar mais movimentações';
  }
  renderIcons();
}

function loadMoreHistory() {
  historyVisibleCount += 10;
  renderHistory();
}

function exportHistoryCsv() {
  const filtered = getFilteredHistoryTransactions();
  if (!filtered.length) {
    showToast('Não há movimentações para exportar com os filtros atuais.', true);
    return;
  }
  const csv = transactionsToCsv(filtered);
  const blob = new Blob([`\ufeff${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `extrato-vorcaro-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`${filtered.length} ${filtered.length === 1 ? 'lançamento exportado' : 'lançamentos exportados'} em CSV.`);
}

async function deleteTransaction(id) {
  try {
    await callSupabaseRpc('excluir_transacao', { p_transacao_id: id });
    await refreshRemoteAccount();
    showToast('Lançamento removido do extrato.');
  } catch (error) {
    showToast(error.message, true);
  }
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

async function handleAddTransaction(event) {
  event.preventDefault();
  const amountCents = parseAmountToCents(document.getElementById('input-amount').value);
  const title = document.getElementById('input-title').value.trim();
  if (!title) return showToast('Informe uma descrição para o lançamento.', true);
  if (!Number.isFinite(amountCents) || amountCents <= 0) return showToast('Digite um valor válido maior que zero.', true);
  if (selectedType === 'saida' && amountCents > getCurrentBalanceCents()) return showToast('Saldo insuficiente para esta despesa!', true);

  try {
    await addTransaction({ title, amountCents, type: selectedType, category: selectedCategory });
    document.getElementById('input-amount').value = '';
    document.getElementById('input-title').value = '';
    showToast(`${selectedType === 'entrada' ? 'Depósito' : 'Despesa'} registrado(a) no Banco Vorcaro!`);
    switchScreen('home');
  } catch (error) {
    showToast(error.message, true);
  }
}

async function resetDemoData() {
  if (!userProfile.email) return showToast('Entre na conta para resetar os dados.', true);
  if (!window.confirm('Resetar todas as transações, metas e produtos desta conta de demonstração?')) return;
  try {
    await callSupabaseRpc('resetar_conta');
    await refreshRemoteAccount();
    showToast('Dados de demonstração resetados.');
  } catch (error) {
    showToast(error.message, true);
  }
}

function runSimulator(event, type = 'compound') {
  event?.preventDefault?.();
  const readCents = id => parseAmountToCents(document.getElementById(id)?.value || '');
  const readNumber = id => Number(String(document.getElementById(id)?.value ?? '').replace(',', '.'));
  const output = id => document.getElementById(id);

  try {
    if (type === 'compound') {
      const result = simulateCompoundInterest({
        initialCents: readCents('sim-compound-initial') || 0,
        monthlyCents: readCents('sim-compound-monthly') || 0,
        annualRate: readNumber('sim-compound-rate') / 100,
        months: readNumber('sim-compound-months'),
      });
      const el = output('sim-compound-result');
      if (el) el.innerHTML = `
        <div class="p-3 rounded-xl bg-card-sec space-y-1">
          <p>Em <strong>${result.months} meses</strong> você terá <strong class="text-primary">${formatCents(result.finalCents)}</strong>.</p>
          <p>Total investido: ${formatCents(result.investedCents)}</p>
          <p>Juros compostos: <strong class="text-emerald-600">${formatCents(result.interestCents)}</strong></p>
        </div>
      `;
      return result;
    }
    if (type === 'loan') {
      const result = simulateLoan({
        principalCents: readCents('sim-loan-amount') || 0,
        monthlyRate: readNumber('sim-loan-rate') / 100,
        months: readNumber('sim-loan-months'),
        system: output('sim-loan-system')?.value === 'sac' ? 'sac' : 'price',
      });
      const el = output('sim-loan-result');
      if (el) el.innerHTML = `
        <div class="p-3 rounded-xl bg-card-sec space-y-1">
          <p>Sistema <strong>${result.system === 'sac' ? 'SAC' : 'PRICE'}</strong> em <strong>${result.months}x</strong>.</p>
          <p>${result.firstInstallmentCents === result.lastInstallmentCents
            ? `Parcela fixa: <strong class="text-primary">${formatCents(result.firstInstallmentCents)}</strong>`
            : `1ª parcela: <strong class="text-primary">${formatCents(result.firstInstallmentCents)}</strong> • última: ${formatCents(result.lastInstallmentCents)}`}</p>
          <p>Total pago: ${formatCents(result.totalCents)} • Juros: <strong class="text-rose-600">${formatCents(result.interestCents)}</strong></p>
        </div>
      `;
      return result;
    }
    if (type === 'retirement') {
      const result = projectRetirement({
        currentAge: readNumber('sim-ret-age'),
        retirementAge: readNumber('sim-ret-target'),
        monthlyCents: readCents('sim-ret-monthly') || 0,
        annualRate: readNumber('sim-ret-rate') / 100,
      });
      const el = output('sim-ret-result');
      if (el) el.innerHTML = `
        <div class="p-3 rounded-xl bg-card-sec space-y-1">
          <p>Dos <strong>${result.currentAge}</strong> aos <strong>${result.retirementAge}</strong> anos (${result.years} anos, ${result.months} meses).</p>
          <p>Patrimônio projetado: <strong class="text-primary">${formatCents(result.finalCents)}</strong></p>
          <p>Total aportado: ${formatCents(result.investedCents)} • Juros: <strong class="text-emerald-600">${formatCents(result.interestCents)}</strong></p>
        </div>
      `;
      return result;
    }
    if (type === 'compare') {
      const ranked = compareInvestmentProducts({
        principalCents: readCents('sim-compare-amount') || 0,
        months: readNumber('sim-compare-months'),
        cdiAnnualRate: Number(bankingState.cdiAnnualRate) || 0.10,
      });
      const el = output('sim-compare-result');
      if (el) {
        el.innerHTML = `
          <div class="space-y-2">
            ${ranked.slice(0, 8).map((item, index) => `
              <div class="p-2.5 rounded-xl bg-card-sec flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <p class="text-[11px] font-bold text-slate-700 truncate">${index + 1}. ${escapeHTML(item.name)}</p>
                  <p class="text-[10px] text-slate-500">${escapeHTML(item.bank)} • ${escapeHTML(item.rateLabel)}</p>
                </div>
                <div class="text-right shrink-0">
                  <p class="text-[11px] font-extrabold text-primary">${formatCents(item.finalCents)}</p>
                  <p class="text-[10px] text-emerald-600">+${formatCents(item.profitCents)}</p>
                </div>
              </div>
            `).join('')}
            <p class="text-[10px] text-slate-400">Mostrando os ${Math.min(8, ranked.length)} melhores de ${ranked.length} produtos para o prazo informado.</p>
          </div>
        `;
      }
      return ranked;
    }
  } catch (error) {
    showToast(error.message || 'Não foi possível concluir a simulação.', true);
    return null;
  }
  return null;
}

function exportAccountBackup() {
  if (!userProfile.email) {
    showToast('Entre na conta para exportar seus dados.', true);
    return;
  }
  const payload = {
    app: 'Banco Vorcaro',
    exportedAt: new Date().toISOString(),
    disclaimer: 'Simulação educacional — nenhum valor é real. O arquivo não contém senhas nem tokens.',
    profile: {
      name: userProfile.name,
      email: userProfile.email,
      pixDailyLimitCents: userProfile.pixDailyLimitCents,
    },
    settings: {
      theme: currentTheme,
      displayMode: currentDisplayMode,
      monthlyBudgetCents,
    },
    bankingState,
    transactions,
    goals,
    investments,
    loans,
    installments,
    insurances,
    cashbacks,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `backup-vorcaro-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Backup dos seus dados exportado em JSON.');
}

function toggleAIChat(open) {
  const modal = document.getElementById('ai-chat-modal');
  if (!modal) return;
  const shouldOpen = Boolean(open);
  const wasHidden = modal.classList.contains('hidden');
  if (shouldOpen && wasHidden) rememberModalTrigger('ai-chat-modal');
  modal.classList.toggle('hidden', !shouldOpen);
  modal.setAttribute('aria-hidden', shouldOpen ? 'false' : 'true');
  document.getElementById('floating-ai-btn')?.setAttribute('aria-expanded', String(shouldOpen));
  if (shouldOpen) {
    renderIcons();
    setTimeout(() => document.getElementById('ai-chat-input')?.focus(), 150);
  } else if (!wasHidden) {
    restoreModalFocus('ai-chat-modal');
  }
}

function sendQuickAIQuestion(questionText) {
  document.getElementById('ai-chat-input').value = questionText;
  handleAIChatSubmit(new Event('submit', { cancelable: true }));
}

function startAIVoiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    showToast('Reconhecimento de voz não está disponível neste navegador. Digite sua pergunta.', true);
    return;
  }
  if (aiVoiceRecognition) {
    try { aiVoiceRecognition.stop(); } catch { /* noop */ }
    aiVoiceRecognition = null;
    return;
  }
  const recognition = new Recognition();
  recognition.lang = 'pt-BR';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  const voiceBtn = document.getElementById('ai-voice-btn');

  recognition.onstart = () => {
    aiVoiceRecognition = recognition;
    voiceBtn?.classList.add('bg-primary', 'text-white', 'animate-pulse');
    showToast('Ouvindo... Fale sua pergunta para a Vorcaro IA.');
  };
  recognition.onresult = event => {
    const transcript = String(event.results?.[0]?.[0]?.transcript || '').trim();
    if (transcript) {
      const input = document.getElementById('ai-chat-input');
      if (input) {
        input.value = transcript;
        input.focus();
      }
      showToast('Pergunta capturada por voz! Revise e envie.');
    }
  };
  recognition.onerror = event => {
    if (event?.error !== 'aborted') {
      showToast('Não foi possível capturar o áudio. Tente novamente ou digite sua pergunta.', true);
    }
  };
  recognition.onend = () => {
    aiVoiceRecognition = null;
    voiceBtn?.classList.remove('bg-primary', 'text-white', 'animate-pulse');
  };

  try {
    recognition.start();
  } catch {
    aiVoiceRecognition = null;
    showToast('Não foi possível iniciar o reconhecimento de voz.', true);
  }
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
    const rawText = String(text ?? '');
    wrapper.innerHTML = `
      <div class="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
        <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
      </div>
      <div class="flex flex-col gap-1.5 max-w-[85%]">
        <div class="bg-white border border-slate-200/80 rounded-2xl rounded-tl-xs px-3.5 py-2.5 text-xs text-slate-700 shadow-2xs leading-relaxed">
          ${formatted}
        </div>
        <div class="flex items-center gap-1.5 pl-0.5">
          <button type="button" data-ai-action="copy" aria-label="Copiar resposta da IA"
            class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-500 hover:text-primary hover:border-primary flex items-center gap-1 transition">
            <i data-lucide="copy" class="w-3 h-3"></i> Copiar
          </button>
          <button type="button" data-ai-action="up" aria-label="Resposta útil"
            class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-emerald-600 hover:border-emerald-300 flex items-center gap-1 transition">
            <i data-lucide="thumbs-up" class="w-3 h-3"></i>
          </button>
          <button type="button" data-ai-action="down" aria-label="Resposta não foi útil"
            class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-300 flex items-center gap-1 transition">
            <i data-lucide="thumbs-down" class="w-3 h-3"></i>
          </button>
        </div>
      </div>
    `;
    const actionBar = wrapper.querySelector('[data-ai-action="copy"]')?.parentElement;
    wrapper.querySelector('[data-ai-action="copy"]')?.addEventListener('click', () => {
      copyTextToClipboard(rawText, 'Resposta copiada!');
    });
    wrapper.querySelectorAll('[data-ai-action="up"], [data-ai-action="down"]').forEach(button => {
      button.addEventListener('click', () => {
        const action = button.getAttribute('data-ai-action');
        actionBar?.querySelectorAll('[data-ai-action]').forEach(btn => {
          if (btn === button) return;
          btn.classList.remove('bg-emerald-50', 'text-emerald-600', 'border-emerald-300', 'bg-rose-50', 'text-rose-600', 'border-rose-300');
        });
        button.classList.remove('bg-emerald-50', 'text-emerald-600', 'border-emerald-300', 'bg-rose-50', 'text-rose-600', 'border-rose-300');
        if (action === 'up') {
          button.classList.add('bg-emerald-50', 'text-emerald-600', 'border-emerald-300');
          showToast('Obrigado pelo feedback! 💜');
        } else {
          button.classList.add('bg-rose-50', 'text-rose-600', 'border-rose-300');
          showToast('Obrigado por avisar. Tente reformular a pergunta.');
        }
      });
    });
  }

  container.appendChild(wrapper);
  container.scrollTop = container.scrollHeight;
  renderIcons();
}

function showAITypingIndicator() {
  const container = document.getElementById('ai-chat-messages');
  const typing = document.createElement('div');
  typing.id = 'ai-typing-indicator';
  typing.setAttribute('role', 'status');
  typing.setAttribute('aria-live', 'polite');
  typing.setAttribute('aria-label', 'Vorcaro IA está digitando');
  typing.className = 'flex items-start gap-2.5';
  typing.innerHTML = `
    <div class="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
      <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
    </div>
    <div class="bg-primary-light rounded-2xl rounded-tl-xs px-4 py-3 flex items-center gap-1.5">
      <span class="typing-dot w-1.5 h-1.5 rounded-full bg-primary"></span>
      <span class="typing-dot w-1.5 h-1.5 rounded-full bg-primary"></span>
      <span class="typing-dot w-1.5 h-1.5 rounded-full bg-primary"></span>
    </div>
  `;
  container.appendChild(typing);
  container.scrollTop = container.scrollHeight;
  renderIcons();
}

function removeAITypingIndicator() {
  document.getElementById('ai-typing-indicator')?.remove();
}

function getCurrentAIContractScreen() {
  // A tela de serviços depende da aba ativa (Cofrinho, Cartão, Boletos...).
  if (currentScreen === 'services') {
    const visiblePanel = document.querySelector('[id^="srv-panel-"]:not(.hidden)');
    const tab = visiblePanel ? visiblePanel.id.replace('srv-panel-', '') : '';
    const serviceMap = {
      cofrinho: 'cofrinho',
      cartao: 'cartao',
      boleto: 'boletos',
      emprestimo: 'emprestimo',
      seguros: 'seguros',
      investimentos: 'investimentos',
      cashback: 'home',
    };
    return serviceMap[tab] || 'home';
  }
  // Tela dedicada de investimentos
  if (currentScreen === 'investments') return 'investimentos';
  // Demais telas do app são mapeadas pelo contrato (js/ai-contract.js).
  return currentScreen;
}

function buildVorcaroAIContext() {
  const isLogged = Boolean(userProfile.email);
  const context = {
    isLogged,
    currentScreen: getCurrentAIContractScreen(),
    now: new Date().toISOString(),
    // Cotações públicas ficam disponíveis tanto no login quanto na conta.
    quoteUSDCents: bankingState.quoteUSDCents,
    quoteEURCents: bankingState.quoteEURCents,
    formatCents,
    formatForeignCents,
  };

  if (isLogged) {
    context.userName = userProfile.name;
    context.balanceCents = getCurrentBalanceCents();
    context.cofrinhoBalanceCents = bankingState.cofrinhoBalanceCents;
    context.cofrinhoEarnedCents = bankingState.cofrinhoEarnedCents;
    context.walletUSDCents = bankingState.walletUSDCents;
    context.walletEURCents = bankingState.walletEURCents;
    context.cardInvoiceCents = bankingState.cardInvoiceCents;
    context.pixDailyLimitCents = userProfile.pixDailyLimitCents || DEFAULT_PIX_DAILY_LIMIT_CENTS;
    context.usedPixTodayCents = getUsedPixTodayCents();
    context.goals = goals;
    context.transactions = transactions;
    context.investments = investments;
    context.loans = loans;
    context.installments = installments;
    context.insurances = insurances;
    context.cashbacks = cashbacks;
  }

  return context;
}

// Executor seguro das ações da IA: apenas navegação, por toque do cliente.
function navigateFromAI(screen) {
  toggleAIChat(false);
  switch (screen) {
    case 'extrato':
      switchScreen('history');
      break;
    case 'pix':
      openPixTab('transfer');
      break;
    case 'cofrinho':
      openServicesTab('cofrinho');
      break;
    case 'cambio':
      switchScreen('exchange');
      break;
    case 'cartao':
      openServicesTab('cartao');
      break;
    case 'boletos':
      openServicesTab('boleto');
      break;
    case 'emprestimo':
      openServicesTab('emprestimo');
      break;
    case 'seguros':
      openServicesTab('seguros');
      break;
    case 'investimentos':
      openServicesTab('investimentos');
      break;
    case 'metas':
      switchScreen('home');
      setTimeout(() => document.getElementById('goals-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
      break;
    case 'perfil':
      switchScreen('profile');
      break;
    case 'instalar':
      switchScreen('mobile');
      break;
    case 'simuladores':
      switchScreen('simulators');
      break;
    case 'home':
    default:
      switchScreen('home');
  }
}

function renderAIResponseControls(response) {
  const container = document.getElementById('ai-chat-controls');
  if (!container) return;

  container.innerHTML = '';
  const suggestions = Array.isArray(response.suggestions) ? response.suggestions : [];
  const actions = Array.isArray(response.actions) ? response.actions : [];
  container.classList.toggle('hidden', suggestions.length === 0 && actions.length === 0);

  actions.forEach(action => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'px-3 py-1.5 rounded-full bg-primary text-white text-[11px] font-bold flex items-center gap-1 shrink-0 hover:opacity-90 active:scale-95 transition';
    button.innerHTML = `<i data-lucide="arrow-right" class="w-3 h-3"></i> ${escapeHTML(AI_SCREEN_LABELS[action.screen] || 'Abrir')}`;
    button.addEventListener('click', () => navigateFromAI(action.screen));
    container.appendChild(button);
  });

  suggestions.forEach(suggestion => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'px-3 py-1.5 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-700 hover:border-primary hover:text-primary shrink-0 transition';
    button.textContent = suggestion;
    button.addEventListener('click', () => {
      document.getElementById('ai-chat-input').value = suggestion;
      handleAIChatSubmit(new Event('submit', { cancelable: true }));
    });
    container.appendChild(button);
  });

  renderIcons();
}

// Limpa conversa e memória da IA (usado no logout e na troca de conta).
function resetAIChatUI() {
  vorcaroAI.reset();
  activeAIResponse = null;
  if (aiVoiceRecognition) {
    try { aiVoiceRecognition.stop(); } catch { /* noop */ }
    aiVoiceRecognition = null;
  }
  const container = document.getElementById('ai-chat-messages');
  if (container) {
    container.innerHTML = `
      <div class="flex items-start gap-2.5">
        <div class="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0 mt-0.5">
          <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
        </div>
        <div class="bg-white border border-slate-200/80 rounded-2xl rounded-tl-xs px-3.5 py-2.5 text-xs text-slate-700 shadow-2xs max-w-[85%] leading-relaxed">
          Olá! Eu sou a <strong>Vorcaro IA</strong> 💜 Posso ajudar com <strong>saldo, Pix, Cofrinho, câmbio, cartão, boletos, empréstimo, seguros, metas e segurança</strong>. O Banco Vorcaro é uma simulação educacional e, por segurança, <strong>nunca peço sua senha</strong>. Como posso ajudar?
        </div>
      </div>`;
  }
  const controls = document.getElementById('ai-chat-controls');
  if (controls) {
    controls.innerHTML = '';
    controls.classList.add('hidden');
  }
  renderIcons();
}

// Tempo mínimo que o indicador de "processando" (3 pontinhos) fica visível,
// para que a animação seja percebida mesmo quando a resposta local é instantânea.
const AI_TYPING_MIN_MS = 900;

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function handleAIChatSubmit(event) {
  event?.preventDefault?.();
  if (isAITyping) return;
  const input = document.getElementById('ai-chat-input');
  const question = input.value.trim();
  if (!question) return;

  // Nunca exibimos nem enviamos o valor bruto de um dado sensível digitado.
  const safeQuestion = containsSensitiveAIData(question) ? '[mensagem ocultada por segurança]' : question;

  input.value = '';
  appendAIChatMessage(safeQuestion, true);
  isAITyping = true;
  showAITypingIndicator();

  const startedAt = Date.now();

  let response = null;
  try {
    response = await vorcaroAI.ask(question, buildVorcaroAIContext());
  } catch {
    response = null;
  }

  // Garante que os pontinhos de "processando" apareçam por tempo perceptível.
  const elapsed = Date.now() - startedAt;
  if (elapsed < AI_TYPING_MIN_MS) {
    await wait(AI_TYPING_MIN_MS - elapsed);
  }

  removeAITypingIndicator();
  activeAIResponse = response;
  if (response) {
    appendAIChatMessage(response.reply, false);
    renderAIResponseControls(response);
  } else {
    appendAIChatMessage('Não consegui responder agora. Pode reformular a pergunta? 😊', false);
  }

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

  const moneySelectors = [
    '#input-amount', '#transfer-amount', '#cofrinho-amount', '#card-charge-amount',
    '#pix-cc-amount', '#boleto-amount', '#loan-amount', '#exchange-foreign-amount',
    '#redeem-partial-amount', '#budget-input', '#sim-compound-initial', '#sim-compound-monthly',
    '#sim-loan-amount', '#sim-ret-monthly', '#sim-compare-amount',
  ];
  moneySelectors.forEach(selector => {
    document.querySelectorAll(selector).forEach(input => {
      input.addEventListener('blur', () => {
        const raw = String(input.value || '').trim();
        if (!raw) return;
        const cents = parseAmountToCents(raw);
        if (Number.isFinite(cents) && cents > 0) {
          input.value = (cents / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
      });
    });
  });
}

function setupBackNavigation() {
  window.addEventListener('popstate', event => {
    if (!userProfile.email) {
      currentScreen = 'login';
      return;
    }
    const screen = event.state?.screen;
    if (screen && screen !== currentScreen) {
      const screens = ['home', 'transfer', 'add', 'exchange', 'services', 'investments', 'history', 'simulators', 'profile', 'mobile'];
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
  let hadController = Boolean(navigator.serviceWorker.controller);
  let reloadingForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (reloadingForUpdate) return;
    reloadingForUpdate = true;
    showToast('Nova versão do Banco Vorcaro aplicada. Atualizando...');
    setTimeout(() => window.location.reload(), 600);
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href).then(registration => {
      const notifyUpdate = () => {
        if (navigator.serviceWorker.controller) {
          showToast('Nova versão disponível. Ela será aplicada ao recarregar o app.');
        }
      };
      if (registration.waiting) notifyUpdate();
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed') notifyUpdate();
        });
      });
    }).catch(() => {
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
window.navigateFromAI = navigateFromAI;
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
window.openInvestmentRedeemModal = openInvestmentRedeemModal;
window.closeInvestmentRedeemModal = closeInvestmentRedeemModal;
window.confirmRedeemInvestment = confirmRedeemInvestment;
window.fetchRealExchangeRates = fetchRealExchangeRates;
window.promptCreateGoal = promptCreateGoal;
window.setHistoryPeriod = setHistoryPeriod;
window.exportHistoryCsv = exportHistoryCsv;
window.loadMoreHistory = loadMoreHistory;
window.runSimulator = runSimulator;
window.exportAccountBackup = exportAccountBackup;
window.startAIVoiceInput = startAIVoiceInput;
window.saveMonthlyBudget = saveMonthlyBudget;

window.addEventListener('DOMContentLoaded', async () => {
  legacyAccountsDetected = detectLegacyAccounts();
  setDisplayMode('light', false);
  renderSavedAccountsList();
  if (legacyAccountsDetected) {
    showAuthFeedback('Encontramos uma conta antiga neste aparelho. Cadastre-se novamente para migrar ao Supabase Auth; senhas antigas não foram lidas nem enviadas.', 'warning', 'Criar conta agora', () => switchAuthTab('register'));
  }
  if (!isSupabaseConfigured) {
    showAuthFeedback(getSupabaseConfigError(), 'error');
  }
  syncBankingUI();
  updateSummaryUI();
  updatePixLimitUI();
  renderGoals();
  renderRecentTransactions();
  renderCategorySelector();
  renderHistory();
  setupInputEnhancements();
  setupAccessibility();
  setupInstallPrompt();
  setupBackNavigation();
  registerServiceWorker();
  setupDataSafetyNet();
  applyMobileViewportFixes();
  history.replaceState({ screen: 'login' }, '', '#login');
  renderIcons();
  await updateNativeStatusBar();

  onSupabaseAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      switchAuthTab('login');
      showAuthFeedback('Defina uma nova senha segura no link do e-mail. Se o Supabase exigir confirmação, use “Esqueci minha senha” novamente.', 'warning');
    }
  });

  try {
    const session = await getSupabaseSession();
    if (session?.user) {
      await loadUserSession(await fetchRemoteAccount());
    }
  } catch (error) {
    showAuthFeedback(error.message || 'Não foi possível restaurar sua sessão. Entre novamente.', 'error');
  }

  if (window.Capacitor?.isNativePlatform()) {
    try {
      const { SplashScreen } = await import('@capacitor/splash-screen');
      await SplashScreen.hide();
    } catch {
      // Sem splash plugin.
    }
  }
});
