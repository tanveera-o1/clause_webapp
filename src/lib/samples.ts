export interface Sample {
  id: string;
  label: string;
  tag: string;
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "bakery",
    label: "Vague Bakery Website",
    tag: "vague",
    text: "Hi! We need a modern website for our bakery. It should look clean and simple, with online ordering if possible. We need it as soon as possible. Budget is flexible. You can reach us on WhatsApp.",
  },
  {
    id: "redesign",
    label: "Incomplete Website Redesign",
    tag: "incomplete",
    text: "Hello, we want to redesign our current website (5 pages). Please make it look professional and premium. We will provide all photos. My partner handles final approval. Hope to hear from you soon!",
  },
  {
    id: "rush",
    label: "Contradictory Rush Job",
    tag: "conflict",
    text: "We'd like a simple one-page website with a blog, booking system and full e-commerce checkout. No rush at all — take your time. Actually, we need it live this Friday.",
  },
];

export type TemplateTone = "clear" | "vague" | "incomplete" | "conflict";

export interface ProjectTemplate {
  id: string;
  title: string;
  category: string;
  tone: TemplateTone;
  badge: string;
  description: string;
  text: string;
}

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: "tpl-business",
    title: "Small Business Website",
    category: "Website",
    tone: "clear",
    badge: "Well-defined",
    description: "A strong starter request with pages, features, timeline, budget, and sign-off clearly stated.",
    text: "Hi! We need a 5-page website for our accounting firm (Home, About, Services, Testimonials, Contact). Must include a contact form and mobile-friendly layout. We will provide all text and photos. Budget is $2,500 and we want to launch by June 15. I give final approval and we'd like 2 revision rounds included.",
  },
  {
    id: "tpl-bakery",
    title: "Bakery Online Store",
    category: "E-commerce",
    tone: "vague",
    badge: "Vague",
    description: "Typical casual chat message with subjective words and tentative features to clarify first.",
    text: "Hi! We need a modern website for our bakery. It should look clean and simple, with online ordering if possible. We need it as soon as possible. Budget is flexible. You can reach us on WhatsApp.",
  },
  {
    id: "tpl-clinic",
    title: "Dental Clinic Booking Site",
    category: "Booking",
    tone: "incomplete",
    badge: "Missing details",
    description: "Mentions core features but leaves out deadline, budget, content owner, and final approver.",
    text: "Hello, we are opening a dental clinic and need a website with online appointment booking, a services page, and Google Maps directions. It should feel calm and trustworthy.",
  },
  {
    id: "tpl-redesign",
    title: "5-Page Website Redesign",
    category: "Redesign",
    tone: "incomplete",
    badge: "Almost ready",
    description: "Most key decisions are covered, with a couple of styling terms and missing budget/timeline.",
    text: "Hello, we want to redesign our current website (5 pages). Please make it look professional and premium. We will provide all photos. My partner handles final approval. Hope to hear from you soon!",
  },
  {
    id: "tpl-rush",
    title: "Rush E-commerce Conflict",
    category: "E-commerce",
    tone: "conflict",
    badge: "Conflict",
    description: "Contains clashing scope and timeline statements that need confirmation before quoting.",
    text: "We'd like a simple one-page website with a blog, booking system and full e-commerce checkout. No rush at all — take your time. Actually, we need it live this Friday.",
  },
  {
    id: "tpl-restaurant",
    title: "Cafe Menu & Location Page",
    category: "Local Business",
    tone: "clear",
    badge: "Quick brief",
    description: "Short WhatsApp-style request for a single-location cafe with budget and launch window.",
    text: "Hey! Looking for a 3-page website for our cafe: Home, Menu gallery, and Find us map page. We'll send food photos next week. Budget is ₹35,000. Ideally live next month. Please keep it easy to read on phones.",
  },
];
