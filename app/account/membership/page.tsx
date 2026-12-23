import Link from "next/link";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { TIERS } from "@/lib/membership/tiers";
import { BenefitMode } from "@/components/account/BenefitMode";
import { WeeklyBoxPreferences } from "@/components/account/WeeklyBoxPreferences";
import { ClubStanding } from "@/components/account/ClubStanding";
import { effectiveClubTier, earnedStandingFor } from "@/lib/loyalty/engine";
import { autoReorderLabel } from "@/lib/membership/club-copy";

export const dynamic = "force-dynamic";

/**
 * Dónde está el cliente en el Karyana Club.
 *
 * Esta página decía "Selecto · $30/mo · CURRENT PLAN · EXPIRED · Cambiar
 * tarjeta" mientras la página del Club, a un clic de distancia, decía
 * que los niveles se ganan comprando y no hay cuota. Dos historias
 * distintas sobre lo mismo, y la que el cliente se cree es la que trae
 * un precio y una tarjeta vencida.
 *
 * Ahora cuenta una sola: qué nivel tiene, cuánto le falta para el
 * siguiente, y cómo se conserva. Lo que el cliente pagó NO se le quita
 * —si compró Selecto, sigue con Selecto— pero la página ya no le vende
 * nada ni le pide una tarjeta.
 */
export default async function MembershipAccountPage() {
  const session = await auth();
  const userId = (session?.user as any).id;

  const [membership, earned] = await Promise.all([
    prisma.membership.findUnique({ where: { userId } }),
    earnedStandingFor(userId),
  ]);

  // Lo que compró, sin mirar si venció: ya no se le cobra la
  // renovación, así que no se le quita lo que pagó.
  const paidTier = (membership?.tier ?? "BASICO") as keyof typeof TIERS;
  // El que de verdad manda: el mejor entre lo ganado y lo pagado.
  const tier = (await effectiveClubTier(userId, paidTier as never)) as keyof typeof TIERS;
  const tierData = TIERS[tier];

  // Las preferencias del autoorden solo existen para quien pagó una
  // membresía con caja semanal. No es parte del juego de niveles.
  const hasWeeklyBox =
    !!membership && (paidTier === "SELECTO" || paidTier === "LEGENDARIO");

  return (
    <div>
      <h1 className="font-display text-3xl">Karyana Club</h1>

      <ClubStanding
        tier={tier}
        tierName={tierData.name}
        credits={earned?.credits ?? 0}
        pointsMultiplier={tierData.pointsMultiplier}
        inGrace={earned?.inGrace ?? false}
        graceDaysLeft={earned?.graceDaysLeft ?? null}
        /* Sin fila en KlcStanding todavía: o nunca ha comprado, o falta
           correr la migración. La pantalla lo dice con esas palabras en
           vez de enseñar un cero que parece un error. */
        hasStanding={earned !== null}
        paidTier={paidTier !== "BASICO" ? TIERS[paidTier].name : null}
      />

      {hasWeeklyBox && (
        <BenefitMode current={membership!.benefitMode as "WEEKLY_BOX" | "POINTS"} />
      )}

      {hasWeeklyBox && membership!.benefitMode !== "POINTS" && (
        <WeeklyBoxPreferences
          initialMode={membership!.weeklyMode}
          initialAutoDelivery={membership!.autoDeliveryEnabled}
          initialFrequency={membership!.weeklyFrequency}
        />
      )}

      <p className="mt-8 text-sm text-ink-soft">
        ¿Quieres ver el camino completo?{" "}
        <Link href="/memberships" className="font-medium text-canela-dark underline">
          Mira cómo se sube de nivel
        </Link>
        {hasWeeklyBox ? ` · Tu ${autoReorderLabel("es")} se configura arriba.` : ""}
      </p>
    </div>
  );
}
