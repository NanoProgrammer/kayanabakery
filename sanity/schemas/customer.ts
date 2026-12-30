import { defineField, defineType } from "sanity";
import { Users } from "lucide-react";
import { PhoneInput } from "../structure/components/PhoneInput";

/**
 * A customer as Studio sees them: the account, their membership if they have
 * one, and what they've spent.
 *
 * Everything here is a mirror of the real record in the database, refreshed by
 * the site — so every field is read-only. Editing a tier here would change
 * nothing about what the customer is actually charged, and the next sync would
 * overwrite it, which is worse than not being able to edit at all.
 *
 * Customers with no membership are included on purpose: the question the
 * bakery asks is usually "who are our people", not "who is paying".
 */
export default defineType({
  name: "customer",
  title: "Customers",
  type: "document",
  icon: Users,
  fields: [
    defineField({ name: "name", title: "Name", type: "string", readOnly: true }),
    defineField({ name: "email", title: "Email", type: "string", readOnly: true }),
    // The one field staff can change here. Phone numbers are what the bakery
    // actually corrects — a customer calls, the number on file is wrong, and
    // fixing it should not mean opening the database. Saving writes it back to
    // the real record through the sanity-customer webhook.
    defineField({
      name: "phone",
      title: "Phone",
      type: "string",
      components: { input: PhoneInput },
      description:
        "Editable. Saving updates the customer's real record, so order texts go to this number.",
      validation: (Rule) =>
        Rule.custom((value) => {
          if (!value) return true;
          const digits = String(value).replace(/\D/g, "");
          if (digits.length === 10 || (digits.length === 11 && digits.startsWith("1"))) return true;
          return "Enter a 10-digit Canadian number, e.g. (403) 383-3681";
        }),
    }),
    defineField({
      name: "language",
      title: "Language",
      type: "string",
      readOnly: true,
      description: "Which language this customer gets emails and texts in.",
    }),

    defineField({
      name: "tier",
      title: "Nivel del Club",
      type: "string",
      readOnly: true,
      description:
        "El nivel que tiene en el Karyana Club. Se gana comprando, no se paga. Si dice None es que tiene cuenta y todavía no ha llegado a ningún nivel.",
    }),
    defineField({
      name: "membershipStatus",
      title: "Estado de la membresía anterior",
      type: "string",
      readOnly: true,
      description:
        "De cuando el Club se pagaba. Ya no se cobra nada, así que ACTIVE o EXPIRED aquí no cambian lo que el cliente recibe: conserva el nivel que pagó aunque diga EXPIRED.",
    }),
    defineField({
      name: "isTrial",
      title: "Venía de la prueba gratis",
      type: "boolean",
      readOnly: true,
      description:
        "Del esquema viejo, cuando Artesano era gratis el primer año. Ya no significa nada: no se le va a cobrar ni a éste ni a nadie.",
    }),
    defineField({ name: "memberSince", title: "Miembro desde", type: "datetime", readOnly: true }),
    defineField({
      name: "renewsAt",
      title: "Renovaba el (ya no se cobra)",
      type: "datetime",
      readOnly: true,
      description:
        "La fecha en que se le habría cobrado cuando el Club era de pago. Pasó o pasará sin cobrar nada.",
    }),

    defineField({
      name: "weeklyMode",
      title: "Weekly box",
      type: "string",
      readOnly: true,
      description: "How they want their weekly bread decided. Blank means they never chose.",
    }),
    defineField({ name: "weeklyFrequency", title: "Weekly frequency", type: "string", readOnly: true }),
    defineField({ name: "autoDeliveryEnabled", title: "Auto delivery on", type: "boolean", readOnly: true }),
    defineField({
      name: "hasCardOnFile",
      title: "Card on file",
      type: "boolean",
      readOnly: true,
      description: "Without this their weekly box cannot be charged.",
    }),

    defineField({ name: "pointsBalance", title: "Points", type: "number", readOnly: true }),
    defineField({ name: "totalOrders", title: "Orders", type: "number", readOnly: true }),
    defineField({ name: "totalSpent", title: "Total spent", type: "number", readOnly: true }),
    defineField({ name: "lastOrderAt", title: "Last order", type: "datetime", readOnly: true }),

    defineField({ name: "joinedAt", title: "Account created", type: "datetime", readOnly: true }),
    defineField({ name: "syncedAt", title: "Last synced", type: "datetime", readOnly: true }),
    defineField({ name: "prismaId", title: "Internal ID", type: "string", readOnly: true, hidden: true }),
  ],

  preview: {
    select: {
      name: "name",
      email: "email",
      tier: "tier",
      status: "membershipStatus",
      spent: "totalSpent",
      orders: "totalOrders",
    },
    prepare({ name, email, tier, status, spent, orders }) {
      const member = tier && tier !== "NONE" && tier !== "BASICO";
      const money = typeof spent === "number" ? `$${spent.toFixed(2)}` : "$0.00";
      return {
        title: name || email || "(no name)",
        subtitle:
          `${member ? `${tier} · ${status ?? ""}` : tier === "BASICO" ? "Básico" : "No membership"}` +
          ` — ${orders ?? 0} order(s), ${money}`,
        media: Users,
      };
    },
  },
});
