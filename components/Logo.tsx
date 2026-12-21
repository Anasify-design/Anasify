import Link from "next/link";
export default function Logo({size=38}:{size?:number}){return(
 <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Anasify home">
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src="/app-icon.png" alt="Anasify" width={size} height={size} className="rounded-xl shadow-sm"/>
  <span className="hidden text-[22px] font-extrabold tracking-tight min-[420px]:block">Anas<span className="text-brand">ify</span></span>
 </Link>)}
