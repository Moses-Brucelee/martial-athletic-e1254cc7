ALTER TABLE public.shop_profiles
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS contact_email text,
  ADD COLUMN IF NOT EXISTS contact_phone text;
CREATE INDEX IF NOT EXISTS shop_profiles_city_idx ON public.shop_profiles (lower(city));

CREATE OR REPLACE FUNCTION public.is_shop_sponsor_eligible(p_shop_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM shop_profiles s WHERE s.id = p_shop_id
    AND s.available_for_sponsorship
    AND coalesce(trim(s.shop_name),'') <> ''
    AND coalesce(s.logo_url,'') <> ''
    AND coalesce(trim(s.city),'') <> ''
    AND coalesce(s.category,'') <> '');
$$;

CREATE TABLE public.competition_sponsorship_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competition_id uuid NOT NULL REFERENCES public.competitions(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shop_profiles(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','cancelled')),
  message text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX competition_sponsorship_requests_open_uidx
  ON public.competition_sponsorship_requests (competition_id, shop_id) WHERE status IN ('pending','approved');
CREATE INDEX competition_sponsorship_requests_shop_idx ON public.competition_sponsorship_requests (shop_id, created_at DESC);
CREATE INDEX competition_sponsorship_requests_requested_by_idx ON public.competition_sponsorship_requests (requested_by);

GRANT SELECT, INSERT, UPDATE ON public.competition_sponsorship_requests TO authenticated;
GRANT ALL ON public.competition_sponsorship_requests TO service_role;
ALTER TABLE public.competition_sponsorship_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Hosts and shop owners read requests" ON public.competition_sponsorship_requests
  FOR SELECT TO authenticated USING (
    public.is_competition_owner((select auth.uid()), competition_id)
    OR shop_id IN (SELECT id FROM public.shop_profiles WHERE owner_user_id = (select auth.uid()))
    OR (select public.is_super_user((select auth.uid())))
  );
CREATE POLICY "Hosts create requests" ON public.competition_sponsorship_requests
  FOR INSERT TO authenticated WITH CHECK (
    requested_by = (select auth.uid()) AND status = 'pending'
    AND (public.is_competition_owner((select auth.uid()), competition_id) OR (select public.is_super_user((select auth.uid()))))
  );
CREATE POLICY "Hosts and shop owners update requests" ON public.competition_sponsorship_requests
  FOR UPDATE TO authenticated USING (
    public.is_competition_owner((select auth.uid()), competition_id)
    OR shop_id IN (SELECT id FROM public.shop_profiles WHERE owner_user_id = (select auth.uid()))
    OR (select public.is_super_user((select auth.uid())))
  ) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.handle_sponsorship_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_shop shop_profiles%ROWTYPE;
  v_comp_name text;
  v_is_shop_owner boolean;
  v_is_host boolean;
  v_super boolean;
BEGIN
  SELECT * INTO v_shop FROM shop_profiles WHERE id = NEW.shop_id;
  SELECT name INTO v_comp_name FROM competitions WHERE id = NEW.competition_id;

  IF TG_OP = 'INSERT' THEN
    IF NOT public.is_shop_sponsor_eligible(NEW.shop_id) THEN
      RAISE EXCEPTION 'This shop is not open to sponsorship requests';
    END IF;
    INSERT INTO notifications (user_id, type, title, body, link, metadata)
    VALUES (v_shop.owner_user_id, 'sponsorship_request',
      'New sponsorship request',
      coalesce(v_comp_name,'A competition') || ' would like ' || v_shop.shop_name || ' as a sponsor.',
      '/shop/edit', jsonb_build_object('request_id', NEW.id, 'competition_id', NEW.competition_id));
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.competition_id <> OLD.competition_id OR NEW.shop_id <> OLD.shop_id OR NEW.requested_by <> OLD.requested_by THEN
    RAISE EXCEPTION 'Request details cannot be changed';
  END IF;
  IF NEW.status = OLD.status THEN RETURN NEW; END IF;

  v_is_shop_owner := v_shop.owner_user_id = v_uid;
  v_is_host := public.is_competition_owner(v_uid, NEW.competition_id);
  v_super := coalesce(public.is_super_user(v_uid), false) OR v_uid IS NULL;

  IF NEW.status IN ('approved','declined') THEN
    IF OLD.status <> 'pending' AND NOT (OLD.status = 'approved' AND NEW.status = 'declined') THEN
      RAISE EXCEPTION 'Only pending requests can be decided';
    END IF;
    IF NOT (v_is_shop_owner OR v_super) THEN
      RAISE EXCEPTION 'Only the shop owner can approve or decline';
    END IF;
  ELSIF NEW.status = 'cancelled' THEN
    IF OLD.status NOT IN ('pending','approved') THEN RAISE EXCEPTION 'Request is already closed'; END IF;
    IF NOT (v_is_host OR v_super OR v_is_shop_owner) THEN RAISE EXCEPTION 'Not allowed'; END IF;
  ELSE
    RAISE EXCEPTION 'Invalid status change';
  END IF;

  NEW.decided_by := v_uid;
  NEW.decided_at := now();
  NEW.updated_at := now();

  IF NEW.status = 'approved' THEN
    INSERT INTO competition_sponsors_meta (competition_id, storage_path, website_url, shop_id)
    VALUES (NEW.competition_id, 'shop:' || NEW.competition_id || ':' || NEW.shop_id, v_shop.website_url, NEW.shop_id)
    ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM competition_sponsors_meta WHERE competition_id = NEW.competition_id AND shop_id = NEW.shop_id;
  END IF;

  IF NEW.status IN ('approved','declined') THEN
    INSERT INTO notifications (user_id, type, title, body, link, metadata)
    VALUES (NEW.requested_by, 'sponsorship_' || NEW.status,
      'Sponsorship ' || NEW.status,
      v_shop.shop_name || ' ' || NEW.status || ' your request for ' || coalesce(v_comp_name,'your competition') || '.',
      '/competition/' || NEW.competition_id, jsonb_build_object('request_id', NEW.id));
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER sponsorship_request_ins BEFORE INSERT ON public.competition_sponsorship_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_sponsorship_request();
CREATE TRIGGER sponsorship_request_upd BEFORE UPDATE ON public.competition_sponsorship_requests
  FOR EACH ROW EXECUTE FUNCTION public.handle_sponsorship_request();

CREATE TABLE public.promotional_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shop_profiles(id) ON DELETE CASCADE,
  product_index smallint NOT NULL CHECK (product_index BETWEEN 0 AND 3),
  placement_type text NOT NULL DEFAULT 'featured' CHECK (placement_type IN ('featured','spotlight')),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','active','paused','ended')),
  starts_at timestamptz,
  ends_at timestamptz,
  entitlement_ref text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shop_id, product_index, placement_type)
);
CREATE INDEX promotional_placements_active_idx ON public.promotional_placements (status, placement_type);
GRANT SELECT ON public.promotional_placements TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promotional_placements TO authenticated;
GRANT ALL ON public.promotional_placements TO service_role;
ALTER TABLE public.promotional_placements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public sees live placements" ON public.promotional_placements FOR SELECT TO anon
  USING (status = 'active' AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now()));
CREATE POLICY "Read live or own placements" ON public.promotional_placements FOR SELECT TO authenticated
  USING ((status = 'active' AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at > now()))
    OR shop_id IN (SELECT id FROM public.shop_profiles WHERE owner_user_id = (select auth.uid()))
    OR (select public.is_super_user((select auth.uid()))));
CREATE POLICY "Owners request placements" ON public.promotional_placements FOR INSERT TO authenticated
  WITH CHECK ((status = 'requested' AND entitlement_ref IS NULL
      AND shop_id IN (SELECT id FROM public.shop_profiles WHERE owner_user_id = (select auth.uid())))
    OR (select public.is_super_user((select auth.uid()))));
CREATE POLICY "Super users manage placements" ON public.promotional_placements FOR UPDATE TO authenticated
  USING ((select public.is_super_user((select auth.uid())))) WITH CHECK ((select public.is_super_user((select auth.uid()))));
CREATE POLICY "Owners withdraw placements" ON public.promotional_placements FOR DELETE TO authenticated
  USING (shop_id IN (SELECT id FROM public.shop_profiles WHERE owner_user_id = (select auth.uid()))
    OR (select public.is_super_user((select auth.uid()))));