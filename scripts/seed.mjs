// Carga la Pokédex desde PokéAPI. Vuelve a ejecutarlo cuando salgan nuevos Pokémon.
import {createClient} from '@supabase/supabase-js';
const db=createClient(process.env.VITE_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
const get=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(r.status+' '+u);return r.json();};
const es=n=>n.find(x=>x.language.name==='es')?.name;
const types={};
for(const t of (await get('https://pokeapi.co/api/v2/type?limit=30')).results){const d=await get(t.url);types[t.name]=es(d.names)??t.name;}
for(const k in types) types[k]=types[k].toLowerCase();
const colors={black:'negro',blue:'azul',brown:'marrón',gray:'gris',green:'verde',pink:'rosa',purple:'morado',red:'rojo',white:'blanco',yellow:'amarillo'};
const {results}=await get('https://pokeapi.co/api/v2/pokemon-species?limit=2000');
for(let i=0;i<results.length;i+=20){
  const rows=await Promise.all(results.slice(i,i+20).map(async s=>{
    const sp=await get(s.url), p=await get(sp.varieties.find(v=>v.is_default).pokemon.url);
    const roman={i:1,ii:2,iii:3,iv:4,v:5,vi:6,vii:7,viii:8,ix:9,x:10,xi:11};
    return {id:sp.id,name:es(sp.names)??sp.name,gen:roman[sp.generation.name.split('-')[1]],types:p.types.map(t=>types[t.type.name]),color:colors[sp.color.name],height:p.height/10,weight:p.weight/10};
  }));
  const {error}=await db.from('pokemon').upsert(rows); if(error) throw error;
  console.log(`${Math.min(i+20,results.length)}/${results.length}`);
}
