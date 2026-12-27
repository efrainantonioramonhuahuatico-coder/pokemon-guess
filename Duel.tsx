import {useCallback,useEffect,useRef,useState} from 'react';
import {db,rpc} from './db';
import Waiting from './Waiting';
const art=(id:number)=>`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

export default function Duel({uid,name,exit}:{uid:string;name:string;exit:()=>void}){
  const [code,setCode]=useState(''), [join,setJoin]=useState(''), [err,setErr]=useState('');
  const enter=async(isNew:boolean)=>{
    try{
      if(isNew) setCode(await rpc<string>('duel_lobby_create',{p_name:name}));
      else{const c=join.trim().toUpperCase();await rpc('duel_lobby_join',{p_code:c,p_name:name});setCode(c);}
    }catch(e:any){setErr(e.message);}
  };
  if(code) return <Lobby code={code} uid={uid} name={name} exit={exit}/>;
  return <div className="card space-y-3">
    <h2 className="text-3xl">Adivina Quién por parejas</h2>
    <button className="btn" disabled={!uid} onClick={()=>enter(true)}>Crear sala</button>
    <div className="flex gap-2"><input className="inp uppercase" placeholder="Código" maxLength={6} value={join} onChange={e=>setJoin(e.target.value)}/>
      <button className="btn" disabled={join.length!==6} onClick={()=>enter(false)}>Unirse</button></div>
    <p className="text-red-700">{err}</p><button className="btn" onClick={exit}>Volver</button>
  </div>;
}

function Lobby({code,uid,name,exit}:{code:string;uid:string;name:string;exit:()=>void}){
  const [host,setHost]=useState(''), [people,setPeople]=useState<any[]>([]), [duels,setDuels]=useState<any[]>([]), [err,setErr]=useState('');
  const load=useCallback(async()=>{
    const [l,m,d]=await Promise.all([db.from('duel_lobbies').select().eq('code',code).single(),db.from('duel_members').select().eq('code',code),db.from('duels').select().eq('lobby',code)]);
    setHost(l.data?.host??''); setPeople(m.data??[]); setDuels(d.data??[]);
  },[code]);
  useEffect(()=>{
    const c=db.channel('lobby:'+code)
      .on('postgres_changes',{event:'*',schema:'public',table:'duel_members',filter:`code=eq.${code}`},load)
      .on('postgres_changes',{event:'*',schema:'public',table:'duels',filter:`lobby=eq.${code}`},load)
      .subscribe(s=>{if(s==='SUBSCRIBED')load();});
    const t=setInterval(load,5000);
    return ()=>{clearInterval(t);db.removeChannel(c);};
  },[code,load]);
  // Las parejas solo ven su propio duelo (lo garantiza la base de datos).
  const mine=duels.find(d=>d.p1===uid||d.p2===uid);
  const shuffle=()=>rpc('duel_shuffle',{p_code:code}).then(load).catch(e=>setErr(e.message));
  return <div className="space-y-4">
    <div className="card space-y-2 text-center">
      <p className="font-extrabold">Código de la sala: <span className="text-3xl tracking-widest select-all">{code}</span></p>
      {!mine&&<Waiting players={people.map(p=>({uid:p.uid,name:p.name+(p.uid===host?' 👑':'')}))}/>}
      {host===uid?<button className="btn" disabled={people.length<2} onClick={shuffle}>{mine?'Sortear de nuevo (reinicia todos los duelos)':'Sortear parejas'}</button>
        :!mine&&<p>Esperando el sorteo del anfitrión…</p>}
      {!mine&&people.length%2===1&&<p>Si son impares, una persona espera al siguiente sorteo.</p>}
      <p className="text-red-700">{err}</p>
    </div>
    {mine?<Room key={mine.code} code={mine.code} uid={uid} name={name} exit={exit}/>:<button className="btn" onClick={exit}>Salir</button>}
  </div>;
}

function Room({code,uid,name,exit}:{code:string;uid:string;name:string;exit:()=>void}){
  const [d,setD]=useState<any>(null), [mine,setMine]=useState<number>(), [names,setNames]=useState<Record<number,string>>({});
  const [out,setOut]=useState<number[]>([]), [guessing,setGuessing]=useState(false), [note,setNote]=useState('');
  const [chat,setChat]=useState<{from:string;text:string}[]>([]), [text,setText]=useState(''), [online,setOnline]=useState(0);
  const [mic,setMic]=useState<'off'|'on'|'mute'>('off');
  const ch=useRef<any>(null), pc=useRef<RTCPeerConnection|null>(null), stream=useRef<MediaStream|null>(null);
  const audio=useRef<HTMLAudioElement>(null), ice=useRef<any[]>([]), host=useRef(false);

  const load=useCallback(async()=>{
    const {data}=await db.from('duels').select().eq('code',code).single();
    if(!data) return;
    host.current=data.p1===uid; setD(data);
    const s=await db.from('duel_secrets').select().eq('code',code).maybeSingle();
    setMine(s.data?.pokemon_id);
  },[code,uid]);
  const send=(event:string,payload:any)=>ch.current?.send({type:'broadcast',event,payload});

  function peer(){
    pc.current?.close(); ice.current=[];
    const p=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]});
    stream.current!.getTracks().forEach(t=>p.addTrack(t,stream.current!));
    p.onicecandidate=e=>{if(e.candidate)send('rtc',{ice:e.candidate.toJSON()});};
    p.ontrack=e=>{audio.current!.srcObject=e.streams[0];audio.current!.play().catch(()=>{});};
    return pc.current=p;
  }
  async function signal(m:any){
    if(!stream.current) return;
    if(m.ready){
      if(host.current){const p=peer();await p.setLocalDescription(await p.createOffer());send('rtc',{sdp:p.localDescription});}
      else if(m.ready==='host') send('rtc',{ready:'guest'});
    }else if(m.sdp){
      const p=m.sdp.type==='offer'?peer():pc.current!;
      await p.setRemoteDescription(m.sdp);
      for(const c of ice.current.splice(0)) await p.addIceCandidate(c);
      if(m.sdp.type==='offer'){await p.setLocalDescription(await p.createAnswer());send('rtc',{sdp:p.localDescription});}
    }else if(m.ice){
      if(pc.current?.remoteDescription) await pc.current.addIceCandidate(m.ice); else ice.current.push(m.ice);
    }
  }
  async function voice(){
    if(mic==='off'){
      try{stream.current=await navigator.mediaDevices.getUserMedia({audio:true});}catch{return setNote('No se pudo usar el micrófono. Revisa los permisos.');}
      setMic('on'); send('rtc',{ready:host.current?'host':'guest'});
    }else{
      stream.current!.getAudioTracks()[0].enabled=mic==='mute';
      setMic(mic==='on'?'mute':'on');
    }
  }

  useEffect(()=>{
    const c=db.channel('duel:'+code,{config:{presence:{key:uid}}});
    ch.current=c;
    let queue=Promise.resolve();
    c.on('postgres_changes',{event:'*',schema:'public',table:'duels',filter:`code=eq.${code}`},load)
     .on('broadcast',{event:'chat'},({payload})=>setChat(x=>[...x,payload]))
     .on('broadcast',{event:'rtc'},({payload})=>{queue=queue.then(()=>signal(payload)).catch(()=>setNote('Falló la conexión de voz.'));})
     .on('presence',{event:'sync'},()=>setOnline(Object.keys(c.presenceState()).length))
     .subscribe(s=>{if(s==='SUBSCRIBED'){c.track({});load();}});
    return ()=>{pc.current?.close();stream.current?.getTracks().forEach(t=>t.stop());db.removeChannel(c);};
  },[code,uid]);

  const board:number[]=d?.board??[];
  useEffect(()=>{
    if(!board.length) return;
    setOut([]);
    db.from('pokemon').select('id,name').in('id',board).then(r=>setNames(Object.fromEntries((r.data??[]).map(p=>[p.id,p.name]))));
  },[board.join()]);

  if(!d) return <p className="card">Cargando…</p>;
  const myTurn=d.turn===uid, rival=(d.p1===uid?d.n2:d.n1)??'tu rival';
  const act=(f:()=>Promise<any>)=>f().then(load).catch(e=>setNote(e.message));
  const say=(t:string)=>{if(!t.trim())return;const m={from:name,text:t.slice(0,200)};setChat(x=>[...x,m]);send('chat',m);setText('');};
  const tap=(id:number)=>{
    if(d.status==='picking'&&!mine) return act(()=>rpc('duel_pick',{p_code:code,p_id:id}));
    if(d.status!=='playing') return;
    if(guessing){setGuessing(false);return act(async()=>{if(!await rpc('duel_play',{p_code:code,p_id:id})){setNote(`No era ${names[id]}. Pierdes el turno.`);setOut(x=>[...x,id]);}});}
    setOut(x=>x.includes(id)?x.filter(i=>i!==id):[...x,id]);
  };
  const secret=d.p1===uid?d.s2:d.s1;

  return <div className="space-y-4">
    <div className="card space-y-3 text-center">
      <p className="font-extrabold">Duelo <span className="text-2xl tracking-widest select-all">{code}</span> · {online} conectado(s)</p>
      <p>{d.n1} 👑 vs {d.n2??'esperando rival…'}</p>
      {d.status==='lobby'&&<p>Comparte el código con un amigo.</p>}
      {d.status==='picking'&&<h2 className="text-2xl">{mine?'Esperando a que tu rival elija…':'Toca tu Pokémon secreto'}</h2>}
      {d.status==='playing'&&<><h2 className="text-2xl">{myTurn?'Tu turno: pregunta y tacha':`Turno de ${rival}`}</h2>
        {myTurn&&<div className="flex gap-2 justify-center flex-wrap">
          <button className="btn" onClick={()=>act(()=>rpc('duel_play',{p_code:code}))}>Terminar turno</button>
          <button className="btn" onClick={()=>setGuessing(!guessing)}>{guessing?'Cancelar':'Adivinar'}</button></div>}
        {guessing&&<p className="text-red-700 font-extrabold">Toca el Pokémon que crees que tiene {rival}.</p>}</>}
      {d.status==='finished'&&<><h2 className="text-3xl">{d.winner===uid?'🏆 ¡Ganaste!':`Ganó ${rival}`}</h2>
        {secret&&<p>El secreto de {rival} era <b>{names[secret]}</b></p>}
        <button className="btn" onClick={()=>act(()=>rpc('duel_again',{p_code:code}))}>Revancha</button></>}
      {mine&&<p className="flex items-center justify-center gap-2">Tu secreto: <img src={art(mine)} alt="" className="w-14"/><b>{names[mine]}</b></p>}
      <p role="status">{note}</p>
    </div>
    {d.status!=='lobby'&&<div className="grid grid-cols-5 sm:grid-cols-10 gap-1">{board.map(id=>
      <button key={id} onClick={()=>tap(id)} className={`relative bg-white rounded-lg border-2 p-0.5 text-[10px] break-words cursor-pointer ${id===mine?'border-[#e3350d]':'border-[#14213d]'} ${out.includes(id)?'opacity-30':''}`}>
        <img loading="lazy" src={art(id)} alt=""/>{names[id]}{out.includes(id)&&<span className="absolute inset-0 grid place-items-center text-4xl text-red-600">✖</span>}</button>)}</div>}
    <div className="card space-y-2">
      <button className="btn" onClick={voice}>{mic==='off'?'🎙️ Activar voz':mic==='on'?'🔇 Silenciar':'🎙️ Hablar'}</button>
      <audio ref={audio} autoPlay/>
      <div className="h-40 overflow-y-auto border-2 rounded-xl p-2" aria-live="polite">{chat.map((m,i)=><p key={i}><b>{m.from}:</b> {m.text}</p>)}</div>
      <div className="flex gap-2"><button className="btn" onClick={()=>say('Sí ✅')}>Sí</button><button className="btn" onClick={()=>say('No ❌')}>No</button></div>
      <form className="flex gap-2" onSubmit={e=>{e.preventDefault();say(text);}}>
        <input className="inp" placeholder="¿Es de tipo fuego?" value={text} onChange={e=>setText(e.target.value)}/><button className="btn">Enviar</button></form>
    </div>
    <button className="btn" onClick={exit}>Salir</button>
  </div>;
}
