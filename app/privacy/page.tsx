import Link from "next/link";
export const metadata={title:"Privacy Policy"};
export default function Privacy(){return <main className="mx-auto max-w-3xl px-5 py-14">
 <h1 className="text-4xl font-extrabold">Privacy Policy</h1>
 <p className="mt-2 text-sm text-neutral-500">Last updated: 26 December 2026</p>
 <div className="mt-8 grid gap-6 leading-relaxed text-neutral-700">
 <section><h2 className="text-xl font-extrabold text-ink">What we collect</h2>
 <p className="mt-2">When you create an Anasify account we store your email address, username, display name and the content you choose to publish (pins, boards, comments, likes, saves and follows). If you sign in with Google, Google shares your name, email address and profile picture with us. We do not sell your personal data.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Public and private content</h2>
 <p className="mt-2">Public pins, public boards and your public profile are visible to everyone, including search engines. Private pins and private boards are visible only to you: private pin images are kept in private storage and are shown to you through short-lived signed links. Your saved pins list is visible only to you.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">How your data is stored</h2>
 <p className="mt-2">Anasify runs on Supabase (database, authentication and image storage) and Vercel (website hosting). Access rules in the database ensure users can only change their own content. Passwords are handled by the authentication provider and are never visible to us.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Cookies and sessions</h2>
 <p className="mt-2">We use browser storage to keep you signed in, remember small interface choices, and hold an anonymous session id used only to avoid counting the same ad view or click twice. That session id contains no personal data and is never shared with advertisers.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Advertising and analytics</h2>
 <p className="mt-2">Businesses can promote pins on Anasify; sponsored pins are always labelled “Sponsored”. When a sponsored pin is shown or clicked we record the event (campaign, placement, time, anonymous session id, and your account id if you are signed in) so advertisers can see real impression, click and conversion counts and so budgets are charged fairly. Advertisers see aggregate counts for their own campaigns, not your identity. Country targeting uses only your browser language region as a weak signal; we do not collect GPS location. Premium members are not shown sponsored pins.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Payments</h2>
 <p className="mt-2">Advertising and promotion payments are processed by Stripe or PayPal in USD. Card and PayPal credentials are entered only on the provider’s own secure pages — Anasify never sees or stores them. We store the transaction reference, amount, status and refund records needed for your payment history, accounting and dispute handling.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Affiliate links and ads</h2>
 <p className="mt-2">Some pins contain affiliate links, always labelled with a disclosure. Clicking one may earn the creator a commission at no extra cost to you, and the click (including an optional referral code in the link) is counted so creators can see their traffic. Commission records are added only after a merchant verifies them.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Your choices</h2>
 <p className="mt-2">You can edit your profile, make pins and boards private, and delete your pins, boards and comments at any time. To request deletion of your whole account and data, contact us through the <Link className="font-bold text-brand" href="/contact">Contact page</Link>.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Children</h2>
 <p className="mt-2">Anasify is not directed at children under 13. If you believe a child has created an account, please contact us so we can remove it.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Changes</h2>
 <p className="mt-2">If this policy changes, the new version will be posted on this page with a new date.</p></section>
 </div></main>}
