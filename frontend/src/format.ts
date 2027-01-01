import type { ThemeColors } from "@/src/theme";

export function tzs(value: number | null | undefined, opts: { sign?: boolean } = {}) {
  const n = Number(value || 0);
  const abs = Math.abs(n);
  const body = abs >= 100 || Number.isInteger(abs) ? Math.round(abs).toLocaleString("en-US") : abs.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const sign = opts.sign ? (n < 0 ? "−" : "+") : n < 0 ? "−" : "";
  return `${sign}TSH ${body}`;
}

export function tzsRate(value: number | null | undefined) {
  const n = Number(value || 0);
  return `TSH ${n.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export function num(value: number | string | null | undefined) {
  return Number(value || 0).toLocaleString("en-US");
}

export function shortDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function dateTime(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
}

export function timeOnly(iso: string) {
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
}

export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export type PlatformKey =
  | "instagram" | "tiktok" | "youtube" | "facebook" | "telegram" | "x" | "spotify" | "linkedin" | "snapchat"
  | "twitch" | "discord" | "threads" | "whatsapp" | "soundcloud" | "pinterest" | "reddit" | "other";

export const PLATFORMS: { key: PlatformKey; label: string; match: RegExp; icon: string; color: string }[] = [
  { key: "instagram", label: "Instagram", match: /instagram|\big\b/i, icon: "instagram", color: "#E4405F" },
  { key: "tiktok", label: "TikTok", match: /tik\s?tok/i, icon: "tiktok", color: "#0C0D0E" },
  { key: "youtube", label: "YouTube", match: /youtube|\byt\b/i, icon: "youtube", color: "#FF0000" },
  { key: "facebook", label: "Facebook", match: /facebook|\bfb\b/i, icon: "facebook", color: "#1877F2" },
  { key: "telegram", label: "Telegram", match: /telegram/i, icon: "telegram", color: "#24A1DE" },
  { key: "x", label: "X", match: /twitter|\bx\b|x\.com/i, icon: "x-twitter", color: "#0C0D0E" },
  { key: "spotify", label: "Spotify", match: /spotify/i, icon: "spotify", color: "#1DB954" },
  { key: "threads", label: "Threads", match: /threads/i, icon: "threads", color: "#0C0D0E" },
  { key: "linkedin", label: "LinkedIn", match: /linked\s?in/i, icon: "linkedin", color: "#0A66C2" },
  { key: "snapchat", label: "Snapchat", match: /snapchat/i, icon: "snapchat", color: "#E8C400" },
  { key: "twitch", label: "Twitch", match: /twitch/i, icon: "twitch", color: "#9146FF" },
  { key: "discord", label: "Discord", match: /discord/i, icon: "discord", color: "#5865F2" },
  { key: "whatsapp", label: "WhatsApp", match: /whats\s?app/i, icon: "whatsapp", color: "#25D366" },
  { key: "soundcloud", label: "SoundCloud", match: /soundcloud/i, icon: "soundcloud", color: "#FF5500" },
  { key: "pinterest", label: "Pinterest", match: /pinterest/i, icon: "pinterest", color: "#E60023" },
  { key: "reddit", label: "Reddit", match: /reddit/i, icon: "reddit", color: "#FF4500" },
];

export function platformOf(text: string): PlatformKey {
  const hit = PLATFORMS.find((p) => p.match.test(text || ""));
  return hit ? hit.key : "other";
}

export function platformLabel(key: PlatformKey) {
  return PLATFORMS.find((p) => p.key === key)?.label ?? "Other";
}

export const ORDER_STATUSES = ["Pending", "Processing", "In progress", "Completed", "Partial", "Canceled"] as const;

export function statusColor(status: string, c: ThemeColors) {
  switch (status) {
    case "Pending":
      return c.statusPending;
    case "Processing":
      return c.statusProcessing;
    case "In progress":
      return c.statusInProgress;
    case "Completed":
    case "Approved":
    case "Answered":
    case "Verified":
      return c.statusCompleted;
    case "Unverified":
      return c.statusPending;
    case "Partial":
      return c.statusPartial;
    case "Canceled":
    case "Failed":
    case "Rejected":
    case "Underpaid":
    case "Closed":
      return c.statusCanceled;
    default:
      return c.muted;
  }
}

export function statusLabel(status: string) {
  if (status === "Approved") return "Completed";
  return status;
}

export type Service = {
  service: number;
  name: string;
  type: string;
  category: string;
  description: string;
  min: number;
  max: number;
  refill: boolean;
  cancel: boolean;
  rate_tzs: number;
  min_tzs: number;
  max_tzs: number;
};

export type Order = {
  id: number;
  techsmm_order_id: string;
  service_id: number;
  service_name: string;
  category: string;
  link: string;
  quantity: number;
  charge_tzs: number;
  status: string;
  start_count: string | null;
  remains: string | null;
  refunded: boolean;
  refund_tzs: number;
  created_at: string;
  updated_at: string;
  history?: { status: string; at: string }[];
  can_cancel?: boolean;
  can_refill?: boolean;
  refill_supported?: boolean;
  cancel_supported?: boolean;
  refill_requested_at?: string;
};

// Some provider descriptions end with a raw "NEW" marker. Separate it so the UI can show a proper tag.
export function serviceIsNew(s: { description?: string | null }) {
  return /(^|\s)NEW\s*$/i.test(s.description || "");
}

export function serviceDescription(s: { description?: string | null; category?: string | null }) {
  const text = (s.description || "").replace(/(^|\s)NEW\s*$/i, "").trim();
  return text || s.category || "";
}

export function priceFor(rateTzs: number, quantity: number) {
  if (!quantity || quantity <= 0) return 0;
  return Math.max(1, Math.ceil((rateTzs * quantity) / 1000));
}
