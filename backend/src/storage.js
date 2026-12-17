/* Product photos: a Supabase Storage bucket, or backend/.data/uploads until the keys are set */

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";
import { config, live } from "./config.js";
import { HttpError, bad } from "./http.js";

export const UPLOADS_DIR = path.join(config.dataDir, config.test ? "test-uploads" : "uploads");
const supabase = live.storage ? createClient(config.storage.url, config.storage.key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
const bucket = () => supabase.storage.from(config.storage.bucket);

export const photoUrl = p => supabase ? bucket().getPublicUrl(p).data.publicUrl : "/uploads/" + p;

/* Turn the photo upright, cap its size, drop camera data and store it as WebP */
export async function savePhoto(buffer, folder) {
  let out;
  try {
    out = await sharp(buffer, { limitInputPixels: 80_000_000 }).rotate().resize({ width: 1400, height: 1900, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer();
  } catch { throw bad("That file isn't a photo we can read. Use JPG, PNG or WebP."); }
  const name = `products/${folder}/${crypto.randomUUID()}.webp`;
  if (supabase) {
    const { error } = await bucket().upload(name, out, { contentType: "image/webp", cacheControl: "31536000" });
    if (error) {
      console.error("Supabase upload failed:", error.message);
      throw new HttpError(502, `The photo could not be saved to Supabase: ${error.message}`);
    }
  } else {
    const file = path.join(UPLOADS_DIR, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, out);
  }
  return name;
}

/* A leftover file does no harm, so a failure here is only logged */
export async function removePhotos(paths) {
  if (!paths.length) return;
  if (supabase) {
    const { error } = await bucket().remove(paths);
    if (error) console.error("Supabase delete failed:", error.message);
  } else {
    for (const p of paths) await fs.rm(path.join(UPLOADS_DIR, p), { force: true });
  }
}

/* Used by `npm run setup`: make sure the bucket exists and is readable by shoppers */
export async function ensureBucket() {
  const { data, error } = await supabase.storage.listBuckets();
  if (error) throw new Error("Could not reach Supabase Storage: " + error.message);
  const found = data.find(b => b.name === config.storage.bucket);
  if (!found) {
    const r = await supabase.storage.createBucket(config.storage.bucket, { public: true, fileSizeLimit: "10MB", allowedMimeTypes: ["image/webp"] });
    if (r.error) throw new Error("Could not create the bucket: " + r.error.message);
    return "created";
  }
  if (!found.public) throw new Error(`The bucket "${found.name}" exists but is private. Make it public in Supabase > Storage, or use another name.`);
  return "already there";
}
