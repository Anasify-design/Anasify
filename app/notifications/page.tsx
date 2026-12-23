"use client";
import {useEffect,useState} from "react";import Link from "next/link";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";import {supabase} from "@/lib/supabase";
import {resolvePinImage} from "@/lib/images";
function Inner(){const{user}=useAuth();const[rows,setRows]=useState<any[]>([]);const[loading,setLoading]=useState(true);
 useEffect(()=>{if(!user)return;(async()=>{
  const{data}=await supabase.from("notifications")
   .select("*, actor:actor_id(username,display_name,avatar_url), pins(title,image_url,image_path,image_bucket,is_public)")
   .eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
  const list=data||[];
  for(const n of list)if(n.pins)n.thumb=await resolvePinImage(n.pins);
  setRows(list);setLoading(false);
  await supabase.from("notifications").update({is_read:true}).eq("user_id",user.id).eq("is_read",false)})()},[user]);
 const icon:any={like:"♥",comment:"💬",follow:"👤",save:"📌"};
 const unread=rows.filter(n=>!n.is_read).length;
 return <main className="mx-auto max-w-2xl px-4 py-10">
 <div className="flex items-center gap-3"><h1 className="text-4xl font-extrabold">Notifications</h1>
  {unread>0&&<span className="chip bg-brand text-white">{unread} new</span>}</div>
 <div className="mt-7 grid gap-2">{rows.map(n=>
  <div key={n.id} className={`flex items-center gap-3 rounded-3xl p-4 transition hover:bg-neutral-50 ${n.is_read?"":"bg-red-50/60"}`}>
   <Link href={n.pin_id?`/pin/${n.pin_id}`:`/${n.actor?.username||""}`} className="flex min-w-0 flex-1 items-center gap-3">
   <Avatar url={n.actor?.avatar_url} name={n.actor?.display_name} size={46}/>
   <span className="min-w-0 flex-1 text-sm"><b>{n.actor?.display_name||n.actor?.username||"Someone"}</b> {n.message}
    <span className="block text-xs text-neutral-400">{new Date(n.created_at).toLocaleString()}</span></span>
   <span className="text-brand">{icon[n.type]||"•"}</span>
   {n.thumb&&<>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={n.thumb} alt="" className="h-14 w-11 rounded-xl object-cover"/></>}
   </Link>
   <button aria-label="Delete notification" className="text-neutral-300 hover:text-brand" onClick={async()=>{
     await supabase.from("notifications").delete().eq("id",n.id);
     setRows(r=>r.filter(x=>x.id!==n.id))}}>✕</button>
  </div>)}
 {loading&&<p className="py-16 text-center text-neutral-400">Loading…</p>}
 {!loading&&rows.length===0&&<p className="py-16 text-center text-neutral-400">No notifications yet. When people like, save, comment or follow you, it appears here.</p>}
 </div></main>}
export default function P(){return <Protected><Inner/></Protected>}
