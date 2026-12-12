/* Peach's Chinese Word Portal */
(function(){
const $ = (s,r=document)=>r.querySelector(s);
const $$ = (s,r=document)=>[...r.querySelectorAll(s)];
const el = (tag, attrs={}, ...kids)=>{
  const e=document.createElement(tag);
  for(const k in attrs){
    const v=attrs[k];
    if(k==="class") e.className=v;
    else if(k==="html") e.innerHTML=v;
    else if(k.startsWith("on") && typeof v==="function") e.addEventListener(k.slice(2),v);
    else if(v===false || v==null) {}
    else e.setAttribute(k, v===true?"":v);
  }
  for(const c of kids.flat()){
    if(c==null||c===false) continue;
    e.appendChild(typeof c==="object"?c:document.createTextNode(c));
  }
  return e;
};
const shuffle=a=>{a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const sample=(a,n)=>shuffle(a).slice(0,Math.min(n,a.length));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

const CONTENT = window.CONTENT;
const ALL_TYPES = [
  {id:"pinyin", label:"Pinyin", emoji:"🔤"},
  {id:"chars", label:"Characters", emoji:"汉字"},
  {id:"tone", label:"Tones", emoji:"🎵"},
  {id:"listen", label:"Listen", emoji:"👂"},
  {id:"meaning", label:"Meaning", emoji:"💡"},
  {id:"strokes", label:"Strokes", emoji:"✍️"},
  {id:"blank", label:"Fill in", emoji:"📝"},
  {id:"quiz", label:"Quiz", emoji:"❓"},
  {id:"radical", label:"Radicals", emoji:"部首"},
];
const TYPES = ALL_TYPES;
const MIX_TYPES = ALL_TYPES.filter(t=>["pinyin","chars","tone","listen","meaning"].includes(t.id));
const OLD_TYPES = ALL_TYPES.filter(t=>["pinyin","tone","listen","meaning","strokes"].includes(t.id));
function isPrep(L){ return !!(L && L.homeworkPrep); }

/* ---------- storage ---------- */
function sk(kid){return `lingo-portal:v1:${kid}`;}
function rd(k,d){try{return JSON.parse(localStorage.getItem(k))||d;}catch(e){return d;}}
function wr(k,v){localStorage.setItem(k, JSON.stringify(v));}
const PREFS_KEY="lingo-portal:v1:prefs";
function loadPrefs(){ return rd(PREFS_KEY, {showEnglish:true}); }
function savePrefs(p){ wr(PREFS_KEY, p); }
function showEnglish(){ return loadPrefs().showEnglish!==false; }
function setShowEnglish(on){ const p=loadPrefs(); p.showEnglish=!!on; savePrefs(p); }
function looksMostlyEnglish(s){
  const t=String(s||"");
  if(/[\u3400-\u9fff]/.test(t)) return false;
  return /[A-Za-z]{3,}/.test(t);
}
function choicesAreEnglish(q){
  const opts=[...(q.options||[]), q.answer].filter(Boolean);
  return opts.length>0 && opts.every(looksMostlyEnglish);
}
function englishToggle(){
  const on=showEnglish();
  return el("button",{class:"btn toggle"+(on?" on":""),type:"button","aria-pressed":on?"true":"false",onclick:()=>{setShowEnglish(!on); render();}},"English");
}
function loadProg(kid){
  return rd(sk(kid), {stars:{}, missed:{}, done:{}, settings:{sound:true}, lastPlayed:null});
}
function saveProg(kid, p){p.lastPlayed=new Date().toISOString(); wr(sk(kid), p);}
function totalStars(p){return Object.values(p.stars).reduce((a,b)=>a+b,0);}
function lessonStars(p, lessonId){
  return Object.keys(p.stars||{}).filter(k=>k.startsWith(lessonId+":") && p.stars[k]).length;
}
function starMax(L){
  return typesFor(L).length || 5;
}
function starsLabel(p, L){
  return `${lessonStars(p,L.id)} / ${starMax(L)}★`;
}

/* ---------- audio ---------- */
const player=new Audio();
player.preload="auto";
player.setAttribute("playsinline","");
player.setAttribute("webkit-playsinline","");
let playTok=0, unlocked=false, cancelPrev=null;
function silentSrc(){return window.SILENT_MP3 || "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAABhuT+WacAAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGQAD/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==";}
/* Unlock the one shared <audio> element during a tap (needed on iPad/iPhone/Safari).
   The clip is silent, so we never mute or pause: muting/pausing here used to race with
   a real sound started right after the tap and could cut it off. */
function unlockAudio(){
  if(unlocked) return;
  unlocked=true;
  if(playTok>0) return; // a real sound already started from this same tap
  try{
    player.muted=false;
    player.src=silentSrc();
    const pr=player.play();
    if(pr&&pr.catch) pr.catch(()=>{ if(playTok===0) unlocked=false; });
  }catch(e){}
}
function audioUrl(hanzi){
  const map=window.AUDIO_MAP||{};
  let id=map[hanzi];
  if(!id && typeof hanzi==="string" && /^[0-9a-f]{16}$/.test(hanzi)) id=hanzi;
  if(!id) return null;
  if(window.AUDIO && window.AUDIO[id]){
    const b=atob(window.AUDIO[id]);
    const u=new Uint8Array(b.length);
    for(let i=0;i<b.length;i++) u[i]=b.charCodeAt(i);
    return URL.createObjectURL(new Blob([u],{type:"audio/mpeg"}));
  }
  return `audio/${id}.mp3`;
}
function say(hanzi){
  const tok=++playTok;
  if(cancelPrev){ const c=cancelPrev; cancelPrev=null; c(); }
  const url=audioUrl(hanzi);
  if(!url){console.warn("no audio", hanzi); return Promise.resolve("missing");}
  return new Promise(res=>{
    let done=false, timer=0;
    const finish=how=>{ if(done) return; done=true; clearTimeout(timer); res(how); };
    cancelPrev=()=>finish("superseded");
    // a newer say() replaced this one: settle quietly
    const stale=()=>tok!==playTok;
    try{
      player.onended=()=>{ if(!stale()) finish("ok"); };
      player.onerror=()=>{ if(stale()) return; const c=player.error&&player.error.code; console.warn("audio error", hanzi, c); finish("err"); };
      player.muted=false;
      // Do NOT touch currentTime here: on Safari/WebKit it throws InvalidStateError while
      // readyState is 0 right after src changes. Setting src already restarts from 0.
      player.src=url;
      try{ player.load(); }catch(e){}
      const pr=player.play();
      if(pr&&pr.then){
        pr.then(()=>{ if(stale()) finish("superseded"); }, e=>{
          if(stale()){ finish("superseded"); return; }
          console.warn("audio play rejected", hanzi, e&&e.name);
          if(e&&e.name==="NotAllowedError"){ unlocked=false; showUnlockIfNeeded(); finish("blocked"); }
          else finish("err");
        });
      }
      timer=setTimeout(()=>finish("timeout"), 20000);
    }catch(e){ console.warn("audio exception", hanzi, e&&e.name); finish("exc"); }
  });
}
let ac;
function sfx(type){
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    const now=ac.currentTime;
    const notes=type==="good"?[660,880]:type==="bad"?[300,240]:[523,659,784];
    notes.forEach((f,i)=>{
      const o=ac.createOscillator(), g=ac.createGain();
      o.type="sine"; o.frequency.value=f;
      g.gain.setValueAtTime(0.0001, now+i*0.09);
      g.gain.exponentialRampToValueAtTime(0.14, now+i*0.09+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now+i*0.09+0.2);
      o.connect(g).connect(ac.destination);
      o.start(now+i*0.09); o.stop(now+i*0.09+0.22);
    });
  }catch(e){}
}

/* ---------- art ---------- */
function peachSVG(){
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="100" cy="178" rx="50" ry="9" fill="#e8c8a8" opacity=".45"/>
    <!-- curly floppy ears -->
    <path d="M52 86c-18-28-6-62 18-58 10 2 16 16 14 30-10 6-18 16-32 28z" fill="#e8894a"/>
    <path d="M148 86c18-28 6-62-18-58-10 2-16 16-14 30 10 6 18 16 32 28z" fill="#e8894a"/>
    <path d="M48 92c-8 16 2 34 16 28 6-10 8-20 2-30z" fill="#f0a36a"/>
    <path d="M152 92c8 16-2 34-16 28-6-10-8-20-2-30z" fill="#f0a36a"/>
    <!-- curly head tufts -->
    <path d="M70 58c6-20 20-30 32-16 6-18 26-22 36 0 12-10 30 2 20 20" fill="#e8894a"/>
    <circle cx="78" cy="52" r="10" fill="#f4a574"/>
    <circle cx="122" cy="48" r="11" fill="#f4a574"/>
    <circle cx="100" cy="44" r="10" fill="#ee9b5c"/>
    <!-- body and head -->
    <ellipse cx="100" cy="128" rx="54" ry="42" fill="#f0a36a"/>
    <ellipse cx="100" cy="96" rx="50" ry="46" fill="#f4a574"/>
    <!-- muzzle -->
    <ellipse cx="100" cy="118" rx="22" ry="16" fill="#f7c39a"/>
    <ellipse cx="100" cy="114" rx="7" ry="5" fill="#d97a8e"/>
    <circle cx="80" cy="98" r="7" fill="#3a2a22"/>
    <circle cx="120" cy="98" r="7" fill="#3a2a22"/>
    <circle cx="82" cy="96" r="2.2" fill="#fff"/>
    <circle cx="122" cy="96" r="2.2" fill="#fff"/>
    <path d="M88 126c8 9 16 9 24 0" fill="none" stroke="#c45c26" stroke-width="3" stroke-linecap="round"/>
    <!-- pink collar + tag -->
    <path d="M58 136c18 12 66 12 84 0" fill="none" stroke="#ee6d85" stroke-width="11" stroke-linecap="round"/>
    <circle cx="100" cy="144" r="6" fill="#ffd76a"/>
    <circle cx="100" cy="144" r="2.5" fill="#ee6d85"/>
    <circle cx="46" cy="128" r="11" fill="#f4a574"/>
    <circle cx="154" cy="128" r="11" fill="#f4a574"/>
  </svg>`;
}
function jamesSVG(){
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="100" cy="176" rx="44" ry="9" fill="#e8c8a8" opacity=".5"/>
    <circle cx="100" cy="86" r="44" fill="#8d5a3a"/>
    <circle cx="62" cy="64" r="20" fill="#3a2a22"/>
    <circle cx="138" cy="64" r="20" fill="#3a2a22"/>
    <circle cx="100" cy="52" r="28" fill="#3a2a22"/>
    <circle cx="74" cy="78" r="18" fill="#2b1c16"/>
    <circle cx="126" cy="78" r="18" fill="#2b1c16"/>
    <circle cx="52" cy="88" r="14" fill="#3a2a22"/>
    <circle cx="148" cy="88" r="14" fill="#3a2a22"/>
    <circle cx="100" cy="108" r="42" fill="#c9845a"/>
    <circle cx="84" cy="108" r="6.5" fill="#2b1c16"/>
    <circle cx="116" cy="108" r="6.5" fill="#2b1c16"/>
    <circle cx="86" cy="106" r="2" fill="#fff"/>
    <circle cx="118" cy="106" r="2" fill="#fff"/>
    <path d="M90 126c6 8 14 8 20 0" fill="none" stroke="#7a3e28" stroke-width="3" stroke-linecap="round"/>
    <path d="M70 150c16-8 44-8 60 0v30H70z" fill="#3d8bfd"/>
    <circle cx="100" cy="150" r="8" fill="#c9845a"/>
  </svg>`;
}
function zolaSVG(){
  return `<svg viewBox="0 0 200 200" aria-hidden="true">
    <ellipse cx="100" cy="176" rx="44" ry="9" fill="#e8c8a8" opacity=".5"/>
    <circle cx="58" cy="70" r="22" fill="#4a2c1a"/>
    <circle cx="142" cy="70" r="22" fill="#4a2c1a"/>
    <circle cx="100" cy="58" r="30" fill="#5a3824"/>
    <circle cx="70" cy="86" r="18" fill="#4a2c1a"/>
    <circle cx="130" cy="86" r="18" fill="#4a2c1a"/>
    <circle cx="48" cy="96" r="14" fill="#5a3824"/>
    <circle cx="152" cy="96" r="14" fill="#5a3824"/>
    <circle cx="80" cy="58" r="12" fill="#6a4330"/>
    <circle cx="120" cy="52" r="12" fill="#6a4330"/>
    <circle cx="100" cy="108" r="42" fill="#d29a6c"/>
    <circle cx="84" cy="108" r="6.5" fill="#2b1c16"/>
    <circle cx="116" cy="108" r="6.5" fill="#2b1c16"/>
    <circle cx="86" cy="106" r="2" fill="#fff"/>
    <circle cx="118" cy="106" r="2" fill="#fff"/>
    <path d="M90 126c6 8 14 8 20 0" fill="none" stroke="#8a4b32" stroke-width="3" stroke-linecap="round"/>
    <circle cx="148" cy="86" r="7" fill="#ee6d85"/>
    <path d="M70 150c16-8 44-8 60 0v30H70z" fill="#c46ad4"/>
    <circle cx="100" cy="150" r="8" fill="#d29a6c"/>
  </svg>`;
}

/* ---------- data helpers ---------- */
function kidData(kid){return CONTENT.kids[kid];}
function allLessons(kid){return kidData(kid).lessons;}
function findLesson(kid, id){return allLessons(kid).find(L=>L.id===id);}
function wordsOf(L, kind){return (L.words||[]).filter(w=>kind==="all"?true:w.kind===kind);}
function learnItems(L){
  if(!L) return [];
  if(L.learnItems && L.learnItems.length) return L.learnItems;
  return L.words||[];
}
function poolFor(kid){
  return allLessons(kid).flatMap(L=>learnItems(L).map(w=>({...w, lessonId:L.id, lessonTitle:L.title})));
}
function typesFor(L, mode){
  if(mode==="review"||mode==="refresh"||!L||L.id==="review"||L.id==="refresh") return OLD_TYPES;
  if(!isPrep(L)) return OLD_TYPES;
  const items=learnItems(L);
  const HD=window.HANZI_DATA||{};
  const out=[];
  for(const t of ALL_TYPES){
    if(t.id==="blank"){ if((L.blanks||[]).length) out.push(t); continue; }
    if(t.id==="quiz"){ if((L.quiz||[]).length) out.push(t); continue; }
    if(t.id==="radical"){ if((L.radicals||[]).length) out.push(t); continue; }
    if(t.id==="strokes"){
      const has=items.some(it=>{
        if((it.role==="char"||hanziLen(it.hanzi)===1) && HD[it.hanzi]) return true;
        return (it.chars||[]).some(ch=>HD[ch]);
      });
      if(has) out.push(t);
      continue;
    }
    if(items.length) out.push(t);
  }
  return out;
}
function practiceTypes(){
  return state.types || typesFor(state.lesson, state.mode);
}
function hanziLen(s){
  return [...(s||"")].filter(ch=>ch>="\u3400"&&ch<="\u9fff").length;
}
function sylCount(py){return (py||"").trim().split(/\s+/).filter(Boolean).length;}
function uniqKeep(a){
  const s=new Set(); const o=[];
  for(const x of a){ if(x!=null && x!=="" && !s.has(x)){ s.add(x); o.push(x);} }
  return o;
}

/* ---------- router ---------- */
const state={kid:null, lesson:null, kind:"key", type:"pinyin", queue:[], i:0, score:0, wrong:0, mode:"lesson"};
const app=$("#app");

function showUnlockIfNeeded(){
  if(unlocked || document.getElementById("unlock")) return;
  const u=el("div",{class:"unlock",id:"unlock"},
    el("div",{class:"panel"},
      el("div",{class:"peach-sm",html:peachSVG()}),
      el("h2",{},"Tap to start"),
      el("p",{},"Peach is ready to play. A first tap lets the words speak on your iPad."),
      el("button",{type:"button",onclick:()=>{unlockAudio(); u.remove();}},"Let's go!")
    )
  );
  document.body.appendChild(u);
}

function render(){
  app.innerHTML="";
  if(!state.kid) return renderHome();
  if(state.screen==="play") return renderPlay();
  if(state.screen==="learn") return renderLearn();
  if(state.screen==="read") return renderRead();
  if(state.screen==="done") return renderDone();
  if(state.screen==="lesson") return renderLesson();
  return renderKid();
}

function renderHome(){
  app.append(
    el("div",{class:"hero"},
      el("div",{class:"art",html:peachSVG()}),
      el("div",{},
        el("h1",{},"桃子的汉字乐园"),
        el("p",{},"Peach's Chinese Word Portal"),
        el("p",{},"Pick a child, choose a lesson, and practise everything on that homework sheet: pinyin, characters, fill-in-the-blank, quiz, tones, listening, meaning and stroke order. Peach will cheer you on!")
      )
    ),
    el("div",{class:"kid-pick"},
      kidCard("james"),
      kidCard("zola")
    ),
    el("p",{class:"footer-note"},"Lessons come from LingoAce homework sheets already in the folder. Missing lesson numbers are listed on each child's page — nothing is made up.")
  );
}
function kidCard(kid){
  const d=kidData(kid);
  const p=loadProg(kid);
  const n=d.lessons.length;
  return el("button",{class:`kid-card ${kid}`, type:"button", onclick:()=>{state.kid=kid; state.screen="kid"; render();}},
    el("div",{class:"avatar",html:kid==="james"?jamesSVG():zolaSVG()}),
    el("h2",{},d.name),
    el("p",{},`${n} lessons · ${totalStars(p)}★`),
    el("span",{class:"go"},"Play")
  );
}

function renderKid(){
  const kid=state.kid, d=kidData(kid), p=loadProg(kid);
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.kid=null; render();}},"← Home"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"},`${totalStars(p)}★`)
  );
  const hero=el("div",{class:"hero"},
    el("div",{class:"art",html:kid==="james"?jamesSVG():zolaSVG()}),
    el("div",{},
      el("h1",{},`Hi ${d.name}!`),
      el("p",{},"Peach packed a lesson grid from your homework. Finish a lesson and you'll be ready for that sheet.")
    ),
    el("div",{class:"art",html:peachSVG(), style:"width:90px;height:90px"})
  );
  const actions=el("div",{class:"actions"},
    el("button",{class:"btn leaf",type:"button",onclick:()=>startReview()},"⭐ Review missed words"),
    el("button",{class:"btn sky",type:"button",onclick:()=>startRefresh()},"🔄 Refresh mix"),
  );
  const miss=el("div",{class:"missing"},
    el("strong",{},"Lessons not in the folder yet"),
    el("ul",{}, ...d.missing.map(m=>el("li",{},m)))
  );
  const grid=el("div",{class:"grid"},
    ...d.lessons.map(L=>{
      const s=lessonStars(p,L.id);
      const max=starMax(L);
      const st = isPrep(L)
        ? `${"★".repeat(s)}${"☆".repeat(Math.max(0,max-s))}  ·  ${learnItems(L).length} to learn`
        : `${"★".repeat(s)}${"☆".repeat(Math.max(0,max-s))}  ·  ${wordsOf(L,"key").length} key · ${wordsOf(L,"passage").length} story`;
      return el("button",{class:`lesson ${kid}`, type:"button", onclick:()=>{state.lesson=L; state.screen="lesson"; render();}},
        el("div",{class:"num"},`Lesson ${L.number} · ${L.unitName}`),
        el("h3",{},L.title),
        el("div",{class:"en"},L.titleEnglish),
        el("div",{class:"st"},st)
      );
    })
  );
  app.append(bar, hero, actions, miss, grid);
}

function renderLesson(){
  const L=state.lesson, kid=state.kid, p=loadProg(kid);
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.screen="kid"; render();}},"← Lessons"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"},starsLabel(p,L))
  );
  const rubyWords=L.words;
  const passage=el("div",{class:"passage"}, rubyNode(L.passage, rubyWords));
  const parts=[
    bar,
    el("div",{class:"hero"},
      el("div",{class:"art",html:peachSVG(),style:"width:100px;height:100px"}),
      el("div",{},
        el("div",{class:"num",style:"color:var(--pink);font-weight:800"},`Lesson ${L.number}`),
        el("h1",{},L.title),
        el("p",{},L.titleEnglish),
        el("p",{}, isPrep(L)
          ? `${learnItems(L).length} words and characters to learn · ${(L.blanks||[]).length} fill-in-the-blank · ${(L.quiz||[]).length} quiz`
          : `${wordsOf(L,"key").length} key words · ${wordsOf(L,"passage").length} story words`),
        el("p",{}, isPrep(L)
          ? "First you’ll meet the words, then you’ll practise every kind of homework question, then you’ll read."
          : "First you’ll meet each character, then you’ll practise, then you’ll read.")
      )
    ),
    el("h3",{},"The text in this lesson"),
    passage
  ];
  if(L.extraPassage){
    parts.push(el("div",{class:"passage"}, rubyNode(L.extraPassage, rubyWords)));
  }
  const hw=L.homework||{};
  if((hw.tasks||[]).length){
    parts.push(
      el("div",{class:"hw-prep",id:"hw-prep"},
        el("h3",{},"Homework prep"),
        el("p",{class:"prompt"},"These practice games use the same words and sentences as the homework sheet."),
        el("ul",{}, ...hw.tasks.map(task=>el("li",{},
          el("span",{class:"sheet"},task.sheet),
          " → ",
          el("span",{class:"module"},task.module)
        ))),
        (hw.uncovered||[]).length && el("p",{class:"hw-uncovered"},"On paper (not in the portal): "+hw.uncovered.join(" · "))
      )
    );
  }
  parts.push(el("div",{class:"actions"},
      el("button",{class:"btn primary",type:"button",onclick:()=>startLearn()},"Let's start"),
      el("button",{class:"btn",type:"button",onclick:()=>startLesson()},"Practice only"),
      el("button",{class:"btn sky",type:"button",onclick:()=>startRead()},"Read the story")
  ));
  app.append(...parts);
}

function rubyNode(text, words){
  const frag=document.createDocumentFragment();
  if(!text) return frag;
  const list=words.filter(w=>w.pinyin&&w.hanzi).sort((a,b)=>b.hanzi.length-a.hanzi.length);
  let i=0;
  while(i<text.length){
    const w=list.find(w=>text.startsWith(w.hanzi,i));
    if(w){
      const r=el("ruby",{},w.hanzi, el("rt",{},w.pinyin));
      frag.appendChild(r);
      i+=w.hanzi.length;
    }else{
      frag.appendChild(document.createTextNode(text[i]));
      i++;
    }
  }
  return frag;
}

function charCards(L){return (L&&L.charCards)||[];}
function allSentences(L){
  const out=[];
  for(const R of (L&&L.readings)||[]){
    for(const s of R.sentences||[]){
      out.push({...s, passageLabel:R.label, passageLabelEn:R.labelEn, note:R.note||"", form:R.form, source:R.source});
    }
  }
  return out;
}

function phaseTrail(active){
  if(state.mode && state.mode!=="lesson") return el("div");
  const L=state.lesson;
  if(!L || L.id==="review" || L.id==="refresh") return el("div");
  const hasLearn=charCards(L).length>0;
  const hasRead=allSentences(L).length>0;
  return el("div",{class:"trail phase",id:"phase-trail"},
    hasLearn && el("button",{class:"step"+(active==="learn"?" on":""),type:"button",onclick:()=>startLearn()},"👀 Learn"),
    el("button",{class:"step"+(active==="practice"?" on":""),type:"button",onclick:()=>startLesson()},"✏️ Practice"),
    hasRead && el("button",{class:"step"+(active==="read"?" on":""),type:"button",onclick:()=>startRead()},"📖 Read")
  );
}

function startLearn(){
  const L=state.lesson;
  if(!charCards(L).length){ startLesson(); return; }
  state.mode="lesson";
  state.learnI=Math.min(state.learnI||0, charCards(L).length-1);
  if(state.learnI<0) state.learnI=0;
  state.screen="learn";
  render();
}
function startRead(){
  const L=state.lesson;
  const sents=allSentences(L);
  if(!sents.length){ state.screen="lesson"; render(); return; }
  state.mode="lesson";
  state.readI=Math.min(state.readI||0, sents.length-1);
  if(state.readI<0) state.readI=0;
  state.showPy=true;
  state.showEn=showEnglish();
  state.readMyself=false;
  state.tapped=null;
  state.screen="read";
  render();
}

function renderLearn(){
  const L=state.lesson, kid=state.kid;
  const cards=charCards(L);
  const i=state.learnI||0;
  const c=cards[i];
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.screen="lesson"; render();}},"← Lesson"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"},starsLabel(loadProg(kid),L))
  );
  const head=el("div",{class:"progress"}, `${L.title}  ·  Meet the characters  ·  ${Math.min(i+1,cards.length)} / ${cards.length}`);
  const card=el("div",{class:"play-card learn-card",id:"card"});
  app.append(bar, phaseTrail("learn"), head, card);
  if(!c){
    card.append(el("p",{},"No characters to learn here yet."));
    return;
  }
  const last=i>=cards.length-1;
  const showEn=showEnglish();
  card.append(
    el("p",{class:"prompt"},"Have a calm look and a listen — no quiz yet"),
    el("div",{class:"toggle-row"}, englishToggle()),
    el("div",{class:"big-hanzi",id:"learn-hanzi"},c.hanzi),
    el("div",{class:"py-line",id:"learn-pinyin"},c.pinyin),
    el("button",{class:"speak",type:"button","aria-label":"Play the character",onclick:()=>say(c.hanzi)},"🔊")
  );
  if(showEn) card.append(el("div",{class:"meaning",id:"learn-meaning"},c.english));
  if(c.inWord){
    card.append(
      el("div",{class:"in-word"},
        el("div",{class:"iw-label"},"It appears in"),
        el("button",{class:"iw-word",type:"button",onclick:()=>say(c.inWord)},
          el("span",{class:"iw-hz"},c.inWord),
          el("span",{class:"iw-py"},c.inWordPinyin),
          showEn? el("span",{class:"iw-en"},c.inWordEnglish): null,
          el("span",{class:"iw-play"},"🔊")
        )
      )
    );
  }
  card.append(
    el("div",{class:"nav-row"},
      el("button",{class:"btn",type:"button",disabled:i===0,onclick:()=>{state.learnI=i-1; render();}},"Previous"),
      last
        ? el("button",{class:"btn primary",type:"button",onclick:()=>startLesson()},"Next: practice")
        : el("button",{class:"btn primary",type:"button",onclick:()=>{state.learnI=i+1; render();}},"Next")
    )
  );
  say(c.hanzi);
}

function sentenceNode(s, showPy, onTap, tapped){
  const wrap=el("div",{class:"sent"+(showPy?"":" no-py"),id:"sentence"});
  for(const tok of s.tokens||[]){
    if(tok.kind==="punct"){
      wrap.append(el("span",{class:"punct"},tok.hanzi));
      continue;
    }
    const word=el("span",{class:"sw"});
    const chars=(tok.chars&&tok.chars.length)?tok.chars:[{hanzi:tok.hanzi,pinyin:tok.pinyin,english:tok.english}];
    for(const ch of chars){
      const key=(tok.hanzi||"")+"|"+(ch.hanzi||"");
      const on=tapped && tapped.key===key;
      const ruby=el("ruby",{},
        el("span",{class:"hz"},ch.hanzi),
        el("rt",{}, showPy?(ch.pinyin||""):"")
      );
      word.append(el("button",{
        class:"sch-btn"+(on?" on":""),
        type:"button",
        onclick:()=>onTap(ch,tok,key)
      }, ruby));
    }
    wrap.append(word);
  }
  return wrap;
}

function renderRead(){
  const L=state.lesson, kid=state.kid;
  const sents=allSentences(L);
  const i=state.readI||0;
  const s=sents[i];
  const showPy=state.readMyself?false:state.showPy!==false;
  const showEn=state.readMyself?false:state.showEn!==false;
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.screen="lesson"; render();}},"← Lesson"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"},starsLabel(loadProg(kid),L))
  );
  const head=el("div",{class:"progress"}, `${L.title}  ·  Read  ·  ${Math.min(i+1,sents.length)} / ${sents.length}`);
  const card=el("div",{class:"play-card read-card",id:"card"});
  app.append(bar, phaseTrail("read"), head, card);
  if(!s){
    card.append(el("p",{},"No reading in this lesson yet."));
    return;
  }
  if(s.note){
    card.append(el("div",{class:"missing read-note",id:"read-note"},s.note));
  }
  card.append(
    el("div",{class:"read-label"},
      el("span",{class:"badge"+(s.source==="reading"?"":" story")},s.passageLabel),
      el("span",{},s.passageLabelEn)
    ),
    el("div",{class:"toggle-row"},
      el("button",{class:"btn toggle"+(state.showPy!==false && !state.readMyself?" on":""),type:"button",onclick:()=>{state.showPy=!(state.showPy!==false); state.readMyself=false; render();}},"Pinyin"),
      el("button",{class:"btn toggle"+(state.showEn!==false && !state.readMyself?" on":""),type:"button",onclick:()=>{const next=!(state.showEn!==false); state.showEn=next; setShowEnglish(next); state.readMyself=false; render();}},"English"),
      el("button",{class:"btn toggle"+(state.readMyself?" on":""),type:"button",onclick:()=>{
        if(state.readMyself){
          state.readMyself=false;
          state.showPy=true;
          render();
          say(s.audio);
        }else{
          state.readMyself=true;
          state.tapped=null;
          render();
        }
      }}, state.readMyself?"Check":"I will read it")
    ),
    el("div",{class:"play-row"},
      el("button",{class:"btn primary",type:"button",onclick:()=>say(s.audio)},"▶ Play"),
      el("button",{class:"btn",type:"button",onclick:()=>say(s.audioSlow)},"🐢 Slow")
    )
  );
  const onTap=(ch,tok,key)=>{
    state.tapped={key, ch, tok};
    // update highlight + hint without losing audio
    render();
    say(ch.hanzi);
  };
  card.append(sentenceNode(s, showPy, onTap, state.tapped));
  if(showEn){
    card.append(el("div",{class:"sent-en",id:"sent-en"},s.english));
  }
  if(state.readMyself){
    card.append(el("p",{class:"prompt"},"Read it out loud, then tap Check to see the pinyin."));
  }
  if(state.tapped){
    const {ch,tok}=state.tapped;
    const box=el("div",{class:"tap-hint",id:"tap-hint"},
      el("div",{class:"th-char"},ch.hanzi),
      el("div",{},
        el("div",{class:"th-py"},ch.pinyin),
        el("div",{class:"th-en"},ch.english||"")
      )
    );
    if(tok && tok.hanzi && tok.hanzi!==ch.hanzi){
      box.append(
        el("button",{class:"th-word",type:"button",onclick:()=>say(tok.hanzi)},
          `In ${tok.hanzi}  ${tok.pinyin}  —  ${tok.english}  🔊`
        )
      );
    }
    card.append(box);
  }
  const last=i>=sents.length-1;
  card.append(
    el("div",{class:"nav-row"},
      el("button",{class:"btn",type:"button",disabled:i===0,onclick:()=>{state.readI=i-1; state.tapped=null; state.readMyself=false; render();}},"Previous"),
      last
        ? el("button",{class:"btn primary",type:"button",onclick:()=>{state.screen="lesson"; render();}},"All done")
        : el("button",{class:"btn primary",type:"button",onclick:()=>{state.readI=i+1; state.tapped=null; state.readMyself=false; render();}},"Next")
    )
  );
}

function startLesson(kind){
  const L=state.lesson;
  state.mode="lesson";
  if(isPrep(L)){
    state.kind="learn";
  }else{
    state.kind=kind||"key";
  }
  state.types=typesFor(L,"lesson");
  state.typeIndex=0;
  state.type=(state.types[0]||OLD_TYPES[0]).id;
  startType();
}
function startType(){
  const L=state.lesson;
  const types=practiceTypes();
  if(!types.some(t=>t.id===state.type) && types.length){
    state.type=types[0].id;
    state.typeIndex=0;
  }
  let items;
  if(!isPrep(L) && state.mode==="lesson"){
    items=wordsOf(L, state.kind||"key");
    if(state.type==="strokes"){
      const seen=new Set();
      const chars=[];
      for(const w of items){
        for(const ch of w.chars||[]){
          if(seen.has(ch)) continue;
          if(!(window.HANZI_DATA||{})[ch]) continue;
          seen.add(ch);
          chars.push({...w, hanzi:ch, pinyin: charPinyin(w,ch), english:w.english, chars:[ch], fromWord:w.hanzi});
        }
      }
      items=chars;
    }
    state.queue=shuffle(items);
    state.i=0; state.score=0; state.wrong=0;
    state.screen="play";
    render();
    return;
  }
  if(state.type==="blank"){
    items=(L.blanks||[]).slice();
  }else if(state.type==="quiz"){
    items=(L.quiz||[]).slice();
  }else if(state.type==="radical"){
    items=(L.radicals||[]).slice();
  }else if(state.type==="strokes"){
    const seen=new Set();
    const chars=[];
    const HD=window.HANZI_DATA||{};
    for(const w of learnItems(L)){
      const chs=(w.role==="char" || hanziLen(w.hanzi)===1) ? [w.hanzi] : (w.chars||[]);
      for(const ch of chs){
        if(seen.has(ch) || !HD[ch]) continue;
        seen.add(ch);
        const src = learnItems(L).find(it=>it.hanzi===ch) || w;
        chars.push({
          ...src,
          hanzi:ch,
          pinyin: src.hanzi===ch? src.pinyin : charPinyin(w,ch),
          english: src.hanzi===ch? src.english : (src.english||w.english),
          chars:[ch],
          fromWord: w.hanzi!==ch? w.hanzi : (src.inWord||""),
          id: src.id || (w.id+"-"+ch)
        });
      }
    }
    items=chars;
  }else{
    items=learnItems(L).slice();
    if(state.type==="chars"||state.type==="listen"){
      items=items.filter(w=>fairOpts(w,"hanzi").length>=2);
    }else if(state.type==="pinyin"){
      items=items.filter(w=>fairOpts(w,"pinyin").length>=2);
    }else if(state.type==="meaning"){
      items=items.filter(w=>w.english && fairOpts(w,"english").length>=2);
    }
  }
  state.queue=shuffle(items);
  state.i=0; state.score=0; state.wrong=0;
  state.screen="play";
  render();
}
function charPinyin(w,ch){
  const idx=w.chars.indexOf(ch);
  const parts=(w.pinyin||"").split(/\s+/);
  return parts[idx]||parts[0]||"";
}

function startReview(){
  const kid=state.kid, p=loadProg(kid);
  const missedIds=Object.keys(p.missed||{}).filter(id=>p.missed[id]>0);
  const pool=poolFor(kid);
  let items=pool.filter(w=>missedIds.includes(w.id));
  if(!items.length){
    alert("No missed words yet. Play a lesson first — Peach will keep the tricky ones for you.");
    return;
  }
  state.mode="review";
  state.lesson={id:"review", title:"Review", titleEnglish:"Words you missed", number:"★", unitName:"Mix", words:items, learnItems:items, passage:"", extraPassage:""};
  state.kind="learn";
  state.types=typesFor(state.lesson,"review");
  state.typeIndex=0;
  state.type=state.types[0].id;
  startType();
}
function startRefresh(){
  const kid=state.kid;
  const pool=shuffle(poolFor(kid));
  const items=pool.slice(0, 24);
  if(!items.length) return;
  state.mode="refresh";
  state.lesson={id:"refresh", title:"Refresh mix", titleEnglish:"A mix from every lesson", number:"🔄", unitName:"Mix", words:items, learnItems:items, passage:"", extraPassage:""};
  state.kind="learn";
  state.types=typesFor(state.lesson,"refresh");
  state.typeIndex=0;
  state.type=state.types[0].id;
  startType();
}

function awardStar(){
  if(state.mode!=="lesson") return;
  const p=loadProg(state.kid);
  const key=`${state.lesson.id}:${state.type}`;
  if(!p.stars[key]) p.stars[key]=1;
  p.done[key]=true;
  saveProg(state.kid,p);
}
function itemId(w){return (w&& (w.id || w.hanzi || w.answer || w.q)) || "";}
function itemLabel(w){
  if(!w) return "";
  if(w.complete) return w.complete;
  if(w.hanzi) return `${w.hanzi}  ${w.pinyin||""}  —  ${w.english||""}`;
  if(w.answer) return w.answer;
  return w.q||"";
}
function markMiss(w){
  const id=itemId(w);
  if(!id) return;
  const p=loadProg(state.kid);
  p.missed[id]=(p.missed[id]||0)+1;
  saveProg(state.kid,p);
}
function markHit(w){
  const id=itemId(w);
  if(!id) return;
  const p=loadProg(state.kid);
  if(p.missed[id]) {p.missed[id]=Math.max(0,p.missed[id]-1); saveProg(state.kid,p);}
}

function renderPlay(){
  const L=state.lesson, kid=state.kid;
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.screen=state.mode==="lesson"?"lesson":"kid"; render();}},"← Back"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"}, state.mode==="lesson"?starsLabel(loadProg(kid),L):`${totalStars(loadProg(kid))}★`)
  );
  const types=practiceTypes();
  const trail=el("div",{class:"trail",id:"type-trail"},
    ...types.map((t,i)=>el("button",{
      class:"step"+(t.id===state.type?" on":"")+(i<state.typeIndex?" done":""),
      type:"button",
      onclick:()=>{state.type=t.id; state.typeIndex=i; startType();}
    }, `${t.emoji} ${t.label}`))
  );
  const typeLabel=(types[state.typeIndex]||types.find(t=>t.id===state.type)||{}).label||"";
  const head=el("div",{},
    el("div",{class:"progress"}, `${L.title}  ·  ${isPrep(L)?"Homework practice":(state.kind==="key"?"Key words":state.kind==="passage"?"Story words":"Practice")}  ·  ${typeLabel}  ·  ${Math.min(state.i+1,state.queue.length)} / ${state.queue.length}`),
  );
  const card=el("div",{class:"play-card",id:"card"});
  app.append(bar, phaseTrail("practice"), trail, head, card);
  if(!state.queue.length){
    card.append(el("p",{},"Nothing to practise here yet."));
    return;
  }
  if(state.i>=state.queue.length){
    showTypeDone(card);
    return;
  }
  drawItem(card);
}

function drawItem(card){
  card.innerHTML="";
  const w=state.queue[state.i];
  if(state.type==="pinyin") return drawPinyin(card,w);
  if(state.type==="chars") return drawChars(card,w);
  if(state.type==="tone") return drawTone(card,w);
  if(state.type==="listen") return drawListen(card,w);
  if(state.type==="meaning") return drawMeaning(card,w);
  if(state.type==="strokes") return drawStrokes(card,w);
  if(state.type==="blank") return drawBlank(card,w);
  if(state.type==="quiz") return drawQuiz(card,w);
  if(state.type==="radical") return drawQuiz(card,w);
}

function fairOpts(w, field, extraFilter){
  const ans = field==="hanzi"?w.hanzi: field==="pinyin"?w.pinyin:w.english;
  let opts = ((w.opts||{})[field]||[]).slice();
  if(!opts.includes(ans)) opts=[ans, ...opts];
  if(field==="hanzi"){
    const n=hanziLen(ans);
    opts=opts.filter(o=>hanziLen(o)===n);
  }else if(field==="pinyin"){
    const n=sylCount(ans);
    opts=opts.filter(o=>sylCount(o)===n);
  }
  if(extraFilter) opts=opts.filter(o=>o===ans || extraFilter(o));
  opts=uniqKeep(opts);
  if(opts.length<3){
    const pool=learnItems(state.lesson).concat(poolFor(state.kid));
    for(const it of pool){
      const v=field==="hanzi"?it.hanzi: field==="pinyin"?it.pinyin:it.english;
      if(!v || v===ans || opts.includes(v)) continue;
      if(field==="hanzi" && hanziLen(v)!==hanziLen(ans)) continue;
      if(field==="pinyin" && sylCount(v)!==sylCount(ans)) continue;
      if(extraFilter && !extraFilter(v)) continue;
      opts.push(v);
      if(opts.length>=4) break;
    }
  }
  const rest=shuffle(opts.filter(o=>o!==ans)).slice(0,3);
  return shuffle([ans, ...rest]);
}
function pinyinOf(hanzi){
  const it=learnItems(state.lesson).find(x=>x.hanzi===hanzi) || poolFor(state.kid).find(x=>x.hanzi===hanzi);
  return it?it.pinyin:"";
}
function distractorPinyin(w){
  if(isPrep(state.lesson) || (w.opts && w.opts.pinyin && w.opts.pinyin.length)) return fairOpts(w,"pinyin");
  const pool=state.queue.concat(poolFor(state.kid));
  const others=pool.filter(x=>x.pinyin && x.pinyin!==w.pinyin).map(x=>x.pinyin);
  let opts=sample([...new Set(others)], 3);
  return shuffle([w.pinyin, ...opts.slice(0,3)]);
}
function distractorHanzi(w, forListen){
  if(isPrep(state.lesson) || (w.opts && w.opts.hanzi && w.opts.hanzi.length)){
    return forListen ? fairOpts(w,"hanzi", o=>pinyinOf(o)!==w.pinyin) : fairOpts(w,"hanzi");
  }
  const pool=state.queue.concat(poolFor(state.kid));
  const others=[...new Set(pool.filter(x=>x.hanzi!==w.hanzi).map(x=>x.hanzi))];
  return shuffle([w.hanzi, ...sample(others,3)]);
}
function distractorEn(w){
  if(isPrep(state.lesson) || (w.opts && w.opts.english && w.opts.english.length)) return fairOpts(w,"english");
  const pool=state.queue.concat(poolFor(state.kid));
  const others=[...new Set(pool.filter(x=>x.english!==w.english).map(x=>x.english))];
  return shuffle([w.english, ...sample(others,3)]);
}

function resultLine(){return el("div",{class:"feedback",id:"fb"});}
function lockChoices(card, ok, picked, w){
  $$(".choice, .tone-btn", card).forEach(b=>b.disabled=true);
  const fb=$("#fb",card);
  if(ok){
    sfx("good"); markHit(w);
    fb.className="feedback ok";
    fb.textContent=`Yes! ${itemLabel(w)}`;
    state.score++;
  }else{
    sfx("bad"); markMiss(w);
    fb.className="feedback bad";
    fb.textContent=`Almost! It's ${itemLabel(w)}`;
    state.wrong++;
  }
  setTimeout(()=>{state.i++; render();}, ok?700:1400);
}

function drawPinyin(card,w){
  const opts=distractorPinyin(w);
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice",type:"button","data-v":o,onclick:ev=>{
      const ok=o===w.pinyin;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(b=>b.getAttribute("data-v")===w.pinyin)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,w);
    }}, o));
  }
  card.append(
    el("p",{class:"prompt"},"Pick the right pinyin"),
    el("div",{class:"big-hanzi"},w.hanzi),
    el("button",{class:"speak",type:"button",onclick:()=>say(w.hanzi)},"🔊"),
    box,
    resultLine()
  );
}

function drawChars(card,w){
  const opts=distractorHanzi(w);
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice hanzi",type:"button","data-v":o,onclick:ev=>{
      const ok=o===w.hanzi;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(b=>b.getAttribute("data-v")===w.hanzi)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,w);
    }}, o));
  }
  const showEn=showEnglish();
  card.append(
    el("p",{class:"prompt"},"See the pinyin, pick the right characters"),
    el("div",{class:"toggle-row"}, englishToggle()),
    el("div",{class:"big-pinyin",id:"char-pinyin"},w.pinyin)
  );
  if(showEn && w.english) card.append(el("div",{class:"hint-en",id:"char-hint"},w.english));
  card.append(
    el("button",{class:"speak",type:"button",onclick:()=>say(w.hanzi)},"🔊"),
    box,
    resultLine()
  );
}

function blankPromptNode(b, showPy){
  const wrap=el("div",{class:"blank-prompt",id:"blank-prompt"});
  const prompt=b.prompt || (b.complete||"").replace(b.answer, "（ ）", 1);
  const parts=prompt.split(/（\s*）/);
  if(parts.length===1){
    wrap.append(document.createTextNode(prompt));
  }else{
    wrap.append(document.createTextNode(parts[0]));
    wrap.append(el("span",{class:"blank-slot"},"  "));
    wrap.append(document.createTextNode(parts.slice(1).join("（ ）")));
  }
  if(showPy){
    let py="";
    if(b.tokens && b.tokens.length){
      const chunks=[];
      let left=b.answer;
      for(const tok of b.tokens){
        if(tok.kind==="punct"){ chunks.push(tok.hanzi); continue; }
        if(left && (tok.hanzi===left || left.startsWith(tok.hanzi))){
          chunks.push("____");
          left=left.slice(tok.hanzi.length);
        }else{
          chunks.push(tok.pinyin||"");
        }
      }
      py=chunks.join("  ");
    }else{
      py=b.pinyin||"";
    }
    wrap.append(el("div",{class:"py-line",id:"blank-py"},py));
  }
  return wrap;
}

function drawBlank(card,b){
  const ans=b.answer;
  let opts=uniqKeep(b.options||[]);
  if(!opts.includes(ans)) opts=[ans,...opts];
  const n=hanziLen(ans);
  opts=opts.filter(o=>o===ans || hanziLen(o)===n);
  if(opts.length<3){
    for(const it of learnItems(state.lesson)){
      if(it.hanzi!==ans && hanziLen(it.hanzi)===n && !opts.includes(it.hanzi)){
        opts.push(it.hanzi);
        if(opts.length>=4) break;
      }
    }
  }
  opts=shuffle(uniqKeep(opts).slice(0,4));
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice hanzi",type:"button","data-v":o,onclick:ev=>{
      const ok=o===ans;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(btn=>btn.getAttribute("data-v")===ans)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,b);
    }}, o));
  }
  const showPy=state.showBlankPy!==false;
  const showEn=showEnglish();
  card.append(
    el("p",{class:"prompt"},"Fill in the blank — this sentence is from the homework"),
    el("div",{class:"toggle-row"},
      el("button",{class:"btn toggle"+(showPy?" on":""),type:"button",onclick:()=>{state.showBlankPy=!(state.showBlankPy!==false); render();}},"Pinyin"),
      englishToggle()
    ),
    el("div",{class:"play-row"},
      el("button",{class:"btn primary",type:"button",onclick:()=>say(b.audio||b.complete)},"▶ Play"),
      el("button",{class:"btn",type:"button",onclick:()=>say(b.audioSlow||b.complete)},"🐢 Slow")
    ),
    blankPromptNode(b, showPy)
  );
  if(showEn && b.english) card.append(el("div",{class:"sent-en",id:"blank-en"},b.english));
  card.append(box, resultLine());
}

function drawQuiz(card,q){
  const ans=q.answer;
  const opts=shuffle(uniqKeep(q.options||[]));
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice",type:"button","data-v":o,onclick:ev=>{
      const ok=o===ans;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(btn=>btn.getAttribute("data-v")===ans)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,q);
    }}, o));
  }
  const showEn=showEnglish();
  const keepEn=choicesAreEnglish(q);
  card.append(
    el("p",{class:"prompt"}, state.type==="radical"?"Pick the right radical or stroke":"Think, then pick the right answer"),
    el("div",{class:"toggle-row"}, englishToggle()),
    el("div",{class:"quiz-q",id:"quiz-q"},q.q)
  );
  if((showEn || keepEn) && q.qEn) card.append(el("div",{class:"hint-en",id:"quiz-en"},q.qEn));
  card.append(box, resultLine());
}

function drawTone(card,w){
  const syls=(w.pinyin||"").split(/\s+/).filter(Boolean);
  const tones=w.tones && w.tones.length? w.tones : [5];
  // If more syllables than tones, pad
  const n=Math.max(syls.length, tones.length, 1);
  let idx=0;
  const shown=el("div",{class:"py-line",id:"tonepy"});
  const status=el("div",{class:"prompt",id:"tonepr"});
  function paint(){
    shown.textContent = syls.map((s,i)=> i<idx? s : (i===idx? "____" : "·")).join("  ");
    status.textContent = n===1? "What tone is this?" : `Tone for syllable ${idx+1} of ${n}`;
  }
  const labels=["1 ˉ","2 ˊ","3 ˇ","4 ˋ","· light"];
  const row=el("div",{class:"tone-row"});
  function pick(t){
    const ok=t===tones[idx] || (tones[idx]==null && t===5);
    const btn=[...row.children][t===5?4:t-1];
    if(btn) btn.classList.add(ok?"correct":"wrong");
    if(ok){
      sfx("good");
      idx++;
      if(idx>=n){
        markHit(w);
        state.score++;
        $("#fb",card).className="feedback ok";
        $("#fb",card).textContent=`Yes! ${w.hanzi}  ${w.pinyin}`;
        setTimeout(()=>{state.i++; render();}, 700);
      }else{
        paint();
      }
    }else{
      sfx("bad"); markMiss(w); state.wrong++;
      $("#fb",card).className="feedback bad";
      $("#fb",card).textContent=`It's ${w.pinyin}  (tone ${tones.join("-")})`;
      setTimeout(()=>{state.i++; render();}, 1400);
    }
  }
  [1,2,3,4,5].forEach((t,i)=>{
    row.append(el("button",{class:"tone-btn",type:"button",onclick:()=>pick(t)}, labels[i]));
  });
  card.append(
    el("p",{class:"prompt"},"Listen, then pick the tone"),
    el("div",{class:"big-hanzi"},w.hanzi),
    el("button",{class:"speak",type:"button",onclick:()=>say(w.hanzi)},"🔊"),
    shown, status, row, resultLine()
  );
  paint();
  say(w.hanzi);
}

function drawListen(card,w){
  const opts=distractorHanzi(w, true);
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice hanzi",type:"button","data-v":o,onclick:ev=>{
      const ok=o===w.hanzi;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(b=>b.getAttribute("data-v")===w.hanzi)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,w);
    }}, o));
  }
  card.append(
    el("p",{class:"prompt"},"Listen and tap the Chinese — no pinyin on the answers"),
    el("button",{class:"speak",type:"button",onclick:()=>say(w.hanzi)},"🔊"),
    box,
    resultLine()
  );
  say(w.hanzi);
}

function drawMeaning(card,w){
  const opts=distractorEn(w);
  const box=el("div",{class:"choices"});
  for(const o of opts){
    box.append(el("button",{class:"choice",type:"button","data-v":o,onclick:ev=>{
      const ok=o===w.english;
      ev.currentTarget.classList.add(ok?"correct":"wrong");
      if(!ok) [...box.children].find(b=>b.getAttribute("data-v")===w.english)?.classList.add("correct");
      lockChoices(card,ok,ev.currentTarget,w);
    }}, o));
  }
  card.append(
    el("p",{class:"prompt"},"What does this mean?"),
    el("div",{class:"big-hanzi"},w.hanzi),
    el("div",{class:"py-line"},w.pinyin),
    el("button",{class:"speak",type:"button",onclick:()=>say(w.hanzi)},"🔊"),
    box,
    resultLine()
  );
}

function tianzige(size){
  const wrap=el("div",{class:"tzg",style:`width:${size}px;height:${size}px`});
  wrap.innerHTML=`<svg class="grid" width="${size}" height="${size}"><line x1="0" y1="0" x2="${size}" y2="${size}" stroke="#e53e3e33" stroke-dasharray="6"/><line x1="${size}" y1="0" x2="0" y2="${size}" stroke="#e53e3e33" stroke-dasharray="6"/><line x1="${size/2}" y1="0" x2="${size/2}" y2="${size}" stroke="#e53e3e55" stroke-dasharray="6"/><line x1="0" y1="${size/2}" x2="${size}" y2="${size/2}" stroke="#e53e3e55" stroke-dasharray="6"/></svg>`;
  const t=el("div",{style:"position:relative"});
  wrap.appendChild(t);
  return [wrap,t];
}
function makeWriter(target,ch,size,opts={}){
  if(!window.HanziWriter || !(window.HANZI_DATA||{})[ch]) return null;
  return HanziWriter.create(target,ch,Object.assign({
    width:size,height:size,padding:Math.round(size*0.05),
    showOutline:true,showCharacter:false,
    strokeColor:"#2b6cb0",outlineColor:"#dde3ea",drawingColor:"#2d3748",highlightColor:"#48bb78",
    drawingWidth:Math.max(16,size/16),showHintAfterMisses:2,leniency:1.4,
    strokeAnimationSpeed:1,delayBetweenStrokes:280,
    charDataLoader:(c,ok,fail)=>{const d=(window.HANZI_DATA||{})[c]; d?ok(d):fail(new Error("missing "+c));}
  },opts));
}

function drawStrokes(card,w){
  const ch=w.hanzi;
  const size=Math.min(320, Math.floor(Math.min(innerWidth, innerHeight-220)*0.62));
  const [box,target]=tianzige(size);
  let phase="watch"; // watch -> trace -> memory
  const label=el("p",{class:"prompt"},"");
  const tools=el("div",{class:"stroke-tools"});
  const showEn=showEnglish();
  card.append(
    el("p",{class:"prompt"}, w.fromWord && w.fromWord!==ch ? `Write  ${ch}  from  ${w.fromWord}` : `Write  ${ch}`),
    el("div",{class:"toggle-row"}, englishToggle()),
    el("div",{class:"py-line"}, showEn && w.english? `${w.pinyin}  —  ${w.english}` : (w.pinyin||"")),
    el("button",{class:"speak",type:"button",onclick:()=>say(ch)},"🔊"),
    label, box, tools, resultLine()
  );
  let writer=makeWriter(target,ch,size,{showOutline:true,showCharacter:false});
  if(!writer){
    label.textContent="Stroke data is missing for this character. Skipping.";
    setTimeout(()=>{state.i++; render();}, 800);
    return;
  }
  function setPhase(p){
    phase=p;
    tools.innerHTML="";
    if(p==="watch"){
      label.textContent="Watch the stroke order";
      writer.showOutline();
      writer.animateCharacter();
      tools.append(
        el("button",{class:"btn",type:"button",onclick:()=>writer.animateCharacter()},"▶ Watch again"),
        el("button",{class:"btn primary",type:"button",onclick:()=>setPhase("trace")},"I am ready to trace")
      );
    }else if(p==="trace"){
      label.textContent="Trace the character — follow the lines";
      writer.quiz({
        showOutline:true,
        showHintAfterMisses:2,
        onComplete(){ sfx("good"); setPhase("memory"); }
      });
      tools.append(el("button",{class:"btn",type:"button",onclick:()=>{writer.cancelQuiz(); setPhase("trace");}},"Reset"));
    }else{
      label.textContent="Now write it from memory";
      writer.hideCharacter();
      writer.hideOutline();
      writer.quiz({
        showOutline:false,
        showHintAfterMisses:3,
        onComplete(){
          sfx("good"); markHit(w); state.score++;
          $("#fb",card).className="feedback ok";
          $("#fb",card).textContent=`Beautiful ${ch}!`;
          setTimeout(()=>{state.i++; render();}, 800);
        }
      });
      tools.append(el("button",{class:"btn",type:"button",onclick:()=>{writer.cancelQuiz(); setPhase("memory");}},"Reset"));
    }
  }
  setPhase("watch");
  say(ch);
}

function showTypeDone(card){
  const L=state.lesson;
  const ok=state.score, n=state.queue.length;
  awardStar();
  const types=practiceTypes();
  const more=state.typeIndex<types.length-1;
  const cur=types[state.typeIndex]||{};
  const nxt=types[state.typeIndex+1]||{};
  card.append(
    el("div",{class:"round-done"},
      el("div",{class:"peach-sm",html:peachSVG()}),
      el("h2",{}, more? "Woof! Nice work!" : "Lesson set complete!"),
      el("p",{},`You got ${ok} of ${n} in ${cur.label||"this game"}.`),
      el("div",{class:"actions",style:"justify-content:center"},
        more? el("button",{class:"btn primary",type:"button",onclick:()=>{state.typeIndex++; state.type=types[state.typeIndex].id; startType();}},
          `Next: ${nxt.emoji} ${nxt.label}`)
          : el("button",{class:"btn primary",type:"button",onclick:()=>{
              if(state.mode==="lesson" && !isPrep(L) && state.kind==="key" && wordsOf(L,"passage").length){
                startLesson("passage");
              }else if(state.mode==="lesson" && allSentences(state.lesson).length){
                startRead();
              }else{
                state.screen=state.mode==="lesson"?"lesson":"kid"; render();
              }
            }}, (state.mode==="lesson" && !isPrep(L) && state.kind==="key" && wordsOf(L,"passage").length)? "Next: Story words"
              : (state.mode==="lesson" && allSentences(L).length? "Next: Read the story":"Back")),
        el("button",{class:"btn",type:"button",onclick:()=>{startType();}},"Try this again")
      )
    )
  );
}

/* boot */
window.Portal={state, render, say, unlockAudio, startLearn, startRead, startLesson};
showUnlockIfNeeded();
render();
})();
