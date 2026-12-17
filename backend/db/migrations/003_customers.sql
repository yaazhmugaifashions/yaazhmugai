-- An email address is who a customer is, with or without an account.
-- A mobile number belongs to one email; one email can have several numbers.

alter table users add column email_verified_at timestamptz;
update users set email_verified_at = now() where role = 'admin';

create table customer_phones (
  phone      text primary key check (phone ~ '^[6-9][0-9]{9}$'),
  email      text not null check (email = lower(email)),
  user_id    uuid references users on delete set null, -- set once the account may see it
  created_at timestamptz not null default now()
);
create index customer_phones_email on customer_phones (email);
create index customer_phones_user on customer_phones (user_id);
alter table customer_phones enable row level security;

-- The buyer's own number. The number in orders.address is whoever receives the parcel.
alter table orders add column phone text not null default '';
update orders set phone = coalesce(address->>'phone', '');
create index orders_phone on orders (phone);

-- Numbers already in use: an account's number wins, then whoever ordered with it first.
insert into customer_phones (phone, email, user_id)
  select distinct on (phone) phone, email, id from users where phone ~ '^[6-9][0-9]{9}$' order by phone, created_at;
insert into customer_phones (phone, email, user_id)
  select distinct on (phone) phone, email, user_id from orders
  where phone ~ '^[6-9][0-9]{9}$' and status <> 'cancelled' order by phone, id
  on conflict (phone) do nothing;
-- users.phone is the account's main number, and must be one of its own
update users u set phone = '' where phone <> '' and not exists (select 1 from customer_phones c where c.phone = u.phone and c.email = u.email);
update users u set phone = coalesce((select c.phone from customer_phones c where c.user_id = u.id order by c.created_at, c.phone limit 1), '') where phone = '';

-- Six-digit codes that prove a shopper can read the email they signed up with
create table email_codes (
  user_id    uuid primary key references users on delete cascade,
  code_hash  text not null,
  tries      int not null default 0,
  sent_at    timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table email_codes enable row level security;
