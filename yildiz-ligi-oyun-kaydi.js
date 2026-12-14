import {createClient} from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm';
const url='https://zhmkyfouskthqgrhvhqp.supabase.co';
const key='sb_publishable_YcqB4BO9knYzHk4KKLye3A_ilBb6I9u';
export const db=createClient(url,key);
export async function saveLeagueScore(payload){
 const {data:{session},error}=await db.auth.getSession();
 if(error)throw error;
 if(!session)return {practice:true};
 const status=await db.rpc('league_content_status_v2',{p_kind:'game',p_content:payload.game_id});
 if(status.error)throw status.error;
 if(!status.data)return {legacy_period:true,added:0};
 const res=await fetch(url+'/functions/v1/finish-discovery-game',{
  method:'POST',
  headers:{Authorization:'Bearer '+session.access_token,apikey:key,'Content-Type':'application/json'},
  body:JSON.stringify(payload)
 });
 const result=await res.json();
 if(!res.ok||!result.ok)throw new Error(result.error||'Kayıt başarısız.');
 return result;
}
