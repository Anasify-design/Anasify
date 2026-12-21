"use client";import {useEffect,useState} from "react";
export default function Splash(){const[show,setShow]=useState(true);
 useEffect(()=>{if(sessionStorage.getItem("anasify-splash")){setShow(false);return}
  const t=setTimeout(()=>{setShow(false);sessionStorage.setItem("anasify-splash","1")},1400);return()=>clearTimeout(t)},[]);
 if(!show)return null;
 return <button onClick={()=>setShow(false)} className="fixed inset-0 z-[100] grid place-items-center bg-white" aria-label="Skip splash">
  <span className="animate-pop text-center">
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src="/app-icon.png" alt="Anasify" className="mx-auto h-28 w-28 rounded-[28px] shadow-card"/>
  <span className="mt-5 block text-4xl font-extrabold tracking-tight">Anas<span className="text-brand">ify</span></span>
  <span className="mt-2 block text-neutral-500">Discover. Create. Inspire.</span>
  <span className="mx-auto mt-6 block h-1.5 w-40 overflow-hidden rounded-full bg-neutral-100"><span className="block h-full w-2/3 animate-pulse rounded-full bg-brand"/></span>
  </span></button>}
