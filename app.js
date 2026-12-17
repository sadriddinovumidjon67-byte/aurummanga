const db = supabase.createClient(AM_CONFIG.url, AM_CONFIG.key);
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me = null, prof = null, urls = {}, Q = '', KIND = '', authMode = 'in';

function toast(m) {
  const t = document.getElementById('toast');
  t.textContent = m; t.style.display = 'block';
  clearTimeout(toast.t); toast.t = setTimeout(() => t.style.display = 'none', 3200);
}
async function sign(paths) {
  const need = [...new Set(paths.filter(p => p && !urls[p]))];
  if (!need.length) return;
  const { data } = await db.storage.from('media').createSignedUrls(need, 7200);
  (data || []).forEach(d => { if (d.signedUrl) urls[d.path] = d.signedUrl; });
}
const img = p => urls[p] || '';
const kindName = k => k === 'manga' ? 'Manga' : 'Manhwa';

const card = m => `<a class="card" href="#/m/${m.id}"><div class="ph"><img loading="lazy" src="${img(m.cover_path)}" alt=""><span class="tag">${kindName(m.kind)}</span></div><b>${esc(m.title)}</b></a>`;

async function loadMe() {
  const { data } = await db.auth.getSession();
  me = data.session?.user || null; prof = null;
  if (me) prof = (await db.from('profiles').select('*').eq('id', me.id).single()).data;
}

async function route() {
  document.body.classList.remove('reading');
  const [p, a] = (location.hash.slice(2) || '').split('/');
  const tab = ['catalog', 'library', 'profile'].includes(p) ? p : p === 'm' ? 'catalog' : p === 'new' ? 'profile' : '';
  document.querySelectorAll('.tabs a').forEach(x => x.classList.toggle('on', x.dataset.t === (p === 'r' ? '-' : tab)));
  window.scrollTo(0, 0);
  if (!me) return authView();
  if (p === 'profile' || p === 'new') return p === 'new' ? newView() : profileView();
  if (!prof?.approved) return app.innerHTML = `<div class="sec"><h2>Tasdiqlash kutilmoqda</h2><p class="dim">Akkauntingiz admin tomonidan tasdiqlangach, barcha asarlar ochiladi.</p></div>`;
  app.innerHTML = '<p class="empty">Yuklanmoqda…</p>';
  try {
    if (p === 'catalog') return await catalogView();
    if (p === 'library') return await libraryView();
    if (p === 'm') return await detailView(a);
    if (p === 'r') return await readView(a);
    await homeView();
  } catch (e) { app.innerHTML = `<p class="empty">Xatolik: ${esc(e.message)}</p>`; }
}

async function allManhwa() {
  const { data, error } = await db.from('manhwa').select('*').order('created_at', { ascending: false }).limit(300);
  if (error) throw error;
  await sign(data.map(m => m.cover_path));
  return data;
}

async function homeView() {
  const list = await allManhwa();
  if (!list.length) return app.innerHTML = '<p class="empty">Hozircha asarlar yo\'q.</p>';
  app.innerHTML = `
    <div class="hero">${list.slice(0, 6).map(m => `<a class="slide" href="#/m/${m.id}"><img src="${img(m.cover_path)}" alt=""><div>${esc(m.title)}</div></a>`).join('')}</div>
    <section class="sec"><div class="sh"><h2>Yangi qo'shilganlar</h2><a href="#/catalog">Barchasi ↗</a></div><div class="row">${list.slice(0, 12).map(card).join('')}</div></section>
    <section class="sec"><div class="sh"><h2>Manhwa</h2></div><div class="row">${list.filter(m => m.kind === 'manhwa').slice(0, 12).map(card).join('') || '<span class="dim">Yo\'q</span>'}</div></section>
    <section class="sec"><div class="sh"><h2>Manga</h2></div><div class="row">${list.filter(m => m.kind === 'manga').slice(0, 12).map(card).join('') || '<span class="dim">Yo\'q</span>'}</div></section>`;
}

async function catalogView() {
  const list = await allManhwa();
  const show = () => {
    const f = list.filter(m => (!KIND || m.kind === KIND) && m.title.toLowerCase().includes(Q.toLowerCase()));
    document.getElementById('g').innerHTML = f.map(card).join('') || '<p class="empty">Hech narsa topilmadi.</p>';
    document.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.dataset.k === KIND));
  };
  app.innerHTML = `<h1>Katalog</h1><div class="chips">${[['', 'Hammasi'], ['manhwa', 'Manhwa'], ['manga', 'Manga']].map(([k, n]) => `<button class="chip" data-k="${k}">${n}</button>`).join('')}</div><div class="grid" id="g" style="margin-top:14px"></div>`;
  app.querySelectorAll('.chip').forEach(c => c.onclick = () => { KIND = c.dataset.k; show(); });
  show();
}

async function detailView(id) {
  const { data: m } = await db.from('manhwa').select('*').eq('id', id).single();
  if (!m) return app.innerHTML = '<p class="empty">Topilmadi.</p>';
  const [{ data: chs }, { data: lib }] = await Promise.all([
    db.from('chapters').select('id,number').eq('manhwa_id', id).order('number'),
    db.from('library').select('*').eq('manhwa_id', id).eq('user_id', me.id).maybeSingle()]);
  await sign([m.cover_path]);
  const canEdit = prof.approved && (m.owner === me.id || prof.role === 'admin') && ['writer', 'admin'].includes(prof.role);
  const first = chs?.[0], cont = lib?.last_chapter || first?.id;
  app.innerHTML = `
    <div class="top"><div class="ph"><img src="${img(m.cover_path)}" alt=""></div>
      <div><h1>${esc(m.title)}</h1><div class="dim">${kindName(m.kind)} · ${chs?.length || 0} bob</div>
      <div class="acts">${cont ? `<button class="pri" onclick="location.hash='#/r/${cont}'">${lib?.last_chapter ? 'Davom etish' : 'O\'qishni boshlash'}</button>` : ''}
      <button id="sv">${lib?.saved ? '✓ Saqlangan' : 'Saqlash'}</button></div></div></div>
    <p class="dim" style="white-space:pre-wrap">${esc(m.description)}</p>
    ${canEdit ? `<div class="sec"><h3 style="margin-bottom:10px">Yangi bob qo'shish</h3><form id="cf"><input name="num" type="number" step="any" min="0" placeholder="Bob raqami" required><input name="files" type="file" accept="image/*" multiple required><button class="pri">Yuklash</button></form><button class="danger" id="del">Asarni o'chirish</button></div>` : ''}
    <section class="sec"><div class="sh"><h2>Boblar</h2></div>${(chs || []).slice().reverse().map(c => `<a class="ch ${c.id === lib?.last_chapter ? 'cur' : ''}" href="#/r/${c.id}"><span>${c.number}-bob</span><span class="dim">›</span></a>`).join('') || '<p class="dim">Boblar hali yo\'q.</p>'}</section>`;
  document.getElementById('sv').onclick = async () => {
    const { error } = await db.from('library').upsert({ user_id: me.id, manhwa_id: id, saved: !lib?.saved, last_chapter: lib?.last_chapter ?? null });
    error ? toast(error.message) : route();
  };
  if (canEdit) {
    document.getElementById('del').onclick = async () => {
      if (!confirm('Asar va barcha boblari o\'chiriladi. Davom etasizmi?')) return;
      const { error } = await db.from('manhwa').delete().eq('id', id);
      error ? toast(error.message) : (toast('O\'chirildi'), location.hash = '#/catalog');
    };
    document.getElementById('cf').onsubmit = async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector('button'), num = f.num.value;
      const files = [...f.files.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      const paths = [];
      try {
        for (let i = 0; i < files.length; i++) {
          btn.disabled = true; btn.textContent = `Yuklanmoqda ${i + 1}/${files.length}`;
          const ext = (files[i].name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          const path = `${id}/${num}/${String(i).padStart(3, '0')}-${Date.now().toString(36)}.${ext}`;
          const { error } = await db.storage.from('media').upload(path, files[i], { contentType: files[i].type });
          if (error) throw error; paths.push(path);
        }
        const { error } = await db.from('chapters').insert({ manhwa_id: id, number: num, pages: paths });
        if (error) throw error;
        toast('Bob qo\'shildi'); route();
      } catch (er) { toast(er.message); btn.disabled = false; btn.textContent = 'Yuklash'; }
    };
  }
}

async function readView(cid) {
  const { data: c } = await db.from('chapters').select('*').eq('id', cid).single();
  if (!c) return app.innerHTML = '<p class="empty">Bob topilmadi.</p>';
  const [{ data: chs }, { data: m }] = await Promise.all([
    db.from('chapters').select('id,number').eq('manhwa_id', c.manhwa_id).order('number'),
    db.from('manhwa').select('title').eq('id', c.manhwa_id).single()]);
  await sign(c.pages);
  document.body.classList.add('reading');
  const i = chs.findIndex(x => x.id === cid), prev = chs[i - 1], next = chs[i + 1];
  const nav = `<div class="bar">${prev ? `<a href="#/r/${prev.id}"><button>‹ Oldingi</button></a>` : ''}<a href="#/m/${c.manhwa_id}"><button>Boblar</button></a>${next ? `<a href="#/r/${next.id}"><button class="pri">Keyingi ›</button></a>` : ''}</div>`;
  app.innerHTML = `<div class="bar"><b>${esc(m?.title)} · ${c.number}-bob</b></div>${nav}<div class="pages">${c.pages.map(p => `<img loading="lazy" src="${img(p)}" alt="">`).join('')}</div>${nav}`;
  db.from('library').upsert({ user_id: me.id, manhwa_id: c.manhwa_id, last_chapter: cid, saved: (await db.from('library').select('saved').eq('manhwa_id', c.manhwa_id).eq('user_id', me.id).maybeSingle()).data?.saved ?? false });
}

async function libraryView() {
  const { data } = await db.from('library').select('saved,last_chapter,manhwa(*)').eq('user_id', me.id);
  const items = (data || []).filter(x => x.manhwa && (x.saved || x.last_chapter)).map(x => x.manhwa);
  await sign(items.map(m => m.cover_path));
  app.innerHTML = `<h1>Kutubxona</h1>` + (items.length ? `<div class="grid" style="margin-top:14px">${items.map(card).join('')}</div>` : `<p class="empty">Saqlagan yoki o'qiyotgan asarlaringiz shu yerda chiqadi.</p>`);
}

function authView() {
  const up = authMode === 'up';
  app.innerHTML = `<div class="auth"><h1>${up ? 'Akkaunt yaratish' : 'Kirish'}</h1><p class="dim" style="margin:0 0 14px">Aurummanga'da o'qish uchun akkaunt kerak.</p>
    <div class="seg" style="margin-bottom:14px"><button data-m="in" class="${up ? '' : 'on'}">Kirish</button><button data-m="up" class="${up ? 'on' : ''}">Ro'yxatdan o'tish</button></div>
    <form id="af">${up ? '<label>Foydalanuvchi nomi<input name="u" maxlength="40" required></label>' : ''}
    <label>Email<input name="e" type="email" autocomplete="email" required></label>
    <label>Parol<input name="p" type="password" minlength="6" autocomplete="${up ? 'new-password' : 'current-password'}" required></label>
    ${up ? '<label>Rolingiz<select name="r"><option value="reader">O\'quvchi</option><option value="writer">Tarjimon / yozuvchi</option></select></label>' : ''}
    <button class="pri">${up ? 'Yaratish' : 'Kirish'}</button></form></div>`;
  app.querySelectorAll('.seg button').forEach(b => b.onclick = () => { authMode = b.dataset.m; authView(); });
  document.getElementById('af').onsubmit = async e => {
    e.preventDefault(); const f = e.target, btn = f.querySelector('button.pri'); btn.disabled = true;
    const r = up ? await db.auth.signUp({ email: f.e.value, password: f.p.value, options: { data: { username: f.u.value, role: f.r.value } } })
                 : await db.auth.signInWithPassword({ email: f.e.value, password: f.p.value });
    btn.disabled = false;
    if (r.error) return toast(r.error.message);
    if (up && !r.data.session) { toast('Emailingizni tasdiqlang, keyin kiring'); authMode = 'in'; return authView(); }
    await loadMe(); route();
  };
}

async function profileView() {
  let extra = '';
  if (!prof.approved) extra = `<div class="note">Akkauntingiz hali tasdiqlanmagan. Admin tasdiqlagach hammasi ochiladi.</div>`;
  const isW = prof.approved && ['writer', 'admin'].includes(prof.role);
  app.innerHTML = `<div class="sec"><h2>${esc(prof.username)}</h2><p class="dim">${esc(me.email)} · ${{ reader: 'O\'quvchi', writer: 'Tarjimon', admin: 'Admin' }[prof.role]}</p>${extra}
    <div class="acts">${isW ? '<button class="pri" onclick="location.hash=\'#/new\'">+ Yangi asar</button>' : ''}<button id="lo">Chiqish</button></div></div><div id="adm"></div>`;
  document.getElementById('lo').onclick = async () => { await db.auth.signOut(); me = prof = null; route(); };
  if (prof.approved && prof.role === 'admin') {
    const { data } = await db.from('profiles').select('*').order('created_at', { ascending: false });
    document.getElementById('adm').innerHTML = `<section class="sec"><h2 style="margin-bottom:8px">Foydalanuvchilar</h2>${(data || []).filter(u => u.id !== me.id).map(u => `<div class="u"><span>${esc(u.username)} <span class="dim">· ${u.role}</span></span><button data-id="${u.id}" data-a="${u.approved}" class="${u.approved ? 'danger' : 'pri'}">${u.approved ? 'Bloklash' : 'Tasdiqlash'}</button></div>`).join('') || '<p class="dim">Yo\'q</p>'}</section>`;
    document.querySelectorAll('#adm button').forEach(b => b.onclick = async () => {
      const { error } = await db.from('profiles').update({ approved: b.dataset.a !== 'true' }).eq('id', b.dataset.id);
      error ? toast(error.message) : profileView();
    });
  }
}

function newView() {
  if (!prof?.approved || !['writer', 'admin'].includes(prof.role)) return location.hash = '#/profile';
  app.innerHTML = `<div class="sec"><h2 style="margin-bottom:12px">Yangi asar</h2><form id="nf"><label>Nomi<input name="t" required></label><label>Tavsif<textarea name="d" rows="4"></textarea></label>
    <label>Turi<select name="k"><option value="manhwa">Manhwa</option><option value="manga">Manga</option></select></label>
    <label>Muqova rasmi<input name="c" type="file" accept="image/*" required></label><button class="pri">Yaratish</button></form></div>`;
  document.getElementById('nf').onsubmit = async e => {
    e.preventDefault(); const f = e.target, btn = f.querySelector('button'); btn.disabled = true;
    try {
      const { data: m, error } = await db.from('manhwa').insert({ title: f.t.value.trim(), description: f.d.value, kind: f.k.value }).select().single();
      if (error) throw error;
      const file = f.c.files[0], ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const path = `${m.id}/cover-${Date.now().toString(36)}.${ext}`;
      const up = await db.storage.from('media').upload(path, file, { contentType: file.type });
      if (up.error) throw up.error;
      await db.from('manhwa').update({ cover_path: path }).eq('id', m.id);
      toast('Yaratildi'); location.hash = '#/m/' + m.id;
    } catch (er) { toast(er.message); btn.disabled = false; }
  };
}

document.getElementById('q').addEventListener('keydown', e => {
  if (e.key === 'Enter') { Q = e.target.value.trim(); KIND = ''; e.target.blur(); location.hash === '#/catalog' ? route() : location.hash = '#/catalog'; }
});
window.addEventListener('hashchange', route);
db.auth.onAuthStateChange(ev => { if (ev === 'SIGNED_OUT') { me = prof = null; } });
loadMe().then(route);
