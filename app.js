const T = {
 uz:{back2:"Orqaga",login:"Kirish",signup:"Ro'yxatdan o'tish",email:"Email",pass:"Parol (kamida 6 belgi)",name:"Ismingiz",who:"Siz kimsiz?",reader:"O'quvchiman",writer:"Yozuvchiman",admin:"Admin",wait:"Akkauntingiz admin tasdig'ini kutyapti.",check:"Tekshirish",out:"Chiqish",catalog:"Katalog",saved:"Saqlanganlar",studio:"Yozuvchi paneli",users:"Foydalanuvchilar",search:"Qidirish...",empty:"Hozircha bo'sh",save:"Saqlash",unsave:"Saqlanganlardan olish",cont:"Davom ettirish",chapter:"Bob",chapters:"Boblar",newm:"Yangi asar qo'shish",title:"Nomi",desc:"Tavsif",type:"Turi",cover:"Muqova rasmi",add:"Qo'shish",newc:"Yangi bob",num:"Bob raqami",pages:"Sahifalar (hamma rasmlarni birdan tanlang)",upload:"Yuklash",uploading:"Yuklanmoqda",del:"O'chirish",sure:"Rostdan o'chirilsinmi?",approve:"Ruxsat berish",block:"Bloklash",prev:"Oldingi",next:"Keyingi",back:"Orqaga",scroll:"Lenta",paged:"Sahifalab",done:"Tayyor",created:"Akkaunt ochildi"},
 ru:{back2:"Назад",login:"Войти",signup:"Регистрация",email:"Эл. почта",pass:"Пароль (минимум 6 знаков)",name:"Ваше имя",who:"Кто вы?",reader:"Я читатель",writer:"Я автор",admin:"Админ",wait:"Ваш аккаунт ждёт одобрения админа.",check:"Проверить",out:"Выйти",catalog:"Каталог",saved:"Избранное",studio:"Панель автора",users:"Пользователи",search:"Поиск...",empty:"Пока пусто",save:"В избранное",unsave:"Убрать из избранного",cont:"Продолжить",chapter:"Глава",chapters:"Главы",newm:"Добавить тайтл",title:"Название",desc:"Описание",type:"Тип",cover:"Обложка",add:"Добавить",newc:"Новая глава",num:"Номер главы",pages:"Страницы (выберите все картинки сразу)",upload:"Загрузить",uploading:"Загрузка",del:"Удалить",sure:"Точно удалить?",approve:"Одобрить",block:"Блокировать",prev:"Назад",next:"Дальше",back:"К тайтлу",scroll:"Лента",paged:"По страницам",done:"Готово",created:"Аккаунт создан"},
 en:{back2:"Back",login:"Log in",signup:"Sign up",email:"Email",pass:"Password (min. 6 characters)",name:"Your name",who:"Who are you?",reader:"I'm a reader",writer:"I'm a writer",admin:"Admin",wait:"Your account is waiting for admin approval.",check:"Check again",out:"Log out",catalog:"Catalog",saved:"Saved",studio:"Writer panel",users:"Users",search:"Search...",empty:"Nothing here yet",save:"Save",unsave:"Remove from saved",cont:"Continue",chapter:"Chapter",chapters:"Chapters",newm:"Add a title",title:"Title",desc:"Description",type:"Type",cover:"Cover image",add:"Add",newc:"New chapter",num:"Chapter number",pages:"Pages (select all images at once)",upload:"Upload",uploading:"Uploading",del:"Delete",sure:"Really delete?",approve:"Approve",block:"Block",prev:"Previous",next:"Next",back:"Back",scroll:"Scroll",paged:"Paged",done:"Done",created:"Account created"}
};
const store = {get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
let lang = store.get("lang") || "uz", me = null;
const t = k => T[lang][k];
const $ = id => document.getElementById(id);
const db = supabase.createClient(AM_CONFIG.url, AM_CONFIG.key);

// DOM yordamchisi: foydalanuvchi matni hech qachon HTML sifatida o'qilmaydi.
function h(tag, props, ...kids){
  const e = document.createElement(tag);
  Object.assign(e, props || {});
  e.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}
function toast(msg){const el=$("toast");el.textContent=msg;el.style.display="block";clearTimeout(toast.id);toast.id=setTimeout(()=>el.style.display="none",4000)}
async function q(promise){const {data,error}=await promise;if(error){toast(error.message);throw error}return data}

async function signed(paths){
  if(!paths.length) return {};
  const data = await q(db.storage.from("media").createSignedUrls(paths, 21600));
  return Object.fromEntries(data.map(d => [d.path, d.signedUrl]));
}
// Rasmni telefonda siqadi: joy va trafik ancha tejaladi.
async function compress(file){
  const img = await createImageBitmap(file);
  const w = Math.min(1000, img.width), scale = w / img.width, full = Math.round(img.height * scale);
  if(full > 16000) throw new Error(file.name + ": rasm juda uzun, bo'laklarga bo'ling");
  const c = h("canvas",{width:w,height:full});
  c.getContext("2d").drawImage(img,0,0,w,full);
  const blob = await new Promise(r => c.toBlob(r,"image/webp",0.78));
  return blob && blob.type === "image/webp" ? blob : new Promise(r => c.toBlob(r,"image/jpeg",0.8));
}
async function put(folder, file){
  const blob = await compress(file);
  const path = `${folder}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
  await q(db.storage.from("media").upload(path, blob, {contentType: blob.type}));
  return path;
}
function form(fields, label, onSubmit){
  const btn = h("button",{className:"gold",type:"submit"},label);
  const f = h("form",{},fields,btn);
  f.onsubmit = async e => {
    e.preventDefault(); btn.disabled = true;
    try{ await onSubmit(f.elements, btn) }catch(err){ toast(err.message) }
    btn.disabled = false; btn.textContent = label;
  };
  return f;
}
const field = (label, props, tag="input") => h("label",{},label,h(tag,props));
const select = (name, options) => h("select",{name}, options.map(([value,text]) => h("option",{value},text)));

function header(){
  const sel = select("lang",[["uz","O'z"],["ru","Ru"],["en","En"]]);
  sel.value = lang; sel.onchange = () => {lang = sel.value; store.set("lang",lang); render()};
  const links = [];
  if(me && me.approved){
    links.push(["#/","catalog"],["#/saved","saved"]);
    if(me.role !== "reader") links.push(["#/studio","studio"]);
    if(me.role === "admin") links.push(["#/users","users"]);
  }
  $("top").replaceChildren(
    h("a",{className:"logo",href:"#/"},"Aurummanga"), sel,
    me ? h("button",{onclick:async()=>{await db.auth.signOut();location.hash="#/";render()}},t("out")) : "",
    links.length ? h("nav",{},links.map(([href,k]) => h("a",{href,className:(location.hash||"#/")===href?"on":""},t(k)))) : "");
}

const swap = (...n) => $("app").replaceChildren(...n);
function welcome(){
  const pick = role => h("button",{className:"gold",onclick:()=>swap(authView(role))},t(role));
  return h("div",{className:"auth stack"}, h("h2",{},t("who")), pick("reader"), pick("writer"),
    h("button",{onclick:()=>swap(authView(null))},t("login")));
}
function authView(role){
  const signup = !!role;
  const fields = [
    signup && field(t("name"),{name:"username",required:true,maxLength:40}),
    field(t("email"),{name:"email",type:"email",required:true}),
    field(t("pass"),{name:"password",type:"password",required:true,minLength:6})];
  return h("div",{className:"auth"},
    h("h2",{},signup ? `${t("signup")}: ${t(role)}` : t("login")),
    form(fields, t(signup?"signup":"login"), async el => {
      const email = el.email.value, password = el.password.value;
      if(signup){
        await q(db.auth.signUp({email,password,options:{data:{username:el.username.value,role}}}));
        toast(t("created"));
      } else await q(db.auth.signInWithPassword({email,password}));
      await render();
    }),
    h("button",{onclick:()=>swap(welcome())},t("back2")));
}

async function catalog(onlySaved){
  let list = await q(db.from("manhwa").select("*").order("created_at",{ascending:false}));
  if(onlySaved){
    const lib = await q(db.from("library").select("manhwa_id").eq("saved",true));
    list = list.filter(m => lib.some(l => l.manhwa_id === m.id));
  }
  const urls = await signed(list.map(m => m.cover_path).filter(Boolean));
  const grid = h("div",{className:"grid"});
  const draw = s => {
    const found = list.filter(m => m.title.toLowerCase().includes(s.toLowerCase()));
    grid.replaceChildren(...(found.length ? found.map(m => h("a",{className:"book",href:"#/m/"+m.id},
      h("img",{className:"cover",src:urls[m.cover_path]||"",alt:"",loading:"lazy"}),
      h("div",{},m.title), h("small",{className:"dim"},m.kind))) : [h("p",{className:"dim"},t("empty"))]));
  };
  draw("");
  return [h("div",{className:"row"},h("input",{placeholder:t("search"),oninput:e=>draw(e.target.value)})), grid];
}

const getChapters = id => q(db.from("chapters").select("*").eq("manhwa_id",id).order("number"));

async function title(id){
  const m = await q(db.from("manhwa").select("*").eq("id",id).single());
  const chs = await getChapters(id);
  const lib = await q(db.from("library").select("*").eq("manhwa_id",id).maybeSingle());
  const urls = await signed(m.cover_path ? [m.cover_path] : []);
  const last = lib && chs.find(c => c.id === lib.last_chapter);
  const save = h("button",{},t(lib && lib.saved ? "unsave" : "save"));
  save.onclick = async () => {
    await q(db.from("library").upsert({user_id:me.id,manhwa_id:id,saved:!(lib&&lib.saved)},{onConflict:"user_id,manhwa_id"}));
    render();
  };
  return [
    h("div",{className:"hero"}, h("img",{className:"cover",src:urls[m.cover_path]||"",alt:""}),
      h("div",{},h("h2",{},m.title),h("p",{className:"dim"},m.description),
        h("div",{className:"row"},save, last && h("button",{className:"gold",onclick:()=>location.hash=`#/r/${id}/${last.id}`},`${t("cont")}: ${last.number}`)))),
    h("h3",{},t("chapters")),
    chs.length ? chs.map(c => h("div",{className:"row item"},h("a",{href:`#/r/${id}/${c.id}`},`${t("chapter")} ${c.number}`))) : h("p",{className:"dim"},t("empty"))];
}

async function reader(mid, cid){
  const m = await q(db.from("manhwa").select("kind").eq("id",mid).single());
  const chs = await getChapters(mid);
  const i = chs.findIndex(c => c.id === cid), ch = chs[i];
  if(!ch) return [h("p",{},t("empty"))];
  await q(db.from("library").upsert({user_id:me.id,manhwa_id:mid,last_chapter:cid},{onConflict:"user_id,manhwa_id"}));
  const urls = await signed(ch.pages);
  const manga = m.kind === "manga";
  let mode = store.get("mode-"+m.kind) || (manga ? "paged" : "scroll"), page = 0;
  const box = h("div",{});
  const go = c => h("button",{disabled:!c,onclick:()=>location.hash=`#/r/${mid}/${c.id}`},t(c===chs[i+1]?"next":"prev"));
  const nav = () => h("div",{className:"bar"},go(chs[i-1]),h("button",{onclick:()=>location.hash="#/m/"+mid},t("back")),go(chs[i+1]));
  function draw(){
    const toggle = h("button",{onclick:()=>{mode=mode==="paged"?"scroll":"paged";store.set("mode-"+m.kind,mode);draw()}},t(mode==="paged"?"scroll":"paged"));
    const top = h("div",{className:"bar"},h("b",{},`${t("chapter")} ${ch.number}`),toggle);
    if(mode === "scroll"){
      box.replaceChildren(top, h("div",{className:"pages"},ch.pages.map(p=>h("img",{src:urls[p],loading:"lazy",alt:""}))), nav());
      return;
    }
    const step = d => {const n=page+d; if(n>=0&&n<ch.pages.length){page=n;draw();scrollTo(0,0)}};
    // Manga o'ngdan chapga o'qiladi: chap tomonni bossangiz keyingi sahifa.
    const img = h("img",{src:urls[ch.pages[page]],alt:"",onclick:e=>{const left=e.offsetX<e.target.clientWidth/2; step(left===manga?1:-1)}});
    const prev = h("button",{onclick:()=>step(-1),disabled:page===0},manga?"→":"←");
    const next = h("button",{onclick:()=>step(1),disabled:page===ch.pages.length-1},manga?"←":"→");
    const count = h("span",{},`${page+1} / ${ch.pages.length}`);
    box.replaceChildren(top, h("div",{className:"pages paged"},img),
      h("div",{className:"bar"},manga?[next,count,prev]:[prev,count,next]), nav());
  }
  draw();
  return [box];
}

async function studio(){
  let query = db.from("manhwa").select("*").order("created_at",{ascending:false});
  if(me.role !== "admin") query = query.eq("owner",me.id);
  const list = await q(query);
  const add = form([
    field(t("title"),{name:"title",required:true}),
    field(t("desc"),{name:"description",rows:3},"textarea"),
    h("label",{},t("type"),select("kind",[["manhwa","Manhwa"],["manga","Manga"]])),
    field(t("cover"),{name:"cover",type:"file",accept:"image/*",required:true})
  ], t("add"), async el => {
    const m = await q(db.from("manhwa").insert({title:el.title.value,description:el.description.value,kind:el.kind.value}).select().single());
    const path = await put(`${m.id}/cover-${Date.now()}`, el.cover.files[0]);
    await q(db.from("manhwa").update({cover_path:path}).eq("id",m.id));
    location.hash = "#/edit/"+m.id;
  });
  return [h("h3",{},t("studio")),
    list.map(m => h("div",{className:"row item"},h("a",{href:"#/edit/"+m.id},m.title+" →"))),
    h("h3",{},t("newm")), add];
}

async function edit(id){
  const m = await q(db.from("manhwa").select("*").eq("id",id).single());
  if(me.role !== "admin" && m.owner !== me.id) return [h("p",{},t("empty"))];
  const chs = await getChapters(id);
  const removeFiles = async paths => { if(paths.length) await q(db.storage.from("media").remove(paths)) };
  const add = form([
    field(t("num"),{name:"num",type:"number",step:"any",min:0,required:true,value:chs.length?Math.floor(chs[chs.length-1].number)+1:1}),
    field(t("pages"),{name:"files",type:"file",accept:"image/*",multiple:true,required:true})
  ], t("upload"), async (el, btn) => {
    const number = Number(el.num.value);
    if(chs.some(c => Number(c.number) === number)) throw new Error(`${t("chapter")} ${number} ✓`);
    // Fayl nomi bo'yicha tartiblanadi: 1, 2, ... 10
    const files = [...el.files.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    const pages = [], folder = `${id}/${Date.now()}`;
    try{
      for(const [n,file] of files.entries()){
        btn.textContent = `${t("uploading")} ${n+1}/${files.length}`;
        pages.push(await put(`${folder}/${String(n+1).padStart(3,"0")}`, file));
      }
      await q(db.from("chapters").insert({manhwa_id:id,number,pages}));
    }catch(err){ await removeFiles(pages); throw err }
    toast(t("done")); render();
  });
  const delChapter = c => h("button",{onclick:async()=>{
    if(!confirm(t("sure"))) return;
    await removeFiles(c.pages); await q(db.from("chapters").delete().eq("id",c.id)); render();
  }},t("del"));
  const delTitle = h("button",{onclick:async()=>{
    if(!confirm(t("sure"))) return;
    await removeFiles([m.cover_path, ...chs.flatMap(c=>c.pages)].filter(Boolean));
    await q(db.from("manhwa").delete().eq("id",id)); location.hash = "#/studio";
  }},`${t("del")}: ${m.title}`);
  return [h("h2",{},m.title),
    chs.map(c => h("div",{className:"row item"},h("a",{href:`#/r/${id}/${c.id}`},`${t("chapter")} ${c.number}`),delChapter(c))),
    h("h3",{},t("newc")), add, delTitle];
}

async function users(){
  const list = await q(db.from("profiles").select("*").order("approved").order("created_at",{ascending:false}));
  return [h("h3",{},t("users")), list.map(u => h("div",{className:"row item"},
    h("span",{},`${u.approved?"✅":"⏳"} ${u.username} · ${t(u.role)}`),
    u.role !== "admin" && h("button",{className:u.approved?"":"gold",onclick:async()=>{
      await q(db.from("profiles").update({approved:!u.approved}).eq("id",u.id)); render();
    }},t(u.approved?"block":"approve"))))];
}

let turn = 0;
async function render(){
  const mine = ++turn;
  document.documentElement.lang = lang;
  const show = (...nodes) => { if(mine === turn){ header(); $("app").replaceChildren(...nodes.flat(Infinity).filter(Boolean)) } };
  try{
    const {data:{session}} = await db.auth.getSession();
    me = session ? await q(db.from("profiles").select("*").eq("id",session.user.id).single()) : null;
    const [, page, a, b] = location.hash.split("/");
    document.body.classList.toggle("read", page === "r");
    if(!me) return show(welcome());
    if(!me.approved) return show(h("div",{className:"auth"},h("p",{},t("wait")),h("button",{className:"gold",onclick:render},t("check"))));
    const writer = me.role !== "reader";
    if(page === "m") return show(await title(a));
    if(page === "r") return show(await reader(a,b));
    if(page === "saved") return show(await catalog(true));
    if(page === "studio" && writer) return show(await studio());
    if(page === "edit" && writer) return show(await edit(a));
    if(page === "users" && me.role === "admin") return show(await users());
    show(await catalog(false));
  }catch(err){ console.error(err); toast(err.message) }
}
addEventListener("hashchange",()=>{scrollTo(0,0);render()});
render();
