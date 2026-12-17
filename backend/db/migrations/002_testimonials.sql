-- Words from customers, added by the shop in the admin panel and shown at the foot of the home page.
create table testimonials (
  id         bigint generated always as identity primary key,
  name       text not null,
  place      text not null default '',
  quote      text not null,
  product_id text references products on delete set null,
  active     boolean not null default true,
  position   int not null default 0,
  created_at timestamptz not null default now()
);
alter table testimonials enable row level security;
