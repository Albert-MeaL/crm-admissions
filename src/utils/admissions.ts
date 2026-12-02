export type PreRegistrationCheckable = {
  status?: string | null;
  pre_registration_code?: string | null;
  pre_registration_date?: string | null;
  enrollment_date?: string | null;
};

/**
 * Criteri unificat de matrícula formalitzada a tot el CRM.
 */
export function isEnrolled(admission: PreRegistrationCheckable): boolean {
  return admission.status === 'Matrícula formalitzada' || Boolean(admission.enrollment_date);
}

/**
 * Criteri unificat de preinscripció formalitzada compartit entre
 * Tauler, Preinscripció i Oferta de places.
 */
export function isPreRegistered(admission: PreRegistrationCheckable): boolean {
  return (
    Boolean(admission.pre_registration_code?.trim()) ||
    admission.status === 'Preinscripció' ||
    isEnrolled(admission) ||
    Boolean(admission.pre_registration_date)
  );
}

/**
 * Etiqueta llegible en català per al tipus de plaça sense alterar el valor emmagatzemat.
 */
export function formatPlaceType(placeType: string | null | undefined): string {
  if (placeType === 'A') return 'Tipus A';
  if (placeType === 'B') return 'Tipus B';
  if (placeType === 'ORDINARIA') return 'Ordinària';
  return placeType || 'Sense classificar';
}

/**
 * Calcula les inicials de l'usuari a partir del correu electrònic.
 */
export function getUserInitials(email: string | null | undefined): string {
  const local = (email || '').split('@')[0].trim();
  if (!local) return 'US';
  const parts = local.split(/[._\-\s]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return local.slice(0, 2).toUpperCase();
}

/**
 * Pluralització coherent en català.
 */
export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Validació estricta de puntuació d'admissió (enter 0..100 o null).
 */
export function parseAdmissionScore(
  raw: string | number | null | undefined
): { valid: true; value: number | null } | { valid: false; error: string } {
  if (raw === null || raw === undefined) return { valid: true, value: null };
  const str = String(raw).trim();
  if (str === '') return { valid: true, value: null };
  const num = Number(str);
  if (!Number.isInteger(num) || num < 0 || num > 100) {
    return { valid: false, error: 'La puntuació ha de ser un nombre enter entre 0 i 100.' };
  }
  return { valid: true, value: num };
}

/**
 * Converteix una data ISO (o la data actual) al format local de `<input type="datetime-local">`.
 */
export function toDateTimeLocalValue(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
    return now.toISOString().slice(0, 16);
  }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

/**
 * Validació de correu electrònic (opcional si és buit).
 */
export function validateOptionalEmail(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    return `El correu electrònic «${value}» no té un format vàlid.`;
  }
  return null;
}

/**
 * Validació de telèfon (opcional si és buit; admet prefixos, espais i guions).
 */
export function validateOptionalPhone(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (!/^[+\d\s().\-]{6,25}$/.test(value)) {
    return `El telèfon «${value}» conté caràcters no vàlids.`;
  }
  const digits = value.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return `El telèfon «${value}» ha de tenir entre 7 i 15 dígits.`;
  }
  return null;
}

/**
 * Combina una data (YYYY-MM-DD) i hora opcional (HH:mm) en un ISO string vàlid.
 */
export function combineDateAndTime(
  dateStr: string,
  timeStr: string
): { valid: true; iso: string | null } | { valid: false; error: string } {
  const cleanDate = dateStr.trim();
  const cleanTime = timeStr.trim();
  if (!cleanDate && !cleanTime) return { valid: true, iso: null };
  if (!cleanDate && cleanTime) {
    return { valid: false, error: 'Indica la data de l’entrevista abans d’especificar l’hora.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    return { valid: false, error: 'La data de l’entrevista no té un format vàlid.' };
  }
  const timePart = cleanTime || '09:00';
  if (!/^\d{2}:\d{2}$/.test(timePart)) {
    return { valid: false, error: 'L’hora de l’entrevista no té un format vàlid.' };
  }
  const parsed = new Date(`${cleanDate}T${timePart}:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, error: 'La data o l’hora de l’entrevista no és vàlida.' };
  }
  // Comprova que la data del calendari no hagi fet overflow (p. ex. 2026-02-31)
  const [y, m, d] = cleanDate.split('-').map(Number);
  if (parsed.getFullYear() !== y || parsed.getMonth() + 1 !== m || parsed.getDate() !== d) {
    return { valid: false, error: 'La data de l’entrevista no existeix al calendari.' };
  }
  return { valid: true, iso: parsed.toISOString() };
}

export const SOURCE_CHANNEL_OPTIONS = [
  { value: 'Xarxes', label: 'Xarxes socials' },
  { value: 'Boca-orella', label: 'Boca-orella' },
  { value: 'Un docent', label: 'Un docent' },
  { value: 'Cerca a internet', label: 'Cerca a internet' },
  { value: 'Germà/na al centre', label: 'Germà/na al centre' },
  { value: 'Mare/pare exalumne', label: 'Mare/pare exalumne' },
  { value: 'Altres', label: 'Altres' },
] as const;

