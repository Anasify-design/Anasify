"use client";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Protected from "@/components/Protected";

function Inner() {
  const campaign = useSearchParams().get("campaign");
  return (
    <main className="mx-auto max-w-xl px-4 py-16 text-center">
      <span className="text-6xl">↩️</span>
      <h1 className="mt-4 text-4xl font-extrabold">Payment cancelled</h1>
      <p className="mt-3 text-neutral-600">
        No payment was taken. Your campaign is still saved as
        pending payment — you can pay it whenever you are ready.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        {campaign &&
          <Link href={`/checkout/${campaign}`} className="btn-red">Try payment again</Link>}
        <Link href="/business" className="btn-grey">Business Dashboard</Link>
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
