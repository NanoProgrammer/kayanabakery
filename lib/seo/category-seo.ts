/**
 * Search titles for category pages that target a specific Google search.
 *
 * A category's Sanity name doubles as its menu label, so it has to stay short
 * ("Tres Leches"). People search for "tres leches cake calgary", and that
 * phrase belongs in the page title and H1 without lengthening the menu.
 *
 * The intro paragraph is not here: it stays in Studio, where Karyana edits it.
 * Categories without an entry keep using their Sanity name and description.
 */
type CategorySeo = { title: string; heading: string; description: string };

const CATEGORY_SEO: Record<string, { en: CategorySeo; es: CategorySeo }> = {
  "tres-leches": {
    en: {
      title: "Tres Leches Cake in Calgary | Order Online | Karyana",
      heading: "Tres Leches Cake in Calgary",
      description:
        "Order a homemade tres leches cake in Calgary: classic, mango, dulce de leche, tiramisu and more. Baked to order, with pickup in NW Calgary or delivery.",
    },
    es: {
      title: "Pastel de Tres Leches en Calgary | Karyana Bakery",
      heading: "Pastel de Tres Leches en Calgary",
      description:
        "Pide tu pastel de tres leches en Calgary: clásico, mango, dulce de leche, tiramisú y más. Hecho por encargo, para recoger en el NW o con entrega.",
    },
  },
};

export function categorySeo(slug: string, locale: string): CategorySeo | null {
  const entry = CATEGORY_SEO[slug.toLowerCase()];
  if (!entry) return null;
  return locale === "es" ? entry.es : entry.en;
}
