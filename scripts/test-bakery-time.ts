/**
 * La hora que ve el cliente — el bug que reportó Rubén.
 *
 *   npm run test:bakery-time
 *
 * Un cliente escogió un horario de 7 a 9 de la noche y su correo de
 * confirmación decía la 1 de la mañana. `toLocaleString` sin zona usa
 * la del servidor, y Vercel corre en UTC: las 7 p.m. de Calgary son la
 * 1 a.m. del día siguiente en UTC.
 *
 * Estos corren con TZ=UTC a propósito, que es el entorno donde el bug
 * aparece. Sin eso pasarían en una laptop de Calgary y volverían a
 * fallar en producción.
 */
process.env.TZ = "UTC";

import {
  formatBakeryDateTime,
  formatBakeryDate,
  bakeryWallClockToUtc,
} from "../lib/time/edmonton";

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

console.log("\nLa hora que ve el cliente\n");
console.log("  el servidor corre en", process.env.TZ);

// Las 7 p.m. del 23 de diciembre en Calgary.
//
// Construido con el propio helper y no restando horas a mano: al
// escribir esto supuse que Alberta estaba en UTC-7 en diciembre y me
// equivoqué. Ésa es justo la suposición que causa este tipo de bug,
// así que el fixture dice "las 7 p.m. de allá" y deja que la zona
// resuelva el resto.
const sevenPmDec = bakeryWallClockToUtc("2026-12-23", 19);

console.log("\n  el caso de Rubén");
const label = formatBakeryDateTime(sevenPmDec, "es");
check("dice 7 de la tarde, no la madrugada", /7:00|19:00/.test(label), true);
check("no dice 1 ni 2 de la mañana", /\b1:00|\b2:00/.test(label), false);
check("y es el día 23, no el 24", label.includes("23"), true);

// Las mismas 7 p.m. en verano. En UTC caen en la madrugada del día
// siguiente, que es la hora que vio el cliente de Rubén.
const sevenPmJul = bakeryWallClockToUtc("2026-07-15", 19);
console.log("\n  y en verano, que es cuando pasó");
const julLabel = formatBakeryDateTime(sevenPmJul, "es");
check("sigue diciendo las 7", /7:00|19:00/.test(julLabel), true);
check("no la 1 a.m.", julLabel.includes("1:00"), false);
check("y es el día 15", julLabel.includes("15"), true);
// Lo que de verdad importa: las 7 p.m. de allá se leen como las 7
// p.m. en cualquier época del año. Un desfase fijo escrito a mano se
// equivocaría medio año — o todo el año, como me pasó a mí arriba.
check(
  "invierno y verano dan la misma hora local",
  formatBakeryDateTime(sevenPmDec, "es").match(/\d+:\d+/)?.[0],
  formatBakeryDateTime(sevenPmJul, "es").match(/\d+:\d+/)?.[0]
);

console.log("\n  la fecha sola");
// Una recolección de la tarde saltaba al día siguiente por lo mismo.
check("una recolección de la tarde no salta de día", formatBakeryDate(sevenPmDec, "es").includes("23"), true);
check("...ni en inglés", formatBakeryDate(sevenPmDec, "en").includes("23"), true);

console.log("\n  los dos idiomas");
check("español da español", /dic|mié/i.test(formatBakeryDateTime(sevenPmDec, "es")), true);
check("inglés da inglés", /Dec|Wed/i.test(formatBakeryDateTime(sevenPmDec, "en")), true);

console.log("\n  medianoche, que es donde más duele");
// Medianoche de Calgary es la mañana del MISMO día en UTC... del día
// siguiente. Si algo se va a equivocar de día, es aquí.
const midnight = bakeryWallClockToUtc("2026-12-24", 0);
check("medianoche del 24 es el 24", formatBakeryDate(midnight, "es").includes("24"), true);
const elevenPm = bakeryWallClockToUtc("2026-12-23", 23);
check("las 11 de la noche siguen siendo el 23", formatBakeryDate(elevenPm, "es").includes("23"), true);

console.log(`\n  ${passed} passed, ${failed} failed\n`);
if (failed) process.exit(1);
