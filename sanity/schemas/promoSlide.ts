import { defineField, defineType } from "sanity";

/**
 * A promotion shown as a full slide at the top of the home page.
 *
 * Made for pictures generated with ChatGPT or any other AI: upload the image,
 * pick the dates, done. The text lives inside the picture, so the site shows
 * it whole (never cropped) over a blurred copy of itself.
 */
export const promoSlide = defineType({
  name: "promoSlide",
  title: "Hero promo slide",
  type: "document",
  groups: [
    { name: "content", title: "Slide", default: true },
    { name: "schedule", title: "Schedule" },
  ],
  fields: [
    defineField({
      name: "title",
      title: "Name (only you see it)",
      type: "string",
      group: "content",
      description: "e.g. 'Navidad 2x1 conchas'. Also used as the image description if you leave the one below empty.",
      validation: (r) => r.required(),
    }),
    defineField({
      name: "image",
      title: "Image",
      type: "image",
      group: "content",
      options: { hotspot: true },
      description:
        "Any picture, including ones made with ChatGPT/AI. Best: wide, 1536×1024 (3:2) or 1920×1080 (16:9). Keep the text away from the edges.",
      validation: (r) => r.required(),
    }),
    defineField({
      name: "mobileImage",
      title: "Phone image (optional)",
      type: "image",
      group: "content",
      options: { hotspot: true },
      description: "Only if you want a different, taller picture on phones (e.g. 1024×1536). Leave empty to reuse the main image.",
    }),
    defineField({
      name: "href",
      title: "Where it goes when tapped",
      type: "string",
      group: "content",
      description: "A page on the site like /shop or /category/conchas, or a full https:// link. Empty = not clickable.",
      validation: (r) =>
        r.custom((v) =>
          !v || /^\/(?!\/)/.test(v) || /^https:\/\//.test(v)
            ? true
            : "Start with / (a page on the site) or https://"
        ),
    }),
    defineField({
      name: "ctaLabel",
      title: "Button text (EN, optional)",
      type: "string",
      group: "content",
      description: "A small button under the picture, e.g. 'Order now'. Empty = no button.",
    }),
    defineField({
      name: "ctaLabelEs",
      title: "Button text (ES, optional)",
      type: "string",
      group: "content",
    }),
    defineField({
      name: "alt",
      title: "Image description (EN, optional)",
      type: "string",
      group: "content",
      description: "For screen readers and Google. A short sentence of what the promo says.",
    }),
    defineField({
      name: "altEs",
      title: "Image description (ES, optional)",
      type: "string",
      group: "content",
    }),
    defineField({
      name: "enabled",
      title: "Show it",
      type: "boolean",
      group: "schedule",
      initialValue: true,
    }),
    defineField({
      name: "startsAt",
      title: "Starts (optional)",
      type: "datetime",
      group: "schedule",
      description: "Empty = shows right away.",
    }),
    defineField({
      name: "endsAt",
      title: "Ends (optional)",
      type: "datetime",
      group: "schedule",
      description: "Empty = stays until you turn it off. It disappears by itself after this date.",
    }),
    defineField({
      name: "order",
      title: "Order",
      type: "number",
      group: "schedule",
      description: "Smaller numbers first.",
      initialValue: 10,
    }),
  ],
  orderings: [
    { title: "Order", name: "orderAsc", by: [{ field: "order", direction: "asc" }] },
  ],
  preview: {
    select: { title: "title", media: "image", enabled: "enabled", endsAt: "endsAt" },
    prepare({ title, media, enabled, endsAt }) {
      const ends = endsAt ? ` · ends ${String(endsAt).slice(0, 10)}` : "";
      return {
        title: title || "Promo slide",
        subtitle: (enabled === false ? "✗ Hidden" : "✓ Showing") + ends,
        media,
      };
    },
  },
});
