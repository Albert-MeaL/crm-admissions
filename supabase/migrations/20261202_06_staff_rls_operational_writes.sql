-- ============================================================================
-- MIGRACIÓ 06 — PERMISOS RLS D'ESCRIPTURA OPERATIVA PER AL ROL 'staff'
-- Projecte: VCS Admissions (Supabase: xwpvxnhrhmctpiromhum)
-- Data: 02/12/2026
--
-- OBJECTIU:
--   Dotar el rol 'staff' (actiu a public.app_users) dels permisos mínims
--   necessaris per treballar amb normalitat al CRM sense falsos guardats:
--
--   Bloc A — Taules principals de seguiment d'admissions:
--     1. public.admissions        (UPDATE)
--     2. public.interviews        (UPDATE)
--     3. public.interview_updates (INSERT — historial append-only)
--     4. public.activities        (INSERT, UPDATE)
--
--   Bloc B — Dades de fitxa d'alumne i contactes familiars (detectades a l'auditoria):
--     5. public.pupils            (UPDATE — residència i vinculació familiar)
--     6. public.guardians         (UPDATE — edició de telèfon, correu i dades de contacte)
--     7. public.pupil_guardians   (UPDATE — canvi de contacte principal)
--
-- GARANTIES DE SEGURETAT (PRINCIPI DE MÍNIM PRIVILEGI):
--   - NO modifica ni elimina cap política existent d'admin ni d'altres taules.
--   - NO afegeix cap permís DELETE per a 'staff' en cap taula.
--   - NO concedeix cap permís a 'anon' (només TO authenticated + comprovació app_users).
--   - NO toca app_users, academic_years, course_offerings, course_place_offers,
--     communications, communication_recipients, communication_attachments,
--     gmail_oauth_tokens ni storage.objects.
--   - NO utilitza mai USING (true) ni WITH CHECK (true).
--   - NO modifica dades existents ni afecta les RPCs transaccionals.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- BLOC A1: public.admissions — UPDATE per a staff actiu
-- Permet actualitzar estat del procés, puntuació (subjecta al CHECK 0..100),
-- codi/dates de preinscripció i matrícula, opcions, tipus de plaça i canals.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "admissions_staff_update" ON public.admissions;

CREATE POLICY "admissions_staff_update"
  ON public.admissions
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.pupils p WHERE p.id = admissions.pupil_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.pupils p WHERE p.id = admissions.pupil_id
    )
    AND EXISTS (
      SELECT 1 FROM public.academic_years ay WHERE ay.id = admissions.academic_year_id
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC A2: public.interviews — UPDATE per a staff actiu
-- Permet actualitzar l'estat de l'entrevista ('No fet' / 'Fet'), data,
-- entrevistador/a i observacions d'entrevistes vinculades a un expedient vàlid.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "interviews_staff_update" ON public.interviews;

CREATE POLICY "interviews_staff_update"
  ON public.interviews
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.admissions a WHERE a.id = interviews.admission_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.admissions a WHERE a.id = interviews.admission_id
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC A3: public.interview_updates — INSERT per a staff actiu (append-only)
-- Permet afegir anotacions cronològiques a una entrevista existent, impedint
-- suplantar un altre usuari a created_by i sense permisos UPDATE ni DELETE.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "interview_updates_staff_insert" ON public.interview_updates;

CREATE POLICY "interview_updates_staff_insert"
  ON public.interview_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.interviews i WHERE i.id = interview_updates.interview_id
    )
    AND (
      interview_updates.created_by IS NULL
      OR interview_updates.created_by = auth.uid()
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC A4: public.activities — INSERT i UPDATE per a staff actiu
-- Permet crear actuacions/seguiments, editar-los i marcar-los completats/pendents
-- sempre vinculats a un expedient existent (sense permís DELETE).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "activities_staff_insert" ON public.activities;

CREATE POLICY "activities_staff_insert"
  ON public.activities
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.admissions a WHERE a.id = activities.admission_id
    )
  );

DROP POLICY IF EXISTS "activities_staff_update" ON public.activities;

CREATE POLICY "activities_staff_update"
  ON public.activities
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.admissions a WHERE a.id = activities.admission_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.admissions a WHERE a.id = activities.admission_id
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC B1: public.pupils — UPDATE per a staff actiu
-- Permet desar dades de residència (adreça, codi postal, població) i vincular
-- germans/família a la fitxa d'alumne (sense permís DELETE).
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "pupils_staff_update" ON public.pupils;

CREATE POLICY "pupils_staff_update"
  ON public.pupils
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND (
      pupils.family_id IS NULL
      OR EXISTS (SELECT 1 FROM public.families f WHERE f.id = pupils.family_id)
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC B2: public.guardians — UPDATE per a staff actiu
-- Permet editar telèfon, correu, relació i nom dels tutors d'una família vàlida.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "guardians_staff_update" ON public.guardians;

CREATE POLICY "guardians_staff_update"
  ON public.guardians
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.families f WHERE f.id = guardians.family_id
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (
      SELECT 1 FROM public.families f WHERE f.id = guardians.family_id
    )
  );

-- ----------------------------------------------------------------------------
-- BLOC B3: public.pupil_guardians — UPDATE per a staff actiu
-- Permet actualitzar el flag is_primary (contacte principal) d'una vinculació existent.
-- ----------------------------------------------------------------------------
DROP POLICY IF EXISTS "pupil_guardians_staff_update" ON public.pupil_guardians;

CREATE POLICY "pupil_guardians_staff_update"
  ON public.pupil_guardians
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (SELECT 1 FROM public.pupils p WHERE p.id = pupil_guardians.pupil_id)
    AND EXISTS (SELECT 1 FROM public.guardians g WHERE g.id = pupil_guardians.guardian_id)
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.app_users au
      WHERE au.user_id = auth.uid()
        AND au.active = true
        AND au.role = 'staff'
    )
    AND EXISTS (SELECT 1 FROM public.pupils p WHERE p.id = pupil_guardians.pupil_id)
    AND EXISTS (SELECT 1 FROM public.guardians g WHERE g.id = pupil_guardians.guardian_id)
  );

COMMIT;

-- ============================================================================
-- VERIFICACIÓ POST-MIGRACIÓ (NOMÉS LECTURA)
-- Confirma que les noves polítiques estan actives i que cap política de 'staff'
-- concedeix DELETE ni permisos sobre taules administratives.
-- ============================================================================
SELECT
  tablename,
  policyname,
  cmd,
  roles
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'admissions',
    'interviews',
    'interview_updates',
    'activities',
    'pupils',
    'guardians',
    'pupil_guardians'
  )
ORDER BY tablename, cmd, policyname;
