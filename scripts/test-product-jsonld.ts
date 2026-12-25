/** What Google reads about each product. Run: npx tsx --tsconfig scripts/tsconfig.scripts.json scripts/test-product-jsonld.ts */
import { buildProductJsonLd, productSku } from "../lib/seo/product-jsonld";

let failed = 0;
function check(name: string, got: unknown, want: unknown) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${ok ? "" : ` — got ${JSON.stringify(got)}`}`);
}

check("plain slug is the sku", productSku("churro-concha"), "churro-concha");
check("ñ matches Merchant Center's ID", productSku("piña-colada"), "pi_C3_B1a-colada");
check("nested slug has no slash", productSku("a/b"), "a-b");

const ld = buildProductJsonLd({
  product: { name: "Brown Sugar piggy", description: "x", price: 3, inStock: true },
  slug: "brown-sugar-piggy",
  pageUrl: "https://www.karyanabakery.ca/product/brown-sugar-piggy",
  imageUrl: "https://example.com/a.png",
});
check("price", ld.offers.price, "3.00");
check("currency", ld.offers.priceCurrency, "CAD");
check("country", ld.offers.eligibleRegion.name, "CA");
check("in stock", ld.offers.availability, "https://schema.org/InStock");
check("no US anywhere", /USD|"US"|United States/.test(JSON.stringify(ld)), false);

if (failed) process.exit(1);
