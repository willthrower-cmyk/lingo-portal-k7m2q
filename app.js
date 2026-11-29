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
const TYPES = [
  {id:"pinyin", label:"Pinyin", emoji:"🔤"},
  {id:"tone", label:"Tones", emoji:"🎵"},
  {id:"listen", label:"Listen", emoji:"👂"},
  {id:"meaning", label:"Meaning", emoji:"💡"},
  {id:"strokes", label:"Strokes", emoji:"✍️"},
];

/* ---------- storage ---------- */
function sk(kid){return `lingo-portal:v1:${kid}`;}
function rd(k,d){try{return JSON.parse(localStorage.getItem(k))||d;}catch(e){return d;}}
function wr(k,v){localStorage.setItem(k, JSON.stringify(v));}
function loadProg(kid){
  return rd(sk(kid), {stars:{}, missed:{}, done:{}, settings:{sound:true}, lastPlayed:null});
}
function saveProg(kid, p){p.lastPlayed=new Date().toISOString(); wr(sk(kid), p);}
function totalStars(p){return Object.values(p.stars).reduce((a,b)=>a+b,0);}
function lessonStars(p, lessonId){
  return TYPES.reduce((n,t)=>n+(p.stars[`${lessonId}:${t.id}`]?1:0),0);
}

/* ---------- audio ---------- */
const player=new Audio();
player.preload="auto";
let playTok=0, unlocked=false;
function silentSrc(){return window.SILENT_MP3 || "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAABhuT+WacAAAAAAAAAAAAAAAAAAAAA//sQZAAP8AAAaQAAAAgAAA0gAAABAAABpAAAACAAADSAAAAETEFNRTMuMTAwVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVf/7EGQAD/AAAGkAAAAIAAANIAAAAQAAAaQAAAAgAAA0gAAABFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVQ==";}
function unlockAudio(){
  if(unlocked) return;
  try{
    player.muted=true;
    player.src=silentSrc();
    player.play().then(()=>{player.pause();player.muted=false;unlocked=true;}).catch(()=>{player.muted=false;unlocked=true;});
  }catch(e){unlocked=true;}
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
  playTok++;
  const tok=playTok;
  const url=audioUrl(hanzi);
  if(!url){console.warn("no audio", hanzi); return Promise.resolve("missing");}
  return new Promise(res=>{
    const finish=how=>{if(tok!==playTok)return; res(how);};
    try{
      player.onended=()=>finish("ok");
      player.onerror=()=>finish("err");
      player.muted=false;
      player.src=url;
      player.currentTime=0;
      const pr=player.play();
      if(pr&&pr.then) pr.catch(()=>finish("blocked"));
      setTimeout(()=>finish("timeout"), 20000);
    }catch(e){finish("exc");}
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
function wordsOf(L, kind){return L.words.filter(w=>kind==="all"?true:w.kind===kind);}
function poolFor(kid){return allLessons(kid).flatMap(L=>L.words.map(w=>({...w, lessonId:L.id, lessonTitle:L.title})));}

/* ---------- router ---------- */
const state={kid:null, lesson:null, kind:"key", type:"pinyin", queue:[], i:0, score:0, wrong:0, mode:"lesson"};
const app=$("#app");

function showUnlockIfNeeded(){
  if(unlocked) return;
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
        el("p",{},"Pick a child, choose a lesson, and practise pinyin, tones, listening, meaning and stroke order. Peach will cheer you on!")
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
      el("p",{},"Peach packed a lesson grid from your homework. Key words come first, then story words.")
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
      const keyN=wordsOf(L,"key").length;
      const pasN=wordsOf(L,"passage").length;
      return el("button",{class:`lesson ${kid}`, type:"button", onclick:()=>{state.lesson=L; state.screen="lesson"; render();}},
        el("div",{class:"num"},`Lesson ${L.number} · ${L.unitName}`),
        el("h3",{},L.title),
        el("div",{class:"en"},L.titleEnglish),
        el("div",{class:"st"},`${"★".repeat(s)}${"☆".repeat(5-s)}  ·  ${keyN} key · ${pasN} story`)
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
    el("div",{class:"stars-pill"},`${lessonStars(p,L.id)} / 5★`)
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
        el("p",{}, `${wordsOf(L,"key").length} key words · ${wordsOf(L,"passage").length} story words`),
        el("p",{},"First you’ll meet each character, then you’ll practise, then you’ll read.")
      )
    ),
    el("h3",{},"The text in this lesson"),
    passage
  ];
  if(L.extraPassage){
    parts.push(el("div",{class:"passage"}, rubyNode(L.extraPassage, rubyWords)));
  }
  parts.push(el("div",{class:"actions"},
      el("button",{class:"btn primary",type:"button",onclick:()=>startLearn()},"Let's start"),
      el("button",{class:"btn",type:"button",onclick:()=>startLesson("key")},"Practice only"),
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
    el("button",{class:"step"+(active==="practice"?" on":""),type:"button",onclick:()=>startLesson(state.kind==="passage"?"passage":"key")},"✏️ Practice"),
    hasRead && el("button",{class:"step"+(active==="read"?" on":""),type:"button",onclick:()=>startRead()},"📖 Read")
  );
}

function startLearn(){
  const L=state.lesson;
  if(!charCards(L).length){ startLesson("key"); return; }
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
  state.showEn=true;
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
    el("div",{class:"stars-pill"},`${lessonStars(loadProg(kid),L.id)} / 5★`)
  );
  const head=el("div",{class:"progress"}, `${L.title}  ·  Meet the characters  ·  ${Math.min(i+1,cards.length)} / ${cards.length}`);
  const card=el("div",{class:"play-card learn-card",id:"card"});
  app.append(bar, phaseTrail("learn"), head, card);
  if(!c){
    card.append(el("p",{},"No characters to learn here yet."));
    return;
  }
  const last=i>=cards.length-1;
  card.append(
    el("p",{class:"prompt"},"Have a calm look and a listen — no quiz yet"),
    el("div",{class:"big-hanzi",id:"learn-hanzi"},c.hanzi),
    el("div",{class:"py-line",id:"learn-pinyin"},c.pinyin),
    el("button",{class:"speak",type:"button","aria-label":"Play the character",onclick:()=>say(c.hanzi)},"🔊"),
    el("div",{class:"meaning",id:"learn-meaning"},c.english)
  );
  if(c.inWord){
    card.append(
      el("div",{class:"in-word"},
        el("div",{class:"iw-label"},"It appears in"),
        el("button",{class:"iw-word",type:"button",onclick:()=>say(c.inWord)},
          el("span",{class:"iw-hz"},c.inWord),
          el("span",{class:"iw-py"},c.inWordPinyin),
          el("span",{class:"iw-en"},c.inWordEnglish),
          el("span",{class:"iw-play"},"🔊")
        )
      )
    );
  }
  card.append(
    el("div",{class:"nav-row"},
      el("button",{class:"btn",type:"button",disabled:i===0,onclick:()=>{state.learnI=i-1; render();}},"Previous"),
      last
        ? el("button",{class:"btn primary",type:"button",onclick:()=>startLesson("key")},"Next: practice")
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
    el("div",{class:"stars-pill"},`${lessonStars(loadProg(kid),L.id)} / 5★`)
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
      el("button",{class:"btn toggle"+(state.showEn!==false && !state.readMyself?" on":""),type:"button",onclick:()=>{state.showEn=!(state.showEn!==false); state.readMyself=false; render();}},"English"),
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
  state.kind=kind;
  state.mode="lesson";
  state.typeIndex=0;
  state.type=TYPES[0].id;
  startType();
}
function startType(){
  const L=state.lesson;
  const kind=state.kind;
  let items=wordsOf(L, kind);
  if(state.type==="strokes"){
    // expand to unique characters, key first already
    const seen=new Set();
    const chars=[];
    for(const w of items){
      for(const ch of w.chars){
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
  state.lesson={id:"review", title:"Review", titleEnglish:"Words you missed", number:"★", unitName:"Mix", words:items, passage:"", extraPassage:""};
  state.kind="all";
  state.typeIndex=0;
  state.type=TYPES[0].id;
  startType();
}
function startRefresh(){
  const kid=state.kid;
  const pool=shuffle(poolFor(kid));
  const items=pool.slice(0, 24);
  if(!items.length) return;
  state.mode="refresh";
  state.lesson={id:"refresh", title:"Refresh mix", titleEnglish:"A mix from every lesson", number:"🔄", unitName:"Mix", words:items, passage:"", extraPassage:""};
  state.kind="all";
  state.typeIndex=0;
  state.type=TYPES[0].id;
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
function markMiss(w){
  const p=loadProg(state.kid);
  p.missed[w.id]=(p.missed[w.id]||0)+1;
  saveProg(state.kid,p);
}
function markHit(w){
  const p=loadProg(state.kid);
  if(p.missed[w.id]) {p.missed[w.id]=Math.max(0,p.missed[w.id]-1); saveProg(state.kid,p);}
}

function renderPlay(){
  const L=state.lesson, kid=state.kid;
  const bar=el("div",{class:"topbar"},
    el("button",{class:"back",type:"button",onclick:()=>{state.screen=state.mode==="lesson"?"lesson":"kid"; render();}},"← Back"),
    el("div",{class:"sp"}),
    el("div",{class:"stars-pill"}, state.mode==="lesson"?`${lessonStars(loadProg(kid),L.id)} / 5★`:`${totalStars(loadProg(kid))}★`)
  );
  const trail=el("div",{class:"trail"},
    ...TYPES.map((t,i)=>el("button",{
      class:"step"+(t.id===state.type?" on":"")+(i<state.typeIndex?" done":""),
      type:"button",
      onclick:()=>{state.type=t.id; state.typeIndex=i; startType();}
    }, `${t.emoji} ${t.label}`))
  );
  const kindLabel=state.kind==="key"?"Key words":state.kind==="passage"?"Story words":"Mixed words";
  const head=el("div",{},
    el("div",{class:"progress"}, `${L.title}  ·  ${kindLabel}  ·  ${TYPES[state.typeIndex].label}  ·  ${Math.min(state.i+1,state.queue.length)} / ${state.queue.length}`),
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
  if(state.type==="tone") return drawTone(card,w);
  if(state.type==="listen") return drawListen(card,w);
  if(state.type==="meaning") return drawMeaning(card,w);
  if(state.type==="strokes") return drawStrokes(card,w);
}

function distractorPinyin(w){
  const pool=state.queue.concat(poolFor(state.kid));
  const others=pool.filter(x=>x.pinyin && x.pinyin!==w.pinyin).map(x=>x.pinyin);
  let opts=sample([...new Set(others)], 3);
  while(opts.length<3){
    // mutate tone as a last resort
    const fake=w.pinyin.replace(/[āáǎà]/,"a").replace(/[ēéěè]/,"e");
    opts.push(fake+"?");
    opts=[...new Set(opts)];
    if(opts.length>=3) break;
    opts.push((w.pinyin||"ma")+" "+opts.length);
  }
  return shuffle([w.pinyin, ...opts.slice(0,3)]);
}
function distractorHanzi(w){
  const pool=state.queue.concat(poolFor(state.kid));
  const others=[...new Set(pool.filter(x=>x.hanzi!==w.hanzi).map(x=>x.hanzi))];
  return shuffle([w.hanzi, ...sample(others,3)]);
}
function distractorEn(w){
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
    fb.textContent=`Yes! ${w.hanzi}  ${w.pinyin}  —  ${w.english}`;
    state.score++;
  }else{
    sfx("bad"); markMiss(w);
    fb.className="feedback bad";
    fb.textContent=`Almost! It's ${w.pinyin}  —  ${w.english}`;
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
  card.append(
    el("p",{class:"prompt"}, w.fromWord && w.fromWord!==ch ? `Write  ${ch}  from  ${w.fromWord}` : `Write  ${ch}`),
    el("div",{class:"py-line"}, `${w.pinyin}  —  ${w.english}`),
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
  const more=state.typeIndex<TYPES.length-1;
  card.append(
    el("div",{class:"round-done"},
      el("div",{class:"peach-sm",html:peachSVG()}),
      el("h2",{}, more? "Woof! Nice work!" : "Lesson set complete!"),
      el("p",{},`You got ${ok} of ${n} in ${TYPES[state.typeIndex].label}.`),
      el("div",{class:"actions",style:"justify-content:center"},
        more? el("button",{class:"btn primary",type:"button",onclick:()=>{state.typeIndex++; state.type=TYPES[state.typeIndex].id; startType();}},
          `Next: ${TYPES[state.typeIndex+1].emoji} ${TYPES[state.typeIndex+1].label}`)
          : el("button",{class:"btn primary",type:"button",onclick:()=>{
              if(state.mode==="lesson" && state.kind==="key" && wordsOf(state.lesson,"passage").length){
                startLesson("passage");
              }else if(state.mode==="lesson" && allSentences(state.lesson).length){
                startRead();
              }else{
                state.screen=state.mode==="lesson"?"lesson":"kid"; render();
              }
            }}, (state.mode==="lesson" && state.kind==="key" && wordsOf(L,"passage").length)? "Next: Story words"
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
