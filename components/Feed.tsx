"use client";
import {useCallback,useEffect,useRef,useState} from "react";import Link from "next/link";
import {supabase,isConfigured} from "@/lib/supabase";import {CATEGORIES} from "@/lib/categories";
import type {Pin} from "@/lib/types";import PinCard from "./PinCard";import {useAuth} from "./AuthProvider";
import {loadSettings,loadSponsored,type Placement,type SponsoredPin} from "@/lib/marketing";import {SponsoredCard} from "./marketing";
const PAGE=24;
export const PIN_SELECT="*, profiles:author_id(id,username,display_name,avatar_url,is_premium), likes(count), comments(count)";
export default function Feed({initialQuery="",initialCategory="all",heading,sub,placement="feed"}:{initialQuery?:string;initialCategory?:string;heading?:string;sub?:string;placement?:Placement}){
 const{user,profile}=useAuth();
 const[pins,setPins]=useState<Pin[]>([]);const[cat,setCat]=useState(initialCategory);const[q,setQ]=useState(initialQuery);
 const[page,setPage]=useState(0);const[done,setDone]=useState(false);const[loading,setLoading]=useState(true);const[err,setErr]=useState("");
 const[liked,setLiked]=useState<Set<string>>(new Set());const[saved,setSaved]=useState<Set<string>>(new Set());
 const[sponsored,setSponsored]=useState<SponsoredPin[]>([]);const[adEvery,setAdEvery]=useState(8);
 const sentinel=useRef<HTMLDivElement>(null);
 useEffect(()=>setQ(initialQuery),[initialQuery]);
 useEffect(()=>{if(profile?.is_premium){setSponsored([]);return}
  let live=true;(async()=>{const[settings,ads]=await Promise.all([loadSettings(),loadSponsored(placement,cat)]);
   if(!live)return;setAdEvery(settings.ad_frequency||8);setSponsored(ads)})();
  return()=>{live=false}},[placement,cat,profile?.is_premium]);
 useEffect(()=>{if(!user)return;(async()=>{
   const[a,b]=await Promise.all([supabase.from("likes").select("pin_id").eq("user_id",user.id),supabase.from("saves").select("pin_id").eq("user_id",user.id)]);
   setLiked(new Set((a.data||[]).map((x:any)=>x.pin_id)));setSaved(new Set((b.data||[]).map((x:any)=>x.pin_id)))})()},[user]);
 const load=useCallback(async(p:number,replace=false)=>{
  if(!isConfigured){setLoading(false);return} setLoading(true);
  let query=supabase.from("pins").select(PIN_SELECT).eq("is_public",true).order("created_at",{ascending:false}).range(p*PAGE,p*PAGE+PAGE-1);
  if(cat!=="all")query=query.eq("category",cat);
  const term=q.trim().toLowerCase().replace(/[,()%_\\]/g," ").replace(/\s+/g," ").trim();
  if(term){const tag=term.replace(/\s+/g,"-");
   query=query.or(`title.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%,tags.cs.{${tag}}`)}
  const{data,error}=await query;
  if(error)setErr(error.message); else {setErr("");const rows=(data||[]) as unknown as Pin[];
    setPins(prev=>replace?rows:[...prev,...rows.filter(r=>!prev.some(x=>x.id===r.id))]);setDone(rows.length<PAGE)}
  setLoading(false)},[cat,q]);
 useEffect(()=>{setPage(0);setDone(false);load(0,true)},[load]);
 useEffect(()=>{const el=sentinel.current;if(!el)return;
  const io=new IntersectionObserver(e=>{if(e[0].isIntersecting&&!loading&&!done&&pins.length){const n=page+1;setPage(n);load(n)}},{rootMargin:"600px"});
  io.observe(el);return()=>io.disconnect()},[loading,done,page,pins.length,load]);
 const visibleSponsored=sponsored.filter(x=>!pins.some(p=>p.id===x.pin.id));
 return <main className="mx-auto max-w-[1500px] px-3 pb-20 sm:px-5">
  {heading&&<section className="px-2 pb-2 pt-8 text-center"><h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">{heading}</h1>
   {sub&&<p className="mx-auto mt-3 max-w-xl text-neutral-500">{sub}</p>}</section>}
  <div className="no-scrollbar sticky top-[68px] z-40 -mx-1 flex gap-2 overflow-x-auto bg-white/95 px-1 py-3 backdrop-blur">
   {[["all","All ideas"],...CATEGORIES].map(([slug,name])=>
    <button key={slug} onClick={()=>setCat(slug)} className={`chip ${cat===slug?"bg-ink text-white":"bg-neutral-100 hover:bg-neutral-200"}`}>{name}</button>)}
   <button onClick={()=>{setPage(0);load(0,true)}} className="chip bg-red-50 text-brand">↻ Refresh</button>
  </div>
  {q&&<p className="px-2 py-2 text-sm text-neutral-500">Results for <b className="text-ink">“{q}”</b> · <button className="font-semibold text-brand" onClick={()=>setQ("")}>Clear</button></p>}
  {err&&<p className="m-2 rounded-2xl bg-red-50 p-4 text-sm text-red-700">{err} <button className="font-bold underline" onClick={()=>{setErr("");load(0,true)}}>Retry</button></p>}
  {!isConfigured?<Empty title="Connect Supabase to go live" text="Add your Supabase URL and anon key, run supabase/schema.sql, and real pins from real people will appear here."/>:
   pins.length===0&&!loading?<Empty title="No pins here yet" text="Be the first to share an idea. Upload a pin and it will appear in this public feed for everyone."/>:
  <section className="columns-2 gap-4 pt-2 sm:columns-3 lg:columns-4 xl:columns-5">
   {pins.map((p,i)=><div key={p.id} className="break-inside-avoid">
     <PinCard pin={p} liked={liked.has(p.id)} saved={saved.has(p.id)}/>
     {/* Sponsored pins: approved + paid + active campaigns only,
         labelled, modest frequency, hidden for Premium. */}
     {visibleSponsored.length>0&&i>0&&(i+1)%adEvery===0&&(()=>{
       const item=visibleSponsored[Math.floor(i/adEvery)%visibleSponsored.length];
       return item&&item.pin.id!==p.id?<SponsoredCard key={item.campaign.id+i} item={item} placement={placement}/>:null})()}
     {/* AdMob-ready slot: hidden for Premium. On the web use AdSense; AdMob itself needs the future Android/iOS app. */}
     {visibleSponsored.length===0&&i>0&&i%11===0&&!profile?.is_premium&&<aside className="mb-4 grid min-h-44 place-items-center rounded-[22px] border border-dashed border-neutral-300 bg-neutral-50 p-6 text-center">
       <div><span className="rounded-full bg-neutral-200 px-2.5 py-1 text-[11px] font-bold">AD</span>
       <p className="mt-3 font-bold">Your ad space</p><p className="mt-1 text-xs text-neutral-500">Connect AdSense on web, AdMob in the mobile app.</p>
       <Link href="/premium" className="mt-3 inline-block text-xs font-bold text-brand">Go Premium — no ads</Link></div></aside>}
    </div>)}
  </section>}
  {loading&&<div className="columns-2 gap-4 pt-4 sm:columns-3 lg:columns-5">{[260,340,220,300,380,240,320,280,360,230].map((h,i)=>
    <div key={i} style={{height:h}} className="mb-4 animate-pulse break-inside-avoid rounded-[22px] bg-neutral-100"/>)}</div>}
  <div ref={sentinel} className="h-10"/>
  {done&&pins.length>0&&<p className="py-8 text-center text-sm text-neutral-400">You are all caught up ♥</p>}
 </main>}
function Empty({title,text}:{title:string;text:string}){return <section className="mx-auto max-w-md py-20 text-center">
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src="/app-icon.png" alt="" className="mx-auto h-20 w-20 rounded-3xl"/><h2 className="mt-5 text-2xl font-extrabold">{title}</h2>
 <p className="mt-2 text-neutral-500">{text}</p><Link href="/create" className="btn-red mt-6">Create a Pin</Link></section>}
