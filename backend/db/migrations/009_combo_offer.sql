-- The combo offer: any 3 of the pieces ticked for it. Which pieces are in it is a tag on the product
-- ("combo") and the offer itself is in the settings. orders.discount is still everything taken off;
-- this is the part of it that came from the combo offer, and the rest came from the coupon.
alter table orders add column combo_discount int not null default 0;
