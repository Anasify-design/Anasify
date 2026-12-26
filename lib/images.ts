"use client";
import {useEffect,useState} from "react";
import {supabase} from "./supabase";
import type {Pin} from "./types";

// Only raster image types. SVG is deliberately excluded: an SVG uploaded to a
// public bucket can carry script and would be served from the storage domain.
export const ALLOWED_IMAGE_TYPES:Record<string,string>={
  "image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/avif":"avif"};
export const ACCEPT_IMAGES=Object.keys(ALLOWED_IMAGE_TYPES).join(",");

export function validateImage(file:File,maxMB:number):string|null{
  if(!ALLOWED_IMAGE_TYPES[file.type])return "Please choose a JPG, PNG, WebP, GIF or AVIF image.";
  if(file.size>maxMB*1024*1024)return `Image must be under ${maxMB} MB.`;
  if(file.size===0)return "That file is empty.";
  return null;
}
export function imagePath(userId:string,file:File,prefix=""){
  const ext=ALLOWED_IMAGE_TYPES[file.type]||"jpg";
  return `${userId}/${prefix}${Date.now()}-${Math.random().toString(36).slice(2,10)}.${ext}`;
}
export const bucketFor=(isPublic:boolean)=>isPublic?"pins":"pins-private";
// A private pin whose file still sits in the public bucket (created before
// this fix) is exposed to anyone with the URL until it is moved.
export const isLegacyExposed=(pin:Pick<Pin,"is_public"|"image_bucket"|"image_path">)=>
  !pin.is_public&&!!pin.image_path&&(pin.image_bucket||"pins")==="pins";

export async function resolvePinImage(pin:Pick<Pin,"image_url"|"image_path"|"image_bucket"|"is_public">):Promise<string>{
  if(pin.image_bucket==="pins-private"&&pin.image_path){
    const{data,error}=await supabase.storage.from("pins-private").createSignedUrl(pin.image_path,3600);
    if(!error&&data?.signedUrl)return data.signedUrl;
    return "";
  }
  return pin.image_url||"";
}
export function usePinImage(pin:Pin):string{
  const[src,setSrc]=useState(pin.image_bucket==="pins-private"?"":pin.image_url||"");
  useEffect(()=>{let live=true;resolvePinImage(pin).then(u=>{if(live)setSrc(u)});return()=>{live=false}},
    [pin.id,pin.image_url,pin.image_path,pin.image_bucket,pin.is_public]);
  return src;
}
// Move a pin image between the public and private buckets to match visibility.
// Copy first, update the row, then remove the old copy: a failure at any step
// leaves the pin pointing at a file that still exists.
export async function syncPinImageBucket(pin:Pin,wantPublic:boolean):Promise<{image_bucket:string;image_url:string;image_path:string|null}>{
  const target=bucketFor(wantPublic);const current=pin.image_bucket||"pins";
  if(!pin.image_path||current===target){
    return{image_bucket:current,image_url:pin.image_url||"",image_path:pin.image_path};
  }
  const{error:copyErr}=await supabase.storage.from(current).copy(pin.image_path,pin.image_path,{destinationBucket:target});
  if(copyErr)throw new Error(`Could not move image to ${target}: ${copyErr.message}`);
  const image_url=wantPublic?supabase.storage.from("pins").getPublicUrl(pin.image_path).data.publicUrl:"";
  const{error:dbErr}=await supabase.from("pins")
    .update({image_bucket:target,image_url,is_public:wantPublic}).eq("id",pin.id);
  if(dbErr){await supabase.storage.from(target).remove([pin.image_path]);throw new Error(dbErr.message)}
  await supabase.storage.from(current).remove([pin.image_path]);
  return{image_bucket:target,image_url,image_path:pin.image_path};
}
// Download the pin's original image. The API route verifies access with
// RLS/storage policies first and returns a URL (short-lived signed URL for
// private pins). We fetch it as a blob so the file saves with the pin-title
// filename at original quality; if the blob fetch is blocked we fall back
// to a direct link (the URL already carries a download disposition).
export async function downloadPinImage(pin:Pick<Pin,"id"|"title">):Promise<string>{
  const{data:{session}}=await supabase.auth.getSession();
  const res=await fetch(`/api/pins/${pin.id}/download`,{
    headers:session?.access_token?{Authorization:`Bearer ${session.access_token}`}:{}});
  const body=await res.json().catch(()=>({}));
  if(!res.ok||!body.url)throw new Error(body.error||"Download failed. Please try again.");
  const filename:string=body.filename||"anasify-pin.jpg";
  try{
    const fileRes=await fetch(body.url);
    if(!fileRes.ok)throw new Error("fetch failed");
    const blob=await fileRes.blob();
    if(!blob.size)throw new Error("empty file");
    const objectUrl=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=objectUrl;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(objectUrl),4000);
  }catch{
    const a=document.createElement("a");
    a.href=body.url;a.download=filename;a.rel="noopener";
    document.body.appendChild(a);a.click();a.remove();
  }
  return filename;
}
export const RESERVED_USERNAMES=new Set(["login","signup","explore","search","create","boards","premium","business","monetization","notifications","settings","about","privacy","terms","help","contact","auth","forgot-password","pin","admin","anasify","support","api","advertise","checkout","payments","affiliate"]);
export const isHttpsUrl=(v:string)=>{try{return new URL(v).protocol==="https:"}catch{return false}};
