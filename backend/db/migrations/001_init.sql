-- Yaazhmugai store schema. Runs on Supabase Postgres (and on the local
-- development database). All money is in whole rupees.

create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(email)),
  password_hash text not null,
  name          text not null,
  phone         text not null default '',
  dob           date,
  role          text not null default 'customer' check (role in ('customer', 'admin')),
  created_at    timestamptz not null default now()
);

-- Only a hash of each session / reset token is stored.
create table sessions (
  token_hash text primary key,
  user_id    uuid not null references users on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user on sessions (user_id);

create table password_resets (
  token_hash text primary key,
  user_id    uuid not null references users on delete cascade,
  expires_at timestamptz not null
);

create table addresses (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references users on delete cascade,
  label      text not null default 'Home',
  name       text not null,
  phone      text not null,
  line1      text not null,
  line2      text not null default '',
  city       text not null,
  state      text not null,
  pin        text not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index addresses_user on addresses (user_id);

create table categories (
  id        text primary key,
  name      text not null,
  singular  text not null,
  note      text not null default '',
  nav_label text not null default '',
  drawing   text not null default 'dress',
  position  int  not null default 0
);

create table occasions (
  id        text primary key,
  name      text not null,
  line      text not null default '',
  nav_label text not null default '',
  position  int  not null default 0
);

create sequence product_sku_seq start 1001;

create table products (
  id          text primary key default 'YM' || nextval('product_sku_seq'),
  slug        text not null unique,
  name        text not null,
  category_id text not null references categories,
  occasion_id text references occasions,
  hue         text not null,
  fabric      text not null default '',
  price       int  not null check (price > 0),
  mrp         int  check (mrp > price),
  description text not null default '',
  details     text[] not null default '{}',
  care        text not null default '',
  tags        text[] not null default '{}',
  sizes       text[] not null check (cardinality(sizes) > 0),
  lengths     text[] not null default '{}',
  feeding     boolean not null default false,
  model_note  text not null default '',
  days        int  not null default 4 check (days between 1 and 60),
  pattern     text not null default 'plain',
  status      text not null default 'draft' check (status in ('active', 'draft', 'archived')),
  position    int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index products_category on products (category_id);

-- The two products shown for each occasion in the home page hero.
alter table occasions add column look_one text references products on delete set null;
alter table occasions add column look_two text references products on delete set null;

create table product_colors (
  id         bigint generated always as identity primary key,
  product_id text not null references products on delete cascade,
  name       text not null,
  hex        text not null,
  accent     text not null,
  position   int  not null default 0
);
create index product_colors_product on product_colors (product_id);

create table product_images (
  id         bigint generated always as identity primary key,
  product_id text not null references products on delete cascade,
  color_id   bigint references product_colors on delete set null,
  path       text not null,
  alt        text not null default '',
  position   int  not null default 0
);
create index product_images_product on product_images (product_id);

-- One row per thing that can be picked off the shelf. length and feeding are ''
-- when the product does not come in them. A size that is switched off keeps its
-- row (active = false), so its count returns if it is switched on again.
create table product_variants (
  id         bigint generated always as identity primary key,
  product_id text not null references products on delete cascade,
  color_id   bigint not null references product_colors on delete cascade,
  size       text not null,
  length     text not null default '',
  feeding    text not null default '',
  stock      int  not null default 0 check (stock >= 0),
  active     boolean not null default true,
  unique (color_id, size, length, feeding)
);
create index product_variants_product on product_variants (product_id);

create table coupons (
  code         text primary key check (code = upper(code)),
  type         text not null check (type in ('pct', 'flat')),
  value        int  not null check (value > 0),
  min_subtotal int  not null default 0,
  label        text not null,
  first_order  boolean not null default false,
  is_public    boolean not null default true,
  active       boolean not null default true,
  max_uses     int check (max_uses > 0),
  used_count   int not null default 0,
  ends_at      timestamptz,
  created_at   timestamptz not null default now(),
  check (type = 'flat' or value <= 100)
);

create sequence order_number_seq start 10001;

create table orders (
  id              bigint generated always as identity primary key,
  number          text not null unique default 'YM' || nextval('order_number_seq'),
  access_token    text not null,
  client_key      text not null unique,
  user_id         uuid references users on delete set null,
  email           text not null,
  address         jsonb not null,
  gift_note       text not null default '',
  speed           text not null check (speed in ('standard', 'express')),
  status          text not null check (status in ('pending', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'returned')),
  payment_method  text not null check (payment_method in ('online', 'cod')),
  payment_status  text not null default 'unpaid' check (payment_status in ('unpaid', 'paid', 'refund_due', 'refunding', 'refunded')),
  gateway_order   text unique,
  gateway_payment text,
  subtotal        int not null,
  discount        int not null default 0,
  shipping        int not null default 0,
  express_fee     int not null default 0,
  cod_fee         int not null default 0,
  total           int not null check (total >= 0),
  coupon_code     text,
  courier         text not null default '',
  tracking_number text not null default '',
  tracking_url    text not null default '',
  admin_note      text not null default '',
  return_reason   text not null default '',
  return_asked_at timestamptz,
  expires_at      timestamptz,
  delivered_at    timestamptz,
  created_at      timestamptz not null default now()
);
create index orders_user on orders (user_id);
create index orders_email on orders (email);
create index orders_status on orders (status, created_at desc);

-- A copy of what was bought, so later product edits never change old orders.
create table order_items (
  id         bigint generated always as identity primary key,
  order_id   bigint not null references orders on delete cascade,
  product_id text references products on delete set null,
  variant_id bigint references product_variants on delete set null,
  color_id   bigint references product_colors on delete set null,
  name       text not null,
  color      text not null,
  size       text not null,
  length     text not null default '',
  feeding    text not null default '',
  price      int  not null,
  mrp        int,
  qty        int  not null check (qty > 0)
);
create index order_items_order on order_items (order_id);

create table order_events (
  id         bigint generated always as identity primary key,
  order_id   bigint not null references orders on delete cascade,
  text       text not null,
  created_at timestamptz not null default now()
);
create index order_events_order on order_events (order_id);

create table stock_movements (
  id         bigint generated always as identity primary key,
  variant_id bigint not null references product_variants on delete cascade,
  change     int  not null,
  reason     text not null,
  order_id   bigint references orders on delete set null,
  user_id    uuid references users on delete set null,
  created_at timestamptz not null default now()
);
create index stock_movements_variant on stock_movements (variant_id, created_at desc);

create table reviews (
  id         bigint generated always as identity primary key,
  product_id text not null references products on delete cascade,
  user_id    uuid not null references users on delete cascade,
  rating     int  not null check (rating between 1 and 5),
  title      text not null default '',
  body       text not null,
  status     text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  unique (product_id, user_id)
);

create table wishlist_items (
  user_id    uuid not null references users on delete cascade,
  product_id text not null references products on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create table subscribers (
  email      text primary key,
  created_at timestamptz not null default now()
);

create table settings (
  id   int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);
insert into settings default values;

-- Supabase publishes every table in `public` through its own web API. Turning on
-- row level security with no policies closes that door: only this backend, which
-- connects as the table owner, can read or write.
alter table users            enable row level security;
alter table sessions         enable row level security;
alter table password_resets  enable row level security;
alter table addresses        enable row level security;
alter table categories       enable row level security;
alter table occasions        enable row level security;
alter table products         enable row level security;
alter table product_colors   enable row level security;
alter table product_images   enable row level security;
alter table product_variants enable row level security;
alter table coupons          enable row level security;
alter table orders           enable row level security;
alter table order_items      enable row level security;
alter table order_events     enable row level security;
alter table stock_movements  enable row level security;
alter table reviews          enable row level security;
alter table wishlist_items   enable row level security;
alter table subscribers      enable row level security;
alter table settings         enable row level security;
