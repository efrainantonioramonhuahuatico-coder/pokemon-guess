import {useEffect,useState} from 'react';
import {db,rpc} from './db';
import Game from './Game';
import Duel from './Duel';
import {Pokedex,Ranking} from './Extra';

const art=(id:number)=>`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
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
  return <main className="max-w-4xl mx-auto p-4 space-y-6">
    <h1 className="titulo text-6xl text-center text-[#ffcb05] [text-shadow:0_5px_0_#14213d] cursor-pointer" onClick={home}>Pokémon Guess</h1>
    <p className="text-center text-white font-extrabold">¿Cuánto sabes de Pokémon?</p>
    {err&&<p role="alert" className="card text-red-700">{err}</p>}
    {view==='home'&&<div className="space-y-5">
      <div className="flex justify-center items-end">{[1,25,4,7].map((id,i)=><img key={id} src={art(id)} alt="" className="flota w-1/4 max-w-36" style={{animationDelay:`${i*-.7}s`}}/>)}</div>
      <div className="card flex flex-wrap items-center gap-3 justify-center">
        <input aria-label="Tu nombre" placeholder="Tu nombre de entrenador" className="inp !w-60" maxLength={16} value={name} onChange={e=>setName(e.target.value)}/>
        {['⚡','🔥','💧','🌿','👻','🐉'].map(x=><button key={x} aria-pressed={x===avatar} className="ficha text-2xl" onClick={()=>setAvatar(x)}>{x}</button>)}
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        <section className="card text-center space-y-3 !bg-[#e3350d] text-white">
          <h2 className="text-3xl">Adivina Quién</h2>
          <img src={art(94)} alt="" className="flota h-44 mx-auto"/>
          <p className="font-extrabold">Parejas al azar, 50 Pokémon, chat y voz.</p>
          <button className="btn text-[#14213d] text-xl w-full" disabled={!uid} onClick={()=>{localStorage.setItem('name',name);setView('duel');}}>¡Jugar en parejas!</button>
        </section>
        <section className="card space-y-3 text-center">
          <h2 className="text-3xl">Todos contra todos</h2>
          <div className="grid grid-cols-3 gap-2">{Object.entries(MODES).map(([k,v],i)=>
            <button key={k} aria-pressed={mode===k} className="ficha" onClick={()=>setMode(k)}><img src={art([133,143,197,39,150][i])} alt="" className="h-16 mx-auto"/>{v}</button>)}
            <select aria-label="Rondas" className="inp" value={rounds} onChange={e=>setRounds(+e.target.value)}>{[5,10,20].map(n=><option key={n} value={n}>{n} rondas</option>)}</select></div>
          <div className="flex gap-3 justify-center"><button className="btn" disabled={!uid} onClick={()=>go('create')}>Crear sala</button><button className="btn" disabled={!uid} onClick={()=>go('solo')}>Entrenar solo</button></div>
          <div className="flex gap-2"><input aria-label="Código de sala" placeholder="Código de sala" className="inp uppercase" maxLength={6} value={join} onChange={e=>setJoin(e.target.value)}/>
            <button className="btn" disabled={!uid||join.length!==6} onClick={()=>go('join')}>Unirse</button></div>
        </section>
      </div>
      <div className="flex gap-3 justify-center"><button className="btn" onClick={()=>setView('dex')}>Pokédex</button><button className="btn" onClick={()=>setView('rank')}>Clasificación</button></div>
    </div>}
    {view==='game'&&<Game code={code} uid={uid} exit={home}/>}
    {view==='duel'&&<Duel uid={uid} name={name.trim()||'Entrenador'} exit={home}/>}
    {view==='dex'&&<Pokedex exit={home}/>}
    {view==='rank'&&<Ranking exit={home}/>}
    <p className="text-center text-xs text-white">Proyecto de fans, sin afiliación con Nintendo ni The Pokémon Company. Datos de PokéAPI.</p>
  </main>;
}
