-- Grail Bot initial schema (ARCHITECTURE.md §6)
-- Apply once in Supabase SQL editor or via CLI.

-- Legacy combined profiles (existing UI); new tables added alongside.

create extension if not exists "pgcrypto";

-- Proxies (extend sneakerbot-era concept)
create table if not exists public.proxies (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  host text not null,
  port int not null,
  username text,
  password text,
  vault_ref text,
  type text not null default 'http',
  status text not null default 'untested',
  last_tested timestamptz,
  response_time int,
  created_at timestamptz not null default now()
);

create table if not exists public.proxy_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  role text not null default 'checkout',
  created_at timestamptz not null default now()
);

create table if not exists public.proxy_group_members (
  group_id uuid not null references public.proxy_groups (id) on delete cascade,
  proxy_id uuid not null references public.proxies (id) on delete cascade,
  sort_order int not null default 0,
  primary key (group_id, proxy_id)
);

create table if not exists public.retail_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  site_module_id text not null,
  label text not null,
  email text not null,
  vault_ref text not null,
  login_proxy_id uuid references public.proxies (id) on delete set null,
  session_status text not null default 'unknown',
  last_session_refresh_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null,
  cardholder_name text not null,
  last4 text not null,
  exp_month text not null,
  exp_year text not null,
  billing_zip text,
  vault_ref text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.shipping_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  first_name text not null,
  last_name text not null,
  email text not null,
  phone text not null,
  address1 text not null,
  address2 text,
  city text not null,
  state text not null,
  zip text not null,
  country text not null,
  default_payment_method_id uuid references public.payment_methods (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_groups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  site_module_id text not null default 'shopify',
  monitor_interval_ms int not null default 3000,
  auto_checkout boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.monitor_inputs (
  id uuid primary key default gen_random_uuid(),
  task_group_id uuid not null references public.task_groups (id) on delete cascade,
  input_type text not null,
  payload text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

-- Extend tasks: create if missing or alter via comments for greenfield
create table if not exists public.tasks (
  id bigserial primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  task_group_id uuid references public.task_groups (id) on delete set null,
  name text,
  site text not null,
  site_module_id text not null default 'shopify',
  mode text not null default 'MonitorThenCheckout',
  product_url text,
  sku text,
  size text,
  quantity int not null default 1,
  status text not null default 'idle',
  message text,
  profile_id uuid,
  retail_account_id uuid references public.retail_accounts (id) on delete set null,
  shipping_profile_id uuid references public.shipping_profiles (id) on delete set null,
  payment_method_id uuid references public.payment_methods (id) on delete set null,
  proxy_group_id uuid references public.proxy_groups (id) on delete set null,
  max_price_cents int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_logs (
  id bigserial primary key,
  task_id bigint not null references public.tasks (id) on delete cascade,
  level text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  captcha_provider text default 'manual',
  captcha_api_key text,
  discord_webhook text,
  slack_webhook text,
  checkout_delay int default 3000,
  risk_mode text default 'balanced',
  auto_update_enabled boolean default true,
  updated_at timestamptz default now()
);

create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null,
  content text not null,
  related_id text,
  created_at timestamptz not null default now()
);

-- RLS (enable + policies)
alter table public.proxies enable row level security;
alter table public.proxy_groups enable row level security;
alter table public.proxy_group_members enable row level security;
alter table public.retail_accounts enable row level security;
alter table public.payment_methods enable row level security;
alter table public.shipping_profiles enable row level security;
alter table public.task_groups enable row level security;
alter table public.monitor_inputs enable row level security;
alter table public.tasks enable row level security;
alter table public.task_logs enable row level security;
alter table public.settings enable row level security;
alter table public.activity_logs enable row level security;

-- Per-table owner policies (run idempotently: drop then create if re-applying)
create policy proxies_owner on public.proxies for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy task_groups_owner on public.task_groups for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy tasks_owner on public.tasks for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy retail_accounts_owner on public.retail_accounts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy settings_owner on public.settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy activity_logs_owner on public.activity_logs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy monitor_inputs_owner on public.monitor_inputs for all using (
  exists (select 1 from public.task_groups g where g.id = task_group_id and g.user_id = auth.uid())
) with check (
  exists (select 1 from public.task_groups g where g.id = task_group_id and g.user_id = auth.uid())
);
create policy task_logs_owner on public.task_logs for all using (
  exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid())
) with check (
  exists (select 1 from public.tasks t where t.id = task_id and t.user_id = auth.uid())
);