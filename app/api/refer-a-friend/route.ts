import { NextResponse } from "next/server";
import { resend, FROM_EMAIL, OWNER_EMAIL } from "@/lib/email/resend";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import * as field from "@/lib/validation/fields";

const schema = z.object({
  yourName: field.personName,
  yourEmail: field.email,
  friendName: field.personName,
  friendEmail: field.email,
  friendPhone: field.phone,
  situation: field.text(1, 200, "Situation"),
  personalMessage: field.optionalMultiline(800, "Message"),
  // The nominee isn't the one typing, so whoever is must say they were allowed
  // to share this. Enforced here too, not just by the checkbox.
  consent: z.literal(true, {
    errorMap: () => ({ message: "The nominee's authorization is required" }),
  }),
});

function escapeHtml(s: string) {
  return s.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { yourName, yourEmail, friendName, friendEmail, friendPhone, situation, personalMessage } = parsed.data;

  if (yourEmail.toLowerCase() === friendEmail.toLowerCase()) {
    return NextResponse.json({ error: "You can't nominate yourself" }, { status: 400 });
  }

  if (!process.env.RESEND_API_KEY) {
    console.log("[refer-a-friend] RESEND_API_KEY missing, skipping email send");
    return NextResponse.json({ ok: true, dryRun: true });
  }

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: OWNER_EMAIL,
      replyTo: yourEmail,
      subject: `[Las penas con pan son menos] Nomination: ${friendName}`,
      html: `
        <h2>New community nomination</h2>
        <p><b>Nominated by:</b> ${escapeHtml(yourName)} &lt;${escapeHtml(yourEmail)}&gt;</p>
        <hr/>
        <p><b>Nominee:</b> ${escapeHtml(friendName)} &lt;${escapeHtml(friendEmail)}&gt;</p>
        <p><b>Phone:</b> <a href="tel:${escapeHtml(friendPhone)}">${escapeHtml(friendPhone)}</a></p>
        <p><b>Situation:</b> ${escapeHtml(situation)}</p>
        ${
          personalMessage
            ? `<p><b>Message:</b></p><p style="white-space:pre-wrap">${escapeHtml(personalMessage)}</p>`
            : ""
        }
        <hr/>
        <p><b>Authorization:</b> ${escapeHtml(yourName)} confirmed that the nominee authorized sharing this information.</p>
      `,
    });
  } catch (err: any) {
    console.error("[refer-a-friend] email send failed", err);
    return NextResponse.json({ error: "Failed to send nomination" }, { status: 500 });
  }

  // Counted only once the email is actually on its way, so the number on the
  // page reflects nominations that reached the bakery. Nothing about the
  // nominee is stored — see the Nomination model.
  let count: number | null = null;
  try {
    await prisma.nomination.create({ data: {} });
    count = await prisma.nomination.count();
  } catch (err) {
    // The nomination was delivered; a counter hiccup shouldn't fail the form.
    console.error("[refer-a-friend] counter update failed", err);
  }

  return NextResponse.json({ ok: true, count });
}

/** Current total, for the counter on the program page. */
export async function GET() {
  try {
    const count = await prisma.nomination.count();
    return NextResponse.json({ count });
  } catch {
    return NextResponse.json({ count: 0 });
  }
}
