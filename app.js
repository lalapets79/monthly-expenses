/* Shared login, storage and helpers for the home, planner and trips pages. */
window.App=(()=>{
const SB_URL="https://wbubirbdsofaffzmotuc.supabase.co",SB_KEY="sb_publishable_oJecGwWRbmlNZJI9SS9Ozw_oBHba4Pu";
const sb=window.supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad=n=>String(n).padStart(2,"0");
const ymd=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const today=()=>ymd(new Date());
const parse=s=>new Date(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10));
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return ymd(d)};
const daysBetween=(a,b)=>Math.round((parse(b)-parse(a))/864e5);
const fmt=(s,o)=>parse(s).toLocaleDateString("en-MY",o||{weekday:"short",day:"numeric",month:"short"});
const rm=n=>"RM "+(+n||0).toLocaleString("en-MY",{minimumFractionDigits:2,maximumFractionDigits:2});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const clone=v=>JSON.parse(JSON.stringify(v));
const t12=t=>{if(!t)return"";const [h,m]=t.split(":").map(Number);return (h%12||12)+(m?":"+pad(m):"")+(h<12?" am":" pm")};
/* planner rules shared with the home page */
const REP={none:"Does not repeat",daily:"Every day",weekdays:"Every weekday (Mon–Fri)",weekly:"Every week",monthly:"Every month"};
function occurs(t,d){if(!t.date)return false;const r=t.rep||"none";if(r==="none")return t.date===d;if(d<t.date||(t.until&&d>t.until))return false;
  const dw=parse(d).getDay();if(r==="daily")return true;if(r==="weekdays")return dw>0&&dw<6;if(r==="weekly")return dw===parse(t.date).getDay();if(r==="monthly")return d.slice(8)===t.date.slice(8);return false}
const isDone=(t,d)=>(t.rep||"none")==="none"?!!t.done:(t.doneDates||[]).includes(d);
const overdue=(t,d)=>(t.rep||"none")==="none"&&t.date&&t.date<d&&!t.done;

let user=null,signedOut=false,recovery=false;
const ck=k=>"cache-"+user.id+"-"+k;
function getCache(k){try{return JSON.parse(localStorage.getItem(ck(k))||"null")}catch(e){return null}}
function setCache(k,v){try{v==null?localStorage.removeItem(ck(k)):localStorage.setItem(ck(k),JSON.stringify(v))}catch(e){}}

const ready=new Promise(res=>{
  sb.auth.onAuthStateChange((ev,s)=>{
    if(ev==="PASSWORD_RECOVERY"){recovery=true;window.dispatchEvent(new Event("app:recovery"));return}
    if(s&&s.user){signedOut=false;if(!user||user.id!==s.user.id){user=s.user;res(user)}}
    else if(ev==="INITIAL_SESSION"||ev==="SIGNED_OUT"){user=null;signedOut=true;
      if(window.APP_IS_HOME)window.dispatchEvent(new Event("app:signedout"));else location.replace("./")}
  });
});

/* ---- storage: one row per key in the "tracker" table, private to the signed-in user ---- */
async function loadPrefix(p){
  const {data,error}=await sb.from("tracker").select("key,data").eq("user_id",user.id).like("key",p+"%");
  if(error)throw error;data.forEach(r=>setCache(r.key,r.data));return data}
async function load(k){
  const {data,error}=await sb.from("tracker").select("data").eq("user_id",user.id).eq("key",k).maybeSingle();
  if(error)throw error;if(data)setCache(k,data.data);return data?data.data:null}
const pend=new Map(),busy=new Set();let ft,retry;
function setSave(t){const e=$("saveState");if(e)e.textContent=t}
function save(k,v){setCache(k,v);pend.set(k,clone(v));setSave("Saving…");clearTimeout(ft);ft=setTimeout(flush,400)}
async function flush(){
  for(const [k,v] of [...pend]){
    if(busy.has(k))continue;pend.delete(k);busy.add(k);
    try{const {error}=await sb.from("tracker").upsert({user_id:user.id,key:k,data:v,updated_at:new Date().toISOString()});if(error)throw error}
    catch(e){if(!pend.has(k))pend.set(k,v);busy.delete(k);setSave("Offline — will retry");clearTimeout(retry);retry=setTimeout(flush,5000);return}
    busy.delete(k);
  }
  if(pend.size)flush();else if(!busy.size)setSave("Saved")
}
async function remove(k){setCache(k,null);pend.delete(k);const {error}=await sb.from("tracker").delete().eq("user_id",user.id).eq("key",k);if(error)toast("Couldn't delete: "+error.message)}
const pending=k=>pend.has(k)||busy.has(k);
function subscribe(prefix,cb){
  return sb.channel("rt-"+prefix+uid()).on("postgres_changes",{event:"*",schema:"public",table:"tracker",filter:"user_id=eq."+user.id},p=>{
    if(p.eventType==="DELETE"){const o=p.old||{};if(o.key&&o.key.startsWith(prefix)&&(!o.user_id||o.user_id===user.id)){setCache(o.key,null);cb(o.key,null)}return}
    const r=p.new;if(r&&r.key&&r.key.startsWith(prefix)&&!pending(r.key)){setCache(r.key,r.data);cb(r.key,r.data)}
  }).subscribe()}
window.addEventListener("beforeunload",e=>{if(pend.size||busy.size){flush();e.preventDefault()}});

/* re-render without wiping what the person is typing */
let deferred=null;
function safe(fn){const a=document.activeElement;if(a&&a.matches("input,textarea,select")&&!a.closest("[data-live]")){deferred=fn;return}fn()}
document.addEventListener("focusout",()=>setTimeout(()=>{const a=document.activeElement;if(deferred&&!(a&&a.matches("input,textarea,select"))){const f=deferred;deferred=null;f()}},0));

/* home page: hear about sign-out / password reset even if it happened before the page listened */
function onAuth(out,rec){window.addEventListener("app:signedout",out);window.addEventListener("app:recovery",rec);if(recovery)rec();else if(signedOut)out()}
async function signOut(){
  if(pend.size||busy.size)await flush();
  try{Object.keys(localStorage).filter(k=>k.startsWith("cache-"+user.id)||k.startsWith("me-"+user.id)).forEach(k=>localStorage.removeItem(k))}catch(e){}
  await sb.auth.signOut()}

/* top bar for app pages */
function topbar(active){
  const el=document.createElement("header");el.className="topbar";
  el.innerHTML=`<div class="in"><a class="home" href="./">⌂ Home</a><nav aria-label="Apps">
  <a href="planner.html" ${active==="planner"?'aria-current="page"':""}>Daily planner</a>
  <a href="trips.html" ${active==="trips"?'aria-current="page"':""}>Trips</a>
  <a href="couple.html" ${active==="couple"?'aria-current="page"':""}>Our list</a>
  <a href="days.html" ${active==="days"?'aria-current="page"':""}>Our days</a>
  <a href="expenses.html">Expenses</a></nav>
  <span id="saveState"></span><span class="who"><span id="whoMail"></span><button class="ghost" id="signOutBtn">Sign out</button></span></div>`;
  document.body.prepend(el);
  $("signOutBtn").onclick=signOut;
  const cur=el.querySelector("[aria-current]");if(cur)cur.scrollIntoView({block:"nearest",inline:"center"});
  ready.then(u=>{$("whoMail").textContent=u.email||""});
}

let tt,undoFn=null;
function toast(msg,fn){let t=$("toast");if(!t){t=document.createElement("div");t.id="toast";t.className="toast";t.setAttribute("role","status");t.innerHTML='<span id="tmsg"></span><button id="tundo">Undo</button>';document.body.append(t);$("tundo").onclick=()=>{if(undoFn)undoFn();undoFn=null;t.classList.remove("on")}}
  $("tmsg").textContent=msg;undoFn=fn;$("tundo").hidden=!fn;t.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>t.classList.remove("on"),fn?7000:2600)}

return {sb,ready,onAuth,get user(){return user},load,loadPrefix,save,remove,subscribe,pending,getCache,safe,signOut,topbar,toast,
  $,esc,pad,ymd,today,parse,addDays,daysBetween,fmt,rm,uid,clone,t12,REP,occurs,isDone,overdue};
})();
