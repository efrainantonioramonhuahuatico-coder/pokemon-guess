import {useCallback,useEffect,useState} from 'react';
import {db,rpc} from './db';
import Waiting from './Waiting';

export default function Game({code,uid,exit}:{code:string;uid:string;exit:()=>void}){
  const [room,setRoom]=useState<any>(null);
  const [players,setPlayers]=useState<any[]>([]);
  const [online,setOnline]=useState<string[]>([]);
  const [img,setImg]=useState('');
  const [text,setText]=useState('');
  const [msg,setMsg]=useState('');
  const [hints,setHints]=useState<string[]>([]);
  const [now,setNow]=useState(Date.now());

  const load=useCallback(async()=>{
    const [r,p]=await Promise.all([db.from('rooms').select().eq('code',code).single(),db.from('players').select().eq('code',code).order('score',{ascending:false})]);
    if(r.data) setRoom(r.data); if(p.data) setPlayers(p.data);
  },[code]);
  useEffect(()=>{
    const ch=db.channel(code,{config:{presence:{key:uid}}})
      .on('postgres_changes',{event:'*',schema:'public',table:'rooms',filter:`code=eq.${code}`},load)
      .on('postgres_changes',{event:'*',schema:'public',table:'players',filter:`code=eq.${code}`},load)
      .on('presence',{event:'sync'},()=>setOnline(Object.keys(ch.presenceState())))
      .subscribe(s=>{if(s==='SUBSCRIBED'){ch.track({});load();}});
    const t=setInterval(()=>setNow(Date.now()),500);
    return ()=>{clearInterval(t);db.removeChannel(ch);};
  },[code,uid,load]);

  const status=room?.status, round=room?.round;
  const playing=status==='playing';
  useEffect(()=>{setHints([]);setMsg('');setText('');},[round]);
  useEffect(()=>{
    let url='',dead=false; setImg('');
    if(!status||status==='lobby'||status==='finished'||(playing&&room.mode==='pistas')) return;
    db.functions.invoke('img',{body:{code}}).then(({data})=>{
      if(!dead&&data instanceof Blob){url=URL.createObjectURL(data);setImg(url);}
    });
    return ()=>{dead=true;if(url)URL.revokeObjectURL(url);};
  },[code,status,round]);
  const left=room?.ends_at?Math.max(0,Math.ceil((Date.parse(room.ends_at)-now)/1000)):0;
  useEffect(()=>{if(playing&&left===0) rpc('end_round',{p_code:code}).catch(()=>{});},[playing,left,now]);

  if(!room) return <p className="card">Cargando sala…</p>;
  const host=room.host===uid, me=players.find(p=>p.uid===uid);
  const done=me?.answered_round===round;
  const act=(fn:()=>Promise<unknown>)=>fn().catch(e=>setMsg(e.message));
  const guess=()=>act(async()=>{
    const r=await rpc('guess',{p_code:code,p_answer:text});
    setMsg(r.ok?`¡Correcto! +${r.points} puntos`:'No es ese. Prueba otra vez.');
  });

  return <div className="space-y-5">
    <div className="card text-center space-y-3">
      {status==='lobby'&&<>
        <p>Comparte este código</p><h2 className="text-6xl tracking-widest select-all">{code}</h2>
        <Waiting players={players as any}/>
        {host?<button className="btn" onClick={()=>act(()=>rpc('next_round',{p_code:code}))}>Comenzar partida</button>:<p>Esperando al anfitrión…</p>}
      </>}
      {(playing||status==='reveal')&&<>
        <div className="flex justify-between font-extrabold"><span>Ronda {round} de {room.rounds}</span><span className={left<6&&playing?'text-red-600':''}>⏱ {playing?left:0} s</span></div>
        <div className="h-64 grid place-items-center">{img?<img src={img} alt={playing?'Pokémon misterioso':room.reveal} className="h-64 w-64 object-contain animate-[pop_.4s]"/>:<h2 className="text-8xl">?</h2>}</div>
      </>}
      {playing&&<>
        {hints.map(h=><p key={h}>{h}</p>)}
        <form className="flex gap-2" onSubmit={e=>{e.preventDefault();guess();}}>
          <input autoFocus aria-label="Tu respuesta" className="inp" value={text} disabled={done} onChange={e=>setText(e.target.value)}/>
          <button className="btn" disabled={done||!text.trim()}>Confirmar</button>
        </form>
        {room.mode!=='dificil'&&<button className="btn" disabled={done||hints.length>=5} onClick={()=>act(async()=>{const h=await rpc<string>('hint',{p_code:code});setHints(x=>[...x,h]);})}>Usar pista (-20)</button>}
      </>}
      {status==='reveal'&&<>
        <h2 className="text-4xl">¡Es {room.reveal}!</h2>
        <p>{room.first_name?`${room.first_name} acertó primero`:'Nadie acertó'}</p>
        {host?<button className="btn" onClick={()=>act(()=>rpc('next_round',{p_code:code}))}>{round<room.rounds?'Siguiente ronda':'Ver ganador'}</button>:<p>Esperando al anfitrión…</p>}
      </>}
      {status==='finished'&&<>
        <h2 className="text-4xl">🏆 ¡Gana {players[0]?.name}!</h2>
        <div className="flex justify-center items-end gap-3">{[1,0,2].map(i=>players[i]&&<div key={i} className="bg-[#ffcb05] rounded-t-xl w-24 p-2" style={{height:140-i*30}}>{players[i].avatar}<br/>{players[i].name}</div>)}</div>
        {host&&<button className="btn" onClick={()=>act(()=>rpc('restart',{p_code:code}))}>Volver a jugar</button>}
      </>}
      <p role="status" className="font-extrabold">{msg}</p>
    </div>
    <ol className="card space-y-1">{players.map((p,i)=><li key={p.uid} className="flex justify-between gap-2">
      <span>{i+1}. {p.avatar} {p.name} {p.uid===room.host&&'👑'} {online.includes(p.uid)?'🟢':'⚪'} {playing&&(p.answered_round===round?'✅':'🤔')}</span>
      <b>{p.score} pts ({p.correct}/{round} aciertos, racha {p.streak})</b></li>)}</ol>
    <button className="btn" onClick={exit}>Volver al menú</button>
  </div>;
}
