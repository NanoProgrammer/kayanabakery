import { cleanMetaText } from "./meta";
import type { Product } from "@/types";

/**
 * A stable product ID for Google, derived from the slug.
 *
 * Merchant Center's automatic feed picks its own ID when the page gives none.
 * For most products it used the slug, but for a few it made up a number, and
 * two of those (churro-concha, flan-napolitan) were filed under the US.
 * This produces the same IDs Merchant Center already holds for the others —
 * including "pi_C3_B1a-colada" for "piña-colada" — so none of them is
 * duplicated under a new ID.
 */
export function productSku(slug: string): string {
  return encodeURIComponent(slug.replace(/\//g, "-")).replace(/%/g, "_");
}

/**
 * schema.org Product data for the product page. Google's automatic feed reads
 * this, so the price, currency and country have to be stated here outright.
 *
 * No shipping rate on purpose: the Calgary delivery policy (fee and minimum
 * order) lives in Merchant Center, and a rate here could override it.
 */
export function buildProductJsonLd({
  product,
  slug,
  pageUrl,
  imageUrl,
}: {
  product: Pick<Product, "name" | "description" | "price" | "inStock">;
  slug: string;
  pageUrl: string;
  imageUrl: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: productSku(slug),
    description: cleanMetaText(product.description),
    image: [imageUrl],
    url: pageUrl,
    offers: {
      "@type": "Offer",
      priceCurrency: "CAD",
      price: product.price?.toFixed(2),
      availability: product.inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
      eligibleRegion: { "@type": "Country", name: "CA" },
      areaServed: {
        "@type": "City",
        name: "Calgary, Alberta, Canada",
      },
      url: pageUrl,
    },
  };
}
