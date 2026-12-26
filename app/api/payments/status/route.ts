import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

// Real payment status from the database for the success page.
// The browser redirect alone never proves payment — this does,
// because rows only become "completed" via verified webhooks /
// confirmed captures.
export async function GET(req: NextRequest) {
  const { client, user } = await requireUser(req.headers.get("authorization"));
  if (!client || !user)
    return NextResponse.json({ error: "Log in first." }, { status: 401 });
  const provider = req.nextUrl.searchParams.get("provider") || "";
  const ref = req.nextUrl.searchParams.get("ref") || "";
  let query = client.from("payment_transactions")
    .select("id,provider,provider_ref,amount_usd,currency,status,campaign_id,created_at,completed_at")
    .eq("user_id", user.id).order("created_at", { ascending: false }).limit(1);
  if (provider) query = query.eq("provider", provider);
  if (ref) query = query.eq("provider_ref", ref);
  const { data } = await query.maybeSingle();
  if (!data) return NextResponse.json({ status: "not_found" });
  let campaignStatus: string | null = null;
  if (data.campaign_id) {
    const { data: c } = await client.from("campaigns")
      .select("status,payment_status").eq("id", data.campaign_id).maybeSingle();
    campaignStatus = c ? `${c.status} / ${c.payment_status}` : null;
  }
  return NextResponse.json({ ...data, campaignStatus });
}
