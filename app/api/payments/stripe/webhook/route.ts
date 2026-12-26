import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { adminClient } from "@/lib/server/supabase";
import { stripe, stripeConfigured, stripeWebhookSecret } from "@/lib/server/payments";
import {
  claimWebhookEvent, findTransaction, markPaid, markFailed, markRefunded,
} from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// Stripe webhook: signature-verified against the RAW body, then
// idempotency-claimed in payment_webhook_events before any state
// change. This is the only path that marks Stripe payments paid.
export async function POST(req: NextRequest) {
  if (!stripeConfigured || !stripeWebhookSecret) {
    return NextResponse.json({ error: "Stripe webhook not configured." }, { status: 503 });
  }
  const db = adminClient();
  if (!db) return NextResponse.json({ error: "Server not configured." }, { status: 503 });

  const signature = req.headers.get("stripe-signature") || "";
  const rawBody = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe()!.webhooks.constructEvent(rawBody, signature, stripeWebhookSecret);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const fresh = await claimWebhookEvent(db, "stripe", event.id, event.type);
  if (!fresh) return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const tx = await findTransaction(db, "stripe", session.id);
      if (tx && session.payment_status === "paid") {
        // Amount/currency must match what we recorded at checkout.
        const paidUsd = (session.amount_total || 0) / 100;
        if (session.currency === "usd" &&
            Math.abs(paidUsd - Number(tx.amount_usd)) < 0.01) {
          await markPaid(db, tx,
            typeof session.payment_intent === "string" ? session.payment_intent : null,
            session.payment_status);
        }
      }
    } else if (event.type === "checkout.session.expired") {
      const session = event.data.object as Stripe.Checkout.Session;
      const tx = await findTransaction(db, "stripe", session.id);
      if (tx) await markFailed(db, tx, "expired", "cancelled");
    } else if (event.type === "payment_intent.payment_failed") {
      const intent = event.data.object as Stripe.PaymentIntent;
      const { data: tx } = await db.from("payment_transactions")
        .select("id,user_id,campaign_id,provider,provider_ref,amount_usd,status,refunded_amount_usd")
        .eq("provider", "stripe").eq("provider_payment_id", intent.id).maybeSingle();
      if (tx) await markFailed(db, tx as any, intent.status);
    } else if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const intentId = typeof charge.payment_intent === "string"
        ? charge.payment_intent : null;
      if (intentId) {
        const { data: tx } = await db.from("payment_transactions")
          .select("id,user_id,campaign_id,provider,provider_ref,amount_usd,status,refunded_amount_usd")
          .eq("provider", "stripe").eq("provider_payment_id", intentId).maybeSingle();
        if (tx) await markRefunded(db, tx as any,
          (charge.amount_refunded || 0) / 100, "refunded");
      }
    }
  } catch {
    // Return 500 so Stripe retries; the event claim above would
    // block the retry, so remove it first.
    await db.from("payment_webhook_events").delete()
      .eq("provider", "stripe").eq("event_id", event.id);
    return NextResponse.json({ error: "Processing failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
