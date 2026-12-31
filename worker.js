// آرامش و هنر — Cloudflare Worker + D1
import { CSS, JS, SERVICES, SESSION_TYPES, STATUSES, CONTACT_KINDS } from "./content.js";
import { fa, toEn, toJalali, tehranNow, JALALI_MONTHS, contactUrl } from "./utils.js";
import * as views from "./views.js";

const SITE = "https://psy-art.ir"; // آدرس اصلی سایت برای موتورهای جست‌وجو
const PER_PAGE = 15;
const MAX_BODY = 64 * 1024;
const PBKDF2_ITERATIONS = 20000; // کم نگه داشته شده تا در سقف CPU پلن رایگان بماند
const PHONE_RE = /^\+?[0-9][0-9\s\-]{6,19}$/;
const V = String([...CSS + JS].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7));
const enc = new TextEncoder();

/* ---------- دیتابیس ---------- */
const q = (env, sql, ...args) => env.DB.prepare(sql).bind(...args);
const all = async (env, sql, ...args) => (await q(env, sql, ...args).all()).results;
const first = (env, sql, ...args) => q(env, sql, ...args).first();
const run = async (env, sql, ...args) => (await q(env, sql, ...args).run()).meta.changes;
const getSetting = async (env, key) => (await first(env, "SELECT value FROM settings WHERE key = ?", key))?.value ?? "";
const setSetting = (env, key, value) => run(env,
  "INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", key, String(value));

let ready; // جدول‌ها یک بار در هر نمونه‌ی Worker ساخته می‌شوند
async function setup(env) {
  await env.DB.batch([
    `CREATE TABLE IF NOT EXISTS appointments (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, phone TEXT NOT NULL,
       subject TEXT NOT NULL, session_type TEXT, notes TEXT, created_at TEXT, status TEXT NOT NULL DEFAULT 'new')`,
    `CREATE TABLE IF NOT EXISTS contact_methods (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, label TEXT NOT NULL,
       value TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, is_visible INTEGER NOT NULL DEFAULT 1)`,
    `CREATE TABLE IF NOT EXISTS about_sections (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, content TEXT NOT NULL DEFAULT '',
       position INTEGER NOT NULL DEFAULT 0, is_visible INTEGER NOT NULL DEFAULT 1, align TEXT NOT NULL DEFAULT 'right')`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, rating INTEGER NOT NULL,
       comment TEXT NOT NULL, created_at TEXT NOT NULL, is_visible INTEGER NOT NULL DEFAULT 0)`,
    `CREATE TABLE IF NOT EXISTS attempts (bucket TEXT NOT NULL, at INTEGER NOT NULL)`,
  ].map((s) => env.DB.prepare(s)));
  // ستون تازه برای دیتابیسی که از قبل ساخته شده (داده‌ها دست نمی‌خورند)
  if (!(await all(env, "PRAGMA table_info(about_sections)")).some((c) => c.name === "is_collapsible")) {
    await run(env, "ALTER TABLE about_sections ADD COLUMN is_collapsible INTEGER NOT NULL DEFAULT 0")
      .catch((e) => { if (!/duplicate column/i.test(e.message)) throw e; });
  }
  await run(env, "INSERT OR IGNORE INTO settings(key, value) VALUES('secret_key', ?)", hex(random(32)));
}

/* ---------- رمزنگاری ---------- */
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s) => new Uint8Array((s.match(/../g) || []).map((h) => parseInt(h, 16)));
const sha = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
const sameText = async (a, b) => safeEqual(await sha(a), await sha(b));

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(text)));
}

async function hashPassword(password, salt = random(16)) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS }, key, 256);
  return `${hex(salt)}:${hex(bits)}`;
}

// تا وقتی رمز از پنل عوض نشده، همان متغیر ADMIN_PASSWORD معتبر است
async function checkPassword(env, password) {
  const stored = await getSetting(env, "admin_password_hash");
  if (stored) return safeEqual(await hashPassword(password, unhex(stored.split(":")[0])), stored);
  const initial = env.ADMIN_PASSWORD || "";
  return initial.length >= 12 && (await sameText(password, initial));
}

async function changePassword(env, password) {
  await setSetting(env, "admin_password_hash", await hashPassword(password));
  // همه‌ی نشست‌های قبلی مدیر باطل می‌شوند
  await setSetting(env, "session_version", hex(random(8)));
}

/* ---------- نشست (کوکی امضاشده) ---------- */
const b64 = (s) => btoa(String.fromCharCode(...enc.encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

async function readSession(request, secret) {
  const m = /(?:^|;\s*)sess=([^;]+)/.exec(request.headers.get("Cookie") || "");
  if (!m) return {};
  const [data, sig] = m[1].split(".");
  if (!data || !sig || !safeEqual(sig, await hmac(secret, data))) return {};
  try {
    const s = JSON.parse(unb64(data));
    return s.exp > Date.now() ? s : {};
  } catch { return {}; }
}

/* ---------- محدودیت تلاش ---------- */
async function tooMany(env, bucket, limit) {
  const since = Date.now() - 600_000;
  await run(env, "DELETE FROM attempts WHERE at < ?", since);
  return (await first(env, "SELECT COUNT(*) AS n FROM attempts WHERE bucket = ?", bucket)).n >= limit;
}
const addAttempt = (env, bucket) => run(env, "INSERT INTO attempts(bucket, at) VALUES(?, ?)", bucket, Date.now());

/* ---------- ارسال کد بازیابی ---------- */
const emailReady = (env) => env.RESEND_API_KEY && env.RESET_EMAIL;
const smsReady = (env) => env.KAVENEGAR_API_KEY && env.RESET_PHONE;
// پیام به گوشی مدیران با ربات تلگرام و/یا بله. CHAT_ID می‌تواند چند عدد جدا با ویرگول باشد.
const BOTS = [
  { base: "https://api.telegram.org", token: "TELEGRAM_TOKEN", chats: "TELEGRAM_CHAT_ID" },
  { base: "https://tapi.bale.ai", token: "BALE_TOKEN", chats: "BALE_CHAT_ID" },
];
const botTargets = (env) => BOTS.flatMap((b) => (env[b.token] ? String(env[b.chats] || "").split(/[,،\s]+/).filter(Boolean)
  .map((chat) => ({ url: `${b.base}/bot${env[b.token].trim()}/sendMessage`, chat: toEn(chat) })) : []));
const botReady = (env) => botTargets(env).length > 0;

// هرگز خطا پرتاب نمی‌کند؛ خروجی: تعداد موفق و کل گیرنده‌ها
async function notify(env, text) {
  const results = await Promise.all(botTargets(env).map(async (t) => {
    try {
      const r = await fetch(t.url, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: t.chat, text }), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) console.log("ارسال پیام ربات ناموفق بود", r.status);
      return r.ok;
    } catch (e) {
      console.log("ارسال پیام ربات ناموفق بود", e.name);
      return false;
    }
  }));
  return { ok: results.filter(Boolean).length, total: results.length };
}

async function sendCode(env, code) {
  const text = `کد بازیابی رمز مدیریت: ${code}\nاعتبار: ۱۵ دقیقه`;
  const jobs = [];
  await notify(env, text);
  if (emailReady(env)) jobs.push(fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.RESEND_FROM || "onboarding@resend.dev", to: [env.RESET_EMAIL], subject: "کد بازیابی رمز مدیریت سایت", text }),
  }));
  if (smsReady(env)) {
    const params = { receptor: env.RESET_PHONE, message: text };
    if (env.KAVENEGAR_SENDER) params.sender = env.KAVENEGAR_SENDER;
    jobs.push(fetch(`https://api.kavenegar.com/v1/${encodeURIComponent(env.KAVENEGAR_API_KEY)}/sms/send.json`,
      { method: "POST", body: new URLSearchParams(params) }));
  }
  for (const r of await Promise.allSettled(jobs)) {
    if (r.status === "rejected" || !r.value.ok) console.log("ارسال کد بازیابی ناموفق بود", r.reason?.message ?? r.value?.status);
  }
}

/* ---------- ابزار درخواست/پاسخ ---------- */
const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
const html = (body, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
const redirect = (to) => new Response(null, { status: 303, headers: { Location: to } });
const errorPage = (text, status) => html(
  `<!DOCTYPE html><meta charset=utf-8><meta name=viewport content="width=device-width"><body dir=rtl style="font-family:Tahoma;padding:40px;text-align:center"><h2>${text}</h2><a href="/">بازگشت به صفحه اصلی</a></body>`, status);
const intId = (v) => (/^\d{1,15}$/.test(v || "") ? Number(v) : 0);

/* ---------- صفحه‌ی اصلی ---------- */
async function homePage(ctx) {
  const { env, s, form } = ctx;
  let old = {}, oldReview = {};
  if (form?.get("form") === "review") {
    if (form.get("website")) return redirect("/");
    const get = (k) => (form.get(k) || "").trim();
    oldReview = { name: get("rname").slice(0, 60), rating: intId(get("rating")), comment: get("comment").replace(/\r\n/g, "\n").slice(0, 1000) };
    const bucket = `review:${ctx.ip}`;
    if (await tooMany(env, bucket, 3)) {
      s.flash = { kind: "bad", text: "لطفاً چند دقیقه صبر کنید و دوباره تلاش کنید." };
    } else if (oldReview.name.length >= 3 && oldReview.rating >= 1 && oldReview.rating <= 5 && oldReview.comment) {
      const auto = (await getSetting(env, "reviews_auto")) === "1";
      await run(env, "INSERT INTO reviews (name, rating, comment, created_at, is_visible) VALUES (?,?,?,?,?)",
        oldReview.name, oldReview.rating, oldReview.comment, tehranNow(), auto ? 1 : 0);
      await addAttempt(env, bucket);
      s.flash = { kind: "ok", text: auto ? "نظر شما ثبت شد. سپاسگزاریم." : "نظر شما ثبت شد و پس از تأیید نمایش داده می‌شود." };
      return redirect("/#reviews");
    } else {
      s.flash = { kind: "bad", text: "لطفاً نام، امتیاز و متن نظر را کامل کنید." };
    }
  } else if (form) {
    if (form.get("website")) return redirect("/"); // تله‌ی ربات
    const get = (k) => (form.get(k) || "").trim();
    old = { name: get("name").slice(0, 100), phone: toEn(get("phone")).slice(0, 30), subject: get("subject"),
      session_type: get("session_type"), notes: get("notes").slice(0, 2000) };
    const bucket = `book:${ctx.ip}`;
    if (Date.now() - (s.last || 0) < 20_000 || (await tooMany(env, bucket, 10))) {
      s.flash = { kind: "bad", text: "لطفاً چند دقیقه صبر کنید و دوباره تلاش کنید." };
    } else if (old.name.length >= 3 && PHONE_RE.test(old.phone) && SERVICES.includes(old.subject) && SESSION_TYPES.includes(old.session_type)) {
      await run(env, "INSERT INTO appointments (name, phone, subject, session_type, notes, created_at, status) VALUES (?,?,?,?,?,?,'new')",
        old.name, old.phone, old.subject, old.session_type, old.notes, tehranNow());
      // توضیحات مراجع عمداً در پیام فرستاده نمی‌شود
      ctx.waitUntil(notify(env, `درخواست رزرو جدید\nنام: ${old.name}\nتلفن: ${old.phone}\nخدمت: ${old.subject}\nنوع جلسه: ${old.session_type}`));
      await addAttempt(env, bucket);
      s.last = Date.now();
      s.flash = { kind: "ok", text: "درخواست شما با موفقیت ثبت شد. به‌زودی با شما تماس می‌گیریم." };
      return redirect("/#booking");
    } else {
      s.flash = { kind: "bad", text: "لطفاً نام، شماره تماس معتبر، خدمت و نوع جلسه را تکمیل کنید." };
    }
    // در صورت خطا فرم دوباره با همان مقادیر نشان داده می‌شود
  }
  const about = await all(env, "SELECT title, content, align, is_collapsible FROM about_sections WHERE is_visible = 1 ORDER BY position, id");
  const contacts = (await all(env, "SELECT kind, label, value FROM contact_methods WHERE is_visible = 1 ORDER BY position, id"))
    .map((r) => ({ ...r, url: contactUrl(r.kind, r.value) })).filter((r) => r.url);
  const reviews = await all(env, "SELECT name, rating, comment, created_at FROM reviews WHERE is_visible = 1 ORDER BY id DESC LIMIT 30");
  const inperson = (await getSetting(env, "inperson_enabled")) === "1" ? await getSetting(env, "inperson_text") : "";
  const summary = await first(env, "SELECT COUNT(*) AS n, COALESCE(AVG(rating), 0) AS avg FROM reviews WHERE is_visible = 1");
  const inpersonAlign = await getSetting(env, "inperson_align");
  const flash = s.flash;
  delete s.flash;
  const [y, m, d] = tehranNow().slice(0, 10).split("-").map(Number);
  return html(views.home({ about, contacts, reviews, summary, inperson, inpersonAlign, flash, old, oldReview, year: toJalali(y, m, d)[0], token: ctx.token(), v: V }));
}

/* ---------- ورود و بازیابی ---------- */
async function loginPage(ctx) {
  const { env, s, form } = ctx;
  let error = "";
  if (form) {
    const bucket = `login:${ctx.ip}`;
    if (await tooMany(env, bucket, 5)) error = "تلاش‌های ناموفق زیاد بود. ده دقیقه بعد دوباره امتحان کنید.";
    else if (!(await getSetting(env, "admin_password_hash")) && (env.ADMIN_PASSWORD || "").length < 12) {
      error = "متغیر ADMIN_PASSWORD (حداقل ۱۲ کاراکتر) در کلودفلر تنظیم نشده است.";
    } else {
      const userOk = await sameText(form.get("username") || "", (env.ADMIN_USERNAME || "admin").trim());
      const passOk = await checkPassword(env, form.get("password") || "");
      if (userOk && passOk) {
        ctx.s = { admin: true, ver: await getSetting(env, "session_version") };
        await run(env, "DELETE FROM attempts WHERE bucket = ?", bucket);
        return redirect("/admin");
      }
      await addAttempt(env, bucket);
      error = "نام کاربری یا رمز عبور اشتباه است.";
    }
  }
  const notice = s.notice;
  delete s.notice;
  return html(views.login({ error, notice, token: ctx.token(), v: V }));
}

async function forgotPage(ctx) {
  const { env, form } = ctx;
  const available = Boolean(botReady(env) || emailReady(env) || smsReady(env));
  let message = "", sent = false;
  if (form && available) {
    const bucket = `forgot:${ctx.ip}`;
    if (await tooMany(env, bucket, 3)) message = "درخواست‌های زیاد بود. ده دقیقه بعد دوباره امتحان کنید.";
    else {
      await addAttempt(env, bucket);
      if (await sameText(form.get("username") || "", (env.ADMIN_USERNAME || "admin").trim())) {
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
        await setSetting(env, "reset_code_hash", await hmac(ctx.secret, code));
        await setSetting(env, "reset_code_expires", Date.now() + 15 * 60_000);
        await setSetting(env, "reset_code_tries", 0);
        ctx.waitUntil(sendCode(env, code));
      }
      sent = true; // پاسخ یکسان تا نام کاربری لو نرود
      message = "اگر نام کاربری درست باشد، کد ۶ رقمی به ایمیل/شماره ثبت‌شده‌ی مدیر ارسال می‌شود.";
    }
  }
  return html(views.forgot({ message, sent, available, token: ctx.token(), v: V }));
}

async function resetPage(ctx) {
  const { env, form, s } = ctx;
  let message = "";
  if (form) {
    const code = toEn((form.get("code") || "").trim());
    const pass = form.get("new") || "";
    const bucket = `reset:${ctx.ip}`;
    const stored = await getSetting(env, "reset_code_hash");
    if (await tooMany(env, bucket, 5)) message = "تلاش‌های ناموفق زیاد بود. ده دقیقه بعد دوباره امتحان کنید.";
    else if (!stored || Date.now() > Number(await getSetting(env, "reset_code_expires"))) {
      message = "کد بازیابی نامعتبر یا منقضی‌شده است. دوباره درخواست بدهید.";
    } else {
      // هر کد حداکثر ۵ تلاش دارد، از هر آی‌پی که باشد
      const tries = await first(env, "UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = 'reset_code_tries' RETURNING value");
      if (Number(tries?.value) > 5 || !safeEqual(await hmac(ctx.secret, code), stored)) {
        await addAttempt(env, bucket);
        message = "کد وارد‌شده صحیح نیست یا تعداد تلاش‌ها تمام شده است.";
      } else if (pass.length < 8 || pass !== form.get("again")) {
        message = "رمز جدید باید حداقل ۸ کاراکتر باشد و با تکرارش یکسان باشد.";
      } else {
        await changePassword(env, pass);
        await setSetting(env, "reset_code_hash", "");
        s.notice = "رمز عبور با موفقیت تغییر کرد. اکنون وارد شوید.";
        return redirect("/admin/login");
      }
    }
  }
  return html(views.reset({ message, token: ctx.token(), v: V }));
}

/* ---------- پنل مدیریت ---------- */
const adminProps = (ctx) => {
  const flash = ctx.s.flash;
  delete ctx.s.flash;
  return { token: ctx.token(), v: V, message: flash?.text, bad: flash?.bad };
};
const done = (ctx, to, text, bad = false) => {
  if (text) ctx.s.flash = { text, bad };
  return redirect(to);
};

async function dashboardPage(ctx) {
  const today = tehranNow().slice(0, 10);
  const stats = await first(ctx.env, `SELECT COUNT(*) AS total,
    COALESCE(SUM(status = 'new'), 0) AS new,
    COALESCE(SUM(session_type = 'آنلاین'), 0) AS online,
    COALESCE(SUM(session_type LIKE 'حضوری%'), 0) AS inperson,
    COALESCE(SUM(substr(created_at,1,10) = ?), 0) AS today FROM appointments`, today);
  const days = [...Array(7).keys()].map((i) => new Date(Date.parse(today) - (6 - i) * 86_400_000).toISOString().slice(0, 10));
  const rows = await all(ctx.env, "SELECT substr(created_at,1,10) AS d, COUNT(*) AS n FROM appointments WHERE created_at >= ? GROUP BY 1", days[0]);
  const byDay = Object.fromEntries(rows.map((r) => [r.d, r.n]));
  const peak = Math.max(1, ...days.map((d) => byDay[d] || 0));
  const chart = days.map((d) => {
    const [, jm, jd] = toJalali(...d.split("-").map(Number));
    const count = byDay[d] || 0;
    return { count, pct: Math.round((count / peak) * 100), label: fa(`${jd} ${JALALI_MONTHS[jm - 1]}`) };
  });
  const pending = (await first(ctx.env, "SELECT COUNT(*) AS n FROM reviews WHERE is_visible = 0")).n;
  return html(views.dashboard({ ...adminProps(ctx), stats, chart, pending }));
}

// شماره‌ی نمایشی: همیشه از ۱ و پشت سر هم؛ شناسه‌ی داخلی دیتابیس تغییر نمی‌کند
const NUMBERED = "(SELECT *, ROW_NUMBER() OVER (ORDER BY id) AS num FROM appointments)";

function filters(url) {
  const search = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const raw = url.searchParams.get("status") || "";
  const status = Object.hasOwn(STATUSES, raw) ? raw : "";
  const where = [], params = [];
  if (search) {
    // instr به جای LIKE: D1 طول الگوی LIKE را محدود می‌کند و فارسی زود از حد رد می‌شود
    where.push("(instr(name, ?) OR instr(phone, ?) OR instr(COALESCE(notes,''), ?) OR instr(subject, ?))");
    params.push(search, toEn(search), search, search);
  }
  if (status) { where.push("status = ?"); params.push(status); }
  return { search, status, params, clause: where.length ? "WHERE " + where.join(" AND ") : "" };
}

async function requestsPage(ctx) {
  const { env, url, form } = ctx;
  if (form) {
    const back = "/admin/requests" + url.search;
    const ids = form.getAll("selected_ids").map(intId).filter(Boolean).slice(0, 50);
    if (!ids.length) return done(ctx, back, "لطفاً حداقل یک درخواست را انتخاب کنید.", true);
    const ph = ids.map(() => "?").join(",");
    const action = form.get("action");
    if (action === "bulk_delete") {
      const n = await run(env, `DELETE FROM appointments WHERE id IN (${ph})`, ...ids);
      return done(ctx, back, `${fa(n)} درخواست حذف شد.`);
    }
    const sv = form.get("status_value");
    if (action === "bulk_status" && Object.hasOwn(STATUSES, sv)) {
      const n = await run(env, `UPDATE appointments SET status = ? WHERE id IN (${ph})`, sv, ...ids);
      return done(ctx, back, `وضعیت ${fa(n)} درخواست تغییر کرد.`);
    }
    return redirect(back);
  }
  const f = filters(url);
  const total = (await first(env, `SELECT COUNT(*) AS n FROM appointments ${f.clause}`, ...f.params)).n;
  const pages = Math.max(Math.ceil(total / PER_PAGE), 1);
  const page = Math.min(Math.max(intId(url.searchParams.get("page")), 1), pages);
  const rows = (await all(env, `SELECT * FROM ${NUMBERED} ${f.clause} ORDER BY id DESC LIMIT ? OFFSET ?`,
    ...f.params, PER_PAGE, (page - 1) * PER_PAGE))
    .map((r) => ({ ...r, tel: "tel:" + toEn(r.phone).replace(/[^0-9+]/g, ""), wa: contactUrl("whatsapp", r.phone), status: r.status || "new" }));
  return html(views.requests({ ...adminProps(ctx), rows, total, pages, page, q: f.search, status: f.status }));
}

const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // جلوگیری از اجرای فرمول در اکسل
  return `"${s.replace(/"/g, '""')}"`;
};

async function exportCsv(ctx) {
  const f = filters(ctx.url);
  const rows = await all(ctx.env, `SELECT * FROM ${NUMBERED} ${f.clause} ORDER BY id DESC`, ...f.params);
  const lines = [["شماره", "نام", "تلفن", "خدمت", "نوع جلسه", "وضعیت", "زمان ثبت", "توضیحات"],
    ...rows.map((r) => [r.num, r.name, r.phone, r.subject, r.session_type, STATUSES[r.status] || r.status, r.created_at, r.notes])];
  return new Response("\ufeff" + lines.map((l) => l.map(csvCell).join(",")).join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=requests.csv", "Cache-Control": "no-store" },
  });
}

// table فقط از داخل کد می‌آید، نه از کاربر
async function moveItem(env, table, id, direction) {
  const ids = (await all(env, `SELECT id FROM ${table} ORDER BY position, id`)).map((r) => r.id);
  const i = ids.indexOf(id);
  if (i < 0) return;
  const j = direction === "up" ? i - 1 : i + 1;
  if (j >= 0 && j < ids.length) [ids[i], ids[j]] = [ids[j], ids[i]];
  await env.DB.batch(ids.map((x, pos) => q(env, `UPDATE ${table} SET position = ? WHERE id = ?`, pos + 1, x)));
}

async function commonAction(env, table, action, id) {
  if (!id) return "";
  if (action === "toggle") { await run(env, `UPDATE ${table} SET is_visible = 1 - is_visible WHERE id = ?`, id); return "وضعیت نمایش تغییر کرد."; }
  if (action === "up" || action === "down") { await moveItem(env, table, id, action); return "ترتیب تغییر کرد."; }
  if (action === "delete") { await run(env, `DELETE FROM ${table} WHERE id = ?`, id); return "مورد حذف شد."; }
  return "";
}

async function aboutPage(ctx) {
  const { env, form } = ctx;
  if (form) {
    const action = form.get("action");
    const id = intId(form.get("section_id"));
    const title = (form.get("title") || "").trim().slice(0, 200);
    const content = (form.get("content") || "").replace(/\r\n/g, "\n").trim().slice(0, 8000);
    const align = ["right", "center", "left"].includes(form.get("align")) ? form.get("align") : "right";
    const collapsible = form.get("collapsible") === "1" ? 1 : 0;
    let text = "";
    if (action === "add") {
      if (!title) return done(ctx, "/admin/about", "عنوان را وارد کنید.", true);
      await run(env, "INSERT INTO about_sections (title, content, align, is_collapsible, position) VALUES (?,?,?,?,(SELECT COALESCE(MAX(position),0)+1 FROM about_sections))", title, content, align, collapsible);
      text = "بخش جدید اضافه شد.";
    } else if (action === "update" && id && title) {
      await run(env, "UPDATE about_sections SET title=?, content=?, align=?, is_collapsible=? WHERE id=?", title, content, align, collapsible, id);
      text = "تغییرات ذخیره شد.";
    } else text = await commonAction(env, "about_sections", action, id);
    return done(ctx, "/admin/about", text);
  }
  const sections = await all(env, "SELECT * FROM about_sections ORDER BY position, id");
  return html(views.about({ ...adminProps(ctx), sections }));
}

async function contactPage(ctx) {
  const { env, form } = ctx;
  if (form) {
    const action = form.get("action");
    const id = intId(form.get("id"));
    const to = "/admin/contact";
    if (action === "add" || action === "update") {
      const kind = (form.get("kind") || "").trim();
      const label = (form.get("label") || "").trim().slice(0, 60);
      const value = (form.get("value") || "").trim().slice(0, 200);
      if (!Object.hasOwn(CONTACT_KINDS, kind) || !label || !value) return done(ctx, to, "نوع، عنوان و مقدار را کامل وارد کنید.", true);
      if (!contactUrl(kind, value)) return done(ctx, to, "مقدار واردشده برای این نوع ارتباط معتبر نیست.", true);
      if (action === "add") {
        await run(env, "INSERT INTO contact_methods (kind,label,value,position) VALUES (?,?,?,(SELECT COALESCE(MAX(position),0)+1 FROM contact_methods))", kind, label, value);
        return done(ctx, to, "راه ارتباطی اضافه شد.");
      }
      await run(env, "UPDATE contact_methods SET kind=?, label=?, value=? WHERE id=?", kind, label, value, id);
      return done(ctx, to, "تغییرات ذخیره شد.");
    }
    return done(ctx, to, await commonAction(env, "contact_methods", action, id));
  }
  const contacts = (await all(env, "SELECT * FROM contact_methods ORDER BY position, id"))
    .map((c) => ({ ...c, ok: Boolean(contactUrl(c.kind, c.value)) }));
  return html(views.contact({ ...adminProps(ctx), contacts }));
}

async function reviewsPage(ctx) {
  const { env, form } = ctx;
  const to = "/admin/reviews";
  if (form) {
    const action = form.get("action");
    if (action === "settings") {
      await setSetting(env, "reviews_auto", form.get("auto") === "1" ? "1" : "0");
      return done(ctx, to, "تنظیمات ذخیره شد.");
    }
    return done(ctx, to, await commonAction(env, "reviews", action === "up" || action === "down" ? "" : action, intId(form.get("id"))));
  }
  const reviews = await all(env, "SELECT * FROM reviews ORDER BY is_visible, id DESC LIMIT 200");
  const auto = (await getSetting(env, "reviews_auto")) === "1";
  return html(views.reviewsAdmin({ ...adminProps(ctx), reviews, auto }));
}

async function bookingPage(ctx) {
  const { env, form } = ctx;
  if (form?.get("action") === "test") {
    const { ok, total } = await notify(env, "پیام آزمایشی سایت آرامش و هنر ✅");
    const text = !total ? "ربات تنظیم نشده است." : ok === total ? `پیام آزمایشی برای ${fa(ok)} گیرنده ارسال شد.`
      : `فقط ${fa(ok)} از ${fa(total)} گیرنده پیام گرفتند. توکن، Chat ID و زدن Start را بررسی کنید.`;
    return done(ctx, "/admin/booking", text, !total || ok < total);
  }
  if (form) {
    await setSetting(env, "inperson_enabled", form.get("enabled") === "1" ? "1" : "0");
    await setSetting(env, "inperson_text", (form.get("text") || "").replace(/\r\n/g, "\n").trim().slice(0, 2000));
    await setSetting(env, "inperson_align", ["right", "center", "left"].includes(form.get("align")) ? form.get("align") : "right");
    return done(ctx, "/admin/booking", "ذخیره شد.");
  }
  const enabled = (await getSetting(env, "inperson_enabled")) === "1";
  const text = await getSetting(env, "inperson_text");
  const align = (await getSetting(env, "inperson_align")) || "right";
  return html(views.bookingAdmin({ ...adminProps(ctx), enabled, text, align, bots: botTargets(env).length }));
}

async function passwordPage(ctx) {
  const { env, form } = ctx;
  if (form) {
    const to = "/admin/password";
    const bucket = `pass:${ctx.ip}`;
    const pass = form.get("new") || "";
    if (await tooMany(env, bucket, 5)) return done(ctx, to, "تلاش‌های ناموفق زیاد بود. ده دقیقه بعد دوباره امتحان کنید.", true);
    if (!(await checkPassword(env, form.get("current") || ""))) {
      await addAttempt(env, bucket);
      return done(ctx, to, "رمز فعلی اشتباه است.", true);
    }
    if (pass.length < 8 || pass !== form.get("again")) return done(ctx, to, "رمز جدید باید حداقل ۸ کاراکتر باشد و با تکرارش یکسان باشد.", true);
    await changePassword(env, pass);
    ctx.s.ver = await getSetting(env, "session_version");
    return done(ctx, to, "رمز عبور تغییر کرد.");
  }
  return html(views.password(adminProps(ctx)));
}

/* ---------- مسیرها ---------- */
const PUBLIC = { "/": homePage, "/admin/login": loginPage, "/admin/forgot": forgotPage, "/admin/reset": resetPage };
const ADMIN = {
  "/admin": dashboardPage, "/admin/requests": requestsPage, "/appointments": requestsPage,
  "/admin/about": aboutPage, "/admin/contact": contactPage, "/admin/password": passwordPage,
  "/admin/reviews": reviewsPage, "/admin/booking": bookingPage,
  "/admin/export.csv": exportCsv,
};

async function handle(request, env, waitUntil) {
  const url = new URL(request.url);
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;

  if (path === "/assets/style.css" || path === "/assets/app.js") {
    const css = path.endsWith(".css");
    return new Response(css ? CSS : JS, { headers: {
      "Content-Type": `${css ? "text/css" : "text/javascript"}; charset=utf-8`,
      "Cache-Control": "public, max-age=31536000, immutable" } });
  }

  if (path === "/robots.txt") {
    return new Response(`User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  if (path === "/sitemap.xml") {
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SITE}/</loc></url></urlset>`,
      { headers: { "Content-Type": "application/xml; charset=utf-8" } });
  }

  const handler = PUBLIC[path] || ADMIN[path] || (path === "/admin/logout" ? "logout" : null);
  if (!handler) return errorPage("صفحه‌ای که دنبالش بودید پیدا نشد", 404);
  if (!["GET", "HEAD", "POST"].includes(request.method)) return errorPage("درخواست نامعتبر است.", 405);
  if (!env.DB) return errorPage("دیتابیس D1 با نام DB متصل نیست.", 500);

  ready ||= setup(env).catch((e) => { ready = null; throw e; });
  await ready;
  const secret = env.SECRET_KEY || (await getSetting(env, "secret_key"));

  const ctx = {
    env, url, secret, waitUntil,
    ip: request.headers.get("CF-Connecting-IP") || "?",
    s: await readSession(request, secret),
    form: null,
    token() { return (this.s.csrf ||= hex(random(18))); },
  };
  const before = JSON.stringify(ctx.s);

  if (request.method === "POST") {
    if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return errorPage("حجم درخواست زیاد است.", 413);
    const body = await request.text();
    if (body.length > MAX_BODY) return errorPage("حجم درخواست زیاد است.", 413);
    ctx.form = new URLSearchParams(body);
    if (!ctx.s.csrf || !safeEqual(ctx.form.get("csrf_token") || "", ctx.s.csrf)) {
      return errorPage("درخواست نامعتبر است. صفحه را دوباره باز کنید.", 400);
    }
  }

  let response;
  if (handler === "logout") {
    if (!ctx.form) return redirect("/");
    ctx.s = {};
    response = redirect("/");
  } else if (ADMIN[path] && !(ctx.s.admin && ctx.s.ver === (await getSetting(env, "session_version")))) {
    response = redirect("/admin/login");
  } else {
    response = await handler(ctx);
  }

  if (JSON.stringify(ctx.s) !== before) {
    const age = 8 * 3600;
    const data = b64(JSON.stringify({ ...ctx.s, exp: Date.now() + age * 1000 }));
    const secure = url.protocol === "https:" ? "; Secure" : "";
    response.headers.append("Set-Cookie", `sess=${data}.${await hmac(secret, data)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`);
  }
  return response;
}

export default {
  async fetch(request, env, context) {
    let response;
    try {
      response = await handle(request, env, (p) => context.waitUntil(p));
    } catch (e) {
      console.error(e);
      response = errorPage("خطایی پیش آمد. کمی بعد دوباره امتحان کنید.", 500);
    }
    for (const [k, v] of Object.entries(SECURITY)) response.headers.set(k, v);
    // صفحه‌های مدیریت در نتایج جست‌وجو نیایند
    if (/^\/(admin|appointments)/.test(new URL(request.url).pathname)) response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  },
};
