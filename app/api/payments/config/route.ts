import { NextResponse } from "next/server";
import { paymentConfig } from "@/lib/server/payments";

export const dynamic = "force-dynamic";

// Public status only — booleans, never keys. The checkout UI uses
// this to honestly show "payment not connected yet" until the
// owner configures Stripe/PayPal credentials.
export async function GET() {
  return NextResponse.json(paymentConfig());
}
