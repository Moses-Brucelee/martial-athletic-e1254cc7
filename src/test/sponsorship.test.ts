import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { buildFeaturedProducts, groupShopsByCity, isOpenRequest, isSponsorEligible, missingSponsorFields } from "@/lib/sponsorship";

const complete = { shop_name: "Iron Lane", logo_url: "x.png", category: "Apparel", city: "Cape Town", available_for_sponsorship: true };

describe("sponsor eligibility", () => {
  it("accepts a complete shop that is open to sponsoring", () => expect(isSponsorEligible(complete)).toBe(true));
  it("rejects a shop with sponsorship switched off", () => expect(isSponsorEligible({ ...complete, available_for_sponsorship: false })).toBe(false));
  it("rejects incomplete profiles and names what is missing", () => {
    expect(isSponsorEligible({ ...complete, city: "" })).toBe(false);
    expect(missingSponsorFields({ shop_name: "A", logo_url: null, category: null, city: null })).toEqual(["logo", "category", "city"]);
  });
});

describe("grouping by city", () => {
  it("groups free-typed city spellings together", () => {
    const g = groupShopsByCity([
      { shop_name: "B", city: "cape town " }, { shop_name: "A", city: "Cape Town" }, { shop_name: "C", city: "Durban" }, { shop_name: "D", city: null },
    ]);
    expect(g.map((x) => x.city)).toEqual(["Cape Town", "Durban", "Other"]);
    expect(g[0].shops.map((s) => s.shop_name)).toEqual(["A", "B"]);
  });
});

describe("sponsorship requests", () => {
  it("treats only pending and approved as open", () => {
    expect(isOpenRequest("pending")).toBe(true);
    expect(isOpenRequest("approved")).toBe(true);
    expect(isOpenRequest("declined")).toBe(false);
    expect(isOpenRequest("cancelled")).toBe(false);
  });
});

describe("featured products", () => {
  const products = [0, 1, 2, 3, 4].map((i) => ({ title: `P${i}`, price: "", url: "", image_url: "" }));
  const shops = [{ id: "s", shop_name: "Shop", website_url: null, featured_products: products }];
  it("shows at most four products per shop", () => {
    const placements = [0, 1, 2, 3, 4].map((i) => ({ shop_id: "s", product_index: i, placement_type: "featured" as const }));
    expect(buildFeaturedProducts(placements, shops)).toHaveLength(4);
  });
  it("puts Spotlight first and skips products that no longer exist", () => {
    const out = buildFeaturedProducts([
      { shop_id: "s", product_index: 1, placement_type: "featured" },
      { shop_id: "s", product_index: 2, placement_type: "spotlight" },
      { shop_id: "x", product_index: 0, placement_type: "featured" },
    ], [{ ...shops[0], featured_products: products.slice(0, 3) }]);
    expect(out.map((o) => [o.title, o.spotlight])).toEqual([["P2", true], ["P1", false]]);
  });
});
