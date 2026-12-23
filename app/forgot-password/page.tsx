"use client";import {useEffect,useState} from "react";import Link from "next/link";import {supabase} from "@/lib/supabase";
export default function P(){const[email,setEmail]=useState("");const[msg,setMsg]=useState("");const[pw,setPw]=useState("");
 const[recovery,setRecovery]=useState(false);const[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(location.hash.includes("type=recovery")||location.search.includes("type=recovery"))setRecovery(true);
  const{data:sub}=supabase.auth.onAuthStateChange(e=>{if(e==="PASSWORD_RECOVERY")setRecovery(true)});
  return()=>sub.subscription.unsubscribe()},[]);
 return <main className="mx-auto max-w-md px-4 py-16"><h1 className="text-3xl font-extrabold">Reset password</h1>
 <p className="mt-2 text-neutral-500">We will email you a secure reset link.</p>
 <form className="mt-6 grid gap-3" onSubmit={async e=>{e.preventDefault();setBusy(true);
   const{error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${location.origin}/forgot-password`});
   setBusy(false);
   setMsg(error?error.message:"If an account exists for that email, a reset link is on its way. Check your inbox and spam folder.")}}>
  <input className="input" type="email" required placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)}/>
  <button disabled={busy} className="btn-red">{busy?"Sending…":"Send reset link"}</button></form>
 {recovery&&<div className="mt-10 border-t pt-6"><p className="font-bold">Choose a new password</p>
 <form className="mt-3 grid gap-3" onSubmit={async e=>{e.preventDefault();setBusy(true);
   const{error}=await supabase.auth.updateUser({password:pw});setBusy(false);
   if(error)setMsg(error.message);
   else{setMsg("Password changed ✓ Please log in with your new password.");await supabase.auth.signOut()}}}>
  <input className="input" type="password" minLength={8} required placeholder="New password (8+ characters)" value={pw} onChange={e=>setPw(e.target.value)}/>
  <button disabled={busy} className="btn-grey">Save new password</button></form></div>}
 {msg&&<p className="mt-4 rounded-2xl bg-neutral-100 p-3 text-sm">{msg}</p>}
 <p className="mt-6 text-center text-sm"><Link className="font-bold text-brand" href="/login">Back to Log in</Link></p></main>}
