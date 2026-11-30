import { KlcBackfill } from "@/components/admin/KlcBackfill";
import { TIER_THRESHOLDS } from "@/lib/loyalty/klc";

export const dynamic = "force-dynamic";

/**
 * El Karyana Loyalty Club, por dentro.
 *
 * El motor registra los créditos en cada pedido a partir de ahora. Lo
 * que no puede hacer solo es mirar hacia atrás, y sin eso el día que
 * arranca el Club todos aparecen en Básico.
 */
export default function KlcAdminPage() {
  return (
    <div>
      <h2 className="font-display text-2xl">Karyana Loyalty Club</h2>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">
        Cada pedido ya suma KLC solo. Esta pantalla es para lo que pasó antes:
        darle a cada cliente los créditos de todo lo que ya compró, para que no
        empiecen todos en Básico.
      </p>
      <p className="mt-3 max-w-2xl text-sm text-ink-soft">
        Niveles: Artesano {TIER_THRESHOLDS.ARTESANO} KLC · Selecto{" "}
        {TIER_THRESHOLDS.SELECTO} · Legendario {TIER_THRESHOLDS.LEGENDARIO} y
        cuatro compras propias en días distintos.
      </p>
      <KlcBackfill />
    </div>
  );
}
