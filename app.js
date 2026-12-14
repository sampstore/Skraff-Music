(() => {
  "use strict";
  const DB_NAME="skraff-music-db", DB_VERSION=1, STORE="tracks";
  const $=id=>document.getElementById(id), audio=$("audio");
  let db, tracks=[], currentId=null, currentUrl=null, shuffle=false, repeat=false, newestFirst=true, toastTimer, activePlaylist=null;
  let playlists=[];
  const PLAYLIST_KEY="skraff-playlists-v2";
  const id=()=>crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`;
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const time=s=>Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`:"0:00";
  const count=(n,a,b,c)=>`${n} ${n%10===1&&n%100!==11?a:n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?b:c}`;
  const toast=msg=>{ $("toast").textContent=msg;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2200); };
  const openDB=()=>new Promise((res,rej)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:"id"});};r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const store=mode=>db.transaction(STORE,mode).objectStore(STORE);
  const all=()=>new Promise((res,rej)=>{const r=store("readonly").getAll();r.onsuccess=()=>res(r.result||[]);r.onerror=()=>rej(r.error);});
  const put=t=>new Promise((res,rej)=>{const r=store("readwrite").put(t);r.onsuccess=res;r.onerror=()=>rej(r.error);});
  const nameParts=name=>{const s=name.replace(/\.[^.]+$/,""),p=s.split(" - ");return p.length>1?{artist:p.shift().trim(),title:p.join(" - ").trim()}:{artist:"Неизвестный исполнитель",title:s};};
  const ordered=list=>[...list].sort((a,b)=>newestFirst?b.addedAt-a.addedAt:a.title.localeCompare(b.title,"ru"));
  const current=()=>tracks.find(t=>t.id===currentId);
  const filtered=list=>{const q=$("searchInput").value.trim().toLocaleLowerCase("ru");return q?list.filter(t=>`${t.title} ${t.artist} ${t.fileName}`.toLocaleLowerCase("ru").includes(q)):list;};
  const empty=(title,desc,withButton=true)=>`<div class="empty-state"><b>${title}</b>${desc}${withButton?'<br><button class="outline-button" data-import>＋ Добавить музыку</button>':""}</div>`;
  const row=(t,i)=>`<div class="track-row"><span class="track-number">${String(i+1).padStart(2,"0")}</span><div class="track-main"><div class="track-cover">♫</div><div class="track-copy"><b>${esc(t.title)}</b><small>${esc(t.artist)}</small></div></div><span class="track-date">${new Date(t.addedAt).toLocaleDateString("ru-RU",{day:"2-digit",month:"short"})}</span><button class="track-like ${t.favorite?"liked":""}" data-fav="${t.id}" aria-label="Избранное">${t.favorite?"♥":"♡"}</button><button class="track-play" data-play="${t.id}" aria-label="Воспроизвести">▶</button></div>`;
  const drawList=(el,list)=>{const items=ordered(filtered(list));el.innerHTML=items.length?items.map(row).join(""):empty("Пока здесь пусто","Добавь свои аудиофайлы, и они появятся здесь.");};
  const drawPlaylists=()=>{
    $("sidebarPlaylists").innerHTML=playlists.slice(0,5).map(p=>`<button class="side-playlist" data-open-pl="${p.id}">♫ &nbsp;${esc(p.name)}</button>`).join("");
    const root=$("playlistsContent");
    if(activePlaylist){const p=playlists.find(x=>x.id===activePlaylist);if(!p){activePlaylist=null;return drawPlaylists();}const members=tracks.filter(t=>p.trackIds.includes(t.id));root.innerHTML=`<div style="grid-column:1/-1"><button class="subtle-link" id="backToPlaylists">← Все плейлисты</button><div class="page-top"><div><div class="overline">ТВОЯ ПОДБОРКА</div><h1>${esc(p.name)}<span class="red-dot">.</span></h1><p>${count(members.length,"трек","трека","треков")}</p></div><button class="outline-button" id="addToPlaylist">＋ Добавить треки</button></div><div class="track-table-wrap"><div class="table-label"><span>#</span><span>НАЗВАНИЕ</span><span>ДОБАВЛЕНО</span><span>♡</span><span>▶</span></div>${members.length?members.map(row).join(""):empty("Плейлист пуст","Добавь сюда треки из медиатеки.",false)}</div></div>`;
      $("backToPlaylists").onclick=()=>{activePlaylist=null;drawPlaylists();};
      $("addToPlaylist").onclick=()=>addTracksToPlaylist(p);
      return;
    }
    root.innerHTML=playlists.length?playlists.map(p=>`<button class="playlist-card" data-open-pl="${p.id}"><div class="playlist-art">♫</div><b>${esc(p.name)}</b><small>${count(p.trackIds.length,"трек","трека","треков")}</small></button>`).join(""):empty("Пока нет плейлистов","Создай первую подборку и наполни её любимой музыкой.",false);
  };
  const render=()=>{
    $("navTrackCount").textContent=tracks.length;
    $("homeFavCount").textContent=count(tracks.filter(t=>t.favorite).length,"трек","трека","треков");
    $("homeTrackCount").textContent=count(tracks.length,"трек","трека","треков");
    $("homePlaylistCount").textContent=count(playlists.length,"плейлист","плейлиста","плейлистов");
    $("libraryCount").textContent=count(tracks.length,"трек","трека","треков");
    drawList($("recentTracks"),tracks.slice(0,6));drawList($("allTracks"),tracks);drawList($("favoriteTracks"),tracks.filter(t=>t.favorite));drawPlaylists();updateLike();
  };
  const updateLike=()=>{const t=current();$("playerLike").textContent=t?.favorite?"♥":"♡";$("playerLike").classList.toggle("liked",!!t?.favorite);};
  const play=async trackId=>{const t=tracks.find(x=>x.id===trackId);if(!t)return;if(currentUrl)URL.revokeObjectURL(currentUrl);currentId=t.id;currentUrl=URL.createObjectURL(t.blob);audio.src=currentUrl;$("playerTitle").textContent=t.title;$("playerArtist").textContent=t.artist;updateLike();try{await audio.play();}catch{toast("Нажми ▶, чтобы начать воспроизведение");}render();};
  const next=dir=>{if(!tracks.length)return;const list=ordered(tracks);let i=list.findIndex(t=>t.id===currentId);if(shuffle&&list.length>1){let n;do{n=Math.floor(Math.random()*list.length);}while(n===i);i=n;}else i=(i+dir+list.length)%list.length;play(list[i].id);};
  const refresh=async()=>{tracks=await all();render();};
  const importFiles=async files=>{const valid=[...files].filter(f=>f.type.startsWith("audio/")||/\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i.test(f.name));if(!valid.length){toast("Не нашёл аудиофайлов");return;}let n=0;for(const f of valid){if(tracks.some(t=>t.fileName===f.name&&t.size===f.size))continue;const p=nameParts(f.name);await put({id:id(),title:p.title,artist:p.artist,fileName:f.name,size:f.size,type:f.type,blob:f,favorite:false,addedAt:Date.now()+n});n++;}await refresh();toast(n?`Добавлено: ${count(n,"трек","трека","треков")}`:"Эти файлы уже в медиатеке");};
  const toggleFav=async trackId=>{const t=tracks.find(x=>x.id===trackId);if(!t)return;t.favorite=!t.favorite;await put(t);await refresh();};
  const switchView=view=>{document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${view}`));document.querySelectorAll(".nav-link").forEach(v=>v.classList.toggle("active",v.dataset.view===view));if(view!=="playlists")activePlaylist=null;};
  const addTracksToPlaylist=p=>{const candidates=tracks.filter(t=>!p.trackIds.includes(t.id));if(!candidates.length){toast("Все треки уже добавлены");return;}const choices=candidates.map((t,i)=>`${i+1}. ${t.title} — ${t.artist}`).join("\n");const answer=prompt(`Введи номера треков через запятую:\n\n${choices}`);if(!answer)return;const indexes=answer.split(",").map(x=>parseInt(x.trim(),10)-1).filter(i=>Number.isInteger(i)&&i>=0&&i<candidates.length);indexes.forEach(i=>{const tid=candidates[i].id;if(!p.trackIds.includes(tid))p.trackIds.push(tid);});persistPlaylists();drawPlaylists();render();toast("Треки добавлены в плейлист");};
  const createPlaylist=()=>{const name=prompt("Как назовём плейлист?");if(!name?.trim())return;playlists.push({id:id(),name:name.trim(),trackIds:[]});persistPlaylists();render();toast("Плейлист создан");};

  $("importButton").onclick=()=>$("fileInput").click();$("heroImport").onclick=()=>$("fileInput").click();
  $("fileInput").onchange=e=>{importFiles(e.target.files);e.target.value="";};
  $("createPlaylist").onclick=createPlaylist;$("searchInput").oninput=render;
  $("sortButton").onclick=()=>{newestFirst=!newestFirst;$("sortButton").textContent=newestFirst?"Сначала новые ↓":"По названию ↑";render();};
  $("themeButton").onclick=()=>{document.body.classList.toggle("light");localStorage.setItem("skraff-theme",document.body.classList.contains("light")?"light":"dark");};
  if(localStorage.getItem("skraff-theme")==="light")document.body.classList.add("light");
  document.addEventListener("click",e=>{
    const nav=e.target.closest("[data-view]");if(nav)switchView(nav.dataset.view);
    const go=e.target.closest("[data-go]");if(go)switchView(go.dataset.go);
    const imp=e.target.closest("[data-import]");if(imp)$("fileInput").click();
    const p=e.target.closest("[data-play]");if(p)play(p.dataset.play);
    const f=e.target.closest("[data-fav]");if(f)toggleFav(f.dataset.fav);
    const pl=e.target.closest("[data-open-pl]");if(pl){activePlaylist=pl.dataset.openPl;switchView("playlists");drawPlaylists();}
  });
  $("playButton").onclick=async()=>{if(!currentId){if(tracks.length)await play(ordered(tracks)[0].id);else toast("Сначала добавь музыку");return;}if(audio.paused){try{await audio.play();}catch{}}else audio.pause();};
  $("nextButton").onclick=()=>next(1);$("previousButton").onclick=()=>audio.currentTime>3?audio.currentTime=0:next(-1);
  $("shuffleButton").onclick=()=>{shuffle=!shuffle;$("shuffleButton").classList.toggle("active",shuffle);toast(shuffle?"Перемешивание включено":"Перемешивание выключено");};
  $("repeatButton").onclick=()=>{repeat=!repeat;audio.loop=repeat;$("repeatButton").classList.toggle("active",repeat);};
  $("playerLike").onclick=()=>{if(currentId)toggleFav(currentId);};
  $("volumeBar").oninput=e=>audio.volume=Number(e.target.value);
  $("seekBar").oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(e.target.value)/1000*audio.duration;};
  audio.volume=.8;audio.ontimeupdate=()=>{if(!Number.isFinite(audio.duration))return;$("currentTime").textContent=time(audio.currentTime);$("duration").textContent=time(audio.duration);$("seekBar").value=Math.round(audio.currentTime/audio.duration*1000);};
  audio.onloadedmetadata=()=>{$("duration").textContent=time(audio.duration);};audio.onplay=()=>{$("playButton").textContent="Ⅱ";};audio.onpause=()=>{$("playButton").textContent="▶";};audio.onended=()=>{if(!repeat)next(1);};
  $("queueButton").onclick=()=>toast("Очередь воспроизведения добавим следующим этапом");
  $("backButton").onclick=()=>toast("Ты на главной истории приложения");$("forwardButton").onclick=()=>toast("История переходов появится позже");
  document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();$("searchInput").focus();}if(e.code==="Space"&&!["INPUT","TEXTAREA"].includes(document.activeElement.tagName)){e.preventDefault();$("playButton").click();}});
  async function init(){try{db=await openDB();tracks=await all();try{playlists=JSON.parse(localStorage.getItem(PLAYLIST_KEY)||"[]");}catch{playlists=[];}render();}catch(err){console.error(err);toast("Не удалось открыть локальную медиатеку");}if("serviceWorker"in navigator&&location.protocol!=="file:")navigator.serviceWorker.register("./sw.js").catch(console.warn);}
  init();
})();