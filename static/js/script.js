const CATS={
  plastic:   {emoji:"🧴",color:"#3B82F6",bin:"Blue Recycling Bin",   bg:"rgba(59,130,246,0.12)"},
  glass:     {emoji:"🍶",color:"#10B981",bin:"Green Glass Bin",       bg:"rgba(16,185,129,0.12)"},
  metal:     {emoji:"🥫",color:"#9CA3AF",bin:"Grey Recycling Bin",    bg:"rgba(156,163,175,0.12)"},
  paper:     {emoji:"📦",color:"#F59E0B",bin:"Yellow Paper Bin",      bg:"rgba(245,158,11,0.12)"},
  organic:   {emoji:"🍌",color:"#84CC16",bin:"Brown Compost Bin",     bg:"rgba(132,204,22,0.12)"},
  electronic:{emoji:"💻",color:"#a855f7",bin:"E-Waste Drop-off",      bg:"rgba(168,85,247,0.12)"},
  hazardous: {emoji:"☣️",color:"#EF4444",bin:"Hazardous Facility",    bg:"rgba(239,68,68,0.12)"},
  textile:   {emoji:"👕",color:"#EC4899",bin:"Textile Donation",      bg:"rgba(236,72,153,0.12)"},
  general:   {emoji:"🗑️",color:"#6B7280",bin:"Black General Bin",     bg:"rgba(107,114,128,0.12)"},
};

let currentUser = null;
let currentFile = null;

// ── LOGIN ────────────────────────────────────────────────────────────────────
async function init(){
  const res  = await fetch('/api/me');
  const data = await res.json();
  if(data.logged_in){
    currentUser = data.user;
    hideHeroAndLogin();
    updateNavUser();
    loadHistory();
  } else {
    // Show hero section, hide app
    document.getElementById('heroSection').style.display = 'block';
    document.getElementById('mainApp').style.display = 'none';
    document.getElementById('mainFooter').style.display = 'none';
    document.getElementById('loginScreen').style.display = 'none';
    initHeroScroll();
  }
}

document.getElementById('loginBtn').addEventListener('click', doLogin);
document.getElementById('loginInput').addEventListener('keydown', e => { if(e.key==='Enter') document.getElementById('passwordInput').focus(); });
document.getElementById('passwordInput').addEventListener('keydown', e => { if(e.key==='Enter') doLogin(); });

async function doLogin(){
  const username = document.getElementById('loginInput').value.trim();
  const password = document.getElementById('passwordInput').value.trim();
  document.getElementById('loginError').textContent = '';
  if(!username){ document.getElementById('loginError').textContent = 'Enter a username'; return; }
  if(!password){ document.getElementById('loginError').textContent = 'Enter a password'; return; }

  const res  = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({username, password}) });
  const data = await res.json();
  if(data.error){ document.getElementById('loginError').textContent = data.error; return; }

  currentUser = data.user;
  hideLogin();
  updateNavUser();
  loadHistory();

  if(data.is_new_user) showBadgeToast({emoji:'🌱', name:'Welcome!', desc:'Account created. Start scanning waste!'});
}

function hideLogin(){ document.getElementById('loginScreen').style.display='none'; }

function hideHeroAndLogin(){
  document.getElementById('loginScreen').style.display='none';
  document.getElementById('heroSection').style.display='none';
  document.getElementById('mainApp').style.display='block';
  document.getElementById('mainFooter').style.display='block';
}

document.getElementById('logoutBtn').addEventListener('click', async()=>{
  await fetch('/api/logout', {method:'POST'});
  location.reload();
});

function updateNavUser(){
  if(!currentUser) return;
  const initials = currentUser.display_name.slice(0,2).toUpperCase();
  document.getElementById('navAvatar').textContent  = initials;
  document.getElementById('navName').textContent    = currentUser.display_name;
  document.getElementById('navPts').textContent     = currentUser.points + ' pts';
  // Profile tab
  document.getElementById('profileAvatar').textContent = initials;
  document.getElementById('profileName').textContent   = currentUser.display_name;
  const rank = currentUser.rank;
  document.getElementById('profileRank').textContent   = rank.emoji + ' ' + rank.title;
  document.getElementById('profileRank').style.color   = rank.color;
  document.getElementById('profileRank').style.background = rank.color + '18';
  document.getElementById('statPts').textContent    = currentUser.points;
  document.getElementById('statScans').textContent  = currentUser.total_scans;
  document.getElementById('statStreak').textContent = currentUser.streak;
  document.getElementById('statBadges').textContent = currentUser.badges.length;
  document.getElementById('statBio').textContent    = currentUser.bio_count;
  document.getElementById('statNonBio').textContent = currentUser.nonbio_count;
}

// ── TABS ─────────────────────────────────────────────────────────────────────
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

function switchTab(tab){
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab===tab));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id==='tab-'+tab));
  document.querySelectorAll('.page').forEach(p => { if(p.id!=='tab-'+tab) p.classList.add('hidden'); else p.classList.remove('hidden'); });
  if(tab==='leaderboard') loadLeaderboard();
  if(tab==='profile') loadBadges();
}

// ── UPLOAD ───────────────────────────────────────────────────────────────────
const zone = document.getElementById('uploadZone');
const fi   = document.getElementById('fileInput');

zone.addEventListener('dragover', e=>{e.preventDefault();zone.classList.add('drag')});
zone.addEventListener('dragleave',()=>zone.classList.remove('drag'));
zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('drag');const f=e.dataTransfer.files[0];if(f&&f.type.startsWith('image/'))setFile(f)});
zone.addEventListener('click',()=>fi.click());
fi.addEventListener('change',e=>{if(e.target.files[0])setFile(e.target.files[0])});

function setFile(f){
  currentFile=f;
  document.getElementById('previewImg').src=URL.createObjectURL(f);
  document.getElementById('previewName').textContent=f.name;
  document.getElementById('previewMeta').textContent=`${(f.size/1024).toFixed(1)} KB`;
  show('previewPanel');
  ['spinnerPanel','errBox','heroPanel','decompPanel','confPanel','binPanel','tipsPanel','top3Panel'].forEach(hide);
}

// ── CLASSIFY ─────────────────────────────────────────────────────────────────
document.getElementById('classifyBtn').addEventListener('click', async()=>{
  if(!currentFile) return;
  hide('previewPanel');hide('errBox');
  ['heroPanel','decompPanel','confPanel','binPanel','tipsPanel','top3Panel'].forEach(hide);
  show('spinnerPanel');

  const fd=new FormData();fd.append('file',currentFile);
  try{
    const res=await fetch('/classify',{method:'POST',body:fd});
    const data=await res.json();
    hide('spinnerPanel');
    if(data.error){showErr(data.error);show('previewPanel');return;}
    showResult(data);
    // Update user state from server response
    currentUser.points      = data.total_points;
    currentUser.total_scans++;
    currentUser.streak      = data.streak ?? currentUser.streak;
    if(data.biodegradable) currentUser.bio_count++;
    else currentUser.nonbio_count++;
    if(!currentUser.categories_scanned.includes(data.waste_category))
      currentUser.categories_scanned.push(data.waste_category);
    // Refresh badges count from server after scan
    fetch('/api/me').then(r=>r.json()).then(me=>{ if(me.logged_in){ currentUser.badges = me.user.badges; updateNavUser(); } });
    updateNavUser();
    loadHistory();
    // New badges
    if(data.new_badges && data.new_badges.length){
      data.new_badges.forEach(b => showBadgeToast(b));
    }
  }catch(e){
    hide('spinnerPanel');showErr('Connection error. Is app.py running?');show('previewPanel');
  }
});

function showResult(d){
  const cat  = CATS[d.waste_category]||CATS.general;
  const conf = d.confidence||0;
  const bio  = d.biodegradable;

  // Hero
  document.getElementById('heroEmoji').textContent = cat.emoji;
  document.getElementById('heroName').textContent  = d.object_name||'Unknown';
  document.getElementById('heroPanel').style.borderColor = cat.color+'55';
  document.getElementById('bioBadgeYes').classList.toggle('hidden',!bio);
  document.getElementById('bioBadgeNo' ).classList.toggle('hidden', bio);
  const ptsEl = document.getElementById('ptsPopup');
  ptsEl.textContent = '+'+d.points_earned+' pts';
  ptsEl.classList.remove('hidden');
  show('heroPanel');

  // Decomp
  document.getElementById('decompTime').textContent = d.decomposition_time||'—';
  document.getElementById('decompTime').style.color = bio?'#00ff88':'#ff4d6d';
  document.getElementById('ecoImpact').textContent  = d.eco_impact||'—';
  show('decompPanel');

  // Confidence
  document.getElementById('confNum').textContent = conf+'%';
  document.getElementById('confNum').style.color = cat.color;
  document.getElementById('confTag').textContent = conf>=85?'HIGH':conf>=60?'MODERATE':'LOW';
  show('confPanel');
  setTimeout(()=>{const f=document.getElementById('confFill');f.style.width=conf+'%';f.style.background=cat.color;},80);

  // Bin
  document.getElementById('binChip').innerHTML=`<div class="bin-chip" style="background:${cat.bg};color:${cat.color}">${cat.emoji} ${d.correct_bin||cat.bin}</div>`;
  document.getElementById('disposalText').textContent = d.disposal_method||'—';
  document.getElementById('recyclingTip').textContent = d.recycling_tip||'—';
  show('binPanel');

  // Tips
  document.getElementById('tipsList').innerHTML=(d.tips||[]).map(t=>`<li>${t}</li>`).join('');
  show('tipsPanel');

  // Top3
  document.getElementById('top3List').innerHTML=(d.top3||[]).map(item=>{
    const c=CATS[item.key]||CATS.general;
    return `<div class="top3-row"><span>${c.emoji}</span><div class="top3-track"><div class="top3-fill" data-p="${item.pct}" style="background:${c.color}"></div></div><span class="top3-pct">${item.pct}%</span></div>`;
  }).join('');
  show('top3Panel');
  setTimeout(()=>document.querySelectorAll('.top3-fill').forEach(el=>{el.style.width=el.dataset.p+'%'}),120);

  document.getElementById('heroPanel').scrollIntoView({behavior:'smooth',block:'start'});
}

// ── HISTORY ──────────────────────────────────────────────────────────────────
async function loadHistory(){
  try{
    const items = await (await fetch('/api/history')).json();
    const list = document.getElementById('histList');
    if(!items.length){
      list.innerHTML = '<div class="empty-msg">No scans yet</div>';
      return;
    }
    
    list.innerHTML = items.map(item => {
      const cat = CATS[item.waste_category] || CATS.general;
      const bioLbl = item.biodegradable ? '🌿 Bio' : '🚫 Non-Bio';
      // Added an <img> tag to show the stored file
      return `
        <div class="hist-item" style="grid-template-columns: 60px 1fr auto;">
          <img src="${item.image_url || ''}" 
               style="width:50px; height:50px; border-radius:6px; object-fit:cover; border:1px solid var(--border);" 
               onerror="this.style.display='none'">
          <div>
            <div class="hist-name">${cat.emoji} ${item.object_name}</div>
            <div class="hist-meta">${bioLbl} · ⏳ ${item.decomposition_time}</div>
          </div>
          <div style="text-align:right">
            <div class="hist-pts">+${item.points_earned} pts</div>
            <div class="hist-time">${item.time}</div>
          </div>
        </div>`;
    }).join('');
  } catch(e) {
    console.error("History load error", e);
  }
}

// ── LEADERBOARD ───────────────────────────────────────────────────────────────
async function loadLeaderboard(){
  const tbl=document.getElementById('lbTable');
  tbl.innerHTML='<div class="empty-msg">Loading...</div>';
  try{
    const board=await (await fetch('/api/leaderboard')).json();
    if(!board.length){tbl.innerHTML='<div class="empty-msg">No players yet — be the first!</div>';return;}
    tbl.innerHTML=board.map(entry=>{
      const isMe=currentUser&&entry.username===currentUser.username;
      const posClass=entry.position===1?'gold':entry.position===2?'silver':entry.position===3?'bronze':'';
      const posMedal=entry.position===1?'🥇':entry.position===2?'🥈':entry.position===3?'🥉':entry.position;
      return `<div class="lb-row${isMe?' me':''}">
        <div class="lb-pos ${posClass}">${posMedal}</div>
        <div class="lb-user">
          <div class="lb-uname">${entry.rank.emoji} ${entry.display_name}${isMe?' (you)':''}</div>
          <div class="lb-umeta">${entry.total_scans} scans · 🔥${entry.streak} streak · 🏅${entry.badges_count} badges</div>
        </div>
        <div class="lb-right">
          <div class="lb-pts">${entry.points}</div>
          <div class="lb-rank-badge" style="color:${entry.rank.color}">${entry.rank.title}</div>
        </div>
      </div>`;
    }).join('');
  }catch(e){tbl.innerHTML='<div class="empty-msg">Error loading leaderboard</div>';}
}

document.getElementById('refreshLbBtn').addEventListener('click', loadLeaderboard);

// ── BADGES ────────────────────────────────────────────────────────────────────
async function loadBadges(){
  try{
    const badges=await (await fetch('/api/badges')).json();
    document.getElementById('badgesGrid').innerHTML=badges.map(b=>`
      <div class="badge-card${b.earned?' earned':''}">
        <span class="badge-emoji">${b.emoji}</span>
        <div class="badge-name">${b.name}</div>
        <div class="badge-desc">${b.desc}</div>
      </div>`).join('');
  }catch(e){}
}

// ── BADGE TOAST ───────────────────────────────────────────────────────────────
function showBadgeToast(badge){
  const toast=document.getElementById('badgeToast');
  const el=document.createElement('div');
  el.className='badge-toast-item';
  el.innerHTML=`<span class="badge-toast-emoji">${badge.emoji}</span>
    <div><div class="badge-toast-title">🎉 Badge Unlocked!</div>
         <div style="font-weight:700">${badge.name}</div></div>`;
  toast.appendChild(el);
  setTimeout(()=>el.remove(), 4200);
}

// ── UTILS ─────────────────────────────────────────────────────────────────────
function show(id){const el=document.getElementById(id);if(el){el.classList.remove('hidden');el.style.display=''}}
function hide(id){const el=document.getElementById(id);if(el)el.classList.add('hidden')}
function showErr(msg){document.getElementById('errText').textContent=msg;show('errBox')}

// ── INIT ─────────────────────────────────────────────────────────────────────
init();

// ── CAMERA ────────────────────────────────────────────────────────────────────
let cameraStream = null;

document.getElementById('openCamBtn').addEventListener('click', async () => {
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
    });
    const video = document.getElementById('cameraPreview');
    video.srcObject = cameraStream;
    video.style.display = 'block';
    document.getElementById('camStatus').style.display = 'inline-flex';
    document.getElementById('openCamBtn').classList.add('hidden');
    document.getElementById('snapBtn').classList.remove('hidden');
    document.getElementById('closeCamBtn').classList.remove('hidden');
  } catch(e) {
    alert('Camera access denied or not available: ' + e.message);
  }
});

document.getElementById('snapBtn').addEventListener('click', () => {
  const video = document.getElementById('cameraPreview');
  const canvas = document.getElementById('cameraCaptureCanvas');
  canvas.width  = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0);
  canvas.toBlob(blob => {
    const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' });
    setFile(file);
    stopCamera();
  }, 'image/jpeg', 0.92);
});

document.getElementById('closeCamBtn').addEventListener('click', stopCamera);

function stopCamera() {
  if(cameraStream) {
    cameraStream.getTracks().forEach(t => t.stop());
    cameraStream = null;
  }
  const video = document.getElementById('cameraPreview');
  video.srcObject = null;
  video.style.display = 'none';
  document.getElementById('camStatus').style.display = 'none';
  document.getElementById('openCamBtn').classList.remove('hidden');
  document.getElementById('snapBtn').classList.add('hidden');
  document.getElementById('closeCamBtn').classList.add('hidden');
}


// ══════════════════════════════════════════════════════════════
// SCROLL EXPAND MEDIA HERO
// ══════════════════════════════════════════════════════════════

function initHeroScroll() {
  const bgEl       = document.getElementById('sxmBg');
  const wordLeft   = document.getElementById('sxmWordLeft');
  const wordRight  = document.getElementById('sxmWordRight');
  const cardWrap   = document.getElementById('sxmCardWrap');
  const overlay    = document.getElementById('sxmOverlay');
  const labelLeft  = document.getElementById('sxmLabelLeft');
  const labelRight = document.getElementById('sxmLabelRight');
  const content    = document.getElementById('sxmContent');
  const ctaBtn     = document.getElementById('heroCta');

  if (!cardWrap) return;

  let scrollProgress  = 0;
  let fullyExpanded   = false;
  let touchStartY     = 0;
  const isMobile      = window.innerWidth < 768;

  // Initial card size
  const startW = isMobile ? 280 : 320;
  const startH = isMobile ? 360 : 420;
  const extraW = isMobile ? 600 : 1150;
  const extraH = isMobile ? 180 : 380;

  function applyProgress(p) {
    // Card expands
    const w = startW + p * extraW;
    const h = startH + p * extraH;
    cardWrap.style.width  = Math.min(w, window.innerWidth * 0.97) + 'px';
    cardWrap.style.height = Math.min(h, window.innerHeight * 0.9) + 'px';
    cardWrap.style.borderRadius = (20 - p * 20) + 'px';

    // Overlay fades
    if (overlay) overlay.style.opacity = Math.max(0, 0.45 - p * 0.45);

    // Background fades
    if (bgEl) bgEl.style.opacity = Math.max(0, 1 - p * 1.2);

    // Words slide apart
    const tx = p * (isMobile ? 42 : 38);
    if (wordLeft)  wordLeft.style.transform  = `translateX(-${tx}vw)`;
    if (wordRight) wordRight.style.transform = `translateX(${tx}vw)`;
    // words fade out faster
    const wordOp = Math.max(0, 1 - p * 2.2);
    if (wordLeft)  wordLeft.style.opacity  = wordOp;
    if (wordRight) wordRight.style.opacity = wordOp;

    // Labels slide apart
    const lx = p * (isMobile ? 35 : 25);
    if (labelLeft)  labelLeft.style.transform  = `translateX(-${lx}vw)`;
    if (labelRight) labelRight.style.transform = `translateX(${lx}vw)`;
    const labelOp = Math.max(0, 1 - p * 2.5);
    if (labelLeft)  labelLeft.style.opacity  = labelOp;
    if (labelRight) labelRight.style.opacity = labelOp;

    // Content appears when fully expanded
    if (p >= 1 && content) {
      content.classList.add('visible');
    } else if (p < 0.85 && content) {
      content.classList.remove('visible');
    }
  }

  // Set initial state
  applyProgress(0);

  // ── Wheel handler ──
  function onWheel(e) {
    if (fullyExpanded) {
      // Allow normal scroll once expanded
      if (e.deltaY < 0 && window.scrollY <= 2) {
        // Scrolling back up at top — collapse
        fullyExpanded = false;
        scrollProgress = 0.98;
        e.preventDefault();
      }
      return;
    }
    e.preventDefault();
    const delta = e.deltaY * 0.001;
    scrollProgress = Math.min(1, Math.max(0, scrollProgress + delta));
    applyProgress(scrollProgress);
    if (scrollProgress >= 1) fullyExpanded = true;
  }

  // ── Touch handlers ──
  function onTouchStart(e) {
    touchStartY = e.touches[0].clientY;
  }
  function onTouchMove(e) {
    if (!touchStartY) return;
    const deltaY = touchStartY - e.touches[0].clientY;

    if (fullyExpanded) {
      if (deltaY < -20 && window.scrollY <= 2) {
        fullyExpanded = false;
        scrollProgress = 0.98;
        e.preventDefault();
      }
      touchStartY = e.touches[0].clientY;
      return;
    }
    e.preventDefault();
    const factor = deltaY < 0 ? 0.009 : 0.006;
    scrollProgress = Math.min(1, Math.max(0, scrollProgress + deltaY * factor));
    applyProgress(scrollProgress);
    if (scrollProgress >= 1) fullyExpanded = true;
    touchStartY = e.touches[0].clientY;
  }
  function onTouchEnd() { touchStartY = 0; }

  // Lock scroll position while animating
  function onScroll() {
    if (!fullyExpanded) window.scrollTo(0, 0);
  }

  window.addEventListener('wheel',      onWheel,      { passive: false });
  window.addEventListener('scroll',     onScroll,     { passive: true  });
  window.addEventListener('touchstart', onTouchStart, { passive: true  });
  window.addEventListener('touchmove',  onTouchMove,  { passive: false });
  window.addEventListener('touchend',   onTouchEnd,   { passive: true  });

  // CTA button → show login
  if (ctaBtn) {
    ctaBtn.addEventListener('click', () => {
      document.getElementById('loginScreen').style.display = 'flex';
    });
  }
}
