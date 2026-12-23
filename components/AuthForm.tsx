"use client";
import {useState} from "react";import Link from "next/link";import {useRouter} from "next/navigation";import {supabase} from "@/lib/supabase";import {RESERVED_USERNAMES} from "@/lib/images";
export default function AuthForm({mode}:{mode:"login"|"signup"}){
 const r=useRouter();const[email,setEmail]=useState("");const[password,setPassword]=useState("");
 const[username,setUsername]=useState("");const[name,setName]=useState("");const[err,setErr]=useState("");const[info,setInfo]=useState("");const[busy,setBusy]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setErr("");setBusy(true);
  if(mode==="signup"){
   const clean=username.trim().toLowerCase().replace(/[^a-z0-9_]/g,"");
   if(clean.length<3||clean.length>30){setErr("Username must be 3-30 letters, numbers or underscores.");setBusy(false);return}
   if(RESERVED_USERNAMES.has(clean)){setErr("That username is reserved. Try another.");setBusy(false);return}
   if(password.length<8){setErr("Password must be at least 8 characters.");setBusy(false);return}
   const{data:taken}=await supabase.from("profiles").select("id").eq("username",clean).maybeSingle();
   if(taken){setErr("That username is taken. Try another.");setBusy(false);return}
   const{data,error}=await supabase.auth.signUp({email,password,options:{data:{username:clean,display_name:name||clean},emailRedirectTo:`${location.origin}/auth/callback`}});
   if(error)setErr(error.message);
   else if(!data.session)setInfo("Account created. Check your email to confirm your account, then log in. No email? Use the resend button below.");
   else r.push(`/${clean}`);
  }else{
   const{error}=await supabase.auth.signInWithPassword({email,password});
   if(error)setErr(/email not confirmed/i.test(error.message)?"Please confirm your email first — check your inbox, or resend the confirmation below.":error.message);
   else{const next=new URLSearchParams(location.search).get("next");
    r.push(next&&next.startsWith("/")&&!next.startsWith("//")?next:"/");r.refresh()}
  } setBusy(false)}
 async function google(){const{error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:`${location.origin}/auth/callback`}});
  if(error)setErr(error.message+" — enable Google in Supabase > Authentication > Providers first (see guide).")}
 return <main className="mx-auto max-w-md px-4 py-12">
  <div className="rounded-[32px] bg-white p-8 shadow-card">
   {/* eslint-disable-next-line @next/next/no-img-element */}
   <img src="/app-icon.png" alt="Anasify" className="mx-auto h-16 w-16 rounded-2xl"/>
   <h1 className="mt-4 text-center text-3xl font-extrabold">{mode==="signup"?"Welcome to Anasify":"Welcome back"}</h1>
   <p className="mt-1 text-center text-sm text-neutral-500">Discover. Create. Inspire.</p>
   <form onSubmit={submit} className="mt-7 grid gap-3">
    {mode==="signup"&&<><input className="input" placeholder="Full name" value={name} onChange={e=>setName(e.target.value)} required/>
     <input className="input" placeholder="Username (e.g. anas)" value={username} onChange={e=>setUsername(e.target.value)} required/></>}
    <input className="input" type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/>
    <input className="input" type="password" placeholder="Password (8+ characters)" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/>
    {err&&<p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
    {info&&<p className="rounded-2xl bg-green-50 p-3 text-sm text-green-700">{info}</p>}
    <button disabled={busy} className="btn-red w-full !py-3.5">{busy?"Please wait…":mode==="signup"?"Create account":"Log in"}</button>
   </form>
   <button onClick={google} className="btn-grey mt-3 w-full !py-3.5"><b>G</b> Continue with Google</button>
   <button className="mt-3 w-full text-sm font-semibold text-neutral-500 hover:text-brand" onClick={async()=>{
     if(!email){setErr("Type your email above first, then resend.");return}
     const{error}=await supabase.auth.resend({type:"signup",email,options:{emailRedirectTo:`${location.origin}/auth/callback`}});
     setInfo(error?error.message:"Confirmation email sent again. Check your inbox and spam folder.")}}>
     Resend confirmation email</button>
   {mode==="login"?<p className="mt-5 text-center text-sm"><Link className="font-bold" href="/forgot-password">Forgot password?</Link><br/><br/>New here? <Link className="font-bold text-brand" href="/signup">Sign up</Link></p>
    :<p className="mt-5 text-center text-sm">Already have an account? <Link className="font-bold text-brand" href="/login">Log in</Link></p>}
  </div></main>}
