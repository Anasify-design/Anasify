// Server-only Supabase clients. Never import this file from a
// client component: it reads SUPABASE_SERVICE_ROLE_KEY, which must
// exist only in Vercel environment variables (never NEXT_PUBLIC_*,
// never in code, never in chat).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export const supabaseConfigured = Boolean(
  url && anon && !url.includes("YOUR-PROJECT") && !anon.includes("YOUR-ANON"),
);

// Client acting as the caller (anon key + their access token).
// RLS decides what it can see/do — same model as the download route.
export function userClient(authHeader: string | null): SupabaseClient | null {
  if (!supabaseConfigured) return null;
  return createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: authHeader ? { headers: { Authorization: authHeader } } : undefined,
  });
}

// Service-role client: bypasses RLS. Used ONLY by payment routes
// after a verified webhook/capture, to write payment_transactions
// and flip campaign payment_status. Null when the key is not set —
// payment routes then refuse to run rather than fake anything.
export function adminClient(): SupabaseClient | null {
  if (!supabaseConfigured || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function requireUser(authHeader: string | null) {
  const client = userClient(authHeader);
  if (!client || !authHeader) return { client, user: null };
  const { data } = await client.auth.getUser();
  return { client, user: data?.user || null };
}

export const siteUrl = () =>
  (process.env.NEXT_PUBLIC_SITE_URL || "https://anasify-orpin.vercel.app")
    .replace(/\/$/, "");
