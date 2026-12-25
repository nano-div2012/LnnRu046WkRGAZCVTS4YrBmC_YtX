const API_BASE = window.NOXX4_API_BASE || "";
const $ = id => document.getElementById(id);
const input = $("messageInput"), messagesEl = $("messages"), welcome = $("welcome");
let messages = [], busy = false, recorder = null, chunks = [], recording = false;
let historyItems = JSON.parse(localStorage.getItem("noxx4_history") || "[]");

function toast(text){const el=$("toast");el.textContent=text;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function escapeHTML(s){return s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function setBusy(v){busy=v;$("sendBtn").disabled=v;$("sendBtn").textContent=v?"…":"➤"}
function renderMessage(role,text,actions=false){
  welcome.style.display="none";messagesEl.classList.add("active");
  const el=document.createElement("div");el.className=`message ${role}`;
  el.innerHTML=`<div class="avatar">${role==="assistant"?"N":"U"}</div><div class="bubble"><div class="message-name">${role==="assistant"?"NOXX4":"KAMU"}</div><div class="message-content">${escapeHTML(text)}</div>${actions?'<div class="msg-actions"><button class="speak">🔊 Dengarkan</button><button class="copy">Salin</button></div>':""}</div>`;
  if(actions){
    el.querySelector(".speak").onclick=()=>speak(text);
    el.querySelector(".copy").onclick=async()=>{try{await navigator.clipboard.writeText(text);toast("Jawaban disalin")}catch{toast("Tidak bisa menyalin teks")}};
  }
  messagesEl.appendChild(el);window.scrollTo({top:document.body.scrollHeight,behavior:"smooth"});return el;
}
function saveHistory(){
  if(!messages.length)return;
  historyItems.unshift({id:Date.now(),title:(messages.find(m=>m.role==="user")?.content||"Percakapan baru").slice(0,45),messages:[...messages]});
  historyItems=historyItems.slice(0,25);localStorage.setItem("noxx4_history",JSON.stringify(historyItems));renderHistory();
}
function renderHistory(){
  const root=$("historyList");root.innerHTML="";
  historyItems.forEach(item=>{const b=document.createElement("button");b.textContent=item.title;b.onclick=()=>{messages=[...item.messages];messagesEl.innerHTML="";messages.forEach(m=>renderMessage(m.role,m.content,m.role==="assistant"));$("sidePanel").classList.remove("open")};root.appendChild(b)});
}
async function sendMessage(text=input.value.trim()){
  if(!text||busy)return;
  input.value="";input.style.height="auto";messages.push({role:"user",content:text});renderMessage("user",text);setBusy(true);
  const waiting=renderMessage("assistant","NOXX4 sedang berpikir…");waiting.querySelector(".message-content").classList.add("typing");
  try{
    const r=await fetch(`${API_BASE}/api/chat`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({messages,webSearch:$("webToggle").checked})});
    const data=await r.json();if(!r.ok)throw new Error(data.error||"Permintaan gagal");
    waiting.remove();messages.push({role:"assistant",content:data.reply});renderMessage("assistant",data.reply,true);saveHistory();
  }catch(e){waiting.remove();renderMessage("assistant","Terjadi kesalahan: "+e.message);toast(e.message)}
  finally{setBusy(false);input.focus()}
}
function speak(text){
  if(!("speechSynthesis"in window))return toast("Text-to-speech tidak didukung perangkat ini");
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text.slice(0,4000));u.lang="id-ID";u.rate=1;
  const voice=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith("id"));if(voice)u.voice=voice;speechSynthesis.speak(u);
}
async function startRecording(){
  if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)return toast("Perekaman memerlukan HTTPS dan browser yang mendukung mikrofon");
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});chunks=[];recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());await transcribe(new Blob(chunks,{type:recorder.mimeType||"audio/webm"}))};
    recorder.start();recording=true;$("voiceBtn").innerHTML="⏹ <span>Selesai</span>";$("recordLabel").textContent="● MEREKAM";
  }catch{toast("Izin mikrofon ditolak atau mikrofon tidak tersedia")}
}
function stopRecording(){if(recorder&&recording){recording=false;recorder.stop();$("voiceBtn").innerHTML="🎙 <span>Voice note</span>";$("recordLabel").textContent="Memproses suara…"}}
async function transcribe(blob){
  try{
    const form=new FormData(),ext=blob.type.includes("mp4")?"m4a":blob.type.includes("ogg")?"ogg":"webm";
    form.append("audio",blob,`voice-note.${ext}`);const r=await fetch(`${API_BASE}/api/transcribe`,{method:"POST",body:form});const d=await r.json();if(!r.ok)throw new Error(d.error||"Transkripsi gagal");
    input.value=d.text||"";input.dispatchEvent(new Event("input"));input.focus();toast(d.text?"Suara menjadi teks. Tekan kirim untuk bertanya.":"Ucapan tidak terdeteksi");
  }catch(e){toast(e.message)}finally{$("recordLabel").textContent=""}
}
async function status(){
  try{const r=await fetch(`${API_BASE}/api/status`),d=await r.json();$("statusText").textContent=d.ready?"ONLINE":"API BELUM DIATUR";if(!d.ready)toast("Isi OPENAI_API_KEY pada file .env server")}
  catch{$("statusText").textContent="SERVER OFFLINE"}
}
function newChat(){if(messages.length)saveHistory();messages=[];messagesEl.innerHTML="";messagesEl.classList.remove("active");welcome.style.display="";$("sidePanel").classList.remove("open")}
$("sendBtn").onclick=()=>sendMessage();
input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendMessage()}});
input.addEventListener("input",()=>{input.style.height="auto";input.style.height=Math.min(input.scrollHeight,180)+"px"});
$("voiceBtn").onclick=()=>recording?stopRecording():startRecording();
$("newChat").onclick=newChat;$("sideNew").onclick=newChat;
$("historyBtn").onclick=()=>$("sidePanel").classList.add("open");$("closeHistory").onclick=()=>$("sidePanel").classList.remove("open");
document.querySelectorAll("[data-prompt]").forEach(b=>b.onclick=()=>sendMessage(b.dataset.prompt));
renderHistory();status();
