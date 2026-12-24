// Entrega la imagen sin revelar el número de Pokédex; la silueta se genera en el servidor.
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import {Image} from 'https://deno.land/x/imagescript@1.2.17/mod.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type'};
const env=(k:string)=>Deno.env.get(k)!;
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:cors});
  const {code}=await req.json();
  const user=createClient(env('SUPABASE_URL'),env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:req.headers.get('Authorization')!}}});
  const {data:room}=await user.from('rooms').select().eq('code',code).single(); // RLS: solo miembros
  if(!room||!['playing','reveal'].includes(room.status)||(room.status==='playing'&&room.mode==='pistas'))
    return new Response('no',{status:403,headers:cors});
  const admin=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'));
  const {data:deck}=await admin.from('decks').select('ids').eq('code',code).single();
  const res=await fetch(`https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${deck!.ids[room.round-1]}.png`);
  let bytes=new Uint8Array(await res.arrayBuffer());
  const light=room.status==='reveal'||room.mode==='clasico'?1:room.mode==='sombra'?0.22:0;
  if(light<1){
    const img=await Image.decode(bytes) as Image;
    for(let i=0;i<img.bitmap.length;i+=4) for(let j=0;j<3;j++) img.bitmap[i+j]*=light;
    bytes=await img.encode();
  }
  return new Response(bytes,{headers:{...cors,'Content-Type':'application/octet-stream','Cache-Control':'no-store'}});
});
