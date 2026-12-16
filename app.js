import * as db from './database.js';
const $=id=>document.getElementById(id);let docs=await db.all(),current,worker,ready=false,busy=false,deleting=false;
const status=s=>$('status').textContent=s;
function report(e){status('Erreur : '+(e.message||e));console.error(e)}
function refresh(){ $('docs').replaceChildren();for(const d of [...docs].sort((a,b)=>b.updated-a.updated)){if(!(d.title+' '+d.text).toLowerCase().includes($('search').value.toLowerCase()))continue;const b=document.createElement('button');b.textContent=d.title||'Sans titre';b.className=d===current?'active':'';b.disabled=active||starting||pending>0;b.onclick=()=>open(d);const row=document.createElement('div');row.className='doc-row';const del=document.createElement('button');del.className='doc-trash';del.textContent='🗑';del.title='Supprimer '+(d.title||'Sans titre');del.setAttribute('aria-label',del.title);del.disabled=active||starting||pending>0||deleting;del.onclick=()=>deleteDocs([d]);row.append(b,del);$('docs').append(row)}}
function count(){const t=$('body').value;$('count').textContent=`${t.trim()?t.trim().split(/\s+/).length:0} mots · ${t.length} caractères`}
function save(){current.title=$('title').value;current.text=$('body').value;current.updated=Date.now();db.put({...current}).catch(report);count();refresh()}
function controls(){const locked=active||starting||pending>0||deleting; $('record').disabled=locked||(!useGoogle()&&(!ready||busy)); $('engine').disabled=locked; $('engineInfo').textContent=useGoogle()?'Google / navigateur : dictée en ligne. La voix peut être envoyée au service de reconnaissance.':ready?'Whisper local prêt.':'Whisper nécessaire : chargez un modèle avant la coupure Internet.'; $('stop').disabled=!active&&!starting; $('load').disabled=locked||busy; $('model').disabled=locked||busy; $('new').disabled=locked; $('delete').disabled=locked; $('restore').disabled=locked; $('deleteAll').disabled=locked||!docs.length;$('title').disabled=deleting;$('body').disabled=deleting;for(const b of $('docs').querySelectorAll('button'))b.disabled=locked;}
function open(d){if(active||starting||pending||deleting)return;current=d;$('title').value=d.title;$('body').value=d.text;count();refresh();controls()}
function create(){const d={id:crypto.randomUUID(),title:'Nouveau texte',text:'',updated:Date.now()};docs.push(d);open(d);save()}
function download(data,name,type){const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$('new').onclick=create;$('search').oninput=refresh;$('title').oninput=$('body').oninput=save;
// Suppression directe depuis la bibliothèque, avec confirmation.
async function deleteDocs(items){
 if(active||starting||pending||deleting||!items.length)return;
 const message=items.length===1?'Supprimer définitivement « '+(items[0].title||'Sans titre')+' » ?':'Supprimer définitivement les '+items.length+' textes ?';
 if(!confirm(message))return;
 deleting=true;controls();
 try{await db.removeMany(items.map(d=>d.id));const ids=new Set(items.map(d=>d.id));docs=docs.filter(d=>!ids.has(d.id));const wasCurrent=ids.has(current.id);deleting=false;if(wasCurrent){docs.length?open(docs[0]):create()}else refresh();}
 catch(e){report(e)}finally{deleting=false;controls()}
}
$('delete').onclick=()=>deleteDocs([current]);
$('deleteAll').onclick=()=>deleteDocs([...docs]);
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(current.text);status('Texte copié.')}catch(e){report(e)}};$('export').onclick=()=>download(current.text,(current.title||'texte')+'.txt','text/plain;charset=utf-8');
// Sauvegardes textuelles uniquement. Les anciens audios ne sont pas importés.
$('backup').onclick=()=>download(JSON.stringify({version:1,docs:docs.map(({id,title,text,updated})=>({id,title,text,updated}))}),'vocalys-sauvegarde.json','application/json');
$('restore').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(data.version!==1||!Array.isArray(data.docs)||data.docs.some(d=>typeof d.title!=='string'||typeof d.text!=='string'))throw Error('Sauvegarde invalide');for(const d of data.docs){const n={id:crypto.randomUUID(),title:d.title,text:d.text,updated:Date.now()};await db.put(n);docs.push(n)}refresh();status('Sauvegarde importée.')}catch(e){report(e)}finally{e.target.value=''}};
// Capture PCM temporaire en mémoire, sans MediaRecorder ni fichier audio.
let active=false,starting=false,pending=0,stream,ctx,node,source,buffer=[],length=0,speech=false,silence=0,rate=16000;
const mic=s=>$('mic').textContent=s;
function flush(){if(!speech||!length){buffer=[];length=0;speech=false;silence=0;return}const raw=new Float32Array(length);let offset=0;for(const x of buffer){raw.set(x,offset);offset+=x.length}buffer=[];length=0;speech=false;silence=0;const samples=new Float32Array(Math.floor(raw.length*16000/rate));for(let i=0;i<samples.length;i++){const j=i*rate/16000,k=Math.floor(j);samples[i]=raw[k]+(raw[Math.min(k+1,raw.length-1)]-raw[k])*(j-k)}pending++;worker.postMessage({type:'transcribe',samples},[samples.buffer]);controls();}
function stop(){active=false;starting=false;stream?.getTracks().forEach(t=>t.stop());node?.disconnect();source?.disconnect();ctx?.close().catch(()=>{});stream=null;ctx=null;node=null;source=null;flush();mic(pending?'Microphone arrêté — finalisation du texte…':'Microphone inactif');controls()}
async function startLocal(){starting=true;controls();try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Utilisez HTTPS ou localhost.');const acquired=await navigator.mediaDevices.getUserMedia({audio:true});if(!starting){acquired.getTracks().forEach(t=>t.stop());return}stream=acquired;ctx=new AudioContext();await ctx.resume();if(!starting)return;rate=ctx.sampleRate;source=ctx.createMediaStreamSource(stream);node=ctx.createScriptProcessor(4096,1,1);node.onaudioprocess=e=>{if(!active)return;const x=e.inputBuffer.getChannelData(0);let energy=0;for(const v of x)energy+=v*v;const voiced=Math.sqrt(energy/x.length)>0.008;if(voiced){speech=true;silence=0}else silence+=x.length;if(!speech)return;buffer.push(new Float32Array(x));length+=x.length;if(length>=rate*10||(length>=rate*1.2&&silence>=rate*.65))flush();};source.connect(node);node.connect(ctx.destination);starting=false;active=true;mic('🔴 Microphone actif — parlez naturellement');controls()}catch(e){stop();report(e)}}
$('stop').onclick=()=>{if(recognition){wanted=false;try{recognition.stop()}catch(e){finishGoogle()}}else stop()};window.addEventListener('pagehide',()=>{stream?.getTracks().forEach(t=>t.stop());ctx?.close();worker?.terminate()});
$('load').onclick=()=>{worker?.terminate();ready=false;busy=true;controls();status('Chargement du moteur…');try{worker=new Worker('./worker.js',{type:'module'});worker.onerror=e=>{pending=0;busy=false;ready=false;buffer=[];length=0;speech=false;stop();report(e.message||'Worker indisponible')};worker.onmessage=({data:m})=>{if(m.type==='progress'){$('progress').value=m.progress;status('Chargement : '+m.file+' '+Math.round(m.progress)+' %')}if(m.type==='ready'){ready=true;busy=false;$('progress').value=100;status('Modèle prêt.')}if(m.type==='result'){const t=m.text.trim();if(t){$('body').value+=($('body').value&&!/\s$/.test($('body').value)?' ':'')+t;save()}pending=Math.max(0,pending-1)}if(m.type==='error'){if(busy){busy=false;ready=false}else pending=Math.max(0,pending-1);report(m.message)}if(!active&&!starting&&!pending)mic('Microphone inactif');controls()};worker.postMessage({type:'load',model:$('model').value})}catch(e){busy=false;controls();report(e)}};
$('model').onchange=()=>{localStorage.setItem('vocalys-model',$('model').value);ready=false;controls();status('Chargez le modèle sélectionné.')};
$('persist').onclick=async()=>{try{status(await navigator.storage.persist()?'Stockage persistant accordé.':'Stockage persistant non accordé : pensez aux sauvegardes.')}catch(e){report(e)}};
// Le moteur du navigateur est prioritaire en ligne. Aucun basculement silencieux en cours de phrase.
const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
let recognition=null,wanted=false,googleFailed=false;
function useGoogle(){return $('engine').value==='auto'&&navigator.onLine&&!!Speech&&!googleFailed}
function finishGoogle(){recognition=null;wanted=false;active=false;starting=false;$('interim').textContent='';mic('Microphone inactif');controls()}
function startGoogle(){wanted=true;starting=true;controls();const r=new Speech();recognition=r;r.lang='fr-FR';r.continuous=true;r.interimResults=true;
 r.onstart=()=>{starting=false;active=true;mic('🔴 Microphone actif — Google');controls()};
 r.onresult=e=>{let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal){$('body').value+=($('body').value&&!/\s$/.test($('body').value)?' ':'')+t.trim();save()}else interim+=t} $('interim').textContent=interim};
 r.onerror=e=>{if(e.error==='no-speech'&&wanted)return;wanted=false;if(e.error==='network'){googleFailed=true;status('Service en ligne indisponible. Utilisez Whisper si déjà téléchargé.')}else status('Dictée : '+e.error);};
 r.onend=()=>{if(wanted&&useGoogle()){try{r.start();return}catch(e){report(e)}}finishGoogle()};
 try{r.start()}catch(e){finishGoogle();report(e)}
}
$('record').onclick=()=>useGoogle()?startGoogle():startLocal();
$('engine').onchange=()=>{googleFailed=false;controls()};
window.addEventListener('online',()=>{googleFailed=false;controls()});
window.addEventListener('offline',()=>{if(recognition){wanted=false;try{recognition.stop()}catch(e){finishGoogle()}status('Connexion perdue. Reprenez avec Whisper si prêt.')}controls()});
window.addEventListener('pagehide',()=>{wanted=false;recognition?.abort()});

for(const d of docs){if('audio' in d){delete d.audio;await db.put(d)}}
$('model').value=localStorage.getItem('vocalys-model')||'base';
docs.length?open(docs.sort((a,b)=>b.updated-a.updated)[0]):create();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(report);
