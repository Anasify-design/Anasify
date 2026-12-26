import { NextRequest, NextResponse } from "next/server";
import { adminClient, requireUser, siteUrl } from "@/lib/server/supabase";
import { paypalConfigured, paypalFetch } from "@/lib/server/payments";
import { checkoutCampaign } from "@/lib/server/fulfill";

export const dynamic = "force-dynamic";

// Creates a PayPal order (USD) server-side and returns the PayPal
// approval URL. Inert until PAYPAL_CLIENT_ID/SECRET are set.
// Money moves only when the order is captured after approval and
// PayPal confirms — see the capture route + webhook.
export async function POST(req: NextRequest) {
  if (!paypalConfigured) {
    return NextResponse.json(
      { error: "PayPal is not connected yet. No payment was taken." },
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
  const checked = await checkoutCampaign(db, String(body.campaignId || ""), user.id);
  if ("error" in checked)
    return NextResponse.json({ error: checked.error }, { status: checked.status });
  const { campaign, amountUsd } = checked;

  const { ok, data } = await paypalFetch("/v2/checkout/orders", {
    method: "POST",
    headers: { "PayPal-Request-Id": `anasify-${campaign.id}-${Date.now()}` },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: campaign.id,
        custom_id: `${campaign.id}:${user.id}`,
        description: `Anasify campaign: ${campaign.name || "Promoted pin"}`,
        amount: { currency_code: "USD", value: amountUsd.toFixed(2) },
      }],
      application_context: {
        brand_name: "Anasify",
        user_action: "PAY_NOW",
        return_url: `${siteUrl()}/checkout/success?provider=paypal`,
        cancel_url: `${siteUrl()}/checkout/cancel?campaign=${campaign.id}`,
      },
    }),
  });
  if (!ok || !data.id) {
    return NextResponse.json(
      { error: "PayPal could not create the order. No payment was taken." },
      { status: 502 });
  }
  const { error } = await db.from("payment_transactions").insert({
    user_id: user.id, campaign_id: campaign.id, provider: "paypal",
    provider_ref: data.id, amount_usd: amountUsd, currency: "USD",
    status: "pending", raw_status: data.status,
  });
  if (error) {
    return NextResponse.json(
      { error: "Could not record the payment attempt. No payment was taken." },
      { status: 500 });
  }
  const approve = (data.links || []).find((l: any) => l.rel === "approve");
  return NextResponse.json({ url: approve?.href, orderId: data.id });
}
