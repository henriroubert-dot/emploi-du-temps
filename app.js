const $ = id => document.getElementById(id);
let allEvents = [];
let weekOffset = 0;
let savedUrl = localStorage.getItem("ua_ics_url") || "";
$("ics-url").value = savedUrl;

function status(message, error=false){$("status").textContent=message;$("status").classList.toggle("error",error)}
function unfold(text){return text.replace(/\r?\n[ \t]/g,"")}
function unescapeICS(s=""){return s.replace(/\\n/gi,"\n").replace(/\\,/g,",").replace(/\\;/g,";").replace(/\\\\/g,"\\")}
function parseDate(value){
  const m=value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if(!m)return null;
  if(!m[4]) return new Date(+m[1],+m[2]-1,+m[3]);
  if(m[7]) return new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0)));
  return new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5],+(m[6]||0));
}
function parseICS(raw){
  const lines=unfold(raw).split(/\r?\n/);const out=[];let item=null;
  for(const line of lines){
    if(line==="BEGIN:VEVENT"){item={};continue}
    if(line==="END:VEVENT"&&item){
      const start=parseDate(item.DTSTART?.value||"");const end=parseDate(item.DTEND?.value||"");
      if(start){out.push({start,end:end||start,title:unescapeICS(item.SUMMARY?.value||"Cours"),location:unescapeICS(item.LOCATION?.value||""),description:unescapeICS(item.DESCRIPTION?.value||"")})}
      item=null;continue;
    }
    if(!item)continue;
    const i=line.indexOf(":");if(i<0)continue;
    const left=line.slice(0,i),value=line.slice(i+1),key=left.split(";")[0];
    if(["DTSTART","DTEND","SUMMARY","LOCATION","DESCRIPTION"].includes(key))item[key]={left,value};
  }
  return out.sort((a,b)=>a.start-b.start);
}
function mondayOf(date){const d=new Date(date);d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
function fmt(d,opts){return new Intl.DateTimeFormat("fr-FR",opts).format(d)}
function render(){
  const start=mondayOf(new Date());start.setDate(start.getDate()+weekOffset*7);
  const end=new Date(start);end.setDate(end.getDate()+7);
  $("week-title").textContent=weekOffset===0?"Cette semaine":weekOffset>0?"Semaine prochaine":"Semaine précédente";
  $("range").textContent=`Du ${fmt(start,{day:"numeric",month:"long"})} au ${fmt(new Date(end-1),{day:"numeric",month:"long",year:"numeric"})}`;
  const wrap=$("events");wrap.innerHTML="";
  const days=["lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche"];
  for(let i=0;i<7;i++){
    const day=new Date(start);day.setDate(start.getDate()+i);
    const dayEvents=allEvents.filter(e=>e.start>=day&&e.start<new Date(day.getFullYear(),day.getMonth(),day.getDate()+1));
    if(!dayEvents.length)continue;
    const section=document.createElement("section");section.className="day";
    const h=document.createElement("h3");h.textContent=`${days[i]} ${fmt(day,{day:"numeric",month:"long"})}`;section.append(h);
    dayEvents.forEach(e=>{
      const card=document.createElement("article");card.className="event";
      const time=document.createElement("div");time.className="time";time.textContent=`${fmt(e.start,{hour:"2-digit",minute:"2-digit"})} – ${fmt(e.end,{hour:"2-digit",minute:"2-digit"})}`;
      const info=document.createElement("div");const title=document.createElement("strong");title.textContent=e.title;info.append(title);
      if(e.location){const loc=document.createElement("small");loc.textContent=e.location;info.append(loc)}
      card.append(time,info);section.append(card);
    });wrap.append(section);
  }
  if(!wrap.children.length)wrap.innerHTML='<p class="empty">Aucun cours importé pour cette semaine.</p>';
}
function loadText(text){try{allEvents=parseICS(text);if(!allEvents.length)throw Error("Aucun événement trouvé dans ce calendrier.");render();status(`${allEvents.length} événement(s) importé(s).`)}catch(e){status(e.message,true)}}
$("url-form").addEventListener("submit",async e=>{
  e.preventDefault();let url=$("ics-url").value.trim();
  if(/^webcal:\/\//i.test(url)) url=url.replace(/^webcal:/i,"https:");
  if(!/^https:\/\/.+/i.test(url)){status("Colle le lien ICS personnel fourni par l’université.",true);return}
  status("Récupération en cours…");
  try{const response=await fetch(url);if(!response.ok)throw Error(`Erreur HTTP ${response.status}`);
    const text=await response.text();if(!text.includes("BEGIN:VCALENDAR"))throw Error("La réponse ne ressemble pas à un calendrier ICS.");
    savedUrl=url;localStorage.setItem("ua_ics_url",url);loadText(text);
  }catch(err){status("Import par lien impossible : le serveur peut bloquer l’accès direct (CORS). Télécharge le fichier .ics depuis l’UA puis importe-le avec le bouton ci-dessous. Détail : "+err.message,true)}
});
$("ics-file").addEventListener("change",async e=>{const file=e.target.files[0];if(!file)return;loadText(await file.text())});
$("prev").onclick=()=>{weekOffset--;render()};$("next").onclick=()=>{weekOffset++;render()};$("today").onclick=()=>{weekOffset=0;render()};
$("refresh").onclick=()=>{if(savedUrl){$("url-form").requestSubmit()}else status("Aucun lien enregistré. Importe un fichier .ics.",true)};
render();