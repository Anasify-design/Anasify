"use client";import {Suspense} from "react";import {useSearchParams} from "next/navigation";import Feed from "@/components/Feed";import Link from "next/link";
const TRENDING=["lehenga","Santorini sunset","home decor","healthy recipes","wedding ideas","travel","cars","photography"];
function Inner(){const q=useSearchParams().get("q")||"";
 return <><section className="mx-auto max-w-[1500px] px-5 pt-8"><h1 className="text-4xl font-extrabold">Search</h1>
 <p className="mt-3 text-sm font-bold text-neutral-500">TRENDING SEARCHES</p>
 <div className="mt-2 flex flex-wrap gap-2">{TRENDING.map(t=><Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="chip bg-neutral-100 hover:bg-red-50 hover:text-brand">↗ {t}</Link>)}</div></section>
 <Feed initialQuery={q} key={q} placement="search"/></>}
export default function Search(){return <Suspense fallback={<p className="p-16 text-center">Loading…</p>}><Inner/></Suspense>}
