import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { supabase } from '../lib';
import {
  SOURCE_CHANNEL_OPTIONS,
  combineDateAndTime,
  parseAdmissionScore,
  validateOptionalEmail,
  validateOptionalPhone,
} from '../utils/admissions';

export type CompleteInterviewAcademicYear = { id: string; name: string; is_active: boolean };
export type CompleteInterviewCourseOffering = { id: string; academic_year_id: string; course_name: string; stage: string };
export type CompleteInterviewPupilOption = {
  id: string;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  current_school: string | null;
  family_id: string | null;
};
export type CompleteInterviewFamilyOption = { id: string; family_name: string };

type GuardianDraft = {
  tempKey: string;
  first_name: string;
  last_name: string;
  relationship: string;
  phone: string;
  email: string;
  is_primary: boolean;
};

type ExistingGuardianPreview = {
  id: string;
  first_name: string;
  last_name: string | null;
  relationship: string | null;
  phone: string | null;
  email: string | null;
  is_primary?: boolean;
};

type RetryTracker = {
  pupilId: string | null;
  familyId: string | null;
  guardianIds: Record<string, string>;
  admissionId: string | null;
};

const EMPTY_RETRY: RetryTracker = {
  pupilId: null,
  familyId: null,
  guardianIds: {},
  admissionId: null,
};

function todayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function nowTimeStr(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function makeGuardianDraft(relationship = 'Mare', isPrimary = false): GuardianDraft {
  return {
    tempKey: `g-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    first_name: '',
    last_name: '',
    relationship,
    phone: '',
    email: '',
    is_primary: isPrimary,
  };
}

export function CompleteInterviewForm({
  academicYears,
  pupilOptions,
  familyOptions,
  admissionStatuses,
  onCancel,
  onCreated,
}: {
  academicYears: CompleteInterviewAcademicYear[];
  pupilOptions: CompleteInterviewPupilOption[];
  familyOptions: CompleteInterviewFamilyOption[];
  admissionStatuses: readonly string[];
  onCancel: () => void;
  onCreated: (result: { pupilId: string; admissionId: string; message: string }) => void;
}) {
  // Apartat 1 — Dades de l'alumne
  const [pupilMode, setPupilMode] = useState<'new' | 'existing'>('new');
  const [pupilSearch, setPupilSearch] = useState('');
  const [selectedExistingPupilId, setSelectedExistingPupilId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [currentSchool, setCurrentSchool] = useState('');
  const [address, setAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [pupilNotes, setPupilNotes] = useState('');

  // Apartat 2 — Dades familiars i de contacte
  const [selectedFamilyId, setSelectedFamilyId] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [existingFamilyName, setExistingFamilyName] = useState('');
  const [existingGuardians, setExistingGuardians] = useState<ExistingGuardianPreview[]>([]);
  const [loadingExistingFamily, setLoadingExistingFamily] = useState(false);
  const [guardians, setGuardians] = useState<GuardianDraft[]>(() => [makeGuardianDraft('Mare', true)]);

  // Apartat 3 — Expedient d'admissió
  const [academicYearId, setAcademicYearId] = useState(() => {
    const active = academicYears.find(y => y.is_active) || academicYears[0];
    return active?.id || '';
  });
  const [courseOfferings, setCourseOfferings] = useState<CompleteInterviewCourseOffering[]>([]);
  const [courseOfferingId, setCourseOfferingId] = useState('');
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [admissionStatus, setAdmissionStatus] = useState('Nou contacte');
  const [placeType, setPlaceType] = useState('ORDINARIA');
  const [firstContactDate, setFirstContactDate] = useState(todayDateStr);
  const [preRegistrationCode, setPreRegistrationCode] = useState('');
  const [preRegistrationDate, setPreRegistrationDate] = useState('');
  const [enrollmentDate, setEnrollmentDate] = useState('');
  const [firstChoice, setFirstChoice] = useState('');
  const [secondChoice, setSecondChoice] = useState('');
  const [score, setScore] = useState('');

  // Apartat 4 — Com ens heu conegut?
  const [sourceChannels, setSourceChannels] = useState<string[]>([]);
  const [sourceOther, setSourceOther] = useState('');

  // Apartat 5 — Primera entrevista
  const [interviewDate, setInterviewDate] = useState(todayDateStr);
  const [interviewTime, setInterviewTime] = useState(nowTimeStr);
  const [interviewer, setInterviewer] = useState('');
  const [interviewStatus, setInterviewStatus] = useState<'No fet' | 'Fet'>('No fet');
  const [interviewObservations, setInterviewObservations] = useState('');

  // Estat de desament i prevenció de doble clic / reintents
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const submittingRef = useRef(false);
  const retryTrackerRef = useRef<RetryTracker>({ ...EMPTY_RETRY, guardianIds: {} });

  // Sincronitzar curs acadèmic inicial quan carregui el catàleg
  useEffect(() => {
    if (!academicYearId && academicYears.length > 0) {
      const active = academicYears.find(y => y.is_active) || academicYears[0];
      if (active) setAcademicYearId(active.id);
    }
  }, [academicYears, academicYearId]);

  // Carregar cursos ofertats per a l'any acadèmic seleccionat
  useEffect(() => {
    let active = true;
    async function loadOfferings() {
      if (!supabase || !academicYearId) {
        setCourseOfferings([]);
        setCourseOfferingId('');
        return;
      }
      setLoadingCourses(true);
      const { data, error } = await supabase
        .from('course_offerings')
        .select('id, academic_year_id, course_name, stage')
        .eq('academic_year_id', academicYearId)
        .order('course_name', { ascending: true });
      if (!active) return;
      if (error) {
        setFormError('No s’han pogut carregar els cursos sol·licitables: ' + error.message);
        setCourseOfferings([]);
      } else {
        const list = (data ?? []) as CompleteInterviewCourseOffering[];
        setCourseOfferings(list);
        setCourseOfferingId(current => (list.some(item => item.id === current) ? current : (list[0]?.id || '')));
      }
      setLoadingCourses(false);
    }
    void loadOfferings();
    return () => { active = false; };
  }, [academicYearId]);

  // Quan es selecciona un alumne existent, carregar la seva família i tutors reals de Supabase
  useEffect(() => {
    let active = true;
    async function loadExistingPupilFamily() {
      if (!supabase || pupilMode !== 'existing' || !selectedExistingPupilId) {
        if (pupilMode === 'existing') {
          setSelectedFamilyId('');
          setExistingFamilyName('');
          setExistingGuardians([]);
        }
        return;
      }
      setLoadingExistingFamily(true);
      const { data: pupilRow } = await supabase
        .from('pupils')
        .select('id, family_id')
        .eq('id', selectedExistingPupilId)
        .maybeSingle();

      const { data: links } = await supabase
        .from('pupil_guardians')
        .select('guardian_id, is_primary')
        .eq('pupil_id', selectedExistingPupilId);

      const linkRows = (links ?? []) as Array<{ guardian_id: string; is_primary: boolean }>;
      let resolvedFamId: string | null = pupilRow?.family_id || null;
      let loadedGuardians: ExistingGuardianPreview[] = [];

      if (linkRows.length > 0) {
        const { data: gRows } = await supabase
          .from('guardians')
          .select('id, family_id, first_name, last_name, relationship, phone, email')
          .in('id', linkRows.map(l => l.guardian_id));
        const gMap = new Map((gRows ?? []).map((g: any) => [g.id, g]));
        loadedGuardians = linkRows
          .map(l => {
            const g: any = gMap.get(l.guardian_id);
            if (!resolvedFamId && g?.family_id) resolvedFamId = String(g.family_id);
            return g ? { ...g, is_primary: l.is_primary } : null;
          })
          .filter(Boolean) as ExistingGuardianPreview[];
      }

      let famLabel = '';
      if (resolvedFamId) {
        const { data: famRow } = await supabase
          .from('families')
          .select('id, family_name')
          .eq('id', resolvedFamId)
          .maybeSingle();
        famLabel = famRow?.family_name || '';
      }

      if (!active) return;
      setSelectedFamilyId(resolvedFamId || '');
      setExistingFamilyName(famLabel);
      setExistingGuardians(loadedGuardians);
      // Si l'alumne ja té contactes vinculats, deixa la llista de nous tutors buida fins que l'usuari en vulgui afegir un altre
      setGuardians(loadedGuardians.length > 0 ? [] : [makeGuardianDraft('Mare', true)]);
      setLoadingExistingFamily(false);
    }
    void loadExistingPupilFamily();
    return () => { active = false; };
  }, [pupilMode, selectedExistingPupilId]);

  // Quan en mode 'new' (o 'existing' sense família) es tria una família existent manualment, carregar els seus tutors
  useEffect(() => {
    let active = true;
    async function loadSelectedFamilyGuardians() {
      if (!supabase || !selectedFamilyId) {
        if (pupilMode === 'new') {
          setExistingFamilyName('');
          setExistingGuardians([]);
        }
        return;
      }
      if (pupilMode === 'existing' && existingGuardians.length > 0) return;
      setLoadingExistingFamily(true);
      const [famRes, gRes] = await Promise.all([
        supabase.from('families').select('id, family_name').eq('id', selectedFamilyId).maybeSingle(),
        supabase.from('guardians').select('id, first_name, last_name, relationship, phone, email').eq('family_id', selectedFamilyId),
      ]);
      if (!active) return;
      setExistingFamilyName(famRes.data?.family_name || '');
      const list = (gRes.data ?? []) as ExistingGuardianPreview[];
      setExistingGuardians(list);
      if (list.length > 0) {
        setGuardians(current => (current.every(g => !g.first_name.trim() && !g.last_name.trim() && !g.phone.trim() && !g.email.trim()) ? [] : current));
      }
      setLoadingExistingFamily(false);
    }
    void loadSelectedFamilyGuardians();
    return () => { active = false; };
  }, [selectedFamilyId, pupilMode]);

  // Suggeriments manuals (mai automàtics) de famílies existents amb cognoms coincidents
  const surnameTokens = lastName
    .trim()
    .toLocaleLowerCase('ca')
    .split(/\s+/)
    .filter(token => token.length >= 3);
  const matchingFamilies = pupilMode === 'new' && !selectedFamilyId && surnameTokens.length > 0
    ? familyOptions.filter(fam => {
        const norm = fam.family_name.toLocaleLowerCase('ca');
        return surnameTokens.some(token => norm.includes(token));
      }).slice(0, 5)
    : [];

  function addGuardianRow() {
    setGuardians(current => {
      const nextRel = current.length === 0 ? 'Mare' : current.length === 1 ? 'Pare' : 'Tutor/a legal';
      const hasPrimary = existingGuardians.some(g => g.is_primary) || current.some(g => g.is_primary);
      return [...current, makeGuardianDraft(nextRel, !hasPrimary)];
    });
  }

  function updateGuardianRow(tempKey: string, patch: Partial<GuardianDraft>) {
    setGuardians(current => current.map(item => (item.tempKey === tempKey ? { ...item, ...patch } : item)));
  }

  function setPrimaryGuardianRow(tempKey: string) {
    setGuardians(current => current.map(item => ({ ...item, is_primary: item.tempKey === tempKey })));
  }

  function removeGuardianRow(tempKey: string) {
    setGuardians(current => {
      const next = current.filter(item => item.tempKey !== tempKey);
      if (next.length > 0 && !next.some(item => item.is_primary) && !existingGuardians.some(g => g.is_primary)) {
        next[0] = { ...next[0], is_primary: true };
      }
      return next;
    });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!supabase || submittingRef.current) return;
    setFormError('');

    // 1. Validacions completes abans de tocar Supabase
    if (pupilMode === 'new') {
      if (!firstName.trim()) { setFormError('El nom de l’alumne és obligatori.'); return; }
      if (!lastName.trim()) { setFormError('Els cognoms de l’alumne són obligatoris.'); return; }
    } else if (!selectedExistingPupilId) {
      setFormError('Selecciona un alumne existent abans de continuar.');
      return;
    }

    if (!academicYearId) { setFormError('Selecciona el curs acadèmic.'); return; }
    if (!courseOfferingId) { setFormError('Selecciona el curs sol·licitat.'); return; }
    if (!admissionStatus) { setFormError('Selecciona l’estat inicial de l’expedient.'); return; }
    if (!placeType) { setFormError('Selecciona la categoria de plaça.'); return; }
    if (!firstContactDate) { setFormError('Indica la data del primer contacte.'); return; }

    const parsedScore = parseAdmissionScore(score);
    if (!parsedScore.valid) {
      setFormError(parsedScore.error);
      return;
    }

    const parsedInterview = combineDateAndTime(interviewDate, interviewTime);
    if (!parsedInterview.valid) {
      setFormError(parsedInterview.error);
      return;
    }

    // Validar tots els tutors amb dades introduïdes
    const filledGuardians = guardians.filter(
      g => g.first_name.trim() || g.last_name.trim() || g.phone.trim() || g.email.trim()
    );
    for (let i = 0; i < filledGuardians.length; i++) {
      const g = filledGuardians[i];
      if (!g.first_name.trim()) {
        setFormError(`Indica el nom del tutor o progenitor #${i + 1} (o elimina la fila si no el vols desar).`);
        return;
      }
      const phoneErr = validateOptionalPhone(g.phone);
      if (phoneErr) { setFormError(phoneErr); return; }
      const emailErr = validateOptionalEmail(g.email);
      if (emailErr) { setFormError(emailErr); return; }
    }

    // Assegurar almenys un contacte principal si hi ha tutors nous i cap existent és principal
    const existingHasPrimary = existingGuardians.some(g => g.is_primary);
    const normalizedGuardians = filledGuardians.map((g, idx) => ({
      ...g,
      is_primary: filledGuardians.some(x => x.is_primary) ? g.is_primary : (!existingHasPrimary && idx === 0),
    }));

    submittingRef.current = true;
    setSaving(true);

    try {
      const resolvedFamilyName = familyName.trim() || (pupilMode === 'new' ? `Família ${lastName.trim()}` : existingFamilyName || 'Família');

      // 2. Intentar primer la funció RPC transaccional atòmica (si la migració SQL està aplicada)
      if (!retryTrackerRef.current.pupilId && !retryTrackerRef.current.familyId && !retryTrackerRef.current.admissionId) {
        const rpcPayload = {
          pupil_mode: pupilMode,
          existing_pupil_id: pupilMode === 'existing' ? selectedExistingPupilId : null,
          pupil: pupilMode === 'new' ? {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            birth_date: birthDate || null,
            current_school: currentSchool.trim() || null,
            address: address.trim() || null,
            postal_code: postalCode.trim() || null,
            city: city.trim() || null,
            notes: pupilNotes.trim() || null,
          } : null,
          family_id: selectedFamilyId || null,
          family_name: resolvedFamilyName,
          guardians: normalizedGuardians.map(g => ({
            first_name: g.first_name.trim(),
            last_name: g.last_name.trim() || null,
            relationship: g.relationship || 'Tutor/a legal',
            phone: g.phone.trim() || null,
            email: g.email.trim() || null,
            is_primary: g.is_primary,
          })),
          admission: {
            academic_year_id: academicYearId,
            course_offering_id: courseOfferingId,
            status: admissionStatus,
            place_type: placeType,
            first_contact_date: firstContactDate,
            pre_registration_code: preRegistrationCode.trim() || null,
            pre_registration_date: preRegistrationDate || null,
            enrollment_date: enrollmentDate || null,
            first_choice: firstChoice.trim() || null,
            second_choice: secondChoice.trim() || null,
            score: parsedScore.value,
            source_channels: sourceChannels,
            source_other: sourceChannels.includes('Altres') ? (sourceOther.trim() || null) : null,
          },
          interview: {
            interview_date: parsedInterview.iso,
            interviewer: interviewer.trim() || null,
            interview_status: interviewStatus,
            observations: interviewObservations.trim() || null,
          },
        };

        const { data: rpcData, error: rpcError } = await supabase.rpc('create_complete_interview', { p_payload: rpcPayload });
        const rpcMissing = rpcError && (
          rpcError.code === 'PGRST202' ||
          String(rpcError.message || '').toLowerCase().includes('could not find the function')
        );

        if (!rpcError && rpcData?.pupil_id && rpcData?.admission_id) {
          retryTrackerRef.current = { ...EMPTY_RETRY, guardianIds: {} };
          onCreated({
            pupilId: String(rpcData.pupil_id),
            admissionId: String(rpcData.admission_id),
            message: 'S’han creat correctament l’alumne, la família, l’expedient i la primera entrevista.',
          });
          return;
        }
        if (!rpcMissing && rpcError) {
          const msg = String(rpcError.message || '').toLowerCase();
          throw new Error(
            msg.includes('duplicate') || msg.includes('unique')
              ? 'Aquest alumne ja té un expedient per al curs acadèmic seleccionat.'
              : rpcError.message
          );
        }
      }

      // 3. Orquestració segura i idempotent davant reintents (compatible abans d'aplicar la migració SQL)
      const tracker = retryTrackerRef.current;

      // 3a. Comprovar duplicat d'expedient ABANS de crear res si és un alumne existent
      if (pupilMode === 'existing') {
        const { data: existingAdm, error: dupCheckErr } = await supabase
          .from('admissions')
          .select('id')
          .eq('pupil_id', selectedExistingPupilId)
          .eq('academic_year_id', academicYearId)
          .maybeSingle();
        if (dupCheckErr) throw new Error('No s’ha pogut comprovar si ja existeix un expedient: ' + dupCheckErr.message);
        if (existingAdm && existingAdm.id !== tracker.admissionId) {
          throw new Error('Aquest alumne ja té un expedient per al curs acadèmic seleccionat.');
        }
      }

      // 3b. Resoldre o crear la família (mai crear duplicat si ja existeix)
      let activeFamilyId: string | null = tracker.familyId || selectedFamilyId || null;
      if (pupilMode === 'existing' && !activeFamilyId) {
        const { data: freshPupil } = await supabase
          .from('pupils')
          .select('family_id')
          .eq('id', selectedExistingPupilId)
          .maybeSingle();
        if (freshPupil?.family_id) activeFamilyId = String(freshPupil.family_id);
        if (!activeFamilyId) {
          const { data: pLinks } = await supabase
            .from('pupil_guardians')
            .select('guardian_id')
            .eq('pupil_id', selectedExistingPupilId);
          const gIds = (pLinks ?? []).map((l: any) => l.guardian_id).filter(Boolean);
          if (gIds.length) {
            const { data: gFam } = await supabase
              .from('guardians')
              .select('family_id')
              .in('id', gIds)
              .not('family_id', 'is', null)
              .limit(1);
            if (gFam?.[0]?.family_id) activeFamilyId = String(gFam[0].family_id);
          }
        }
      }

      if (!activeFamilyId && (normalizedGuardians.length > 0 || familyName.trim())) {
        const { data: createdFamily, error: famErr } = await supabase
          .from('families')
          .insert({ family_name: resolvedFamilyName })
          .select('id')
          .single();
        if (famErr || !createdFamily) {
          throw new Error('No s’ha pogut crear la família: ' + (famErr?.message || 'Error desconegut'));
        }
        activeFamilyId = String(createdFamily.id);
        tracker.familyId = activeFamilyId;
      }

      // 3c. Crear o reutilitzar l'alumne
      let activePupilId: string;
      if (pupilMode === 'existing') {
        activePupilId = selectedExistingPupilId;
        if (activeFamilyId) {
          await supabase
            .from('pupils')
            .update({ family_id: activeFamilyId })
            .eq('id', activePupilId)
            .is('family_id', null);
        }
      } else if (tracker.pupilId) {
        activePupilId = tracker.pupilId;
        if (activeFamilyId) {
          await supabase.from('pupils').update({ family_id: activeFamilyId }).eq('id', activePupilId);
        }
      } else {
        const { data: createdPupil, error: pupilErr } = await supabase
          .from('pupils')
          .insert({
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            birth_date: birthDate || null,
            current_school: currentSchool.trim() || null,
            address: address.trim() || null,
            postal_code: postalCode.trim() || null,
            city: city.trim() || null,
            notes: pupilNotes.trim() || null,
            family_id: activeFamilyId,
          })
          .select('id')
          .single();
        if (pupilErr || !createdPupil) {
          throw new Error('No s’ha pogut crear l’alumne: ' + (pupilErr?.message || 'Error desconegut'));
        }
        activePupilId = String(createdPupil.id);
        tracker.pupilId = activePupilId;
      }

      // 3d. Vincular tutors existents de la família seleccionada (en mode alumne nou amb família existent)
      if (activeFamilyId && pupilMode === 'new' && selectedFamilyId) {
        const { data: familyGuardians, error: fgErr } = await supabase
          .from('guardians')
          .select('id')
          .eq('family_id', activeFamilyId);
        if (fgErr) throw new Error('No s’han pogut recuperar els contactes de la família seleccionada: ' + fgErr.message);

        if (familyGuardians && familyGuardians.length > 0) {
          const { data: siblings } = await supabase
            .from('pupils')
            .select('id')
            .eq('family_id', activeFamilyId)
            .neq('id', activePupilId);
          const siblingIds = (siblings ?? []).map((s: any) => s.id);
          let primaryGuardianId: string | null = null;
          if (siblingIds.length > 0) {
            const { data: pLinks } = await supabase
              .from('pupil_guardians')
              .select('guardian_id')
              .in('pupil_id', siblingIds)
              .eq('is_primary', true)
              .limit(1);
            primaryGuardianId = pLinks?.[0]?.guardian_id || null;
          }
          const { data: currentPupilLinks } = await supabase
            .from('pupil_guardians')
            .select('guardian_id')
            .eq('pupil_id', activePupilId);
          const alreadyLinked = new Set((currentPupilLinks ?? []).map((l: any) => l.guardian_id));
          const toLink = familyGuardians
            .filter((g: any) => !alreadyLinked.has(g.id))
            .map((g: any, idx: number) => ({
              pupil_id: activePupilId,
              guardian_id: g.id,
              is_primary: primaryGuardianId ? g.id === primaryGuardianId : (!normalizedGuardians.some(ng => ng.is_primary) && idx === 0),
            }));
          if (toLink.length > 0) {
            const { error: linkErr } = await supabase.from('pupil_guardians').insert(toLink);
            if (linkErr) throw new Error('No s’han pogut vincular els contactes familiars existents: ' + linkErr.message);
          }
        }
      }

      // 3e. Crear i vincular els nous tutors (evitant duplicats dins la família)
      if (normalizedGuardians.length > 0 && activeFamilyId) {
        const { data: existingFamGuardians } = await supabase
          .from('guardians')
          .select('id, first_name, last_name, relationship, email')
          .eq('family_id', activeFamilyId);

        let chosenPrimaryId: string | null = null;
        for (const g of normalizedGuardians) {
          let guardianId = tracker.guardianIds[g.tempKey] || null;
          if (!guardianId) {
            const normEmail = g.email.trim().toLowerCase();
            const normFirst = g.first_name.trim().toLocaleLowerCase('ca');
            const normLast = g.last_name.trim().toLocaleLowerCase('ca');
            const matched = (existingFamGuardians ?? []).find((eg: any) => {
              const egEmail = String(eg.email || '').trim().toLowerCase();
              if (normEmail && egEmail && egEmail === normEmail) return true;
              return String(eg.first_name || '').trim().toLocaleLowerCase('ca') === normFirst &&
                String(eg.last_name || '').trim().toLocaleLowerCase('ca') === normLast &&
                (eg.relationship || '') === g.relationship;
            });
            if (matched) guardianId = String(matched.id);
          }
          if (!guardianId) {
            const { data: createdG, error: gErr } = await supabase
              .from('guardians')
              .insert({
                family_id: activeFamilyId,
                first_name: g.first_name.trim(),
                last_name: g.last_name.trim() || null,
                relationship: g.relationship || 'Tutor/a legal',
                phone: g.phone.trim() || null,
                email: g.email.trim() || null,
              })
              .select('id')
              .single();
            if (gErr || !createdG) {
              throw new Error(`No s’ha pogut desar el contacte ${g.first_name}: ${gErr?.message || 'Error desconegut'}`);
            }
            guardianId = String(createdG.id);
          }
          tracker.guardianIds[g.tempKey] = guardianId;
          if (g.is_primary) chosenPrimaryId = guardianId;

          const { data: existingLink } = await supabase
            .from('pupil_guardians')
            .select('guardian_id')
            .eq('pupil_id', activePupilId)
            .eq('guardian_id', guardianId)
            .maybeSingle();
          if (!existingLink) {
            const { error: linkErr } = await supabase.from('pupil_guardians').insert({
              pupil_id: activePupilId,
              guardian_id: guardianId,
              is_primary: false,
            });
            if (linkErr) throw new Error('No s’ha pogut vincular un contacte a l’alumne: ' + linkErr.message);
          }
        }

        if (chosenPrimaryId) {
          await supabase.from('pupil_guardians').update({ is_primary: false }).eq('pupil_id', activePupilId);
          const { data: primRows, error: primErr } = await supabase
            .from('pupil_guardians')
            .update({ is_primary: true })
            .eq('pupil_id', activePupilId)
            .eq('guardian_id', chosenPrimaryId)
            .select('guardian_id');
          if (primErr || !primRows?.length) throw new Error('No s’ha pogut marcar el contacte principal: ' + (primErr?.message || 'no tens permisos o no s’ha modificat cap registre.'));
        }
      }

      // 3f. Crear o reutilitzar l'expedient d'admissió
      let activeAdmissionId = tracker.admissionId;
      if (!activeAdmissionId) {
        const { data: createdAdm, error: admErr } = await supabase
          .from('admissions')
          .insert({
            pupil_id: activePupilId,
            academic_year_id: academicYearId,
            course_offering_id: courseOfferingId,
            status: admissionStatus,
            place_type: placeType,
            first_contact_date: firstContactDate,
            pre_registration_code: preRegistrationCode.trim() || null,
            pre_registration_date: preRegistrationDate || null,
            enrollment_date: enrollmentDate || null,
            first_choice: firstChoice.trim() || null,
            second_choice: secondChoice.trim() || null,
            score: parsedScore.value,
            source_channels: sourceChannels,
            source_other: sourceChannels.includes('Altres') ? (sourceOther.trim() || null) : null,
          })
          .select('id')
          .single();
        if (admErr || !createdAdm) {
          const msg = String(admErr?.message || '').toLowerCase();
          throw new Error(
            msg.includes('duplicate') || msg.includes('unique')
              ? 'Aquest alumne ja té un expedient per al curs acadèmic seleccionat.'
              : 'No s’ha pogut crear l’expedient: ' + (admErr?.message || 'Error desconegut')
          );
        }
        activeAdmissionId = String(createdAdm.id);
        tracker.admissionId = activeAdmissionId;
      }

      // 3g. Crear la primera entrevista (comprovant si ja n'existeix una principal en cas de reintent)
      const { data: existingPrimaryInterview } = await supabase
        .from('interviews')
        .select('id')
        .eq('admission_id', activeAdmissionId)
        .eq('is_primary', true)
        .maybeSingle();

      if (!existingPrimaryInterview) {
        const { error: interviewErr } = await supabase.from('interviews').insert({
          admission_id: activeAdmissionId,
          interview_date: parsedInterview.iso,
          is_primary: true,
          interviewer: interviewer.trim() || null,
          interview_status: interviewStatus,
          observations: interviewObservations.trim() || null,
        });
        if (interviewErr) {
          throw new Error('L’alumne i l’expedient s’han desat, però no s’ha pogut registrar la primera entrevista: ' + interviewErr.message + '. Pots tornar a prémer el botó sense duplicar l’alumne ni la família.');
        }
      }

      // Èxit complet
      retryTrackerRef.current = { ...EMPTY_RETRY, guardianIds: {} };
      onCreated({
        pupilId: activePupilId,
        admissionId: activeAdmissionId,
        message: 'S’han creat correctament l’alumne, la família, l’expedient i la primera entrevista.',
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'No s’ha pogut completar el registre. Torna-ho a intentar.');
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  }

  const filteredPupilOptions = pupilOptions
    .filter(p => `${p.first_name} ${p.last_name}`.toLocaleLowerCase('ca').includes(pupilSearch.trim().toLocaleLowerCase('ca')))
    .slice(0, 100);

  return (
    <form className="complete-interview-form" onSubmit={handleSubmit} noValidate>
      <div className="cif-header">
        <div>
          <span className="pupil-profile-kicker">ALTA INTEGRADA D’ADMISSIÓ</span>
          <h3>Nova entrevista completa</h3>
          <p>Introdueix les dades de l’alumne, la família, l’expedient i la primera entrevista en una sola operació.</p>
        </div>
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>
          <X size={15} /> Cancel·lar
        </button>
      </div>

      {/* APARTAT 1 — Dades de l'alumne */}
      <section className="cif-section">
        <div className="cif-section-head">
          <span className="cif-step">1</span>
          <div>
            <h4>Dades de l’alumne</h4>
            <p>Dona d’alta un alumne nou o selecciona un alumne que ja consti al CRM.</p>
          </div>
        </div>

        <div className="cif-mode-switch" role="tablist" aria-label="Tipus d’alta d’alumne">
          <button
            type="button"
            className={pupilMode === 'new' ? 'cif-mode-btn active' : 'cif-mode-btn'}
            onClick={() => {
              setPupilMode('new');
              setSelectedExistingPupilId('');
              setSelectedFamilyId('');
              setExistingFamilyName('');
              setExistingGuardians([]);
              if (guardians.length === 0) setGuardians([makeGuardianDraft('Mare', true)]);
              retryTrackerRef.current = { ...EMPTY_RETRY, guardianIds: {} };
              setFormError('');
            }}
          >
            Alumne nou
          </button>
          <button
            type="button"
            className={pupilMode === 'existing' ? 'cif-mode-btn active' : 'cif-mode-btn'}
            onClick={() => {
              setPupilMode('existing');
              setSelectedFamilyId('');
              setExistingFamilyName('');
              setExistingGuardians([]);
              retryTrackerRef.current = { ...EMPTY_RETRY, guardianIds: {} };
              setFormError('');
            }}
          >
            Alumne existent
          </button>
        </div>

        {pupilMode === 'existing' ? (
          <div className="pupil-form-grid">
            <label>Cercar alumne/a
              <input
                type="search"
                value={pupilSearch}
                onChange={e => { setPupilSearch(e.target.value); setSelectedExistingPupilId(''); }}
                placeholder="Escriu el nom o els cognoms…"
              />
            </label>
            <label>Selecciona l’alumne/a *
              <select
                required
                value={selectedExistingPupilId}
                onChange={e => {
                  setSelectedExistingPupilId(e.target.value);
                  retryTrackerRef.current = { ...EMPTY_RETRY, guardianIds: {} };
                }}
              >
                <option value="">Selecciona un alumne</option>
                {filteredPupilOptions.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.last_name}, {p.first_name}{p.birth_date ? ` · ${p.birth_date}` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : (
          <div className="pupil-form-grid">
            <label>Nom *
              <input required maxLength={100} value={firstName} onChange={e => setFirstName(e.target.value)} placeholder="Nom de l’alumne" />
            </label>
            <label>Cognoms *
              <input required maxLength={150} value={lastName} onChange={e => setLastName(e.target.value)} placeholder="Cognoms de l’alumne" />
            </label>
            <label>Data de naixement
              <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} />
            </label>
            <label>Escola actual
              <input maxLength={200} value={currentSchool} onChange={e => setCurrentSchool(e.target.value)} placeholder="Centre de procedència" />
            </label>
            <label className="pupil-notes-field">Adreça de residència
              <input maxLength={250} value={address} onChange={e => setAddress(e.target.value)} placeholder="Carrer i número (opcional)" />
            </label>
            <label>Codi postal
              <input maxLength={12} value={postalCode} onChange={e => setPostalCode(e.target.value)} placeholder="08201" />
            </label>
            <label>Població
              <input maxLength={100} value={city} onChange={e => setCity(e.target.value)} placeholder="Sabadell" />
            </label>
            <label className="pupil-notes-field">Observacions de l’alumne
              <textarea rows={2} maxLength={2000} value={pupilNotes} onChange={e => setPupilNotes(e.target.value)} placeholder="Informació rellevant sobre l’infant (opcional)" />
            </label>
          </div>
        )}
      </section>

      {/* APARTAT 2 — Dades familiars i de contacte */}
      <section className="cif-section">
        <div className="cif-section-head">
          <span className="cif-step">2</span>
          <div>
            <h4>Dades familiars i de contacte</h4>
            <p>Indica la mare, el pare o els tutors legals. Pots afegir tants contactes com calgui i marcar el principal.</p>
          </div>
        </div>

        {loadingExistingFamily && <p className="pupils-status">Carregant dades familiars…</p>}

        {(pupilMode === 'new' || (pupilMode === 'existing' && !selectedFamilyId)) && (
          <div className="pupil-form-grid" style={{ marginBottom: 14 }}>
            <label>Vincular a una família existent (opcional)
              <select
                value={selectedFamilyId}
                onChange={e => {
                  setSelectedFamilyId(e.target.value);
                  if (!e.target.value) {
                    setExistingFamilyName('');
                    setExistingGuardians([]);
                    if (guardians.length === 0) setGuardians([makeGuardianDraft('Mare', true)]);
                  }
                }}
              >
                <option value="">Crear una família nova</option>
                {familyOptions.map(f => (
                  <option key={f.id} value={f.id}>{f.family_name}</option>
                ))}
              </select>
            </label>
            {!selectedFamilyId && (
              <label>Nom de la família
                <input
                  maxLength={150}
                  value={familyName}
                  onChange={e => setFamilyName(e.target.value)}
                  placeholder={lastName.trim() ? `Família ${lastName.trim()}` : 'Família Cognoms'}
                />
              </label>
            )}
          </div>
        )}

        {matchingFamilies.length > 0 && (
          <div className="cif-family-matches">
            <b>Possible coincidència amb famílies existents</b>
            <p>No vinculem cap família automàticament. Selecciona-la manualment només si és la mateixa família:</p>
            <div className="cif-family-match-list">
              {matchingFamilies.map(fam => (
                <button
                  key={fam.id}
                  type="button"
                  className="secondary"
                  onClick={() => setSelectedFamilyId(fam.id)}
                >
                  Vincular a {fam.family_name}
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedFamilyId && (
          <div className="cif-existing-family">
            <div className="cif-existing-family-head">
              <div>
                <small>FAMÍLIA VINCULADA</small>
                <b>{existingFamilyName || familyOptions.find(f => f.id === selectedFamilyId)?.family_name || 'Família seleccionada'}</b>
              </div>
              {pupilMode === 'new' && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setSelectedFamilyId('');
                    setExistingFamilyName('');
                    setExistingGuardians([]);
                    if (guardians.length === 0) setGuardians([makeGuardianDraft('Mare', true)]);
                  }}
                >
                  Desvincular i crear família nova
                </button>
              )}
            </div>
            {existingGuardians.length > 0 ? (
              <div className="cif-existing-guardians">
                {existingGuardians.map(g => (
                  <div key={g.id} className="cif-existing-guardian-chip">
                    <b>{g.first_name} {g.last_name || ''}</b>
                    <span>{g.relationship || 'Tutor/a'}{g.is_primary ? ' · Principal' : ''}</span>
                    <small>{[g.phone, g.email].filter(Boolean).join(' · ') || 'Sense telèfon ni correu'}</small>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pupils-status" style={{ padding: '6px 0 0' }}>Aquesta família encara no té contactes registrats. Pots afegir-los a continuació.</p>
            )}
          </div>
        )}

        <div className="cif-guardians-list">
          {guardians.map((guardian, idx) => (
            <div className="cif-guardian-card" key={guardian.tempKey}>
              <div className="cif-guardian-card-head">
                <strong>Progenitor/a o tutor/a {existingGuardians.length + idx + 1}</strong>
                <div className="cif-guardian-card-controls">
                  <label className="cif-primary-radio">
                    <input
                      type="radio"
                      name="cif-primary-guardian"
                      checked={guardian.is_primary}
                      onChange={() => setPrimaryGuardianRow(guardian.tempKey)}
                    />
                    Contacte principal
                  </label>
                  {(guardians.length > 1 || existingGuardians.length > 0) && (
                    <button
                      type="button"
                      className="secondary cif-remove-btn"
                      aria-label={`Eliminar tutor ${idx + 1}`}
                      onClick={() => removeGuardianRow(guardian.tempKey)}
                    >
                      <Trash2 size={14} /> Eliminar
                    </button>
                  )}
                </div>
              </div>
              <div className="cif-guardian-grid">
                <label>Relació amb l’infant
                  <select value={guardian.relationship} onChange={e => updateGuardianRow(guardian.tempKey, { relationship: e.target.value })}>
                    <option value="Mare">Mare</option>
                    <option value="Pare">Pare</option>
                    <option value="Tutor/a legal">Tutor/a legal</option>
                    <option value="Altres">Altres</option>
                  </select>
                </label>
                <label>Nom
                  <input maxLength={100} value={guardian.first_name} onChange={e => updateGuardianRow(guardian.tempKey, { first_name: e.target.value })} placeholder="Nom" />
                </label>
                <label>Cognoms
                  <input maxLength={150} value={guardian.last_name} onChange={e => updateGuardianRow(guardian.tempKey, { last_name: e.target.value })} placeholder="Cognoms" />
                </label>
                <label>Telèfon
                  <input type="tel" maxLength={30} value={guardian.phone} onChange={e => updateGuardianRow(guardian.tempKey, { phone: e.target.value })} placeholder="600 000 000" />
                </label>
                <label>Correu electrònic
                  <input type="email" maxLength={254} value={guardian.email} onChange={e => updateGuardianRow(guardian.tempKey, { email: e.target.value })} placeholder="nom@exemple.cat" />
                </label>
              </div>
            </div>
          ))}
        </div>

        <button type="button" className="secondary cif-add-guardian-btn" onClick={addGuardianRow}>
          <Plus size={15} /> Afegir un altre tutor/a
        </button>
      </section>

      {/* APARTAT 3 — Expedient d'admissió */}
      <section className="cif-section">
        <div className="cif-section-head">
          <span className="cif-step">3</span>
          <div>
            <h4>Expedient d’admissió</h4>
            <p>Configura el curs sol·licitat, l’any acadèmic, la categoria de plaça i les dades de seguiment.</p>
          </div>
        </div>

        <div className="admission-form-grid">
          <label>Curs acadèmic *
            <select required value={academicYearId} onChange={e => setAcademicYearId(e.target.value)}>
              <option value="">Selecciona l’any acadèmic</option>
              {academicYears.map(year => (
                <option key={year.id} value={year.id}>{year.name}{year.is_active ? ' · Actiu' : ''}</option>
              ))}
            </select>
          </label>
          <label>Curs sol·licitat *
            <select required value={courseOfferingId} onChange={e => setCourseOfferingId(e.target.value)} disabled={loadingCourses}>
              <option value="">{loadingCourses ? 'Carregant cursos…' : 'Selecciona el curs'}</option>
              {courseOfferings.map(course => (
                <option key={course.id} value={course.id}>{course.course_name} · {course.stage}</option>
              ))}
            </select>
          </label>
          <label>Estat inicial de l’expedient *
            <select required value={admissionStatus} onChange={e => setAdmissionStatus(e.target.value)}>
              {admissionStatuses.map(status => <option key={status} value={status}>{status}</option>)}
            </select>
          </label>
          <label>Categoria de plaça *
            <select required value={placeType} onChange={e => setPlaceType(e.target.value)}>
              <option value="A">Tipus A</option>
              <option value="B">Tipus B</option>
              <option value="ORDINARIA">Ordinària</option>
            </select>
          </label>
          <label>Data del primer contacte *
            <input type="date" required value={firstContactDate} onChange={e => setFirstContactDate(e.target.value)} />
          </label>
          <label>Codi oficial de preinscripció
            <input maxLength={100} value={preRegistrationCode} onChange={e => setPreRegistrationCode(e.target.value)} placeholder="Opcional" />
          </label>
          <label>Data de preinscripció
            <input type="date" value={preRegistrationDate} onChange={e => setPreRegistrationDate(e.target.value)} />
          </label>
          <label>Data de matrícula
            <input type="date" value={enrollmentDate} onChange={e => setEnrollmentDate(e.target.value)} />
          </label>
          <label>Primera opció
            <input maxLength={120} value={firstChoice} onChange={e => setFirstChoice(e.target.value)} placeholder="Curs / centre de primera opció" />
          </label>
          <label>Segona opció
            <input maxLength={120} value={secondChoice} onChange={e => setSecondChoice(e.target.value)} placeholder="Curs / centre de segona opció" />
          </label>
          <label>Puntuació
            <input type="number" step="1" min="0" max="100" inputMode="numeric" value={score} onChange={e => setScore(e.target.value)} placeholder="0–100" />
          </label>
        </div>
      </section>

      {/* APARTAT 4 — Com ens heu conegut? */}
      <section className="cif-section">
        <div className="cif-section-head">
          <span className="cif-step">4</span>
          <div>
            <h4>Com ens heu conegut?</h4>
            <p>Selecciona un o diversos canals d’origen del contacte (opcional).</p>
          </div>
        </div>

        <div className="cif-channels-grid" role="group" aria-label="Canals d’origen">
          {SOURCE_CHANNEL_OPTIONS.map(option => {
            const checked = sourceChannels.includes(option.value);
            return (
              <label key={option.value} className={checked ? 'cif-channel-chip checked' : 'cif-channel-chip'}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={e => setSourceChannels(current => e.target.checked ? [...current, option.value] : current.filter(item => item !== option.value))}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>

        {sourceChannels.includes('Altres') && (
          <div className="pupil-form-grid" style={{ marginTop: 12 }}>
            <label className="pupil-notes-field">Especifica com ens heu conegut
              <input maxLength={250} value={sourceOther} onChange={e => setSourceOther(e.target.value)} placeholder="Ex.: Jornada de portes obertes…" />
            </label>
          </div>
        )}
      </section>

      {/* APARTAT 5 — Primera entrevista */}
      <section className="cif-section">
        <div className="cif-section-head">
          <span className="cif-step">5</span>
          <div>
            <h4>Primera entrevista</h4>
            <p>Programa o registra la primera entrevista vinculada automàticament a aquest expedient.</p>
          </div>
        </div>

        <div className="admission-form-grid">
          <label>Data de l’entrevista
            <input type="date" value={interviewDate} onChange={e => setInterviewDate(e.target.value)} />
          </label>
          <label>Hora
            <input type="time" value={interviewTime} onChange={e => setInterviewTime(e.target.value)} />
          </label>
          <label>Entrevistador/a
            <input maxLength={150} value={interviewer} onChange={e => setInterviewer(e.target.value)} placeholder="Nom de la persona entrevistadora" />
          </label>
          <label>Estat de l’entrevista
            <select value={interviewStatus} onChange={e => setInterviewStatus(e.target.value as 'No fet' | 'Fet')}>
              <option value="No fet">No fet</option>
              <option value="Fet">Fet</option>
            </select>
          </label>
          <label className="pupil-notes-field">Observacions de l’entrevista
            <textarea rows={4} maxLength={10000} value={interviewObservations} onChange={e => setInterviewObservations(e.target.value)} placeholder="Aspectes rellevants, interessos de la família o notes de la visita…" />
          </label>
        </div>
      </section>

      {formError && <div className="auth-error" role="alert">{formError}</div>}

      <div className="cif-footer-actions">
        <button type="button" className="secondary" onClick={onCancel} disabled={saving}>Cancel·lar</button>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? 'Desant…' : 'Crear alumne, expedient i entrevista'}
        </button>
      </div>
    </form>
  );
}
