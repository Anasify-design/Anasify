import Link from "next/link";
export const metadata={title:"Terms of Service"};
export default function Terms(){return <main className="mx-auto max-w-3xl px-5 py-14">
 <h1 className="text-4xl font-extrabold">Terms of Service</h1>
 <p className="mt-2 text-sm text-neutral-500">Last updated: 22 December 2026</p>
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
 <section><h2 className="text-xl font-extrabold text-ink">Availability</h2>
 <p className="mt-2">Anasify is provided “as is”. We work to keep it available and your data safe, but we cannot guarantee uninterrupted service.</p></section>
 <section><h2 className="text-xl font-extrabold text-ink">Contact</h2>
 <p className="mt-2">Questions about these terms? Use the <Link className="font-bold text-brand" href="/contact">Contact page</Link>.</p></section>
 </div></main>}
