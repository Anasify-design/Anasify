import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { downloadFilename } from "@/lib/filename";

export const dynamic = "force-dynamic";

// Server-side access check before any download URL is issued.
// No service-role key is used: the request runs with the public anon key
// plus the caller's own access token (if signed in), so Supabase RLS and
// storage policies decide what is visible:
//  - public pin  -> row readable by anyone, image in the public bucket
//  - private pin -> row + private-bucket file readable only by the owner,
//                   so non-owners get no row and no signed URL
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  if (!url || !anon || url.includes("YOUR-PROJECT") || anon.includes("YOUR-ANON")) {
    return NextResponse.json({ error: "Downloads are not configured." }, { status: 503 });
  }
  const auth = req.headers.get("authorization") || "";
  const supabase = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: auth ? { headers: { Authorization: auth } } : undefined,
  });

  const { data: pin, error } = await supabase
    .from("pins")
    .select("id,title,image_url,image_path,image_bucket,is_public,author_id")
    .eq("id", params.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Could not verify access." }, { status: 500 });
  if (!pin) {
    // Private pin of another user, or deleted: RLS hides the row entirely.
    return NextResponse.json({ error: "This pin is not available for download." }, { status: 404 });
  }

  const filename = downloadFilename(pin.title, pin.image_path || pin.image_url);

  if (pin.image_bucket === "pins-private" && pin.image_path) {
    // Short-lived (60s) signed URL, issued only if the storage policy
    // allows this user to read the file (owner folder only). The download
    // option sets Content-Disposition so browsers save the original file
    // with the meaningful filename instead of displaying it.
    const { data, error: signErr } = await supabase.storage
      .from("pins-private")
      .createSignedUrl(pin.image_path, 60, { download: filename });
    if (signErr || !data?.signedUrl) {
      return NextResponse.json({ error: "You are not authorized to download this image." }, { status: 403 });
    }
    return NextResponse.json({ url: data.signedUrl, filename });
  }

  if (pin.image_path && (pin.image_bucket || "pins") === "pins") {
    if (!pin.is_public) {
      // Legacy private pin whose file still sits in the public bucket.
      // The row was only readable because RLS allowed it (owner), so this
      // is the owner downloading their own image.
      const { data: userData } = await supabase.auth.getUser();
      if (!userData?.user || userData.user.id !== pin.author_id) {
        return NextResponse.json({ error: "You are not authorized to download this image." }, { status: 403 });
      }
    }
    const { data } = supabase.storage.from("pins").getPublicUrl(pin.image_path, { download: filename });
    return NextResponse.json({ url: data.publicUrl, filename });
  }

  if (pin.image_url && pin.image_url.startsWith("https://")) {
    return NextResponse.json({ url: pin.image_url, filename });
  }
  return NextResponse.json({ error: "This pin has no downloadable image." }, { status: 404 });
}
