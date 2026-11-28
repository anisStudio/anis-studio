-- Homepage featured portfolio curation (Odabrani radovi)
-- Migration file only — apply via your usual non-prod pipeline.

alter table public.portfolio_items
  add column if not exists is_homepage_featured boolean not null default false,
  add column if not exists homepage_order integer not null default 0,
  add column if not exists badge_type text not null default 'none',
  add column if not exists homepage_set text not null default 'default';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolio_items_badge_type_check'
  ) then
    alter table public.portfolio_items
      add constraint portfolio_items_badge_type_check
      check (badge_type in ('none', 'made_to_order', 'demo'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'portfolio_items_homepage_set_check'
  ) then
    alter table public.portfolio_items
      add constraint portfolio_items_homepage_set_check
      check (homepage_set in ('default', 'christmas'));
  end if;
end $$;

create index if not exists portfolio_items_homepage_featured_idx
  on public.portfolio_items (is_homepage_featured, category, homepage_set, homepage_order desc)
  where is_homepage_featured = true and is_visible = true;

alter table public.settings
  add column if not exists lrc_homepage_christmas_active boolean not null default false;