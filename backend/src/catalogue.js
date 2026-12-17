/* Reading and saving the catalogue: products, colours, photos and stock */

import { query, tx } from "./db.js";
import { DEFAULT_SETTINGS, FEEDING_OPTIONS } from "./constants.js";
import { bad, notFound } from "./http.js";
import { photoUrl } from "./storage.js";

export async function getSettings(q = query) {
  const [row] = await q("select data from settings where id = 1");
  return { ...DEFAULT_SETTINGS, ...row.data };
}
export async function saveSettings(patch) {
  await query("update settings set data = data || $1::jsonb where id = 1", [JSON.stringify(patch)]);
  return getSettings();
}

export const getCategories = () => query("select id, name, singular, note, nav_label, drawing from categories order by position, name");
export const getOccasions = () => query("select id, name, line, nav_label, look_one, look_two from occasions order by position, name");

export const slugify = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const stockKey = v => [v.color_id, v.size, v.length, v.feeding].join("|");

/* Products with everything the pages need. Admin gets exact counts and hidden
   products; shoppers get active products, with counts capped so they stay private. */
export async function getProducts({ admin = false, id = null } = {}) {
  const rows = await query(
    `select p.*, c.drawing,
            coalesce(r.rating, 0)::float as rating, coalesce(r.reviews, 0)::int as reviews
     from products p
     join categories c on c.id = p.category_id
     left join (select product_id, round(avg(rating), 1) as rating, count(*) as reviews from reviews where status = 'published' group by product_id) r on r.product_id = p.id
     where ($1 or p.status = 'active') and ($2::text is null or p.id = $2)
     order by p.position, p.created_at desc`, [admin, id]);
  if (!rows.length) return [];
  const ids = rows.map(p => p.id);
  const [colors, images, variants] = await Promise.all([
    query("select id::int, product_id, name, hex, accent from product_colors where product_id = any($1) order by position, id", [ids]),
    query("select id::int, product_id, color_id::int, path, alt from product_images where product_id = any($1) order by position, id", [ids]),
    query("select id::int, product_id, color_id::int, size, length, feeding, stock from product_variants where active and product_id = any($1) order by id", [ids]),
  ]);
  const group = list => { const m = {}; for (const x of list) (m[x.product_id] ??= []).push(x); return m; };
  const byColor = group(colors), byImage = group(images), byVariant = group(variants);

  return rows.map(p => {
    const vs = byVariant[p.id] || [];
    const out = {
      id: p.id, slug: p.slug, name: p.name, category: p.category_id, edit: p.occasion_id, hue: p.hue, fabric: p.fabric,
      price: p.price, mrp: p.mrp, description: p.description, details: p.details, care: p.care, tags: p.tags,
      sizes: p.sizes, lengths: p.lengths.length ? p.lengths : null, feeding: p.feeding, model: p.model_note, days: p.days,
      pattern: p.pattern, silhouette: p.drawing, rating: p.rating, reviews: p.reviews, added: new Date(p.created_at).getTime(),
      colors: (byColor[p.id] || []).map(({ id, name, hex, accent }) => ({ id, name, hex, accent })),
      images: (byImage[p.id] || []).map(i => ({ ...(admin ? { id: i.id } : {}), colorId: i.color_id, url: photoUrl(i.path), alt: i.alt })),
    };
    if (admin) {
      out.status = p.status; out.position = p.position;
      out.variants = vs.map(({ id, color_id, size, length, feeding, stock }) => ({ id, colorId: color_id, size, length, feeding, stock }));
    } else {
      out.stock = Object.fromEntries(vs.filter(v => v.stock > 0).map(v => [stockKey(v), Math.min(10, v.stock)]));
    }
    return out;
  });
}

/* Make sure there is one variant for every colour, size, length and zip option on sale */
export async function syncVariants(q, productId) {
  await q("update product_variants set active = false where product_id = $1", [productId]);
  await q(
    `insert into product_variants (product_id, color_id, size, length, feeding)
     select p.id, c.id, s, l, f
     from products p
     join product_colors c on c.product_id = p.id
     cross join lateral unnest(p.sizes) s
     cross join lateral unnest(case when cardinality(p.lengths) = 0 then array[''] else p.lengths end) l
     cross join lateral unnest(case when p.feeding then $2::text[] else array[''] end) f
     where p.id = $1
     on conflict (color_id, size, length, feeding) do update set active = true`,
    [productId, FEEDING_OPTIONS.map(f => f.id)]);
}

/* Create (id = null) or update a product with its colours */
export async function saveProduct(id, d) {
  if (new Set(d.colors.map(c => c.name.toLowerCase())).size !== d.colors.length) throw bad("Each colour needs a different name");
  const slug = slugify(d.slug || d.name);
  if (!slug) throw bad("The name needs at least one letter or number");
  return tx(async q => {
    const values = [slug, d.name, d.category, d.edit || null, d.hue, d.fabric, d.price, d.mrp || null, d.description, d.details, d.care, d.tags,
      d.sizes, d.lengths, d.feeding, d.model, d.days, d.pattern, d.status, d.position];
    const [row] = id
      ? await q(`update products set slug=$1, name=$2, category_id=$3, occasion_id=$4, hue=$5, fabric=$6, price=$7, mrp=$8, description=$9, details=$10,
                 care=$11, tags=$12, sizes=$13, lengths=$14, feeding=$15, model_note=$16, days=$17, pattern=$18, status=$19, position=$20, updated_at=now()
                 where id=$21 returning id`, [...values, id])
      : await q(`insert into products (slug, name, category_id, occasion_id, hue, fabric, price, mrp, description, details, care, tags, sizes, lengths,
                 feeding, model_note, days, pattern, status, position)
                 values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20) returning id`, values);
    if (!row) throw notFound("Product");
    const keep = d.colors.map(c => c.id).filter(Boolean);
    await q("delete from product_colors where product_id = $1 and not (id = any($2::bigint[]))", [row.id, keep]);
    for (const [i, c] of d.colors.entries()) {
      if (c.id) {
        const [ok] = await q("update product_colors set name=$1, hex=$2, accent=$3, position=$4 where id=$5 and product_id=$6 returning id", [c.name, c.hex, c.accent, i, c.id, row.id]);
        if (!ok) throw notFound("Colour");
      } else {
        await q("insert into product_colors (product_id, name, hex, accent, position) values ($1,$2,$3,$4,$5)", [row.id, c.name, c.hex, c.accent, i]);
      }
    }
    await syncVariants(q, row.id);
    return row.id;
  });
}
