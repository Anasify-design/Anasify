"use client";
import {useEffect,useState,useCallback} from "react";import Link from "next/link";
import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";
import {PIN_SELECT} from "@/components/Feed";import {CATEGORIES,categoryName} from "@/lib/categories";import type {Pin,Board} from "@/lib/types";
import {resolvePinImage,isLegacyExposed,syncPinImageBucket,isHttpsUrl,downloadPinImage} from "@/lib/images";
import {recordAdEvent,adSessionId} from "@/lib/marketing";
type Comment={id:string;body:string;parent_id:string|null;author_id:string;created_at:string;profiles?:any};
export default function PinPage({params}:{params:{id:string}}){
 const{user}=useAuth();const r=useRouter();const[pin,setPin]=useState<Pin|null>(null);const[comments,setComments]=useState<Comment[]>([]);
 const[body,setBody]=useState("");const[replyTo,setReplyTo]=useState<string|null>(null);const[liked,setLiked]=useState(false);
 const[saved,setSaved]=useState(false);const[following,setFollowing]=useState(false);const[boards,setBoards]=useState<Board[]>([]);
 const[board,setBoard]=useState("");const[msg,setMsg]=useState("");const[missing,setMissing]=useState(false);
 const[img,setImg]=useState("");const[editing,setEditing]=useState(false);const[busy,setBusy]=useState(false);
 const[downloading,setDownloading]=useState(false);
 const[form,setForm]=useState({title:"",description:"",category:"nature",tags:"",is_public:true,affiliate_url:""});
 const load=useCallback(async()=>{
  const{data}=await supabase.from("pins").select(PIN_SELECT).eq("id",params.id).maybeSingle();
  if(!data){setMissing(true);return} const p=data as unknown as Pin;setPin(p);
  setImg(await resolvePinImage(p));
  setForm({title:p.title,description:p.description||"",category:p.category||"nature",
    tags:(p.tags||[]).join(", "),is_public:p.is_public,affiliate_url:p.affiliate_url||""});
  const{data:c}=await supabase.from("comments").select("*, profiles:author_id(username,display_name,avatar_url)").eq("pin_id",params.id).order("created_at");
  setComments((c||[]) as Comment[]);
  if(user){
   const[l,s,f,b]=await Promise.all([
    supabase.from("likes").select("pin_id").eq("user_id",user.id).eq("pin_id",params.id).maybeSingle(),
    supabase.from("saves").select("pin_id").eq("user_id",user.id).eq("pin_id",params.id).maybeSingle(),
    supabase.from("follows").select("following_id").eq("follower_id",user.id).eq("following_id",p.author_id).maybeSingle(),
    supabase.from("boards").select("*").eq("owner_id",user.id)]);
   setLiked(!!l.data);setSaved(!!s.data);setFollowing(!!f.data);setBoards((b.data||[]) as Board[])}
 },[params.id,user]);
 useEffect(()=>{load()},[load]);
 if(missing)return <main className="p-20 text-center"><h1 className="text-3xl font-extrabold">Pin not found</h1><p className="mt-2 text-neutral-500">It may be private or deleted.</p>
  <Link href="/explore" className="btn-red mt-6">Explore ideas</Link></main>;
 if(!pin)return <main className="p-20 text-center text-neutral-500">Loading…</main>;
 const own=user?.id===pin.author_id;
 const need=()=>{if(!user){r.push("/login");return true}return false};
 const adConversion=(t:string)=>{try{const cid=sessionStorage.getItem("anasify-ad-campaign");
   if(cid&&pin.is_sponsored)recordAdEvent("conversion",cid,"feed",t)}catch{}};
 async function toggleLike(){if(need())return;
  const{error}=liked?await supabase.from("likes").delete().eq("user_id",user!.id).eq("pin_id",pin!.id)
       :await supabase.from("likes").insert({user_id:user!.id,pin_id:pin!.id});
  if(error)setMsg(error.message);else{setLiked(!liked);if(!liked)adConversion("like");load()}}
 async function toggleSave(){if(need())return;
  if(saved){const{error}=await supabase.from("saves").delete().eq("user_id",user!.id).eq("pin_id",pin!.id);
   if(error){setMsg(error.message);return}}
  else{const{error}=await supabase.from("saves").insert({user_id:user!.id,pin_id:pin!.id,board_id:board||null});
   if(error){setMsg(error.message);return}
   if(board)await supabase.from("board_pins").upsert({board_id:board,pin_id:pin!.id,added_by:user!.id})}
  setSaved(!saved);if(!saved)adConversion("save");setMsg(saved?"Removed from saves":"Saved ✓")}
 async function toggleFollow(){if(need())return;
  const{error}=following?await supabase.from("follows").delete().eq("follower_id",user!.id).eq("following_id",pin!.author_id)
           :await supabase.from("follows").insert({follower_id:user!.id,following_id:pin!.author_id});
  if(error)setMsg(error.message);else setFollowing(!following)}
 async function comment(e:React.FormEvent){e.preventDefault();if(need()||!body.trim())return;
  const{error}=await supabase.from("comments").insert({pin_id:pin!.id,author_id:user!.id,body:body.trim(),parent_id:replyTo});
  if(error)setMsg(error.message);else{setBody("");setReplyTo(null);load()}}
 async function saveEdit(e:React.FormEvent){e.preventDefault();if(!own)return;
  if(form.affiliate_url&&!isHttpsUrl(form.affiliate_url.trim())){setMsg("Affiliate link must start with https://");return}
  setBusy(true);setMsg("");
  try{
   // Move the image file first if visibility changed (or it is a
   // legacy private image still sitting in public storage).
   await syncPinImageBucket(pin!,form.is_public);
   const{error}=await supabase.from("pins").update({
    title:form.title.trim(),description:form.description.trim()||null,category:form.category,
    tags:[...new Set(form.tags.split(",").map(t=>t.trim().toLowerCase().replace(/\s+/g,"-")).filter(Boolean))].slice(0,20),
    is_public:form.is_public,affiliate_url:form.affiliate_url.trim()||null}).eq("id",pin!.id);
   if(error)throw new Error(error.message);
   setEditing(false);setMsg("Pin updated ✓");await load();
  }catch(err:any){setMsg(err.message||"Could not save changes.")}
  setBusy(false)}
 async function movePrivate(){setBusy(true);setMsg("");
  try{await syncPinImageBucket(pin!,false);setMsg("Image moved to private storage ✓");await load()}
  catch(err:any){setMsg(err.message||"Move failed.")} setBusy(false)}
 async function deletePin(){
  if(!confirm("Delete this pin forever?"))return;setBusy(true);
  const{error}=await supabase.from("pins").delete().eq("id",pin!.id);
  if(error){setMsg(error.message);setBusy(false);return}
  if(pin!.image_path)await supabase.storage.from(pin!.image_bucket||"pins").remove([pin!.image_path]);
  r.push("/")}
 async function download(){if(downloading)return;setDownloading(true);setMsg("");
  try{const name=await downloadPinImage(pin!);setMsg(`Downloaded ✓ ${name}`)}
  catch(err:any){setMsg(err.message||"Download failed. Please try again.")}
  setDownloading(false)}
 const roots=comments.filter(c=>!c.parent_id);
 return <main className="mx-auto max-w-6xl px-3 py-6 sm:px-5">
  <article className="grid overflow-hidden rounded-[32px] bg-white shadow-card md:grid-cols-2">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   {img?<img src={img} alt={pin.title} className="h-full max-h-[85vh] w-full object-cover"/>
       :<span className="grid min-h-80 place-items-center p-8 text-center text-neutral-400">🔒 Private image</span>}
   <section className="flex max-h-[85vh] flex-col overflow-y-auto p-6 sm:p-8">
    <div className="flex flex-wrap items-center gap-2">
     <button onClick={toggleLike} className={`btn-grey ${liked?"!text-brand":""}`}>{liked?"♥":"♡"} {pin.likes?.[0]?.count||0}</button>
     <button className="btn-grey" onClick={async()=>{
       if(!pin.is_public){setMsg("Private pin — only you can see it.");return}
       const url=location.href;
       if(navigator.share){try{await navigator.share({title:pin.title,url})}catch{}}
       else{await navigator.clipboard.writeText(url);setMsg("Link copied ✓")}}}>↗ Share</button>
     <button onClick={download} disabled={downloading} aria-label="Download image"
       className="btn-grey disabled:opacity-50">
       <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={downloading?"animate-bounce":""}>
         <path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M4 21h16"/></svg>
       {downloading?"Downloading…":"Download"}</button>
     <select value={board} onChange={e=>setBoard(e.target.value)} aria-label="Choose board" className="rounded-full bg-neutral-100 px-3 py-2.5 text-sm font-semibold outline-none">
      <option value="">Choose board</option>{boards.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>
     <button onClick={toggleSave} className={saved?"btn bg-ink text-white":"btn-red"}>{saved?"Saved":"Save"}</button>
    </div>
    {pin.is_sponsored&&<p className="mt-4 text-xs font-bold text-neutral-500">SPONSORED · Paid promotion</p>}
    {!pin.is_public&&<p className="mt-4 text-xs font-bold text-neutral-500">🔒 PRIVATE PIN — only you can see this</p>}
    {own&&isLegacyExposed(pin)&&<div className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
      <b>Privacy warning:</b> this private pin was created before private storage existed, so its image is still reachable by direct URL.
      <button disabled={busy} onClick={movePrivate} className="btn-red mt-3 block !py-2 text-sm">
       {busy?"Moving…":"Move image to private storage"}</button></div>}
    <h1 className="mt-5 text-3xl font-extrabold leading-tight sm:text-4xl">{pin.title}</h1>
    {pin.description&&<p className="mt-3 leading-relaxed text-neutral-600">{pin.description}</p>}
    <p className="mt-3 flex flex-wrap gap-2"><span className="chip bg-red-50 text-brand">{categoryName(pin.category)}</span>
     {(pin.tags||[]).map(t=><Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="chip bg-neutral-100">#{t}</Link>)}</p>
    {pin.affiliate_url&&<div className="mt-5 rounded-3xl bg-neutral-50 p-4">
     <a href={pin.affiliate_url} target="_blank" rel="noopener noreferrer sponsored"
      onClick={()=>{adConversion("shop_click");
      const ref=new URLSearchParams(location.search).get("ref");
      supabase.from("affiliate_clicks").insert({pin_id:pin.id,user_id:user?.id||null,referral_code:ref,session_id:adSessionId()}).then(()=>{})}}
      className="btn-red w-full">Shop this look {pin.affiliate_price?`· ${pin.affiliate_price}`:""}{pin.affiliate_merchant?` at ${pin.affiliate_merchant}`:""}</a>
     <p className="mt-2 text-center text-[11px] text-neutral-400">Affiliate link: the creator may earn a commission at no extra cost to you.</p></div>}
    {pin.profiles&&<div className="mt-6 flex items-center gap-3">
     <Link href={`/${pin.profiles.username}`} className="flex min-w-0 items-center gap-3">
      <Avatar url={pin.profiles.avatar_url} name={pin.profiles.display_name} size={48}/>
      <span><b className="block truncate">{pin.profiles.display_name||pin.profiles.username} {pin.profiles.is_premium?"👑":""}</b>
      <span className="text-sm text-neutral-500">@{pin.profiles.username}</span></span></Link>
     {!own&&<button onClick={toggleFollow} className={`ml-auto ${following?"btn-grey":"btn-red"}`}>{following?"Following":"Follow"}</button>}
     {own&&pin.is_public&&<Link href={`/business/new?pin=${pin.id}&type=promoted_pin`} className="btn-red ml-auto">📣 Promote Pin</Link>}
     {own&&<span className="ml-auto flex gap-2">
       <button className="btn-grey" onClick={()=>setEditing(!editing)}>{editing?"Close":"Edit"}</button>
       <button disabled={busy} className="btn-grey !text-red-600" onClick={deletePin}>Delete</button></span>}
    </div>}
    {own&&editing&&<form onSubmit={saveEdit} className="mt-5 grid gap-3 rounded-3xl bg-neutral-50 p-5">
     <label className="text-sm font-bold">Title<input className="input mt-1" required maxLength={120}
       value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
     <label className="text-sm font-bold">Description<textarea className="input mt-1 min-h-24" maxLength={2000}
       value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
     <label className="text-sm font-bold">Category<select className="input mt-1"
       value={form.category} onChange={e=>setForm({...form,category:e.target.value})}>
       {CATEGORIES.map(([s,n])=><option key={s} value={s}>{n}</option>)}</select></label>
     <label className="text-sm font-bold">Tags (comma separated)<input className="input mt-1"
       value={form.tags} onChange={e=>setForm({...form,tags:e.target.value})}/></label>
     <label className="text-sm font-bold">Affiliate link (https)<input className="input mt-1" type="url"
       value={form.affiliate_url} onChange={e=>setForm({...form,affiliate_url:e.target.value})}/></label>
     <label className="flex items-center gap-3 font-semibold">
       <input type="checkbox" checked={form.is_public} className="h-5 w-5 accent-[#E60023]"
         onChange={e=>setForm({...form,is_public:e.target.checked})}/>
       Public pin <span className="text-sm font-normal text-neutral-500">(off = private storage, only you)</span></label>
     <button disabled={busy} className="btn-red">{busy?"Saving…":"Save changes"}</button></form>}
    {msg&&<p className="mt-3 text-sm font-semibold text-brand">{msg}</p>}
    <h2 className="mt-8 font-extrabold">{comments.length} Comments</h2>
    <div className="mt-3 grid gap-4">{roots.map(c=><div key={c.id}>
      <CommentRow c={c} mine={user?.id===c.author_id} onReply={()=>setReplyTo(c.id)} reload={load}/>
      <div className="ml-10 mt-2 grid gap-2">{comments.filter(x=>x.parent_id===c.id).map(x=>
        <CommentRow key={x.id} c={x} mine={user?.id===x.author_id} onReply={()=>setReplyTo(c.id)} reload={load}/>)}</div>
     </div>)}{comments.length===0&&<p className="text-sm text-neutral-400">No comments yet. Start the conversation.</p>}</div>
    <form onSubmit={comment} className="sticky bottom-0 mt-6 flex gap-2 bg-white py-3">
     <input className="input !rounded-full" placeholder={replyTo?"Write a reply…":"Add a comment…"} value={body} onChange={e=>setBody(e.target.value)} maxLength={500}/>
     {replyTo&&<button type="button" className="btn-grey" onClick={()=>setReplyTo(null)}>✕</button>}
     <button className="btn-red">Post</button></form>
   </section></article></main>}
function CommentRow({c,mine,onReply,reload}:{c:any;mine:boolean;onReply:()=>void;reload:()=>void}){
 const[editing,setEditing]=useState(false);const[text,setText]=useState(c.body);
 return <div className="flex gap-2.5">
 <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={34}/>
 <div className="min-w-0 flex-1 text-sm"><Link href={`/${c.profiles?.username}`} className="font-bold hover:underline">{c.profiles?.display_name||c.profiles?.username}</Link>
 {editing?<span className="mt-1 flex gap-2">
   <input className="input !py-2" value={text} maxLength={500} onChange={e=>setText(e.target.value)}/>
   <button className="btn-red !px-4 !py-2" onClick={async()=>{
     const{error}=await supabase.from("comments").update({body:text.trim()}).eq("id",c.id);
     if(!error){setEditing(false);reload()}}}>Save</button></span>
  :<p className="text-neutral-700">{c.body}</p>}
 <span className="mt-0.5 flex gap-3">
  <button onClick={onReply} className="text-xs font-bold text-neutral-400 hover:text-brand">Reply</button>
  {mine&&<><button onClick={()=>setEditing(!editing)} className="text-xs font-bold text-neutral-400 hover:text-brand">Edit</button>
  <button onClick={async()=>{if(confirm("Delete this comment?")){
    await supabase.from("comments").delete().eq("id",c.id);reload()}}}
    className="text-xs font-bold text-neutral-400 hover:text-brand">Delete</button></>}
 </span></div></div>}
