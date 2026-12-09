/**
 * Direct sign-ups send `turnstileToken: null`. A plain z.string() turned that
 * into the raw message "Expected string, received null" and blocked them.
 * This sends the exact payload RegisterForm builds.
 *
 *   npm run test:register
 */
import { registerSchema } from "../lib/auth/register-schema";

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

// Made-up customer: this repository is public, so never paste a real person here.
const form = { name: "Test Customer", email: "test.customer@example.com", password: "a-long-password-123", refCode: "", turnstileToken: null };

console.log("\nRegistration payloads\n");

const direct = registerSchema.safeParse(form);
check("the real form payload (token null, no referral) is accepted", direct.success, true);
check("an empty referral becomes undefined", direct.success && direct.data.refCode, undefined);
check("a missing token is accepted too", registerSchema.safeParse({ ...form, turnstileToken: undefined }).success, true);
check("a token string is accepted", registerSchema.safeParse({ ...form, turnstileToken: "abc" }).success, true);
check("a referral code still validates", registerSchema.safeParse({ ...form, refCode: "ab12cd" }).success, true);

console.log("\nStill rejects what it should\n");

const noPass = registerSchema.safeParse({ ...form, password: null });
check("a null password is refused", noPass.success, false);
check("a short password says so", (registerSchema.safeParse({ ...form, password: "short" }) as any).error?.issues[0]?.message, "Use at least 8 characters");
check("a bad email is refused", registerSchema.safeParse({ ...form, email: "nope" }).success, false);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
