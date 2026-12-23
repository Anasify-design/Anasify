import Link from "next/link";
export const metadata={title:"About"};
export default function About(){return <main className="mx-auto max-w-2xl px-5 py-16 text-center">
 {/* eslint-disable-next-line @next/next/no-img-element */}
 <img src="/app-icon.png" alt="Anasify app icon" className="mx-auto h-32 w-32 rounded-[30px] shadow-card"/>
 <h1 className="mt-6 text-5xl font-extrabold">Anas<span className="text-brand">ify</span></h1>
 <p className="mt-3 text-lg text-neutral-500">Discover. Create. Inspire.</p>
 <p className="mt-6 leading-relaxed text-neutral-600">A visual discovery platform built for ideas: nature, fashion, travel, food, weddings, home decor and everything people dream about. Create pins, save boards, follow creators and build your own corner of the internet.</p>
 <a href="/app-icon.png" download className="btn-red mt-8">Download app icon (1024 PNG)</a>
 <nav className="mt-10 flex flex-wrap justify-center gap-4 font-semibold text-neutral-600">
  <Link href="/help">Help Center</Link><Link href="/contact">Contact</Link>
  <Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link></nav></main>}
