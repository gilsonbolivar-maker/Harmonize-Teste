-- Harmonize 2.1.0. Revisar e aplicar manualmente sobre o esquema da 003.
-- Cria configurações, catálogo complementar, termos, evoluções, pacotes,
-- retornos, vínculos de agenda, movimentos de lote, pagamentos e registros
-- de anonimização. Adiciona auditoria, índices, funções, proteção de agenda
-- e saldo, uma trava interna da agenda, políticas RLS e o bucket privado
-- clinica-fotos.
-- ALERTA: confira as políticas RLS antigas antes de aplicar. Políticas
-- permissivas se somam. Esta migração preserva as políticas antigas e limita
-- seu alcance com políticas restritivas e privilégios. O agendamento público
-- da 003 perde acesso. Pressupõe UUIDs clínicos e clinica_servicos.id numérico.
begin;

create table if not exists public.clinica_configuracao (
  id integer primary key check (id = 1),
  dados jsonb not null check (jsonb_typeof(dados) = 'object')
);
create table if not exists public.clinica_catalogo (
  servico_id integer primary key references public.clinica_servicos(id) on delete cascade,
  preco numeric(12,2) not null default 0 check (preco >= 0),
  revisao integer not null default 0 check (revisao >= 0),
  manutencao integer not null default 0 check (manutencao >= 0),
  termo text not null default '',
  orientacoes text not null default ''
);
create table if not exists public.clinica_termos (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.clinica_pacientes(id) on delete cascade,
  servico_id integer references public.clinica_servicos(id) on delete set null,
  tipo text not null check (tipo in ('procedimento','imagem_clinica','imagem_divulgacao')),
  texto text not null check (btrim(texto) <> ''),
  assinatura text not null check (assinatura like 'data:image/png;base64,%')
);
create table if not exists public.clinica_pacotes (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.clinica_pacientes(id) on delete cascade,
  servico_id integer not null references public.clinica_servicos(id),
  sessoes integer not null check (sessoes > 0),
  usadas integer not null default 0 check (usadas >= 0 and usadas <= sessoes),
  valor numeric(12,2) not null check (valor > 0),
  forma text not null
);
create table if not exists public.clinica_evolucoes (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.clinica_pacientes(id) on delete cascade,
  marcacao_id uuid unique references public.clinica_marcacoes(id) on delete set null,
  data date not null,
  servicos integer[] not null check (cardinality(servicos) > 0),
  regiao text not null default '',
  tecnica text not null default '',
  anestesia text not null default '',
  intercorrencias text not null default '',
  orientacoes text not null default '',
  notas text not null default '',
  usos jsonb not null default '[]' check (jsonb_typeof(usos) = 'array'),
  pontos jsonb not null default '[]' check (jsonb_typeof(pontos) = 'array'),
  pacote_id uuid references public.clinica_pacotes(id) on delete set null,
  editado_em timestamptz
);
alter table public.clinica_evolucoes add column if not exists editado_em timestamptz;
create table if not exists public.clinica_retornos (
  id uuid primary key default gen_random_uuid(),
  paciente_id uuid not null references public.clinica_pacientes(id) on delete cascade,
  servico_id integer not null references public.clinica_servicos(id),
  evolucao_id uuid references public.clinica_evolucoes(id) on delete cascade,
  marcacao_id uuid references public.clinica_marcacoes(id) on delete set null,
  data date not null,
  tipo text not null check (tipo in ('revisao','manutencao')),
  status text not null default 'pendente' check (status in ('pendente','contatado','dispensado','marcado')),
  unique (evolucao_id, servico_id, tipo)
);
create table if not exists public.clinica_vinculos_agenda (
  id uuid primary key references public.clinica_marcacoes(id) on delete cascade,
  original_id uuid references public.clinica_marcacoes(id) on delete set null,
  retorno_id uuid unique references public.clinica_retornos(id) on delete set null,
  motivo_cancelamento text
);
create table if not exists public.clinica_lotes_uso (
  id uuid primary key default gen_random_uuid(),
  estoque_id uuid not null references public.clinica_estoque(id),
  evolucao_id uuid references public.clinica_evolucoes(id) on delete set null,
  quantidade numeric not null,
  motivo text not null,
  fornecedor text,
  lote text not null,
  validade date,
  produto text not null
);
create table if not exists public.clinica_pagamentos (
  id uuid primary key references public.clinica_financeiro(id) on delete cascade,
  marcacao_id uuid unique references public.clinica_marcacoes(id) on delete set null,
  parcelas integer not null default 1 check (parcelas between 1 and 24),
  desconto numeric(12,2) not null default 0 check (desconto >= 0)
);
create table if not exists public.clinica_anonimizacoes (
  id uuid primary key default gen_random_uuid()
);

create index if not exists harmonize_equipe_email_idx on public.clinica_equipe (lower(email));
create index if not exists harmonize_marcacoes_inicio_idx on public.clinica_marcacoes (inicio);
create index if not exists harmonize_bloqueios_inicio_idx on public.clinica_bloqueios (inicio);
create index if not exists harmonize_termos_paciente_idx on public.clinica_termos (paciente_id, tipo);
create index if not exists harmonize_evolucoes_paciente_idx on public.clinica_evolucoes (paciente_id, data desc);
create index if not exists harmonize_retornos_prazo_idx on public.clinica_retornos (status, data);
create index if not exists harmonize_retornos_paciente_idx on public.clinica_retornos (paciente_id);
create index if not exists harmonize_pacotes_paciente_idx on public.clinica_pacotes (paciente_id);
create index if not exists harmonize_lotes_codigo_idx on public.clinica_lotes_uso (lote, produto);

create or replace function public.harmonize_papel()
returns text language sql stable security definer set search_path = ''
as $$
  select e.papel::text
  from public.clinica_equipe e
  where lower(e.email) = lower(auth.jwt()->>'email')
    and e.papel::text in ('dentista','assistente')
  order by case when e.papel::text = 'assistente' then 0 else 1 end
  limit 1
$$;
revoke all on function public.harmonize_papel() from public, anon, authenticated;
grant execute on function public.harmonize_papel() to authenticated;

create or replace function public.harmonize_auditoria()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid();
    new.criado_em := statement_timestamp();
  else
    new.criado_por := old.criado_por;
    new.criado_em := old.criado_em;
  end if;
  new.alterado_por := auth.uid();
  new.alterado_em := statement_timestamp();
  return new;
end
$$;

do $$
declare
  tabela text;
  comando text;
  acesso_leitura text;
  dentista constant text := '((select public.harmonize_papel()) = ''dentista'')';
  sequencia text;
begin
  foreach tabela in array array['clinica_configuracao','clinica_catalogo','clinica_termos',
    'clinica_pacotes','clinica_evolucoes','clinica_retornos','clinica_vinculos_agenda',
    'clinica_lotes_uso','clinica_pagamentos','clinica_anonimizacoes'] loop
    execute format('alter table public.%I add column if not exists criado_em timestamptz not null default now(),
      add column if not exists criado_por uuid, add column if not exists alterado_em timestamptz not null default now(),
      add column if not exists alterado_por uuid', tabela);
    execute format('drop trigger if exists harmonize_auditoria on public.%I', tabela);
    execute format('create trigger harmonize_auditoria before insert or update on public.%I
      for each row execute function public.harmonize_auditoria()', tabela);
  end loop;
  foreach tabela in array array['clinica_equipe','clinica_servicos','clinica_pacientes','clinica_prontuarios',
    'clinica_marcacoes','clinica_bloqueios','clinica_mapas_faciais','clinica_fotos','clinica_estoque','clinica_financeiro',
    'clinica_configuracao','clinica_catalogo','clinica_termos','clinica_pacotes','clinica_evolucoes','clinica_retornos',
    'clinica_vinculos_agenda','clinica_lotes_uso','clinica_pagamentos','clinica_anonimizacoes'] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all on public.%I from public, anon, authenticated', tabela);
    execute format('grant select, insert, update, delete on public.%I to authenticated', tabela);
    execute format('drop policy if exists harmonize_dentista on public.%I', tabela);
    execute format('create policy harmonize_dentista on public.%I to authenticated using (%s) with check (%s)', tabela, dentista, dentista);
    execute format('drop policy if exists harmonize_anon on public.%I', tabela);
    execute format('create policy harmonize_anon on public.%I as restrictive to anon using (false) with check (false)', tabela);
    execute format('drop policy if exists harmonize_perfil on public.%I', tabela);
    execute format('drop policy if exists harmonize_leitura_agenda on public.%I', tabela);
    acesso_leitura := dentista;
    if tabela = 'clinica_equipe' then
      acesso_leitura := acesso_leitura || ' or lower(email) = lower(auth.jwt()->>''email'')';
      execute 'create policy harmonize_perfil on public.clinica_equipe for select to authenticated
        using (lower(email) = lower(auth.jwt()->>''email''))';
    elsif tabela in ('clinica_servicos','clinica_configuracao') then
      acesso_leitura := acesso_leitura || ' or (select public.harmonize_papel()) = ''assistente''';
      execute format('create policy harmonize_leitura_agenda on public.%I for select to authenticated
        using ((select public.harmonize_papel()) = ''assistente'')', tabela);
    end if;
    execute format('drop policy if exists harmonize_limite_select on public.%I', tabela);
    execute format('create policy harmonize_limite_select on public.%I as restrictive for select to authenticated using (%s)', tabela, acesso_leitura);
    foreach comando in array array['insert','update','delete'] loop
      execute format('drop policy if exists %I on public.%I', 'harmonize_limite_' || comando, tabela);
      execute format('create policy %I on public.%I as restrictive for %s to authenticated %s %s',
        'harmonize_limite_' || comando, tabela, comando,
        case when comando <> 'insert' then 'using (' || dentista || ')' else '' end,
        case when comando <> 'delete' then 'with check (' || dentista || ')' else '' end);
    end loop;
  end loop;
  sequencia := pg_get_serial_sequence('public.clinica_servicos','id');
  if sequencia is not null then
    execute format('grant usage on sequence %s to authenticated', sequencia);
  end if;
end
$$;

-- As tabelas de pacientes, marcações e bloqueios têm acesso direto restrito
-- à dentista. A assistente opera por funções com projeções e campos explícitos.
create or replace function public.harmonize_agenda(p_inicio timestamptz, p_fim timestamptz)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  papel text := public.harmonize_papel();
  marcacoes jsonb;
  vinculos jsonb;
begin
  if coalesce(papel, '') not in ('dentista','assistente') then raise insufficient_privilege; end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim - p_inicio > interval '200 days' then
    raise exception 'Período de agenda inválido.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'paciente_id',m.paciente_id,'servico_id',m.servico_id,
    'inicio',m.inicio,'fim',m.fim,'observacao',m.observacao,'status',m.status) order by m.inicio), '[]')
    into marcacoes from public.clinica_marcacoes m where m.inicio < p_fim and m.fim > p_inicio;
  select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'original_id',v.original_id,
    'retorno_id',v.retorno_id,'motivo_cancelamento',v.motivo_cancelamento)), '[]')
    into vinculos from public.clinica_vinculos_agenda v
    join public.clinica_marcacoes m on m.id = v.id where m.inicio < p_fim and m.fim > p_inicio;
  return jsonb_build_object(
    'pacientes', (select coalesce(jsonb_agg(
      jsonb_build_object('id',p.id,'nome',p.nome,'telefone',p.telefone,'nascimento',p.nascimento) ||
      case when papel = 'dentista' then jsonb_build_object('em_tratamento',p.em_tratamento,'criado_em',p.criado_em,'observacoes',p.observacoes)
        else '{}'::jsonb end order by p.nome), '[]') from public.clinica_pacientes p
      where p.nome <> 'Paciente anonimizado'),
    'marcacoes', marcacoes, 'vinculos', vinculos,
    'bloqueios', (select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'inicio',b.inicio,'fim',b.fim,'motivo',b.motivo) order by b.inicio), '[]')
      from public.clinica_bloqueios b where b.inicio < p_fim and b.fim > p_inicio)
  );
end
$$;

-- A linha de controle também torna concorrência visível para transações com
-- snapshot fixo. Nesses casos o PostgreSQL pode pedir nova tentativa (40001).
create table if not exists public.clinica_trava_agenda (
  id boolean primary key check (id),
  versao boolean not null default false
);
revoke all on public.clinica_trava_agenda from public, anon, authenticated;
alter table public.clinica_trava_agenda enable row level security;
insert into public.clinica_trava_agenda(id) values (true) on conflict (id) do nothing;

create or replace function public.harmonize_conflito_agenda()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  em_marcacao boolean := tg_table_name = 'clinica_marcacoes';
  situacao text := to_jsonb(new)->>'status';
begin
  if new.inicio is null or new.fim is null or new.fim <= new.inicio then raise exception 'Faixa de horário inválida.'; end if;
  if em_marcacao and situacao = 'cancelado' then return new; end if;
  if em_marcacao and tg_op = 'UPDATE' then
    if old.inicio = new.inicio and old.fim = new.fim and (to_jsonb(old)->>'status') <> 'cancelado' then
      return new;
    end if;
  end if;
  -- A mesma trava serializa inserções e mudanças de intervalo nas duas tabelas.
  perform pg_advisory_xact_lock(73457001);
  update public.clinica_trava_agenda set versao = not versao where id;
  if exists (select 1 from public.clinica_marcacoes m where m.status::text <> 'cancelado'
    and (not em_marcacao or m.id <> new.id) and m.inicio < new.fim and m.fim > new.inicio) then
    raise exception using errcode = '23P01', message = 'Conflito com marcação existente.';
  end if;
  if exists (select 1 from public.clinica_bloqueios b where (em_marcacao or b.id <> new.id)
    and b.inicio < new.fim and b.fim > new.inicio) then
    raise exception using errcode = '23P01', message = 'Conflito com bloqueio existente.';
  end if;
  return new;
end
$$;
drop trigger if exists harmonize_conflito on public.clinica_marcacoes;
create trigger harmonize_conflito before insert or update of inicio, fim, status on public.clinica_marcacoes
for each row execute function public.harmonize_conflito_agenda();
drop trigger if exists harmonize_conflito on public.clinica_bloqueios;
create trigger harmonize_conflito before insert or update of inicio, fim on public.clinica_bloqueios
for each row execute function public.harmonize_conflito_agenda();

create or replace function public.harmonize_gravar_agenda(p_acao jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  papel text := public.harmonize_papel();
  acao text := p_acao->>'tipo';
  m public.clinica_marcacoes%rowtype;
  existente public.clinica_marcacoes%rowtype;
  p public.clinica_pacientes%rowtype;
  b public.clinica_bloqueios%rowtype;
  original uuid := (p_acao->'vinculo'->>'original_id')::uuid;
  retorno uuid := (p_acao->'vinculo'->>'retorno_id')::uuid;
  alvo uuid := (p_acao->>'id')::uuid;
  r public.clinica_retornos%rowtype;
  s public.clinica_servicos%rowtype;
  cfg jsonb;
  hora_local timestamp;
  fecha time;
  abre time;
  intervalo integer;
begin
  if coalesce(papel, '') not in ('dentista','assistente') then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73457001);
  case acao
    when 'marcacao' then
      m := jsonb_populate_record(null::public.clinica_marcacoes, p_acao->'dados');
      if (p_acao->>'novo')::boolean and exists (select 1 from public.clinica_marcacoes where id = m.id) then return; end if;
      select * into s from public.clinica_servicos where id = m.servico_id;
      if not found or (not s.ativo and coalesce((p_acao->>'novo')::boolean, false)) then raise exception 'Procedimento indisponível.'; end if;
      if m.fim <> m.inicio + make_interval(mins => s.duracao_min) then raise exception 'Duração do horário inválida.'; end if;
      select dados into cfg from public.clinica_configuracao where id = 1;
      hora_local := m.inicio at time zone 'America/Bahia';
      abre := coalesce((cfg->>'abre')::time, time '08:00');
      fecha := coalesce((cfg->>'fecha')::time, time '18:00');
      intervalo := coalesce((cfg->>'intervaloMin')::integer, 30);
      if intervalo < 5 or hora_local::time < abre or
        (m.fim at time zone 'America/Bahia')::date <> hora_local::date or
        (m.fim at time zone 'America/Bahia')::time > fecha or
        mod(extract(epoch from (hora_local::time - abre))::integer, intervalo * 60) <> 0 or
        not (coalesce(cfg->'diasAtendimento','[1,2,3,4,5,6]') @> to_jsonb(extract(dow from hora_local)::integer)) then
        raise exception 'Horário fora do expediente.';
      end if;
      if p_acao ? 'paciente' then
        p := jsonb_populate_record(null::public.clinica_pacientes, p_acao->'paciente');
        if p.id is distinct from m.paciente_id or coalesce(btrim(p.nome),'') = '' then raise exception 'Cadastro de paciente inválido.'; end if;
        insert into public.clinica_pacientes(id,nome,telefone,nascimento)
          values (p.id,p.nome,p.telefone,p.nascimento) on conflict (id) do nothing;
        if found and nullif(p_acao->>'consentimento','') is not null then
          insert into public.clinica_prontuarios(paciente_id,dados,atualizado_em) values(p.id,
            jsonb_build_object('consentSigned',true,'consentimento_em',(p_acao->>'consentimento')::timestamptz),now())
            on conflict (paciente_id) do nothing;
        end if;
      end if;
      if not exists (select 1 from public.clinica_pacientes where id = m.paciente_id and nome <> 'Paciente anonimizado') then
        raise exception 'Paciente indisponível.';
      end if;
      if retorno is not null then
        if papel <> 'dentista' then raise insufficient_privilege; end if;
        select * into r from public.clinica_retornos where id = retorno for update;
        if not found or r.status not in ('pendente','contatado') or r.servico_id <> m.servico_id or r.paciente_id <> m.paciente_id then
          raise exception 'Retorno indisponível.';
        end if;
        original := r.marcacao_id;
      end if;
      if original is not null and not exists (select 1 from public.clinica_marcacoes
        where id = original and paciente_id = m.paciente_id and servico_id = m.servico_id and status::text = 'atendido') then
        raise exception 'Marcação original inválida.';
      end if;
      if original is not null and retorno is null and exists (select 1 from public.clinica_vinculos_agenda v
        join public.clinica_marcacoes a on a.id = v.id where v.original_id = original and a.status::text <> 'cancelado') then
        raise exception 'Já existe um retorno ligado a este horário.';
      end if;
      if original is not null and retorno is null then
        select id into retorno from public.clinica_retornos where marcacao_id=original and servico_id=m.servico_id
          and paciente_id=m.paciente_id and status in ('pendente','contatado')
          order by case when tipo='revisao' then 0 else 1 end, data limit 1 for update;
      end if;
      if (p_acao->>'novo')::boolean then
        insert into public.clinica_marcacoes(id,paciente_id,servico_id,inicio,fim,observacao,status)
          values (m.id,m.paciente_id,m.servico_id,m.inicio,m.fim,m.observacao,'marcado');
        if original is not null or retorno is not null then
          insert into public.clinica_vinculos_agenda(id,original_id,retorno_id) values (m.id,original,retorno);
          update public.clinica_retornos set status = 'marcado' where id = retorno;
        end if;
      else
        select * into existente from public.clinica_marcacoes where id = m.id for update;
        if not found or existente.status::text not in ('marcado','confirmado') then raise exception 'Marcação indisponível para remarcar.'; end if;
        if exists (select 1 from public.clinica_vinculos_agenda v where v.id=m.id and (v.original_id is not null or v.retorno_id is not null))
          and (existente.paciente_id is distinct from m.paciente_id or existente.servico_id is distinct from m.servico_id) then
          raise exception 'Para remarcar um retorno, mantenha o paciente e o procedimento.';
        end if;
        update public.clinica_marcacoes set paciente_id=m.paciente_id, servico_id=m.servico_id,
          inicio=m.inicio, fim=m.fim, observacao=m.observacao, status='marcado' where id=m.id;
      end if;
    when 'status' then
      m := jsonb_populate_record(null::public.clinica_marcacoes, p_acao);
      select * into existente from public.clinica_marcacoes where id=alvo for update;
      if not found then raise exception 'Marcação indisponível.'; end if;
      if existente.status = m.status then return; end if;
      if m.status is null or m.status::text not in ('confirmado','atendido','faltou','cancelado')
        or existente.status::text not in ('marcado','confirmado') then raise exception 'Esta mudança de status não está disponível.'; end if;
      update public.clinica_marcacoes set status=m.status where id=alvo;
      if m.status::text='cancelado' then
        update public.clinica_retornos set status='pendente' where id=(
          select v.retorno_id from public.clinica_vinculos_agenda v where v.id=alvo) and status='marcado';
        insert into public.clinica_vinculos_agenda(id,motivo_cancelamento) values (alvo,nullif(p_acao->>'motivo',''))
          on conflict (id) do update set motivo_cancelamento=excluded.motivo_cancelamento, retorno_id=null;
      end if;
    when 'nota' then
      update public.clinica_marcacoes set observacao=nullif(btrim(p_acao->>'observacao'),'') where id=alvo;
      if not found then raise exception 'Marcação indisponível.'; end if;
    when 'bloqueio' then
      b := jsonb_populate_record(null::public.clinica_bloqueios, p_acao->'dados');
      if exists (select 1 from public.clinica_bloqueios where id=b.id) then return; end if;
      insert into public.clinica_bloqueios(id,inicio,fim,motivo) values (b.id,b.inicio,b.fim,b.motivo);
    when 'desbloquear' then
      delete from public.clinica_bloqueios where id=alvo;
    else raise exception 'Ação de agenda inválida.';
  end case;
end
$$;

create index if not exists harmonize_lotes_estoque_idx on public.clinica_lotes_uso (estoque_id, criado_em desc);

create or replace function public.harmonize_salvar_paciente(p_paciente jsonb, p_dados jsonb, p_novo boolean)
returns void language plpgsql set search_path = ''
as $$
declare
  p public.clinica_pacientes%rowtype := jsonb_populate_record(null::public.clinica_pacientes,p_paciente);
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  if coalesce(btrim(p.nome),'') = '' or p.nome='Paciente anonimizado' then raise exception 'Informe o nome do paciente.'; end if;
  if p_novo then
    insert into public.clinica_pacientes(id,nome,telefone,nascimento,observacoes,em_tratamento)
      values(p.id,p.nome,p.telefone,p.nascimento,p.observacoes,p.em_tratamento) on conflict (id) do nothing;
  else
    update public.clinica_pacientes set nome=p.nome,telefone=p.telefone,nascimento=p.nascimento,observacoes=p.observacoes,
      em_tratamento=p.em_tratamento where id=p.id and nome <> 'Paciente anonimizado';
    if not found then raise exception 'Paciente indisponível.'; end if;
  end if;
  insert into public.clinica_prontuarios(paciente_id,dados,atualizado_em) values(p.id,p_dados,now())
    on conflict (paciente_id) do update set dados=excluded.dados, atualizado_em=excluded.atualizado_em;
end
$$;

create or replace function public.harmonize_catalogo(p_id integer, p_servico jsonb, p_extra jsonb)
returns void language plpgsql set search_path = ''
as $$
declare
  s public.clinica_servicos%rowtype := jsonb_populate_record(null::public.clinica_servicos,p_servico);
  c public.clinica_catalogo%rowtype := jsonb_populate_record(null::public.clinica_catalogo,p_extra);
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  if coalesce(btrim(s.nome),'') = '' or s.duracao_min not between 5 and 600 then raise exception 'Informe nome e duração válidos.'; end if;
  if p_id is null then
    insert into public.clinica_servicos(nome,area,duracao_min,ativo) values(s.nome,s.area,s.duracao_min,s.ativo) returning id into p_id;
  else
    update public.clinica_servicos set nome=s.nome,area=s.area,duracao_min=s.duracao_min,ativo=s.ativo where id=p_id;
    if not found then raise exception 'Procedimento indisponível.'; end if;
  end if;
  insert into public.clinica_catalogo(servico_id,preco,revisao,manutencao,termo,orientacoes)
    values(p_id,c.preco,c.revisao,c.manutencao,c.termo,c.orientacoes) on conflict (servico_id) do update
    set preco=excluded.preco,revisao=excluded.revisao,manutencao=excluded.manutencao,termo=excluded.termo,orientacoes=excluded.orientacoes;
end
$$;

-- Mantém a evolução e a baixa na mesma transação.
drop policy if exists harmonize_evolucao_rpc on public.clinica_evolucoes;
create policy harmonize_evolucao_rpc on public.clinica_evolucoes as restrictive for insert to authenticated
  with check (false);
drop policy if exists harmonize_evolucao_rpc_upd on public.clinica_evolucoes;
create policy harmonize_evolucao_rpc_upd on public.clinica_evolucoes as restrictive for update to authenticated
  using (false) with check (false);

create or replace function public.harmonize_salvar_evolucao(p_dados jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  e public.clinica_evolucoes%rowtype := jsonb_populate_record(null::public.clinica_evolucoes,p_dados);
  anterior public.clinica_evolucoes%rowtype;
  existe boolean := false;
  item public.clinica_estoque%rowtype;
  movimento public.clinica_lotes_uso%rowtype;
  insumo jsonb;
  prazo record;
  retorno_prazo record;
  retorno_novo uuid;
  agenda_retorno uuid;
  consumo numeric;
  baixa numeric;
  dia date := (now() at time zone 'America/Bahia')::date;
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73457002);
  select * into anterior from public.clinica_evolucoes where id=e.id;
  existe := found;
  if e.data is null or e.data > dia then raise exception 'Data do atendimento inválida.'; end if;
  if not exists (select 1 from public.clinica_pacientes where id=e.paciente_id and nome <> 'Paciente anonimizado') then
    raise exception 'Paciente indisponível.';
  end if;
  if existe and anterior.paciente_id is distinct from e.paciente_id then
    raise exception 'Não é possível transferir o atendimento para outro paciente.';
  end if;
  if e.marcacao_id is not null and exists (
    select 1 from public.clinica_prontuarios pr,
      jsonb_array_elements(coalesce(pr.dados::jsonb->'evolucoes_compat','[]'::jsonb)) legado
    where pr.paciente_id=e.paciente_id and legado->>'marcacao_id'=e.marcacao_id::text
      and legado->>'id' is distinct from e.id::text
  ) then
    raise exception 'Esta marcação já tem um atendimento registrado no prontuário.';
  end if;
  if e.marcacao_id is not null and not exists (select 1 from public.clinica_marcacoes m where m.id=e.marcacao_id
    and m.paciente_id=e.paciente_id and m.status::text='atendido' and (m.servico_id is null or m.servico_id=any(e.servicos))) then
    raise exception 'A marcação deve estar realizada e pertencer a este paciente e procedimento.';
  end if;
  if exists (select 1 from unnest(e.servicos) s(id) where not exists (select 1 from public.clinica_servicos c where c.id=s.id)) then
    raise exception 'Procedimento indisponível.';
  end if;
  if existe then
    for movimento in select * from public.clinica_lotes_uso where evolucao_id=e.id loop
      if movimento.quantidade < 0 then
        update public.clinica_estoque set estoque=estoque+(-movimento.quantidade) where id=movimento.estoque_id;
      end if;
    end loop;
    delete from public.clinica_lotes_uso where evolucao_id=e.id;
    if anterior.pacote_id is distinct from e.pacote_id and anterior.pacote_id is not null then
      update public.clinica_pacotes set usadas=usadas-1 where id=anterior.pacote_id and usadas>0;
    end if;
    update public.clinica_evolucoes set marcacao_id=e.marcacao_id,data=e.data,servicos=e.servicos,regiao=e.regiao,
      tecnica=e.tecnica,anestesia=e.anestesia,intercorrencias=e.intercorrencias,orientacoes=e.orientacoes,notas=e.notas,
      usos=e.usos,pontos=e.pontos,pacote_id=e.pacote_id,editado_em=now()
      where id=e.id;
  else
    insert into public.clinica_evolucoes(id,paciente_id,marcacao_id,data,servicos,regiao,tecnica,anestesia,intercorrencias,orientacoes,notas,usos,pontos,pacote_id)
      values(e.id,e.paciente_id,e.marcacao_id,e.data,e.servicos,e.regiao,e.tecnica,e.anestesia,e.intercorrencias,e.orientacoes,e.notas,e.usos,e.pontos,e.pacote_id);
  end if;
  if e.pacote_id is not null and (not existe or anterior.pacote_id is distinct from e.pacote_id) then
    update public.clinica_pacotes set usadas=usadas+1 where id=e.pacote_id and paciente_id=e.paciente_id
      and servico_id=any(e.servicos) and usadas<sessoes;
    if not found then raise exception 'Pacote indisponível ou sem sessões restantes.'; end if;
  end if;
  for insumo in
    select valor from (
      select valor from jsonb_array_elements(coalesce(e.usos,'[]'::jsonb)) u(valor)
      union all select ponto->'uso' from jsonb_array_elements(coalesce(e.pontos,'[]'::jsonb)) p(ponto)
    ) usos where coalesce(valor->>'estoque_id','')<>'' order by valor->>'estoque_id', (valor->>'quantidade')::numeric desc
  loop
    select * into item from public.clinica_estoque where id=(insumo->>'estoque_id')::uuid for update;
    if not found or item.validade is null or item.validade < greatest(e.data,dia)
      or coalesce(item.lote,'')='' or item.lote is distinct from (insumo->>'lote')
      or item.validade is distinct from (insumo->>'validade')::date then
      raise exception 'Lote vencido, alterado ou indisponível.';
    end if;
    consumo := (insumo->>'consumo')::numeric;
    baixa := (insumo->>'quantidade')::numeric;
    if consumo is null or consumo <= 0 or consumo::text in ('NaN','Infinity','-Infinity') or baixa is null or baixa < 0 or baixa::text in ('NaN','Infinity','-Infinity')
      or item.estoque is null or item.estoque < 0 or baixa > item.estoque then
      raise exception 'Quantidade inválida ou saldo insuficiente para o lote %.',item.lote;
    end if;
    if baixa > 0 then update public.clinica_estoque set estoque=estoque-baixa where id=item.id; end if;
    insert into public.clinica_lotes_uso(estoque_id,evolucao_id,quantidade,motivo,lote,validade,produto)
      values(item.id,e.id,-baixa,'Atendimento',item.lote,item.validade,item.nome);
  end loop;
  if not existe then
  for prazo in
    select s.id,
      coalesce(c.revisao,case when s.nome ~* 'toxina|botox|fios' then 15 when s.nome ~* 'preenchimento|rinomodela' then 21
        when s.nome ~* 'bioestimulador' then 45 else 0 end) as revisao,
      coalesce(c.manutencao,case when s.nome ~* 'toxina|botox' then 120 when s.nome ~* 'preenchimento|rinomodela' then 300
        when s.area::text='Odontologia' and s.nome ~* 'limpeza|profilaxia' then 180 else 0 end) as manutencao
    from public.clinica_servicos s left join public.clinica_catalogo c on c.servico_id=s.id where s.id=any(e.servicos)
  loop
    agenda_retorno := null;
    if e.marcacao_id is not null then
      select v.id into agenda_retorno from public.clinica_vinculos_agenda v join public.clinica_marcacoes m on m.id=v.id
        where v.original_id=e.marcacao_id and v.retorno_id is null and m.servico_id=prazo.id and m.status::text <> 'cancelado' limit 1;
    end if;
    for retorno_prazo in select * from (values ('revisao',prazo.revisao), ('manutencao',prazo.manutencao)) valores(tipo,dias)
      where dias > 0 order by case when tipo='revisao' then 0 else 1 end
    loop
      insert into public.clinica_retornos(paciente_id,servico_id,evolucao_id,marcacao_id,data,tipo,status)
        values(e.paciente_id,prazo.id,e.id,e.marcacao_id,e.data+retorno_prazo.dias,retorno_prazo.tipo,
          case when agenda_retorno is not null then 'marcado' else 'pendente' end) returning id into retorno_novo;
      if agenda_retorno is not null then
        update public.clinica_vinculos_agenda set retorno_id=retorno_novo where id=agenda_retorno;
        agenda_retorno := null;
      end if;
    end loop;
  end loop;
  end if;
end
$$;

create or replace function public.harmonize_saldo_estoque()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.estoque is null or new.estoque < 0 or new.estoque::text in ('NaN','Infinity','-Infinity') then
    raise exception using errcode = '23514', message = 'Saldo do estoque deve ser um número não negativo.';
  end if;
  return new;
end
$$;
drop trigger if exists harmonize_saldo_estoque on public.clinica_estoque;
create trigger harmonize_saldo_estoque before insert or update of estoque on public.clinica_estoque
for each row execute function public.harmonize_saldo_estoque();

create or replace function public.harmonize_novo_estoque(p_id uuid, p_dados jsonb)
returns void language plpgsql set search_path = ''
as $$
declare
  e public.clinica_estoque%rowtype := jsonb_populate_record(null::public.clinica_estoque,p_dados);
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73457002);
  if exists (select 1 from public.clinica_estoque where id=p_id) then return; end if;
  if coalesce(btrim(e.nome),'')='' or e.estoque < 0 or e.custo < 0 or e.minimo < 0 then raise exception 'Dados de estoque inválidos.'; end if;
  insert into public.clinica_estoque(id,nome,marca,categoria,estoque,minimo,unidade,custo,lote,validade,registro_anvisa)
    values(p_id,e.nome,e.marca,e.categoria,e.estoque,e.minimo,e.unidade,e.custo,e.lote,e.validade,e.registro_anvisa);
  if e.estoque > 0 then
    insert into public.clinica_lotes_uso(estoque_id,quantidade,motivo,lote,validade,produto)
      values(p_id,e.estoque,'Saldo inicial',e.lote,e.validade,e.nome);
  end if;
end
$$;

create or replace function public.harmonize_mover_estoque(p_id uuid, p_item uuid, p_dados jsonb)
returns void language plpgsql set search_path = ''
as $$
declare
  e public.clinica_estoque%rowtype;
  f public.clinica_financeiro%rowtype;
  alvo uuid := p_item;
  tipo text := p_dados->>'tipo';
  q numeric := (p_dados->>'quantidade')::numeric;
  custo_entrada numeric := coalesce((p_dados->>'custo')::numeric, 0);
  validade date := nullif(p_dados->>'validade','')::date;
  lote text := btrim(p_dados->>'lote');
  motivo text := btrim(p_dados->>'motivo');
  compra boolean := coalesce((p_dados->>'despesa')::boolean,false);
  dia date := (now() at time zone 'America/Bahia')::date;
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(73457002);
  if exists (select 1 from public.clinica_lotes_uso where id=p_id) then return; end if;
  select * into e from public.clinica_estoque where id=p_item for update;
  if not found or q is null or q <= 0 or q::text in ('NaN','Infinity','-Infinity') or coalesce(motivo,'')='' then
    raise exception 'Informe quantidade e motivo válidos.';
  end if;
  if tipo='entrada' then
    if coalesce(lote,'')='' or validade is null or custo_entrada < 0 then raise exception 'Informe lote, validade e custo válidos.'; end if;
    if e.lote is distinct from lote or e.validade is distinct from validade then
      select id into alvo from public.clinica_estoque where nome=e.nome and marca is not distinct from e.marca
        and categoria=e.categoria and unidade=e.unidade and clinica_estoque.lote=btrim(p_dados->>'lote')
        and clinica_estoque.validade=nullif(p_dados->>'validade','')::date order by id limit 1;
      if alvo is null then
        insert into public.clinica_estoque(nome,marca,categoria,estoque,minimo,unidade,custo,preco_sugerido,lote,validade,registro_anvisa)
          values(e.nome,e.marca,e.categoria,0,e.minimo,e.unidade,custo_entrada,e.preco_sugerido,lote,validade,e.registro_anvisa) returning id into alvo;
      end if;
    end if;
    update public.clinica_estoque set estoque=estoque+q,custo=custo_entrada where id=alvo;
    if compra then
      if custo_entrada <= 0 then raise exception 'Informe um custo maior que zero para lançar a despesa.'; end if;
      f := jsonb_populate_record(null::public.clinica_financeiro,p_dados);
      insert into public.clinica_financeiro(id,tipo,categoria,descricao,valor,data,forma,status,paciente_id)
        values(p_id,'despesa','material','Compra de '||e.nome,q*custo_entrada,dia,f.forma,'pago',null);
    end if;
  elsif tipo='saida' then
    if q > e.estoque then raise exception 'Saldo insuficiente.'; end if;
    q := -q;
    lote := coalesce(e.lote,'');
    validade := e.validade;
    update public.clinica_estoque set estoque=estoque+q where id=alvo;
  else
    raise exception 'Movimentação inválida.';
  end if;
  insert into public.clinica_lotes_uso(id,estoque_id,quantidade,motivo,fornecedor,lote,validade,produto)
    values(p_id,alvo,q,motivo,nullif(btrim(p_dados->>'fornecedor'),''),lote,validade,e.nome);
end
$$;

create or replace function public.harmonize_pagamento(p_lancamento jsonb, p_detalhes jsonb)
returns void language plpgsql set search_path = ''
as $$
declare
  f public.clinica_financeiro%rowtype := jsonb_populate_record(null::public.clinica_financeiro,p_lancamento);
  d public.clinica_pagamentos%rowtype := jsonb_populate_record(null::public.clinica_pagamentos,p_detalhes);
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  if f.valor is null or f.valor <= 0 or coalesce(btrim(f.descricao),'')='' then raise exception 'Lançamento inválido.'; end if;
  if d.marcacao_id is not null and (f.tipo::text <> 'receita' or not exists (
    select 1 from public.clinica_marcacoes m where m.id=d.marcacao_id and m.paciente_id=f.paciente_id and m.status::text='atendido'
  )) then raise exception 'Vincule o pagamento ao paciente do horário realizado.'; end if;
  insert into public.clinica_financeiro(id,tipo,categoria,descricao,valor,data,forma,status,paciente_id)
    values(f.id,f.tipo,f.categoria,f.descricao,f.valor,f.data,f.forma,f.status,f.paciente_id) on conflict (id) do update
    set tipo=excluded.tipo,categoria=excluded.categoria,descricao=excluded.descricao,valor=excluded.valor,data=excluded.data,
      forma=excluded.forma,status=excluded.status,paciente_id=excluded.paciente_id;
  insert into public.clinica_pagamentos(id,marcacao_id,parcelas,desconto)
    values(f.id,d.marcacao_id,d.parcelas,d.desconto) on conflict (id) do update
    set marcacao_id=excluded.marcacao_id,parcelas=excluded.parcelas,desconto=excluded.desconto;
end
$$;

create or replace function public.harmonize_vender_pacote(p_dados jsonb)
returns void language plpgsql set search_path = ''
as $$
declare
  p public.clinica_pacotes%rowtype := jsonb_populate_record(null::public.clinica_pacotes,p_dados);
  f public.clinica_financeiro%rowtype := jsonb_populate_record(null::public.clinica_financeiro,p_dados);
  nome_servico text;
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  select nome into nome_servico from public.clinica_servicos where id=p.servico_id and ativo;
  if nome_servico is null then raise exception 'Procedimento indisponível.'; end if;
  insert into public.clinica_pacotes(id,paciente_id,servico_id,sessoes,valor,forma)
    values(p.id,p.paciente_id,p.servico_id,p.sessoes,p.valor,p.forma) on conflict (id) do nothing;
  if not found then return; end if;
  insert into public.clinica_financeiro(id,tipo,categoria,descricao,valor,data,forma,status,paciente_id)
    values(p.id,'receita','procedimento','Pacote · '||nome_servico,p.valor,f.data,f.forma,f.status,p.paciente_id);
  insert into public.clinica_pagamentos(id,parcelas)
    values(p.id,coalesce((p_dados->>'parcelas')::integer,1));
end
$$;

create or replace function public.harmonize_arquivos_paciente(p_id uuid)
returns text[] language plpgsql set search_path = ''
as $$
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  return array(select caminho from public.clinica_fotos where paciente_id=p_id and caminho is not null
    union select foto_caminho from public.clinica_mapas_faciais where paciente_id=p_id and foto_caminho is not null);
end
$$;

create or replace function public.harmonize_anonimizar(p_id uuid)
returns void language plpgsql set search_path = ''
as $$
begin
  if public.harmonize_papel() is distinct from 'dentista' then raise insufficient_privilege; end if;
  perform 1 from public.clinica_pacientes where id=p_id and nome <> 'Paciente anonimizado' for update;
  if not found then return; end if;
  delete from public.clinica_fotos where paciente_id=p_id;
  delete from public.clinica_mapas_faciais where paciente_id=p_id;
  delete from public.clinica_termos where paciente_id=p_id;
  delete from public.clinica_prontuarios where paciente_id=p_id;
  delete from public.clinica_retornos where paciente_id=p_id;
  delete from public.clinica_evolucoes where paciente_id=p_id;
  delete from public.clinica_pacotes where paciente_id=p_id;
  update public.clinica_financeiro set paciente_id=null,descricao='Lançamento anonimizado' where paciente_id=p_id;
  update public.clinica_vinculos_agenda set motivo_cancelamento=null where id in (select id from public.clinica_marcacoes where paciente_id=p_id);
  update public.clinica_marcacoes set observacao=null,anotacao_atendimento=null where paciente_id=p_id;
  update public.clinica_pacientes set nome='Paciente anonimizado',telefone=null,nascimento=null,observacoes=null,em_tratamento=false where id=p_id;
  insert into public.clinica_anonimizacoes default values;
end
$$;

-- Ajusta o bucket já existente e impede que políticas mais amplas concedam
-- a anônimos ou a assistentes acesso a fotos clínicas.
insert into storage.buckets(id, name, public) values ('clinica-fotos', 'clinica-fotos', false)
on conflict (id) do update set public=false;

drop policy if exists harmonize_fotos_anon on storage.objects;
create policy harmonize_fotos_anon on storage.objects as restrictive to anon
  using (bucket_id <> 'clinica-fotos') with check (bucket_id <> 'clinica-fotos');
drop policy if exists harmonize_fotos_clinicas on storage.objects;
create policy harmonize_fotos_clinicas on storage.objects as restrictive to authenticated
  using (bucket_id <> 'clinica-fotos' or (select public.harmonize_papel())='dentista')
  with check (bucket_id <> 'clinica-fotos' or (select public.harmonize_papel())='dentista');
drop policy if exists harmonize_fotos_dentista on storage.objects;
create policy harmonize_fotos_dentista on storage.objects to authenticated
  using (bucket_id='clinica-fotos' and (select public.harmonize_papel())='dentista')
  with check (bucket_id='clinica-fotos' and (select public.harmonize_papel())='dentista');

drop policy if exists harmonize_foto_consentida on public.clinica_fotos;
create policy harmonize_foto_consentida on public.clinica_fotos as restrictive for insert to authenticated
  with check (
    exists (select 1 from public.clinica_termos t where t.paciente_id=clinica_fotos.paciente_id and t.tipo='imagem_clinica')
    or exists (select 1 from public.clinica_prontuarios p where p.paciente_id=clinica_fotos.paciente_id
      and (p.dados::jsonb->'termos_compat') @> '[{"tipo":"imagem_clinica"}]'::jsonb)
  );

do $$
declare
  assinatura text;
begin
  foreach assinatura in array array[
    'harmonize_agenda(timestamptz,timestamptz)', 'harmonize_gravar_agenda(jsonb)', 'harmonize_salvar_paciente(jsonb,jsonb,boolean)',
    'harmonize_catalogo(integer,jsonb,jsonb)', 'harmonize_salvar_evolucao(jsonb)', 'harmonize_novo_estoque(uuid,jsonb)',
    'harmonize_mover_estoque(uuid,uuid,jsonb)', 'harmonize_pagamento(jsonb,jsonb)', 'harmonize_vender_pacote(jsonb)',
    'harmonize_arquivos_paciente(uuid)', 'harmonize_anonimizar(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', assinatura);
    execute format('grant execute on function public.%s to authenticated', assinatura);
  end loop;
end
$$;

-- Desliga o agendamento online do ClinicaMarcacao (aprovado em 2026-11-30).
-- As funções security definer continuariam acessíveis ao anon mesmo após o
-- revoke nas tabelas; por isso o EXECUTE é retirado do anon/public.
revoke all on function public.clinica_cadastrar(text, text, date, text) from public, anon;
revoke all on function public.clinica_paciente_marcar(integer, timestamp with time zone) from public, anon;
revoke all on function public.clinica_paciente_remarcar(uuid, timestamp with time zone) from public, anon;
revoke all on function public.clinica_ocupados(date) from public, anon;
revoke all on function public.clinica_minhas_marcacoes() from public, anon;
revoke all on function public.clinica_meus_dados() from public, anon;
revoke all on function public.clinica_horario_valido(timestamp with time zone, timestamp with time zone) from public, anon;
revoke all on function public.clinica_equipe_redefinir_senha(uuid, text) from public, anon;

commit;
