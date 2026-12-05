-- =====================================================================
-- COMET WEB (meriapp-web) — ZERO-CONFLICT 50K+ SCALE & PIN/CROWD UPGRADE
-- Strictly additive & 100% backwards-compatible with live meriapp & meriweb.
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

-- 1. Member 4-Digit Numeric PIN Columns (Nullable, Zero Impact on Existing Apps)
ALTER TABLE public.members
  ADD COLUMN IF NOT EXISTS pin_hash text,
  ADD COLUMN IF NOT EXISTS pin_set_at timestamptz,
  ADD COLUMN IF NOT EXISTS pin_failed_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pin_locked_until timestamptz;

-- 2. Post-Meeting Live Camera Crowd Verification Columns (Nullable)
ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS live_verification_photo_url text,
  ADD COLUMN IF NOT EXISTS detected_headcount integer,
  ADD COLUMN IF NOT EXISTS recorded_attendance_count integer,
  ADD COLUMN IF NOT EXISTS headcount_difference integer,
  ADD COLUMN IF NOT EXISTS headcount_match_status text,
  ADD COLUMN IF NOT EXISTS headcount_captured_at timestamptz,
  ADD COLUMN IF NOT EXISTS headcount_metadata jsonb;

ALTER TABLE public.discussion_reports
  ADD COLUMN IF NOT EXISTS live_verification_photo_url text,
  ADD COLUMN IF NOT EXISTS detected_headcount integer,
  ADD COLUMN IF NOT EXISTS recorded_attendance_count integer,
  ADD COLUMN IF NOT EXISTS headcount_difference integer,
  ADD COLUMN IF NOT EXISTS headcount_match_status text,
  ADD COLUMN IF NOT EXISTS headcount_captured_at timestamptz,
  ADD COLUMN IF NOT EXISTS headcount_metadata jsonb;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_meetings_headcount_match_status'
  ) THEN
    ALTER TABLE public.meetings
      ADD CONSTRAINT chk_meetings_headcount_match_status
      CHECK (headcount_match_status IS NULL OR headcount_match_status IN ('MATCHED', 'MISMATCH_FLAGGED', 'NOT_CAPTURED'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_reports_headcount_match_status'
  ) THEN
    ALTER TABLE public.discussion_reports
      ADD CONSTRAINT chk_reports_headcount_match_status
      CHECK (headcount_match_status IS NULL OR headcount_match_status IN ('MATCHED', 'MISMATCH_FLAGGED', 'NOT_CAPTURED'));
  END IF;
END $$;

-- 3. Dedicated Storage Bucket for Live Camera Crowd Proofs
INSERT INTO storage.buckets (id, name, public)
VALUES ('meeting-proofs', 'meeting-proofs', true)
ON CONFLICT (id) DO NOTHING;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Meeting proofs public read'
  ) THEN
    CREATE POLICY "Meeting proofs public read"
      ON storage.objects FOR SELECT
      USING (bucket_id = 'meeting-proofs');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Meeting proofs authenticated insert'
  ) THEN
    CREATE POLICY "Meeting proofs authenticated insert"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (bucket_id = 'meeting-proofs');
  END IF;
END $$;

-- 4. Collision-Free Member ID Sequence (Fixes 9,000-ID Limit for 50k+ Users)
CREATE SEQUENCE IF NOT EXISTS public.member_code_seq START WITH 10000 INCREMENT BY 1;

CREATE OR REPLACE FUNCTION public.rpc_generate_member_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_code text;
BEGIN
  LOOP
    v_code := 'MEM-' || nextval('public.member_code_seq')::text;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.members WHERE unique_member_id = v_code
    );
  END LOOP;
  RETURN v_code;
END;
$$;

-- 5. Set / Update Member 4-Digit Numeric PIN (Bcrypt Hashed)
CREATE OR REPLACE FUNCTION public.rpc_set_member_pin(
  p_member_id uuid,
  p_pin text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_actor_member_id uuid;
  v_authorized boolean := false;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN must be exactly 4 digits (0-9)');
  END IF;

  SELECT id INTO v_actor_member_id
  FROM public.members
  WHERE auth_user_id = v_auth_uid
  LIMIT 1;

  IF public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN') THEN
    v_authorized := true;
  ELSIF v_actor_member_id = p_member_id THEN
    v_authorized := true;
  ELSIF v_actor_member_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.member_group_assignments target_mga
      WHERE target_mga.member_id = p_member_id
        AND target_mga.ends_at IS NULL
        AND (
          EXISTS (
            SELECT 1 FROM public.group_leadership_assignments gla
            WHERE gla.group_id = target_mga.group_id
              AND gla.member_id = v_actor_member_id
              AND gla.ends_at IS NULL
          )
          OR EXISTS (
            SELECT 1 FROM public.member_group_assignments leader_mga
            WHERE leader_mga.group_id = target_mga.group_id
              AND leader_mga.member_id = v_actor_member_id
              AND leader_mga.ends_at IS NULL
          AND trim(COALESCE(leader_mga.role_in_family, '')) IN (
            'የቤተሰብ ሰብሳቢ', 'የቤተሰብ ሰባሳቢ', 'ሰብሳቢ', 'ም/ሰብሰብ', 'ምክትል ሰብሳቢ', 'ም/ሰብሳቢ',
            'ቤ/ሰብሳቢ', 'ህ/ሰብሳቢ', 'መ/ድ/ሰብሳቢ', 'መ/ድ/ም/ሰብሳቢ'
          )
          )
        )
    ) INTO v_authorized;
  END IF;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized to set PIN for this member');
  END IF;

  UPDATE public.members
  SET
    pin_hash = crypt(p_pin, gen_salt('bf')),
    pin_set_at = now(),
    pin_failed_attempts = 0,
    pin_locked_until = NULL,
    updated_at = now()
  WHERE id = p_member_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Member not found');
  END IF;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- 6. Verify 4-Digit Numeric PIN & Mark Attendance (Rate-Limited + Zero Check-Constraint Conflict)
CREATE OR REPLACE FUNCTION public.rpc_verify_member_pin_attendance(
  p_meeting_id uuid,
  p_member_id uuid,
  p_pin text,
  p_lat numeric DEFAULT NULL,
  p_lon numeric DEFAULT NULL,
  p_accuracy numeric DEFAULT NULL,
  p_location_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_actor_member_id uuid;
  v_meeting record;
  v_member record;
  v_authorized boolean := false;
  v_attempts integer;
  v_att_id uuid;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^\d{4}$' THEN
    RETURN jsonb_build_object('success', false, 'error', 'PIN must be exactly 4 numeric digits');
  END IF;

  SELECT * INTO v_meeting FROM public.meetings WHERE id = p_meeting_id;
  IF NOT FOUND OR v_meeting.status NOT IN ('ACTIVE', 'CHECKOUT_PENDING') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Meeting is not active');
  END IF;

  SELECT id INTO v_actor_member_id
  FROM public.members
  WHERE auth_user_id = v_auth_uid
  LIMIT 1;

  IF public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN') THEN
    v_authorized := true;
  ELSIF v_actor_member_id IS NOT NULL THEN
    SELECT (
      v_meeting.leader_id = v_actor_member_id
      OR EXISTS (
        SELECT 1 FROM public.group_leadership_assignments gla
        WHERE gla.group_id = v_meeting.group_id
          AND gla.member_id = v_actor_member_id
          AND gla.ends_at IS NULL
      )
      OR EXISTS (
        SELECT 1 FROM public.member_group_assignments mga
        WHERE mga.group_id = v_meeting.group_id
          AND mga.member_id = v_actor_member_id
          AND mga.ends_at IS NULL
          AND trim(COALESCE(mga.role_in_family, '')) IN (
            'የቤተሰብ ሰብሳቢ', 'የቤተሰብ ሰባሳቢ', 'ሰብሳቢ', 'ም/ሰብሰብ', 'ምክትል ሰብሳቢ', 'ም/ሰብሳቢ',
            'ቤ/ሰብሳቢ', 'ህ/ሰብሳቢ', 'መ/ድ/ሰብሳቢ', 'መ/ድ/ም/ሰብሳቢ'
          )
      )
    ) INTO v_authorized;
  END IF;

  IF NOT v_authorized THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized leader access');
  END IF;

  SELECT id, pin_hash, pin_failed_attempts, pin_locked_until
  INTO v_member
  FROM public.members
  WHERE id = p_member_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Member not found');
  END IF;

  IF v_member.pin_hash IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Member has not created a 4-digit PIN yet', 'needs_pin_setup', true);
  END IF;

  IF v_member.pin_locked_until IS NOT NULL AND v_member.pin_locked_until > now() THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Too many wrong PIN attempts. Wait 5 minutes before retrying.',
      'locked_until', v_member.pin_locked_until
    );
  END IF;

  IF crypt(p_pin, v_member.pin_hash) <> v_member.pin_hash THEN
    v_attempts := COALESCE(v_member.pin_failed_attempts, 0) + 1;
    UPDATE public.members
    SET
      pin_failed_attempts = v_attempts,
      pin_locked_until = CASE WHEN v_attempts >= 5 THEN now() + interval '5 minutes' ELSE NULL END,
      updated_at = now()
    WHERE id = p_member_id;

    RETURN jsonb_build_object(
      'success', false,
      'error', CASE WHEN v_attempts >= 5
        THEN 'Incorrect PIN 5 times. Locked for 5 minutes.'
        ELSE 'Incorrect 4-digit PIN (' || v_attempts::text || '/5)'
      END,
      'attempts', v_attempts
    );
  END IF;

  UPDATE public.members
  SET pin_failed_attempts = 0, pin_locked_until = NULL, updated_at = now()
  WHERE id = p_member_id;

  -- Preserves existing CHECK (check_in_method IN ('QR_GPS', 'FACE_LIVENESS', 'MANUAL_EXCEPTION'))
  INSERT INTO public.attendance_records (
    meeting_id, member_id, status, check_in_at, check_in_method, updated_at
  )
  VALUES (
    p_meeting_id, p_member_id, 'CHECKED_IN', now(), 'MANUAL_EXCEPTION', now()
  )
  ON CONFLICT (meeting_id, member_id) DO UPDATE
  SET
    check_in_at = COALESCE(public.attendance_records.check_in_at, now()),
    check_in_method = CASE
      WHEN public.attendance_records.check_in_method = 'QR_GPS' THEN 'QR_GPS'
      ELSE 'MANUAL_EXCEPTION'
    END,
    status = CASE
      WHEN public.attendance_records.status = 'COMPLETED' THEN 'COMPLETED'
      ELSE 'CHECKED_IN'
    END,
    updated_at = now()
  RETURNING id INTO v_att_id;

  INSERT INTO public.verification_events (
    attendance_id, meeting_id, member_id, verification_type, success,
    latitude, longitude, gps_accuracy, device_identifier, metadata
  )
  VALUES (
    v_att_id, p_meeting_id, p_member_id, 'MANUAL_OVERRIDE', true,
    p_lat, p_lon, p_accuracy, 'WEB_LEADER_PIN',
    jsonb_build_object(
      'method', 'PIN_4_DIGIT',
      'location_name', p_location_name,
      'verified_at', now()
    )
  );

  RETURN jsonb_build_object('success', true, 'attendance_id', v_att_id);
END;
$$;

-- 7. Single-Query Group Roster RPC (Eliminates N+1 Loop at 50k+ Scale)
CREATE OR REPLACE FUNCTION public.rpc_get_group_roster(p_group_id uuid)
RETURNS TABLE (
  id uuid,
  full_name text,
  unique_member_id text,
  phone_number text,
  status text,
  has_pin boolean,
  attendance_rate integer,
  role_in_family text,
  gender text,
  woreda text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH completed_meetings AS (
    SELECT COUNT(*)::numeric AS total_count
    FROM public.meetings m
    WHERE m.group_id = p_group_id
      AND m.status = 'COMPLETED'
  ),
  member_attended AS (
    SELECT ar.member_id, COUNT(*)::numeric AS attended_count
    FROM public.attendance_records ar
    JOIN public.meetings m ON m.id = ar.meeting_id
    WHERE m.group_id = p_group_id
      AND m.status = 'COMPLETED'
      AND ar.status IN ('COMPLETED', 'CHECKED_IN')
    GROUP BY ar.member_id
  )
  SELECT
    mem.id,
    mem.full_name,
    mem.unique_member_id,
    mem.phone_number,
    mem.status,
    (mem.pin_hash IS NOT NULL) AS has_pin,
    CASE
      WHEN cm.total_count > 0 THEN LEAST(100, ROUND((COALESCE(ma.attended_count, 0) / cm.total_count) * 100)::integer)
      ELSE 100
    END AS attendance_rate,
    COALESCE(mga.role_in_family, 'አባል') AS role_in_family,
    mem.gender,
    mem.woreda
  FROM public.member_group_assignments mga
  JOIN public.members mem ON mem.id = mga.member_id
  CROSS JOIN completed_meetings cm
  LEFT JOIN member_attended ma ON ma.member_id = mem.id
  WHERE mga.group_id = p_group_id
    AND mga.ends_at IS NULL
  ORDER BY mem.full_name ASC;
$$;

-- 8. Composite & Partial Indexes for 50,000+ User Performance
CREATE INDEX IF NOT EXISTS idx_members_auth_user_id ON public.members (auth_user_id);
CREATE INDEX IF NOT EXISTS idx_members_phone_number ON public.members (phone_number);
CREATE INDEX IF NOT EXISTS idx_mga_group_active ON public.member_group_assignments (group_id, member_id) WHERE ends_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_gla_member_active ON public.group_leadership_assignments (member_id, group_id) WHERE ends_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_meetings_group_status_start ON public.meetings (group_id, status, actual_start_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_meeting_status ON public.attendance_records (meeting_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_member_created ON public.attendance_records (member_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient_created ON public.notifications (recipient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discussion_reports_group_date ON public.discussion_reports (group_id, report_date DESC);
CREATE INDEX IF NOT EXISTS idx_discussion_topics_status_created ON public.discussion_topics (status, created_at DESC);

-- 9. Restrict New SECURITY DEFINER RPCs to Signed-In Users Only
REVOKE ALL ON FUNCTION public.rpc_generate_member_code() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_generate_member_code() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_set_member_pin(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_set_member_pin(uuid, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_verify_member_pin_attendance(uuid, uuid, text, numeric, numeric, numeric, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_verify_member_pin_attendance(uuid, uuid, text, numeric, numeric, numeric, text) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.rpc_get_group_roster(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rpc_get_group_roster(uuid) TO authenticated, service_role;
