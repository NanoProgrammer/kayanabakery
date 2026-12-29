/**
 * Artesano, Selecto y Legendario abren todos los productos, se haya ganado
 * el nivel comprando o se haya tenido como membresía antes.
 *
 *   npm run test:club-access
 *
 * No toca la base: la consulta de KlcStanding se sustituye por una fila.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../lib/prisma";
import { clubTierOf } from "../lib/loyalty/engine";
import { tierMeets } from "../lib/membership/tiers";

let failed = 0;
let passed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.log(`  ✗ ${label} — expected ${expected}, got ${actual}`);
  }
}

let earned: string | null = null;
Object.defineProperty(prisma, "klcStanding", {
  configurable: true,
  value: {
    findUnique: async () =>
      earned ? { tier: earned, credits: 0, heldSince: new Date() } : null,
  },
});

async function opens(earnedTier: string | null, membership: { tier: string; status?: string } | null) {
  earned = earnedTier;
  return tierMeets(await clubTierOf("u1", membership), "ARTESANO");
}

async function main() {
  console.log("\nAcceso a productos exclusivos\n");
  for (const t of ["ARTESANO", "SELECTO", "LEGENDARIO"]) {
    check(`${t} ganado comprando, sin membresía`, await opens(t, null), true);
    check(`${t} ganado, con fila BASICO`, await opens(t, { tier: "BASICO" }), true);
    check(`${t} que ya lo tenía, aunque venció`, await opens(null, { tier: t, status: "EXPIRED" }), true);
  }
  check("Básico sigue sin acceso", await opens("BASICO", { tier: "BASICO" }), false);
  check("sin cuenta de KLC ni membresía, tampoco", await opens(null, null), false);
  earned = "ARTESANO";
  check("ganar menos no baja lo que ya tenía", await clubTierOf("u1", { tier: "SELECTO" }), "SELECTO");
  earned = "LEGENDARIO";
  check("ganar más sí sube", await clubTierOf("u1", { tier: "ARTESANO" }), "LEGENDARIO");

  for (const f of ["lib/auth/auth.ts", "app/checkout/page.tsx", "app/account/overview/page.tsx"]) {
    const src = readFileSync(join(__dirname, "..", f), "utf8");
    check(`${f} usa el nivel del Club`, src.includes("clubTierOf(") && !src.includes("effectiveTier("), true);
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
}
main();
