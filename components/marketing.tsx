"use client";
import { useEffect, useRef } from "react";
import PinCard from "./PinCard";
import {
  recordAdEvent, statusClasses, statusLabel,
  type Placement, type SponsoredPin,
} from "@/lib/marketing";

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`chip capitalize ${statusClasses(status)}`}>
      {statusLabel(status)}
    </span>
  );
}

// A sponsored pin in a feed: clearly labelled, records ONE real
// impression when it actually becomes visible, and a click when
// the pin is opened. Dedupe happens server-side + in the DB.
export function SponsoredCard({ item, placement }: {
  item: SponsoredPin; placement: Placement;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !seen.current) {
        seen.current = true;
        recordAdEvent("impression", item.campaign.id, placement);
        io.disconnect();
      }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [item.campaign.id, placement]);

  return (
    <div ref={ref} className="break-inside-avoid"
      onClickCapture={(e) => {
        const a = (e.target as HTMLElement).closest("a");
        if (a && a.getAttribute("href")?.startsWith(`/pin/${item.pin.id}`)) {
          recordAdEvent("click", item.campaign.id, placement);
          try {
            sessionStorage.setItem("anasify-ad-campaign", item.campaign.id);
          } catch { /* private mode */ }
        }
      }}>
      <PinCard pin={item.pin} />
      <p className="-mt-2 px-1 pb-3 text-[11px] font-bold text-neutral-400">
        SPONSORED{item.campaign.destination_url ? " · Paid promotion" : ""}
      </p>
    </div>
  );
}

// Simple dependency-free bar chart (real numbers only).
export function BarChart({ labels, series }: {
  labels: string[];
  series: { name: string; values: number[]; className: string }[];
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  return (
    <div>
      <div className="flex flex-wrap gap-4 text-xs font-bold text-neutral-500">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className={`inline-block h-3 w-3 rounded ${s.className}`} />{s.name}
          </span>
        ))}
      </div>
      <div className="mt-3 flex h-36 items-end gap-1" role="img"
        aria-label={series.map((s) =>
          `${s.name}: ${s.values.join(", ")}`).join(". ")}>
        {labels.map((label, i) => (
          <div key={label + i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex h-28 w-full items-end justify-center gap-0.5">
              {series.map((s) => (
                <div key={s.name} title={`${label} · ${s.name}: ${s.values[i]}`}
                  className={`w-full max-w-3 rounded-t ${s.className}`}
                  style={{ height: `${Math.max(2, (s.values[i] / max) * 100)}%` }} />
              ))}
            </div>
            <span className="w-full truncate text-center text-[10px] text-neutral-400">
              {i % 2 === 0 ? label : ""}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StatCard({ label, value, sub }: {
  label: string; value: string; sub?: string;
}) {
  return (
    <div className="rounded-3xl bg-neutral-50 p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-neutral-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
      {sub && <p className="mt-1 text-xs text-neutral-500">{sub}</p>}
    </div>
  );
}
