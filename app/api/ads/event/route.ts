import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { userClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

// Records ONE real ad event (impression / click / conversion).
// Anti-fraud layers:
//  1. dedupe_key unique in DB: impressions count at most once per
//     campaign+session per hour; clicks/conversions once per day.
//  2. DB guard trigger drops events for non-live campaigns and
//     owner self-events, and enforces daily/total budget caps.
//  3. viewer_id comes from the caller's token, never the body.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const type = String(body.type || "");
  const campaignId = String(body.campaignId || "");
  const sessionId = String(body.sessionId || "").slice(0, 80);
  const placement = ["feed", "explore", "search", "category", "recommendations"]
    .includes(body.placement) ? body.placement : "feed";
  if (!["impression", "click", "conversion"].includes(type) ||
      !/^[0-9a-f-]{36}$/i.test(campaignId) || sessionId.length < 8) {
    return NextResponse.json({ error: "Invalid event." }, { status: 400 });
  }
  const client = userClient(req.headers.get("authorization"));
  if (!client) return NextResponse.json({ ok: false }, { status: 503 });

  const { data: campaign } = await client.from("campaigns")
    .select("id,pin_id").eq("id", campaignId).maybeSingle();
  if (!campaign) return NextResponse.json({ ok: false, counted: false });

  let viewerId: string | null = null;
  if (req.headers.get("authorization")) {
    const { data } = await client.auth.getUser();
    viewerId = data?.user?.id || null;
  }

  const now = new Date();
  const bucket = type === "impression"
    ? now.toISOString().slice(0, 13)              // per hour
    : now.toISOString().slice(0, 10);             // per day
  const conversionType = ["save", "like", "follow", "shop_click", "destination_click"]
    .includes(body.conversionType) ? body.conversionType : "destination_click";
  const dedupeKey = createHash("sha256")
    .update(`${type}:${campaignId}:${sessionId}:${bucket}` +
            (type === "conversion" ? `:${conversionType}` : ""))
    .digest("hex");

  const table = type === "impression" ? "ad_impressions"
    : type === "click" ? "ad_clicks" : "ad_conversions";
  const row: Record<string, unknown> = {
    campaign_id: campaignId, pin_id: campaign.pin_id,
    viewer_id: viewerId, session_id: sessionId,
    placement, dedupe_key: dedupeKey,
  };
  if (type === "conversion") row.conversion_type = conversionType;

  // ignoreDuplicates: a repeat event is a no-op, not an error.
  const { error } = await client.from(table)
    .upsert(row, { onConflict: "dedupe_key", ignoreDuplicates: true });
  return NextResponse.json({ ok: !error, counted: !error });
}
