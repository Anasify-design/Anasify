"use client";
// Marketing analytics from real recorded events only.
import { useEffect, useState } from "react";
import Link from "next/link";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import {
  CAMPAIGN_SELECT, downloadCsv, loadCampaignStats, loadDailySeries, usd,
  type Campaign, type CampaignStats,
} from "@/lib/marketing";
import { BarChart, StatCard, StatusBadge } from "@/components/marketing";

function Inner() {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [stats, setStats] = useState<Record<string, CampaignStats>>({});
  const [series, setSeries] = useState<{ labels: string[]; imp: number[]; clk: number[] }>(
    { labels: [], imp: [], clk: [] });

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("campaigns")
        .select(`${CAMPAIGN_SELECT}, pins(title)`)
        .eq("owner_id", user.id).order("created_at", { ascending: false });
      const rows = (data || []) as unknown as Campaign[];
      setCampaigns(rows);
      const ids = rows.map((r) => r.id);
      const [s, d] = await Promise.all([
        loadCampaignStats(ids), loadDailySeries(ids, 14)]);
      setStats(s); setSeries(d);
    })();
  }, [user]);

  const t = campaigns.reduce((a, c) => {
    const s = stats[c.id];
    return {
      imp: a.imp + (s?.impressions || 0), clk: a.clk + (s?.clicks || 0),
      conv: a.conv + (s?.conversions || 0), reach: a.reach + (s?.uniqueSessions || 0),
      spent: a.spent + Number(c.spent_usd || 0),
      budget: a.budget + Number(c.budget_usd || 0),
    };
  }, { imp: 0, clk: 0, conv: 0, reach: 0, spent: 0, budget: 0 });

  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1">
          <h1 className="text-4xl font-extrabold">Campaign Analytics</h1>
          <p className="mt-2 text-neutral-500">
            Real recorded impressions, clicks and conversions. Duplicate and
            owner self-events are filtered out in the database.
          </p>
        </div>
        <Link href="/business" className="btn-grey">Business dashboard</Link>
        {campaigns.length > 0 && (
          <button className="btn-grey" onClick={() => downloadCsv(
            "anasify-analytics.csv",
            [["Campaign", "Status", "Impressions", "Unique sessions", "Clicks",
              "CTR %", "Conversions", "Spent USD", "Remaining USD"],
             ...campaigns.map((c) => {
               const s = stats[c.id];
               return [c.name || c.pins?.title || c.id, c.status,
                 s?.impressions || 0, s?.uniqueSessions || 0, s?.clicks || 0,
                 (s?.ctr || 0).toFixed(2), s?.conversions || 0,
                 Number(c.spent_usd).toFixed(2),
                 Math.max(0, Number(c.budget_usd) - Number(c.spent_usd)).toFixed(2)];
             })])}>⬇ CSV</button>)}
      </div>

      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Impressions" value={t.imp.toLocaleString()}
          sub={`${t.reach.toLocaleString()} unique sessions (reach)`} />
        <StatCard label="Clicks" value={t.clk.toLocaleString()}
          sub={`CTR ${t.imp ? ((t.clk / t.imp) * 100).toFixed(2) : "0.00"}%`} />
        <StatCard label="Conversions" value={t.conv.toLocaleString()}
          sub="Saves, likes, follows, shop clicks" />
        <StatCard label="Spend" value={usd(t.spent)}
          sub={`of ${usd(t.budget)} total budget`} />
      </section>

      <section className="mt-6 rounded-[28px] bg-neutral-50 p-6">
        <h2 className="text-xl font-extrabold">Last 14 days</h2>
        {series.labels.length
          ? <div className="mt-4"><BarChart labels={series.labels} series={[
              { name: "Impressions", values: series.imp, className: "bg-brand" },
              { name: "Clicks", values: series.clk, className: "bg-ink" },
            ]} /></div>
          : <p className="mt-3 text-neutral-500">No data yet.</p>}
      </section>

      <section className="mt-6 grid gap-3">
        {campaigns.map((c) => {
          const s = stats[c.id];
          const pct = Number(c.budget_usd)
            ? Math.min(100, (Number(c.spent_usd) / Number(c.budget_usd)) * 100) : 0;
          return (
            <article key={c.id} className="rounded-3xl border p-5">
              <div className="flex flex-wrap items-center gap-3">
                <b className="min-w-0 flex-1 truncate">{c.name || c.pins?.title}</b>
                <StatusBadge status={c.status} />
              </div>
              <p className="mt-2 text-sm text-neutral-600">
                {s?.impressions || 0} impressions · {s?.uniqueSessions || 0} unique
                sessions · {s?.clicks || 0} clicks · CTR {(s?.ctr || 0).toFixed(2)}% ·
                {" "}{s?.conversions || 0} conversions
              </p>
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-neutral-100"
                role="progressbar" aria-valuenow={Math.round(pct)}
                aria-valuemin={0} aria-valuemax={100}
                aria-label="Budget spent">
                <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-1.5 text-xs text-neutral-500">
                Spent {usd(c.spent_usd)} of {usd(c.budget_usd)} ·
                remaining {usd(Math.max(0, Number(c.budget_usd) - Number(c.spent_usd)))}
              </p>
            </article>
          );
        })}
        {campaigns.length === 0 && (
          <p className="rounded-3xl bg-neutral-50 p-6 text-neutral-500">
            No campaigns yet — analytics appear here once a paid, approved
            campaign starts recording real impressions.
          </p>)}
      </section>
    </main>
  );
}
export default function P() { return <Protected><Inner /></Protected>; }
