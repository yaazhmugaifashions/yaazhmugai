-- Who cancelled an order and why, and refunds that go out by themselves.

alter table orders add column cancelled_at  timestamptz;
alter table orders add column cancelled_by  text not null default '' check (cancelled_by in ('', 'customer', 'store', 'system'));
alter table orders add column cancel_reason text not null default '';

-- Set when a paid order is cancelled while automatic refunds are on. Orders cancelled before
-- this existed keep false, so updating the store never sends money for an old order.
alter table orders add column refund_auto    boolean not null default false;
alter table orders add column refund_tries   int not null default 0;
alter table orders add column refund_next_at timestamptz;
create index orders_refund_auto on orders (refund_next_at) where refund_auto and payment_status = 'refund_due';

-- The code already sends one refund at a time for a payment. The database now insists on it too.
create unique index refunds_one_sending on refunds (payment_id) where status = 'sending';
