(() => {
  "use strict";
  const C = window.APP_CONFIG, $app = document.getElementById("app");
  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY, { auth: { storageKey: "nursing-owner-auth", persistSession: true, autoRefreshToken: true } });
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m) => { const t = document.getElementById("toast"); t.textContent = m; t.className = "show"; setTimeout(() => (t.className = ""), 2600); };
  const must = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
  const emailOf = (p) => String(p).replace(/\D/g, "") + "@hub-students.app";
  const fdt = (d) => (d ? new Date(d).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "-");
  const CAIRO = "Africa/Cairo";
  const cparts = (ms) => { const p = new Intl.DateTimeFormat("en-US", { timeZone: CAIRO, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(new Date(ms)); const g = (k) => +p.find((x) => x.type === k).value; return Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")); };
  const cairoToISO = (v) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(v || "")); if (!m) return null; const want = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]); let t = want - (cparts(want) - want); t = want - (cparts(t) - t); return new Date(t).toISOString(); };
  const mb = (b) => (Number(b || 0) / 1048576).toFixed(1) + " MB";
  const YEARS = ["الفرقة الأولى", "الفرقة الثانية", "الفرقة الثالثة", "الفرقة الرابعة"];
  const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربع", "الخميس", "الجمعة", "السبت"];

  // ---- content tables: name, fields [col, label, type, required], title col
  const T = {
    announcements: { n: "الإعلانات", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["body", "النص", "area"], ["pinned", "مثبّت في الرئيسية", "bool"]] },
    tasks: { n: "المهام والمواعيد", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["details", "التفاصيل", "area"], ["course", "المادة", "text"], ["due_at", "آخر ميعاد", "dt"]] },
    materials: { n: "الملفات والمحاضرات", t: "title", cb: 1, upload: 1, f: [["title", "الاسم", "text", 1], ["course", "المادة", "text"], ["term", "الترم", "text"], ["url", "لينك https (أو ارفع ملف)", "url"], ["archived", "مؤرشف", "bool"]] },
    courses: { n: "المواد الدراسية", t: "name", f: [["name", "اسم المادة", "text", 1], ["doctor", "الدكتور", "text"], ["year", "الفرقة", "sel:" + YEARS.join("|")], ["exam_at", "ميعاد الامتحان (بتوقيت القاهرة)", "dt"], ["exam_info", "معلومات الامتحان", "area"]] },
    lectures: { n: "جدول المحاضرات", t: "course", f: [["course", "المادة", "text", 1], ["doctor", "الدكتور", "text"], ["place", "المكان", "text"], ["dow", "اليوم", "selv:" + DAYS.map((d, i) => i + "=" + d).join("|"), 1], ["start_time", "من (مثال 09:00)", "text", 1], ["end_time", "إلى", "text"]] },
    topics: { n: "موضوعات المنهج", t: "title", f: [["course", "المادة", "text", 1], ["title", "الموضوع", "text", 1], ["ord", "الترتيب", "num"]] },
    quizzes: { n: "الكويزات", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"]] },
    questions: { n: "أسئلة الكويزات", t: "q", f: [["quiz_id", "الكويز", "fk:quizzes:title", 1], ["q", "السؤال", "area", 1], ["options", "الاختيارات (كل واحد في سطر)", "lines", 1], ["answer", "رقم الإجابة الصح (يبدأ من 0)", "num", 1], ["explain", "الشرح", "area"]] },
    decks: { n: "مجموعات كروت الحفظ", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"]] },
    cards: { n: "كروت الحفظ", t: "front", f: [["deck_id", "المجموعة", "fk:decks:title", 1], ["front", "الوش", "area", 1], ["back", "الضهر", "area", 1]] },
    glossary: { n: "قاموس المصطلحات", t: "en", cb: 1, f: [["en", "English", "text", 1], ["ar", "بالعربي", "text", 1], ["course", "المادة", "text"]] },
    checklists: { n: "قوايم المهارات", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"], ["steps", "الخطوات (كل خطوة في سطر)", "area", 1]] },
    rotations: { n: "التنقلات والتدريب", t: "name", cb: 1, f: [["name", "الاسم", "text", 1], ["place", "المكان", "text"], ["year", "الفرقة", "sel:" + YEARS.join("|")], ["grp", "المجموعة", "text"], ["start_date", "من", "date"], ["end_date", "إلى", "date"], ["notes", "ملاحظات", "area"]] },
    cases: { n: "الحالات التمريضية", t: "title", cb: 1, f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"], ["scenario", "الحالة", "area", 1], ["questions", "الأسئلة", "area"], ["answer", "الإجابة النموذجية", "area"]] },
    links: { n: "روابط مهمة", t: "title", cb: 1, f: [["title", "الاسم", "text", 1], ["url", "اللينك (https)", "url", 1], ["category", "التصنيف", "text"]] },
    polls: { n: "التصويتات", t: "question", cb: 1, f: [["question", "السؤال", "text", 1], ["options", "الاختيارات (من 2 لـ 6، كل واحد في سطر)", "area", 1], ["closed", "مقفول", "bool"]] },
    summaries: { n: "ملخصات الطلبة (مراجعة)", t: "title", review: "approved", f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"], ["body", "الملخص", "area", 1], ["approved", "معتمد", "bool"]], noadd: 1 },
    study_sessions: { n: "مجموعات المذاكرة (مراجعة)", t: "title", review: "approved", f: [["title", "العنوان", "text", 1], ["course", "المادة", "text"], ["starts_at", "الميعاد", "dt", 1], ["place", "المكان", "text"], ["note", "ملاحظة", "area"], ["approved", "معتمد", "bool"]], noadd: 1 },
    qa: { n: "أسئلة الطلبة (مراجعة)", t: "body", review: "approved", f: [["course", "المادة", "text"], ["body", "السؤال", "area", 1], ["answer", "الرد", "area"], ["approved", "معتمد", "bool"]], noadd: 1 },
    issues: { n: "بلاغات واقتراحات", t: "body", review: "status", f: [["kind", "النوع", "sel:bug|content|idea"], ["body", "النص", "area", 1], ["status", "الحالة", "sel:open|done"]], noadd: 1 },
  };
  T.subjects = { n: "المواد", t: "name", f: [["name", "اسم المادة", "text", 1], ["emoji", "رمز (إيموجي) مثلا 🫀", "text"], ["description", "وصف قصير", "text"], ["ord", "الترتيب (الأصغر الأول)", "num"]] };
  T.subject_items = { n: "محتوى المواد", t: "title", cb: 1, upload: 1, f: [["subject_id", "المادة", "fk:subjects:name", 1], ["section", "القسم", "sel:material|summary|question", 1], ["title", "العنوان", "text", 1], ["body", "النص", "area"], ["url", "لينك https (أو ارفع ملف)", "url"], ["ord", "الترتيب", "num"]] };
  const SECS = [["material", "📄", "المادة العلمية", "اسم الملف / المحاضرة", "وصف (اختياري)"], ["summary", "📝", "ملخصات", "عنوان الملخص", "نص الملخص"], ["question", "❓", "أسئلة", "السؤال", "الإجابة / الشرح"]];
  const GROUPS = [["📢 الأساسي", ["announcements", "tasks", "materials", "links"]], ["📚 الدراسة", ["courses", "lectures", "topics", "glossary", "checklists", "cases", "rotations"]], ["🧠 اختبارات وحفظ", ["quizzes", "questions", "decks", "cards", "polls"]], ["✅ مراجعة", ["summaries", "study_sessions", "qa", "issues"]]];

  const GL = ["A", "B", "C", "D"];
  const SECMAP = { A: ["A1", "A2", "A3"], B: ["B1", "B2"], C: ["C1", "C2", "C3"], D: ["D1", "D2"] };
  const TARGETED = ["courses", "subjects", "subject_items", "announcements", "tasks", "decks", "glossary", "checklists", "cases", "links", "polls", "rotations", "study_sessions", "summaries", "quizzes", "lectures", "materials", "topics"];
  TARGETED.forEach((k) => { if (T[k]) T[k].f.push(["targets", "الجروبات المستهدفة", "tg", 1]); });
  const tgPills = (t) => (t && t.length ? (t.length === 4 ? '<span class="pill y">كل الجروبات</span>' : t.map((x) => `<span class="pill w">${esc(x)}</span>`).join(" ")) : '<span class="pill n">بدون جروب</span>');
  let uid = null, tab = "home", cur = null, idleT = null;
  const FK = {};

  // ---------- auth ----------
  const shell = (inner) => ($app.innerHTML = `<div style="padding-top:40px"><h1>🔐 لوحة المالك</h1><div class="mut">خاصة بمدير التطبيق بس</div>${inner}</div>`);

  async function start() {
    const { data } = await sb.auth.getSession();
    if (!data.session) return loginScreen();
    return afterPassword();
  }
  function loginScreen(msg) {
    shell(`${msg ? `<div class="card">${esc(msg)}</div>` : ""}<form id="lf" class="card"><label>رقم الموبايل</label><input name="phone" inputmode="numeric" required autocomplete="username"><label>كلمة السر</label><input name="pw" type="password" required autocomplete="current-password"><button class="full">دخول</button></form>`);
    document.getElementById("lf").onsubmit = async (e) => {
      e.preventDefault(); const f = new FormData(e.target);
      const r = await sb.auth.signInWithPassword({ email: emailOf(f.get("phone")), password: String(f.get("pw")) });
      if (r.error) return toast("بيانات الدخول غلط");
      afterPassword();
    };
  }
  async function afterPassword() {
    const { data: u } = await sb.auth.getUser();
    if (!u || !u.user) return loginScreen();
    uid = u.user.id;
    const p = await sb.from("profiles").select("role").eq("id", uid).single();
    if (!p.data || p.data.role !== "admin") { await sb.auth.signOut(); return loginScreen("الحساب ده مش مصرّح له بالدخول هنا."); }
    const aal = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.data && aal.data.currentLevel === "aal2") return home();
    const fl = await sb.auth.mfa.listFactors();
    const ver = ((fl.data && fl.data.totp) || []).filter((x) => x.status === "verified")[0];
    if (ver) return codeScreen(ver.id);
    // abandoned enrollments are removed, then a new one starts
    for (const x of ((fl.data && fl.data.all) || []).filter((y) => y.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: x.id });
    return enrollScreen();
  }
  function codeScreen(fid) {
    shell(`<form id="cf" class="card"><b>كود الأمان</b><div class="mut">افتح تطبيق Authenticator واكتب الكود المكوّن من 6 أرقام.</div><input name="c" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autocomplete="one-time-code"><button class="full">تأكيد</button></form><button class="sec full" id="lo">خروج</button>`);
    document.getElementById("lo").onclick = async () => { await sb.auth.signOut(); loginScreen(); };
    document.getElementById("cf").onsubmit = async (e) => {
      e.preventDefault();
      const r = await sb.auth.mfa.challengeAndVerify({ factorId: fid, code: String(new FormData(e.target).get("c")) });
      if (r.error) return toast("الكود غلط");
      home();
    };
  }
  async function enrollScreen() {
    const r = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "owner-" + Date.now() });
    if (r.error) return shell(`<div class="card">${esc(r.error.message)}</div>`);
    const f = r.data;
    shell(`<div class="card"><b>تفعيل الحماية بخطوتين (مرة واحدة)</b><ol class="mut"><li>نزّل تطبيق Google Authenticator أو Microsoft Authenticator.</li><li>اضغط الزر ده يفتحه ويضيف الحساب، أو أضف الحساب يدوي بالمفتاح.</li><li>اكتب الكود اللي بيظهر.</li></ol>
      <a href="${esc(f.totp.uri)}"><button class="full sec" type="button">فتح تطبيق Authenticator</button></a>
      <div class="mut" style="margin-top:8px">أو المفتاح اليدوي:</div><code>${esc(f.totp.secret)}</code>
      <div class="qr" style="margin-top:8px"><img alt="QR" src="${esc(f.totp.qr_code)}"></div></div>
      <form id="ef" class="card"><input name="c" inputmode="numeric" maxlength="6" required placeholder="الكود"><button class="full">تأكيد وتفعيل</button></form>`);
    document.getElementById("ef").onsubmit = async (e) => {
      e.preventDefault();
      const v = await sb.auth.mfa.challengeAndVerify({ factorId: f.id, code: String(new FormData(e.target).get("c")) });
      if (v.error) return toast("الكود غلط، جرّب تاني");
      home();
    };
  }

  // ---------- idle logout ----------
  const bump = () => { clearTimeout(idleT); idleT = setTimeout(async () => { await sb.auth.signOut(); loginScreen("اتقفلت الجلسة بسبب عدم النشاط."); }, 15 * 60 * 1000); };
  ["click", "keydown", "touchstart"].forEach((ev) => document.addEventListener(ev, bump, { passive: true }));

  // ---------- shell ----------
  const TABS = [["home", "📊", "نظرة"], ["users", "👥", "الأعضاء"], ["subj", "📚", "المواد"], ["content", "🗂️", "المحتوى"], ["settings", "⚙️", "الإعدادات"], ["log", "🧾", "السجل"]];
  function home() { bump(); go("home"); }
  async function go(t, p) {
    tab = t; cur = p || null;
    $app.innerHTML = `<header><h1>لوحة المالك</h1><button class="sec sm" data-a="out">خروج</button></header><main id="m"><div class="mut" style="padding:20px">...</div></main>
      <nav><div>${TABS.map((x) => `<button data-a="tab" data-v="${x[0]}" class="${x[0] === tab ? "on" : ""}">${x[1]}<br>${x[2]}</button>`).join("")}</div></nav>`;
    try { await ({ home: vHome, users: vUsers, subj: vSubj, content: vContent, settings: vSettings, log: vLog }[tab])(document.getElementById("m")); }
    catch (e) { document.getElementById("m").innerHTML = `<div class="card">⚠️ ${esc(e.message)}</div>`; }
  }
  const rpc = async (fn, a) => must(await sb.rpc(fn, a || {}));

  // ---------- overview ----------
  async function vHome(m) {
    const s = await rpc("owner_stats");
    const st = (n, l, hot, tb) => `<div class="stat ${hot && n > 0 ? "hot" : ""}" ${tb ? `data-a="tab" data-v="${tb}" style="cursor:pointer"` : ""}><b>${n}</b>${l}</div>`;
    m.innerHTML = `<div class="grid">${st(s.users, "إجمالي الأعضاء")}${st(s.pending, "بانتظار الموافقة", 1, "users")}${st(s.active_7d, "نشطين آخر 7 أيام")}${st(s.comanagers, "مساعدين")}
      ${st(s.open_issues, "بلاغات مفتوحة", 1, "content")}${st(s.pending_qa + s.pending_summaries + s.pending_sessions, "محتوى بانتظار المراجعة", 1, "content")}${st(s.materials, "ملفات")}${st(s.tasks, "مهام")}</div>
      <div class="card"><div class="row"><b>قاعدة البيانات</b><span class="mut">${mb(s.db_bytes)} / 500 MB</span></div><div class="bar"><i style="width:${Math.min(100, (s.db_bytes / 524288000) * 100)}%"></i></div>
      <div class="row" style="margin-top:10px"><b>مخزن الملفات</b><span class="mut">${mb(s.storage_bytes)} / 1024 MB</span></div><div class="bar"><i style="width:${Math.min(100, (s.storage_bytes / 1073741824) * 100)}%"></i></div></div>
      <div class="card"><b>نسخة احتياطية</b><div class="mut">تنزيل كل المحتوى (من غير بيانات الطلبة الخاصة) كملف.</div><button class="full sec" data-a="backup">تنزيل نسخة احتياطية</button></div>`;
  }

  // ---------- users ----------
  let UF = "all", UQ = "";
  async function vUsers(m) {
    const us = await rpc("owner_users");
    const gm = {}; must(await sb.from("profiles").select("id,grp_code,section").limit(5000)).forEach((x) => (gm[x.id] = x));
    us.forEach((u) => { const g = gm[u.id] || {}; u.grp_code = g.grp_code || null; u.section = g.section || null; });
    const nog = us.filter((u) => u.role === "student" && !u.grp_code).length;
    const fl = us.filter((u) => (UF === "all" || (UF === "nog" && u.role === "student" && !u.grp_code) || (UF.length === 2 && UF[0] === "g" && u.grp_code === UF[1]) || (UF === "pending" && !u.approved) || (UF === "co" && u.role === "comanager") || (UF === "ban" && u.banned)) && (!UQ || (u.name + " " + (u.phone || "")).toLowerCase().includes(UQ.toLowerCase())));
    m.innerHTML = `<div class="tabs">${[["all", "الكل"], ["nog", "بدون مجموعة (" + nog + ")"], ["gA", "A"], ["gB", "B"], ["gC", "C"], ["gD", "D"], ["pending", "بانتظار الموافقة"], ["co", "مساعدين"], ["ban", "موقوفين"]].map((x) => `<button class="${UF === x[0] ? "" : "sec"} sm" data-a="uf" data-v="${x[0]}">${x[1]}</button>`).join("")}</div>
      <input id="uq" placeholder="بحث بالاسم أو الرقم" value="${esc(UQ)}">
      <div class="card"><b>تغيير مجموعة المحدّدين (علّم "تحديد" على الطلبة)</b><div class="row"><button class="sec sm" data-a="selall">تحديد كل المعروضين</button><select id="bgg"><option value="">مجموعة</option>${GL.map((g) => `<option>${g}</option>`).join("")}</select><select id="bgs"><option value="">سكشن (اختياري)</option></select><button class="sm" data-a="bulkgrp">طبّق</button></div></div>
      ${fl.map((u) => `<div class="card"><div class="row"><div><b>${esc(u.name)}</b> ${u.role === "admin" ? '<span class="pill y">المالك</span>' : u.role === "comanager" ? '<span class="pill w">مساعد</span>' : ""}${!u.approved ? '<span class="pill n">بانتظار</span>' : ""}${u.banned ? '<span class="pill n">موقوف</span>' : ""}
        <div class="mut">${esc(u.phone || "")} · ${esc(u.year || "-")} · آخر دخول ${fdt(u.last_sign_in_at)}</div>${u.role === "student" ? `<div>${u.grp_code ? `<span class="pill y">مجموعة ${esc(u.grp_code)}</span> <span class="pill w">${esc(u.section || "بدون سكشن")}</span>` : '<span class="pill n">بدون مجموعة</span>'}</div>` : ""}</div></div>
        ${u.role === "student" ? `<div class="row" style="margin-top:6px" data-uid="${esc(u.id)}"><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" class="usel" value="${esc(u.id)}" style="width:auto"> تحديد</label><select class="ug"><option value="">مجموعة</option>${GL.map((g) => `<option ${u.grp_code === g ? "selected" : ""}>${g}</option>`).join("")}</select><select class="us"><option value="">سكشن</option>${(SECMAP[u.grp_code] || []).map((x) => `<option ${u.section === x ? "selected" : ""}>${x}</option>`).join("")}</select><button class="sm" data-a="usave">حفظ</button></div>` : ""}
        ${u.role === "admin" ? "" : `<div class="row" style="margin-top:8px">${!u.approved ? `<button class="ok sm" data-a="ap" data-id="${esc(u.id)}" data-v="1">موافقة</button>` : ""}
        <button class="sec sm" data-a="role" data-id="${esc(u.id)}" data-v="${u.role === "comanager" ? "student" : "comanager"}">${u.role === "comanager" ? "رجّعه طالب" : "اجعله مساعد"}</button>
        <button class="sec sm" data-a="ban" data-id="${esc(u.id)}" data-v="${u.banned ? "0" : "1"}">${u.banned ? "تفعيل" : "إيقاف"}</button>
        <button class="sec sm" data-a="pw" data-id="${esc(u.id)}">كلمة سر جديدة</button>
        <button class="bad sm" data-a="del" data-id="${esc(u.id)}" data-n="${esc(u.name)}">حذف</button></div>`}</div>`).join("") || '<div class="mut">مفيش نتائج</div>'}
      <div class="mut">${fl.length} من ${us.length}</div>`;
    const bg = document.getElementById("bgg"); bg.onchange = () => { document.getElementById("bgs").innerHTML = '<option value="">سكشن (اختياري)</option>' + (SECMAP[bg.value] || []).map((x) => `<option>${x}</option>`).join(""); };
    m.querySelectorAll("select.ug").forEach((g) => (g.onchange = () => { const sc = g.parentElement.querySelector("select.us"); sc.innerHTML = '<option value="">سكشن</option>' + (SECMAP[g.value] || []).map((x) => `<option>${x}</option>`).join(""); }));
    const q = document.getElementById("uq"); q.oninput = () => { UQ = q.value; clearTimeout(q._t); q._t = setTimeout(() => vUsers(m), 300); };
  }

  // ---------- subjects ----------
  async function vSubj(m) {
    if (cur && cur.f) return vForm(m);
    if (cur && cur.sid) return vSubjOne(m);
    const subs = must(await sb.from("subjects").select("*").order("ord").order("id").limit(200));
    const its = must(await sb.from("subject_items").select("subject_id,section").limit(10000));
    const cnt = (id, k) => its.filter((x) => x.subject_id === id && (!k || x.section === k)).length;
    m.innerHTML = `<div class="row"><b>المواد (${subs.length})</b><button class="sm" data-a="sbnew">+ مادة جديدة</button></div>
      <div class="mut">الطلبة بيشوفوا المواد دي في تاب "المواد" وجواها المحتوى، للقراءة بس.</div>
      ${subs.map((x) => `<div class="card"><div class="row" style="cursor:pointer" data-a="sbopen" data-id="${x.id}"><div><b>${esc(x.emoji || "📘")} ${esc(x.name)}</b><div class="mut">${SECS.map((z) => z[1] + " " + cnt(x.id, z[0])).join(" · ")}</div></div><span class="mut">فتح ›</span></div>
        <div class="row" style="margin-top:8px"><button class="sm" data-a="sbopen" data-id="${x.id}">المحتوى</button><button class="sec sm" data-a="sbedit" data-id="${x.id}">تعديل</button><button class="bad sm" data-a="sbdel" data-id="${x.id}" data-n="${esc(x.name)}" data-c="${cnt(x.id)}">حذف</button></div></div>`).join("") || '<div class="card mut">لسه مفيش مواد. دوس "مادة جديدة" عشان تبدأ.</div>'}`;
    SUBS = subs; ITS = its;
  }
  let SUBS = [], ITS = [];
  async function vSubjOne(m) {
    const sid = cur.sid, sec = cur.sec || "material";
    const [sj, its] = await Promise.all([sb.from("subjects").select("*").eq("id", sid).single(), sb.from("subject_items").select("*").eq("subject_id", sid).order("ord").order("id").limit(2000)]);
    const s = must(sj), items = must(its);
    const cur2 = SECS.find((x) => x[0] === sec), list = items.filter((x) => x.section === sec);
    m.innerHTML = `<div class="row"><button class="sec sm" data-a="sbback">‹ المواد</button><b>${esc(s.emoji || "📘")} ${esc(s.name)}</b><span></span></div>
      <div class="tabs">${SECS.map((x) => `<button class="${x[0] === sec ? "" : "sec"} sm" data-a="sbsec" data-v="${x[0]}">${x[1]} ${x[2]} (${items.filter((i) => i.section === x[0]).length})</button>`).join("")}</div>
      <button class="full" data-a="sbadd">+ إضافة في "${cur2[2]}"</button>
      ${list.map((i) => `<div class="card"><div style="white-space:pre-wrap;word-break:break-word"><b>${esc(i.title)}</b></div>${i.body ? `<div class="mut" style="white-space:pre-wrap;word-break:break-word">${esc(String(i.body).slice(0, 160))}${i.body.length > 160 ? "..." : ""}</div>` : ""}${i.url ? `<div class="mut">🔗 فيه ملف/لينك</div>` : ""}
        <div class="row" style="margin-top:6px"><span class="mut">ترتيب ${i.ord}</span><div class="row"><button class="sec sm" data-a="sbiedit" data-id="${i.id}">تعديل</button><button class="bad sm" data-a="sbidel" data-id="${i.id}">حذف</button></div></div></div>`).join("") || '<div class="mut" style="padding:14px">القسم فاضي. دوس إضافة.</div>'}`;
    ITS = items;
  }
  // ---------- content ----------
  async function vContent(m) {
    if (!cur) {
      m.innerHTML = GROUPS.map((g) => `<h2>${g[0]}</h2>${g[1].map((k) => `<div class="card row" data-a="tbl" data-v="${k}" style="cursor:pointer"><b>${T[k].n}</b><span class="mut">فتح ›</span></div>`).join("")}`).join("");
      return;
    }
    if (cur.f) return vForm(m);
    const k = cur.t, d = T[k];
    const rows = must(await sb.from(k).select("*").order(d.review ? d.review : "id", { ascending: false }).order("id", { ascending: false }).limit(300));
    const q = (cur.q || "").toLowerCase();
    const fl = rows.filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q));
    m.innerHTML = `<div class="row"><button class="sec sm" data-a="back">‹ رجوع</button><b>${d.n}</b>${d.noadd ? "<span></span>" : `<button class="sm" data-a="add">+ إضافة</button>`}</div>
      <input id="cq" placeholder="بحث" value="${esc(cur.q || "")}">
      ${TARGETED.includes(k) ? `<div class="card"><b>تغيير الجروبات للمحدد (بعد ما تعلّم "تحديد")</b><div class="row">${GL.map((g) => `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" class="bg" value="${g}" style="width:auto"> ${g}</label>`).join("")}<button class="sm" data-a="bulktg">طبّق</button></div></div>` : ""}
      ${fl.map((r) => `<div class="card"><div style="white-space:pre-wrap;word-break:break-word"><b>${esc(String(r[d.t] == null ? "" : (Array.isArray(r[d.t]) ? r[d.t].join(", ") : r[d.t])).slice(0, 140))}</b></div>
        <div class="mut">${d.f.filter((f) => f[0] !== d.t && r[f[0]] != null && r[f[0]] !== "" && !["area", "lines", "tg"].includes(f[2].split(":")[0])).slice(0, 3).map((f) => esc(f[1]) + ": " + esc(f[2] === "dt" ? fdt(r[f[0]]) : r[f[0]])).join(" · ")}</div>
        ${TARGETED.includes(k) ? `<div style="margin-top:4px">${tgPills(r.targets)}</div>` : ""}
        <div class="row" style="margin-top:6px">${TARGETED.includes(k) ? `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" class="rsel" value="${r.id}" style="width:auto"> تحديد</label>` : ""}${d.review === "approved" ? `<button class="${r.approved ? "sec" : "ok"} sm" data-a="rv" data-id="${r.id}" data-v="${r.approved ? 0 : 1}">${r.approved ? "إلغاء الاعتماد" : "اعتماد"}</button>` : ""}${d.review === "status" ? `<button class="${r.status === "done" ? "sec" : "ok"} sm" data-a="rv" data-id="${r.id}" data-v="${r.status === "done" ? "open" : "done"}">${r.status === "done" ? "إعادة فتح" : "تم الحل"}</button>` : ""}
        <button class="sec sm" data-a="edit" data-id="${r.id}">تعديل</button><button class="bad sm" data-a="rm" data-id="${r.id}">حذف</button></div></div>`).join("") || '<div class="mut">فاضي</div>'}
      <div class="mut">${fl.length} نتيجة (أحدث 300)</div>`;
    const qi = document.getElementById("cq"); qi.oninput = () => { cur.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => vContent(m), 300); };
  }
  async function fkOpts(spec) {
    const [, tb, col] = spec.split(":");
    if (!FK[tb]) FK[tb] = must(await sb.from(tb).select("id," + col).order("id", { ascending: false }).limit(500));
    return FK[tb].map((r) => [r.id, r[col]]);
  }
  const toLocalDT = (v) => { if (!v) return ""; return new Date(cparts(new Date(v).getTime())).toISOString().slice(0, 16); };
  async function vForm(m) {
    const d = T[cur.t], r = cur.row || cur.pre || {};
    let h = "";
    for (const f of d.f) {
      const [c, l, ty, req] = f, v = r[c], tp = ty.split(":")[0];
      if (cur.ret && cur.t === "subject_items" && (c === "subject_id" || c === "section")) { h += `<input type="hidden" name="${c}" value="${esc(v)}">`; continue; }
      let l2 = l;
      if (cur.ret && cur.t === "subject_items") { const sc = SECS.find((x) => x[0] === r.section); if (sc && c === "title") l2 = sc[3]; if (sc && c === "body") l2 = sc[4]; }
      h += `<label>${esc(l2)}${req ? " *" : ""}</label>`;
      if (tp === "text" || tp === "url") h += `<input name="${c}" value="${esc(v)}" ${req ? "required" : ""} ${tp === "url" ? 'type="url" placeholder="https://"' : ""}>`;
      else if (tp === "area") h += `<textarea name="${c}" ${req ? "required" : ""}>${esc(v)}</textarea>`;
      else if (tp === "lines") h += `<textarea name="${c}" ${req ? "required" : ""}>${esc(Array.isArray(v) ? v.join("\n") : "")}</textarea>`;
      else if (tp === "num") h += `<input name="${c}" type="number" value="${esc(v)}" ${req ? "required" : ""}>`;
      else if (tp === "tg") { const cv = Array.isArray(v) ? v : cur.row ? [] : GL; h += `<div class="row">${GL.map((g) => `<label style="display:flex;gap:4px;align-items:center"><input type="checkbox" name="tg" value="${g}" ${cv.includes(g) ? "checked" : ""} style="width:auto"> ${g}</label>`).join("")}</div>`; }
      else if (tp === "bool") h += `<select name="${c}"><option value="0" ${!v ? "selected" : ""}>لا</option><option value="1" ${v ? "selected" : ""}>أيوه</option></select>`;
      else if (tp === "dt") h += `<input name="${c}" type="datetime-local" value="${esc(toLocalDT(v))}" ${req ? "required" : ""}>`;
      else if (tp === "date") h += `<input name="${c}" type="date" value="${esc(v)}">`;
      else if (tp === "sel") h += `<select name="${c}"><option value=""></option>${ty.split(":")[1].split("|").map((o) => `<option ${v === o ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      else if (tp === "selv") h += `<select name="${c}">${ty.split(":")[1].split("|").map((o) => { const [a, b] = o.split("="); return `<option value="${a}" ${String(v) === a ? "selected" : ""}>${esc(b)}</option>`; }).join("")}</select>`;
      else if (tp === "fk") h += `<select name="${c}" ${req ? "required" : ""}>${(await fkOpts(ty)).map((o) => `<option value="${o[0]}" ${String(v) === String(o[0]) ? "selected" : ""}>${esc(String(o[1]).slice(0, 60))}</option>`).join("")}</select>`;
    }
    if (d.upload) h += `<label>أو ارفع ملف (PDF/صورة/Word/PowerPoint حتى 50 ميجا)</label><input type="file" name="file">`;
    m.innerHTML = `<div class="row"><button class="sec sm" data-a="back2">‹ إلغاء</button><b>${cur.row ? "تعديل" : "إضافة"}: ${d.n}</b><span></span></div><form id="ff" class="card">${h}<button class="full">حفظ</button></form>`;
    document.getElementById("ff").onsubmit = (e) => { e.preventDefault(); saveForm(e.target); };
  }
  async function saveForm(form) {
    const d = T[cur.t], fd = new FormData(form), row = {};
    for (const f of d.f) {
      const [c, , ty] = f, tp = ty.split(":")[0]; let v = fd.get(c);
      if (tp === "tg") { v = fd.getAll("tg"); if (!v.length) return toast("اختار جروب واحد على الأقل"); }
      else if (tp === "bool") v = v === "1";
      else if (tp === "num" || tp === "selv") v = v === "" || v == null ? null : Number(v);
      else if (tp === "fk") v = Number(v);
      else if (tp === "dt") v = v ? cairoToISO(v) : null;
      else if (tp === "lines") { v = String(v).split("\n").map((x) => x.trim()).filter(Boolean); if (v.length < 2) return toast("لازم اختيارين على الأقل"); }
      else { v = String(v == null ? "" : v).trim(); if (v === "") v = null; if (tp === "url" && v && !/^https:\/\//i.test(v)) return toast("اللينك لازم يبدأ بـ https://"); }
      row[c] = v;
    }
    if (cur.t === "polls") { const n = String(row.options || "").split("\n").filter((x) => x.trim()).length; if (n < 2 || n > 6) return toast("من 2 لـ 6 اختيارات"); }
    try {
      const file = fd.get("file");
      if (d.upload && file && file.size) {
        if (file.size > 50 * 1048576) return toast("الملف أكبر من 50 ميجا");
        if (/\.(pptx?)$/i.test(file.name) && !confirm("ملفات PowerPoint مش بتتعرض جوه التطبيق (الطالب هيفتحها بتطبيق تاني). الأفضل تحوّلها PDF قبل الرفع. ترفعها زي ما هي؟")) return;
        toast("جاري الرفع...");
        const ext = (file.name.split(".").pop() || "bin").replace(/[^a-z0-9]/gi, "");
        const path = crypto.randomUUID() + "." + ext;
        must(await sb.storage.from("materials").upload(path, file, { contentType: file.type || undefined }));
        row.url = sb.storage.from("materials").getPublicUrl(path).data.publicUrl;
      }
      if (cur.row) must(await sb.from(cur.t).update(row).eq("id", cur.row.id));
      else { if (d.cb) row.created_by = uid; must(await sb.from(cur.t).insert(row)); }
      delete FK[cur.t]; toast("اتحفظ ✅"); if (cur.ret) return go(cur.ret.tab, cur.ret.p); cur = { t: cur.t }; go("content", cur);
    } catch (e) { toast(e.message); }
  }

  // ---------- settings ----------
  async function vSettings(m) {
    const s = await rpc("owner_get_settings");
    const fl = await sb.auth.mfa.listFactors();
    m.innerHTML = `<div class="card"><b>التسجيل في التطبيق</b>
      <label>طريقة قبول الأعضاء الجدد</label><select id="sm">${[["approval", "بموافقتك (الأضمن)"], ["code", "بكود الدفعة (دخول مباشر)"], ["open", "مفتوح للكل (مش مفضّل)"], ["closed", "مقفول"]].map((o) => `<option value="${o[0]}" ${s.signup_mode === o[0] ? "selected" : ""}>${o[1]}</option>`).join("")}</select>
      <label>كود الدفعة (للطريقة بالكود)</label><input id="jc" value="${esc(s.join_code)}" maxlength="40" dir="ltr"><div class="row"><button class="sec sm" data-a="gen">كود عشوائي</button><button data-a="savereg">حفظ</button></div></div>
      <div class="card"><b>رسالة تظهر لكل الطلبة</b><div class="mut">بتظهر في الرئيسية وشاشة الدخول. سيبها فاضية لإخفائها.</div><input id="bn" value="${esc(s.banner)}" maxlength="300"><button class="full" data-a="savebn">حفظ الرسالة</button></div>
      <div class="card"><div class="row"><div><b>وضع الصيانة</b><div class="mut">الطلبة يشوفوا شاشة صيانة، والمشرفين يدخلوا عادي.</div></div><button class="${s.maintenance === "on" ? "bad" : "sec"}" data-a="maint" data-v="${s.maintenance === "on" ? "off" : "on"}">${s.maintenance === "on" ? "شغّال: اضغط للإيقاف" : "إيقاف الآن"}</button></div></div>
      <div class="card"><b>🔔 إشعارات الامتحانات</b><div class="mut">الأول فعّل الإشعارات من التطبيق بحسابك (تاب حسابي)، وبعدين دوس هنا. الإشعار بيتبعت لأجهزة حسابك انت بس.</div><button class="full sec" data-a="pushtest">إرسال إشعار تجريبي</button></div>
      <div class="card"><b>الأمان</b><div class="mut">الحماية بخطوتين: ${((fl.data && fl.data.totp) || []).some((x) => x.status === "verified") ? "مفعّلة ✅" : "غير مفعّلة"}</div>
      <button class="full sec" data-a="so">تسجيل خروج كل الطلبة من كل الأجهزة</button><button class="full sec" data-a="mypw">تغيير كلمة سر المالك</button></div>`;
  }

  async function vLog(m) {
    const l = await rpc("owner_audit_list");
    m.innerHTML = l.length ? l.map((x) => `<div class="card"><b>${esc(x.action)}</b> <span class="mut">${fdt(x.at)}</span><div class="mut" style="word-break:break-all">${esc(x.detail)}</div></div>`).join("") : '<div class="mut">مفيش عمليات لسه</div>';
  }

  // ---------- actions ----------
  const A = {
    out: async () => { await sb.auth.signOut(); loginScreen(); },
    tab: (el) => go(el.dataset.v),
    uf: (el) => { UF = el.dataset.v; go("users"); },
    ap: async (el) => { await rpc("owner_set_user", { uid: el.dataset.id, new_approved: true }); toast("اتوافق ✅"); go("users"); },
    role: async (el) => { await rpc("owner_set_user", { uid: el.dataset.id, new_role: el.dataset.v }); toast("اتغيّر ✅"); go("users"); },
    ban: async (el) => { if (el.dataset.v === "1" && !confirm("تأكيد إيقاف الحساب؟")) return; await rpc("owner_set_user", { uid: el.dataset.id, new_ban: el.dataset.v === "1" }); toast("تمام ✅"); go("users"); },
    pw: async (el) => { const p = prompt("اكتب كلمة السر الجديدة (6 على الأقل):"); if (!p) return; await rpc("owner_reset_password", { uid: el.dataset.id, pw: p }); toast("اتغيّرت. ابعتها للطالب بنفسك."); },
    del: async (el) => { if (!confirm("حذف " + el.dataset.n + " نهائياً مع كل بياناته؟")) return; await rpc("owner_delete_user", { uid: el.dataset.id }); toast("اتحذف"); go("users"); },
    sbnew: () => go("subj", { t: "subjects", f: 1, ret: { tab: "subj", p: null }, pre: { ord: SUBS.length + 1 } }),
    sbopen: (el) => go("subj", { sid: Number(el.dataset.id), sec: "material" }),
    sbback: () => go("subj"),
    sbsec: (el) => go("subj", { sid: cur.sid, sec: el.dataset.v }),
    sbedit: async (el) => { const row = must(await sb.from("subjects").select("*").eq("id", el.dataset.id).single()); go("subj", { t: "subjects", f: 1, row, ret: { tab: "subj", p: null } }); },
    sbdel: async (el) => { if (!confirm("حذف مادة " + el.dataset.n + " وكل محتواها (" + el.dataset.c + " عنصر) نهائياً؟")) return; must(await sb.from("subjects").delete().eq("id", el.dataset.id)); delete FK.subjects; toast("اتحذفت"); go("subj"); },
    sbadd: () => go("subj", { t: "subject_items", f: 1, ret: { tab: "subj", p: { sid: cur.sid, sec: cur.sec } }, pre: { subject_id: cur.sid, section: cur.sec, ord: ITS.filter((x) => x.section === cur.sec).length + 1 } }),
    sbiedit: (el) => { const row = ITS.find((x) => String(x.id) === el.dataset.id); go("subj", { t: "subject_items", f: 1, row, ret: { tab: "subj", p: { sid: cur.sid, sec: cur.sec } } }); },
    sbidel: async (el) => { if (!confirm("متأكد من الحذف؟")) return; must(await sb.from("subject_items").delete().eq("id", el.dataset.id)); toast("اتحذف"); go("subj", { sid: cur.sid, sec: cur.sec }); },
    tbl: (el) => go("content", { t: el.dataset.v }),
    usave: async (el) => { const row = el.closest("[data-uid]"), g = row.querySelector(".ug").value || null, sc = row.querySelector(".us").value || null; if (!g) return toast("اختار المجموعة"); must(await sb.from("profiles").update({ grp_code: g, section: sc }).eq("id", row.dataset.uid)); toast("اتحفظ ✅"); go("users"); },
    selall: () => document.querySelectorAll(".usel").forEach((c) => (c.checked = true)),
    bulkgrp: async () => { const ids = [...document.querySelectorAll(".usel:checked")].map((c) => c.value); const g = document.getElementById("bgg").value, sc = document.getElementById("bgs").value || null; if (!ids.length) return toast("علّم على طلبة الأول"); if (!g) return toast("اختار المجموعة"); if (!confirm("تغيير مجموعة " + ids.length + " طالب لـ " + g + "؟")) return; must(await sb.from("profiles").update({ grp_code: g, section: sc }).in("id", ids).eq("role", "student")); toast("اتغيّر ✅"); go("users"); },
    bulktg: async () => { const ids = [...document.querySelectorAll(".rsel:checked")].map((c) => Number(c.value)), t = [...document.querySelectorAll(".bg:checked")].map((c) => c.value); if (!ids.length) return toast("علّم على عناصر الأول"); if (!t.length) return toast("اختار جروب واحد على الأقل"); if (!confirm("تغيير جروبات " + ids.length + " عنصر؟")) return; must(await sb.from(cur.t).update({ targets: t }).in("id", ids)); toast("اتغيّر ✅"); go("content", { t: cur.t }); },
    back: () => go("content"),
    back2: () => (cur.ret ? go(cur.ret.tab, cur.ret.p) : go("content", { t: cur.t })),
    add: () => go("content", { t: cur.t, f: 1 }),
    edit: async (el) => { const row = must(await sb.from(cur.t).select("*").eq("id", el.dataset.id).single()); go("content", { t: cur.t, f: 1, row }); },
    rm: async (el) => { if (!confirm("متأكد من الحذف؟")) return; must(await sb.from(cur.t).delete().eq("id", el.dataset.id)); delete FK[cur.t]; toast("اتحذف"); go("content", { t: cur.t }); },
    rv: async (el) => { const d = T[cur.t], v = d.review === "approved" ? el.dataset.v === "1" : el.dataset.v; must(await sb.from(cur.t).update({ [d.review]: v }).eq("id", el.dataset.id)); go("content", { t: cur.t }); },
    gen: () => { const a = "abcdefghjkmnpqrstuvwxyz23456789"; let c = ""; const r = crypto.getRandomValues(new Uint8Array(8)); r.forEach((x) => (c += a[x % a.length])); document.getElementById("jc").value = c; },
    savereg: async () => { const mode = document.getElementById("sm").value, code = document.getElementById("jc").value.trim(); if (mode === "code" && code.length < 4) return toast("اكتب كود 4 حروف على الأقل"); await rpc("owner_set_setting", { k: "join_code", v: code }); await rpc("owner_set_setting", { k: "signup_mode", v: mode }); toast("اتحفظ ✅"); },
    savebn: async () => { await rpc("owner_set_setting", { k: "banner", v: document.getElementById("bn").value.trim() }); toast("اتحفظ ✅"); },
    maint: async (el) => { await rpc("owner_set_setting", { k: "maintenance", v: el.dataset.v }); toast("تمام ✅"); go("settings"); },
    pushtest: async () => {
      const { data } = await sb.auth.getSession();
      const r = await fetch(C.SUPABASE_URL + "/functions/v1/exam-push", { method: "POST", headers: { "Content-Type": "application/json", apikey: C.SUPABASE_ANON_KEY, Authorization: "Bearer " + data.session.access_token }, body: JSON.stringify({ mode: "test" }) }).then((x) => x.json());
      toast(r.ok ? "اتبعت (" + r.sent + " جهاز). شوفه على الموبايل." : "ما اتبعتش: " + (r.error || "جرّب تاني"));
    },
    so: async () => { if (!confirm("تسجيل خروج كل الطلبة؟")) return; await rpc("owner_signout_all"); toast("تم"); },
    mypw: async () => { const p = prompt("كلمة السر الجديدة (8 على الأقل):"); if (!p || p.length < 8) return toast("قصيرة"); must(await sb.auth.updateUser({ password: p })); toast("اتغيّرت ✅"); },
    backup: async () => {
      toast("جاري التجهيز...");
      const out = { exported_at: new Date().toISOString() };
      for (const k of Object.keys(T)) out[k] = must(await sb.from(k).select("*").limit(5000));
      out.profiles = must(await sb.from("profiles").select("id,name,phone,role,approved,year,grp,created_at").limit(5000));
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" })); a.download = "nursing-backup-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
    },
  };
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("[data-a]"); if (!el || !A[el.dataset.a]) return;
    if (el.tagName === "BUTTON" && el.disabled) return;
    try { await A[el.dataset.a](el); } catch (err) { toast(err.message); }
  });
  sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") { uid = null; } });
  start();
})();
