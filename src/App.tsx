import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  LayoutDashboard, Users, CalendarDays, GraduationCap, ClipboardList,
  Settings, Search, Plus, AlertCircle, Menu, X, LogOut
} from 'lucide-react';
import { supabase, supabaseConfigured } from './lib';
import type { Session } from '@supabase/supabase-js';

const items = [
  ['Tauler', LayoutDashboard],
  ['Entrevistes', CalendarDays],
  ['Oferta de places', GraduationCap],
  ['Esdeveniments', CalendarDays],
  ['Preinscripció', ClipboardList],
] as const;

type AccessState = 'checking' | 'signed-out' | 'authorized' | 'denied' | 'unconfigured';

function LoginScreen({ onSignedIn }: { onSignedIn: (session: Session) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [resetMode, setResetMode] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError('');
    setMessage('');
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
  source_channels: string[];
  source_other: string | null;
  interview_date: string | null;
  interview_observations: string | null;
  academic_year_name: string;
  course_name: string;
  stage: string;
};

type InterviewRecord = { id: string; admission_id: string; interview_date: string | null; is_primary: boolean; interviewer: string | null; observations: string | null; interview_status: 'No fet' | 'Fet' };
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

function PupilsSection({ openPupilId, onOpenPupilHandled }: { openPupilId: string | null; onOpenPupilHandled: () => void }) {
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
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState('');
  const [showActivityFormFor, setShowActivityFormFor] = useState<string | null>(null);
  const [savingActivity, setSavingActivity] = useState(false);
  const [activityFormError, setActivityFormError] = useState('');
  const [activityType, setActivityType] = useState('Trucada');
  const [activityDescription, setActivityDescription] = useState('');
  const [activityDate, setActivityDate] = useState(() => { const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset()); return now.toISOString().slice(0, 16); });
  const [interviewsLoading, setInterviewsLoading] = useState(false);
  const [interviewsError, setInterviewsError] = useState('');
  const [showInterviewFormFor, setShowInterviewFormFor] = useState<string | null>(null);
  const [editingInterviewId, setEditingInterviewId] = useState<string | null>(null);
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
      .eq('is_active', true)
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

    if (pupil.family_id) {
      const { data: family, error: familyQueryError } = await supabase
        .from('families')
        .select('id, family_name')
        .eq('id', pupil.family_id)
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
      if (linkRows.length) {
        const guardianIds = linkRows.map(link => link.guardian_id);
        const { data: guardianRows, error: guardianQueryError } = await supabase
          .from('guardians')
          .select('id, first_name, last_name, relationship, phone, email')
          .in('id', guardianIds);
        if (guardianQueryError) {
          setFamilyError('No s’han pogut consultar les dades dels tutors: ' + guardianQueryError.message);
          setFamilyLoading(false);
          return;
        }
        const guardianMap = new Map((guardianRows ?? []).map((guardian: any) => [guardian.id, guardian]));
        setGuardians(linkRows.map(link => {
          const guardian = guardianMap.get(link.guardian_id) as any;
          return guardian ? { ...guardian, is_primary: link.is_primary } as GuardianRecord : null;
        }).filter((guardian): guardian is GuardianRecord => guardian !== null));
      }
    }
    setFamilyLoading(false);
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
      const { error: familyLinkError } = await supabase
        .from('pupils')
        .update({ family_id: familyRecord.id })
        .eq('id', sibling.id)
        .is('family_id', null);
      if (familyLinkError) {
        setSiblingError('No s’ha pogut vincular el germà o germana a la família: ' + familyLinkError.message);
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
    const { error: updateError } = await supabase.from('pupils').update({
      address: address.trim() || null,
      postal_code: postalCode.trim() || null,
      city: city.trim() || null,
    }).eq('id', selectedPupil.id);
    if (updateError) {
      setResidenceMessage('No s’han pogut desar les dades de residència: ' + updateError.message);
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

    const { error: updateError } = await supabase
      .from('guardians')
      .update({
        first_name: guardianFirstName.trim(),
        last_name: guardianLastName.trim() || null,
        relationship: guardianRelationship,
        phone: guardianPhone.trim() || null,
        email: guardianEmail.trim() || null,
      })
      .eq('id', editingGuardianId);

    if (updateError) {
      setGuardianFormError('No s’han pogut actualitzar les dades del contacte: ' + updateError.message);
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

    const { error: linkUpdateError } = await supabase
      .from('pupil_guardians')
      .update({ is_primary: guardianPrimary })
      .eq('pupil_id', selectedPupil.id)
      .eq('guardian_id', editingGuardianId);

    if (linkUpdateError) {
      setGuardianFormError('Les dades s’han actualitzat, però no s’ha pogut actualitzar la vinculació: ' + linkUpdateError.message);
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
    if (!supabase || !selectedPupil) return;
    if (!guardianFirstName.trim()) {
      setGuardianFormError('El nom del progenitor o tutor és obligatori.');
      return;
    }
    setSavingGuardian(true);
    setGuardianFormError('');

    let activeFamily = familyRecord;
    if (!selectedPupil.family_id) {
      if (!familyName.trim()) {
        setGuardianFormError('Indica el nom de la família.');
        setSavingGuardian(false);
        return;
      }
      const { data: createdFamily, error: familyInsertError } = await supabase
        .from('families')
        .insert({ family_name: familyName.trim() })
        .select('id, family_name')
        .single();
      if (familyInsertError || !createdFamily) {
        setGuardianFormError('No s’ha pogut crear la família: ' + (familyInsertError?.message || 'Error desconegut'));
        setSavingGuardian(false);
        return;
      }
      activeFamily = createdFamily as FamilyRecord;
      const { error: pupilFamilyError } = await supabase
        .from('pupils')
        .update({ family_id: activeFamily.id })
        .eq('id', selectedPupil.id);
      if (pupilFamilyError) {
        setGuardianFormError('La família s’ha creat, però no s’ha pogut vincular a l’alumne: ' + pupilFamilyError.message);
        setSavingGuardian(false);
        return;
      }
      const updatedPupil = { ...selectedPupil, family_id: activeFamily.id };
      setSelectedPupil(updatedPupil);
      setPupils(current => current.map(pupil => pupil.id === updatedPupil.id ? updatedPupil : pupil));
      setFamilyRecord(activeFamily);
    }

    if (!activeFamily) {
      setGuardianFormError('No s’ha pogut identificar la família de l’alumne.');
      setSavingGuardian(false);
      return;
    }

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

    if (guardianPrimary) {
      const { error: clearPrimaryError } = await supabase
        .from('pupil_guardians')
        .update({ is_primary: false })
        .eq('pupil_id', selectedPupil.id)
        .eq('is_primary', true);
      if (clearPrimaryError) {
        setGuardianFormError('El tutor s’ha creat, però no s’ha pogut actualitzar el contacte principal: ' + clearPrimaryError.message);
        setSavingGuardian(false);
        return;
      }
    }

    const makePrimary = guardianPrimary || guardians.length === 0;
    const { error: linkError } = await supabase.from('pupil_guardians').insert({
      pupil_id: selectedPupil.id,
      guardian_id: createdGuardian.id,
      is_primary: makePrimary,
    });
    if (linkError) {
      setGuardianFormError('El contacte s’ha creat, però no s’ha pogut vincular a l’alumne: ' + linkError.message);
      setSavingGuardian(false);
      return;
    }

    setGuardians(current => [
      ...current.map(guardian => makePrimary ? { ...guardian, is_primary: false } : guardian),
      { ...(createdGuardian as Omit<GuardianRecord, 'is_primary'>), is_primary: makePrimary },
    ]);
    setGuardianFirstName('');
    setGuardianLastName('');
    setGuardianPhone('');
    setGuardianEmail('');
    setGuardianPrimary(false);
    setShowGuardianForm(false);
    setSavingGuardian(false);
  }

  async function loadInterviews(admissionIds: string[]) {
    if (!supabase || admissionIds.length === 0) { setInterviews([]); return; }
    setInterviewsLoading(true);
    setInterviewsError('');
    const { data, error: queryError } = await supabase
      .from('interviews')
      .select('id, admission_id, interview_date, is_primary, interviewer, observations, interview_status')
      .in('admission_id', admissionIds)
      .order('interview_date', { ascending: false });
    if (queryError) {
      setInterviewsError('No s’han pogut consultar les entrevistes: ' + queryError.message);
      setInterviews([]);
    } else {
      setInterviews((data ?? []) as InterviewRecord[]);
    }
    setInterviewsLoading(false);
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
    if (!supabase) return;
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
      completed: activityType === 'Tasques pendents' ? false : true,
    });
    if (insertError) {
      setActivityFormError('No s’ha pogut desar l’actuació: ' + insertError.message);
      setSavingActivity(false);
      return;
    }
    setActivityDescription('');
    setActivityType('Trucada');
    const now = new Date(); now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    setActivityDate(now.toISOString().slice(0, 16));
    setShowActivityFormFor(null);
    await loadActivities(admissions.map(admission => admission.id));
    setSavingActivity(false);
  }

  async function toggleActivityCompleted(activity: ActivityRecord) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from('activities').update({ completed: !activity.completed }).eq('id', activity.id);
    if (updateError) {
      setActivitiesError('No s’ha pogut actualitzar l’estat de l’actuació: ' + updateError.message);
      return;
    }
    setActivities(current => current.map(item => item.id === activity.id ? { ...item, completed: !item.completed } : item));
  }

  function toLocalDateTimeValue(value: string | null) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  }

  function startEditingInterview(interview: InterviewRecord) {
    setEditingInterviewId(interview.id);
    setShowInterviewFormFor(interview.admission_id);
    setInterviewDate(toLocalDateTimeValue(interview.interview_date));
    setInterviewer(interview.interviewer || '');
    setInterviewObservations(interview.observations || '');
    setInterviewPrimary(interview.is_primary);
    setInterviewFormError('');
  }

  function resetInterviewForm() {
    setEditingInterviewId(null);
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
      if (editingInterviewId) clearQuery = clearQuery.neq('id', editingInterviewId);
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

    const result = editingInterviewId
      ? await supabase.from('interviews').update(interviewData).eq('id', editingInterviewId).eq('admission_id', admissionId)
      : await supabase.from('interviews').insert({ ...interviewData, admission_id: admissionId });

    if (result.error) {
      setInterviewFormError((editingInterviewId ? 'No s’han pogut desar els canvis: ' : 'No s’ha pogut desar l’entrevista: ') + result.error.message);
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
    if (!supabase) return;
    setSavingAdmission(true);
    setAdmissionFormError('');
    const score = admission.score === null || admission.score === undefined ? null : Number(admission.score);
    if (score !== null && (!Number.isInteger(score) || score < 0 || score > 100)) {
      window.alert('La puntuació ha de ser un nombre enter entre 0 i 100.');
      setSavingAdmission(false);
      return;
    }
    const payload = {
      status: admission.status,
      first_choice: admission.first_choice?.trim() || null,
      second_choice: admission.second_choice?.trim() || null,
      score,
      pre_registration_code: admission.pre_registration_code?.trim() || null,
      source_channels: admission.source_channels || [],
      source_other: admission.source_channels?.includes('Altres') ? (admission.source_other?.trim() || null) : null,
      interview_date: admission.interview_date || null,
      interview_observations: admission.interview_observations?.trim() || null,
    };
    const { error: updateError } = await supabase.from('admissions').update(payload).eq('id', admission.id);
    if (updateError) {
      window.alert('No s’han pogut desar les dades de l’expedient: ' + updateError.message);
      setSavingAdmission(false);
      return;
    }
    setAdmissions(current => current.map(item => item.id === admission.id ? { ...item, ...payload } : item));
    setSavingAdmission(false);
    window.alert('Dades de l’expedient desades correctament.');
  }

  async function openPupilProfile(pupil: Pupil) {
    setSelectedPupil(pupil);
    void loadFamilyData(pupil);
    setAdmissions([]);
    setInterviews([]);
    setActivities([]);
    setActivitiesError('');
    setShowActivityFormFor(null);
    setInterviewsError('');
    setShowInterviewFormFor(null);
    setEditingInterviewId(null);
    setAdmissionsError('');
    if (!supabase) return;
    setAdmissionsLoading(true);
    const { data: admissionRows, error: admissionError } = await supabase
      .from('admissions')
      .select('id, academic_year_id, course_offering_id, status, first_choice, second_choice, place_type, score, pre_registration_code, source_channels, source_other, interview_date, interview_observations')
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
    if (!supabase || !selectedPupil) return;
    if (!selectedAcademicYearId || !selectedCourseOfferingId) {
      setAdmissionFormError('Selecciona el curs acadèmic i el curs sol·licitat.');
      return;
    }
    setSavingAdmission(true);
    setAdmissionFormError('');

    const { error: insertError } = await supabase.from('admissions').insert({
      pupil_id: selectedPupil.id,
      academic_year_id: selectedAcademicYearId,
      course_offering_id: selectedCourseOfferingId,
      status: newAdmissionStatus,
      place_type: newAdmissionPlaceType,
      first_contact_date: firstContactDate || null,
    });

    if (insertError) {
      const message = insertError.message.toLowerCase();
      setAdmissionFormError(
        message.includes('duplicate') || message.includes('unique')
          ? 'Aquest alumne ja té un expedient per al curs acadèmic seleccionat.'
          : 'No s’ha pogut crear l’expedient: ' + insertError.message
      );
      setSavingAdmission(false);
      return;
    }

    setShowAdmissionForm(false);
    setSelectedCourseOfferingId('');
    setNewAdmissionStatus('Nou contacte');
    setNewAdmissionPlaceType('ORDINARIA');
    await openPupilProfile(selectedPupil);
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
      <div className="pupils-toolbar">
        <div>
          <h3>Alumnes i famílies · Seguiment d’admissions</h3>
          <p>Consulta el perfil de cada alumne i el seu procés d’admissió. Cada alumne es mostra una sola vegada.</p>
        </div>
        <div className="pupils-actions">
          <div className="pupils-search">
            <Search size={17} />
            <input aria-label="Cercar alumne" placeholder="Cercar per nom o cognoms…" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} />
          </div>
          <button className="primary" type="button" onClick={() => { setShowForm(!showForm); setFormError(''); }}>
            <Plus size={16} /> {showForm ? 'Tancar formulari' : 'Nou alumne'}
          </button>
        </div>
      </div>

      {showForm && (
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

      {selectedPupil && (
        <section className="pupil-profile" aria-label="Fitxa individual de l’alumne">
          <div className="pupil-profile-header">
            <div>
              <span className="pupil-profile-kicker">FITXA INDIVIDUAL</span>
              <h3>{selectedPupil.first_name} {selectedPupil.last_name}</h3>
              <p>Informació bàsica i expedients d’admissió</p>
            </div>
            <button className="secondary" type="button" onClick={() => setSelectedPupil(null)}>Tancar fitxa</button>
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
              {residenceMessage && <p className="pupils-status">{residenceMessage}</p>}
              <div className="pupil-form-actions">
                <button className="primary" type="submit" disabled={savingResidence}>{savingResidence ? 'Desant…' : 'Desar residència'}</button>
              </div>
            </form>
          </div>

          <div className="pupil-family-section">
            <div className="pupil-admissions-heading">
              <h4>Família i contactes</h4>
              <button className="primary" type="button" onClick={() => { setShowGuardianForm(value => !value); setGuardianFormError(''); }}>
                <Plus size={15} /> {showGuardianForm ? 'Tancar formulari' : 'Afegir mare, pare o tutor'}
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
              <h4>Cursos sol·licitats i expedients</h4>
              <button className="primary" type="button" onClick={() => {
                setShowAdmissionForm(value => !value);
                setAdmissionFormError('');
                if (!showAdmissionForm) void loadAdmissionCatalog();
              }}>
                <Plus size={15} /> {showAdmissionForm ? 'Tancar formulari' : 'Nou expedient'}
              </button>
            </div>
            {showAdmissionForm && (
              <form className="admission-form" onSubmit={handleCreateAdmission}>
                <p>Nou expedient per a <b>{selectedPupil.first_name} {selectedPupil.last_name}</b></p>
                {catalogLoading ? <p className="pupils-status">Carregant cursos disponibles…</p> : catalogError ? (
                  <div className="auth-error" role="alert">{catalogError}</div>
                ) : (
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
                      <div><small>Tipus de plaça sol·licitada</small><select aria-label="Tipus de plaça sol·licitada" value={admission.place_type || 'ORDINARIA'} onChange={async event => { const nextType = event.target.value; if (!supabase) return; const { error } = await supabase.from('admissions').update({ place_type: nextType }).eq('id', admission.id); if (error) { window.alert('No s’ha pogut desar el tipus de plaça: ' + error.message); return; } setAdmissions(current => current.map(item => item.id === admission.id ? { ...item, place_type: nextType } : item)); }}><option value="A">Tipus A</option><option value="B">Tipus B</option><option value="ORDINARIA">Ordinària</option></select></div>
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
                          {['Xarxes', 'Boca-orella', 'Un docent', 'Cerca a internet', 'Germà/na al centre', 'Altres'].map(channel => (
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
                        <label>Data de l’entrevista
                          <input type="datetime-local" value={toLocalDateTimeValue(admission.interview_date)} onChange={event => updateAdmissionDraft(admission.id, { interview_date: event.target.value ? new Date(event.target.value).toISOString() : null })} />
                        </label>
                        <label className="interview-observations">Observacions i seguiment de l’entrevista
                          <textarea rows={4} maxLength={10000} value={admission.interview_observations || ''} onChange={event => updateAdmissionDraft(admission.id, { interview_observations: event.target.value })} placeholder="Anota aquí les observacions i actualitzacions del seguiment…" />
                        </label>
                      </div>
                      <div className="pupil-form-actions">
                        <button className="primary" type="submit" disabled={savingAdmission}>{savingAdmission ? 'Desant…' : 'Desar dades de l’expedient'}</button>
                      </div>
                    </form>
                    {/* L’historial d’actuacions s’ha retirat de la fitxa. Les dades existents es conserven a Supabase. */}
                  </div>
                ))}
              </div>
            }
          </div>
          <div className="pupil-profile-footer">La data de l’entrevista i les observacions de seguiment es mantenen en un únic apartat per expedient. Evita incloure-hi informació especialment sensible o innecessària.</div>
        </section>
      )}

      {loading ? (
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
      )}
      <div className="pupils-count">{filteredPupils.length} alumnes</div>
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
  pre_registration_code: string;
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
      .select('id, pupil_id, course_offering_id, status, first_choice, second_choice, score, pre_registration_code')
      .not('pre_registration_code', 'is', null)
      .order('created_at', { ascending: false });
    if (activeYear?.id) admissionsQuery = admissionsQuery.eq('academic_year_id', activeYear.id);

    const { data: admissionRows, error: admissionsError } = await admissionsQuery;
    if (admissionsError) {
      setError('No s’han pogut consultar les preinscripcions: ' + admissionsError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const admissions = (admissionRows ?? []).filter(row => String(row.pre_registration_code || '').trim().length > 0);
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
        pre_registration_code: admission.pre_registration_code,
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
    const matchesSearch = !normalizedSearch || `${row.first_name} ${row.last_name} ${row.pre_registration_code}`.toLocaleLowerCase('ca').includes(normalizedSearch);
    return matchesStage && matchesCourse && matchesSearch;
  });

  return <section className="card">
    <div className="pupils-toolbar">
      <div>
        <h3>Alumnes amb preinscripció oficial</h3>
        <p>Només es mostren els alumnes que tenen un codi de preinscripció informat.</p>
      </div>
      <button className="secondary" type="button" onClick={() => void loadPreRegistrations()} disabled={loading}>Actualitzar</button>
    </div>
    <div className="filters" style={{ marginBottom: 16 }}>
      <input aria-label="Cerca per nom o codi" placeholder="Cerca per nom o codi…" value={search} onChange={event => setSearch(event.target.value)} />
      <select aria-label="Filtra per etapa" value={stageFilter} onChange={event => { setStageFilter(event.target.value); setCourseFilter(''); }}>
        <option value="">Totes les etapes</option>
        {stageOptions.map(stage => <option key={stage} value={stage}>{stage}</option>)}
      </select>
      <select aria-label="Filtra per curs" value={courseFilter} onChange={event => setCourseFilter(event.target.value)} disabled={!stageFilter}>
        <option value="">{stageFilter ? 'Tots els cursos de l’etapa' : 'Selecciona una etapa'}</option>
        {coursesForStage.map(course => <option key={course} value={course}>{course}</option>)}
      </select>
      <span>{filteredRows.length} de {rows.length} alumnes</span>
    </div>
    {error && <div className="auth-error" role="alert">{error}</div>}
    {loading ? <p className="pupils-status">Carregant preinscripcions…</p> : filteredRows.length === 0 ? (
      <div className="pupils-empty">
        <ClipboardList size={28} />
        <b>{rows.length === 0 ? 'Encara no hi ha preinscripcions oficials' : 'No s’han trobat resultats'}</b>
        <p>{rows.length === 0 ? 'Quan informis el codi de preinscripció a la fitxa de l’alumne, apareixerà automàticament en aquesta llista.' : 'Canvia el text de cerca, l’etapa o el curs seleccionat.'}</p>
      </div>
    ) : (
      <div className="pupils-table-wrap">
        <table className="pupils-table">
          <thead><tr><th>Alumne/a</th><th>Data de naixement</th><th>Curs</th><th>Codi preinscripció</th><th>1a opció</th><th>2a opció</th><th>Puntuació</th><th>Estat</th></tr></thead>
          <tbody>{filteredRows.map(row => <tr key={row.admission_id}>
            <td><button className="pupil-name-link" type="button" onClick={() => onOpenPupil(row.pupil_id)}>{row.first_name} {row.last_name}</button></td>
            <td>{row.birth_date ? new Date(row.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
            <td>{row.course_name}</td>
            <td>{row.pre_registration_code}</td>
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
  pre_registration_date: string | null;
  enrollment_date: string | null;
};

type PlacePupil = { id: string; first_name: string; last_name: string; birth_date: string | null; current_school: string | null };

type GlobalInterviewRow = {
  id: string;
  admission_id: string;
  pupil_id: string;
  interview_date: string | null;
  is_primary: boolean;
  interviewer: string | null;
  observations: string | null;
  interview_status: 'No fet' | 'Fet';
  pupil_name: string;
  course_name: string;
  academic_year: string;
  admission_status: string;
  place_type: string | null;
};

function InterviewsSection({ onOpenPupil }: { onOpenPupil: (pupilId: string) => void }) {
  const [rows, setRows] = useState<GlobalInterviewRow[]>([]);
  const [courseFilter, setCourseFilter] = useState('Tots');
  const [placeFilter, setPlaceFilter] = useState('Tots');
  const [typeFilter, setTypeFilter] = useState('Tots');
  const [interviewerFilter, setInterviewerFilter] = useState('Tots');
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => { void load(); }, []);

  async function load() {
    if (!supabase) {
      setError('No hi ha connexió amb Supabase.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');

    const { data: interviewRows, error: interviewError } = await supabase
      .from('interviews')
      .select('id, admission_id, interview_date, is_primary, interviewer, observations, interview_status')
      .order('interview_date', { ascending: false, nullsFirst: false });

    if (interviewError) {
      setError('No s’han pogut consultar les entrevistes: ' + interviewError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const allInterviews = interviewRows ?? [];
    if (allInterviews.length === 0) {
      setRows([]);
      setLoading(false);
      return;
    }

    // Mostrem totes les entrevistes registrades, no només la més recent
    // de cada expedient.
    const admissionIds = [...new Set(allInterviews.map(item => item.admission_id).filter(Boolean))];

    const { data: admissions, error: admissionError } = await supabase
      .from('admissions')
      .select('id, pupil_id, course_offering_id, academic_year_id, status, place_type')
      .in('id', admissionIds);

    if (admissionError) {
      setError('No s’han pogut consultar els expedients: ' + admissionError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const admissionRows = admissions ?? [];
    const pupilIds = [...new Set(admissionRows.map(item => item.pupil_id).filter(Boolean))];
    const offeringIds = [...new Set(admissionRows.map(item => item.course_offering_id).filter(Boolean))];
    const yearIds = [...new Set(admissionRows.map(item => item.academic_year_id).filter(Boolean))];

    const [pupilsRes, offeringsRes, yearsRes] = await Promise.all([
      pupilIds.length
        ? supabase.from('pupils').select('id, first_name, last_name').in('id', pupilIds)
        : Promise.resolve({ data: [], error: null } as any),
      offeringIds.length
        ? supabase.from('course_offerings').select('id, course_name').in('id', offeringIds)
        : Promise.resolve({ data: [], error: null } as any),
      yearIds.length
        ? supabase.from('academic_years').select('id, name').in('id', yearIds)
        : Promise.resolve({ data: [], error: null } as any),
    ]);

    const lookupError = pupilsRes.error || offeringsRes.error || yearsRes.error;
    if (lookupError) {
      setError('No s’han pogut completar les dades del llistat: ' + lookupError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const pupilMap = new Map((pupilsRes.data ?? []).map((item: any) => [item.id, {
      id: item.id,
      name: `${item.first_name} ${item.last_name}`.trim(),
    }]));
    const offeringMap = new Map((offeringsRes.data ?? []).map((item: any) => [item.id, item.course_name]));
    const yearMap = new Map((yearsRes.data ?? []).map((item: any) => [item.id, item.name]));
    const admissionMap = new Map(admissionRows.map((item: any) => [item.id, item]));

    const mappedRows: GlobalInterviewRow[] = allInterviews.flatMap((interview: any) => {
      const admission: any = admissionMap.get(interview.admission_id);
      if (!admission?.pupil_id) return [];
      const pupil: any = pupilMap.get(admission.pupil_id);
      return [{
        ...interview,
        pupil_id: admission.pupil_id,
        pupil_name: pupil?.name || 'Alumne no trobat',
        course_name: offeringMap.get(admission.course_offering_id) || 'Curs no especificat',
        academic_year: yearMap.get(admission.academic_year_id) || '—',
        admission_status: admission.status || '—',
        place_type: admission.place_type || null,
      }];
    });

    mappedRows.sort((a, b) => {
      const dateA = a.interview_date ? new Date(a.interview_date).getTime() : 0;
      const dateB = b.interview_date ? new Date(b.interview_date).getTime() : 0;
      return dateB - dateA;
    });
    setRows(mappedRows);
    setLoading(false);
  }

  async function updateInterviewStatus(interviewId: string, nextStatus: 'No fet' | 'Fet') {
    if (!supabase) return;
    const previous = rows.find(row => row.id === interviewId)?.interview_status ?? 'No fet';
    setRows(current => current.map(row => row.id === interviewId ? { ...row, interview_status: nextStatus } : row));
    setError('');
    const { error: updateError } = await supabase
      .from('interviews')
      .update({ interview_status: nextStatus })
      .eq('id', interviewId);
    if (updateError) {
      setRows(current => current.map(row => row.id === interviewId ? { ...row, interview_status: previous } : row));
      setError('No s’ha pogut desar l’estat de l’entrevista: ' + updateError.message);
    }
  }

  const courses: string[] = Array.from(new Set<string>(rows.map(row => row.course_name))).sort((a, b) => a.localeCompare(b, 'ca'));
  const interviewers: string[] = Array.from(new Set<string>(rows.map(row => (row.interviewer || '').trim()).filter(Boolean)))
    .sort((a, b) => a.localeCompare(b, 'ca'));
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('ca');
  const filtered = rows.filter(row => {
    const matchesSearch = !normalizedSearch ||
      row.pupil_name.toLocaleLowerCase('ca').includes(normalizedSearch) ||
      (row.interviewer || '').toLocaleLowerCase('ca').includes(normalizedSearch) ||
      (row.observations || '').toLocaleLowerCase('ca').includes(normalizedSearch);
    return matchesSearch &&
      (courseFilter === 'Tots' || row.course_name === courseFilter) &&
      (placeFilter === 'Tots' || row.place_type === placeFilter) &&
      (typeFilter === 'Tots' || (typeFilter === 'Principal' ? row.is_primary : !row.is_primary)) &&
      (interviewerFilter === 'Tots' || (row.interviewer || '').trim() === interviewerFilter);
  }).sort((a, b) => {
    // Ordenem sempre el resultat visible de més recent a més antic.
    // Les entrevistes sense data queden al final.
    const dateA = a.interview_date ? new Date(a.interview_date).getTime() : Number.NEGATIVE_INFINITY;
    const dateB = b.interview_date ? new Date(b.interview_date).getTime() : Number.NEGATIVE_INFINITY;
    const validA = Number.isFinite(dateA) ? dateA : Number.NEGATIVE_INFINITY;
    const validB = Number.isFinite(dateB) ? dateB : Number.NEGATIVE_INFINITY;
    return validB - validA || a.id.localeCompare(b.id);
  });
  const uniquePupils = new Set(filtered.map(row => row.pupil_id)).size;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return <section className="global-interviews">
    <div className="pupils-toolbar">
      <div>
        <h3>Seguiment global d’entrevistes</h3>
        <p>Una fila per cada entrevista registrada. Per modificar dades, obre l’expedient de l’alumne.</p>
      </div>
      <div className="interviews-filters">
        <label className="course-filter">Cerca alumne, entrevistador o observacions
          <input type="search" value={searchTerm} onChange={event => { setSearchTerm(event.target.value); setCurrentPage(1); }} placeholder="Escriu per cercar..." />
        </label>
        <label className="course-filter">Filtra per curs
          <select value={courseFilter} onChange={event => { setCourseFilter(event.target.value); setCurrentPage(1); }}>
            <option value="Tots">Tots els cursos</option>
            {courses.map(course => <option key={course} value={course}>{course}</option>)}
          </select>
        </label>
        <label className="course-filter">Filtra per tipus de plaça
          <select value={placeFilter} onChange={event => { setPlaceFilter(event.target.value); setCurrentPage(1); }}>
            <option value="Tots">Tots els tipus</option>
            <option value="A">Tipus A</option>
            <option value="B">Tipus B</option>
            <option value="ORDINARIA">Ordinària</option>
          </select>
        </label>
        <label className="course-filter">Tipus d’entrevista
          <select value={typeFilter} onChange={event => { setTypeFilter(event.target.value); setCurrentPage(1); }}>
            <option value="Tots">Totes</option>
            <option value="Principal">Principals</option>
            <option value="Addicional">Addicionals</option>
          </select>
        </label>
        <label className="course-filter">Entrevistador/a
          <select value={interviewerFilter} onChange={event => { setInterviewerFilter(event.target.value); setCurrentPage(1); }}>
            <option value="Tots">Tots els entrevistadors</option>
            {interviewers.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
      </div>
    </div>

    {error && <div className="auth-error" role="alert">{error}</div>}
    <div className="stats interview-stats">
      <section className="card"><small>Entrevistes registrades</small><h2>{filtered.length}</h2></section>
      <section className="card"><small>Alumnes</small><h2>{uniquePupils}</h2></section>
      <section className="card"><small>Entrevistes principals</small><h2>{filtered.filter(row => row.is_primary).length}</h2></section>
      <section className="card"><small>Entrevistes addicionals</small><h2>{filtered.filter(row => !row.is_primary).length}</h2></section>
    </div>

    {loading ? <p className="pupils-status">Carregant entrevistes…</p> : filtered.length === 0 ? (
      <div className="pupils-empty"><b>No hi ha entrevistes per mostrar</b><p>Quan es registrin entrevistes als expedients, apareixeran en aquesta taula.</p></div>
    ) : (
      <>
      <div className="pupils-table-wrap">
        <table className="pupils-table global-interviews-table">
          <thead><tr><th>Data de l’entrevista</th><th>Alumne/a</th><th>Curs</th><th>Any acadèmic</th><th>Entrevistador/a</th><th>Tipus</th><th>Estat entrevista</th><th>Estat expedient</th><th>Plaça</th><th>Observacions</th></tr></thead>
          <tbody>{paginatedRows.map(row => (
            <tr key={row.id}>
              <td>{row.interview_date ? new Date(row.interview_date).toLocaleString('ca-ES') : '—'}</td>
              <td><button className="pupil-name-link" type="button" onClick={() => onOpenPupil(row.pupil_id)}>{row.pupil_name}</button></td>
              <td>{row.course_name}</td>
              <td>{row.academic_year}</td>
              <td>{row.interviewer || '—'}</td>
              <td>{row.is_primary ? 'Principal' : 'Addicional'}</td>
              <td><select aria-label={`Estat entrevista de ${row.pupil_name}`} value={row.interview_status || 'No fet'} onChange={event => void updateInterviewStatus(row.id, event.target.value as 'No fet' | 'Fet')} className={`interview-status-select ${row.interview_status === 'Fet' ? 'is-done' : 'is-pending'}`}><option value="No fet">No fet</option><option value="Fet">Fet</option></select></td>
              <td>{row.admission_status}</td>
              <td>{row.place_type === 'ORDINARIA' ? 'Ordinària' : row.place_type || 'Sense classificar'}</td>
              <td className="interview-observations">{row.observations || '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      <div className="interviews-pagination" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '16px' }}>
        <span className="pupils-status">Mostrant {filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, filtered.length)} de {filtered.length} entrevistes</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label className="course-filter">Registres per pàgina
            <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setCurrentPage(1); }}>
              <option value={10}>10</option><option value={25}>25</option><option value={50}>50</option>
            </select>
          </label>
          <button type="button" className="secondary" disabled={safePage <= 1} onClick={() => setCurrentPage(page => Math.max(1, page - 1))}>Anterior</button>
          <span className="pupils-status">Pàgina {safePage} de {totalPages}</span>
          <button type="button" className="secondary" disabled={safePage >= totalPages} onClick={() => setCurrentPage(page => Math.min(totalPages, page + 1))}>Següent</button>
        </div>
      </div>
      </>
    )}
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
      supabase.from('admissions').select('id, pupil_id, course_offering_id, status, place_type, pre_registration_date, enrollment_date')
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
    const formal = rows.filter(a => a.status === 'Preinscripció' || a.status === 'Matrícula formalitzada' || Boolean(a.pre_registration_date) || Boolean(a.enrollment_date));
    return {
      open: rows.length - formal.length,
      pre: formal.length,
      enrolled: formal.filter(a => a.status === 'Matrícula formalitzada' || Boolean(a.enrollment_date)).length,
      byType: {
        A: formal.filter(a => a.place_type === 'A').length,
        B: formal.filter(a => a.place_type === 'B').length,
        ORDINARIA: formal.filter(a => a.place_type === 'ORDINARIA').length,
      }
    };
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
      ? await supabase.from('course_place_offers').update(payload).eq('id', existing.id)
      : await supabase.from('course_place_offers').insert(payload);
    if (result.error) { setError('No s’ha pogut desar l’oferta: ' + result.error.message); setSaving(false); return; }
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
    const { error: updateError } = await supabase.from('course_place_offers').update({
      places_a: offer.places_a - freeA,
      places_b: offer.places_b - freeB,
      places_ordinary: offer.places_ordinary + amount
    }).eq('id', offer.id);
    if (updateError) setError('No s’ha pogut convertir les places: ' + updateError.message);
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
  const totalFormal = admissions.filter(a => a.status === 'Preinscripció' || a.status === 'Matrícula formalitzada' || a.pre_registration_date || a.enrollment_date).length;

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
        <div><small>Matrícules formalitzades</small><strong>{admissions.filter(a => a.status === 'Matrícula formalitzada' || a.enrollment_date).length}</strong></div>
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
            <td>{p?.current_school || '—'}</td><td><span className={`place-category ${a.place_type === 'A' ? 'cat-a' : a.place_type === 'B' ? 'cat-b' : a.place_type === 'ORDINARIA' ? 'cat-ordinary' : ''}`}>{a.place_type || 'Sense classificar'}</span></td>
            <td>{a.status}</td><td>{a.pre_registration_date ? new Date(a.pre_registration_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td><td>{a.enrollment_date ? new Date(a.enrollment_date + 'T00:00:00').toLocaleDateString('ca-ES') : '—'}</td>
          </tr>; })}</tbody></table>
          {filteredAdmissions.length === 0 && <p className="pupils-empty">No hi ha expedients que coincideixin amb la cerca.</p>}
        </div>
      </section>}
    </>}
  </section>;
}




type EventRegistrationRecord = {
  id: string;
  event_id: string;
  submitted_at: string;
  registration_status: 'pending' | 'reviewed' | string;
  guardian_first_name: string | null;
  guardian_last_name: string | null;
  guardian_email: string | null;
  guardian_phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  notes: string | null;
  linked_family_id: string | null;
};
type EventRegistrationPupil = {
  id: string;
  registration_id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  current_school: string | null;
  requested_course: string | null;
  linked_pupil_id: string | null;
};
type EventRegistrationCounts = { registrations: number; pupils: number; pending: number; reviewed: number };

type OpenDayRecord = {
  id: string;
  academic_year_id: string;
  event_name: string;
  event_date: string;
  end_time: string | null;
  description: string | null;
  event_type: string | null;
  registration_form_url: string | null;
  event_status: string;
};

function EventsSection({ role }: { role: string }) {
  const [events, setEvents] = useState<OpenDayRecord[]>([]);
  const [registrationCounts, setRegistrationCounts] = useState<Record<string, EventRegistrationCounts>>({});
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [registrationPupils, setRegistrationPupils] = useState<EventRegistrationPupil[]>([]);
  const [registrationsLoading, setRegistrationsLoading] = useState(false);
  const [registrationsError, setRegistrationsError] = useState('');
  const [updatingRegistrationId, setUpdatingRegistrationId] = useState<string | null>(null);
  const [familyLinkRegistrationId, setFamilyLinkRegistrationId] = useState<string | null>(null);
  const [familyMatches, setFamilyMatches] = useState<Array<{ id: string; family_name: string; guardian_names: string[] }>>([]);
  const [familyMatchLoading, setFamilyMatchLoading] = useState(false);
  const [familyLinkSaving, setFamilyLinkSaving] = useState(false);
  const [familyLinkError, setFamilyLinkError] = useState('');
  const [familyLinkMessage, setFamilyLinkMessage] = useState('');
  const [newFamilyName, setNewFamilyName] = useState('');
  const [pupilLinkId, setPupilLinkId] = useState<string | null>(null);
  const [pupilMatches, setPupilMatches] = useState<Array<{ id: string; first_name: string; last_name: string; birth_date: string | null; current_school: string | null; family_id: string | null }>>([]);
  const [pupilMatchLoading, setPupilMatchLoading] = useState(false);
  const [pupilLinkSaving, setPupilLinkSaving] = useState(false);
  const [pupilLinkError, setPupilLinkError] = useState('');
  const [pupilLinkMessage, setPupilLinkMessage] = useState('');
  const [admissionCreatingId, setAdmissionCreatingId] = useState<string | null>(null);
  const [admissionMessages, setAdmissionMessages] = useState<Record<string, string>>({});
  const [admissionErrors, setAdmissionErrors] = useState<Record<string, string>>({});
  const [years, setYears] = useState<AcademicYearOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [yearId, setYearId] = useState('');
  const [eventName, setEventName] = useState('');
  const [eventType, setEventType] = useState('Portes obertes');
  const [eventDate, setEventDate] = useState('');
  const [endTime, setEndTime] = useState('');
  const [description, setDescription] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [eventStatus, setEventStatus] = useState('planned');

  const isAdmin = role === 'admin';

  async function loadEvents() {
    if (!supabase) {
      setError('No hi ha connexió amb Supabase.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const [{ data: yearRows, error: yearError }, { data: eventRows, error: eventError }] = await Promise.all([
      supabase.from('academic_years').select('id, name, is_active').order('start_date', { ascending: false }),
      supabase.from('open_days')
        .select('id, academic_year_id, event_name, event_date, end_time, description, event_type, registration_form_url, event_status')
        .order('event_date', { ascending: false })
    ]);
    if (yearError || eventError) {
      setError('No s’han pogut carregar els esdeveniments: ' + (yearError?.message || eventError?.message));
      setLoading(false);
      return;
    }
    const yearOptions = (yearRows ?? []) as AcademicYearOption[];
    const eventOptions = (eventRows ?? []) as OpenDayRecord[];
    setYears(yearOptions);
    const activeYear = yearOptions.find(year => year.is_active) || yearOptions[0];
    if (!yearId && activeYear) setYearId(activeYear.id);
    setEvents(eventOptions);

    const { data: registrationRows, error: registrationError } = await supabase
      .from('event_registrations')
      .select('id, event_id, registration_status')
      .in('event_id', eventOptions.map(item => item.id));
    if (registrationError) {
      setError('Els esdeveniments s’han carregat, però no s’han pogut consultar els recomptes d’inscripcions: ' + registrationError.message);
      setRegistrationCounts({});
    } else {
      const counts: Record<string, EventRegistrationCounts> = {};
      eventOptions.forEach(item => { counts[item.id] = { registrations: 0, pupils: 0, pending: 0, reviewed: 0 }; });
      (registrationRows ?? []).forEach((row: any) => {
        const count = counts[row.event_id];
        if (!count) return;
        count.registrations += 1;
        if (row.registration_status === 'pending') count.pending += 1;
        if (row.registration_status === 'reviewed') count.reviewed += 1;
      });
      const registrationIds = (registrationRows ?? []).map((row: any) => row.id);
      if (registrationIds.length) {
        const { data: pupilRows, error: pupilCountError } = await supabase
          .from('event_registration_pupils').select('id, registration_id').in('registration_id', registrationIds);
        if (pupilCountError) {
          setError('S’han carregat les inscripcions, però no s’ha pogut completar el recompte d’alumnes: ' + pupilCountError.message);
        } else {
          const registrationEvent = new Map((registrationRows ?? []).map((row: any) => [row.id, row.event_id]));
          (pupilRows ?? []).forEach((row: any) => {
            const eventId = registrationEvent.get(row.registration_id) as string | undefined;
            if (eventId && counts[eventId]) counts[eventId].pupils += 1;
          });
        }
      }
      setRegistrationCounts(counts);
    }
    setLoading(false);
  }

  async function openEventRegistrations(eventId: string) {
    if (!supabase) return;
    if (selectedEventId === eventId) {
      setSelectedEventId(null);
      setRegistrations([]);
      setRegistrationPupils([]);
      setRegistrationsError('');
      return;
    }
    setSelectedEventId(eventId);
    setRegistrationsLoading(true);
    setRegistrationsError('');
    setRegistrations([]);
    setRegistrationPupils([]);
    const { data: rows, error: queryError } = await supabase
      .from('event_registrations')
      .select('id, event_id, submitted_at, registration_status, guardian_first_name, guardian_last_name, guardian_email, guardian_phone, address, postal_code, city, notes, linked_family_id')
      .eq('event_id', eventId)
      .order('submitted_at', { ascending: false });
    if (queryError) {
      setRegistrationsError('No s’han pogut carregar les inscripcions: ' + queryError.message);
      setRegistrationsLoading(false);
      return;
    }
    const registrationRows = (rows ?? []) as EventRegistrationRecord[];
    setRegistrations(registrationRows);
    if (registrationRows.length) {
      const { data: pupilRows, error: pupilError } = await supabase
        .from('event_registration_pupils')
        .select('id, registration_id, first_name, last_name, birth_date, current_school, requested_course, linked_pupil_id')
        .in('registration_id', registrationRows.map(row => row.id))
        .order('created_at', { ascending: true });
      if (pupilError) setRegistrationsError('Les inscripcions s’han carregat, però no els alumnes: ' + pupilError.message);
      else setRegistrationPupils((pupilRows ?? []) as EventRegistrationPupil[]);
    }
    setRegistrationsLoading(false);
  }

  async function openFamilyLinker(registration: EventRegistrationRecord) {
    if (!supabase || !isAdmin) return;
    setFamilyLinkRegistrationId(registration.id);
    setFamilyMatches([]);
    setFamilyLinkError('');
    setFamilyLinkMessage('');
    setFamilyMatchLoading(true);
    setNewFamilyName(`Família ${registration.guardian_last_name || ''}`.trim());
    if (registration.linked_family_id) {
      setFamilyLinkMessage('Aquesta inscripció ja està vinculada a una família. Pots seleccionar una altra família només després de revisar-ne les dades.');
    }

    const email = registration.guardian_email?.trim();
    const phone = registration.guardian_phone?.trim();
    if (!email && !phone) {
      setFamilyLinkError('La inscripció no conté correu electrònic ni telèfon per buscar coincidències. Pots crear una família nova.');
      setFamilyMatchLoading(false);
      return;
    }

    const queries = await Promise.all([
      email ? supabase.from('guardians').select('id, family_id, first_name, last_name, email, phone').ilike('email', email) : Promise.resolve({ data: [], error: null } as any),
      phone ? supabase.from('guardians').select('id, family_id, first_name, last_name, email, phone').eq('phone', phone) : Promise.resolve({ data: [], error: null } as any),
    ]);
    const lookupError = queries.find(result => result.error)?.error;
    if (lookupError) {
      setFamilyLinkError('No s’han pogut cercar famílies coincidents: ' + lookupError.message);
      setFamilyMatchLoading(false);
      return;
    }
    const guardians = [...(queries[0].data ?? []), ...(queries[1].data ?? [])];
    const byId = new Map(guardians.map((guardian: any) => [guardian.id, guardian]));
    const familyIds = [...new Set(guardians.map((guardian: any) => guardian.family_id).filter(Boolean))] as string[];
    if (familyIds.length) {
      const { data: familyRows, error: familyError } = await supabase.from('families').select('id, family_name').in('id', familyIds);
      if (familyError) {
        setFamilyLinkError('S’han trobat contactes coincidents, però no s’han pogut consultar les famílies: ' + familyError.message);
        setFamilyMatchLoading(false);
        return;
      }
      setFamilyMatches((familyRows ?? []).map((family: any) => ({
        id: family.id,
        family_name: family.family_name,
        guardian_names: [...byId.values()].filter((guardian: any) => guardian.family_id === family.id).map((guardian: any) => `${guardian.first_name} ${guardian.last_name || ''}`.trim()),
      })));
    }
    setFamilyMatchLoading(false);
  }

  async function linkRegistrationToFamily(registration: EventRegistrationRecord, familyId: string) {
    if (!supabase || !isAdmin) return;
    setFamilyLinkSaving(true);
    setFamilyLinkError('');
    const { error: updateError } = await supabase.from('event_registrations').update({ linked_family_id: familyId }).eq('id', registration.id);
    if (updateError) {
      setFamilyLinkError('No s’ha pogut vincular la família: ' + updateError.message);
    } else {
      setRegistrations(current => current.map(row => row.id === registration.id ? { ...row, linked_family_id: familyId } : row));
      setFamilyLinkMessage('Família vinculada correctament a la inscripció.');
    }
    setFamilyLinkSaving(false);
  }

  async function createFamilyFromRegistration(registration: EventRegistrationRecord) {
    if (!supabase || !isAdmin) return;
    if (!newFamilyName.trim()) {
      setFamilyLinkError('Indica el nom de la família abans de crear-la.');
      return;
    }
    setFamilyLinkSaving(true);
    setFamilyLinkError('');
    const { data: family, error: familyError } = await supabase.from('families').insert({
      family_name: newFamilyName.trim(),
      address: registration.address,
      postal_code: registration.postal_code,
      city: registration.city,
    }).select('id, family_name').single();
    if (familyError || !family) {
      setFamilyLinkError('No s’ha pogut crear la família: ' + (familyError?.message || 'No s’ha retornat el registre creat.'));
      setFamilyLinkSaving(false);
      return;
    }
    const { error: guardianError } = await supabase.from('guardians').insert({
      family_id: family.id,
      first_name: registration.guardian_first_name?.trim() || 'Tutor/a',
      last_name: registration.guardian_last_name?.trim() || null,
      relationship: 'Tutor/a legal',
      phone: registration.guardian_phone,
      email: registration.guardian_email,
    });
    if (guardianError) {
      setFamilyLinkError('La família s’ha creat, però no s’ha pogut crear el contacte del tutor: ' + guardianError.message + '. No tornis a crear la família; revisa-la abans de continuar.');
      setFamilyLinkSaving(false);
      return;
    }
    await linkRegistrationToFamily(registration, family.id);
    setFamilyLinkSaving(false);
  }

  async function openPupilLinker(child: EventRegistrationPupil) {
    if (!supabase || !isAdmin) return;
    setPupilLinkId(child.id);
    setPupilMatches([]);
    setPupilLinkError('');
    setPupilLinkMessage('');
    setPupilMatchLoading(true);
    // Cerca àmplia pel nom i, quan existeix, la data de naixement.
    // Si els cognoms de la inscripció són buits, no filtrem per cognoms:
    // així detectem fitxes existents amb cognoms també buits o encara no informats.
    let query = supabase.from('pupils')
      .select('id, first_name, last_name, birth_date, current_school, family_id')
      .ilike('first_name', child.first_name.trim());
    if (child.birth_date) query = query.eq('birth_date', child.birth_date);
    const { data, error: searchError } = await query.limit(50);
    if (searchError) {
      setPupilLinkError('No s’ha pogut cercar l’alumne al CRM: ' + searchError.message);
    } else {
      const normalizedSurname = (child.last_name || '').trim().toLocaleLowerCase('ca');
      const candidates = (data ?? []).filter((candidate: any) => {
        if (!normalizedSurname) return true;
        return (candidate.last_name || '').trim().toLocaleLowerCase('ca') === normalizedSurname;
      }) as Array<{ id: string; first_name: string; last_name: string; birth_date: string | null; current_school: string | null; family_id: string | null }>;
      setPupilMatches(candidates);
      if (child.linked_pupil_id) setPupilLinkMessage('Aquest alumne ja està vinculat a una fitxa del CRM. Revisa les dades abans de canviar la vinculació.');
      else if (candidates.length) setPupilLinkMessage('Hem trobat possibles coincidències pel nom' + (child.birth_date ? ' i la data de naixement' : '') + '. Revisa-les abans de crear una fitxa nova.');
      else setPupilLinkMessage('No s’han trobat coincidències amb les dades disponibles. Pots crear una fitxa nova si has comprovat les dades.');
    }
    setPupilMatchLoading(false);
  }

  async function linkRegistrationPupil(child: EventRegistrationPupil, pupilId: string) {
    if (!supabase || !isAdmin) return;
    setPupilLinkSaving(true);
    setPupilLinkError('');
    const { error: updateError } = await supabase.from('event_registration_pupils').update({ linked_pupil_id: pupilId }).eq('id', child.id);
    if (updateError) setPupilLinkError('No s’ha pogut vincular l’alumne: ' + updateError.message);
    else {
      setRegistrationPupils(current => current.map(row => row.id === child.id ? { ...row, linked_pupil_id: pupilId } : row));
      setPupilLinkMessage('Alumne vinculat correctament a la fitxa del CRM.');
    }
    setPupilLinkSaving(false);
  }

  async function createPupilFromRegistration(registration: EventRegistrationRecord, child: EventRegistrationPupil) {
    if (!supabase || !isAdmin) return;
    if (!registration.linked_family_id) {
      setPupilLinkError('Primer cal vincular la família de la inscripció.');
      return;
    }
    setPupilLinkSaving(true);
    setPupilLinkError('');
    const { data: pupil, error: createError } = await supabase.from('pupils').insert({
      family_id: registration.linked_family_id,
      first_name: child.first_name.trim(),
      last_name: child.last_name.trim(),
      birth_date: child.birth_date,
      current_school: child.current_school,
    }).select('id').single();
    if (createError || !pupil) {
      setPupilLinkError('No s’ha pogut crear la fitxa de l’alumne: ' + (createError?.message || 'No s’ha retornat el registre creat.'));
      setPupilLinkSaving(false);
      return;
    }
    await linkRegistrationPupil(child, pupil.id);
    setPupilLinkSaving(false);
  }

  async function createAdmissionFromRegistration(registration: EventRegistrationRecord, child: EventRegistrationPupil) {
    if (!supabase || !isAdmin) return;
    if (!child.linked_pupil_id) {
      setAdmissionErrors(current => ({ ...current, [child.id]: 'Primer cal vincular l’alumne amb una fitxa del CRM.' }));
      return;
    }
    const event = events.find(item => item.id === registration.event_id);
    if (!event?.academic_year_id) {
      setAdmissionErrors(current => ({ ...current, [child.id]: 'L’esdeveniment no té un any acadèmic assignat.' }));
      return;
    }
    const requested = (child.requested_course || '').trim().toLocaleLowerCase('ca');
    const courseCode = requested.includes('eso') && requested.includes('1r') ? 'S1'
      : requested.includes('eso') && requested.includes('2n') ? 'S2'
      : requested.includes('eso') && requested.includes('3r') ? 'S3'
      : requested.includes('eso') && requested.includes('4t') ? 'S4'
      : requested.includes('i3') ? 'I3'
      : requested.includes('i4') ? 'I4'
      : requested.includes('i5') ? 'I5'
      : requested.includes('prim') && requested.includes('1r') ? 'P1'
      : requested.includes('prim') && requested.includes('2n') ? 'P2'
      : requested.includes('prim') && requested.includes('3r') ? 'P3'
      : requested.includes('prim') && requested.includes('4t') ? 'P4'
      : requested.includes('prim') && requested.includes('5è') ? 'P5'
      : requested.includes('prim') && requested.includes('6è') ? 'P6'
      : requested.match(/^[spi][1-6]$/i)?.[0]?.toUpperCase() || null;
    if (!courseCode) {
      setAdmissionErrors(current => ({ ...current, [child.id]: `No podem identificar automàticament l’oferta per al curs «${child.requested_course || 'no indicat'}».` }));
      return;
    }
    setAdmissionCreatingId(child.id);
    setAdmissionErrors(current => ({ ...current, [child.id]: '' }));
    setAdmissionMessages(current => ({ ...current, [child.id]: '' }));
    const { data: offering, error: offeringError } = await supabase.from('course_offerings')
      .select('id').eq('academic_year_id', event.academic_year_id).eq('course_name', courseCode).maybeSingle();
    if (offeringError || !offering) {
      setAdmissionErrors(current => ({ ...current, [child.id]: 'No s’ha pogut identificar l’oferta del curs ' + courseCode + ': ' + (offeringError?.message || 'No existeix per a l’any acadèmic de l’esdeveniment.') }));
      setAdmissionCreatingId(null);
      return;
    }
    const { data: existing, error: existingError } = await supabase.from('admissions')
      .select('id, status, course_offering_id, source, first_contact_date')
      .eq('pupil_id', child.linked_pupil_id).eq('academic_year_id', event.academic_year_id).limit(1);
    if (existingError) {
      setAdmissionErrors(current => ({ ...current, [child.id]: 'No s’ha pogut comprovar si ja existeix un expedient: ' + existingError.message }));
      setAdmissionCreatingId(null);
      return;
    }
    if (existing?.length) {
      const currentAdmission = existing[0];
      const existingCourse = courseCode;
      setAdmissionMessages(current => ({ ...current, [child.id]: `Ja existeix un expedient per a ${existingCourse} (${years.find(y => y.id === event.academic_year_id)?.name || 'aquest any acadèmic'}). Estat: ${currentAdmission.status || 'sense estat indicat'}. Identificador: ${currentAdmission.id}. No s’ha creat cap duplicat.` }));
      setAdmissionCreatingId(null);
      return;
    }
    const { error: insertError } = await supabase.from('admissions').insert({
      pupil_id: child.linked_pupil_id,
      academic_year_id: event.academic_year_id,
      course_offering_id: offering.id,
      status: 'Nou contacte',
      source: 'Portes obertes',
      place_type: 'ORDINARIA',
      first_contact_date: registration.submitted_at.slice(0, 10),
    });
    if (insertError) {
      setAdmissionErrors(current => ({ ...current, [child.id]: 'No s’ha pogut crear l’expedient: ' + insertError.message }));
    } else {
      setAdmissionMessages(current => ({ ...current, [child.id]: `Expedient d’admissió creat correctament per a ${courseCode} (${years.find(y => y.id === event.academic_year_id)?.name || 'any acadèmic'}).` }));
    }
    setAdmissionCreatingId(null);
  }

  async function updateRegistrationStatus(registration: EventRegistrationRecord, nextStatus: 'pending' | 'reviewed') {
    if (!supabase || !isAdmin) return;
    const previousStatus = registration.registration_status;
    setUpdatingRegistrationId(registration.id);
    setRegistrationsError('');
    const { error: updateError } = await supabase
      .from('event_registrations').update({ registration_status: nextStatus }).eq('id', registration.id);
    if (updateError) {
      setRegistrationsError('No s’ha pogut actualitzar l’estat: ' + updateError.message);
    } else {
      setRegistrations(current => current.map(row => row.id === registration.id ? { ...row, registration_status: nextStatus } : row));
      setRegistrationCounts(current => {
        const next = { ...current };
        const count = next[registration.event_id];
        if (count) next[registration.event_id] = {
          ...count,
          pending: count.pending + (nextStatus === 'pending' ? 1 : 0) - (previousStatus === 'pending' ? 1 : 0),
          reviewed: count.reviewed + (nextStatus === 'reviewed' ? 1 : 0) - (previousStatus === 'reviewed' ? 1 : 0),
        };
        return next;
      });
      setMessage('Estat de revisió actualitzat.');
    }
    setUpdatingRegistrationId(null);
  }

  useEffect(() => { void loadEvents(); }, []);

  function resetForm() {
    setEditingId(null);
    setEventName('');
    setEventType('Portes obertes');
    setEventDate('');
    setEndTime('');
    setDescription('');
    setFormUrl('');
    setEventStatus('planned');
    const activeYear = years.find(year => year.is_active) || years[0];
    setYearId(activeYear?.id || '');
    setShowForm(false);
  }

  function startEdit(item: OpenDayRecord) {
    setEditingId(item.id);
    setYearId(item.academic_year_id);
    setEventName(item.event_name);
    setEventType(item.event_type || 'Altres');
    const localDate = new Date(item.event_date);
    localDate.setMinutes(localDate.getMinutes() - localDate.getTimezoneOffset());
    setEventDate(localDate.toISOString().slice(0, 16));
    setEndTime(item.end_time || '');
    setDescription(item.description || '');
    setFormUrl(item.registration_form_url || '');
    setEventStatus(item.event_status || 'planned');
    setShowForm(true);
    setError('');
    setMessage('');
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !isAdmin) return;
    if (!yearId || !eventName.trim() || !eventDate) {
      setError('Cal indicar el curs acadèmic, el nom i la data de l’esdeveniment.');
      return;
    }
    if (formUrl.trim() && !/^https?:\/\//i.test(formUrl.trim())) {
      setError('L’enllaç del formulari ha de començar per https:// o http://.');
      return;
    }
    setSaving(true);
    setError('');
    setMessage('');
    const payload = {
      academic_year_id: yearId,
      event_name: eventName.trim(),
      event_type: eventType,
      event_date: new Date(eventDate).toISOString(),
      end_time: endTime || null,
      description: description.trim() || null,
      registration_form_url: formUrl.trim() || null,
      event_status: eventStatus,
    };
    const result = editingId
      ? await supabase.from('open_days').update(payload).eq('id', editingId)
      : await supabase.from('open_days').insert(payload);
    if (result.error) {
      setError('No s’ha pogut desar l’esdeveniment: ' + result.error.message);
      setSaving(false);
      return;
    }
    setMessage(editingId ? 'Esdeveniment actualitzat correctament.' : 'Esdeveniment creat correctament.');
    resetForm();
    await loadEvents();
    setSaving(false);
  }

  async function handleDelete(item: OpenDayRecord) {
    if (!supabase || !isAdmin) return;
    if (!window.confirm(`Vols eliminar l’esdeveniment «${item.event_name}»? Aquesta acció no es pot desfer.`)) return;
    setError('');
    setMessage('');
    const { error: deleteError } = await supabase.from('open_days').delete().eq('id', item.id);
    if (deleteError) {
      setError('No s’ha pogut eliminar l’esdeveniment: ' + deleteError.message);
      return;
    }
    setMessage('Esdeveniment eliminat correctament.');
    await loadEvents();
  }

  const yearName = new Map(years.map(year => [year.id, year.name]));
  const statusLabels: Record<string, string> = {
    planned: 'Previst',
    open: 'Inscripcions obertes',
    closed: 'Tancat',
    cancelled: 'Cancel·lat',
  };

  return <section className="card">
    <div className="pupils-toolbar">
      <div>
        <h3>Gestió d’esdeveniments</h3>
        <p>Portes obertes, aula oberta i jornades informatives del centre.</p>
      </div>
      {isAdmin && <button className="primary" type="button" onClick={() => { resetForm(); setShowForm(true); setError(''); setMessage(''); }}>
        <Plus size={16} /> Nou esdeveniment
      </button>}
    </div>

    {error && <div className="auth-error" role="alert">{error}</div>}
    {message && <p className="pupils-status" role="status">{message}</p>}

    {showForm && isAdmin && <form className="pupil-form" onSubmit={handleSave}>
      <h3>{editingId ? 'Editar esdeveniment' : 'Crear esdeveniment'}</h3>
      <div className="pupil-form-grid">
        <label>Nom de l’esdeveniment *
          <input required maxLength={180} value={eventName} onChange={e => setEventName(e.target.value)} placeholder="Ex. Portes obertes 2027" />
        </label>
        <label>Tipus
          <select value={eventType} onChange={e => setEventType(e.target.value)}>
            <option>Portes obertes</option>
            <option>Aula oberta</option>
            <option>Jornada informativa</option>
            <option>Altres</option>
          </select>
        </label>
        <label>Curs acadèmic *
          <select required value={yearId} onChange={e => setYearId(e.target.value)}>
            <option value="">Selecciona un curs</option>
            {years.map(year => <option key={year.id} value={year.id}>{year.name}{year.is_active ? ' · Actiu' : ''}</option>)}
          </select>
        </label>
        <label>Data i hora d’inici *
          <input required type="datetime-local" value={eventDate} onChange={e => setEventDate(e.target.value)} />
        </label>
        <label>Hora de finalització
          <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} />
        </label>
        <label>Estat
          <select value={eventStatus} onChange={e => setEventStatus(e.target.value)}>
            <option value="planned">Previst</option>
            <option value="open">Inscripcions obertes</option>
            <option value="closed">Tancat</option>
            <option value="cancelled">Cancel·lat</option>
          </select>
        </label>
        <label className="pupil-notes-field">Enllaç de Google Forms
          <input type="url" maxLength={1000} value={formUrl} onChange={e => setFormUrl(e.target.value)} placeholder="https://forms.gle/..." />
        </label>
        <label className="pupil-notes-field">Descripció
          <textarea rows={3} maxLength={3000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Informació de la jornada..." />
        </label>
      </div>
      <div className="pupil-form-actions">
        <button className="secondary" type="button" onClick={resetForm}>Cancel·lar</button>
        <button className="primary" type="submit" disabled={saving}>{saving ? 'Desant…' : 'Desar esdeveniment'}</button>
      </div>
    </form>}

    {loading ? <p className="pupils-status">Carregant esdeveniments…</p> : events.length === 0 ? (
      <div className="empty"><h3>Encara no hi ha esdeveniments</h3><p>{isAdmin ? 'Crea el primer esdeveniment amb el botó «Nou esdeveniment».' : 'Quan es creïn esdeveniments, apareixeran en aquesta secció.'}</p></div>
    ) : <div className="places-table-wrap">
      <table className="places-table">
        <thead><tr><th>Esdeveniment</th><th>Tipus</th><th>Data i hora</th><th>Curs acadèmic</th><th>Estat</th><th>Inscripcions</th><th>Formulari</th>{isAdmin && <th>Accions</th>}</tr></thead>
        <tbody>{events.map(item => {
          const count = registrationCounts[item.id] || { registrations: 0, pupils: 0, pending: 0, reviewed: 0 };
          return <tr key={item.id}>
            <td><b>{item.event_name}</b>{item.description && <div><small>{item.description}</small></div>}</td>
            <td>{item.event_type || '—'}</td>
            <td>{new Date(item.event_date).toLocaleString('ca-ES', { dateStyle: 'short', timeStyle: 'short' })}{item.end_time ? ` – ${item.end_time.slice(0,5)}` : ''}</td>
            <td>{yearName.get(item.academic_year_id) || '—'}</td>
            <td>{statusLabels[item.event_status] || item.event_status}</td>
            <td><b>{count.registrations}</b> inscripcions · {count.pupils} alumnes<div><small>{count.pending} pendents · {count.reviewed} revisades</small></div><button type="button" className="secondary" onClick={() => void openEventRegistrations(item.id)}>{selectedEventId === item.id ? 'Tancar detall' : 'Veure inscripcions'}</button></td>
            <td>{item.registration_form_url ? <a href={item.registration_form_url} target="_blank" rel="noreferrer">Obrir formulari</a> : '—'}</td>
            {isAdmin && <td><div className="pupil-form-actions"><button className="secondary" type="button" onClick={() => startEdit(item)}>Editar</button><button className="secondary" type="button" onClick={() => void handleDelete(item)}>Eliminar</button></div></td>}
          </tr>;
        })}</tbody>
      </table>
      {selectedEventId && <section className="pupil-profile" aria-label="Detall de les inscripcions">
        <div className="pupil-profile-header"><div><span className="pupil-profile-kicker">INSCRIPCIONS DE L’ESDEVENIMENT</span><h3>{events.find(item => item.id === selectedEventId)?.event_name}</h3><p>{registrations.length} inscripcions · {registrationPupils.length} alumnes</p></div><button className="secondary" type="button" onClick={() => { setSelectedEventId(null); setRegistrations([]); setRegistrationPupils([]); }}>Tancar detall</button></div>
        {registrationsError && <div className="auth-error" role="alert">{registrationsError}</div>}
        {registrationsLoading ? <p className="pupils-status">Carregant inscripcions…</p> : registrations.length === 0 ? <p className="pupils-empty">Encara no hi ha inscripcions per a aquest esdeveniment.</p> : <div className="pupil-guardian-list" style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: '12px', width: '100%' }}>
          {registrations.map(registration => {
            const children = registrationPupils.filter(pupil => pupil.registration_id === registration.id);
            const guardianName = `${registration.guardian_first_name || ''} ${registration.guardian_last_name || ''}`.trim() || 'Tutor/a no indicat';
            return <article className="pupil-guardian-item" key={registration.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(180px, 220px)', alignItems: 'start', gap: '12px', width: '100%', maxWidth: 'none', boxSizing: 'border-box', margin: 0 }}>
              <div style={{ minWidth: 0 }}><small>Tutor/a · {new Date(registration.submitted_at).toLocaleString('ca-ES')}</small><b>{guardianName}</b><span>{registration.guardian_email || 'Sense correu'} · {registration.guardian_phone || 'Sense telèfon'}</span>{(registration.address || registration.city || registration.postal_code) && <small>{[registration.address, registration.postal_code, registration.city].filter(Boolean).join(', ')}</small>}</div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div><small>Vinculació amb el CRM</small><b>{registration.linked_family_id ? 'Família vinculada' : 'Família pendent de vincular'}</b></div>
                {isAdmin && <button type="button" className="secondary" onClick={() => void openFamilyLinker(registration)}>{registration.linked_family_id ? 'Revisar família vinculada' : 'Vincular / crear família'}</button>}
              </div>
              {familyLinkRegistrationId === registration.id && isAdmin && <div className="pupil-family-section" style={{ gridColumn: '1 / -1', width: '100%', boxSizing: 'border-box' }}>
                <h4>Vincular família al CRM</h4>
                <p className="pupils-status">Busquem coincidències pel correu electrònic i el telèfon del tutor. Revisa els resultats abans de vincular.</p>
                {familyMatchLoading ? <p className="pupils-status">Cercant famílies coincidents…</p> : familyMatches.length ? <div className="pupil-sibling-candidates">
                  {familyMatches.map(family => <div className="pupil-sibling-candidate" key={family.id}><div><b>{family.family_name}</b><small>{family.guardian_names.join(', ') || 'Contacte familiar coincident'}</small></div><button type="button" className="secondary" disabled={familyLinkSaving} onClick={() => void linkRegistrationToFamily(registration, family.id)}>Vincular aquesta família</button></div>)}
                </div> : !familyMatchLoading && <p className="pupils-status">No s’han trobat famílies coincidents amb les dades de contacte disponibles.</p>}
                <div className="pupil-form" style={{ marginTop: '12px' }}>
                  <h4>Crear una família nova</h4>
                  {familyMatches.length > 0 && <p className="auth-error">Ja hi ha possibles coincidències. Crea una família nova només si has comprovat que no és cap de les famílies mostrades.</p>}
                  <label>Nom de la família *<input maxLength={150} value={newFamilyName} onChange={event => setNewFamilyName(event.target.value)} /></label>
                  <div className="pupil-form-actions"><button type="button" className="secondary" onClick={() => { setFamilyLinkRegistrationId(null); setFamilyLinkError(''); setFamilyLinkMessage(''); }}>Tancar</button><button type="button" className="primary" disabled={familyLinkSaving || familyMatchLoading} onClick={() => void createFamilyFromRegistration(registration)}>{familyLinkSaving ? 'Desant…' : 'Crear família i tutor'}</button></div>
                </div>
                {familyLinkError && <div className="auth-error" role="alert">{familyLinkError}</div>}
                {familyLinkMessage && <div className="auth-message" role="status">{familyLinkMessage}</div>}
              </div>}
              <div><small>Estat de revisió</small>{isAdmin ? <select aria-label={`Estat de revisió de ${guardianName}`} value={registration.registration_status} disabled={updatingRegistrationId === registration.id} onChange={event => void updateRegistrationStatus(registration, event.target.value as 'pending' | 'reviewed')}><option value="pending">Pendent</option><option value="reviewed">Revisada</option></select> : <b>{registration.registration_status === 'reviewed' ? 'Revisada' : registration.registration_status === 'pending' ? 'Pendent' : registration.registration_status}</b>}</div>
              <div className="pupil-notes-field" style={{ gridColumn: '1 / -1', minWidth: 0, width: '100%', boxSizing: 'border-box' }}><small>Alumnes inscrits ({children.length})</small>{children.length ? children.map(child => <div key={child.id} className="pupil-sibling-item" style={{ display: 'block' }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}><div><b>{child.first_name} {child.last_name}</b><small>{[child.requested_course, child.current_school, child.birth_date ? new Date(child.birth_date + 'T00:00:00').toLocaleDateString('ca-ES') : null].filter(Boolean).join(' · ') || 'Dades complementàries no indicades'}</small><small>{child.linked_pupil_id ? 'Fitxa del CRM vinculada' : 'Pendent de vincular al CRM'}</small></div><div className="pupil-form-actions">{isAdmin && <button type="button" className="secondary" onClick={() => void openPupilLinker(child)}>{child.linked_pupil_id ? 'Revisar vinculació' : 'Vincular / crear alumne'}</button>}{isAdmin && child.linked_pupil_id && <button type="button" className="primary" disabled={admissionCreatingId === child.id} onClick={() => void createAdmissionFromRegistration(registration, child)}>{admissionCreatingId === child.id ? 'Creant expedient…' : 'Crear expedient d’admissió'}</button>}</div></div>{admissionErrors[child.id] && <div className="auth-error" role="alert">{admissionErrors[child.id]}</div>}{admissionMessages[child.id] && <div className="auth-message" role="status">{admissionMessages[child.id]}</div>}{pupilLinkId === child.id && isAdmin && <div className="pupil-family-section" style={{ marginTop: '10px' }}><h4>Vincular alumne al CRM</h4><p className="pupils-status">Cerquem coincidències pel nom i els cognoms{child.birth_date ? ' i la data de naixement' : ''}. Revisa les dades abans de vincular.</p>{pupilMatchLoading ? <p className="pupils-status">Cercant alumnes coincidents…</p> : pupilMatches.length ? <div className="pupil-sibling-candidates">{pupilMatches.map(match => <div className="pupil-sibling-candidate" key={match.id}><div><b>{match.first_name} {match.last_name}</b><small>{[match.birth_date, match.current_school, match.family_id === registration.linked_family_id ? 'Mateixa família' : match.family_id ? 'Associat a una altra família' : 'Sense família vinculada'].filter(Boolean).join(' · ')}</small></div><button type="button" className="secondary" disabled={pupilLinkSaving} onClick={() => void linkRegistrationPupil(child, match.id)}>Vincular aquesta fitxa</button></div>)}</div> : !pupilMatchLoading && <p className="pupils-status">No s’han trobat alumnes coincidents.</p>}{!pupilMatches.length && <div className="pupil-form"><h4>Crear una fitxa nova</h4>{!registration.linked_family_id && <p className="auth-error">Cal vincular primer la família abans de crear l’alumne.</p>}<div className="pupil-form-actions"><button type="button" className="secondary" onClick={() => { setPupilLinkId(null); setPupilLinkError(''); setPupilLinkMessage(''); }}>Tancar</button><button type="button" className="primary" disabled={pupilLinkSaving || !registration.linked_family_id || pupilMatchLoading} onClick={() => void createPupilFromRegistration(registration, child)}>{pupilLinkSaving ? 'Desant…' : 'Crear alumne i vincular'}</button></div></div>}{pupilLinkError && <div className="auth-error" role="alert">{pupilLinkError}</div>}{pupilLinkMessage && <div className="auth-message" role="status">{pupilLinkMessage}</div>}</div>}</div>) : <span>No hi ha alumnes associats.</span>}</div>
              {registration.notes && <div className="pupil-profile-notes" style={{ gridColumn: '1 / -1' }}><small>Observacions</small><p>{registration.notes}</p></div>}
            </article>;
          })}
        </div>}
      </section>}
    </div>}
  </section>;
}


export default function App() {
  const [page, setPage] = useState('Tauler');
  const [openPupilId, setOpenPupilId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [access, setAccess] = useState<AccessState>(supabaseConfigured ? 'checking' : 'unconfigured');
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState('');
  const [authError, setAuthError] = useState('');
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [gmailBusy, setGmailBusy] = useState(false);
  const [gmailError, setGmailError] = useState('');
  const [testEmailTo, setTestEmailTo] = useState('vedrunacarmesabadell@vedruna.cat');
  const [testEmailSubject, setTestEmailSubject] = useState('Prova d’enviament des de VCS Admissions');
  const [testEmailMessage, setTestEmailMessage] = useState('Aquest és un correu de prova enviat des del CRM VCS Admissions.');
  const [testEmailBusy, setTestEmailBusy] = useState(false);
  const [testEmailResult, setTestEmailResult] = useState('');
  const [testEmailError, setTestEmailError] = useState('');

  useEffect(() => {
    if (!supabase) {
      setAccess('unconfigured');
      return;
    }
    const client = supabase;

    let mounted = true;

    const checkAuthorization = async (currentSession: Session | null) => {
      if (!mounted) return;
      setSession(currentSession);
      setAuthError('');
      if (!currentSession) {
        setRole('');
        setAccess('signed-out');
        return;
      }

      const { data, error } = await client
        .from('app_users')
        .select('role, active')
        .eq('user_id', currentSession.user.id)
        .maybeSingle();

      if (!mounted) return;
      if (error || !data || data.active !== true) {
        setRole('');
        setAccess('denied');
        setAuthError(error?.message || 'Aquest compte no està autoritzat per utilitzar el CRM. Contacta amb l’administrador.');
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
      void checkAuthorization(currentSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setRole('');
    setAccess('signed-out');
  }

  async function handleGmailConnect() {
    if (!supabase || role !== 'admin' || gmailBusy) return;
    setGmailBusy(true);
    setGmailError('');
    try {
      const { data, error } = await supabase.functions.invoke('gmail-auth-start', {
        method: 'POST',
        body: {},
      });
      if (error) throw error;
      const authUrl = data?.auth_url;
      if (typeof authUrl !== 'string' || !authUrl.startsWith('https://accounts.google.com/')) {
        throw new Error(data?.error || 'La funció no ha retornat un enllaç d’autorització vàlid.');
      }
      window.location.assign(authUrl);
    } catch (err) {
      setGmailError(err instanceof Error ? err.message : 'No s’ha pogut iniciar la connexió amb Gmail.');
      setGmailBusy(false);
    }
  }

  async function handleGmailTestSend(event: FormEvent) {
    event.preventDefault();
    if (!supabase || role !== 'admin' || testEmailBusy) return;
    setTestEmailBusy(true);
    setTestEmailResult('');
    setTestEmailError('');
    try {
      const { data, error } = await supabase.functions.invoke('gmail-send', {
        method: 'POST',
        body: {
          to: testEmailTo.trim(),
          subject: testEmailSubject.trim(),
          message: testEmailMessage,
        },
      });
      if (error) throw new Error(data?.error || error.message);
      if (data?.success !== true) {
        throw new Error(data?.error || 'El servei no ha confirmat l’enviament.');
      }
      setTestEmailResult(data.message || 'Correu enviat correctament.');
    } catch (err) {
      setTestEmailError(err instanceof Error ? err.message : 'No s’ha pogut enviar el correu de prova.');
    } finally {
      setTestEmailBusy(false);
    }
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
      {access === 'denied' && authError && <div className="access-notice">{authError}</div>}
      <LoginScreen onSignedIn={currentSession => { setSession(currentSession); setAccess('checking'); }} />
    </div>;
  }

  return <div className="shell">
    <aside className={open ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><img className="brand-logo" src="/logo-escola.png" alt="Vedruna Carme Sabadell" /><div><b>VCS Admissions</b><small>GESTIÓ ESCOLAR</small></div><button className="close" onClick={() => setOpen(false)}><X /></button></div>
      <div className="school">● Centre educatiu <span>⌄</span></div>
      <label>GESTIÓ</label>
      {items.map(([name, Icon]) => <button key={name} className={page === name ? 'nav active' : 'nav'} onClick={() => { setPage(name); setOpen(false); }}><Icon size={18} />{name}</button>)}
      <div className="bottom">
        <button className="nav"><Settings size={18} />Configuració</button>
        <div className="user"><i>AD</i><div><b>{session.user.email}</b><small>{role === 'admin' ? 'Administrador' : 'Equip d’admissions'}</small></div></div>
        <button className="nav signout" onClick={handleSignOut}><LogOut size={18} />Tancar sessió</button>
      </div>
    </aside>
    {open && <button className="scrim" onClick={() => setOpen(false)} />}
    <main>
      <header><button className="hamb" onClick={() => setOpen(true)}><Menu /></button><span>VCS Admissions　/　<b>{page}</b></span><Search size={18} /></header>
      <article>
        <div className="heading"><div><small>CURS 2027–2028</small><h1>{page}</h1><p>Seguiment del procés d'admissions del centre.</p></div>{role === 'admin' && <button className="secondary" type="button" onClick={() => void handleGmailConnect()} disabled={gmailBusy}>{gmailBusy ? 'Connectant amb Google…' : 'Connectar compte de Gmail'}</button>}</div>
        {gmailError && <div className="auth-error" role="alert" style={{ marginBottom: 16 }}>{gmailError}</div>}
        {role === 'admin' && <section className="card" style={{ marginBottom: 20 }}>
          <h3>Prova d’enviament de Gmail</h3>
          <p>El correu s’enviarà des del compte institucional autoritzat. Aquesta eina només està disponible per a l’administrador.</p>
          <form onSubmit={handleGmailTestSend} style={{ display: 'grid', gap: 12, maxWidth: 680 }}>
            <label htmlFor="gmail-test-to">Destinatari</label>
            <input id="gmail-test-to" type="email" required value={testEmailTo} onChange={event => setTestEmailTo(event.target.value)} />
            <label htmlFor="gmail-test-subject">Assumpte</label>
            <input id="gmail-test-subject" type="text" required maxLength={200} value={testEmailSubject} onChange={event => setTestEmailSubject(event.target.value)} />
            <label htmlFor="gmail-test-message">Missatge</label>
            <textarea id="gmail-test-message" required maxLength={50000} rows={5} value={testEmailMessage} onChange={event => setTestEmailMessage(event.target.value)} />
            <div><button className="secondary" type="submit" disabled={testEmailBusy}>{testEmailBusy ? 'Enviant…' : 'Enviar correu de prova'}</button></div>
          </form>
          {testEmailResult && <div role="status" style={{ marginTop: 12, color: '#18794e' }}>{testEmailResult}</div>}
          {testEmailError && <div className="auth-error" role="alert" style={{ marginTop: 12 }}>{testEmailError}</div>}
        </section>}
        
        {page === 'Entrevistes' ? <PupilsSection openPupilId={openPupilId} onOpenPupilHandled={() => setOpenPupilId(null)} /> : page === 'Preinscripció' ? <PreRegistrationSection onOpenPupil={pupilId => { setOpenPupilId(pupilId); setPage('Entrevistes'); }} /> : page === 'Oferta de places' ? <PlacesSection role={role} /> : page === 'Esdeveniments' ? <EventsSection role={role} /> : page === 'Tauler' ? <>
          <div className="filters"><button>Curs 2027–2028　⌄</button><button>Totes les etapes　⌄</button><span>Entorn de prova</span></div>
          <div className="stats">{[['Expedients oberts', '58', '+12%'], ['Visites realitzades', '23', '+8%'], ['Preinscripcions', '21', '+5%'], ['Matrícules formalitzades', '16', '+3']].map(x => <section className="card" key={x[0]}><small>{x[0]}</small><h2>{x[1]}</h2><em>↗ {x[2]} respecte del curs anterior</em></section>)}</div>
          <div className="columns">
            <section className="card"><h3>Estat dels expedients</h3><p>Distribució d’exemple per fase del procés</p>{[['Nou contacte', 18], ['Primer contacte', 12], ['Visita pendent', 8], ['Visita realitzada', 15], ['Preinscripció', 21], ['Matrícula formalitzada', 16]].map(([s, n]) => <div className="stage" key={s}><span>{s}</span><div><i style={{ width: (Number(n) / 21 * 100) + '%' }} /></div><b>{n}</b></div>)}</section>
            <section className="card"><h3>Seguiments pendents</h3><p>Exemples d’accions que requereixen atenció</p>{[['Contactar famílies', '3 expedients sense resposta'], ['Preparar visites', 'Visites pendents de confirmar'], ['Revisar preinscripcions', 'Documentació pendent']].map(x => <div className="todo" key={x[0]}><b>{x[0]}</b><small>{x[1]}</small></div>)}</section>
          </div>
          <section className="card"><h3>Expedients recents</h3><p>Registres ficticis per mostrar el disseny</p><div className="table"><div><b>ALUMNE / FAMÍLIA</b><b>CURS</b><b>DATA</b><b>ESTAT</b></div>{[['Exemple: Família Garcia', 'I3', '07/11/2026', 'Visita pendent'], ['Exemple: Família Soler', '1r ESO', '06/11/2026', 'Primer contacte'], ['Exemple: Família Pujol', '1r Primària', '05/11/2026', 'Preinscripció']].map(r => <div key={r[0]}>{r.map(c => <span key={c}>{c}</span>)}</div>)}</div></section>
        </> : <section className="card empty"><h3>{page}</h3><p>Aquesta secció forma part de l'estructura inicial. La desenvoluparem i connectarem amb les dades de Supabase en els passos següents.</p><button className="secondary" onClick={() => setPage('Tauler')}>Tornar al tauler</button></section>}
        <footer>VCS Admissions · Entorn inicial de desenvolupament</footer>
      </article>
    </main>
  </div>;
}
