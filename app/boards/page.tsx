"use client";
import {useCallback,useEffect,useState} from "react";import Link from "next/link";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import {supabase} from "@/lib/supabase";
import PinCard from "@/components/PinCard";import {PIN_SELECT} from "@/components/Feed";import type {Board,Pin} from "@/lib/types";
function Inner(){const{user}=useAuth();const[boards,setBoards]=useState<Board[]>([]);const[title,setTitle]=useState("");
 const[pub,setPub]=useState(true);const[open,setOpen]=useState<Board|null>(null);const[pins,setPins]=useState<Pin[]>([]);
 const load=useCallback(async()=>{if(!user)return;
  const{data}=await supabase.from("boards").select("*").eq("owner_id",user.id).order("created_at",{ascending:false});
  setBoards((data||[]) as Board[])},[user]);
 useEffect(()=>{load()},[load]);
 async function show(b:Board){setOpen(b);
  const{data}=await supabase.from("board_pins").select(`pins(${PIN_SELECT})`).eq("board_id",b.id);
  setPins(((data||[]) as any[]).map(x=>x.pins).filter(Boolean))}
 return <main className="mx-auto max-w-[1300px] px-4 py-10"><h1 className="text-4xl font-extrabold">Your Boards</h1>
 <form className="mt-6 flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();if(!user||!title.trim())return;
   await supabase.from("boards").insert({owner_id:user.id,title:title.trim(),is_public:pub});setTitle("");load()}}>
  <input className="input !w-auto flex-1 !rounded-full" placeholder="New board name, e.g. Dream Wedding" value={title} onChange={e=>setTitle(e.target.value)} required/>
  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={pub} onChange={e=>setPub(e.target.checked)} className="h-5 w-5 accent-[#E60023]"/>Public</label>
  <button className="btn-red">Create board</button></form>
 <section className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{boards.map(b=>
  <div key={b.id} className="rounded-[24px] bg-gradient-to-br from-red-50 to-neutral-100 p-6">
   <span className="text-3xl">📌</span><b className="mt-3 block text-lg">{b.title}</b>
   <span className="text-sm text-neutral-500">{b.is_public?"Public":"Private 🔒"}</span>
   <div className="mt-4 flex gap-2"><button className="btn-red !px-4 !py-2 text-sm" onClick={()=>show(b)}>Open</button>
   <button className="btn-grey !px-4 !py-2 text-sm" onClick={async()=>{if(confirm("Delete this board?")){await supabase.from("boards").delete().eq("id",b.id);setOpen(null);load()}}}>Delete</button></div>
  </div>)}</section>
 {boards.length===0&&<p className="py-14 text-center text-neutral-400">No boards yet. Create your first collection above.</p>}
 {open&&<section className="mt-12"><h2 className="text-3xl font-extrabold">{open.title}</h2>
  {pins.length?<div className="mt-6 columns-2 gap-4 sm:columns-3 lg:columns-5">{pins.map(p=><PinCard key={p.id} pin={p} saved/>)}</div>
  :<p className="py-10 text-neutral-400">Empty board. Open any pin and Save it to this board. <Link className="font-bold text-brand" href="/explore">Explore ideas →</Link></p>}
 </section>}</main>}
export default function P(){return <Protected><Inner/></Protected>}
