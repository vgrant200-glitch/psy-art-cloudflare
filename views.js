// قالب‌های HTML
import { ICONS, SERVICES, SESSION_TYPES, STATUSES, SERVICE_CARDS, STEPS, FAQ, CONTACT_KINDS } from "./content.js";
import { fa, jalali } from "./utils.js";

export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const sel = (on) => (on ? " selected" : "");
const chk = (on) => (on ? " checked" : "");
const csrf = (t) => `<input type="hidden" name="csrf_token" value="${esc(t)}">`;
const options = (obj, current) => Object.entries(obj)
  .map(([k, v]) => `<option value="${esc(k)}"${sel(k === current)}>${esc(v)}</option>`).join("");

export function page({ title = "آرامش و هنر", meta = "", bodyClass = "", body, v }) {
  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#3F4932">
<title>${esc(title)}</title>
${meta}
<link rel="stylesheet" href="/assets/style.css?v=${v}">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lalezar&family=Vazirmatn:wght@300;400;500;600;700&display=swap">
</head>
<body class="${bodyClass}">
${body}
<script src="/assets/app.js?v=${v}" defer></script>
</body>
</html>`;
}

const head = (title, sub = "") => `<div class="section-head reveal"><div class="orn">${ICONS.lotus}</div>
<h2 class="section-title">${title}</h2>${sub ? `<p class="section-sub">${sub}</p>` : ""}</div>`;

const STAR = "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.45L12 17.45 6.2 20.5l1.1-6.45-4.7-4.6 6.5-.95z";
const stars = (n) => `<span class="mini-stars" role="img" aria-label="${fa(n)} از ۵">${[1, 2, 3, 4, 5].map((i) => `<svg viewBox="0 0 24 24"${i <= n ? ' class="on"' : ""}><path d="${STAR}"/></svg>`).join("")}</span>`;

// سربرگ وسط‌چین با همان نقش نیلوفر، برای بخش‌های کشویی
const foldHead = (title, extra = "") => `<summary><div class="section-head"><div class="orn">${ICONS.lotus}</div><h2 class="section-title">${title}</h2>${extra}<span class="chev"></span></div></summary>`;

function reviewsBlock(reviews, summary, token, old) {
  const open = Object.keys(old).length ? " open" : "";
  const inputs = [1, 2, 3, 4, 5].map((n) => `<input type="radio" id="star${n}" name="rating" value="${n}"${chk(old.rating === n)} required><label for="star${n}" aria-label="${fa(n)} ستاره"${old.rating >= n ? ' class="on"' : ""}><svg viewBox="0 0 24 24"><path d="${STAR}"/></svg></label>`).join("");
  const score = summary.n ? `<div class="score">${stars(Math.round(summary.avg))}<span>${fa(summary.avg.toFixed(1).replace(".", "٫"))} از ۵ · ${fa(summary.n)} نظر</span></div>` : "";
  return `<section class="block" id="reviews"><div class="container">
<details class="fold reviews-fold"${open}>${foldHead("نظرات شما", score)}
<div class="reviews-body">
<form class="review-form" method="POST" action="/#reviews">${csrf(token)}<input type="hidden" name="form" value="review">
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<div class="field rating-field"><span class="lbl">امتیاز شما *</span><div class="stars">${inputs}</div><span class="rating-text" aria-live="polite"></span></div>
<div class="field"><label class="lbl" for="rname">نام و نام خانوادگی *</label><input id="rname" name="rname" minlength="3" maxlength="60" value="${esc(old.name)}" required></div>
<div class="field"><label class="lbl" for="comment">نظر شما *</label><textarea id="comment" name="comment" maxlength="1000" required>${esc(old.comment)}</textarea></div>
<p class="muted" style="font-size:12.5px">نام و نظر شما ممکن است در سایت برای همه نمایش داده شود.</p>
<button class="submit" type="submit">ثبت نظر</button></form>
${reviews.map((r) => `<article class="review"><span class="avatar" aria-hidden="true">${esc([...r.name][0])}</span><div class="who"><b>${esc(r.name)}</b>${stars(r.rating)}</div><p>${esc(r.comment)}</p><span></span><small>${esc(jalali(r.created_at))}</small></article>`).join("")}
</div></details></div></section>`;
}

export function home({ about, contacts, reviews, summary, inperson, inpersonAlign, flash, year, token, old = {}, oldReview = {}, v }) {
  const aboutHtml = about.length ? `<section class="block" id="about"><div class="container">
${about.map((s) => {
  const text = `<div class="about-text" style="text-align:${["right", "center", "left"].includes(s.align) ? s.align : "right"}">${esc(s.content)}</div>`;
  const seal = `<span class="seal" aria-hidden="true">${ICONS.lotus}</span>`;
  const title = `<h2 class="section-title">${esc(s.title)}</h2>`;
  return s.is_collapsible
    ? `<details class="fold about-card medal"><summary>${seal}${title}<span class="chev"></span></summary>${text}</details>`
    : `<article class="about-card medal">${seal}${title}${text}</article>`;
}).join("")}
</div></section>` : "";

  const contactHtml = contacts.length ? `<section class="block" id="contact"><div class="container">${head("ارتباط با ما")}
<div class="contact-row reveal">${contacts.map((c) => `<a class="contact-pill" href="${esc(c.url)}" aria-label="${esc(c.label)}"${["phone", "email"].includes(c.kind) ? "" : ' target="_blank" rel="noopener noreferrer"'}><span class="ci">${ICONS[c.kind] || ICONS.other}</span></a>`).join("")}</div></div></section>` : "";

  const body = `<nav class="site-nav"><div class="inner"><a class="brand" href="#top">${ICONS.lotus}آرامش و هنر</a></div></nav>
<header class="hero" id="top">
  <span class="eyebrow">${ICONS.lotus} مشاوره · هنر · رشد</span>
  <h1 class="tagline">شناخت فردی و روابط،<br><em>رشد و خلاقیت</em></h1>
  <div class="gold-line"></div>
  <p class="intro">همراه شما در مسیر سلامت روان، رشد فردی، تجربه هنری، فعالیت گروهی و برگزاری کارگاه‌های آموزشی جذاب</p>
  <div class="hero-actions">
    <a class="btn btn-ghost" href="#services">آشنایی با خدمات</a>
    <a class="btn btn-gold" href="#booking">رزرو مشاوره</a>
    <a class="btn btn-ghost btn-sm" href="#contact">راه‌های ارتباطی</a>
  </div>
</header>
<main>
${aboutHtml}
<section class="block alt" id="services"><div class="container">${head("خدمات ما", "سه مسیر برای شناخت بیشتر، رشد و تجربه‌ی خلاقانه")}
<div class="grid-3">${SERVICE_CARDS.map((c) => `<article class="card reveal"><div class="ico">${ICONS[c.icon]}</div><h3>${c.title}</h3><p>${c.text}</p></article>`).join("")}</div></div></section>
<section class="block" id="process"><div class="container">${head("روند کار", "رزرو ساده است؛ فقط سه قدم")}
<div class="steps">${STEPS.map(([n, t, d]) => `<div class="step reveal"><div class="num">${n}</div><h3>${t}</h3><p>${d}</p></div>`).join("")}</div></div></section>
<section class="block" id="booking"><div class="container"><div class="booking reveal">
<form class="booking-form" id="bookingForm" method="POST" action="/#booking" novalidate>
  ${csrf(token)}
  <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
  <div class="field" data-f="name"><label class="lbl" for="name">نام و نام خانوادگی *</label>
    <input id="name" name="name" maxlength="100" placeholder="نام خود را وارد کنید" autocomplete="name" value="${esc(old.name)}" required>
    <div class="err">لطفاً نام خود را وارد کنید.</div></div>
  <div class="field" data-f="phone"><label class="lbl" for="phone">شماره تماس *</label>
    <input id="phone" name="phone" type="tel" inputmode="tel" maxlength="30" dir="ltr" style="text-align:right" placeholder="۰۹۱۲۳۴۵۶۷۸۹" autocomplete="tel" value="${esc(old.phone)}" required>
    <div class="err">شماره تماس معتبر وارد کنید.</div></div>
  <div class="field" data-f="subject"><label class="lbl" for="subject">خدمت موردنظر *</label>
    <select id="subject" name="subject" required><option value="">انتخاب کنید</option>
    ${SERVICES.map((s) => `<option value="${s}"${sel(s === old.subject)}>${s}</option>`).join("")}</select>
    <div class="err">یکی از خدمات را انتخاب کنید.</div></div>
  <div class="field" data-f="session_type"><span class="lbl">نوع جلسه *</span>
    <div class="seg">${SESSION_TYPES.map((t) => `<label><input type="radio" name="session_type" value="${t}"${chk(t === old.session_type)}><span>${t}</span></label>`).join("")}</div>
    <div class="err">نوع جلسه را مشخص کنید.</div></div>
  ${inperson ? `<div class="field" id="inpersonNote"${(old.session_type || "").startsWith("حضوری") ? "" : " hidden"}><span class="lbl">اطلاعات جلسه حضوری</span><div class="inperson-box" style="text-align:${["right", "center", "left"].includes(inpersonAlign) ? inpersonAlign : "right"}">${esc(inperson)}</div></div>` : ""}
  <div class="field"><label class="lbl" for="notes">توضیحات بیشتر (اختیاری)</label>
    <textarea id="notes" name="notes" maxlength="2000" placeholder="اگر توضیح یا درخواست خاصی دارید، اینجا بنویسید…">${esc(old.notes)}</textarea>
    <div class="counter" id="cnt">${fa((old.notes || "").length)} / ۲۰۰۰</div></div>
  <button class="submit" type="submit">ثبت درخواست</button>
</form></div></div></section>
<section class="block alt" id="faq"><div class="container">${head("پرسش‌های متداول")}
<div class="faq reveal">${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></div></section>
${reviewsBlock(reviews, summary, token, oldReview)}
${contactHtml}
</main>
<footer class="site-footer"><p class="fbrand">آرامش و هنر</p><p class="fsub">شناخت، رشد و خلاقیت</p>
<small>© ${fa(year)}</small></footer>
<button class="to-top" aria-label="بازگشت به بالا">↑</button>
${flash ? `<div class="toast ${flash.kind === "ok" ? "ok" : "bad"}" role="status">${esc(flash.text)}</div>` : ""}`;

  return page({
    title: "آرامش و هنر | مشاوره روان‌شناسی، ذهن و هنر، کارگاه‌های آموزشی",
    meta: `<meta name="description" content="آرامش و هنر؛ مشاوره روان‌شناسی، ورکشاپ‌های ذهن و هنر و کارگاه‌های آموزشی. رزرو جلسه حضوری در تهران یا آنلاین.">
<link rel="canonical" href="https://psy-art.ir/">
<meta property="og:url" content="https://psy-art.ir/"><meta property="og:title" content="آرامش و هنر"><meta property="og:description" content="شناخت فردی و روابط، رشد و خلاقیت"><meta property="og:locale" content="fa_IR">`,
    body, v,
  });
}

const msg = (text, bad) => (text ? `<div class="msg${bad ? " bad" : ""}">${esc(text)}</div>` : "");

function admin({ title, cur, message, bad, content, token, v }) {
  const link = (href, key, label) => `<a href="${href}" class="${cur === key ? "cur" : ""}">${label}</a>`;
  return page({ title: `${title} | آرامش و هنر`, bodyClass: "admin-body", v, body: `<div class="admin-wrap">
<div class="admin-bar"><a class="back-arrow" href="/" title="بازگشت به سایت">←</a><nav>
${link("/admin/requests", "req", "درخواست‌ها")}${link("/admin/about", "about", "درباره")}${link("/admin/contact", "contact", "ارتباط")}${link("/admin/reviews", "reviews", "نظرات")}${link("/admin/booking", "booking", "فرم رزرو")}${link("/admin", "home", "داشبورد")}${link("/admin/password", "pass", "تغییر رمز")}
<form method="post" action="/admin/logout" style="display:inline">${csrf(token)}<button class="link" type="submit">خروج</button></form>
</nav></div>${msg(message, bad)}${content}</div>` });
}

const card = (title, inner, v) => page({ title: `${title} | آرامش و هنر`, bodyClass: "admin-body", v,
  body: `<main class="panel login-card"><div class="ico" style="margin:0 auto 14px">${ICONS.lotus}</div><h1>${title}</h1><div class="gold-line"></div>${inner}</main>` });

export const login = ({ error, notice, token, v }) => card("ورود مدیر", `${msg(notice)}${msg(error, true)}
<form method="POST" style="text-align:right">${csrf(token)}
<label>نام کاربری</label><input name="username" required autocomplete="username" autofocus>
<label>رمز عبور</label><input name="password" type="password" required autocomplete="current-password">
<button class="submit" type="submit">ورود</button></form>
<p><a href="/admin/forgot">فراموشی رمز عبور؟</a></p><p><a href="/">← بازگشت به سایت</a></p>`, v);

export const forgot = ({ message, sent, available, token, v }) => card("بازیابی رمز عبور", `${msg(message, !sent)}
${!available ? `<p>ارسال کد بازیابی تنظیم نشده است. برای تعیین رمز جدید، راهنمای README را ببینید.</p>`
  : sent ? `<p><a class="btn btn-gold" href="/admin/reset">وارد کردن کد و تعیین رمز جدید</a></p>`
  : `<form method="POST" style="text-align:right">${csrf(token)}<label>نام کاربری مدیر</label><input name="username" required autocomplete="username" autofocus>
<button class="submit" type="submit">ارسال کد بازیابی</button></form>`}
<p><a href="/admin/login">← بازگشت به ورود</a></p>`, v);

export const reset = ({ message, token, v }) => card("تعیین رمز جدید", `${msg(message, true)}
<form method="POST" style="text-align:right">${csrf(token)}
<label>کد بازیابی ۶ رقمی</label><input name="code" required maxlength="6" inputmode="numeric" autofocus>
<label>رمز جدید (حداقل ۸ کاراکتر)</label><input name="new" type="password" required minlength="8" autocomplete="new-password">
<label>تکرار رمز جدید</label><input name="again" type="password" required minlength="8" autocomplete="new-password">
<button class="submit" type="submit">ثبت رمز جدید</button></form><p><a href="/admin/login">← بازگشت به ورود</a></p>`, v);

export const password = (p) => admin({ ...p, title: "تغییر رمز", cur: "pass", content: `<div class="panel" style="max-width:520px"><h2>تغییر رمز عبور</h2>
<form method="post">${csrf(p.token)}
<label>رمز فعلی</label><input type="password" name="current" required autocomplete="current-password">
<label>رمز جدید (حداقل ۸ کاراکتر)</label><input type="password" name="new" required minlength="8" autocomplete="new-password">
<label>تکرار رمز جدید</label><input type="password" name="again" required minlength="8" autocomplete="new-password">
<button class="btn-sm" style="margin-top:14px" type="submit">ذخیره رمز جدید</button></form></div>` });

export const dashboard = (p) => admin({ ...p, title: "داشبورد", cur: "home", content: `<div class="tiles">
<a class="tile" href="/admin/requests">مدیریت درخواست‌ها<small>جست‌وجو، وضعیت، خروجی اکسل</small></a>
<a class="tile" href="/admin/about">منوی درباره من<small>افزودن، ترتیب و نمایش بخش‌ها</small></a>
<a class="tile" href="/admin/contact">ارتباط با ما<small>اینستاگرام، واتساپ، تلگرام و…</small></a>
<a class="tile" href="/admin/reviews">نظرات<small>${fa(p.pending)} نظر در انتظار تأیید</small></a>
<a class="tile" href="/admin/booking">فرم رزرو<small>متن جلسه حضوری</small></a></div>
<div class="stats">
<div class="stat"><small>کل درخواست‌ها</small><b>${fa(p.stats.total)}</b></div>
<div class="stat"><small>درخواست‌های جدید</small><b>${fa(p.stats.new)}</b></div>
<div class="stat"><small>امروز</small><b>${fa(p.stats.today)}</b></div>
<div class="stat"><small>آنلاین / حضوری</small><b>${fa(p.stats.online)} / ${fa(p.stats.inperson)}</b></div></div>
<div class="panel"><div class="bars">${p.chart.map((d) => `<div class="bar"><em>${fa(d.count)}</em><i data-h="${d.pct}"></i><span>${d.label}</span></div>`).join("")}</div></div>` });

export function requests(p) {
  const qs = (extra) => esc(new URLSearchParams({ q: p.q, status: p.status, ...extra }).toString());
  const items = p.rows.map((r) => `<div class="item s-${esc(r.status)}"><div class="head">
<label><input type="checkbox" name="selected_ids" value="${r.id}"> <b>#${fa(r.num)} — ${esc(r.name)}</b></label>
<span class="badge ${esc(r.status)}">${esc(STATUSES[r.status] || r.status)}</span></div>
<p><b>تلفن:</b> <span dir="ltr">${esc(r.phone)}</span></p>
<p><b>خدمت:</b> ${esc(r.subject)} &nbsp;·&nbsp; <b>نوع جلسه:</b> ${esc(r.session_type || "در نسخه‌ی قبلی ثبت نشده")}</p>
<p><b>زمان ثبت:</b> ${esc(jalali(r.created_at))}</p>
<p><b>توضیحات:</b> ${esc(r.notes || "—")}</p>
<div class="quick"><a href="${esc(r.tel)}">تماس</a>${r.wa ? `<a href="${esc(r.wa)}" target="_blank" rel="noopener noreferrer">واتساپ</a>` : ""}</div></div>`).join("");

  // فقط صفحه‌های نزدیک، اول و آخر
  const nums = [...new Set([1, p.page - 2, p.page - 1, p.page, p.page + 1, p.page + 2, p.pages])]
    .filter((n) => n >= 1 && n <= p.pages).sort((a, b) => a - b);
  const pager = nums.map((n) => (n === p.page ? `<span>${fa(n)}</span>` : `<a href="/admin/requests?${qs({ page: n })}">${fa(n)}</a>`)).join("");

  return admin({ ...p, title: "درخواست‌ها", cur: "req", content: `<div class="panel"><h1>درخواست‌های ثبت‌شده</h1>
<p class="muted">${fa(p.total)} نتیجه</p>
<form class="toolbar" method="get" action="/admin/requests">
<input name="q" value="${esc(p.q)}" placeholder="جست‌وجوی نام، شماره، توضیحات…">
<select name="status" style="width:auto"><option value="">همه‌ی وضعیت‌ها</option>${options(STATUSES, p.status)}</select>
<button class="btn-sm" type="submit">اعمال فیلتر</button>
<a class="btn-sm light" href="/admin/export.csv?${qs({})}" style="display:inline-block">دریافت CSV</a></form>
${p.rows.length ? `<form method="POST" action="/admin/requests?${qs({ page: p.page })}" data-confirm>${csrf(p.token)}
<div class="toolbar"><label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" id="selectAll"> انتخاب همه</label>
<select name="status_value" style="width:auto">${options(STATUSES)}</select>
<button class="btn-sm light" name="action" value="bulk_status" type="submit">تغییر وضعیت انتخاب‌شده‌ها</button>
<button class="btn-sm danger" name="action" value="bulk_delete" type="submit" data-confirm="انتخاب‌شده‌ها حذف شوند؟ این کار قابل بازگشت نیست.">حذف انتخاب‌شده‌ها</button></div>
${items}</form><div class="pager">${pager}</div>` : `<p>درخواستی پیدا نشد.</p>`}</div>` });
}

const rowActions = (token, idName, id, confirmText) => `<div class="row-actions">
${[["up", "↑ بالا"], ["down", "↓ پایین"], ["toggle", "مخفی/نمایش"]].map(([a, l]) => `<form method="post">${csrf(token)}<input type="hidden" name="action" value="${a}"><input type="hidden" name="${idName}" value="${id}"><button class="btn-sm light" type="submit">${l}</button></form>`).join("")}
<form method="post" data-confirm>${csrf(token)}<input type="hidden" name="action" value="delete"><input type="hidden" name="${idName}" value="${id}"><button class="btn-sm danger" type="submit" data-confirm="${confirmText}">حذف</button></form></div>`;

const badge = (on) => `<span class="badge ${on ? "done" : "cancelled"}">${on ? "نمایش داده می‌شود" : "مخفی است"}</span>`;
const collapseBox = (on) => `<label><input type="checkbox" name="collapsible" value="1"${chk(on)}> حالت کشویی (متن با کلیک روی عنوان باز شود)</label>`;
const aligns = { right: "راست", center: "وسط", left: "چپ" };

export const about = (p) => admin({ ...p, title: "مدیریت درباره من", cur: "about", content: `<div class="panel"><h2>افزودن بخش جدید</h2>
<form method="post">${csrf(p.token)}<input type="hidden" name="action" value="add">
<label>عنوان</label><input name="title" maxlength="200" required>
<label>متن</label><textarea name="content" rows="6" maxlength="8000"></textarea>
<label>چینش متن</label><select name="align">${options(aligns, "right")}</select>
${collapseBox(false)}
<button class="btn-sm" style="margin-top:12px" type="submit">افزودن</button></form></div>
${p.sections.map((s) => `<div class="panel"><form method="post">${csrf(p.token)}<input type="hidden" name="action" value="update"><input type="hidden" name="section_id" value="${s.id}">
<label>عنوان</label><input name="title" value="${esc(s.title)}" required maxlength="200">
<label>متن</label><textarea name="content" rows="6" maxlength="8000">${esc(s.content)}</textarea>
<label>چینش متن</label><select name="align">${options(aligns, s.align || "right")}</select>
${collapseBox(s.is_collapsible)}
<button class="btn-sm" style="margin-top:12px" type="submit">ذخیره تغییرات</button></form>
<p>وضعیت: ${badge(s.is_visible)}</p>${rowActions(p.token, "section_id", s.id, "این بخش حذف شود؟")}</div>`).join("")
  || `<div class="panel"><p>هنوز بخشی اضافه نشده است.</p></div>`}` });

export const contact = (p) => admin({ ...p, title: "مدیریت ارتباط", cur: "contact", content: `<div class="panel"><h2>افزودن راه ارتباطی</h2>
<form method="post">${csrf(p.token)}<input type="hidden" name="action" value="add">
<label>نوع ارتباط</label><select name="kind" required>${options(CONTACT_KINDS)}</select>
<label>عنوان نمایشی</label><input name="label" maxlength="60" placeholder="مثلاً صفحه اینستاگرام" required>
<label>آیدی، شماره یا لینک</label><input name="value" maxlength="200" placeholder="آیدی یا شماره؛ برای «سایر» لینک کامل https://" required>
<button class="btn-sm" style="margin-top:12px" type="submit">افزودن</button></form></div>
${p.contacts.map((c) => `<div class="panel"><form method="post">${csrf(p.token)}<input type="hidden" name="action" value="update"><input type="hidden" name="id" value="${c.id}">
<label>نوع ارتباط</label><select name="kind">${options(CONTACT_KINDS, c.kind)}</select>
<label>عنوان نمایشی</label><input name="label" value="${esc(c.label)}" required maxlength="60">
<label>آیدی، شماره یا لینک</label><input name="value" value="${esc(c.value)}" required maxlength="200">
<button class="btn-sm" style="margin-top:12px" type="submit">ذخیره تغییرات</button></form>
<p>وضعیت: ${badge(c.is_visible)}${c.ok ? "" : ` <span class="badge cancelled">مقدار نامعتبر؛ در سایت نمایش داده نمی‌شود</span>`}</p>
${rowActions(p.token, "id", c.id, "این راه ارتباطی حذف شود؟")}</div>`).join("")
  || `<div class="panel"><p>هنوز راه ارتباطی ثبت نشده است.</p></div>`}` });

export const reviewsAdmin = (p) => admin({ ...p, title: "مدیریت نظرات", cur: "reviews", content: `<div class="panel"><h2>تنظیمات نظرات</h2>
<form method="post">${csrf(p.token)}<input type="hidden" name="action" value="settings">
<label><input type="checkbox" name="auto" value="1"${chk(p.auto)}> نظرات بدون تأیید من نمایش داده شوند</label>
<button class="btn-sm" style="margin-top:12px" type="submit">ذخیره</button></form></div>
${p.reviews.map((r) => `<div class="panel"><b>${esc(r.name)}</b> — <span>${stars(r.rating)}</span><p style="white-space:pre-line">${esc(r.comment)}</p>
<p class="muted">${esc(jalali(r.created_at))}</p><p>وضعیت: ${badge(r.is_visible)}</p><div class="row-actions">
<form method="post">${csrf(p.token)}<input type="hidden" name="action" value="toggle"><input type="hidden" name="id" value="${r.id}"><button class="btn-sm light" type="submit">${r.is_visible ? "مخفی کردن" : "تأیید و نمایش"}</button></form>
<form method="post" data-confirm>${csrf(p.token)}<input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="${r.id}"><button class="btn-sm danger" type="submit" data-confirm="این نظر حذف شود؟">حذف</button></form></div></div>`).join("")
  || `<div class="panel"><p>هنوز نظری ثبت نشده است.</p></div>`}` });

export const bookingAdmin = (p) => admin({ ...p, title: "فرم رزرو", cur: "booking", content: `<div class="panel"><h2>متن جلسه حضوری</h2>
<p class="muted">وقتی کاربر «حضوری» را انتخاب کند، این متن زیر آن نمایش داده می‌شود.</p>
<form method="post">${csrf(p.token)}
<label><input type="checkbox" name="enabled" value="1"${chk(p.enabled)}> فعال</label>
<label>متن (مثلاً آدرس، روزهای حضور، هزینه)</label><textarea name="text" rows="6" maxlength="2000">${esc(p.text)}</textarea>
<label>چینش متن</label><select name="align">${options(aligns, p.align)}</select>
<button class="btn-sm" style="margin-top:12px" type="submit">ذخیره</button></form></div>
<div class="panel"><h2>اعلان روی گوشی (تلگرام / بله)</h2><p class="muted">${p.bots ? `تنظیم شده است: ${fa(p.bots)} گیرنده.` : "هنوز تنظیم نشده است."}</p>
<form method="post">${csrf(p.token)}<input type="hidden" name="action" value="test"><button class="btn-sm" type="submit">ارسال پیام آزمایشی</button></form></div>` });
