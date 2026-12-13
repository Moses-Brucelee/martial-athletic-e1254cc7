import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Store, Loader2, Search, MapPin, Check, Clock, X, Globe } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { groupShopsByCity, isSponsorEligible, requestSponsorship, cancelSponsorship, type DirectoryShop, type SponsorshipStatus } from "@/lib/sponsorship";

interface RequestRow { id: string; shop_id: string; status: SponsorshipStatus; created_at: string; decided_at: string | null; shop_profiles: { shop_name: string; logo_url: string | null } | null }

function useCompetitionRequests(competitionId: string) {
  return useQuery({
    queryKey: ["sponsorship-requests", competitionId],
    queryFn: async () => {
      const { data, error } = await supabase.from("competition_sponsorship_requests")
        .select("id, shop_id, status, created_at, decided_at, shop_profiles(shop_name, logo_url)")
        .eq("competition_id", competitionId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as RequestRow[];
    },
  });
}

const STATUS_STYLE: Record<SponsorshipStatus, { label: string; cls: string; icon: typeof Check }> = {
  pending: { label: "Waiting for shop", cls: "border-yellow-500/40 text-yellow-600 dark:text-yellow-400", icon: Clock },
  approved: { label: "Approved", cls: "border-green-500/40 text-green-600 dark:text-green-400", icon: Check },
  declined: { label: "Declined", cls: "border-destructive/40 text-destructive", icon: X },
  cancelled: { label: "Cancelled", cls: "border-border text-muted-foreground", icon: X },
};

/** Organiser view of sponsorship requests for one competition. */
export function SponsorshipRequestList({ competitionId, onChanged }: { competitionId: string; refreshKey?: number; onChanged?: () => void }) {
  const qc = useQueryClient();
  const { data: requests = [] } = useCompetitionRequests(competitionId);
  const visible = requests.filter((r) => r.status !== "approved");
  if (visible.length === 0) return null;
  const cancel = async (r: RequestRow) => {
    try { await cancelSponsorship(competitionId, r.shop_id); qc.invalidateQueries({ queryKey: ["sponsorship-requests", competitionId] }); onChanged?.(); }
    catch (e: any) { toast.error(e.message || "Couldn't cancel"); }
  };
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Sponsorship requests</p>
      {visible.slice(0, 8).map((r) => {
        const st = STATUS_STYLE[r.status];
        return (
          <div key={r.id} className="flex items-center gap-3 p-2 rounded-lg border border-border bg-muted/10">
            <div className="h-9 w-9 rounded-md bg-muted flex items-center justify-center overflow-hidden shrink-0">
              {r.shop_profiles?.logo_url ? <img src={r.shop_profiles.logo_url} alt="" className="max-h-full max-w-full object-contain" /> : <Store className="h-4 w-4 text-muted-foreground" />}
            </div>
            <p className="text-xs font-medium flex-1 truncate">{r.shop_profiles?.shop_name ?? "Shop"}</p>
            <Badge variant="outline" className={cn("text-[10px] gap-1", st.cls)}><st.icon className="h-3 w-3" />{st.label}</Badge>
            {r.status === "pending" && <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => cancel(r)}>Cancel</Button>}
          </div>
        );
      })}
    </div>
  );
}

export function ShopSponsorPicker({ competitionId, linkedShopIds, disabled, onLinked }: {
  competitionId: string; linkedShopIds: string[]; disabled?: boolean; onLinked: () => void;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const { data: requests = [] } = useCompetitionRequests(competitionId);

  const { data: shops = [], isLoading } = useQuery({
    queryKey: ["sponsor-directory"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from("shop_profiles")
        .select("id, shop_name, category, city, logo_url, banner_url, bio, website_url, available_for_sponsorship")
        .eq("available_for_sponsorship", true).order("shop_name");
      if (error) throw error;
      return ((data ?? []) as DirectoryShop[]).filter(isSponsorEligible);
    },
  });

  const categories = useMemo(() => [...new Set(shops.map((s) => s.category).filter(Boolean) as string[])].sort(), [shops]);
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return groupShopsByCity(shops.filter((s) =>
      (category === "all" || s.category === category) &&
      (!term || [s.shop_name, s.category, s.city, s.bio].some((v) => (v ?? "").toLowerCase().includes(term)))));
  }, [shops, q, category]);

  const statusFor = (shopId: string): SponsorshipStatus | "linked" | null => {
    const open = requests.find((r) => r.shop_id === shopId && (r.status === "pending" || r.status === "approved"));
    if (open) return open.status;
    if (linkedShopIds.includes(shopId)) return "linked";
    return null;
  };

  const pick = async (s: DirectoryShop) => {
    if (!user) return;
    setBusyId(s.id);
    try {
      await requestSponsorship(competitionId, s.id, user.id);
      toast.success(`Request sent to ${s.shop_name}`, { description: "They'll appear as a sponsor once they approve." });
      qc.invalidateQueries({ queryKey: ["sponsorship-requests", competitionId] });
      onLinked();
    } catch (e: any) {
      toast.error(e.message || "Couldn't send that request");
    } finally { setBusyId(null); }
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="w-full" disabled={disabled} onClick={() => setOpen(true)}>
        <Store className="h-4 w-4 mr-2" /> Find a sponsor on Martial Athletic
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-none w-screen h-dvh sm:rounded-none p-0 gap-0 flex flex-col border-0">
          <div className="border-b border-border px-4 sm:px-8 pt-6 pb-4 space-y-4 bg-card">
            <div>
              <p className="text-[11px] uppercase tracking-[0.25em] text-primary font-bold">Sponsor directory</p>
              <DialogTitle className="text-2xl sm:text-4xl font-bold uppercase tracking-tight">Find your event partners</DialogTitle>
              <DialogDescription>Shops open to sponsoring, grouped by city. Sending a request doesn't list them until they approve.</DialogDescription>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 max-w-xl">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search shops, cities or categories" className="pl-9 h-11" aria-label="Search shops" />
              </div>
              <div className="flex gap-1.5 overflow-x-auto scrollbar-hide">
                {["all", ...categories].map((c) => (
                  <button key={c} type="button" onClick={() => setCategory(c)}
                    className={cn("shrink-0 h-11 px-4 rounded-full border text-xs font-semibold uppercase tracking-wide transition",
                      category === c ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground")}>
                    {c === "all" ? "All" : c}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 space-y-10">
            {isLoading ? <div className="py-20 flex justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>
              : groups.length === 0 ? (
                <div className="py-20 text-center space-y-2">
                  <Store className="h-10 w-10 mx-auto text-muted-foreground" />
                  <p className="font-semibold">{shops.length === 0 ? "No shops are open to sponsoring yet" : "No shops match your search"}</p>
                  <p className="text-sm text-muted-foreground">Shops appear here once they finish their profile and switch on sponsorship.</p>
                </div>
              ) : groups.map((g) => (
                <section key={g.city} aria-label={g.city}>
                  <div className="flex items-center gap-2 mb-4">
                    <MapPin className="h-4 w-4 text-primary" />
                    <h3 className="text-lg font-bold uppercase tracking-wider">{g.city}</h3>
                    <span className="text-xs text-muted-foreground">{g.shops.length} shop{g.shops.length === 1 ? "" : "s"}</span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {g.shops.map((s) => {
                      const status = statusFor(s.id);
                      return (
                        <article key={s.id} className="group rounded-2xl border border-border bg-card overflow-hidden flex flex-col hover:border-primary/50 transition">
                          <div className="relative h-28 bg-gradient-to-br from-primary/30 via-muted to-background">
                            {s.banner_url && <img src={s.banner_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-500" />}
                            <Badge className="absolute top-2 right-2 bg-background/80 text-foreground border-0 text-[10px]">Open to sponsor</Badge>
                            <div className="absolute -bottom-8 left-4 h-16 w-16 rounded-xl border-2 border-background bg-background shadow-lg flex items-center justify-center overflow-hidden">
                              <img src={s.logo_url!} alt={`${s.shop_name} logo`} className="max-h-full max-w-full object-contain p-1" />
                            </div>
                          </div>
                          <div className="pt-10 px-4 pb-4 flex-1 flex flex-col gap-2">
                            <div>
                              <h4 className="font-bold leading-tight">{s.shop_name}</h4>
                              <p className="text-xs text-muted-foreground">{s.category} · {s.city}</p>
                            </div>
                            {s.bio && <p className="text-xs text-muted-foreground line-clamp-2">{s.bio}</p>}
                            <div className="mt-auto pt-2 flex items-center gap-2">
                              {status ? (
                                <Badge variant="outline" className="h-9 flex-1 justify-center">
                                  {status === "pending" ? "Request sent" : status === "approved" || status === "linked" ? "Sponsoring" : status}
                                </Badge>
                              ) : (
                                <Button size="sm" className="flex-1 h-9" disabled={busyId === s.id} onClick={() => pick(s)}>
                                  {busyId === s.id ? <Loader2 className="h-4 w-4 animate-spin" /> : "Request sponsorship"}
                                </Button>
                              )}
                              {s.website_url && (
                                <Button asChild size="icon" variant="ghost" className="h-9 w-9 shrink-0">
                                  <a href={s.website_url} target="_blank" rel="noreferrer" aria-label={`Visit ${s.shop_name}`}><Globe className="h-4 w-4" /></a>
                                </Button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
