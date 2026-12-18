import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = String(import.meta.env?.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = String(import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

// Somente a chave pública anon é usada no navegador. service_role jamais entra no bundle.
export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getSupabaseConfigError() {
  return 'Supabase não configurado. Copie .env.example para .env e informe VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY.';
}

function requireSupabase() {
  if (!supabase) throw new Error(getSupabaseConfigError());
  return supabase;
}

function translateDatabaseError(error) {
  const message = String(error?.message || error || 'Não foi possível concluir a operação.');
  const translations = [
    [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
    [/user already registered/i, 'Este e-mail já está cadastrado. Faça login ou recupere sua senha.'],
    [/saldo insuficiente/i, 'Saldo insuficiente para esta operação.'],
    [/duplicate key|já contratado|ja contratado/i, 'Este item já foi contratado ou resgatado.'],
    [/row-level security/i, 'Sua sessão não tem permissão para acessar estes dados. Entre novamente.'],
  ];
  const translated = translations.find(([pattern]) => pattern.test(message));
  return new Error(translated ? translated[1] : message);
}

async function unwrap(promise) {
  const { data, error } = await promise;
  if (error) throw translateDatabaseError(error);
  return data;
}

export async function signUpWithSupabase({ name, email, password }) {
  const client = requireSupabase();
  return unwrap(client.auth.signUp({
    email,
    password,
    options: {
      data: { nome: name, name },
      emailRedirectTo: globalThis.location?.origin || undefined,
    },
  }));
}

export async function signInWithSupabase({ email, password }) {
  return unwrap(requireSupabase().auth.signInWithPassword({ email, password }));
}

export async function signOutFromSupabase() {
  return unwrap(requireSupabase().auth.signOut());
}

export async function getSupabaseSession() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw translateDatabaseError(error);
  return data.session;
}

export async function requestPasswordRecovery(email) {
  const redirectTo = globalThis.location
    ? `${globalThis.location.origin}${globalThis.location.pathname}#login`
    : undefined;
  return unwrap(requireSupabase().auth.resetPasswordForEmail(email, { redirectTo }));
}

export async function updateSupabaseEmail(email) {
  return unwrap(requireSupabase().auth.updateUser({ email }));
}

export function onSupabaseAuthStateChange(callback) {
  if (!supabase) return { data: { subscription: { unsubscribe() {} } } };
  return supabase.auth.onAuthStateChange((event, session) => {
    // Não aguardar consultas dentro do callback evita bloqueio no lock interno do Auth.
    setTimeout(() => callback(event, session), 0);
  });
}

export async function callSupabaseRpc(name, args = {}) {
  const data = await unwrap(requireSupabase().rpc(name, args));
  return data;
}

export async function updateRemoteProfile(profile) {
  const session = await getSupabaseSession();
  if (!session?.user?.id) throw new Error('Sua sessão expirou. Entre novamente.');
  const payload = {
    nome: profile.name,
    foto_url: profile.photoUrl || '',
    tema: profile.theme,
    modo: profile.displayMode,
    limite_pix_centavos: profile.pixDailyLimitCents,
  };
  return unwrap(requireSupabase()
    .from('perfis')
    .update(payload)
    .eq('usuario_id', session.user.id));
}

function cents(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : 0;
}

function mapTransaction(row) {
  return {
    id: row.id,
    title: row.titulo,
    amountCents: cents(row.valor_centavos),
    type: row.tipo,
    category: row.categoria || 'Outros',
    createdAt: row.criado_em,
    date: row.criado_em,
  };
}

function mapGoal(row) {
  return {
    id: row.id,
    title: row.titulo,
    currentCents: cents(row.valor_atual_centavos),
    targetCents: cents(row.valor_alvo_centavos),
    icon: row.icone || 'target',
  };
}

function mapInvestment(row) {
  return {
    id: row.id,
    bank: row.banco,
    product: row.produto,
    principalCents: cents(row.valor_aplicado_centavos),
    currentCents: cents(row.valor_atual_centavos),
    earningsCents: cents(row.rendimento_centavos),
    annualRate: Number(row.taxa_anual) || 0,
    investedAt: row.aplicado_em,
    updatedAt: row.atualizado_em,
    status: row.status,
  };
}

function mapLoan(row) {
  return {
    id: row.id,
    principalCents: cents(row.principal_centavos ?? row.valor_principal_centavos),
    outstandingCents: cents(row.saldo_devedor_centavos),
    monthlyRate: Number(row.taxa_mensal) || 0,
    installmentCount: Number(row.total_parcelas ?? row.numero_parcelas) || 0,
    installmentCents: cents(row.valor_parcela_centavos),
    createdAt: row.criado_em,
    status: row.status,
  };
}

function mapInstallment(row) {
  return {
    id: row.id,
    loanId: row.emprestimo_id,
    number: Number(row.numero),
    total: Number(row.total ?? row.total_parcelas),
    amountCents: cents(row.valor_centavos),
    dueDate: row.vencimento,
    paidAt: row.paga_em,
    status: row.status,
  };
}

export function mapRemoteAccount({ profile, account, transactionRows, goalRows, investmentRows, loanRows, installmentRows, insuranceRows, cashbackRows }, session) {
  const bankingState = {
    balanceCents: cents(account?.saldo_centavos),
    cofrinhoBalanceCents: cents(account?.cofrinho_centavos),
    cofrinhoEarnedCents: cents(account?.cofrinho_rendimento_centavos),
    cofrinhoUpdatedAt: account?.cofrinho_atualizado_em,
    cdiAnnualRate: Number(account?.cdi_anual) || 0.10,
    walletUSDCents: cents(account?.carteira_usd_centavos),
    walletEURCents: cents(account?.carteira_eur_centavos),
    quoteUSDCents: cents(account?.cotacao_usd_centavos) || 545,
    quoteEURCents: cents(account?.cotacao_eur_centavos) || 590,
    cardInvoiceCents: cents(account?.fatura_cartao_centavos),
    loanLimitCents: cents(account?.limite_emprestimo_centavos) || 500000,
  };
  return {
    id: session.user.id,
    name: profile?.nome || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Cliente',
    email: session.user.email || profile?.email || '',
    photoUrl: profile?.foto_url || '',
    pixDailyLimitCents: cents(profile?.limite_pix_centavos) || 500000,
    theme: ['nubank', 'inter', 'itau'].includes(profile?.tema) ? profile.tema : 'nubank',
    displayMode: profile?.modo === 'dark' ? 'dark' : 'light',
    transactions: (transactionRows || []).filter(row => !row.excluida).map(mapTransaction),
    goals: (goalRows || []).map(mapGoal),
    bankingState,
    investments: (investmentRows || []).map(mapInvestment),
    loans: (loanRows || []).map(mapLoan),
    installments: (installmentRows || []).map(mapInstallment),
    insurances: (insuranceRows || []).map(row => ({
      id: row.id,
      name: row.nome,
      monthlyPriceCents: cents(row.preco_mensal_centavos),
      nextChargeAt: row.proxima_cobranca_em ?? row.proxima_cobranca,
      createdAt: row.criado_em,
      canceledAt: row.cancelado_em,
      status: row.status,
    })),
    cashbacks: (cashbackRows || []).map(row => ({
      id: row.id,
      reward: row.recompensa,
      amountCents: cents(row.valor_centavos),
      claimedAt: row.resgatado_em,
      status: row.status,
    })),
  };
}

export async function fetchRemoteAccount() {
  const client = requireSupabase();
  const session = await getSupabaseSession();
  if (!session?.user?.id) throw new Error('Sua sessão expirou. Entre novamente.');
  const userId = session.user.id;

  // Estas rotinas são determinísticas e protegidas por auth.uid(); não transferem dinheiro entre usuários.
  await Promise.allSettled([
    client.rpc('atualizar_investimentos'),
    client.rpc('cobrar_seguros_mensais'),
  ]);

  const [profile, account, transactionRows, goalRows, investmentRows, loanRows, installmentRows, insuranceRows, cashbackRows] = await Promise.all([
    unwrap(client.from('perfis').select('*').eq('usuario_id', userId).single()),
    unwrap(client.from('contas').select('*').eq('usuario_id', userId).single()),
    unwrap(client.from('transacoes').select('*').eq('usuario_id', userId).eq('excluida', false).order('criado_em', { ascending: false }).limit(1000)),
    unwrap(client.from('metas').select('*').eq('usuario_id', userId).order('criado_em', { ascending: true })),
    unwrap(client.from('investimentos').select('*').eq('usuario_id', userId).order('aplicado_em', { ascending: false })),
    unwrap(client.from('emprestimos').select('*').eq('usuario_id', userId).order('criado_em', { ascending: false })),
    unwrap(client.from('parcelas').select('*').eq('usuario_id', userId).order('vencimento', { ascending: true })),
    unwrap(client.from('seguros').select('*').eq('usuario_id', userId).order('criado_em', { ascending: false })),
    unwrap(client.from('cashbacks').select('*').eq('usuario_id', userId).order('criado_em', { ascending: true })),
  ]);

  return mapRemoteAccount({ profile, account, transactionRows, goalRows, investmentRows, loanRows, installmentRows, insuranceRows, cashbackRows }, session);
}
