"use client";import {useState} from "react";import Link from "next/link";import {useAuth} from "@/components/AuthProvider";
export default function Premium(){const{user,profile}=useAuth();const[yearly,setYearly]=useState(false);
 return <main className="mx-auto max-w-5xl px-4 py-14 text-center">
 <span className="text-5xl">👑</span><h1 className="mt-3 text-5xl font-extrabold">Anasify <span className="text-brand">Premium</span></h1>
 <p className="mt-3 text-neutral-500">No ads. Gold badge. A cleaner, faster Anasify.</p>
 <div className="mt-7 inline-flex rounded-full bg-neutral-100 p-1">
  <button onClick={()=>setYearly(false)} className={`chip ${!yearly?"bg-ink text-white":""}`}>Monthly</button>
  <button onClick={()=>setYearly(true)} className={`chip ${yearly?"bg-ink text-white":""}`}>Yearly · save 33%</button></div>
 <section className="mt-8 grid gap-4 text-left sm:grid-cols-2">
  <div className="rounded-[28px] border p-7"><h2 className="text-xl font-extrabold">Free</h2><p className="mt-2 text-4xl font-extrabold">Rs 0</p>
   <ul className="mt-5 grid gap-2 text-neutral-600"><li>✓ Unlimited pins and boards</li><li>✓ Likes, saves, comments, follows</li><li>✓ Public profile</li><li className="text-neutral-400">· Ads in the feed</li></ul></div>
  <div className="rounded-[28px] bg-ink p-7 text-white shadow-card"><h2 className="text-xl font-extrabold">Premium 👑</h2>
   <p className="mt-2 text-4xl font-extrabold">{yearly?"Rs 3,999":"Rs 499"}<span className="text-base font-medium text-neutral-400">/{yearly?"year":"month"}</span></p>
   <ul className="mt-5 grid gap-2"><li>✓ Everything in Free</li><li>✓ No ads anywhere</li><li>✓ Gold Premium badge</li><li>✓ Priority for new features</li></ul>
   {profile?.is_premium?<p className="btn mt-6 w-full bg-white text-ink">You are Premium 👑</p>
   :user?<button className="btn-red mt-6 w-full" onClick={()=>alert("Payments are not connected yet. The owner connects Safepay (Pakistan) here — see DEPLOYMENT_GUIDE.md, Monetization section. No money is charged today.")}>Upgrade to Premium</button>
   :<Link href="/signup" className="btn-red mt-6 w-full">Create account first</Link>}
  </div></section>
 <p className="mx-auto mt-6 max-w-lg text-xs text-neutral-400">Honest note: checkout goes live only after the owner connects a real payment provider (Safepay recommended for Pakistan). Until then nothing is charged, and Premium can be granted by the owner in Supabase by setting profiles.is_premium = true.</p></main>}
