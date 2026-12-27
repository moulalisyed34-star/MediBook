import { AlertCircle, ArrowLeft, Calendar, CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '../lib/api.ts';
import {
  addDaysIso,
  formatCurrency,
  formatReadableDate,
  formatTime12h,
  getTodayIso,
} from '../lib/format.ts';
import type {
  Appointment,
  AvailabilityResponse,
  Department,
  Doctor,
  User,
} from '../types.ts';
import { DoctorAvatar } from './DoctorAvatar.tsx';

interface BookingViewProps {
  doctors: Doctor[];
  departments: Department[];
  initialDoctorId?: string;
  initialDepartment?: string;
  user: User | null;
  token: string | null;
  onBooked: (appointment: Appointment) => void;
  onBack: () => void;
}

export function BookingView({
  doctors,
  departments,
  initialDoctorId,
  initialDepartment,
  user,
  token,
  onBooked,
  onBack,
}: BookingViewProps) {
  const defaultDoctor = useMemo(() => {
    if (initialDoctorId) {
      const found = doctors.find((d) => d._id === initialDoctorId);
      if (found) return found;
    }
    if (initialDepartment) {
      const found = doctors.find((d) => d.department === initialDepartment);
      if (found) return found;
    }
    return doctors[0] ?? null;
  }, [doctors, initialDoctorId, initialDepartment]);

  const [selectedDepartment, setSelectedDepartment] = useState(
    initialDepartment || defaultDoctor?.department || 'All'
  );
  const [selectedDoctorId, setSelectedDoctorId] = useState(defaultDoctor?._id || '');
  const [selectedDate, setSelectedDate] = useState(addDaysIso(getTodayIso(), 1));
  const [selectedTime, setSelectedTime] = useState('');

  // Dynamic availability response from backend
  const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
  const [checkingAvailability, setCheckingAvailability] = useState(false);
  const [availabilityError, setAvailabilityError] = useState('');

  // Patient form fields
  const [patientName, setPatientName] = useState(user?.name || '');
  const [patientAge, setPatientAge] = useState(user?.age ? String(user.age) : '');
  const [patientPhone, setPatientPhone] = useState(user?.phone || '');
  const [patientEmail, setPatientEmail] = useState(user?.email || '');
  const [reason, setReason] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const departmentDoctors = useMemo(() => {
    if (selectedDepartment === 'All') return doctors;
    return doctors.filter((d) => d.department === selectedDepartment);
  }, [doctors, selectedDepartment]);

  const activeDoctor = useMemo(
    () => doctors.find((d) => d._id === selectedDoctorId) ?? null,
    [doctors, selectedDoctorId]
  );

  // Sync user profile when signed in
  useEffect(() => {
    if (user && user.role === 'patient') {
      if (!patientName) setPatientName(user.name);
      if (!patientAge && user.age) setPatientAge(String(user.age));
      if (!patientPhone && user.phone) setPatientPhone(user.phone);
      if (!patientEmail && user.email) setPatientEmail(user.email);
    }
  }, [user]);

  // Keep selected doctor synced when department changes
  useEffect(() => {
    if (!departmentDoctors.length) return;
    if (!departmentDoctors.some((d) => d._id === selectedDoctorId)) {
      setSelectedDoctorId(departmentDoctors[0]._id);
      setSelectedTime('');
    }
  }, [departmentDoctors, selectedDoctorId]);

  const fetchAvailability = async (doctorId: string, date: string) => {
    if (!doctorId || !date) return;
    setCheckingAvailability(true);
    setAvailabilityError('');
    try {
      const data = await apiFetch<AvailabilityResponse>(
        `/api/doctors/${encodeURIComponent(doctorId)}/availability?date=${encodeURIComponent(date)}`
      );
      setAvailability(data);
      // Clear selected time if no longer available on the newly checked date
      setSelectedTime((prev) =>
        data.isDoctorAvailable && data.slots.some((s) => s.time === prev && s.available)
          ? prev
          : ''
      );
    } catch (err) {
      setAvailabilityError(
        err instanceof Error ? err.message : 'Unable to check doctor availability.'
      );
      setAvailability(null);
    } finally {
      setCheckingAvailability(false);
    }
  };

  useEffect(() => {
    if (selectedDoctorId && selectedDate) {
      void fetchAvailability(selectedDoctorId, selectedDate);
    }
  }, [selectedDoctorId, selectedDate]);

  const handleUseSuggestedSlot = (altDate: string, altTime: string) => {
    setSelectedDate(altDate);
    setSelectedTime(altTime);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!activeDoctor) {
      setSubmitError('Please select a doctor.');
      return;
    }
    if (!selectedTime) {
      setSubmitError('Please select an available time slot before confirming.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ appointment: Appointment }>(
        '/api/appointments',
        {
          method: 'POST',
          body: JSON.stringify({
            patientName: patientName.trim(),
            patientAge: Number(patientAge),
            patientPhone: patientPhone.trim(),
            patientEmail: patientEmail.trim(),
            doctorId: activeDoctor._id,
            department: activeDoctor.department,
            date: selectedDate,
            time: selectedTime,
            reason: reason.trim(),
          }),
        },
        token
      );
      onBooked(res.appointment);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const data = err.data as { availability?: AvailabilityResponse } | undefined;
        if (data?.availability) {
          setAvailability(data.availability);
        } else if (activeDoctor) {
          void fetchAvailability(activeDoctor._id, selectedDate);
        }
        setSelectedTime('');
      }
      setSubmitError(err instanceof Error ? err.message : 'Unable to confirm appointment.');
    } finally {
      setSubmitting(false);
    }
  };

  const todayIso = getTodayIso();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 animate-soft-enter">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0369a1] cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to SmartCare Home
      </button>

      <div className="mt-4 max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
          Check Doctor Availability & Book
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Pick a doctor and preferred date to inspect live open slots. If the doctor is unavailable on that date, we automatically suggest the next open day and times.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left column: Doctor, Date, Real-time Availability Slots */}
        <div className="space-y-6 lg:col-span-7">
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-lg font-bold text-slate-900">
              1. Select Department, Doctor & Date
            </h2>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="book-dept" className="block text-xs font-semibold text-slate-700">
                  Department
                </label>
                <select
                  id="book-dept"
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  <option value="All">All Departments</option>
                  {departments.map((d) => (
                    <option key={d._id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="book-doctor" className="block text-xs font-semibold text-slate-700">
                  Doctor
                </label>
                <select
                  id="book-doctor"
                  value={selectedDoctorId}
                  onChange={(e) => {
                    setSelectedDoctorId(e.target.value);
                    setSelectedTime('');
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900"
                >
                  {departmentDoctors.map((doc) => (
                    <option key={doc._id} value={doc._id}>
                      {doc.name} — {formatCurrency(doc.consultationFee)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeDoctor && (
              <div className="mt-5 flex items-center gap-4 rounded-xl bg-[#f6f9fc] p-4">
                <DoctorAvatar
                  name={activeDoctor.name}
                  department={activeDoctor.department}
                  photoUrl={activeDoctor.photoUrl}
                  className="h-20 w-16 shrink-0 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-500">
                    {activeDoctor.department} · {activeDoctor.room} ·{' '}
                    <span className={activeDoctor.isAvailable ? 'text-[#15803d]' : 'text-[#b91c1c]'}>
                      {activeDoctor.isAvailable ? 'Currently Available' : 'Currently Unavailable'}
                    </span>
                  </p>
                  <p className="mt-0.5 font-display text-base font-bold text-slate-900 truncate">
                    {activeDoctor.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    {activeDoctor.qualification} · Available {activeDoctor.availableDays.join(', ')} ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatTime12h(activeDoctor.workingHours.start)}–{formatTime12h(activeDoctor.workingHours.end)}
                    </span>
                  </p>
                </div>
              </div>
            )}

            <div className="mt-5">
              <label htmlFor="book-date" className="block text-xs font-semibold text-slate-700">
                Appointment Date
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="book-date"
                    type="date"
                    min={todayIso}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-900 tabular-nums"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedDate(todayIso)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDate(addDaysIso(todayIso, 1))}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
                  >
                    Tomorrow
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Dynamic Slot Availability Panel */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900">
                2. Available Time Slots
              </h2>
              {availability && !checkingAvailability && (
                <p className="text-xs text-slate-500 tabular-nums">
                  {formatReadableDate(availability.requestedDate)}
                </p>
              )}
            </div>

            {checkingAvailability ? (
              <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <div key={n} className="h-11 animate-pulse rounded-lg bg-slate-100" />
                ))}
              </div>
            ) : availabilityError ? (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#b91c1c]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{availabilityError}</p>
              </div>
            ) : availability && !availability.isDoctorAvailable ? (
              <div className="mt-4 space-y-5">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#b45309]" />
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        Doctor is not available on the selected date.
                      </p>
                      <p className="mt-1 text-xs text-slate-700">
                        {availability.unavailableReason === 'doctor_inactive' &&
                          `${availability.doctorName} is temporarily marked unavailable by the hospital administration.`}
                        {availability.unavailableReason === 'day_off' &&
                          `${availability.doctorName} does not hold clinic hours on ${availability.weekday}s. Available days: ${activeDoctor?.availableDays.join(', ')}.`}
                        {availability.unavailableReason === 'blocked_date' &&
                          `${availability.doctorName} is on scheduled leave or blocked on ${formatReadableDate(availability.requestedDate)}.`}
                        {availability.unavailableReason === 'fully_booked' &&
                          `All consultation slots on ${formatReadableDate(availability.requestedDate)} are already booked.`}
                        {availability.unavailableReason === 'past_date' &&
                          'Please choose today or a future date.'}
                      </p>
                    </div>
                  </div>
                </div>

                {availability.nextAvailableDate && (
                  <div className="rounded-xl border border-[#bbf7d0] bg-[#edf7f1] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#15803d]">
                          Suggested Next Available Date
                        </p>
                        <p className="mt-0.5 font-display text-base font-bold text-slate-900 tabular-nums">
                          {formatReadableDate(availability.nextAvailableDate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedDate(availability.nextAvailableDate!)}
                        className="rounded-lg bg-[#15803d] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] cursor-pointer"
                      >
                        Switch to {availability.nextAvailableWeekday}
                      </button>
                    </div>

                    <p className="mt-4 text-xs font-medium text-slate-700">
                      Click an alternative slot below to switch and pre-select it:
                    </p>
                    <div className="mt-2.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {availability.nextAvailableSlots.map((slot) => (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={!slot.available}
                          onClick={() =>
                            handleUseSuggestedSlot(availability.nextAvailableDate!, slot.time)
                          }
                          className={`rounded-lg border px-2.5 py-2.5 font-mono text-xs font-medium transition-colors tabular-nums ${
                            slot.available
                              ? 'border-[#86efac] bg-white text-[#14532d] hover:border-[#15803d] hover:bg-[#15803d] hover:text-white cursor-pointer'
                              : 'border-slate-200 bg-slate-100 text-slate-400 line-through cursor-not-allowed'
                          }`}
                        >
                          {slot.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : availability ? (
              <div className="mt-4">
                <div className="flex items-center gap-2 text-sm font-medium text-[#15803d]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{availability.message}</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {availability.slots.map((slot) => {
                    const isSelected = selectedTime === slot.time && slot.available;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedTime(slot.time)}
                        className={`flex flex-col items-center justify-center rounded-lg border px-3 py-2.5 font-mono text-xs transition-colors tabular-nums ${
                          isSelected
                            ? 'border-[#0369a1] bg-[#0369a1] font-semibold text-white cursor-pointer'
                            : slot.available
                            ? 'border-slate-200 bg-white font-medium text-slate-800 hover:border-[#0369a1] hover:bg-[#f0f7fc] hover:text-[#0369a1] cursor-pointer'
                            : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <span className={!slot.available ? 'line-through' : ''}>{slot.label}</span>
                        {!slot.available && (
                          <span className="mt-0.5 font-sans text-[10px] font-medium uppercase tracking-wide text-slate-400">
                            {slot.reason === 'booked' ? 'Booked' : 'Closed'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-4 text-xs text-slate-500">
                  Slots marked Booked are already reserved in our database and cannot be double-booked.
                </p>
              </div>
            ) : null}
          </section>
        </div>

        {/* Right column: Patient Details & Booking Summary */}
        <div className="lg:col-span-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 lg:sticky lg:top-24">
            <h2 className="font-display text-lg font-bold text-slate-900">
              3. Patient Details
            </h2>

            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="p-name" className="block text-xs font-semibold text-slate-700">
                  Patient Full Name
                </label>
                <input
                  id="p-name"
                  type="text"
                  required
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Enter full name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="p-age" className="block text-xs font-semibold text-slate-700">
                    Age
                  </label>
                  <input
                    id="p-age"
                    type="number"
                    min={1}
                    max={120}
                    required
                    value={patientAge}
                    onChange={(e) => setPatientAge(e.target.value)}
                    placeholder="32"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="p-phone" className="block text-xs font-semibold text-slate-700">
                    Phone Number
                  </label>
                  <input
                    id="p-phone"
                    type="tel"
                    required
                    value={patientPhone}
                    onChange={(e) => setPatientPhone(e.target.value)}
                    placeholder="+1-555-0199"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="p-email" className="block text-xs font-semibold text-slate-700">
                  Email Address <span className="font-normal text-slate-400">(optional, for reminders)</span>
                </label>
                <input
                  id="p-email"
                  type="email"
                  value={patientEmail}
                  onChange={(e) => setPatientEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div>
                <label htmlFor="p-reason" className="block text-xs font-semibold text-slate-700">
                  Reason for Consultation
                </label>
                <textarea
                  id="p-reason"
                  rows={3}
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Briefly describe symptoms or purpose of visit"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            {/* Live summary divider */}
            <div className="mt-6 space-y-2 border-t border-slate-200 pt-5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Doctor</span>
                <span className="font-semibold text-slate-900 text-right">
                  {activeDoctor?.name || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Department</span>
                <span className="text-slate-800">{activeDoctor?.department || '—'}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">Date & Time</span>
                <span className="flex items-center gap-1.5 font-mono text-xs font-medium text-slate-900 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-[#0369a1]" />
                  {selectedDate} {selectedTime ? `· ${formatTime12h(selectedTime)}` : '· Select slot'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                <span className="font-medium text-slate-700">Consultation Fee</span>
                <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                  {activeDoctor ? formatCurrency(activeDoctor.consultationFee) : '—'}
                </span>
              </div>
            </div>

            {submitError && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c]">
                {submitError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || !availability?.isDoctorAvailable || !selectedTime}
              className="mt-5 w-full rounded-lg bg-[#0369a1] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
            >
              {submitting ? 'Confirming Appointment...' : 'Confirm Appointment'}
            </button>
          </section>
        </div>
      </form>
    </div>
  );
}
