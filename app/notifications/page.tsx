"use client";
import {useEffect,useState} from "react";import Link from "next/link";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";import {supabase} from "@/lib/supabase";
function Inner(){const{user}=useAuth();const[rows,setRows]=useState<any[]>([]);
 useEffect(()=>{if(!user)return;(async()=>{
  const{data}=await supabase.from("notifications")
   .select("*, actor:actor_id(username,display_name,avatar_url), pins(title,image_url)")
   .eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
  setRows(data||[]);
  await supabase.from("notifications").update({is_read:true}).eq("user_id",user.id).eq("is_read",false)})()},[user]);
 const icon:any={like:"♥",comment:"💬",follow:"👤",save:"📌"};
 return <main className="mx-auto max-w-2xl px-4 py-10"><h1 className="text-4xl font-extrabold">Notifications</h1>
 <div className="mt-7 grid gap-2">{rows.map(n=>
  <Link key={n.id} href={n.pin_id?`/pin/${n.pin_id}`:`/${n.actor?.username||""}`}
   className={`flex items-center gap-3 rounded-3xl p-4 transition hover:bg-neutral-50 ${n.is_read?"":"bg-red-50/60"}`}>
   <Avatar url={n.actor?.avatar_url} name={n.actor?.display_name} size={46}/>
   <span className="min-w-0 flex-1 text-sm"><b>{n.actor?.display_name||n.actor?.username||"Someone"}</b> {n.message}
    <span className="block text-xs text-neutral-400">{new Date(n.created_at).toLocaleString()}</span></span>
   <span className="text-brand">{icon[n.type]||"•"}</span>
   {n.pins?.image_url&&<>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={n.pins.image_url} alt="" className="h-14 w-11 rounded-xl object-cover"/></>}
  </Link>)}
 {rows.length===0&&<p className="py-16 text-center text-neutral-400">No notifications yet. When people like, save, comment or follow you, it appears here.</p>}
 </div></main>}
export default function P(){return <Protected><Inner/></Protected>}
