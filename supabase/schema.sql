

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.perfis (
    usuario_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nome text NOT NULL DEFAULT 'Estudante'
        CHECK (char_length(btrim(nome)) BETWEEN 1 AND 120),
    email text CHECK (email IS NULL OR char_length(email) <= 320),
    foto_url text CHECK (foto_url IS NULL OR char_length(foto_url) <= 2048),
    tema text NOT NULL DEFAULT 'nubank' CHECK (tema IN ('nubank', 'inter', 'itau')),
    modo text NOT NULL DEFAULT 'light' CHECK (modo IN ('light', 'dark')),
    limite_pix_centavos bigint NOT NULL DEFAULT 500000
        CHECK (limite_pix_centavos BETWEEN 50000 AND 500000),
    criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contas (
    usuario_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    saldo_centavos bigint NOT NULL DEFAULT 0
        CHECK (saldo_centavos BETWEEN 0 AND 9000000000000000),
    cofrinho_centavos bigint NOT NULL DEFAULT 0
        CHECK (cofrinho_centavos BETWEEN 0 AND 9000000000000000),
    -- Cofrinho principal excludes yield; available cofrinho = principal + yield.
    cofrinho_rendimento_centavos bigint NOT NULL DEFAULT 0
        CHECK (cofrinho_rendimento_centavos BETWEEN 0 AND 9000000000000000),
    cofrinho_atualizado_em timestamptz NOT NULL DEFAULT now(),
    cdi_anual numeric(7,4) NOT NULL DEFAULT 0.10
        CHECK (cdi_anual >= 0 AND cdi_anual <= 1),
    carteira_usd_centavos bigint NOT NULL DEFAULT 0
        CHECK (carteira_usd_centavos BETWEEN 0 AND 9000000000000000),
    carteira_eur_centavos bigint NOT NULL DEFAULT 0
        CHECK (carteira_eur_centavos BETWEEN 0 AND 9000000000000000),
    cotacao_usd_centavos bigint NOT NULL DEFAULT 500
        CHECK (cotacao_usd_centavos BETWEEN 1 AND 9000000000000000),
    cotacao_eur_centavos bigint NOT NULL DEFAULT 550
        CHECK (cotacao_eur_centavos BETWEEN 1 AND 9000000000000000),
    fatura_cartao_centavos bigint NOT NULL DEFAULT 0
        CHECK (fatura_cartao_centavos BETWEEN 0 AND 9000000000000000),
    limite_emprestimo_centavos bigint NOT NULL DEFAULT 500000
        CHECK (limite_emprestimo_centavos BETWEEN 0 AND 9000000000000000),
    criado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT contas_usuario_unico UNIQUE (usuario_id)
);

CREATE TABLE IF NOT EXISTS public.transacoes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    titulo text NOT NULL CHECK (char_length(btrim(titulo)) BETWEEN 1 AND 160),
    valor_centavos bigint NOT NULL
        CHECK (valor_centavos BETWEEN 1 AND 9000000000000000),
    tipo text NOT NULL CHECK (tipo IN ('entrada', 'saida')),
    categoria text NOT NULL DEFAULT 'Outros'
        CHECK (char_length(btrim(categoria)) BETWEEN 1 AND 60),
    criado_em timestamptz NOT NULL DEFAULT now(),
    -- Deletion is only logical; deleting history never rewrites account money.
    excluida boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.metas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    titulo text NOT NULL CHECK (char_length(btrim(titulo)) BETWEEN 1 AND 120),
    valor_alvo_centavos bigint NOT NULL
        CHECK (valor_alvo_centavos BETWEEN 1 AND 9000000000000000),
    valor_atual_centavos bigint NOT NULL DEFAULT 0
        CHECK (valor_atual_centavos BETWEEN 0 AND 9000000000000000),
    icone text NOT NULL DEFAULT 'target' CHECK (char_length(icone) BETWEEN 1 AND 60),
    criado_em timestamptz NOT NULL DEFAULT now(),
    concluida_em timestamptz,
    CHECK (valor_atual_centavos <= valor_alvo_centavos)
);

CREATE TABLE IF NOT EXISTS public.investimentos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    banco text NOT NULL CHECK (banco IN ('bb', 'itau', 'bradesco', 'caixa', 'santander')),
    produto text NOT NULL CHECK (produto IN (
        'CDB Banco do Brasil', 'Tesouro Direto BB', 'Fundo Multimercado BB',
        'CDB Itaú', 'Tesouro Direto Itaú', 'Fundo Multimercado Itaú',
        'CDB Bradesco', 'Tesouro Direto Bradesco', 'Fundo Multimercado Bradesco',
        'CDB Caixa', 'Tesouro Direto Caixa', 'Fundo Multimercado Caixa',
        'CDB Santander', 'Tesouro Direto Santander', 'Fundo Multimercado Santander'
    )),
    -- Remaining principal after any pro-rata partial redemption.
    valor_aplicado_centavos bigint NOT NULL
        CHECK (valor_aplicado_centavos BETWEEN 0 AND 9000000000000000),
    -- Current total remaining value: principal plus signed yield.
    valor_atual_centavos bigint NOT NULL
        CHECK (valor_atual_centavos BETWEEN 0 AND 9000000000000000),
    rendimento_centavos bigint NOT NULL DEFAULT 0,
    taxa_anual numeric(7,4) NOT NULL CHECK (taxa_anual >= 0 AND taxa_anual <= 1),
    aplicado_em timestamptz NOT NULL DEFAULT now(),
    atualizado_em timestamptz NOT NULL DEFAULT now(),
    status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'resgatado')),
    CHECK (rendimento_centavos = valor_atual_centavos - valor_aplicado_centavos),
    CHECK (status = 'ativo' OR (valor_aplicado_centavos = 0 AND valor_atual_centavos = 0))
);

CREATE TABLE IF NOT EXISTS public.emprestimos (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    principal_centavos bigint NOT NULL
        CHECK (principal_centavos BETWEEN 1 AND 9000000000000000),
    -- Remaining sum of scheduled/partially-paid installments, including interest.
    saldo_devedor_centavos bigint NOT NULL
        CHECK (saldo_devedor_centavos BETWEEN 0 AND 9000000000000000),
    taxa_mensal numeric(7,4) NOT NULL DEFAULT 0.02
        CHECK (taxa_mensal > 0 AND taxa_mensal <= 1),
    total_parcelas integer NOT NULL CHECK (total_parcelas BETWEEN 1 AND 48),
    status text NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo', 'quitado')),
    criado_em timestamptz NOT NULL DEFAULT now(),
    quitado_em timestamptz,
    CONSTRAINT emprestimos_id_usuario_unico UNIQUE (id, usuario_id)
);

CREATE TABLE IF NOT EXISTS public.parcelas (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    -- NULL identifies card-invoice installments; non-NULL identifies loans.
    emprestimo_id uuid,
    numero integer NOT NULL CHECK (numero >= 1),
    total integer NOT NULL CHECK (total >= 1),
    -- For a pending partially-paid installment this is the amount still due.
    valor_centavos bigint NOT NULL
        CHECK (valor_centavos BETWEEN 1 AND 9000000000000000),
    vencimento date NOT NULL,
    status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('paga', 'pendente')),
    paga_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    CHECK (numero <= total),
    CHECK ((status = 'paga' AND paga_em IS NOT NULL) OR
           (status = 'pendente' AND paga_em IS NULL)),
    CONSTRAINT parcelas_emprestimo_fk
        FOREIGN KEY (emprestimo_id, usuario_id)
        REFERENCES public.emprestimos(id, usuario_id) ON DELETE CASCADE,
    CONSTRAINT parcelas_emprestimo_numero_unico UNIQUE (emprestimo_id, numero)
);

CREATE TABLE IF NOT EXISTS public.seguros (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    nome text NOT NULL CHECK (char_length(btrim(nome)) BETWEEN 1 AND 120),
    preco_mensal_centavos bigint NOT NULL
        CHECK (preco_mensal_centavos BETWEEN 1 AND 9000000000000000),
    proxima_cobranca_em date NOT NULL,
    status text NOT NULL DEFAULT 'ativo'
        CHECK (status IN ('ativo', 'atrasado', 'cancelado')),
    ultima_cobranca_em timestamptz,
    cancelado_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cashbacks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    recompensa text NOT NULL CHECK (char_length(btrim(recompensa)) BETWEEN 1 AND 120),
    valor_centavos bigint NOT NULL
        CHECK (valor_centavos BETWEEN 1 AND 9000000000000000),
    status text NOT NULL DEFAULT 'disponivel'
        CHECK (status IN ('disponivel', 'resgatado')),
    resgatado_em timestamptz,
    criado_em timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT cashbacks_usuario_recompensa_unico UNIQUE (usuario_id, recompensa),
    CHECK ((status = 'resgatado' AND resgatado_em IS NOT NULL) OR
           (status = 'disponivel' AND resgatado_em IS NULL))
);

CREATE TABLE IF NOT EXISTS public.perguntas_ia (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    -- Plain sanitized question only: no answer, credentials or payment data.
    pergunta text NOT NULL CHECK (char_length(btrim(pergunta)) BETWEEN 1 AND 1000),
    criado_em timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- Indexes and uniqueness rules
-- ---------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS transacoes_usuario_criado_idx
    ON public.transacoes (usuario_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS transacoes_usuario_visiveis_idx
    ON public.transacoes (usuario_id, criado_em DESC) WHERE NOT excluida;
CREATE INDEX IF NOT EXISTS metas_usuario_criado_idx
    ON public.metas (usuario_id, criado_em DESC);
CREATE INDEX IF NOT EXISTS investimentos_usuario_status_idx
    ON public.investimentos (usuario_id, status, atualizado_em);
CREATE INDEX IF NOT EXISTS emprestimos_usuario_status_idx
    ON public.emprestimos (usuario_id, status);
CREATE INDEX IF NOT EXISTS parcelas_usuario_vencimento_idx
    ON public.parcelas (usuario_id, status, vencimento);
CREATE INDEX IF NOT EXISTS parcelas_emprestimo_numero_idx
    ON public.parcelas (emprestimo_id, numero) WHERE emprestimo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS seguros_usuario_cobranca_idx
    ON public.seguros (usuario_id, status, proxima_cobranca_em);
-- "Ativo" for uniqueness includes atrasado: it is still an open contract and
-- may become current again after a successful retry of the due premium.
CREATE UNIQUE INDEX IF NOT EXISTS seguros_usuario_nome_ativo_uidx
    ON public.seguros (usuario_id, (lower(nome)))
    WHERE status IN ('ativo', 'atrasado');
CREATE INDEX IF NOT EXISTS perguntas_ia_usuario_criado_idx
    ON public.perguntas_ia (usuario_id, criado_em DESC);

-- ---------------------------------------------------------------------------
-- RLS: authenticated users read only their own rows. No anonymous policies.
-- Browser writes are restricted again by table/column privileges below.
-- ---------------------------------------------------------------------------

ALTER TABLE public.perfis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.metas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investimentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emprestimos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seguros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cashbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perguntas_ia ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.perfis FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.contas FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.transacoes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.metas FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.investimentos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.emprestimos FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.parcelas FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.seguros FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.cashbacks FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.perguntas_ia FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.perfis TO authenticated;
GRANT SELECT ON TABLE public.contas TO authenticated;
GRANT SELECT ON TABLE public.transacoes TO authenticated;
GRANT SELECT ON TABLE public.metas TO authenticated;
GRANT SELECT ON TABLE public.investimentos TO authenticated;
GRANT SELECT ON TABLE public.emprestimos TO authenticated;
GRANT SELECT ON TABLE public.parcelas TO authenticated;
GRANT SELECT ON TABLE public.seguros TO authenticated;
GRANT SELECT ON TABLE public.cashbacks TO authenticated;
GRANT SELECT ON TABLE public.perguntas_ia TO authenticated;

-- Somente preferências e o limite Pix são editáveis; e-mail fica no Auth.
GRANT UPDATE (nome, foto_url, tema, modo, limite_pix_centavos) ON TABLE public.perfis TO authenticated;
-- Goal target is planning metadata; actual contributed money is RPC-only.
GRANT UPDATE (titulo, valor_alvo_centavos, icone) ON TABLE public.metas TO authenticated;

DROP POLICY IF EXISTS perfis_select_own ON public.perfis;
CREATE POLICY perfis_select_own ON public.perfis
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
DROP POLICY IF EXISTS perfis_update_own ON public.perfis;
CREATE POLICY perfis_update_own ON public.perfis
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = usuario_id)
    WITH CHECK ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS contas_select_own ON public.contas;
CREATE POLICY contas_select_own ON public.contas
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS transacoes_select_own ON public.transacoes;
CREATE POLICY transacoes_select_own ON public.transacoes
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS metas_select_own ON public.metas;
CREATE POLICY metas_select_own ON public.metas
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);
DROP POLICY IF EXISTS metas_update_own ON public.metas;
CREATE POLICY metas_update_own ON public.metas
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = usuario_id)
    WITH CHECK ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS investimentos_select_own ON public.investimentos;
CREATE POLICY investimentos_select_own ON public.investimentos
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS emprestimos_select_own ON public.emprestimos;
CREATE POLICY emprestimos_select_own ON public.emprestimos
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS parcelas_select_own ON public.parcelas;
CREATE POLICY parcelas_select_own ON public.parcelas
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS seguros_select_own ON public.seguros;
CREATE POLICY seguros_select_own ON public.seguros
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS cashbacks_select_own ON public.cashbacks;
CREATE POLICY cashbacks_select_own ON public.cashbacks
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

DROP POLICY IF EXISTS perguntas_ia_select_own ON public.perguntas_ia;
CREATE POLICY perguntas_ia_select_own ON public.perguntas_ia
    FOR SELECT TO authenticated USING ((SELECT auth.uid()) = usuario_id);

-- ---------------------------------------------------------------------------
-- Transaction RPCs
-- Every SECURITY DEFINER function has an empty search_path, qualifies objects,
-- checks auth.uid(), locks the per-user account before financial changes, and
-- executes all related writes in the caller's atomic database transaction.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.registrar_transacao(
    p_titulo text,
    p_valor_centavos bigint,
    p_tipo text,
    p_categoria text DEFAULT 'Outros'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_id uuid;
    v_titulo text;
    v_categoria text;
    v_tipo text := lower(btrim(p_tipo));
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Valor em centavos inválido' USING ERRCODE = '22023';
    END IF;
    IF v_tipo IS NULL OR v_tipo NOT IN ('entrada', 'saida') THEN
        RAISE EXCEPTION 'Tipo deve ser entrada ou saida' USING ERRCODE = '22023';
    END IF;

    v_titulo := regexp_replace(btrim(p_titulo), '[[:cntrl:]]+', ' ', 'g');
    v_categoria := regexp_replace(btrim(coalesce(p_categoria, 'Outros')), '[[:cntrl:]]+', ' ', 'g');
    IF v_titulo IS NULL OR char_length(v_titulo) NOT BETWEEN 1 AND 160 THEN
        RAISE EXCEPTION 'Título inválido' USING ERRCODE = '22023';
    END IF;
    IF v_categoria IS NULL OR char_length(v_categoria) NOT BETWEEN 1 AND 60 THEN
        RAISE EXCEPTION 'Categoria inválida' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;

    IF v_tipo = 'saida' THEN
        IF v_conta.saldo_centavos < p_valor_centavos THEN
            RAISE EXCEPTION 'Saldo insuficiente';
        END IF;
        UPDATE public.contas SET saldo_centavos = saldo_centavos - p_valor_centavos
            WHERE usuario_id = v_usuario_id;
    ELSE
        IF p_valor_centavos > 9000000000000000 - v_conta.saldo_centavos THEN
            RAISE EXCEPTION 'Saldo excederia o limite técnico';
        END IF;
        UPDATE public.contas SET saldo_centavos = saldo_centavos + p_valor_centavos
            WHERE usuario_id = v_usuario_id;
    END IF;

    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, v_titulo, p_valor_centavos, v_tipo, v_categoria)
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.criar_meta(
    p_titulo text,
    p_valor_alvo_centavos bigint,
    p_icone text DEFAULT 'target'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_titulo text := regexp_replace(btrim(p_titulo), '[[:cntrl:]]+', ' ', 'g');
    v_icone text := btrim(coalesce(p_icone, 'target'));
    v_id uuid;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_alvo_centavos IS NULL OR p_valor_alvo_centavos <= 0
       OR p_valor_alvo_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Valor alvo inválido' USING ERRCODE = '22023';
    END IF;
    IF v_titulo IS NULL OR char_length(v_titulo) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'Título inválido' USING ERRCODE = '22023';
    END IF;
    IF v_icone IS NULL OR char_length(v_icone) NOT BETWEEN 1 AND 60 THEN
        RAISE EXCEPTION 'Ícone inválido' USING ERRCODE = '22023';
    END IF;

    -- Also serializes goal creation with resetar_conta().
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.metas
        (usuario_id, titulo, valor_alvo_centavos, icone)
    VALUES
        (v_usuario_id, v_titulo, p_valor_alvo_centavos, v_icone)
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.aportar_meta(
    p_meta_id uuid,
    p_valor_centavos bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_meta public.metas%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_meta_id IS NULL OR p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Parâmetros inválidos' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO v_meta FROM public.metas
        WHERE id = p_meta_id AND usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Meta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_meta.concluida_em IS NOT NULL
       OR v_meta.valor_atual_centavos >= v_meta.valor_alvo_centavos THEN
        RAISE EXCEPTION 'Meta já concluída';
    END IF;
    IF p_valor_centavos > v_meta.valor_alvo_centavos - v_meta.valor_atual_centavos THEN
        RAISE EXCEPTION 'Aporte excede o valor restante da meta';
    END IF;
    IF v_conta.saldo_centavos < p_valor_centavos THEN
        RAISE EXCEPTION 'Saldo insuficiente';
    END IF;

    UPDATE public.contas SET saldo_centavos = saldo_centavos - p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    UPDATE public.metas SET
        valor_atual_centavos = valor_atual_centavos + p_valor_centavos,
        concluida_em = CASE
            WHEN valor_atual_centavos + p_valor_centavos = valor_alvo_centavos THEN now()
            ELSE concluida_em
        END
    WHERE id = v_meta.id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, left('Aporte em meta: ' || v_meta.titulo, 160),
         p_valor_centavos, 'saida', 'Metas');
END;
$function$;

CREATE OR REPLACE FUNCTION public.investir(
    p_produto text,
    p_valor_centavos bigint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_minimo bigint;
    v_taxa numeric(7,4);
    v_banco text;
    v_id uuid;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Valor inválido' USING ERRCODE = '22023';
    END IF;

    -- Determinar banco e parâmetros baseado no produto
    CASE p_produto
        -- Banco do Brasil
        WHEN 'CDB Banco do Brasil' THEN
            v_banco := 'bb'; v_minimo := 10000; v_taxa := 0.11;
        WHEN 'Tesouro Direto BB' THEN
            v_banco := 'bb'; v_minimo := 25000; v_taxa := 0.105;
        WHEN 'Fundo Multimercado BB' THEN
            v_banco := 'bb'; v_minimo := 50000; v_taxa := 0.085;
        -- Itaú
        WHEN 'CDB Itaú' THEN
            v_banco := 'itau'; v_minimo := 10000; v_taxa := 0.108;
        WHEN 'Tesouro Direto Itaú' THEN
            v_banco := 'itau'; v_minimo := 25000; v_taxa := 0.102;
        WHEN 'Fundo Multimercado Itaú' THEN
            v_banco := 'itau'; v_minimo := 50000; v_taxa := 0.082;
        -- Bradesco
        WHEN 'CDB Bradesco' THEN
            v_banco := 'bradesco'; v_minimo := 10000; v_taxa := 0.112;
        WHEN 'Tesouro Direto Bradesco' THEN
            v_banco := 'bradesco'; v_minimo := 25000; v_taxa := 0.098;
        WHEN 'Fundo Multimercado Bradesco' THEN
            v_banco := 'bradesco'; v_minimo := 50000; v_taxa := 0.088;
        -- Caixa
        WHEN 'CDB Caixa' THEN
            v_banco := 'caixa'; v_minimo := 5000; v_taxa := 0.115;
        WHEN 'Tesouro Direto Caixa' THEN
            v_banco := 'caixa'; v_minimo := 10000; v_taxa := 0.108;
        WHEN 'Fundo Multimercado Caixa' THEN
            v_banco := 'caixa'; v_minimo := 10000; v_taxa := 0.075;
        -- Santander
        WHEN 'CDB Santander' THEN
            v_banco := 'santander'; v_minimo := 10000; v_taxa := 0.11;
        WHEN 'Tesouro Direto Santander' THEN
            v_banco := 'santander'; v_minimo := 25000; v_taxa := 0.103;
        WHEN 'Fundo Multimercado Santander' THEN
            v_banco := 'santander'; v_minimo := 50000; v_taxa := 0.083;
        ELSE
            RAISE EXCEPTION 'Produto de investimento inválido' USING ERRCODE = '22023';
    END CASE;
    IF p_valor_centavos < v_minimo THEN
        RAISE EXCEPTION 'Aplicação mínima para este produto: % centavos', v_minimo;
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_conta.saldo_centavos < p_valor_centavos THEN
        RAISE EXCEPTION 'Saldo insuficiente';
    END IF;

    UPDATE public.contas SET saldo_centavos = saldo_centavos - p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.investimentos
        (usuario_id, banco, produto, valor_aplicado_centavos, valor_atual_centavos,
         rendimento_centavos, taxa_anual)
    VALUES
        (v_usuario_id, v_banco, p_produto, p_valor_centavos, p_valor_centavos, 0, v_taxa)
    RETURNING id INTO v_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, left('Investimento - ' || p_produto, 160),
         p_valor_centavos, 'saida', 'Investimentos');
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.atualizar_investimentos()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_inv public.investimentos%ROWTYPE;
    v_agora timestamptz := now();
    v_segundos numeric;
    v_delta bigint;
    v_valor bigint;
    v_hoje date;
    v_ultimo_dia date;
    v_dia date;
    v_variacao_bps bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;

    -- Serializes yield updates with investment/redemption operations for owner.
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;

    FOR v_inv IN
        SELECT * FROM public.investimentos
        WHERE usuario_id = v_usuario_id AND status = 'ativo'
        ORDER BY aplicado_em, id
        FOR UPDATE
    LOOP
        -- CDB e Tesouro usam juros compostos contínuos; Fundos usam variação diária determinística
        IF v_inv.produto LIKE 'CDB %' OR v_inv.produto LIKE 'Tesouro Direto %' THEN
            v_segundos := greatest(0::numeric, extract(epoch FROM (v_agora - v_inv.atualizado_em)));
            v_delta := floor(
                v_inv.valor_atual_centavos::numeric *
                (power(1 + v_inv.taxa_anual, v_segundos / 31557600.0) - 1)
            )::bigint;
            v_delta := least(v_delta, 9000000000000000 - v_inv.valor_atual_centavos);
            IF v_delta > 0 THEN
                UPDATE public.investimentos SET
                    valor_atual_centavos = valor_atual_centavos + v_delta,
                    rendimento_centavos = valor_atual_centavos + v_delta - valor_aplicado_centavos,
                    atualizado_em = v_agora
                WHERE id = v_inv.id;
            END IF;
            -- If rounded yield is zero, retain the old timestamp. This preserves
            -- fractional elapsed time and prevents both loss and per-click yield.
        ELSE
            -- Fundo: one deterministic signed variation per elapsed UTC day.
            -- Repeating a call on the same day can never generate more yield.
            v_valor := v_inv.valor_atual_centavos;
            v_hoje := (v_agora AT TIME ZONE 'UTC')::date;
            v_ultimo_dia := (v_inv.atualizado_em AT TIME ZONE 'UTC')::date;
            IF v_hoje > v_ultimo_dia THEN
                v_dia := v_ultimo_dia + 1;
                WHILE v_dia <= v_hoje LOOP
                    -- hashtextextended % 201 deterministically yields -200..200 bps.
                    v_variacao_bps := hashtextextended(
                        v_inv.id::text || ':' || v_dia::text, 0
                    ) % 201;
                    v_valor := greatest(0::bigint, least(
                        9000000000000000::bigint,
                        v_valor + trunc(v_valor::numeric * v_variacao_bps / 10000)::bigint
                    ));
                    v_dia := v_dia + 1;
                END LOOP;
                UPDATE public.investimentos SET
                    valor_atual_centavos = v_valor,
                    rendimento_centavos = v_valor - valor_aplicado_centavos,
                    atualizado_em = v_agora
                WHERE id = v_inv.id;
            END IF;
        END IF;
    END LOOP;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resgatar_investimento(
    p_investimento_id uuid,
    p_valor_centavos bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_inv public.investimentos%ROWTYPE;
    v_principal_resgatado bigint;
    v_novo_aplicado bigint;
    v_novo_atual bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_investimento_id IS NULL OR p_valor_centavos IS NULL
       OR p_valor_centavos <= 0 OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Parâmetros inválidos' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    -- Book elapsed yield before valuing a total or partial redemption.
    PERFORM public.atualizar_investimentos();

    SELECT * INTO v_inv FROM public.investimentos
        WHERE id = p_investimento_id AND usuario_id = v_usuario_id
          AND status = 'ativo'
        FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Investimento ativo não encontrado' USING ERRCODE = 'P0002';
    END IF;
    IF p_valor_centavos > v_inv.valor_atual_centavos THEN
        RAISE EXCEPTION 'Resgate excede o valor atual do investimento';
    END IF;
    IF p_valor_centavos > 9000000000000000 - v_conta.saldo_centavos THEN
        RAISE EXCEPTION 'Saldo excederia o limite técnico';
    END IF;

    IF p_valor_centavos = v_inv.valor_atual_centavos THEN
        v_principal_resgatado := v_inv.valor_aplicado_centavos;
        v_novo_aplicado := 0;
        v_novo_atual := 0;
    ELSE
        -- Principal and signed yield are both reduced in the same proportion.
        v_principal_resgatado := floor(
            p_valor_centavos::numeric * v_inv.valor_aplicado_centavos /
            v_inv.valor_atual_centavos
        )::bigint;
        v_novo_aplicado := v_inv.valor_aplicado_centavos - v_principal_resgatado;
        v_novo_atual := v_inv.valor_atual_centavos - p_valor_centavos;
    END IF;

    UPDATE public.investimentos SET
        valor_aplicado_centavos = v_novo_aplicado,
        valor_atual_centavos = v_novo_atual,
        rendimento_centavos = v_novo_atual - v_novo_aplicado,
        atualizado_em = now(),
        status = CASE WHEN v_novo_atual = 0 THEN 'resgatado' ELSE 'ativo' END
    WHERE id = v_inv.id;
    UPDATE public.contas SET saldo_centavos = saldo_centavos + p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, left('Resgate - ' || v_inv.produto, 160),
         p_valor_centavos, 'entrada', 'Investimentos');

    -- Amount credited to the checking balance (including pro-rata yield).
    RETURN p_valor_centavos;
END;
$function$;

CREATE OR REPLACE FUNCTION public.operar_cofrinho(
    p_acao text,
    p_valor_centavos bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_acao text := lower(btrim(p_acao));
    v_segundos numeric;
    v_pendente bigint;
    v_rendimento bigint;
    v_total bigint;
    v_do_rendimento bigint;
    v_novo_principal bigint;
    v_novo_rendimento bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Valor inválido' USING ERRCODE = '22023';
    END IF;
    IF v_acao IS NULL OR v_acao NOT IN (
        'depositar', 'deposito', 'depósito', 'aplicar', 'aporte',
        'resgatar', 'retirar', 'retirada', 'saque'
    ) THEN
        RAISE EXCEPTION 'Ação deve ser depositar ou resgatar' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;

    -- Compound 100% of the configurable annual CDI on principal + booked yield.
    v_segundos := greatest(
        0::numeric, extract(epoch FROM (now() - v_conta.cofrinho_atualizado_em))
    );
    v_pendente := floor(
        (v_conta.cofrinho_centavos + v_conta.cofrinho_rendimento_centavos)::numeric *
        (power(1 + v_conta.cdi_anual, v_segundos / 31557600.0) - 1)
    )::bigint;
    v_pendente := least(
        v_pendente, 9000000000000000 - v_conta.cofrinho_rendimento_centavos
    );
    v_rendimento := v_conta.cofrinho_rendimento_centavos + v_pendente;
    v_total := v_conta.cofrinho_centavos + v_rendimento;

    IF v_acao IN ('depositar', 'deposito', 'depósito', 'aplicar', 'aporte') THEN
        IF v_conta.saldo_centavos < p_valor_centavos THEN
            RAISE EXCEPTION 'Saldo insuficiente';
        END IF;
        IF p_valor_centavos > 9000000000000000 - v_conta.cofrinho_centavos THEN
            RAISE EXCEPTION 'Cofrinho excederia o limite técnico';
        END IF;
        v_novo_principal := v_conta.cofrinho_centavos + p_valor_centavos;
        v_novo_rendimento := v_rendimento;
        UPDATE public.contas SET
            saldo_centavos = saldo_centavos - p_valor_centavos,
            cofrinho_centavos = v_novo_principal,
            cofrinho_rendimento_centavos = v_novo_rendimento,
            -- A principal change starts a new accrual interval for new money.
            cofrinho_atualizado_em = now()
        WHERE usuario_id = v_usuario_id;
        INSERT INTO public.transacoes
            (usuario_id, titulo, valor_centavos, tipo, categoria)
        VALUES
            (v_usuario_id, 'Depósito no cofrinho', p_valor_centavos, 'saida', 'Cofrinho');
    ELSE
        IF p_valor_centavos > v_total THEN
            RAISE EXCEPTION 'Saldo do cofrinho insuficiente';
        END IF;
        IF p_valor_centavos > 9000000000000000 - v_conta.saldo_centavos THEN
            RAISE EXCEPTION 'Saldo excederia o limite técnico';
        END IF;
        -- Withdraw yield first, then principal; total value is preserved exactly.
        v_do_rendimento := least(p_valor_centavos, v_rendimento);
        v_novo_rendimento := v_rendimento - v_do_rendimento;
        v_novo_principal := v_conta.cofrinho_centavos - (p_valor_centavos - v_do_rendimento);
        UPDATE public.contas SET
            saldo_centavos = saldo_centavos + p_valor_centavos,
            cofrinho_centavos = v_novo_principal,
            cofrinho_rendimento_centavos = v_novo_rendimento,
            cofrinho_atualizado_em = now()
        WHERE usuario_id = v_usuario_id;
        INSERT INTO public.transacoes
            (usuario_id, titulo, valor_centavos, tipo, categoria)
        VALUES
            (v_usuario_id, 'Resgate do cofrinho', p_valor_centavos, 'entrada', 'Cofrinho');
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.simular_cofrinho(p_periodo text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_periodo text := lower(btrim(p_periodo));
    v_segundos numeric;
    v_futuro_segundos numeric;
    v_pendente bigint;
    v_futuro bigint;
    v_base numeric;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF v_periodo = 'dia' THEN
        v_futuro_segundos := 86400;
    ELSIF v_periodo IN ('mes', 'mês') THEN
        v_futuro_segundos := 2629800; -- 365.25 days / 12
    ELSIF v_periodo = 'ano' THEN
        v_futuro_segundos := 31557600;
    ELSE
        RAISE EXCEPTION 'Período deve ser dia, mes ou ano' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_conta.cdi_anual = 0
       OR v_conta.cofrinho_centavos + v_conta.cofrinho_rendimento_centavos = 0 THEN
        RETURN 0;
    END IF;

    v_segundos := greatest(
        0::numeric, extract(epoch FROM (now() - v_conta.cofrinho_atualizado_em))
    );
    v_pendente := floor(
        (v_conta.cofrinho_centavos + v_conta.cofrinho_rendimento_centavos)::numeric *
        (power(1 + v_conta.cdi_anual, v_segundos / 31557600.0) - 1)
    )::bigint;
    v_base := v_conta.cofrinho_centavos + v_conta.cofrinho_rendimento_centavos + v_pendente;
    v_futuro := floor(
        v_base * (power(1 + v_conta.cdi_anual, v_futuro_segundos / 31557600.0) - 1)
    )::bigint;

    -- Estimated earnings: unbooked elapsed yield plus yield for the horizon.
    -- This simulation does not mutate the account or reset elapsed time.
    RETURN v_pendente + v_futuro;
END;
$function$;

CREATE OR REPLACE FUNCTION public.contratar_emprestimo(
    p_valor_centavos bigint,
    p_numero_parcelas integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_emprestimo_id uuid;
    v_taxa constant numeric := 0.02;
    v_parcela bigint;
    v_total bigint;
    v_numero integer;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Principal inválido' USING ERRCODE = '22023';
    END IF;
    IF p_numero_parcelas IS NULL OR p_numero_parcelas NOT BETWEEN 1 AND 48 THEN
        RAISE EXCEPTION 'Número de parcelas deve estar entre 1 e 48' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF p_valor_centavos > v_conta.limite_emprestimo_centavos THEN
        RAISE EXCEPTION 'Valor excede o limite de empréstimo';
    END IF;
    IF p_valor_centavos > 9000000000000000 - v_conta.saldo_centavos THEN
        RAISE EXCEPTION 'Saldo excederia o limite técnico';
    END IF;

    -- PRICE: fixed rounded-up installment at 2% per month.
    v_parcela := ceil(
        p_valor_centavos::numeric * v_taxa /
        (1 - power(1 + v_taxa, -p_numero_parcelas))
    )::bigint;
    v_total := v_parcela * p_numero_parcelas;
    IF v_total > 9000000000000000 THEN
        RAISE EXCEPTION 'Dívida excederia o limite técnico';
    END IF;

    INSERT INTO public.emprestimos
        (usuario_id, principal_centavos, saldo_devedor_centavos,
         taxa_mensal, total_parcelas)
    VALUES
        (v_usuario_id, p_valor_centavos, v_total, v_taxa, p_numero_parcelas)
    RETURNING id INTO v_emprestimo_id;

    FOR v_numero IN 1..p_numero_parcelas LOOP
        INSERT INTO public.parcelas
            (usuario_id, emprestimo_id, numero, total, valor_centavos, vencimento)
        VALUES
            (v_usuario_id, v_emprestimo_id, v_numero, p_numero_parcelas,
             v_parcela, (current_date + (v_numero * interval '1 month'))::date);
    END LOOP;

    UPDATE public.contas SET saldo_centavos = saldo_centavos + p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, 'Empréstimo contratado', p_valor_centavos, 'entrada', 'Empréstimos');
    RETURN v_emprestimo_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pagar_emprestimo(
    p_emprestimo_id uuid,
    p_valor_centavos bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_emprestimo public.emprestimos%ROWTYPE;
    v_parcela public.parcelas%ROWTYPE;
    v_restante bigint;
    v_aplicado bigint;
    v_novo_saldo_devedor bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_emprestimo_id IS NULL OR p_valor_centavos IS NULL
       OR p_valor_centavos <= 0 OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Parâmetros inválidos' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO v_emprestimo FROM public.emprestimos
        WHERE id = p_emprestimo_id AND usuario_id = v_usuario_id
          AND status = 'ativo'
        FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Empréstimo ativo não encontrado' USING ERRCODE = 'P0002';
    END IF;
    IF p_valor_centavos > v_emprestimo.saldo_devedor_centavos THEN
        RAISE EXCEPTION 'Pagamento excede o saldo devedor';
    END IF;
    IF v_conta.saldo_centavos < p_valor_centavos THEN
        RAISE EXCEPTION 'Saldo insuficiente';
    END IF;

    v_restante := p_valor_centavos;
    FOR v_parcela IN
        SELECT * FROM public.parcelas
        WHERE emprestimo_id = p_emprestimo_id
          AND usuario_id = v_usuario_id AND status = 'pendente'
        ORDER BY numero
        FOR UPDATE
    LOOP
        EXIT WHEN v_restante = 0;
        v_aplicado := least(v_restante, v_parcela.valor_centavos);
        IF v_aplicado = v_parcela.valor_centavos THEN
            UPDATE public.parcelas SET status = 'paga', paga_em = now()
                WHERE id = v_parcela.id;
        ELSE
            -- Keep a partial installment pending with only its remainder due.
            UPDATE public.parcelas SET valor_centavos = valor_centavos - v_aplicado
                WHERE id = v_parcela.id;
        END IF;
        v_restante := v_restante - v_aplicado;
    END LOOP;
    IF v_restante <> 0 THEN
        RAISE EXCEPTION 'Parcelas inconsistentes com o saldo devedor';
    END IF;

    v_novo_saldo_devedor := v_emprestimo.saldo_devedor_centavos - p_valor_centavos;
    UPDATE public.emprestimos SET
        saldo_devedor_centavos = v_novo_saldo_devedor,
        status = CASE WHEN v_novo_saldo_devedor = 0 THEN 'quitado' ELSE 'ativo' END,
        quitado_em = CASE WHEN v_novo_saldo_devedor = 0 THEN now() ELSE NULL END
    WHERE id = p_emprestimo_id;
    UPDATE public.contas SET saldo_centavos = saldo_centavos - p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, 'Pagamento de empréstimo', p_valor_centavos, 'saida', 'Empréstimos');

    -- Remaining debt after the full or partial payment.
    RETURN v_novo_saldo_devedor;
END;
$function$;

CREATE OR REPLACE FUNCTION public.comprar_cartao(p_valor_centavos bigint)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_valor_centavos IS NULL OR p_valor_centavos <= 0
       OR p_valor_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Valor inválido' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF p_valor_centavos > 9000000000000000 - v_conta.fatura_cartao_centavos THEN
        RAISE EXCEPTION 'Fatura excederia o limite técnico';
    END IF;

    -- A credit purchase creates invoice debt, not an immediate checking debit.
    UPDATE public.contas SET fatura_cartao_centavos = fatura_cartao_centavos + p_valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, 'Compra no cartão (a faturar)', p_valor_centavos, 'saida', 'Cartão');
END;
$function$;

CREATE OR REPLACE FUNCTION public.pagar_fatura()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_valor bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    v_valor := v_conta.fatura_cartao_centavos;
    IF v_valor = 0 THEN
        RAISE EXCEPTION 'Não há fatura em aberto';
    END IF;
    IF v_conta.saldo_centavos < v_valor THEN
        RAISE EXCEPTION 'Saldo insuficiente para pagar a fatura';
    END IF;

    UPDATE public.contas SET
        saldo_centavos = saldo_centavos - v_valor,
        fatura_cartao_centavos = 0
    WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, 'Pagamento integral da fatura', v_valor, 'saida', 'Cartão');
END;
$function$;

CREATE OR REPLACE FUNCTION public.parcelar_fatura()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_fatura bigint;
    v_base bigint;
    v_primeira bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    v_fatura := v_conta.fatura_cartao_centavos;
    IF v_fatura < 3 THEN
        RAISE EXCEPTION 'A fatura precisa ter ao menos 3 centavos para parcelar em 3 vezes';
    END IF;

    v_base := v_fatura / 3;
    v_primeira := v_base + (v_fatura % 3);
    IF v_conta.saldo_centavos < v_primeira THEN
        RAISE EXCEPTION 'Saldo insuficiente para debitar a primeira parcela';
    END IF;

    INSERT INTO public.parcelas
        (usuario_id, emprestimo_id, numero, total, valor_centavos,
         vencimento, status, paga_em)
    VALUES
        (v_usuario_id, NULL, 1, 3, v_primeira, current_date, 'paga', now()),
        (v_usuario_id, NULL, 2, 3, v_base,
         (current_date + interval '1 month')::date, 'pendente', NULL),
        (v_usuario_id, NULL, 3, 3, v_base,
         (current_date + interval '2 months')::date, 'pendente', NULL);

    UPDATE public.contas SET
        saldo_centavos = saldo_centavos - v_primeira,
        fatura_cartao_centavos = 0
    WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, 'Pagamento da parcela 1/3 da fatura',
         v_primeira, 'saida', 'Cartão');
END;
$function$;

CREATE OR REPLACE FUNCTION public.pagar_parcela(p_parcela_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_parcela public.parcelas%ROWTYPE;
    v_emprestimo public.emprestimos%ROWTYPE;
    v_novo_saldo_devedor bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_parcela_id IS NULL THEN
        RAISE EXCEPTION 'Parcela inválida' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO v_parcela FROM public.parcelas
        WHERE id = p_parcela_id AND usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parcela não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_parcela.status = 'paga' THEN
        RAISE EXCEPTION 'Parcela já está paga';
    END IF;
    IF v_conta.saldo_centavos < v_parcela.valor_centavos THEN
        RAISE EXCEPTION 'Saldo insuficiente';
    END IF;

    UPDATE public.parcelas SET status = 'paga', paga_em = now()
        WHERE id = v_parcela.id;

    IF v_parcela.emprestimo_id IS NOT NULL THEN
        SELECT * INTO v_emprestimo FROM public.emprestimos
            WHERE id = v_parcela.emprestimo_id AND usuario_id = v_usuario_id
            FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Empréstimo da parcela não encontrado';
        END IF;
        v_novo_saldo_devedor := greatest(
            0::bigint, v_emprestimo.saldo_devedor_centavos - v_parcela.valor_centavos
        );
        IF NOT EXISTS (
            SELECT 1 FROM public.parcelas
            WHERE emprestimo_id = v_parcela.emprestimo_id AND status = 'pendente'
        ) THEN
            v_novo_saldo_devedor := 0;
        END IF;
        UPDATE public.emprestimos SET
            saldo_devedor_centavos = v_novo_saldo_devedor,
            status = CASE WHEN v_novo_saldo_devedor = 0 THEN 'quitado' ELSE 'ativo' END,
            quitado_em = CASE WHEN v_novo_saldo_devedor = 0 THEN now() ELSE NULL END
        WHERE id = v_parcela.emprestimo_id;
    END IF;

    UPDATE public.contas SET saldo_centavos = saldo_centavos - v_parcela.valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id,
         CASE WHEN v_parcela.emprestimo_id IS NULL
              THEN 'Pagamento de parcela do cartão '
              ELSE 'Pagamento de parcela do empréstimo '
         END || v_parcela.numero || '/' || v_parcela.total,
         v_parcela.valor_centavos, 'saida',
         CASE WHEN v_parcela.emprestimo_id IS NULL THEN 'Cartão' ELSE 'Empréstimos' END);
END;
$function$;

CREATE OR REPLACE FUNCTION public.contratar_seguro(
    p_nome text,
    p_preco_mensal_centavos bigint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_nome text := regexp_replace(btrim(p_nome), '[[:cntrl:]]+', ' ', 'g');
    v_id uuid;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF v_nome IS NULL OR char_length(v_nome) NOT BETWEEN 1 AND 120 THEN
        RAISE EXCEPTION 'Nome do seguro inválido' USING ERRCODE = '22023';
    END IF;
    IF p_preco_mensal_centavos IS NULL OR p_preco_mensal_centavos <= 0
       OR p_preco_mensal_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Preço mensal inválido' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    -- Account lock serializes duplicate checks for concurrent same-user calls.
    IF EXISTS (
        SELECT 1 FROM public.seguros
        WHERE usuario_id = v_usuario_id AND lower(nome) = lower(v_nome)
          AND status IN ('ativo', 'atrasado')
    ) THEN
        RAISE EXCEPTION 'Já existe um seguro ativo ou em atraso com esse nome';
    END IF;
    IF v_conta.saldo_centavos < p_preco_mensal_centavos THEN
        RAISE EXCEPTION 'Saldo insuficiente para o primeiro mês';
    END IF;

    INSERT INTO public.seguros
        (usuario_id, nome, preco_mensal_centavos, proxima_cobranca_em,
         status, ultima_cobranca_em)
    VALUES
        (v_usuario_id, v_nome, p_preco_mensal_centavos,
         (current_date + interval '1 month')::date, 'ativo', now())
    RETURNING id INTO v_id;
    UPDATE public.contas SET saldo_centavos = saldo_centavos - p_preco_mensal_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, left('Seguro - ' || v_nome || ' (primeiro mês)', 160),
         p_preco_mensal_centavos, 'saida', 'Seguros');
    RETURN v_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancelar_seguro(p_seguro_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_seguro public.seguros%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_seguro_id IS NULL THEN
        RAISE EXCEPTION 'Seguro inválido' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO v_seguro FROM public.seguros
        WHERE id = p_seguro_id AND usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Seguro não encontrado' USING ERRCODE = 'P0002';
    END IF;
    IF v_seguro.status = 'cancelado' THEN
        RETURN;
    END IF;
    UPDATE public.seguros SET status = 'cancelado', cancelado_em = now()
        WHERE id = v_seguro.id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cobrar_seguros_mensais()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_seguro public.seguros%ROWTYPE;
    v_saldo bigint;
    v_proxima date;
    v_status text;
    v_ultima timestamptz;
    v_cobrancas integer := 0;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    v_saldo := v_conta.saldo_centavos;

    FOR v_seguro IN
        SELECT * FROM public.seguros
        WHERE usuario_id = v_usuario_id
          AND status IN ('ativo', 'atrasado')
          AND proxima_cobranca_em <= current_date
        ORDER BY criado_em, id
        FOR UPDATE
    LOOP
        v_proxima := v_seguro.proxima_cobranca_em;
        v_status := 'ativo';
        v_ultima := v_seguro.ultima_cobranca_em;
        WHILE v_proxima <= current_date LOOP
            IF v_saldo < v_seguro.preco_mensal_centavos THEN
                -- Keep the due date unchanged so a later owner call can retry.
                v_status := 'atrasado';
                EXIT;
            END IF;
            v_saldo := v_saldo - v_seguro.preco_mensal_centavos;
            v_cobrancas := v_cobrancas + 1;
            v_ultima := now();
            v_proxima := (v_proxima + interval '1 month')::date;
            INSERT INTO public.transacoes
                (usuario_id, titulo, valor_centavos, tipo, categoria)
            VALUES
                (v_usuario_id, left('Mensalidade seguro - ' || v_seguro.nome, 160),
                 v_seguro.preco_mensal_centavos, 'saida', 'Seguros');
        END LOOP;
        UPDATE public.seguros SET
            proxima_cobranca_em = v_proxima,
            status = v_status,
            ultima_cobranca_em = v_ultima
        WHERE id = v_seguro.id;
    END LOOP;

    UPDATE public.contas SET saldo_centavos = v_saldo
        WHERE usuario_id = v_usuario_id;
    RETURN v_cobrancas;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resgatar_cashback(p_recompensa text)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_cashback public.cashbacks%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_recompensa IS NULL OR btrim(p_recompensa) = '' THEN
        RAISE EXCEPTION 'Recompensa inválida' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    SELECT * INTO v_cashback FROM public.cashbacks
        WHERE usuario_id = v_usuario_id AND recompensa = btrim(p_recompensa)
        FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Recompensa não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_cashback.status = 'resgatado' THEN
        RAISE EXCEPTION 'Recompensa já resgatada';
    END IF;
    -- The amount always comes from the locked database row, never the browser.
    IF v_cashback.valor_centavos > 9000000000000000 - v_conta.saldo_centavos THEN
        RAISE EXCEPTION 'Saldo excederia o limite técnico';
    END IF;

    UPDATE public.cashbacks SET status = 'resgatado', resgatado_em = now()
        WHERE id = v_cashback.id;
    UPDATE public.contas SET saldo_centavos = saldo_centavos + v_cashback.valor_centavos
        WHERE usuario_id = v_usuario_id;
    INSERT INTO public.transacoes
        (usuario_id, titulo, valor_centavos, tipo, categoria)
    VALUES
        (v_usuario_id, left('Cashback - ' || v_cashback.recompensa, 160),
         v_cashback.valor_centavos, 'entrada', 'Cashback');
    RETURN v_cashback.valor_centavos;
END;
$function$;

CREATE OR REPLACE FUNCTION public.operar_cambio(
    p_moeda text,
    p_lado text,
    p_quantidade_estrangeira_centavos bigint,
    p_cotacao_centavos bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
    v_moeda text := upper(btrim(p_moeda));
    v_lado text := lower(btrim(p_lado));
    v_cotacao_atual bigint;
    v_carteira_atual bigint;
    v_valor_numeric numeric;
    v_valor_brl bigint;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF v_moeda IS NULL OR v_moeda NOT IN ('USD', 'EUR') THEN
        RAISE EXCEPTION 'Moeda deve ser USD ou EUR' USING ERRCODE = '22023';
    END IF;
    IF v_lado IS NULL OR v_lado NOT IN ('comprar', 'compra', 'vender', 'venda') THEN
        RAISE EXCEPTION 'Lado deve ser comprar ou vender' USING ERRCODE = '22023';
    END IF;
    IF p_quantidade_estrangeira_centavos IS NULL
       OR p_quantidade_estrangeira_centavos <= 0
       OR p_quantidade_estrangeira_centavos > 9000000000000000
       OR p_cotacao_centavos IS NULL OR p_cotacao_centavos <= 0
       OR p_cotacao_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Quantidade ou cotação inválida' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    IF v_moeda = 'USD' THEN
        v_cotacao_atual := v_conta.cotacao_usd_centavos;
        v_carteira_atual := v_conta.carteira_usd_centavos;
    ELSE
        v_cotacao_atual := v_conta.cotacao_eur_centavos;
        v_carteira_atual := v_conta.carteira_eur_centavos;
    END IF;
    -- The browser quote is only a freshness check; the locked DB quote is used.
    IF p_cotacao_centavos <> v_cotacao_atual THEN
        RAISE EXCEPTION 'Cotação desatualizada; atualize as cotações antes de operar';
    END IF;

    -- foreign cents * (BRL cents / foreign unit) / 100 = BRL cents.
    v_valor_numeric := p_quantidade_estrangeira_centavos::numeric *
                       v_cotacao_atual / 100;
    IF v_valor_numeric > 9000000000000000 THEN
        RAISE EXCEPTION 'Operação excederia o limite técnico';
    END IF;

    IF v_lado IN ('comprar', 'compra') THEN
        v_valor_brl := ceil(v_valor_numeric)::bigint;
        IF v_valor_brl <= 0 OR v_conta.saldo_centavos < v_valor_brl THEN
            RAISE EXCEPTION 'Saldo em reais insuficiente';
        END IF;
        IF p_quantidade_estrangeira_centavos > 9000000000000000 - v_carteira_atual THEN
            RAISE EXCEPTION 'Carteira excederia o limite técnico';
        END IF;
        UPDATE public.contas SET
            saldo_centavos = saldo_centavos - v_valor_brl,
            carteira_usd_centavos = carteira_usd_centavos +
                CASE WHEN v_moeda = 'USD' THEN p_quantidade_estrangeira_centavos ELSE 0 END,
            carteira_eur_centavos = carteira_eur_centavos +
                CASE WHEN v_moeda = 'EUR' THEN p_quantidade_estrangeira_centavos ELSE 0 END
        WHERE usuario_id = v_usuario_id;
        INSERT INTO public.transacoes
            (usuario_id, titulo, valor_centavos, tipo, categoria)
        VALUES
            (v_usuario_id, 'Compra de ' || v_moeda, v_valor_brl, 'saida', 'Câmbio');
    ELSE
        v_valor_brl := floor(v_valor_numeric)::bigint;
        IF v_valor_brl <= 0 THEN
            RAISE EXCEPTION 'Quantidade pequena demais para gerar 1 centavo';
        END IF;
        IF v_carteira_atual < p_quantidade_estrangeira_centavos THEN
            RAISE EXCEPTION 'Saldo da carteira estrangeira insuficiente';
        END IF;
        IF v_valor_brl > 9000000000000000 - v_conta.saldo_centavos THEN
            RAISE EXCEPTION 'Saldo excederia o limite técnico';
        END IF;
        UPDATE public.contas SET
            saldo_centavos = saldo_centavos + v_valor_brl,
            carteira_usd_centavos = carteira_usd_centavos -
                CASE WHEN v_moeda = 'USD' THEN p_quantidade_estrangeira_centavos ELSE 0 END,
            carteira_eur_centavos = carteira_eur_centavos -
                CASE WHEN v_moeda = 'EUR' THEN p_quantidade_estrangeira_centavos ELSE 0 END
        WHERE usuario_id = v_usuario_id;
        INSERT INTO public.transacoes
            (usuario_id, titulo, valor_centavos, tipo, categoria)
        VALUES
            (v_usuario_id, 'Venda de ' || v_moeda, v_valor_brl, 'entrada', 'Câmbio');
    END IF;

    -- BRL cents debited (purchase) or credited (sale).
    RETURN v_valor_brl;
END;
$function$;

CREATE OR REPLACE FUNCTION public.atualizar_cotacoes(
    p_usd_centavos bigint,
    p_eur_centavos bigint
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_usd_centavos IS NULL OR p_eur_centavos IS NULL
       OR p_usd_centavos <= 0 OR p_eur_centavos <= 0
       OR p_usd_centavos > 9000000000000000
       OR p_eur_centavos > 9000000000000000 THEN
        RAISE EXCEPTION 'Cotações devem ser valores positivos válidos' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;
    UPDATE public.contas SET
        cotacao_usd_centavos = p_usd_centavos,
        cotacao_eur_centavos = p_eur_centavos
    WHERE usuario_id = v_usuario_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.excluir_transacao(p_transacao_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_id uuid;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_transacao_id IS NULL THEN
        RAISE EXCEPTION 'Transação inválida' USING ERRCODE = '22023';
    END IF;

    -- Single-row UPDATE takes its lock atomically. It only hides history and
    -- deliberately never reverses saldo or any other account asset.
    UPDATE public.transacoes SET excluida = true
        WHERE id = p_transacao_id AND usuario_id = v_usuario_id
    RETURNING id INTO v_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transação não encontrada' USING ERRCODE = 'P0002';
    END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.resetar_conta()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_conta public.contas%ROWTYPE;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO v_conta FROM public.contas
        WHERE usuario_id = v_usuario_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Conta não encontrada' USING ERRCODE = 'P0002';
    END IF;

    DELETE FROM public.parcelas WHERE usuario_id = v_usuario_id;
    DELETE FROM public.emprestimos WHERE usuario_id = v_usuario_id;
    DELETE FROM public.investimentos WHERE usuario_id = v_usuario_id;
    DELETE FROM public.transacoes WHERE usuario_id = v_usuario_id;
    DELETE FROM public.metas WHERE usuario_id = v_usuario_id;
    DELETE FROM public.seguros WHERE usuario_id = v_usuario_id;
    DELETE FROM public.cashbacks WHERE usuario_id = v_usuario_id;
    -- AI history and profile presentation preferences are not financial data.

    UPDATE public.contas SET
        saldo_centavos = 0,
        cofrinho_centavos = 0,
        cofrinho_rendimento_centavos = 0,
        cofrinho_atualizado_em = now(),
        cdi_anual = 0.10,
        carteira_usd_centavos = 0,
        carteira_eur_centavos = 0,
        cotacao_usd_centavos = 500,
        cotacao_eur_centavos = 550,
        fatura_cartao_centavos = 0,
        limite_emprestimo_centavos = 500000
    WHERE usuario_id = v_usuario_id;

    INSERT INTO public.metas (usuario_id, titulo, valor_alvo_centavos, icone)
    VALUES
        (v_usuario_id, 'Reserva de emergência', 100000, 'shield'),
        (v_usuario_id, 'Primeira viagem', 300000, 'plane');
    INSERT INTO public.cashbacks (usuario_id, recompensa, valor_centavos)
    VALUES
        (v_usuario_id, 'Boas-vindas Vorcaro', 1000),
        (v_usuario_id, 'Explorar investimentos', 500);
END;
$function$;

CREATE OR REPLACE FUNCTION public.registrar_pergunta_ia(p_pergunta text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_usuario_id uuid := auth.uid();
    v_pergunta text;
    v_normalizada text;
    v_digitos text;
    v_id uuid;
BEGIN
    IF v_usuario_id IS NULL THEN
        RAISE EXCEPTION 'Autenticação necessária' USING ERRCODE = '42501';
    END IF;
    IF p_pergunta IS NULL THEN
        RAISE EXCEPTION 'Pergunta obrigatória' USING ERRCODE = '22023';
    END IF;

    -- Store plain text, without markup/control characters or excess whitespace.
    v_pergunta := regexp_replace(p_pergunta, '<[^>]*>', ' ', 'g');
    v_pergunta := regexp_replace(v_pergunta, '[[:cntrl:]]+', ' ', 'g');
    v_pergunta := btrim(regexp_replace(v_pergunta, '[[:space:]]+', ' ', 'g'));
    IF v_pergunta IS NULL OR char_length(v_pergunta) NOT BETWEEN 1 AND 1000 THEN
        RAISE EXCEPTION 'Pergunta deve ter entre 1 e 1000 caracteres' USING ERRCODE = '22023';
    END IF;

    v_normalizada := translate(
        lower(v_pergunta),
        'áàâãäéèêëíìîïóòôõöúùûüç',
        'aaaaaeeeeiiiiooooouuuuc'
    );
    -- Conservative rejection also catches questions that paste secrets after
    -- otherwise harmless words. No rejected text is inserted anywhere.
    IF v_normalizada ~ '(senha|password|cvv|cvc|cpf|cartao|codigo de seguranca)' THEN
        RAISE EXCEPTION 'Não envie senhas, CPF ou dados de cartão' USING ERRCODE = '22023';
    END IF;

    v_digitos := regexp_replace(v_pergunta, '[^0-9]', '', 'g');
    IF v_pergunta ~ '\m[0-9]{11,19}\M'
       OR v_pergunta ~ '\m[0-9]{3}[ .-]?[0-9]{3}[ .-]?[0-9]{3}[- ]?[0-9]{2}\M'
       OR v_pergunta ~ '\m[0-9]{4}([ .-]?[0-9]{4}){2}[ .-]?[0-9]{1,7}\M'
       OR (v_pergunta ~ '[0-9]+[ .-]+[0-9]+'
           AND char_length(v_digitos) BETWEEN 11 AND 19) THEN
        RAISE EXCEPTION 'Não envie senhas, CPF ou dados de cartão' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.perguntas_ia (usuario_id, pergunta)
    VALUES (v_usuario_id, v_pergunta)
    RETURNING id INTO v_id;
    RETURN v_id;
END;
$function$;

-- ---------------------------------------------------------------------------
-- Auth bootstrap: profile + account + two goals + two available cashback rows.
-- One trigger function means all inserts commit or roll back with auth user.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
    v_nome text;
BEGIN
    v_nome := left(coalesce(
        nullif(btrim(NEW.raw_user_meta_data ->> 'nome'), ''),
        nullif(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
        nullif(split_part(coalesce(NEW.email, ''), '@', 1), ''),
        'Estudante'
    ), 120);

    INSERT INTO public.perfis
        (usuario_id, nome, email, foto_url, tema, modo, limite_pix_centavos)
    VALUES (
        NEW.id,
        v_nome,
        NEW.email,
        nullif(btrim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
        'nubank',
        'light',
        500000
    )
    ON CONFLICT (usuario_id) DO NOTHING;

    INSERT INTO public.contas (usuario_id) VALUES (NEW.id)
    ON CONFLICT (usuario_id) DO NOTHING;

    IF NOT EXISTS (SELECT 1 FROM public.metas WHERE usuario_id = NEW.id) THEN
        INSERT INTO public.metas (usuario_id, titulo, valor_alvo_centavos, icone)
        VALUES
            (NEW.id, 'Reserva de emergência', 100000, 'shield'),
            (NEW.id, 'Primeira viagem', 300000, 'plane');
    END IF;

    INSERT INTO public.cashbacks (usuario_id, recompensa, valor_centavos)
    VALUES
        (NEW.id, 'Boas-vindas Vorcaro', 1000),
        (NEW.id, 'Explorar investimentos', 500)
    ON CONFLICT (usuario_id, recompensa) DO NOTHING;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Recupera usuários criados no Auth antes da instalação deste schema. Os
-- comandos são idempotentes e não substituem perfis, contas ou recompensas já
-- existentes. Metas só são criadas quando o usuário ainda não possui nenhuma.
INSERT INTO public.perfis
    (usuario_id, nome, email, foto_url, tema, modo, limite_pix_centavos)
SELECT
    u.id,
    left(coalesce(
        nullif(btrim(u.raw_user_meta_data ->> 'nome'), ''),
        nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'Estudante'
    ), 120),
    u.email,
    nullif(btrim(u.raw_user_meta_data ->> 'avatar_url'), ''),
    'nubank',
    'light',
    500000
FROM auth.users AS u
ON CONFLICT (usuario_id) DO NOTHING;

INSERT INTO public.contas (usuario_id)
SELECT u.id FROM auth.users AS u
ON CONFLICT (usuario_id) DO NOTHING;

INSERT INTO public.metas (usuario_id, titulo, valor_alvo_centavos, icone)
SELECT u.id, seed.titulo, seed.valor_alvo_centavos, seed.icone
FROM auth.users AS u
CROSS JOIN (
    VALUES
        ('Reserva de emergência', 100000, 'shield'),
        ('Primeira viagem', 300000, 'plane')
) AS seed (titulo, valor_alvo_centavos, icone)
WHERE NOT EXISTS (
    SELECT 1 FROM public.metas AS m WHERE m.usuario_id = u.id
);

INSERT INTO public.cashbacks (usuario_id, recompensa, valor_centavos)
SELECT u.id, seed.recompensa, seed.valor_centavos
FROM auth.users AS u
CROSS JOIN (
    VALUES
        ('Boas-vindas Vorcaro', 1000),
        ('Explorar investimentos', 500)
) AS seed (recompensa, valor_centavos)
ON CONFLICT (usuario_id, recompensa) DO NOTHING;

-- ---------------------------------------------------------------------------
-- Function privileges: no PUBLIC/anon execution. Trigger utility is not an RPC.
-- ---------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.registrar_transacao(text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_transacao(text, bigint, text, text) TO authenticated;
REVOKE ALL ON FUNCTION public.aportar_meta(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aportar_meta(uuid, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.criar_meta(text, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.criar_meta(text, bigint, text) TO authenticated;
REVOKE ALL ON FUNCTION public.investir(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.investir(text, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.resgatar_investimento(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resgatar_investimento(uuid, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.atualizar_investimentos() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_investimentos() TO authenticated;
REVOKE ALL ON FUNCTION public.operar_cofrinho(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.operar_cofrinho(text, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.simular_cofrinho(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.simular_cofrinho(text) TO authenticated;
REVOKE ALL ON FUNCTION public.contratar_emprestimo(bigint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contratar_emprestimo(bigint, integer) TO authenticated;
REVOKE ALL ON FUNCTION public.pagar_emprestimo(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pagar_emprestimo(uuid, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.parcelar_fatura() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parcelar_fatura() TO authenticated;
REVOKE ALL ON FUNCTION public.pagar_parcela(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pagar_parcela(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.comprar_cartao(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.comprar_cartao(bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.pagar_fatura() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pagar_fatura() TO authenticated;
REVOKE ALL ON FUNCTION public.contratar_seguro(text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contratar_seguro(text, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.cancelar_seguro(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancelar_seguro(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.cobrar_seguros_mensais() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cobrar_seguros_mensais() TO authenticated;
REVOKE ALL ON FUNCTION public.resgatar_cashback(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resgatar_cashback(text) TO authenticated;
REVOKE ALL ON FUNCTION public.operar_cambio(text, text, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.operar_cambio(text, text, bigint, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.atualizar_cotacoes(bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_cotacoes(bigint, bigint) TO authenticated;
REVOKE ALL ON FUNCTION public.excluir_transacao(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.excluir_transacao(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.resetar_conta() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resetar_conta() TO authenticated;
REVOKE ALL ON FUNCTION public.registrar_pergunta_ia(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_pergunta_ia(text) TO authenticated;

GRANT USAGE ON SCHEMA public TO authenticated;

COMMIT;
