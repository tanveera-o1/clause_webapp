import type {
  Analysis,
  Finding,
  Brief,
  BriefField,
  ClientQuestion,
  Decision,
  Deliverable,
  Priority,
  QuoteSpan,
  ReviewItem,
  Status,
} from "./types";

/* ================================================================== *
 *  CLAUSE VERIFICATION ENGINE
 *  A slot-based natural-language understanding layer.
 *
 *  Design goals (this is the brain of the app):
 *   1. Everything it reports must be backed by an exact quote span.
 *   2. Extraction is *independent of message length*, so a one-line
 *      client reply ("Budget is ₹30k, need it by 15 Jan") is understood
 *      just as well as a 5-paragraph brief.
 *   3. No "action trigger" requirement — the old engine needed the words
 *      "website"/"need" before it could confirm anything, which is why
 *      client replies always resolved to nothing.
 * ================================================================== */

let uid = 0;
const nid = (p: string) => `${p}-${++uid}-${Math.random().toString(36).slice(2, 7)}`;

export interface Sentence {
  text: string;
  start: number;
  end: number;
}

/** Split into sentence-ish clauses while preserving absolute offsets. */
export function sentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  const re = /[^.!?;\n]+[.!?]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const rel = raw.indexOf(trimmed);
    const start = m.index + rel;
    out.push({ text: trimmed, start, end: start + trimmed.length });
  }
  return out;
}

function spanOf(text: string, phrase: string, from = 0): QuoteSpan | undefined {
  const idx = text.toLowerCase().indexOf(phrase.toLowerCase(), from);
  if (idx < 0) return undefined;
  return { text: text.slice(idx, idx + phrase.length), start: idx, end: idx + phrase.length };
}

function truncate(s: string, n: number): string {
  const clean = s.replace(/\s+/g, " ").trim();
  return clean.length > n ? clean.slice(0, n - 1).trimEnd() + "…" : clean;
}

function titleCase(s: string): string {
  return s.replace(/\b([a-z])/g, (c) => c.toUpperCase());
}

/* ------------------------------------------------------------------ */
/*  SLOTS                                                             */
/* ------------------------------------------------------------------ */

export type SlotKey =
  | "projectType"
  | "business"
  | "audience"
  | "pages"
  | "features"
  | "deadline"
  | "budget"
  | "content"
  | "approvals"
  | "revisions"
  | "done"
  | "payments"
  | "platform"
  | "exclusions"
  | "contact"
  | "branding";

export type { Finding };

export interface ExtractResult {
  findings: Finding[];
  bySlot: Record<string, Finding[]>;
  sentences: Sentence[];
}

/* ---------------- helpers used by extractors ---------------- */

const WORD_NUM: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7,
  eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  single: 1, couple: 2, pair: 2, dozen: 12,
};

function wordNumber(s: string): number | undefined {
  const w = s.toLowerCase().replace(/[^a-z]/g, "");
  return WORD_NUM[w];
}

const CURRENCY_SYMBOLS = "₹|rs\\.?|inr|rupees?|usd|\\$|€|£|aud|cad|dollars?";

/** Reads "₹30,000", "$2.5k", "25k", "2 lakh", "1.5 crore", "3000 rupees". */
function parseMoney(raw: string): { amount: number; currency: string; pretty: string } | null {
  const s = raw.toLowerCase().replace(/\s+/g, " ").trim();
  let currency = "₹";
  if (/\$|usd|dollar/.test(s)) currency = "$";
  else if (/€/.test(s)) currency = "€";
  else if (/£/.test(s)) currency = "£";
  else if (/aud/.test(s)) currency = "A$";
  else if (/cad/.test(s)) currency = "C$";

  const numMatch = s.match(/(\d[\d,]*(?:\.\d+)?)/);
  let amount = numMatch ? Number(numMatch[1].replace(/,/g, "")) : NaN;
  if (Number.isNaN(amount)) {
    const wn = s.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|fifty|hundred)\b/);
    if (!wn) return null;
    amount = wordNumber(wn[1]) ?? NaN;
    if (Number.isNaN(amount)) return null;
  }

  let mult = 1;
  if (/\bk\b|thousand|k\b/.test(s) && !/lakh|lac|crore|cr\b/.test(s)) mult = 1_000;
  if (/\blakh\b|\blac\b/.test(s)) mult = 100_000;
  if (/\bcrore\b|\bcr\b/.test(s)) mult = 10_000_000;
  if (/\bm\b|million/.test(s)) mult = 1_000_000;
  amount *= mult;

  const rounded = amount >= 1000 ? Math.round(amount) : amount;
  const pretty =
    currency === "₹"
      ? `₹${rounded.toLocaleString("en-IN")}`
      : `${currency}${rounded.toLocaleString("en-US")}`;
  return { amount: rounded, currency, pretty };
}

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/** Turns a matched date phrase into a normalised label (best effort). */
function normalizeDate(raw: string, now = new Date()): string | null {
  const s = raw.toLowerCase().replace(/\s+/g, " ").trim();

  // 15 Jan / Jan 15 / 15 January 2026
  const dmy = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\b/);
  const mdy = s.match(/\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?\b/);
  const pairs: { day: string; month: string }[] = [];
  if (dmy && MONTHS.some((x) => x.startsWith(dmy[2].slice(0, 3)))) pairs.push({ day: dmy[1], month: dmy[2] });
  if (mdy && MONTHS.some((x) => x.startsWith(mdy[1].slice(0, 3)))) pairs.push({ day: mdy[2], month: mdy[1] });
  for (const m of pairs) {
    const monthName = MONTHS.findIndex((x) => x.startsWith(m.month.slice(0, 3)));
    if (monthName < 0) continue;
    const day = Number(m.day);
    if (day < 1 || day > 31) continue;
    const year =
      now.getMonth() > monthName || (now.getMonth() === monthName && now.getDate() > day)
        ? now.getFullYear() + 1
        : now.getFullYear();
    const label = `${String(day).padStart(2, "0")} ${MONTHS[monthName].slice(0, 1).toUpperCase()}${MONTHS[monthName].slice(1, 3)} ${year}`;
    return label;
  }

  // ISO / slash dates
  const iso = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[3]} ${MONTHS[Number(iso[2]) - 1]?.slice(0, 3) ?? ""} ${iso[1]}`.trim();
  const dmyNum = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (dmyNum) {
    const day = Number(dmyNum[1]);
    const mon = Number(dmyNum[2]);
    if (day <= 31 && mon >= 1 && mon <= 12) {
      const yr = dmyNum[3].length === 2 ? `20${dmyNum[3]}` : dmyNum[3];
      return `${String(day).padStart(2, "0")} ${MONTHS[mon - 1].slice(0, 3)} ${yr}`;
    }
  }

  // relative durations
  const rel = s.match(/\b(?:in|within|after|under)\s+(\d+)\s+(day|week|month|year)s?\b/) ||
    s.match(/\b(\d+)\s+(day|week|month|year)s?\b/);
  if (rel) {
    const n = Number(rel[1]);
    const unit = rel[2];
    if (unit === "day") return `in ${n} day${n > 1 ? "s" : ""}`;
    if (unit === "week") return `in ${n} week${n > 1 ? "s" : ""}`;
    if (unit === "month") return `in ${n} month${n > 1 ? "s" : ""}`;
    return `in ${n} year${n > 1 ? "s" : ""}`;
  }

  if (/\b(today|tomorrow|tonight)\b/.test(s)) return titleCase(s.match(/\b(today|tomorrow|tonight)\b/)![1]);
  if (/\bnext week\b/.test(s)) return "next week";
  if (/\bthis week\b/.test(s)) return "this week";
  if (/\bnext month\b/.test(s)) return "next month";
  if (/\bthis month\b/.test(s)) return "this month";
  if (/\bend of (?:this|the) month\b/.test(s)) return "end of this month";
  if (/\bend of (?:next|the coming) month\b/.test(s)) return "end of next month";
  if (/\bend of (?:this|the)? ?year\b/.test(s)) return "end of the year";
  if (/\bq[1-4]\b/.test(s)) return s.match(/\bq[1-4]\b/)![0].toUpperCase();

  // weekday
  const wd = s.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/);
  if (wd) return `${/\bnext\b/.test(s) ? "next " : /\bthis\b/.test(s) ? "this " : ""}${titleCase(wd[1])}`;

  // month alone
  const mon = s.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/);
  if (mon) return titleCase(mon[1]);
  const monAbbr = s.match(/\b(jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/);
  if (monAbbr) return titleCase(monAbbr[1]);

  if (/\b(asap|as soon as possible|immediately|urgent(?:ly)?|right away|at the earliest|jaldi|turant)\b/.test(s))
    return "ASAP (no date given)";
  if (/\b(weekend|next weekend)\b/.test(s)) return "next weekend";
  return null;
}

/* ---------------- dictionaries ---------------- */

interface FeatureDef {
  name: string;
  re: RegExp;
  /** "heavy" features clash with a "simple/one-page" scope */
  heavy?: boolean;
  tag?: string;
}

const FEATURES: FeatureDef[] = [
  { name: "Online ordering", re: /\bonline (?:food )?order(?:ing|s|)?\b|\border(?:ing)? (?:online|system|ahead|for pickup|for delivery)\b|\bplace (?:an |their )?orders?\b/i },
  { name: "Shopping cart", re: /\b(?:shopping )?cart\b|\bbasket\b/i, heavy: true },
  { name: "Order tracking", re: /\b(?:order|delivery|live) tracking\b|\btrack(?:ing)? (?:their |the )?(?:orders?|deliver(?:y|ies))\b/i, heavy: true },
  { name: "Digital menu", re: /\b(?:online |digital |food |qr )?menu\b(?! ordering)/i },
  { name: "Search & filters", re: /\bsearch (?:bar|option|box|functionality|and filter)|\bfilters?\b|\bsearchable\b/i },
  { name: "Reviews & ratings", re: /\b(?:customer )?(?:reviews?|ratings?|testimonials)\b(?! rounds?)/i },
  { name: "Admin panel", re: /\badmin (?:panel|dashboard|page|side|access)|\bdashboard\b|\bback ?office\b/i, heavy: true },
  { name: "Notifications", re: /\b(?:push |email |sms )?notifications?\b/i },
  { name: "Table reservation", re: /\b(?:table )?reservations?\b|\breserve (?:a )?table\b/i, heavy: true },
  { name: "Booking / appointments", re: /\bbook(?:ings?|ing system| an? appointment| appointments?)?\b|\bappointments?\b|\bschedul(?:e|ing) (?:a |an )?(?:booking|appointment|call)\b|\bcalendar\b/i, heavy: true },
  { name: "E-commerce checkout", re: /\be-?commerce\b|\bcheckout\b|\b(?:online|web) ?(?:shop|store)\b|\bproduct (?:catalog|listing)s?\b|\bsell(?:ing)? [a-z ]{0,30}online\b|\bstore\b/i, heavy: true },
  { name: "Blog / articles", re: /\bblog\b|\barticles?\b|\bnews section\b|\bjournal\b/i },
  { name: "Contact form", re: /\bcontact (?:form|us|page)\b|\bquote form\b|\benquiry form\b|\benquiry\b|\bget in touch\b|\binquiry\b/i },
  { name: "Gallery / portfolio", re: /\bgallery\b|\bportfolio\b|\bimage grid\b|\bphoto (?:wall|grid)\b|\blook ?book\b/i },
  { name: "Multi-language", re: /\bmultilingual\b|\btranslation\b|\bdual[- ]language\b|\bhindi\b|\bmarathi\b|\bgujarati\b|\btamil\b|\bbengali\b/i, heavy: true },
  { name: "CMS / self-editing", re: /\bcms\b|\bwordpress\b|\bshopify\b|\bwix\b|\bsquarespace\b|\bwebflow\b|\bedit (?:it |the )?(?:myself|ourselves|easily)|\bself[- ]edit\b|\bupdate (?:content )?(?:ourselves|myself)\b/i },
  { name: "User accounts / login", re: /\blog ?in\b|\buser accounts?\b|\bsign[- ]?up\b|\bmembership\b|\bprofiles?\b/i, heavy: true },
  { name: "Online payments", re: /\bpayments?\b|\bupi\b|\brazorpay\b|\bstripe\b|\bcard payments?\b|\bpayment gateway\b|\bpay online\b|\bcod\b/i, heavy: true },
  { name: "WhatsApp / live chat", re: /\bwhats ?app\b|\bchat widget\b|\blive chat\b|\bchatbot\b|\bchat support\b/i },
  { name: "SEO setup", re: /\bseo\b|\bsearch engine\b|\bgoogle ranking\b|\bmeta tags?\b|\brank on google\b/i },
  { name: "Analytics", re: /\banalytics\b|\bgoogle analytics\b|\binsights\b|\bconversion tracking\b/i },
  { name: "Newsletter / lead capture", re: /\bnewsletter\b|\bemail capture\b|\blead capture\b|\bsubscri(?:be|ption)\b/i },
  { name: "Mobile-friendly / responsive", re: /\bmobile[- ]friendly\b|\bresponsive\b|\bworks? on (?:mobile|phones|tablets)|\bmobile version\b|\bphone and (?:laptop|desktop)\b/i },
  { name: "Hosting & domain", re: /\bhosting\b|\bdomain\b|\bdeploy(?:ment)?\b|\bssl\b|\bgo ?live\b/i },
  { name: "Logo / branding", re: /\blogo\b|\bbrand(?:ing| identity)?\b|\bvisual identity\b|\bmood ?board\b/i },
  { name: "Copywriting", re: /\bcopy ?writing\b|\bcontent writing\b|\bwrite (?:the )?content\b|\bwrite (?:the )?copy\b/i },
  { name: "Photography", re: /\bphotography\b|\bphoto ?shoot\b|\bproduct shots?\b/i },
  { name: "Maps & directions", re: /\bmaps?\b|\bdirections\b|\blocation page\b|\bfind us\b/i },
  { name: "Social media links", re: /\bsocial (?:media|links?)\b|\binstagram\b|\bfacebook\b|\blinkedin\b|\byoutube\b/i },
  { name: "Speed optimisation", re: /\b(?:page )?speed\b|\bloading time\b|\bfast loading\b|\bperformance\b/i },
  { name: "Accessibility", re: /\baccessib(?:le|ility)\b|\bwcag\b/i },
  { name: "Downloadable resources", re: /\bdownload(?:able|s)?\b|\bpdf\b|\bbrochure\b|\bprice list\b/i },
  { name: "Student / member area", re: /\bstudent (?:portal|area|login)\b|\bmember (?:portal|area)\b|\bcourse\b/i, heavy: true },
];

const PAGE_NAMES = [
  { key: "home", label: "Home", re: /\bhome(?:page)?\b/i },
  { key: "about", label: "About", re: /\babout(?: us| section)?\b/i },
  { key: "services", label: "Services", re: /\bservices?\b/i },
  { key: "products", label: "Products", re: /\bproducts?\b/i },
  { key: "contact", label: "Contact", re: /\bcontact(?: us| page)?\b/i },
  { key: "blog", label: "Blog", re: /\bblog\b/i },
  { key: "gallery", label: "Gallery", re: /\bgallery\b/i },
  { key: "portfolio", label: "Portfolio", re: /\bportfolio\b/i },
  { key: "pricing", label: "Pricing", re: /\bpricing\b|\bprice list\b|\bpackages?\b/i },
  { key: "shop", label: "Shop", re: /\bshop\b|\bstore\b|\bmenu\b/i },
  { key: "team", label: "Team", re: /\bteam\b|\bour people\b/i },
  { key: "faq", label: "FAQ", re: /\bfaq\b|\bfrequently asked\b/i },
  { key: "testimonials", label: "Testimonials", re: /\btestimonials?\b|\breviews page\b/i },
  { key: "careers", label: "Careers", re: /\bcareers?\b|\bjobs?\b/i },
  { key: "booking", label: "Booking", re: /\bbooking\b|\bappointment\b|\breservation\b/i },
  { key: "privacy", label: "Privacy / Terms", re: /\bprivacy\b|\bterms\b|\bpolicies?\b/i },
  { key: "case-studies", label: "Case studies", re: /\bcase stud(?:y|ies)\b/i },
  { key: "landing", label: "Landing page", re: /\blanding page\b/i },
  { key: "dashboard", label: "Dashboard", re: /\bdashboard\b|\badmin panel\b/i },
  { key: "login", label: "Login / Sign up", re: /\blog ?in\b|\bsign ?up\b/i },
];

const VAGUE_LOOK: { term: string; re: RegExp; question: string }[] = [
  { term: "modern", re: /\bmodern\b/i, question: "Which 2–3 reference sites capture the “modern” look you mean?" },
  { term: "simple", re: /\bsimple\b|\bsimply\b/i, question: "What is the simplest version that still works — anything that must stay?" },
  { term: "clean", re: /\bclean\b/i, question: "Do you mean clean typography, lots of whitespace, or a minimal colour palette?" },
  { term: "minimal", re: /\bminimal(?:ist)?\b/i, question: "Strip everything to essentials, or keep a few bold moments?" },
  { term: "sleek", re: /\bsleek\b/i, question: "Which sites feel “sleek” to you? A link or screenshot helps." },
  { term: "professional", re: /\bprofessional(?:ly)?\b/i, question: "What would “professional” look like for your industry?" },
  { term: "premium", re: /\bpremium\b|\bhigh[- ]end\b|\bluxur(?:y|ious)\b/i, question: "What signals “premium” to you — imagery, motion, typography?" },
  { term: "trendy", re: /\btrendy\b|\bfashionable\b/i, question: "Which current sites do you consider trendy?" },
  { term: "beautiful", re: /\bbeautiful(?:ly)?\b|\bstunning\b|\bamazing\b|\bincredible\b|\bgorgeous\b/i, question: "Can you share 2–3 sites whose look you love?" },
  { term: "attractive", re: /\battractive\b|\bappealing\b|\beye[- ]catching\b|\bcatchy\b|\bcool\b/i, question: "Can you show an example of what “attractive” means to you?" },
  { term: "elegant", re: /\belegant\b|\bclassy\b|\bstylish\b/i, question: "Which existing brand feels “elegant” to you?" },
  { term: "unique", re: /\bunique\b|\bcreative\b/i, question: "What should make this stand out from competitors?" },
  { term: "user-friendly", re: /\buser[- ]friendly\b|\bintuitive\b|\beasy to use\b|\bengaging\b/i, question: "Who is the main user, and what should they do in one tap?" },
  { term: "good", re: /\b(?:really |very )?good\b|\b(?:really |very )?great\b|\bbest\b/i, question: "What does “good” mean in measurable terms?" },
  { term: "world-class", re: /\bworld[- ]class\b|\bbest[- ]in[- ]class\b/i, question: "Who do you consider best-in-class in your space?" },
  { term: "smooth", re: /\bsmooth\b|\binteractive\b/i, question: "Where specifically should the experience feel smooth?" },
  { term: "nice", re: /\bnice\b/i, question: "Can you describe “nice” with a concrete example?" },
  { term: "etc", re: /\betc\b|\band so on\b|\band more\b|\band others?\b/i, question: "Can we write the full feature list so nothing is assumed?" },
  { term: "some", re: /\bsome\b/i, question: "Can we list exactly what is included instead of “some”?" },
  { term: "impressive", re: /\bimpressive\b|\bstriking\b|\bbold\b/i, question: "What would make the first impression land for you?" },
];

const TECH: { name: string; re: RegExp }[] = [
  { name: "WordPress", re: /\bwordpress\b/i },
  { name: "Shopify", re: /\bshopify\b/i },
  { name: "WooCommerce", re: /\bwoocommerce\b/i },
  { name: "Wix", re: /\bwix\b/i },
  { name: "Squarespace", re: /\bsquarespace\b/i },
  { name: "Webflow", re: /\bwebflow\b/i },
  { name: "Framer", re: /\bframer\b/i },
  { name: "React", re: /\breact\b/i },
  { name: "Next.js", re: /\bnext\.?js\b/i },
  { name: "Elementor", re: /\belementor\b/i },
  { name: "Figma", re: /\bfigma\b/i },
  { name: "Custom code", re: /\bcustom (?:code|build|coded|developed)\b|\bfrom scratch\b/i },
];

/* ------------------------------------------------------------------ */
/*  EXTRACTORS                                                        */
/* ------------------------------------------------------------------ */

type Extractor = (ctx: {
  text: string;
  sent: Sentence;
  add: (f: Omit<Finding, "sentence">) => void;
}) => void;

const NEG_WINDOW = 22;
function isNegated(sentence: string, index: number): boolean {
  const window = sentence.slice(Math.max(0, index - NEG_WINDOW), index);
  return /\b(no|not|without|don'?t|doesn'?t|do not|won'?t|will not|never|skip|avoid|exclude|instead of)\b[^\w]{0,3}(?:\w+\s+){0,3}$/i.test(
    window,
  );
}

const BUDGET_EXTRACTORS: Extractor[] = [
  // "budget is ₹30,000", "budget of around 25k", "₹50,000 budget"
  ({ sent, add }) => {
    const re = new RegExp(
      `\\bbudget\\b[^.!?]{0,28}?(?:is|of|was|around|about|approx(?:imately)?|maximum|max|up to|within|under|near|nearby|close to|roughly|\\s)*\\s*((?:${CURRENCY_SYMBOLS})\\s?[\\d,]+(?:\\.\\d+)?\\s*(?:k|lakh|lac|crore|cr|m|million|thousand)?)`,
      "i",
    );
    const m = re.exec(sent.text);
    if (m) {
      const money = parseMoney(m[1]);
      if (money) {
        add({ slot: "budget", value: money.pretty, quote: quoteFrom(sent, m[1], m.index + m[0].indexOf(m[1])), confidence: 0.95, kind: "value" });
        return;
      }
    }
    // trailing: "30,000 budget"
    const m2 = new RegExp(
      `((?:${CURRENCY_SYMBOLS})\\s?[\\d,]+(?:\\.\\d+)?\\s*(?:k|lakh|lac|crore|cr|m|million|thousand)?)\\s*(?:budget|price|cost|quote|range)`,
      "i",
    ).exec(sent.text);
    if (m2) {
      const money = parseMoney(m2[1]);
      if (money) {
        add({ slot: "budget", value: money.pretty, quote: quoteFrom(sent, m2[1], m2.index + m2[0].indexOf(m2[1])), confidence: 0.9, kind: "value" });
      }
    }
  },
  // "we can spend 40000", "our budget: 60k", "cost around 1 lakh"
  ({ sent, add }) => {
    const re = new RegExp(
      `\\b(?:spend|invest|allocate|afford|pay(?:ing)?|cost|price|charge|quote|range|keep(?: it)? (?:under|within)|around|about|approximately|roughly|max(?:imum)?|up to|within|under)\\b[^.!?]{0,24}?((?:${CURRENCY_SYMBOLS})?\\s?[\\d,]+(?:\\.\\d+)?\\s*(?:k|lakh|lac|crore|cr|m|million|thousand)?)`,
      "i",
    );
    const m = re.exec(sent.text);
    if (m && /[\d]/.test(m[1])) {
      const money = parseMoney(m[1]);
      if (money) {
        add({ slot: "budget", value: money.pretty, quote: quoteFrom(sent, m[1], m.index + m[0].indexOf(m[1])), confidence: 0.8, kind: "value" });
      }
    }
  },
  // "budget is 50000" / "budget 25k" / "our budget 1 lakh" (no currency symbol)
  ({ sent, add }) => {
    const m = /\bbudget\b[^.!?]{0,22}?(\d(?:[,\d]*\d)?(?:\.\d+)?\s*(?:k|lakh|lac|crore|cr|thousand|m|million)?)\b/i.exec(sent.text);
    if (m) {
      const money = parseMoney(m[1]);
      if (money) {
        add({ slot: "budget", value: money.pretty, quote: quoteFrom(sent, m[1], m.index + m[0].indexOf(m[1])), confidence: 0.85, kind: "value" });
      }
    }
  },
  // vague
  ({ sent, add }) => {
    const m = /\b(budget is (?:flexible|negotiable|open)|flexible budget|no fixed budget|budget (?:is )?not (?:fixed|decided|finalized|finalised)|budget (?:is )?open|negotiable|cheap|affordable|low[- ]cost|budget kitna|kharcha)\b/i.exec(sent.text);
    if (m) {
      add({ slot: "budget", value: "Mentioned but not specified", quote: quoteFrom(sent, m[0], m.index), confidence: 0.7, kind: "vague" });
    }
  },
];

const DEADLINE_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const re = new RegExp(
      `\\b(?:launch|live|go ?live|delivered|deliver|finished|complete(?:d)?|done|ready|deadline|due|launch by|handover|hand over|published|release|start|kick ?off|need(?:ed)? (?:it|this|the site)?|want(?:ed)? (?:it|this)?|by|before|till|until|within|in)\\b[^.!?]{0,20}?((?:\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?[a-z]{3,9})|(?:[a-z]{3,9}\\s+\\d{1,2}(?:st|nd|rd|th)?)|(?:\\d{4}-\\d{2}-\\d{2})|(?:\\d{1,2}[/.-]\\d{1,2}(?:[/.-]\\d{2,4})?)|(?:\\d+\\s*(?:day|week|month|year)s?)|(?:next\\s+week)|(?:this\\s+week)|(?:next\\s+month)|(?:this\\s+month)|(?:end\\s+of\\s+(?:this|the|next)?\\s*(?:week|month|year))|(?:next\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))|(?:this\\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:january|february|march|april|may|june|july|august|september|october|november|december)|(?:q[1-4]))\\b`,
      "i",
    );
    const m = re.exec(sent.text);
    if (m) {
      const norm = normalizeDate(m[1]);
      if (norm) {
        add({ slot: "deadline", value: norm, quote: quoteFrom(sent, m[1], m.index + m[0].indexOf(m[1])), confidence: 0.9, kind: "value" });
        return;
      }
    }
    const m2 = /\b(asap|as soon as possible|immediately|urgent(?:ly)?|right away|at the earliest|jaldi|turant|as early as possible)\b/i.exec(sent.text);
    if (m2) {
      add({ slot: "deadline", value: "ASAP (no date given)", quote: quoteFrom(sent, m2[0], m2.index), confidence: 0.6, kind: "vague" });
    }
  },
  ({ sent, add }) => {
    const m = /\b(no (?:rush|hurry|deadline)|take (?:your|ur) time|whenever|no hurry|flexible (?:on|with) (?:the )?timeline|timeline is flexible)\b/i.exec(sent.text);
    if (m) {
      add({ slot: "deadline", value: "No fixed deadline stated", quote: quoteFrom(sent, m[0], m.index), confidence: 0.7, kind: "vague" });
    }
  },
];

function quoteFrom(sent: Sentence, rawArg: string, indexInSentence: number): QuoteSpan {
  const raw = rawArg.trim();
  if (!raw) return { text: sent.text, start: sent.start, end: sent.end };
  // locate the exact raw substring inside the sentence, preserving casing
  const found = sent.text.indexOf(raw, Math.max(0, indexInSentence - 10));
  const start = found >= 0 ? sent.start + found : sent.start;
  const end = found >= 0 ? start + raw.length : sent.end;
  return { text: sent.text.slice(start - sent.start, end - sent.start), start, end };
}

const PAGES_EXTRACTORS: Extractor[] = [
  // "5 pages", "five-page", "a single page", "one page website"
  ({ sent, add }) => {
    const m = /\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|single)\s*[- ]?\s*pages?\b/i.exec(sent.text);
    if (m) {
      const n = /^\d+$/.test(m[1]) ? Number(m[1]) : (wordNumber(m[1]) ?? 1);
      add({
        slot: "pages",
        value: `${n} page${n > 1 ? "s" : ""}`,
        quote: quoteFrom(sent, m[0], m.index),
        confidence: n > 0 ? 0.95 : 0.6,
        kind: n > 0 ? "value" : "vague",
        tags: [String(n)],
      });
      return;
    }
    const m2 = /\b(one[- ]page|single[- ]page|single page|one page)\b/i.exec(sent.text);
    if (m2) {
      add({ slot: "pages", value: "1 page", quote: quoteFrom(sent, m2[0], m2.index), confidence: 0.95, kind: "value", tags: ["1"] });
    }
  },
  // enumerated page names
  ({ sent, add }) => {
    const hits = PAGE_NAMES.filter((p) => p.re.test(sent.text));
    if (hits.length >= 2) {
      const labels = hits.map((h) => h.label);
      add({
        slot: "pages",
        value: labels.join(", "),
        quote: quoteFrom(sent, sent.text.trim().length > 90 ? sent.text.trim().slice(0, 90) : sent.text.trim(), 0),
        confidence: 0.85,
        kind: "value",
        tags: hits.map((h) => h.key),
      });
    }
  },
];

const FEATURES_EXTRACTOR: Extractor = ({ sent, add }) => {
  for (const f of FEATURES) {
    const m = f.re.exec(sent.text);
    if (!m) continue;
    const negate = isNegated(sent.text, m.index);
    if (negate) {
      add({
        slot: "exclusions",
        value: f.name,
        quote: quoteFrom(sent, m[0], m.index),
        confidence: 0.85,
        kind: "value",
        feature: f.name,
        negate: true,
      });
      continue;
    }
    add({
      slot: "features",
      value: f.name,
      quote: quoteFrom(sent, m[0], m.index),
      confidence: 0.9,
      kind: "value",
      feature: f.name,
      tags: f.heavy ? ["heavy"] : [],
    });
  }
};

const CONTENT_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    // "We will provide all photos" / "We'll handle the content ourselves"
    const m = /\b(?:we|i|our (?:team|side)|the client)\s*(?:'ll|will|can|shall|would)\s+(?:be\s+)?(?:provid\w*|supply\w*|send\w*|shar\w*|giv\w*|hand(?:l|ing)?\w*(?:\s+over)?|writ\w*|creat\w*|manag\w*|upload\w*)\b[^.!?]{0,60}/i.exec(sent.text);
    if (m) {
      add({ slot: "content", value: truncate(m[0], 90), quote: quoteFrom(sent, m[0], m.index), confidence: 0.9, kind: "value" });
      return;
    }
    // "Content will be provided by us" / "photos are ready"
    const m1 = /\b(?:content|copy|text|photos?|images?|product data|logo)\s+(?:will|would|is|are|has been|have been)\s+(?:be\s+)?(?:provid\w*|sent|shared|handled|written|created|ready|available|supplied)\b[^.!?]{0,50}/i.exec(sent.text);
    if (m1) {
      add({ slot: "content", value: truncate(m1[0], 90), quote: quoteFrom(sent, m1[0], m1.index), confidence: 0.88, kind: "value" });
      return;
    }
    const m2 = /\b(?:you|the developer|your team|developer)\s+(?:will\s+|would\s+|have to\s+|needs? to\s+|should\s+|must\s+)?(?:provid\w*|writ\w*|creat\w*|supply\w*|source\w*|arrang\w*)\b[^.!?]{0,50}/i.exec(sent.text);
    if (m2) {
      add({ slot: "content", value: truncate(m2[0], 90), quote: quoteFrom(sent, m2[0], m2.index), confidence: 0.85, kind: "value" });
      return;
    }
    const m3 = /\b(?:we|i)\s+(?:don'?t|do not|haven'?t|havn'?t)\s+(?:have|got)\s+(?:any\s+)?(?:photos?|images?|content|text|copy)\b[^.!?]{0,30}/i.exec(sent.text);
    if (m3) {
      add({ slot: "content", value: "No content available yet", quote: quoteFrom(sent, m3[0], m3.index), confidence: 0.85, kind: "value" });
      return;
    }
    const m4 = /\b(?:all|the)\s+(?:text|copy|photos?|images?|content)\s+(?:is|are|will be)\s+(?:ready|provided|available)\b/i.exec(sent.text);
    if (m4) {
      add({ slot: "content", value: truncate(m4[0], 90), quote: quoteFrom(sent, m4[0], m4.index), confidence: 0.85, kind: "value" });
      return;
    }
    // "our partner handles final approval" style content ownership hints
    const m5 = /\b(?:content|copy|photos?|images?|text)\s+(?:is|are|will be)\s+(?:with|from|by)\s+us\b/i.exec(sent.text);
    if (m5) {
      add({ slot: "content", value: truncate(m5[0], 90), quote: quoteFrom(sent, m5[0], m5.index), confidence: 0.8, kind: "value" });
    }
  },
];

const APPROVALS_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b((?:my|our)\s+(?:partner|wife|husband|brother|sister|manager|boss|team lead|ceo|founder|director|committee|board|team|accountant)|the\s+(?:owner|manager|director|ceo|committee|board)|i|we|myself|he|she)\s+(?:will\s+|would\s+|is\s+|are\s+|be\s+|handles?\s+|handle\s+|gives?\s+|give\s+|approves?\s+|signs?\s+off\s+|take(?:s)?\s+|has\s+)(?:the\s+)?(?:final\s+)?(?:approval|sign[- ]?off|final\s+(?:call|say|decision)|call|say|decision|sign[- ]?off)/i.exec(sent.text);
    if (m) {
      add({ slot: "approvals", value: truncate(m[0], 90), quote: quoteFrom(sent, m[0], m.index), confidence: 0.88, kind: "value" });
    }
  },
];

const REVISIONS_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b((?:\d{1,2}|one|two|three|four|five|couple of|a few|unlimited)\s*(?:[-–]\s*\d{1,2}\s*)?(?:rounds?|revision rounds?|revisions?|rounds? of (?:revisions|changes|feedback)|changes))\b/i.exec(sent.text);
    if (m) {
      const rawNum = /^\d+$/.test(m[1]) ? Number(m[1]) : undefined;
      const n = rawNum ?? (/\bunlimited\b/i.test(m[1]) ? -1 : (wordNumber(m[1].split(/[\s-]/)[0]) ?? (/\bfew\b/i.test(m[1]) ? 3 : 2)));
      add({
        slot: "revisions",
        value: n === -1 ? "Unlimited revisions" : `${n} revision round${n > 1 ? "s" : ""}`,
        quote: quoteFrom(sent, m[0], m.index),
        confidence: 0.9,
        kind: "value",
        tags: [String(n)],
      });
    }
  },
];

const DONE_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b(handover|hand over|training|testing|qa|cross[- ]browser|bug[- ]free|warranty|support for \d+ (?:month|week)s?|launch checklist|go[- ]live checklist)\b[^.!?]{0,40}/i.exec(sent.text);
    if (m) {
      add({ slot: "done", value: titleCase(truncate(m[0], 80)), quote: quoteFrom(sent, m[0], m.index), confidence: 0.85, kind: "value" });
    }
  },
];

const PAYMENTS_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b(\d{1,2}\s?%|fifty percent|half|full payment|advance|deposit|milestone|payment (?:terms|schedule|plan)|pay (?:in )?(?:advance|full|half)|on completion|escrow)\b[^.!?]{0,50}/i.exec(sent.text);
    if (m && /\b(advance|deposit|payment|pay|escrow|milestone|completion|percent|%)\b/i.test(m[0])) {
      add({ slot: "payments", value: truncate(m[0], 90), quote: quoteFrom(sent, m[0], m.index), confidence: 0.85, kind: "value" });
    }
  },
];

const PLATFORM_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    for (const t of TECH) {
      const m = t.re.exec(sent.text);
      if (m) {
        add({ slot: "platform", value: t.name, quote: quoteFrom(sent, m[0], m.index), confidence: 0.9, kind: "value" });
      }
    }
  },
];

const PROJECT_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b((?:[a-z0-9-]+\s+){0,3}(?:e-?commerce|online store|web ?site|web ?app|mobile app|android app|ios app|landing page|portal|platform|dashboard|blog|portfolio|marketplace|booking system|crm))\b/i.exec(sent.text);
    if (m) {
      const phrase = m[0].trim();
      const lower = phrase.toLowerCase();
      let type = "Website";
      if (/e-?commerce|online store|shop|store|marketplace/.test(lower)) type = "E-commerce";
      else if (/booking|appointment|reservation/.test(lower)) type = "Booking platform";
      else if (/web ?app|portal|dashboard|platform|crm/.test(lower)) type = "Web app";
      else if (/mobile app|android app|ios app/.test(lower)) type = "Mobile app";
      else if (/landing page/.test(lower)) type = "Landing page";
      else if (/blog/.test(lower)) type = "Blog / content site";
      else if (/portfolio/.test(lower)) type = "Portfolio";
      const cleaned = phrase
        .replace(/\b(?:a|an|the|our|my|your|new|need|needs|want|wants|build|create|make|for|of)\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      const display = cleaned.length > 2 ? titleCase(cleaned) : type;
      add({ slot: "projectType", value: display, quote: quoteFrom(sent, phrase, m.index), confidence: 0.9, kind: "value", tags: [type] });
    }
  },
];

const BUSINESS_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b((?:restaurant|cafe|coffee shop|bakery|clinic|hospital|dental clinic|salon|spa|gym|fitness (?:center|studio)|school|college|coaching class(?:es)?|tuition class(?:es)?|hotel|resort|flower shop|book ?shop|clothing store|boutique|agency|accounting firm|law firm|consultancy|startup|ngo|trust|travel agency|pharmacy|medical store|grocery|supermarket|real estate|construction|interior designer|event (?:planner|management)|photography studio|yoga studio|pet (?:shop|care)|salon & spa))\b/i.exec(sent.text);
    if (m) {
      add({ slot: "business", value: titleCase(m[0].trim()), quote: quoteFrom(sent, m[0], m.index), confidence: 0.88, kind: "value" });
    }
  },
];

const AUDIENCE_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b(?:target(?:ed)? (?:at|for)|aimed at|audience is|customers? (?:are|is)|for (?:students|parents|kids|teenagers|professionals|businesses|local people|indian|us|uk) )\b[^.!?]{0,60}/i.exec(sent.text);
    if (m) {
      add({ slot: "audience", value: truncate(m[0], 90), quote: quoteFrom(sent, m[0], m.index), confidence: 0.75, kind: "value" });
    }
  },
];

const CONTACT_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b(?:reach (?:us|me) on|call (?:us|me) (?:on|at)|contact (?:us|me) (?:on|at)|whats ?app (?:us|me) (?:on|at)?|email (?:us|me) (?:on|at)?|ping (?:me|us))\b[^.!?]{0,40}/i.exec(sent.text);
    if (m) {
      add({ slot: "contact", value: truncate(m[0], 80), quote: quoteFrom(sent, m[0], m.index), confidence: 0.8, kind: "value" });
    }
  },
];

const EXCLUSION_EXTRACTORS: Extractor[] = [
  ({ sent, add }) => {
    const m = /\b(?:we (?:do not|don'?t) (?:want|need)|no need (?:for|of)|not (?:interested in|including)|without|skip|exclude|don'?t include|no (?:log ?in|payments?|blog|shop|cart|animations?))\b[^.!?]{0,50}/i.exec(sent.text);
    if (m) {
      add({ slot: "exclusions", value: truncate(m[0], 90), quote: quoteFrom(sent, m[0], m.index), confidence: 0.8, kind: "value" });
    }
  },
];

const EXTRACTORS: Extractor[] = [
  ...PROJECT_EXTRACTORS,
  ...BUSINESS_EXTRACTORS,
  ...AUDIENCE_EXTRACTORS,
  ...PAGES_EXTRACTORS,
  FEATURES_EXTRACTOR,
  ...BUDGET_EXTRACTORS,
  ...DEADLINE_EXTRACTORS,
  ...CONTENT_EXTRACTORS,
  ...APPROVALS_EXTRACTORS,
  ...REVISIONS_EXTRACTORS,
  ...DONE_EXTRACTORS,
  ...PAYMENTS_EXTRACTORS,
  ...PLATFORM_EXTRACTORS,
  ...CONTACT_EXTRACTORS,
  ...EXCLUSION_EXTRACTORS,
];

/* ------------------------------------------------------------------ */
/*  CORE EXTRACTION                                                   */
/* ------------------------------------------------------------------ */

/** Runs every extractor over every sentence and collects exact, quoted findings. */
export function extractFindings(raw: string): ExtractResult {
  const text = raw ?? "";
  const sents = sentences(text);
  const findings: Finding[] = [];

  const push = (sent: Sentence, f: Omit<Finding, "sentence">) => {
    findings.push({ ...f, sentence: sent.text, quote: f.quote });
  };

  for (const sent of sents) {
    for (const ex of EXTRACTORS) {
      try {
        ex({
          text,
          sent,
          add: (f) => push(sent, { ...f, quote: f.quote ?? spanOf(sent.text, f.value) ?? { text: sent.text, start: sent.start, end: sent.end } }),
        });
      } catch {
        /* an extractor must never break the analysis */
      }
    }
    // vague design language
    for (const v of VAGUE_LOOK) {
      const m = v.re.exec(sent.text);
      if (m) {
        push(sent, {
          slot: "branding",
          value: v.term,
          quote: quoteFrom(sent, m[0], m.index),
          confidence: 0.6,
          kind: "vague",
        });
        break;
      }
    }
  }

  const bySlot: Record<string, Finding[]> = {};
  for (const f of findings) {
    (bySlot[f.slot] ??= []).push(f);
  }
  return { findings, bySlot, sentences: sents };
}

/* ------------------------------------------------------------------ */
/*  ANALYSIS                                                          */
/* ------------------------------------------------------------------ */

const DECISION_DEFS: { key: string; label: string; priority: Priority; question: string }[] = [
  { key: "pages", label: "Pages & scope", priority: "high", question: "Which pages do you need? (e.g. Home, About, Services, Contact)" },
  { key: "features", label: "Core features", priority: "high", question: "What must the site do? (ordering, booking, forms, SEO…)" },
  { key: "deadline", label: "Deadline", priority: "high", question: "When does it need to launch? Is that date fixed?" },
  { key: "budget", label: "Budget", priority: "high", question: "What budget range should we plan within?" },
  { key: "content", label: "Content ownership", priority: "medium", question: "Who provides photos and copy — you or us?" },
  { key: "approvals", label: "Decision maker", priority: "medium", question: "Who gives final sign-off on the design?" },
  { key: "revisions", label: "Revisions", priority: "medium", question: "How many revision rounds should we include?" },
  { key: "done", label: "Definition of done", priority: "medium", question: "What counts as finished and ready to launch (testing, handover, training)?" },
  { key: "payments", label: "Payment terms", priority: "low", question: "What deposit and payment schedule works for you?" },
  { key: "exclusions", label: "Out of scope", priority: "low", question: "Is there anything explicitly out of scope?" },
  { key: "platform", label: "Platform / tech", priority: "low", question: "Any platform preference? (WordPress, Shopify, custom…)" },
];

const CORE_DECISIONS: { key: string; label: string }[] = [
  { key: "pages", label: "Pages & scope" },
  { key: "features", label: "Features" },
  { key: "deadline", label: "Deadline" },
  { key: "budget", label: "Budget" },
  { key: "content", label: "Content" },
  { key: "approvals", label: "Decision maker" },
];

const RANK: Record<Status, number> = { missing: 0, unclear: 1, confirmed: 2, conflict: 3 };

export function analyze(raw: string): Analysis {
  const text = (raw ?? "").trim();
  const { findings, bySlot } = extractFindings(text);

  const items: ReviewItem[] = [];
  const questions: ClientQuestion[] = [];
  const firstQuote = (slot: SlotKey): QuoteSpan | undefined => bySlot[slot]?.[0]?.quote;

  const push = (item: Omit<ReviewItem, "id">) => items.push({ ...item, id: nid("it") });
  const askedSlots = new Set<string>();
  const ask = (text2: string, priority: Priority, reason: string, slot?: string) => {
    const clean = text2.trim();
    if (!clean || questions.some((q) => q.text.toLowerCase() === clean.toLowerCase())) return;
    if (slot && askedSlots.has(slot)) return;
    if (slot) askedSlots.add(slot);
    questions.push({ id: nid("q"), text: clean, priority, reason, slot });
  };

  const has = (slot: SlotKey, kind?: Finding["kind"]) =>
    kind ? (bySlot[slot] ?? []).some((f) => f.kind === kind) : (bySlot[slot] ?? []).length > 0;

  /* ---------- conflicts ---------- */
  const conflicts: { title: string; detail: string; quote?: QuoteSpan; quote2?: QuoteSpan }[] = [];

  const pageFindings = bySlot.pages ?? [];
  const pageCounts = pageFindings
    .filter((f) => f.tags?.length === 1)
    .map((f) => Number(f.tags![0]))
    .filter((n) => Number.isFinite(n));
  const enumerated = pageFindings.filter((f) => (f.tags?.length ?? 0) > 1);
  const enumeratedKeys = new Set(enumerated.flatMap((f) => f.tags ?? []));
  const minCount = pageCounts.length ? Math.min(...pageCounts) : null;
  if (minCount !== null && enumeratedKeys.size > minCount) {
    conflicts.push({
      title: "Page count does not match the pages listed",
      detail: `The message says ${minCount} page${minCount > 1 ? "s" : ""} but also names ${enumeratedKeys.size} different pages. Confirm which list wins.`,
      quote: pageFindings.find((f) => f.tags?.length === 1)?.quote,
      quote2: enumerated[0]?.quote,
    });
  }

  const heavyFeatures = (bySlot.features ?? []).filter((f) => f.tags?.includes("heavy"));
  const singlePage = pageCounts.length ? Math.min(...pageCounts) === 1 : /\b(one[- ]page|single[- ]page)\b/i.test(text);
  if (singlePage && heavyFeatures.length >= 2) {
    conflicts.push({
      title: "A one-page site cannot realistically hold these features",
      detail: `The message asks for one page but also needs ${heavyFeatures
        .slice(0, 3)
        .map((f) => f.value)
        .join(", ")}. These usually need separate pages or a much larger budget.`,
      quote: pageFindings.find((f) => f.tags?.includes("1"))?.quote ?? firstQuote("pages"),
      quote2: heavyFeatures[0]?.quote,
    });
  }

  const noRush = (bySlot.deadline ?? []).find((f) => f.kind === "vague" && /no (?:rush|hurry|deadline)|take (?:your|ur) time|whenever/i.test(f.quote.text));
  const firmDate = (bySlot.deadline ?? []).find((f) => f.kind === "value" && /launch|live|friday|deliver|finish|complete|by|deadline|due/i.test(f.sentence));
  if (noRush && firmDate && firmDate.quote.text !== noRush.quote.text) {
    conflicts.push({
      title: "Timeline contradicts itself",
      detail: `The message says there is no rush, then demands ${firmDate.value}. Confirm the real launch date before committing.`,
      quote: noRush.quote,
      quote2: firmDate.quote,
    });
  }

  const budgetValues = (bySlot.budget ?? []).filter((f) => f.kind === "value");
  const budgetVague = (bySlot.budget ?? []).find((f) => f.kind === "vague");
  if (budgetVague && budgetValues.length) {
    conflicts.push({
      title: "Budget is both flexible and fixed",
      detail: `The message calls the budget flexible but also states ${budgetValues[0].value}. Confirm which one applies.`,
      quote: budgetVague.quote,
      quote2: budgetValues[0].quote,
    });
  }
  if (budgetValues.length > 1) {
    const amounts = budgetValues.map((f) => Number((f.value.match(/[\d,]+/) ?? ["0"])[0].replace(/,/g, "")));
    const spread = Math.max(...amounts) - Math.min(...amounts);
    if (spread > 0 && Math.min(...amounts) > 0) {
      conflicts.push({
        title: "Two different budget figures are given",
        detail: `The message mentions both ${budgetValues[0].value} and ${budgetValues[1].value}. Confirm the final number.`,
        quote: budgetValues[0].quote,
        quote2: budgetValues[1].quote,
      });
    }
  }

  const excluded = new Set((bySlot.exclusions ?? []).map((f) => f.value.toLowerCase()));
  const clashingExclusion = (bySlot.features ?? []).find((f) =>
    [...excluded].some((x) => x.includes(f.value.toLowerCase()) || f.value.toLowerCase().includes(x)),
  );
  if (clashingExclusion) {
    conflicts.push({
      title: `“${clashingExclusion.value}” is both requested and excluded`,
      detail: "The message asks for this feature somewhere and rules it out somewhere else.",
      quote: clashingExclusion.quote,
      quote2: (bySlot.exclusions ?? []).find((f) => f.value.toLowerCase().includes(clashingExclusion.value.toLowerCase()))?.quote,
    });
  }

  const conflictSlots = new Set<string>();
  for (const c of conflicts) {
    push({
      status: "conflict",
      category: "Conflict",
      title: c.title,
      detail: c.detail,
      quote: c.quote,
      quote2: c.quote2,
      priority: "high",
    });
    const cSlot = /page/i.test(c.title)
      ? "pages"
      : /one-page|features|requested and excluded/i.test(c.title)
        ? "features"
        : /timeline|deadline/i.test(c.title)
          ? "deadline"
          : /budget/i.test(c.title)
            ? "budget"
            : undefined;
    ask(`${c.title} — which one should we follow?`, "high", "Contradiction found in the client's own words", cSlot);
    if (/page/i.test(c.title)) conflictSlots.add("pages");
    if (/one-page|features|requested and excluded/i.test(c.title)) conflictSlots.add("features");
    if (/timeline|deadline/i.test(c.title)) conflictSlots.add("deadline");
    if (/budget/i.test(c.title)) conflictSlots.add("budget");
  }

  /* ---------- decision slots ---------- */
  const decisionStatus: Record<string, Status> = {};
  const decisionValue: Record<string, string> = {};

  for (const def of DECISION_DEFS) {
    const fs = bySlot[def.key as SlotKey] ?? [];
    const concrete = fs.filter((f) => f.kind === "value");
    const vague = fs.filter((f) => f.kind === "vague");
    const isConflict = conflictSlots.has(def.key);
    let status: Status = "missing";
    let value = "";

    if (isConflict) status = "conflict";
    else if (concrete.length) {
      status = "confirmed";
      value = concrete[0].value;
    } else if (vague.length) {
      status = "unclear";
      value = vague[0].value;
    }

    decisionStatus[def.key] = status;
    if (value) decisionValue[def.key] = value;
  }

  /* ---------- per-decision review items ---------- */
  const itemPlan: {
    key: string;
    category: string;
    title: string;
    detail: string;
  }[] = [
    { key: "pages", category: "Scope", title: "Pages & scope", detail: "How many pages/sections, and which ones." },
    { key: "features", category: "Features", title: "Core features", detail: "What the site must actually do." },
    { key: "deadline", category: "Timeline", title: "Deadline", detail: "The launch date and whether it can move." },
    { key: "budget", category: "Budget", title: "Budget", detail: "What the client is prepared to spend." },
    { key: "content", category: "Content", title: "Content ownership", detail: "Who supplies copy, photos and product data." },
    { key: "approvals", category: "Handover", title: "Decision maker", detail: "Who signs off on the design." },
    { key: "revisions", category: "Handover", title: "Revisions", detail: "How many rounds of changes are included." },
    { key: "done", category: "Handover", title: "Definition of done", detail: "Testing, handover, training and support." },
    { key: "payments", category: "Budget", title: "Payment terms", detail: "Deposit, milestones and final payment." },
    { key: "exclusions", category: "Scope", title: "Out of scope", detail: "Anything explicitly ruled out." },
    { key: "platform", category: "Tech", title: "Platform / tech", detail: "Preferred stack or builder." },
  ];

  for (const plan of itemPlan) {
    if (plan.key === "features" && (bySlot.features ?? []).some((f) => f.feature)) continue;
    const status = decisionStatus[plan.key] ?? "missing";
    const fs = bySlot[plan.key as SlotKey] ?? [];
    if (status === "missing" && !["pages", "features", "deadline", "budget"].includes(plan.key)) {
      // only surface low-priority gaps as questions, not as review noise
      continue;
    }
    const evidence = fs[0];
    const detail =
      status === "confirmed"
        ? `${plan.detail} Stated in the client's own words.`
        : status === "unclear"
          ? `${plan.detail} Mentioned, but not in a measurable way.`
          : status === "conflict"
            ? `${plan.detail} Two parts of the message disagree.`
            : `${plan.detail} Not mentioned anywhere in the message.`;

    push({
      status,
      category: plan.category,
      title: plan.title,
      detail,
      quote: status === "missing" ? undefined : evidence?.quote,
      quote2: status === "conflict" ? fs[1]?.quote : undefined,
      priority: DECISION_DEFS.find((d) => d.key === plan.key)?.priority ?? "medium",
      decisionKey: plan.key,
    });

    if (status === "missing" && ["pages", "features", "deadline", "budget"].includes(plan.key)) {
      ask(DECISION_DEFS.find((d) => d.key === plan.key)!.question, "high", `${plan.title} is completely missing`, plan.key);
      decisionStatus[plan.key] = "missing";
    } else if (status === "unclear") {
      const vagueQ = vagueQuestionFor(plan.key, evidence?.value ?? "");
      if (vagueQ) ask(vagueQ, plan.key === "pages" || plan.key === "features" ? "high" : "medium", `“${truncate(evidence?.quote.text ?? "", 60)}” is too vague to quote against`, plan.key);
    }
  }

  /* ---------- features as their own review items ---------- */
  const featureFindings = bySlot.features ?? [];
  const seenFeatures = new Set<string>();
  let heavyCount = 0;
  for (const f of featureFindings) {
    if (!f.feature || seenFeatures.has(f.feature)) continue;
    seenFeatures.add(f.feature);
    const heavy = f.tags?.includes("heavy");
    if (heavy) heavyCount++;
    const simple = /\b(simple|basic|small|minimal|just|only)\b/i.test(f.sentence);
    const status: Status = heavy && simple && singlePage ? "conflict" : "confirmed";
    push({
      status,
      category: "Features",
      title: f.feature,
      detail: heavy
        ? `Heavy feature — it changes the architecture, timeline and price. Quoted from “${truncate(f.sentence, 90)}”.`
        : `Quoted directly from the client's message.`,
      quote: f.quote,
      priority: heavy ? "high" : "medium",
      decisionKey: "features",
    });
  }

  /* ---------- vague design language ---------- */
  const vagueSeen = new Set<string>();
  let vagueCount = 0;
  for (const f of bySlot.branding ?? []) {
    if (vagueCount >= 4 || vagueSeen.has(f.value)) continue;
    vagueSeen.add(f.value);
    vagueCount++;
    const def = VAGUE_LOOK.find((v) => v.term === f.value);
    push({
      status: "unclear",
      category: "Design",
      title: `“${f.value}” needs a definition`,
      detail: `Subjective words cannot be verified or priced. ${def?.question ?? "Ask for a reference."}`,
      quote: f.quote,
      priority: vagueCount <= 2 ? "medium" : "low",
      decisionKey: "branding",
    });
    if (vagueCount <= 3 && def) ask(def.question, "low", `“${f.value}” is subjective — get a reference site`, "branding");
  }

  /* ---------- out-of-scope statements ---------- */
  for (const f of (bySlot.exclusions ?? []).slice(0, 4)) {
    if (items.some((i) => i.status === "conflict" && i.title.includes(f.value))) continue;
    push({
      status: "confirmed",
      category: "Scope",
      title: `Excluded: ${f.value}`,
      detail: "Explicitly ruled out — useful for keeping the quote tight.",
      quote: f.quote,
      priority: "low",
      decisionKey: "exclusions",
    });
  }

  /* ---------- content / approvals detail items ---------- */
  for (const key of ["content", "approvals", "revisions", "done", "payments"] as SlotKey[]) {
    const f = (bySlot[key] ?? []).find((x) => x.kind === "value");
    if (!f) continue;
    if (items.some((i) => i.decisionKey === key && i.status === "confirmed")) continue;
    push({
      status: "confirmed",
      category: key === "content" ? "Content" : key === "payments" ? "Budget" : "Handover",
      title: DECISION_DEFS.find((d) => d.key === key)!.label,
      detail: `“${truncate(f.sentence, 120)}”`,
      quote: f.quote,
      priority: DECISION_DEFS.find((d) => d.key === key)!.priority,
      decisionKey: key,
    });
  }

  /* ---------- gaps: things a professional always asks about ---------- */
  const alwaysAsk: { key: SlotKey; priority: Priority }[] = [
    { key: "deadline", priority: "high" },
    { key: "budget", priority: "high" },
    { key: "pages", priority: "high" },
    { key: "content", priority: "medium" },
    { key: "approvals", priority: "medium" },
    { key: "revisions", priority: "low" },
  ];
  for (const a of alwaysAsk) {
    const status = decisionStatus[a.key];
    if (status !== "missing") continue;
    ask(
      DECISION_DEFS.find((d) => d.key === a.key)!.question,
      a.priority,
      `${DECISION_DEFS.find((d) => d.key === a.key)!.label} not stated`,
      a.key,
    );
  }

  if (!has("done")) ask("What counts as finished for you — testing, handover, training, or a support window?", "low", "Definition of done missing", "done");
  if (!has("payments")) ask("How would you like to structure payment — deposit up front, milestones, or on completion?", "low", "Payment terms missing", "payments");

  /* ---------- brief ---------- */
  const featuresList = [...seenFeatures];
  const deliverables: Deliverable[] = [];
  if (bySlot.pages?.length) {
    deliverables.push({ id: nid("d"), text: "Sitemap / page structure signed off", done: false });
  }
  deliverables.push({ id: nid("d"), text: "Design direction (moodboard or reference review)", done: false });
  if (featuresList.length) {
    deliverables.push({ id: nid("d"), text: `${Math.min(featuresList.length, 12)} core features implemented and tested`, done: false });
  }
  deliverables.push({ id: nid("d"), text: "Responsive build checked on mobile, tablet and desktop", done: false });
  deliverables.push({ id: nid("d"), text: "Content loaded and proofread", done: false });
  if (featuresList.some((f) => /seo/i.test(f))) {
    deliverables.push({ id: nid("d"), text: "On-page SEO: titles, meta descriptions, sitemap, analytics", done: false });
  }
  deliverables.push({ id: nid("d"), text: "Launch: hosting, domain, SSL and backups configured", done: false });
  deliverables.push({ id: nid("d"), text: "Handover: walkthrough + 2 weeks post-launch support", done: false });

  const projectType = bySlot.projectType?.[0]?.tags?.[0] ?? "Website";
  const business = bySlot.business?.[0]?.value ?? "";
  const pageCount = pageCounts.length ? Math.min(...pageCounts) : null;

  const briefName = business
    ? `${business} ${projectType === "Website" ? "website" : projectType.toLowerCase()}`
    : `${pageCount ? `${pageCount}-page ` : ""}${projectType === "Website" ? "website" : projectType.toLowerCase()}`;

  const summaryParts: string[] = [];
  summaryParts.push(
    pageCount
      ? `${pageCount}-page ${projectType.toLowerCase()}`
      : `${projectType === "Website" ? "website" : projectType.toLowerCase()}`,
  );
  if (business) summaryParts.push(`for a ${business.toLowerCase()}`);
  if (featuresList.length) summaryParts.push(`including ${featuresList.slice(0, 4).join(", ").toLowerCase()}`);
  if (decisionStatus.deadline === "confirmed") summaryParts.push(`targeting ${decisionValue.deadline}`);
  if (decisionStatus.budget === "confirmed") summaryParts.push(`budget around ${decisionValue.budget}`);

  const fields: BriefField[] = [
    field("projectType", "Project type", projectType, !!bySlot.projectType?.length, bySlot.projectType?.[0]?.quote.text),
    field("business", "Business", business || "Not stated", !!business),
    field(
      "pages",
      "Pages & scope",
      decisionValue.pages || (enumeratedKeys.size ? `${enumeratedKeys.size} pages listed` : "") || "",
      decisionStatus.pages === "confirmed",
      firstQuote("pages")?.text,
    ),
    field("features", "Key features", featuresList.join(", "), featuresList.length > 0, firstQuote("features")?.text),
    field("deadline", "Deadline", decisionValue.deadline ?? "", decisionStatus.deadline === "confirmed", firstQuote("deadline")?.text),
    field("budget", "Budget", decisionValue.budget ?? "", decisionStatus.budget === "confirmed", firstQuote("budget")?.text),
    field(
      "content",
      "Content",
      decisionValue.content || (has("content") ? "" : "Not stated"),
      decisionStatus.content === "confirmed",
      firstQuote("content")?.text,
    ),
    field("approver", "Decision maker", decisionValue.approvals ?? "", decisionStatus.approvals === "confirmed", firstQuote("approvals")?.text),
    field("revisions", "Revisions", decisionValue.revisions ?? "", decisionStatus.revisions === "confirmed", firstQuote("revisions")?.text),
    field("done", "Done criteria", decisionValue.done ?? "", decisionStatus.done === "confirmed", firstQuote("done")?.text),
    field(
      "outOfScope",
      "Out of scope",
      (bySlot.exclusions ?? []).map((f) => f.value).join(", "),
      (bySlot.exclusions ?? []).length > 0,
      firstQuote("exclusions")?.text,
    ),
    field("platform", "Platform / tech", (bySlot.platform ?? []).map((f) => f.value).join(", "), (bySlot.platform ?? []).length > 0, firstQuote("platform")?.text),
  ];

  const brief: Brief = {
    name: briefName || "Untitled project",
    summary: titleSentence(summaryParts.join(" ")),
    fields,
    deliverables,
  };

  const decisions: Decision[] = CORE_DECISIONS.map((c) => ({
    key: c.key,
    label: c.label,
    status: bestStatus(items.filter((i) => i.decisionKey === c.key).map((i) => i.status)),
  }));

  const rank: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
  const sorted = [...questions].sort((a, b) => rank[a.priority] - rank[b.priority]);
  return { items, brief, questions: sorted.slice(0, 16), decisions, projectType };
}

function titleSentence(s: string): string {
  const clean = s.replace(/\s+/g, " ").trim();
  if (!clean) return "The client's message did not contain enough detail to summarise yet.";
  return clean.charAt(0).toUpperCase() + clean.slice(1) + ".";
}

function field(key: string, label: string, value: string, confirmed: boolean, quote?: string): BriefField {
  return { key, label, value: value || (quote ? truncate(quote, 60) : ""), confirmed };
}

function vagueQuestionFor(key: string, value: string): string | null {
  switch (key) {
    case "pages":
      return "How many pages do you need, and what should each one contain?";
    case "features":
      return "Which of these features are must-haves for launch, and which can wait?";
    case "deadline":
      return "What is the actual launch date you are working towards?";
    case "budget":
      return "What budget range should we plan within?";
    case "content":
      return "Who is writing the copy and supplying the photos — you or us?";
    case "approvals":
      return "Who gives the final sign-off on the design?";
    case "revisions":
      return "How many revision rounds do you expect?";
    default:
      return value ? `Can you put a number or a date on “${value}”?` : null;
  }
}

function bestStatus(statuses: Status[]): Status {
  let best: Status = "missing";
  for (const s of statuses) if (RANK[s] > RANK[best]) best = s;
  return best;
}

/* ------------------------------------------------------------------ */
/*  LIVE RE-SCORING                                                   */
/* ------------------------------------------------------------------ */

export function decisionsFromItems(items: ReviewItem[]): Decision[] {
  return CORE_DECISIONS.map((c) => ({
    key: c.key,
    label: c.label,
    status: bestStatus(items.filter((i) => i.decisionKey === c.key).map((i) => i.status)),
  }));
}

const FIELD_TO_DECISION: Record<string, string> = {
  pages: "pages",
  features: "features",
  deadline: "deadline",
  budget: "budget",
  content: "content",
  approver: "approvals",
  revisions: "revisions",
  done: "done",
  outOfScope: "exclusions",
  platform: "platform",
};

export function syncBriefFields(brief: Brief, items: ReviewItem[]): Brief {
  const fields = brief.fields.map((f) => {
    const decKey = FIELD_TO_DECISION[f.key];
    if (!decKey) return f;
    const matching = items.filter((it) => it.decisionKey === decKey);
    if (!matching.length) return f;
    const hasConflict = matching.some((it) => it.status === "conflict");
    const confirmedItems = matching.filter((it) => it.status === "confirmed");
    const isConfirmed = !hasConflict && confirmedItems.length > 0;
    if (isConfirmed === f.confirmed && !(isConfirmed && (!f.value || /^not stated$/i.test(f.value)))) return f;
    if (!isConfirmed) {
      return { ...f, confirmed: false, value: /^to be confirmed|^not stated$/i.test(f.value) ? f.value : "To be confirmed" };
    }
    const nextVal =
      f.value && !/^to be confirmed|^not stated$/i.test(f.value)
        ? f.value
        : confirmedItems.map((it) => it.quote?.text || it.title).join(", ");
    return { ...f, confirmed: true, value: nextVal };
  });
  return { ...brief, fields };
}

/* ------------------------------------------------------------------ */
/*  READINESS                                                         */
/* ------------------------------------------------------------------ */

export function readiness(decisions: Decision[]): {
  confirmed: number;
  total: number;
  label: string;
  tone: "good" | "mid" | "bad";
} {
  const confirmed = decisions.filter((d) => d.status === "confirmed").length;
  const total = decisions.length;
  let label = "Not quote-ready yet";
  let tone: "good" | "mid" | "bad" = "bad";
  if (confirmed >= 5) {
    label = "Quote-ready";
    tone = "good";
  } else if (confirmed >= 3) {
    label = "Nearly there";
    tone = "mid";
  }
  return { confirmed, total, label, tone };
}

/* ------------------------------------------------------------------ */
/*  SHORT-MESSAGE MODE (client replies)                               */
/* ------------------------------------------------------------------ */

/**
 * Extracts only *stated* facts from a short reply — never invents "missing"
 * items. This is what makes the Client-reply flow actually work.
 */
export function findingsFromReply(reply: string): Finding[] {
  const { findings } = extractFindings(reply);
  return findings.filter((f) => f.kind === "value");
}

/** Token overlap between two strings, 0..1 — used to match replies to open items. */
export function overlap(a: string, b: string): number {
  const tok = (s: string) =>
    new Set(
      (s.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? []).filter(
        (w) => !STOP.has(w),
      ),
    );
  const x = tok(a);
  const y = tok(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.min(x.size, y.size);
}

const STOP = new Set([
  "the", "and", "for", "that", "this", "with", "you", "your", "our", "are", "can", "will",
  "have", "has", "was", "but", "not", "out", "all", "any", "how", "what", "when", "who",
  "need", "needs", "want", "like", "should", "would", "could", "from", "about", "into",
]);

/** Keywords that hint at which slot a free-form sentence is talking about. */
const SLOT_HINTS: { slot: SlotKey; re: RegExp }[] = [
  { slot: "budget", re: /\b(budget|cost|price|quote|spend|money|paisa|rs|inr|₹|\$|afford|kharcha|amount|payment)\b/i },
  { slot: "deadline", re: /\b(deadline|launch|live|deliver|finish|complete|by|before|within|timeline|when|date|jaldi|turant|weeks?|days?|months?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|asap)\b/i },
  { slot: "pages", re: /\b(pages?|page count|sections?|sitemap|home|about|services?|contact|blog|gallery|portfolio|menu|shop|store)\b/i },
  { slot: "features", re: /\b(features?|functionality|payment|cart|booking|login|chat|whatsapp|seo|analytics|gallery|form|checkout|admin|dashboard)\b/i },
  { slot: "content", re: /\b(content|copy|text|photos?|images?|pictures?|write|writing|logo|branding)\b/i },
  { slot: "approvals", re: /\b(approval|approve|sign[- ]?off|final (?:call|say|decision)|decision maker|boss|partner|manager|committee)\b/i },
  { slot: "revisions", re: /\b(revision|revisions|rounds?|changes|feedback|iterations?)\b/i },
  { slot: "done", re: /\b(testing|handover|training|support|warranty|maintenance|qa|bug)\b/i },
  { slot: "payments", re: /\b(advance|deposit|milestone|escrow|installments?|payment terms)\b/i },
  { slot: "platform", re: /\b(wordpress|shopify|wix|squarespace|webflow|framer|react|next\.?js|custom code|cms|woocommerce)\b/i },
  { slot: "exclusions", re: /\b(no|not|don'?t|without|skip|exclude|avoid)\b/i },
];

export function hintSlots(sentence: string): SlotKey[] {
  const out: SlotKey[] = [];
  for (const h of SLOT_HINTS) if (h.re.test(sentence)) out.push(h.slot);
  return out;
}
