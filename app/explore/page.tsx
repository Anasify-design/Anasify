"use client";import {useEffect,useState} from "react";import Feed,{PIN_SELECT} from "@/components/Feed";
import {CATEGORIES} from "@/lib/categories";import {supabase,isConfigured} from "@/lib/supabase";
import PinCard from "@/components/PinCard";import type {Pin} from "@/lib/types";
export default function Explore(){const[cat,setCat]=useState("all");const[trending,setTrending]=useState<Pin[]>([]);
 useEffect(()=>{if(!isConfigured)return;(async()=>{
  const{data}=await supabase.from("pins").select(PIN_SELECT).eq("is_public",true)
   .order("created_at",{ascending:false}).limit(60);
  const rows=((data||[]) as unknown as Pin[])
   .sort((a,b)=>(b.likes?.[0]?.count||0)-(a.likes?.[0]?.count||0)).slice(0,10);
  setTrending(rows)})()},[]);
 return <><section className="mx-auto max-w-[1500px] px-5 pt-8"><h1 className="text-4xl font-extrabold">Explore</h1>
 <p className="mt-2 text-neutral-500">16 worlds of ideas. Pick a category to filter the feed.</p>
 <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">{CATEGORIES.map(([s,n],i)=>
  <button key={s} onClick={()=>setCat(cat===s?"all":s)} aria-pressed={cat===s}
   className={`rounded-3xl p-4 text-left font-bold text-white transition hover:scale-[1.03] ${cat===s?"ring-4 ring-ink":""}`}
   style={{background:`linear-gradient(135deg,hsl(${(i*37)%360} 75% 42%),#E60023)`}}>{n}
   <span className="block text-xs font-medium opacity-80">{cat===s?"Showing below ✓":"Fresh pins"}</span></button>)}</div>
 {trending.length>0&&<><h2 className="mt-10 text-2xl font-extrabold">🔥 Trending on Anasify</h2>
  <div className="mt-4 columns-2 gap-4 sm:columns-3 lg:columns-5">
   {trending.map(p=><PinCard key={p.id} pin={p}/>)}</div></>}
 <h2 className="mt-10 text-2xl font-extrabold">{cat==="all"?"Fresh ideas":"Category feed"}</h2></section>
 <Feed key={cat} initialCategory={cat} placement={cat==="all"?"explore":"category"}/></>}
