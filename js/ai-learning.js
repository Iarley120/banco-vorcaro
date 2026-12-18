import { containsSensitiveAIData, isVorcaroPromptInjection } from './ai-contract.js';
import { callSupabaseRpc, getSupabaseSession, isSupabaseConfigured } from './database.js';

/**
 * Cria o registrador das dúvidas que chegaram ao fallback da IA.
 * A identidade nunca é recebida do chamador: o RPC usa auth.uid() no Supabase.
 */
export function createVorcaroFallbackRegistrar({
  configured = isSupabaseConfigured,
  getSession = getSupabaseSession,
  rpc = callSupabaseRpc,
} = {}) {
  return async input => {
    const question = String(input ?? '').trim();

    // Repete os bloqueios na fronteira de persistência como defesa em profundidade.
    if (!configured || !question || containsSensitiveAIData(question) || isVorcaroPromptInjection(question)) {
      return false;
    }

    const session = await getSession();
    if (!session?.user?.id) return false;

    await rpc('registrar_pergunta_ia', { p_pergunta: question.slice(0, 1000) });
    return true;
  };
}
