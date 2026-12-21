"use client";import {useState} from "react";import Feed from "@/components/Feed";import {CATEGORIES} from "@/lib/categories";
export default function Explore(){const[,set]=useState("");
 return <><section className="mx-auto max-w-[1500px] px-5 pt-8"><h1 className="text-4xl font-extrabold">Explore</h1>
 <p className="mt-2 text-neutral-500">16 worlds of ideas. Pick a category in the feed below.</p>
 <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">{CATEGORIES.map(([s,n],i)=>
  <button key={s} onClick={()=>{set(s);document.querySelectorAll("button").forEach(b=>{if(b.textContent===n)b.click()});window.scrollBy({top:350,behavior:"smooth"})}}
   className="rounded-3xl p-4 text-left font-bold text-white transition hover:scale-[1.03]" style={{background:`linear-gradient(135deg,hsl(${(i*37)%360} 75% 42%),#E60023)`}}>{n}<span className="block text-xs font-medium opacity-80">Fresh pins</span></button>)}</div></section>
 <Feed/></>}
