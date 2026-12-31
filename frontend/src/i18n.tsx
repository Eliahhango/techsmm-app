import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";

import { storage } from "@/src/utils/storage";

export type Lang = "en" | "sw";

const SW: Record<string, string> = {
  // Navigation
  Home: "Nyumbani", Services: "Huduma", Orders: "Oda", Wallet: "Pochi", Profile: "Wasifu",
  // Onboarding / splash
  "Social media marketing, simplified": "Masoko ya mitandao ya kijamii, kwa urahisi",
  Skip: "Ruka", Continue: "Endelea", "Get started": "Anza sasa", "I already have an account": "Tayari nina akaunti",
  "Every platform,\none panel": "Kila jukwaa,\npaneli moja",
  "Order in seconds,\ntrack every step": "Agiza kwa sekunde,\nfuatilia kila hatua",
  "Top up with\nmobile money": "Ongeza salio kwa\npesa ya simu",
  "Browse promotion services for Instagram, TikTok, YouTube, Telegram, Spotify and more — priced in TSH.": "Vinjari huduma za utangazaji za Instagram, TikTok, YouTube, Telegram, Spotify na zaidi — bei kwa TSH.",
  "Paste a link, choose a quantity and follow your order from pending to completed with live status.": "Bandika kiungo, chagua idadi na fuatilia oda yako kuanzia inasubiri hadi imekamilika.",
  "Add funds with M-Pesa, Airtel Money, Mixx by Yas or Halotel. Unused amounts on partial or cancelled orders return to your wallet.": "Ongeza pesa kwa M-Pesa, Airtel Money, Mixx by Yas au Halotel. Kiasi kisichotumika kwenye oda za sehemu au zilizositishwa hurudi kwenye pochi yako.",
  "Results depend on each platform and are not a guarantee of authentic audience growth. Use services in line with each platform's rules.": "Matokeo hutegemea kila jukwaa na si hakikisho la ukuaji halisi wa hadhira. Tumia huduma kwa kufuata sheria za kila jukwaa.",
  // Auth
  "Welcome back": "Karibu tena", "Sign in to manage your orders and wallet.": "Ingia ili kusimamia oda na pochi yako.",
  "Email or username": "Barua pepe au jina la mtumiaji", Password: "Nenosiri", "Your password": "Nenosiri lako",
  "Forgot password?": "Umesahau nenosiri?", "Sign in": "Ingia", "New to TechSMM?": "Mgeni TechSMM?", "Create an account": "Fungua akaunti",
  "Create account": "Fungua akaunti", "Start promoting across every platform from one wallet.": "Anza kutangaza kwenye kila jukwaa kwa pochi moja.",
  Username: "Jina la mtumiaji", Email: "Barua pepe", "Confirm password": "Thibitisha nenosiri", "Create a password": "Weka nenosiri", "Repeat password": "Rudia nenosiri",
  "8+ characters, upper & lowercase, a number": "Herufi 8+, kubwa na ndogo, na namba", "Already have an account?": "Tayari una akaunti?",
  "Referral code (optional)": "Msimbo wa rufaa (hiari)",
  "Enter your email or username": "Weka barua pepe au jina la mtumiaji", "Enter your password": "Weka nenosiri lako",
  "Enter a valid email address": "Weka barua pepe sahihi", "Passwords do not match": "Manenosiri hayalingani",
  "3-30 letters, numbers or underscores": "Herufi 3-30, namba au alama _",
  "At least 8 characters with uppercase, lowercase and a number": "Angalau herufi 8 zenye kubwa, ndogo na namba",
  "Enter your email and we'll send a 6-digit code to reset your password.": "Weka barua pepe yako tutakutumia msimbo wa tarakimu 6 kubadilisha nenosiri.",
  "For your security we never confirm whether an email is registered.": "Kwa usalama wako hatuthibitishi kama barua pepe imesajiliwa.",
  "Send reset code": "Tuma msimbo", "Reset password": "Badilisha nenosiri", "Enter the code we emailed you and choose a new password.": "Weka msimbo tuliokutumia na uchague nenosiri jipya.",
  "6-digit code": "Msimbo wa tarakimu 6", "New password": "Nenosiri jipya", "Confirm new password": "Thibitisha nenosiri jipya",
  "Update password": "Badilisha nenosiri", "Password updated": "Nenosiri limebadilishwa", "You can now sign in with your new password.": "Sasa unaweza kuingia kwa nenosiri jipya.",
  "Back to sign in": "Rudi kuingia", "Verify your email": "Thibitisha barua pepe", "Verify email": "Thibitisha barua pepe",
  "Do this later": "Baadaye", "Resend code": "Tuma msimbo tena", "Email verified": "Barua pepe imethibitishwa",
  // Home
  "Good morning": "Habari za asubuhi", "Good afternoon": "Habari za mchana", "Good evening": "Habari za jioni",
  "Available balance": "Salio linalopatikana", "Add funds": "Ongeza pesa", "Tanzanian Shilling · Mobile money top-ups": "Shilingi ya Tanzania · Malipo kwa simu",
  "Verify your email to secure your account.": "Thibitisha barua pepe kulinda akaunti yako.", Verify: "Thibitisha",
  "Total orders": "Jumla ya oda", Active: "Zinazoendelea", Completed: "Zimekamilika", Platforms: "Majukwaa", "See all": "Ona zote",
  "Start an order": "Anza oda", "Recent orders": "Oda za karibuni", "View all": "Ona zote", "No orders yet": "Bado hakuna oda",
  "Your orders will show up here with live status.": "Oda zako zitaonekana hapa na hali yake.", "Explore services": "Gundua huduma",
  "Platform updates": "Taarifa za jukwaa", "Need a hand?": "Unahitaji msaada?",
  "Our support team answers tickets about orders, refills and payments.": "Timu yetu hujibu maswali kuhusu oda, kujaza tena na malipo.",
  "The service catalogue isn't connected yet. Services will appear once the provider is linked.": "Orodha ya huduma bado haijaunganishwa. Huduma zitaonekana mtoa huduma akiunganishwa.",
  "Invite friends, earn TSH 1,000": "Alika marafiki, pata TSH 1,000",
  // Services
  "Search followers, likes, views…": "Tafuta wafuasi, likes, views…", All: "Zote", Other: "Nyingine", Order: "Agiza",
  "No services found": "Hakuna huduma", "Try another keyword or platform.": "Jaribu neno au jukwaa lingine.", "Clear filters": "Futa vichujio",
  Refill: "Kujaza tena", Cancel: "Sitisha",
  // Orders
  "My orders": "Oda zangu", "Search by order ID, service or link": "Tafuta kwa namba ya oda, huduma au kiungo",
  Pending: "Inasubiri", Processing: "Inashughulikiwa", "In progress": "Inaendelea", Partial: "Sehemu", Canceled: "Imesitishwa",
  Failed: "Imeshindwa", Rejected: "Imekataliwa", Underpaid: "Malipo pungufu", Answered: "Imejibiwa", Closed: "Imefungwa",
  Verified: "Imethibitishwa", Unverified: "Haijathibitishwa",
  "Nothing here": "Hakuna kitu", "No orders match this filter.": "Hakuna oda zinazolingana.", "Place your first order and track it here.": "Weka oda yako ya kwanza na uifuatilie hapa.",
  "New order": "Oda mpya", "All orders are up to date": "Oda zote ziko sawa",
  // New order
  "Target link": "Kiungo lengwa", "Make sure the profile or post is public.": "Hakikisha akaunti au chapisho liko wazi kwa umma.",
  Quantity: "Idadi", "Order summary": "Muhtasari wa oda", "Price per 1,000": "Bei kwa 1,000", "Available balance ": "Salio", Total: "Jumla",
  "Confirm order": "Thibitisha oda", "Order placed": "Oda imewekwa", "View order": "Ona oda", "Back to home": "Rudi nyumbani",
  "Your order was sent to the provider. We'll update its status automatically.": "Oda yako imetumwa kwa mtoa huduma. Tutasasisha hali yake moja kwa moja.",
  "Order ID": "Namba ya oda", Service: "Huduma", "Total charged": "Jumla iliyotozwa", Status: "Hali",
  "Enter the full public link, starting with https://": "Weka kiungo kamili kinachoanza na https://", "Please confirm the order conditions": "Tafadhali kubali masharti ya oda",
  "I confirm the link is correct and public, I won't place a duplicate order on the same link until this one completes, and I understand delivery speed varies and results are not a guarantee of authentic audience growth.":
    "Nathibitisha kiungo ni sahihi na kiko wazi, sitaweka oda nyingine kwenye kiungo hiki hadi hii ikamilike, na naelewa kasi hutofautiana na matokeo si hakikisho la ukuaji halisi wa hadhira.",
  // Order detail
  Progress: "Maendeleo", "Provider ref": "Kumbukumbu ya mtoa huduma", Charge: "Gharama", "Start count": "Idadi ya mwanzo", Remains: "Zilizobaki",
  Refunded: "Imerejeshwa", Cancellation: "Kusitisha", Created: "Imeundwa", "Status timeline": "Mfuatano wa hali",
  "Request refill": "Omba kujaza tena", "Cancel order": "Sitisha oda", "Get help with this order": "Pata msaada kwa oda hii",
  "Available after delivery": "Inapatikana baada ya kufikishwa", "Not supported": "Haitumiki", Available: "Inapatikana", "Not available now": "Haipatikani sasa",
  "Cancel this order?": "Sitisha oda hii?", "Yes, cancel order": "Ndiyo, sitisha", "Not now": "Si sasa", "Refill requested": "Kujaza tena kumeombwa",
  "Progress appears once the provider starts delivering.": "Maendeleo yataonekana mtoa huduma akianza kufikisha.",
  "Cancelled and partial orders are refunded to your wallet automatically for undelivered units.": "Oda zilizositishwa au za sehemu hurejeshewa pesa kwenye pochi kwa kiasi kisichofikishwa.",
  // Wallet
  "Currency · Tanzanian Shilling (TSH)": "Sarafu · Shilingi ya Tanzania (TSH)", "Total deposits": "Jumla ya amana", "Total spending": "Jumla ya matumizi",
  Transactions: "Miamala", Deposits: "Amana", Spending: "Matumizi", "No transactions yet": "Bado hakuna miamala",
  "Top-ups, order charges and refunds will appear here.": "Malipo, gharama za oda na marejesho yataonekana hapa.",
  "Mobile money top-ups are not connected yet.": "Malipo kwa simu bado hayajaunganishwa.", "Wallet top-up": "Kuongeza salio",
  // Add funds
  "Amount (TSH)": "Kiasi (TSH)", "Payment method": "Njia ya malipo", "Mobile money": "Pesa ya simu", "Secured by Snippe · instant prompt": "Inalindwa na Snippe · ombi la papo hapo",
  "Mobile money number": "Namba ya pesa ya simu", "How it works": "Jinsi inavyofanya kazi",
  "Enter the amount and your mobile money number.": "Weka kiasi na namba yako ya pesa ya simu.", "You'll get a payment prompt on your phone.": "Utapokea ombi la malipo kwenye simu yako.",
  "Enter your PIN to approve — your wallet updates automatically.": "Weka PIN kuidhinisha — pochi yako itasasishwa moja kwa moja.",
  "Approve on your phone": "Idhinisha kwenye simu yako", "Funds added": "Pesa imeongezwa", "Payment not completed": "Malipo hayajakamilika",
  "Back to wallet": "Rudi kwenye pochi", "Try again": "Jaribu tena", "View receipt": "Ona risiti", Amount: "Kiasi", Method: "Njia", Phone: "Simu", Reference: "Kumbukumbu",
  "Mobile money payments are not connected yet. Please check back soon.": "Malipo kwa simu bado hayajaunganishwa. Tafadhali rudi baadaye.", Payment: "Malipo",
  "Transaction details": "Maelezo ya muamala", Description: "Maelezo", "Receipt no.": "Namba ya risiti", "Check payment status": "Angalia hali ya malipo",
  // Notifications
  Notifications: "Arifa", Today: "Leo", Yesterday: "Jana", "You're all caught up": "Hakuna jipya",
  "Order, payment and support updates will appear here.": "Taarifa za oda, malipo na msaada zitaonekana hapa.",
  // Support
  Support: "Msaada", "New ticket": "Tiketi mpya", "No tickets yet": "Bado hakuna tiketi", Topic: "Mada", Subject: "Kichwa", Message: "Ujumbe",
  "Related order ID (optional)": "Namba ya oda husika (hiari)", "Send ticket": "Tuma tiketi", "Short summary": "Muhtasari mfupi", "Tell us what happened…": "Tueleze kilichotokea…",
  "Questions about an order, refill or payment? Open a ticket and our team will reply here.": "Una swali kuhusu oda, kujaza tena au malipo? Fungua tiketi na timu yetu itajibu hapa.",
  "When you contact support, your conversations will appear here.": "Ukiwasiliana na msaada, mazungumzo yataonekana hapa.", "Write a reply…": "Andika jibu…",
  // Profile & settings
  Balance: "Salio", Spent: "Matumizi", "Member since": "Mwanachama tangu", Account: "Akaunti", "Edit profile": "Hariri wasifu", "Change password": "Badilisha nenosiri",
  Business: "Biashara", "Reseller & API": "Muuzaji & API", Help: "Msaada", "Help & support": "Msaada", "Settings & preferences": "Mipangilio",
  "Privacy policy": "Sera ya faragha", "Terms & conditions": "Vigezo na masharti", "Log out": "Toka", "Log out?": "Toka?",
  "You'll need your email and password to sign back in.": "Utahitaji barua pepe na nenosiri kuingia tena.", "Invite friends": "Alika marafiki", "Owner admin": "Msimamizi",
  Settings: "Mipangilio", "Email address": "Barua pepe", Security: "Usalama", "Email verification": "Uthibitisho wa barua pepe", "Not verified": "Haijathibitishwa",
  "Order updates": "Taarifa za oda", "Payments & refunds": "Malipo na marejesho", "Account & security": "Akaunti na usalama", "Platform announcements": "Matangazo",
  "Support replies": "Majibu ya msaada", Preferences: "Mapendeleo", Language: "Lugha", Theme: "Mandhari", Light: "Angavu", Privacy: "Faragha",
  "Current password": "Nenosiri la sasa", "Save changes": "Hifadhi", "Usernames can't be changed.": "Jina la mtumiaji haliwezi kubadilishwa.",
  "Changing your email requires verifying the new address.": "Kubadilisha barua pepe kunahitaji kuthibitisha anwani mpya.",
  "Session expired": "Muda wa kikao umeisha", "Read full document": "Soma hati kamili",
  "You're offline": "Huna mtandao", "Not connected yet": "Bado haijaunganishwa", "Something went wrong": "Hitilafu imetokea",
  // Referrals
  "Share your code. You get credit when a friend's first top-up completes.": "Shiriki msimbo wako. Unapata salio malipo ya kwanza ya rafiki yakikamilika.",
  "No pending deposits": "Hakuna amana zinazosubiri", "No tickets": "Hakuna tiketi", "Payments confirmed by Snippe are credited automatically.": "Malipo yaliyothibitishwa na Snippe huingizwa moja kwa moja.",
  "Customer tickets will appear here.": "Tiketi za wateja zitaonekana hapa.", "Net order sales (charges minus refunds) per day.": "Mauzo halisi ya oda kwa siku (gharama ukitoa marejesho).",
  "Your referral code": "Msimbo wako wa rufaa", "Order again": "Agiza tena", Reorder: "Agiza tena",
  "cat:Order": "Oda", "cat:Refill": "Kujaza tena", "cat:Cancel": "Kusitisha", "cat:Payment": "Malipo", "cat:API": "API", "cat:Other": "Nyingine",
  "Refill supported": "Kujaza tena kunapatikana", "No refill": "Hakuna kujaza tena", "Cancel supported": "Kusitisha kunapatikana", "No cancel": "Hakuna kusitisha",
  "Welcome to TechSMM": "Karibu TechSMM", "Funds added ": "Pesa imeongezwa", "Referral reward": "Zawadi ya rufaa", "Password changed": "Nenosiri limebadilishwa",
  "API key generated": "Ufunguo wa API umeundwa", "Payment underpaid": "Malipo pungufu", "Mobile money · Snippe": "Pesa ya simu · Snippe",
  "Verify your email, add funds and place your first order.": "Thibitisha barua pepe, ongeza pesa na weka oda yako ya kwanza.",
  "Your password was updated.": "Nenosiri lako limesasishwa.", "Your email address is confirmed.": "Barua pepe yako imethibitishwa.",
  "Open tickets ": "Tiketi wazi", "Customer": "Mteja", Updated: "Imesasishwa", "TechSMM Support": "Msaada wa TechSMM",
  "Your favourites": "Unazopenda", "Email receipts": "Risiti kwa barua pepe", Refill_: "Kujaza tena", Payment_: "Malipo", API: "API", You: "Wewe", "Share invite": "Shiriki mwaliko", "Copy code": "Nakili msimbo", Invited: "Walioalikwa", Rewarded: "Waliolipwa", Earned: "Ulichopata",
  // Admin
  "Today's sales": "Mauzo ya leo", "Today's deposits": "Amana za leo", Users: "Watumiaji", "Last 7 days": "Siku 7 zilizopita",
  "Pending deposits": "Amana zinazosubiri", "Open tickets": "Tiketi wazi", Approve: "Idhinisha", Reject: "Kataa", "Close ticket": "Funga tiketi",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Order #(\d+)$/, (m) => `Oda #${m[1]}`],
  [/^Ticket #(\d+)$/, (m) => `Tiketi #${m[1]}`],
  [/^(.+) per 1,000$/, (m) => `${m[1]} kwa 1,000`],
  [/^per 1,000 · min (.+) · max (.+)$/, (m) => `kwa 1,000 · chini ${m[1]} · juu ${m[2]}`],
  [/^Min (.+) · Max (.+)$/, (m) => `Chini ${m[1]} · Juu ${m[2]}`],
  [/^Between (.+) and (.+)$/, (m) => `Kati ya ${m[1]} na ${m[2]}`],
  [/^(.+) units · (.+)$/, (m) => `Vipande ${m[1]} · ${m[2]}`],
  [/^Refund · Order #(\d+)$/, (m) => `Marejesho · Oda #${m[1]}`],
  [/^Order #(\d+) placed$/, (m) => `Oda #${m[1]} imewekwa`],
  [/^Order #(\d+) is (.+)$/, (m) => `Oda #${m[1]}: ${SW[m[2].replace(/^./, (c) => c.toUpperCase())] ?? m[2]}`],
  [/^Refund for order #(\d+)$/, (m) => `Marejesho ya oda #${m[1]}`],
  [/^Reply on ticket #(\d+)$/, (m) => `Jibu kwenye tiketi #${m[1]}`],
  [/^Deposit #(\d+)$/, (m) => `Amana #${m[1]}`],
  [/^Pay (.+)$/, (m) => `Lipa ${m[1]}`],
  [/^(\d[\d,]*) services · prices in TSH per 1,000$/, (m) => `Huduma ${m[1]} · bei kwa TSH kwa 1,000`],
  [/^Resend code in (\d+)s$/, (m) => `Tuma tena baada ya sekunde ${m[1]}`],
];

export function translate(text: string, lang: Lang): string {
  if (!text) return text;
  if (lang === "en") return text.startsWith("cat:") ? text.slice(4) : text;
  const hit = SW[text];
  if (hit) return hit;
  if (text.startsWith("cat:")) return text.slice(4);
  for (const [re, fn] of PATTERNS) {
    const m = text.match(re);
    if (m) return fn(m);
  }
  return text;
}

const LangContext = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    storage.getItem<string>("app_language", "en").then((v) => setLangState(v === "sw" ? "sw" : "en"));
  }, []);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    storage.setItem("app_language", l);
  }, []);
  return <LangContext.Provider value={{ lang, setLang }}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

export function useT() {
  const { lang } = useLang();
  return useCallback((s: string) => translate(s, lang), [lang]);
}
