"use client";
import {useEffect,useState} from "react";import {useRouter} from "next/navigation";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";
import {supabase} from "@/lib/supabase";import {CATEGORIES} from "@/lib/categories";import type {Board} from "@/lib/types";
function Inner(){const{user}=useAuth();const r=useRouter();
 const[file,setFile]=useState<File|null>(null);const[preview,setPreview]=useState("");const[title,setTitle]=useState("");
 const[desc,setDesc]=useState("");const[cat,setCat]=useState("nature");const[tags,setTags]=useState("");
 const[pub,setPub]=useState(true);const[boards,setBoards]=useState<Board[]>([]);const[board,setBoard]=useState("");
 const[affUrl,setAffUrl]=useState("");const[affPrice,setAffPrice]=useState("");const[affMerchant,setAffMerchant]=useState("");
 const[busy,setBusy]=useState(false);const[err,setErr]=useState("");const[progress,setProgress]=useState(0);
 useEffect(()=>{if(user)supabase.from("boards").select("*").eq("owner_id",user.id).then(({data})=>setBoards((data||[]) as Board[]))},[user]);
 function pick(f?:File){if(!f)return;
  if(!f.type.startsWith("image/")){setErr("Please choose an image file.");return}
  if(f.size>10*1024*1024){setErr("Image must be under 10 MB.");return}
  setFile(f);setPreview(URL.createObjectURL(f));setErr("")}
 async function publish(e:React.FormEvent){e.preventDefault();if(!user||!file)return;setBusy(true);setErr("");setProgress(25);
  const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
  const path=`${user.id}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const{error:up}=await supabase.storage.from("pins").upload(path,file,{cacheControl:"3600",upsert:false});
  if(up){setErr(up.message);setBusy(false);return} setProgress(65);
  const{data:{publicUrl}}=supabase.storage.from("pins").getPublicUrl(path);
  const{data:pin,error}=await supabase.from("pins").insert({author_id:user.id,title:title.trim(),description:desc.trim()||null,
   image_url:publicUrl,image_path:path,category:cat,tags:tags.split(",").map(t=>t.trim().toLowerCase()).filter(Boolean),
   is_public:pub,affiliate_url:affUrl||null,affiliate_price:affPrice||null,affiliate_merchant:affMerchant||null}).select().single();
  if(error){setErr(error.message);setBusy(false);return}
  if(board&&pin)await supabase.from("board_pins").insert({board_id:board,pin_id:pin.id,added_by:user.id});
  setProgress(100);r.push(`/pin/${pin.id}`)}
 return <main className="mx-auto max-w-5xl px-4 py-10"><h1 className="text-4xl font-extrabold">Create Pin</h1>
 <p className="mt-2 text-neutral-500">Public pins appear in the Home and Explore feed for everyone.</p>
 <form onSubmit={publish} className="mt-8 grid gap-8 md:grid-cols-2">
  <label onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();pick(e.dataTransfer.files[0])}}
   className="grid min-h-[420px] cursor-pointer place-items-center overflow-hidden rounded-[28px] border-2 border-dashed border-neutral-300 bg-neutral-50 text-center transition hover:border-brand">
   {preview?<>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={preview} alt="Preview" className="h-full w-full object-cover"/></>
   :<span className="p-8"><span className="text-5xl">⬆</span><b className="mt-3 block">Drag & drop or click to upload</b>
     <span className="text-sm text-neutral-500">JPG, PNG, WebP · max 10 MB · vertical works best</span></span>}
   <input type="file" accept="image/*" className="hidden" onChange={e=>pick(e.target.files?.[0])}/></label>
  <div className="grid content-start gap-3">
   <input className="input text-lg font-bold" placeholder="Add a title" required maxLength={120} value={title} onChange={e=>setTitle(e.target.value)}/>
   <textarea className="input min-h-28" placeholder="Tell everyone what your Pin is about…" value={desc} onChange={e=>setDesc(e.target.value)}/>
   <select className="input" value={cat} onChange={e=>setCat(e.target.value)}>{CATEGORIES.map(([s,n])=><option key={s} value={s}>{n}</option>)}</select>
   <input className="input" placeholder="Tags, separated by commas" value={tags} onChange={e=>setTags(e.target.value)}/>
   <select className="input" value={board} onChange={e=>setBoard(e.target.value)}><option value="">No board</option>{boards.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}</select>
   <label className="flex items-center gap-3 rounded-2xl bg-neutral-50 p-4 font-semibold"><input type="checkbox" checked={pub} onChange={e=>setPub(e.target.checked)} className="h-5 w-5 accent-[#E60023]"/> Public pin <span className="text-sm font-normal text-neutral-500">(off = only you)</span></label>
   <details className="rounded-2xl bg-neutral-50 p-4"><summary className="cursor-pointer font-bold">Affiliate link (optional)</summary>
    <div className="mt-3 grid gap-2"><input className="input" type="url" placeholder="https://your-affiliate-link" value={affUrl} onChange={e=>setAffUrl(e.target.value)}/>
    <input className="input" placeholder="Price, e.g. Rs 2,999" value={affPrice} onChange={e=>setAffPrice(e.target.value)}/>
    <input className="input" placeholder="Merchant name" value={affMerchant} onChange={e=>setAffMerchant(e.target.value)}/>
    <p className="text-xs text-neutral-500">A disclosure is shown automatically on the pin.</p></div></details>
   {err&&<p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
   {busy&&<div className="h-2 overflow-hidden rounded-full bg-neutral-100"><div className="h-full bg-brand transition-all" style={{width:`${progress}%`}}/></div>}
   <button disabled={busy||!file} className="btn-red !py-3.5 text-base">{busy?"Publishing…":"Publish"}</button>
  </div></form></main>}
export default function P(){return <Protected><Inner/></Protected>}
