# Anasify — Discover. Create. Inspire.

Your own real, public visual-discovery platform. You own the code, the
database, the images and the domain. Red `#E60023` / white identity,
pin-A logo, 16 categories, masonry feed.

**Start here: [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)** — a beginner,
step-by-step guide (simple English + Roman Urdu summary). About 30-45
minutes from zero to a live public website, free tier.

## What is real (persistent data, not demo)
- Email/password accounts, Google sign-in ready, password reset, sessions
- Individual public profiles at `/username`, avatar + cover upload, edit profile
- Pin upload to Supabase Storage (title, description, tags, category,
  board, public/private, affiliate fields) — public pins appear in
  Home / Explore for everyone, and stay after refresh
- Masonry feed with infinite scroll, search, 16 category filters
- Likes, Saves to boards, Share, comments + replies, follow/unfollow
- Boards (public/private), notifications created by database triggers
- Monetization-ready: Premium page (Rs 499 / Rs 3,999), Sponsored labels,
  affiliate disclosure + real click counting, Business Promotion campaigns,
  labelled ad slots hidden for Premium. Payments/ads connect later — no
  fake earnings anywhere.
- Fully responsive (desktop / tablet / mobile), Sign Up always visible,
  splash screen, hover animations, skeleton loading

## Security
- Row Level Security on every table (`supabase/schema.sql`): public reads
  public content only; users write only their own rows; private pins and
  boards are owner-only; notifications can only be created by the database;
  users cannot give themselves Premium or Sponsored.
- Storage: public read, write only inside your own user folder.
- **No secret keys in this code.** Only two public values in environment
  variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  The anon key is designed to be public — RLS is the lock. Never use or
  share the `service_role` key.

## Tech
Next.js 14 (App Router, TypeScript) · Supabase (Auth, Postgres, Storage) ·
Tailwind CSS · Vercel hosting.

## Run locally (optional)
```bash
npm install
cp .env.example .env.local   # then paste your two Supabase values
npm run dev                  # http://localhost:3000
```

## Project map
```
app/          pages: feed, explore, search, create, pin/[id], [username],
              login, signup, boards, notifications, premium, business...
components/   Nav, Feed, PinCard, AuthProvider, Splash, Logo...
lib/          Supabase client, categories, types
supabase/     schema.sql (run once) + seed-optional.sql
public/       app-icon.png / favicon (your glossy red pin-A icon)
```
