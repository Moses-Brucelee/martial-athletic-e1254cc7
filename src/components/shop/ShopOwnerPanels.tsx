import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Inbox, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { decideSponsorship, type SponsorshipStatus } from "@/lib/sponsorship";

interface InboxRow { id: string; status: SponsorshipStatus; created_at: string; message: string | null; competitions: { name: string; start_date: string | null } | null }

/** Shop owner's sponsorship requests with approve / decline. */
export function ShopSponsorshipInbox({ shopId }: { shopId: string }) {
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["shop-sponsorship-inbox", shopId],
    queryFn: async () => {
      const { data, error } = await supabase.from("competition_sponsorship_requests")
        .select("id, status, created_at, message, competitions(name, start_date)")
        .eq("shop_id", shopId).order("created_at", { ascending: false }).limit(30);
      if (error) throw error;
      return (data ?? []) as unknown as InboxRow[];
    },
  });
  const decide = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "declined" }) => decideSponsorship(id, status),
    onSuccess: (_d, v) => { toast.success(v.status === "approved" ? "Sponsorship approved — your logo is now on the event" : "Request declined"); qc.invalidateQueries({ queryKey: ["shop-sponsorship-inbox", shopId] }); },
    onError: (e: any) => toast.error(e.message || "Couldn't update the request"),
  });
  const pending = rows.filter((r) => r.status === "pending");

  return (
    <section className="space-y-3" aria-labelledby="sponsor-inbox-h">
      <h2 id="sponsor-inbox-h" className="font-heading uppercase tracking-wide text-sm flex items-center gap-2">
        <Inbox className="h-4 w-4" /> Sponsorship requests {pending.length > 0 && <Badge>{pending.length} new</Badge>}
      </h2>
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No requests yet. Hosts can send you one once sponsorship is switched on.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
              <div className="flex-1 min-w-[160px]">
                <p className="text-sm font-semibold">{r.competitions?.name ?? "Competition"}</p>
                <p className="text-xs text-muted-foreground">
                  {r.competitions?.start_date ? new Date(r.competitions.start_date).toLocaleDateString() : "Date to be set"} · requested {new Date(r.created_at).toLocaleDateString()}
                </p>
              </div>
              {r.status === "pending" ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, status: "declined" })}>Decline</Button>
                  <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, status: "approved" })}>Approve</Button>
                </div>
              ) : <Badge variant="outline" className="capitalize">{r.status}</Badge>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

interface Placement { id: string; product_index: number; placement_type: "featured" | "spotlight"; status: string }

/** Lets a shop owner ask for dashboard placement of saved products. Activation happens only once payment is in place. */
export function ShopPromotionsPanel({ shopId, products }: { shopId: string; products: { title: string }[] }) {
  const qc = useQueryClient();
  const key = ["shop-placements", shopId];
  const { data: placements = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("promotional_placements").select("id, product_index, placement_type, status").eq("shop_id", shopId);
      if (error) throw error;
      return (data ?? []) as Placement[];
    },
  });
  const toggle = useMutation({
    mutationFn: async (i: number) => {
      const existing = placements.find((p) => p.product_index === i && p.placement_type === "featured");
      if (existing) {
        const { error } = await supabase.from("promotional_placements").delete().eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("promotional_placements").insert({ shop_id: shopId, product_index: i, placement_type: "featured" });
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
    onError: (e: any) => toast.error(e.message || "Couldn't update"),
  });
  const saved = products.filter((p) => p.title.trim());
  if (saved.length === 0) return null;

  return (
    <section className="space-y-3 rounded-lg border border-border p-4" aria-labelledby="promo-h">
      <h2 id="promo-h" className="font-heading uppercase tracking-wide text-sm flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /> Dashboard promotion</h2>
      <p className="text-xs text-muted-foreground">Choose which products you'd like featured on the athlete dashboard. Promotion is a paid placement: requests are held until paid promotion opens, and nothing shows until it's activated.</p>
      <div className="space-y-2">
        {saved.map((p, i) => {
          const pl = placements.find((x) => x.product_index === i && x.placement_type === "featured");
          return (
            <div key={i} className="flex items-center justify-between gap-3">
              <span className="text-sm truncate">{p.title}</span>
              <div className="flex items-center gap-2 shrink-0">
                {pl && <Badge variant="outline" className="capitalize">{pl.status === "requested" ? "Requested" : pl.status}</Badge>}
                <Button size="sm" variant={pl ? "ghost" : "outline"} disabled={toggle.isPending} onClick={() => toggle.mutate(i)}>{pl ? "Withdraw" : "Request feature"}</Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
