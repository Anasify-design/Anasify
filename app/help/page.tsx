import Link from "next/link";
export const metadata={title:"Help Center"};
const faqs=[
 ["How do I create a pin?","Tap Create, upload an image (JPG, PNG, WebP, GIF or AVIF, up to 10 MB), add a title, category and tags, then Publish. Public pins appear in Home and Explore for everyone."],
 ["What is a private pin?","Turn the Public switch off when creating or editing a pin. Private pins are stored in private storage and only you can see the image, even with a direct link."],
 ["How do boards work?","Boards are collections of pins. Create one from the Boards page, then Save any pin into it. Private boards are visible only to you."],
 ["Why can\u2019t I see my saved pins on my public profile?","Your saved list is private by design. Only you see the Saved tab on your own profile."],
 ["How do I reset my password?","Use \u201cForgot password?\u201d on the Log in page. We email you a secure reset link."],
 ["Google login is not working","Make sure pop-ups/redirects are allowed and try again. You can always log in with email and password instead."],
 ["What is Anasify Premium?","Premium removes ads and adds a gold badge: Rs 499/month or Rs 3,999/year. Checkout opens when payments are connected — until then nothing is charged."],
 ["How do I report a problem?","Send us a message from the Contact page with your username and what happened."]];
export default function Help(){return <main className="mx-auto max-w-3xl px-5 py-14">
 <h1 className="text-4xl font-extrabold">Help Center</h1>
 <p className="mt-2 text-neutral-500">Quick answers about using Anasify.</p>
 <div className="mt-8 grid gap-3">{faqs.map(([q,a])=>
  <details key={q} className="rounded-3xl bg-neutral-50 p-5">
   <summary className="cursor-pointer font-bold">{q}</summary>
   <p className="mt-2 leading-relaxed text-neutral-600">{a}</p></details>)}</div>
 <p className="mt-8 text-neutral-600">Still stuck? <Link className="font-bold text-brand" href="/contact">Contact us</Link> and we will help.</p>
 </main>}
