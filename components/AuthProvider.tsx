"use client";
import {createContext,useContext,useEffect,useState,ReactNode} from "react";
import type {User} from "@supabase/supabase-js";
import {supabase,isConfigured} from "@/lib/supabase";
import type {Profile} from "@/lib/types";
const Ctx=createContext<{user:User|null;profile:Profile|null;loading:boolean;refresh:()=>Promise<void>}>({user:null,profile:null,loading:true,refresh:async()=>{}});
export const useAuth=()=>useContext(Ctx);
export default function AuthProvider({children}:{children:ReactNode}){
 const[user,setUser]=useState<User|null>(null);const[profile,setProfile]=useState<Profile|null>(null);const[loading,setLoading]=useState(true);
 async function load(u:User|null){setUser(u);if(!u){setProfile(null);setLoading(false);return}
  const{data}=await supabase.from("profiles").select("*").eq("id",u.id).maybeSingle();setProfile(data as Profile|null);setLoading(false)}
 async function refresh(){const{data}=await supabase.auth.getUser();await load(data.user)}
 useEffect(()=>{ if(!isConfigured){setLoading(false);return}
  supabase.auth.getSession().then(({data})=>load(data.session?.user||null));
  const{data:sub}=supabase.auth.onAuthStateChange((_e,s)=>load(s?.user||null));return()=>sub.subscription.unsubscribe()},[]);
 return <Ctx.Provider value={{user,profile,loading,refresh}}>{children}</Ctx.Provider>
}
