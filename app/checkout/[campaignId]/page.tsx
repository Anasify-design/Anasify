"use client";
// Checkout: choose Stripe or PayPal (USD). If the owner has not
// connected credentials yet, this page says so honestly and no
// payment can be taken — nothing is ever faked.
import { useEffect, useState } from "react";
import Link from "next/link";
import Protected from "@/components/Protected";
import { supabase } from "@/lib/supabase";
import { CAMPAIGN_SELECT, usd, type Campaign } from "@/lib/marketing";
import { StatusBadge } from "@/components/marketing";

interface Config {
  stripe: { configured: boolean; testMode: boolean | null };
  paypal: { configured: boolean; sandbox: boolean | null };
}

function Inner({ campaignId }: { campaignId: string }) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [provider, setProvider] = useState<"stripe" | "paypal">("stripe");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      const [c, cfg] = await Promise.all([
        supabase.from("campaigns")
          .select(`${CAMPAIGN_SELECT}, pins(title,image_url)`)
          .eq("id", campaignId).maybeSingle(),
        fetch("/api/payments/config").then((r) => r.json()).catch(() => null),
      ]);
      setCampaign((c.data as unknown as Campaign) || null);
      setConfig(cfg);
      if (cfg && !cfg.stripe.configured && cfg.paypal.configured)
        setProvider("paypal");
    })();
  }, [campaignId]);

  async function pay() {
    setBusy(true); setMsg("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(
        provider === "stripe"
          ? "/api/payments/stripe/checkout"
          : "/api/payments/paypal/create-order",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session?.access_token}`,
          },
          body: JSON.stringify({ campaignId }),
        });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setMsg(data.error || "Payment could not be started. No payment was taken.");
        setBusy(false); return;
      }
      location.href = data.url; // Stripe Checkout / PayPal approval
    } catch {
      setMsg("Network error. No payment was taken.");
      setBusy(false);
    }
  }

  if (!campaign)
    return <main className="p-16 text-center text-neutral-500">Loading…</main>;
  const noneConfigured = config &&
    !config.stripe.configured && !config.paypal.configured;

  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-4xl font-extrabold">Checkout</h1>
      <section className="mt-6 flex items-center gap-4 rounded-[28px] bg-neutral-50 p-6">
        {campaign.pins?.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={campaign.pins.image_url} alt=""
            className="h-20 w-16 rounded-2xl object-cover" />)}
        <div className="min-w-0 flex-1">
          <b className="block truncate">{campaign.name || campaign.pins?.title}</b>
          <span className="text-sm text-neutral-500">
            {campaign.campaign_type.replaceAll("_", " ")} · Sponsored pin promotion
          </span>
          <span className="mt-1 flex gap-1">
            <StatusBadge status={campaign.status} />
            <StatusBadge status={campaign.payment_status} />
          </span>
        </div>
        <p className="text-2xl font-extrabold">{usd(campaign.budget_usd)}</p>
      </section>

      {campaign.payment_status === "paid" ? (
        <p className="mt-6 rounded-3xl bg-green-50 p-6 font-semibold text-green-800">
          This campaign is already paid ✓ It is{" "}
          {campaign.review_status === "approved"
            ? "approved and will serve inside its dates."
            : "waiting for admin review before it starts serving."}
        </p>
      ) : noneConfigured ? (
        <div className="mt-6 rounded-3xl bg-amber-50 p-6 leading-relaxed text-amber-900">
          <b>Payment is not connected yet.</b>
          <p className="mt-2 text-sm">
            The Anasify owner has not connected Stripe or PayPal yet, so no
            payment can be taken today and nothing has been charged. Your
            campaign is saved safely as <b>pending payment</b> — you can pay
            it here as soon as checkout is switched on.
          </p>
          <Link href="/business" className="btn-grey mt-4">Back to Business Dashboard</Link>
        </div>
      ) : (
        <section className="mt-6 grid gap-3">
          <h2 className="font-extrabold">Pay with</h2>
          {([
            ["stripe", "💳 Stripe", "Card payment via Stripe Checkout",
             config?.stripe.configured,
             config?.stripe.testMode ? "Test mode" : null],
            ["paypal", "🅿️ PayPal", "Pay with your PayPal account",
             config?.paypal.configured,
             config?.paypal.sandbox ? "Sandbox (test)" : null],
          ] as const).map(([value, label, desc, enabled, badge]) => (
            <label key={value}
              className={`flex cursor-pointer items-center gap-3 rounded-3xl border-2 p-5 transition ${provider === value ? "border-brand bg-red-50" : "border-neutral-100"} ${!enabled ? "cursor-not-allowed opacity-50" : ""}`}>
              <input type="radio" name="provider" value={value}
                checked={provider === value} disabled={!enabled}
                onChange={() => setProvider(value)} className="h-5 w-5 accent-[#E60023]" />
              <span className="flex-1">
                <b>{label}</b>
                <span className="block text-sm text-neutral-500">
                  {enabled ? desc : "Not connected yet"}
                </span>
              </span>
              {badge && <span className="chip bg-amber-100 text-amber-800">{badge}</span>}
            </label>
          ))}
          {msg && <p className="text-sm font-semibold text-brand">{msg}</p>}
          <button disabled={busy} onClick={pay} className="btn-red mt-2 w-full">
            {busy ? "Redirecting…" : `Pay ${usd(campaign.budget_usd)} with ${provider === "stripe" ? "Stripe" : "PayPal"}`}
          </button>
          <p className="text-xs leading-relaxed text-neutral-400">
            You will finish payment on {provider === "stripe" ? "Stripe" : "PayPal"}&apos;s
            secure page. Anasify never sees your card or PayPal password.
            The campaign is marked paid only after the provider confirms
            payment to our server, then it goes to admin review.
          </p>
        </section>
      )}
    </main>
  );
}
export default function P({ params }: { params: { campaignId: string } }) {
  return <Protected><Inner campaignId={params.campaignId} /></Protected>;
}
