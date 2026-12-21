"use client";import {useState} from "react";import {supabase} from "@/lib/supabase";
export default function P(){const[email,setEmail]=useState("");const[msg,setMsg]=useState("");const[pw,setPw]=useState("");
 return <main className="mx-auto max-w-md px-4 py-16"><h1 className="text-3xl font-extrabold">Reset password</h1>
 <p className="mt-2 text-neutral-500">We will email you a secure reset link.</p>
 <form className="mt-6 grid gap-3" onSubmit={async e=>{e.preventDefault();
   const{error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${location.origin}/forgot-password`});
   setMsg(error?error.message:"Reset link sent. Check your inbox.")}}>
  <input className="input" type="email" required placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)}/>
  <button className="btn-red">Send reset link</button></form>
 <div className="mt-10 border-t pt-6"><p className="font-bold">Arrived from the reset email?</p>
 <form className="mt-3 grid gap-3" onSubmit={async e=>{e.preventDefault();
   const{error}=await supabase.auth.updateUser({password:pw});setMsg(error?error.message:"Password changed ✓ You can now log in.")}}>
  <input className="input" type="password" minLength={8} required placeholder="New password" value={pw} onChange={e=>setPw(e.target.value)}/>
  <button className="btn-grey">Save new password</button></form></div>
 {msg&&<p className="mt-4 rounded-2xl bg-neutral-100 p-3 text-sm">{msg}</p>}</main>}
