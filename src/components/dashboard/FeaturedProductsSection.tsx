import { useQuery } from "@tanstack/react-query";
import { ShoppingBag, Star } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { buildFeaturedProducts, type PlacementRow } from "@/lib/sponsorship";
import { CardRow } from "./CardRow";

/** Paid shop placements on the dashboard. Renders nothing until a placement is active. */
export function FeaturedProductsSection() {
  const { data: items = [] } = useQuery({
    queryKey: ["dashboard-featured-products"],
    queryFn: async () => {
      const { data: placements, error } = await supabase.from("promotional_placements")
        .select("shop_id, product_index, placement_type").eq("status", "active");
      if (error) throw error;
      const ids = [...new Set((placements ?? []).map((p) => p.shop_id))];
      if (ids.length === 0) return [];
      const { data: shops, error: e2 } = await supabase.from("shop_profiles")
        .select("id, shop_name, website_url, featured_products").in("id", ids);
      if (e2) throw e2;
      return buildFeaturedProducts((placements ?? []) as PlacementRow[], shops ?? []);
    },
  });

  if (items.length === 0) return null;

  return (
    <CardRow index="02" title="Featured products" note="Gear and fuel from shops on Martial Athletic">
      {items.map((it) => {
        const href = it.url || it.shopUrl || undefined;
        return (
          <a key={`${it.shopId}::${it.productIndex}`} href={href} target="_blank" rel="noreferrer sponsored"
            className={`snap-start shrink-0 ${it.spotlight ? "w-[300px] border-primary" : "w-[220px] border-border"} text-left overflow-hidden border bg-card hover:border-primary transition-all group`}>
            <div className="relative h-32 w-full bg-secondary overflow-hidden">
              {it.image_url ? <img src={it.image_url} alt={it.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                : <div className="absolute inset-0 flex items-center justify-center"><ShoppingBag className="h-8 w-8 text-muted-foreground/30" /></div>}
              {it.spotlight && <span className="absolute top-0 left-0 bg-primary text-primary-foreground text-[10px] font-bold uppercase px-2 py-1 tracking-widest flex items-center gap-1"><Star className="h-3 w-3" />Spotlight</span>}
            </div>
            <div className="p-3 space-y-1">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{it.shopName}</p>
              <h3 className="text-sm font-bold uppercase text-foreground leading-tight line-clamp-2">{it.title}</h3>
              {it.description && <p className="text-[11px] text-muted-foreground line-clamp-2">{it.description}</p>}
              {it.price && <p className="text-xs font-semibold text-primary tabular-nums">{it.price}</p>}
            </div>
          </a>
        );
      })}
    </CardRow>
  );
}
