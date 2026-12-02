import { imageBucket } from "./imageBucket";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const extFor = (ct: string) => (ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg");

// Copy an external image into our own Supabase Storage bucket so we own a
// stable URL (external hosts like eBay/IGDB can rotate or expire links).
// Retries on transient network failures. Returns the public URL, or null.
export async function copyImageToStorage(
  admin: any,
  url: string,
  prefix = "cover",
): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) { await sleep(600); continue; }
      const ct = res.headers.get("content-type") || "image/jpeg";
      const bytes = new Uint8Array(await res.arrayBuffer());
      const path = `products/${prefix}-${crypto.randomUUID()}.${extFor(ct)}`;
      const { error } = await imageBucket(admin).upload(path, bytes, { contentType: ct });
      if (error) { await sleep(600); continue; }
      return imageBucket(admin).getPublicUrl(path).data.publicUrl;
    } catch {
      await sleep(700);
    }
  }
  return null;
}

// The per-product gallery folder. The PDP lists this folder (sorted by name) to
// build the image gallery, so no DB column is needed.
export const galleryFolder = (productId: string) => `products/gallery/${productId}`;

// List a product's gallery image URLs (ordered). Returns [] if none.
export async function listGallery(admin: any, productId: string): Promise<string[]> {
  const folder = galleryFolder(productId);
  const { data } = await imageBucket(admin).list(folder, { limit: 50, sortBy: { column: "name", order: "asc" } });
  return (data || [])
    .filter((f: any) => f.name && !f.name.startsWith("."))
    .map((f: any) => imageBucket(admin).getPublicUrl(`${folder}/${f.name}`).data.publicUrl);
}
