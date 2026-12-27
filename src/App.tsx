import {useEffect,useState} from 'react';
import {db,rpc} from './db';
import Game from './Game';
import Duel from './Duel';
import {Pokedex,Ranking} from './Extra';

const MODES={clasico:'Clásico',silueta:'Silueta',sombra:'Sombra',pistas:'Pistas',dificil:'Difícil'};
export default function App(){
  const [uid,setUid]=useState('');
  const [view,setView]=useState('home');
  const [code,setCode]=useState('');
  const [join,setJoin]=useState('');
  const [name,setName]=useState(localStorage.getItem('name')??'');
  const [avatar,setAvatar]=useState('⚡');
  const [mode,setMode]=useState('clasico');
  const [rounds,setRounds]=useState(10);
  const [err,setErr]=useState('');
  useEffect(()=>{(async()=>{
    let {data:{session}}=await db.auth.getSession();
    if(!session){const r=await db.auth.signInAnonymously(); if(r.error) return setErr(r.error.message); session=r.data.session;}
    setUid(session!.user.id);
  })();},[]);

  async function go(kind:'solo'|'create'|'join'){
    try{
      setErr('');
      const p_name=name.trim()||'Entrenador'; localStorage.setItem('name',p_name);
      let c=join.trim().toUpperCase();
      if(kind==='join') await rpc('join_room',{p_code:c,p_name,p_avatar:avatar});
      else c=await rpc<string>('create_room',{p_name,p_avatar:avatar,p_mode:mode,p_rounds:rounds});
      if(kind==='solo') await rpc('next_round',{p_code:c});
      setCode(c); setView('game');
    }catch(e:any){setErr(e.message);}
  }
  const home=()=>setView('home');
  return <main className="max-w-3xl mx-auto p-4 space-y-6">
    <h1 className="text-5xl text-center text-[#ffcb05] [text-shadow:0_5px_0_#14213d] cursor-pointer" onClick={home}>Pokémon Guess</h1>
    <p className="text-center text-white font-extrabold">¿Cuánto sabes de Pokémon?</p>
    {err&&<p role="alert" className="card text-red-700">{err}</p>}
    {view==='home'&&<div className="card space-y-4 border-t-[24px] border-t-[#e3350d]">
      <label className="block font-extrabold">Tu nombre<input className="inp" maxLength={16} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="flex gap-2 flex-wrap">{['⚡','🔥','💧','🌿','👻','🐉'].map(a=>
        <button key={a} aria-pressed={a===avatar} className={`text-2xl p-2 rounded-xl border-3 ${a===avatar?'border-[#e3350d]':'border-transparent'}`} onClick={()=>setAvatar(a)}>{a}</button>)}</div>
      <button className="btn w-full !bg-[#e3350d] text-white text-xl" disabled={!uid} onClick={()=>{localStorage.setItem('name',name);setView('duel');}}>Adivina Quién: parejas al azar con chat y voz</button>
      <div className="grid grid-cols-2 gap-3">
        <select aria-label="Modo" className="inp" value={mode} onChange={e=>setMode(e.target.value)}>{Object.entries(MODES).map(([k,v])=><option key={k} value={k}>Modo {v}</option>)}</select>
        <select aria-label="Rondas" className="inp" value={rounds} onChange={e=>setRounds(+e.target.value)}>{[5,10,20].map(n=><option key={n} value={n}>{n} rondas</option>)}</select>
      </div>
      <div className="flex gap-3 flex-wrap">
        <button className="btn" disabled={!uid} onClick={()=>go('solo')}>Entrenar solo</button>
        <button className="btn" disabled={!uid} onClick={()=>go('create')}>Crear sala</button>
      </div>
      <div className="flex gap-3">
        <input aria-label="Código de sala" placeholder="Código de sala" className="inp uppercase" maxLength={6} value={join} onChange={e=>setJoin(e.target.value)}/>
        <button className="btn" disabled={!uid||join.length!==6} onClick={()=>go('join')}>Unirse</button>
      </div>
      <div className="flex gap-3"><button className="btn" onClick={()=>setView('dex')}>Pokédex</button><button className="btn" onClick={()=>setView('rank')}>Clasificación</button></div>
    </div>}
    {view==='game'&&<Game code={code} uid={uid} exit={home}/>}
    {view==='duel'&&<Duel uid={uid} name={name.trim()||'Entrenador'} exit={home}/>}
    {view==='dex'&&<Pokedex exit={home}/>}
    {view==='rank'&&<Ranking exit={home}/>}
    <p className="text-center text-xs text-white">Proyecto de fans, sin afiliación con Nintendo ni The Pokémon Company. Datos de PokéAPI.</p>
  </main>;
}
