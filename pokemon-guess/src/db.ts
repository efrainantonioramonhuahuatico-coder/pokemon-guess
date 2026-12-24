import {createClient} from '@supabase/supabase-js';
export const db=createClient(import.meta.env.VITE_SUPABASE_URL,import.meta.env.VITE_SUPABASE_ANON_KEY);
export async function rpc<T=any>(fn:string,args:object):Promise<T>{
  const {data,error}=await db.rpc(fn,args);
  if(error) throw error;
  return data as T;
}
