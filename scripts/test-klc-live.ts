/**
 * El motor del Club contra una base de datos DE VERDAD.
 *
 *   DATABASE_URL=... npx tsx scripts/test-klc-live.ts
 *
 * Los otros tests comprueban aritmética. Éste comprueba lo que de
 * verdad falla en producción y ningún dato falso puede enseñar: que
 * los créditos se escriben, que el índice único impide pagar dos veces
 * la misma cosa, y que un cliente que compra cuatro veces de verdad
 * aparece como Artesano.
 *
 * Esa última es la pregunta de Santiago — "¿el sistema KLC ya es
 * funcional?" — y la única forma honesta de contestarla es ésta.
 *
 * Crea sus propios datos en una base vacía y los borra al terminar.
 */
import { PrismaClient } from "@prisma/client";
import { recordOrderCredits, recomputeStanding, backfillUser } from "../lib/loyalty/engine";
import { TIER_THRESHOLDS } from "../lib/loyalty/klc";

const prisma = new PrismaClient();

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

const CONCHA = { categorySlugs: ["conchas"] };
const CAKE = { categorySlugs: ["cakes"] };
const BOLILLO = { categorySlugs: ["traditional-mexican-bread"] };

let n = 0;
async function makeUser(opts: { referredById?: string; yearsOld?: number } = {}) {
  n++;
  const created = new Date(Date.now() - (opts.yearsOld ?? 0) * 365 * 86_400_000);
  return prisma.user.create({
    data: {
      email: `klc-test-${n}-${Date.now()}@example.com`,
      name: `Cliente ${n}`,
      createdAt: created,
      ...(opts.referredById ? { referredById: opts.referredById } : {}),
    },
  });
}

let orderN = 0;
async function makeOrder(userId: string, subtotalCents: number, lines: any[] = []) {
  orderN++;
  return prisma.order.create({
    data: {
      orderNumber: `KLC-TEST-${orderN}-${Date.now()}`,
      userId,
      items: lines.map((l) => ({ name: "x", quantity: 1, price: subtotalCents, ...l })),
      subtotal: subtotalCents,
      total: subtotalCents,
      status: "COMPLETED",
      createdAt: new Date(Date.now() - orderN * 86_400_000),
    },
  });
}

async function creditsOf(userId: string) {
  const rows = await prisma.klcEvent.findMany({ where: { userId } });
  return rows.reduce((s, r) => s + r.credits, 0);
}

(async () => {
  console.log("\nKaryana Loyalty Club contra Postgres real\n");

  // ── Una compra deja su crédito ──────────────────────────────
  console.log("  una compra");
  const ana = await makeUser();
  const o1 = await makeOrder(ana.id, 1000, [CONCHA]);
  await recordOrderCredits({ userId: ana.id, orderId: o1.id, lines: [CONCHA] });

  const afterOne = await prisma.klcEvent.findMany({ where: { userId: ana.id } });
  check("se registró la compra", afterOne.filter((e) => e.kind === "PURCHASE").length, 1);
  check("y la familia descubierta", afterOne.filter((e) => e.kind === "EXPLORATION").length, 1);
  check("$10 no llega a un tramo de gasto", afterOne.filter((e) => e.kind === "SPEND").length, 0);
  check("tiene nivel guardado", (await prisma.klcStanding.findUnique({ where: { userId: ana.id } }))?.tier, "BASICO");

  // ── Repetir no paga dos veces ───────────────────────────────
  console.log("\n  repetir el mismo pedido");
  const before = await creditsOf(ana.id);
  await recordOrderCredits({ userId: ana.id, orderId: o1.id, lines: [CONCHA] });
  await recordOrderCredits({ userId: ana.id, orderId: o1.id, lines: [CONCHA] });
  // Esto es lo que protege de un webhook reintentado o un doble guardado.
  check("tres veces el mismo pedido no suma de más", await creditsOf(ana.id), before);

  // ── Descubrir paga una sola vez por familia ─────────────────
  console.log("\n  descubrir");
  const o2 = await makeOrder(ana.id, 1000, [CONCHA]);
  await recordOrderCredits({ userId: ana.id, orderId: o2.id, lines: [CONCHA] });
  check(
    "la segunda concha de su vida no vuelve a pagar exploración",
    (await prisma.klcEvent.count({ where: { userId: ana.id, kind: "EXPLORATION" } })),
    1
  );
  const o3 = await makeOrder(ana.id, 1000, [CAKE, BOLILLO]);
  await recordOrderCredits({ userId: ana.id, orderId: o3.id, lines: [CAKE, BOLILLO] });
  check(
    "dos familias nuevas en un pedido pagan dos",
    (await prisma.klcEvent.count({ where: { userId: ana.id, kind: "EXPLORATION" } })),
    3
  );

  // ── Cuatro compras llegan a Artesano ────────────────────────
  // La pregunta de Santiago, contestada con datos reales.
  console.log("\n  la pregunta: ¿sube de nivel de verdad?");
  const beto = await makeUser();
  for (let i = 0; i < TIER_THRESHOLDS.ARTESANO; i++) {
    const o = await makeOrder(beto.id, 1000, [CONCHA]);
    await recordOrderCredits({ userId: beto.id, orderId: o.id, lines: [CONCHA] });
  }
  const betoStanding = await prisma.klcStanding.findUnique({ where: { userId: beto.id } });
  check(`${TIER_THRESHOLDS.ARTESANO} compras lo hacen Artesano`, betoStanding?.tier, "ARTESANO");
  check("y sus créditos quedaron guardados", (betoStanding?.credits ?? 0) >= TIER_THRESHOLDS.ARTESANO, true);

  // ── El gasto también suma ───────────────────────────────────
  console.log("\n  gastar");
  const caro = await makeUser();
  const big = await makeOrder(caro.id, 15000); // $150 = 3 tramos de $50
  await recordOrderCredits({ userId: caro.id, orderId: big.id, lines: [CAKE] });
  check("$150 dan 3 créditos de gasto", await prisma.klcEvent.count({ where: { userId: caro.id, kind: "SPEND" } }), 3);
  const again = await makeOrder(caro.id, 5000); // +$50 = 1 tramo más
  await recordOrderCredits({ userId: caro.id, orderId: again.id, lines: [CAKE] });
  check("otros $50 dan uno más, no cuatro de nuevo", await prisma.klcEvent.count({ where: { userId: caro.id, kind: "SPEND" } }), 4);

  // ── Invitar paga al padrino, y una sola vez ─────────────────
  console.log("\n  invitar");
  const padrino = await makeUser();
  const invitado = await makeUser({ referredById: padrino.id });
  const io1 = await makeOrder(invitado.id, 3000);
  await recordOrderCredits({ userId: invitado.id, orderId: io1.id, lines: [CONCHA] });
  check("el padrino cobró", await prisma.klcEvent.count({ where: { userId: padrino.id, kind: "REFERRAL" } }), 1);
  check("...sus 2 KLC", (await prisma.klcEvent.findFirst({ where: { userId: padrino.id, kind: "REFERRAL" } }))?.credits, 2);
  const io2 = await makeOrder(invitado.id, 3000);
  await recordOrderCredits({ userId: invitado.id, orderId: io2.id, lines: [CONCHA] });
  // Invitar a alguien se paga una vez, por más que esa persona compre.
  check("el segundo pedido del invitado no vuelve a pagarle", await prisma.klcEvent.count({ where: { userId: padrino.id, kind: "REFERRAL" } }), 1);

  // ── Un invitado sin cuenta no truena nada ───────────────────
  console.log("\n  un invitado sin cuenta");
  const guestOrder = await makeOrder(ana.id, 1000, [CONCHA]);
  await recordOrderCredits({ userId: null, orderId: guestOrder.id, lines: [CONCHA] });
  check("no se cae, simplemente no hay nivel que subir", true, true);

  // ── Recuperar la historia ───────────────────────────────────
  console.log("\n  recuperar la historia de quien ya compraba");
  const vieja = await makeUser({ yearsOld: 3 });
  for (let i = 0; i < 6; i++) await makeOrder(vieja.id, 4000, [CONCHA]);
  const result = await backfillUser(vieja.id);
  check("quedó con nivel", result !== null, true);
  // 6 compras + 1 exploración + tramos de $50 de $240 + 4 de antigüedad.
  check("seis compras y tres años la ponen en Selecto", result?.tier, "SELECTO");
  const firstPass = await creditsOf(vieja.id);
  await backfillUser(vieja.id);
  // Lo que hace seguro apretar el botón dos veces.
  check("correrlo de nuevo no regala nada", await creditsOf(vieja.id), firstPass);

  // ── El nivel no se cae solo al recalcular ───────────────────
  console.log("\n  recalcular no degrada a nadie");
  const tierBefore = (await prisma.klcStanding.findUnique({ where: { userId: beto.id } }))?.tier;
  await recomputeStanding(beto.id);
  await recomputeStanding(beto.id);
  check("recalcular dos veces deja el mismo nivel", (await prisma.klcStanding.findUnique({ where: { userId: beto.id } }))?.tier, tierBefore);

  console.log(`\n  ${passed} passed, ${failed} failed\n`);

  // Limpieza: esto crea datos de verdad.
  await prisma.klcEvent.deleteMany({ where: { user: { email: { startsWith: "klc-test-" } } } });
  await prisma.klcStanding.deleteMany({ where: { user: { email: { startsWith: "klc-test-" } } } });
  await prisma.order.deleteMany({ where: { orderNumber: { startsWith: "KLC-TEST-" } } });
  await prisma.user.deleteMany({ where: { email: { startsWith: "klc-test-" } } });
  await prisma.$disconnect();

  if (failed) process.exit(1);
})();
