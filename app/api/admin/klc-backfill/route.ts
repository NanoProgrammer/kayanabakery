import { NextResponse } from "next/server";
import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/prisma";
import { backfillAllCustomers } from "@/lib/loyalty/engine";

/**
 * Darle a cada cliente los KLC de todo lo que ya compró.
 *
 * GET  → cuántos clientes hay y cuántos ya tienen nivel. No escribe.
 * POST → recupera la historia de todos.
 *
 * Se puede correr las veces que haga falta: cada crédito lleva una
 * referencia única, así que la segunda pasada no regala nada.
 */
async function requireAdmin() {
  const session = await auth();
  const role = (session?.user as any)?.role;
  if (!session || (role !== "ADMIN" && role !== "STAFF")) return null;
  return session;
}

const COUNTED = ["CONFIRMED", "IN_PROGRESS", "READY", "OUT_FOR_DELIVERY", "COMPLETED"] as const;

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const [customers, withStanding, events] = await Promise.all([
      prisma.user.count({ where: { orders: { some: { status: { in: [...COUNTED] } } } } }),
      prisma.klcStanding.count(),
      prisma.klcEvent.count(),
    ]);
    return NextResponse.json({ customers, withStanding, events });
  } catch (err) {
    // El caso que de verdad va a pasar: las tablas no existen todavía
    // porque falta correr db:push. Se dice con esas palabras en vez de
    // "error", que no le sirve a nadie.
    console.error("[klc-backfill] no se pudo consultar:", err);
    return NextResponse.json(
      {
        error:
          "No se pudieron leer las tablas del KLC. Lo más probable es que falte correr `npm run db:push` contra la base de producción.",
      },
      { status: 503 }
    );
  }
}

export async function POST() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await backfillAllCustomers();
  return NextResponse.json(result);
}
