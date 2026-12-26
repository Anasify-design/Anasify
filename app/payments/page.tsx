"use client";
// Payment history: the caller's own transactions (RLS enforced).
import { useEffect, useState } from "react";
import Link from "next/link";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import { downloadCsv, usd } from "@/lib/marketing";
import { StatusBadge } from "@/components/marketing";

interface Tx {
  id: string; provider: string; provider_ref: string;
  amount_usd: number; refunded_amount_usd: number; currency: string;
  status: string; campaign_id: string | null; created_at: string;
  completed_at: string | null;
  campaigns?: { name: string | null } | null;
}

function Inner() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Tx[]>([]);
  useEffect(() => {
    if (!user) return;
    supabase.from("payment_transactions")
      .select("id,provider,provider_ref,amount_usd,refunded_amount_usd,currency,status,campaign_id,created_at,completed_at, campaigns(name)")
      .eq("user_id", user.id).order("created_at", { ascending: false })
      .then(({ data }) => setRows((data || []) as unknown as Tx[]));
  }, [user]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-64 flex-1">
          <h1 className="text-4xl font-extrabold">Payment History</h1>
          <p className="mt-2 text-neutral-500">
            Every Stripe / PayPal payment attempt on your account, in USD.
          </p>
        </div>
        {rows.length > 0 && (
          <button className="btn-grey" onClick={() => downloadCsv(
            "anasify-payments.csv",
            [["Date", "Provider", "Reference", "Campaign", "Amount USD",
              "Refunded USD", "Status"],
             ...rows.map((r) => [r.created_at, r.provider, r.provider_ref,
               r.campaigns?.name || r.campaign_id || "",
               Number(r.amount_usd).toFixed(2),
               Number(r.refunded_amount_usd).toFixed(2), r.status])])}>
            ⬇ CSV</button>)}
      </div>
      <div className="mt-8 grid gap-3">
        {rows.map((r) => (
          <article key={r.id}
            className="flex flex-wrap items-center gap-4 rounded-3xl border p-5">
            <span className="text-3xl">{r.provider === "stripe" ? "💳" : "🅿️"}</span>
            <div className="min-w-0 flex-1">
              <b className="block truncate">
                {r.campaigns?.name || "Campaign payment"}</b>
              <span className="block truncate text-sm text-neutral-500">
                {r.provider} · {r.provider_ref} ·{" "}
                {new Date(r.created_at).toLocaleString()}
              </span>
              {Number(r.refunded_amount_usd) > 0 &&
                <span className="block text-sm font-semibold text-red-600">
                  Refunded {usd(r.refunded_amount_usd)}</span>}
            </div>
            <b>{usd(r.amount_usd)}</b>
            <StatusBadge status={r.status} />
          </article>
        ))}
        {rows.length === 0 && (
          <p className="rounded-3xl bg-neutral-50 p-6 text-neutral-500">
            No payments yet. Payments appear here when you pay for a
            campaign from the <Link className="font-bold text-brand" href="/business">
            Business Dashboard</Link>.
          </p>)}
      </div>
    </main>
  );
}
export default function P() { return <Protected><Inner /></Protected>; }
