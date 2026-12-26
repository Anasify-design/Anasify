import { NextRequest, NextResponse } from "next/server";
import { adminClient, requireUser } from "@/lib/server/supabase";
import { stripe, stripeConfigured, paypalConfigured, paypalFetch } from "@/lib/server/payments";
import { markRefunded } from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// Admin-initiated refund. Caller must be profiles.is_admin.
// Stripe: refund is created via API; the charge.refunded webhook
// records it. PayPal: the capture refund response itself is the
// confirmation, and the webhook is idempotent on top of it.
export async function POST(req: NextRequest) {
  const { client, user } = await requireUser(req.headers.get("authorization"));
  if (!client || !user)
    return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const { data: profile } = await client.from("profiles")
    .select("is_admin").eq("id", user.id).maybeSingle();
  if (!profile?.is_admin)
    return NextResponse.json({ error: "Admins only." }, { status: 403 });

  const db = adminClient();
  if (!db) return NextResponse.json({ error: "Server not configured." }, { status: 503 });

  const body = await req.json().catch(() => ({}));
  const { data: tx } = await db.from("payment_transactions")
    .select("id,user_id,campaign_id,provider,provider_ref,provider_payment_id,amount_usd,status,refunded_amount_usd")
    .eq("id", String(body.transactionId || "")).maybeSingle();
  if (!tx) return NextResponse.json({ error: "Transaction not found." }, { status: 404 });
  if (tx.status !== "completed" && tx.status !== "partially_refunded")
    return NextResponse.json({ error: "Only completed payments can be refunded." }, { status: 409 });
  if (!tx.provider_payment_id)
    return NextResponse.json({ error: "No provider payment id recorded." }, { status: 409 });

  const remaining = Number(tx.amount_usd) - Number(tx.refunded_amount_usd || 0);
  const amount = body.amountUsd ? Number(body.amountUsd) : remaining;
  if (!amount || amount <= 0 || amount > remaining + 0.001)
    return NextResponse.json({ error: "Invalid refund amount." }, { status: 400 });

  if (tx.provider === "stripe") {
    if (!stripeConfigured)
      return NextResponse.json({ error: "Stripe is not connected." }, { status: 503 });
    const refund = await stripe()!.refunds.create({
      payment_intent: tx.provider_payment_id,
      amount: Math.round(amount * 100),
    });
    return NextResponse.json({
      ok: true, refundId: refund.id, status: refund.status,
      note: "Refund created at Stripe; it is recorded here when the verified webhook arrives.",
    });
  }

  if (!paypalConfigured)
    return NextResponse.json({ error: "PayPal is not connected." }, { status: 503 });
  const { ok, data } = await paypalFetch(
    `/v2/payments/captures/${encodeURIComponent(tx.provider_payment_id)}/refund`,
    {
      method: "POST",
      body: JSON.stringify({
        amount: { currency_code: "USD", value: amount.toFixed(2) },
      }),
    });
  if (!ok || data.status !== "COMPLETED") {
    return NextResponse.json(
      { error: "PayPal did not confirm the refund.", status: data?.status },
      { status: 502 });
  }
  await markRefunded(db, tx as any,
    Math.min(Number(tx.refunded_amount_usd || 0) + amount, Number(tx.amount_usd)),
    data.status);
  return NextResponse.json({ ok: true, refundId: data.id, status: data.status });
}
