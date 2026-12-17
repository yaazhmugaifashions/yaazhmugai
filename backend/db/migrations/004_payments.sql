-- A lasting record of money in and money out. Amounts here are in paise, as Razorpay counts them.

create table payments (
  id          bigint generated always as identity primary key,
  order_id    bigint not null references orders on delete restrict,
  gateway_id  text not null unique,
  status      text not null check (status in ('created', 'failed', 'authorized', 'captured', 'refunded')),
  amount      int  not null check (amount >= 0),
  method      text not null default '',
  fee         int  not null default 0, -- what Razorpay keeps, with its tax
  error       text not null default '',
  -- money that arrived but doesn't belong to the order: a second payment, or the wrong amount
  problem     text not null default '' check (problem in ('', 'duplicate', 'amount')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index payments_order on payments (order_id);
create index payments_recent on payments (created_at desc);

create table refunds (
  id          bigint generated always as identity primary key,
  order_id    bigint not null references orders on delete restrict,
  payment_id  bigint references payments on delete restrict, -- none when paid back by hand
  gateway_id  text unique,
  key         text not null unique, -- sent to Razorpay, so a repeated request can't refund twice
  amount      int  not null check (amount > 0),
  status      text not null check (status in ('sending', 'pending', 'processed', 'failed')),
  note        text not null default '',
  error       text not null default '',
  made_by     text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index refunds_order on refunds (order_id);
create index refunds_payment on refunds (payment_id);
create index refunds_open on refunds (status) where status in ('sending', 'pending');

-- Messages from Razorpay. Only ids are kept; the details are always read from Razorpay itself.
create table gateway_events (
  id          text primary key, -- Razorpay repeats messages, always with the same id
  type        text not null,
  payment     text not null default '',
  refund      text not null default '',
  status      text not null default 'new' check (status in ('new', 'done', 'failed')),
  tries       int  not null default 0,
  error       text not null default '',
  received_at timestamptz not null default now()
);
create index gateway_events_open on gateway_events (received_at) where status <> 'done';

-- Who changed what in the admin panel
create table admin_log (
  id         bigint generated always as identity primary key,
  email      text not null,
  action     text not null,
  created_at timestamptz not null default now()
);

alter table payments       enable row level security;
alter table refunds        enable row level security;
alter table gateway_events enable row level security;
alter table admin_log      enable row level security;

alter table orders add column gateway_checked_at timestamptz;
create index orders_gateway_open on orders (status) where gateway_order is not null and payment_status = 'unpaid';

-- Bring in what is already known
update orders set gateway_payment = 'test_' || number where gateway_payment = 'test_payment';
insert into payments (order_id, gateway_id, status, amount, created_at, updated_at)
  select id, gateway_payment, 'captured', total * 100, created_at, created_at
  from orders where gateway_payment is not null and payment_status <> 'unpaid';
insert into refunds (order_id, payment_id, key, amount, status, note)
  select o.id, p.id, 'before-records-' || o.id,
    least(o.total, greatest(1, coalesce((select replace(substring(e.text from 'Refunded ₹([0-9,]+)'), ',', '')::int from order_events e
      where e.order_id = o.id and e.text like 'Refunded ₹%' order by e.id desc limit 1), o.total))) * 100,
    case when o.payment_status = 'refunded' then 'processed' else 'sending' end, 'From before payment records were kept'
  from orders o left join payments p on p.gateway_id = o.gateway_payment
  where o.payment_status in ('refunded', 'refunding') and o.total > 0;
