/**
 * The first delivery is free for any signed-in customer, anywhere — not only
 * in SE Calgary. The bakery's report: a first-time customer ordering a $60 cake
 * was charged $7 delivery.
 *
 * After the first one, a Básico order of $40 or more (after coupons and points)
 * is delivered free too. Under that it pays the $7.
 *
 *   npm run test:first-delivery
 */
import { computePricing } from "../lib/checkout/pricing";
import { qualifiesForFreeFirstDelivery } from "../lib/membership/delivery-slots";

let passed = 0;
let failed = 0;

function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.log(`  ✗ ${label}`);
    console.log(`      expected: ${JSON.stringify(expected)}`);
    console.log(`      got:      ${JSON.stringify(actual)}`);
  }
}

const cart = (cents: number) => [{ productId: "bread", price: cents, quantity: 1 }];
const cake = [{ productId: "cake", price: 6000, quantity: 1 }]; // $60
// $30: over the $25 delivery minimum, under Básico's $40 for free delivery, so
// only the first-delivery rule can make it free.
const base = {
  items: cart(3000),
  fulfillmentType: "DELIVERY" as const,
  tier: "BASICO" as const,
  isSouthEastCalgary: false,
  hasUsedFirstFreeDelivery: false,
  isGuest: false,
};

console.log("\nFirst delivery\n");

const firstOrder = computePricing(base);
check("a first delivery outside SE Calgary costs nothing", firstOrder.deliveryFeeCents, 0);
check("…and says why", firstOrder.freeDeliveryReason, "FIRST_DELIVERY");
check("$30 of bread is $31.50 with GST, not $38.85", firstOrder.totalCents, 3150);
check("no errors", firstOrder.errors, []);
check("a $60 cake is $63.00 with GST, not $70.35", computePricing({ ...base, items: cake }).totalCents, 6300);

const se = computePricing({ ...base, isSouthEastCalgary: true });
check("SE Calgary is still free and keeps its own reason", [se.deliveryFeeCents, se.freeDeliveryReason], [0, "FIRST_SE_DELIVERY"]);

console.log("\nOnly the first one\n");

const second = computePricing({ ...base, hasUsedFirstFreeDelivery: true });
check("a second delivery under $40 pays the $7", second.deliveryFeeCents, 700);
check("…with no free reason", second.freeDeliveryReason, null);
check("…and GST on the delivery ($30 + $7) × 1.05", second.totalCents, 3885);
check("SE Calgary pays on the second one too", computePricing({ ...base, isSouthEastCalgary: true, hasUsedFirstFreeDelivery: true }).deliveryFeeCents, 700);

console.log("\nBásico over $40\n");

const repeat = { ...base, hasUsedFirstFreeDelivery: true };
const seventy = computePricing({ ...repeat, items: cart(7000) });
check("a $70 order is delivered free", [seventy.deliveryFeeCents, seventy.freeDeliveryReason], [0, "MEMBER_FREE_DELIVERY"]);
check("…$73.50 with GST", seventy.totalCents, 7350);
check("exactly $40 is free", computePricing({ ...repeat, items: cart(4000) }).deliveryFeeCents, 0);
check("$39.99 pays the $7", computePricing({ ...repeat, items: cart(3999) }).deliveryFeeCents, 700);
check("points that take it under $40 bring the $7 back", computePricing({ ...repeat, items: cart(4500), pointsToRedeem: 600 }).deliveryFeeCents, 700);
check("a coupon that takes it under $40 does too", computePricing({ ...repeat, items: cart(4500), coupon: { code: "X", discountType: "PERCENT", discountValue: 20 } }).deliveryFeeCents, 700);
const priority = computePricing({ ...repeat, items: cart(7000), prioritySlotFeeCents: 899 });
check("the priority-slot fee is still charged", [priority.deliveryFeeCents, priority.prioritySlotFeeCents, priority.totalCents], [0, 899, 8294]);
check("a guest with $70 still pays", computePricing({ ...base, items: cart(7000), isGuest: true }).deliveryFeeCents, 700);
check("an Embajador is not included", computePricing({ ...repeat, items: cart(7000), tier: "EMBAJADOR" }).deliveryFeeCents, 700);
check("under $25 there is still no delivery", computePricing({ ...repeat, items: cart(2400) }).errors.length, 1);

console.log("\nWho does not get it\n");

const guest = computePricing({ ...base, isGuest: true });
check("a guest always pays (there is no account to know it is their first)", guest.deliveryFeeCents, 700);
const pickup = computePricing({ ...base, fulfillmentType: "PICKUP" });
check("pickup is not a delivery", [pickup.deliveryFeeCents, pickup.freeDeliveryReason], [0, "PICKUP"]);

console.log("\nMembers are untouched\n");

const selecto = computePricing({ ...base, tier: "SELECTO" as any });
check("a Selecto member over the minimum keeps member free delivery", selecto.freeDeliveryReason, "MEMBER_FREE_DELIVERY");
check(
  "Artesano stays at $32, Selecto and Legendario at $25",
  ([["ARTESANO", 3200], ["SELECTO", 2500], ["LEGENDARIO", 2500]] as const).map(([tier, min]) => [
    computePricing({ ...repeat, tier, items: cart(min) }).deliveryFeeCents,
    computePricing({ ...repeat, tier, items: cart(min - 1) }).deliveryFeeCents,
  ]),
  [[0, 700], [0, 700], [0, 700]]
);
check("FREE_SHIPPING coupons still win", computePricing({ ...base, hasUsedFirstFreeDelivery: true, coupon: { code: "X", discountType: "FREE_SHIPPING", discountValue: 0 } }).freeDeliveryReason, "COUPON_FREE_SHIPPING");

console.log("\nThe helper agrees\n");

check("never delivered before, anywhere", qualifiesForFreeFirstDelivery({ isSE: false, hasPreviousDelivery: false }), true);
check("has delivered before", qualifiesForFreeFirstDelivery({ isSE: true, hasPreviousDelivery: true }), false);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
