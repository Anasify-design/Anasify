"use client";
import Link from "next/link";import {useState} from "react";import type {Pin} from "@/lib/types";
import {supabase} from "@/lib/supabase";import {useAuth} from "./AuthProvider";import Avatar from "./Avatar";
export default function PinCard({pin,liked:initialLiked=false,saved:initialSaved=false}:{pin:Pin;liked?:boolean;saved?:boolean}){
 const{user}=useAuth();const[liked,setLiked]=useState(initialLiked);const[saved,setSaved]=useState(initialSaved);
 const[count,setCount]=useState(pin.likes?.[0]?.count||0);const[msg,setMsg]=useState("");
 const need=()=>{if(!user){location.href="/login";return true}return false};
 async function like(e:React.MouseEvent){e.preventDefault();if(need())return;
  if(liked){await supabase.from("likes").delete().eq("user_id",user!.id).eq("pin_id",pin.id);setCount(c=>Math.max(0,c-1))}
  else{const{error}=await supabase.from("likes").insert({user_id:user!.id,pin_id:pin.id});if(!error)setCount(c=>c+1)}
  setLiked(!liked)}
 async function save(e:React.MouseEvent){e.preventDefault();if(need())return;
  if(saved)await supabase.from("saves").delete().eq("user_id",user!.id).eq("pin_id",pin.id);
  else await supabase.from("saves").insert({user_id:user!.id,pin_id:pin.id});setSaved(!saved)}
 async function share(e:React.MouseEvent){e.preventDefault();const url=`${location.origin}/pin/${pin.id}`;
  if(navigator.share){try{await navigator.share({title:pin.title,url})}catch{}}else{await navigator.clipboard.writeText(url);setMsg("Link copied ✓");setTimeout(()=>setMsg(""),1800)}}
 return <article className="group mb-4 break-inside-avoid">
  <div className="relative overflow-hidden rounded-[22px] bg-neutral-100 transition duration-300 group-hover:-translate-y-1 group-hover:shadow-card">
   <Link href={`/pin/${pin.id}`}>
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={pin.image_url} alt={pin.title} loading="lazy" className="w-full transition duration-500 group-hover:scale-[1.04]"/></Link>
   {pin.is_sponsored&&<span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-xs font-bold">Sponsored</span>}
   <div className="absolute inset-x-3 top-3 flex items-start justify-end gap-2 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
    <button onClick={save} className={saved?"btn !px-4 !py-2 bg-ink text-white":"btn-red !px-4 !py-2"}>{saved?"Saved":"Save"}</button>
   </div>
   <div className="absolute inset-x-3 bottom-3 flex justify-end gap-2 opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
    <button onClick={share} aria-label="Share" className="grid h-10 w-10 place-items-center rounded-full bg-white shadow">↗</button>
    <button onClick={like} aria-label="Like" className={`grid h-10 min-w-10 place-items-center rounded-full bg-white px-2 shadow ${liked?"animate-heart text-brand":""}`}>{liked?"♥":"♡"}{count?` ${count}`:""}</button>
   </div>
  </div>
  <Link href={`/pin/${pin.id}`} className="mt-2 block px-1 font-semibold leading-snug hover:underline">{pin.title}</Link>
  {pin.profiles&&<Link href={`/${pin.profiles.username}`} className="mt-1.5 flex items-center gap-2 px-1 text-sm text-neutral-600 hover:underline">
   <Avatar url={pin.profiles.avatar_url} name={pin.profiles.display_name||pin.profiles.username} size={26}/>{pin.profiles.display_name||pin.profiles.username}</Link>}
  {msg&&<p className="px-1 pt-1 text-xs font-semibold text-brand">{msg}</p>}
 </article>}
