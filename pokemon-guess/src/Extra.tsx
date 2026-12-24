import {useEffect,useState} from 'react';
import {db} from './db';
const art=(id:number)=>`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

export function Pokedex({exit}:{exit:()=>void}){
  const [list,setList]=useState<any[]>([]);
  const [q,setQ]=useState(''), [gen,setGen]=useState(0), [type,setType]=useState(''), [page,setPage]=useState(0);
  useEffect(()=>{
    let s=db.from('pokemon').select().order('id').range(page*24,page*24+23);
    if(q) s=s.ilike('name',`%${q}%`); if(gen) s=s.eq('gen',gen); if(type) s=s.contains('types',[type]);
    s.then(r=>setList(r.data??[]));
  },[q,gen,type,page]);
  const types='normal fuego agua planta eléctrico hielo lucha veneno tierra volador psíquico bicho roca fantasma dragón siniestro acero hada'.split(' ');
  return <div className="card space-y-3">
    <input className="inp" aria-label="Buscar" placeholder="Buscar por nombre" value={q} onChange={e=>{setQ(e.target.value);setPage(0);}}/>
    <div className="flex gap-2">
      <select aria-label="Generación" className="inp" onChange={e=>{setGen(+e.target.value);setPage(0);}}><option value="0">Todas las generaciones</option>{[1,2,3,4,5,6,7,8,9].map(g=><option key={g} value={g}>Generación {g}</option>)}</select>
      <select aria-label="Tipo" className="inp" onChange={e=>{setType(e.target.value);setPage(0);}}><option value="">Todos los tipos</option>{types.map(t=><option key={t}>{t}</option>)}</select>
    </div>
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">{list.map(p=><div key={p.id} className="text-center text-sm border-2 rounded-xl p-1">
      <img loading="lazy" src={art(p.id)} alt=""/>#{p.id} <b>{p.name}</b><br/>{p.types.join(' / ')}<br/>Gen {p.gen}</div>)}</div>
    <div className="flex gap-2"><button className="btn" disabled={!page} onClick={()=>setPage(page-1)}>Anterior</button><button className="btn" disabled={list.length<24} onClick={()=>setPage(page+1)}>Siguiente</button><button className="btn" onClick={exit}>Volver</button></div>
  </div>;
}

export function Ranking({exit}:{exit:()=>void}){
  const [view,setView]=useState('ranking_global');
  const [rows,setRows]=useState<any[]>([]);
  useEffect(()=>{db.from(view).select().order('points',{ascending:false}).limit(20).then(r=>setRows(r.data??[]));},[view]);
  return <div className="card space-y-3">
    <div className="flex gap-2"><button className="btn" onClick={()=>setView('ranking_global')}>Global</button><button className="btn" onClick={()=>setView('ranking_semanal')}>Semanal</button></div>
    <h2 className="text-2xl">{view==='ranking_global'?'Ranking global':'Últimos 7 días'}</h2>
    {!rows.length&&<p>Aún no hay partidas terminadas. ¡Juega la primera!</p>}
    <ol>{rows.map((r,i)=><li key={r.uid}>{i+1}. <b>{r.name}</b>: {r.points} pts, {r.wins} victorias, {r.games} partidas, {r.accuracy}% aciertos, mejor racha {r.best}</li>)}</ol>
    <button className="btn" onClick={exit}>Volver</button>
  </div>;
}
