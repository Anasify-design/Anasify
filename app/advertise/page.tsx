"use client";
// Public advertising landing page. Pricing is read live from
// advertising_settings; checkout state is shown honestly.
import { useEffect, useState } from "react";
import Link from "next/link";
import { loadSettings, usd, type AdSettings, DEFAULT_SETTINGS } from "@/lib/marketing";

export default function Advertise() {
  const [settings, setSettings] = useState<AdSettings>(DEFAULT_SETTINGS);
  const [pay, setPay] = useState<any>(null);
  useEffect(() => {
    loadSettings().then(setSettings);
    fetch("/api/payments/config").then((r) => r.json()).then(setPay).catch(() => {});
  }, []);
  const checkoutLive = pay && (pay.stripe.configured || pay.paypal.configured);

  return (
    <main className="mx-auto max-w-4xl px-4 py-14">
      <p className="text-center text-sm font-bold uppercase tracking-widest text-brand">
        Anasify Advertising
      </p>
      <h1 className="mt-3 text-center text-5xl font-extrabold">
        Promote your pin to people<br />looking for ideas
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-center text-neutral-500">
        Sponsored Pins appear in Home, Explore, Search and category feeds —
        always clearly labelled <b>Sponsored</b>, never disguised as organic
        content. Premium members see no ads.
      </p>

      <section className="mt-10 grid gap-4 sm:grid-cols-3">
        {[
          ["📌", "Sponsored Pins & Products",
           "Promote your own pin, a sponsored post, or a product with a shop link."],
          ["🎯", "Targeting",
           "Choose countries, categories, dates and daily + total budgets in USD."],
          ["📈", "Real analytics",
           "Impressions, clicks, CTR and conversions from recorded events only. No fake numbers, no guaranteed reach."],
        ].map(([icon, title, desc]) => (
          <div key={title} className="rounded-[28px] bg-neutral-50 p-6">
            <span className="text-3xl">{icon}</span>
            <h2 className="mt-3 text-lg font-extrabold">{title}</h2>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">{desc}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-[28px] bg-ink p-8 text-center text-white">
        <h2 className="text-2xl font-extrabold">Simple CPM pricing</h2>
        <p className="mt-3 text-5xl font-extrabold">
          {usd(settings.cpm_usd)}
          <span className="text-base font-medium text-neutral-400">
            {" "}/ 1,000 impressions</span>
        </p>
        <p className="mx-auto mt-3 max-w-md text-sm text-neutral-300">
          Minimum budget {usd(settings.min_budget_usd)}. Spend is counted from
          recorded impressions and stops at your budget. Pay by Stripe or
          PayPal in USD; campaigns are reviewed before they serve.
        </p>
        {pay && !checkoutLive && (
          <p className="mx-auto mt-4 max-w-md rounded-2xl bg-white/10 p-3 text-sm">
            Checkout is not connected yet — you can create a campaign now and
            pay it as soon as payments are switched on. Nothing is charged today.
          </p>)}
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/business/new" className="btn-red">Create a campaign</Link>
          <Link href="/business" className="btn bg-white text-ink">Business Dashboard</Link>
        </div>
      </section>

      <section className="mt-6 grid gap-4 text-sm leading-relaxed text-neutral-600 sm:grid-cols-2">
        <div className="rounded-[28px] bg-neutral-50 p-6">
          <h2 className="font-extrabold text-ink">How it works</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Create a business profile and pick a public pin.</li>
            <li>Set audience, countries, dates and USD budget.</li>
            <li>Pay securely with Stripe or PayPal.</li>
            <li>Admin reviews the campaign, then it starts serving.</li>
            <li>Track real impressions, clicks and spend; pause anytime.</li>
          </ol>
        </div>
        <div className="rounded-[28px] bg-neutral-50 p-6">
          <h2 className="font-extrabold text-ink">Honest advertising</h2>
          <p className="mt-2">
            Every ad is labelled Sponsored. Estimated reach is pricing
            arithmetic, not a promise. Duplicate and self-clicks are
            filtered out, and refunds follow the policy in our{" "}
            <Link className="font-bold text-brand" href="/terms">Terms</Link>.
          </p>
        </div>
      </section>
    </main>
  );
}
