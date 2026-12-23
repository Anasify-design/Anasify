"use client";import {useState} from "react";import {supabase} from "@/lib/supabase";import {useAuth} from "@/components/AuthProvider";
export default function Contact(){const{user,profile}=useAuth();
 const[name,setName]=useState("");const[email,setEmail]=useState("");const[message,setMessage]=useState("");
 const[msg,setMsg]=useState("");const[busy,setBusy]=useState(false);
 return <main className="mx-auto max-w-xl px-5 py-14">
 <h1 className="text-4xl font-extrabold">Contact Anasify</h1>
 <p className="mt-2 text-neutral-500">Questions, problems or feedback — send a message and the Anasify team will read it.</p>
 <form className="mt-8 grid gap-3" onSubmit={async e=>{e.preventDefault();setBusy(true);setMsg("");
   const{error}=await supabase.from("support_messages").insert({
     user_id:user?.id||null,
     name:(name||profile?.display_name||profile?.username||"").trim().slice(0,80),
     email:(email||user?.email||"").trim().slice(0,200),
     message:message.trim().slice(0,2000)});
   setBusy(false);
   if(error)setMsg(error.message);
   else{setMessage("");setMsg("Message sent ✓ Thank you — we will get back to you by email.")}}}>
  <input className="input" placeholder="Your name" required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
  <input className="input" type="email" placeholder="Your email" required maxLength={200} value={email} onChange={e=>setEmail(e.target.value)}/>
  <textarea className="input min-h-36" placeholder="How can we help?" required maxLength={2000} value={message} onChange={e=>setMessage(e.target.value)}/>
  {msg&&<p className="rounded-2xl bg-neutral-100 p-3 text-sm">{msg}</p>}
  <button disabled={busy} className="btn-red !py-3.5">{busy?"Sending…":"Send message"}</button>
 </form></main>}
