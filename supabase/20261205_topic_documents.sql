-- Additive migration for Admin Meeting Title / Agenda Document Uploads
-- Applied on live Govsync Supabase (mplsbaioqeyqzwoxwkyo) without breaking mobile app RPCs.

ALTER TABLE public.discussion_topics
  ADD COLUMN IF NOT EXISTS document_url text,
  ADD COLUMN IF NOT EXISTS document_name text,
  ADD COLUMN IF NOT EXISTS document_mime_type text,
  ADD COLUMN IF NOT EXISTS document_size_bytes bigint,
  ADD COLUMN IF NOT EXISTS document_uploaded_at timestamptz;

ALTER TABLE public.meetings
  ADD COLUMN IF NOT EXISTS topic_id uuid REFERENCES public.discussion_topics(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS document_url text,
  ADD COLUMN IF NOT EXISTS document_name text,
  ADD COLUMN IF NOT EXISTS document_mime_type text;

CREATE INDEX IF NOT EXISTS idx_meetings_topic_id
  ON public.meetings(topic_id)
  WHERE topic_id IS NOT NULL;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'topic-documents',
  'topic-documents',
  true,
  26214400,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Topic documents public read" ON storage.objects;
CREATE POLICY "Topic documents public read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'topic-documents');

DROP POLICY IF EXISTS "Topic documents admin insert" ON storage.objects;
CREATE POLICY "Topic documents admin insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'topic-documents'
    AND public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

DROP POLICY IF EXISTS "Topic documents admin update" ON storage.objects;
CREATE POLICY "Topic documents admin update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'topic-documents'
    AND public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

DROP POLICY IF EXISTS "Topic documents admin delete" ON storage.objects;
CREATE POLICY "Topic documents admin delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'topic-documents'
    AND public.get_auth_role() IN ('SUPER_ADMIN', 'ADMIN')
  );

CREATE OR REPLACE FUNCTION public.rpc_attach_meeting_topic_doc(
  p_meeting_id uuid,
  p_topic_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_auth_uid uuid := auth.uid();
  v_actor_member_id uuid;
  v_meeting record;
  v_topic record;
  v_authorized boolean := false;
BEGIN
  IF v_auth_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required');
  END IF;

  SELECT id, group_id, leader_id INTO v_meeting
  FROM public.meetings
  WHERE id = p_meeting_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Meeting not found');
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
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized');
  END IF;

  SELECT id, document_url, document_name, document_mime_type
  INTO v_topic
  FROM public.discussion_topics
  WHERE id = p_topic_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Topic not found');
  END IF;

  UPDATE public.meetings
  SET
    topic_id = v_topic.id,
    document_url = v_topic.document_url,
    document_name = v_topic.document_name,
    document_mime_type = v_topic.document_mime_type,
    updated_at = now()
  WHERE id = p_meeting_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_attach_meeting_topic_doc(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_attach_meeting_topic_doc(uuid, uuid) TO authenticated, service_role;
