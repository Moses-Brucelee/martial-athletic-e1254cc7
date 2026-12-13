import { supabase } from "@/integrations/supabase/client";

export const SA_CITIES = ["Cape Town", "Johannesburg", "Durban", "Pretoria", "Port Elizabeth (Gqeberha)", "Bloemfontein", "East London", "Stellenbosch", "Polokwane", "Nelspruit (Mbombela)"];
export const MAX_FEATURED_PRODUCTS = 4;

export type SponsorshipStatus = "pending" | "approved" | "declined" | "cancelled";

export interface DirectoryShop {
  id: string;
  shop_name: string;
  category: string | null;
  city: string | null;
  logo_url: string | null;
  banner_url: string | null;
  bio: string | null;
  website_url: string | null;
  available_for_sponsorship: boolean;
}

/** Fields a shop needs before it can be offered as a sponsor. Mirrors is_shop_sponsor_eligible() in the database. */
export function missingSponsorFields(shop: Partial<DirectoryShop>): string[] {
  const missing: string[] = [];
  if (!shop.shop_name?.trim()) missing.push("shop name");
  if (!shop.logo_url) missing.push("logo");
  if (!shop.category) missing.push("category");
  if (!shop.city?.trim()) missing.push("city");
  return missing;
}

export function isSponsorEligible(shop: Partial<DirectoryShop>) {
  return !!shop.available_for_sponsorship && missingSponsorFields(shop).length === 0;
}

/** Normalise free-typed cities so "cape town " and "Cape Town" group together. */
export function normaliseCity(city: string | null | undefined) {
  const c = (city ?? "").trim().replace(/\s+/g, " ");
  if (!c) return "";
  const preset = SA_CITIES.find((p) => p.toLowerCase() === c.toLowerCase());
  return preset ?? c.replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function groupShopsByCity<T extends { city: string | null; shop_name: string }>(shops: T[]) {
  const groups = new Map<string, T[]>();
  shops.forEach((s) => {
    const key = normaliseCity(s.city) || "Other";
    groups.set(key, [...(groups.get(key) ?? []), s]);
  });
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "Other" ? 1 : b === "Other" ? -1 : a.localeCompare(b)))
    .map(([city, list]) => ({ city, shops: [...list].sort((x, y) => x.shop_name.localeCompare(y.shop_name)) }));
}

/** Only pending and approved requests block a new one for the same shop and competition. */
export function isOpenRequest(status: SponsorshipStatus) {
  return status === "pending" || status === "approved";
}

export async function requestSponsorship(competitionId: string, shopId: string, userId: string, message?: string) {
  const { error } = await supabase.from("competition_sponsorship_requests").insert({
    competition_id: competitionId, shop_id: shopId, requested_by: userId, message: message?.trim() || null,
  });
  if (error) {
    if (error.code === "23505") throw new Error("You already have an open request with this shop");
    throw error;
  }
}

export async function decideSponsorship(requestId: string, status: "approved" | "declined") {
  const { error } = await supabase.from("competition_sponsorship_requests").update({ status }).eq("id", requestId);
  if (error) throw error;
}

/** Cancels the open request for a shop. Returns false when there is none (older direct links). */
export async function cancelSponsorship(competitionId: string, shopId: string) {
  const { data, error } = await supabase.from("competition_sponsorship_requests")
    .update({ status: "cancelled" })
    .eq("competition_id", competitionId).eq("shop_id", shopId).in("status", ["pending", "approved"])
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

export interface PlacementRow { shop_id: string; product_index: number; placement_type: "featured" | "spotlight" }
export interface FeaturedItem { shopId: string; shopName: string; shopUrl: string | null; productIndex: number; spotlight: boolean; title: string; price: string; url: string; image_url: string; description?: string }

/** Spotlight items first, then standard ones; each shop shows at most four products and only real ones. */
export function buildFeaturedProducts(
  placements: PlacementRow[],
  shops: { id: string; shop_name: string; website_url: string | null; featured_products: unknown }[],
): FeaturedItem[] {
  const byId = new Map(shops.map((s) => [s.id, s]));
  const perShop = new Map<string, number>();
  const seen = new Set<string>();
  const ordered = [...placements].sort((a, b) => (a.placement_type === b.placement_type ? 0 : a.placement_type === "spotlight" ? -1 : 1));
  const out: FeaturedItem[] = [];
  for (const p of ordered) {
    const shop = byId.get(p.shop_id);
    const products = Array.isArray(shop?.featured_products) ? (shop!.featured_products as any[]) : [];
    const prod = products[p.product_index];
    const key = `${p.shop_id}::${p.product_index}`;
    if (!shop || !prod?.title || seen.has(key)) continue;
    const count = perShop.get(p.shop_id) ?? 0;
    if (count >= MAX_FEATURED_PRODUCTS) continue;
    perShop.set(p.shop_id, count + 1);
    seen.add(key);
    out.push({ shopId: shop.id, shopName: shop.shop_name, shopUrl: shop.website_url, productIndex: p.product_index, spotlight: p.placement_type === "spotlight", title: prod.title, price: prod.price ?? "", url: prod.url ?? "", image_url: prod.image_url ?? "", description: prod.description });
  }
  return out;
}
