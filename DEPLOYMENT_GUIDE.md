# Anasify Deployment Guide — for beginners

You will make 3 free accounts (Supabase, GitHub, Vercel) and connect them.
Total time: about 30–45 minutes. No coding needed. Do the steps in order.
**Never send your keys or passwords to anyone in chat — not even to me.**

What each thing does:
- **Supabase** = your users, database and image storage (the brain)
- **GitHub** = where your code lives (the safe)
- **Vercel** = puts the website on the internet (the shop front)

---

## PART 1 — Supabase (database + accounts + images)

1. Go to **supabase.com** → **Start your project** → sign up (GitHub login is easiest).
2. **New project**. Name: `anasify`. Create a strong database password and
   save it in your own notes (you rarely need it). Region: choose the one
   closest to your users (for Pakistan, Singapore is a good choice). Create.
   Wait 1–2 minutes while it builds.
3. Left menu → **SQL Editor** → **New query**.
4. Open the file **`supabase/schema.sql`** from this package, copy **all** of
   it, paste it in the SQL Editor, press **Run** (bottom right).
   You should see "Success". This one step creates all 12 tables, all
   security rules, the 16 categories, and the `pins` + `avatars` image
   buckets. (So you do **not** need to create buckets by hand. To check:
   **Storage** in the left menu should show `pins` and `avatars`.)
5. Left menu → **Project Settings** (gear) → **API**. Keep this tab open.
   You need two values:
   - **Project URL** → this is `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → this is `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - ⚠️ The **service_role** key on the same page is a master key.
     Never copy it into the website, GitHub, or any chat. Ever.
6. Optional, makes testing easier: **Authentication → Providers → Email** →
   you may turn **Confirm email** OFF while testing, then turn it back ON
   before inviting the public.

### Google sign-in (optional, can do later)
The "Continue with Google" button is already in the code. To switch it on:
Supabase **Authentication → Providers → Google** and follow Supabase's own
instructions there (it asks for a Google Cloud Client ID + Secret, and shows
you the callback URL to paste into Google Cloud). Email/password works
without this.

## PART 2 — GitHub (your code)

1. Go to **github.com** → sign up free.
2. **+** (top right) → **New repository**. Name: `anasify`. Choose
   **Private** (your code, your choice — Private is fine and free).
   Do not add a README. **Create repository**.
3. On the new repo page click **uploading an existing file**.
4. Unzip this package on your computer. Drag **everything inside the
   `anasify` folder** (app, components, lib, public, supabase, package.json,
   etc. — not the zip itself, and not an extra outer folder) into GitHub.
   `package.json` must sit at the top level of the repo.
5. **Commit changes**. Check you can see `package.json` and `app` in the repo.
   There are no keys in this code, so this is safe.

## PART 3 — Vercel (go live)

1. Go to **vercel.com** → **Sign Up** → **Continue with GitHub** (Hobby/free).
2. **Add New… → Project** → find `anasify` → **Import**.
3. Vercel detects Next.js automatically. Change nothing except:
   open **Environment Variables** and add these two, exactly:
   - Name `NEXT_PUBLIC_SUPABASE_URL` → paste your Project URL from Part 1
   - Name `NEXT_PUBLIC_SUPABASE_ANON_KEY` → paste your anon public key
4. **Deploy**. Wait 1–3 minutes. You get a public link like
   `anasify-xxxx.vercel.app`. That is your real website. 🎉

## PART 4 — Connect the login URLs (important!)

So email confirmation and password reset return to your site:

1. Supabase → **Authentication → URL Configuration**.
2. **Site URL**: your Vercel link, e.g. `https://anasify-xxxx.vercel.app`
3. **Redirect URLs**: add both
   - `https://anasify-xxxx.vercel.app/auth/callback`
   - `https://anasify-xxxx.vercel.app/forgot-password`
   (Later, when you add a custom domain, add the same two with that domain,
   and update Site URL.)
4. Save.

## PART 5 — Test everything (10 minutes, use 2 accounts)

Make Account A (you, e.g. `anas`) and Account B (a second email). Tick each:

- [ ] Sign up A → profile is created automatically at `/anas`
- [ ] Log out, log back in → still you. Refresh → still logged in
- [ ] Edit profile: photo, cover, bio → refresh → saved
- [ ] Create a board (public) and one private board
- [ ] Create a **public** pin with image, tags, category → it appears on
      Home and Explore, even logged out / in a private browser window
- [ ] Create a **private** pin → Account B cannot see it anywhere
- [ ] Search a word from the pin title → found. Category chip → filters
- [ ] As B: Like, Save to a board, Share (link copies), comment, reply
- [ ] As B: Follow A. As A: notifications show like/save/comment/follow
- [ ] As B: try to open A's private pin link directly → "Pin not found" ✔
- [ ] Affiliate pin: add a shop link → button + disclosure show; clicking
      adds a row in Supabase Table Editor → `affiliate_clicks`
- [ ] Business page: save a campaign → status "pending payment"
- [ ] Phone check: Sign Up visible, search full width, bottom nav works
- [ ] Forgot password → email arrives → new password works
- [ ] Close the browser, reopen tomorrow → all data still there

If all boxes tick, Anasify is real and public. Invite people.

## PART 6 — Later, when you are ready

- **Your own domain** (e.g. anasify.com): buy it from any registrar, then
  Vercel → Project → **Settings → Domains** → add it and follow the DNS
  instructions Vercel shows. Then redo Part 4 with the new domain.
- **Premium payments (Pakistan)**: open a **Safepay** account (CNIC, bank
  maintenance certificate, FBR NTN). A developer then connects Safepay
  checkout to the Premium button and, after a successful payment webhook,
  sets `profiles.is_premium = true`. Until then you can grant Premium by
  hand: Supabase Table Editor → `profiles` → set `is_premium` to true.
  The same applies to Sponsored: set `pins.is_sponsored = true` for a paid
  campaign. Users can never do this themselves — the database blocks it.
- **Ads**: on a website Google uses **AdSense** (AdMob is only for published
  Android/iOS apps). The labelled AD slots are already in the feed and
  hidden for Premium; paste your AdSense unit there after approval. AdSense
  usually wants real content and some traffic first.
- **Mobile app later**: this same Supabase backend can power an Android/iOS
  app (then AdMob applies). Your 1024px icon is in `public/app-icon.png`.
- **Updating the site**: change code → upload to GitHub → Vercel redeploys
  automatically. Your database and users are never touched by a deploy.

## Costs and free limits

Free tiers change, so always check supabase.com/pricing and
vercel.com/pricing. In general: Supabase free includes a real Postgres
database, auth users and image storage that comfortably cover a launch
(roughly 500 MB database / 1 GB storage at the time of writing; free
projects may pause after long inactivity — one click wakes them). Vercel
Hobby is free for personal projects. You pay only when you grow: typical
first upgrades are Supabase Pro and a custom domain (~$10–15/year).
Watch image size — storage is what fills first.

## Security notes (read once, remember forever)

1. `service_role` key = master key. Never in code, GitHub, screenshots, chat.
2. The anon key in Vercel is fine and meant to be public — Row Level
   Security in `schema.sql` is what protects data. Do not disable RLS.
3. Turn **Confirm email** ON before public launch. Use strong, different
   passwords for Supabase, GitHub, Vercel, and turn on 2FA on all three.
4. Moderate: you can delete any pin/user from Supabase Table Editor /
   Authentication. Add Terms + Privacy pages before taking payments.
5. Backups: Supabase paid plans back up daily; on free, occasionally export
   important tables (Table Editor → ⋯ → Export).

## Troubleshooting

| Problem | Fix |
|---|---|
| "Setup needed" black bar on site | Env vars missing/misspelled in Vercel → fix, then **Redeploy** |
| Signup works, no profile | Re-run `schema.sql` (safe), check Authentication → Users |
| "Email not confirmed" | Check spam, or turn Confirm email off while testing |
| Reset/confirm link goes to localhost | Part 4 not done — set Site URL + Redirect URLs |
| Image upload fails | Storage shows `pins`/`avatars`? If not, re-run `schema.sql`. Image under 10 MB? |
| Pin uploads but feed empty | Pin set to private? Or a category/search filter is on — press All ideas / Clear |
| Vercel build fails, "no package.json" | Code uploaded inside an extra folder — `package.json` must be at repo top |
| Google button errors | Google provider not enabled in Supabase yet (Part 1, optional) |
| Changed env vars, nothing changed | Vercel → Deployments → ⋯ → **Redeploy** |

---

## Roman Urdu summary (short)

Jaani, sirf 3 free accounts chahiye: **Supabase** (database + users +
images), **GitHub** (code), **Vercel** (website live).

1. Supabase pe project `anasify` banao → SQL Editor me `supabase/schema.sql`
   poora paste karke **Run** karo. Tables, security, categories aur image
   buckets sab khud ban jayenge.
2. Project Settings → API se **Project URL** aur **anon public key** lo.
   `service_role` wali master key kabhi kisi ko mat dena, chat me bhi nahi.
3. GitHub pe private repo `anasify` banao aur is folder ka saara code upload
   karo (`package.json` sab se upar hona chahiye).
4. Vercel pe GitHub se login karke repo Import karo, Environment Variables me
   wo do Supabase values dalo, **Deploy** dabao. Website live. 🎉
5. Supabase → Authentication → URL Configuration me apni Vercel link Site URL
   me dalo aur `/auth/callback` + `/forgot-password` redirect me add karo.
6. Do accounts bana ke Part 5 wali checklist test karo: pin upload, like,
   save, comment, follow, private pin chhupa rahe, phone pe Sign Up nazar aye.

Payment (Safepay), ads (website pe AdSense, app me AdMob) aur apna domain —
ye sab baad me, jab users ane lagein. Code, database, users — sab tumhare
apne accounts me hain. Tum hi Anasify ke malik ho. 👑
