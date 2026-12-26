// Payment fulfillment — the ONLY code path that can mark a
// transaction completed or a campaign paid. It is called solely
// from signature-verified webhook handlers and from the PayPal
// capture route after PayPal itself confirms the capture.
// Duplicate deliveries are stopped by the payment_webhook_events
// unique ledger and by status checks here.
import type { SupabaseClient } from "@supabase/supabase-js";

// Claim a webhook event. Returns false if this provider event was
// already processed (retry/duplicate) — caller should stop.
export async function claimWebhookEvent(
  db: SupabaseClient, provider: "stripe" | "paypal",
  eventId: string, eventType: string,
): Promise<boolean> {
  const { error } = await db.from("payment_webhook_events").insert({
    provider, event_id: eventId, event_type: eventType,
  });
  if (!error) return true;
  // Unique violation = duplicate delivery. Any other error also
  // stops processing: never fulfill on an unverifiable ledger.
  return false;
}

export interface TxRow {
  id: string; user_id: string; campaign_id: string | null;
  provider: string; provider_ref: string; amount_usd: number;
  status: string; refunded_amount_usd: number;
}

export async function findTransaction(
  db: SupabaseClient, provider: string, providerRef: string,
): Promise<TxRow | null> {
  const { data } = await db.from("payment_transactions")
    .select("id,user_id,campaign_id,provider,provider_ref,amount_usd,status,refunded_amount_usd")
    .eq("provider", provider).eq("provider_ref", providerRef).maybeSingle();
  return (data as TxRow) || null;
}

// Mark a transaction completed and move its campaign to
// pending_review (paid, awaiting admin approval). Idempotent:
// an already-completed transaction is left untouched.
export async function markPaid(
  db: SupabaseClient, tx: TxRow, providerPaymentId: string | null,
  rawStatus: string,
): Promise<void> {
  if (tx.status === "completed") return;
  await db.from("payment_transactions").update({
    status: "completed", provider_payment_id: providerPaymentId,
    raw_status: rawStatus, completed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }).eq("id", tx.id).neq("status", "completed");

  if (tx.campaign_id) {
    const { data: c } = await db.from("campaigns")
      .select("id,status,payment_status,paid_amount_usd,review_status")
      .eq("id", tx.campaign_id).maybeSingle();
    if (c && c.payment_status !== "paid") {
      await db.from("campaigns").update({
        payment_status: "paid",
        paid_amount_usd: Number(tx.amount_usd),
        status: c.review_status === "approved" ? "approved" : "pending_review",
        updated_at: new Date().toISOString(),
      }).eq("id", tx.campaign_id);
    }
  }
}

export async function markFailed(
  db: SupabaseClient, tx: TxRow, rawStatus: string,
  status: "failed" | "cancelled" = "failed",
): Promise<void> {
  if (tx.status === "completed") return; // never downgrade a paid tx
  await db.from("payment_transactions").update({
    status, raw_status: rawStatus, updated_at: new Date().toISOString(),
  }).eq("id", tx.id);
  if (tx.campaign_id) {
    // Campaign stays unpaid and can be checked out again.
    await db.from("campaigns").update({
      payment_status: "failed", status: "pending_payment",
      updated_at: new Date().toISOString(),
    }).eq("id", tx.campaign_id).neq("payment_status", "paid");
  }
}

// Record a verified refund (full or partial). A fully refunded
// campaign stops serving immediately.
export async function markRefunded(
  db: SupabaseClient, tx: TxRow, refundedTotalUsd: number, rawStatus: string,
): Promise<void> {
  const full = refundedTotalUsd >= Number(tx.amount_usd) - 0.001;
  await db.from("payment_transactions").update({
    status: full ? "refunded" : "partially_refunded",
    refunded_amount_usd: refundedTotalUsd,
    raw_status: rawStatus, updated_at: new Date().toISOString(),
  }).eq("id", tx.id);
  if (tx.campaign_id) {
    await db.from("campaigns").update({
      payment_status: full ? "refunded" : "partially_refunded",
      ...(full ? { status: "stopped" } : {}),
      updated_at: new Date().toISOString(),
    }).eq("id", tx.campaign_id);
  }
}

// Validate a campaign is checkout-able by this user and return the
// amount due. Amount always comes from the database row, never
// from the client.
export async function checkoutCampaign(
  db: SupabaseClient, campaignId: string, userId: string,
): Promise<{ campaign: any; amountUsd: number } | { error: string; status: number }> {
  const { data: c } = await db.from("campaigns")
    .select("id,owner_id,pin_id,name,budget_usd,payment_status,status,review_status")
    .eq("id", campaignId).maybeSingle();
  if (!c) return { error: "Campaign not found.", status: 404 };
  if (c.owner_id !== userId) return { error: "This campaign is not yours.", status: 403 };
  if (c.payment_status === "paid")
    return { error: "This campaign is already paid.", status: 409 };
  if (["rejected", "suspended", "stopped", "completed"].includes(c.status))
    return { error: `This campaign is ${c.status} and cannot be paid.`, status: 409 };
  const amountUsd = Number(c.budget_usd);
  if (!amountUsd || amountUsd <= 0)
    return { error: "This campaign has no USD budget set. Edit it and set a budget first.", status: 400 };
  return { campaign: c, amountUsd };
}
