"use client";
import {useEffect,useState} from "react";import {useRouter} from "next/navigation";
import Protected from "@/components/Protected";import {useAuth} from "@/components/AuthProvider";import Avatar from "@/components/Avatar";import {supabase} from "@/lib/supabase";import {validateImage,imagePath,ACCEPT_IMAGES,isHttpsUrl} from "@/lib/images";
function Inner(){const{user,profile,refresh}=useAuth();const r=useRouter();
 const[name,setName]=useState("");const[bio,setBio]=useState("");const[website,setWebsite]=useState("");const[msg,setMsg]=useState("");
 useEffect(()=>{if(profile){setName(profile.display_name||"");setBio(profile.bio||"");setWebsite(profile.website||"")}},[profile]);
 async function upload(f:File,kind:"avatar_url"|"cover_url"){if(!user)return;
  const bad=validateImage(f,5);if(bad){setMsg(bad);return}
  const path=imagePath(user.id,f,kind==="avatar_url"?"avatar-":"cover-");
  const{error}=await supabase.storage.from("avatars").upload(path,f,{upsert:false,contentType:f.type});
  if(error){setMsg(error.message);return}
  const{data:{publicUrl}}=supabase.storage.from("avatars").getPublicUrl(path);
  const{error:ue}=await supabase.from("profiles").update({[kind]:publicUrl}).eq("id",user.id);
  if(ue){setMsg(ue.message);return} await refresh();setMsg("Photo updated ✓")}
 return <main className="mx-auto max-w-xl px-4 py-12"><h1 className="text-4xl font-extrabold">Edit profile</h1>
  <div className="mt-7 flex items-center gap-4"><Avatar url={profile?.avatar_url} name={name||profile?.username} size={88}/>
   <div className="grid gap-2">
    <label className="btn-red cursor-pointer">Change photo<input type="file" accept={ACCEPT_IMAGES} className="hidden" onChange={e=>e.target.files?.[0]&&upload(e.target.files[0],"avatar_url")}/></label>
    <label className="btn-grey cursor-pointer">Cover photo<input type="file" accept={ACCEPT_IMAGES} className="hidden" onChange={e=>e.target.files?.[0]&&upload(e.target.files[0],"cover_url")}/></label>
   </div></div>
  <form className="mt-7 grid gap-3" onSubmit={async e=>{e.preventDefault();if(!user)return;
    const{error}=await supabase.from("profiles").update({display_name:name,bio,website:website||null}).eq("id",user.id);
    if(error)setMsg(error.message);else{await refresh();r.push(`/${profile?.username}`)}}}>
   <label className="text-sm font-bold">Username<input className="input mt-1 bg-neutral-50" value={profile?.username||""} disabled/></label>
   <label className="text-sm font-bold">Display name<input className="input mt-1" value={name} onChange={e=>setName(e.target.value)} required/></label>
   <label className="text-sm font-bold">Bio<textarea className="input mt-1 min-h-24" maxLength={240} value={bio} onChange={e=>setBio(e.target.value)} placeholder="Discover. Create. Inspire."/></label>
   <label className="text-sm font-bold">Website<input className="input mt-1" type="url" value={website} onChange={e=>setWebsite(e.target.value)} placeholder="https://…"/></label>
   {msg&&<p className="rounded-2xl bg-neutral-100 p-3 text-sm">{msg}</p>}
   <button className="btn-red !py-3.5">Save profile</button></form></main>}
export default function P(){return <Protected><Inner/></Protected>}
