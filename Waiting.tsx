import {useState} from 'react';
const gif=(id:number)=>`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/${id}.gif`;
const PALS=[25,1,4,7,133,39,52,54,143,175,258,393,447,570];
const pal=(s:string)=>PALS[[...s].reduce((a,c)=>a+c.charCodeAt(0),0)%PALS.length];

export default function Waiting({players}:{players:{uid:string;name:string}[]}){
  const [jump,setJump]=useState<number|null>(null);
  return <div className="campo">
    <p className="font-extrabold text-white text-lg [text-shadow:0_2px_0_#14213d]">Esperando entrenadores… ({players.length})</p>
    <div className="relative h-16">{[16,278,41].map((id,i)=>
      <img key={id} src={gif(id)} alt="" className="volar" style={{top:i*14,animationDelay:`${-i*4}s`}}/>)}</div>
    <div className="flex flex-wrap justify-center items-end gap-4">{players.map((p,i)=>
      <button key={p.uid} onClick={()=>setJump(i)} onAnimationEnd={()=>setJump(null)} className={`flex flex-col items-center cursor-pointer ${jump===i?'salto':''}`}>
        <img src={gif(pal(p.uid))} alt="" className="h-20 object-contain [image-rendering:pixelated]"/>
        <span className="bg-white rounded-full border-2 border-[#14213d] px-3 text-sm font-extrabold">{p.name}</span></button>)}</div>
    <p className="text-sm text-white mt-3">Toca tu compañero para que salte.</p>
  </div>;
}
