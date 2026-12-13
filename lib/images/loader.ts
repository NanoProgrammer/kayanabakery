/**
 * Image loader for next/image.
 *
 * Vercel's image optimisation has a monthly quota. Once it ran out, every
 * image it had not already cached came back "402 Payment required", which
 * is why newly added products showed no photos at all.
 *
 * Sanity's CDN already resizes and converts images (to WebP/AVIF with
 * auto=format), so Sanity images go straight to it at the width the browser
 * asks for. Everything else is served as-is: local files are pre-sized in
 * /public (e.g. logo-256.webp), and the few external hosts are small.
 */
type LoaderArgs = { src: string; width: number; quality?: number };

export default function imageLoader({ src, width, quality }: LoaderArgs): string {
  if (src.startsWith("https://cdn.sanity.io/")) {
    const url = new URL(src);
    const w = Number(url.searchParams.get("w"));
    const h = Number(url.searchParams.get("h"));
    url.searchParams.set("w", String(width));
    // Keep the shape urlFor() asked for (e.g. 900x900) at the new width.
    if (w > 0 && h > 0) url.searchParams.set("h", String(Math.round((width * h) / w)));
    url.searchParams.set("q", String(quality ?? 75));
    url.searchParams.set("auto", "format");
    return url.toString();
  }
  return src;
}
