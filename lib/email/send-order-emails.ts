/**
 * Send confirmation emails using React Email templates.
 * Replaces the stub from ZIP 4.
 */

import { formatBakeryDate } from "@/lib/time/edmonton";
import { formatPickupWindow } from "@/lib/studio/pickup-label";
import { prisma } from "@/lib/prisma";
import { resend, FROM_EMAIL, ORDERS_EMAIL } from "@/lib/email/resend";
import { render } from "@react-email/render";
import OrderConfirmation from "@/emails/OrderConfirmation";
import OwnerNewOrder from "@/emails/OwnerNewOrder";
import { formatCents } from "@/lib/checkout/pricing";
import {
  orderDeliveryAddress,
  formatDeliveryAddress,
  formatDeliveryAddressLines,
} from "@/lib/orders/delivery-address";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://karyanabakery.ca";

export async function sendOrderEmails(orderId: string): Promise<void> {
  if (!process.env.RESEND_API_KEY) {
    console.log("[send-order-emails] RESEND_API_KEY missing — skipping");
    return;
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: true,
      address: true,
      deliverySlot: true,
      ambassadorDeliveries: {
        include: { ambassador: { select: { name: true } } },
      },
    },
  });

  if (!order) return;

  // The order's own contact fields win over the account's. They are normally
  // empty for a signed-in customer, so this reads the same as before — but when
  // the bakery corrects an email or phone on the order in Studio, that correction
  // is what gets used. Fixing it on the account instead would change the
  // customer's login, which is not what "this order has the wrong email" means.
  const customerEmail = order.guestEmail ?? order.user?.email ?? null;
  const customerName = order.user?.name ?? order.guestName ?? "Customer";
  const locale = (order.user?.preferredLang as "en" | "es") ?? "en";

  const items = ((order.items as any[]) || []).map((it) => ({
    name: locale === "es" && it.nameEs ? it.nameEs : it.name,
    quantity: it.quantity,
    lineTotal: formatCents(it.price * it.quantity, locale), // price already in cents
  }));

  let fulfillmentLabel: string;
  let fulfillmentDetail: string;
  if (order.fulfillmentType === "PICKUP") {
    fulfillmentLabel = locale === "es" ? "Recolección" : "Pickup";
    // En la hora de la panadería, siempre. Sin zona, el servidor usa
    // la suya —UTC en Vercel— y una recolección de la tarde salta al
    // día siguiente.
    fulfillmentDetail = order.pickupDate
      ? `${formatBakeryDate(order.pickupDate, locale)} · ${order.pickupTime ?? ""}`
      : "";
  } else {
    fulfillmentLabel = locale === "es" ? "Envío" : "Delivery";
    // La MISMA función que imprime la comanda, que es la que siempre
    // salió bien.
    //
    // El correo calculaba su propia línea a partir de startTime, y eso
    // falló dos veces por la misma razón de fondo: era una segunda
    // manera de decir la hora, y la segunda manera es la que se
    // equivoca. También perdía el rango — un cliente que escoge una
    // ventana de 7 a 9 veía una sola hora, que ni siquiera es lo que
    // pidió.
    //
    // Ahora hay una sola manera, y dice "lunes 5 de ene · 7:00 PM –
    // 9:00 PM", que es exactamente lo que el cliente escogió.
    fulfillmentDetail = order.deliverySlot
      ? formatPickupWindow(
          order.deliverySlot.startTime,
          (order.deliverySlot as { endTime?: Date | null }).endTime ?? null
        )
      : "";
  }

  // The copy stored on the order, falling back to the saved address for
  // orders placed before copies existed. A receipt must keep naming where the
  // order went even after the customer edits or deletes that address.
  const delivery = orderDeliveryAddress(order as any);
  const addressLine = delivery ? formatDeliveryAddress(delivery) : null;

  const deliveryLineLabel =
    order.fulfillmentType === "PICKUP"
      ? locale === "es"
        ? "Recolección"
        : "Pickup"
      : locale === "es"
      ? "Envío"
      : "Delivery";

  const deliveryLineValue =
    order.deliveryFee > 0
      ? formatCents(order.deliveryFee, locale)
      : order.freeDeliveryReason === "MEMBER_FREE_DELIVERY"
      ? locale === "es"
        ? "GRATIS · MIEMBRO"
        : "FREE · MEMBER"
      : order.freeDeliveryReason === "FIRST_SE_DELIVERY"
      ? locale === "es"
        ? "GRATIS · 1RA SE"
        : "FREE · 1ST SE"
      : locale === "es"
      ? "GRATIS"
      : "FREE";

  if (customerEmail) {
    try {
      const html = await render(
        OrderConfirmation({
          appUrl: APP_URL,
          orderNumber: order.orderNumber,
          customerName,
          fulfillmentLabel,
          fulfillmentDetail,
          addressLine,
          items,
          subtotal: formatCents(order.subtotal, locale),
          couponLine: order.couponDiscount
            ? {
                label: `${locale === "es" ? "Cupón" : "Coupon"} (${order.couponCode})`,
                value: `−${formatCents(order.couponDiscount, locale)}`,
              }
            : undefined,
          pointsLine: order.pointsDiscount
            ? {
                label: locale === "es" ? "Puntos canjeados" : "Points redeemed",
                value: `−${formatCents(order.pointsDiscount, locale)}`,
              }
            : undefined,
          deliveryLine: { label: deliveryLineLabel, value: deliveryLineValue },
          gst: formatCents(order.gst, locale),
          total: formatCents(order.total, locale),
          pointsEarned: order.pointsEarned,
          locale,
        })
      );

      await resend.emails.send({
        from: FROM_EMAIL,
        to: customerEmail,
        subject:
          locale === "es"
            ? `Orden ${order.orderNumber} confirmada — Karyana Bakery`
            : `Order ${order.orderNumber} confirmed — Karyana Bakery`,
        html,
      });
    } catch (err) {
      console.warn("[send-order-emails] customer send failed", err);
    }
  }

  try {
    const ambassadorName =
      order.ambassadorDeliveries[0]?.ambassador?.name ?? null;

    const html = await render(
      OwnerNewOrder({
        appUrl: APP_URL,
        orderNumber: order.orderNumber,
        customerName,
        customerEmail: customerEmail ?? "",
        customerPhone: order.guestPhone ?? (order.user as any)?.phone ?? null,
        fulfillmentLabel,
        fulfillmentDetail,
        addressBlock: delivery
          ? formatDeliveryAddressLines({ ...delivery, notes: null }).join("\n")
          : null,
        addressNotes: delivery?.notes ?? null,
        items,
        subtotal: formatCents(order.subtotal, "en"),
        couponLine: order.couponDiscount
          ? {
              label: `Coupon (${order.couponCode})`,
              value: `−${formatCents(order.couponDiscount, "en")}`,
            }
          : null,
        pointsLine: order.pointsDiscount
          ? {
              label: "Points",
              value: `−${formatCents(order.pointsDiscount, "en")}`,
            }
          : null,
        deliveryLine: { label: deliveryLineLabel, value: deliveryLineValue },
        gst: formatCents(order.gst, "en"),
        total: formatCents(order.total, "en"),
        ambassadorName,
      })
    );

    await resend.emails.send({
      from: FROM_EMAIL,
      to: ORDERS_EMAIL,
      subject: `[New Order] ${order.orderNumber} — ${formatCents(order.total, "en")}`,
      html,
    });
  } catch (err) {
    console.warn("[send-order-emails] owner send failed", err);
  }
}
