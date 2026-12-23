"use client";
import {useCallback,useEffect,useState} from "react";import Link from "next/link";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import {supabase} from "@/lib/supabase";
import PinCard from "@/components/PinCard";import {PIN_SELECT} from "@/components/Feed";import type {Board,Pin} from "@/lib/types";
function Inner(){const{user}=useAuth();const[boards,setBoards]=useState<Board[]>([]);const[title,setTitle]=useState("");
 const[pub,setPub]=useState(true);const[open,setOpen]=useState<Board|null>(null);const[pins,setPins]=useState<Pin[]>([]);
 const[msg,setMsg]=useState("");const[loading,setLoading]=useState(true);
 const load=useCallback(async()=>{if(!user)return;
  const{data,error}=await supabase.from("boards").select("*").eq("owner_id",user.id).order("created_at",{ascending:false});
  if(error)setMsg(error.message);setBoards((data||[]) as Board[]);setLoading(false)},[user]);
 useEffect(()=>{load()},[load]);
 async function show(b:Board){setOpen(b);
  const{data}=await supabase.from("board_pins").select(`pins(${PIN_SELECT})`).eq("board_id",b.id);
  setPins(((data||[]) as any[]).map(x=>x.pins).filter(Boolean))}
 async function rename(b:Board){const t=prompt("Board name",b.title);if(!t||!t.trim())return;
  const{error}=await supabase.from("boards").update({title:t.trim().slice(0,80)}).eq("id",b.id);
  if(error)setMsg(error.message);else load()}
 async function togglePrivacy(b:Board){
  const{error}=await supabase.from("boards").update({is_public:!b.is_public}).eq("id",b.id);
  if(error)setMsg(error.message);else{load();if(open?.id===b.id)setOpen({...b,is_public:!b.is_public})}}
 return <main className="mx-auto max-w-[1300px] px-4 py-10"><h1 className="text-4xl font-extrabold">Your Boards</h1>
 <p className="mt-2 text-neutral-500">Private boards are visible only to you.</p>
 <form className="mt-6 flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();if(!user||!title.trim())return;
   const{error}=await supabase.from("boards").insert({owner_id:user.id,title:title.trim().slice(0,80),is_public:pub});
   if(error)setMsg(error.message);else{setTitle("");load()}}}>
  <input className="input !w-auto flex-1 !rounded-full" placeholder="New board name, e.g. Dream Wedding" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={80}/>
  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={pub} onChange={e=>setPub(e.target.checked)} className="h-5 w-5 accent-[#E60023]"/>Public</label>
  <button className="btn-red">Create board</button></form>
 {msg&&<p className="mt-4 rounded-2xl bg-red-50 p-3 text-sm text-red-700">{msg}</p>}
 <section className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{boards.map(b=>
  <div key={b.id} className="rounded-[24px] bg-gradient-to-br from-red-50 to-neutral-100 p-6">
   <span className="text-3xl">📌</span><b className="mt-3 block text-lg">{b.title}</b>
   <span className="text-sm text-neutral-500">{b.is_public?"Public":"Private 🔒"}</span>
   <div className="mt-4 flex flex-wrap gap-2">
   <button className="btn-red !px-4 !py-2 text-sm" onClick={()=>show(b)}>Open</button>
   <button className="btn-grey !px-3 !py-2 text-sm" onClick={()=>rename(b)}>Rename</button>
   <button className="btn-grey !px-3 !py-2 text-sm" onClick={()=>togglePrivacy(b)}>{b.is_public?"Make private":"Make public"}</button>
   <button className="btn-grey !px-3 !py-2 text-sm !text-red-600" onClick={async()=>{
     if(confirm("Delete this board? Pins themselves are not deleted.")){
      await supabase.from("boards").delete().eq("id",b.id);setOpen(null);load()}}}>Delete</button></div>
  </div>)}</section>
 {loading&&<p className="py-14 text-center text-neutral-400">Loading…</p>}
 {!loading&&boards.length===0&&<p className="py-14 text-center text-neutral-400">No boards yet. Create your first collection above.</p>}
 {open&&<section className="mt-12"><h2 className="text-3xl font-extrabold">{open.title}
   <span className="ml-3 align-middle text-sm font-semibold text-neutral-500">{open.is_public?"Public":"Private 🔒"}</span></h2>
  {pins.length?<div className="mt-6 columns-2 gap-4 sm:columns-3 lg:columns-5">{pins.map(p=>
    <div key={p.id} className="break-inside-avoid"><PinCard pin={p} saved/>
     <button className="mb-4 text-xs font-bold text-neutral-400 hover:text-brand" onClick={async()=>{
       await supabase.from("board_pins").delete().eq("board_id",open.id).eq("pin_id",p.id);
       setPins(x=>x.filter(y=>y.id!==p.id))}}>Remove from board</button></div>)}</div>
  :<p className="py-10 text-neutral-400">Empty board. Open any pin and Save it to this board. <Link className="font-bold text-brand" href="/explore">Explore ideas →</Link></p>}
 </section>}</main>}
export default function P(){return <Protected><Inner/></Protected>}
