-- From the December 2026 security check: slow down guessing, order numbers nobody can count
-- through, and coupon codes that stay private unless the store chooses to show them.

-- ---------------- Tries that are being counted (backend/src/limits.js) ----------------
-- Kept here and not in memory, so a restart or a second copy of the backend doesn't give a guesser
-- a fresh start. The key is a hash: no email or address of a visitor is stored.
create table attempts (
  key          text primary key,
  hits         int not null,
  expires_at   timestamptz not null,
  locked_until timestamptz
);
create index on attempts (expires_at);
alter table attempts enable row level security;

-- ---------------- Order numbers ----------------
-- YM and 8 random letters and numbers, without 0, O, 1 and I, which are easy to mix up. The bytes
-- picked are the ones that are fully random in a version 4 uuid. Earlier orders keep their numbers.
create function new_order_number() returns text language sql volatile set search_path = '' as $$
  select 'YM' || string_agg(substr('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', get_byte(r.b, i) % 32 + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as b) r, unnest(array[0, 1, 2, 3, 4, 5, 10, 11]) i
$$;
alter table orders alter column number set default new_order_number();
drop sequence order_number_seq;

-- ---------------- Coupons ----------------
alter table coupons alter column is_public set default false;
-- never announced anywhere, so it was not meant for every visitor. It still works for whoever has it.
update coupons set is_public = false where code = 'YAAZH10';
