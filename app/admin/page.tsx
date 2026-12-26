"use client";
// Admin Marketing Dashboard. Access requires profiles.is_admin
// (set manually by the owner in Supabase). RLS enforces the same
// rule in the database — this page check is only for UX.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import {
  CAMPAIGN_SELECT, downloadCsv, loadCampaignStats, loadDailySeries,
  loadSettings, usd, type AdSettings, type Campaign, type CampaignStats,
} from "@/lib/marketing";
import { BarChart, StatCard, StatusBadge } from "@/components/marketing";

interface Tx {
  id: string; user_id: string; provider: string; provider_ref: string;
  amount_usd: number; refunded_amount_usd: number; status: string;
  campaign_id: string | null; created_at: string;
}
interface AdvertiserRow {
  id: string; owner_id: string; business_name: string;
  country: string | null; status: string; created_at: string;
}

function Inner() {
  const { user, profile } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [advertisers, setAdvertisers] = useState<AdvertiserRow[]>([]);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [series, setSeries] = useState<{ labels: string[]; imp: number[]; clk: number[] }>(
    { labels: [], imp: [], clk: [] });
  const [settings, setSettings] = useState<AdSettings | null>(null);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    if (!profile?.is_admin) return;
    const [c, t, a, s] = await Promise.all([
      supabase.from("campaigns")
        .select(`${CAMPAIGN_SELECT}, pins(title,image_url)`)
        .order("created_at", { ascending: false }).limit(200),
      supabase.from("payment_transactions")
        .select("id,user_id,provider,provider_ref,amount_usd,refunded_amount_usd,status,campaign_id,created_at")
        .order("created_at", { ascending: false }).limit(500),
      supabase.from("advertisers")
        .select("id,owner_id,business_name,country,status,created_at")
        .order("created_at", { ascending: false }).limit(200),
      loadSettings(),
    ]);
    const rows = (c.data || []) as unknown as Campaign[];
    setCampaigns(rows);
    setTxs((t.data || []) as Tx[]);
    setAdvertisers((a.data || []) as AdvertiserRow[]);
    setSettings(s);
    const ids = rows.map((r) => r.id);
    const [st, d] = await Promise.all([
      loadCampaignStats(ids), loadDailySeries(ids, 14)]);
    setStats(st); setSeries(d);
  }, [profile?.is_admin]);
  useEffect(() => { load(); }, [load]);

  if (!profile?.is_admin) {
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-3xl font-extrabold">Admins only</h1>
        <p className="mt-3 text-neutral-500">
          This dashboard needs an admin account. The owner grants admin in
          Supabase by setting <code>profiles.is_admin = true</code> on their
          own profile row.
        </p>
        <Link href="/" className="btn-red mt-6">Back home</Link>
      </main>
    );
  }

  const completed = txs.filter((t) =>
    ["completed", "partially_refunded", "refunded"].includes(t.status));
  const gross = completed.reduce((n, t) => n + Number(t.amount_usd), 0);
  const refunds = completed.reduce((n, t) => n + Number(t.refunded_amount_usd || 0), 0);
  const byProvider = (p: string) => completed
    .filter((t) => t.provider === p)
    .reduce((n, t) => n + Number(t.amount_usd) - Number(t.refunded_amount_usd || 0), 0);
  const pending = txs.filter((t) => t.status === "pending");
  const feePct = settings?.platform_fee_percent || 0;
  const platformRevenue = (gross - refunds) * (feePct / 100);
  const totalImp = Object.values(stats).reduce((n, s) => n + s.impressions, 0);
  const totalClk = Object.values(stats).reduce((n, s) => n + s.clicks, 0);

  // Simple, real suspicious-transaction rules (no invented scores):
  // repeated failed attempts, many pending checkouts, big refunds.
  const failedByUser: Record<string, number> = {};
  for (const t of txs)
    if (t.status === "failed") failedByUser[t.user_id] = (failedByUser[t.user_id] || 0) + 1;
  const suspicious = txs.filter((t) =>
    (t.status === "failed" && failedByUser[t.user_id] >= 3) ||
    (t.status === "pending" &&
      Date.now() - new Date(t.created_at).getTime() > 7 * 86400000) ||
    Number(t.refunded_amount_usd) >= 100);

  async function review(c: Campaign, action: "approve" | "reject" | "suspend" | "activate") {
    let patch: Record<string, unknown> = {};
    if (action === "approve") {
      patch = {
        review_status: "approved", rejection_reason: null,
        status: c.payment_status === "paid" ? "active" : "approved",
      };
    } else if (action === "reject") {
      const reason = prompt("Rejection reason (shown to the advertiser):") || "";
      patch = { review_status: "rejected", status: "rejected", rejection_reason: reason };
    } else if (action === "suspend") {
      patch = { status: "suspended" };
    } else {
      patch = { status: "active" };
    }
    const { error } = await supabase.from("campaigns").update(patch).eq("id", c.id);
    setMsg(error ? error.message : `Campaign ${action}d ✓`);
    load();
  }

  async function refund(t: Tx) {
    if (!confirm(`Refund ${usd(t.amount_usd)} via ${t.provider}?`)) return;
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch("/api/admin/refund", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({ transactionId: t.id }),
    });
    const data = await res.json().catch(() => ({}));
    setMsg(data.error || data.note || `Refund ${data.status || "created"} ✓`);
    load();
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault(); if (!settings || !user) return;
    const { error } = await supabase.from("advertising_settings")
      .update({ ...settings, updated_by: user.id, updated_at: new Date().toISOString() })
      .eq("id", 1);
    setMsg(error ? error.message : "Advertising settings saved ✓");
    load();
  }

  const numField = (label: string, key: keyof AdSettings, step = "0.01") => (
    <label className="font-bold">{label}
      <input className="input mt-1" type="number" step={step} min={0}
        value={settings?.[key] ?? ""}
        onChange={(e) => settings &&
          setSettings({ ...settings, [key]: +e.target.value })} />
    </label>
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-4xl font-extrabold">Admin · Marketing</h1>
      <p className="mt-2 text-neutral-500">
        Revenue, campaign review, advertisers, pricing and analytics.
        Money figures come only from verified payment records.
      </p>
      {msg && <p className="mt-3 text-sm font-semibold text-brand">{msg}</p>}

      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Gross revenue" value={usd(gross)}
          sub={`Refunds ${usd(refunds)} · net ${usd(gross - refunds)}`} />
        <StatCard label="Stripe / PayPal (net)"
          value={`${usd(byProvider("stripe"))} / ${usd(byProvider("paypal"))}`} />
        <StatCard label="Pending payments" value={String(pending.length)}
          sub={`${completed.length} completed · ${txs.filter((t) => t.status === "failed").length} failed`} />
        <StatCard label="Platform fee revenue" value={usd(platformRevenue)}
          sub={`${feePct}% of net advertiser spend`} />
        <StatCard label="Campaigns" value={String(campaigns.length)}
          sub={`${campaigns.filter((c) => c.status === "active").length} active · ${campaigns.filter((c) => c.status === "pending_review").length} awaiting review`} />
        <StatCard label="Advertisers" value={String(advertisers.length)} />
        <StatCard label="Impressions / Clicks"
          value={`${totalImp.toLocaleString()} / ${totalClk.toLocaleString()}`}
          sub={`CTR ${totalImp ? ((totalClk / totalImp) * 100).toFixed(2) : "0.00"}%`} />
        <StatCard label="Suspicious transactions" value={String(suspicious.length)}
          sub="Repeated failures, stale pending, large refunds" />
      </section>

      <section className="mt-6 rounded-[28px] bg-neutral-50 p-6">
        <h2 className="text-xl font-extrabold">Ad events · last 14 days</h2>
        <div className="mt-4">
          <BarChart labels={series.labels} series={[
            { name: "Impressions", values: series.imp, className: "bg-brand" },
            { name: "Clicks", values: series.clk, className: "bg-ink" },
          ]} />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-extrabold">Campaign review & management</h2>
        <div className="mt-4 grid gap-3">
          {campaigns.map((c) => {
            const s = stats[c.id];
            return (
              <article key={c.id} className="rounded-3xl border p-4">
                <div className="flex flex-wrap items-center gap-4">
                  {c.pins?.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.pins.image_url} alt=""
                      className="h-14 w-12 rounded-2xl object-cover" />)}
                  <div className="min-w-0 flex-1">
                    <b className="block truncate">{c.name || c.pins?.title}</b>
                    <span className="text-sm text-neutral-500">
                      {c.campaign_type.replaceAll("_", " ")} · budget {usd(c.budget_usd)} ·
                      paid {usd(c.paid_amount_usd)} · spent {usd(c.spent_usd)} ·
                      {s?.impressions || 0} imp · {s?.clicks || 0} clicks
                      {c.target_countries.length > 0 &&
                        ` · ${c.target_countries.join(", ")}`}
                    </span>
                  </div>
                  <span className="flex gap-1">
                    <StatusBadge status={c.status} />
                    <StatusBadge status={c.review_status} />
                    <StatusBadge status={c.payment_status} />
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {c.review_status !== "approved" && c.status !== "rejected" &&
                    <button className="btn-red !px-4 !py-2 text-sm"
                      onClick={() => review(c, "approve")}>Approve</button>}
                  {c.status !== "rejected" &&
                    <button className="btn-grey !px-4 !py-2 text-sm"
                      onClick={() => review(c, "reject")}>Reject</button>}
                  {c.status === "active" &&
                    <button className="btn-grey !px-4 !py-2 text-sm"
                      onClick={() => review(c, "suspend")}>Suspend</button>}
                  {["suspended", "paused", "approved"].includes(c.status) &&
                    c.payment_status === "paid" && c.review_status === "approved" &&
                    <button className="btn-grey !px-4 !py-2 text-sm"
                      onClick={() => review(c, "activate")}>Activate</button>}
                </div>
              </article>
            );
          })}
          {campaigns.length === 0 &&
            <p className="text-neutral-400">No campaigns yet.</p>}
        </div>
      </section>

      <section className="mt-10">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-2xl font-extrabold">Payments</h2>
          <button className="btn-grey !py-2 text-sm" onClick={() => downloadCsv(
            "anasify-revenue.csv",
            [["Date", "Provider", "Reference", "User", "Campaign",
              "Amount USD", "Refunded USD", "Net USD", "Status"],
             ...txs.map((t) => [t.created_at, t.provider, t.provider_ref,
               t.user_id, t.campaign_id || "", Number(t.amount_usd).toFixed(2),
               Number(t.refunded_amount_usd).toFixed(2),
               (Number(t.amount_usd) - Number(t.refunded_amount_usd)).toFixed(2),
               t.status])])}>⬇ Revenue CSV</button>
        </div>
        <div className="mt-4 grid gap-3">
          {txs.slice(0, 50).map((t) => (
            <article key={t.id}
              className="flex flex-wrap items-center gap-3 rounded-3xl border p-4">
              <span className="text-2xl">{t.provider === "stripe" ? "💳" : "🅿️"}</span>
              <div className="min-w-0 flex-1">
                <b>{usd(t.amount_usd)}</b>
                <span className="block truncate text-sm text-neutral-500">
                  {t.provider} · {t.provider_ref} ·{" "}
                  {new Date(t.created_at).toLocaleString()}
                  {Number(t.refunded_amount_usd) > 0 &&
                    ` · refunded ${usd(t.refunded_amount_usd)}`}
                  {suspicious.some((x) => x.id === t.id) && " · ⚠ flagged"}
                </span>
              </div>
              <StatusBadge status={t.status} />
              {["completed", "partially_refunded"].includes(t.status) &&
                <button className="btn-grey !px-4 !py-2 text-sm"
                  onClick={() => refund(t)}>Refund</button>}
            </article>
          ))}
          {txs.length === 0 &&
            <p className="text-neutral-400">No payment records yet.</p>}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-extrabold">Advertisers</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {advertisers.map((a) => (
            <article key={a.id} className="rounded-3xl border p-4">
              <div className="flex items-center gap-2">
                <b className="min-w-0 flex-1 truncate">{a.business_name}</b>
                <StatusBadge status={a.status} />
              </div>
              <p className="mt-1 text-sm text-neutral-500">
                {a.country || "—"} · joined {new Date(a.created_at).toLocaleDateString()} ·
                {" "}{campaigns.filter((c) => c.advertiser_id === a.id).length} campaigns
              </p>
              <button className="btn-grey mt-3 !px-4 !py-2 text-sm" onClick={async () => {
                const next = a.status === "active" ? "suspended" : "active";
                const { error } = await supabase.from("advertisers")
                  .update({ status: next }).eq("id", a.id);
                setMsg(error ? error.message : `Advertiser ${next}.`);
                load();
              }}>{a.status === "active" ? "Suspend advertiser" : "Reactivate"}</button>
            </article>
          ))}
          {advertisers.length === 0 &&
            <p className="text-neutral-400">No advertiser profiles yet.</p>}
        </div>
      </section>

      {settings && (
        <form onSubmit={saveSettings}
          className="mt-10 grid gap-4 rounded-[28px] bg-neutral-50 p-6">
          <h2 className="text-2xl font-extrabold">Advertising pricing & settings</h2>
          <p className="text-sm text-neutral-500">
            Pricing model: CPM — advertisers pay per 1,000 recorded
            impressions; spend is capped at each campaign budget.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {numField("CPM price (USD / 1,000 impressions)", "cpm_usd")}
            {numField("Minimum budget (USD)", "min_budget_usd", "1")}
            {numField("Max daily budget (USD)", "max_daily_budget_usd", "1")}
            {numField("Max duration (days)", "max_duration_days", "1")}
            {numField("Platform fee %", "platform_fee_percent", "0.1")}
            {numField("Affiliate commission %", "affiliate_commission_percent", "0.1")}
            {numField("Ad frequency (1 sponsored per N pins)", "ad_frequency", "1")}
          </div>
          <button className="btn-red justify-self-start">Save settings</button>
        </form>
      )}
    </main>
  );
}
export default function P() { return <Protected><Inner /></Protected>; }
