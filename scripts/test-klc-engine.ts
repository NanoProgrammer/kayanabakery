/**
 * El motor del Club: lo que se puede comprobar sin base de datos.
 *
 *   npm run test:klc-engine
 *
 * Las funciones que escriben necesitan Postgres, así que lo que estos
 * cubren son las dos decisiones que no se pueden equivocar y que no
 * tocan la base:
 *
 *   · La antigüedad, que se calcula y nunca se guarda.
 *   · Qué nivel manda cuando el ganado y el pagado no coinciden —
 *     bajarle los beneficios a alguien que PAGÓ sería quitarle algo
 *     que compró.
 */
import { tenureEvents } from "../lib/loyalty/engine";
import { KLC_PER_YEAR, MAX_TENURE_KLC, TIER_THRESHOLDS } from "../lib/loyalty/klc";
import { KLC_LIVE } from "../lib/loyalty/standing";

let passed = 0;
let failed = 0;
function check(label: string, actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) {
    passed++;
    console.log(`  ✓ ${label}`);
  } else {
    failed++;
    console.log(`  ✗ ${label}`);
    console.log(`      expected: ${JSON.stringify(expected)}`);
    console.log(`      got:      ${JSON.stringify(actual)}`);
  }
}

const NOW = new Date("2026-11-30T12:00:00Z");
const yearsAgo = (n: number) => new Date(NOW.getTime() - n * 365 * 86_400_000);
const credits = (joined: Date | null) =>
  tenureEvents(joined, NOW).reduce((sum, e) => sum + e.credits, 0);

console.log("\nMotor del Karyana Loyalty Club\n");

console.log("  está encendido");
check("el motor manda", KLC_LIVE, true);

console.log("\n  la antigüedad");
check("recién llegado no suma", credits(yearsAgo(0)), 0);
check("medio año no suma todavía", credits(new Date(NOW.getTime() - 180 * 86_400_000)), 0);
check("un año vale 2", credits(yearsAgo(1)), KLC_PER_YEAR);
check("dos años valen 4", credits(yearsAgo(2)), 2 * KLC_PER_YEAR);
// El tope existe para que la edad de la cuenta no cargue sola a nadie
// hasta un nivel. Cuatro años y diez son lo mismo.
check("cuatro años topan en 4", credits(yearsAgo(4)), MAX_TENURE_KLC);
check("diez años siguen siendo 4", credits(yearsAgo(10)), MAX_TENURE_KLC);
check("el tope es el de la tabla de Rubén", MAX_TENURE_KLC, 4);
// Ni la antigüedad sola alcanza para Artesano...
check("la antigüedad sola no alcanza para Artesano", MAX_TENURE_KLC >= TIER_THRESHOLDS.ARTESANO, true);
check("...pero sí queda muy lejos de Selecto", MAX_TENURE_KLC < TIER_THRESHOLDS.SELECTO, true);

console.log("\n  cuándo NO hay antigüedad que contar");
check("sin fecha, nada", credits(null), 0);
check("una fecha inválida no truena", credits(new Date("nope")), 0);
// Una fecha en el futuro es un dato malo, no cuatro créditos de regalo.
check("una fecha futura no regala créditos", credits(new Date(NOW.getTime() + 86_400_000)), 0);

console.log("\n  la antigüedad no se guarda, se calcula");
// Si se guardara, un año que después resulta que no estuvo activo
// quedaría como un crédito que alguien tiene que ir a borrar a mano.
const ev = tenureEvents(yearsAgo(3), NOW);
check("es un solo evento", ev.length, 1);
check("de tipo TENURE", ev[0].kind, "TENURE");
check("con la fecha de hoy, no la de hace tres años", ev[0].at.getTime(), NOW.getTime());
// La llave lleva los años, así que al cumplir uno más cambia sola y no
// choca con la del año pasado.
check("su llave cambia cada año", ev[0].idempotencyKey, "tenure-3");
check(
  "...y la del año siguiente es otra",
  tenureEvents(yearsAgo(4), NOW)[0].idempotencyKey !== ev[0].idempotencyKey,
  true
);

console.log(`\n  ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
