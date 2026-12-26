import { NextRequest, NextResponse } from "next/server";
import { adminClient, requireUser } from "@/lib/server/supabase";
import { paypalConfigured, paypalFetch } from "@/lib/server/payments";
import { findTransaction, markPaid, markFailed } from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// Captures an approved PayPal order. The campaign is marked paid
// only when PayPal's own capture response says COMPLETED with the
// recorded amount/currency. Safe to call twice: an already
// completed transaction short-circuits.
export async function POST(req: NextRequest) {
  if (!paypalConfigured) {
    return NextResponse.json(
      { error: "PayPal is not connected yet. No payment was taken." },
      { status: 503 });
  }
  const db = adminClient();
  if (!db) return NextResponse.json({ error: "Server not configured." }, { status: 503 });
  const { user } = await requireUser(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Log in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const orderId = String(body.orderId || "");
  if (!orderId) return NextResponse.json({ error: "Missing order id." }, { status: 400 });

  const tx = await findTransaction(db, "paypal", orderId);
  if (!tx || tx.user_id !== user.id)
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  if (tx.status === "completed")
    return NextResponse.json({ status: "completed" });

  const { ok, data } = await paypalFetch(
    `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`,
    { method: "POST", body: "{}" });
  const capture = data?.purchase_units?.[0]?.payments?.captures?.[0];

  if (ok && data.status === "COMPLETED" && capture?.status === "COMPLETED") {
    const paidUsd = Number(capture.amount?.value || 0);
    if (capture.amount?.currency_code === "USD" &&
        Math.abs(paidUsd - Number(tx.amount_usd)) < 0.01) {
      await markPaid(db, tx, capture.id, capture.status);
      return NextResponse.json({ status: "completed" });
    }
    return NextResponse.json(
      { error: "Captured amount did not match the campaign budget. Contact support." },
      { status: 409 });
  }
  if (capture?.status === "DECLINED" || data?.status === "VOIDED") {
    await markFailed(db, tx, capture?.status || data.status);
    return NextResponse.json({ status: "failed" });
  }
  return NextResponse.json(
    { error: "PayPal has not confirmed this payment yet.", status: "pending" },
    { status: 202 });
}
