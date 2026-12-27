import { ArrowRight, CalendarCheck, Clock, Search, Stethoscope } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { apiFetch } from '../lib/api.ts';
import { formatCurrency, formatReadableDate, formatTime12h, getStatusLabelClass } from '../lib/format.ts';
import type { ActiveView, Appointment, Department, Doctor } from '../types.ts';
import { DoctorAvatar } from './DoctorAvatar.tsx';

const HERO_IMAGE = '/src/assets/images/hero_hospital_atrium_1798352710092.jpg';

interface HomeViewProps {
  doctors: Doctor[];
  departments: Department[];
  loading: boolean;
  onBookDoctor: (doctorId?: string, department?: string) => void;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
}

const HOSPITAL_SERVICES = [
  {
    number: '01',
    title: 'Real-Time Slot Availability',
    description: 'Check open consultation hours directly against each physician’s schedule and prevent double bookings automatically.',
  },
  {
    number: '02',
    title: 'Automatic Next-Date Suggestions',
    description: 'When a doctor is booked full or off duty on your preferred date, SmartCare surfaces the earliest open day and slots immediately.',
  },
  {
    number: '03',
    title: 'Diagnostic Labs & Imaging',
    description: 'Same-day blood panels, ECG, ultrasound, and digital X-rays coordinated seamlessly with your specialist consultation.',
  },
  {
    number: '04',
    title: 'Follow-Up & Care Reminders',
    description: 'Track upcoming and past visits in your patient dashboard with instant reschedule options and appointment reminders.',
  },
];

export function HomeView({ doctors, departments, loading, onBookDoctor, onNavigate }: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDepartment, setSelectedDepartment] = useState('All');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  // Quick appointment lookup state
  const [lookupId, setLookupId] = useState('');
  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupResult, setLookupResult] = useState<Appointment | null>(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactSubject, setContactSubject] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (selectedDepartment !== 'All' && doc.department !== selectedDepartment) return false;
      if (onlyAvailable && !doc.isAvailable) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.qualification.toLowerCase().includes(q)
      );
    });
  }, [doctors, searchQuery, selectedDepartment, onlyAvailable]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    setLookupBusy(true);
    try {
      const qs = new URLSearchParams({
        appointmentId: lookupId.trim(),
        phone: lookupPhone.trim(),
      });
      const data = await apiFetch<{ appointment: Appointment }>(`/api/appointments/lookup?${qs}`);
      setLookupResult(data.appointment);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to find that appointment.');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleContactSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setContactFeedback(null);
    setContactBusy(true);
    try {
      const data = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          phone: contactPhone,
          subject: contactSubject,
          message: contactMessage,
        }),
      });
      setContactFeedback({ type: 'ok', text: data.message });
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactSubject('');
      setContactMessage('');
    } catch (err) {
      setContactFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send message. Please try again.',
      });
    } finally {
      setContactBusy(false);
    }
  };

  const departmentTabs = ['All', ...departments.map((d) => d.name)];

  return (
    <div className="bg-white">
      {/* Hero Section: balanced 2-column split + full-width quick facts strip below */}
      <section className="border-b border-slate-200/80 bg-[#f6f9fc]">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-[#15803d]">
                Outpatient Booking · 8 Clinical Departments
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900"
                style={{ fontSize: 'clamp(2.2rem, 3.8vw, 3.4rem)', lineHeight: 1.08 }}
              >
                Book the right specialist at a time that actually works.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                SmartCare checks every doctor’s live schedule before you confirm. If your chosen day is booked or off duty, we immediately suggest the next open date and available slots.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onBookDoctor()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0369a1] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#075985] cursor-pointer"
                >
                  Check Availability & Book
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'doctors')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition-colors hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
                >
                  Browse Doctors
                </button>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 w-full overflow-hidden rounded-2xl bg-slate-200 sm:h-96 lg:h-full">
                <img
                  src={HERO_IMAGE}
                  alt="SmartCare Hospital sunlit modern atrium with glass walls and courtyard garden"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 text-white">
                  <p className="text-sm font-semibold">Same-Week Specialist Consultations</p>
                  <p className="mt-1 text-xs text-white/85">
                    420 Meridian Avenue · Cardiology, Neurology, Orthopedics, Pediatrics & more
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column summary strip directly below hero split */}
          <div className="mt-10 grid grid-cols-2 gap-6 border-t border-slate-200 pt-8 md:grid-cols-4">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {departments.length || 8}
              </p>
              <p className="mt-1 text-sm text-slate-600">Specialist departments</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {doctors.filter((d) => d.isAvailable).length || doctors.length}
              </p>
              <p className="mt-1 text-sm text-slate-600">Doctors accepting visits</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                30 min
              </p>
              <p className="mt-1 text-sm text-slate-600">Standard consultation slot</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-[#15803d] tabular-nums">
                24/7
              </p>
              <p className="mt-1 text-sm text-slate-600">Emergency care coverage</p>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Doctors Directory */}
      <section id="doctors" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              Our Doctors
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
              Review qualifications, consultation fees, and weekly schedules. Select any physician to check live time slots.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search doctor or specialty..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0369a1] sm:w-64"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 whitespace-nowrap cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#0369a1]"
              />
              Available only
            </label>
          </div>
        </div>

        {/* Interactive Department Filter Tabs */}
        <div
          className="mt-8 flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1.5"
          role="tablist"
          aria-label="Filter doctors by department"
        >
          {departmentTabs.map((dept) => {
            const active = selectedDepartment === dept;
            return (
              <button
                key={dept}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDepartment(dept)}
                className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0369a1] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dept}
              </button>
            );
          })}
        </div>

        {/* Doctors Grid */}
        {loading ? (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="aspect-[3/4] w-full animate-pulse bg-slate-100" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredDoctors.length === 0 ? (
          <div className="mt-10 rounded-xl border border-slate-200 bg-[#f6f9fc] p-10 text-center">
            <Stethoscope className="mx-auto h-7 w-7 text-slate-400" />
            <p className="mt-3 text-sm font-medium text-slate-900">
              No doctors matched your search criteria.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedDepartment('All');
                setOnlyAvailable(false);
              }}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-[#0369a1] hover:text-[#0369a1] cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredDoctors.map((doc) => (
              <article
                key={doc._id}
                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-[#0369a1]/50"
              >
                <DoctorAvatar
                  name={doc.name}
                  department={doc.department}
                  photoUrl={doc.photoUrl}
                  className="aspect-[3/4] w-full"
                />
                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-medium text-slate-500">
                    {doc.department} ·{' '}
                    <span className={doc.isAvailable ? 'text-[#15803d]' : 'text-[#b91c1c]'}>
                      {doc.isAvailable ? 'Available' : 'Unavailable'}
                    </span>
                  </p>
                  <h3 className="mt-1.5 font-display text-base font-bold text-slate-900">
                    {doc.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">{doc.specialization}</p>
                  <p className="mt-2 text-xs text-slate-500">
                    {doc.qualification} · <span className="tabular-nums">{doc.experienceYears} yrs</span>
                  </p>

                  <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <p className="flex items-center justify-between gap-2">
                      <span>Days</span>
                      <span className="text-right font-medium text-slate-800">
                        {doc.availableDays.join(', ')}
                      </span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span>Hours</span>
                      <span className="font-mono text-[11px] font-medium text-slate-800 tabular-nums">
                        {formatTime12h(doc.workingHours.start)} – {formatTime12h(doc.workingHours.end)}
                      </span>
                    </p>
                    <p className="flex items-center justify-between gap-2">
                      <span>Fee</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(doc.consultationFee)}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onBookDoctor(doc._id, doc.department)}
                    className="mt-4 w-full rounded-lg bg-[#0369a1] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#075985] cursor-pointer"
                  >
                    {doc.isAvailable ? 'Check Slots & Book' : 'Check Next Opening'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Our Departments */}
      <section id="departments" className="scroll-mt-20 border-y border-slate-200/80 bg-[#edf7f1]/55">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              Our Departments
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Eight coordinated outpatient clinics under one roof. Choose a department to view its specialists and available appointments.
            </p>
          </div>

          <div className="mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {departments.map((dept) => (
              <div
                key={dept._id}
                className="flex flex-col border-t border-slate-300/80 pt-5"
              >
                <p className="text-xs text-slate-500">
                  {dept.floor} · <span className="tabular-nums">{dept.doctorCount} specialist{dept.doctorCount === 1 ? '' : 's'}</span>
                </p>
                <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                  {dept.name}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {dept.description}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDepartment(dept.name);
                    onNavigate('home', 'doctors');
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#0369a1] hover:text-[#075985] cursor-pointer"
                >
                  View doctors
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hospital Services */}
      <section id="services" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              How SmartCare keeps your visit predictable
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              From finding the right specialty to rescheduling a follow-up visit, every booking reads live availability straight from our hospital scheduling database.
            </p>
            <button
              type="button"
              onClick={() => onBookDoctor()}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534] cursor-pointer"
            >
              <CalendarCheck className="h-4 w-4" />
              Book an Appointment
            </button>
          </div>

          <div className="grid gap-8 sm:grid-cols-2 lg:col-span-7">
            {HOSPITAL_SERVICES.map((service) => (
              <div key={service.number} className="border-t border-slate-200 pt-5">
                <p className="font-mono text-xs font-medium text-[#0369a1] tabular-nums">
                  {service.number}
                </p>
                <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                  {service.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {service.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Appointment Lookup strip */}
        <div className="mt-14 rounded-2xl border border-slate-200 bg-[#f6f9fc] p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <h3 className="font-display text-xl font-bold text-slate-900">
                Check an existing appointment
              </h3>
              <p className="mt-1.5 text-sm text-slate-600">
                Enter your Appointment ID and the last 4 digits of your phone number to view your booking status.
              </p>
            </div>
            <form onSubmit={handleLookup} className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
              <input
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="SC-2026-1042"
                required
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400"
              />
              <input
                type="text"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="Phone last 4 digits"
                required
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={lookupBusy}
                className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
              >
                {lookupBusy ? 'Checking...' : 'Check Status'}
              </button>
            </form>
          </div>

          {lookupError && (
            <p className="mt-4 text-sm font-medium text-[#b91c1c]">{lookupError}</p>
          )}
          {lookupResult && (
            <div className="mt-5 flex flex-col gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-mono text-xs text-slate-500">
                  {lookupResult.appointmentId} ·{' '}
                  <span className={`font-semibold ${getStatusLabelClass(lookupResult.status)}`}>
                    {lookupResult.status}
                  </span>
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {lookupResult.doctorName} ({lookupResult.department}) — {lookupResult.patientName}
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-700 tabular-nums">
                <Clock className="h-4 w-4 text-[#0369a1]" />
                {formatReadableDate(lookupResult.date)} at {formatTime12h(lookupResult.time)}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Contact Us */}
      <section id="contact" className="scroll-mt-20 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Contact Us
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Questions about insurance coverage, department referrals, or preparing for your visit? Send a note to our patient desk.
              </p>

              <dl className="mt-8 space-y-5 text-sm">
                <div>
                  <dt className="font-semibold text-slate-900">Hospital Address</dt>
                  <dd className="mt-1 text-slate-600">420 Meridian Avenue, Medical District</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-900">Appointment Desk</dt>
                  <dd className="mt-1 font-mono text-slate-700 tabular-nums">+1 (555) 010-4200</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-900">Email</dt>
                  <dd className="mt-1 text-slate-600">care@smartcare-hospital.org</dd>
                </div>
              </dl>
            </div>

            <form
              onSubmit={handleContactSubmit}
              className="grid gap-4 sm:grid-cols-2 lg:col-span-7"
            >
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-700">
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-700">
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-700">
                  Phone Number
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="contact-subject" className="block text-xs font-semibold text-slate-700">
                  Subject
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  value={contactSubject}
                  onChange={(e) => setContactSubject(e.target.value)}
                  placeholder="Billing, referral, or schedule help"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-700">
                  Message
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4">
                <button
                  type="submit"
                  disabled={contactBusy}
                  className="rounded-lg bg-[#0369a1] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#075985] disabled:opacity-60 cursor-pointer"
                >
                  {contactBusy ? 'Sending...' : 'Send Message'}
                </button>
                {contactFeedback && (
                  <p
                    className={`text-sm font-medium ${
                      contactFeedback.type === 'ok' ? 'text-[#15803d]' : 'text-[#b91c1c]'
                    }`}
                  >
                    {contactFeedback.text}
                  </p>
                )}
              </div>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
}
