-- Cimientos, RLS y operaciones atomicas del pipeline de Origen.

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  description text not null default '',
  parent_id uuid references public.topics(id),
  created_at timestamptz not null default now()
);

create table public.topic_candidates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  source text not null,
  source_url text not null unique,
  topic_slug text not null references public.topics(slug),
  score numeric not null default 0,
  status text not null default 'discovered' check (status in ('discovered','queued','rejected')),
  discovered_at timestamptz not null default now()
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('api','tema','sobre-origen','llms','admin','robots','sitemap')),
  title text not null,
  meta_title text not null,
  meta_description text not null,
  answer_summary text not null,
  content jsonb not null,
  topic_slug text not null references public.topics(slug),
  status text not null default 'draft' check (status in ('draft','review','scheduled','published','archived')),
  quality_score integer not null default 0 check (quality_score between 0 and 100),
  canonical_url text,
  published_at timestamptz,
  scheduled_at timestamptz,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  last_reviewed_at timestamptz,
  reviewed_by text,
  check (status <> 'published' or published_at is not null),
  check (status <> 'scheduled' or scheduled_at is not null)
);
create index pages_feed on public.pages(status, published_at desc, id);
create index pages_topic on public.pages(topic_slug, status, published_at desc);

create table public.page_sources (
  page_id uuid not null references public.pages(id) on delete cascade,
  title text not null,
  url text not null check (url ~ '^https?://'),
  accessed_at timestamptz not null,
  primary key(page_id, url)
);
create table public.page_links (
  from_page_id uuid not null references public.pages(id) on delete cascade,
  to_page_id uuid not null references public.pages(id) on delete cascade,
  anchor_text text not null,
  type text not null check (type in ('contextual','related','hub')),
  primary key(from_page_id, to_page_id, type),
  check (from_page_id <> to_page_id)
);
create index page_links_target on public.page_links(to_page_id);
create table public.page_revisions (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  content jsonb not null,
  prompt_version text not null,
  created_at timestamptz not null default now()
);
create table public.quality_checks (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  "check" text not null,
  passed boolean not null,
  details text not null,
  created_at timestamptz not null default now()
);
create table public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('generate')),
  dedupe_key text not null unique,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','running','completed','failed')),
  attempts integer not null default 0,
  model text,
  prompt_version text not null,
  error_message text,
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  claim_token uuid,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  page_id uuid references public.pages(id)
);
create index jobs_pending on public.generation_jobs(status, run_after);
create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.generation_jobs(id),
  model text not null,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now()
);
create index ai_usage_created on public.ai_usage(created_at);
create table public.site_settings (key text primary key, value jsonb not null);
create table public.social_posts (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages(id) on delete cascade,
  network text not null,
  status text not null default 'pending' check (status in ('pending','posted','failed')),
  posted_at timestamptz,
  unique(page_id, network)
);
create table public.metrics_daily (
  page_id uuid not null references public.pages(id) on delete cascade,
  date date not null,
  impressions integer not null default 0,
  clicks integer not null default 0,
  ctr numeric not null default 0,
  position numeric not null default 0,
  visits integer,
  primary key(page_id, date)
);

-- Denegar todo por defecto. La clave service_role solo se usa en servidor.
do $$
declare table_name text;
begin
  foreach table_name in array array['topics','topic_candidates','pages','page_sources','page_links','page_revisions','quality_checks','generation_jobs','ai_usage','site_settings','social_posts','metrics_daily'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from anon, authenticated', table_name);
    execute format('grant all on public.%I to service_role', table_name);
  end loop;
end $$;

grant select on public.topics, public.pages, public.page_sources, public.page_links to anon, authenticated;
create policy topics_read on public.topics for select to anon, authenticated using (true);
create policy pages_published on public.pages for select to anon, authenticated using (status = 'published' and published_at <= now());
create policy sources_published on public.page_sources for select to anon, authenticated using (exists(select 1 from public.pages where id = page_id and status = 'published' and published_at <= now()));
create policy links_published on public.page_links for select to anon, authenticated using (
  exists(select 1 from public.pages where id = from_page_id and status = 'published' and published_at <= now()) and
  exists(select 1 from public.pages where id = to_page_id and status = 'published' and published_at <= now())
);

-- Una llamada cron reclama como maximo un trabajo. Los tokens cercan workers caducados.
create function public.claim_generation_job(max_attempts integer default 3)
returns setof public.generation_jobs language plpgsql security invoker set search_path = public as $$
begin
  update generation_jobs set status = 'failed', error_message = 'Worker caducado; intentos agotados'
    where status = 'running' and locked_at < now() - interval '10 minutes' and attempts >= max_attempts;
  return query
    update generation_jobs set status = 'running', attempts = attempts + 1, locked_at = now(), claim_token = gen_random_uuid()
    where id = (select id from generation_jobs
      where ((status = 'pending' and run_after <= now()) or (status = 'running' and locked_at < now() - interval '10 minutes')) and attempts < max_attempts
      order by run_after, created_at for update skip locked limit 1)
    returning *;
end $$;

-- Cada intento se contabiliza antes de contactar al proveedor, incluso si este falla.
create function public.reserve_ai_request(p_job_id uuid, p_model text, per_minute integer, per_day integer)
returns uuid language plpgsql security invoker set search_path = public as $$
declare usage_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('origen-ai-budget'));
  if (select count(*) from ai_usage where created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC') >= per_day then
    return null;
  end if;
  if (select count(*) from ai_usage where created_at > now() - interval '1 minute') >= per_minute then
    return null;
  end if;
  insert into ai_usage(job_id, model) values(p_job_id, p_model) returning id into usage_id;
  return usage_id;
end $$;

-- Guardar articulo, evidencias, controles y finalizacion como una sola transaccion.
create function public.complete_generation(p_job_id uuid, p_claim_token uuid, p_slug text, p_topic text, p_content jsonb, p_sources jsonb, p_checks jsonb, p_score integer, p_prompt_version text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare page_uuid uuid;
begin
  perform 1 from generation_jobs where id = p_job_id and status = 'running' and claim_token = p_claim_token for update;
  if not found then raise exception 'Reclamacion caducada'; end if;
  insert into pages(slug,title,meta_title,meta_description,answer_summary,content,topic_slug,status,quality_score)
    values(p_slug,p_content->>'title',p_content->>'metaTitle',p_content->>'metaDescription',p_content->>'answerSummary',p_content,p_topic,'review',p_score)
    returning id into page_uuid;
  insert into page_sources(page_id,title,url,accessed_at)
    select page_uuid, source->>'title', source->>'url', (source->>'accessedAt')::timestamptz from jsonb_array_elements(p_sources) source;
  insert into quality_checks(page_id,"check",passed,details)
    select page_uuid, item->>'check', (item->>'passed')::boolean, item->>'details' from jsonb_array_elements(p_checks) item;
  insert into page_revisions(page_id,content,prompt_version) values(page_uuid,p_content,p_prompt_version);
  update generation_jobs set status = 'completed', completed_at = now(), error_message = null, page_id = page_uuid where id = p_job_id;
  return page_uuid;
end $$;

-- Solo una aprobacion explicita puede programar una pagina. Los fallos estructurales no se omiten.
create function public.approve_page(p_page_id uuid, p_reviewer text, p_schedule timestamptz default now())
returns void language plpgsql security invoker set search_path = public as $$
begin
  if length(trim(p_reviewer)) < 3 then raise exception 'Identificar revisor'; end if;
  if (select count(distinct "check") from quality_checks where page_id = p_page_id and passed and "check" in ('schema','structure','sources','duplicate')) <> 4
    or not exists(select 1 from quality_checks where page_id = p_page_id and "check" = 'sensitive')
    or exists(select 1 from quality_checks where page_id = p_page_id and not passed and "check" <> 'sensitive') then
    raise exception 'Corregir controles de calidad antes de aprobar';
  end if;
  update pages set status = 'scheduled', last_reviewed_at = now(), reviewed_by = p_reviewer, scheduled_at = p_schedule, updated_at = now()
    where id = p_page_id and status = 'review';
  if not found then raise exception 'Pagina no disponible para revision'; end if;
end $$;

-- Publicar en lote corto y registrar enlaces relacionados bidireccionales sin paginas privadas.
create function public.publish_due_pages()
returns table(slug text, topic_slug text) language plpgsql security invoker set search_path = public as $$
declare new_page record; related_page record;
begin
  for new_page in select p.* from pages p where p.status = 'scheduled' and p.scheduled_at <= now() and p.last_reviewed_at is not null order by p.scheduled_at for update skip locked limit 5 loop
    update pages set status = 'published', published_at = coalesce(published_at, now()), updated_at = now() where id = new_page.id;
    for related_page in select p.* from pages p where p.status = 'published' and p.published_at <= now() and p.topic_slug = new_page.topic_slug and p.id <> new_page.id order by p.published_at desc limit 4 loop
      insert into page_links values(new_page.id,related_page.id,related_page.title,'related') on conflict do nothing;
      insert into page_links values(related_page.id,new_page.id,new_page.title,'related') on conflict do nothing;
    end loop;
    slug := new_page.slug;
    topic_slug := new_page.topic_slug;
    return next;
  end loop;
end $$;

revoke execute on function public.claim_generation_job(integer), public.reserve_ai_request(uuid,text,integer,integer), public.complete_generation(uuid,uuid,text,text,jsonb,jsonb,jsonb,integer,text), public.approve_page(uuid,text,timestamptz), public.publish_due_pages() from public, anon, authenticated;
grant execute on function public.claim_generation_job(integer), public.reserve_ai_request(uuid,text,integer,integer), public.complete_generation(uuid,uuid,text,text,jsonb,jsonb,jsonb,integer,text), public.approve_page(uuid,text,timestamptz), public.publish_due_pages() to service_role;