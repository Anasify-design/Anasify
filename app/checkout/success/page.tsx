"use client";
// Return page after Stripe/PayPal. Shows the REAL status from the
// database — the redirect itself never proves payment. For PayPal
// it first asks the server to capture the approved order.
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Protected from "@/components/Protected";
import { supabase } from "@/lib/supabase";
import { usd } from "@/lib/marketing";
import { StatusBadge } from "@/components/marketing";

function Inner() {
  const params = useSearchParams();
  const provider = params.get("provider") || "";
  const ref = params.get("ref") || params.get("token") || "";
  const [state, setState] = useState<any>(null);
  const [note, setNote] = useState("Checking payment status…");

  useEffect(() => {
    (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const auth = { Authorization: `Bearer ${session?.access_token}` };
      if (provider === "paypal" && ref) {
        setNote("Confirming your PayPal payment…");
        await fetch("/api/payments/paypal/capture", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...auth },
          body: JSON.stringify({ orderId: ref }),
        }).catch(() => null);
      }
      // Poll briefly: Stripe confirmation arrives by webhook.
      for (let i = 0; i < 6; i++) {
        const res = await fetch(
          `/api/payments/status?provider=${provider}&ref=${encodeURIComponent(ref)}`,
          { headers: auth }).catch(() => null);
        const data = res ? await res.json().catch(() => null) : null;
        if (data) {
          setState(data);
          if (data.status === "completed" || data.status === "failed") break;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
      setNote("");
    })();
  }, [provider, ref]);

  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <span className="text-6xl">{state?.status === "completed" ? "🎉" : "⏳"}</span>
      <h1 className="mt-4 text-4xl font-extrabold">
        {state?.status === "completed" ? "Payment confirmed"
          : state?.status === "failed" ? "Payment failed"
          : "Payment status"}
      </h1>
      {note && <p className="mt-3 text-neutral-500">{note}</p>}
      {state && state.status !== "not_found" && (
        <div className="mt-6 grid gap-2 rounded-[28px] bg-neutral-50 p-6 text-left">
          <p className="flex justify-between"><span>Provider</span>
            <b className="capitalize">{state.provider}</b></p>
          <p className="flex justify-between"><span>Amount</span>
            <b>{usd(state.amount_usd)} {state.currency}</b></p>
          <p className="flex items-center justify-between"><span>Status</span>
            <StatusBadge status={state.status} /></p>
          {state.campaignStatus &&
            <p className="flex justify-between"><span>Campaign</span>
              <b>{state.campaignStatus}</b></p>}
        </div>)}
      {state?.status === "completed" && (
        <p className="mt-4 text-neutral-600">
          Thank you! Your campaign now goes to admin review and starts
          serving once approved, inside its dates.
        </p>)}
      {state && state.status !== "completed" && !note && (
        <p className="mt-4 text-neutral-600">
          We have not received a confirmed payment yet. If you completed
          payment, wait a minute and check your payment history — the
          provider confirmation can take a short while. You will never be
          charged twice for the same campaign.
        </p>)}
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/business" className="btn-red">Business Dashboard</Link>
        <Link href="/payments" className="btn-grey">Payment history</Link>
      </div>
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
