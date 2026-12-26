"use client";
import {useEffect,useState} from "react";import Link from "next/link";import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";
import PinCard from "@/components/PinCard";import {PIN_SELECT} from "@/components/Feed";import type {Profile,Pin,Board} from "@/lib/types";
export default function ProfilePage({params}:{params:{username:string}}){
 const{user}=useAuth();const r=useRouter();const[p,setP]=useState<Profile|null>(null);const[tab,setTab]=useState("created");
 const[created,setCreated]=useState<Pin[]>([]);const[savedPins,setSavedPins]=useState<Pin[]>([]);const[boards,setBoards]=useState<Board[]>([]);
 const[pinCount,setPinCount]=useState(0);const[followers,setFollowers]=useState(0);const[followingN,setFollowingN]=useState(0);const[following,setFollowing]=useState(false);const[missing,setMissing]=useState(false);
 useEffect(()=>{(async()=>{
  const{data:prof}=await supabase.from("profiles").select("*").eq("username",params.username.toLowerCase()).maybeSingle();
  if(!prof){setMissing(true);return} setP(prof as Profile);
  const own=user?.id===prof.id;
  let cq=supabase.from("pins").select(PIN_SELECT).eq("author_id",prof.id).order("created_at",{ascending:false}).limit(60);
  if(!own)cq=cq.eq("is_public",true);
  let pcq=supabase.from("pins").select("id",{count:"exact",head:true}).eq("author_id",prof.id);
  if(!own)pcq=pcq.eq("is_public",true);
  let bq=supabase.from("boards").select("*").eq("owner_id",prof.id).order("created_at",{ascending:false});
  if(!own)bq=bq.eq("is_public",true);
  const[a,s,b,f1,f2,pc]=await Promise.all([cq,
   own?supabase.from("saves").select(`pin_id, pins(${PIN_SELECT})`).eq("user_id",prof.id).limit(60)
      :Promise.resolve({data:[] as any[]}),
   bq,
   supabase.from("follows").select("*",{count:"exact",head:true}).eq("following_id",prof.id),
   supabase.from("follows").select("*",{count:"exact",head:true}).eq("follower_id",prof.id),
   pcq]);
  setPinCount(pc.count||0);
  setCreated((a.data||[]) as unknown as Pin[]);
  setSavedPins(((s.data||[]) as any[]).map(x=>x.pins).filter(Boolean));
  setBoards((b.data||[]) as Board[]);
  setFollowers(f1.count||0);setFollowingN(f2.count||0);
  if(user&&!own){const{data}=await supabase.from("follows").select("following_id").eq("follower_id",user.id).eq("following_id",prof.id).maybeSingle();setFollowing(!!data)}
 })()},[params.username,user]);
 if(missing)return <main className="p-20 text-center"><h1 className="text-3xl font-extrabold">Profile not found</h1></main>;
 if(!p)return <main className="p-20 text-center text-neutral-500">Loading…</main>;
 const own=user?.id===p.id;const pins=tab==="saved"&&own?savedPins:created;
 return <main className="mx-auto max-w-[1300px] px-4 pb-20">
  {p.cover_url&&<>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={p.cover_url} alt="" className="mt-4 h-44 w-full rounded-[28px] object-cover sm:h-56"/></>}
  <section className="py-10 text-center">
   <div className="flex justify-center"><Avatar url={p.avatar_url} name={p.display_name||p.username} size={120}/></div>
   <h1 className="mt-4 text-4xl font-extrabold">{p.display_name||p.username} {p.is_premium&&<span title="Anasify Premium">👑</span>}</h1>
   <p className="mt-1 font-semibold text-neutral-500">@{p.username}</p>
   {p.bio&&<p className="mx-auto mt-3 max-w-lg text-neutral-600">{p.bio}</p>}
   {p.website&&<a className="mt-1 block font-bold hover:underline" href={p.website} target="_blank" rel="noopener noreferrer">{p.website}</a>}
   <p className="mt-4"><b className="text-brand">{followers}</b> followers · <b>{followingN}</b> following · <b>{pinCount}</b> pins</p>
   <div className="mt-5 flex justify-center gap-2">
    <button className="btn-grey" onClick={async()=>{await navigator.clipboard.writeText(location.href);alert("Profile link copied ✓")}}>Share</button>
    {own?<><Link href="/settings/profile" className="btn-grey">Edit profile</Link><Link href="/create" className="btn-red">Create Pin</Link><Link href="/business" className="btn-grey">📣 Promote / Business</Link></>
    :<button className={following?"btn-grey":"btn-red"} onClick={async()=>{
      if(!user){r.push("/login");return}
      following?await supabase.from("follows").delete().eq("follower_id",user.id).eq("following_id",p.id)
               :await supabase.from("follows").insert({follower_id:user.id,following_id:p.id});
      setFollowers(n=>n+(following?-1:1));setFollowing(!following)}}>{following?"Following":"Follow"}</button>}
   </div></section>
  <nav className="flex justify-center gap-2">{[["created","Created"],...(own?[["saved","Saved 🔒"]]:[]),["boards","Boards"]].map(([k,n])=>
   <button key={k} onClick={()=>setTab(k)} className={`chip ${tab===k?"bg-ink text-white":"hover:bg-neutral-100"}`}>{n}</button>)}</nav>
  {tab==="boards"?<section className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
    {boards.map(b=><Link key={b.id} href="/boards" className="rounded-[24px] bg-gradient-to-br from-red-50 to-neutral-100 p-6 transition hover:shadow-card">
     <span className="text-3xl">📌</span><b className="mt-3 block text-lg">{b.title}</b>
     <span className="text-sm text-neutral-500">{b.is_public?"Public board":"Private board"}</span></Link>)}
    {boards.length===0&&<p className="col-span-full py-14 text-center text-neutral-400">No boards yet.</p>}</section>
  :pins.length?<section className="mt-8 columns-2 gap-4 sm:columns-3 lg:columns-5">{pins.map(x=><PinCard key={x.id} pin={x} saved={tab==="saved"}/>)}</section>
  :<p className="py-16 text-center text-neutral-400">{tab==="created"?"No pins created yet.":"Nothing saved yet."}</p>}
 </main>}
