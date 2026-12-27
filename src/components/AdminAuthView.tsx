import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveView, User } from '../types.ts';

interface AdminAuthViewProps {
  onAuthenticated: (token: string, user: User) => void;
  onNavigate: (view: ActiveView) => void;
}

interface AdminStatus {
  setupRequired: boolean;
  envConfigured: boolean;
  claimedAdminEmail: string | null;
}

export function AdminAuthView({ onAuthenticated, onNavigate }: AdminAuthViewProps) {
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('admin@smartcare.hospital');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiFetch<AdminStatus>('/api/auth/admin/status')
      .then((data) => {
        if (!cancelled) {
          setStatus(data);
          if (data.claimedAdminEmail) {
            setEmail(data.claimedAdminEmail);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Unable to check administrator login status.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (status?.setupRequired) {
      if (password.length < 8) {
        setError('Admin password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setBusy(true);
      try {
        const res = await apiFetch<{ token: string; user: User }>('/api/auth/admin/setup', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim(), password }),
        });
        onAuthenticated(res.token, res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to complete setup.');
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: User }>('/api/auth/admin/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid administrator credentials.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 animate-soft-enter">
      <button
        type="button"
        onClick={() => onNavigate('home')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0369a1] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Home
      </button>

      <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f0f7fc] text-[#0369a1]">
          <ShieldCheck className="h-5 w-5" />
        </div>

        <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-slate-900">
          {status?.setupRequired ? 'Set Up Admin Access' : 'Administrator Login'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          {status?.setupRequired
            ? 'First-run setup: create your hospital administrator password to manage doctors, schedules, and appointments. This locks once saved.'
            : 'Sign in to manage doctor schedules, availability status, and patient appointments.'}
        </p>

        {loading ? (
          <div className="mt-6 space-y-3">
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]">
                {error}
              </p>
            )}

            {!status?.envConfigured && (
              <div>
                <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            )}

            <div>
              <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                {status?.setupRequired ? 'Create Admin Password (8+ chars)' : 'Administrator Password'}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                minLength={status?.setupRequired ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            {status?.setupRequired && (
              <div>
                <label htmlFor="admin-confirm" className="block text-xs font-semibold text-slate-700">
                  Confirm Password
                </label>
                <input
                  id="admin-confirm"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#0369a1] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:opacity-60 cursor-pointer"
            >
              {busy
                ? 'Please wait...'
                : status?.setupRequired
                ? 'Claim Admin Password & Enter'
                : 'Sign In to Admin Console'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
