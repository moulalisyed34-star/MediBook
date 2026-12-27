import { CheckCircle2, Printer } from 'lucide-react';
import { formatCurrency, formatReadableDate, formatTime12h } from '../lib/format.ts';
import type { ActiveView, Appointment, User } from '../types.ts';

interface ConfirmationViewProps {
  appointment: Appointment;
  user: User | null;
  onNavigate: (view: ActiveView) => void;
  onBookAnother: () => void;
}

export function ConfirmationView({
  appointment,
  user,
  onNavigate,
  onBookAnother,
}: ConfirmationViewProps) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8 animate-soft-enter">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="flex items-start gap-4 border-b border-slate-200 pb-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf7f1] text-[#15803d]">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#15803d]">
              Appointment Confirmed
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900">
              Your consultation is scheduled
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Save your unique Appointment ID below for hospital check-in or status lookup.
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-[#f6f9fc] px-5 py-4">
          <span className="text-xs font-semibold text-slate-600">Appointment ID</span>
          <span className="font-mono text-2xl font-bold tracking-tight text-[#0369a1] tabular-nums">
            {appointment.appointmentId}
          </span>
        </div>

        <dl className="mt-6 divide-y divide-slate-100 text-sm">
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Patient</dt>
            <dd className="text-right font-semibold text-slate-900">
              {appointment.patientName} · <span className="font-normal text-slate-600 tabular-nums">{appointment.patientAge} yrs</span>
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Phone</dt>
            <dd className="text-right font-mono text-slate-800 tabular-nums">{appointment.patientPhone}</dd>
          </div>
          {appointment.patientEmail && (
            <div className="flex justify-between gap-4 py-3">
              <dt className="text-slate-500">Email</dt>
              <dd className="text-right text-slate-800">{appointment.patientEmail}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Doctor</dt>
            <dd className="text-right font-semibold text-slate-900">{appointment.doctorName}</dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Department</dt>
            <dd className="text-right text-slate-800">{appointment.department}</dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Date & Time</dt>
            <dd className="text-right font-mono font-medium text-slate-900 tabular-nums">
              {formatReadableDate(appointment.date)} · {formatTime12h(appointment.time)}
            </dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Status</dt>
            <dd className="text-right font-semibold text-[#15803d]">{appointment.status}</dd>
          </div>
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-slate-500">Consultation Fee</dt>
            <dd className="text-right font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(appointment.consultationFee)}
            </dd>
          </div>
          <div className="py-3">
            <dt className="text-slate-500">Reason for Consultation</dt>
            <dd className="mt-1 text-slate-800">{appointment.reason}</dd>
          </div>
        </dl>

        <div className="mt-8 flex flex-wrap items-center gap-3 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print Confirmation
          </button>
          {user && user.role === 'patient' ? (
            <button
              type="button"
              onClick={() => onNavigate('patient-dashboard')}
              className="rounded-lg bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] cursor-pointer"
            >
              View My Appointments
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('patient-auth')}
              className="rounded-lg bg-[#0369a1] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] cursor-pointer"
            >
              Create Account to Manage Visits
            </button>
          )}
          <button
            type="button"
            onClick={onBookAnother}
            className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 hover:text-[#0369a1] cursor-pointer"
          >
            Book Another
          </button>
        </div>
      </div>
    </div>
  );
}
