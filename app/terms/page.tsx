import Link from "next/link";
export const metadata={title:"Terms of Service"};
export default function Terms(){return <main className="mx-auto max-w-3xl px-5 py-14">
 <h1 className="text-4xl font-extrabold">Terms of Service</h1>
 <p className="mt-2 text-sm text-neutral-500">Last updated: 26 December 2026</p>
 <div className="mt-8 grid gap-6 leading-relaxed text-neutral-700">
 <section><h2 className="text-xl font-extrabold text-ink">Using Anasify</h2>
 <p className="mt-2">By creating an account or using Anasify you agree to these terms. You must be at least 13 years old. Keep your password safe — you are responsible for activity on your account.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Your content</h2>
 <p className="mt-2">You keep ownership of the pins and images you upload. By posting a public pin you give Anasify permission to display it on the service so other people can discover and save it. Only upload content you have the right to share.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Rules</h2>
 <ul className="mt-2 list-disc pl-6">
  <li>No illegal, hateful, harassing or sexually explicit content.</li>
  <li>No spam, scams, misleading affiliate links or fake engagement.</li>
  <li>Do not upload other people&apos;s private information or images without permission.</li>
  <li>Do not try to access other users&apos; accounts or private content.</li></ul>
 <p className="mt-2">We may remove content or accounts that break these rules.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Premium and Business</h2>
 <p className="mt-2">Anasify Premium (Rs 499/month or Rs 3,999/year) and Business Promotion campaigns are described on their pages. Payments are only charged through a connected payment provider; until checkout is live, no money is charged and campaigns stay in “pending payment” status. Sponsored content is always labelled.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Advertising</h2>
 <p className="mt-2">Advertisers may promote their own public pins as sponsored pins, posts or products. Every advertisement is labelled “Sponsored”. Campaigns are reviewed before serving and may be rejected or suspended if they break these terms or mislead users. Pricing is CPM (per 1,000 recorded impressions) in USD as shown on the Advertise page; spend is counted from recorded impressions and stops at the campaign budget. Estimated reach is an estimate based on pricing only — impressions, clicks and conversions are never guaranteed. Click fraud, self-clicking and artificial engagement are prohibited and such events are filtered out.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Advertising payments and refunds</h2>
 <p className="mt-2">Campaign payments are taken in USD through Stripe Checkout or PayPal. A campaign becomes paid only when the provider confirms payment to Anasify. If a paid campaign is rejected in review, or cannot serve for a reason on our side, the unused amount is refundable to the original payment method. For a campaign that has partly served, refunds cover the unspent budget. Refunds are processed through the original provider and may take several business days to appear. Chargebacks or reversed payments stop the related campaign.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Affiliate disclosure</h2>
 <p className="mt-2">Creators may add affiliate links to pins. Such links are disclosed on the pin, and the creator may earn a commission at no extra cost to the buyer. Commissions are recorded only after merchant verification; Anasify does not guarantee affiliate earnings. Misleading affiliate links are prohibited.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Availability</h2>
 <p className="mt-2">Anasify is provided “as is”. We work to keep it available and your data safe, but we cannot guarantee uninterrupted service.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Contact</h2>
 <p className="mt-2">Questions about these terms? Use the <Link className="font-bold text-brand" href="/contact">Contact page</Link>.</p></section>
 </div></main>}
