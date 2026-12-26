import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/server/supabase";
import { paypalConfigured, paypalFetch, paypalWebhookId } from "@/lib/server/payments";
import {
  claimWebhookEvent, findTransaction, markPaid, markFailed, markRefunded,
} from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// PayPal webhook: signature verified through PayPal's
// verify-webhook-signature API (needs PAYPAL_WEBHOOK_ID), then
// idempotency-claimed before any state change. Handles captures
// completed outside the browser return flow, denials and refunds.
export async function POST(req: NextRequest) {
  if (!paypalConfigured || !paypalWebhookId) {
    return NextResponse.json({ error: "PayPal webhook not configured." }, { status: 503 });
  }
  const db = adminClient();
  if (!db) return NextResponse.json({ error: "Server not configured." }, { status: 503 });

  const rawBody = await req.text();
  let event: any;
  try { event = JSON.parse(rawBody); } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const { ok, data: verdict } = await paypalFetch(
    "/v1/notifications/verify-webhook-signature", {
      method: "POST",
      body: JSON.stringify({
        auth_algo: req.headers.get("paypal-auth-algo"),
        cert_url: req.headers.get("paypal-cert-url"),
        transmission_id: req.headers.get("paypal-transmission-id"),
        transmission_sig: req.headers.get("paypal-transmission-sig"),
        transmission_time: req.headers.get("paypal-transmission-time"),
        webhook_id: paypalWebhookId,
        webhook_event: event,
      }),
    });
  if (!ok || verdict.verification_status !== "SUCCESS") {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const fresh = await claimWebhookEvent(
    db, "paypal", String(event.id || ""), String(event.event_type || ""));
  if (!fresh) return NextResponse.json({ received: true, duplicate: true });

  try {
    const resource = event.resource || {};
    // Capture events carry the order id in supplementary_data;
    // refund events link back through the capture id.
    const orderId =
      resource.supplementary_data?.related_ids?.order_id || null;
    const captureId = resource.id || null;

    if (event.event_type === "PAYMENT.CAPTURE.COMPLETED" && orderId) {
      const tx = await findTransaction(db, "paypal", orderId);
      if (tx) {
        const paidUsd = Number(resource.amount?.value || 0);
        if (resource.amount?.currency_code === "USD" &&
            Math.abs(paidUsd - Number(tx.amount_usd)) < 0.01) {
          await markPaid(db, tx, captureId, resource.status || "COMPLETED");
        }
      }
    } else if (event.event_type === "PAYMENT.CAPTURE.DENIED" && orderId) {
      const tx = await findTransaction(db, "paypal", orderId);
      if (tx) await markFailed(db, tx, resource.status || "DENIED");
    } else if (event.event_type === "PAYMENT.CAPTURE.REFUNDED") {
      const parentCapture =
        (resource.links || []).find((l: any) => l.rel === "up")?.href || "";
      const parentId = parentCapture.split("/").pop();
      const { data: tx } = await db.from("payment_transactions")
        .select("id,user_id,campaign_id,provider,provider_ref,amount_usd,status,refunded_amount_usd")
        .eq("provider", "paypal").eq("provider_payment_id", parentId).maybeSingle();
      if (tx) {
        const refunded = Number(tx.refunded_amount_usd || 0) +
          Number(resource.amount?.value || 0);
        await markRefunded(db, tx as any,
          Math.min(refunded, Number(tx.amount_usd)), resource.status || "REFUNDED");
      }
    }
  } catch {
    await db.from("payment_webhook_events").delete()
      .eq("provider", "paypal").eq("event_id", String(event.id || ""));
    return NextResponse.json({ error: "Processing failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
