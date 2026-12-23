import Link from "next/link";
export default function NotFound(){return <main className="mx-auto max-w-md px-5 py-24 text-center">
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src="/app-icon.png" alt="Anasify" className="mx-auto h-20 w-20 rounded-3xl"/>
 <h1 className="mt-6 text-4xl font-extrabold">Page not found</h1>
 <p className="mt-3 text-neutral-500">This page does not exist, or the pin/profile is private.</p>
 <div className="mt-7 flex justify-center gap-3">
  <Link href="/" className="btn-red">Go home</Link>
  <Link href="/explore" className="btn-grey">Explore</Link></div></main>}
