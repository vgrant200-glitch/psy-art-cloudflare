// تاریخ شمسی، اعداد و ساخت لینک‌های ارتباطی
export const fa = (v) => String(v).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
export const toEn = (v) => String(v).replace(/[۰-۹٠-٩]/g, (d) => {
  const c = d.charCodeAt(0);
  return String(c >= 0x06f0 ? c - 0x06f0 : c - 0x0660);
});

export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
  "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

export function toJalali(gy, gm, gd) {
  const f = Math.floor;
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + f((gy2 + 3) / 4) - f((gy2 + 99) / 100) + f((gy2 + 399) / 400) + gd + gdm[gm - 1];
  let jy = -1595 + 33 * f(days / 12053);
  days %= 12053;
  jy += 4 * f(days / 1461);
  days %= 1461;
  if (days > 365) { jy += f((days - 1) / 365); days = (days - 1) % 365; }
  return days < 186
    ? [jy, 1 + f(days / 31), 1 + (days % 31)]
    : [jy, 7 + f((days - 186) / 30), 1 + ((days - 186) % 30)];
}

// زمان فعلی تهران به شکل "YYYY-MM-DD HH:MM:SS" (سرور کلودفلر روی UTC است)
export const tehranNow = (date = new Date()) => new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
}).format(date);

export function jalali(value) {
  if (!value) return "—";
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d:\d\d)/.exec(value);
  if (!m) return value;
  const [jy, jm, jd] = toJalali(+m[1], +m[2], +m[3]);
  return fa(`${jd} ${JALALI_MONTHS[jm - 1]} ${jy} — ${m[4]}`);
}

// آخرین بخش نام کاربری، حتی اگر لینک کامل با ?igsh=... چسبانده شده باشد
const handle = (value) => value.split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop().replace(/^@+/, "");

export function contactUrl(kind, raw) {
  const value = String(raw ?? "").trim();
  if (kind === "instagram") {
    const u = handle(value).replace(/[^A-Za-z0-9._]/g, "");
    return u ? `https://www.instagram.com/${u}/` : null;
  }
  if (kind === "telegram") {
    const u = handle(value).replace(/[^A-Za-z0-9_]/g, "");
    return u ? `https://t.me/${u}` : null;
  }
  if (kind === "whatsapp") {
    let n = toEn(value).replace(/\D/g, "").replace(/^00/, "");
    if (/^0/.test(n)) n = "98" + n.slice(1);
    else if (/^9\d{9}$/.test(n)) n = "98" + n;
    n = n.replace(/^980(?=9\d{9}$)/, "98");
    return n ? `https://wa.me/${n}` : null;
  }
  if (kind === "phone") {
    const n = toEn(value).replace(/[^0-9+]/g, "");
    return n ? `tel:${n}` : null;
  }
  if (kind === "email") return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? `mailto:${value}` : null;
  if (kind === "other" && value.startsWith("https://")) return value;
  return null;
}
