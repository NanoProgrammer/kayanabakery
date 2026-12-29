"use client";

import Link from "next/link";
import { Lock, Crown, Check } from "lucide-react";
import { useLocale } from "@/lib/i18n/locale-provider";
import { TIER_THRESHOLDS } from "@/lib/loyalty/klc";

/**
 * Blocks checkout when member-only items are in cart but user
 * is not at least ARTESANO tier.
 *
 * Flow:
 *   1. Not logged in → "Sign up / Sign in to continue"
 *   2. Logged in, below Artesano → explain how the level is earned and link to
 *      /memberships. Levels are not for sale, so nothing here asks for a card.
 */
export function MembershipGate({
  isLoggedIn,
  memberOnlyItems,
}: {
  isLoggedIn: boolean;
  memberOnlyItems: string[];
}) {
  const { locale } = useLocale();

  return (
    <div className="mb-8 rounded-3xl border-2 border-canela bg-canela-light/50 p-6 md:p-8">
      <div className="flex items-start gap-4">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-canela-dark text-cream">
          <Lock className="h-5 w-5" />
        </div>
        <div className="flex-1">
          <h3 className="font-display text-xl">
            {locale === "es"
              ? "Productos exclusivos para miembros"
              : "Members-only items in your cart"}
          </h3>
          <p className="mt-1 text-sm text-ink-soft">
            {locale === "es"
              ? "Los siguientes productos requieren nivel Artesano o superior:"
              : "The following items require Artesano level or higher:"}
          </p>
          <ul className="mt-2 space-y-1">
            {memberOnlyItems.map((name) => (
              <li key={name} className="flex items-center gap-2 text-sm">
                <Crown className="h-3 w-3 text-canela-dark" />
                {name}
              </li>
            ))}
          </ul>

          {!isLoggedIn ? (
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register?callbackUrl=/checkout"
                className="btn-primary inline-flex items-center gap-2"
              >
                {locale === "es" ? "Crear cuenta" : "Create account"}
              </Link>
              <Link
                href="/login?callbackUrl=/checkout"
                className="btn-ghost inline-flex items-center gap-2"
              >
                {locale === "es" ? "Iniciar sesión" : "Sign in"}
              </Link>
            </div>
          ) : (
            <div className="mt-5">
              <div className="mb-3 rounded-2xl border border-canela/30 bg-cream p-4">
                <div className="flex items-center gap-3">
                  <Crown className="h-5 w-5 text-canela-dark" />
                  <div>
                    <p className="font-display text-lg">Artesano</p>
                    <p className="text-xs text-ink-soft">
                      {locale === "es"
                        ? `Se gana comprando · ${TIER_THRESHOLDS.ARTESANO} KLC · Sin cuota`
                        : `Earned by buying · ${TIER_THRESHOLDS.ARTESANO} KLC · No fee`}
                    </p>
                  </div>
                </div>
                <ul className="mt-3 space-y-1 text-xs text-ink-soft">
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-canela-dark" />
                    {locale === "es"
                      ? "Acceso a productos exclusivos"
                      : "Access to exclusive products"}
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-canela-dark" />
                    {locale === "es" ? "2× puntos" : "2× points"}
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Check className="h-3 w-3 text-canela-dark" />
                    {locale === "es"
                      ? "Envío gratis en pedidos +$32"
                      : "Free delivery on orders $32+"}
                  </li>
                </ul>
              </div>

              <Link
                href="/memberships"
                className="btn-primary inline-flex w-full items-center justify-center gap-2"
              >
                {locale === "es" ? "Ver cómo se sube de nivel" : "See how levels work"}
              </Link>

              <p className="mt-2 text-center text-xs text-ink-soft">
                {locale === "es"
                  ? "Para pagar ahora, quita estos productos de tu carrito."
                  : "To check out now, remove these items from your cart."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
