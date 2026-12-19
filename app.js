// 위스키 시음 노트 — 주인장 노트(notes.json) + 방문자 노트(Firebase Firestore)
const $ = s => document.querySelector(s);
const CATS = ['싱글몰트', '싱글 그레인', '블렌디드 몰트', '블렌디드', '버번', '라이', '기타'];
const AX = [['fruit', '과일'], ['floral', '꽃·풀'], ['sweet', '단맛'], ['spice', '스파이스'], ['oak', '오크'], ['peat', '피트']];
const F = ['name', 'en', 'dist', 'cat', 'region', 'bottler', 'age', 'abv', 'cask', 'date', 'nose', 'palate', 'finish', 'comment', 'author'];
const OWNER_HASH = '3dfd2d0b4895e91f4136fd413df5e7ef294d5ec883716e432496730c2ff05cbf';
const firebaseConfig = {
  apiKey: 'AIzaSyABXe1I9DuEw0AVq-SKYM-bEtsvllp1QNU',
  authDomain: 'whiskeydram-notes.firebaseapp.com',
  projectId: 'whiskeydram-notes',
  storageBucket: 'whiskeydram-notes.firebasestorage.app',
  messagingSenderId: '651216811262',
  appId: '1:651216811262:web:3125c53c5d669835ffe1af'
};

let ownerNotes = [], guestNotes = [], cat = '전체', src = 'all', q = '', sort = 'date', openId = null, editId = null, armed = false;
let fb = null, user = null, isOwner = false, banned = new Map(), resubscribe = null;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TIERS = [[10, '인생 위스키'], [9, '탁월'], [8, '매우 좋음'], [7, '좋음'], [6, '무난, 아쉬움'], [5, '실망'], [4, '한 모금이 한계'], [3, '삼키기 힘듦'], [2, '코에서 거부'], [1, '마실 수 없음']];
const tierOf = v => { if (v == null || v === '') return null; v = +v; return TIERS.find(t => v >= t[0]) || TIERS[TIERS.length - 1]; };
const fmtS = v => v == null || v === '' ? '–' : (+v).toFixed(2);
const fmtDate = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${y}.${m}.${d}`; };
const ageTxt = a => a && (/^\d+$/.test(a) ? a + '년' : a);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const all = () => [...ownerNotes, ...guestNotes.filter(n => !banned.has(n.uid))];

function radar(v, size, lab) {
  const n = AX.length, c = size / 2, r = size / 2 - (lab ? 30 : 6);
  const pt = (i, k) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [(c + r * k * Math.cos(a)).toFixed(1), (c + r * k * Math.sin(a)).toFixed(1)]; };
  let s = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="플레이버 그래프">`;
  for (let g = 1; g <= 5; g++) s += `<polygon points="${AX.map((_, i) => pt(i, g / 5).join(',')).join(' ')}" fill="none" stroke="var(--line)" stroke-width="1"/>`;
  AX.forEach((_, i) => { const [x, y] = pt(i, 1); s += `<line x1="${c}" y1="${c}" x2="${x}" y2="${y}" stroke="var(--line)"/>`; });
  const vals = AX.map(([k]) => Math.max(0, Math.min(5, +((v || {})[k]) || 0)) / 5);
  s += `<polygon points="${vals.map((k, i) => pt(i, k).join(',')).join(' ')}" fill="var(--amb)" fill-opacity=".45" stroke="var(--amb)" stroke-width="2" stroke-linejoin="round"/>`;
  if (lab) AX.forEach(([, l], i) => { const [x, y] = pt(i, 1.2); s += `<text x="${x}" y="${+y + 4}" text-anchor="middle" font-size="12" fill="var(--mut)">${l}</text>`; });
  return s + '</svg>';
}

// ---------- 목록 ----------
$('#chips').innerHTML = ['전체', ...CATS].map(c => `<button type="button" data-c="${c}" aria-pressed="${c === '전체'}">${c}</button>`).join('');
$('#f-cat').innerHTML = CATS.map(c => `<option>${c}</option>`).join('');
$('#sliders').innerHTML = AX.map(([k, l]) => `<label class="sl"><span>${l}</span><input type="range" id="f-${k}" min="0" max="5" step="1" value="0"><output id="o-${k}">0</output></label>`).join('');

function inSrc(n) {
  if (src === 'owner') return !n.guest;
  if (src === 'guest') return !!n.guest;
  if (src === 'mine') return !!(n.guest && user && n.uid === user.uid);
  return true;
}
function drawTiers(list) {
  const c = {}; list.forEach(n => { const t = tierOf(n.score); if (t) c[t[0]] = (c[t[0]] || 0) + 1; });
  const m = Math.max(1, ...Object.values(c));
  document.querySelectorAll('#rub li').forEach(li => { const k = +li.dataset.t, n = c[k] || 0; li.querySelector('i').style.width = (n / m * 100) + '%'; li.querySelector('em').textContent = n ? n + '잔' : ''; });
}
function stats() {
  const list = all().filter(inSrc);
  $('#stN').textContent = list.length;
  const sc = ownerNotes.filter(n => n.score != null && n.score !== '');
  $('#stAvg').textContent = sc.length ? (sc.reduce((a, n) => a + (+n.score), 0) / sc.length).toFixed(2) : '–';
  const top = [...sc].sort((a, b) => b.score - a.score)[0];
  $('#stTop').textContent = top ? `${fmtS(top.score)} · ${top.name}` : '–';
  drawTiers(ownerNotes);
}
function visible() {
  const s = q.toLowerCase();
  let r = all().filter(n => inSrc(n) && (cat === '전체' || n.cat === cat) && (!s || [n.name, n.en, n.dist, n.region, n.bottler, n.cask, n.nose, n.palate, n.finish, n.comment, n.author].join(' ').toLowerCase().includes(s)));
  if (sort === 'score') r.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  else if (sort === 'name') r.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
  else r.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.created || 0) - (a.created || 0));
  return r;
}
const byLine = n => n.guest ? `<span class="by">${esc(n.author || '방문자')}</span>` : '<span class="by">주인장</span>';
let whoBase = '';
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 4000); }
function render() {
  if (isOwner) { const w = guestNotes.filter(n => !n.approved).length; $('#who').textContent = whoBase + (w ? ` · 승인 대기 ${w}개` : ''); }
  stats();
  const r = visible();
  $('#empty').hidden = r.length > 0;
  $('#list').innerHTML = r.map(n => {
    const sub = [n.dist, ageTxt(n.age), n.abv && n.abv + '%'].filter(Boolean).map(esc).join(' · ');
    const memo = n.comment || n.palate || n.nose || '';
    const open = n.guest ? `<button type="button" class="card" data-id="${esc(n.id)}">` : `<a class="card" href="w/${encodeURIComponent(n.slug)}/">`;
    return `${open}
      <div><h3>${esc(n.name)}</h3><div class="sub">${sub}</div><div class="sc">${esc(fmtS(n.score))}<small> /10</small></div><div class="tier">${esc(tierOf(n.score)?.[1] || '')}</div></div>
      <div>${radar(n.flavor, 92, false)}</div>
      ${memo ? `<p class="note">${esc(memo)}</p>` : ''}
      <div class="meta">${byLine(n)}${n.guest && !n.approved ? '<span class="pill wait">승인 대기</span>' : ''}${[n.cat, n.cask, fmtDate(n.date)].filter(Boolean).map(x => `<span class="pill">${esc(x)}</span>`).join('')}</div>
    ${n.guest ? '</button>' : '</a>'}`;
  }).join('');
}
const canEdit = n => n && n.guest && user && n.uid === user.uid;
const canDelete = n => n && n.guest && user && (n.uid === user.uid || isOwner);

function openView(id, push) {
  const n = all().find(x => x.id === id); if (!n) return;
  openId = id;
  const facts = [n.cat, n.dist, n.region, n.bottler, ageTxt(n.age), n.abv && n.abv + '%', n.cask, n.color, fmtDate(n.date)].filter(Boolean);
  const sec = [['향 (Nose)', n.nose], ['맛 (Palate)', n.palate], ['피니시 (Finish)', n.finish], ['한줄평·코멘트', n.comment]].filter(x => x[1]);
  const canBan = n.guest && isOwner && user && n.uid !== user.uid;
  const canApprove = n.guest && isOwner;
  const acts = canEdit(n) || canDelete(n) ? `<div class="acts"><div>${canDelete(n) ? '<button type="button" class="danger" id="vdel">삭제</button>' : ''}${canBan ? ' <button type="button" class="danger" id="vban">작성자 차단</button>' : ''}</div><div>${canApprove ? (n.approved ? '<button type="button" id="vunapp">승인 취소</button> ' : '<button type="button" class="pri" id="vapp">승인</button> ') : ''}${canEdit(n) ? '<button type="button" class="pri" id="edit">수정</button>' : ''}</div></div>` : '';
  const waitMsg = n.guest && !n.approved ? `<p class="waitmsg">${isOwner ? '아직 승인하지 않은 노트예요. 승인하면 모두에게 보여요.' : '주인장이 확인하면 모두에게 보여요. 지금은 나와 주인장만 볼 수 있어요.'}</p>` : '';
  $('#view').innerHTML = `<div class="sh"><span>${byLine(n)}</span><button type="button" class="x">닫기</button></div>
    <div class="vhead"><div><h2 id="ovT">${esc(n.name)}</h2>${n.guest && n.en ? `<p style="margin:4px 0 0;color:var(--mut)">${esc(n.en)}</p>` : ''}<div class="facts">${facts.map(f => `<span class="pill">${esc(f)}</span>`).join('')}</div></div><div><div class="sc">${esc(fmtS(n.score))}</div><div class="tier" style="text-align:end">${esc(tierOf(n.score)?.[1] || '')}</div></div></div>
    <div class="vbody"><div>${sec.length ? sec.map(([h, t]) => `<h4>${h}</h4><p>${esc(t)}</p>`).join('') : '<p style="color:var(--mut)">아직 적은 메모가 없어요.</p>'}</div><div>${radar(n.flavor, 240, true)}</div></div>
    <p><a class="wbl" href="https://www.whiskybase.com/search?q=${encodeURIComponent(n.en || n.name)}" target="_blank" rel="noopener">Whiskybase에서 찾기 ↗</a></p>
    ${waitMsg}${acts}<p id="verr" style="color:var(--acc)"></p>`;
  armed = false;
  $('#view').hidden = false; $('#form').hidden = true; $('#ov').hidden = false; document.body.style.overflow = 'hidden';
  if (push !== false && location.hash !== '#' + id) history.pushState(null, '', '#' + id);
}
function openBans() {
  const rows = [...banned.entries()].map(([uid, b]) => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)"><span>${esc(b.author || '(이름 없음)')}</span><button type="button" data-unban="${esc(uid)}">차단 해제</button></li>`).join('');
  $('#view').innerHTML = `<div class="sh"><span>차단한 방문자</span><button type="button" class="x">닫기</button></div>
  <h2 id="ovT">차단 목록</h2><p style="color:var(--mut)">차단한 사람은 새 노트를 쓸 수 없고, 쓴 노트도 사이트에서 보이지 않아요. 해제하면 다시 보여요.</p>
  ${rows ? `<ul style="list-style:none;padding:0;margin:0">${rows}</ul>` : '<p>차단한 방문자가 없어요.</p>'}<p id="verr" style="color:var(--acc)"></p>`;
  openId = null; $('#view').hidden = false; $('#form').hidden = true; $('#ov').hidden = false; document.body.style.overflow = 'hidden';
}
$('#bans').addEventListener('click', openBans);

function close() {
  $('#ov').hidden = true; openId = null; editId = null; document.body.style.overflow = '';
  if (location.hash) history.pushState(null, '', location.pathname + location.search);
}

// ---------- 작성 폼 ----------
function flavFromForm() { const o = {}; AX.forEach(([k]) => o[k] = +$('#f-' + k).value); return o; }
function drawFormRadar() { AX.forEach(([k]) => $('#o-' + k).textContent = $('#f-' + k).value); $('#fRadar').innerHTML = radar(flavFromForm(), 200, true); }
function showTier() { const t = tierOf($('#f-scoren').value); $('#fTier').textContent = t ? `${t[0] === 10 ? '10점' : t[0] + '점대'} · ${t[1]}` : ''; }
function nickDefault() {
  try { const v = localStorage.getItem('wd-nick'); if (v) return v; } catch (e) { }
  return (user?.displayName || '').slice(0, 30);
}
function openEdit(id) {
  const n = id ? guestNotes.find(x => x.id === id) : null;
  if (id && !canEdit(n)) return;
  editId = id || null; armed = false;
  $('#fT').textContent = id ? '노트 수정' : '새 시음 노트';
  F.forEach(k => $('#f-' + k).value = n ? (n[k] ?? '') : '');
  if (!n) { $('#f-cat').value = CATS[0]; $('#f-date').value = today(); }
  $('#f-author').value = n ? n.author : nickDefault();
  AX.forEach(([k]) => $('#f-' + k).value = n?.flavor?.[k] ?? 0);
  const s = n?.score ?? 7; $('#f-score').value = s; $('#f-scoren').value = s;
  drawFormRadar(); showTier();
  $('#del').hidden = !id; $('#del').textContent = '삭제'; $('#del').classList.remove('arm');
  $('#err').textContent = '';
  $('#view').hidden = true; $('#form').hidden = false; $('#ov').hidden = false; document.body.style.overflow = 'hidden';
  setTimeout(() => $('#f-name').focus(), 30);
}
function readForm() {
  const o = {}; F.forEach(k => o[k] = $('#f-' + k).value.trim());
  o.flavor = flavFromForm();
  o.score = Math.round(Math.max(1, Math.min(10, +$('#f-scoren').value || 1)) * 100) / 100;
  return o;
}

// ---------- 이벤트 ----------
$('#ov').addEventListener('click', async e => {
  if (e.target.id === 'ov' || e.target.classList.contains('x')) return close();
  if (e.target.id === 'edit') return openEdit(openId);
  if (e.target.id === 'vapp' || e.target.id === 'vunapp') {
    try { await fb.updateDoc(fb.doc(fb.db, 'notes', openId.slice(2)), { approved: e.target.id === 'vapp' }); }
    catch (err) { $('#verr').textContent = '바꾸지 못했어요: ' + (err?.message || err); }
    return;
  }
  if (e.target.id === 'vban') {
    const n = guestNotes.find(x => x.id === openId); if (!n) return;
    if (!armed) { armed = true; e.target.textContent = `'${n.author}' 차단할까요?`; e.target.classList.add('arm'); return; }
    try { await fb.setDoc(fb.doc(fb.db, 'banned', n.uid), { author: String(n.author || '').slice(0, 30), at: fb.serverTimestamp() }); close(); }
    catch (err) { $('#verr').textContent = '차단하지 못했어요: ' + (err?.message || err); }
    return;
  }
  if (e.target.dataset.unban) {
    try { await fb.deleteDoc(fb.doc(fb.db, 'banned', e.target.dataset.unban)); }
    catch (err) { $('#verr').textContent = '해제하지 못했어요: ' + (err?.message || err); }
    return;
  }
  if (e.target.id === 'vdel') {
    if (!armed) { armed = true; e.target.textContent = '정말 삭제할까요?'; e.target.classList.add('arm'); return; }
    try { await fb.deleteDoc(fb.doc(fb.db, 'notes', openId.slice(2))); close(); }
    catch (err) { $('#verr').textContent = '삭제하지 못했어요: ' + (err?.message || err); }
  }
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#ov').hidden) close(); });
addEventListener('popstate', () => { const h = location.hash.slice(1); if (h && all().some(n => n.id === h)) openView(h, false); else { $('#ov').hidden = true; document.body.style.overflow = ''; } });
$('#list').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) openView(c.dataset.id); });
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; document.querySelectorAll('#chips button').forEach(x => x.setAttribute('aria-pressed', x === b)); render(); });
$('#src').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; src = b.dataset.s; document.querySelectorAll('#src button').forEach(x => x.setAttribute('aria-pressed', x === b)); render(); });
$('#q').addEventListener('input', e => { q = e.target.value; render(); });
$('#sort').addEventListener('change', e => { sort = e.target.value; render(); });
$('#sliders').addEventListener('input', drawFormRadar);
$('#f-score').addEventListener('input', e => { $('#f-scoren').value = e.target.value; showTier(); });
$('#f-scoren').addEventListener('input', e => { $('#f-score').value = e.target.value; showTier(); });
$('#new').addEventListener('click', () => { if (user && banned.has(user.uid)) { alert('이 계정은 노트를 쓸 수 없어요.'); return; } openEdit(null); });
$('#copyUrl').addEventListener('click', async e => { try { await navigator.clipboard.writeText(location.href); e.target.textContent = '복사됨'; } catch (err) { e.target.textContent = location.href; } });

$('#form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!user) { $('#err').textContent = '먼저 구글로 로그인해 주세요.'; return; }
  const o = readForm();
  if (!o.name) { $('#err').textContent = '위스키 이름을 적어 주세요.'; $('#f-name').focus(); return; }
  if (!o.author) { $('#err').textContent = '닉네임을 적어 주세요.'; $('#f-author').focus(); return; }
  try { localStorage.setItem('wd-nick', o.author); } catch (err) { }
  $('#save').disabled = true; $('#save').textContent = '저장 중…';
  try {
    if (editId) {
      const old = guestNotes.find(x => x.id === editId);
      await fb.setDoc(fb.doc(fb.db, 'notes', editId.slice(2)), { ...o, approved: isOwner, uid: user.uid, createdAt: old.createdAt, updatedAt: fb.serverTimestamp() });
    } else {
      await fb.addDoc(fb.collection(fb.db, 'notes'), { ...o, approved: isOwner, uid: user.uid, createdAt: fb.serverTimestamp(), updatedAt: fb.serverTimestamp() });
    }
    close();
    if (!isOwner) toast('저장했어요. 주인장이 확인하면 모두에게 보여요.');
  } catch (err) { $('#err').textContent = '저장하지 못했어요: ' + (err?.message || err); }
  finally { $('#save').disabled = false; $('#save').textContent = '저장'; }
});
$('#del').addEventListener('click', async () => {
  if (!armed) { armed = true; $('#del').textContent = '정말 삭제할까요?'; $('#del').classList.add('arm'); return; }
  try { await fb.deleteDoc(fb.doc(fb.db, 'notes', editId.slice(2))); close(); }
  catch (err) { $('#err').textContent = '삭제하지 못했어요: ' + (err?.message || err); }
});

// 인앱 브라우저 안내
const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|Barcelona|Threads|Line\/|NAVER|DaumApps|everytimeApp|; wv\)/i.test(navigator.userAgent);
if (inApp) $('#inapp').hidden = false;

// ---------- 데이터 ----------
fetch('notes.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(d => {
  ownerNotes = (Array.isArray(d) ? d : []).map(n => ({ ...n, guest: false }));
  $('#msg').textContent = ''; render();
  const h = location.hash.slice(1);
  const own = ownerNotes.find(n => n.id === h);
  if (own) location.replace('w/' + encodeURIComponent(own.slug) + '/');
  else if (h && h !== 'rubric') openView(h, false);
}).catch(err => { $('#msg').textContent = '노트를 불러오지 못했어요 (' + err.message + ').'; });

async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

(async () => {
  try {
    const V = '10.12.2', base = `https://www.gstatic.com/firebasejs/${V}/`;
    const [{ initializeApp }, A, S] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-firestore.js')]);
    const app = initializeApp(firebaseConfig);
    const auth = A.getAuth(app);
    const db = S.getFirestore(app);
    fb = { db, doc: S.doc, setDoc: S.setDoc, updateDoc: S.updateDoc, addDoc: S.addDoc, deleteDoc: S.deleteDoc, collection: S.collection, serverTimestamp: S.serverTimestamp };
    const provider = new A.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    $('#login').disabled = false;
    $('#login').addEventListener('click', async () => {
      if (inApp) { $('#inapp').hidden = false; $('#inapp').scrollIntoView({ block: 'nearest' }); }
      try { await A.signInWithPopup(auth, provider); }
      catch (err) {
        if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') { try { await A.signInWithRedirect(auth, provider); } catch (e2) { alertMsg(e2); } }
        else if (err?.code !== 'auth/popup-closed-by-user' && err?.code !== 'auth/cancelled-popup-request') alertMsg(err);
      }
    });
    $('#logout').addEventListener('click', () => A.signOut(auth));
    A.getRedirectResult(auth).catch(() => { });
    A.onAuthStateChanged(auth, async u => {
      user = u;
      isOwner = !!(u && u.email && u.emailVerified && await sha256(u.email.toLowerCase()) === OWNER_HASH);
      $('#login').hidden = !!u; $('#new').hidden = !u; $('#logout').hidden = !u; $('#who').hidden = !u; $('#mineChip').hidden = !u; $('#bans').hidden = !isOwner;
      $('#who').textContent = u ? (isOwner ? '주인장으로 로그인됨' : `${u.displayName || '방문자'} 님`) : '';
      whoBase = $('#who').textContent;
      if (!u && src === 'mine') { src = 'all'; document.querySelectorAll('#src button').forEach(x => x.setAttribute('aria-pressed', x.dataset.s === 'all')); }
      if (resubscribe) resubscribe();
      render();
      if (openId && !$('#view').hidden) openView(openId, false);
    });
    S.onSnapshot(S.collection(db, 'banned'), snap => {
      banned = new Map(snap.docs.map(d => [d.id, d.data()]));
      render();
      if (!$('#ov').hidden && !$('#view').hidden && $('#ovT')?.textContent === '차단 목록') openBans();
    }, err => console.warn(err));
    const parts = {}; let subs = [];
    const merge = () => {
      const m = new Map();
      Object.values(parts).forEach(arr => arr.forEach(n => m.set(n.id, n)));
      guestNotes = [...m.values()];
      render();
      const h = location.hash.slice(1);
      if (h && !openId && guestNotes.some(n => n.id === h)) openView(h, false);
      else if (openId && !$('#view').hidden && guestNotes.some(n => n.id === openId)) openView(openId, false);
    };
    const listen = (key, q) => subs.push(S.onSnapshot(q, snap => {
      parts[key] = snap.docs.map(d => { const x = d.data(); return { ...x, id: 'u:' + d.id, guest: true, created: x.createdAt?.toMillis?.() ?? Date.now() }; });
      merge();
    }, err => console.warn(key, err)));
    resubscribe = () => {
      subs.forEach(u => u()); subs = []; Object.keys(parts).forEach(k => delete parts[k]);
      const col = S.collection(db, 'notes');
      if (isOwner) listen('all', S.query(col, S.limit(1000)));
      else {
        listen('pub', S.query(col, S.where('approved', '==', true), S.limit(1000)));
        if (user) listen('mine', S.query(col, S.where('uid', '==', user.uid), S.limit(200)));
      }
      merge();
    };
    resubscribe();
  } catch (err) {
    console.warn(err);
    $('#login').textContent = '로그인을 불러오지 못했어요';
  }
})();
function alertMsg(err) {
  const box = $('#inapp'); box.hidden = false;
  box.querySelector('.wrap').firstChild.textContent = '로그인하지 못했어요 (' + (err?.code || err?.message || err) + '). 앱 안의 브라우저라면 다른 브라우저로 열어 주세요. ';
}
