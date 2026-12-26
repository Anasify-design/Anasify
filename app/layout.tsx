import type {Metadata,Viewport} from "next";import "./globals.css";
import AuthProvider from "@/components/AuthProvider";import Nav from "@/components/Nav";import Splash from "@/components/Splash";import Link from "next/link";
export const metadata:Metadata={metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_URL||"https://anasify-orpin.vercel.app"),title:{default:"Anasify — Discover. Create. Inspire.",template:"%s · Anasify"},
 description:"Anasify is a visual discovery platform. Discover ideas, create pins, save boards and inspire the world.",
 icons:{icon:"/favicon.png",apple:"/app-icon.png"},openGraph:{title:"Anasify",description:"Discover. Create. Inspire.",images:["/app-icon.png"]}};
export const viewport:Viewport={width:"device-width",initialScale:1,themeColor:"#E60023"};
export default function RootLayout({children}:{children:React.ReactNode}){return(
 <html lang="en"><body><AuthProvider><Splash/><Nav/>{children}
 <footer className="border-t px-5 py-10 text-center text-sm text-neutral-500">
  {/* eslint-disable-next-line @next/next/no-img-element */}
  <img src="/app-icon.png" alt="Anasify" className="mx-auto h-12 w-12 rounded-2xl"/>
  <p className="mt-3 font-bold text-ink">Anas<span className="text-brand">ify</span></p><p>Discover. Create. Inspire.</p>
  <nav className="mt-4 flex flex-wrap justify-center gap-4 font-semibold">
   <Link href="/explore">Explore</Link><Link href="/premium">Premium</Link><Link href="/business">Business</Link><Link href="/advertise">Advertise</Link><Link href="/affiliate">Affiliate</Link>
   <Link href="/monetization">Monetization</Link><Link href="/about">About</Link><Link href="/help">Help</Link><Link href="/contact">Contact</Link><Link href="/privacy">Privacy Policy</Link><Link href="/terms">Terms of Service</Link></nav>
  <p className="mt-4">© {new Date().getFullYear()} Anasify</p></footer>
 <nav className="fixed inset-x-3 bottom-3 z-50 flex justify-around rounded-full bg-white/95 py-2.5 text-[11px] font-bold shadow-card backdrop-blur md:hidden">
  {[["🏠","Home","/"],["🧭","Explore","/explore"],["＋","Create","/create"],["🔔","Alerts","/notifications"],["👤","Profile","/settings/profile"]].map(([i,n,h])=>
   <Link key={h} href={h} className="grid place-items-center px-2"><span className="text-lg">{i}</span>{n}</Link>)}</nav>
 </AuthProvider></body></html>)}
