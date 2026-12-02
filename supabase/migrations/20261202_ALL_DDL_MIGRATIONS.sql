-- ============================================================================
-- VCS ADMISSIONS — MIGRACIÓ DDL DEFINITIVA I CONSOLIDADA (SUPABASE)
-- Projecte: xwpvxnhrhmctpiromhum (Vedruna Carme Sabadell)
-- Data: 02/12/2026
--
-- CONTINGUT (100% idempotent i segur, sense pèrdua de dades reals):
--   1. Restricció CHECK a public.admissions.score (0..100 o NULL)
--   2. Índexs segurs (IF NOT EXISTS) per a relacions principals
--   3. Polítiques RLS estrictes a storage.objects ('communication-attachments')
--   4. RPC transaccional public.delete_pupil_complete(uuid) (només admin actiu)
--   5. RPC transaccional public.create_complete_interview(jsonb) (admin / staff actiu)
--   6. Recàrrega del caché d'esquema de PostgREST
--
-- EXECUCIÓ: Es pot executar SENCERA d'una sola vegada al SQL Editor de Supabase.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. VALIDACIÓ DE SCORE (0..100 o NULL) A public.admissions
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.admissions
    WHERE score IS NOT NULL AND (score < 0 OR score > 100)
  ) THEN
    RAISE EXCEPTION 'Hi ha expedients amb puntuació fora del rang 0..100. Revisa les dades abans d''aplicar el CHECK.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'admissions_score_range_check'
      AND conrelid = 'public.admissions'::regclass
  ) THEN
    ALTER TABLE public.admissions
      ADD CONSTRAINT admissions_score_range_check
      CHECK (score IS NULL OR (score >= 0 AND score <= 100));
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. ÍNDEXS DE RENDIMENT I INTEGRITAT RELACIONAL (NO DESTRUCTIUS)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_pupils_family_id ON public.pupils (family_id);
CREATE INDEX IF NOT EXISTS idx_guardians_family_id ON public.guardians (family_id);
CREATE INDEX IF NOT EXISTS idx_pupil_guardians_pupil_id ON public.pupil_guardians (pupil_id);
CREATE INDEX IF NOT EXISTS idx_pupil_guardians_guardian_id ON public.pupil_guardians (guardian_id);
CREATE INDEX IF NOT EXISTS idx_admissions_pupil_id ON public.admissions (pupil_id);
CREATE INDEX IF NOT EXISTS idx_admissions_academic_year_id ON public.admissions (academic_year_id);
CREATE INDEX IF NOT EXISTS idx_interviews_admission_id ON public.interviews (admission_id);
CREATE INDEX IF NOT EXISTS idx_activities_admission_id ON public.activities (admission_id);

-- ----------------------------------------------------------------------------
-- 3. SEGURETAT DE STORAGE — BUCKET PRIVAT 'communication-attachments'
--    Només administradors actius a public.app_users poden llistar, generar
--    signedUrl, pujar, actualitzar o eliminar adjunts de comunicacions.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        qual::text ILIKE '%communication-attachments%'
        OR with_check::text ILIKE '%communication-attachments%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

DROP POLICY IF EXISTS "communication_attachments_admin_select" ON storage.objects;
DROP POLICY IF EXISTS "communication_attachments_admin_insert" ON storage.objects;
DROP POLICY IF EXISTS "communication_attachments_admin_update" ON storage.objects;
DROP POLICY IF EXISTS "communication_attachments_admin_delete" ON storage.objects;

CREATE POLICY "communication_attachments_admin_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'communication-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'admin'
    )
  );

CREATE POLICY "communication_attachments_admin_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'communication-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'admin'
    )
  );

CREATE POLICY "communication_attachments_admin_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'communication-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'admin'
    )
  )
  WITH CHECK (
    bucket_id = 'communication-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'admin'
    )
  );

CREATE POLICY "communication_attachments_admin_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'communication-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'admin'
    )
  );

-- ----------------------------------------------------------------------------
-- 4. RPC TRANSACCIONAL: public.delete_pupil_complete(p_pupil_id uuid)
--    Només executable per administradors actius (role = 'admin', active = true).
--    Conserva la família i els tutors si són compartits amb germans.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_pupil_complete(p_pupil_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_family_id uuid;
  v_has_siblings boolean := false;
  v_admission_ids uuid[];
  v_interview_ids uuid[];
  v_comm_ids uuid[];
  v_guardian_ids uuid[];
  v_storage_paths text[];
BEGIN
  -- 1. Validació estricta d'autorització al servidor
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users au
    WHERE au.user_id = auth.uid()
      AND au.active = true
      AND au.role = 'admin'
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Només un administrador actiu pot eliminar registres complets d''alumnes.'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Bloquejar i verificar que l'alumne existeix
  SELECT family_id INTO v_family_id
  FROM public.pupils
  WHERE id = p_pupil_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'L''alumne especificat no existeix.';
  END IF;

  -- 3. Determinar si la família és compartida amb germans
  IF v_family_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.pupils
      WHERE family_id = v_family_id AND id <> p_pupil_id
    ) INTO v_has_siblings;
  END IF;

  -- 4. Recollir identificadors relacionats
  SELECT COALESCE(array_agg(id), '{}') INTO v_admission_ids
  FROM public.admissions
  WHERE pupil_id = p_pupil_id;

  SELECT COALESCE(array_agg(DISTINCT guardian_id), '{}') INTO v_guardian_ids
  FROM public.pupil_guardians
  WHERE pupil_id = p_pupil_id;

  -- 5. Eliminar entrevistes, anotacions i actuacions
  IF array_length(v_admission_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(array_agg(id), '{}') INTO v_interview_ids
    FROM public.interviews
    WHERE admission_id = ANY(v_admission_ids);

    IF array_length(v_interview_ids, 1) IS NOT NULL THEN
      DELETE FROM public.interview_updates WHERE interview_id = ANY(v_interview_ids);
    END IF;

    DELETE FROM public.interviews WHERE admission_id = ANY(v_admission_ids);
    DELETE FROM public.activities WHERE admission_id = ANY(v_admission_ids);
  END IF;

  -- 6. Recollir comunicacions individuals i rutes de Storage abans d'eliminar-les
  SELECT COALESCE(array_agg(DISTINCT id), '{}') INTO v_comm_ids
  FROM public.communications
  WHERE pupil_id = p_pupil_id
     OR (array_length(v_admission_ids, 1) IS NOT NULL AND admission_id = ANY(v_admission_ids));

  DELETE FROM public.communication_recipients
  WHERE pupil_id = p_pupil_id
     OR (array_length(v_admission_ids, 1) IS NOT NULL AND admission_id = ANY(v_admission_ids));

  IF array_length(v_comm_ids, 1) IS NOT NULL THEN
    SELECT COALESCE(array_agg(storage_path), '{}') INTO v_storage_paths
    FROM public.communication_attachments
    WHERE communication_id = ANY(v_comm_ids)
      AND storage_path IS NOT NULL;

    DELETE FROM public.communication_attachments WHERE communication_id = ANY(v_comm_ids);
    DELETE FROM public.communications WHERE id = ANY(v_comm_ids);
  ELSE
    v_storage_paths := '{}';
  END IF;

  -- 7. Eliminar expedients i vinculacions familiars
  IF array_length(v_admission_ids, 1) IS NOT NULL THEN
    DELETE FROM public.admissions WHERE id = ANY(v_admission_ids);
  END IF;

  DELETE FROM public.pupil_guardians WHERE pupil_id = p_pupil_id;

  -- 8. Eliminar l'alumne
  DELETE FROM public.pupils WHERE id = p_pupil_id;

  -- 9. Eliminar tutors que ja no tinguin cap altre alumne vinculat
  IF array_length(v_guardian_ids, 1) IS NOT NULL THEN
    DELETE FROM public.guardians g
    WHERE g.id = ANY(v_guardian_ids)
      AND NOT EXISTS (
        SELECT 1 FROM public.pupil_guardians pg WHERE pg.guardian_id = g.id
      );
  END IF;

  -- 10. Eliminar la família només si no té altres germans ni tutors compartits
  IF v_family_id IS NOT NULL AND NOT v_has_siblings THEN
    DELETE FROM public.guardians g
    WHERE g.family_id = v_family_id
      AND NOT EXISTS (
        SELECT 1 FROM public.pupil_guardians pg WHERE pg.guardian_id = g.id
      );

    IF NOT EXISTS (SELECT 1 FROM public.guardians WHERE family_id = v_family_id) THEN
      DELETE FROM public.families WHERE id = v_family_id;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'deleted', true,
    'family_preserved', v_has_siblings,
    'storage_paths', to_jsonb(COALESCE(v_storage_paths, '{}'))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_pupil_complete(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_pupil_complete(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. RPC TRANSACCIONAL: public.create_complete_interview(p_payload jsonb)
--    Executable per usuaris actius amb rol 'admin' o 'staff'.
--    Crea alumne + família + tutors + vinculacions + expedient + 1a entrevista
--    en una sola transacció atòmica sense duplicar famílies ni tutors.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_complete_interview(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_authorized boolean;
  v_pupil_mode text := COALESCE(p_payload->>'pupil_mode', 'new');
  v_pupil_id uuid;
  v_family_id uuid;
  v_family_name text;
  v_admission_id uuid;
  v_interview_id uuid;
  v_score integer;
  v_guardian jsonb;
  v_guardian_id uuid;
  v_primary_guardian_id uuid;
  v_existing_primary_id uuid;
  v_source_channels text[];
BEGIN
  -- 1. Validació d'usuari actiu autoritzat (admin o staff)
  SELECT EXISTS (
    SELECT 1
    FROM public.app_users au
    WHERE au.user_id = auth.uid()
      AND au.active = true
      AND au.role IN ('admin', 'staff')
  ) INTO v_is_authorized;

  IF NOT v_is_authorized THEN
    RAISE EXCEPTION 'Usuari no autoritzat per crear expedients o entrevistes.'
      USING ERRCODE = '42501';
  END IF;

  -- 2. Validació de puntuació (0..100 o NULL)
  IF (p_payload->'admission'->>'score') IS NOT NULL AND (p_payload->'admission'->>'score') <> '' THEN
    v_score := (p_payload->'admission'->>'score')::integer;
    IF v_score < 0 OR v_score > 100 THEN
      RAISE EXCEPTION 'La puntuació ha de ser un nombre enter entre 0 i 100.';
    END IF;
  ELSE
    v_score := NULL;
  END IF;

  -- 3. Resoldre o crear la família (mai duplicar si ja existeix vinculació)
  IF NULLIF(p_payload->>'family_id', '') IS NOT NULL THEN
    v_family_id := (p_payload->>'family_id')::uuid;
  END IF;

  IF v_pupil_mode = 'existing' THEN
    v_pupil_id := (p_payload->>'existing_pupil_id')::uuid;
    IF v_pupil_id IS NULL THEN
      RAISE EXCEPTION 'Cal especificar un alumne existent.';
    END IF;

    IF v_family_id IS NULL THEN
      SELECT family_id INTO v_family_id FROM public.pupils WHERE id = v_pupil_id;
    END IF;

    IF v_family_id IS NULL THEN
      SELECT g.family_id INTO v_family_id
      FROM public.pupil_guardians pg
      JOIN public.guardians g ON g.id = pg.guardian_id
      WHERE pg.pupil_id = v_pupil_id AND g.family_id IS NOT NULL
      LIMIT 1;
    END IF;
  END IF;

  IF v_family_id IS NULL AND (
    jsonb_array_length(COALESCE(p_payload->'guardians', '[]'::jsonb)) > 0
    OR NULLIF(trim(COALESCE(p_payload->>'family_name', '')), '') IS NOT NULL
  ) THEN
    v_family_name := COALESCE(
      NULLIF(trim(COALESCE(p_payload->>'family_name', '')), ''),
      'Família ' || COALESCE(NULLIF(trim(COALESCE(p_payload->'pupil'->>'last_name', '')), ''), 'Nova')
    );
    INSERT INTO public.families (family_name)
    VALUES (v_family_name)
    RETURNING id INTO v_family_id;
  END IF;

  -- 4. Crear alumne nou o sincronitzar family_id de l'existent
  IF v_pupil_mode = 'new' THEN
    IF NULLIF(trim(COALESCE(p_payload->'pupil'->>'first_name', '')), '') IS NULL
       OR NULLIF(trim(COALESCE(p_payload->'pupil'->>'last_name', '')), '') IS NULL THEN
      RAISE EXCEPTION 'El nom i els cognoms de l''alumne són obligatoris.';
    END IF;

    INSERT INTO public.pupils (
      first_name, last_name, birth_date, current_school,
      address, postal_code, city, notes, family_id
    )
    VALUES (
      trim(p_payload->'pupil'->>'first_name'),
      trim(p_payload->'pupil'->>'last_name'),
      NULLIF(p_payload->'pupil'->>'birth_date', '')::date,
      NULLIF(trim(COALESCE(p_payload->'pupil'->>'current_school', '')), ''),
      NULLIF(trim(COALESCE(p_payload->'pupil'->>'address', '')), ''),
      NULLIF(trim(COALESCE(p_payload->'pupil'->>'postal_code', '')), ''),
      NULLIF(trim(COALESCE(p_payload->'pupil'->>'city', '')), ''),
      NULLIF(trim(COALESCE(p_payload->'pupil'->>'notes', '')), ''),
      v_family_id
    )
    RETURNING id INTO v_pupil_id;

    -- Si s'ha vinculat a una família existent, heretar els seus tutors existents
    IF NULLIF(p_payload->>'family_id', '') IS NOT NULL AND v_family_id IS NOT NULL THEN
      SELECT pg.guardian_id INTO v_existing_primary_id
      FROM public.pupil_guardians pg
      JOIN public.pupils sib ON sib.id = pg.pupil_id
      WHERE sib.family_id = v_family_id AND sib.id <> v_pupil_id AND pg.is_primary = true
      LIMIT 1;

      INSERT INTO public.pupil_guardians (pupil_id, guardian_id, is_primary)
      SELECT v_pupil_id, g.id, COALESCE(g.id = v_existing_primary_id, false)
      FROM public.guardians g
      WHERE g.family_id = v_family_id
        AND NOT EXISTS (
          SELECT 1 FROM public.pupil_guardians pg
          WHERE pg.pupil_id = v_pupil_id AND pg.guardian_id = g.id
        );
    END IF;
  ELSE
    IF v_family_id IS NOT NULL THEN
      UPDATE public.pupils
      SET family_id = v_family_id
      WHERE id = v_pupil_id AND family_id IS NULL;
    END IF;
  END IF;

  -- 5. Crear o reutilitzar tutors nous sense duplicats dins la família
  IF v_family_id IS NOT NULL AND jsonb_typeof(p_payload->'guardians') = 'array' THEN
    FOR v_guardian IN SELECT * FROM jsonb_array_elements(p_payload->'guardians') LOOP
      IF NULLIF(trim(COALESCE(v_guardian->>'first_name', '')), '') IS NULL THEN
        CONTINUE;
      END IF;

      v_guardian_id := NULL;

      SELECT g.id INTO v_guardian_id
      FROM public.guardians g
      WHERE g.family_id = v_family_id
        AND (
          (NULLIF(lower(trim(COALESCE(v_guardian->>'email', ''))), '') IS NOT NULL
            AND lower(trim(COALESCE(g.email, ''))) = lower(trim(v_guardian->>'email')))
          OR (
            lower(trim(g.first_name)) = lower(trim(v_guardian->>'first_name'))
            AND lower(trim(COALESCE(g.last_name, ''))) = lower(trim(COALESCE(v_guardian->>'last_name', '')))
            AND COALESCE(g.relationship, '') = COALESCE(v_guardian->>'relationship', '')
          )
        )
      LIMIT 1;

      IF v_guardian_id IS NULL THEN
        INSERT INTO public.guardians (family_id, first_name, last_name, relationship, phone, email)
        VALUES (
          v_family_id,
          trim(v_guardian->>'first_name'),
          NULLIF(trim(COALESCE(v_guardian->>'last_name', '')), ''),
          COALESCE(NULLIF(trim(COALESCE(v_guardian->>'relationship', '')), ''), 'Tutor/a legal'),
          NULLIF(trim(COALESCE(v_guardian->>'phone', '')), ''),
          NULLIF(trim(COALESCE(v_guardian->>'email', '')), '')
        )
        RETURNING id INTO v_guardian_id;
      END IF;

      IF COALESCE((v_guardian->>'is_primary')::boolean, false) THEN
        v_primary_guardian_id := v_guardian_id;
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM public.pupil_guardians pg
        WHERE pg.pupil_id = v_pupil_id AND pg.guardian_id = v_guardian_id
      ) THEN
        INSERT INTO public.pupil_guardians (pupil_id, guardian_id, is_primary)
        VALUES (v_pupil_id, v_guardian_id, false);
      END IF;
    END LOOP;

    IF v_primary_guardian_id IS NOT NULL THEN
      UPDATE public.pupil_guardians SET is_primary = false WHERE pupil_id = v_pupil_id;
      UPDATE public.pupil_guardians SET is_primary = true
      WHERE pupil_id = v_pupil_id AND guardian_id = v_primary_guardian_id;
    END IF;
  END IF;

  -- 6. Crear l'expedient d'admissió
  SELECT COALESCE(array_agg(elem), '{}')
  INTO v_source_channels
  FROM jsonb_array_elements_text(COALESCE(p_payload->'admission'->'source_channels', '[]'::jsonb)) AS elem;

  INSERT INTO public.admissions (
    pupil_id,
    academic_year_id,
    course_offering_id,
    status,
    place_type,
    first_contact_date,
    pre_registration_code,
    pre_registration_date,
    enrollment_date,
    first_choice,
    second_choice,
    score,
    source_channels,
    source_other
  )
  VALUES (
    v_pupil_id,
    (p_payload->'admission'->>'academic_year_id')::uuid,
    (p_payload->'admission'->>'course_offering_id')::uuid,
    COALESCE(NULLIF(trim(COALESCE(p_payload->'admission'->>'status', '')), ''), 'Nou contacte'),
    COALESCE(NULLIF(trim(COALESCE(p_payload->'admission'->>'place_type', '')), ''), 'ORDINARIA'),
    NULLIF(p_payload->'admission'->>'first_contact_date', '')::date,
    NULLIF(trim(COALESCE(p_payload->'admission'->>'pre_registration_code', '')), ''),
    NULLIF(p_payload->'admission'->>'pre_registration_date', '')::date,
    NULLIF(p_payload->'admission'->>'enrollment_date', '')::date,
    NULLIF(trim(COALESCE(p_payload->'admission'->>'first_choice', '')), ''),
    NULLIF(trim(COALESCE(p_payload->'admission'->>'second_choice', '')), ''),
    v_score,
    v_source_channels,
    NULLIF(trim(COALESCE(p_payload->'admission'->>'source_other', '')), '')
  )
  RETURNING id INTO v_admission_id;

  -- 7. Crear la primera entrevista vinculada a l'expedient
  INSERT INTO public.interviews (
    admission_id,
    interview_date,
    is_primary,
    interviewer,
    interview_status,
    observations
  )
  VALUES (
    v_admission_id,
    NULLIF(p_payload->'interview'->>'interview_date', '')::timestamptz,
    true,
    NULLIF(trim(COALESCE(p_payload->'interview'->>'interviewer', '')), ''),
    COALESCE(NULLIF(trim(COALESCE(p_payload->'interview'->>'interview_status', '')), ''), 'No fet'),
    NULLIF(trim(COALESCE(p_payload->'interview'->>'observations', '')), '')
  )
  RETURNING id INTO v_interview_id;

  RETURN jsonb_build_object(
    'pupil_id', v_pupil_id,
    'family_id', v_family_id,
    'admission_id', v_admission_id,
    'interview_id', v_interview_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_complete_interview(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_complete_interview(jsonb) TO authenticated;

COMMIT;

-- 6. Recarregar el caché d'esquema de PostgREST perquè les RPCs estiguin disponibles a l'instant
NOTIFY pgrst, 'reload schema';
