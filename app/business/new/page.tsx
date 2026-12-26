"use client";
// Create a campaign / promote a pin. Saved as pending_payment;
// checkout (Stripe/PayPal) and admin approval come after.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import { CATEGORIES } from "@/lib/categories";
import type { Pin } from "@/lib/types";
import {
  COUNTRIES, estimatedImpressions, loadSettings, usd,
  type AdSettings, DEFAULT_SETTINGS,
} from "@/lib/marketing";

const TYPES: [string, string, string][] = [
  ["promoted_pin", "Promote my Pin", "Boost one of your own pins in feeds"],
  ["sponsored_pin", "Sponsored Pin", "A labelled sponsored pin campaign"],
  ["sponsored_post", "Sponsored Post", "A labelled sponsored post campaign"],
  ["sponsored_product", "Sponsored Product", "Promote a product pin with a shop link"],
];

function Inner() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [pins, setPins] = useState<Pin[]>([]);
  const [settings, setSettings] = useState<AdSettings>(DEFAULT_SETTINGS);
  const [advertiserId, setAdvertiserId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    pinId: params.get("pin") || "",
    type: params.get("type") || "promoted_pin",
    name: "", goal: "views", budget: 20, daily: 5,
    start: today, end: "", audience: "", destination: "",
    countries: [] as string[], categories: [] as string[],
  });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [p, a, s] = await Promise.all([
        supabase.from("pins").select("*").eq("author_id", user.id)
          .eq("is_public", true).order("created_at", { ascending: false }),
        supabase.from("advertisers").select("id").eq("owner_id", user.id).maybeSingle(),
        loadSettings(),
      ]);
      setPins((p.data || []) as Pin[]);
      setAdvertiserId(a.data?.id || null);
      setSettings(s);
      setForm((f) => ({ ...f, budget: Math.max(f.budget, s.min_budget_usd) }));
    })();
  }, [user]);

  const days = form.start && form.end
    ? Math.max(1, Math.round(
        (new Date(form.end).getTime() - new Date(form.start).getTime()) / 86400000) + 1)
    : 7;
  const estimate = estimatedImpressions(form.budget, settings.cpm_usd);

  const toggle = (key: "countries" | "categories", value: string) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value)
        ? f[key].filter((x) => x !== value) : [...f[key], value],
    }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !form.pinId) { setMsg("Choose a pin first."); return; }
    if (form.budget < settings.min_budget_usd) {
      setMsg(`Minimum budget is ${usd(settings.min_budget_usd)}.`); return;
    }
    if (form.daily > settings.max_daily_budget_usd) {
      setMsg(`Daily budget cannot exceed ${usd(settings.max_daily_budget_usd)}.`); return;
    }
    if (form.daily > form.budget) {
      setMsg("Daily budget cannot be more than the total budget."); return;
    }
    if (days > settings.max_duration_days) {
      setMsg(`Campaigns can run at most ${settings.max_duration_days} days.`); return;
    }
    if (form.destination && !form.destination.startsWith("https://")) {
      setMsg("Destination link must start with https://"); return;
    }
    setBusy(true); setMsg("");
    const { data, error } = await supabase.from("campaigns").insert({
      owner_id: user.id, advertiser_id: advertiserId, pin_id: form.pinId,
      name: form.name.trim() || null, campaign_type: form.type,
      goal: form.goal, budget_usd: form.budget,
      daily_budget_usd: form.daily || null,
      budget_pkr: 0, duration_days: Math.min(days, 90),
      start_date: form.start || null, end_date: form.end || null,
      target_countries: form.countries, target_categories: form.categories,
      audience: form.audience.trim() || null,
      destination_url: form.destination.trim() || null,
    }).select("id").single();
    setBusy(false);
    if (error) { setMsg(error.message); return; }
    router.push(`/checkout/${data.id}`);
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-4xl font-extrabold">Create campaign</h1>
      <p className="mt-2 text-neutral-500">
        Your pin will be shown as a clearly labelled <b>Sponsored</b> pin in
        Home, Explore, Search and category feeds. Pricing is {usd(settings.cpm_usd)}
        {" "}per 1,000 recorded impressions (CPM). Estimated reach is an
        estimate only — impressions and clicks are never guaranteed.
      </p>
      <form onSubmit={submit} className="mt-8 grid gap-5 rounded-[28px] bg-neutral-50 p-6">
        <fieldset>
          <legend className="font-bold">Campaign type</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {TYPES.map(([value, label, desc]) => (
              <label key={value}
                className={`cursor-pointer rounded-3xl border-2 p-4 transition ${form.type === value ? "border-brand bg-red-50" : "border-transparent bg-white"}`}>
                <input type="radio" name="type" className="sr-only" value={value}
                  checked={form.type === value}
                  onChange={() => setForm({ ...form, type: value })} />
                <b>{label}</b>
                <span className="block text-sm text-neutral-500">{desc}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="font-bold">Pin to promote
          <select className="input mt-1" required value={form.pinId}
            onChange={(e) => setForm({ ...form, pinId: e.target.value })}>
            <option value="">Choose your public pin…</option>
            {pins.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </label>
        {pins.length === 0 && (
          <p className="text-sm text-neutral-500">
            You need a public pin first — <Link className="font-bold text-brand" href="/create">create one</Link>.
          </p>)}

        <label className="font-bold">Campaign name
          <input className="input mt-1" placeholder="e.g. Summer collection launch"
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="font-bold">Goal
            <select className="input mt-1" value={form.goal}
              onChange={(e) => setForm({ ...form, goal: e.target.value })}>
              <option value="views">More views</option>
              <option value="saves">More saves</option>
              <option value="clicks">Website clicks</option>
            </select></label>
          <label className="font-bold">Total budget (USD)
            <input className="input mt-1" type="number" min={settings.min_budget_usd}
              step="1" value={form.budget}
              onChange={(e) => setForm({ ...form, budget: +e.target.value })} /></label>
          <label className="font-bold">Daily budget (USD)
            <input className="input mt-1" type="number" min={1}
              max={settings.max_daily_budget_usd} step="1" value={form.daily}
              onChange={(e) => setForm({ ...form, daily: +e.target.value })} /></label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="font-bold">Start date
            <input className="input mt-1" type="date" value={form.start}
              onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
          <label className="font-bold">End date
            <input className="input mt-1" type="date" value={form.end} min={form.start}
              onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
        </div>

        <fieldset>
          <legend className="font-bold">Target countries
            <span className="ml-2 text-sm font-normal text-neutral-500">
              (none selected = everywhere)</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {COUNTRIES.map(([code, name]) => (
              <button type="button" key={code} onClick={() => toggle("countries", code)}
                aria-pressed={form.countries.includes(code)}
                className={`chip ${form.countries.includes(code) ? "bg-ink text-white" : "bg-white hover:bg-neutral-100"}`}>
                {name}</button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="font-bold">Target categories
            <span className="ml-2 text-sm font-normal text-neutral-500">
              (none selected = all categories)</span></legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORIES.map(([slug, name]) => (
              <button type="button" key={slug} onClick={() => toggle("categories", slug)}
                aria-pressed={form.categories.includes(slug)}
                className={`chip ${form.categories.includes(slug) ? "bg-brand text-white" : "bg-white hover:bg-neutral-100"}`}>
                {name}</button>
            ))}
          </div>
        </fieldset>

        <label className="font-bold">Audience note
          <input className="input mt-1" placeholder="e.g. Women 25-44 interested in home decor"
            value={form.audience}
            onChange={(e) => setForm({ ...form, audience: e.target.value })} />
        </label>
        <label className="font-bold">Destination link (optional, https)
          <input className="input mt-1" type="url" placeholder="https://your-shop.example/product"
            value={form.destination}
            onChange={(e) => setForm({ ...form, destination: e.target.value })} />
        </label>

        <div className="rounded-3xl bg-white p-5 text-sm leading-relaxed">
          <b>Summary:</b> {usd(form.budget)} total · {usd(form.daily)}/day · {days} day{days > 1 ? "s" : ""}.
          At {usd(settings.cpm_usd)} CPM this budget could buy
          roughly <b>{estimate.toLocaleString()} impressions</b> — an estimate
          based on pricing, not a promise. You are only charged through
          checkout, spend stops at your budget, and every impression,
          click and conversion is recorded and shown in your dashboard.
        </div>
        {msg && <p className="text-sm font-semibold text-brand">{msg}</p>}
        <button disabled={busy} className="btn-red">
          {busy ? "Saving…" : "Save campaign & continue to payment"}</button>
        <p className="text-xs text-neutral-400">
          After payment the campaign goes to admin review. It only starts
          serving when approved, inside its dates, and within budget.
        </p>
      </form>
    </main>
  );
}
export default function P() {
  return (
    <Protected>
      <Suspense fallback={<p className="p-16 text-center">Loading…</p>}>
        <Inner />
      </Suspense>
    </Protected>
  );
}
