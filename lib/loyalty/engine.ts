/**
 * El motor del Karyana Loyalty Club: dónde se ganan los KLC de verdad.
 *
 * Hasta ahora lib/loyalty/klc.ts sabía CALCULAR un nivel y nadie le
 * daba nunca un crédito que calcular. La página prometía "tu nivel sube
 * solo: cada compra, cada persona que invitas" y nada registraba una
 * compra, así que alguien podía comprar cuatro veces y seguir en Básico
 * para siempre. Esto es la mitad que faltaba.
 *
 * TRES REGLAS QUE GOBIERNAN TODO ESTE ARCHIVO:
 *
 *   1. Nada de esto puede tumbar un pedido. El cliente ya pagó; perder
 *      su orden por un crédito de lealtad sería el peor intercambio
 *      posible. Todo falla en silencio y se queja en el log.
 *
 *   2. Todo es repetible. El índice único (userId, kind, ref) significa
 *      que un webhook reintentado, un pedido guardado dos veces o una
 *      pasada del recálculo escriben lo mismo y el segundo no hace
 *      nada. Se puede volver a correr sobre toda la historia sin pagar
 *      dos veces.
 *
 *   3. La antigüedad NO se guarda. Se calcula al leer, desde la fecha
 *      en que el cliente abrió su cuenta. Un crédito guardado por un
 *      año que después resulta que no estuvo activo es un crédito que
 *      hay que ir a borrar; uno calculado siempre dice la verdad de hoy.
 */
import { prisma } from "@/lib/prisma";
import {
  TIER_THRESHOLDS,
  KLC_PER_PURCHASE,
  DOLLARS_PER_SPEND_KLC,
  KLC_PER_YEAR,
  MAX_TENURE_KLC,
  KLC_PER_CONVERTED_REFERRAL,
  KLC_PER_NEW_FAMILY,
  familyForCategories,
  type KlcEvent as ComputedEvent,
  type PurchaseRecord,
  type EarnedTier,
} from "./klc";
import { standing, GRACE_DAYS, KLC_LIVE, type Standing } from "./standing";
import type { MembershipTier } from "@/lib/membership/tiers";

/** Los pedidos que cuentan. Uno cancelado nunca pasó. */
const COUNTED = ["CONFIRMED", "IN_PROGRESS", "READY", "OUT_FOR_DELIVERY", "COMPLETED"] as const;

export type OrderLineForKlc = {
  categorySlugs?: string[] | null;
};

/**
 * Los créditos que deja un pedido.
 *
 * Llamado desde el checkout, después de que la orden ya existe. El
 * pedido no espera a esto y no se cae con esto.
 */
export async function recordOrderCredits(input: {
  userId: string | null | undefined;
  orderId: string;
  lines: readonly OrderLineForKlc[];
}): Promise<void> {
  const userId = (input.userId ?? "").trim();
  // Un invitado sin cuenta no tiene nivel que subir. No es un error:
  // es alguien que todavía no está en el Club.
  if (!userId) return;

  try {
    const rows: { userId: string; kind: any; credits: number; ref: string; orderId: string }[] = [];

    // ── Comprar ──────────────────────────────────────────────
    rows.push({
      userId,
      kind: "PURCHASE",
      credits: KLC_PER_PURCHASE,
      ref: input.orderId,
      orderId: input.orderId,
    });

    // ── Descubrir ────────────────────────────────────────────
    // Una familia nueva, la primera vez. El `ref` es la familia, así
    // que la segunda concha de su vida no vuelve a pagar.
    const families = new Set<string>();
    for (const line of input.lines) {
      const family = familyForCategories(line.categorySlugs ?? []);
      if (family) families.add(family);
    }
    for (const family of families) {
      rows.push({
        userId,
        kind: "EXPLORATION",
        credits: KLC_PER_NEW_FAMILY,
        ref: family,
        orderId: input.orderId,
      });
    }

    // ── Gastar ───────────────────────────────────────────────
    // Un KLC por cada $50 acumulados en toda su historia. Se cuentan
    // los tramos cruzados y cada uno lleva su número como `ref`, así
    // que recalcular no regala tramos de nuevo.
    const spent = await prisma.order.aggregate({
      where: { userId, status: { in: [...COUNTED] } },
      _sum: { subtotal: true },
    });
    const dollars = (spent._sum.subtotal ?? 0) / 100;
    const brackets = Math.floor(dollars / DOLLARS_PER_SPEND_KLC);
    // Un tope de cordura: si una cuenta trae un gasto absurdo por un
    // dato malo, que no escriba diez mil filas.
    for (let n = 1; n <= Math.min(brackets, 500); n++) {
      rows.push({ userId, kind: "SPEND", credits: 1, ref: String(n), orderId: input.orderId });
    }

    await prisma.klcEvent.createMany({ data: rows, skipDuplicates: true });

    // ── Invitar ──────────────────────────────────────────────
    // El crédito es de quien invitó, y solo cuando el invitado COMPRA.
    // Registrarse no basta: eso es lo que distingue invitar a alguien
    // de traer un cliente.
    await creditReferrerIfFirstPurchase(userId, input.orderId);

    await recomputeStanding(userId);
  } catch (err) {
    console.error("[klc] no se pudieron registrar los créditos de", input.orderId, err);
  }
}

/**
 * Le paga al que invitó, la primera vez que su invitado compra.
 *
 * El `ref` es el id del invitado, así que por más pedidos que haga esa
 * persona, su padrino cobra una sola vez.
 */
async function creditReferrerIfFirstPurchase(userId: string, orderId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { referredById: true },
  });
  const referrerId = user?.referredById;
  if (!referrerId) return;

  await prisma.klcEvent.createMany({
    data: [
      {
        userId: referrerId,
        kind: "REFERRAL",
        credits: KLC_PER_CONVERTED_REFERRAL,
        ref: userId,
        orderId,
      },
    ],
    skipDuplicates: true,
  });

  // El nivel del padrino pudo haber cambiado con esto.
  await recomputeStanding(referrerId);
}

/** La antigüedad, calculada — nunca guardada. */
export function tenureEvents(joinedAt: Date | null | undefined, now: Date): ComputedEvent[] {
  if (!joinedAt || Number.isNaN(joinedAt.getTime())) return [];
  const years = Math.floor((now.getTime() - joinedAt.getTime()) / (365 * 86_400_000));
  const credits = Math.min(years * KLC_PER_YEAR, MAX_TENURE_KLC);
  if (credits <= 0) return [];
  return [
    { kind: "TENURE", credits, at: now, idempotencyKey: `tenure-${years}` },
  ];
}

/**
 * Dónde está parado un cliente hoy, y guardarlo.
 *
 * Guardar el resultado no es por velocidad: el decaimiento se mide
 * desde la última vez que los números SÍ alcanzaban, y sin esa fecha no
 * hay periodo de gracia, solo una caída de un día para otro.
 */
export async function recomputeStanding(userId: string): Promise<Standing | null> {
  try {
    const now = new Date();

    const [user, events, orders, current] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
      prisma.klcEvent.findMany({
        where: { userId },
        select: { kind: true, credits: true, createdAt: true, ref: true },
      }),
      prisma.order.findMany({
        where: { userId, status: { in: [...COUNTED] } },
        select: { createdAt: true },
      }),
      prisma.klcStanding.findUnique({ where: { userId } }),
    ]);

    const computed: ComputedEvent[] = [
      ...events.map((e) => ({
        kind: e.kind as ComputedEvent["kind"],
        credits: e.credits,
        at: e.createdAt,
        idempotencyKey: `${e.kind}:${e.ref}`,
      })),
      ...tenureEvents(user?.createdAt ?? null, now),
    ];

    // `valid: true` porque la consulta ya filtró por estado: un pedido
    // cancelado o sin confirmar no llegó hasta aquí. La validez se
    // decide en el WHERE, no fila por fila.
    const purchases: PurchaseRecord[] = orders.map((o) => ({
      day: o.createdAt.toISOString().slice(0, 10),
      valid: true,
    }));

    const result = standing({
      events: computed,
      purchases,
      currentTier: (current?.tier as EarnedTier) ?? "BASICO",
      heldSince: current?.heldSince ?? null,
      now,
    });

    // `heldSince` solo se mueve cuando los números vuelven a justificar
    // el nivel. Refrescarlo en cada recálculo reiniciaría la gracia sin
    // que el cliente hubiera comprado nada, y entonces nadie bajaría
    // jamás.
    const confirmed = result.tier === result.earned;

    await prisma.klcStanding.upsert({
      where: { userId },
      create: {
        userId,
        tier: result.tier,
        heldSince: now,
        credits: result.credits,
        personalPurchases: result.personalPurchases,
      },
      update: {
        tier: result.tier,
        credits: result.credits,
        personalPurchases: result.personalPurchases,
        ...(confirmed ? { heldSince: now } : {}),
      },
    });

    return result;
  } catch (err) {
    console.error("[klc] no se pudo recalcular el nivel de", userId, err);
    return null;
  }
}

/**
 * El nivel ganado de un cliente, para leerlo en una página.
 *
 * Devuelve null cuando no se puede saber —sin cuenta, sin tablas, base
 * caída— y quien llama se queda con lo que tenía. Nunca inventa un
 * nivel: inventar "Básico" le quitaría los beneficios a un Selecto por
 * un error de lectura.
 */
export async function earnedStandingFor(userId: string | null | undefined): Promise<{
  tier: EarnedTier;
  credits: number;
  inGrace: boolean;
  graceDaysLeft: number | null;
} | null> {
  const id = (userId ?? "").trim();
  if (!id) return null;
  try {
    const row = await prisma.klcStanding.findUnique({ where: { userId: id } });
    if (!row) return null;
    const daysHeld = (Date.now() - row.heldSince.getTime()) / 86_400_000;
    const left = Math.ceil(GRACE_DAYS - daysHeld);
    return {
      tier: row.tier as EarnedTier,
      credits: row.credits,
      inGrace: left > 0 && left < GRACE_DAYS,
      graceDaysLeft: left > 0 ? left : null,
    };
  } catch (err) {
    console.error("[klc] no se pudo leer el nivel de", id, err);
    return null;
  }
}


/**
 * Los créditos de todo lo que ya compró un cliente, de una pasada.
 *
 * Sin esto, el día que el Club se vuelve un juego TODOS empiezan en
 * Básico — incluida la señora que lleva tres años comprando cada
 * semana. Eso no es empezar un programa de lealtad, es borrarla.
 *
 * Los pedidos guardan las categorías de cada línea, así que la
 * historia se puede reconstruir sin adivinar nada. Y como cada evento
 * lleva su `ref`, esto se puede correr las veces que haga falta: la
 * segunda pasada no regala un solo crédito de más.
 */
export async function backfillUser(userId: string): Promise<{ credits: number; tier: string } | null> {
  try {
    const orders = await prisma.order.findMany({
      where: { userId, status: { in: [...COUNTED] } },
      select: { id: true, items: true, subtotal: true },
      orderBy: { createdAt: "asc" },
    });

    const rows: { userId: string; kind: any; credits: number; ref: string; orderId: string | null }[] = [];
    const families = new Set<string>();
    let spentCents = 0;

    for (const order of orders) {
      rows.push({
        userId,
        kind: "PURCHASE",
        credits: KLC_PER_PURCHASE,
        ref: order.id,
        orderId: order.id,
      });
      spentCents += order.subtotal ?? 0;

      const lines = Array.isArray(order.items) ? (order.items as any[]) : [];
      for (const line of lines) {
        const slugs = Array.isArray(line?.categorySlugs) ? line.categorySlugs : [];
        const family = familyForCategories(slugs);
        // La primera vez que esa familia aparece en su historia, y solo
        // esa: el `ref` es la familia, así que el resto no paga.
        if (family && !families.has(family)) {
          families.add(family);
          rows.push({
            userId,
            kind: "EXPLORATION",
            credits: KLC_PER_NEW_FAMILY,
            ref: family,
            orderId: order.id,
          });
        }
      }
    }

    const brackets = Math.floor(spentCents / 100 / DOLLARS_PER_SPEND_KLC);
    for (let n = 1; n <= Math.min(brackets, 500); n++) {
      rows.push({ userId, kind: "SPEND", credits: 1, ref: String(n), orderId: null });
    }

    // A quien invitó este cliente, si ya compró alguna vez.
    const invited = await prisma.user.findMany({
      where: { referredById: userId, orders: { some: { status: { in: [...COUNTED] } } } },
      select: { id: true },
    });
    for (const person of invited) {
      rows.push({
        userId,
        kind: "REFERRAL",
        credits: KLC_PER_CONVERTED_REFERRAL,
        ref: person.id,
        orderId: null,
      });
    }

    if (rows.length) {
      await prisma.klcEvent.createMany({ data: rows as any, skipDuplicates: true });
    }

    const result = await recomputeStanding(userId);
    return result ? { credits: result.credits, tier: result.tier } : null;
  } catch (err) {
    console.error("[klc] no se pudo recuperar la historia de", userId, err);
    return null;
  }
}

/**
 * Lo mismo para todos los que han comprado alguna vez.
 *
 * De a poco y en serie, no todos a la vez: esto se corre una sola vez
 * y vale más que termine que que sea rápido. Una cuenta que falle no
 * detiene a las demás — se cuenta y se sigue.
 */
export async function backfillAllCustomers(): Promise<{
  done: number;
  failed: number;
  byTier: Record<string, number>;
}> {
  const out = { done: 0, failed: 0, byTier: {} as Record<string, number> };
  try {
    const users = await prisma.user.findMany({
      where: { orders: { some: { status: { in: [...COUNTED] } } } },
      select: { id: true },
    });

    for (const user of users) {
      const result = await backfillUser(user.id);
      if (!result) {
        out.failed++;
        continue;
      }
      out.done++;
      out.byTier[result.tier] = (out.byTier[result.tier] ?? 0) + 1;
    }
  } catch (err) {
    console.error("[klc] no se pudo listar a los clientes:", err);
  }
  return out;
}

/**
 * El nivel que de verdad manda: el mejor entre el ganado y el pagado.
 *
 * El mejor, no el ganado a secas, y es deliberado. Hay gente que pagó
 * una membresía Selecto y todavía no ha juntado 10 KLC; bajarles los
 * beneficios el día que el Club se vuelve un juego sería quitarles algo
 * por lo que pagaron. Suben al ganado cuando lo alcanzan, nunca bajan
 * por debajo de lo que compraron.
 *
 * Con KLC_LIVE apagado devuelve el pagado y nada cambia.
 */
export async function effectiveClubTier(
  userId: string | null | undefined,
  paidTier: MembershipTier
): Promise<MembershipTier> {
  if (!KLC_LIVE) return paidTier;

  const earned = await earnedStandingFor(userId);
  if (!earned) return paidTier;

  // Ojo con de dónde viene `paidTier`: quien llama tiene que pasar el
  // nivel que la persona COMPRÓ, no el que `effectiveTier()` devuelve
  // después de mirar si la suscripción sigue viva. Eso último daba
  // Básico para una membresía vencida mientras la fila seguía diciendo
  // Selecto, y entonces media página decía una cosa y media otra —
  // "soy básico y selecto a la vez". Ya no cobramos la renovación, así
  // que vencida o no, lo que pagó se le respeta.

  // EMBAJADOR no se gana con KLC y está por encima de todo: no se toca.
  if (paidTier === "EMBAJADOR") return paidTier;

  const order: MembershipTier[] = ["BASICO", "ARTESANO", "SELECTO", "LEGENDARIO"];
  const rank = (t: MembershipTier) => Math.max(0, order.indexOf(t));
  return rank(earned.tier) > rank(paidTier) ? (earned.tier as MembershipTier) : paidTier;
}

/**
 * El nivel de un cliente a partir de su fila de membresía.
 *
 * Es la misma pregunta que hace /api/checkout, en un solo sitio: la sesión,
 * el checkout y la cuenta usaban effectiveTier(), que no sabe nada de los KLC
 * y da Básico cuando la membresía vieja venció. Así, quien ganó Artesano
 * comprando seguía viendo los productos exclusivos con candado.
 */
export async function clubTierOf(
  userId: string,
  membership: { tier: MembershipTier | string } | null | undefined
): Promise<MembershipTier> {
  return effectiveClubTier(userId, (membership?.tier as MembershipTier | undefined) ?? "BASICO");
}

/** Los umbrales, para que una página no los vuelva a escribir a mano. */
export { TIER_THRESHOLDS };
