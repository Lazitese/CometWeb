-- Additive migration for Permanent Family Venue Registration, Dual-Time Location Checks,
-- Meeting Elapsed Duration (Start -> Report Submit), and Admin Change Approval Requests.

-- 1. Family permanent venue registration columns on public.groups
ALTER TABLE public.groups
  ADD COLUMN IF NOT EXISTS registered_latitude numeric,
  ADD COLUMN IF NOT EXISTS registered_longitude numeric,
  ADD COLUMN IF NOT EXISTS registered_radius_meters integer NOT NULL DEFAULT 120,
  ADD COLUMN IF NOT EXISTS registered_location_at timestamptz,
  ADD COLUMN IF NOT EXISTS registered_location_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS location_locked boolean NOT NULL DEFAULT false;

-- 2. Location change request queue (Leader submits new pin -> Super Admin approves/unlocks)
CREATE TABLE IF NOT EXISTS public.location_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  requested_by_member_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  requested_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  current_latitude numeric,
  current_longitude numeric,
  requested_latitude numeric NOT NULL,
  requested_longitude numeric NOT NULL,
  requested_accuracy numeric,
  distance_from_current_meters numeric,
  reason text,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_location_change_requests_group_status
  ON public.location_change_requests(group_id, status, created_at DESC);

ALTER TABLE public.location_change_requests ENABLE ROW LEVEL SECURITY;

-- Shared leader helper: matches both group_leadership_assignments and role_in_family leaders for auth.uid()
CREATE OR REPLACE FUNCTION public.fn_is_group_leader(
  p_group_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL OR p_group_id IS NULL THEN false
    ELSE EXISTS (
      SELECT 1
      FROM public.members m
      WHERE m.auth_user_id = auth.uid()
        AND (
          EXISTS (
            SELECT 1
            FROM public.group_leadership_assignments gla
            WHERE gla.group_id = p_group_id
              AND gla.member_id = m.id
              AND gla.ends_at IS NULL
          )
          OR EXISTS (
            SELECT 1
            FROM public.member_group_assignments mga
            WHERE mga.group_id = p_group_id
              AND mga.member_id = m.id
              AND mga.ends_at IS NULL
              AND trim(COALESCE(mga.role_in_family, '')) IN (
                'የቤተሰብ ሰብሳቢ', 'የቤተሰብ ሰባሳቢ', 'ሰብሳቢ', 'ም/ሰብሰብ', 'ምክትል ሰብሳቢ', 'ም/ሰብሳቢ',
                'ቤ/ሰብሳቢ', 'ህ/ሰብሳቢ', 'መ/ድ/ሰብሳቢ', 'መ/ድ/ም/ሰብሳቢ'
              )
          )
        )
    )
  END;
$$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'location_change_requests' AND policyname = 'Location change read policy'
  ) THEN
    CREATE POLICY "Location change read policy"
      ON public.location_change_requests FOR SELECT
      TO authenticated
      USING (
        public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN')
        OR public.fn_is_group_leader(location_change_requests.group_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'location_change_requests' AND policyname = 'Location change admin manage'
  ) THEN
    CREATE POLICY "Location change admin manage"
      ON public.location_change_requests FOR ALL
      TO authenticated
      USING (public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN'));
  END IF;
END $$;

-- 3. Start + Report Submit GPS checks and duration tracking on meetings & discussion_reports
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS location_name text,
  ADD COLUMN IF NOT EXISTS start_location_latitude numeric,
  ADD COLUMN IF NOT EXISTS start_location_longitude numeric,
  ADD COLUMN IF NOT EXISTS start_location_distance_meters numeric,
  ADD COLUMN IF NOT EXISTS start_location_status text DEFAULT 'UNREGISTERED',
  ADD COLUMN IF NOT EXISTS start_location_accuracy numeric,
  ADD COLUMN IF NOT EXISTS end_location_latitude numeric,
  ADD COLUMN IF NOT EXISTS end_location_longitude numeric,
  ADD COLUMN IF NOT EXISTS end_location_accuracy numeric,
  ADD COLUMN IF NOT EXISTS end_location_distance_meters numeric,
  ADD COLUMN IF NOT EXISTS end_location_status text,
  ADD COLUMN IF NOT EXISTS duration_seconds integer;

ALTER TABLE public.discussion_reports
  ADD COLUMN IF NOT EXISTS meeting_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS report_submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS duration_seconds integer,
  ADD COLUMN IF NOT EXISTS start_latitude numeric,
  ADD COLUMN IF NOT EXISTS start_longitude numeric,
  ADD COLUMN IF NOT EXISTS start_distance_meters numeric,
  ADD COLUMN IF NOT EXISTS start_location_status text,
  ADD COLUMN IF NOT EXISTS submit_latitude numeric,
  ADD COLUMN IF NOT EXISTS submit_longitude numeric,
  ADD COLUMN IF NOT EXISTS submit_distance_meters numeric,
  ADD COLUMN IF NOT EXISTS submit_location_status text,
  ADD COLUMN IF NOT EXISTS location_flag_status text;

-- 4. Pure SQL helper: evaluate actual coords against registered family venue
CREATE OR REPLACE FUNCTION public.fn_evaluate_venue_check(
  p_reg_lat numeric,
  p_reg_lon numeric,
  p_reg_radius integer,
  p_actual_lat numeric,
  p_actual_lon numeric,
  p_accuracy numeric
)
RETURNS TABLE(distance_meters numeric, check_status text)
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dist numeric;
  v_radius integer := COALESCE(p_reg_radius, 120);
BEGIN
  IF p_reg_lat IS NULL OR p_reg_lon IS NULL THEN
    RETURN QUERY SELECT NULL::numeric, 'UNREGISTERED'::text;
    RETURN;
  END IF;

  IF p_actual_lat IS NULL
     OR p_actual_lon IS NULL
     OR (p_accuracy IS NOT NULL AND p_accuracy >= 5000) THEN
    RETURN QUERY SELECT NULL::numeric, 'GPS_UNAVAILABLE'::text;
    RETURN;
  END IF;

  v_dist := round(
    public.calculate_distance_meters(
      p_reg_lat::double precision,
      p_reg_lon::double precision,
      p_actual_lat::double precision,
      p_actual_lon::double precision
    )::numeric,
    1
  );

  IF v_dist <= v_radius THEN
    RETURN QUERY SELECT v_dist, 'VERIFIED'::text;
  ELSE
    RETURN QUERY SELECT v_dist, 'OUT_OF_RANGE'::text;
  END IF;
END;
$$;

-- 5. Register initial permanent family venue (locks after registration)
CREATE OR REPLACE FUNCTION public.rpc_register_group_location(
  p_group_id uuid,
  p_lat numeric,
  p_lon numeric,
  p_accuracy numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_is_leader boolean := false;
  v_group record;
  v_now timestamptz := now();
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF p_lat IS NULL OR p_lon IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lon < -180 OR p_lon > 180 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid GPS coordinates');
  END IF;

  IF p_accuracy IS NOT NULL AND p_accuracy > 150 THEN
    RETURN jsonb_build_object(
      'success',
      false,
      'error',
      format('GPS accuracy (%sm) is too weak. Move near the venue entrance and use mobile GPS.', round(p_accuracy))
    );
  END IF;

  v_is_leader := public.fn_is_group_leader(p_group_id);

  IF NOT v_is_leader AND v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the active family leader or Super Admin can register venue location');
  END IF;

  SELECT id, registered_latitude, registered_longitude, location_locked
  INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Family group not found');
  END IF;

  IF v_group.location_locked = true
     AND v_group.registered_latitude IS NOT NULL
     AND v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    RETURN jsonb_build_object(
      'success',
      false,
      'error',
      'Venue location is already registered and locked. Submit a location change request to Super Admin.'
    );
  END IF;

  UPDATE public.groups
  SET
    registered_latitude = p_lat,
    registered_longitude = p_lon,
    registered_radius_meters = COALESCE(registered_radius_meters, 120),
    registered_location_at = v_now,
    registered_location_by = v_auth_uid,
    location_locked = true,
    updated_at = v_now
  WHERE id = p_group_id;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_auth_uid,
    'GROUP_LOCATION_REGISTERED',
    'groups',
    p_group_id,
    jsonb_build_object('latitude', p_lat, 'longitude', p_lon, 'accuracy', p_accuracy),
    'Permanent meeting venue registered'
  );

  RETURN jsonb_build_object(
    'success', true,
    'registered_latitude', p_lat,
    'registered_longitude', p_lon,
    'registered_location_at', v_now,
    'location_locked', true
  );
END;
$$;

-- 6. Leader submits a venue location change request (while standing at new venue)
CREATE OR REPLACE FUNCTION public.rpc_request_group_location_change(
  p_group_id uuid,
  p_lat numeric,
  p_lon numeric,
  p_accuracy numeric DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_member_id uuid;
  v_group record;
  v_dist numeric := NULL;
  v_request_id uuid;
  v_admin record;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF p_lat IS NULL OR p_lon IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lon < -180 OR p_lon > 180 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid GPS coordinates');
  END IF;

  IF p_accuracy IS NOT NULL AND p_accuracy > 150 THEN
    RETURN jsonb_build_object(
      'success',
      false,
      'error',
      format('GPS accuracy (%sm) is too weak. Capture location using accurate GPS at the new meeting venue.', round(p_accuracy))
    );
  END IF;

  SELECT m.id INTO v_member_id
  FROM public.members m
  WHERE m.auth_user_id = v_auth_uid
  LIMIT 1;

  IF NOT public.fn_is_group_leader(p_group_id)
     AND v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the active family leader can request a location change');
  END IF;

  SELECT id, name, registered_latitude, registered_longitude
  INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Family group not found');
  END IF;

  IF v_group.registered_latitude IS NOT NULL AND v_group.registered_longitude IS NOT NULL THEN
    v_dist := round(
      public.calculate_distance_meters(
        v_group.registered_latitude::double precision,
        v_group.registered_longitude::double precision,
        p_lat::double precision,
        p_lon::double precision
      )::numeric,
      1
    );
  END IF;

  -- Supersede any previous pending request for this group so Super Admin sees the latest request
  UPDATE public.location_change_requests
  SET
    status = 'REJECTED',
    review_notes = 'Superseded by a newer request',
    reviewed_at = now(),
    updated_at = now()
  WHERE group_id = p_group_id
    AND status = 'PENDING';

  INSERT INTO public.location_change_requests (
    group_id,
    requested_by_member_id,
    requested_by_user_id,
    current_latitude,
    current_longitude,
    requested_latitude,
    requested_longitude,
    requested_accuracy,
    distance_from_current_meters,
    reason,
    status
  )
  VALUES (
    p_group_id,
    v_member_id,
    v_auth_uid,
    v_group.registered_latitude,
    v_group.registered_longitude,
    p_lat,
    p_lon,
    p_accuracy,
    v_dist,
    NULLIF(trim(COALESCE(p_reason, '')), ''),
    'PENDING'
  )
  RETURNING id INTO v_request_id;

  -- Notify Super Admins / Admins cleanly
  FOR v_admin IN
    SELECT id FROM public.profiles WHERE role IN ('SUPER_ADMIN', 'ADMIN') AND status = 'ACTIVE'
  LOOP
    INSERT INTO public.notifications (
      recipient_id,
      type,
      title,
      body,
      status,
      related_entity_type,
      related_entity_id,
      sent_at
    )
    VALUES (
      v_admin.id,
      'LOCATION_CHANGE_REQUEST',
      format('የስብሰባ ቦታ ለውጥ ጥያቄ — %s', v_group.name),
      COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'የቤተሰብ ሰብሳቢ አዲስ የስብሰባ ቦታ ለውጥ ጠይቋል።'),
      'DELIVERED',
      'location_change_requests',
      v_request_id,
      now()
    );
  END LOOP;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_auth_uid,
    'LOCATION_CHANGE_REQUESTED',
    'location_change_requests',
    v_request_id,
    jsonb_build_object(
      'group_id', p_group_id,
      'requested_latitude', p_lat,
      'requested_longitude', p_lon,
      'distance_from_current_meters', v_dist
    ),
    COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Leader requested meeting venue update')
  );

  RETURN jsonb_build_object(
    'success', true,
    'request_id', v_request_id,
    'distance_from_current_meters', v_dist
  );
END;
$$;

-- 7. Super Admin reviews request (approves requested coords OR unlocks re-registration OR rejects)
CREATE OR REPLACE FUNCTION public.rpc_review_location_change_request(
  p_request_id uuid,
  p_decision text,
  p_notes text DEFAULT NULL,
  p_unlock_only boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_req record;
  v_now timestamptz := now();
  v_decision text := upper(trim(COALESCE(p_decision, '')));
BEGIN
  IF v_auth_uid IS NULL OR v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin privileges required');
  END IF;

  IF v_decision NOT IN ('APPROVE', 'REJECT') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Decision must be APPROVE or REJECT');
  END IF;

  SELECT * INTO v_req
  FROM public.location_change_requests
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Request not found');
  END IF;

  IF v_req.status <> 'PENDING' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Request has already been reviewed');
  END IF;

  IF v_decision = 'APPROVE' THEN
    IF p_unlock_only THEN
      UPDATE public.groups
      SET location_locked = false, updated_at = v_now
      WHERE id = v_req.group_id;
    ELSE
      UPDATE public.groups
      SET
        registered_latitude = v_req.requested_latitude,
        registered_longitude = v_req.requested_longitude,
        registered_location_at = v_now,
        registered_location_by = v_auth_uid,
        location_locked = true,
        updated_at = v_now
      WHERE id = v_req.group_id;
    END IF;

    UPDATE public.location_change_requests
    SET
      status = 'APPROVED',
      reviewed_by = v_auth_uid,
      reviewed_at = v_now,
      review_notes = NULLIF(trim(COALESCE(p_notes, '')), ''),
      updated_at = v_now
    WHERE id = p_request_id;
  ELSE
    UPDATE public.location_change_requests
    SET
      status = 'REJECTED',
      reviewed_by = v_auth_uid,
      reviewed_at = v_now,
      review_notes = NULLIF(trim(COALESCE(p_notes, '')), ''),
      updated_at = v_now
    WHERE id = p_request_id;
  END IF;

  -- Notify the requesting leader if possible
  IF v_req.requested_by_user_id IS NOT NULL THEN
    INSERT INTO public.notifications (
      recipient_id,
      type,
      title,
      body,
      status,
      related_entity_type,
      related_entity_id,
      sent_at
    )
    VALUES (
      v_req.requested_by_user_id,
      'LOCATION_CHANGE_REVIEWED',
      CASE WHEN v_decision = 'APPROVE'
        THEN 'የስብሰባ ቦታ ለውጥ ጥያቄ ጸድቋል'
        ELSE 'የስብሰባ ቦታ ለውጥ ጥያቄ ውድቅ ተደርጓል'
      END,
      COALESCE(
        NULLIF(trim(COALESCE(p_notes, '')), ''),
        CASE WHEN v_decision = 'APPROVE'
          THEN 'አዲሱ የስብሰባ ቦታ በአስተዳዳሪ ተፈቅዷል።'
          ELSE 'የቦታ ለውጥ ጥያቄው አልተፈቀደም።'
        END
      ),
      'DELIVERED',
      'location_change_requests',
      p_request_id,
      v_now
    );
  END IF;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_auth_uid,
    CASE WHEN v_decision = 'APPROVE' THEN 'LOCATION_CHANGE_APPROVED' ELSE 'LOCATION_CHANGE_REJECTED' END,
    'location_change_requests',
    p_request_id,
    jsonb_build_object('group_id', v_req.group_id, 'unlock_only', p_unlock_only),
    COALESCE(p_notes, v_decision)
  );

  RETURN jsonb_build_object('success', true, 'status', CASE WHEN v_decision = 'APPROVE' THEN 'APPROVED' ELSE 'REJECTED' END);
END;
$$;

-- 8. Super Admin helper to unlock location re-registration on any group
CREATE OR REPLACE FUNCTION public.rpc_reset_group_location_lock(
  p_group_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
BEGIN
  IF v_auth_uid IS NULL OR v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin privileges required');
  END IF;

  UPDATE public.groups
  SET location_locked = false, updated_at = now()
  WHERE id = p_group_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Family group not found');
  END IF;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, reason)
  VALUES (v_auth_uid, 'GROUP_LOCATION_UNLOCKED', 'groups', p_group_id, 'Admin enabled leader venue re-registration');

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 9. Overload-free 12-arg rpc_start_meeting_v2 + delegating wrappers for existing 10/11-arg rpc_start_meeting
--    Evaluates leader start GPS against registered family venue and snapshots start telemetry.
CREATE OR REPLACE FUNCTION public.rpc_start_meeting_v2(
  p_occurrence_id uuid,
  p_group_id uuid,
  p_leader_id uuid,
  p_meeting_type text,
  p_title text,
  p_agenda text,
  p_lat numeric,
  p_lon numeric,
  p_radius integer,
  p_actor_id uuid,
  p_location_name text DEFAULT NULL,
  p_accuracy numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_actor_member_id uuid;
  v_meeting_id uuid;
  v_assign record;
  v_valid_actor_id uuid;
  v_group record;
  v_eval record;
  v_actual_start_lat numeric;
  v_actual_start_lon numeric;
  v_venue_lat numeric;
  v_venue_lon numeric;
  v_effective_radius integer;
  v_now timestamptz := now();
BEGIN
  -- 1. Authorize caller (must be authenticated group leader for p_group_id, or ADMIN/SUPER_ADMIN)
  IF v_auth_uid IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Unauthorized: Authentication required';
  END IF;

  IF v_auth_uid IS NOT NULL AND v_role NOT IN ('SUPER_ADMIN', 'ADMIN') THEN
    SELECT id INTO v_actor_member_id
    FROM public.members
    WHERE auth_user_id = v_auth_uid
    LIMIT 1;

    IF v_actor_member_id IS NULL THEN
      RAISE EXCEPTION 'Unauthorized: Caller is not a recognized member profile';
    END IF;

    IF v_actor_member_id <> p_leader_id THEN
      RAISE EXCEPTION 'Unauthorized: Cannot start a meeting on behalf of another leader';
    END IF;

    IF NOT public.fn_is_group_leader(p_group_id) THEN
      RAISE EXCEPTION 'Unauthorized: Only an active group leader can start this meeting';
    END IF;
  END IF;

  -- 2. If an active meeting already exists for this group, return it idempotently
  SELECT id INTO v_meeting_id
  FROM public.meetings
  WHERE group_id = p_group_id
    AND status IN ('ACTIVE', 'CHECKOUT_PENDING')
  ORDER BY actual_start_at DESC
  LIMIT 1;

  IF v_meeting_id IS NOT NULL THEN
    RETURN v_meeting_id;
  END IF;

  -- 3. Resolve valid auth user for audit_events actor_id
  IF p_actor_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = p_actor_id) THEN
      v_valid_actor_id := p_actor_id;
    ELSE
      SELECT auth_user_id INTO v_valid_actor_id FROM public.members WHERE id = p_actor_id;
      IF v_valid_actor_id IS NULL OR NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_valid_actor_id) THEN
        v_valid_actor_id := v_auth_uid;
      END IF;
    END IF;
  ELSE
    v_valid_actor_id := v_auth_uid;
  END IF;

  -- 4. Look up registered permanent family venue & sanitize fallback GPS
  SELECT registered_latitude, registered_longitude, registered_radius_meters
  INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  v_effective_radius := COALESCE(v_group.registered_radius_meters, p_radius, 120);
  v_actual_start_lat := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lat END;
  v_actual_start_lon := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lon END;

  SELECT distance_meters, check_status
  INTO v_eval
  FROM public.fn_evaluate_venue_check(
    v_group.registered_latitude,
    v_group.registered_longitude,
    v_effective_radius,
    v_actual_start_lat,
    v_actual_start_lon,
    p_accuracy
  );

  -- Prefer the registered venue as the attendance geofence center when configured
  v_venue_lat := COALESCE(v_group.registered_latitude, v_actual_start_lat);
  v_venue_lon := COALESCE(v_group.registered_longitude, v_actual_start_lon);

  INSERT INTO public.meetings (
    occurrence_id,
    group_id,
    leader_id,
    meeting_type,
    title,
    agenda,
    latitude,
    longitude,
    location_radius_meters,
    location_name,
    start_location_latitude,
    start_location_longitude,
    start_location_distance_meters,
    start_location_status,
    start_location_accuracy,
    scheduled_start_at,
    actual_start_at,
    status
  )
  VALUES (
    p_occurrence_id,
    p_group_id,
    p_leader_id,
    COALESCE(p_meeting_type, 'SCHEDULED'),
    p_title,
    p_agenda,
    v_venue_lat,
    v_venue_lon,
    v_effective_radius,
    p_location_name,
    v_actual_start_lat,
    v_actual_start_lon,
    v_eval.distance_meters,
    v_eval.check_status,
    p_accuracy,
    v_now,
    v_now,
    'ACTIVE'
  )
  RETURNING id INTO v_meeting_id;

  IF p_occurrence_id IS NOT NULL THEN
    UPDATE public.meeting_occurrences
    SET status = 'ACTIVE', updated_at = v_now
    WHERE id = p_occurrence_id;
  END IF;

  FOR v_assign IN
    SELECT mga.id AS assignment_id, mga.member_id
    FROM public.member_group_assignments mga
    JOIN public.members m ON m.id = mga.member_id
    WHERE mga.group_id = p_group_id
      AND mga.ends_at IS NULL
      AND m.status = 'ACTIVE'
  LOOP
    INSERT INTO public.meeting_participants (meeting_id, member_id, group_assignment_id, expected_at, attendance_required)
    VALUES (v_meeting_id, v_assign.member_id, v_assign.assignment_id, v_now, true)
    ON CONFLICT (meeting_id, member_id) DO NOTHING;

    IF v_assign.member_id = p_leader_id THEN
      INSERT INTO public.attendance_records (meeting_id, member_id, status, check_in_at, check_in_method)
      VALUES (v_meeting_id, v_assign.member_id, 'CHECKED_IN', v_now, 'MANUAL_EXCEPTION')
      ON CONFLICT (meeting_id, member_id) DO UPDATE
      SET status = 'CHECKED_IN',
          check_in_at = COALESCE(public.attendance_records.check_in_at, v_now),
          check_in_method = COALESCE(public.attendance_records.check_in_method, 'MANUAL_EXCEPTION');
    ELSE
      INSERT INTO public.attendance_records (meeting_id, member_id, status)
      VALUES (v_meeting_id, v_assign.member_id, 'INVITED')
      ON CONFLICT (meeting_id, member_id) DO NOTHING;
    END IF;
  END LOOP;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_valid_actor_id,
    'MEETING_STARTED',
    'meetings',
    v_meeting_id,
    jsonb_build_object(
      'group_id', p_group_id,
      'leader_id', p_leader_id,
      'title', p_title,
      'lat', v_actual_start_lat,
      'lon', v_actual_start_lon,
      'start_location_status', v_eval.check_status,
      'start_location_distance_meters', v_eval.distance_meters
    ),
    'Leader initiated group meeting with registered venue verification'
  );

  RETURN v_meeting_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_start_meeting(
  p_occurrence_id uuid,
  p_group_id uuid,
  p_leader_id uuid,
  p_meeting_type text,
  p_title text,
  p_agenda text,
  p_lat numeric,
  p_lon numeric,
  p_radius integer,
  p_actor_id uuid,
  p_location_name text DEFAULT NULL
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.rpc_start_meeting_v2(
    p_occurrence_id, p_group_id, p_leader_id, p_meeting_type,
    p_title, p_agenda, p_lat, p_lon, p_radius, p_actor_id,
    p_location_name, NULL::numeric
  );
$$;

CREATE OR REPLACE FUNCTION public.rpc_start_meeting(
  p_occurrence_id uuid,
  p_group_id uuid,
  p_leader_id uuid,
  p_meeting_type text,
  p_title text,
  p_agenda text,
  p_lat numeric,
  p_lon numeric,
  p_radius integer,
  p_actor_id uuid
)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.rpc_start_meeting_v2(
    p_occurrence_id, p_group_id, p_leader_id, p_meeting_type,
    p_title, p_agenda, p_lat, p_lon, p_radius, p_actor_id,
    NULL::text, NULL::numeric
  );
$$;

-- 10. Finalize meeting telemetry when Discussion Report is submitted:
--     Computes exact meeting duration (actual_start_at -> report submit) + second GPS location check,
--     and stamps authoritative values onto both meetings and discussion_reports (when p_report_id is given).
CREATE OR REPLACE FUNCTION public.rpc_finalize_meeting_submit_check(
  p_meeting_id uuid,
  p_lat numeric DEFAULT NULL,
  p_lon numeric DEFAULT NULL,
  p_accuracy numeric DEFAULT NULL,
  p_summary text DEFAULT 'የቤተሰብ ውይይት ሪፖርት ቀርቦ ስብሰባው በተሳካ ሁኔታ ተጠናቋል።',
  p_report_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_meeting record;
  v_group record;
  v_eval record;
  v_now timestamptz := now();
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_duration_sec integer;
  v_actual_start_lat numeric;
  v_actual_start_lon numeric;
  v_actual_submit_lat numeric;
  v_actual_submit_lon numeric;
  v_start_status text;
  v_submit_status text;
  v_flag_status text;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_meeting
  FROM public.meetings
  WHERE id = p_meeting_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Meeting not found');
  END IF;

  IF v_role NOT IN ('SUPER_ADMIN', 'ADMIN')
     AND NOT public.fn_is_group_leader(v_meeting.group_id)
     AND NOT EXISTS (
       SELECT 1 FROM public.members m
       WHERE m.id = v_meeting.leader_id AND m.auth_user_id = v_auth_uid
     ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the active family leader or Super Admin can finalize this meeting');
  END IF;

  SELECT registered_latitude, registered_longitude, registered_radius_meters
  INTO v_group
  FROM public.groups
  WHERE id = v_meeting.group_id;

  v_actual_submit_lat := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lat END;
  v_actual_submit_lon := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lon END;

  SELECT distance_meters, check_status
  INTO v_eval
  FROM public.fn_evaluate_venue_check(
    v_group.registered_latitude,
    v_group.registered_longitude,
    v_group.registered_radius_meters,
    v_actual_submit_lat,
    v_actual_submit_lon,
    p_accuracy
  );

  v_started_at := COALESCE(v_meeting.actual_start_at, v_meeting.created_at, v_now);
  v_ended_at := COALESCE(v_meeting.actual_end_at, v_now);
  v_duration_sec := COALESCE(
    v_meeting.duration_seconds,
    GREATEST(0, EXTRACT(EPOCH FROM (v_ended_at - v_started_at))::integer)
  );
  v_start_status := COALESCE(v_meeting.start_location_status, 'UNREGISTERED');
  v_submit_status := COALESCE(v_eval.check_status, 'UNREGISTERED');
  v_actual_start_lat := COALESCE(
    v_meeting.start_location_latitude,
    CASE WHEN v_start_status = 'GPS_UNAVAILABLE' THEN NULL ELSE v_meeting.latitude END
  );
  v_actual_start_lon := COALESCE(
    v_meeting.start_location_longitude,
    CASE WHEN v_start_status = 'GPS_UNAVAILABLE' THEN NULL ELSE v_meeting.longitude END
  );

  IF v_start_status = 'OUT_OF_RANGE' OR v_submit_status = 'OUT_OF_RANGE' THEN
    v_flag_status := 'OUT_OF_RANGE';
  ELSIF v_start_status = 'GPS_UNAVAILABLE' OR v_submit_status = 'GPS_UNAVAILABLE' THEN
    v_flag_status := 'GPS_UNAVAILABLE';
  ELSIF v_start_status = 'UNREGISTERED' OR v_submit_status = 'UNREGISTERED' THEN
    v_flag_status := 'UNREGISTERED';
  ELSE
    v_flag_status := 'VERIFIED';
  END IF;

  -- Stamp end/submit location & authoritative elapsed duration onto meetings + finalize completion
  UPDATE public.meetings
  SET
    end_location_latitude = v_actual_submit_lat,
    end_location_longitude = v_actual_submit_lon,
    end_location_accuracy = p_accuracy,
    end_location_distance_meters = v_eval.distance_meters,
    end_location_status = v_submit_status,
    actual_end_at = v_ended_at,
    duration_seconds = v_duration_sec,
    status = 'COMPLETED',
    updated_at = v_now
  WHERE id = p_meeting_id;

  IF p_report_id IS NOT NULL THEN
    UPDATE public.discussion_reports
    SET
      meeting_started_at = v_started_at,
      report_submitted_at = v_ended_at,
      duration_seconds = v_duration_sec,
      start_latitude = v_actual_start_lat,
      start_longitude = v_actual_start_lon,
      start_distance_meters = v_meeting.start_location_distance_meters,
      start_location_status = v_start_status,
      submit_latitude = v_actual_submit_lat,
      submit_longitude = v_actual_submit_lon,
      submit_distance_meters = v_eval.distance_meters,
      submit_location_status = v_submit_status,
      location_flag_status = v_flag_status,
      updated_at = v_now
    WHERE id = p_report_id
      AND meeting_id = p_meeting_id;
  END IF;

  IF v_meeting.occurrence_id IS NOT NULL THEN
    UPDATE public.meeting_occurrences
    SET status = 'COMPLETED', updated_at = v_now
    WHERE id = v_meeting.occurrence_id;
  END IF;

  UPDATE public.attendance_records
  SET status = 'COMPLETED', updated_at = v_now
  WHERE meeting_id = p_meeting_id AND status = 'CHECKED_IN';

  UPDATE public.attendance_records
  SET status = 'ABSENT', updated_at = v_now
  WHERE meeting_id = p_meeting_id AND status IN ('INVITED', 'PENDING', 'WAITING');

  IF p_summary IS NOT NULL AND length(trim(p_summary)) > 0 THEN
    INSERT INTO public.meeting_summaries (meeting_id, summary, created_by, updated_at)
    VALUES (p_meeting_id, p_summary, v_auth_uid, v_now)
    ON CONFLICT (meeting_id) DO UPDATE
    SET summary = EXCLUDED.summary, updated_at = v_now;
  END IF;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_auth_uid,
    'MEETING_REPORT_LOCATION_VERIFIED',
    'meetings',
    p_meeting_id,
    jsonb_build_object(
      'duration_seconds', v_duration_sec,
      'start_status', v_start_status,
      'start_distance_meters', v_meeting.start_location_distance_meters,
      'submit_status', v_submit_status,
      'submit_distance_meters', v_eval.distance_meters,
      'location_flag_status', v_flag_status
    ),
    'Report submitted with end-of-meeting GPS verification and duration stamp'
  );

  RETURN jsonb_build_object(
    'success', true,
    'meeting_started_at', v_started_at,
    'report_submitted_at', v_ended_at,
    'duration_seconds', v_duration_sec,
    'start_latitude', v_actual_start_lat,
    'start_longitude', v_actual_start_lon,
    'start_distance_meters', v_meeting.start_location_distance_meters,
    'start_location_status', v_start_status,
    'submit_latitude', v_actual_submit_lat,
    'submit_longitude', v_actual_submit_lon,
    'submit_distance_meters', v_eval.distance_meters,
    'submit_location_status', v_submit_status,
    'location_flag_status', v_flag_status
  );
END;
$$;

-- 11. Restrict RPC execution to authenticated and service_role
REVOKE ALL ON FUNCTION public.fn_is_group_leader(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_is_group_leader(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.fn_evaluate_venue_check(numeric, numeric, integer, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fn_evaluate_venue_check(numeric, numeric, integer, numeric, numeric, numeric) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_register_group_location(uuid, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_register_group_location(uuid, numeric, numeric, numeric) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_request_group_location_change(uuid, numeric, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_request_group_location_change(uuid, numeric, numeric, numeric, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_review_location_change_request(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_review_location_change_request(uuid, text, text, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_reset_group_location_lock(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_reset_group_location_lock(uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_start_meeting_v2(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_start_meeting_v2(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid, text, numeric) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_start_meeting(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_start_meeting(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_start_meeting(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_start_meeting(uuid, uuid, uuid, text, text, text, numeric, numeric, integer, uuid) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_finalize_meeting_submit_check(uuid, numeric, numeric, numeric, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_finalize_meeting_submit_check(uuid, numeric, numeric, numeric, text, uuid) TO authenticated, service_role;

-- 12. Activate an Admin-scheduled DRAFT meeting when Family Leader starts it
CREATE OR REPLACE FUNCTION public.rpc_activate_draft_meeting(
  p_meeting_id uuid,
  p_lat numeric DEFAULT NULL,
  p_lon numeric DEFAULT NULL,
  p_accuracy numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_role text := public.get_auth_role();
  v_meeting record;
  v_group record;
  v_eval record;
  v_assign record;
  v_existing_active uuid;
  v_actual_start_lat numeric;
  v_actual_start_lon numeric;
  v_venue_lat numeric;
  v_venue_lon numeric;
  v_effective_radius integer;
  v_now timestamptz := now();
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT * INTO v_meeting
  FROM public.meetings
  WHERE id = p_meeting_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Meeting not found');
  END IF;

  IF v_role NOT IN ('SUPER_ADMIN', 'ADMIN')
     AND NOT public.fn_is_group_leader(v_meeting.group_id)
     AND NOT EXISTS (
       SELECT 1 FROM public.members m
       WHERE m.id = v_meeting.leader_id AND m.auth_user_id = v_auth_uid
     ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only the active family leader or Super Admin can start this meeting');
  END IF;

  IF v_meeting.status IN ('ACTIVE', 'CHECKOUT_PENDING') THEN
    RETURN jsonb_build_object(
      'success', true,
      'meeting_id', v_meeting.id,
      'start_location_status', v_meeting.start_location_status,
      'start_distance_meters', v_meeting.start_location_distance_meters
    );
  END IF;

  IF v_meeting.status <> 'DRAFT' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Only scheduled draft meetings can be started');
  END IF;

  SELECT id INTO v_existing_active
  FROM public.meetings
  WHERE group_id = v_meeting.group_id
    AND id <> p_meeting_id
    AND status IN ('ACTIVE', 'CHECKOUT_PENDING')
  LIMIT 1;

  IF v_existing_active IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Another meeting is already in progress for this group');
  END IF;

  SELECT registered_latitude, registered_longitude, registered_radius_meters
  INTO v_group
  FROM public.groups
  WHERE id = v_meeting.group_id;

  v_effective_radius := COALESCE(v_group.registered_radius_meters, v_meeting.location_radius_meters, 120);
  v_actual_start_lat := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lat END;
  v_actual_start_lon := CASE WHEN p_accuracy IS NOT NULL AND p_accuracy >= 5000 THEN NULL ELSE p_lon END;

  SELECT distance_meters, check_status
  INTO v_eval
  FROM public.fn_evaluate_venue_check(
    v_group.registered_latitude,
    v_group.registered_longitude,
    v_effective_radius,
    v_actual_start_lat,
    v_actual_start_lon,
    p_accuracy
  );

  v_venue_lat := COALESCE(v_group.registered_latitude, v_actual_start_lat);
  v_venue_lon := COALESCE(v_group.registered_longitude, v_actual_start_lon);

  UPDATE public.meetings
  SET
    latitude = v_venue_lat,
    longitude = v_venue_lon,
    location_radius_meters = v_effective_radius,
    start_location_latitude = v_actual_start_lat,
    start_location_longitude = v_actual_start_lon,
    start_location_distance_meters = v_eval.distance_meters,
    start_location_status = v_eval.check_status,
    start_location_accuracy = p_accuracy,
    actual_start_at = v_now,
    status = 'ACTIVE',
    updated_at = v_now
  WHERE id = p_meeting_id;

  FOR v_assign IN
    SELECT mga.id AS assignment_id, mga.member_id
    FROM public.member_group_assignments mga
    JOIN public.members m ON m.id = mga.member_id
    WHERE mga.group_id = v_meeting.group_id
      AND mga.ends_at IS NULL
      AND m.status = 'ACTIVE'
  LOOP
    INSERT INTO public.meeting_participants (meeting_id, member_id, group_assignment_id, expected_at, attendance_required)
    VALUES (p_meeting_id, v_assign.member_id, v_assign.assignment_id, v_now, true)
    ON CONFLICT (meeting_id, member_id) DO NOTHING;

    IF v_assign.member_id = v_meeting.leader_id THEN
      INSERT INTO public.attendance_records (meeting_id, member_id, status, check_in_at, check_in_method)
      VALUES (p_meeting_id, v_assign.member_id, 'CHECKED_IN', v_now, 'MANUAL_EXCEPTION')
      ON CONFLICT (meeting_id, member_id) DO UPDATE
      SET status = 'CHECKED_IN',
          check_in_at = COALESCE(public.attendance_records.check_in_at, v_now),
          check_in_method = COALESCE(public.attendance_records.check_in_method, 'MANUAL_EXCEPTION');
    ELSE
      INSERT INTO public.attendance_records (meeting_id, member_id, status)
      VALUES (p_meeting_id, v_assign.member_id, 'INVITED')
      ON CONFLICT (meeting_id, member_id) DO NOTHING;
    END IF;
  END LOOP;

  INSERT INTO public.audit_events (actor_id, event_type, entity_type, entity_id, new_data, reason)
  VALUES (
    v_auth_uid,
    'MEETING_STARTED',
    'meetings',
    p_meeting_id,
    jsonb_build_object(
      'group_id', v_meeting.group_id,
      'leader_id', v_meeting.leader_id,
      'title', v_meeting.title,
      'lat', v_actual_start_lat,
      'lon', v_actual_start_lon,
      'start_location_status', v_eval.check_status,
      'start_location_distance_meters', v_eval.distance_meters
    ),
    'Leader activated scheduled admin meeting with registered venue verification'
  );

  RETURN jsonb_build_object(
    'success', true,
    'meeting_id', p_meeting_id,
    'start_location_status', v_eval.check_status,
    'start_distance_meters', v_eval.distance_meters
  );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_activate_draft_meeting(uuid, numeric, numeric, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_activate_draft_meeting(uuid, numeric, numeric, numeric) TO authenticated, service_role;
