-- ============================================================================
-- MIGRACIÓ 01 — SEGURETAT DE STORAGE I VALIDACIÓ DE PUNTUACIÓ (score 0..100)
-- Projecte: VCS Admissions (Supabase: xwpvxnhrhmctpiromhum)
-- IMPORTANT: Revisar abans d'executar al SQL Editor de Supabase Dashboard.
-- NO modifica ni elimina dades reals existents.
-- ============================================================================

-- 1. Restricció CHECK a public.admissions.score (0..100 o NULL)
-- Verificat prèviament: 0 registres actuals fora de rang.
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

-- 2. Endurir les polítiques de storage.objects per al bucket privat
--    'communication-attachments' perquè NOMÉS els administradors actius
--    puguin llistar, descarregar (signedUrl), pujar o eliminar adjunts.
--    Primer comprovem i eliminem polítiques permissives prèvies del bucket.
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
