"use client";import {useEffect} from "react";import {useRouter} from "next/navigation";import {supabase} from "@/lib/supabase";
export default function Callback(){const r=useRouter();
 useEffect(()=>{(async()=>{await supabase.auth.getSession();r.replace("/")})()},[r]);
 return <main className="p-20 text-center text-neutral-500">Signing you in…</main>}
