-- Proposta com aceite e assinatura do cliente (assinar.html). Cole no "SQL Editor" do Supabase e clique em Run.
-- Pode rodar de novo sem problema (versão 2: aceita projeto avulso, além do contrato mensal).
--
-- Como funciona e por que é seguro:
-- * A tabela "records" continua fechada: só as sócias leem e escrevem nela.
-- * Cada proposta enviada para assinatura ganha um link com um código longo (tabela orcamento_links). Sem o código, nada abre.
-- * Na hora de enviar, o painel guarda no link uma CÓPIA congelada do que o cliente pode ver ("termos"): a proposta,
--   as condições do contrato, os dados da Bôdhi Marketing e o modelo de contrato. O cliente nunca lê a tabela records.
-- * O cliente usa só duas funções: ver o link dele e responder (conversar, aceitar, mandar os dados, assinar).
-- * Ao assinar, o banco guarda o texto do contrato, a assinatura (imagem), data, hora, IP e aparelho, e o código SHA-256 do texto.
--   Depois de assinado, nada mais muda pelo link. O banco cria o contrato e cria ou atualiza a ficha do cliente.
-- * As sócias assinam pelo painel (coluna "bodhi").

create table if not exists public.orcamento_links (
  token          text primary key,
  proposta_id    text not null,
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  criado_por     text,
  termos         jsonb not null default '{}'::jsonb,
  validade       date,
  vistas         integer not null default 0,
  vista_em       timestamptz,
  vista_ultima   timestamptz,
  conversar_em   timestamptz,
  conversar_msg  text,
  aceita_em      timestamptz,
  pacote         integer,
  dados          jsonb,
  dados_em       timestamptz,
  assinatura     jsonb,
  assinada_em    timestamptz,
  bodhi          jsonb not null default '[]'::jsonb,
  contrato_id    text,
  cliente_id     text
);
create index if not exists orcamento_links_proposta on public.orcamento_links (proposta_id);

alter table public.orcamento_links enable row level security;
drop policy if exists "socias gerenciam orcamentos" on public.orcamento_links;
create policy "socias gerenciam orcamentos" on public.orcamento_links for all to authenticated
  using (public.eh_socia()) with check (public.eh_socia());

-- O que o cliente vê. p_contar = false quando a sócia abre "Ver como o cliente" (não conta como visualização).
create or replace function public.orcamento_ver(p_token text, p_contar boolean default true) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v public.orcamento_links;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into v from orcamento_links where token = p_token and ativo;
  if v.token is null then return null; end if;

  if p_contar and v.assinada_em is null then
    update orcamento_links set vistas = vistas + 1, vista_em = coalesce(vista_em, now()), vista_ultima = now() where token = p_token;
  end if;

  return jsonb_build_object(
    'termos', v.termos,
    'validade', v.validade,
    'vencida', v.validade is not null and v.validade < v_hoje and v.aceita_em is null,
    'conversarEm', v.conversar_em,
    'aceitaEm', v.aceita_em,
    'pacote', v.pacote,
    'dados', v.dados,
    'assinadaEm', v.assinada_em,
    'assinatura', case when v.assinatura is null then null else jsonb_build_object(
      'nome', v.assinatura->>'nome', 'cpf', v.assinatura->>'cpf', 'img', v.assinatura->>'img',
      'aparelho', v.assinatura->>'aparelho', 'ip', v.assinatura->>'ip', 'hash', v.assinatura->>'hash', 'texto', v.assinatura->>'texto') end,
    'bodhi', (select coalesce(jsonb_agg(jsonb_build_object('nome', b->>'nome', 'img', b->>'img', 'quando', b->>'quando')), '[]'::jsonb) from jsonb_array_elements(v.bodhi) b)
  );
end $$;

-- Resposta do cliente. p_acao: 'conversar' | 'aceitar' | 'dados' | 'assinar'. Devolve {ok:true} ou {ok:false, erro:'...'}.
create or replace function public.orcamento_responder(p_token text, p_acao text, p_dados jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  v public.orcamento_links;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_d jsonb := coalesce(p_dados, '{}'::jsonb);
  v_limpo jsonb;
  v_texto text;
  v_img text;
  v_ip text;
  v_pacote integer;
  v_valor numeric;
  v_cli text;
  v_contrato text;
  v_existe boolean;
  v_rep text;
  v_agora text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_t jsonb;
  v_avulso boolean;
begin
  select * into v from orcamento_links where token = p_token and ativo for update;
  if v.token is null then return jsonb_build_object('ok', false, 'erro', 'link'); end if;
  if v.assinada_em is not null then return jsonb_build_object('ok', false, 'erro', 'assinado'); end if;
  v_t := v.termos;
  v_avulso := coalesce(v_t->'contrato'->>'tipo', '') = 'avulso';

  if p_acao = 'conversar' then
    update orcamento_links set conversar_em = now(), conversar_msg = left(btrim(coalesce(v_d->>'msg', '')), 1000) where token = p_token;
    return jsonb_build_object('ok', true);
  end if;

  if p_acao = 'aceitar' then
    if v.validade is not null and v.validade < v_hoje and v.aceita_em is null then return jsonb_build_object('ok', false, 'erro', 'vencida'); end if;
    if v_t->'proposta'->>'pacotesModo' = 'alternativas' then
      v_pacote := nullif(v_d->>'pacote', '')::integer;
      if v_pacote is null or v_pacote < 0 or v_pacote >= jsonb_array_length(coalesce(v_t->'proposta'->'pacotes', '[]'::jsonb)) then
        return jsonb_build_object('ok', false, 'erro', 'pacote');
      end if;
    end if;
    update orcamento_links set aceita_em = coalesce(aceita_em, now()), pacote = coalesce(v_pacote, pacote) where token = p_token;
    return jsonb_build_object('ok', true);
  end if;

  if p_acao = 'dados' then
    if v.aceita_em is null then return jsonb_build_object('ok', false, 'erro', 'aceite'); end if;
    v_limpo := jsonb_build_object(
      'razao', left(btrim(coalesce(v_d->>'razao', '')), 200),
      'documento', left(regexp_replace(coalesce(v_d->>'documento', ''), '[^0-9]', '', 'g'), 14),
      'cep', left(regexp_replace(coalesce(v_d->>'cep', ''), '[^0-9]', '', 'g'), 8),
      'endereco', left(btrim(coalesce(v_d->>'endereco', '')), 300),
      'representante', left(btrim(coalesce(v_d->>'representante', '')), 120),
      'representanteCpf', left(regexp_replace(coalesce(v_d->>'representanteCpf', ''), '[^0-9]', '', 'g'), 11),
      'email', left(btrim(coalesce(v_d->>'email', '')), 160),
      'whatsapp', left(btrim(coalesce(v_d->>'whatsapp', '')), 40));
    if v_limpo->>'razao' = '' or length(v_limpo->>'documento') not in (11, 14) or v_limpo->>'endereco' = ''
       or v_limpo->>'representante' = '' or length(v_limpo->>'representanteCpf') <> 11 or position('@' in v_limpo->>'email') = 0 then
      return jsonb_build_object('ok', false, 'erro', 'dados');
    end if;
    update orcamento_links set dados = v_limpo, dados_em = now() where token = p_token;
    return jsonb_build_object('ok', true);
  end if;

  if p_acao = 'assinar' then
    if v.aceita_em is null or v.dados is null then return jsonb_build_object('ok', false, 'erro', 'dados'); end if;
    v_texto := coalesce(v_d->>'texto', '');
    v_img := coalesce(v_d->>'img', '');
    if length(v_texto) < 200 or length(v_texto) > 80000 then return jsonb_build_object('ok', false, 'erro', 'texto'); end if;
    if v_img not like 'data:image/png;base64,%' or length(v_img) > 400000 then return jsonb_build_object('ok', false, 'erro', 'assinatura'); end if;
    begin
      v_ip := split_part(coalesce(current_setting('request.headers', true)::json->>'x-forwarded-for', ''), ',', 1);
    exception when others then v_ip := '';
    end;

    -- Valor: o pacote escolhido (propostas com alternativas) ou o valor das condições.
    if v_t->'proposta'->>'pacotesModo' = 'alternativas' and v.pacote is not null then
      v_valor := nullif(v_t->'proposta'->'pacotes'->v.pacote->>'preco', '')::numeric;
    else
      v_valor := nullif(v_t->'contrato'->>'valor', '')::numeric;
    end if;
    v_rep := (v.dados->>'representante') || ', CPF ' || regexp_replace(v.dados->>'representanteCpf', '^(\d{3})(\d{3})(\d{3})(\d{2})$', '\1.\2.\3-\4');

    update orcamento_links set assinada_em = now(), assinatura = jsonb_build_object(
      'nome', v.dados->>'representante', 'cpf', v.dados->>'representanteCpf', 'img', v_img, 'texto', v_texto,
      'hash', encode(sha256(convert_to(v_texto, 'UTF8')), 'hex'), 'ip', v_ip, 'aparelho', left(coalesce(v_d->>'aparelho', ''), 300))
    where token = p_token;

    -- Ficha do cliente: atualiza a que já existe ou cria uma nova.
    -- Projeto avulso com cliente que já existe: só completa os dados da empresa (não mexe em mensalidade nem status).
    v_cli := nullif(v_t->>'clienteId', '');
    v_existe := v_cli is not null and exists (select 1 from records where kind = 'cliente' and id = v_cli);
    if v_existe and v_avulso then
      update records set updated_by = 'assinatura do cliente', data = data || jsonb_build_object(
        'atualizadoEm', v_agora,
        'empresa', coalesce(data->'empresa', '{}'::jsonb) || jsonb_build_object('razao', v.dados->>'razao', 'cnpj', v.dados->>'documento', 'endereco', v.dados->>'endereco', 'representante', v_rep))
      where kind = 'cliente' and id = v_cli;
    elsif v_existe then
      update records set updated_by = 'assinatura do cliente', data = data || jsonb_build_object(
        'status', 'ativo', 'mensalidade', v_valor, 'atualizadoEm', v_agora,
        'inicio', coalesce(nullif(data->>'inicio', ''), v_t->'contrato'->>'inicio'),
        'empresa', coalesce(data->'empresa', '{}'::jsonb) || jsonb_build_object('razao', v.dados->>'razao', 'cnpj', v.dados->>'documento', 'endereco', v.dados->>'endereco', 'representante', v_rep))
      where kind = 'cliente' and id = v_cli;
    else
      v_cli := 'c' || substr(md5(random()::text || clock_timestamp()::text), 1, 11);
      insert into records (kind, id, data, updated_by) values ('cliente', v_cli, jsonb_build_object(
        'id', v_cli, 'nome', coalesce(nullif(v_t->'proposta'->>'clienteNome', ''), v.dados->>'razao'), 'status', 'ativo', 'modelo', case when v_avulso then 'pontual' else 'recorrente' end,
        'mensalidade', v_valor, 'inicio', v_t->'contrato'->>'inicio',
        'contato', concat_ws(' · ', v.dados->>'representante', v.dados->>'email', nullif(v.dados->>'whatsapp', '')),
        'whatsapp', coalesce(v.dados->>'whatsapp', ''),
        'pagamento', case when v_avulso then concat_ws(', ', nullif(v_t->'contrato'->>'condicoesPagamento', ''), 'via ' || nullif(v_t->'contrato'->>'formaPagamento', ''))
                     else concat_ws(', ', 'Todo dia ' || (v_t->'contrato'->>'diaPagamento'), 'via ' || nullif(v_t->'contrato'->>'formaPagamento', '')) end,
        'escopo', coalesce(v_t->'contrato'->'escopo', '[]'::jsonb),
        'empresa', jsonb_build_object('razao', v.dados->>'razao', 'cnpj', v.dados->>'documento', 'endereco', v.dados->>'endereco', 'representante', v_rep),
        'criadoEm', v_agora, 'atualizadoEm', v_agora), 'assinatura do cliente');
    end if;

    -- Contrato: as condições congeladas no envio + os dados do cliente.
    v_contrato := 'k' || substr(md5(random()::text || clock_timestamp()::text), 1, 11);
    insert into records (kind, id, data, updated_by) values ('contrato', v_contrato,
      coalesce(v_t->'contrato', '{}'::jsonb) || jsonb_build_object(
        'id', v_contrato, 'clienteId', v_cli, 'valor', v_valor,
        'propriedade', coalesce(nullif(v_t->'contrato'->>'propriedade', ''), v.dados->>'razao'),
        'contratanteRazao', v.dados->>'razao', 'contratanteCnpj', v.dados->>'documento',
        'contratanteEndereco', v.dados->>'endereco', 'contratanteRepresentante', v_rep,
        'dataAssinatura', to_char(v_hoje, 'YYYY-MM-DD'), 'propostaId', v.proposta_id, 'orcamentoToken', v.token,
        'assinadoOnline', true, 'criadoEm', v_agora, 'atualizadoEm', v_agora), 'assinatura do cliente');

    update orcamento_links set contrato_id = v_contrato, cliente_id = v_cli where token = p_token;
    update records set updated_by = 'assinatura do cliente', data = data || jsonb_build_object('status', 'aceita', 'clienteId', v_cli, 'contratoId', v_contrato, 'atualizadoEm', v_agora)
      where kind = 'proposta' and id = v.proposta_id;
    return jsonb_build_object('ok', true);
  end if;

  return jsonb_build_object('ok', false, 'erro', 'acao');
end $$;

revoke all on function public.orcamento_ver(text, boolean) from public;
revoke all on function public.orcamento_responder(text, text, jsonb) from public;
grant execute on function public.orcamento_ver(text, boolean) to anon, authenticated;
grant execute on function public.orcamento_responder(text, text, jsonb) to anon, authenticated;
