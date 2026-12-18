import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getDeliverySlotDefs, legacySlotStart } from "@/lib/checkout/schedule";

/**
 * GET /api/checkout/slots
 *
 * Returns delivery windows for the next 14 days with live capacity.
 * Lazy-creates DeliverySlot rows if they don't exist yet.
 */
export async function GET() {
  try {
    // getDeliverySlotDefs works in bakery time itself; it takes the real now.
    // Lead time filtering happens client-side (browser local time) for accuracy.
    const slotDefs = getDeliverySlotDefs({ from: new Date(), daysAhead: 21, minLeadHours: 0 });

    if (slotDefs.length === 0) {
      return NextResponse.json({ slots: [] });
    }

    // Reach back far enough to also find rows saved by the old code, which put
    // every window 6-7 hours early (see legacySlotStart).
    const minStart = new Date(new Date(slotDefs[0].startISO).getTime() - 8 * 3_600_000);
    const maxEnd = new Date(slotDefs[slotDefs.length - 1].endISO);

    const existingSlots = await prisma.deliverySlot.findMany({
      where: {
        startTime: { gte: minStart },
        endTime: { lte: maxEnd },
      },
      include: {
        _count: {
          select: {
            orders: {
              where: { status: { not: "CANCELLED" } },
            },
          },
        },
      },
    });

    // Keyed by start AND end: the old code saved Tuesday's 7–9 PM window at
    // 19:00 UTC, the same start as the real 1–2 PM window, so a start alone
    // would match the wrong row.
    const key = (start: Date, end: Date) => `${start.toISOString()}|${end.toISOString()}`;
    const slotMap = new Map(
      existingSlots.map((s: any) => [key(s.startTime, s.endTime), s])
    );

    const result = [];

    for (const def of slotDefs) {
      let dbSlot = slotMap.get(key(new Date(def.startISO), new Date(def.endISO)));

      // A row the old code saved at the wrong hour: move it to the real one.
      // Its orders stay attached, so their tickets, emails and calendar
      // entries show the right time from here on.
      if (!dbSlot) {
        const [hh, mm] = def.id.split("_")[1].split("-").map(Number);
        const legacyStart = legacySlotStart(def.date, hh, mm);
        const legacyEnd = new Date(
          legacyStart.getTime() + (new Date(def.endISO).getTime() - new Date(def.startISO).getTime())
        );
        const legacy = slotMap.get(key(legacyStart, legacyEnd));
        if (legacy) {
          try {
            await prisma.deliverySlot.update({
              where: { id: legacy.id },
              data: { startTime: new Date(def.startISO), endTime: new Date(def.endISO) },
            });
            dbSlot = { ...legacy, startTime: new Date(def.startISO), endTime: new Date(def.endISO) };
          } catch (e: any) {
            console.error("[checkout/slots] could not move legacy slot:", e.message);
          }
        }
      }

      if (!dbSlot) {
        try {
          const created = await prisma.deliverySlot.create({
            data: {
              startTime: new Date(def.startISO),
              endTime: new Date(def.endISO),
              label: def.label,
              capacity: def.capacity,
              isOpen: true,
              membersOnly: false,
            },
          });
          dbSlot = { ...created, _count: { orders: 0 } } as any;
        } catch (e: any) {
          if (e.code === "P2002") {
            const refetched = await prisma.deliverySlot.findFirst({
              where: {
                startTime: new Date(def.startISO),
                endTime: new Date(def.endISO),
              },
              include: {
                _count: {
                  select: {
                    orders: { where: { status: { not: "CANCELLED" } } },
                  },
                },
              },
            });
            if (refetched) dbSlot = refetched;
          }
        }
      }

      // The schedule in code is the source of truth for capacity. Rows are
      // created weeks ahead, so without this a capacity change in
      // lib/checkout/schedule.ts would only reach slots created afterwards.
      if (dbSlot && dbSlot.capacity !== def.capacity) {
        try {
          await prisma.deliverySlot.update({
            where: { id: dbSlot.id },
            data: { capacity: def.capacity },
          });
          dbSlot = { ...dbSlot, capacity: def.capacity };
        } catch (e: any) {
          console.error("[checkout/slots] capacity sync failed:", e.message);
        }
      }

      if (!dbSlot || !dbSlot.isOpen) continue;

      const reserved = (dbSlot as any)._count?.orders ?? 0;
      const remaining = Math.max(0, dbSlot.capacity - reserved);

      result.push({
        id: dbSlot.id,
        date: def.date,
        dayLabel: def.dayLabel,
        windowLabel: def.windowLabel,
        label: def.label,
        endISO: def.endISO,
        capacity: dbSlot.capacity,
        reserved,
        remaining,
        membersOnly: dbSlot.membersOnly,
        isPriority: def.isPriority,
        feeCentsBasico: def.feeCentsBasico,
        feeCentsArtesano: def.feeCentsArtesano,
      });
    }

    return NextResponse.json({ slots: result });
  } catch (err: any) {
    console.error("[checkout/slots] error:", err.message);
    return NextResponse.json({ slots: [], error: err.message }, { status: 500 });
  }
}
