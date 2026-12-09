/**
 * The first delivery is free for any signed-in customer, anywhere — not only
 * in SE Calgary. The bakery's report: a first-time customer ordering a $60 cake
 * was charged $7 delivery.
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

const cake = [{ productId: "cake", price: 6000, quantity: 1 }]; // $60
const base = {
  items: cake,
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
check("the $60 cake is $63.00 with GST, not $70.35", firstOrder.totalCents, 6300);
check("no errors", firstOrder.errors, []);

const se = computePricing({ ...base, isSouthEastCalgary: true });
check("SE Calgary is still free and keeps its own reason", [se.deliveryFeeCents, se.freeDeliveryReason], [0, "FIRST_SE_DELIVERY"]);

console.log("\nOnly the first one\n");

const second = computePricing({ ...base, hasUsedFirstFreeDelivery: true });
check("a second delivery pays the $7", second.deliveryFeeCents, 700);
check("…with no free reason", second.freeDeliveryReason, null);
check("…and GST on the delivery ($60 + $7) × 1.05", second.totalCents, 7035);
check("SE Calgary pays on the second one too", computePricing({ ...base, isSouthEastCalgary: true, hasUsedFirstFreeDelivery: true }).deliveryFeeCents, 700);

console.log("\nWho does not get it\n");

const guest = computePricing({ ...base, isGuest: true });
check("a guest always pays (there is no account to know it is their first)", guest.deliveryFeeCents, 700);
const pickup = computePricing({ ...base, fulfillmentType: "PICKUP" });
check("pickup is not a delivery", [pickup.deliveryFeeCents, pickup.freeDeliveryReason], [0, "PICKUP"]);

console.log("\nMembers are untouched\n");

const selecto = computePricing({ ...base, tier: "SELECTO" as any });
check("a Selecto member over the minimum keeps member free delivery", selecto.freeDeliveryReason, "MEMBER_FREE_DELIVERY");
check("FREE_SHIPPING coupons still win", computePricing({ ...base, hasUsedFirstFreeDelivery: true, coupon: { code: "X", discountType: "FREE_SHIPPING", discountValue: 0 } }).freeDeliveryReason, "COUPON_FREE_SHIPPING");

console.log("\nThe helper agrees\n");

check("never delivered before, anywhere", qualifiesForFreeFirstDelivery({ isSE: false, hasPreviousDelivery: false }), true);
check("has delivered before", qualifiesForFreeFirstDelivery({ isSE: true, hasPreviousDelivery: true }), false);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
