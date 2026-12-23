"use client";import {useAuth} from "./AuthProvider";import Link from "next/link";import {ReactNode} from "react";import {usePathname} from "next/navigation";
export default function Protected({children}:{children:ReactNode}){const{user,loading}=useAuth();const path=usePathname();
 if(loading)return <main className="p-16 text-center text-neutral-500">Loading…</main>;
 if(!user)return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="text-3xl font-extrabold">Log in to continue</h1>
  <p className="mt-3 text-neutral-500">This part of Anasify needs your own account.</p>
  <div className="mt-6 flex justify-center gap-3"><Link className="btn-grey" href={`/login?next=${encodeURIComponent(path||"/")}`}>Log in</Link><Link className="btn-red" href="/signup">Sign up</Link></div></main>;
 return <>{children}</>}
