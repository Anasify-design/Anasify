"use client";
// Affiliate dashboard: programs, tracked clicks, referral links and
// commission RECORDS. Commissions are only ever recorded by an
// admin after verification outside Anasify — never claimed here.
import { useCallback, useEffect, useState } from "react";
import Protected from "@/components/Protected";
import { useAuth } from "@/components/AuthProvider";
import { supabase } from "@/lib/supabase";
import { downloadCsv, loadSettings, usd } from "@/lib/marketing";
import { StatCard, StatusBadge } from "@/components/marketing";

interface Program {
  id: string; name: string; merchant: string | null;
  base_url: string | null; commission_percent: number; status: string;
}
interface Commission {
  id: string; amount_usd: number; commission_percent: number | null;
  status: string; note: string | null; created_at: string;
}

function Inner() {
  const { user, profile } = useAuth();
  const [programs, setPrograms] = useState<Program[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [clicks, setClicks] = useState(0);
  const [referralClicks, setReferralClicks] = useState(0);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    name: "", merchant: "", base_url: "", commission_percent: 10,
  });

  const load = useCallback(async () => {
    if (!user) return;
    const [p, c, clicksRes, refRes] = await Promise.all([
      supabase.from("affiliate_programs").select("*")
        .eq("owner_id", user.id).order("created_at", { ascending: false }),
      supabase.from("affiliate_commissions")
        .select("id,amount_usd,commission_percent,status,note,created_at")
        .eq("beneficiary_id", user.id).order("created_at", { ascending: false }),
      supabase.from("affiliate_clicks")
        .select("id", { count: "exact", head: true })
        .in("program_id", ["00000000-0000-0000-0000-000000000000"]),
      profile?.username
        ? supabase.from("affiliate_clicks")
            .select("id", { count: "exact", head: true })
            .eq("referral_code", profile.username)
        : Promise.resolve({ count: 0 }),
    ]);
    const progs = (p.data || []) as Program[];
    setPrograms(progs);
    setCommissions((c.data || []) as Commission[]);
    setReferralClicks(refRes.count || 0);
    if (progs.length) {
      const { count } = await supabase.from("affiliate_clicks")
        .select("id", { count: "exact", head: true })
        .in("program_id", progs.map((x) => x.id));
      setClicks(count || 0);
    } else setClicks(clicksRes.count || 0);
  }, [user, profile?.username]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    loadSettings().then((s) =>
      setForm((f) => ({ ...f, commission_percent: s.affiliate_commission_percent })));
  }, []);

  const verified = commissions
    .filter((c) => ["verified", "paid"].includes(c.status))
    .reduce((n, c) => n + Number(c.amount_usd), 0);
  const pending = commissions
    .filter((c) => c.status === "pending")
    .reduce((n, c) => n + Number(c.amount_usd), 0);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-4xl font-extrabold">Affiliate Dashboard</h1>
      <p className="mt-2 text-neutral-500">
        Add affiliate links to your pins (always disclosed to viewers),
        track clicks, and see commission records. A commission counts as
        earned only after it is verified and recorded by the admin.
      </p>

      <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Programs" value={String(programs.length)} />
        <StatCard label="Tracked clicks" value={clicks.toLocaleString()} />
        <StatCard label="Referral clicks" value={referralClicks.toLocaleString()}
          sub={profile ? `?ref=${profile.username}` : undefined} />
        <StatCard label="Verified commissions" value={usd(verified)}
          sub={`${usd(pending)} pending verification`} />
      </section>

      {profile && (
        <section className="mt-6 rounded-[28px] bg-neutral-50 p-6">
          <h2 className="text-xl font-extrabold">Your referral link</h2>
          <p className="mt-2 break-all text-sm text-neutral-600">
            {typeof location !== "undefined" ? location.origin : ""}/{profile.username}
            ?ref={profile.username}
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            Add <code>?ref={profile.username}</code> to any pin link you share;
            affiliate clicks from it are tracked as your referrals.
          </p>
          <button className="btn-grey mt-3 !py-2 text-sm" onClick={async () => {
            await navigator.clipboard.writeText(
              `${location.origin}/${profile.username}?ref=${profile.username}`);
            setMsg("Referral link copied ✓");
          }}>Copy referral link</button>
        </section>
      )}

      <form className="mt-6 grid gap-3 rounded-[28px] bg-neutral-50 p-6"
        onSubmit={async (e) => {
          e.preventDefault(); if (!user) return;
          if (form.base_url && !form.base_url.startsWith("https://")) {
            setMsg("Program link must start with https://"); return;
          }
          const { error } = await supabase.from("affiliate_programs").insert({
            owner_id: user.id, name: form.name.trim(),
            merchant: form.merchant.trim() || null,
            base_url: form.base_url.trim() || null,
            commission_percent: form.commission_percent,
          });
          setMsg(error ? error.message : "Affiliate program saved ✓");
          if (!error) setForm({ ...form, name: "", merchant: "", base_url: "" });
          load();
        }}>
        <h2 className="text-xl font-extrabold">Add affiliate program</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" required placeholder="Program name"
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className="input" placeholder="Merchant"
            value={form.merchant}
            onChange={(e) => setForm({ ...form, merchant: e.target.value })} />
          <input className="input" placeholder="Program link (https://…)"
            value={form.base_url}
            onChange={(e) => setForm({ ...form, base_url: e.target.value })} />
          <label className="font-bold">Commission %
            <input className="input mt-1" type="number" min={0} max={100} step="0.1"
              value={form.commission_percent}
              onChange={(e) => setForm({ ...form, commission_percent: +e.target.value })} />
          </label>
        </div>
        <button className="btn-red justify-self-start">Save program</button>
      </form>
      {msg && <p className="mt-3 text-sm font-semibold text-brand">{msg}</p>}

      <h2 className="mt-10 text-2xl font-extrabold">Your programs</h2>
      <div className="mt-4 grid gap-3">
        {programs.map((p) => (
          <article key={p.id} className="flex flex-wrap items-center gap-3 rounded-3xl border p-4">
            <div className="min-w-0 flex-1">
              <b className="block truncate">{p.name}</b>
              <span className="block truncate text-sm text-neutral-500">
                {p.merchant || "—"} · {p.commission_percent}% commission
                {p.base_url ? ` · ${p.base_url}` : ""}
              </span>
            </div>
            <StatusBadge status={p.status} />
            <button className="btn-grey !px-4 !py-2 text-sm" onClick={async () => {
              await supabase.from("affiliate_programs")
                .update({ status: p.status === "active" ? "paused" : "active" })
                .eq("id", p.id);
              load();
            }}>{p.status === "active" ? "Pause" : "Resume"}</button>
            <button className="btn-grey !px-4 !py-2 text-sm !text-red-600"
              onClick={async () => {
                if (!confirm("Delete this program?")) return;
                await supabase.from("affiliate_programs").delete().eq("id", p.id);
                load();
              }}>Delete</button>
          </article>
        ))}
        {programs.length === 0 &&
          <p className="text-neutral-400">No affiliate programs yet.</p>}
      </div>

      <div className="mt-10 flex items-center gap-3">
        <h2 className="flex-1 text-2xl font-extrabold">Commission records</h2>
        {commissions.length > 0 && (
          <button className="btn-grey !py-2 text-sm" onClick={() => downloadCsv(
            "anasify-commissions.csv",
            [["Date", "Amount USD", "Commission %", "Status", "Note"],
             ...commissions.map((c) => [c.created_at,
               Number(c.amount_usd).toFixed(2), c.commission_percent ?? "",
               c.status, c.note || ""])])}>⬇ CSV</button>)}
      </div>
      <div className="mt-4 grid gap-3">
        {commissions.map((c) => (
          <article key={c.id} className="flex flex-wrap items-center gap-3 rounded-3xl border p-4">
            <div className="min-w-0 flex-1">
              <b>{usd(c.amount_usd)}</b>
              <span className="block text-sm text-neutral-500">
                {new Date(c.created_at).toLocaleDateString()}
                {c.commission_percent != null && ` · ${c.commission_percent}%`}
                {c.note && ` · ${c.note}`}
              </span>
            </div>
            <StatusBadge status={c.status} />
          </article>
        ))}
        {commissions.length === 0 && (
          <p className="rounded-3xl bg-neutral-50 p-6 text-neutral-500">
            No commission records yet. When a merchant verifies a commission,
            the admin records it here — Anasify never invents earnings.
          </p>)}
      </div>
    </main>
  );
}
export default function P() { return <Protected><Inner /></Protected>; }
