"use client";
import {useCallback,useEffect,useState} from "react";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import {supabase} from "@/lib/supabase";import type {Pin} from "@/lib/types";
function Inner(){const{user}=useAuth();const[pins,setPins]=useState<Pin[]>([]);const[campaigns,setCampaigns]=useState<any[]>([]);
 const[pinId,setPinId]=useState("");const[goal,setGoal]=useState("views");const[budget,setBudget]=useState(1000);
 const[audience,setAudience]=useState("Pakistan · 18-44");const[days,setDays]=useState(7);const[msg,setMsg]=useState("");
 const load=useCallback(async()=>{if(!user)return;
  const[a,b]=await Promise.all([supabase.from("pins").select("*").eq("author_id",user.id).eq("is_public",true),
   supabase.from("campaigns").select("*, pins(title,image_url)").eq("owner_id",user.id).order("created_at",{ascending:false})]);
  setPins((a.data||[]) as Pin[]);setCampaigns(b.data||[])},[user]);
 useEffect(()=>{load()},[load]);
 return <main className="mx-auto max-w-4xl px-4 py-12"><h1 className="text-4xl font-extrabold">Business Promotion</h1>
 <p className="mt-2 text-neutral-500">Promote a pin as a clearly labelled <b>Sponsored</b> pin. Campaigns are saved for real; charging starts only when the owner connects payments.</p>
 <form className="mt-8 grid gap-3 rounded-[28px] bg-neutral-50 p-6" onSubmit={async e=>{e.preventDefault();if(!user||!pinId)return;
   if(budget<300||budget>10000000){setMsg("Budget must be between Rs 300 and Rs 10,000,000.");return}
   if(days<1||days>90){setMsg("Duration must be 1-90 days.");return}
   const{error}=await supabase.from("campaigns").insert({owner_id:user.id,pin_id:pinId,goal,budget_pkr:budget,audience,duration_days:days});
   setMsg(error?error.message:"Campaign saved ✓ Status: pending payment (no charge yet).");load()}}>
  <select className="input" required value={pinId} onChange={e=>setPinId(e.target.value)}><option value="">Choose your public pin…</option>
   {pins.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select>
  {pins.length===0&&<p className="text-sm text-neutral-500">You need a public pin first — create one from the Create page.</p>}
  <div className="grid gap-3 sm:grid-cols-3">
   <select className="input" value={goal} onChange={e=>setGoal(e.target.value)}><option value="views">More views</option><option value="saves">More saves</option><option value="clicks">Website clicks</option></select>
   <input className="input" type="number" min={300} value={budget} onChange={e=>setBudget(+e.target.value)} aria-label="Budget PKR"/>
   <input className="input" type="number" min={1} max={30} value={days} onChange={e=>setDays(+e.target.value)} aria-label="Days"/></div>
  <input className="input" value={audience} onChange={e=>setAudience(e.target.value)} placeholder="Audience"/>
  <p className="text-sm text-neutral-500">Budget <b>Rs {budget.toLocaleString()}</b> over {days} days. Reach is never guaranteed — real numbers appear here after a paid campaign runs.</p>
  <button className="btn-red">Save campaign</button>{msg&&<p className="text-sm font-semibold text-brand">{msg}</p>}</form>
 <h2 className="mt-10 text-2xl font-extrabold">Your campaigns</h2>
 <div className="mt-4 grid gap-3">{campaigns.map(c=><div key={c.id} className="flex items-center gap-4 rounded-3xl border p-4">
  {c.pins?.image_url&&<>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={c.pins.image_url} alt="" className="h-16 w-14 rounded-2xl object-cover"/></>}
  <div className="min-w-0 flex-1"><b className="block truncate">{c.pins?.title}</b>
  <span className="text-sm text-neutral-500">{c.goal} · Rs {Number(c.budget_pkr).toLocaleString()} · {c.duration_days} days · {c.audience}</span></div>
  <span className="chip bg-amber-50 text-amber-700">{c.status.replaceAll("_"," ")}</span>
  <button className="btn-grey !px-3 !py-2 text-sm" onClick={async()=>{
    if(confirm("Delete this campaign?")){await supabase.from("campaigns").delete().eq("id",c.id);load()}}}>Delete</button></div>)}
 {campaigns.length===0&&<p className="text-neutral-400">No campaigns yet.</p>}</div></main>}
export default function P(){return <Protected><Inner/></Protected>}
