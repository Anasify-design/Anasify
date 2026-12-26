"use client";
import Link from "next/link";import {useRouter,usePathname} from "next/navigation";import {useEffect,useState} from "react";
import Logo from "./Logo";import Avatar from "./Avatar";import {useAuth} from "./AuthProvider";import {supabase,isConfigured} from "@/lib/supabase";
const links=[["Home","/"],["Explore","/explore"],["Create","/create"],["Boards","/boards"],["Premium","/premium"],["Business","/business"]];
export default function Nav(){
 const{user,profile}=useAuth();const router=useRouter();const path=usePathname();const[q,setQ]=useState("");const[open,setOpen]=useState(false);const[unread,setUnread]=useState(0);
 useEffect(()=>{if(!user){setUnread(0);return}
  const check=()=>supabase.from("notifications").select("id",{count:"exact",head:true})
    .eq("user_id",user.id).eq("is_read",false).then(({count})=>setUnread(count||0));
  check();const t=setInterval(check,60000);return()=>clearInterval(t)},[user,path]);
 const search=(e:React.FormEvent)=>{e.preventDefault();router.push(`/search?q=${encodeURIComponent(q.trim())}`)};
 return <header className="sticky top-0 z-50 bg-white/95 backdrop-blur">
  {!isConfigured&&<p className="bg-ink px-4 py-2 text-center text-xs text-white">Setup needed: add your Supabase URL and anon key (see DEPLOYMENT_GUIDE.md).</p>}
  <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 py-3 sm:gap-3 sm:px-5">
   <Logo/>
   <nav className="ml-1 hidden items-center gap-1 lg:flex">{[...links,["Advertise","/advertise"],...(profile?.is_admin?[["Dashboard","/admin"]]:[])].map(([n,h])=>
    <Link key={h} href={h} className={`rounded-full px-4 py-2.5 font-semibold transition ${path===h?"bg-ink text-white":"hover:bg-neutral-100"}`}>{n}</Link>)}</nav>
   <form onSubmit={search} className="hidden min-w-0 flex-1 md:block">
    <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search for ideas…" className="w-full rounded-full bg-neutral-100 px-5 py-3 outline-none ring-brand transition focus:bg-white focus:ring-2"/></form>
   <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
    {user?<>
      <Link href="/notifications" aria-label={`Notifications${unread?`, ${unread} unread`:""}`} className="relative grid h-11 w-11 place-items-center rounded-full text-xl hover:bg-neutral-100">🔔
        {unread>0&&<span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">{unread>99?"99+":unread}</span>}</Link>
      <Link href={profile?`/${profile.username}`:"/settings/profile"} aria-label="Your profile"><Avatar url={profile?.avatar_url} name={profile?.display_name||profile?.username} size={40}/></Link>
      <button className="hidden rounded-full px-3 py-2 text-sm font-semibold hover:bg-neutral-100 sm:block" onClick={async()=>{await supabase.auth.signOut();router.push("/")}}>Log out</button>
    </>:<>
      <Link href="/login" className="btn-grey !px-3.5 !py-2.5 text-sm sm:!px-5">Log in</Link>
      <Link href="/signup" className="btn-red !px-3.5 !py-2.5 text-sm sm:!px-5">Sign up</Link>
    </>}
    <button onClick={()=>setOpen(!open)} aria-label="Menu" className="grid h-11 w-11 place-items-center rounded-full text-xl hover:bg-neutral-100 lg:hidden">☰</button>
   </div>
  </div>
  <form onSubmit={search} className="px-3 pb-3 md:hidden"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search for ideas…" className="w-full rounded-full bg-neutral-100 px-5 py-3 outline-none focus:ring-2 focus:ring-brand"/></form>
  {open&&<nav className="grid gap-1 border-t px-4 py-3 lg:hidden">{[...links,["Notifications","/notifications"],["Advertise","/advertise"],["Payments","/payments"],["Affiliate","/affiliate"],...(profile?.is_admin?[["Dashboard","/admin"]]:[]),["Monetization","/monetization"],["About","/about"],["Help","/help"],["Privacy","/privacy"],["Terms","/terms"],["Contact","/contact"]].map(([n,h])=>
   <Link key={h} href={h} onClick={()=>setOpen(false)} className="rounded-2xl px-4 py-3 font-semibold hover:bg-neutral-100">{n}</Link>)}</nav>}
 </header>}
