/**
 * Pricing engine for Karyana Bakery checkout.
 * Pure functions — no DB, no fetch. Same logic client + server.
 * All amounts in CENTS.
 *
 * Free delivery tiers: Básico at $40+, Artesano at $32+, Selecto/Legendario at
 * $25+, measured on the subtotal after coupons and points.
 * Básico under $40: pays per delivery ($7), EXCEPT the first delivery, which is
 * free for any signed-in customer wherever they live. It used to be free only
 * in SE Calgary, so a first-time customer anywhere else was charged $7 on the
 * order the bakery most wants them to place.
 * Guests have no tier, so they always pay. The priority-slot fee is separate
 * and is still charged when the delivery itself is free.
 */

import { TIERS, pointsToCents, type MembershipTier } from "@/lib/membership/tiers";

export type FulfillmentType = "PICKUP" | "DELIVERY";

export type PricingInput = {
  items: {
    price: number;
    quantity: number;
    productId: string;
    slug?: string;
    /** The category slugs this product is filed under, for a coupon that
     *  only applies to some of them. */
    categorySlugs?: string[];
  }[];
  fulfillmentType: FulfillmentType;
  tier: MembershipTier;
  isSouthEastCalgary: boolean;
  hasUsedFirstFreeDelivery: boolean;
  isGuest?: boolean;
  coupon?: {
    code: string;
    /**
     * FREE_BREAD takes nothing off the bill. It is worth two breads that
     * the bakery puts in the box, chosen by them — the customer picks
     * nothing. A money value would mean guessing which two breads, and a
     * percentage would come off a cake as happily as off a bolillo.
     */
    discountType: "PERCENT" | "FIXED" | "FREE_SHIPPING" | "FREE_BREAD";
    discountValue: number;
    minOrderCents?: number;
    /** What the coupon is limited to: "ALL", "CATEGORY:slug" or
     *  "PRODUCT:slug", as Studio describes the field. Stored on every coupon
     *  and, until now, never enforced — a "cakes only" coupon took its
     *  percentage off the whole order, so a 100% one gave away the cart. */
    appliesTo?: string | null;
  } | null;
  pointsToRedeem?: number;
  tipCents?: number;
  baseDeliveryFeeCents?: number;
  gstRate?: number;
  /** Fee cents for the selected priority slot (0 = free for this tier) */
  prioritySlotFeeCents?: number;
};

export type PricingBreakdown = {
  subtotalCents: number;
  couponDiscountCents: number;
  pointsDiscountCents: number;
  deliveryFeeCents: number;
  freeDeliveryReason:
    | null
    | "MEMBER_FREE_DELIVERY"
    | "FIRST_SE_DELIVERY"
    | "FIRST_DELIVERY"
    | "COUPON_FREE_SHIPPING"
    | "PICKUP";
  /** Extra fee for priority (before-6-PM) delivery slot. 0 if standard slot or free tier */
  prioritySlotFeeCents: number;
  tipCents: number;
  taxableCents: number;
  gstCents: number;
  totalCents: number;
  pointsEarned: number;
  /**
   * Breads the bakery adds to the box, free, chosen by them. Zero unless
   * a FREE_BREAD coupon applied — and it only applies once the minimum
   * is met, so the checkout can promise it truthfully.
   */
  freeBreads: number;
  errors: string[];
};

/** How many breads a FREE_BREAD coupon is worth. */
export const COUPON_FREE_BREADS = 2;

const DEFAULT_DELIVERY_FEE = 700;
const DEFAULT_GST = 0.05;

/**
 * Whether a coupon limited to something covers this line.
 *
 * Studio describes the field as "ALL or CATEGORY:slug or PRODUCT:slug". A
 * bare value with no prefix is read as a category, which is what someone
 * typing "cakes" into that box means.
 */
export function couponCovers(
  appliesTo: string | null | undefined,
  item: { productId: string; slug?: string; categorySlugs?: string[] }
): boolean {
  const scope = (appliesTo ?? "").trim();
  if (!scope || scope.toUpperCase() === "ALL") return true;

  const [rawPrefix, ...rest] = scope.split(":");
  const value = (rest.length ? rest.join(":") : rawPrefix).trim().toLowerCase();
  const prefix = rest.length ? rawPrefix.trim().toUpperCase() : "CATEGORY";
  if (!value) return false;

  if (prefix === "PRODUCT") {
    return (item.slug ?? "").toLowerCase() === value || item.productId.toLowerCase() === value;
  }
  if (prefix === "CATEGORY") {
    return (item.categorySlugs ?? []).some((s) => s.toLowerCase() === value);
  }
  return false;
}

export function computePricing(input: PricingInput): PricingBreakdown {
  const errors: string[] = [];
  const baseDelivery = input.baseDeliveryFeeCents ?? DEFAULT_DELIVERY_FEE;
  const gstRate = input.gstRate ?? DEFAULT_GST;
  const tierData = TIERS[input.tier];
  const isGuest = input.isGuest ?? false;
  const tipCents = Math.max(0, Math.round(input.tipCents ?? 0));
  const prioritySlotFeeCents = Math.max(0, input.prioritySlotFeeCents ?? 0);

  // 1. Subtotal
  const subtotalCents = input.items.reduce(
    (sum, it) => sum + it.price * it.quantity,
    0
  );

  // 2. Coupon
  let couponDiscountCents = 0;
  let couponIsFreeShipping = false;

  // What the coupon is allowed to discount. The minimum-order check still
  // looks at the real subtotal, because "spend $30" means the order, not the
  // part the coupon can touch.
  //
  // An unrecognised scope matches nothing rather than everything. Failing
  // open here would mean a typo in Studio turns a cake coupon into one for
  // the whole cart, and the free-cake referral reward is 100% off.
  const eligibleSubtotalCents = input.items
    .filter((item) => couponCovers(input.coupon?.appliesTo, item))
    .reduce((sum, i) => sum + i.price * i.quantity, 0);

  let freeBreads = 0;

  if (input.coupon) {
    if (input.coupon.discountType === "FREE_SHIPPING") {
      couponIsFreeShipping = true;
    } else if (
      input.coupon.minOrderCents &&
      subtotalCents < input.coupon.minOrderCents
    ) {
      errors.push(
        `Coupon requires min order of $${(input.coupon.minOrderCents / 100).toFixed(2)}`
      );
    } else if (input.coupon.discountType === "FREE_BREAD") {
      // Nothing comes off the bill, ever. The two breads go IN THE BOX
      // and the bakery chooses them, so the customer picks nothing and
      // there is no amount to get wrong. Only reached once the minimum
      // is met, so the checkout can promise it truthfully.
      freeBreads = COUPON_FREE_BREADS;
    } else if (input.coupon.discountType === "PERCENT") {
      couponDiscountCents = Math.floor(
        (eligibleSubtotalCents * Math.min(100, input.coupon.discountValue)) / 100
      );
    } else {
      couponDiscountCents = Math.min(input.coupon.discountValue, eligibleSubtotalCents);
    }
  }

  // 3. Points
  let pointsDiscountCents = 0;
  if (input.pointsToRedeem && input.pointsToRedeem > 0) {
    pointsDiscountCents = Math.min(
      pointsToCents(input.pointsToRedeem),
      subtotalCents - couponDiscountCents
    );
    if (pointsDiscountCents < 0) pointsDiscountCents = 0;
  }

  const subtotalAfterDiscounts =
    subtotalCents - couponDiscountCents - pointsDiscountCents;

  // 4. Delivery fee
  let deliveryFeeCents = 0;
  let freeDeliveryReason: PricingBreakdown["freeDeliveryReason"] = null;

  if (input.fulfillmentType === "PICKUP") {
    freeDeliveryReason = "PICKUP";
  } else if (couponIsFreeShipping) {
    freeDeliveryReason = "COUPON_FREE_SHIPPING";
  } else if (isGuest) {
    // Guests ALWAYS pay delivery
    deliveryFeeCents = baseDelivery;
  } else {
    if (
      tierData.freeDeliveryAutomatic &&
      tierData.freeDeliveryMinOrderCents &&
      subtotalAfterDiscounts >= tierData.freeDeliveryMinOrderCents
    ) {
      freeDeliveryReason = "MEMBER_FREE_DELIVERY";
    } else if (!input.hasUsedFirstFreeDelivery) {
      // Automatic: no area check, no code to type. SE keeps its own reason so
      // orders already stored with it still read the same.
      freeDeliveryReason = input.isSouthEastCalgary ? "FIRST_SE_DELIVERY" : "FIRST_DELIVERY";
    } else {
      deliveryFeeCents = baseDelivery;
    }
  }

  // 5. Tax (GST on subtotal-after-discounts + delivery + priority slot fee, NOT on tips)
  const taxableCents = subtotalAfterDiscounts + deliveryFeeCents + prioritySlotFeeCents;
  const gstCents = Math.round(taxableCents * gstRate);

  // 6. Total (tip NOT taxed)
  const totalCents = taxableCents + gstCents + tipCents;

  // 7. Points earned (guests don't earn)
  const dollars = Math.floor(subtotalCents / 100);
  const pointsEarned = isGuest
    ? 0
    : Math.floor(dollars * tierData.pointsMultiplier);

  // Minimum order for delivery
  const MIN_DELIVERY_CENTS = 2500; // $25.00
  if (input.fulfillmentType === "DELIVERY" && subtotalCents < MIN_DELIVERY_CENTS) {
    errors.push(`Minimum order for delivery is $${(MIN_DELIVERY_CENTS / 100).toFixed(2)}`);
  }

  if (subtotalCents <= 0) errors.push("Cart is empty");
  if (totalCents < 0) errors.push("Total cannot be negative");

  return {
    subtotalCents,
    couponDiscountCents,
    pointsDiscountCents,
    deliveryFeeCents,
    freeDeliveryReason,
    prioritySlotFeeCents,
    tipCents,
    taxableCents,
    gstCents,
    totalCents,
    pointsEarned,
    freeBreads,
    errors,
  };
}

export function formatCents(cents: number, locale: string = "en"): string {
  return new Intl.NumberFormat(locale === "es" ? "es-MX" : "en-CA", {
    style: "currency",
    currency: "CAD",
  }).format(cents / 100);
}
