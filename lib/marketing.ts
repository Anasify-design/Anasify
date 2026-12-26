"use client";
// Shared marketing helpers: types, pricing/settings, sponsored-pin
// serving, and real-event recording (impressions/clicks/conversions).
//
// Honesty rules baked in here:
//  * Analytics come only from recorded ad_impressions / ad_clicks /
//    ad_conversions rows. Nothing is estimated or invented.
//  * "Estimated reach" is budget ÷ CPM pricing arithmetic, always
//    labelled an estimate, never a guarantee.
//  * Events are recorded through /api/ads/event, which dedupes by
//    session; the database guard trigger drops invalid/self events.
import { supabase, isConfigured } from "./supabase";
import type { Pin } from "./types";

export type CampaignType =
  | "promoted_pin" | "sponsored_pin" | "sponsored_post" | "sponsored_product";
export type CampaignStatus =
  | "pending_payment" | "pending_review" | "approved" | "active" | "paused"
  | "stopped" | "rejected" | "suspended" | "completed";

export interface Campaign {
  id: string; owner_id: string; advertiser_id: string | null; pin_id: string;
  name: string | null; campaign_type: CampaignType; goal: string;
  audience: string | null; destination_url: string | null;
  currency: string; budget_usd: number; daily_budget_usd: number | null;
  budget_pkr: number; duration_days: number;
  start_date: string | null; end_date: string | null;
  target_countries: string[]; target_categories: string[];
  status: CampaignStatus; review_status: "pending" | "approved" | "rejected";
  payment_status: "unpaid" | "paid" | "partially_refunded" | "refunded" | "failed";
  paid_amount_usd: number; spent_usd: number; rejection_reason: string | null;
  approved_at: string | null; created_at: string; updated_at: string;
  pins?: { title: string; image_url: string } | null;
}

export interface AdSettings {
  min_budget_usd: number; max_daily_budget_usd: number; max_duration_days: number;
  cpm_usd: number; platform_fee_percent: number;
  affiliate_commission_percent: number; ad_frequency: number;
}
export const DEFAULT_SETTINGS: AdSettings = {
  min_budget_usd: 5, max_daily_budget_usd: 1000, max_duration_days: 90,
  cpm_usd: 2, platform_fee_percent: 0, affiliate_commission_percent: 10,
  ad_frequency: 8,
};

export const CAMPAIGN_SELECT =
  "id,owner_id,advertiser_id,pin_id,name,campaign_type,goal,audience,destination_url," +
  "currency,budget_usd,daily_budget_usd,budget_pkr,duration_days,start_date,end_date," +
  "target_countries,target_categories,status,review_status,payment_status," +
  "paid_amount_usd,spent_usd,rejection_reason,approved_at,created_at,updated_at";

export async function loadSettings(): Promise<AdSettings> {
  if (!isConfigured) return DEFAULT_SETTINGS;
  const { data } = await supabase
    .from("advertising_settings")
    .select("min_budget_usd,max_daily_budget_usd,max_duration_days,cpm_usd,platform_fee_percent,affiliate_commission_percent,ad_frequency")
    .eq("id", 1).maybeSingle();
  return data ? { ...DEFAULT_SETTINGS, ...(data as AdSettings) } : DEFAULT_SETTINGS;
}

export const usd = (n: number | null | undefined) =>
  "$" + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const statusLabel = (s: string) => s.replaceAll("_", " ");
export function statusClasses(s: string): string {
  if (["active", "approved", "completed", "paid", "verified"].includes(s))
    return "bg-green-50 text-green-700";
  if (["pending_payment", "pending_review", "pending", "paused"].includes(s))
    return "bg-amber-50 text-amber-700";
  if (["rejected", "suspended", "failed", "refunded"].includes(s))
    return "bg-red-50 text-red-700";
  return "bg-neutral-100 text-neutral-600";
}

// Estimated impressions a budget buys at the current CPM price.
// This is pricing arithmetic only — actual delivery depends on
// real traffic and is never guaranteed.
export function estimatedImpressions(budgetUsd: number, cpmUsd: number): number {
  if (!budgetUsd || !cpmUsd) return 0;
  return Math.floor((budgetUsd / cpmUsd) * 1000);
}

// Anonymous per-browser session id for event dedupe (not a tracker:
// it never leaves Anasify and holds no personal data).
export function adSessionId(): string {
  try {
    let id = localStorage.getItem("anasify-ad-session");
    if (!id) {
      id = "s-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("anasify-ad-session", id);
    }
    return id;
  } catch {
    return "s-anonymous-session";
  }
}

export type AdEventType = "impression" | "click" | "conversion";
export type Placement = "feed" | "explore" | "search" | "category" | "recommendations";

// Fire-and-forget real-event recording. The server dedupes and the
// database guard drops invalid or owner self-events.
export async function recordAdEvent(
  type: AdEventType, campaignId: string, placement: Placement,
  conversionType?: string,
): Promise<void> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    await fetch("/api/ads/event", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
      },
      body: JSON.stringify({
        type, campaignId, placement, conversionType,
        sessionId: adSessionId(),
      }),
      keepalive: true,
    });
  } catch { /* analytics must never break the feed */ }
}

export interface SponsoredPin { campaign: Campaign; pin: Pin }

// Fetch currently-live sponsored pins for a placement. RLS already
// restricts campaign rows to active+approved+paid+in-date+budget-left;
// category targeting is applied here. Country targeting uses the
// browser locale region as a weak, privacy-friendly signal —
// campaigns with no countries target everyone.
export async function loadSponsored(
  placement: Placement, category?: string, limit = 6,
): Promise<SponsoredPin[]> {
  if (!isConfigured) return [];
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from("campaigns")
    .select(`${CAMPAIGN_SELECT}, pins!inner(id,author_id,title,description,image_url,image_path,image_bucket,category,tags,is_public,is_sponsored,affiliate_url,affiliate_price,affiliate_merchant,created_at, profiles:author_id(id,username,display_name,avatar_url,is_premium), likes(count), comments(count))`)
    .eq("status", "active").eq("review_status", "approved")
    .eq("payment_status", "paid")
    .or(`start_date.is.null,start_date.lte.${today}`)
    .or(`end_date.is.null,end_date.gte.${today}`)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error || !data) return [];
  const region = (navigator.language || "").split("-")[1]?.toUpperCase() || "";
  const rows = (data as any[])
    .filter((c) => Number(c.spent_usd) < Number(c.budget_usd))
    .filter((c) => !c.target_categories?.length ||
      (category && category !== "all" && c.target_categories.includes(category)) ||
      placement === "feed")
    .filter((c) => !c.target_countries?.length || !region ||
      c.target_countries.includes(region))
    .filter((c) => c.pins && c.pins.is_public);
  // Rotate so the same advertiser is not always first.
  const shuffled = rows.sort(() => Math.random() - 0.5).slice(0, limit);
  return shuffled.map((c) => {
    const { pins, ...campaign } = c;
    return { campaign: campaign as Campaign, pin: { ...pins, is_sponsored: true } as Pin };
  });
}

export interface CampaignStats {
  impressions: number; clicks: number; conversions: number;
  uniqueSessions: number; ctr: number;
}

// Real recorded-event counts for the caller's own campaigns
// (RLS: campaign owner or admin only).
export async function loadCampaignStats(
  campaignIds: string[],
): Promise<Record<string, CampaignStats>> {
  const out: Record<string, CampaignStats> = {};
  for (const id of campaignIds)
    out[id] = { impressions: 0, clicks: 0, conversions: 0, uniqueSessions: 0, ctr: 0 };
  if (!campaignIds.length || !isConfigured) return out;
  const [imp, clk, conv] = await Promise.all([
    supabase.from("ad_impressions").select("campaign_id,session_id").in("campaign_id", campaignIds).limit(10000),
    supabase.from("ad_clicks").select("campaign_id").in("campaign_id", campaignIds).limit(10000),
    supabase.from("ad_conversions").select("campaign_id").in("campaign_id", campaignIds).limit(10000),
  ]);
  const sessions: Record<string, Set<string>> = {};
  for (const r of imp.data || []) {
    if (!out[r.campaign_id]) continue;
    out[r.campaign_id].impressions++;
    (sessions[r.campaign_id] ||= new Set()).add(r.session_id);
  }
  for (const r of clk.data || []) if (out[r.campaign_id]) out[r.campaign_id].clicks++;
  for (const r of conv.data || []) if (out[r.campaign_id]) out[r.campaign_id].conversions++;
  for (const id of campaignIds) {
    out[id].uniqueSessions = sessions[id]?.size || 0;
    out[id].ctr = out[id].impressions
      ? (out[id].clicks / out[id].impressions) * 100 : 0;
  }
  return out;
}

// Daily buckets (last N days) of real impressions/clicks for charts.
export async function loadDailySeries(campaignIds: string[], days = 14) {
  const labels: string[] = []; const imp: number[] = []; const clk: number[] = [];
  const since = new Date(); since.setDate(since.getDate() - (days - 1));
  since.setHours(0, 0, 0, 0);
  for (let i = 0; i < days; i++) {
    const d = new Date(since); d.setDate(since.getDate() + i);
    labels.push(d.toLocaleDateString(undefined, { month: "short", day: "numeric" }));
    imp.push(0); clk.push(0);
  }
  if (!campaignIds.length || !isConfigured) return { labels, imp, clk };
  const [a, b] = await Promise.all([
    supabase.from("ad_impressions").select("created_at").in("campaign_id", campaignIds)
      .gte("created_at", since.toISOString()).limit(10000),
    supabase.from("ad_clicks").select("created_at").in("campaign_id", campaignIds)
      .gte("created_at", since.toISOString()).limit(10000),
  ]);
  const bucket = (rows: any[] | null, arr: number[]) => {
    for (const r of rows || []) {
      const i = Math.floor((new Date(r.created_at).getTime() - since.getTime()) / 86400000);
      if (i >= 0 && i < days) arr[i]++;
    }
  };
  bucket(a.data, imp); bucket(b.data, clk);
  return { labels, imp, clk };
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a);
  a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const COUNTRIES: [string, string][] = [
  ["US", "United States"], ["GB", "United Kingdom"], ["CA", "Canada"],
  ["AU", "Australia"], ["PK", "Pakistan"], ["IN", "India"], ["AE", "UAE"],
  ["SA", "Saudi Arabia"], ["DE", "Germany"], ["FR", "France"], ["ES", "Spain"],
  ["IT", "Italy"], ["NL", "Netherlands"], ["BR", "Brazil"], ["MX", "Mexico"],
  ["JP", "Japan"], ["KR", "South Korea"], ["ID", "Indonesia"], ["TR", "Türkiye"],
  ["ZA", "South Africa"], ["NG", "Nigeria"], ["EG", "Egypt"], ["BD", "Bangladesh"],
];
