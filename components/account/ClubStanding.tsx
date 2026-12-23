"use client";

import Link from "next/link";
import { Crown, Clock, TrendingUp, ShoppingBag } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-provider";
import { cn } from "@/lib/utils";
import { TIER_THRESHOLDS } from "@/lib/loyalty/klc";

const LADDER = ["BASICO", "ARTESANO", "SELECTO", "LEGENDARIO"] as const;

/**
 * El nivel del cliente, sin vender nada.
 *
 * Lo que había antes era una tarjeta de plan: precio al mes, "CURRENT
 * PLAN", el aviso de que la suscripción venció y un botón para cambiar
 * la tarjeta. Nada de eso es el Club de hoy, y leído junto a la página
 * que dice "no hay cuota" solo deja a la gente sin saber qué creer.
 *
 * Aquí: qué nivel tiene, cuánto le falta para el siguiente, y cómo se
 * conserva. Nada que pagar.
 */
export function ClubStanding({
  tier,
  tierName,
  credits,
  pointsMultiplier,
  inGrace,
  graceDaysLeft,
  hasStanding,
  paidTier,
}: {
  tier: string;
  tierName: string;
  credits: number;
  pointsMultiplier: number;
  inGrace: boolean;
  graceDaysLeft: number | null;
  hasStanding: boolean;
  paidTier: string | null;
}) {
  const { locale } = useLocale();
  const es = locale === "es";

  const here = Math.max(0, LADDER.indexOf(tier as never));
  const nextTier = LADDER[here + 1] ?? null;
  const nextAt = nextTier ? TIER_THRESHOLDS[nextTier as "ARTESANO"] : null;
  const toGo = nextAt !== null ? Math.max(0, nextAt - credits) : 0;
  const fraction = nextAt ? Math.min(1, credits / nextAt) : 1;

  return (
    <section className="mt-8 rounded-3xl border border-gold/30 bg-gradient-to-br from-cream to-canela-light p-8">
      <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-gold">
        <Crown className="h-4 w-4" />
        {es ? "Tu nivel" : "Your level"}
      </p>

      <h2 className="mt-2 font-display text-4xl">{tierName}</h2>

      {/* Nadie pierde lo que compró. */}
      {paidTier && (
        <p className="mt-1 text-sm text-ink-soft">
          {es
            ? `Conservas ${paidTier} por tu membresía. Tu nivel nunca baja de ahí.`
            : `You keep ${paidTier} from your membership. Your level never drops below it.`}
        </p>
      )}

      {!hasStanding ? (
        /* Dicho con palabras, no con un cero que parece un error. */
        <p className="mt-6 rounded-2xl bg-cream p-4 text-sm text-ink-soft">
          {es
            ? "Todavía no tienes créditos contados. Tu primer pedido empieza a sumarlos."
            : "No credits counted yet. Your first order starts adding them."}
        </p>
      ) : (
        <>
          <p className="mt-4 text-sm text-ink">
            {es ? (
              <>
                Llevas <strong>{credits} KLC</strong>
                {nextTier ? (
                  <>
                    {" "}
                    · te faltan <strong>{toGo}</strong> para {LADDER[here + 1] === "ARTESANO" ? "Artesano" : LADDER[here + 1] === "SELECTO" ? "Selecto" : "Legendario"}
                  </>
                ) : (
                  " · estás en lo más alto"
                )}
              </>
            ) : (
              <>
                You have <strong>{credits} KLC</strong>
                {nextTier ? (
                  <>
                    {" "}
                    · <strong>{toGo}</strong> to go
                  </>
                ) : (
                  " · you're at the top"
                )}
              </>
            )}
          </p>

          {nextTier && (
            <div className="mt-3">
              <div className="h-2 overflow-hidden rounded-full bg-canela/25">
                <div
                  className="h-full rounded-full bg-canela-dark transition-all duration-700"
                  style={{ width: `${Math.round(fraction * 100)}%` }}
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Avisado antes, nunca después. */}
      {inGrace && graceDaysLeft !== null && (
        <p className="mt-6 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          {es
            ? `Hace un tiempo que no te vemos. Conservas ${tierName} ${graceDaysLeft} días más — una compra lo renueva.`
            : `It's been a while. You keep ${tierName} for ${graceDaysLeft} more days — one order renews it.`}
        </p>
      )}

      <p className="mt-6 text-sm text-ink-soft">
        {es
          ? `Ganas ${pointsMultiplier}× puntos en cada pedido.`
          : `You earn ${pointsMultiplier}× points on every order.`}
      </p>

      {/* La única acción de esta página: comprar. No pagar una cuota. */}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/shop" className="btn-primary inline-flex items-center gap-2">
          <ShoppingBag className="h-4 w-4" />
          {es ? "Sumar KLC comprando" : "Earn KLC by buying"}
        </Link>
        <Link
          href="/memberships"
          className="inline-flex items-center gap-2 rounded-full border border-canela px-5 py-3 text-sm font-medium text-ink transition-colors hover:bg-cream"
        >
          <TrendingUp className="h-4 w-4" />
          {es ? "Ver el camino" : "See the climb"}
        </Link>
      </div>
    </section>
  );
}
