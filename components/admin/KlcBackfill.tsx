"use client";

import { useEffect, useState } from "react";
import { Crown, Loader2, Check } from "lucide-react";

type Status = { customers: number; withStanding: number; events: number };
type Result = { done: number; failed: number; byTier: Record<string, number> };

/**
 * Darle a cada cliente lo que ya se ganó comprando.
 *
 * Sin esto, el día que el Club arranca todos aparecen en Básico —
 * incluida la señora que lleva tres años comprando cada semana. Eso no
 * es estrenar un programa de lealtad, es borrarle la historia.
 */
export function KlcBackfill() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function load() {
    setError(null);
    try {
      const res = await fetch("/api/admin/klc-backfill");
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "No se pudo consultar.");
      setStatus(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo consultar.");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function run() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/klc-backfill", { method: "POST" });
      const body = await res.json();
      if (!res.ok) throw new Error(body?.error || "No se pudo correr.");
      setResult(body);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo correr.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="mt-8">
      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-bold">{error}</p>
        </div>
      )}

      {status && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            ["Clientes con compras", status.customers],
            ["Ya tienen nivel", status.withStanding],
            ["Créditos registrados", status.events],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-2xl border border-canela/25 bg-cream p-4">
              <dt className="text-xs uppercase tracking-widest text-ink-soft">{label}</dt>
              <dd className="mt-1 font-display text-2xl">{value as number}</dd>
            </div>
          ))}
        </dl>
      )}

      {status && status.withStanding < status.customers && (
        <p className="mt-4 rounded-2xl border border-gold/40 bg-gold/10 p-4 text-sm text-ink">
          Hay {status.customers - status.withStanding} clientes con compras que
          todavía no tienen nivel. Córrelo para darles los KLC de todo lo que ya
          compraron.
        </p>
      )}

      <button
        onClick={run}
        disabled={running || !status}
        className="mt-6 inline-flex items-center gap-2 rounded-full bg-canela-dark px-5 py-2.5 text-sm font-medium text-cream transition-colors hover:bg-ink disabled:opacity-50"
      >
        {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}
        {running ? "Calculando…" : "Dar los KLC de la historia"}
      </button>

      {/* Dicho aquí para que nadie dude en apretarlo dos veces. */}
      <p className="mt-2 text-xs text-ink-soft">
        Se puede correr las veces que haga falta: cada crédito lleva una
        referencia única, así que la segunda pasada no regala nada.
      </p>

      {result && (
        <div className="mt-6 rounded-2xl border border-gold/40 bg-gold/10 p-5 text-sm">
          <p className="inline-flex items-center gap-2 font-bold text-ink">
            <Check className="h-4 w-4 shrink-0 text-gold" />
            {result.done} clientes con su nivel calculado
            {result.failed > 0 ? `, ${result.failed} fallaron` : ""}.
          </p>
          <ul className="mt-3 space-y-1 text-ink-soft">
            {Object.entries(result.byTier).map(([tier, n]) => (
              <li key={tier}>
                {tier}: {n}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
