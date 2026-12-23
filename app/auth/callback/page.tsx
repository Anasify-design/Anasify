"use client";import {useEffect,useState} from "react";import {useRouter} from "next/navigation";import {supabase} from "@/lib/supabase";
export default function Callback(){const r=useRouter();const[msg,setMsg]=useState("Signing you in…");
 useEffect(()=>{(async()=>{
  const params=new URLSearchParams(location.search);
  const err=params.get("error_description")||params.get("error");
  if(err){setMsg(err);return}
  const code=params.get("code");
  if(code){const{error}=await supabase.auth.exchangeCodeForSession(code);
   if(error){setMsg(error.message);return}}
  const{data}=await supabase.auth.getSession();
  if(data.session){r.replace("/");r.refresh()}
  else setMsg("This sign-in link has expired. Please log in again.");
 })()},[r]);
 return <main className="p-20 text-center text-neutral-500"><p>{msg}</p>
  <a href="/login" className="mt-4 inline-block font-bold text-brand">Go to Log in</a></main>}
