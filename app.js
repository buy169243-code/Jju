import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, signOut, updateProfile } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getFirestore, doc, getDoc, getDocs, setDoc, updateDoc, collection, query, where, orderBy, limit, onSnapshot, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCCi2840J95-A-UE5KeRdF7fVHSL7mppOA",
  authDomain: "alhda-cbece.firebaseapp.com",
  projectId: "alhda-cbece",
  storageBucket: "alhda-cbece.firebasestorage.app",
  messagingSenderId: "283615947644",
  appId: "1:283615947644:web:868c5f776252c840ab12f9",
  measurementId: "G-08H346K8HW"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);

// Client-side routes: each section has its own clean URL and menu destination.
const routePages = {};
const routeTitles = {home:"الرئيسية",quran:"القرآن الكريم",adhkar:"الأذكار",duaa:"الأدعية",prayer:"المحافظة على الصلاة",tasbeeh:"السبحة الإلكترونية",points:"استخدامات النقاط",leaderboard:"ترتيب المتصدرين",login:"تسجيل الدخول"};
function setupRoutes(){
  const main=document.querySelector("main");
  const pages={};
  Object.keys(routeTitles).forEach(key=>{const page=document.createElement("div");page.className="route-page";page.dataset.page=key;pages[key]=page;main.append(page);});
  const move=(selector,key)=>{const el=main.querySelector(selector);if(el)pages[key].append(el);};
  move(".hero","home");move(".stats-grid","home");move(".share-row","home");
  move("#prayers","prayer");move("#quran","quran");move(".leaderboard","leaderboard");
  const azkar=document.querySelector("#azkar"); if(azkar)pages.adhkar.append(azkar);
  const tasbeeh=document.querySelector(".tasbeeh-panel"); if(tasbeeh)pages.tasbeeh.append(tasbeeh);
  const dua=[...document.querySelectorAll(".two-col .panel")].find(el=>el.querySelector(".dua")); if(dua)pages.duaa.append(dua);
  const points=[...document.querySelectorAll(".two-col .panel")].find(el=>el.querySelector(".soon")); if(points)pages.points.append(points);
  document.querySelectorAll(".two-col").forEach(row=>{if(!row.children.length)row.remove();});
  Object.assign(routePages,pages);
}
function currentRoute(){const path=location.pathname.replace(/\/+$/,'')||'/';return path==='/'?'home':path.slice(1) in routeTitles?path.slice(1):'home';}
function navigate(route,replace=false){const path=route==='home'?'/':'/'+route; if(location.pathname!==path){(replace?history.replaceState:history.pushState).call(history,{},'',path);} renderRoute(route);}
function renderRoute(route){Object.entries(routePages).forEach(([key,page])=>page.classList.toggle('active',key===route));document.title=`${routeTitles[route]||'الهُدى'} | الهُدى`;document.querySelectorAll('#site-menu a').forEach(a=>a.classList.toggle('active',a.dataset.route===route));closeMenu();if(route==='login'&&!auth.currentUser)$('auth-dialog').showModal();window.scrollTo({top:0,behavior:'smooth'});}
const menu=$('site-menu'),backdrop=$('menu-backdrop');
function openMenu(){menu.classList.add('open');backdrop.classList.add('show');menu.setAttribute('aria-hidden','false');$('menu-toggle').setAttribute('aria-expanded','true');}
function closeMenu(){menu.classList.remove('open');backdrop.classList.remove('show');menu.setAttribute('aria-hidden','true');$('menu-toggle').setAttribute('aria-expanded','false');}
$('menu-toggle').onclick=openMenu;$('menu-close').onclick=closeMenu;backdrop.onclick=closeMenu;
document.querySelectorAll('[data-route]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();const route=a.dataset.route;navigate(route);if(route==='login'&&auth.currentUser)toast('أنت مسجل الدخول بالفعل');}));
window.addEventListener('popstate',()=>renderRoute(currentRoute()));
setupRoutes();renderRoute(currentRoute());
const prayers = ["الفجر","الظهر","العصر","المغرب","العشاء"];
const icons = ["🌅","☀️","🌤️","🌇","🌙"];
const dateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const today = dateKey();
$("today").textContent = new Intl.DateTimeFormat("ar-EG",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
$("year").textContent = new Date().getFullYear();

let state = JSON.parse(localStorage.getItem("alhuda-state") || "{}");
state.days ||= {};
state.points ||= 0;
state.streak ||= 0;
state.tasbeeh ||= 0;
state.days[today] ||= {};
state.location ||= {country:"مصر",region:"القاهرة",city:"القاهرة"};
let prayerTimings = null;
let user = null;
let authMode = "login";
let selectedAvatar = "🌙";
let toastTimer;
function saveLocal(){localStorage.setItem("alhuda-state",JSON.stringify(state));}
let privateSaveTimer;
function savePrivateData(){
  saveLocal();
  if(!user)return;
  clearTimeout(privateSaveTimer);
  const targetUid=user.uid;
  const payload={tasbeeh:state.tasbeeh||0,azkarCounts:{...azkarCounts},location:{...(state.location||{})},lastCompletedDate:state.lastCompletedDate||null,updatedAt:serverTimestamp()};
  privateSaveTimer=setTimeout(async()=>{
    try{await setDoc(doc(db,"userData",targetUid),payload,{merge:true});}
    catch(e){console.warn("Firestore private data sync:",e);toast("تعذر مزامنة بياناتك. تحقق من قواعد Firestore.");}
  },250);
}
function toast(msg){$("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2400);}
function prayerAllowed(p){
  if(!prayerTimings)return false;
  const key={"الفجر":"Fajr","الظهر":"Dhuhr","العصر":"Asr","المغرب":"Maghrib","العشاء":"Isha"}[p];
  const raw=prayerTimings[key];if(!raw)return false;
  const [h,m]=raw.split(" ")[0].split(":").map(Number);const now=new Date();
  return now.getHours()*60+now.getMinutes() >= h*60+m;
}
function renderPrayers(){
  const done = state.days[today] || {};
  $("prayer-list").innerHTML = prayers.map((p,i)=>{const allowed=prayerAllowed(p);return `<button class="prayer ${done[p]?"done":""}" data-prayer="${p}" ${(!allowed&&!done[p])?"disabled":""}><span class="symbol">${done[p]?"✓":icons[i]}</span><strong>${p}</strong><small>${done[p]?"تمت بحمد الله":allowed?"حان وقتها — سجّل بعد الأداء":"لم يدخل وقتها بعد"}</small></button>`}).join("");
  const count=prayers.filter(p=>done[p]).length;
  $("prayer-count").textContent=`${count} / 5`;
  $("progress-label").textContent=`${count*20}%`;
  $("progress-bar").style.width=`${count*20}%`;
  $("points").textContent=state.points||0;
  if($("points-balance"))$("points-balance").textContent=state.points||0;
  $("streak").textContent=state.streak||0;
}
$("prayer-list").addEventListener("click",async e=>{
  const b=e.target.closest("[data-prayer]");if(!b)return;
  const p=b.dataset.prayer,index=prayers.indexOf(p);state.days[today] ||= {};
  if(!prayerAllowed(p)){toast("لم يدخل وقت هذه الصلاة بعد حسب مواقيت مدينتك");return;}
  if(state.days[today][p]){toast("هذه الصلاة مسجلة بالفعل");return;}
  if(!user){toast("سجّل الدخول لحفظ الصلاة والنقاط على حسابك");$("auth-dialog").showModal();return;}
  b.disabled=true;
  try{
    const dayRef=doc(db,"prayerDays",`${user.uid}_${today}`);
    const userRef=doc(db,"users",user.uid);
    const activityId=`prayer_${today}_${index}`;
    const activityRef=doc(db,"activities",`${user.uid}_${activityId}`);
    let alreadyDone=false;
    await runTransaction(db,async tx=>{
      const [daySnap,userSnap,activitySnap]=await Promise.all([tx.get(dayRef),tx.get(userRef),tx.get(activityRef)]);
      const prayersDone=daySnap.exists()?(daySnap.data().prayers||{}):{};
      if(prayersDone[p]){alreadyDone=true;return;}
      prayersDone[p]=true;
      tx.set(dayRef,{uid:user.uid,date:today,prayers:prayersDone,updatedAt:serverTimestamp()});
      if(activitySnap.exists()){alreadyDone=true;return;}
      if(!activitySnap.exists()){
        if(!userSnap.exists())throw new Error("profile-missing");
        const points=(Number(userSnap.data().points)||0)+10;
        tx.set(activityRef,{uid:user.uid,activityId,activityType:"prayer",date:today,prayerIndex:index,points:10,createdAt:serverTimestamp()});
        tx.update(userRef,{points,streak:state.streak||0,lastActivityId:activityId,updatedAt:serverTimestamp()});
      }
    });
    state.days[today][p]=true;
    const profileAfter=await getDoc(userRef);state.points=Number(profileAfter.data()?.points)||0;
    if(!alreadyDone){const count=prayers.filter(x=>state.days[today][x]).length;if(count===5){const last=state.lastCompletedDate;const y=new Date();y.setDate(y.getDate()-1);const yesterday=`${y.getFullYear()}-${String(y.getMonth()+1).padStart(2,"0")}-${String(y.getDate()).padStart(2,"0")}`;state.streak=last===yesterday?(state.streak||0)+1:Math.max(1,state.streak||0);state.lastCompletedDate=today;}toast("تقبّل الله منك — أُضيفت 10 نقاط");}
    else toast("تمت مزامنة الصلاة المسجلة مسبقًا");
    savePrivateData();renderPrayers();
    if(!alreadyDone)await updateDoc(userRef,{streak:state.streak||0,updatedAt:serverTimestamp()});
  }catch(err){console.error(err);toast("تعذر حفظ الصلاة. حاول مرة أخرى.");}
  finally{b.disabled=false;}
});
function renderTasbeeh(){$("tasbeeh-number").textContent=state.tasbeeh||0;}
$("tasbeeh-count").onclick=()=>{state.tasbeeh=(state.tasbeeh||0)+1;savePrivateData();renderTasbeeh();};
$("tasbeeh-reset").onclick=()=>{state.tasbeeh=0;savePrivateData();renderTasbeeh();};
const azkar={
 morning:["أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ","اللَّهُمَّ بِكَ أَصْبَحْنَا وَبِكَ أَمْسَيْنَا","رَضِيتُ بِاللَّهِ رَبًّا وَبِالإِسْلَامِ دِينًا وَبِمُحَمَّدٍ ﷺ نَبِيًّا"],
 evening:["أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ","اللَّهُمَّ بِكَ أَمْسَيْنَا وَبِكَ أَصْبَحْنَا","رَضِيتُ بِاللَّهِ رَبًّا وَبِالإِسْلَامِ دِينًا وَبِمُحَمَّدٍ ﷺ نَبِيًّا"]
};
let azkarCounts={};
function renderAzkar(kind="morning"){$("azkar-content").innerHTML=azkar[kind].map((z,i)=>`<div class="azkar-item"><p>${z}</p><button data-z="${kind}-${i}">${azkarCounts[kind+"-"+i]||0}</button></div>`).join("");}
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));b.classList.add("active");renderAzkar(b.dataset.kind);});
$("azkar-content").onclick=e=>{const b=e.target.closest("[data-z]");if(!b)return;azkarCounts[b.dataset.z]=(azkarCounts[b.dataset.z]||0)+1;b.textContent=azkarCounts[b.dataset.z];savePrivateData();};
// Full Quran reader with surah selection, reciter selection and ayah-by-ayah playback.
const surahSelect=$("surah-select"),reciterSelect=$("reciter-select"),audio=$("quran-audio"),ayahDisplay=$("ayah-display"),ayahList=$("quran-result");
let surahs=[],activeAyahs=[],activeAyahIndex=0,loadingSurah=false;
const ayahUrl=(surah,ayah,folder)=>`https://everyayah.com/data/${folder}/${String(surah).padStart(3,"0")}${String(ayah).padStart(3,"0")}.mp3`;
function fmtTime(v){if(!Number.isFinite(v))return"00:00";return`${String(Math.floor(v/60)).padStart(2,"0")}:${String(Math.floor(v%60)).padStart(2,"0")}`;}
function showAyah(){const a=activeAyahs[activeAyahIndex];if(!a)return;ayahDisplay.textContent=a.text;$("ayah-counter").textContent=`الآية ${a.numberInSurah} من ${activeAyahs.length}`;$("surah-meta").textContent=`سورة ${surahs[Number(surahSelect.value)-1]?.name||""}`;ayahList.querySelectorAll("[data-ayah]").forEach((el,i)=>el.classList.toggle("current-ayah",i===activeAyahIndex));}
function setAudioSource(autoplay=false){const a=activeAyahs[activeAyahIndex];if(!a)return;audio.src=ayahUrl(Number(surahSelect.value),a.numberInSurah,reciterSelect.value);audio.load();showAyah();if(autoplay)audio.play().then(()=>$("audio-play").textContent="Ⅱ إيقاف مؤقت").catch(()=>toast("تعذر تشغيل هذا التسجيل. جرّب قارئًا آخر أو تحقق من الإنترنت."));}
async function loadSurah(id,keepIndex=false){if(loadingSurah)return;loadingSurah=true;ayahDisplay.textContent="جارٍ تحميل آيات السورة…";ayahList.textContent="جارٍ تحميل السورة…";try{const response=await fetch(`https://api.alquran.cloud/v1/surah/${id}/quran-uthmani`);if(!response.ok)throw Error("network");const json=await response.json();if(json.code!==200)throw Error("api");activeAyahs=json.data.ayahs;activeAyahIndex=keepIndex?Math.min(activeAyahIndex,activeAyahs.length-1):0;ayahList.innerHTML=activeAyahs.map((a,i)=>`<button type="button" class="quran-ayah" data-ayah="${i}"><span>${a.numberInSurah}</span>${a.text}</button>`).join(" ");showAyah();audio.pause();audio.currentTime=0;setAudioSource(false);}catch(e){ayahDisplay.textContent="تعذر تحميل السورة. تحقق من اتصال الإنترنت وحاول مرة أخرى.";ayahList.textContent="";}finally{loadingSurah=false;}}
async function initQuran(){try{const r=await fetch("https://api.alquran.cloud/v1/surah");const j=await r.json();if(j.code!==200)throw Error();surahs=j.data;surahSelect.innerHTML=surahs.map(s=>`<option value="${s.number}">${s.number}. ${s.name} — ${s.englishName}</option>`).join("");const wanted=location.pathname==="/quran"?new URLSearchParams(location.search).get("surah"):null;const initial=Math.min(114,Math.max(1,Number(wanted)||1));surahSelect.value=String(initial);await loadSurah(initial);}catch(e){surahSelect.innerHTML='<option>تعذر تحميل قائمة السور</option>';ayahDisplay.textContent="تحقق من اتصال الإنترنت لإظهار القرآن الكريم.";}}
surahSelect.addEventListener("change",()=>loadSurah(Number(surahSelect.value)));
reciterSelect.addEventListener("change",()=>{const wasPlaying=!audio.paused;setAudioSource(wasPlaying);});
$("audio-play").onclick=()=>{if(!activeAyahs.length)return;if(audio.paused){if(!audio.src)setAudioSource(true);else audio.play().then(()=>$("audio-play").textContent="Ⅱ إيقاف مؤقت").catch(()=>toast("تعذر تشغيل التلاوة. جرّب قارئًا آخر."));}else{audio.pause();$("audio-play").textContent="▶ استكمال التلاوة";}};
$("ayah-next").onclick=()=>{if(activeAyahIndex<activeAyahs.length-1){activeAyahIndex++;setAudioSource(true);}else if(Number(surahSelect.value)<114){surahSelect.value=String(Number(surahSelect.value)+1);loadSurah(Number(surahSelect.value)).then(()=>setAudioSource(true));}else toast("انتهت سورة الناس، جزاك الله خيرًا.");};
$("ayah-prev").onclick=()=>{if(activeAyahIndex>0){activeAyahIndex--;setAudioSource(true);}else toast("هذه أول آية في السورة.");};
audio.addEventListener("ended",()=>{if(activeAyahIndex<activeAyahs.length-1){activeAyahIndex++;setAudioSource(true);}else if(Number(surahSelect.value)<114){surahSelect.value=String(Number(surahSelect.value)+1);loadSurah(Number(surahSelect.value)).then(()=>setAudioSource(true));}else{$("audio-play").textContent="▶ تشغيل التلاوة";toast("ختمت القرآن الكريم، تقبّل الله منك.");}});
audio.addEventListener("timeupdate",()=>{$("audio-current").textContent=fmtTime(audio.currentTime);$("audio-duration").textContent=fmtTime(audio.duration);$("audio-seek").value=audio.duration?audio.currentTime/audio.duration*100:0;});
$("audio-seek").addEventListener("input",e=>{if(audio.duration)audio.currentTime=Number(e.target.value)/100*audio.duration;});$("audio-speed").onchange=e=>audio.playbackRate=Number(e.target.value);
audio.addEventListener("pause",()=>$("audio-play").textContent="▶ استكمال التلاوة");audio.addEventListener("play",()=>$("audio-play").textContent="Ⅱ إيقاف مؤقت");
ayahList.addEventListener("click",e=>{const b=e.target.closest("[data-ayah]");if(!b)return;activeAyahIndex=Number(b.dataset.ayah);setAudioSource(true);});
initQuran();
$("share").onclick=async()=>{const count=prayers.filter(p=>state.days[today]?.[p]).length;const message=`إنجازي اليوم في الهُدى 🌙\\nأتممت ${count} من 5 صلوات\\nنقاطي: ${state.points||0}\\nاللهم أعنّا على ذكرك وشكرك وحسن عبادتك.`;if(navigator.share){try{await navigator.share({title:"إنجازي في الهُدى",text:message});}catch{}}else{await navigator.clipboard.writeText(message);toast("تم نسخ إنجازك للمشاركة");}};

$("login-open").onclick=()=>{$("auth-message").textContent="";$("auth-dialog").showModal();};
$("logout").onclick=()=>signOut(auth).then(()=>toast("تم تسجيل الخروج"));
$("toggle-auth").onclick=()=>{authMode=authMode==="login"?"signup":"login";$("auth-title").textContent=authMode==="login"?"تسجيل الدخول":"إنشاء حساب جديد";$("email-login").textContent=authMode==="login"?"دخول بالبريد":"إنشاء الحساب";$("display-name-wrap").classList.toggle("hidden",authMode==="login");$("avatar-picker-wrap").classList.toggle("hidden",authMode==="login");$("toggle-auth").textContent=authMode==="login"?"ليس لديك حساب؟ أنشئ حسابًا":"لديك حساب؟ سجّل الدخول";};
$("avatar-picker").addEventListener("click",e=>{const b=e.target.closest("[data-avatar]");if(!b)return;selectedAvatar=b.dataset.avatar;document.querySelectorAll(".avatar-choice").forEach(x=>x.classList.toggle("selected",x===b));});
$("email-login").onclick=async()=>{const email=$("email").value.trim(),password=$("password").value;try{if(authMode==="signup"){const name=$("display-name").value.trim();if(!name){$("auth-message").textContent="اكتب الاسم الذي سيظهر في المتصدرين أولاً.";return;}const cred=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(cred.user,{displayName:name});await createProfile(cred.user,name,selectedAvatar);}else await signInWithEmailAndPassword(auth,email,password);$("auth-dialog").close();}catch(e){$("auth-message").textContent=authError(e.code);}};
$("google-login").onclick=async()=>{try{const cred=await signInWithPopup(auth,new GoogleAuthProvider());const chosenName=authMode==="signup"?($("display-name").value.trim()||cred.user.displayName||"عضو الهُدى"):(cred.user.displayName||"عضو الهُدى");const chosenAvatar=authMode==="signup"?selectedAvatar:(cred.user.photoURL||"🌙");if(authMode==="signup"&&chosenName!==cred.user.displayName)await updateProfile(cred.user,{displayName:chosenName});await createProfile(cred.user,chosenName,chosenAvatar);$("auth-dialog").close();}catch(e){$("auth-message").textContent=authError(e.code);}};
function authError(code){return ({ "auth/invalid-email":"البريد الإلكتروني غير صحيح","auth/weak-password":"كلمة المرور يجب أن تكون 6 أحرف على الأقل","auth/email-already-in-use":"هذا البريد مسجل بالفعل","auth/invalid-credential":"البريد أو كلمة المرور غير صحيحة","auth/popup-blocked":"اسمح بالنوافذ المنبثقة لتسجيل Google","auth/network-request-failed":"تحقق من اتصال الإنترنت وحاول مرة أخرى" })[code]||"حدث خطأ. تأكد من إعدادات Firebase وحاول مرة أخرى.";}
async function createProfile(u,name,avatar){
  const ref=doc(db,"users",u.uid),snap=await getDoc(ref);
  const chosenAvatar=avatar||u.photoURL||"🌙";
  if(!snap.exists())await setDoc(ref,{displayName:name||"عضو الهُدى",avatar:chosenAvatar,points:0,streak:0,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  else {const data=snap.data(),changes={};if(name&&data.displayName!==name)changes.displayName=name;if(!data.avatar)changes.avatar=chosenAvatar;if(Object.keys(changes).length){changes.updatedAt=serverTimestamp();await updateDoc(ref,changes);}}
}
async function loadAccountData(u){
  const legacy=JSON.parse(localStorage.getItem("alhuda-state")||"{}");
  const legacyOwner=localStorage.getItem("alhuda-owner");
  const mayMigrateLocal=!legacyOwner||legacyOwner===u.uid;
  const profileRef=doc(db,"users",u.uid),privateRef=doc(db,"userData",u.uid);
  const [profileSnap,privateSnap,daysSnap]=await Promise.all([
    getDoc(profileRef),getDoc(privateRef),getDocs(query(collection(db,"prayerDays"),where("uid","==",u.uid)))
  ]);
  const profile=profileSnap.exists()?profileSnap.data():{};
  const cloud=privateSnap.exists()?privateSnap.data():{};
  state.points=Number(profile.points)||0;state.streak=Number(profile.streak)||0;
  state.lastCompletedDate=cloud.lastCompletedDate||(mayMigrateLocal?legacy.lastCompletedDate:null);
  state.tasbeeh=privateSnap.exists()?(Number(cloud.tasbeeh)||0):(mayMigrateLocal?(Number(legacy.tasbeeh)||0):0);
  azkarCounts=privateSnap.exists()?(cloud.azkarCounts||{}):(mayMigrateLocal?(legacy.azkarCounts||{}):{});
  if(cloud.location&&Object.keys(cloud.location).length)state.location=cloud.location;
  else if(!mayMigrateLocal)state.location={country:"مصر",region:"القاهرة",city:"القاهرة"};
  $("country-input").value=state.location.country||"مصر";$("region-input").value=state.location.region||"القاهرة";$("city-input").value=state.location.city||"القاهرة";
  state.days={};daysSnap.forEach(d=>{const v=d.data();state.days[v.date]=v.prayers||{};});
  state.days[today] ||= {};
  const yday=new Date();yday.setDate(yday.getDate()-1);
  const ydayKey=`${yday.getFullYear()}-${String(yday.getMonth()+1).padStart(2,"0")}-${String(yday.getDate()).padStart(2,"0")}`;
  if(state.lastCompletedDate&&state.lastCompletedDate!==today&&state.lastCompletedDate!==ydayKey&&state.streak){state.streak=0;await updateDoc(profileRef,{streak:0,updatedAt:serverTimestamp()});}
  saveLocal();renderPrayers();renderTasbeeh();renderAzkar();
  // Preserve any locally recorded prayers for today without granting retroactive points.
  if(mayMigrateLocal&&legacy.days?.[today]){
    state.days[today]={...legacy.days[today],...state.days[today]};
    await setDoc(doc(db,"prayerDays",`${u.uid}_${today}`),{uid:u.uid,date:today,prayers:state.days[today],updatedAt:serverTimestamp()},{merge:true});
  }
  await setDoc(privateRef,{tasbeeh:state.tasbeeh,azkarCounts,location:state.location,lastCompletedDate:state.lastCompletedDate||null,updatedAt:serverTimestamp()},{merge:true});
  localStorage.setItem("alhuda-owner",u.uid);
  renderPrayers();renderTasbeeh();renderAzkar();loadPrayerTimes();
}
let leaderboardUnsubscribe=null,profileUnsubscribe=null,privateUnsubscribe=null,prayersUnsubscribe=null;
function startLeaderboard(){
  if(leaderboardUnsubscribe)leaderboardUnsubscribe();
  const target=document.querySelector(".leaderboard-empty");if(!target)return;
  const q=query(collection(db,"users"),orderBy("points","desc"),limit(20));
  leaderboardUnsubscribe=onSnapshot(q,snapshot=>{
    if(snapshot.empty){target.textContent="لا يوجد مستخدمون في قائمة المتصدرين حتى الآن.";return;}
    target.innerHTML=snapshot.docs.map((d,i)=>{const v=d.data(),current=user&&d.id===user.uid,avatar=String(v.avatar||"🌙"),avatarHtml=/^https:\/\//i.test(avatar)?`<img class="leaderboard-avatar" src="${escapeHtml(avatar)}" alt="" referrerpolicy="no-referrer">`:`<span class="leaderboard-avatar emoji-avatar" aria-hidden="true">${escapeHtml(avatar)}</span>`;return `<div class="leaderboard-row ${current?"current-user":""}"><strong>${i+1}</strong>${avatarHtml}<span>${escapeHtml(v.displayName||"عضو الهُدى")}${current?" (أنت)":""}</span><b>${Number(v.points)||0} نقطة</b></div>`;}).join("");
  },err=>{console.error("Leaderboard:",err);target.textContent="تعذر تحميل المتصدرين. تحقق من قواعد Firestore.";});
}
function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
onAuthStateChanged(auth,async u=>{
  user=u;$("user-label").textContent=u?(u.displayName||u.email):"زائر";
  $("login-open").classList.toggle("hidden",!!u);$("logout").classList.toggle("hidden",!u);
  if(profileUnsubscribe){profileUnsubscribe();profileUnsubscribe=null;}
  if(privateUnsubscribe){privateUnsubscribe();privateUnsubscribe=null;}
  if(prayersUnsubscribe){prayersUnsubscribe();prayersUnsubscribe=null;}
  if(u){try{
    await createProfile(u,u.displayName||"عضو الهُدى",u.photoURL||undefined);await loadAccountData(u);
    profileUnsubscribe=onSnapshot(doc(db,"users",u.uid),snap=>{if(snap.exists()){state.points=Number(snap.data().points)||0;state.streak=Number(snap.data().streak)||0;saveLocal();renderPrayers();}},err=>console.warn("Profile listener:",err));
    privateUnsubscribe=onSnapshot(doc(db,"userData",u.uid),snap=>{if(snap.exists()){const v=snap.data(),oldLocation=JSON.stringify(state.location);state.tasbeeh=Number(v.tasbeeh)||0;azkarCounts=v.azkarCounts||{};state.location=v.location||state.location;state.lastCompletedDate=v.lastCompletedDate||null;if(JSON.stringify(state.location)!==oldLocation){$("country-input").value=state.location.country||"مصر";$("region-input").value=state.location.region||"القاهرة";$("city-input").value=state.location.city||"القاهرة";loadPrayerTimes();}saveLocal();renderTasbeeh();renderAzkar();}},err=>console.warn("Private data listener:",err));
    prayersUnsubscribe=onSnapshot(query(collection(db,"prayerDays"),where("uid","==",u.uid)),snapshot=>{state.days={};snapshot.forEach(d=>{const v=d.data();state.days[v.date]=v.prayers||{};});state.days[today]||={};saveLocal();renderPrayers();},err=>console.warn("Prayer sync listener:",err));
    toast("أهلًا بك في الهُدى");
  }catch(e){console.error("Account sync:",e);toast("تعذر استرجاع بيانات الحساب. راجع قواعد Firestore.");}}
  startLeaderboard();
});
async function loadPrayerTimes(){
  const {country,city}=state.location||{};
  if(!country||!city){$("prayer-location-status").textContent="أدخل الدولة والمدينة أولًا.";return;}
  $("prayer-location-status").textContent="جارٍ جلب مواقيت الصلاة…";
  try{const url=`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=5`;
    const res=await fetch(url);if(!res.ok)throw Error();const data=await res.json();if(data.code!==200)throw Error();
    prayerTimings=data.data.timings;$("prayer-location-status").textContent=`مواقيت اليوم حسب ${city}، ${country} — طريقة الحساب: الهيئة المصرية العامة للمساحة`;
    $("prayer-times").innerHTML=prayers.map((p,i)=>{const k=["Fajr","Dhuhr","Asr","Maghrib","Isha"][i];return `<div class="prayer-time"><strong>${p}</strong><small>${prayerTimings[k]}</small></div>`}).join("");renderPrayers();
  }catch(e){prayerTimings=null;$("prayer-location-status").textContent="تعذر جلب المواقيت. تحقق من كتابة اسم المدينة والدولة واتصال الإنترنت.";renderPrayers();}
}
function saveLocation(){state.location={country:$("country-input").value.trim(),region:$("region-input").value.trim(),city:$("city-input").value.trim()};savePrivateData();loadPrayerTimes();}
$("save-location").onclick=saveLocation;
$("country-input").value=state.location.country||"مصر";$("region-input").value=state.location.region||"القاهرة";$("city-input").value=state.location.city||"القاهرة";
// A missed calendar day breaks the streak, even if the omission was accidental.
const yesterdayDate=new Date();yesterdayDate.setDate(yesterdayDate.getDate()-1);const yesterdayKey=`${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth()+1).padStart(2,"0")}-${String(yesterdayDate.getDate()).padStart(2,"0")}`;
if(state.lastCompletedDate && state.lastCompletedDate!==today && state.lastCompletedDate!==yesterdayKey){state.streak=0;saveLocal();}
renderPrayers();renderTasbeeh();renderAzkar();loadPrayerTimes();
setInterval(()=>{renderPrayers();},60000);
