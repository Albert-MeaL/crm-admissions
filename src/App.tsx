import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import {
  LayoutDashboard, Users, ClipboardList, CalendarDays, GraduationCap,
  BarChart3, Settings, Search, Plus, Download, AlertCircle, Menu, X, LogOut
} from 'lucide-react';
import { supabase, supabaseConfigured } from './lib';
import type { Session } from '@supabase/supabase-js';

const items = [
  ['Tauler', LayoutDashboard],
  ['Alumnes i famílies', Users],
  ['Expedients', ClipboardList],
  ['Entrevistes', CalendarDays],
  ['Oferta de places', GraduationCap],
  ['Informes', BarChart3],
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
