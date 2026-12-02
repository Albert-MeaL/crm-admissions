import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  LayoutDashboard, Users, CalendarDays, GraduationCap, ClipboardList,
  Settings, Search, Plus, AlertCircle, Menu, X, LogOut, Mail
} from 'lucide-react';
import { supabase, supabaseConfigured } from './lib';
import type { Session } from '@supabase/supabase-js';
import {
  formatPlaceType,
  getUserInitials,
  isEnrolled,
  isPreRegistered,
  parseAdmissionScore,
  pluralize,
  toDateTimeLocalValue,
} from './utils/admissions';
import { CompleteInterviewForm } from './components/CompleteInterviewForm';

const items = [
  ['Tauler', LayoutDashboard],
  ['Entrevistes', CalendarDays],
  ['Comunicacions', Mail],
  ['Oferta de places', GraduationCap],
  ['Preinscripció', ClipboardList],
] as const;

type AccessState = 'checking' | 'signed-out' | 'authorized' | 'denied' | 'unconfigured';

function LoginScreen({ onSignedIn, onBeforeSignIn }: { onSignedIn: (session: Session) => void; onBeforeSignIn?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resetMode, setResetMode] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    onBeforeSignIn?.();
    try {
      if (resetMode) {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (resetError) throw resetError;
        setMessage('Si el compte existeix, rebràs un correu per restablir la contrasenya.');
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        if (data.session) onSignedIn(data.session);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No s’ha pogut completar l’operació.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <img className="auth-logo" src="/logo-escola.png" alt="Vedruna Carme Sabadell" />
        <div className="auth-kicker">GESTIÓ D’ADMISSIONS</div>
        <h1>VCS Admissions</h1>
        <p className="auth-intro">{resetMode ? 'Et farem arribar un enllaç per restablir la contrasenya.' : 'Inicia sessió amb el compte que t’ha autoritzat el centre.'}</p>
        <label htmlFor="email">Correu electrònic</label>
        <input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} />
        {!resetMode && <>
          <label htmlFor="password">Contrasenya</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} />
        </>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {message && <div className="auth-message" role="status">{message}</div>}
        <button className="primary auth-submit" type="submit" disabled={busy}>
          {busy ? 'Un moment…' : resetMode ? 'Enviar enllaç' : 'Iniciar sessió'}
        </button>
        <button className="auth-link" type="button" onClick={() => { setResetMode(!resetMode); setError(''); setMessage(''); }}>
          {resetMode ? 'Tornar a l’inici de sessió' : 'He oblidat la contrasenya'}
        </button>
      </form>
    </div>
  );
}

function PasswordRecoveryScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError('');
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No s’ha pogut actualitzar la contrasenya.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={handleSubmit}>
        <div className="auth-mark">✦</div>
        <div className="auth-kicker">CRM ADMISSIONS</div>
        <h1>Nova contrasenya</h1>
        <p className="auth-intro">Tria una contrasenya nova per al teu compte.</p>
        <label htmlFor="new-password">Contrasenya nova</label>
        <input id="new-password" type="password" minLength={8} autoComplete="new-password" required value={password} onChange={e => setPassword(e.target.value)} />
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="primary auth-submit" type="submit" disabled={busy}>{busy ? 'Desant…' : 'Desar contrasenya'}</button>
      </form>
    </div>
  );
}


type Pupil = {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  current_school: string | null;
  notes: string | null;
  family_id: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
};

type AdmissionDetail = {
  id: string;
  academic_year_id: string;
  course_offering_id: string | null;
  status: string;
  first_choice: string | null;
  second_choice: string | null;
  place_type: string | null;
  score: number | null;
  pre_registration_code: string | null;
  pre_registration_date: string | null;
  enrollment_date: string | null;
  source_channels: string[];
  source_other: string | null;
  academic_year_name: string;
  course_name: string;
  stage: string;
};

type InterviewRecord = { id: string; admission_id: string; interview_date: string | null; is_primary: boolean; interviewer: string | null; observations: string | null; interview_status: 'No fet' | 'Fet' };
type InterviewUpdate = { id: string; interview_id: string; note: string; created_at: string; created_by: string | null };
type ActivityRecord = { id: string; admission_id: string; activity_type: string; description: string | null; activity_date: string | null; completed: boolean };

type AcademicYearOption = { id: string; name: string; is_active: boolean };
type CourseOfferingOption = { id: string; academic_year_id: string; course_name: string; stage: string };

type FamilyRecord = { id: string; family_name: string };
type GuardianRecord = {
  id: string;
  first_name: string;
  last_name: string | null;
  relationship: string | null;
  phone: string | null;
  email: string | null;
  is_primary: boolean;
};
type AdmissionGuardianDraft = { id: string | null; first_name: string; last_name: string; relationship: string; phone: string; email: string; is_primary: boolean };

const admissionStatuses = [
  'Nou contacte',
  'Primer contacte',
  'Informació enviada',
  'Visita pendent',
  'Visita realitzada',
  'Seguiment',
  'Preinscripció',
  'Matrícula formalitzada',
  'No interessat',
  'Procés aturat',
  'Sense resposta',
];

function PupilsSection({ openPupilId, onOpenPupilHandled, onExit, initialNotice, onClearInitialNotice }: { openPupilId: string | null; onOpenPupilHandled: () => void; onExit?: () => void; initialNotice?: string; onClearInitialNotice?: () => void }) {
  const [pupils, setPupils] = useState<Pupil[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [currentSchool, setCurrentSchool] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedPupil, setSelectedPupil] = useState<Pupil | null>(null);
  const [familyRecord, setFamilyRecord] = useState<FamilyRecord | null>(null);
  const [guardians, setGuardians] = useState<GuardianRecord[]>([]);
  const [familyLoading, setFamilyLoading] = useState(false);
  const [familyError, setFamilyError] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [savingResidence, setSavingResidence] = useState(false);
  const [residenceMessage, setResidenceMessage] = useState('');
  const [showGuardianForm, setShowGuardianForm] = useState(false);
  const [guardianFirstName, setGuardianFirstName] = useState('');
  const [guardianLastName, setGuardianLastName] = useState('');
  const [guardianRelationship, setGuardianRelationship] = useState('Mare');
  const [guardianPhone, setGuardianPhone] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [guardianPrimary, setGuardianPrimary] = useState(false);
  const [savingGuardian, setSavingGuardian] = useState(false);
  const [guardianFormError, setGuardianFormError] = useState('');
  const [editingGuardianId, setEditingGuardianId] = useState<string | null>(null);
  const [siblingSearch, setSiblingSearch] = useState('');
  const [linkingSiblingId, setLinkingSiblingId] = useState<string | null>(null);
  const [siblingMessage, setSiblingMessage] = useState('');
  const [siblingError, setSiblingError] = useState('');

  const [admissions, setAdmissions] = useState<AdmissionDetail[]>([]);
  const [interviews, setInterviews] = useState<InterviewRecord[]>([]);
  const [interviewUpdates, setInterviewUpdates] = useState<InterviewUpdate[]>([]);
  const [showUpdateFormFor, setShowUpdateFormFor] = useState<string | null>(null);
  const [newInterviewNote, setNewInterviewNote] = useState('');
  const [savingInterviewUpdate, setSavingInterviewUpdate] = useState(false);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState('');
  const [showActivityFormFor, setShowActivityFormFor] = useState<string | null>(null);
  const [savingActivity, setSavingActivity] = useState(false);
  const [activityFormError, setActivityFormError] = useState('');
  const [activityType, setActivityType] = useState('Trucada');
  const [activityDescription, setActivityDescription] = useState('');
  const [activityDate, setActivityDate] = useState(() => toDateTimeLocalValue());
  const [activityPending, setActivityPending] = useState(true);
  const [editingActivityId, setEditingActivityId] = useState<string | null>(null);
  const [editActivityType, setEditActivityType] = useState('Trucada');
  const [editActivityDescription, setEditActivityDescription] = useState('');
  const [editActivityDate, setEditActivityDate] = useState('');
  const [editActivityCompleted, setEditActivityCompleted] = useState(false);
  const [savingActivityEdit, setSavingActivityEdit] = useState(false);
  const [admissionFeedback, setAdmissionFeedback] = useState<Record<string, { type: 'ok' | 'error'; text: string }>>({});
  const [newPreRegistrationDate, setNewPreRegistrationDate] = useState('');
  const [newEnrollmentDate, setNewEnrollmentDate] = useState('');
  const [interviewsLoading, setInterviewsLoading] = useState(false);
  const [interviewsError, setInterviewsError] = useState('');
  const [showInterviewFormFor, setShowInterviewFormFor] = useState<string | null>(null);
  const [savingInterview, setSavingInterview] = useState(false);
  const [interviewFormError, setInterviewFormError] = useState('');
  const [interviewDate, setInterviewDate] = useState(() => { const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); return now.toISOString().slice(0, 16); });
  const [interviewer, setInterviewer] = useState('');
  const [interviewObservations, setInterviewObservations] = useState('');
  const [interviewPrimary, setInterviewPrimary] = useState(false);
  const [admissionsLoading, setAdmissionsLoading] = useState(false);
  const [admissionsError, setAdmissionsError] = useState('');
  const [showAdmissionForm, setShowAdmissionForm] = useState(false);
  const [savingAdmission, setSavingAdmission] = useState(false);
  const [admissionFormError, setAdmissionFormError] = useState('');
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [courseOfferings, setCourseOfferings] = useState<CourseOfferingOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState('');
  const [selectedCourseOfferingId, setSelectedCourseOfferingId] = useState('');
  const [newAdmissionStatus, setNewAdmissionStatus] = useState('Nou contacte');
  const [newAdmissionPlaceType, setNewAdmissionPlaceType] = useState('ORDINARIA');
  const [newPreRegistrationCode, setNewPreRegistrationCode] = useState('');
  const [newFirstChoice, setNewFirstChoice] = useState('');
  const [newSecondChoice, setNewSecondChoice] = useState('');
  const [newAdmissionScore, setNewAdmissionScore] = useState('');
  const [newSourceChannels, setNewSourceChannels] = useState<string[]>([]);
  const [newSourceOther, setNewSourceOther] = useState('');
  const emptyAdmissionGuardian = (): AdmissionGuardianDraft => ({ id: null, first_name: '', last_name: '', relationship: 'Mare', phone: '', email: '', is_primary: false });
  const [admissionGuardian1, setAdmissionGuardian1] = useState<AdmissionGuardianDraft>(emptyAdmissionGuardian);
  const [admissionGuardian2, setAdmissionGuardian2] = useState<AdmissionGuardianDraft>({ ...emptyAdmissionGuardian(), relationship: 'Pare' });
  const [newInterviewDate, setNewInterviewDate] = useState(() => { const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); return now.toISOString().slice(0, 16); });
  const [newInterviewer, setNewInterviewer] = useState('');
  const [newInterviewObservations, setNewInterviewObservations] = useState('');
  const [firstContactDate, setFirstContactDate] = useState(() => {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
  });

  async function loadAdmissionCatalog() {
    if (!supabase) return;
    setCatalogLoading(true);
    setCatalogError('');
    const { data: yearRows, error: yearError } = await supabase
      .from('academic_years')
      .select('id, name, is_active')
      .order('start_date', { ascending: false });

    if (yearError) {
      setCatalogError('No s’han pogut carregar els cursos acadèmics: ' + yearError.message);
      setCatalogLoading(false);
      return;
    }

    const yearOptions = (yearRows ?? []) as AcademicYearOption[];
    setAcademicYears(yearOptions);
    if (yearOptions.length === 0) {
      setCourseOfferings([]);
      setCatalogError('No hi ha cap curs acadèmic actiu. Activa un curs acadèmic a Supabase abans de crear expedients.');
      setCatalogLoading(false);
      return;
    }

    const yearIds = yearOptions.map(year => year.id);
    const { data: offeringRows, error: offeringError } = await supabase
      .from('course_offerings')
      .select('id, academic_year_id, course_name, stage')
      .in('academic_year_id', yearIds)
      .order('course_name', { ascending: true });

    if (offeringError) {
      setCatalogError('No s’han pogut carregar els cursos sol·licitables: ' + offeringError.message);
      setCatalogLoading(false);
      return;
    }

    const offeringOptions = (offeringRows ?? []) as CourseOfferingOption[];
    setCourseOfferings(offeringOptions);
    setSelectedAcademicYearId(current => current && yearIds.includes(current) ? current : yearOptions[0].id);
    setSelectedCourseOfferingId('');
    setCatalogLoading(false);
  }

  async function loadFamilyData(pupil: Pupil) {
    if (!supabase) return;
    setFamilyLoading(true);
    setFamilyError('');
    setResidenceMessage('');
    setAddress(pupil.address || '');
    setPostalCode(pupil.postal_code || '');
    setCity(pupil.city || '');
    setFamilyRecord(null);
    setGuardians([]);
    setFamilyName(`Família ${pupil.last_name}`.trim());

    // Consultar sempre pupil_guardians per pupil_id (encara que pupil.family_id sigui null)
    const { data: links, error: linksError } = await supabase
      .from('pupil_guardians')
      .select('guardian_id, is_primary')
      .eq('pupil_id', pupil.id);
    if (linksError) {
      setFamilyError('No s’han pogut consultar els tutors: ' + linksError.message);
      setFamilyLoading(false);
      return;
    }

    const linkRows = (links ?? []) as Array<{ guardian_id: string; is_primary: boolean }>;
    let inferredFamilyId: string | null = pupil.family_id || null;

    if (linkRows.length) {
      const guardianIds = linkRows.map(link => link.guardian_id);
      const { data: guardianRows, error: guardianQueryError } = await supabase
        .from('guardians')
        .select('id, family_id, first_name, last_name, relationship, phone, email')
        .in('id', guardianIds);
      if (guardianQueryError) {
        setFamilyError('No s’han pogut consultar les dades dels tutors: ' + guardianQueryError.message);
        setFamilyLoading(false);
        return;
      }
      const guardianMap = new Map((guardianRows ?? []).map((guardian: any) => [guardian.id, guardian]));
      const loadedGuardians = linkRows.map(link => {
        const guardian = guardianMap.get(link.guardian_id) as any;
        if (!inferredFamilyId && guardian?.family_id) inferredFamilyId = String(guardian.family_id);
        return guardian ? ({
          id: guardian.id,
          first_name: guardian.first_name,
          last_name: guardian.last_name,
          relationship: guardian.relationship,
          phone: guardian.phone,
          email: guardian.email,
          is_primary: link.is_primary,
        } as GuardianRecord) : null;
      }).filter((guardian): guardian is GuardianRecord => guardian !== null);
      setGuardians(loadedGuardians);
    }

    if (inferredFamilyId) {
      const { data: family, error: familyQueryError } = await supabase
        .from('families')
        .select('id, family_name')
        .eq('id', inferredFamilyId)
        .maybeSingle();
      if (familyQueryError) {
        setFamilyError('No s’han pogut consultar les dades de la família: ' + familyQueryError.message);
        setFamilyLoading(false);
        return;
      }
      if (family) {
        const familyData = family as FamilyRecord;
        setFamilyRecord(familyData);
        setFamilyName(familyData.family_name);
      }
    }
    setFamilyLoading(false);
  }

  /**
   * Resol o crea la família d'un alumne consultant sempre l'estat real de Supabase
   * abans d'inserir, evitant famílies duplicades i sincronitzant selectedPupil i pupils.
   */
  async function resolveOrCreateFamilyForPupil(
    pupil: Pupil,
    preferredFamilyName: string
  ): Promise<{ family: FamilyRecord; updatedPupil: Pupil } | { error: string }> {
    if (!supabase) return { error: 'No hi ha connexió configurada amb Supabase.' };

    // 1. Comprovar l'estat real del pupil a BD (per evitar estats React antics)
    const { data: freshPupil, error: freshPupilError } = await supabase
      .from('pupils')
      .select('id, family_id')
      .eq('id', pupil.id)
      .maybeSingle();
    if (freshPupilError) {
      return { error: 'No s’ha pogut comprovar la família actual de l’alumne: ' + freshPupilError.message };
    }

    let existingFamilyId: string | null = freshPupil?.family_id || pupil.family_id || familyRecord?.id || null;

    // 2. Si encara és null, comprovar si algun tutor ja vinculat pertany a una família
    if (!existingFamilyId) {
      const { data: existingLinks, error: linksError } = await supabase
        .from('pupil_guardians')
        .select('guardian_id')
        .eq('pupil_id', pupil.id);
      if (linksError) {
        return { error: 'No s’han pogut comprovar els contactes existents: ' + linksError.message };
      }
      const gIds = (existingLinks ?? []).map((l: any) => l.guardian_id).filter(Boolean);
      if (gIds.length) {
        const { data: gRows } = await supabase
          .from('guardians')
          .select('family_id')
          .in('id', gIds)
          .not('family_id', 'is', null)
          .limit(1);
        if (gRows?.[0]?.family_id) {
          existingFamilyId = String(gRows[0].family_id);
        }
      }
    }

    let activeFamily: FamilyRecord | null = null;
    if (existingFamilyId) {
      const { data: famRow, error: famErr } = await supabase
        .from('families')
        .select('id, family_name')
        .eq('id', existingFamilyId)
        .maybeSingle();
      if (famErr) {
        return { error: 'No s’ha pogut recuperar la família existent: ' + famErr.message };
      }
      if (famRow) activeFamily = famRow as FamilyRecord;
    }

    // 3. Només crear família nova si no existeix cap relació vàlida a BD
    if (!activeFamily) {
      const cleanName = preferredFamilyName.trim() || `Família ${pupil.last_name}`.trim();
      const { data: createdFamily, error: familyInsertError } = await supabase
        .from('families')
        .insert({ family_name: cleanName })
        .select('id, family_name')
        .single();
      if (familyInsertError || !createdFamily) {
        return { error: 'No s’ha pogut crear la família: ' + (familyInsertError?.message || 'Error desconegut') };
      }
      activeFamily = createdFamily as FamilyRecord;
    }

    // 4. Sincronitzar pupils.family_id si encara no apunta a activeFamily.id
    if (freshPupil?.family_id !== activeFamily.id) {
      const { data: updatedPupilRows, error: pupilFamilyError } = await supabase
        .from('pupils')
        .update({ family_id: activeFamily.id })
        .eq('id', pupil.id)
        .select('id');
      if (pupilFamilyError || !updatedPupilRows?.length) {
        return { error: 'La família existeix, però no s’ha pogut vincular a l’alumne: ' + (pupilFamilyError?.message || 'no tens permisos d’escriptura o el registre no s’ha modificat.') };
      }
    }

    const updatedPupil: Pupil = { ...pupil, family_id: activeFamily.id };
    setSelectedPupil(current => (current && current.id === updatedPupil.id ? updatedPupil : current));
    setPupils(current => current.map(item => (item.id === updatedPupil.id ? updatedPupil : item)));
    setFamilyRecord(activeFamily);
    setFamilyName(activeFamily.family_name);
    return { family: activeFamily, updatedPupil };
  }

  async function handleLinkSibling(sibling: Pupil) {
    if (!supabase || !selectedPupil || !familyRecord) {
      setSiblingError('Primer cal tenir una família creada i vinculada a aquest alumne.');
      return;
    }
    if (sibling.id === selectedPupil.id) return;
    if (sibling.family_id && sibling.family_id !== familyRecord.id) {
      setSiblingError('Aquest alumne ja està vinculat a una altra família. Cal revisar-ho abans de canviar la vinculació.');
      return;
    }

    setLinkingSiblingId(sibling.id);
    setSiblingError('');
    setSiblingMessage('');

    if (!sibling.family_id) {
      const { data: linkedSiblingRows, error: familyLinkError } = await supabase
        .from('pupils')
        .update({ family_id: familyRecord.id })
        .eq('id', sibling.id)
        .is('family_id', null)
        .select('id');
      if (familyLinkError || !linkedSiblingRows?.length) {
        setSiblingError('No s’ha pogut vincular el germà o germana a la família: ' + (familyLinkError?.message || 'no tens permisos o el registre ja tenia una família assignada.'));
        setLinkingSiblingId(null);
        return;
      }
    }

    const { data: existingLinks, error: existingLinksError } = await supabase
      .from('pupil_guardians')
      .select('guardian_id, is_primary')
      .eq('pupil_id', sibling.id);
    if (existingLinksError) {
      setSiblingError('La família s’ha vinculat, però no s’han pogut consultar els contactes del germà o germana: ' + existingLinksError.message);
      setLinkingSiblingId(null);
      return;
    }

    const currentLinks = (existingLinks ?? []) as Array<{ guardian_id: string; is_primary: boolean }>;
    const linkedGuardianIds = new Set(currentLinks.map(link => link.guardian_id));
    const hasPrimary = currentLinks.some(link => link.is_primary);
    const preferredPrimaryId = guardians.find(guardian => guardian.is_primary)?.id || guardians[0]?.id || null;
    const newLinks = guardians
      .filter(guardian => !linkedGuardianIds.has(guardian.id))
      .map(guardian => ({
        pupil_id: sibling.id,
        guardian_id: guardian.id,
        is_primary: !hasPrimary && guardian.id === preferredPrimaryId,
      }));

    if (newLinks.length) {
      const { error: insertLinksError } = await supabase
        .from('pupil_guardians')
        .insert(newLinks);
      if (insertLinksError) {
        setSiblingError('La família s’ha vinculat, però no s’han pogut compartir tots els contactes: ' + insertLinksError.message);
        setLinkingSiblingId(null);
        return;
      }
    }

    const updatedSibling = { ...sibling, family_id: familyRecord.id };
    setPupils(current => current.map(pupil => pupil.id === sibling.id ? updatedSibling : pupil));
    setSiblingSearch('');
    setSiblingMessage(`${sibling.first_name} ${sibling.last_name} s’ha vinculat a ${familyRecord.family_name}. Els contactes familiars compartits ja estan disponibles a la seva fitxa.`);
    setLinkingSiblingId(null);
  }

  async function handleSaveResidence(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedPupil) return;
    setSavingResidence(true);
    setResidenceMessage('');
    const { data: updatedRows, error: updateError } = await supabase.from('pupils').update({
      address: address.trim() || null,
      postal_code: postalCode.trim() || null,
      city: city.trim() || null,
    }).eq('id', selectedPupil.id).select('id');
    if (updateError || !updatedRows?.length) {
      setResidenceMessage('Error: no s’han pogut desar les dades de residència (' + (updateError?.message || 'no tens permisos o no s’ha modificat cap registre') + ').');
    } else {
      const updated = { ...selectedPupil, address: address.trim() || null, postal_code: postalCode.trim() || null, city: city.trim() || null };
      setSelectedPupil(updated);
      setPupils(current => current.map(pupil => pupil.id === updated.id ? updated : pupil));
      setResidenceMessage('Dades de residència desades correctament.');
    }
    setSavingResidence(false);
  }

  async function handleUpdateGuardian(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedPupil || !editingGuardianId) return;
    if (!guardianFirstName.trim()) {
      setGuardianFormError('El nom del progenitor o tutor és obligatori.');
      return;
    }
    setSavingGuardian(true);
    setGuardianFormError('');

    const { data: updatedGuardianRows, error: updateError } = await supabase
      .from('guardians')
      .update({
        first_name: guardianFirstName.trim(),
        last_name: guardianLastName.trim() || null,
        relationship: guardianRelationship,
        phone: guardianPhone.trim() || null,
        email: guardianEmail.trim() || null,
      })
      .eq('id', editingGuardianId)
      .select('id');

    if (updateError || !updatedGuardianRows?.length) {
      setGuardianFormError('No s’han pogut actualitzar les dades del contacte: ' + (updateError?.message || 'no tens permisos d’escriptura o el contacte no s’ha modificat.'));
      setSavingGuardian(false);
      return;
    }

    if (guardianPrimary) {
      const { error: clearPrimaryError } = await supabase
        .from('pupil_guardians')
        .update({ is_primary: false })
        .eq('pupil_id', selectedPupil.id)
        .eq('is_primary', true);
      if (clearPrimaryError) {
        setGuardianFormError('Les dades s’han actualitzat, però no s’ha pogut canviar el contacte principal: ' + clearPrimaryError.message);
        setSavingGuardian(false);
        return;
      }
    }

    const { data: updatedLinkRows, error: linkUpdateError } = await supabase
      .from('pupil_guardians')
      .update({ is_primary: guardianPrimary })
      .eq('pupil_id', selectedPupil.id)
      .eq('guardian_id', editingGuardianId)
      .select('guardian_id');

    if (linkUpdateError || !updatedLinkRows?.length) {
      setGuardianFormError('Les dades s’han actualitzat, però no s’ha pogut actualitzar la vinculació: ' + (linkUpdateError?.message || 'no tens permisos o la vinculació no s’ha modificat.'));
      setSavingGuardian(false);
      return;
    }

    setGuardians(current => current.map(guardian => ({
      ...guardian,
      ...(guardian.id === editingGuardianId ? {
        first_name: guardianFirstName.trim(),
        last_name: guardianLastName.trim() || null,
        relationship: guardianRelationship,
        phone: guardianPhone.trim() || null,
        email: guardianEmail.trim() || null,
        is_primary: guardianPrimary,
      } : {}),
      ...(guardianPrimary && guardian.id !== editingGuardianId ? { is_primary: false } : {}),
    })));
    setEditingGuardianId(null);
    setGuardianFirstName('');
    setGuardianLastName('');
    setGuardianPhone('');
    setGuardianEmail('');
    setGuardianPrimary(false);
    setGuardianFormError('');
    setSavingGuardian(false);
  }

  function startEditingGuardian(guardian: GuardianRecord) {
    setEditingGuardianId(guardian.id);
    setGuardianFirstName(guardian.first_name);
    setGuardianLastName(guardian.last_name || '');
    setGuardianRelationship(guardian.relationship || 'Tutor/a legal');
    setGuardianPhone(guardian.phone || '');
    setGuardianEmail(guardian.email || '');
    setGuardianPrimary(guardian.is_primary);
    setGuardianFormError('');
    setShowGuardianForm(false);
  }

  function cancelEditingGuardian() {
    setEditingGuardianId(null);
    setGuardianFirstName('');
    setGuardianLastName('');
    setGuardianPhone('');
    setGuardianEmail('');
    setGuardianPrimary(false);
    setGuardianFormError('');
  }

  async function handleAddGuardian(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedPupil || savingGuardian) return;
    if (!guardianFirstName.trim()) {
      setGuardianFormError('El nom del progenitor o tutor és obligatori.');
      return;
    }
    if (!familyRecord && !selectedPupil.family_id && !familyName.trim()) {
      setGuardianFormError('Indica el nom de la família.');
      return;
    }
    setSavingGuardian(true);
    setGuardianFormError('');

    const resolved = await resolveOrCreateFamilyForPupil(selectedPupil, familyName);
    if ('error' in resolved) {
      setGuardianFormError(resolved.error);
      setSavingGuardian(false);
      return;
    }
    const { family: activeFamily, updatedPupil } = resolved;

    // Evitar duplicar un tutor ja existent dins la mateixa família
    const normEmail = guardianEmail.trim().toLowerCase();
    const normFirst = guardianFirstName.trim().toLocaleLowerCase('ca');
    const normLast = guardianLastName.trim().toLocaleLowerCase('ca');
    const { data: existingFamilyGuardians, error: existingGuardiansErr } = await supabase
      .from('guardians')
      .select('id, first_name, last_name, relationship, phone, email')
      .eq('family_id', activeFamily.id);
    if (existingGuardiansErr) {
      setGuardianFormError('No s’han pogut comprovar els contactes de la família: ' + existingGuardiansErr.message);
      setSavingGuardian(false);
      return;
    }

    const matchedExisting = (existingFamilyGuardians ?? []).find((g: any) => {
      const gEmail = String(g.email || '').trim().toLowerCase();
      if (normEmail && gEmail && gEmail === normEmail) return true;
      const gFirst = String(g.first_name || '').trim().toLocaleLowerCase('ca');
      const gLast = String(g.last_name || '').trim().toLocaleLowerCase('ca');
      return gFirst === normFirst && gLast === normLast && (g.relationship || '') === guardianRelationship;
    });

    let savedGuardian: Omit<GuardianRecord, 'is_primary'>;
    if (matchedExisting) {
      const { data: updatedGuardian, error: updErr } = await supabase
        .from('guardians')
        .update({
          first_name: guardianFirstName.trim(),
          last_name: guardianLastName.trim() || null,
          relationship: guardianRelationship,
          phone: guardianPhone.trim() || null,
          email: guardianEmail.trim() || null,
        })
        .eq('id', matchedExisting.id)
        .select('id, first_name, last_name, relationship, phone, email')
        .single();
      if (updErr || !updatedGuardian) {
        setGuardianFormError('No s’ha pogut actualitzar el contacte existent: ' + (updErr?.message || 'Error desconegut'));
        setSavingGuardian(false);
        return;
      }
      savedGuardian = updatedGuardian as Omit<GuardianRecord, 'is_primary'>;
    } else {
      const { data: createdGuardian, error: guardianInsertError } = await supabase
        .from('guardians')
        .insert({
          family_id: activeFamily.id,
          first_name: guardianFirstName.trim(),
          last_name: guardianLastName.trim() || null,
          relationship: guardianRelationship,
          phone: guardianPhone.trim() || null,
          email: guardianEmail.trim() || null,
        })
        .select('id, first_name, last_name, relationship, phone, email')
        .single();

      if (guardianInsertError || !createdGuardian) {
        setGuardianFormError('No s’ha pogut desar el progenitor o tutor: ' + (guardianInsertError?.message || 'Error desconegut'));
        setSavingGuardian(false);
        return;
      }
      savedGuardian = createdGuardian as Omit<GuardianRecord, 'is_primary'>;
    }

    const makePrimary = guardianPrimary || guardians.length === 0;
    if (makePrimary) {
      const { error: clearPrimaryError } = await supabase
        .from('pupil_guardians')
        .update({ is_primary: false })
        .eq('pupil_id', updatedPupil.id)
        .eq('is_primary', true);
      if (clearPrimaryError) {
        setGuardianFormError('El tutor s’ha desat, però no s’ha pogut actualitzar el contacte principal: ' + clearPrimaryError.message);
        setSavingGuardian(false);
        return;
      }
    }

    const { data: existingLink, error: linkCheckError } = await supabase
      .from('pupil_guardians')
      .select('guardian_id')
      .eq('pupil_id', updatedPupil.id)
      .eq('guardian_id', savedGuardian.id)
      .maybeSingle();
    if (linkCheckError) {
      setGuardianFormError('El contacte s’ha desat, però no s’ha pogut comprovar la vinculació: ' + linkCheckError.message);
      setSavingGuardian(false);
      return;
    }

    if (existingLink) {
      const { data: updatedLink, error: linkUpdateErr } = await supabase
        .from('pupil_guardians')
        .update({ is_primary: makePrimary })
        .eq('pupil_id', updatedPupil.id)
        .eq('guardian_id', savedGuardian.id)
        .select('guardian_id');
      if (linkUpdateErr || !updatedLink?.length) {
        setGuardianFormError('No s’ha pogut actualitzar la vinculació del contacte: ' + (linkUpdateErr?.message || 'no tens permisos o la vinculació no s’ha modificat.'));
        setSavingGuardian(false);
        return;
      }
    } else {
      const { error: linkError } = await supabase.from('pupil_guardians').insert({
        pupil_id: updatedPupil.id,
        guardian_id: savedGuardian.id,
        is_primary: makePrimary,
      });
      if (linkError) {
        setGuardianFormError('El contacte s’ha creat, però no s’ha pogut vincular a l’alumne: ' + linkError.message);
        setSavingGuardian(false);
        return;
      }
    }

    setGuardianFirstName('');
    setGuardianLastName('');
    setGuardianPhone('');
    setGuardianEmail('');
    setGuardianPrimary(false);
    setShowGuardianForm(false);
    await loadFamilyData(updatedPupil);
    setSavingGuardian(false);
  }

  async function loadInterviews(admissionIds: string[]) {
    if (!supabase || admissionIds.length === 0) { setInterviews([]); setInterviewUpdates([]); return; }
    setInterviewsLoading(true);
    setInterviewsError('');
    const { data, error: queryError } = await supabase
      .from('interviews')
      .select('id, admission_id, interview_date, is_primary, interviewer, observations, interview_status')
      .eq('is_primary', true)
      .in('admission_id', admissionIds)
      .order('interview_date', { ascending: false });
    if (queryError) {
      setInterviewsError('No s’han pogut consultar les entrevistes: ' + queryError.message);
      setInterviews([]);
    } else {
      const primaryRows = (data ?? []) as InterviewRecord[];
      setInterviews(primaryRows);
      if (primaryRows.length) {
        const { data: updateRows, error: updateError } = await supabase
          .from('interview_updates')
          .select('id, interview_id, note, created_at, created_by')
          .in('interview_id', primaryRows.map(item => item.id))
          .order('created_at', { ascending: true });
        if (updateError) {
          setInterviewsError('Les entrevistes s’han carregat, però no s’ha pogut consultar l’historial: ' + updateError.message);
          setInterviewUpdates([]);
        } else setInterviewUpdates((updateRows ?? []) as InterviewUpdate[]);
      } else setInterviewUpdates([]);
    }
    setInterviewsLoading(false);
  }

  async function handleCreateInterviewUpdate(event: FormEvent, interviewId: string) {
    event.preventDefault();
    if (!supabase || !newInterviewNote.trim()) return;
    setSavingInterviewUpdate(true);
    setInterviewsError('');
    const { error: insertError } = await supabase.from('interview_updates').insert({
      interview_id: interviewId,
      note: newInterviewNote.trim(),
    });
    if (insertError) {
      setInterviewsError('No s’ha pogut desar l’anotació de seguiment: ' + insertError.message);
      setSavingInterviewUpdate(false);
      return;
    }
    const { data, error: reloadError } = await supabase
      .from('interview_updates')
      .select('id, interview_id, note, created_at, created_by')
      .eq('interview_id', interviewId)
      .order('created_at', { ascending: true });
    if (reloadError) setInterviewsError('L’anotació s’ha desat, però no s’ha pogut actualitzar la visualització: ' + reloadError.message);
    else setInterviewUpdates(current => [...current.filter(item => item.interview_id !== interviewId), ...((data ?? []) as InterviewUpdate[])]);
    setNewInterviewNote('');
    setShowUpdateFormFor(null);
    setSavingInterviewUpdate(false);
  }

  async function loadActivities(admissionIds: string[]) {
    if (!supabase || admissionIds.length === 0) { setActivities([]); return; }
    setActivitiesLoading(true);
    setActivitiesError('');
    const { data, error: queryError } = await supabase
      .from('activities')
      .select('id, admission_id, activity_type, description, activity_date, completed')
      .in('admission_id', admissionIds)
      .order('activity_date', { ascending: false, nullsFirst: false });
    if (queryError) {
      setActivitiesError('No s’ha pogut consultar l’historial d’actuacions: ' + queryError.message);
      setActivities([]);
    } else {
      setActivities((data ?? []) as ActivityRecord[]);
    }
    setActivitiesLoading(false);
  }

  async function handleCreateActivity(event: FormEvent, admissionId: string) {
    event.preventDefault();
    if (!supabase || savingActivity) return;
    if (!activityDescription.trim()) {
      setActivityFormError('Escriu una breu descripció de l’actuació.');
      return;
    }
    setSavingActivity(true);
    setActivityFormError('');
    const { error: insertError } = await supabase.from('activities').insert({
      admission_id: admissionId,
      activity_type: activityType,
      description: activityDescription.trim(),
      activity_date: activityDate ? new Date(activityDate).toISOString() : null,
      completed: !activityPending,
    });
    if (insertError) {
      setActivityFormError('No s’ha pogut desar l’actuació: ' + insertError.message);
      setSavingActivity(false);
      return;
    }
    setActivityDescription('');
    setActivityType('Trucada');
    setActivityPending(true);
    setActivityDate(toDateTimeLocalValue());
    setShowActivityFormFor(null);
    await loadActivities(admissions.map(admission => admission.id));
    setSavingActivity(false);
  }

  function startEditingActivity(activity: ActivityRecord) {
    setEditingActivityId(activity.id);
    setEditActivityType(activity.activity_type || 'Trucada');
    setEditActivityDescription(activity.description || '');
    setEditActivityDate(activity.activity_date ? toDateTimeLocalValue(activity.activity_date) : '');
    setEditActivityCompleted(Boolean(activity.completed));
    setActivitiesError('');
  }

  async function handleUpdateActivity(event: FormEvent, activityId: string) {
    event.preventDefault();
    if (!supabase || savingActivityEdit) return;
    if (!editActivityDescription.trim()) {
      setActivitiesError('La descripció de l’actuació és obligatòria.');
      return;
    }
    setSavingActivityEdit(true);
    setActivitiesError('');
    const payload = {
      activity_type: editActivityType,
      description: editActivityDescription.trim(),
      activity_date: editActivityDate ? new Date(editActivityDate).toISOString() : null,
      completed: editActivityCompleted,
    };
    const { data: updatedActRows, error: updateError } = await supabase.from('activities').update(payload).eq('id', activityId).select('id');
    if (updateError || !updatedActRows?.length) {
      setActivitiesError('No s’ha pogut actualitzar l’actuació: ' + (updateError?.message || 'no tens permisos d’escriptura o el registre no s’ha modificat.'));
      setSavingActivityEdit(false);
      return;
    }
    setActivities(current => current.map(item => item.id === activityId ? { ...item, ...payload } : item));
    setEditingActivityId(null);
    setSavingActivityEdit(false);
  }

  async function toggleActivityCompleted(activity: ActivityRecord) {
    if (!supabase) return;
    setActivitiesError('');
    const { data: toggledRows, error: updateError } = await supabase
      .from('activities')
      .update({ completed: !activity.completed })
      .eq('id', activity.id)
      .select('id');
    if (updateError || !toggledRows?.length) {
      setActivitiesError('No s’ha pogut actualitzar l’estat de l’actuació: ' + (updateError?.message || 'no tens permisos d’escriptura o el registre no s’ha modificat.'));
      return;
    }
    setActivities(current => current.map(item => item.id === activity.id ? { ...item, completed: !item.completed } : item));
  }


  function resetInterviewForm() {
    setInterviewDate(() => {
      const now = new Date();
      now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
      return now.toISOString().slice(0, 16);
    });
    setInterviewer('');
    setInterviewObservations('');
    setInterviewPrimary(false);
    setInterviewFormError('');
    setShowInterviewFormFor(null);
  }

  async function handleCreateInterview(event: FormEvent, admissionId: string) {
    event.preventDefault();
    if (!supabase) return;
    setSavingInterview(true);
    setInterviewFormError('');

    if (interviewPrimary) {
      let clearQuery = supabase
        .from('interviews')
        .update({ is_primary: false })
        .eq('admission_id', admissionId)
        .eq('is_primary', true);
      const { error: clearError } = await clearQuery;
      if (clearError) {
        setInterviewFormError('No s’ha pogut actualitzar l’entrevista principal: ' + clearError.message);
        setSavingInterview(false);
        return;
      }
    }

    const interviewData = {
      interview_date: interviewDate ? new Date(interviewDate).toISOString() : null,
      is_primary: interviewPrimary,
      interviewer: interviewer.trim() || null,
      observations: interviewObservations.trim() || null,
    };

    const result = await supabase.from('interviews').insert({ ...interviewData, admission_id: admissionId });

    if (result.error) {
      setInterviewFormError('No s’ha pogut desar l’entrevista inicial: ' + result.error.message);
      setSavingInterview(false);
      return;
    }

    resetInterviewForm();
    await loadInterviews(admissions.map(admission => admission.id));
    setSavingInterview(false);
  }

  function updateAdmissionDraft(admissionId: string, patch: Partial<AdmissionDetail>) {
    setAdmissions(current => current.map(item => item.id === admissionId ? { ...item, ...patch } : item));
  }

  async function handleSaveAdmissionDetails(event: FormEvent, admission: AdmissionDetail) {
    event.preventDefault();
    if (!supabase || savingAdmission) return;
    setSavingAdmission(true);
    setAdmissionFormError('');
    setAdmissionFeedback(current => {
      const next = { ...current };
      delete next[admission.id];
      return next;
    });
    const parsedScore = parseAdmissionScore(admission.score);
    if (!parsedScore.valid) {
      setAdmissionFeedback(current => ({ ...current, [admission.id]: { type: 'error', text: parsedScore.error } }));
      setSavingAdmission(false);
      return;
    }
    const payload = {
      status: admission.status,
      first_choice: admission.first_choice?.trim() || null,
      second_choice: admission.second_choice?.trim() || null,
      score: parsedScore.value,
      pre_registration_code: admission.pre_registration_code?.trim() || null,
      pre_registration_date: admission.pre_registration_date || null,
      enrollment_date: admission.enrollment_date || null,
      source_channels: admission.source_channels || [],
      source_other: admission.source_channels?.includes('Altres') ? (admission.source_other?.trim() || null) : null,
    };
    const { data: updatedAdmRows, error: updateError } = await supabase.from('admissions').update(payload).eq('id', admission.id).select('id');
    if (updateError || !updatedAdmRows?.length) {
      setAdmissionFeedback(current => ({
        ...current,
        [admission.id]: {
          type: 'error',
          text: 'No s’han pogut desar les dades de l’expedient: ' + (updateError?.message || 'no tens permisos d’escriptura o no s’ha modificat cap registre.'),
        },
      }));
      setSavingAdmission(false);
      return;
    }
    setAdmissions(current => current.map(item => item.id === admission.id ? { ...item, ...payload } : item));
    setSavingAdmission(false);
    setAdmissionFeedback(current => ({ ...current, [admission.id]: { type: 'ok', text: 'Dades de l’expedient desades correctament.' } }));
  }

  async function openPupilProfile(pupil: Pupil) {
    setSelectedPupil(pupil);
    void loadFamilyData(pupil);
    setAdmissions([]);
    setAdmissionFeedback({});
    setInterviews([]);
    setInterviewUpdates([]);
    setShowUpdateFormFor(null);
    setActivities([]);
    setActivitiesError('');
    setShowActivityFormFor(null);
    setEditingActivityId(null);
    setInterviewsError('');
    setShowInterviewFormFor(null);
    setAdmissionsError('');
    if (!supabase) return;
    setAdmissionsLoading(true);
    const { data: admissionRows, error: admissionError } = await supabase
      .from('admissions')
      .select('id, academic_year_id, course_offering_id, status, first_choice, second_choice, place_type, score, pre_registration_code, pre_registration_date, enrollment_date, source_channels, source_other')
      .eq('pupil_id', pupil.id)
      .order('created_at', { ascending: false });

    if (admissionError) {
      setAdmissionsError('No s’han pogut consultar els expedients: ' + admissionError.message);
      setAdmissionsLoading(false);
      return;
    }

    const rows = admissionRows ?? [];
    if (rows.length === 0) {
      setAdmissions([]);
      setInterviews([]);
      setActivities([]);
      setAdmissionsLoading(false);
      return;
    }

    const yearIds = [...new Set(rows.map(row => row.academic_year_id))];
    const offeringIds = [...new Set(rows.map(row => row.course_offering_id).filter((id): id is string => Boolean(id)))];

    const [{ data: years, error: yearsError }, { data: offerings, error: offeringsError }] = await Promise.all([
      supabase.from('academic_years').select('id, name').in('id', yearIds),
      offeringIds.length
        ? supabase.from('course_offerings').select('id, course_name, stage').in('id', offeringIds)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (yearsError || offeringsError) {
      setAdmissionsError('No s’han pogut consultar els cursos i anys acadèmics: ' + (yearsError?.message || offeringsError?.message));
      setAdmissionsLoading(false);
      return;
    }

    const yearMap = new Map((years ?? []).map(year => [year.id, year.name]));
    const offeringRecords = (offerings ?? []) as Array<{
      id: string;
      course_name: string;
      stage: string;
    }>;
    const offeringMap = new Map<string, { id: string; course_name: string; stage: string }>();
    offeringRecords.forEach(offering => offeringMap.set(offering.id, offering));
    setAdmissions(rows.map(row => {
      const offering = row.course_offering_id ? offeringMap.get(row.course_offering_id) : null;
      return {
        ...row,
        academic_year_name: yearMap.get(row.academic_year_id) || 'Any acadèmic no trobat',
        course_name: offering?.course_name || row.first_choice || 'Curs pendent de concretar',
        stage: offering?.stage || '',
      };
    }));
    await Promise.all([loadInterviews(rows.map(row => row.id)), loadActivities(rows.map(row => row.id))]);
    setAdmissionsLoading(false);
  }

  async function handleCreateAdmission(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !selectedPupil || savingAdmission) return;
    if (!selectedAcademicYearId || !selectedCourseOfferingId) {
      setAdmissionFormError('Selecciona el curs acadèmic i el curs sol·licitat.');
      return;
    }
    const parsedScore = parseAdmissionScore(newAdmissionScore);
    if (!parsedScore.valid) {
      setAdmissionFormError(parsedScore.error);
      return;
    }
    setSavingAdmission(true);
    setAdmissionFormError('');

    const { data: createdAdmission, error: insertError } = await supabase.from('admissions').insert({
      pupil_id: selectedPupil.id,
      academic_year_id: selectedAcademicYearId,
      course_offering_id: selectedCourseOfferingId,
      status: newAdmissionStatus,
      place_type: newAdmissionPlaceType,
      first_contact_date: firstContactDate || null,
      pre_registration_code: newPreRegistrationCode.trim() || null,
      pre_registration_date: newPreRegistrationDate || null,
      enrollment_date: newEnrollmentDate || null,
      first_choice: newFirstChoice.trim() || null,
      second_choice: newSecondChoice.trim() || null,
      score: parsedScore.value,
      source_channels: newSourceChannels,
      source_other: newSourceChannels.includes('Altres') ? (newSourceOther.trim() || null) : null,
    }).select('id').single();

    if (insertError || !createdAdmission) {
      const message = (insertError?.message || '').toLowerCase();
      setAdmissionFormError(
        message.includes('duplicate') || message.includes('unique')
          ? 'Aquest alumne ja té un expedient per al curs acadèmic seleccionat.'
          : 'No s’ha pogut crear l’expedient: ' + (insertError?.message || 'No s’ha pogut recuperar l’identificador.')
      );
      setSavingAdmission(false);
      return;
    }

    let currentPupil: Pupil = selectedPupil;
    const guardianDrafts = [admissionGuardian1, admissionGuardian2].filter(guardian => guardian.first_name.trim() || guardian.last_name.trim() || guardian.phone.trim() || guardian.email.trim());
    if (guardianDrafts.length > 0) {
      const resolved = await resolveOrCreateFamilyForPupil(currentPupil, familyName || `Família ${currentPupil.last_name}`.trim());
      if ('error' in resolved) {
        setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut gestionar la família: ' + resolved.error);
        await openPupilProfile(currentPupil);
        setSavingAdmission(false);
        return;
      }
      const activeFamilyId = resolved.family.id;
      currentPupil = resolved.updatedPupil;

      // Carregar tutors existents de la família per evitar duplicats
      const { data: existingFamilyGuardians } = await supabase
        .from('guardians')
        .select('id, first_name, last_name, relationship, email')
        .eq('family_id', activeFamilyId);

      let resolvedPrimaryGuardianId: string | null = null;
      for (const guardian of guardianDrafts) {
        let guardianId = guardian.id;
        if (!guardianId) {
          const normEmail = guardian.email.trim().toLowerCase();
          const normFirst = guardian.first_name.trim().toLocaleLowerCase('ca');
          const normLast = guardian.last_name.trim().toLocaleLowerCase('ca');
          const matched = (existingFamilyGuardians ?? []).find((g: any) => {
            const gEmail = String(g.email || '').trim().toLowerCase();
            if (normEmail && gEmail && gEmail === normEmail) return true;
            return String(g.first_name || '').trim().toLocaleLowerCase('ca') === normFirst &&
              String(g.last_name || '').trim().toLocaleLowerCase('ca') === normLast &&
              (g.relationship || '') === (guardian.relationship || '');
          });
          if (matched) guardianId = matched.id;
        }
        if (!guardianId) {
          const { data: createdGuardian, error: guardianError } = await supabase.from('guardians').insert({
            family_id: activeFamilyId,
            first_name: guardian.first_name.trim(),
            last_name: guardian.last_name.trim() || null,
            relationship: guardian.relationship || null,
            phone: guardian.phone.trim() || null,
            email: guardian.email.trim() || null,
          }).select('id').single();
          if (guardianError || !createdGuardian) {
            setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut desar un dels contactes: ' + (guardianError?.message || 'Error desconegut'));
            await openPupilProfile(currentPupil);
            setSavingAdmission(false);
            return;
          }
          guardianId = createdGuardian.id;
        } else {
          const { data: updatedGuardian, error: guardianUpdateError } = await supabase.from('guardians').update({
            first_name: guardian.first_name.trim(),
            last_name: guardian.last_name.trim() || null,
            relationship: guardian.relationship || null,
            phone: guardian.phone.trim() || null,
            email: guardian.email.trim() || null,
          }).eq('id', guardianId).select('id');
          if (guardianUpdateError || !updatedGuardian?.length) {
            setAdmissionFormError('L’expedient s’ha creat, però no s’han pogut actualitzar les dades d’un contacte: ' + (guardianUpdateError?.message || 'no tens permisos o el registre no s’ha modificat.'));
            await openPupilProfile(currentPupil);
            setSavingAdmission(false);
            return;
          }
        }
        if (guardian.is_primary) resolvedPrimaryGuardianId = guardianId;
        const { data: existingLink, error: linkReadError } = await supabase.from('pupil_guardians').select('guardian_id').eq('pupil_id', currentPupil.id).eq('guardian_id', guardianId).maybeSingle();
        if (linkReadError) {
          setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut comprovar la vinculació del contacte: ' + linkReadError.message);
          await openPupilProfile(currentPupil);
          setSavingAdmission(false);
          return;
        }
        if (!existingLink) {
          const { error: linkError } = await supabase.from('pupil_guardians').insert({ pupil_id: currentPupil.id, guardian_id: guardianId, is_primary: false });
          if (linkError) {
            setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut vincular un contacte amb l’alumne: ' + linkError.message);
            await openPupilProfile(currentPupil);
            setSavingAdmission(false);
            return;
          }
        }
      }
      if (resolvedPrimaryGuardianId) {
        const { error: clearError } = await supabase.from('pupil_guardians').update({ is_primary: false }).eq('pupil_id', currentPupil.id);
        if (clearError) {
          setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut actualitzar el contacte principal: ' + clearError.message);
          await openPupilProfile(currentPupil);
          setSavingAdmission(false);
          return;
        }
        const { data: updatedPrimary, error: primaryError } = await supabase.from('pupil_guardians').update({ is_primary: true }).eq('pupil_id', currentPupil.id).eq('guardian_id', resolvedPrimaryGuardianId).select('guardian_id');
        if (primaryError || !updatedPrimary?.length) {
          setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut marcar el contacte principal: ' + (primaryError?.message || 'no tens permisos o no s’ha modificat cap registre.'));
          await openPupilProfile(currentPupil);
          setSavingAdmission(false);
          return;
        }
      }
    }

    const hasInterviewData = Boolean(newInterviewer.trim() || newInterviewObservations.trim());
    if (hasInterviewData) {
      const { error: interviewInsertError } = await supabase.from('interviews').insert({
        admission_id: createdAdmission.id,
        interview_date: newInterviewDate ? new Date(newInterviewDate).toISOString() : null,
        is_primary: true,
        interviewer: newInterviewer.trim() || null,
        observations: newInterviewObservations.trim() || null,
      });
      if (interviewInsertError) {
        setAdmissionFormError('L’expedient s’ha creat, però no s’ha pogut desar l’entrevista inicial: ' + interviewInsertError.message);
        await openPupilProfile(currentPupil);
        setSavingAdmission(false);
        return;
      }
    }

    setShowAdmissionForm(false);
    setSelectedCourseOfferingId('');
    setNewAdmissionStatus('Nou contacte');
    setNewAdmissionPlaceType('ORDINARIA');
    setNewPreRegistrationCode('');
    setNewPreRegistrationDate('');
    setNewEnrollmentDate('');
    setNewFirstChoice('');
    setNewSecondChoice('');
    setNewAdmissionScore('');
    setNewSourceChannels([]);
    setNewSourceOther('');
    setAdmissionGuardian1(emptyAdmissionGuardian());
    setAdmissionGuardian2({ ...emptyAdmissionGuardian(), relationship: 'Pare' });
    setNewInterviewer('');
    setNewInterviewObservations('');
    await openPupilProfile(currentPupil);
    setSavingAdmission(false);
  }

  async function loadPupils() {
    if (!supabase) {
      setError('No hi ha connexió configurada amb Supabase.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const { data, error: queryError } = await supabase
      .from('pupils')
      .select('id, first_name, last_name, birth_date, current_school, notes, family_id, address, postal_code, city')
      .order('last_name', { ascending: true });
    if (queryError) {
      setError('No s’ha pogut consultar la taula d’alumnes: ' + queryError.message);
      setPupils([]);
    } else {
      setPupils((data ?? []) as Pupil[]);
    }
    setLoading(false);
  }

  useEffect(() => { void loadPupils(); }, []);

  useEffect(() => {
    if (!openPupilId || loading) return;
    const pupil = pupils.find(item => item.id === openPupilId);
    if (pupil) {
      void openPupilProfile(pupil);
    } else {
      setError('No s’ha trobat l’alumne seleccionat a la llista d’expedients.');
    }
    onOpenPupilHandled();
  }, [openPupilId, loading, pupils]);

  async function handleCreatePupil(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setSaving(true);
    setFormError('');
    const newPupil = {
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      birth_date: birthDate || null,
      current_school: currentSchool.trim() || null,
      notes: notes.trim() || null,
    };
    const { error: insertError } = await supabase.from('pupils').insert(newPupil);
    if (insertError) {
      setFormError('No s’ha pogut desar l’alumne: ' + insertError.message);
    } else {
      setFirstName('');
      setLastName('');
      setBirthDate('');
      setCurrentSchool('');
      setNotes('');
      setShowForm(false);
      await loadPupils();
    }
    setSaving(false);
  }

  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('ca');
  const filteredPupils = pupils.filter(pupil =>
    `${pupil.first_name} ${pupil.last_name}`.toLocaleLowerCase('ca').includes(normalizedSearch)
  );

  return (
    <section className="card pupils-panel">
      {!selectedPupil && (
        <div className="pupils-toolbar">
          <div>
            <h3>Alumnes i famílies · Seguiment d’admissions</h3>
            <p>Consulta el perfil de cada alumne i el seu procés d’admissió. Cada alumne es mostra una sola vegada.</p>
          </div>
          <div className="pupils-actions">
            {onExit && (
              <button className="secondary" type="button" onClick={onExit}>
                Tornar al llistat d’entrevistes
              </button>
            )}
            <div className="pupils-search">
              <Search size={17} />
              <input aria-label="Cercar alumne" placeholder="Cercar per nom o cognoms…" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
            </div>
            <button className="primary" type="button" onClick={() => { setShowForm(!showForm); setFormError(''); }}>
              {showForm ? <X size={16} /> : <Plus size={16} />} {showForm ? 'Tancar formulari' : 'Nou alumne'}
            </button>
          </div>
        </div>
      )}

      {!selectedPupil && showForm && (
        <form className="pupil-form" onSubmit={handleCreatePupil}>
          <h3>Donar d’alta un alumne de prova</h3>
          <p>En aquesta primera alta no vincularem encara cap família. Ho farem en el pas següent.</p>
          <div className="pupil-form-grid">
            <label>Nom *
              <input required maxLength={100} value={firstName} onChange={event => setFirstName(event.target.value)} />
            </label>
            <label>Cognoms *
              <input required maxLength={150} value={lastName} onChange={event => setLastName(event.target.value)} />
            </label>
            <label>Data de naixement
              <input type="date" value={birthDate} onChange={event => setBirthDate(event.target.value)} />
            </label>
            <label>Escola actual
              <input maxLength={200} value={currentSchool} onChange={event => setCurrentSchool(event.target.value)} />
            </label>
            <label className="pupil-notes-field">Observacions
              <textarea rows={3} maxLength={2000} placeholder="Informació complementària (opcional)" value={notes} onChange={event => setNotes(event.target.value)} />
            </label>
          </div>
          {formError && <div className="auth-error" role="alert">{formError}</div>}
          <div className="pupil-form-actions">
            <button className="secondary" type="button" onClick={() => { setShowForm(false); setFormError(''); }}>Cancel·lar</button>
            <button className="primary" type="submit" disabled={saving}>{saving ? 'Desant…' : 'Desar alumne'}</button>
          </div>
        </form>
      )}

      {initialNotice && (
        <div className="success-message" role="status" style={{ marginTop: 0, marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span>{initialNotice}</span>
          {onClearInitialNotice && (
            <button type="button" className="secondary" aria-label="Tancar confirmació" onClick={onClearInitialNotice} style={{ padding: '4px 8px' }}>
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {selectedPupil && (
        <section className="pupil-profile" aria-label="Fitxa individual de l’alumne">
          <div className="pupil-profile-header">
            <div>
              <span className="pupil-profile-kicker">FITXA INDIVIDUAL</span>
              <h3>{selectedPupil.first_name} {selectedPupil.last_name}</h3>
              <p>Informació bàsica i expedients d’admissió</p>
            </div>
            <button className="secondary" type="button" onClick={() => { setSelectedPupil(null); onExit?.(); }}>Tornar al llistat d’entrevistes</button>
          </div>
          <div className="pupil-profile-grid">
            <div><small>Nom</small><b>{selectedPupil.first_name}</b></div>
            <div><small>Cognoms</small><b>{selectedPupil.last_name}</b></div>
            <div><small>Data de naixement</small><b>{selectedPupil.birth_date ? new Date(selectedPupil.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : 'No indicada'}</b></div>
            <div><small>Escola actual</small><b>{selectedPupil.current_school || 'No indicada'}</b></div>
            <div className="pupil-profile-notes"><small>Observacions</small><p>{selectedPupil.notes || 'Encara no hi ha observacions.'}</p></div>
          </div>
          <div className="pupil-family-section">
            <div className="pupil-admissions-heading">
              <h4>Residència de l’infant</h4>
            </div>
            <form className="pupil-form pupil-family-form" onSubmit={handleSaveResidence}>
              <div className="pupil-form-grid">
                <label className="pupil-notes-field">Adreça de residència
                  <input maxLength={250} value={address} onChange={event => setAddress(event.target.value)} placeholder="Carrer i número" />
                </label>
                <label>Codi postal
                  <input maxLength={12} value={postalCode} onChange={event => setPostalCode(event.target.value)} />
                </label>
                <label>Població
                  <input maxLength={100} value={city} onChange={event => setCity(event.target.value)} />
                </label>
              </div>
              {residenceMessage && <div className={residenceMessage.startsWith('Error:') ? 'auth-error' : 'auth-message'} role={residenceMessage.startsWith('Error:') ? 'alert' : 'status'}>{residenceMessage}</div>}
              <div className="pupil-form-actions">
                <button className="primary" type="submit" disabled={savingResidence}>{savingResidence ? 'Desant…' : 'Desar residència'}</button>
              </div>
            </form>
          </div>

          <div className="pupil-family-section">
            <div className="pupil-admissions-heading">
              <h4>Família i contactes</h4>
              <button className="primary" type="button" onClick={() => { setShowGuardianForm(value => !value); setGuardianFormError(''); }}>
                {showGuardianForm ? <X size={15} /> : <Plus size={15} />} {showGuardianForm ? 'Tancar formulari' : 'Afegir mare, pare o tutor'}
              </button>
            </div>
            {familyLoading ? <p className="pupils-status">Carregant dades familiars…</p> : familyError ? (
              <div className="auth-error" role="alert">{familyError}</div>
            ) : (
              <>
                <div className="pupil-family-name">
                  <label>Nom de la família
                    <input maxLength={150} value={familyName} onChange={event => setFamilyName(event.target.value)} disabled={Boolean(familyRecord)} />
                  </label>
                  {familyRecord && <small>Família vinculada</small>}
                </div>
                {guardians.length === 0 ? <p className="pupils-status">Encara no hi ha cap contacte familiar vinculat a aquest alumne.</p> : (
                  <div className="pupil-guardian-list">
                    {guardians.map(guardian => (
                      <div className="pupil-guardian-item" key={guardian.id}>
                        <div><small>{guardian.relationship || 'Tutor legal'}{guardian.is_primary ? ' · Contacte principal' : ''}</small><b>{guardian.first_name} {guardian.last_name || ''}</b></div>
                        <div><small>Telèfon</small><b>{guardian.phone || 'No indicat'}</b></div>
                        <div><small>Correu electrònic</small><b>{guardian.email || 'No indicat'}</b></div>
                        <div className="pupil-guardian-actions">
                          <button className="secondary" type="button" onClick={() => startEditingGuardian(guardian)}>Editar contacte</button>
                        </div>
                        {editingGuardianId === guardian.id && (
                          <form className="pupil-form guardian-form guardian-edit-form" onSubmit={handleUpdateGuardian}>
                            <h4>Editar contacte familiar</h4>
                            <div className="pupil-form-grid">
                              <label>Relació amb l’infant *
                                <select value={guardianRelationship} onChange={event => setGuardianRelationship(event.target.value)}>
                                  <option>Mare</option><option>Pare</option><option>Tutor/a legal</option><option>Altres</option>
                                </select>
                              </label>
                              <label>Nom *
                                <input required maxLength={100} value={guardianFirstName} onChange={event => setGuardianFirstName(event.target.value)} />
                              </label>
                              <label>Cognoms
                                <input maxLength={150} value={guardianLastName} onChange={event => setGuardianLastName(event.target.value)} />
                              </label>
                              <label>Telèfon mòbil
                                <input type="tel" maxLength={30} value={guardianPhone} onChange={event => setGuardianPhone(event.target.value)} />
                              </label>
                              <label>Correu electrònic
                                <input type="email" maxLength={254} value={guardianEmail} onChange={event => setGuardianEmail(event.target.value)} />
                              </label>
                            </div>
                            <label className="guardian-primary-check">
                              <input type="checkbox" checked={guardianPrimary} onChange={event => setGuardianPrimary(event.target.checked)} />
                              Contacte principal d’aquest alumne
                            </label>
                            {guardianFormError && <div className="auth-error" role="alert">{guardianFormError}</div>}
                            <div className="pupil-form-actions">
                              <button className="secondary" type="button" onClick={cancelEditingGuardian}>Cancel·lar</button>
                              <button className="primary" type="submit" disabled={savingGuardian}>{savingGuardian ? 'Desant…' : 'Desar canvis'}</button>
                            </div>
                          </form>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
            {showGuardianForm && (
              <form className="pupil-form guardian-form" onSubmit={handleAddGuardian}>
                <h4>Afegir contacte familiar</h4>
                {!familyRecord && <label>Nom de la família *
                  <input required maxLength={150} value={familyName} onChange={event => setFamilyName(event.target.value)} />
                </label>}
                <div className="pupil-form-grid">
                  <label>Relació amb l’infant *
                    <select value={guardianRelationship} onChange={event => setGuardianRelationship(event.target.value)}>
                      <option>Mare</option><option>Pare</option><option>Tutor/a legal</option><option>Altres</option>
                    </select>
                  </label>
                  <label>Nom *
                    <input required maxLength={100} value={guardianFirstName} onChange={event => setGuardianFirstName(event.target.value)} />
                  </label>
                  <label>Cognoms
                    <input maxLength={150} value={guardianLastName} onChange={event => setGuardianLastName(event.target.value)} />
                  </label>
                  <label>Telèfon mòbil
                    <input type="tel" maxLength={30} value={guardianPhone} onChange={event => setGuardianPhone(event.target.value)} />
                  </label>
                  <label>Correu electrònic
                    <input type="email" maxLength={254} value={guardianEmail} onChange={event => setGuardianEmail(event.target.value)} />
                  </label>
                </div>
                <label className="guardian-primary-check">
                  <input type="checkbox" checked={guardianPrimary} onChange={event => setGuardianPrimary(event.target.checked)} />
                  Contacte principal d’aquest alumne
                </label>
                {guardianFormError && <div className="auth-error" role="alert">{guardianFormError}</div>}
                <div className="pupil-form-actions">
                  <button className="secondary" type="button" onClick={() => { setShowGuardianForm(false); setGuardianFormError(''); }}>Cancel·lar</button>
                  <button className="primary" type="submit" disabled={savingGuardian}>{savingGuardian ? 'Desant…' : 'Desar contacte'}</button>
                </div>
              </form>
            )}
          </div>

          <div className="pupil-family-section pupil-siblings-section">
            <div className="pupil-admissions-heading">
              <h4>Germans i família compartida</h4>
            </div>
            {!familyRecord ? (
              <p className="pupils-status">Per vincular germans, primer cal crear la família afegint almenys un contacte familiar.</p>
            ) : (
              <>
                <p className="pupil-siblings-intro">Els alumnes vinculats a aquesta família comparteixen les dades dels contactes familiars, però mantenen fitxes i expedients independents.</p>
                <div className="pupil-siblings-list">
                  {pupils.filter(pupil => pupil.id !== selectedPupil.id && pupil.family_id === familyRecord.id).length === 0 ? (
                    <p className="pupils-status">Encara no hi ha cap altre alumne vinculat a aquesta família.</p>
                  ) : (
                    pupils.filter(pupil => pupil.id !== selectedPupil.id && pupil.family_id === familyRecord.id).map(sibling => (
                      <div className="pupil-sibling-item" key={sibling.id}>
                        <div><b>{sibling.first_name} {sibling.last_name}</b><small>{sibling.birth_date ? new Date(sibling.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : 'Data de naixement no indicada'}</small></div>
                        <span>Família compartida</span>
                      </div>
                    ))
                  )}
                </div>
                <label className="pupil-sibling-search">Cercar un alumne existent per vincular-lo
                  <input
                    value={siblingSearch}
                    onChange={event => { setSiblingSearch(event.target.value); setSiblingError(''); setSiblingMessage(''); }}
                    placeholder="Escriu el nom o els cognoms…"
                  />
                </label>
                {siblingSearch.trim() && (
                  <div className="pupil-sibling-candidates">
                    {pupils.filter(pupil =>
                      pupil.id !== selectedPupil.id &&
                      (pupil.family_id === null || pupil.family_id === familyRecord.id) &&
                      `${pupil.first_name} ${pupil.last_name}`.toLocaleLowerCase('ca').includes(siblingSearch.trim().toLocaleLowerCase('ca'))
                    ).length === 0 ? (
                      <p className="pupils-status">No s’han trobat alumnes disponibles. Els alumnes vinculats a una altra família no es mostren per evitar canvis accidentals.</p>
                    ) : (
                      pupils.filter(pupil =>
                        pupil.id !== selectedPupil.id &&
                        (pupil.family_id === null || pupil.family_id === familyRecord.id) &&
                        `${pupil.first_name} ${pupil.last_name}`.toLocaleLowerCase('ca').includes(siblingSearch.trim().toLocaleLowerCase('ca'))
                      ).map(sibling => (
                        <div className="pupil-sibling-candidate" key={sibling.id}>
                          <span>{sibling.first_name} {sibling.last_name}</span>
                          {sibling.family_id === familyRecord.id ? (
                            <small>Ja forma part d’aquesta família</small>
                          ) : (
                            <button className="secondary" type="button" disabled={linkingSiblingId === sibling.id} onClick={() => void handleLinkSibling(sibling)}>
                              {linkingSiblingId === sibling.id ? 'Vinculant…' : 'Vincular com a germà/ana'}
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
                {siblingError && <div className="auth-error" role="alert">{siblingError}</div>}
                {siblingMessage && <p className="pupil-sibling-success">{siblingMessage}</p>}
              </>
            )}
          </div>

          <div className="pupil-admissions">
            <div className="pupil-admissions-heading">
              <h4>Entrevistes i seguiment d’admissions</h4>
              <button className="primary" type="button" onClick={() => {
                setShowAdmissionForm(value => !value);
                setAdmissionFormError('');
                if (!showAdmissionForm) {
                  void loadAdmissionCatalog();
                  const primary = guardians.find(guardian => guardian.is_primary) || guardians[0];
                  const secondary = guardians.find(guardian => guardian.id !== primary?.id);
                  setAdmissionGuardian1(primary ? { id: primary.id, first_name: primary.first_name, last_name: primary.last_name || '', relationship: primary.relationship || 'Mare', phone: primary.phone || '', email: primary.email || '', is_primary: true } : { ...emptyAdmissionGuardian(), is_primary: true });
                  setAdmissionGuardian2(secondary ? { id: secondary.id, first_name: secondary.first_name, last_name: secondary.last_name || '', relationship: secondary.relationship || 'Pare', phone: secondary.phone || '', email: secondary.email || '', is_primary: false } : { ...emptyAdmissionGuardian(), relationship: 'Pare', is_primary: false });
                }
              }}>
                {showAdmissionForm ? <X size={15} /> : <Plus size={15} />} {showAdmissionForm ? 'Tancar formulari' : 'Nova sol·licitud d’admissió'}
              </button>
            </div>
            {showAdmissionForm && (
              <form className="admission-form" onSubmit={handleCreateAdmission}>
                <p>Alta completa de la sol·licitud d’admissió per a <b>{selectedPupil.first_name} {selectedPupil.last_name}</b>. Tots els camps es mostren en una sola fitxa; els que no siguin aplicables es poden deixar en blanc.</p>
                {catalogLoading ? <p className="pupils-status">Carregant cursos disponibles…</p> : catalogError ? (
                  <div className="auth-error" role="alert">{catalogError}</div>
                ) : (
                  <>
                    <h5>Dades bàsiques de l’expedient</h5>
                    <div className="admission-form-grid">
                      <label>Curs acadèmic *
                        <select required value={selectedAcademicYearId} onChange={event => {
                          setSelectedAcademicYearId(event.target.value);
                          setSelectedCourseOfferingId('');
                        }}>
                          {academicYears.map(year => <option key={year.id} value={year.id}>{year.name}</option>)}
                        </select>
                      </label>
                      <label>Curs sol·licitat *
                        <select required value={selectedCourseOfferingId} onChange={event => setSelectedCourseOfferingId(event.target.value)}>
                          <option value="">Selecciona un curs</option>
                          {courseOfferings.filter(offering => offering.academic_year_id === selectedAcademicYearId).map(offering => (
                            <option key={offering.id} value={offering.id}>{offering.course_name} · {offering.stage}</option>
                          ))}
                        </select>
                      </label>
                      <label>Estat inicial *
                        <select required value={newAdmissionStatus} onChange={event => setNewAdmissionStatus(event.target.value)}>
                          {admissionStatuses.map(status => <option key={status} value={status}>{status}</option>)}
                        </select>
                      </label>
                      <label>Categoria de plaça *
                        <select required value={newAdmissionPlaceType} onChange={event => setNewAdmissionPlaceType(event.target.value)}>
                          <option value="A">Tipus A</option>
                          <option value="B">Tipus B</option>
                          <option value="ORDINARIA">Ordinària</option>
                        </select>
                      </label>
                      <label>Data del primer contacte *
                        <input type="date" required value={firstContactDate} onChange={event => setFirstContactDate(event.target.value)} />
                      </label>
                    </div>

                    <h5>Dades familiars i de contacte</h5>
                    <p className="pupils-muted">Si la família ja té contactes registrats, apareixeran emplenats. Pots completar o actualitzar les dades aquí.</p>
                    {[{ title: 'Progenitor/a o tutor/a 1', value: admissionGuardian1, setter: setAdmissionGuardian1 }, { title: 'Progenitor/a o tutor/a 2', value: admissionGuardian2, setter: setAdmissionGuardian2 }].map((entry, index) => (
                      <div className="admission-guardian-panel" key={index} style={{ display: 'block', visibility: 'visible', opacity: 1, width: '100%', margin: '12px 0', padding: '16px', border: '1px solid #dce5e1', borderRadius: '10px', background: '#fff' }}>
                        <div className="admission-guardian-heading"><strong>{entry.title}</strong><label className="admission-primary-choice"><input type="radio" name="admission-primary-guardian" checked={entry.value.is_primary} onChange={() => { setAdmissionGuardian1(current => ({ ...current, is_primary: index === 0 })); setAdmissionGuardian2(current => ({ ...current, is_primary: index === 1 })); }} /> Contacte principal</label></div>
                        <div className="admission-form-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginTop: '14px' }}>
                          <label>Nom {index === 0 ? '*' : ''}<input maxLength={100} value={entry.value.first_name} required={index === 0} onChange={event => entry.setter(current => ({ ...current, first_name: event.target.value }))} /></label>
                          <label>Cognoms<input maxLength={150} value={entry.value.last_name} onChange={event => entry.setter(current => ({ ...current, last_name: event.target.value }))} /></label>
                          <label>Relació amb l’alumne/a<select value={entry.value.relationship} onChange={event => entry.setter(current => ({ ...current, relationship: event.target.value }))}><option value="Mare">Mare</option><option value="Pare">Pare</option><option value="Tutor/a legal">Tutor/a legal</option><option value="Altres">Altres</option></select></label>
                          <label>Telèfon mòbil<input type="tel" maxLength={30} value={entry.value.phone} onChange={event => entry.setter(current => ({ ...current, phone: event.target.value }))} /></label>
                          <label>Correu electrònic<input type="email" maxLength={254} value={entry.value.email} onChange={event => entry.setter(current => ({ ...current, email: event.target.value }))} /></label>
                        </div>
                      </div>
                    ))}

                    <h5>Dades de preinscripció</h5>
                    <div className="admission-form-grid">
                      <label>Codi oficial de preinscripció
                        <input maxLength={100} value={newPreRegistrationCode} onChange={event => setNewPreRegistrationCode(event.target.value)} placeholder="Introdueix el codi oficial" />
                      </label>
                      <label>Primera opció
                        <input maxLength={120} value={newFirstChoice} onChange={event => setNewFirstChoice(event.target.value)} placeholder="Curs / centre de primera opció" />
                      </label>
                      <label>Segona opció
                        <input maxLength={120} value={newSecondChoice} onChange={event => setNewSecondChoice(event.target.value)} placeholder="Curs / centre de segona opció" />
                      </label>
                      <label>Puntuació
                        <input type="number" step="1" min="0" max="100" inputMode="numeric" value={newAdmissionScore} onChange={event => setNewAdmissionScore(event.target.value)} placeholder="0–100" />
                      </label>
                      <label>Data de preinscripció
                        <input type="date" value={newPreRegistrationDate} onChange={event => setNewPreRegistrationDate(event.target.value)} />
                      </label>
                      <label>Data de matrícula
                        <input type="date" value={newEnrollmentDate} onChange={event => setNewEnrollmentDate(event.target.value)} />
                      </label>
                      <fieldset className="pupil-notes-field" style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: '22px', rowGap: '10px' }}>
                        <legend>Com ens heu conegut?</legend>
                        {['Xarxes', 'Boca-orella', 'Un docent', 'Cerca a internet', 'Germà/na al centre', 'Mare/pare exalumne', 'Altres'].map(channel => (
                          <label key={channel} style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', margin: 0, whiteSpace: 'nowrap' }}><input type="checkbox" checked={newSourceChannels.includes(channel)} onChange={event => setNewSourceChannels(current => event.target.checked ? [...current, channel] : current.filter(item => item !== channel))} /> {channel}</label>
                        ))}
                      </fieldset>
                      {newSourceChannels.includes('Altres') && <label>Especifica com ens heu conegut
                        <input maxLength={250} value={newSourceOther} onChange={event => setNewSourceOther(event.target.value)} />
                      </label>}
                    </div>

                    <h5>Entrevista inicial (opcional)</h5>
                    <div className="admission-form-grid">
                      <label>Data i hora
                        <input type="datetime-local" value={newInterviewDate} onChange={event => setNewInterviewDate(event.target.value)} />
                      </label>
                      <label>Entrevistador/a
                        <input maxLength={150} value={newInterviewer} onChange={event => setNewInterviewer(event.target.value)} />
                      </label>
                      <label className="pupil-notes-field">Observacions inicials
                        <textarea rows={4} maxLength={10000} value={newInterviewObservations} onChange={event => setNewInterviewObservations(event.target.value)} placeholder="Anota els aspectes rellevants de la primera entrevista…" />
                      </label>
                    </div>
                  </>
                )}
                {admissionFormError && <div className="auth-error" role="alert">{admissionFormError}</div>}
                <div className="pupil-form-actions">
                  <button className="secondary" type="button" onClick={() => { setShowAdmissionForm(false); setAdmissionFormError(''); }}>Cancel·lar</button>
                  <button className="primary" type="submit" disabled={savingAdmission || catalogLoading || Boolean(catalogError) || courseOfferings.filter(offering => offering.academic_year_id === selectedAcademicYearId).length === 0}>
                    {savingAdmission ? 'Desant…' : 'Crear expedient'}
                  </button>
                </div>
              </form>
            )}
            {admissionsLoading ? <p className="pupils-status">Carregant expedients…</p> :
              admissionsError ? <div className="auth-error" role="alert">{admissionsError}</div> :
              admissions.length === 0 ? <p>Aquest alumne encara no té cap expedient d’admissió associat.</p> :
              <div className="pupil-admission-list">
                {admissions.map(admission => (
                  <div className="pupil-admission-card" key={admission.id}>
                    <div className="pupil-admission-item">
                      <div><small>Curs acadèmic</small><b>{admission.academic_year_name}</b></div>
                      <div><small>Curs sol·licitat</small><b>{admission.course_name}{admission.stage ? ` · ${admission.stage}` : ''}</b></div>
                      <div><small>Tipus de plaça sol·licitada</small><select aria-label="Tipus de plaça sol·licitada" value={admission.place_type || 'ORDINARIA'} onChange={async event => { const nextType = event.target.value; if (!supabase) return; const { data: updatedPtRows, error: ptError } = await supabase.from('admissions').update({ place_type: nextType }).eq('id', admission.id).select('id'); if (ptError || !updatedPtRows?.length) { setAdmissionFeedback(current => ({ ...current, [admission.id]: { type: 'error', text: 'No s’ha pogut desar el tipus de plaça: ' + (ptError?.message || 'no tens permisos d’escriptura o no s’ha modificat cap registre.') } })); return; } setAdmissions(current => current.map(item => item.id === admission.id ? { ...item, place_type: nextType } : item)); setAdmissionFeedback(current => ({ ...current, [admission.id]: { type: 'ok', text: 'Tipus de plaça actualitzat.' } })); }}><option value="A">Tipus A</option><option value="B">Tipus B</option><option value="ORDINARIA">Ordinària</option></select></div>
                    </div>
                    <form className="admission-form" onSubmit={event => void handleSaveAdmissionDetails(event, admission)}>
                      <h5>Dades de seguiment i preinscripció</h5>
                      <div className="admission-form-grid">
                        <label>Estat del procés
                          <select value={admission.status} onChange={event => updateAdmissionDraft(admission.id, { status: event.target.value })}>
                            {admissionStatuses.map(status => <option key={status} value={status}>{status}</option>)}
                          </select>
                        </label>
                        <label>Codi oficial de preinscripció
                          <input maxLength={100} value={admission.pre_registration_code || ''} onChange={event => updateAdmissionDraft(admission.id, { pre_registration_code: event.target.value })} placeholder="Introdueix el codi oficial" />
                        </label>
                        <label>Data de preinscripció
                          <input type="date" value={admission.pre_registration_date || ''} onChange={event => updateAdmissionDraft(admission.id, { pre_registration_date: event.target.value || null })} />
                        </label>
                        <label>Data de matrícula
                          <input type="date" value={admission.enrollment_date || ''} onChange={event => updateAdmissionDraft(admission.id, { enrollment_date: event.target.value || null })} />
                        </label>
                        <label>Primera opció
                          <input maxLength={120} value={admission.first_choice || ''} onChange={event => updateAdmissionDraft(admission.id, { first_choice: event.target.value })} placeholder="Curs / centre de primera opció" />
                        </label>
                        <label>Segona opció
                          <input maxLength={120} value={admission.second_choice || ''} onChange={event => updateAdmissionDraft(admission.id, { second_choice: event.target.value })} placeholder="Curs / centre de segona opció" />
                        </label>
                        <label>Puntuació
                          <input type="number" step="1" min="0" max="100" inputMode="numeric" value={admission.score ?? ''} onChange={event => updateAdmissionDraft(admission.id, { score: event.target.value === '' ? null : Number(event.target.value) })} placeholder="0–100" />
                        </label>
                        <fieldset className="pupil-notes-field" style={{ gridColumn: '1 / -1', display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: '22px', rowGap: '10px' }}>
                          <legend>Com ens heu conegut?</legend>
                          {['Xarxes', 'Boca-orella', 'Un docent', 'Cerca a internet', 'Germà/na al centre', 'Mare/pare exalumne', 'Altres'].map(channel => (
                            <label key={channel} style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', margin: 0, whiteSpace: 'nowrap' }}><input type="checkbox" checked={(admission.source_channels || []).includes(channel)} onChange={event => {
                              const current = admission.source_channels || [];
                              const next = event.target.checked ? [...current, channel] : current.filter(item => item !== channel);
                              updateAdmissionDraft(admission.id, { source_channels: next });
                            }} /> {channel}</label>
                          ))}
                        </fieldset>
                        {admission.source_channels?.includes('Altres') && <label>Especifica com ens heu conegut
                          <input maxLength={250} value={admission.source_other || ''} onChange={event => updateAdmissionDraft(admission.id, { source_other: event.target.value })} />
                        </label>}
                      </div>
                      {admissionFeedback[admission.id] && (
                        <div className={admissionFeedback[admission.id].type === 'error' ? 'auth-error' : 'auth-message'} role={admissionFeedback[admission.id].type === 'error' ? 'alert' : 'status'}>
                          {admissionFeedback[admission.id].text}
                        </div>
                      )}
                      <div className="pupil-form-actions">
                        <button className="primary" type="submit" disabled={savingAdmission}>{savingAdmission ? 'Desant…' : 'Desar dades del procés d’admissió'}</button>
                      </div>
                    </form>
                    <div className="admission-form">
                      <div className="pupil-admissions-heading">
                        <h5>Entrevista i historial de seguiment</h5>
                        {interviews.some(item => item.admission_id === admission.id)
                          ? <button className="secondary" type="button" onClick={() => { setShowUpdateFormFor(showUpdateFormFor === interviews.find(item => item.admission_id === admission.id)?.id ? null : interviews.find(item => item.admission_id === admission.id)?.id || null); setNewInterviewNote(''); }}><Plus size={14} /> Afegir anotació</button>
                          : <button className="secondary" type="button" onClick={() => { resetInterviewForm(); setInterviewPrimary(true); setShowInterviewFormFor(admission.id); }}><Plus size={14} /> Registrar entrevista inicial</button>}
                      </div>
                      {interviewsLoading ? <p className="pupils-status">Carregant historial…</p> : interviews.filter(item => item.admission_id === admission.id).length === 0
                        ? <p className="pupils-status">Encara no hi ha cap entrevista inicial registrada per a aquest procés.</p>
                        : interviews.filter(item => item.admission_id === admission.id).map(interview => (
                          <div className="pupil-admission-item" key={interview.id}>
                            <div><small>Entrevista inicial</small><b>{interview.interview_date ? new Date(interview.interview_date).toLocaleString('ca-ES') : 'Data pendent'}</b></div>
                            <div><small>Entrevistador/a</small><b>{interview.interviewer || 'No indicat'}</b></div>
                            <div><small>Estat</small><b>{interview.interview_status || 'No fet'}</b></div>
                            {interview.observations && <div className="interview-observations" style={{ gridColumn: '1 / -1' }}><small>Observacions inicials</small><p>{interview.observations}</p></div>}
                            <div style={{ gridColumn: '1 / -1' }}>
                              <h5>Historial d’anotacions</h5>
                              {interviewUpdates.filter(update => update.interview_id === interview.id).length === 0
                                ? <p className="pupils-status">Encara no hi ha anotacions de seguiment.</p>
                                : <ol className="interview-update-history" style={{ paddingLeft: '22px', margin: '8px 0' }}>
                                  {interviewUpdates.filter(update => update.interview_id === interview.id).map(update => (
                                    <li key={update.id} style={{ marginBottom: '12px' }}>
                                      <b>{new Date(update.created_at).toLocaleString('ca-ES')}</b>
                                      <small style={{ display: 'block', color: 'var(--muted, #667085)' }}>{update.created_by ? 'Usuari autenticat' : 'Registre històric migrat'}</small>
                                      <p style={{ whiteSpace: 'pre-wrap', margin: '4px 0' }}>{update.note}</p>
                                    </li>
                                  ))}
                                </ol>}
                            </div>
                            {showUpdateFormFor === interview.id && (
                              <form className="pupil-form guardian-form" style={{ gridColumn: '1 / -1' }} onSubmit={event => void handleCreateInterviewUpdate(event, interview.id)}>
                                <label className="pupil-notes-field">Nova anotació de seguiment
                                  <textarea rows={4} maxLength={10000} required value={newInterviewNote} onChange={event => setNewInterviewNote(event.target.value)} placeholder="Escriu l’actualització de l’entrevista…" />
                                </label>
                                <p className="pupils-status">La data, l’hora i l’usuari es registraran automàticament.</p>
                                <div className="pupil-form-actions">
                                  <button className="secondary" type="button" onClick={() => { setShowUpdateFormFor(null); setNewInterviewNote(''); }}>Cancel·lar</button>
                                  <button className="primary" type="submit" disabled={savingInterviewUpdate || !newInterviewNote.trim()}>{savingInterviewUpdate ? 'Desant…' : 'Desar anotació'}</button>
                                </div>
                              </form>
                            )}
                          </div>
                        ))}
                      {showInterviewFormFor === admission.id && (
                        <form className="pupil-form guardian-form" onSubmit={event => void handleCreateInterview(event, admission.id)}>
                          <h5>Entrevista inicial</h5>
                          <div className="pupil-form-grid">
                            <label>Data i hora
                              <input type="datetime-local" value={interviewDate} onChange={event => setInterviewDate(event.target.value)} />
                            </label>
                            <label>Entrevistador/a
                              <input maxLength={150} value={interviewer} onChange={event => setInterviewer(event.target.value)} />
                            </label>
                            <label className="pupil-notes-field">Observacions inicials
                              <textarea rows={4} maxLength={10000} value={interviewObservations} onChange={event => setInterviewObservations(event.target.value)} />
                            </label>
                          </div>
                          {interviewFormError && <div className="auth-error" role="alert">{interviewFormError}</div>}
                          <div className="pupil-form-actions">
                            <button className="secondary" type="button" onClick={resetInterviewForm}>Cancel·lar</button>
                            <button className="primary" type="submit" disabled={savingInterview}>{savingInterview ? 'Desant…' : 'Desar entrevista inicial'}</button>
                          </div>
                        </form>
                      )}
                    </div>
                    <div className="activities-panel">
                      <div className="pupil-admissions-heading">
                        <h5>Actuacions i seguiments pendents</h5>
                        <button
                          className="secondary"
                          type="button"
                          onClick={() => {
                            const nextOpen = showActivityFormFor === admission.id ? null : admission.id;
                            setShowActivityFormFor(nextOpen);
                            setActivityFormError('');
                            if (nextOpen) {
                              setActivityType('Trucada');
                              setActivityDescription('');
                              setActivityDate(toDateTimeLocalValue());
                              setActivityPending(true);
                            }
                          }}
                        >
                          {showActivityFormFor === admission.id ? <X size={14} /> : <Plus size={14} />}{' '}
                          {showActivityFormFor === admission.id ? 'Tancar formulari' : 'Nova actuació'}
                        </button>
                      </div>
                      {showActivityFormFor === admission.id && (
                        <form className="pupil-form guardian-form" onSubmit={event => void handleCreateActivity(event, admission.id)}>
                          <div className="pupil-form-grid">
                            <label>Tipus d’actuació
                              <select value={activityType} onChange={event => setActivityType(event.target.value)}>
                                <option value="Trucada">Trucada</option>
                                <option value="Correu electrònic">Correu electrònic</option>
                                <option value="Reunió">Reunió</option>
                                <option value="Documentació">Documentació</option>
                                <option value="Tasques pendents">Tasques pendents</option>
                                <option value="Altres">Altres</option>
                              </select>
                            </label>
                            <label>Data i hora
                              <input type="datetime-local" value={activityDate} onChange={event => setActivityDate(event.target.value)} />
                            </label>
                            <label className="activity-description">Descripció *
                              <textarea rows={3} maxLength={2000} required value={activityDescription} onChange={event => setActivityDescription(event.target.value)} placeholder="Descriu l’actuació o tasca de seguiment…" />
                            </label>
                          </div>
                          <label className="guardian-primary-check">
                            <input type="checkbox" checked={activityPending} onChange={event => setActivityPending(event.target.checked)} />
                            Marcar com a seguiment pendent (apareixerà al Tauler)
                          </label>
                          {activityFormError && <div className="auth-error" role="alert">{activityFormError}</div>}
                          <div className="pupil-form-actions">
                            <button className="secondary" type="button" onClick={() => { setShowActivityFormFor(null); setActivityFormError(''); }}>Cancel·lar</button>
                            <button className="primary" type="submit" disabled={savingActivity}>{savingActivity ? 'Desant…' : 'Desar actuació'}</button>
                          </div>
                        </form>
                      )}
                      {activitiesError && <div className="auth-error" role="alert">{activitiesError}</div>}
                      {activitiesLoading ? (
                        <p className="pupils-status">Carregant actuacions…</p>
                      ) : activities.filter(act => act.admission_id === admission.id).length === 0 ? (
                        <p className="pupils-status">Encara no hi ha actuacions registrades en aquest expedient.</p>
                      ) : (
                        <div className="activity-timeline">
                          {activities.filter(act => act.admission_id === admission.id).map(activity => (
                            <div className={`activity-entry${activity.completed ? '' : ' is-pending'}`} key={activity.id}>
                              <span className="activity-entry-marker" aria-hidden="true" />
                              <div className="activity-entry-content">
                                <div className="activity-entry-heading">
                                  <div>
                                    <b>{activity.activity_type}</b>
                                    <small>{activity.activity_date ? new Date(activity.activity_date).toLocaleString('ca-ES') : 'Sense data indicada'}</small>
                                  </div>
                                  <span className={`activity-status ${activity.completed ? 'done' : 'pending'}`}>
                                    {activity.completed ? 'Completada' : 'Pendent'}
                                  </span>
                                </div>
                                {editingActivityId === activity.id ? (
                                  <form className="pupil-form guardian-form" style={{ marginTop: 10 }} onSubmit={event => void handleUpdateActivity(event, activity.id)}>
                                    <div className="pupil-form-grid">
                                      <label>Tipus d’actuació
                                        <select value={editActivityType} onChange={event => setEditActivityType(event.target.value)}>
                                          <option value="Trucada">Trucada</option>
                                          <option value="Correu electrònic">Correu electrònic</option>
                                          <option value="Reunió">Reunió</option>
                                          <option value="Documentació">Documentació</option>
                                          <option value="Tasques pendents">Tasques pendents</option>
                                          <option value="Altres">Altres</option>
                                        </select>
                                      </label>
                                      <label>Data i hora
                                        <input type="datetime-local" value={editActivityDate} onChange={event => setEditActivityDate(event.target.value)} />
                                      </label>
                                      <label className="activity-description">Descripció *
                                        <textarea rows={3} maxLength={2000} required value={editActivityDescription} onChange={event => setEditActivityDescription(event.target.value)} />
                                      </label>
                                    </div>
                                    <label className="guardian-primary-check">
                                      <input type="checkbox" checked={editActivityCompleted} onChange={event => setEditActivityCompleted(event.target.checked)} />
                                      Actuació completada
                                    </label>
                                    <div className="pupil-form-actions">
                                      <button className="secondary" type="button" onClick={() => setEditingActivityId(null)}>Cancel·lar</button>
                                      <button className="primary" type="submit" disabled={savingActivityEdit}>{savingActivityEdit ? 'Desant…' : 'Desar canvis'}</button>
                                    </div>
                                  </form>
                                ) : (
                                  <>
                                    {activity.description && <p>{activity.description}</p>}
                                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                                      <button type="button" className="activity-toggle" style={{ marginTop: 0 }} onClick={() => void toggleActivityCompleted(activity)}>
                                        {activity.completed ? 'Tornar a marcar com a pendent' : 'Marcar com a completada'}
                                      </button>
                                      <button type="button" className="activity-toggle" style={{ marginTop: 0 }} onClick={() => startEditingActivity(activity)}>
                                        Editar
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            }
          </div>
          <div className="pupil-profile-footer">Cada procés d’admissió correspon a un curs sol·licitat. Dins de cada procés pots registrar una entrevista inicial, afegir anotacions de seguiment i gestionar actuacions pendents. Evita incloure-hi informació especialment sensible o innecessària.</div>
        </section>
      )}

      {!selectedPupil && (loading ? (
        <p className="pupils-status">Carregant alumnes…</p>
      ) : error ? (
        <div className="auth-error" role="alert">{error}</div>
      ) : filteredPupils.length === 0 ? (
        <div className="pupils-empty">
          <Users size={28} />
          <b>{pupils.length === 0 ? 'Encara no hi ha alumnes registrats' : 'No s’han trobat alumnes'}</b>
          <p>{pupils.length === 0
            ? 'La taula pupils és buida. Pots crear un registre fictici per comprovar el funcionament del formulari.'
            : 'Prova de cercar amb un altre nom o cognom.'}</p>
        </div>
      ) : (
        <>
          <div className="pupils-table-wrap">
            <table className="pupils-table">
              <thead><tr><th>Nom i cognoms</th><th>Data de naixement</th><th>Escola actual</th></tr></thead>
              <tbody>
                {filteredPupils.map(pupil => (
                  <tr key={pupil.id}>
                    <td><button className="pupil-name-link" type="button" onClick={() => void openPupilProfile(pupil)}>{pupil.first_name} {pupil.last_name}</button></td>
                    <td>{pupil.birth_date ? new Date(pupil.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
                    <td>{pupil.current_school || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="pupils-count">{pluralize(filteredPupils.length, 'alumne', 'alumnes')}</div>
        </>
      ))}
    </section>
  );
}



type PreRegistrationRow = {
  admission_id: string;
  pupil_id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  course_name: string;
  stage: 'Infantil' | 'Primària' | 'ESO' | 'Altres';
  pre_registration_code: string | null;
  pre_registration_date: string | null;
  first_choice: string | null;
  second_choice: string | null;
  score: number | null;
  status: string;
};

function PreRegistrationSection({ onOpenPupil }: { onOpenPupil: (pupilId: string) => void }) {
  const [rows, setRows] = useState<PreRegistrationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');

  async function loadPreRegistrations() {
    if (!supabase) {
      setError('No hi ha connexió amb Supabase.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    const { data: activeYear, error: yearError } = await supabase
      .from('academic_years')
      .select('id, name')
      .eq('is_active', true)
      .maybeSingle();
    if (yearError) {
      setError('No s’ha pogut consultar el curs acadèmic actiu: ' + yearError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    let admissionsQuery = supabase
      .from('admissions')
      .select('id, pupil_id, course_offering_id, status, first_choice, second_choice, score, pre_registration_code, pre_registration_date, enrollment_date')
      .order('created_at', { ascending: false });
    if (activeYear?.id) admissionsQuery = admissionsQuery.eq('academic_year_id', activeYear.id);

    const { data: admissionRows, error: admissionsError } = await admissionsQuery;
    if (admissionsError) {
      setError('No s’han pogut consultar les preinscripcions: ' + admissionsError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const admissions = (admissionRows ?? []).filter(row => isPreRegistered(row));
    if (!admissions.length) {
      setRows([]);
      setLoading(false);
      return;
    }

    const pupilIds = [...new Set(admissions.map(row => row.pupil_id))];
    const offeringIds = [...new Set(admissions.map(row => row.course_offering_id).filter((id): id is string => Boolean(id)))];
    const [{ data: pupilRows, error: pupilsError }, { data: offeringRows, error: offeringsError }] = await Promise.all([
      supabase.from('pupils').select('id, first_name, last_name, birth_date').in('id', pupilIds),
      offeringIds.length
        ? supabase.from('course_offerings').select('id, course_name, stage').in('id', offeringIds)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    if (pupilsError || offeringsError) {
      setError('No s’han pogut carregar les dades dels alumnes o dels cursos: ' + (pupilsError?.message || offeringsError?.message));
      setRows([]);
      setLoading(false);
      return;
    }

    const pupilsById = new Map((pupilRows ?? []).map(pupil => [pupil.id, pupil]));
    const coursesById = new Map<string, { id: string; course_name: string; stage: string }>(
      (offeringRows ?? []).map((course: { id: string; course_name: string; stage: string }) => [course.id, course] as const)
    );
    const mapped: PreRegistrationRow[] = admissions.flatMap(admission => {
      const pupil = pupilsById.get(admission.pupil_id);
      if (!pupil) return [];
      const offering = admission.course_offering_id ? coursesById.get(admission.course_offering_id) : null;
      const courseName = offering?.course_name || admission.first_choice || '—';
      const normalizedCourse = String(courseName).trim().toLocaleUpperCase('ca');
      const stage: PreRegistrationRow['stage'] = normalizedCourse.startsWith('I') ? 'Infantil' : normalizedCourse.startsWith('P') ? 'Primària' : normalizedCourse.startsWith('S') ? 'ESO' : 'Altres';
      return [{
        admission_id: admission.id,
        pupil_id: admission.pupil_id,
        first_name: pupil.first_name,
        last_name: pupil.last_name,
        birth_date: pupil.birth_date,
        course_name: courseName,
        stage,
        pre_registration_code: admission.pre_registration_code || null,
        pre_registration_date: admission.pre_registration_date || null,
        first_choice: admission.first_choice,
        second_choice: admission.second_choice,
        score: admission.score,
        status: admission.status,
      }];
    });
    mapped.sort((a, b) => `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, 'ca'));
    setRows(mapped);
    setLoading(false);
  }

  useEffect(() => { void loadPreRegistrations(); }, []);

  const stageOptions = ['Infantil', 'Primària', 'ESO'];
  const coursesForStage = [...new Set(rows.filter(row => !stageFilter || row.stage === stageFilter).map(row => row.course_name).filter(course => course && course !== '—'))].sort((a, b) => a.localeCompare(b, 'ca'));
  const normalizedSearch = search.trim().toLocaleLowerCase('ca');
  const filteredRows = rows.filter(row => {
    const matchesStage = !stageFilter || row.stage === stageFilter;
    const matchesCourse = !courseFilter || row.course_name === courseFilter;
    const matchesSearch = !normalizedSearch || `${row.first_name} ${row.last_name} ${row.pre_registration_code || ''}`.toLocaleLowerCase('ca').includes(normalizedSearch);
    return matchesStage && matchesCourse && matchesSearch;
  });

  return <section className="card">
    <div className="pupils-toolbar">
      <div>
        <h3>Alumnes amb preinscripció formalitzada</h3>
        <p>Inclou tots els expedients del curs actiu amb codi de preinscripció, data registrada o estat de preinscripció/matrícula.</p>
      </div>
      <button className="secondary" type="button" onClick={() => void loadPreRegistrations()} disabled={loading}>Actualitzar</button>
    </div>
    <div className="prereg-filters">
      <input aria-label="Cerca per nom o codi" placeholder="Cerca per nom o codi…" value={search} onChange={event => setSearch(event.target.value)} />
      <select aria-label="Filtra per etapa" value={stageFilter} onChange={event => { setStageFilter(event.target.value); setCourseFilter(''); }}>
        <option value="">Totes les etapes</option>
        {stageOptions.map(stage => <option key={stage} value={stage}>{stage}</option>)}
      </select>
      <select aria-label="Filtra per curs" value={courseFilter} onChange={event => setCourseFilter(event.target.value)} disabled={!stageFilter}>
        <option value="">{stageFilter ? 'Tots els cursos de l’etapa' : 'Selecciona una etapa'}</option>
        {coursesForStage.map(course => <option key={course} value={course}>{course}</option>)}
      </select>
      <span className="prereg-count">{filteredRows.length} de {pluralize(rows.length, 'alumne', 'alumnes')}</span>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {loading ? <p className="pupils-status">Carregant preinscripcions…</p> : filteredRows.length === 0 ? (
      <div className="pupils-empty">
        <ClipboardList size={28} />
        <b>{rows.length === 0 ? 'Encara no hi ha preinscripcions oficials' : 'No s’han trobat resultats'}</b>
        <p>{rows.length === 0 ? 'Quan informis el codi, la data o l’estat de preinscripció a la fitxa de l’alumne, apareixerà automàticament en aquesta llista.' : 'Canvia el text de cerca, l’etapa o el curs seleccionat.'}</p>
      </div>
    ) : (
      <div className="pupils-table-wrap">
        <table className="pupils-table">
          <thead><tr><th>Alumne/a</th><th>Data de naixement</th><th>Curs</th><th>Codi preinscripció</th><th>Data preinscripció</th><th>1a opció</th><th>2a opció</th><th>Puntuació</th><th>Estat</th></tr></thead>
          <tbody>{filteredRows.map(row => <tr key={row.admission_id}>
            <td><button className="pupil-name-link" type="button" onClick={() => onOpenPupil(row.pupil_id)}>{row.first_name} {row.last_name}</button></td>
            <td>{row.birth_date ? new Date(row.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
            <td>{row.course_name}</td>
            <td>{row.pre_registration_code || 'Pendent de codi'}</td>
            <td>{row.pre_registration_date ? new Date(row.pre_registration_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
            <td>{row.first_choice || '—'}</td>
            <td>{row.second_choice || '—'}</td>
            <td>{row.score ?? '—'}</td>
            <td>{row.status || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    )}
  </section>;
}

type PlaceOffer = {
  id: string;
  academic_year_id: string;
  course_offering_id: string;
  places_a: number;
  places_b: number;
  places_ordinary: number;
};

type PlaceAdmission = {
  id: string;
  pupil_id: string;
  course_offering_id: string | null;
  status: string;
  place_type: string | null;
  pre_registration_code: string | null;
  pre_registration_date: string | null;
  enrollment_date: string | null;
};

type PlacePupil = { id: string; first_name: string; last_name: string; birth_date: string | null; current_school: string | null };

type GlobalInterviewRow = {
  id: string;
  admission_id: string;
  interview_id: string | null;
  pupil_id: string;
  interview_date: string | null;
  interviewer: string | null;
  interview_status: 'No fet' | 'Fet';
  pupil_name: string;
  course_name: string;
  stage: string;
  academic_year: string;
  admission_status: string;
  place_type: string | null;
  has_interview: boolean;
};

function InterviewsSection({ onOpenPupil, role, focusSearchSignal }: { onOpenPupil: (pupilId: string, notice?: string) => void; role: string; focusSearchSignal?: number }) {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<GlobalInterviewRow[]>([]);
  const [stageFilter, setStageFilter] = useState('Totes');
  const [courseFilter, setCourseFilter] = useState('Tots');
  const [statusFilter, setStatusFilter] = useState('Tots');
  const [placeFilter, setPlaceFilter] = useState('Tots');
  const [interviewerFilter, setInterviewerFilter] = useState('Tots');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [deletingPupilId, setDeletingPupilId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [pupilOptions, setPupilOptions] = useState<Array<{ id: string; first_name: string; last_name: string; birth_date: string | null; current_school: string | null; family_id: string | null }>>([]);
  const [familyOptions, setFamilyOptions] = useState<Array<{ id: string; family_name: string }>>([]);

  useEffect(() => { void load(); void loadNewAdmissionCatalog(); void loadPupilAndFamilyOptions(); }, []);
  useEffect(() => {
    if (focusSearchSignal && searchInputRef.current) {
      searchInputRef.current.focus();
      searchInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [focusSearchSignal]);

  async function loadPupilAndFamilyOptions() {
    if (!supabase) return;
    const [pupilsRes, familiesRes] = await Promise.all([
      supabase.from('pupils').select('id, first_name, last_name, birth_date, current_school, family_id').order('last_name', { ascending: true }).limit(2000),
      supabase.from('families').select('id, family_name').order('family_name', { ascending: true }).limit(2000),
    ]);
    if (pupilsRes.error) { setError('No s’ha pogut carregar el llistat d’alumnes: ' + pupilsRes.error.message); return; }
    if (familiesRes.error) { setError('No s’ha pogut carregar el llistat de famílies: ' + familiesRes.error.message); return; }
    setPupilOptions((pupilsRes.data || []) as any);
    setFamilyOptions((familiesRes.data || []) as any);
  }

  async function loadNewAdmissionCatalog() {
    if (!supabase) return;
    const { data, error: yearError } = await supabase
      .from('academic_years').select('id, name, is_active')
      .order('start_date', { ascending: false });
    if (yearError) { setError('No s’han pogut carregar els cursos acadèmics: ' + yearError.message); return; }
    setAcademicYears((data ?? []) as AcademicYearOption[]);
  }

  async function load() {
    if (!supabase) { setError('No hi ha connexió amb Supabase.'); setLoading(false); return; }
    setLoading(true); setError('');
    const { data: admissionRows, error: admissionError } = await supabase
      .from('admissions')
      .select('id, pupil_id, course_offering_id, academic_year_id, status, place_type')
      .order('created_at', { ascending: false });
    if (admissionError) { setError('No s’han pogut consultar els expedients: ' + admissionError.message); setRows([]); setLoading(false); return; }
    const admissions = admissionRows ?? [];
    if (!admissions.length) { setRows([]); setLoading(false); return; }

    const admissionIds = admissions.map(item => item.id);
    const pupilIds = [...new Set(admissions.map(item => item.pupil_id).filter(Boolean))];
    const offeringIds = [...new Set(admissions.map(item => item.course_offering_id).filter(Boolean))];
    const yearIds = [...new Set(admissions.map(item => item.academic_year_id).filter(Boolean))];
    const [interviewsRes, pupilsRes, offeringsRes, yearsRes] = await Promise.all([
      supabase.from('interviews').select('id, admission_id, interview_date, interviewer, interview_status')
        .in('admission_id', admissionIds).eq('is_primary', true),
      pupilIds.length ? supabase.from('pupils').select('id, first_name, last_name').in('id', pupilIds) : Promise.resolve({ data: [], error: null } as any),
      offeringIds.length ? supabase.from('course_offerings').select('id, course_name, stage').in('id', offeringIds) : Promise.resolve({ data: [], error: null } as any),
      yearIds.length ? supabase.from('academic_years').select('id, name').in('id', yearIds) : Promise.resolve({ data: [], error: null } as any),
    ]);
    const lookupError = interviewsRes.error || pupilsRes.error || offeringsRes.error || yearsRes.error;
    if (lookupError) { setError('No s’han pogut completar les dades del llistat: ' + lookupError.message); setRows([]); setLoading(false); return; }

    const interviewMap = new Map<string, any>(
      (interviewsRes.data ?? []).map((item: any) => [String(item.admission_id), item] as [string, any])
    );
    const pupilMap = new Map<string, string>(
      (pupilsRes.data ?? []).map((item: any) => [String(item.id), `${item.first_name ?? ''} ${item.last_name ?? ''}`.trim()] as [string, string])
    );
    const offeringMap = new Map<string, { course_name: string; stage: string }>(
      (offeringsRes.data ?? []).map((item: any) => [String(item.id), { course_name: String(item.course_name ?? ''), stage: String(item.stage ?? '—') }] as [string, { course_name: string; stage: string }])
    );
    const yearMap = new Map<string, string>(
      (yearsRes.data ?? []).map((item: any) => [String(item.id), String(item.name ?? '')] as [string, string])
    );
    const mapped: GlobalInterviewRow[] = admissions.flatMap((admission: any): GlobalInterviewRow[] => {
      if (!admission.pupil_id) return [];
      const interview: any = interviewMap.get(String(admission.id));
      const offering = offeringMap.get(String(admission.course_offering_id));
      return [{
        id: admission.id, admission_id: admission.id, interview_id: interview?.id || null,
        pupil_id: admission.pupil_id, interview_date: interview?.interview_date || null,
        interviewer: interview?.interviewer || null,
        interview_status: interview?.interview_status || 'No fet',
        pupil_name: pupilMap.get(String(admission.pupil_id)) || 'Alumne no trobat',
        course_name: offering?.course_name || 'Curs no especificat',
        stage: offering?.stage || '—',
        academic_year: yearMap.get(String(admission.academic_year_id)) || '—',
        admission_status: admission.status || '—', place_type: admission.place_type || null,
        has_interview: Boolean(interview),
      }];
    });
    mapped.sort((a, b) => (b.interview_date ? new Date(b.interview_date).getTime() : 0) - (a.interview_date ? new Date(a.interview_date).getTime() : 0));
    setRows(mapped); setLoading(false);
  }

  async function deleteCompletePupilRecord(row: GlobalInterviewRow) {
    if (!supabase || role !== 'admin' || deletingPupilId) return;
    const pupilName = row.pupil_name;
    const confirmed = window.confirm(
      `ATENCIÓ: eliminaràs definitivament tot el registre de ${pupilName}.\n\n` +
      `S'eliminaran tots els seus expedients, entrevistes, anotacions, activitats, comunicacions individuals i vinculacions familiars. ` +
      `La família i els tutors només s'eliminaran si no són compartits amb cap germà o germana.\n\nAquesta acció no es pot desfer. Vols continuar?`
    );
    if (!confirmed) return;

    setDeletingPupilId(row.pupil_id);
    setError('');
    setNotice('');
    const db = supabase;
    const ensure = (error: any, context: string) => {
      if (error) throw new Error(`${context}: ${error.message || 'Error desconegut'}`);
    };
    try {
      // Intenta primer el borrat atòmic transaccional via RPC de PostgreSQL (si la migració està aplicada).
      const { data: rpcData, error: rpcError } = await db.rpc('delete_pupil_complete', { p_pupil_id: row.pupil_id });
      const rpcMissing = rpcError && (rpcError.code === 'PGRST202' || String(rpcError.message || '').toLowerCase().includes('could not find the function'));
      if (!rpcError) {
        const storagePaths: string[] = Array.isArray(rpcData?.storage_paths) ? rpcData.storage_paths.filter(Boolean) : [];
        if (storagePaths.length) {
          const storageDelete = await db.storage.from('communication-attachments').remove(storagePaths);
          ensure(storageDelete.error, 'El registre s’ha eliminat, però no s’han pogut esborrar tots els fitxers adjunts de Storage');
        }
        const sharedFamily = Boolean(rpcData?.family_preserved);
        setNotice(`S’ha eliminat completament el registre de ${pupilName}. ${sharedFamily ? 'La família compartida amb germans i les dades familiars associades s’han conservat.' : 'També s’ha eliminat la fitxa familiar perquè no tenia altres germans vinculats.'}`);
        await load();
        return;
      }
      if (!rpcMissing) {
        throw new Error(rpcError.message || 'Error executant el borrat transaccional.');
      }

      // Fallback temporal compatible abans d'aplicar la migració SQL delete_pupil_complete.
      // Recarrega les relacions directament de la base de dades abans d'esborrar.
      const [pupilRes, admissionsRes, linksRes] = await Promise.all([
        db.from('pupils').select('id, family_id').eq('id', row.pupil_id).maybeSingle(),
        db.from('admissions').select('id').eq('pupil_id', row.pupil_id),
        db.from('pupil_guardians').select('guardian_id').eq('pupil_id', row.pupil_id),
      ]);
      ensure(pupilRes.error, 'No s’ha pogut consultar l’alumne');
      ensure(admissionsRes.error, 'No s’han pogut consultar els expedients');
      ensure(linksRes.error, 'No s’han pogut consultar els contactes familiars');
      if (!pupilRes.data) throw new Error('L’alumne ja no existeix o no és accessible. Actualitza el llistat.');

      const admissionIds = (admissionsRes.data || []).map((item: any) => String(item.id));
      const guardianIds = [...new Set((linksRes.data || []).map((item: any) => String(item.guardian_id)))];
      const familyId = pupilRes.data.family_id ? String(pupilRes.data.family_id) : null;

      // Determina si la família és compartida amb germans abans d'eliminar cap dada familiar.
      let siblingIds: string[] = [];
      if (familyId) {
        const siblingsRes = await db.from('pupils').select('id').eq('family_id', familyId).neq('id', row.pupil_id);
        ensure(siblingsRes.error, 'No s’ha pogut comprovar si hi ha germans vinculats a la família');
        siblingIds = (siblingsRes.data || []).map((item: any) => String(item.id));
      }

      // Entrevistes i anotacions associades als expedients de l'alumne.
      if (admissionIds.length) {
        const interviewsRes = await db.from('interviews').select('id').in('admission_id', admissionIds);
        ensure(interviewsRes.error, 'No s’han pogut consultar les entrevistes');
        const interviewIds = (interviewsRes.data || []).map((item: any) => String(item.id));
        if (interviewIds.length) {
          const updatesDelete = await db.from('interview_updates').delete().in('interview_id', interviewIds);
          ensure(updatesDelete.error, 'No s’han pogut eliminar les anotacions de les entrevistes');
        }
        const interviewsDelete = await db.from('interviews').delete().in('admission_id', admissionIds);
        ensure(interviewsDelete.error, 'No s’han pogut eliminar les entrevistes');
        const activitiesDelete = await db.from('activities').delete().in('admission_id', admissionIds);
        ensure(activitiesDelete.error, 'No s’han pogut eliminar les activitats');
      }

      // Comunicacions individuals vinculades a aquest alumne o als seus expedients.
      const communicationIdSet = new Set<string>();
      const pupilCommunications = await db.from('communications').select('id').eq('pupil_id', row.pupil_id);
      ensure(pupilCommunications.error, 'No s’han pogut consultar les comunicacions de l’alumne');
      (pupilCommunications.data || []).forEach((item: any) => communicationIdSet.add(String(item.id)));
      if (admissionIds.length) {
        const admissionCommunications = await db.from('communications').select('id').in('admission_id', admissionIds);
        ensure(admissionCommunications.error, 'No s’han pogut consultar les comunicacions dels expedients');
        (admissionCommunications.data || []).forEach((item: any) => communicationIdSet.add(String(item.id)));
      }
      const recipientByPupil = await db.from('communication_recipients').delete().eq('pupil_id', row.pupil_id);
      ensure(recipientByPupil.error, 'No s’han pogut eliminar els destinataris de les comunicacions');
      if (admissionIds.length) {
        const recipientByAdmission = await db.from('communication_recipients').delete().in('admission_id', admissionIds);
        ensure(recipientByAdmission.error, 'No s’han pogut eliminar els destinataris dels expedients');
      }
      const communicationIds = [...communicationIdSet];
      if (communicationIds.length) {
        const attachmentsRes = await db.from('communication_attachments').select('storage_path').in('communication_id', communicationIds);
        ensure(attachmentsRes.error, 'No s’han pogut consultar els documents adjunts');
        const storagePaths = (attachmentsRes.data || []).map((item: any) => String(item.storage_path)).filter(Boolean);
        if (storagePaths.length) {
          const storageDelete = await db.storage.from('communication-attachments').remove(storagePaths);
          ensure(storageDelete.error, 'No s’han pogut eliminar els fitxers adjunts de Storage');
        }
        const attachmentDelete = await db.from('communication_attachments').delete().in('communication_id', communicationIds);
        ensure(attachmentDelete.error, 'No s’han pogut eliminar els registres dels documents adjunts');
        const communicationDelete = await db.from('communications').delete().in('id', communicationIds);
        ensure(communicationDelete.error, 'No s’han pogut eliminar les comunicacions individuals');
      }

      // Elimina tots els expedients del pupil.
      if (admissionIds.length) {
        const admissionDelete = await db.from('admissions').delete().in('id', admissionIds);
        ensure(admissionDelete.error, 'No s’han pogut eliminar els expedients');
      }

      // Desvincula tutors. Només elimina un tutor si cap altre alumne el té vinculat.
      const pupilLinksDelete = await db.from('pupil_guardians').delete().eq('pupil_id', row.pupil_id);
      ensure(pupilLinksDelete.error, 'No s’han pogut eliminar les vinculacions familiars de l’alumne');
      for (const guardianId of guardianIds) {
        const remainingGuardianLinks = await db.from('pupil_guardians').select('pupil_id').eq('guardian_id', guardianId).limit(1);
        ensure(remainingGuardianLinks.error, 'No s’ha pogut comprovar si un tutor és compartit amb altres alumnes');
        if (!remainingGuardianLinks.data?.length) {
          const guardianDelete = await db.from('guardians').delete().eq('id', guardianId);
          ensure(guardianDelete.error, 'No s’ha pogut eliminar un tutor sense altres alumnes vinculats');
        }
      }

      // Elimina la família només quan cap germà/ana en comparteix el registre.
      if (familyId && siblingIds.length === 0) {
        const familyGuardians = await db.from('guardians').select('id').eq('family_id', familyId);
        ensure(familyGuardians.error, 'No s’han pogut consultar els tutors de la família');
        const familyGuardianIds = (familyGuardians.data || []).map((item: any) => String(item.id));
        for (const guardianId of familyGuardianIds) {
          const remainingGuardianLinks = await db.from('pupil_guardians').select('pupil_id').eq('guardian_id', guardianId).limit(1);
          ensure(remainingGuardianLinks.error, 'No s’ha pogut comprovar l’ús compartit d’un tutor');
          if (!remainingGuardianLinks.data?.length) {
            const guardianDelete = await db.from('guardians').delete().eq('id', guardianId);
            ensure(guardianDelete.error, 'No s’ha pogut eliminar un tutor de la família');
          }
        }
        const familyDelete = await db.from('families').delete().eq('id', familyId);
        ensure(familyDelete.error, 'No s’ha pogut eliminar la fitxa familiar');
      }

      const pupilDelete = await db.from('pupils').delete().eq('id', row.pupil_id);
      ensure(pupilDelete.error, 'No s’ha pogut eliminar la fitxa de l’alumne');

      setNotice(`S’ha eliminat completament el registre de ${pupilName}. ${siblingIds.length ? 'La família compartida amb germans i les dades familiars associades s’han conservat.' : 'També s’ha eliminat la fitxa familiar perquè no tenia altres germans vinculats.'}`);
      await load();
    } catch (deleteError: any) {
      setError(`L’eliminació s’ha aturat abans de completar-se. ${deleteError?.message || 'Error desconegut'}. Revisa les dades abans de tornar-ho a intentar.`);
      await load();
    } finally {
      setDeletingPupilId(null);
    }
  }

  async function updateInterviewStatus(row: GlobalInterviewRow, nextStatus: 'No fet' | 'Fet') {
    if (!supabase) return;
    if (!row.interview_id) {
      setError('Encara no hi ha una entrevista inicial registrada. Obre la fitxa de l’alumne per crear-la.');
      return;
    }
    const previous = row.interview_status;
    setError('');
    setRows(current => current.map(item => item.id === row.id ? { ...item, interview_status: nextStatus } : item));
    const { data: updatedIvRows, error: updateError } = await supabase
      .from('interviews')
      .update({ interview_status: nextStatus })
      .eq('id', row.interview_id)
      .select('id');
    if (updateError || !updatedIvRows?.length) {
      setRows(current => current.map(item => item.id === row.id ? { ...item, interview_status: previous } : item));
      setError('No s’ha pogut desar l’estat de l’entrevista: ' + (updateError?.message || 'no tens permisos d’escriptura o no s’ha modificat cap registre.'));
    }
  }

  const stages = Array.from(new Set(rows.map(row => row.stage).filter(stage => stage && stage !== '—'))).sort((a, b) => a.localeCompare(b, 'ca'));
  const courses = Array.from(new Set(rows.filter(row => stageFilter === 'Totes' || row.stage === stageFilter).map(row => row.course_name))).sort((a, b) => a.localeCompare(b, 'ca'));
  const statuses = Array.from(new Set(rows.map(row => row.admission_status).filter(status => status && status !== '—'))).sort((a, b) => a.localeCompare(b, 'ca'));
  const interviewers = Array.from(new Set(rows.map(row => (row.interviewer || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ca'));
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('ca');
  const filtered = rows.filter(row => (!normalizedSearch || row.pupil_name.toLocaleLowerCase('ca').includes(normalizedSearch) || (row.interviewer || '').toLocaleLowerCase('ca').includes(normalizedSearch)) &&
    (stageFilter === 'Totes' || row.stage === stageFilter) && (courseFilter === 'Tots' || row.course_name === courseFilter) &&
    (statusFilter === 'Tots' || row.admission_status === statusFilter) && (placeFilter === 'Tots' || row.place_type === placeFilter) &&
    (interviewerFilter === 'Tots' || (row.interviewer || '').trim() === interviewerFilter));
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const interviewRegistered = filtered.filter(row => row.has_interview);
  const pendingCount = filtered.filter(row => !row.has_interview || row.interview_status !== 'Fet').length;

  if (showNewForm) {
    return (
      <section className="global-interviews">
        <CompleteInterviewForm
          academicYears={academicYears}
          pupilOptions={pupilOptions}
          familyOptions={familyOptions}
          admissionStatuses={admissionStatuses}
          onCancel={() => setShowNewForm(false)}
          onCreated={async ({ pupilId, message }) => {
            setShowNewForm(false);
            setCurrentPage(1);
            await Promise.all([load(), loadPupilAndFamilyOptions()]);
            onOpenPupil(pupilId, message);
          }}
        />
      </section>
    );
  }

  return <section className="global-interviews">
    <div className="interviews-header">
      <div><h3>Seguiment global d’expedients i entrevistes</h3><p>Una fila per cada expedient d’admissió. Obre la fitxa de l’alumne per consultar les dades familiars i l’historial de seguiment.</p></div>
      <button className="primary" type="button" onClick={() => { setShowNewForm(true); setError(''); setNotice(''); void loadPupilAndFamilyOptions(); }}>
        <Plus size={16} /> Nova entrevista
      </button>
    </div>
    <div className="interviews-filters">
      <label className="course-filter">Cerca alumne o entrevistador/a
        <input ref={searchInputRef} type="search" value={searchTerm} onChange={event => { setSearchTerm(event.target.value); setCurrentPage(1); }} placeholder="Escriu per cercar..." />
      </label>
      <label className="course-filter">Filtra per etapa
        <select value={stageFilter} onChange={event => { setStageFilter(event.target.value); setCourseFilter('Tots'); setCurrentPage(1); }}><option value="Totes">Totes les etapes</option>{stages.map(stage => <option key={stage} value={stage}>{stage}</option>)}</select>
      </label>
      <label className="course-filter">Filtra per curs
        <select value={courseFilter} onChange={event => { setCourseFilter(event.target.value); setCurrentPage(1); }}><option value="Tots">Tots els cursos</option>{courses.map(course => <option key={course} value={course}>{course}</option>)}</select>
      </label>
      <label className="course-filter">Filtra per estat del procés
        <select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setCurrentPage(1); }}><option value="Tots">Tots els estats</option>{statuses.map(status => <option key={status} value={status}>{status}</option>)}</select>
      </label>
      <label className="course-filter">Filtra per tipus de plaça
        <select value={placeFilter} onChange={event => { setPlaceFilter(event.target.value); setCurrentPage(1); }}><option value="Tots">Tots els tipus</option><option value="A">Tipus A</option><option value="B">Tipus B</option><option value="ORDINARIA">Ordinària</option></select>
      </label>
      <label className="course-filter">Entrevistador/a
        <select value={interviewerFilter} onChange={event => { setInterviewerFilter(event.target.value); setCurrentPage(1); }}><option value="Tots">Tots els entrevistadors</option>{interviewers.map(name => <option key={name} value={name}>{name}</option>)}</select>
      </label>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {notice && <div className="success-message" role="status">{notice}</div>}
    <div className="stats stats-six interview-stats">
      <section className="card"><small>Expedients registrats</small><h2>{filtered.length}</h2></section>
      <section className="card"><small>Expedients I3</small><h2>{filtered.filter(row => row.course_name.trim().toLocaleUpperCase('ca') === 'I3').length}</h2></section>
      <section className="card"><small>Expedients primària</small><h2>{filtered.filter(row => row.stage.trim().toLocaleLowerCase('ca').startsWith('prim') || /^P\d/i.test(row.course_name.trim())).length}</h2></section>
      <section className="card"><small>Expedients S1</small><h2>{filtered.filter(row => row.course_name.trim().toLocaleUpperCase('ca') === 'S1').length}</h2></section>
      <section className="card"><small>Entrevistes fetes</small><h2>{interviewRegistered.filter(row => row.interview_status === 'Fet').length}</h2></section>
      <section className="card"><small>Entrevistes pendents</small><h2>{pendingCount}</h2></section>
    </div>
    {loading ? <p className="pupils-status">Carregant expedients…</p> : filtered.length === 0 ? <div className="pupils-empty"><b>No hi ha expedients per mostrar</b><p>Utilitza «Nova entrevista» per donar d’alta un alumne i el seu primer expedient.</p></div> : <>
      <div className="pupils-table-wrap"><table className="pupils-table global-interviews-table">
        <thead><tr><th>Data de l’entrevista</th><th>Alumne/a</th><th>Etapa</th><th>Curs</th><th>Any acadèmic</th><th>Entrevistador/a</th><th>Estat entrevista</th><th>Estat del procés</th><th>Plaça</th><th>Accions</th></tr></thead>
        <tbody>{paginatedRows.map(row => <tr key={row.id}>
          <td>{row.interview_date ? new Date(row.interview_date).toLocaleDateString('ca-ES') : 'Pendent de programar'}</td>
          <td><button className="pupil-name-link" type="button" onClick={() => onOpenPupil(row.pupil_id)}>{row.pupil_name}</button></td>
          <td>{row.stage}</td><td>{row.course_name}</td><td>{row.academic_year}</td><td>{row.interviewer || '—'}</td>
          <td>{row.has_interview
            ? <select aria-label={`Estat entrevista de ${row.pupil_name}`} value={row.interview_status} onChange={event => void updateInterviewStatus(row, event.target.value as 'No fet' | 'Fet')} className={`interview-status-select ${row.interview_status === 'Fet' ? 'is-done' : 'is-pending'}`}><option value="No fet">No fet</option><option value="Fet">Fet</option></select>
            : <span className="pupils-status">Sense entrevista inicial</span>}</td>
          <td>{row.admission_status}</td><td>{formatPlaceType(row.place_type)}</td>
          <td style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}><button type="button" className="secondary" onClick={() => onOpenPupil(row.pupil_id)}>Obrir fitxa</button>{role === 'admin' && <button type="button" className="secondary" disabled={deletingPupilId !== null} onClick={() => void deleteCompletePupilRecord(row)} style={{ borderColor: '#c62828', color: '#b42318' }}>{deletingPupilId === row.pupil_id ? 'Eliminant…' : 'Eliminar registre'}</button>}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="interviews-pagination" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '16px' }}>
        <span className="pupils-status">Mostrant {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} de {filtered.length} expedients</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><label className="course-filter">Registres per pàgina<select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setCurrentPage(1); }}><option value={10}>10</option><option value={25}>25</option><option value={50}>50</option></select></label>
          <button type="button" className="secondary" disabled={safePage <= 1} onClick={() => setCurrentPage(page => Math.max(1, page - 1))}>Anterior</button><span className="pupils-status">Pàgina {safePage} de {totalPages}</span><button type="button" className="secondary" disabled={safePage >= totalPages} onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}>Següent</button>
        </div>
      </div>
    </>}
  </section>;
}

function PlacesSection({ role }: { role: string }) {
  const [years, setYears] = useState<AcademicYearOption[]>([]);
  const [yearId, setYearId] = useState('');
  const [offerings, setOfferings] = useState<CourseOfferingOption[]>([]);
  const [offers, setOffers] = useState<PlaceOffer[]>([]);
  const [admissions, setAdmissions] = useState<PlaceAdmission[]>([]);
  const [pupils, setPupils] = useState<PlacePupil[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [editingCourse, setEditingCourse] = useState<string | null>(null);
  const [placesA, setPlacesA] = useState('0');
  const [placesB, setPlacesB] = useState('0');
  const [placesOrdinary, setPlacesOrdinary] = useState('0');
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const isAdmin = role === 'admin';

  async function loadData(requestedYearId?: string) {
    if (!supabase) { setError('No hi ha connexió amb Supabase.'); setLoading(false); return; }
    setLoading(true); setError(''); setMessage('');
    const { data: yearRows, error: yearError } = await supabase.from('academic_years')
      .select('id, name, is_active').order('start_date', { ascending: false });
    if (yearError) { setError('No s’han pogut carregar els cursos acadèmics: ' + yearError.message); setLoading(false); return; }
    const yearOptions = (yearRows ?? []) as AcademicYearOption[];
    setYears(yearOptions);
    const activeYear = yearOptions.find(y => y.is_active) || yearOptions[0];
    const currentYearId = requestedYearId && yearOptions.some(y => y.id === requestedYearId) ? requestedYearId : (yearId && yearOptions.some(y => y.id === yearId) ? yearId : (activeYear?.id || ''));
    setYearId(currentYearId);
    if (!currentYearId) { setOfferings([]); setOffers([]); setAdmissions([]); setPupils([]); setLoading(false); return; }

    const [{ data: offeringRows, error: offeringError }, { data: offerRows, error: offerError }, { data: admissionRows, error: admissionError }] = await Promise.all([
      supabase.from('course_offerings').select('id, academic_year_id, course_name, stage')
        .eq('academic_year_id', currentYearId).order('course_name', { ascending: true }),
      supabase.from('course_place_offers').select('id, academic_year_id, course_offering_id, places_a, places_b, places_ordinary')
        .eq('academic_year_id', currentYearId),
      supabase.from('admissions').select('id, pupil_id, course_offering_id, status, place_type, pre_registration_code, pre_registration_date, enrollment_date')
        .eq('academic_year_id', currentYearId)
    ]);
    if (offeringError || offerError || admissionError) {
      setError('No s’han pogut carregar les dades de places: ' + (offeringError?.message || offerError?.message || admissionError?.message));
      setLoading(false); return;
    }
    const admissionRowsTyped = (admissionRows ?? []) as PlaceAdmission[];
    const pupilIds = [...new Set(admissionRowsTyped.map(a => a.pupil_id))];
    let pupilRows: PlacePupil[] = [];
    if (pupilIds.length) {
      const { data, error: pupilError } = await supabase.from('pupils')
        .select('id, first_name, last_name, birth_date, current_school').in('id', pupilIds);
      if (pupilError) { setError('No s’han pogut carregar els alumnes dels expedients: ' + pupilError.message); setLoading(false); return; }
      pupilRows = (data ?? []) as PlacePupil[];
    }
    setOfferings((offeringRows ?? []) as CourseOfferingOption[]);
    setOffers((offerRows ?? []) as PlaceOffer[]);
    setAdmissions(admissionRowsTyped);
    setPupils(pupilRows);
    setLoading(false);
  }

  useEffect(() => { void loadData(); }, []);

  function countsFor(courseId: string) {
    const rows = admissions.filter(a => a.course_offering_id === courseId);
    const formal = rows.filter(a => isPreRegistered(a));
    return {
      open: rows.length - formal.length,
      pre: formal.length,
      enrolled: formal.filter(a => isEnrolled(a)).length,
      byType: {
        A: formal.filter(a => a.place_type === 'A').length,
        B: formal.filter(a => a.place_type === 'B').length,
        ORDINARIA: formal.filter(a => a.place_type === 'ORDINARIA').length,
      }
    };
  }

  async function updateAdmissionDate(admissionId: string, field: 'pre_registration_date' | 'enrollment_date', value: string) {
    if (!supabase) return;
    setError('');
    setMessage('');
    const nextValue = value || null;
    const { data: updatedDateRows, error: updateError } = await supabase
      .from('admissions')
      .update({ [field]: nextValue })
      .eq('id', admissionId)
      .select('id');
    if (updateError || !updatedDateRows?.length) {
      setError('No s’ha pogut desar la data de l’expedient: ' + (updateError?.message || 'no tens permisos d’escriptura o no s’ha modificat cap registre.'));
      return;
    }
    setAdmissions(current => current.map(item => item.id === admissionId ? { ...item, [field]: nextValue } : item));
    setMessage(field === 'pre_registration_date' ? 'Data de preinscripció actualitzada.' : 'Data de matrícula actualitzada.');
  }

  function startEdit(courseId: string) {
    const offer = offers.find(o => o.course_offering_id === courseId);
    setEditingCourse(courseId);
    setPlacesA(String(offer?.places_a ?? 0));
    setPlacesB(String(offer?.places_b ?? 0));
    setPlacesOrdinary(String(offer?.places_ordinary ?? 0));
    setError(''); setMessage('');
  }

  async function saveOffer(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !editingCourse) return;
    const a = Number(placesA), b = Number(placesB), ordinary = Number(placesOrdinary);
    if (![a,b,ordinary].every(n => Number.isInteger(n) && n >= 0)) { setError('Introdueix nombres enters iguals o superiors a zero.'); return; }
    const counts = countsFor(editingCourse);
    if (a < counts.byType.A || b < counts.byType.B || ordinary < counts.byType.ORDINARIA) {
      setError('No pots reduir una categoria per sota de les preinscripcions formalitzades que ja té assignades.');
      return;
    }
    setSaving(true); setError(''); setMessage('');
    const existing = offers.find(o => o.course_offering_id === editingCourse);
    const payload = { academic_year_id: yearId, course_offering_id: editingCourse, places_a: a, places_b: b, places_ordinary: ordinary };
    const result = existing
      ? await supabase.from('course_place_offers').update(payload).eq('id', existing.id).select('id')
      : await supabase.from('course_place_offers').insert(payload).select('id');
    if (result.error || !result.data?.length) {
      setError('No s’ha pogut desar l’oferta: ' + (result.error?.message || 'no tens permisos d’escriptura o no s’ha modificat cap registre.'));
      setSaving(false);
      return;
    }
    setEditingCourse(null); setMessage('Oferta de places desada. El canvi ha quedat registrat a l’historial.');
    await loadData(); setSaving(false);
  }

  async function convertUnusedPlaces(courseId: string) {
    if (!supabase || !isAdmin) return;
    const offer = offers.find(o => o.course_offering_id === courseId);
    if (!offer) { setError('Primer cal definir l’oferta de places d’aquest curs.'); return; }
    const counts = countsFor(courseId);
    const freeA = Math.max(0, offer.places_a - counts.byType.A);
    const freeB = Math.max(0, offer.places_b - counts.byType.B);
    const amount = freeA + freeB;
    if (amount === 0) { setMessage('No hi ha places A o B disponibles per convertir.'); return; }
    const course = offerings.find(o => o.id === courseId);
    const confirmed = window.confirm(`Convertir ${amount} places no ocupades (${freeA} A i ${freeB} B) a places ordinàries per a ${course?.course_name}? Aquesta operació quedarà registrada a l’historial.`);
    if (!confirmed) return;
    setSaving(true); setError(''); setMessage('');
    const { data: convertedRows, error: updateError } = await supabase.from('course_place_offers').update({
      places_a: offer.places_a - freeA,
      places_b: offer.places_b - freeB,
      places_ordinary: offer.places_ordinary + amount
    }).eq('id', offer.id).select('id');
    if (updateError || !convertedRows?.length) setError('No s’ha pogut convertir les places: ' + (updateError?.message || 'no tens permisos o no s’ha modificat cap registre.'));
    else setMessage(`Conversió registrada: ${amount} places passen a ordinàries.`);
    await loadData(); setSaving(false);
  }

  const selectedOffer = offerings.find(o => o.id === selectedCourse);
  const selectedAdmissions = admissions.filter(a => a.course_offering_id === selectedCourse);
  const pupilMap = new Map(pupils.map(p => [p.id, p]));
  const filteredAdmissions = selectedAdmissions.filter(a => {
    const p = pupilMap.get(a.pupil_id);
    const full = `${p?.first_name || ''} ${p?.last_name || ''}`.toLowerCase();
    return full.includes(search.toLowerCase()) || (a.status || '').toLowerCase().includes(search.toLowerCase());
  });
  const totalOffered = offers.reduce((sum, o) => sum + o.places_a + o.places_b + o.places_ordinary, 0);
  const totalFormal = admissions.filter(a => isPreRegistered(a)).length;
  const totalEnrolled = admissions.filter(a => isEnrolled(a)).length;

  return <section className="places-section">
    <div className="places-toolbar">
      <div><h3>Oferta de places i llistats per curs</h3><p>Consulta l’oferta, la demanda i les places formalitzades de cada nivell.</p></div>
      <label>Curs acadèmic
        <select value={yearId} onChange={e => { setYearId(e.target.value); setSelectedCourse(''); void loadData(e.target.value); }}>
          {years.map(y => <option key={y.id} value={y.id}>{y.name}{y.is_active ? ' · Actiu' : ''}</option>)}
        </select>
      </label>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {message && <div className="auth-message" role="status">{message}</div>}
    {loading ? <p className="pupils-status">Carregant oferta i expedients…</p> : <>
      <div className="places-summary">
        <div><small>Places ofertades</small><strong>{totalOffered}</strong></div>
        <div><small>Expedients oberts</small><strong>{admissions.length - totalFormal}</strong></div>
        <div><small>Preinscripcions formalitzades</small><strong>{totalFormal}</strong></div>
        <div><small>Matrícules formalitzades</small><strong>{totalEnrolled}</strong></div>
      </div>
      <div className="places-table-wrap">
        <table className="places-table">
          <thead><tr><th>Curs</th><th>Tipus A</th><th>Tipus B</th><th>Ordinàries</th><th>Total</th><th>Expedients</th><th>Preinscrits</th><th>Matriculats</th><th>Accions</th></tr></thead>
          <tbody>{offerings.map(course => {
            const offer = offers.find(o => o.course_offering_id === course.id);
            const c = countsFor(course.id);
            const total = (offer?.places_a || 0) + (offer?.places_b || 0) + (offer?.places_ordinary || 0);
            const isSelected = selectedCourse === course.id;
            return <tr key={course.id} className={isSelected ? 'selected' : ''}>
              <td><button className="places-course-link" onClick={() => setSelectedCourse(isSelected ? '' : course.id)}>{course.course_name}</button><small>{course.stage}</small></td>
              <td>{offer?.places_a ?? '—'} <small>({c.byType.A})</small></td>
              <td>{offer?.places_b ?? '—'} <small>({c.byType.B})</small></td>
              <td>{offer?.places_ordinary ?? '—'} <small>({c.byType.ORDINARIA})</small></td>
              <td><b>{offer ? total : '—'}</b></td>
              <td>{c.open}</td><td>{c.pre}</td><td>{c.enrolled}</td>
              <td className="places-actions">{isAdmin ? <><button type="button" className="secondary" onClick={() => startEdit(course.id)} aria-label={`Editar oferta de ${course.course_name}`}>{editingCourse === course.id ? 'Editant…' : 'Editar'}</button>{offer && <button className="secondary" onClick={() => void convertUnusedPlaces(course.id)} disabled={saving}>Convertir A/B</button>}</> : <span>Consulta</span>}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      {editingCourse && <form className="places-edit-form" onSubmit={saveOffer}>
        <h4>Modificar oferta · {offerings.find(o => o.id === editingCourse)?.course_name}</h4>
        <div className="places-edit-grid">
          <label>Places tipus A<input type="number" min="0" step="1" required value={placesA} onChange={e => setPlacesA(e.target.value)} /></label>
          <label>Places tipus B<input type="number" min="0" step="1" required value={placesB} onChange={e => setPlacesB(e.target.value)} /></label>
          <label>Places ordinàries<input type="number" min="0" step="1" required value={placesOrdinary} onChange={e => setPlacesOrdinary(e.target.value)} /></label>
        </div>
        <div className="pupil-form-actions"><button type="button" className="secondary" onClick={() => setEditingCourse(null)}>Cancel·lar</button><button className="primary" type="submit" disabled={saving}>{saving ? 'Desant…' : 'Desar oferta'}</button></div>
      </form>}
      {selectedCourse && <section className="places-roster">
        <div className="pupils-toolbar"><div><h3>Llistat de {selectedOffer?.course_name || offerings.find(o => o.id === selectedCourse)?.course_name} · {selectedOffer?.stage || offerings.find(o => o.id === selectedCourse)?.stage}</h3><p>Expedients del curs acadèmic seleccionat.</p></div><input aria-label="Cercar alumne o estat" placeholder="Cercar alumne o estat…" value={search} onChange={e => setSearch(e.target.value)} /></div>
        <div className="places-table-wrap"><table className="places-table"><thead><tr><th>Alumne/a</th><th>Data de naixement</th><th>Escola procedència</th><th>Categoria</th><th>Estat</th><th>Preinscripció</th><th>Matrícula</th></tr></thead>
          <tbody>{filteredAdmissions.map(a => { const p = pupilMap.get(a.pupil_id); return <tr key={a.id}>
            <td>{p ? `${p.first_name} ${p.last_name}` : 'Alumne no trobat'}</td>
            <td>{p?.birth_date ? new Date(p.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
            <td>{p?.current_school || '—'}</td><td><span className={`place-category ${a.place_type === 'A' ? 'cat-a' : a.place_type === 'B' ? 'cat-b' : a.place_type === 'ORDINARIA' ? 'cat-ordinary' : ''}`}>{formatPlaceType(a.place_type)}</span></td>
            <td>{a.status}</td>
            <td><input className="places-date-input" type="date" aria-label={`Data de preinscripció de ${p ? `${p.first_name} ${p.last_name}` : 'alumne'}`} value={a.pre_registration_date || ''} onChange={e => void updateAdmissionDate(a.id, 'pre_registration_date', e.target.value)} /></td>
            <td><input className="places-date-input" type="date" aria-label={`Data de matrícula de ${p ? `${p.first_name} ${p.last_name}` : 'alumne'}`} value={a.enrollment_date || ''} onChange={e => void updateAdmissionDate(a.id, 'enrollment_date', e.target.value)} /></td>
          </tr>; })}</tbody></table>
          {filteredAdmissions.length === 0 && <p className="pupils-empty">No hi ha expedients que coincideixin amb la cerca.</p>}
        </div>
      </section>}
    </>}
  </section>;
}








type DashboardAdmission = {
  id: string;
  pupil_id: string;
  course_offering_id: string | null;
  status: string;
  place_type: string | null;
  pre_registration_code: string | null;
  pre_registration_date: string | null;
  enrollment_date: string | null;
  created_at: string;
  source_channels: string[] | null;
  source_other: string | null;
};
type DashboardInterview = {
  id: string;
  admission_id: string;
  interview_date: string | null;
  interview_status: 'No fet' | 'Fet';
};
type DashboardActivity = {
  id: string;
  admission_id: string;
  activity_type: string;
  description: string | null;
  activity_date: string | null;
  completed: boolean;
};
type DashboardCourse = { id: string; course_name: string; stage: string };
type DashboardPupil = { id: string; first_name: string; last_name: string };
type DashboardOffer = { course_offering_id: string; places_a: number; places_b: number; places_ordinary: number };
type DashboardCourseMetric = { id: string; name: string; preRegistrations: number; offeredPlaces: number; interviewsDone: number; preRegisteredWithInterviewDone: number; conversion: number };

function DashboardSection() {
  const [years, setYears] = useState<Array<AcademicYearOption & { start_date?: string | null }>>([]);
  const [yearId, setYearId] = useState('');
  const [yearStart, setYearStart] = useState('');
  const [admissions, setAdmissions] = useState<DashboardAdmission[]>([]);
  const [interviews, setInterviews] = useState<DashboardInterview[]>([]);
  const [activities, setActivities] = useState<DashboardActivity[]>([]);
  const [courses, setCourses] = useState<DashboardCourse[]>([]);
  const [pupils, setPupils] = useState<DashboardPupil[]>([]);
  const [offers, setOffers] = useState<DashboardOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadYears() {
      if (!supabase) { setError('No hi ha connexió amb Supabase.'); setLoading(false); return; }
      const { data, error: queryError } = await supabase.from('academic_years')
        .select('id, name, is_active, start_date')
        .order('start_date', { ascending: false });
      if (queryError) { setError('No s’han pogut carregar els cursos acadèmics: ' + queryError.message); setLoading(false); return; }
      const options = (data ?? []) as Array<AcademicYearOption & { start_date?: string | null }>;
      setYears(options);
      const active = options.find(item => item.is_active) || options[0];
      if (active) {
        setYearId(active.id);
        setYearStart(active.start_date || '');
      } else {
        setError('No hi ha cap curs acadèmic registrat a Supabase.');
        setLoading(false);
      }
    }
    void loadYears();
  }, []);

  useEffect(() => {
    async function loadDashboard() {
      if (!supabase || !yearId) return;
      setLoading(true); setError('');
      const [
        { data: admissionRows, error: admissionError },
        { data: courseRows, error: courseError },
        { data: offerRows, error: offerError },
      ] = await Promise.all([
        supabase.from('admissions')
          .select('id, pupil_id, course_offering_id, status, place_type, pre_registration_code, pre_registration_date, enrollment_date, created_at, source_channels, source_other')
          .eq('academic_year_id', yearId)
          .order('created_at', { ascending: false }),
        supabase.from('course_offerings')
          .select('id, course_name, stage')
          .eq('academic_year_id', yearId)
          .order('course_name', { ascending: true }),
        supabase.from('course_place_offers')
          .select('course_offering_id, places_a, places_b, places_ordinary')
          .eq('academic_year_id', yearId),
      ]);
      if (admissionError || courseError || offerError) {
        setError('No s’han pogut carregar les dades del tauler: ' + (admissionError?.message || courseError?.message || offerError?.message));
        setLoading(false); return;
      }
      const admissionData = (admissionRows ?? []) as DashboardAdmission[];
      const admissionIds = admissionData.map(item => item.id);
      let interviewData: DashboardInterview[] = [];
      let activityData: DashboardActivity[] = [];
      if (admissionIds.length) {
        const [{ data: interviewRows, error: interviewError }, { data: activityRows, error: activityError }] = await Promise.all([
          supabase.from('interviews').select('id, admission_id, interview_date, interview_status')
            .eq('is_primary', true).in('admission_id', admissionIds),
          supabase.from('activities').select('id, admission_id, activity_type, description, activity_date, completed')
            .eq('completed', false).in('admission_id', admissionIds)
            .order('activity_date', { ascending: true, nullsFirst: false }).limit(6),
        ]);
        if (interviewError || activityError) {
          setError('No s’han pogut carregar les entrevistes o actuacions: ' + (interviewError?.message || activityError?.message));
          setLoading(false); return;
        }
        interviewData = (interviewRows ?? []) as DashboardInterview[];
        activityData = (activityRows ?? []) as DashboardActivity[];
      }
      let pupilData: DashboardPupil[] = [];
      const pupilIds = [...new Set(admissionData.map(item => item.pupil_id).filter(Boolean))];
      if (pupilIds.length) {
        const { data: pupilRows, error: pupilError } = await supabase.from('pupils')
          .select('id, first_name, last_name').in('id', pupilIds);
        if (pupilError) { setError('No s’han pogut carregar els noms dels alumnes: ' + pupilError.message); setLoading(false); return; }
        pupilData = (pupilRows ?? []) as DashboardPupil[];
      }
      setPupils(pupilData);
      setAdmissions(admissionData);
      setInterviews(interviewData);
      setActivities(activityData);
      setCourses((courseRows ?? []) as DashboardCourse[]);
      setOffers((offerRows ?? []) as DashboardOffer[]);
      setLoading(false);
    }
    void loadDashboard();
  }, [yearId]);

  useEffect(() => {
    const selected = years.find(item => item.id === yearId);
    if (selected) setYearStart(selected.start_date || '');
  }, [yearId, years]);

  const interviewMap = new Map(interviews.map(item => [item.admission_id, item]));
  const pupilCount = new Set(admissions.map(item => item.pupil_id).filter(Boolean)).size;
  const interviewsDone = admissions.filter(item => interviewMap.get(item.id)?.interview_status === 'Fet').length;
  const interviewsPending = admissions.filter(item => {
    const interview = interviewMap.get(item.id);
    return !interview || interview.interview_status !== 'Fet';
  }).length;
  const preRegistrations = admissions.filter(item => isPreRegistered(item)).length;
  const enrolled = admissions.filter(item => isEnrolled(item)).length;
  const pendingActivities = activities.filter(item => !item.completed);
  const courseCounts = courses.map(course => ({
    ...course,
    count: admissions.filter(item => item.course_offering_id === course.id).length,
  }));
  const maxCourseCount = Math.max(1, ...courseCounts.map(item => item.count));
  const sourceLabels = ['Xarxes', 'Boca-orella', 'Un docent', 'Cerca a internet', 'Germà/na al centre', 'Mare/pare exalumne', 'Altres'];
  const sourceCounts = sourceLabels.map(label => ({
    label,
    count: admissions.filter(item => (item.source_channels || []).includes(label)).length,
  }));
  const maxSourceCount = Math.max(1, ...sourceCounts.map(item => item.count));
  const sourceTotal = admissions.filter(item => (item.source_channels || []).length > 0).length;
  const offerMap = new Map(offers.map(item => [item.course_offering_id, item]));
  const totalPlaces = offers.reduce((sum, item) => sum + item.places_a + item.places_b + item.places_ordinary, 0);
  const courseMetrics: DashboardCourseMetric[] = courses.map(course => {
    const courseAdmissions = admissions.filter(item => item.course_offering_id === course.id);
    const courseInterviewDone = courseAdmissions.filter(item => interviewMap.get(item.id)?.interview_status === 'Fet');
    const coursePreRegistrations = courseAdmissions.filter(item => isPreRegistered(item));
    const preRegisteredWithInterviewDone = courseAdmissions.filter(item =>
      isPreRegistered(item) && interviewMap.get(item.id)?.interview_status === 'Fet'
    ).length;
    const offered = offerMap.get(course.id);
    const offeredPlaces = offered ? offered.places_a + offered.places_b + offered.places_ordinary : 0;
    return {
      id: course.id,
      name: course.course_name,
      preRegistrations: coursePreRegistrations.length,
      offeredPlaces,
      interviewsDone: courseInterviewDone.length,
      preRegisteredWithInterviewDone,
      conversion: courseInterviewDone.length ? preRegisteredWithInterviewDone / courseInterviewDone.length * 100 : 0,
    };
  });
  const maxCourseMetric = Math.max(1, ...courseMetrics.map(item => Math.max(item.preRegistrations, item.offeredPlaces)));
  const recentAdmissions = admissions.slice(0, 6);
  const admissionById = new Map(admissions.map(item => [item.id, item]));
  const courseNameById = new Map(courses.map(item => [item.id, item.course_name]));
  const pupilNameById = new Map(pupils.map(item => [item.id, `${item.first_name} ${item.last_name}`.trim()]));

  return <section className="dashboard">
    <div className="filters" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
      <label className="course-filter">Curs acadèmic
        <select value={yearId} onChange={event => setYearId(event.target.value)} disabled={years.length === 0}>
          {years.map(year => <option key={year.id} value={year.id}>{year.name}{year.is_active ? ' · Actiu' : ''}</option>)}
        </select>
      </label>
      <span className="pupils-status">Les dades s’obtenen directament de Supabase.</span>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {loading ? <p className="pupils-status">Carregant dades reals del tauler…</p> : <>
      <div className="stats stats-six">
        {[
          ['Alumnes', pupilCount, 'Alumnes amb expedient en aquest curs'],
          ['Expedients', admissions.length, 'Expedients del curs seleccionat'],
          ['Entrevistes fetes', interviewsDone, 'Entrevistes inicials completades'],
          ['Entrevistes pendents', interviewsPending, 'Sense entrevista o encara no feta'],
          ['Preinscripcions', preRegistrations, 'Codi, data o estat de preinscripció'],
          ['Matrícules', enrolled, 'Matrícula formalitzada o data informada'],
        ].map(([label, value, description]) => <section className="card" key={String(label)}>
          <small>{label}</small><h2>{value}</h2><em>{description}</em>
        </section>)}
      </div>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Preinscripcions i oferta de places per curs</h3>
        <p>Les barres indiquen les preinscripcions registrades. La línia marca el nombre de places ofertades. A sota es mostra la conversió de les entrevistes fetes en preinscripcions.</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', margin: '12px 0 16px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}><i style={{ display: 'inline-block', width: 12, height: 12, background: '#27865A', borderRadius: 2 }} /> Preinscripcions</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12 }}><i style={{ display: 'inline-block', width: 18, height: 3, background: '#D49B36' }} /> Places ofertades</span>
        </div>
        {courseMetrics.length ? <div style={{ overflowX: 'auto', padding: '8px 2px 0' }}>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(courseMetrics.length, 1)}, minmax(42px, 1fr))`, gap: 8, alignItems: 'center', marginBottom: 8 }}>
            {courseMetrics.map(item => <b key={item.id} style={{ minWidth: 42, textAlign: 'center', fontSize: 11, whiteSpace: 'nowrap' }}>{item.name}</b>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(courseMetrics.length, 1)}, minmax(42px, 1fr))`, gap: 8, alignItems: 'end' }}>
            {courseMetrics.map(item => {
              const barHeight = item.preRegistrations / maxCourseMetric * 190;
              const offerBottom = item.offeredPlaces / maxCourseMetric * 190;
              return <div key={item.id} style={{ minWidth: 42, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                <b style={{ fontSize: 12 }}>{item.preRegistrations}</b>
                <div title={`${item.name}: ${item.preRegistrations} preinscripcions; ${item.offeredPlaces} places ofertades`} style={{ position: 'relative', width: '100%', maxWidth: 48, height: 198, display: 'flex', alignItems: 'end', justifyContent: 'center', borderBottom: '1px solid var(--border, #d9d9d9)' }}>
                  <div style={{ position: 'absolute', left: 0, right: 0, bottom: `${offerBottom}px`, height: 3, background: '#D49B36', zIndex: 2 }} />
                  <div style={{ width: '62%', height: `${Math.max(item.preRegistrations ? 3 : 0, barHeight)}px`, background: '#27865A', borderRadius: '4px 4px 0 0', zIndex: 1 }} />
                </div>
                <small style={{ fontSize: 10, color: 'var(--muted, #718096)', textAlign: 'center', whiteSpace: 'nowrap' }}>{item.offeredPlaces} places</small>
                <b style={{ fontSize: 12, textAlign: 'center' }}>{item.conversion.toLocaleString('ca-ES', { maximumFractionDigits: 0 })}%</b>
                <small style={{ fontSize: 9, color: 'var(--muted, #718096)', textAlign: 'center', whiteSpace: 'nowrap' }}>{item.preRegisteredWithInterviewDone}/{item.interviewsDone} entrev.</small>
              </div>;
            })}
          </div>
        </div> : <p className="pupils-status">No hi ha cursos configurats per a aquest any acadèmic.</p>}
        <p className="pupils-status" style={{ marginTop: 12, fontSize: 11 }}>Conversió = preinscripcions amb entrevista feta ÷ entrevistes fetes. Si no hi ha entrevistes fetes, es mostra 0%.</p>
      </section>
      <section className="card" style={{ marginTop: 16 }}>
        <h3>Com ens heu conegut?</h3>
        <p>Origen de les famílies dels expedients del curs seleccionat. Es poden indicar diversos canals per família; per això els recomptes no són excloents.</p>
        {sourceCounts.some(item => item.count > 0) ? <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
          {sourceCounts.map(item => <div key={item.label} style={{ display: 'grid', gridTemplateColumns: 'minmax(130px, 190px) minmax(80px, 1fr) 42px', alignItems: 'center', gap: 12 }}>
            <span>{item.label}</span>
            <div style={{ height: 13, background: '#edf1ef', borderRadius: 8, overflow: 'hidden' }}>
              <div style={{ width: `${item.count / maxSourceCount * 100}%`, height: '100%', background: '#27865A', borderRadius: 8 }} />
            </div>
            <b style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{item.count}</b>
          </div>)}
          <small>{sourceTotal} de {admissions.length} expedients tenen almenys un canal informat.</small>
        </div> : <p>Encara no hi ha informació sobre com ens han conegut les famílies en aquest curs.</p>}
      </section>
      <div className="columns">
        <section className="card">
          <h3>Expedients per curs</h3>
          <p>Nombre d’expedients del curs acadèmic seleccionat.</p>
          {courseCounts.length ? courseCounts.map(course => <div className="stage" key={course.id}>
            <span>{course.course_name}</span>
            <div><i style={{ width: `${course.count / maxCourseCount * 100}%` }} /></div>
            <b>{course.count}</b>
          </div>) : <p className="pupils-status">No hi ha cursos configurats per a aquest any acadèmic.</p>}
        </section>
        <section className="card">
          <h3>Oferta de places</h3>
          <p>Places configurades per a l’any acadèmic seleccionat.</p>
          <div className="stage"><span>Places A</span><div><i style={{ width: `${totalPlaces ? offers.reduce((sum, item) => sum + item.places_a, 0) / totalPlaces * 100 : 0}%` }} /></div><b>{offers.reduce((sum, item) => sum + item.places_a, 0)}</b></div>
          <div className="stage"><span>Places B</span><div><i style={{ width: `${totalPlaces ? offers.reduce((sum, item) => sum + item.places_b, 0) / totalPlaces * 100 : 0}%` }} /></div><b>{offers.reduce((sum, item) => sum + item.places_b, 0)}</b></div>
          <div className="stage"><span>Ordinàries</span><div><i style={{ width: `${totalPlaces ? offers.reduce((sum, item) => sum + item.places_ordinary, 0) / totalPlaces * 100 : 0}%` }} /></div><b>{offers.reduce((sum, item) => sum + item.places_ordinary, 0)}</b></div>
          <div className="stage"><span>Places totals</span><div /><b>{totalPlaces}</b></div>
        </section>
      </div>
      <div className="columns" style={{ marginTop: 16 }}>
        <section className="card">
          <h3>Expedients recents</h3>
          <p>Últims expedients incorporats al CRM.</p>
          {recentAdmissions.length ? <div className="table">
            <div><b>EXPEDIENT</b><b>CURS</b><b>DATA D’ALTA</b><b>ESTAT</b></div>
            {recentAdmissions.map(item => <div key={item.id}>
              <span>{pupilNameById.get(item.pupil_id) || 'Alumne no trobat'}</span>
              <span>{courseNameById.get(item.course_offering_id || '') || '—'}</span>
              <span>{new Date(item.created_at).toLocaleDateString('ca-ES')}</span>
              <span>{item.status}</span>
            </div>)}
          </div> : <p className="pupils-status">Encara no hi ha expedients en aquest curs.</p>}
        </section>
        <section className="card">
          <h3>Seguiments pendents</h3>
          <p>Actuacions pendents registrades a les fitxes dels expedients.</p>
          {pendingActivities.length ? pendingActivities.map(item => <div className="todo" key={item.id}>
            <b>{item.activity_type}</b><small>{item.description || 'Sense descripció'} · {courseNameById.get(admissionById.get(item.admission_id)?.course_offering_id || '') || 'Curs no indicat'}</small>
          </div>) : <p className="pupils-status">No hi ha actuacions pendents registrades en aquests expedients.</p>}
        </section>
      </div>
    </>}
  </section>;
}

function GmailSettingsSection({ role }: { role: string }) {
  const [checking, setChecking] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [testError, setTestError] = useState('');
  const isTokenExpired = Boolean(connected && expiresAt && new Date(expiresAt).getTime() < Date.now());

  async function sendTestEmail() {
    if (!supabase) return;
    const destination = testEmail.trim();
    if (!destination) { setTestError('Introdueix una adreça de correu electrònic.'); return; }
    setSendingTest(true); setTestError(''); setTestResult('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('gmail-send-test', {
        body: { to: destination },
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      setTestResult(data?.message || `Correu de prova enviat a ${destination}.`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'No s’ha pogut enviar el correu de prova.');
    } finally {
      setSendingTest(false);
    }
  }

  async function refreshStatus() {
    if (!supabase || role !== 'admin') {
      setChecking(false);
      return;
    }
    setChecking(true);
    setError('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('gmail-auth-status', { body: {} });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      setConnected(Boolean(data?.connected));
      setExpiresAt(data?.expires_at ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No s’ha pogut consultar l’estat de Gmail.');
    } finally {
      setChecking(false);
    }
  }

  async function connectGmail() {
    if (!supabase) return;
    setConnecting(true);
    setError('');
    setNotice('');
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('gmail-auth-start', { body: {} });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      if (!data?.auth_url || typeof data.auth_url !== 'string') throw new Error('La funció no ha retornat l’adreça d’autorització de Google.');
      window.location.assign(data.auth_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No s’ha pogut iniciar la connexió amb Gmail.');
      setConnecting(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gmailResult = params.get('gmail');
    if (gmailResult === 'connected') {
      setNotice('Gmail s’ha autoritzat correctament.');
      // Netejar el paràmetre del retorn i actualitzar l’estat del servidor.
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
      void refreshStatus();
      return;
    }
    if (gmailResult === 'error') {
      setError('No s’ha pogut completar l’autorització de Gmail. Torna-ho a provar.');
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
    }
    void refreshStatus();
  }, [role]);

  return <section className="card gmail-settings">
    <h3>Connexió amb Gmail</h3>
    <p>Autoritza el compte de Google que utilitzarà el CRM per enviar comunicacions individualitzades. Les credencials es desen a Supabase i no es mostren a l’aplicació.</p>
    {role !== 'admin' ? <p className="pupils-status">Només l’administrador pot gestionar la connexió de Gmail.</p> : <>
      <div className="gmail-status-panel">
        <div>
          <b>Estat de la connexió</b>
          <p>{checking ? 'Comprovant connexió…' : connected ? (isTokenExpired ? 'Token d’accés caducat (es renovarà automàticament o pots tornar a autoritzar)' : 'Credencials de Gmail desades') : 'Gmail no està connectat'}</p>
          {connected && expiresAt && <small>Caducitat del token d’accés: {new Date(expiresAt).toLocaleString('ca-ES')}</small>}
          {connected && <small>{isTokenExpired ? 'Si l’enviament de prova falla, prem «Tornar a autoritzar Gmail».' : 'El token de renovació està disponible al servidor.'}</small>}
        </div>
        <span className={connected ? (isTokenExpired ? 'gmail-status-pill expired' : 'gmail-status-pill connected') : 'gmail-status-pill'}>
          {checking ? 'Comprovant' : connected ? (isTokenExpired ? 'Token caducat' : 'Autoritzat') : 'Desconnectat'}
        </span>
      </div>
      <div className="gmail-actions">
        <button className="secondary" type="button" onClick={() => void refreshStatus()} disabled={checking || connecting}>Actualitzar estat</button>
        <button className="primary" type="button" onClick={() => void connectGmail()} disabled={checking || connecting}>{connecting ? 'Connectant…' : connected ? 'Tornar a autoritzar Gmail' : 'Connectar amb Google'}</button>
      </div>
      <p className="comm-hint">En prémer «{connected ? 'Tornar a autoritzar Gmail' : 'Connectar amb Google'}», seràs redirigit a Google per autoritzar el compte. En acabar, tornaràs automàticament al CRM i l’estat s’actualitzarà.</p>
      <div className="gmail-test-panel">
        <h4>Enviar correu de prova</h4>
        <p>Envia un únic missatge de comprovació des del compte institucional. No crea cap comunicació ni modifica els enviaments pendents.</p>
        <label htmlFor="gmail-test-email">Adreça de destinació</label>
        <input id="gmail-test-email" type="email" value={testEmail} onChange={event => setTestEmail(event.target.value)} placeholder="nom@exemple.com" />
        <button className="primary" type="button" onClick={() => void sendTestEmail()} disabled={!connected || checking || sendingTest || !testEmail.trim()}>{sendingTest ? 'Enviant…' : 'Enviar correu de prova'}</button>
        {!connected && <small>Connecta Gmail abans d’enviar la prova.</small>}
        {testResult && <p className="success-message">{testResult}</p>}
        {testError && <p className="error-message">{testError}</p>}
      </div>
    </>}
    {notice && <p className="success-message">{notice}</p>}
    {error && <p className="error-message">{error}</p>}
  </section>;
}

function CommunicationsSection({ role }: { role: string }) {
  const [loading, setLoading] = useState(true);
  const [years, setYears] = useState<Array<{id:string;name:string;is_active:boolean}>>([]);
  const [courses, setCourses] = useState<Array<{id:string;academic_year_id:string;course_name:string;stage:string}>>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [pupilRecords, setPupilRecords] = useState<any[]>([]);
  const [selectedAdmissionIds, setSelectedAdmissionIds] = useState<string[]>([]);
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [communications, setCommunications] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [previewRecipients, setPreviewRecipients] = useState<Array<{guardian_id:string;email:string;name:string;pupil_name:string;pupil_id:string;admission_id:string;course_offering_id?:string}>>([]);
  const [individualDrafts, setIndividualDrafts] = useState<Record<string,{subject:string;message:string;files:File[]}>>({});
  const [detailCommunication, setDetailCommunication] = useState<any | null>(null);
  const [detailRecipients, setDetailRecipients] = useState<any[]>([]);
  const [detailAttachments, setDetailAttachments] = useState<any[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [validationBusyId, setValidationBusyId] = useState<string | null>(null);
  const [validationResults, setValidationResults] = useState<Record<string, string>>({});

  async function loadData() {
    if (!supabase) return;
    setLoading(true); setError('');
    const [yearRes, courseRes, admissionRes, commRes, pupilRes] = await Promise.all([
      supabase.from('academic_years').select('id,name,is_active').order('name', {ascending:false}),
      supabase.from('course_offerings').select('id,academic_year_id,course_name,stage').order('course_name', { ascending: true }),
      supabase.from('admissions').select('id,pupil_id,academic_year_id,course_offering_id,status').order('created_at',{ascending:false}),
      supabase.from('communications').select('id,subject,message,status,total_recipients,sent_count,failed_count,created_at,pupil_id,admission_id').order('created_at',{ascending:false}).limit(30),
      supabase.from('pupils').select('id,first_name,last_name')
    ]);
    if (yearRes.error || courseRes.error || admissionRes.error || commRes.error || pupilRes.error) {
      setError('No s’han pogut carregar les dades de Comunicacions. ' + (yearRes.error?.message || courseRes.error?.message || admissionRes.error?.message || commRes.error?.message || pupilRes.error?.message));
    } else {
      const ys = yearRes.data || []; setYears(ys);
      setSelectedYear(current => current || ys.find((y:any)=>y.is_active)?.id || ys[0]?.id || '');
      setCourses(courseRes.data || []); setAdmissions(admissionRes.data || []); setCommunications(commRes.data || []); setPupilRecords(pupilRes.data || []);
    }
    setLoading(false);
  }
  useEffect(() => { void loadData(); }, []);

  async function buildRecipients() {
    if (!supabase) return;
    setBusy(true); setError(''); setNotice(''); setPreviewRecipients([]);
    try {
      if (!selectedAdmissionIds.length) throw new Error('Selecciona explícitament un o més alumnes abans de preparar la previsualització.');
      const filtered = admissions.filter(a => selectedAdmissionIds.includes(a.id) && a.academic_year_id === selectedYear && (!selectedCourse || a.course_offering_id === selectedCourse) && (!selectedStatuses.length || selectedStatuses.includes(a.status)));
      if (!filtered.length) throw new Error('Cap dels expedients seleccionats coincideix amb els filtres actuals.');
      const pupilIds = [...new Set(filtered.map(a=>a.pupil_id).filter(Boolean))];
      const [linkRes, pupilRes] = await Promise.all([
        supabase.from('pupil_guardians').select('pupil_id,guardian_id,is_primary').in('pupil_id', pupilIds),
        supabase.from('pupils').select('id,first_name,last_name').in('id', pupilIds)
      ]);
      if (pupilRes.error || linkRes.error) throw new Error(pupilRes.error?.message || linkRes.error?.message);
      const guardianIds = [...new Set((linkRes.data||[]).map((x:any)=>x.guardian_id))];
      if (!guardianIds.length) throw new Error('No s’han trobat tutors vinculats als alumnes seleccionats.');
      const guardianRes = await supabase.from('guardians').select('id,first_name,last_name,email').in('id',guardianIds);
      if (guardianRes.error) throw guardianRes.error;
      const pupils = new Map((pupilRes.data||[]).map((p:any)=>[p.id,p]));
      const guardians = new Map((guardianRes.data||[]).map((g:any)=>[g.id,g]));
      const rows:any[] = [];
      for (const admission of filtered) {
        const pupil:any = pupils.get(admission.pupil_id); if (!pupil) continue;
        const pupilName = `${pupil.first_name} ${pupil.last_name}`.trim();
        const links = (linkRes.data||[]).filter((x:any)=>x.pupil_id===admission.pupil_id);
        for (const link of links) {
          const guardian:any = guardians.get(link.guardian_id);
          const email = String(guardian?.email||'').trim().toLowerCase();
          if (!guardian || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
          // Deduplicate only within this pupil + admission, never across siblings.
          const duplicate = rows.some(r=>r.admission_id===admission.id && r.email===email);
          if (!duplicate) rows.push({guardian_id:guardian.id,email,name:`${guardian.first_name} ${guardian.last_name||''}`.trim(),pupil_name:pupilName,pupil_id:pupil.id,admission_id:admission.id,course_offering_id:admission.course_offering_id});
        }
      }
      if (!rows.length) throw new Error('No s’han trobat destinataris amb correu vàlid per als alumnes seleccionats.');
      setPreviewRecipients(rows);
      const pupilsCount = new Set(rows.map(r=>r.admission_id)).size;
      setNotice(`Previsualització preparada: ${pluralize(pupilsCount, 'expedient', 'expedients')} i ${pluralize(rows.length, 'relació', 'relacions')} alumne-destinatari. Les adreces compartides entre germans es mantenen en comunicacions separades.`);
    } catch (e:any) { setError(e.message || 'Error preparant els destinataris.'); }
    finally { setBusy(false); }
  }

  async function validateCommunicationWithoutSending(communication:any) {
    if (!supabase || role !== 'admin') return;
    if (!communication?.id || !communication.pupil_id || !communication.admission_id) {
      setError('Només es poden validar esborranys individuals vinculats a un alumne i expedient.');
      return;
    }
    if (communication.status !== 'draft') {
      setError('La validació sense enviament només està disponible per a comunicacions en estat draft.');
      return;
    }

    setValidationBusyId(communication.id);
    setError('');
    setNotice('');
    setValidationResults(current => ({ ...current, [communication.id]: '' }));
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('gmail-send', {
        body: { communication_id: communication.id, dry_run: true }
      });
      if (invokeError) throw invokeError;
      if (data?.error) throw new Error(data.error);
      if (data?.dry_run !== true || data?.success !== true) {
        throw new Error('La funció no ha confirmat una validació sense enviament. No s’ha considerat la prova superada.');
      }
      const recipientCount = Number(data.recipients || 0);
      const attachmentCount = Number(data.attachments || 0);
      const attachmentSize = Number(data.attachment_bytes || 0);
      const result = `Validació correcta: ${recipientCount} destinataris i ${attachmentCount} documents adjunts (${(attachmentSize / 1024 / 1024).toFixed(2)} MB). No s’ha enviat cap correu.`;
      setValidationResults(current => ({ ...current, [communication.id]: result }));
    } catch (e:any) {
      setValidationResults(current => ({ ...current, [communication.id]: `Validació no superada: ${e.message || 'Error desconegut'}` }));
    } finally {
      setValidationBusyId(null);
    }
  }

  async function openCommunicationDetail(communication:any) {
    if (!supabase) return;
    // Captura una referencia no nul·la per a les operacions asíncrones internes.
    const db = supabase;
    setDetailCommunication(communication);
    setDetailRecipients([]);
    setDetailAttachments([]);
    setDetailError('');
    setDetailLoading(true);
    try {
      const [recipientRes, attachmentRes, pupilRes, admissionRes] = await Promise.all([
        db.from('communication_recipients').select('id,guardian_id,recipient_name,recipient_email,pupil_name,status,gmail_message_id,error_message,sent_at,created_at').eq('communication_id',communication.id).order('created_at',{ascending:true}),
        db.from('communication_attachments').select('id,file_name,storage_path,mime_type,file_size,created_at').eq('communication_id',communication.id).order('created_at',{ascending:true}),
        communication.pupil_id ? db.from('pupils').select('id,first_name,last_name').eq('id',communication.pupil_id).maybeSingle() : Promise.resolve({data:null,error:null} as any),
        communication.admission_id ? db.from('admissions').select('id,status,academic_year_id,course_offering_id').eq('id',communication.admission_id).maybeSingle() : Promise.resolve({data:null,error:null} as any)
      ]);
      if (recipientRes.error || attachmentRes.error || pupilRes.error || admissionRes.error) throw new Error(recipientRes.error?.message || attachmentRes.error?.message || pupilRes.error?.message || admissionRes.error?.message || 'No s’ha pogut carregar el detall.');
      const attachments = await Promise.all((attachmentRes.data||[]).map(async (item:any)=>{
        const {data,error} = await db.storage.from('communication-attachments').createSignedUrl(item.storage_path, 300);
        return {...item, signed_url: error ? null : data?.signedUrl || null, signed_url_error: error?.message || null};
      }));
      const course = admissionRes.data?.course_offering_id ? courses.find((c:any)=>c.id===admissionRes.data.course_offering_id) : null;
      const year = admissionRes.data?.academic_year_id ? years.find((y:any)=>y.id===admissionRes.data.academic_year_id) : null;
      setDetailCommunication({...communication, pupil:pupilRes.data, admission:admissionRes.data, course, academicYear:year});
      setDetailRecipients(recipientRes.data||[]);
      setDetailAttachments(attachments);
    } catch (e:any) {
      setDetailError(e.message || 'No s’ha pogut carregar el detall de la comunicació.');
    } finally {
      setDetailLoading(false);
    }
  }

  function updateIndividualDraft(admissionId:string, patch:Partial<{subject:string;message:string;files:File[]}>) {
    setIndividualDrafts(current=>({ ...current, [admissionId]: { subject: current[admissionId]?.subject || '', message: current[admissionId]?.message || '', files: current[admissionId]?.files || [], ...patch } }));
  }

  async function saveIndividualDrafts() {
    if (!supabase || role !== 'admin') return;
    setBusy(true); setError(''); setNotice('');
    const createdIds:string[] = [];
    try {
      const grouped = [...new Map(previewRecipients.map(r=>[r.admission_id,r])).values()];
      if (!grouped.length) throw new Error('Primer prepara i valida els destinataris.');
      for (const group of grouped) {
        const draft = individualDrafts[group.admission_id];
        if (!draft?.subject.trim() || !draft?.message.trim()) throw new Error(`Falten l’assumpte o el missatge de ${group.pupil_name}.`);
        if (draft.files.reduce((sum,file)=>sum+file.size,0) > 20*1024*1024) throw new Error(`Els adjunts de ${group.pupil_name} superen els 20 MB.`);
      }
      const {data:authData} = await supabase.auth.getUser();
      for (const group of grouped) {
        const draft = individualDrafts[group.admission_id];
        const recipients = previewRecipients.filter(r=>r.admission_id===group.admission_id);
        const {data:communication,error:commError} = await supabase.from('communications').insert({
          subject:draft.subject.trim(), message:draft.message, academic_year_id:selectedYear||null,
          course_offering_id:group.course_offering_id||null, pupil_id:group.pupil_id, admission_id:group.admission_id,
          status:'draft', total_recipients:recipients.length, created_by:authData.user?.id
        }).select('id').single();
        if (commError || !communication) throw commError || new Error(`No s’ha pogut crear l’esborrany de ${group.pupil_name}.`);
        createdIds.push(communication.id);
        const recipientRows = recipients.map(r=>({communication_id:communication.id,pupil_id:r.pupil_id,admission_id:r.admission_id,guardian_id:r.guardian_id,recipient_name:r.name,recipient_email:r.email,pupil_name:r.pupil_name,status:'pending'}));
        const {error:recipientError} = await supabase.from('communication_recipients').insert(recipientRows);
        if (recipientError) throw recipientError;
        for (const file of draft.files) {
          const path = `${communication.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]/g,'_')}`;
          const {error:uploadError} = await supabase.storage.from('communication-attachments').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false});
          if (uploadError) throw uploadError;
          const {error:attachmentError} = await supabase.from('communication_attachments').insert({communication_id:communication.id,file_name:file.name,storage_path:path,mime_type:file.type||null,file_size:file.size});
          if (attachmentError) throw attachmentError;
        }
      }
      setNotice(`S’han desat ${createdIds.length} esborranys independents. No s’ha enviat cap correu.`);
      setIndividualDrafts({}); setPreviewRecipients([]); setSelectedAdmissionIds([]); await loadData();
    } catch(e:any) {
      const partial = createdIds.length ? ` S’han creat ${createdIds.length} esborranys abans de l’error; revisa l’historial abans de repetir.` : '';
      setError((e.message || 'No s’han pogut desar els esborranys.') + partial);
    } finally { setBusy(false); }
  }

  const courseOptions = [...courses.filter(c=>c.academic_year_id===selectedYear)].sort((a,b)=>a.course_name.localeCompare(b.course_name, 'ca'));
  return <section className="section-stack communications-page">
    <section className="card">
      <h3>Comunicacions individuals per alumne</h3>
      <p className="comm-intro">Selecciona els expedients, revisa els destinataris i prepara una comunicació individual per alumne. Els tutors compartits entre germans es gestionen en comunicacions separades.</p>
      {role !== 'admin' ? <p className="pupils-status">Només l’administrador pot crear comunicacions.</p> : <>
        <div className="comm-filter-grid">
          <label>Curs acadèmic<select value={selectedYear} onChange={e=>{setSelectedYear(e.target.value);setSelectedCourse('');setPreviewRecipients([]);setSelectedAdmissionIds([]);}}><option value="">Selecciona curs acadèmic</option>{years.map(y=><option key={y.id} value={y.id}>{y.name}{y.is_active?' · Actiu':''}</option>)}</select></label>
          <label>Curs<select value={selectedCourse} onChange={e=>{setSelectedCourse(e.target.value);setPreviewRecipients([]);setSelectedAdmissionIds([]);}}><option value="">Tots els cursos</option>{courseOptions.map(c=><option key={c.id} value={c.id}>{c.course_name}</option>)}</select></label>
          <label>Estat de l’expedient<select value={selectedStatuses[0] || ''} onChange={e=>{setSelectedStatuses(e.target.value?[e.target.value]:[]);setPreviewRecipients([]);setSelectedAdmissionIds([]);}}><option value="">Tots els estats</option><option value="Nou contacte">Nou contacte</option><option value="Primer contacte">Primer contacte</option><option value="Informació enviada">Informació enviada</option><option value="Visita pendent">Visita pendent</option><option value="Visita realitzada">Visita realitzada</option><option value="Seguiment">Seguiment</option><option value="Preinscripció">Preinscripció</option><option value="Matrícula formalitzada">Matrícula formalitzada</option></select></label>
        </div>
        <div className="comm-filter-actions"><span className="pupils-status">Marca només els alumnes que vols incloure. Els filtres s'apliquen a la llista següent.</span></div>
        {(() => {
          const visibleAdmissions = admissions.filter(a=>a.academic_year_id===selectedYear && (!selectedCourse || a.course_offering_id===selectedCourse) && (!selectedStatuses.length || selectedStatuses.includes(a.status)));
          return visibleAdmissions.length === 0
            ? <div className="comm-empty-recipients"><span aria-hidden="true">ⓘ</span><div><strong>No hi ha expedients disponibles amb aquests filtres.</strong><div>Quan hi hagi alumnes registrats per al curs seleccionat, podràs marcar-los aquí.</div></div></div>
            : <div className="comm-recipient-panel"><div className="comm-recipient-count">Alumnes i expedients disponibles · {visibleAdmissions.length}</div>{visibleAdmissions.map(a=>{const p=pupilRecords.find(x=>x.id===a.pupil_id); if(!p)return null; const label=`${p.first_name} ${p.last_name}`.trim(); const course=courses.find(c=>c.id===a.course_offering_id); return <label key={a.id} style={{display:'flex',alignItems:'center',gap:10,padding:'9px 2px',borderBottom:'1px solid #e7ece9',fontWeight:500}}><input type="checkbox" checked={selectedAdmissionIds.includes(a.id)} onChange={e=>{setSelectedAdmissionIds(current=>e.target.checked?[...current,a.id]:current.filter(id=>id!==a.id));setPreviewRecipients([]);setNotice('');}} /><span><b>{label}</b><small style={{display:'block',color:'#738087'}}>{course?.course_name||'Curs no identificat'} · {a.status||'Sense estat'}</small></span></label>})}</div>;
        })()}
        <div className="comm-selection-summary"><button className="secondary" type="button" disabled={busy||!selectedYear||!selectedAdmissionIds.length} onClick={buildRecipients}>{busy?'Comprovant…':'Previsualitzar destinataris'}</button><span className="comm-count-pill">{pluralize(selectedAdmissionIds.length, 'expedient seleccionat', 'expedients seleccionats')}</span></div>
        {previewRecipients.length>0 && <div className="comm-recipient-panel"><div className="comm-recipient-count">Previsualització per alumne: {pluralize(new Set(previewRecipients.map(r=>r.admission_id)).size, 'expedient', 'expedients')} · {pluralize(previewRecipients.length, 'enviament previst', 'enviaments previstos')}</div>{[...new Map(previewRecipients.map(r=>[r.admission_id,r])).values()].map(group=><div key={group.admission_id} style={{padding:'12px 0',borderBottom:'1px solid #dce5e1'}}><b>{group.pupil_name}</b><div className="recipient-preview">{previewRecipients.filter(r=>r.admission_id===group.admission_id).map(r=><p key={`${r.admission_id}-${r.email}`}><b>{r.name}</b><br/><small>{r.email}</small></p>)}</div></div>)}</div>}
        {previewRecipients.length>0 && <div className="comm-editor-list"><h3>Editor individual de comunicacions</h3><p>Cada alumne tindrà el seu propi assumpte, missatge i conjunt de documents. Els esborranys es desen individualment. L'enviament es gestiona des del circuit autoritzat.</p>{[...new Map(previewRecipients.map(r=>[r.admission_id,r])).values()].map(group=>{const draft=individualDrafts[group.admission_id]||{subject:'',message:'',files:[]};const recipients=previewRecipients.filter(r=>r.admission_id===group.admission_id);return <div key={group.admission_id} className="comm-recipient-panel"><h4>{group.pupil_name}</h4><p className="comm-hint">{recipients.map(r=>r.email).join(' · ')}</p><label className="comm-field">Assumpte<input value={draft.subject} onChange={e=>updateIndividualDraft(group.admission_id,{subject:e.target.value})} placeholder={`Assumpte per a ${group.pupil_name}`} /></label><label className="comm-field">Missatge<textarea value={draft.message} onChange={e=>updateIndividualDraft(group.admission_id,{message:e.target.value})} placeholder={`Benvolgut/da {{nom_tutor}},\n\nUs escrivim en relació amb {{nom_alumne}}...`} /></label><div className="comm-attachments"><b>Documents adjunts de {group.pupil_name}</b><input type="file" multiple aria-label={`Adjuntar documents per a ${group.pupil_name}`} onChange={e=>updateIndividualDraft(group.admission_id,{files:Array.from(e.target.files||[])})} /><p className="comm-hint">Màxim 20 MB en total per alumne. Els fitxers només s'adjunten a aquesta comunicació.</p>{draft.files.length>0&&<ul className="comm-file-list">{draft.files.map((file,index)=><li key={`${file.name}-${index}`}>{file.name} · {(file.size/1024/1024).toFixed(2)} MB</li>)}</ul>}</div></div>})}<div className="comm-form-actions"><button className="primary" type="button" disabled={busy} onClick={()=>void saveIndividualDrafts()}>{busy?'Desant…':'Desar els esborranys individuals'}</button></div></div>}
      </>}
      {notice&&<p className="success-message">{notice}</p>}{error&&<p className="error-message">{error}</p>}
    </section>
    <section className="card"><div className="comm-history-header"><h3>Historial de comunicacions</h3><button className="secondary" type="button" onClick={loadData} disabled={loading}>{loading?'Actualitzant…':'Actualitzar historial'}</button></div>

      {detailCommunication && <div className="comm-recipient-panel" style={{marginTop:18}}>
        <div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><div className="comm-recipient-count">Detall de la comunicació</div><button className="secondary" type="button" onClick={()=>{setDetailCommunication(null);setDetailRecipients([]);setDetailAttachments([]);setDetailError('');}}>Tancar detall</button></div>
        {detailLoading ? <p>Carregant detall…</p> : <>
          {detailError && <p className="error-message">{detailError}</p>}
          {!detailError && <>
            <h4 style={{marginBottom:6}}>{detailCommunication.subject}</h4>
            <p><b>Alumne:</b> {detailCommunication.pupil ? `${detailCommunication.pupil.first_name} ${detailCommunication.pupil.last_name}` : 'No vinculat (comunicació antiga)'}</p>
            <p><b>Curs:</b> {detailCommunication.course?.course_name || 'No disponible'} · <b>Any acadèmic:</b> {detailCommunication.academicYear?.name || 'No disponible'}</p>
            <p><b>Estat de l’expedient:</b> {detailCommunication.admission?.status || 'No disponible'} · <b>Data de creació:</b> {new Date(detailCommunication.created_at).toLocaleString('ca-ES')}</p>
            <div style={{marginTop:14}}><b>Missatge</b><pre style={{whiteSpace:'pre-wrap',font: 'inherit',background:'#fff',border:'1px solid #dce5e1',borderRadius:8,padding:12,marginTop:8}}>{detailCommunication.message || 'No hi ha contingut de missatge disponible.'}</pre></div>
            <div style={{marginTop:16}}><b>Destinataris i resultat individual</b>{detailRecipients.length===0?<p className="pupils-status">No hi ha destinataris registrats.</p>:detailRecipients.map((r:any)=><div key={r.id} style={{borderTop:'1px solid #dce5e1',padding:'12px 0',display:'grid',gridTemplateColumns:'minmax(180px,1fr) minmax(160px,1fr)',gap:8}}><div><b>{r.recipient_name}</b><small style={{display:'block',color:'#738087'}}>{r.recipient_email}</small><small style={{display:'block',color:'#738087'}}>Alumne: {r.pupil_name || 'No indicat'}</small></div><div><b>Estat: {r.status}</b><small style={{display:'block',color:'#738087'}}>Enviat: {r.sent_at ? new Date(r.sent_at).toLocaleString('ca-ES') : 'No enviat'}</small>{r.gmail_message_id && <small style={{display:'block',color:'#738087',overflowWrap:'anywhere'}}>Gmail ID: {r.gmail_message_id}</small>}{r.error_message && <small style={{display:'block',color:'#a12636'}}>Error: {r.error_message}</small>}</div></div>)}</div>
            <div style={{marginTop:16}}><b>Documents adjunts</b>{detailAttachments.length===0?<p className="pupils-status">No hi ha documents adjunts.</p>:<ul>{detailAttachments.map((a:any)=><li key={a.id} style={{margin:'8px 0'}}>{a.signed_url ? <a href={a.signed_url} target="_blank" rel="noreferrer">{a.file_name}</a> : <span>{a.file_name} · No s’ha pogut generar l’enllaç temporal {a.signed_url_error ? `(${a.signed_url_error})` : ''}</span>} <small style={{color:'#738087'}}> · {a.file_size ? `${(a.file_size/1024/1024).toFixed(2)} MB` : 'Mida desconeguda'}</small></li>)}</ul>}</div>
          </>}
        </>}
      </div>}
      {loading?<p>Carregant…</p>:communications.length===0?<p className="pupils-status">Encara no hi ha comunicacions desades.</p>:communications.map(c=><div className="comm-history-row" key={c.id}><div className="comm-history-main"><b>{c.subject || 'Comunicació sense assumpte'}</b><div className="comm-history-meta"><span>{new Date(c.created_at).toLocaleString('ca-ES')}</span><span>·</span><span>{c.total_recipients || 0} destinataris</span><span className={`comm-status ${String(c.status||'').toLowerCase()}`}>{c.status || 'Estat desconegut'}</span></div>{validationResults[c.id] && <p className={validationResults[c.id].startsWith('Validació correcta:') ? 'success-message' : 'error-message'}>{validationResults[c.id]}</p>}</div><div className="comm-history-actions"><span className="comm-history-stats">{c.sent_count||0} enviats · {c.failed_count||0} errors</span><button className="secondary" type="button" onClick={()=>void openCommunicationDetail(c)}>Veure detall</button>{role === 'admin' && c.status === 'draft' && c.pupil_id && c.admission_id && <button className="secondary" type="button" disabled={validationBusyId !== null} onClick={()=>void validateCommunicationWithoutSending(c)}>{validationBusyId === c.id ? 'Validant…' : 'Validar (sense enviar)'}</button>}</div></div>)}
    </section>
  </section>;
}

export default function App() {
  const [page, setPage] = useState('Tauler');
  const [openPupilId, setOpenPupilId] = useState<string | null>(null);
  const [showPupilProfile, setShowPupilProfile] = useState(false);
  const [pupilProfileNotice, setPupilProfileNotice] = useState('');
  const [focusInterviewSearch, setFocusInterviewSearch] = useState(0);
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState<AccessState>(supabaseConfigured ? 'checking' : 'unconfigured');
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState('');
  const [authError, setAuthError] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const denialMessageRef = useRef<string | null>(null);
  const checkSeqRef = useRef(0);

  function resetSessionViewState() {
    setPage('Tauler');
    setShowPupilProfile(false);
    setOpenPupilId(null);
    setPupilProfileNotice('');
    setOpen(false);
    setFocusInterviewSearch(0);
  }

  useEffect(() => {
    if (!supabase) {
      setAccess('unconfigured');
      return;
    }
    const client = supabase;

    let mounted = true;

    const checkAuthorization = async (currentSession: Session | null) => {
      const seq = ++checkSeqRef.current;
      if (!mounted) return;
      setSession(currentSession);
      if (!currentSession) {
        setRole('');
        resetSessionViewState();
        // Preservar el missatge de denegació quan signOut() s'ha disparat per compte no autoritzat o inactiu.
        if (denialMessageRef.current) {
          setAuthError(denialMessageRef.current);
          setAccess('denied');
        } else {
          setAuthError('');
          setAccess('signed-out');
        }
        return;
      }

      denialMessageRef.current = null;
      setAuthError('');

      const { data, error } = await client
        .from('app_users')
        .select('role, active')
        .eq('user_id', currentSession.user.id)
        .maybeSingle();

      if (!mounted || seq !== checkSeqRef.current) return;
      if (error || !data || data.active !== true) {
        const denialText = error?.message
          ? `No s’ha pogut verificar l’autorització del compte: ${error.message}`
          : data && data.active === false
            ? 'Aquest compte està desactivat. Contacta amb l’administrador del centre per reactivar-lo.'
            : 'Aquest compte no està autoritzat per utilitzar el CRM. Contacta amb l’administrador.';
        denialMessageRef.current = denialText;
        setRole('');
        setSession(null);
        setAuthError(denialText);
        setAccess('denied');
        resetSessionViewState();
        await client.auth.signOut();
        return;
      }
      setRole(data.role);
      setAccess('authorized');
    };

    client.auth.getSession().then(({ data }) => checkAuthorization(data.session));

    const { data: listener } = client.auth.onAuthStateChange((event, currentSession) => {
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true);
      if (event === 'SIGNED_OUT') setPasswordRecovery(false);
      if (event === 'TOKEN_REFRESHED' && currentSession) {
        setSession(currentSession);
        return;
      }
      void checkAuthorization(currentSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    if (!supabase) return;
    denialMessageRef.current = null;
    await supabase.auth.signOut();
    setSession(null);
    setRole('');
    setAuthError('');
    resetSessionViewState();
    setAccess('signed-out');
  }

  function navigateToSection(nextPage: string) {
    setPage(nextPage);
    setShowPupilProfile(false);
    setOpenPupilId(null);
    setPupilProfileNotice('');
    setOpen(false);
  }

  if (access === 'unconfigured') {
    return <div className="auth-shell"><div className="auth-card"><h1>VCS Admissions</h1><div className="auth-error">No s’ha configurat la connexió amb Supabase. Revisa les variables d’entorn de Vercel.</div></div></div>;
  }
  if (access === 'checking') {
    return <div className="auth-shell"><div className="auth-card"><h1>VCS Admissions</h1><p className="auth-intro">Comprovant l’accés…</p></div></div>;
  }
  if (passwordRecovery && session) {
    return <PasswordRecoveryScreen onDone={() => { setPasswordRecovery(false); setAuthError('Contrasenya actualitzada correctament.'); }} />;
  }
  if (access !== 'authorized' || !session) {
    return <div>
      {access === 'denied' && authError && <div className="access-notice" role="alert">{authError}</div>}
      <LoginScreen
        onBeforeSignIn={() => { denialMessageRef.current = null; setAuthError(''); }}
        onSignedIn={currentSession => { setSession(currentSession); setAccess('checking'); }}
      />
    </div>;
  }

  const userInitials = getUserInitials(session.user.email);
  const breadcrumbLabel = page === 'Entrevistes' && showPupilProfile ? 'Entrevistes / Fitxa de l’alumne' : page;

  return <div className="shell">
    <aside className={open ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><img className="brand-logo" src="/logo-escola.png" alt="Vedruna Carme Sabadell" /><div><b>VCS Admissions</b><small>GESTIÓ ESCOLAR</small></div><button type="button" className="close" aria-label="Tancar menú" onClick={() => setOpen(false)}><X /></button></div>
      <div className="school" aria-label="Centre educatiu">● Vedruna Carme Sabadell</div>
      <label>GESTIÓ</label>
      {items.map(([name, Icon]) => <button key={name} type="button" className={page === name ? 'nav active' : 'nav'} onClick={() => navigateToSection(name)}><Icon size={18} />{name}</button>)}
      <div className="bottom">
        <button type="button" className={page === 'Configuració' ? 'nav active' : 'nav'} onClick={() => navigateToSection('Configuració')}><Settings size={18} />Configuració</button>
        <div className="user"><i>{userInitials}</i><div><b>{session.user.email}</b><small>{role === 'admin' ? 'Administrador' : 'Equip d’admissions'}</small></div></div>
        <button type="button" className="nav signout" onClick={handleSignOut}><LogOut size={18} />Tancar sessió</button>
      </div>
    </aside>
    {open && <button type="button" className="scrim" aria-label="Tancar menú lateral" onClick={() => setOpen(false)} />}
    <main>
      <header>
        <button type="button" className="hamb" aria-label="Obrir menú" onClick={() => setOpen(true)}><Menu /></button>
        <span>VCS Admissions　/　<b>{breadcrumbLabel}</b></span>
        <button
          type="button"
          className="header-icon-btn"
          aria-label="Cercar expedients i entrevistes"
          title="Cercar expedients i entrevistes"
          onClick={() => {
            setPage('Entrevistes');
            setShowPupilProfile(false);
            setOpenPupilId(null);
            setFocusInterviewSearch(n => n + 1);
          }}
        >
          <Search size={18} />
        </button>
      </header>
      <article>
        <div className="heading"><div><small>GESTIÓ D’ADMISSIONS</small><h1>{page === 'Entrevistes' && showPupilProfile ? 'Fitxa de l’alumne' : page}</h1><p>Seguiment del procés d’admissions del centre.</p></div></div>
        
        {page === 'Entrevistes' ? (
          showPupilProfile
            ? <PupilsSection
                openPupilId={openPupilId}
                onOpenPupilHandled={() => setOpenPupilId(null)}
                initialNotice={pupilProfileNotice}
                onClearInitialNotice={() => setPupilProfileNotice('')}
                onExit={() => { setShowPupilProfile(false); setOpenPupilId(null); setPupilProfileNotice(''); }}
              />
            : <InterviewsSection
                role={role}
                focusSearchSignal={focusInterviewSearch}
                onOpenPupil={(pupilId, createdNotice) => {
                  setOpenPupilId(pupilId);
                  setPupilProfileNotice(createdNotice || '');
                  setShowPupilProfile(true);
                }}
              />
        ) : page === 'Comunicacions' ? <CommunicationsSection role={role} /> : page === 'Configuració' ? <GmailSettingsSection role={role} /> : page === 'Preinscripció' ? <PreRegistrationSection onOpenPupil={pupilId => { setOpenPupilId(pupilId); setPupilProfileNotice(''); setShowPupilProfile(true); setPage('Entrevistes'); }} /> : page === 'Oferta de places' ? <PlacesSection role={role} /> : page === 'Tauler' ? <DashboardSection /> : <section className="card empty"><h3>{page}</h3><p>Aquesta secció forma part de l’estructura inicial. La desenvoluparem i connectarem amb les dades de Supabase en els passos següents.</p><button type="button" className="secondary" onClick={() => navigateToSection('Tauler')}>Tornar al tauler</button></section>}
        <footer>VCS Admissions · Gestió d’admissions</footer>
      </article>
    </main>
  </div>;
}
