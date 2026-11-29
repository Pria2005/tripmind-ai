-- TripMind AI — Supabase schema (PostgreSQL + pgvector)
-- Run this once in the Supabase SQL editor (or `supabase db push`).
-- The app server uses the service-role key and always filters by the verified user id;
-- RLS below additionally protects direct client access with the anon key.

create extension if not exists vector;

-- ───────────────────────── trips ─────────────────────────
create table if not exists public.trips (
  id              text primary key,
  user_id         uuid not null references auth.users(id) on delete cascade,
  title           text not null,
  destination     text not null,
  start_date      date not null,
  end_date        date not null,
  traveler_count  integer not null check (traveler_count between 1 and 20),
  budget          numeric not null check (budget >= 0),
  currency        text not null default 'INR',
  travel_style    text not null default 'balanced',
  interests       text[] not null default '{}',
  status          text not null default 'saved' check (status in ('draft', 'saved')),
  total_estimate  numeric not null default 0,
  plan            jsonb not null,           -- full lossless snapshot used for reloads
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists trips_user_updated_idx on public.trips (user_id, updated_at desc);

create table if not exists public.trip_days (
  id          text primary key,
  trip_id     text not null references public.trips(id) on delete cascade,
  day_number  integer not null,
  date        date not null,
  title       text not null,
  notes       text,
  unique (trip_id, day_number)
);

-- Provider (Google) places we have seen. Only verified provider ids are stored here.
create table if not exists public.places (
  id                 uuid primary key default gen_random_uuid(),
  provider_place_id  text not null unique,
  name               text not null,
  address            text,
  category           text,
  latitude           double precision,
  longitude          double precision,
  rating             numeric,
  provider_metadata  jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

create table if not exists public.itinerary_items (
  id                 text primary key,
  trip_day_id        text not null references public.trip_days(id) on delete cascade,
  provider_place_id  text,                  -- null for unmatched / generic stops (never fabricated)
  name               text not null,
  category           text not null,
  start_time         text not null,
  duration_minutes   integer not null,
  estimated_cost     numeric not null default 0,
  description        text,
  latitude           double precision,
  longitude          double precision,
  sequence_order     integer not null
);
create index if not exists itinerary_items_day_idx on public.itinerary_items (trip_day_id, sequence_order);

create table if not exists public.trip_chat_messages (
  id          uuid primary key default gen_random_uuid(),
  trip_id     text not null references public.trips(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('user', 'assistant')),
  message     text not null,
  created_at  timestamptz not null default now()
);
create index if not exists trip_chat_trip_idx on public.trip_chat_messages (trip_id, created_at);

-- ───────────────────────── knowledge base (RAG) ─────────────────────────
create table if not exists public.knowledge_documents (
  id           text primary key,            -- e.g. "coorg"
  destination  text not null,
  title        text not null,
  source       text not null,
  created_at   timestamptz not null default now()
);

create table if not exists public.knowledge_chunks (
  id           text primary key,            -- deterministic, e.g. "coorg:2:0" so re-ingestion upserts
  document_id  text not null references public.knowledge_documents(id) on delete cascade,
  destination  text not null,
  chunk_text   text not null,
  metadata     jsonb not null default '{}'::jsonb,
  embedding    vector(1536),                -- text-embedding-3-small
  created_at   timestamptz not null default now()
);
create index if not exists knowledge_chunks_destination_idx on public.knowledge_chunks (destination);
create index if not exists knowledge_chunks_embedding_idx
  on public.knowledge_chunks using hnsw (embedding vector_cosine_ops);

-- Similarity search used by lib/rag.ts
create or replace function public.match_knowledge_chunks(
  query_embedding   vector(1536),
  match_count       int default 8,
  filter_destination text default null
)
returns table (
  id              text,
  chunk_text      text,
  similarity      double precision,
  metadata        jsonb,
  document_title  text,
  document_source text,
  destination     text
)
language sql stable
as $$
  select
    c.id,
    c.chunk_text,
    1 - (c.embedding <=> query_embedding) as similarity,
    c.metadata,
    d.title  as document_title,
    d.source as document_source,
    c.destination
  from public.knowledge_chunks c
  join public.knowledge_documents d on d.id = c.document_id
  where c.embedding is not null
    and (filter_destination is null or c.destination = lower(filter_destination))
  order by c.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

-- ───────────────────────── Row Level Security ─────────────────────────
alter table public.trips               enable row level security;
alter table public.trip_days           enable row level security;
alter table public.itinerary_items     enable row level security;
alter table public.trip_chat_messages  enable row level security;
alter table public.places              enable row level security;
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks    enable row level security;

drop policy if exists "own trips" on public.trips;
create policy "own trips" on public.trips
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own trip days" on public.trip_days;
create policy "own trip days" on public.trip_days
  for all using (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()));

drop policy if exists "own itinerary items" on public.itinerary_items;
create policy "own itinerary items" on public.itinerary_items
  for all using (exists (
    select 1 from public.trip_days d join public.trips t on t.id = d.trip_id
    where d.id = trip_day_id and t.user_id = auth.uid()))
  with check (exists (
    select 1 from public.trip_days d join public.trips t on t.id = d.trip_id
    where d.id = trip_day_id and t.user_id = auth.uid()));

drop policy if exists "own chat" on public.trip_chat_messages;
create policy "own chat" on public.trip_chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Places and the knowledge base are shared reference data: readable by signed-in users,
-- written only by the service role (which bypasses RLS).
drop policy if exists "read places" on public.places;
create policy "read places" on public.places for select using (auth.role() = 'authenticated');
drop policy if exists "read knowledge docs" on public.knowledge_documents;
create policy "read knowledge docs" on public.knowledge_documents for select using (auth.role() = 'authenticated');
drop policy if exists "read knowledge chunks" on public.knowledge_chunks;
create policy "read knowledge chunks" on public.knowledge_chunks for select using (auth.role() = 'authenticated');
