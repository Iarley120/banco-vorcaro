import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapRemoteAccount } from '../js/database.js';

function createRemoteAccount() {
  return {
    profile: {
      nome: 'Cliente Teste',
      foto_url: '',
      tema: 'nubank',
      modo: 'light',
      limite_pix_centavos: 500000,
    },
    account: {
      saldo_centavos: 10000,
      cofrinho_centavos: 0,
      cofrinho_rendimento_centavos: 0,
      cotacao_usd_centavos: 500,
      cotacao_eur_centavos: 550,
      limite_emprestimo_centavos: 500000,
    },
    transactionRows: [
      {
        id: 'visivel',
        titulo: 'Depósito',
        valor_centavos: 10000,
        tipo: 'entrada',
        categoria: 'Outros',
        excluida: false,
      },
      {
        id: 'excluida',
        titulo: 'Lançamento removido',
        valor_centavos: 100,
        tipo: 'saida',
        categoria: 'Outros',
        excluida: true,
      },
    ],
    goalRows: [],
    investmentRows: [],
    loanRows: [],
    installmentRows: [],
    insuranceRows: [
      {
        id: 'seguro-1',
        nome: 'Pix & Celular',
        preco_mensal_centavos: 1490,
        proxima_cobranca_em: '2027-01-16',
        status: 'ativo',
      },
    ],
    cashbackRows: [],
  };
}

const session = {
  user: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'cliente@example.com',
    user_metadata: {},
  },
};

test('usa a coluna real do Supabase para a próxima cobrança do seguro', () => {
  const account = mapRemoteAccount(createRemoteAccount(), session);
  assert.equal(account.insurances[0].nextChargeAt, '2027-01-16');
});

test('não devolve transações removidas logicamente para o extrato', () => {
  const account = mapRemoteAccount(createRemoteAccount(), session);
  assert.deepEqual(account.transactions.map(transaction => transaction.id), ['visivel']);
});
