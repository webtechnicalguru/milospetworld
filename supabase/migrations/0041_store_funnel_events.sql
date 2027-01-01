-- First-party store funnel analytics. These are behavioral events (views,
-- checkout starts, payment starts, coupon applications), not operational
-- order/cart state. Service-role writes only; no public read policy.

create table if not exists public.store_funnel_events (
  id uuid primary key default gen_random_uuid(),
  event text not null check (
    event in (
      'view_item',
      'add_to_cart',
      'buy_now',
      'begin_checkout',
      'payment_start',
      'coupon_apply',
      'exit_popup_show',
      'exit_popup_apply',
      'purchase'
    )
  ),
  product_slug text,
  product_id text,
  variant_id text,
  value_cents int check (value_cents is null or value_cents >= 0),
  quantity int check (quantity is null or quantity > 0),
  coupon_code text,
  session_id text,
  path text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists store_funnel_events_event_created_idx
  on public.store_funnel_events (event, created_at desc);
create index if not exists store_funnel_events_product_created_idx
  on public.store_funnel_events (product_slug, created_at desc);
create index if not exists store_funnel_events_session_idx
  on public.store_funnel_events (session_id, created_at desc);

alter table public.store_funnel_events enable row level security;
-- No select/insert/update policies: public access denied; service role bypasses RLS.
