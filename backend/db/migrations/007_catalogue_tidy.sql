-- The store no longer sells sarees or dupattas, short kurtis are just "Kurtis", and the
-- Workday and Weekend occasions are gone. Only rows still as the sample catalogue left them
-- are renamed; nothing is deleted that an order could point to.

-- ---------------- Kurtis ----------------
update categories set name = 'Kurtis', singular = 'kurti', nav_label = 'Kurtis'
where id = 'short-kurtis' and name = 'Short kurtis';

-- ---------------- Sarees and dupattas ----------------
-- Taken off sale. The shop hides a category with nothing on sale, so both disappear from it;
-- once their products are moved or archived for good, the categories can be deleted in the admin panel.
update products set status = 'archived', updated_at = now()
where category_id in ('sarees', 'dupattas') and status <> 'archived';

-- ---------------- Workday and Weekend ----------------
update products set occasion_id = (select id from occasions where id = 'everyday'), updated_at = now()
where occasion_id in ('work', 'weekend');
delete from occasions where id in ('work', 'weekend');

-- ---------------- Home page words that named sarees and dupattas ----------------
update settings set data = data || '{"heroText": "Maxis, salwar sets, kurtis and co-ords in sizes XS to 2XL, delivered across India."}'::jsonb
where data->>'heroText' = 'Maxis, salwar sets, kurtis and sarees in sizes XS to 2XL, delivered across India.';
update settings set data = data || '{"featureText": "Festive maxis, chanderi sets and silk kurtis for weddings, poojas and family dinners. Use FESTIVE400 for ₹400 off orders above ₹3,500."}'::jsonb
where data->>'featureText' = 'Silk sarees, chanderi sets and rich dupattas for weddings, poojas and family dinners. Use FESTIVE400 for ₹400 off orders above ₹3,500.';
update settings set data = data || '{"featureOccasion": "festive"}'::jsonb
where data->>'featureOccasion' in ('work', 'weekend');
