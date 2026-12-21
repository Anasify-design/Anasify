export default function Avatar({url,name,size=40}:{url?:string|null;name?:string|null;size?:number}){
 if(url) return <>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={url} alt={name||""} style={{width:size,height:size}} className="shrink-0 rounded-full object-cover"/></>;
 return <span style={{width:size,height:size,fontSize:size*.45}} className="grid shrink-0 place-items-center rounded-full bg-brand font-bold text-white">{(name||"A").trim().charAt(0).toUpperCase()}</span>}
