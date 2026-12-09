/**
 * Christmas decorations: automatic Dec 1 – Jan 6 on Calgary time, with manual
 * overrides in Studio.
 *
 *   npm run test:seasonal
 */
import { isChristmasSeason } from "../lib/seasonal";

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) { passed++; console.log(`  ✓ ${label}`); }
  else { failed++; console.log(`  ✗ ${label}\n      expected: ${JSON.stringify(expected)}\n      got:      ${JSON.stringify(actual)}`); }
}

const at = (iso: string) => new Date(iso);

console.log("\nAutomatic window (Calgary time)\n");
check("Nov 30, 6 PM: not yet", isChristmasSeason("auto", at("2026-12-01T01:00:00Z")), false); // 6 PM MST Nov 30
check("Dec 1, 8 AM: on", isChristmasSeason("auto", at("2026-12-01T15:00:00Z")), true);
check("Dec 25: on", isChristmasSeason(undefined, at("2026-12-25T18:00:00Z")), true);
check("Jan 6, 6 PM: still on", isChristmasSeason("auto", at("2027-01-07T01:00:00Z")), true); // 6 PM MST Jan 6
check("Jan 7, 8 AM: off", isChristmasSeason("auto", at("2027-01-07T15:00:00Z")), false);
check("July: off", isChristmasSeason("auto", at("2026-07-15T18:00:00Z")), false);

console.log("\nManual overrides\n");
check("always on, in July", isChristmasSeason("christmas", at("2026-07-15T18:00:00Z")), true);
check("off, on Christmas Day", isChristmasSeason("off", at("2026-12-25T18:00:00Z")), false);

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
