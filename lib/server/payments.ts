// Server-only payment provider plumbing: Stripe Checkout +
// PayPal Orders (REST via fetch, no SDK). Everything here is inert
// until the owner sets real credentials in Vercel env vars:
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
//   PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID,
//   PAYPAL_ENV=sandbox|live
// With no keys, `configured` is false and checkout routes return an
// honest "not connected" error. Nothing here ever marks a payment
// as paid — that happens only in webhook/capture handlers after
// provider verification (see lib/server/fulfill.ts).
import Stripe from "stripe";

export const stripeSecret = process.env.STRIPE_SECRET_KEY || "";
export const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET || "";
export const paypalClientId = process.env.PAYPAL_CLIENT_ID || "";
export const paypalSecret = process.env.PAYPAL_CLIENT_SECRET || "";
export const paypalWebhookId = process.env.PAYPAL_WEBHOOK_ID || "";
export const paypalEnv = (process.env.PAYPAL_ENV || "sandbox").toLowerCase();

export const stripeConfigured = Boolean(stripeSecret);
export const paypalConfigured = Boolean(paypalClientId && paypalSecret);
export const stripeTestMode = stripeSecret.startsWith("sk_test_");
export const paypalSandbox = paypalEnv !== "live";

let stripeInstance: Stripe | null = null;
export function stripe(): Stripe | null {
  if (!stripeConfigured) return null;
  if (!stripeInstance) stripeInstance = new Stripe(stripeSecret);
  return stripeInstance;
}

export const paypalBase = () =>
  paypalSandbox
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";

export async function paypalAccessToken(): Promise<string | null> {
  if (!paypalConfigured) return null;
  const res = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization:
        "Basic " + Buffer.from(`${paypalClientId}:${paypalSecret}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => ({}));
  return data.access_token || null;
}

export async function paypalFetch(
  path: string, init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: any }> {
  const token = await paypalAccessToken();
  if (!token) return { ok: false, status: 503, data: { error: "paypal_not_configured" } };
  const res = await fetch(`${paypalBase()}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Public, secret-free configuration status for the checkout UI.
export function paymentConfig() {
  return {
    stripe: { configured: stripeConfigured, testMode: stripeConfigured ? stripeTestMode : null },
    paypal: { configured: paypalConfigured, sandbox: paypalConfigured ? paypalSandbox : null },
    currency: "USD",
  };
}
