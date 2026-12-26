import { NextRequest, NextResponse } from "next/server";
import { adminClient, requireUser, siteUrl } from "@/lib/server/supabase";
import { stripe, stripeConfigured } from "@/lib/server/payments";
import { checkoutCampaign } from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// Creates a Stripe Checkout session (USD) for one campaign.
// Inert until STRIPE_SECRET_KEY + SUPABASE_SERVICE_ROLE_KEY are set
// in Vercel. The campaign becomes paid ONLY via the verified
// webhook — never from the browser redirect back to us.
export async function POST(req: NextRequest) {
  if (!stripeConfigured) {
    return NextResponse.json(
      { error: "Stripe is not connected yet. No payment was taken." },
      { status: 503 });
  }
  const db = adminClient();
  if (!db) {
    return NextResponse.json(
      { error: "Payments are not fully configured on the server yet. No payment was taken." },
      { status: 503 });
  }
  const { user } = await requireUser(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Log in first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const campaignId = String(body.campaignId || "");
  const checked = await checkoutCampaign(db, campaignId, user.id);
  if ("error" in checked)
    return NextResponse.json({ error: checked.error }, { status: checked.status });
  const { campaign, amountUsd } = checked;

  const s = stripe()!;
  const session = await s.checkout.sessions.create({
    mode: "payment",
    customer_email: user.email || undefined,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: Math.round(amountUsd * 100),
        product_data: {
          name: `Anasify campaign: ${campaign.name || "Promoted pin"}`,
          description: "Sponsored pin promotion on Anasify (USD).",
        },
      },
    }],
    metadata: { campaign_id: campaign.id, user_id: user.id },
    payment_intent_data: {
      metadata: { campaign_id: campaign.id, user_id: user.id },
    },
    success_url: `${siteUrl()}/checkout/success?provider=stripe&ref=${"{CHECKOUT_SESSION_ID}"}`,
    cancel_url: `${siteUrl()}/checkout/cancel?campaign=${campaign.id}`,
  });

  const { error } = await db.from("payment_transactions").insert({
    user_id: user.id, campaign_id: campaign.id, provider: "stripe",
    provider_ref: session.id, amount_usd: amountUsd, currency: "USD",
    status: "pending", raw_status: session.status,
  });
  if (error) {
    return NextResponse.json(
      { error: "Could not record the payment attempt. No payment was taken." },
      { status: 500 });
  }
  return NextResponse.json({ url: session.url });
}
