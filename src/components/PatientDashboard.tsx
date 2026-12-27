import { AlertCircle, Bell, Calendar, CheckCircle2, LogOut, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api.ts';
import {
  formatCurrency,
  formatReadableDate,
  formatTime12h,
  getStatusLabelClass,
  getTodayIso,
} from '../lib/format.ts';
import type {
  AppNotification,
  Appointment,
  AvailabilityResponse,
  User,
} from '../types.ts';

interface PatientDashboardProps {
  user: User;
  token: string;
  onBookNew: () => void;
  onLogout: () => void;
  onNotify: (message: string) => void;
}

export function PatientDashboard({
  user,
  token,
  onBookNew,
  onLogout,
  onNotify,
}: PatientDashboardProps) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'previous' | 'notifications'>('upcoming');
  const [error, setError] = useState('');

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newTime, setNewTime] = useState('');
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [checkingSlots, setCheckingSlots] = useState(false);
  const [savingReschedule, setSavingReschedule] = useState(false);
  const [rescheduleError, setRescheduleError] = useState('');

  // Inline cancel confirmation state
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{
        appointments: Appointment[];
        notifications: AppNotification[];
      }>('/api/appointments/my', {}, token);
      setAppointments(data.appointments);
      setNotifications(data.notifications);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your appointments.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const today = getTodayIso();

  const upcomingAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.date >= today && a.status !== 'Cancelled' && a.status !== 'Completed')
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [appointments, today]
  );

  const previousAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.date < today || a.status === 'Cancelled' || a.status === 'Completed'
      ),
    [appointments, today]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const openReschedule = (appt: Appointment) => {
    setRescheduleTarget(appt);
    setNewDate(appt.date >= today ? appt.date : today);
    setNewTime('');
    setRescheduleError('');
    setAvailability(null);
  };

  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    let cancelled = false;
    setCheckingSlots(true);
    apiFetch<AvailabilityResponse>(
      `/api/doctors/${encodeURIComponent(rescheduleTarget.doctorId)}/availability?date=${encodeURIComponent(newDate)}&excludeAppointmentId=${encodeURIComponent(rescheduleTarget._id)}`
    )
      .then((res) => {
        if (!cancelled) {
          setAvailability(res);
          setNewTime((prev) =>
            res.isDoctorAvailable && res.slots.some((s) => s.time === prev && s.available)
              ? prev
              : ''
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRescheduleError(err instanceof Error ? err.message : 'Unable to check slots.');
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rescheduleTarget, newDate]);

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !newTime) return;
    setSavingReschedule(true);
    setRescheduleError('');
    try {
      await apiFetch(
        `/api/appointments/${encodeURIComponent(rescheduleTarget._id)}/reschedule`,
        {
          method: 'PUT',
          body: JSON.stringify({ date: newDate, time: newTime }),
        },
        token
      );
      setRescheduleTarget(null);
      onNotify(`Appointment ${rescheduleTarget.appointmentId} rescheduled to ${newDate} at ${formatTime12h(newTime)}.`);
      await loadData();
    } catch (err) {
      setRescheduleError(err instanceof Error ? err.message : 'Unable to reschedule.');
    } finally {
      setSavingReschedule(false);
    }
  };

  const handleCancel = async (appt: Appointment) => {
    setCancellingId(appt._id);
    try {
      await apiFetch(
        `/api/appointments/${encodeURIComponent(appt._id)}/cancel`,
        { method: 'PUT' },
        token
      );
      setConfirmCancelId(null);
      onNotify(`Appointment ${appt.appointmentId} has been cancelled.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel appointment.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' }, token);
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Quietly ignore read-sync errors
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 animate-soft-enter">
      {/* Header row */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#15803d]">Patient Dashboard</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900">
            Welcome, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user.email}
            {user.phone ? ` · ${user.phone}` : ''}
            {user.age ? ` · ${user.age} yrs` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBookNew}
            className="rounded-lg bg-[#0369a1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] whitespace-nowrap cursor-pointer"
          >
            Book Appointment
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:border-slate-400 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="mt-6 grid grid-cols-3 gap-6 border-b border-slate-200 pb-6">
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {upcomingAppointments.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">Upcoming visits</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {previousAppointments.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">Past & cancelled</p>
        </div>
        <div>
          <p className="font-mono text-2xl font-semibold text-[#0369a1] tabular-nums">
            {notifications.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">Alerts & reminders</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('upcoming')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'upcoming' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upcoming ({upcomingAppointments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('previous')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'previous' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            History ({previousAppointments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'notifications' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bell className="h-3.5 w-3.5" />
            Notifications{unreadCount > 0 ? ` (${unreadCount})` : ''}
          </button>
        </div>

        {activeTab === 'notifications' && unreadCount > 0 && (
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="text-xs font-semibold text-[#0369a1] hover:underline cursor-pointer"
          >
            Mark all as read
          </button>
        )}
      </div>

      {error && (
        <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#b91c1c]">
          {error}
        </p>
      )}

      {/* Tab Content */}
      <div className="mt-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 animate-pulse rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : activeTab === 'upcoming' ? (
          upcomingAppointments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-[#f6f9fc] p-10 text-center">
              <Calendar className="mx-auto h-7 w-7 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-900">No upcoming appointments</p>
              <p className="mt-1 text-xs text-slate-600">
                Check real-time doctor availability and book your next consultation.
              </p>
              <button
                type="button"
                onClick={onBookNew}
                className="mt-4 rounded-lg bg-[#0369a1] px-4 py-2 text-xs font-semibold text-white hover:bg-[#075985] cursor-pointer"
              >
                Book Appointment
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
              {upcomingAppointments.map((appt) => (
                <div
                  key={appt._id}
                  className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {appt.appointmentId} ·{' '}
                      <span className={`font-semibold ${getStatusLabelClass(appt.status)}`}>
                        {appt.status}
                      </span>{' '}
                      · {formatCurrency(appt.consultationFee)}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                      {appt.doctorName}{' '}
                      <span className="font-sans text-sm font-normal text-slate-600">
                        · {appt.department}
                      </span>
                    </h3>
                    <p className="mt-1 text-sm text-slate-700 tabular-nums">
                      {formatReadableDate(appt.date)} at {formatTime12h(appt.time)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Reason: {appt.reason}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {confirmCancelId === appt._id ? (
                      <>
                        <span className="text-xs text-slate-600">Cancel visit?</span>
                        <button
                          type="button"
                          disabled={cancellingId === appt._id}
                          onClick={() => handleCancel(appt)}
                          className="rounded-lg bg-[#b91c1c] px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
                        >
                          {cancellingId === appt._id ? 'Cancelling...' : 'Yes, Cancel'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          Keep
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openReschedule(appt)}
                          className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(appt._id)}
                          className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#b91c1c] hover:bg-red-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeTab === 'previous' ? (
          previousAppointments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-[#f6f9fc] p-10 text-center">
              <p className="text-sm font-medium text-slate-700">No previous or cancelled appointments yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Appointment ID</th>
                    <th className="px-4 py-3">Doctor</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previousAppointments.map((appt) => (
                    <tr key={appt._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                        {appt.appointmentId}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{appt.doctorName}</p>
                        <p className="text-xs text-slate-500">{appt.department}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700 tabular-nums">
                        {formatReadableDate(appt.date)} · {formatTime12h(appt.time)}
                      </td>
                      <td className={`px-4 py-3 text-xs font-semibold ${getStatusLabelClass(appt.status)}`}>
                        {appt.status}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-800 tabular-nums">
                        {formatCurrency(appt.consultationFee)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : notifications.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-[#f6f9fc] p-10 text-center">
            <p className="text-sm font-medium text-slate-700">You have no notifications yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {notifications.map((note) => (
              <div
                key={note._id}
                className={`flex items-start gap-3 p-4 ${note.read ? '' : 'bg-[#f0f7fc]/60'}`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    note.type === 'cancelled'
                      ? 'bg-red-50 text-[#b91c1c]'
                      : note.type === 'reminder'
                      ? 'bg-amber-50 text-[#b45309]'
                      : 'bg-[#edf7f1] text-[#15803d]'
                  }`}
                >
                  {note.type === 'cancelled' || note.type === 'reminder' ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {note.title}{' '}
                    <span className="font-mono text-xs font-normal text-slate-500">
                      · {note.appointmentId}
                    </span>
                  </p>
                  <p className="mt-0.5 text-sm text-slate-600">{note.message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reschedule-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="reschedule-title" className="font-display text-xl font-bold text-slate-900">
                  Reschedule Appointment
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {rescheduleTarget.appointmentId} · {rescheduleTarget.doctorName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <label htmlFor="resch-date" className="block text-xs font-semibold text-slate-700">
                New Date
              </label>
              <input
                id="resch-date"
                type="date"
                min={today}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums"
              />
            </div>

            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-700">Available Time Slots</p>
              {checkingSlots ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <div key={n} className="h-9 animate-pulse rounded-lg bg-slate-100" />
                  ))}
                </div>
              ) : availability && !availability.isDoctorAvailable ? (
                <div className="mt-2 space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                  <p className="text-xs font-semibold text-slate-900">
                    Doctor is not available on the selected date.
                  </p>
                  {availability.nextAvailableDate && (
                    <div>
                      <p className="text-xs text-slate-700">
                        Next available: <strong>{formatReadableDate(availability.nextAvailableDate)}</strong>
                      </p>
                      <button
                        type="button"
                        onClick={() => setNewDate(availability.nextAvailableDate!)}
                        className="mt-2 rounded-lg bg-[#15803d] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                      >
                        Switch to {availability.nextAvailableWeekday}
                      </button>
                    </div>
                  )}
                </div>
              ) : availability ? (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {availability.slots.map((slot) => (
                    <button
                      key={slot.time}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => setNewTime(slot.time)}
                      className={`rounded-lg border px-2 py-2 font-mono text-xs tabular-nums ${
                        newTime === slot.time
                          ? 'border-[#0369a1] bg-[#0369a1] font-semibold text-white cursor-pointer'
                          : slot.available
                          ? 'border-slate-200 bg-white text-slate-800 hover:border-[#0369a1] cursor-pointer'
                          : 'border-slate-200 bg-slate-50 text-slate-400 line-through cursor-not-allowed'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {rescheduleError && (
              <p className="mt-4 text-xs font-medium text-[#b91c1c]">{rescheduleError}</p>
            )}

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newTime || savingReschedule}
                onClick={handleConfirmReschedule}
                className="rounded-lg bg-[#0369a1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer"
              >
                {savingReschedule ? 'Saving...' : 'Confirm New Slot'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
