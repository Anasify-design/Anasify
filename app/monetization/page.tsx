import Link from "next/link";
const rows=[
 ["📱","Ads (AdSense web / AdMob app)","Labelled AD slots are already in the feed and hidden for Premium. AdMob itself only works inside a published Android/iOS app; on this website the owner connects Google AdSense. No fake earnings are shown.","/"],
 ["📌","Sponsored Pins","Pins can be marked Sponsored with a clear label. Businesses create campaigns from the Business page.","/business"],
 ["👑","Premium Account","Rs 499/month or Rs 3,999/year, no ads, gold badge. Checkout connects through Safepay (Pakistan) when the owner is ready.","/premium"],
 ["🛍","Affiliate Links","Creators add a shop link, price and merchant on any pin. Disclosure is automatic and every click is counted in the affiliate_clicks table.","/create"],
 ["📈","Business Promotion","Goals, PKR budget, audience and duration, saved as real campaigns with honest status.","/business"]];
export default function P(){return <main className="mx-auto max-w-4xl px-4 py-12">
 <h1 className="text-4xl font-extrabold">Monetization</h1>
 <p className="mt-2 text-neutral-500">Everything is built and ready. Real money flows only after the owner connects payments and ads — see the deployment guide.</p>
 <div className="mt-8 grid gap-4">{rows.map(([i,t,d,h])=>
  <Link key={t} href={h} className="flex gap-4 rounded-[28px] bg-neutral-50 p-6 transition hover:shadow-card">
   <span className="text-3xl">{i}</span><span><b className="text-lg">{t}</b><span className="mt-1 block text-sm leading-relaxed text-neutral-600">{d}</span></span></Link>)}
 </div></main>}
