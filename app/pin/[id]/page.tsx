"use client";
import {useEffect,useState,useCallback} from "react";import Link from "next/link";import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";
import {PIN_SELECT} from "@/components/Feed";import {categoryName} from "@/lib/categories";import type {Pin,Board} from "@/lib/types";
type Comment={id:string;body:string;parent_id:string|null;author_id:string;created_at:string;profiles?:any};
export default function PinPage({params}:{params:{id:string}}){
 const{user}=useAuth();const r=useRouter();const[pin,setPin]=useState<Pin|null>(null);const[comments,setComments]=useState<Comment[]>([]);
 const[body,setBody]=useState("");const[replyTo,setReplyTo]=useState<string|null>(null);const[liked,setLiked]=useState(false);
 const[saved,setSaved]=useState(false);const[following,setFollowing]=useState(false);const[boards,setBoards]=useState<Board[]>([]);
 const[board,setBoard]=useState("");const[msg,setMsg]=useState("");const[missing,setMissing]=useState(false);
 const load=useCallback(async()=>{
  const{data}=await supabase.from("pins").select(PIN_SELECT).eq("id",params.id).maybeSingle();
  if(!data){setMissing(true);return} setPin(data as unknown as Pin);
  const{data:c}=await supabase.from("comments").select("*, profiles:author_id(username,display_name,avatar_url)").eq("pin_id",params.id).order("created_at");
  setComments((c||[]) as Comment[]);
  if(user){
   const[l,s,f,b]=await Promise.all([
    supabase.from("likes").select("pin_id").eq("user_id",user.id).eq("pin_id",params.id).maybeSingle(),
    supabase.from("saves").select("pin_id").eq("user_id",user.id).eq("pin_id",params.id).maybeSingle(),
    supabase.from("follows").select("following_id").eq("follower_id",user.id).eq("following_id",(data as any).author_id).maybeSingle(),
    supabase.from("boards").select("*").eq("owner_id",user.id)]);
   setLiked(!!l.data);setSaved(!!s.data);setFollowing(!!f.data);setBoards((b.data||[]) as Board[])}
 },[params.id,user]);
 useEffect(()=>{load()},[load]);
 if(missing)return <main className="p-20 text-center"><h1 className="text-3xl font-extrabold">Pin not found</h1><p className="mt-2 text-neutral-500">It may be private or deleted.</p></main>;
 if(!pin)return <main className="p-20 text-center text-neutral-500">Loading…</main>;
 const need=()=>{if(!user){r.push("/login");return true}return false};
 async function toggleLike(){if(need())return;
  liked?await supabase.from("likes").delete().eq("user_id",user!.id).eq("pin_id",pin!.id)
       :await supabase.from("likes").insert({user_id:user!.id,pin_id:pin!.id});setLiked(!liked);load()}
 async function toggleSave(){if(need())return;
  if(saved)await supabase.from("saves").delete().eq("user_id",user!.id).eq("pin_id",pin!.id);
  else{await supabase.from("saves").insert({user_id:user!.id,pin_id:pin!.id,board_id:board||null});
   if(board)await supabase.from("board_pins").upsert({board_id:board,pin_id:pin!.id,added_by:user!.id})}
  setSaved(!saved);setMsg(saved?"Removed from saves":"Saved ✓")}
 async function toggleFollow(){if(need())return;
  following?await supabase.from("follows").delete().eq("follower_id",user!.id).eq("following_id",pin!.author_id)
           :await supabase.from("follows").insert({follower_id:user!.id,following_id:pin!.author_id});setFollowing(!following)}
 async function comment(e:React.FormEvent){e.preventDefault();if(need()||!body.trim())return;
  const{error}=await supabase.from("comments").insert({pin_id:pin!.id,author_id:user!.id,body:body.trim(),parent_id:replyTo});
  if(error)setMsg(error.message);else{setBody("");setReplyTo(null);load()}}
 const roots=comments.filter(c=>!c.parent_id);
 return <main className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
  <article className="grid overflow-hidden rounded-[32px] bg-white shadow-card md:grid-cols-2">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src={pin.image_url} alt={pin.title} className="h-full max-h-[85vh] w-full object-cover"/>
   <section className="flex max-h-[85vh] flex-col overflow-y-auto p-6 sm:p-8">
    <div className="flex flex-wrap items-center gap-2">
     <button onClick={toggleLike} className={`btn-grey ${liked?"!text-brand":""}`}>{liked?"♥":"♡"} {pin.likes?.[0]?.count||0}</button>
     <button className="btn-grey" onClick={async()=>{const url=location.href;
       if(navigator.share){try{await navigator.share({title:pin.title,url})}catch{}}else{await navigator.clipboard.writeText(url);setMsg("Link copied ✓")}}}>↗ Share</button>
     <select value={board} onChange={e=>setBoard(e.target.value)} className="rounded-full bg-neutral-100 px-3 py-2.5 text-sm font-semibold outline-none">
      <option value="">Choose board</option>{boards.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>
     <button onClick={toggleSave} className={saved?"btn bg-ink text-white":"btn-red"}>{saved?"Saved":"Save"}</button>
    </div>
    {pin.is_sponsored&&<p className="mt-4 text-xs font-bold text-neutral-500">SPONSORED · Paid promotion</p>}
    <h1 className="mt-5 text-3xl font-extrabold leading-tight sm:text-4xl">{pin.title}</h1>
    {pin.description&&<p className="mt-3 leading-relaxed text-neutral-600">{pin.description}</p>}
    <p className="mt-3 flex flex-wrap gap-2"><span className="chip bg-red-50 text-brand">{categoryName(pin.category)}</span>
     {(pin.tags||[]).map(t=><Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="chip bg-neutral-100">#{t}</Link>)}</p>
    {pin.affiliate_url&&<div className="mt-5 rounded-3xl bg-neutral-50 p-4">
     <a href={pin.affiliate_url} target="_blank" rel="noopener noreferrer sponsored"
      onClick={()=>supabase.from("affiliate_clicks").insert({pin_id:pin.id,user_id:user?.id||null}).then(()=>{})}
      className="btn-red w-full">Shop this look {pin.affiliate_price?`· ${pin.affiliate_price}`:""}{pin.affiliate_merchant?` at ${pin.affiliate_merchant}`:""}</a>
     <p className="mt-2 text-center text-[11px] text-neutral-400">Affiliate link: the creator may earn a commission at no extra cost to you.</p></div>}
    {pin.profiles&&<div className="mt-6 flex items-center gap-3">
     <Link href={`/${pin.profiles.username}`} className="flex min-w-0 items-center gap-3">
      <Avatar url={pin.profiles.avatar_url} name={pin.profiles.display_name} size={48}/>
      <span><b className="block truncate">{pin.profiles.display_name||pin.profiles.username} {pin.profiles.is_premium?"👑":""}</b>
      <span className="text-sm text-neutral-500">@{pin.profiles.username}</span></span></Link>
     {user?.id!==pin.author_id&&<button onClick={toggleFollow} className={`ml-auto ${following?"btn-grey":"btn-red"}`}>{following?"Following":"Follow"}</button>}
     {user?.id===pin.author_id&&<button className="btn-grey ml-auto !text-red-600" onClick={async()=>{
       if(confirm("Delete this pin forever?")){await supabase.from("pins").delete().eq("id",pin.id);r.push("/")}}}>Delete</button>}
    </div>}
    {msg&&<p className="mt-3 text-sm font-semibold text-brand">{msg}</p>}
    <h2 className="mt-8 font-extrabold">{comments.length} Comments</h2>
    <div className="mt-3 grid gap-4">{roots.map(c=><div key={c.id}>
      <CommentRow c={c} onReply={()=>setReplyTo(c.id)}/>
      <div className="ml-10 mt-2 grid gap-2">{comments.filter(x=>x.parent_id===c.id).map(x=><CommentRow key={x.id} c={x} onReply={()=>setReplyTo(c.id)}/>)}</div>
     </div>)}{comments.length===0&&<p className="text-sm text-neutral-400">No comments yet. Start the conversation.</p>}</div>
    <form onSubmit={comment} className="sticky bottom-0 mt-6 flex gap-2 bg-white py-3">
     <input className="input !rounded-full" placeholder={replyTo?"Write a reply…":"Add a comment…"} value={body} onChange={e=>setBody(e.target.value)} maxLength={500}/>
     {replyTo&&<button type="button" className="btn-grey" onClick={()=>setReplyTo(null)}>✕</button>}
     <button className="btn-red">Post</button></form>
   </section></article></main>}
function CommentRow({c,onReply}:{c:any;onReply:()=>void}){return <div className="flex gap-2.5">
 <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={34}/>
 <div className="text-sm"><Link href={`/${c.profiles?.username}`} className="font-bold hover:underline">{c.profiles?.display_name||c.profiles?.username}</Link>
 <p className="text-neutral-700">{c.body}</p>
 <button onClick={onReply} className="mt-0.5 text-xs font-bold text-neutral-400 hover:text-brand">Reply</button></div></div>}
