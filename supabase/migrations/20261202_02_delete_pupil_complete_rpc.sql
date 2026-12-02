-- ============================================================================
-- MIGRACIÓ 02 — FUNCIÓ RPC TRANSACCIONAL PER A L'ELIMINACIÓ D'ALUMNES
-- Projecte: VCS Admissions (Supabase: xwpvxnhrhmctpiromhum)
-- IMPORTANT: Revisar abans d'executar al SQL Editor de Supabase Dashboard.
-- Substitueix els >15 DELETE seqüencials des del navegador per una única
-- transacció atòmica amb validació estricta de rol 'admin' al servidor.
-- ============================================================================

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
