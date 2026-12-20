import { sanityFetch } from "@/sanity/lib/fetch";
import { allProductsQuery } from "@/sanity/lib/queries";
import { urlFor, ogImageUrl } from "@/sanity/lib/image";
import type { Product } from "@/types";
import type { BlogPost } from "@/lib/blog/posts";

const FALLBACK_IMAGE = "/og-default.jpg";

/** Width for on-page blog photos. Height follows the photo — never cropped. */
const ON_PAGE_WIDTH = 1200;

export type BlogImage = {
  /** Whole photo for on-page display (list card, post hero). */
  src: string;
  /** 1200x630 crop — ONLY for og:image / twitter:image metadata. */
  og: string;
  /** First category the photo's product is filed under, for featured products. */
  productCategorySlug: string | null;
};

/** product slug -> its photos */
export type BlogImageMap = Record<string, BlogImage>;

/**
 * Real product photos, keyed by product slug. Each post names the one
 * product whose photo it uses (BlogPost.imageProductSlug) — headers used to
 * be derived from categorySlug + post index, which put a cake on the
 * churros post and a pan de muerto on the memberships post.
 */
export async function getBlogImageMap(): Promise<BlogImageMap> {
  const products = await sanityFetch<Product[]>({
    query: allProductsQuery,
    tags: ["product"],
  }).catch(() => [] as Product[]);

  const map: BlogImageMap = {};
  for (const p of products ?? []) {
    if (!p.slug || !p.image) continue;
    let src: string | null = null;
    try {
      src = urlFor(p.image).width(ON_PAGE_WIDTH).url();
    } catch {
      src = null;
    }
    if (!src) continue;
    map[p.slug] = {
      src,
      og: ogImageUrl(p.image) ?? src,
      productCategorySlug: p.categories?.find((c) => c?.slug)?.slug ?? null,
    };
  }
  return map;
}

export function resolveBlogImage(post: BlogPost, map: BlogImageMap): BlogImage {
  if (post.staticImage) {
    // Keep the product's category so "Shop these products" still works.
    return {
      ...post.staticImage,
      productCategorySlug: map[post.imageProductSlug]?.productCategorySlug ?? null,
    };
  }
  return (
    map[post.imageProductSlug] ?? {
      src: FALLBACK_IMAGE,
      og: FALLBACK_IMAGE,
      productCategorySlug: null,
    }
  );
}
