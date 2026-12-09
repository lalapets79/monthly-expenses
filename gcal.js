/* "Add to Google Calendar" for Trips and Our days: a prefilled all-day event (your partner invited),
   a note saying who already added it, and a one-time tip for getting the reminders by email. */
window.GCal=(()=>{
const A=App,esc=A.esc;
const css=document.createElement("style");
css.textContent=`.gc-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin-top:10px}
.gc-row .gc-note{flex:1 1 220px;margin:0;font-size:13px;color:var(--mute)}
.gc-row .gc-note.warn{color:var(--claret);font-weight:600}
.gc-btn{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px;font-size:14px}
.gc-btn.ghost{color:var(--ink)}
.gc-btn svg{flex:none}
.gc-help{font-size:13px!important}
.gc-steps{margin:0;padding-left:22px;display:grid;gap:8px}
.gc-acts{display:flex;gap:8px;flex-wrap:wrap}
.gc-modal p{margin:0}`;
document.head.append(css);
const ICON=`<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3V2zM5 10v9h14v-9H5zm0-2h14V6H5v2z"/></svg>`;

/* Google's "add event" link. start/end are the first and last day (all-day event). */
const d8=s=>s.replace(/-/g,"");
function link({title,start,end,details,location,guests,rrule}){
  const p=new URLSearchParams();p.set("action","TEMPLATE");p.set("text",title);p.set("dates",d8(start)+"/"+d8(A.addDays(end||start,1)));
  if(details)p.set("details",details);if(location)p.set("location",location);
  const g=(guests||[]).filter(Boolean);if(g.length)p.set("add",g.join(","));
  if(rrule)p.set("recur","RRULE:"+rrule);
  return "https://calendar.google.com/calendar/render?"+p.toString()}

/* your partner's sign-in email, fetched once per page (a saved copy covers offline) */
let mail=null,asked=null;
const mk=()=>"cache-"+A.user.id+"-partner-mail";
function partner(){
  if(!asked){try{mail=JSON.parse(localStorage.getItem(mk())||"null")}catch(e){}
    asked=Promise.resolve().then(()=>A.sb.rpc("partner_email")).then(r=>{
      if(r&&!r.error){mail=typeof r.data==="string"&&r.data.includes("@")?r.data:null;try{localStorage.setItem(mk(),JSON.stringify(mail))}catch(e){}}return mail}).catch(()=>mail)}
  return asked}

/* the line under the button: who added it, and whether the date changed since */
const when=ms=>new Date(ms).toLocaleDateString("en-MY",{day:"numeric",month:"short"});
function note(mark,sig,nameOf,what){
  if(!mark||!mark.at||!mark.by)return null;
  const mine=mark.by===A.user.id,who=mine?"you":(nameOf(mark.by)||"your partner"),inv=mark.inv?(mark.inv===A.user.id?"you":(nameOf(mark.inv)||"your partner")):"";
  if(mark.sig!==sig)return {warn:true,text:`${what||"The date"} changed after ${who} added it to Google Calendar on ${when(mark.at)}. Change it there too, or add it again.`};
  const t=mine?`In Google Calendar: you added it on ${when(mark.at)}${inv?` and invited ${inv}`:""}.`
    :`In Google Calendar: ${who} added it on ${when(mark.at)}${inv==="you"?" and invited you":""}.`;
  return {warn:false,text:t,mineToo:mine||inv==="you"}}
function block({mark,sig,nameOf,key,help,what}){
  const n=note(mark,sig,nameOf,what);
  const lab=!n?"Add to Google Calendar":n.warn?"Add again":n.mineToo?"Add again":"Add to my Google Calendar";
  return `<div class="gc-row">${n?`<p class="gc-note${n.warn?" warn":""}">${esc(n.text)}</p>`:""}<button type="button" class="gc-btn${n&&!n.warn&&n.mineToo?" ghost":""}" data-gcal="${esc(key)}">${ICON}${esc(lab)}</button>${help?`<button type="button" class="ghost gc-help" data-gchelp>Email reminders?</button>`:""}</div>`}
const stamp=(sig,inviteeId)=>({by:A.user.id,at:Date.now(),sig,inv:inviteeId||null});

/* one-time tip: the reminders themselves come from Google Calendar's own settings */
const TK=()=>"gcal-tip-"+A.user.id;
const seen=()=>{try{return localStorage.getItem(TK())==="1"}catch(e){return true}};
let back=null;
function close(){const m=document.getElementById("gcTip");if(m)m.remove();document.removeEventListener("keydown",esc_);if(back&&back.focus)back.focus();back=null}
function esc_(e){if(e.key==="Escape")close()}
function tip(go){
  close();back=document.activeElement;
  const m=document.createElement("div");m.className="modal gc-modal";m.id="gcTip";
  m.innerHTML=`<div class="card" role="dialog" aria-modal="true" aria-labelledby="gcT">
    <h2 id="gcT">Get the reminders by email</h2>
    <p>Google Calendar sends the reminders. Set this once on a computer, and every trip and date you add will email you <b>1 week, 3 days and 1 day before, and on the day</b>.</p>
    <ol class="gc-steps">
      <li>Open <a href="https://calendar.google.com/calendar/r/settings" target="_blank" rel="noopener">Google Calendar settings</a>.</li>
      <li>On the left, under <b>Settings for my calendars</b>, click your calendar.</li>
      <li>Under <b>All-day event notifications</b>, set four notifications, each to <b>Email</b>: 1 week before, 3 days before, 1 day before, and 0 days before (that's on the day). Pick 8:00 am for each.</li>
    </ol>
    <p class="small muted">Your partner sets the same on their own Google account. You can also change the reminders of a single event in Google Calendar.</p>
    <div class="gc-acts">${go?`<button class="pri" id="gcGo">Open Google Calendar</button><button id="gcX">Cancel</button>`:`<button class="pri" id="gcX">Got it</button>`}</div></div>`;
  document.body.append(m);
  m.addEventListener("click",e=>{if(e.target===m)close()});
  m.querySelector("#gcX").onclick=close;
  if(go)m.querySelector("#gcGo").onclick=()=>{try{localStorage.setItem(TK(),"1")}catch(e){}close();window.open(go.url,"_blank","noopener");go.after()};
  document.addEventListener("keydown",esc_);
  m.querySelector(go?"#gcGo":"#gcX").focus()}
document.addEventListener("click",e=>{if(e.target.closest("[data-gchelp]"))tip(null)});

/* open the event (call straight from a click so the new tab isn't blocked); after() records it */
function add(url,after){if(!seen())return tip({url,after});window.open(url,"_blank","noopener");after()}

return {link,partner,guest:()=>mail,block,stamp,add,tip};
})();
