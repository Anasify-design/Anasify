"use client";
// Business / advertiser dashboard: business profile, campaigns,
// real recorded performance, expenses and CSV report. Campaigns
// become "paid" only after a verified provider webhook/capture.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import {
  CAMPAIGN_SELECT, downloadCsv, loadCampaignStats, usd,
  type Campaign, type CampaignStats,
} from "@/lib/marketing";
import { StatCard, StatusBadge } from "@/components/marketing";

interface Advertiser {
  id: string; business_name: string; website: string | null;
  contact_email: string | null; country: string | null;
  description: string | null; status: string;
}

function Inner() {
  const { user } = useAuth();
  const [advertiser, setAdvertiser] = useState<Advertiser | null>(null);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    business_name: "", website: "", contact_email: "", country: "", description: "",
  });

  const load = useCallback(async () => {
    if (!user) return;
    const [a, c] = await Promise.all([
      supabase.from("advertisers").select("*").eq("owner_id", user.id).maybeSingle(),
      supabase.from("campaigns")
        .select(`${CAMPAIGN_SELECT}, pins(title,image_url)`)
        .eq("owner_id", user.id).order("created_at", { ascending: false }),
    ]);
    if (a.data) {
      setAdvertiser(a.data as Advertiser);
      setForm({
        business_name: a.data.business_name || "", website: a.data.website || "",
        contact_email: a.data.contact_email || "", country: a.data.country || "",
        description: a.data.description || "",
      });
    }
    const rows = (c.data || []) as unknown as Campaign[];
    setCampaigns(rows);
    setStats(await loadCampaignStats(rows.map((r) => r.id)));
  }, [user]);
  useEffect(() => { load(); }, [load]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); if (!user) return;
    if (form.website && !form.website.startsWith("https://")) {
      setMsg("Website must start with https://"); return;
    }
    const payload = {
      business_name: form.business_name.trim(),
      website: form.website.trim() || null,
      contact_email: form.contact_email.trim() || null,
      country: form.country.trim() || null,
      description: form.description.trim() || null,
    };
    const { error } = advertiser
      ? await supabase.from("advertisers").update(payload).eq("id", advertiser.id)
      : await supabase.from("advertisers").insert({ owner_id: user.id, ...payload });
    setMsg(error ? error.message : "Business profile saved ✓");
    load();
  }

  async function setStatus(c: Campaign, status: string) {
    const { error } = await supabase.from("campaigns")
      .update({ status }).eq("id", c.id);
    setMsg(error ? error.message : `Campaign ${status}.`);
    load();
  }

  const totals = campaigns.reduce((t, c) => {
    const s = stats[c.id];
    return {
      impressions: t.impressions + (s?.impressions || 0),
      clicks: t.clicks + (s?.clicks || 0),
      conversions: t.conversions + (s?.conversions || 0),
      spent: t.spent + Number(c.spent_usd || 0),
      paid: t.paid + Number(c.paid_amount_usd || 0),
    };
  }, { impressions: 0, clicks: 0, conversions: 0, spent: 0, paid: 0 });
  const ctr = totals.impressions
    ? ((totals.clicks / totals.impressions) * 100).toFixed(2) : "0.00";

  function exportCsv() {
    downloadCsv("anasify-campaigns.csv", [
      ["Campaign", "Type", "Status", "Review", "Payment", "Budget USD",
       "Daily USD", "Paid USD", "Spent USD", "Remaining USD",
       "Impressions", "Clicks", "CTR %", "Conversions", "Start", "End"],
      ...campaigns.map((c) => {
        const s = stats[c.id];
        return [c.name || c.pins?.title || c.id, c.campaign_type, c.status,
          c.review_status, c.payment_status, Number(c.budget_usd).toFixed(2),
          c.daily_budget_usd ?? "", Number(c.paid_amount_usd).toFixed(2),
          Number(c.spent_usd).toFixed(2),
          Math.max(0, Number(c.budget_usd) - Number(c.spent_usd)).toFixed(2),
          s?.impressions || 0, s?.clicks || 0, (s?.ctr || 0).toFixed(2),
          s?.conversions || 0, c.start_date || "", c.end_date || ""];
      }),
    ]);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1">
          <h1 className="text-4xl font-extrabold">Business Dashboard</h1>
          <p className="mt-2 text-neutral-500">
            Advertise on Anasify with clearly labelled <b>Sponsored</b> pins.
            Numbers are real recorded events only — reach is never guaranteed.
          </p>
        </div>
        <Link href="/business/new" className="btn-red">＋ New campaign</Link>
        <Link href="/business/analytics" className="btn-grey">Analytics</Link>
        <Link href="/payments" className="btn-grey">Payments</Link>
      </div>

      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Impressions" value={totals.impressions.toLocaleString()} />
        <StatCard label="Clicks · CTR" value={`${totals.clicks.toLocaleString()} · ${ctr}%`} />
        <StatCard label="Conversions" value={totals.conversions.toLocaleString()}
          sub="Saves, likes, follows, shop clicks" />
        <StatCard label="Spent / Paid" value={`${usd(totals.spent)} / ${usd(totals.paid)}`} />
      </section>

      <form onSubmit={saveProfile}
        className="mt-8 grid gap-3 rounded-[28px] bg-neutral-50 p-6">
        <h2 className="flex items-center gap-2 text-xl font-extrabold">
          Business profile {advertiser && <StatusBadge status={advertiser.status} />}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" required placeholder="Business name"
            value={form.business_name}
            onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
          <input className="input" placeholder="Website (https://…)"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })} />
          <input className="input" type="email" placeholder="Contact email"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })} />
          <input className="input" placeholder="Country"
            value={form.country}
            onChange={(e) => setForm({ ...form, country: e.target.value })} />
        </div>
        <textarea className="input min-h-20" placeholder="About your business"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <button className="btn-red justify-self-start">
          {advertiser ? "Save business profile" : "Create business profile"}
        </button>
      </form>

      <div className="mt-10 flex items-center gap-3">
        <h2 className="flex-1 text-2xl font-extrabold">Your campaigns</h2>
        {campaigns.length > 0 &&
          <button className="btn-grey !py-2 text-sm" onClick={exportCsv}>
            ⬇ CSV report</button>}
      </div>
      {msg && <p className="mt-3 text-sm font-semibold text-brand">{msg}</p>}
      <div className="mt-4 grid gap-3">
        {campaigns.map((c) => {
          const s = stats[c.id];
          const remaining = Math.max(0, Number(c.budget_usd) - Number(c.spent_usd));
          return (
            <article key={c.id} className="rounded-3xl border p-4">
              <div className="flex flex-wrap items-center gap-4">
                {c.pins?.image_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.pins.image_url} alt=""
                    className="h-16 w-14 rounded-2xl object-cover" />)}
                <div className="min-w-0 flex-1">
                  <b className="block truncate">{c.name || c.pins?.title}</b>
                  <span className="text-sm text-neutral-500">
                    {c.campaign_type.replaceAll("_", " ")} · {c.goal} ·
                    budget {usd(c.budget_usd)}
                    {c.daily_budget_usd ? ` (${usd(c.daily_budget_usd)}/day)` : ""} ·
                    spent {usd(c.spent_usd)} · remaining {usd(remaining)}
                    {c.start_date && ` · ${c.start_date} → ${c.end_date || "…"}`}
                  </span>
                  <span className="block text-sm text-neutral-500">
                    {s?.impressions || 0} impressions · {s?.clicks || 0} clicks ·
                    CTR {(s?.ctr || 0).toFixed(2)}% · {s?.conversions || 0} conversions
                  </span>
                  {c.review_status === "rejected" && c.rejection_reason &&
                    <span className="block text-sm font-semibold text-red-600">
                      Rejected: {c.rejection_reason}</span>}
                </div>
                <span className="flex flex-col items-end gap-1">
                  <StatusBadge status={c.status} />
                  <StatusBadge status={c.payment_status} />
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {c.payment_status !== "paid" &&
                  !["rejected", "suspended", "stopped", "completed"].includes(c.status) && (
                  <Link href={`/checkout/${c.id}`} className="btn-red !px-4 !py-2 text-sm">
                    Pay {usd(c.budget_usd)}</Link>)}
                {["active", "approved"].includes(c.status) &&
                  <button className="btn-grey !px-4 !py-2 text-sm"
                    onClick={() => setStatus(c, "paused")}>Pause</button>}
                {c.status === "paused" &&
                  <button className="btn-grey !px-4 !py-2 text-sm"
                    onClick={() => setStatus(c, "active")}>Resume</button>}
                {!["stopped", "rejected", "completed"].includes(c.status) &&
                  <button className="btn-grey !px-4 !py-2 text-sm"
                    onClick={() => confirm("Stop this campaign?") && setStatus(c, "stopped")}>
                    Stop</button>}
                {c.payment_status === "unpaid" &&
                  ["pending_payment", "stopped", "rejected"].includes(c.status) &&
                  <button className="btn-grey !px-4 !py-2 text-sm !text-red-600"
                    onClick={async () => {
                      if (!confirm("Delete this unpaid campaign?")) return;
                      await supabase.from("campaigns").delete().eq("id", c.id);
                      load();
                    }}>Delete</button>}
              </div>
            </article>
          );
        })}
        {campaigns.length === 0 && (
          <p className="rounded-3xl bg-neutral-50 p-6 text-neutral-500">
            No campaigns yet. <Link className="font-bold text-brand" href="/business/new">
            Create your first campaign</Link> or open one of your pins and tap
            <b> Promote Pin</b>.
          </p>)}
      </div>
    </main>
  );
}
export default function P() { return <Protected><Inner /></Protected>; }
