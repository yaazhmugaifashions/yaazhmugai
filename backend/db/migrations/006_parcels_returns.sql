-- One order can go out in several parcels, and single pieces can be cancelled or returned.
-- The old columns on orders (courier, tracking_number, tracking_url, return_reason, return_asked_at)
-- are copied into the new tables below and no longer read.

-- ---------------- What happened to each line of an order ----------------

alter table order_items
  add column discount  int not null default 0,  -- this line's share of the coupon, in rupees
  add column cancelled int not null default 0,  -- pieces called off before they were sent
  add column returned  int not null default 0,  -- pieces back with us, to be refunded
  add column replaced  int not null default 0,  -- pieces back with us, with another sent instead
  add check (cancelled between 0 and qty + replaced),
  add check (returned >= 0 and replaced >= 0);

alter table orders
  add column payable     int,                    -- what the customer pays in all: the total, less cash on delivery pieces called off
  add column refund_owed int not null default 0; -- everything to be given back over the life of the order, including what has been
alter table orders drop constraint orders_status_check;
alter table orders add constraint orders_status_check
  check (status in ('pending', 'confirmed', 'packed', 'part_shipped', 'shipped', 'delivered', 'cancelled', 'returned'));

-- ---------------- Parcels ----------------

create table shipments (
  id              bigint generated always as identity primary key,
  order_id        bigint not null references orders on delete cascade,
  no              int  not null, -- parcel 1, 2, 3 of the order
  status          text not null default 'shipped' check (status in ('shipped', 'delivered', 'undelivered')), -- undelivered: it came back to us
  courier         text not null default '',
  tracking_number text not null default '',
  tracking_url    text not null default '',
  collect         int  not null default 0 check (collect >= 0), -- cash the courier takes for this parcel
  shipped_at      timestamptz not null default now(),
  delivered_at    timestamptz,
  unique (order_id, no)
);

create table shipment_items (
  shipment_id   bigint not null references shipments on delete cascade,
  order_item_id bigint not null references order_items on delete cascade,
  qty           int not null check (qty > 0),
  primary key (shipment_id, order_item_id)
);
create index shipment_items_line on shipment_items (order_item_id);

-- ---------------- Returns ----------------

create table returns (
  id          bigint generated always as identity primary key,
  order_id    bigint not null references orders on delete cascade,
  status      text not null default 'asked' check (status in ('asked', 'approved', 'declined', 'withdrawn', 'received')),
  kind        text not null check (kind in ('size', 'changed', 'different', 'damaged', 'wrong', 'other')),
  details     text not null default '',
  wants       text not null default 'refund' check (wants in ('refund', 'replace')),
  refund_to   text not null default '', -- a UPI ID, for orders paid in cash
  answer      text not null default '', -- what the store told the customer
  outcome     text not null default '' check (outcome in ('', 'refund', 'replace')),
  amount      int  not null default 0,  -- rupees to give back, set when the pieces arrive
  fees        int  not null default 0,  -- the part of amount that is delivery and cash on delivery fees
  created_at  timestamptz not null default now(),
  answered_at timestamptz,
  received_at timestamptz
);
create index returns_order on returns (order_id);
create index returns_open on returns (status) where status in ('asked', 'approved');

create table return_items (
  return_id     bigint not null references returns on delete cascade,
  order_item_id bigint not null references order_items on delete cascade,
  qty           int not null check (qty > 0),
  put_back      int not null default 0, -- how many went back into stock
  primary key (return_id, order_item_id)
);
create index return_items_line on return_items (order_item_id);

alter table shipments      enable row level security;
alter table shipment_items enable row level security;
alter table returns        enable row level security;
alter table return_items   enable row level security;

-- ---------------- Bring in the orders there are ----------------

-- Share each coupon between the lines by price. Rupees left over by rounding go to the biggest remainders.
with exact as (
  select i.id, i.order_id, o.discount, o.discount::numeric * i.price * i.qty / o.subtotal as share
  from order_items i join orders o on o.id = i.order_id where o.discount > 0 and o.subtotal > 0
), placed as (
  select id, floor(share)::int as base, row_number() over (partition by order_id order by share - floor(share) desc, id) as place,
         discount - sum(floor(share)) over (partition by order_id) as spare
  from exact
)
update order_items i set discount = p.base + (p.place <= p.spare)::int from placed p where p.id = i.id;

update orders set payable = total;
-- cash on delivery orders that came to nothing
update orders set payable = 0 where payment_method = 'cod' and payment_status = 'unpaid' and status in ('cancelled', 'returned');
alter table orders alter column payable set not null;

update orders o set refund_owed = case when o.payment_status in ('refund_due', 'refunding') then o.total else g.given end
from (select o.id, coalesce(sum(r.amount) filter (where r.status = 'processed' and coalesce(p.problem, '') = ''), 0)::int / 100 as given
      from orders o left join refunds r on r.order_id = o.id left join payments p on p.id = r.payment_id group by o.id) g
where g.id = o.id and (g.given > 0 or o.payment_status in ('refund_due', 'refunding'));

-- One parcel for every order that was sent. One that was returned without being delivered came back undelivered.
insert into shipments (order_id, no, status, courier, tracking_number, tracking_url, collect, shipped_at, delivered_at)
  select o.id, 1, case when o.status = 'shipped' then 'shipped' when o.status = 'delivered' or o.delivered_at is not null then 'delivered' else 'undelivered' end,
    o.courier, o.tracking_number, o.tracking_url, case when o.payment_method = 'cod' then o.total else 0 end,
    coalesce((select max(e.created_at) from order_events e where e.order_id = o.id and e.text = 'Marked shipped'), o.delivered_at, o.created_at),
    case when o.status = 'delivered' then coalesce(o.delivered_at, o.created_at) when o.status = 'returned' then o.delivered_at end
  from orders o where o.status in ('shipped', 'delivered', 'returned');
insert into shipment_items (shipment_id, order_item_id, qty)
  select s.id, i.id, i.qty from shipments s join order_items i on i.order_id = s.order_id;

update order_items i set cancelled = i.qty from orders o
  where o.id = i.order_id and (o.status = 'cancelled' or (o.status = 'returned' and o.delivered_at is null));
update order_items i set returned = i.qty from orders o
  where o.id = i.order_id and o.status = 'returned' and o.delivered_at is not null;
update orders set status = 'cancelled' where status = 'returned' and delivered_at is null;

insert into returns (order_id, status, kind, details, outcome, amount, created_at, answered_at, received_at)
  select o.id, case when o.status = 'returned' then 'received' else 'asked' end, 'other', o.return_reason,
    case when o.status = 'returned' then 'refund' else '' end, case when o.status = 'returned' then o.refund_owed else 0 end,
    coalesce(o.return_asked_at, o.delivered_at, o.created_at), case when o.status = 'returned' then o.delivered_at end, case when o.status = 'returned' then o.delivered_at end
  from orders o where o.status = 'returned' or (o.status = 'delivered' and o.return_asked_at is not null);
insert into return_items (return_id, order_item_id, qty)
  select r.id, i.id, i.qty from returns r join order_items i on i.order_id = r.order_id;
