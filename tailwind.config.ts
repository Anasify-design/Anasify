import type { Config } from "tailwindcss";
export default {content:["./app/**/*.{ts,tsx}","./components/**/*.{ts,tsx}"],
theme:{extend:{colors:{brand:"#E60023",branddark:"#C8001E",ink:"#111111"},fontFamily:{sans:["Inter","system-ui","Segoe UI","Roboto","Arial","sans-serif"]},boxShadow:{card:"0 8px 30px rgba(0,0,0,.10)"}}},plugins:[]} satisfies Config;
