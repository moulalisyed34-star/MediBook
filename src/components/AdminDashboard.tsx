import { LogOut, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import {
  formatCurrency,
  formatReadableDate,
  formatTime12h,
  getStatusLabelClass,
} from '../lib/format.ts';
import type {
  AdminStats,
  Appointment,
  AppointmentStatus,
  ContactMessage,
  Department,
  Doctor,
  Weekday,
} from '../types.ts';

interface AdminDashboardProps {
  token: string;
  departments: Department[];
  onDoctorsChanged: () => void;
  onLogout: () => void;
  onNotify: (message: string) => void;
}

const ALL_WEEKDAYS: Weekday[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS_FILTERS: Array<'All' | AppointmentStatus> = [
  'All',
  'Pending',
  'Confirmed',
  'Approved',
  'Completed',
  'Cancelled',
];

interface DoctorFormState {
  name: string;
  department: string;
  specialization: string;
  qualification: string;
  experienceYears: string;
  consultationFee: string;
  start: string;
  end: string;
  slotDurationMinutes: string;
  availableDays: Weekday[];
  isAvailable: boolean;
  room: string;
  bio: string;
  blockedDatesText: string;
}

const EMPTY_FORM: DoctorFormState = {
  name: '',
  department: 'General Medicine',
  specialization: '',
  qualification: '',
  experienceYears: '8',
  consultationFee: '120',
  start: '09:00',
  end: '16:00',
  slotDurationMinutes: '30',
  availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  isAvailable: true,
  room: 'Suite 201A',
  bio: '',
  blockedDatesText: '',
};

export function AdminDashboard({
  token,
  departments,
  onDoctorsChanged,
  onLogout,
  onNotify,
}: AdminDashboardProps) {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tab, setTab] = useState<'appointments' | 'doctors' | 'messages'>('appointments');
  const [statusFilter, setStatusFilter] = useState<'All' | AppointmentStatus>('All');
  const [searchTerm, setSearchTerm] = useState('');

  // Doctor add/edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState<Doctor | null>(null);
  const [form, setForm] = useState<DoctorFormState>(EMPTY_FORM);
  const [savingDoctor, setSavingDoctor] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiFetch<{
        stats: AdminStats;
        doctors: Doctor[];
        appointments: Appointment[];
        contactMessages: ContactMessage[];
      }>('/api/admin/overview', {}, token);
      setStats(data.stats);
      setDoctors(data.doctors);
      setAppointments(data.appointments);
      setMessages(data.contactMessages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const filteredAppointments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.appointmentId.toLowerCase().includes(q) ||
        a.patientName.toLowerCase().includes(q) ||
        a.doctorName.toLowerCase().includes(q) ||
        a.department.toLowerCase().includes(q)
      );
    });
  }, [appointments, statusFilter, searchTerm]);

  const handleUpdateAppointmentStatus = async (appt: Appointment, status: AppointmentStatus) => {
    try {
      await apiFetch(
        `/api/admin/appointments/${encodeURIComponent(appt._id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        },
        token
      );
      onNotify(`${appt.appointmentId} updated to ${status}.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update appointment status.');
    }
  };

  const handleToggleDoctorAvailability = async (doctor: Doctor) => {
    try {
      await apiFetch(
        `/api/admin/doctors/${encodeURIComponent(doctor._id)}/availability`,
        {
          method: 'PATCH',
          body: JSON.stringify({ isAvailable: !doctor.isAvailable }),
        },
        token
      );
      onNotify(`${doctor.name} marked as ${!doctor.isAvailable ? 'Available' : 'Unavailable'}.`);
      await loadOverview();
      onDoctorsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability.');
    }
  };

  const openAddDoctor = () => {
    setEditingDoctor(null);
    setForm({
      ...EMPTY_FORM,
      department: departments[0]?.name || 'General Medicine',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEditDoctor = (doc: Doctor) => {
    setEditingDoctor(doc);
    setForm({
      name: doc.name,
      department: doc.department,
      specialization: doc.specialization,
      qualification: doc.qualification,
      experienceYears: String(doc.experienceYears),
      consultationFee: String(doc.consultationFee),
      start: doc.workingHours.start,
      end: doc.workingHours.end,
      slotDurationMinutes: String(doc.slotDurationMinutes),
      availableDays: doc.availableDays,
      isAvailable: doc.isAvailable,
      room: doc.room,
      bio: doc.bio,
      blockedDatesText: doc.blockedDates.join(', '),
    });
    setFormError('');
    setModalOpen(true);
  };

  const toggleDay = (day: Weekday) => {
    setForm((prev) => ({
      ...prev,
      availableDays: prev.availableDays.includes(day)
        ? prev.availableDays.filter((d) => d !== day)
        : [...prev.availableDays, day],
    }));
  };

  const handleSaveDoctor = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (form.availableDays.length === 0) {
      setFormError('Select at least one available working day.');
      return;
    }

    const blockedDates = form.blockedDatesText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

    const payload = {
      name: form.name.trim(),
      department: form.department,
      specialization: form.specialization.trim(),
      qualification: form.qualification.trim(),
      experienceYears: Number(form.experienceYears),
      consultationFee: Number(form.consultationFee),
      workingHours: { start: form.start, end: form.end },
      slotDurationMinutes: Number(form.slotDurationMinutes),
      availableDays: form.availableDays,
      isAvailable: form.isAvailable,
      room: form.room.trim(),
      bio: form.bio.trim(),
      blockedDates,
    };

    setSavingDoctor(true);
    try {
      if (editingDoctor) {
        await apiFetch(
          `/api/admin/doctors/${encodeURIComponent(editingDoctor._id)}`,
          { method: 'PUT', body: JSON.stringify(payload) },
          token
        );
        onNotify(`${payload.name} updated.`);
      } else {
        await apiFetch(
          '/api/admin/doctors',
          { method: 'POST', body: JSON.stringify(payload) },
          token
        );
        onNotify(`${payload.name} added to directory.`);
      }
      setModalOpen(false);
      await loadOverview();
      onDoctorsChanged();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save doctor.');
    } finally {
      setSavingDoctor(false);
    }
  };

  const handleDeleteDoctor = async (doc: Doctor) => {
    try {
      await apiFetch(`/api/admin/doctors/${encodeURIComponent(doc._id)}`, { method: 'DELETE' }, token);
      setConfirmDeleteId(null);
      onNotify(`${doc.name} removed.`);
      await loadOverview();
      onDoctorsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove doctor.');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 animate-soft-enter">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#0369a1]">Administration</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-900">
            Hospital Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage doctor profiles, clinic schedules, availability toggles, and patient appointments.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={openAddDoctor}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0369a1] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#075985] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Doctor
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

      {/* KPI Strip */}
      {stats && (
        <div className="mt-6 grid grid-cols-2 gap-6 border-b border-slate-200 pb-6 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.totalDoctors}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Total doctors</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-[#15803d] tabular-nums">
              {stats.availableDoctors}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Available now</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.upcomingAppointments}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Upcoming visits</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-[#b45309] tabular-nums">
              {stats.pendingApprovals}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Pending approval</p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {stats.registeredPatients}
            </p>
            <p className="mt-0.5 text-xs text-slate-600">Registered patients</p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('appointments')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'appointments' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Appointments ({appointments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('doctors')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'doctors' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Doctors & Schedules ({doctors.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('messages')}
            className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'messages' ? 'bg-white text-[#0369a1] shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Inquiries ({messages.length})
          </button>
        </div>

        {tab === 'appointments' && (
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search ID, patient, or doctor..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 sm:w-64"
          />
        )}
      </div>

      {error && (
        <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[#b91c1c]">
          {error}
        </p>
      )}

      {/* Main Content */}
      <div className="mt-6">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-14 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : tab === 'appointments' ? (
          <div>
            <div className="mb-4 flex flex-wrap items-center gap-1.5">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    statusFilter === s
                      ? 'border-[#0369a1] bg-[#f0f7fc] text-[#0369a1]'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Patient</th>
                    <th className="px-4 py-3">Doctor & Dept</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredAppointments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                        No appointments match the current filter.
                      </td>
                    </tr>
                  ) : (
                    filteredAppointments.map((appt) => (
                      <tr key={appt._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                          {appt.appointmentId}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {appt.patientName} ({appt.patientAge})
                          </p>
                          <p className="text-xs text-slate-500">{appt.patientPhone}</p>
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
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {appt.status !== 'Approved' && appt.status !== 'Cancelled' && appt.status !== 'Completed' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAppointmentStatus(appt, 'Approved')}
                                className="rounded-md bg-[#edf7f1] px-2.5 py-1.5 text-xs font-semibold text-[#15803d] hover:bg-[#dcfce7] cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {appt.status !== 'Completed' && appt.status !== 'Cancelled' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAppointmentStatus(appt, 'Completed')}
                                className="rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 cursor-pointer"
                              >
                                Complete
                              </button>
                            )}
                            {appt.status !== 'Cancelled' && appt.status !== 'Completed' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateAppointmentStatus(appt, 'Cancelled')}
                                className="rounded-md bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-[#b91c1c] hover:bg-red-100 cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : tab === 'doctors' ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Doctor</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                  <th className="px-4 py-3">Availability</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctors.map((doc) => (
                  <tr key={doc._id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{doc.name}</p>
                      <p className="text-xs text-slate-500">
                        {doc.department} · {doc.qualification} · {doc.experienceYears} yrs
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-slate-800">{doc.availableDays.join(', ')}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatTime12h(doc.workingHours.start)} – {formatTime12h(doc.workingHours.end)}
                        {doc.blockedDates.length > 0 ? ` · ${doc.blockedDates.length} leave date(s)` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(doc.consultationFee)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleToggleDoctorAvailability(doc)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          doc.isAvailable
                            ? 'border-[#bbf7d0] bg-[#edf7f1] text-[#15803d] hover:bg-[#dcfce7]'
                            : 'border-red-200 bg-red-50 text-[#b91c1c] hover:bg-red-100'
                        }`}
                      >
                        {doc.isAvailable ? 'Available' : 'Unavailable'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditDoctor(doc)}
                          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
                        >
                          Edit
                        </button>
                        {confirmDeleteId === doc._id ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDeleteDoctor(doc)}
                              className="rounded-md bg-[#b91c1c] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-2 py-1.5 text-xs text-slate-600 cursor-pointer"
                            >
                              No
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(doc._id)}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#b91c1c] cursor-pointer"
                            aria-label={`Remove ${doc.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-[#f6f9fc] p-10 text-center text-sm text-slate-600">
            No contact inquiries submitted yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {messages.map((msg) => (
              <div key={msg._id} className="p-5">
                <p className="text-xs text-slate-500">
                  {msg.name} · {msg.email}
                  {msg.phone ? ` · ${msg.phone}` : ''}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{msg.subject}</p>
                <p className="mt-1.5 text-sm text-slate-600">{msg.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / Edit Doctor Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="doc-modal-title"
        >
          <form
            onSubmit={handleSaveDoctor}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="doc-modal-title" className="font-display text-xl font-bold text-slate-900">
                {editingDoctor ? `Edit ${editingDoctor.name}` : 'Add New Doctor'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-[#b91c1c]">
                {formError}
              </p>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Dr. Jordan Patel"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Department</label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {departments.map((d) => (
                    <option key={d._id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Specialization</label>
                <input
                  type="text"
                  required
                  value={form.specialization}
                  onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Qualification</label>
                <input
                  type="text"
                  required
                  value={form.qualification}
                  onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                  placeholder="MD, FACP"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Experience (years)</label>
                <input
                  type="number"
                  min={0}
                  max={70}
                  required
                  value={form.experienceYears}
                  onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Consultation Fee ($)</label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  required
                  value={form.consultationFee}
                  onChange={(e) => setForm({ ...form, consultationFee: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hours Start</label>
                <input
                  type="time"
                  required
                  value={form.start}
                  onChange={(e) => setForm({ ...form, start: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Hours End</label>
                <input
                  type="time"
                  required
                  value={form.end}
                  onChange={(e) => setForm({ ...form, end: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Room / Suite</label>
                <input
                  type="text"
                  value={form.room}
                  onChange={(e) => setForm({ ...form, room: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Slot Duration (min)</label>
                <select
                  value={form.slotDurationMinutes}
                  onChange={(e) => setForm({ ...form, slotDurationMinutes: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="15">15 min</option>
                  <option value="20">20 min</option>
                  <option value="30">30 min</option>
                  <option value="45">45 min</option>
                  <option value="60">60 min</option>
                </select>
              </div>
            </div>

            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-700">Available Days</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ALL_WEEKDAYS.map((day) => {
                  const selected = form.availableDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#0369a1] bg-[#0369a1] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-[#0369a1]'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4">
              <label className="block text-xs font-semibold text-slate-700">
                Blocked Leave Dates <span className="font-normal text-slate-400">(comma-separated YYYY-MM-DD)</span>
              </label>
              <input
                type="text"
                value={form.blockedDatesText}
                onChange={(e) => setForm({ ...form, blockedDatesText: e.target.value })}
                placeholder="2026-12-30, 2027-01-02"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="mt-4 flex items-center gap-2">
              <input
                id="doc-available"
                type="checkbox"
                checked={form.isAvailable}
                onChange={(e) => setForm({ ...form, isAvailable: e.target.checked })}
                className="h-4 w-4 accent-[#15803d]"
              />
              <label htmlFor="doc-available" className="text-sm text-slate-800">
                Accepting appointments (Available)
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDoctor}
                className="rounded-lg bg-[#0369a1] px-5 py-2 text-sm font-semibold text-white hover:bg-[#075985] disabled:opacity-60 cursor-pointer"
              >
                {savingDoctor ? 'Saving...' : editingDoctor ? 'Save Changes' : 'Add Doctor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
