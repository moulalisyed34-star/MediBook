/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CheckCircle2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminAuthView } from './components/AdminAuthView.tsx';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BookingView } from './components/BookingView.tsx';
import { ConfirmationView } from './components/ConfirmationView.tsx';
import { Footer } from './components/Footer.tsx';
import { HomeView } from './components/HomeView.tsx';
import { Navbar } from './components/Navbar.tsx';
import { PatientAuthView } from './components/PatientAuthView.tsx';
import { PatientDashboard } from './components/PatientDashboard.tsx';
import { apiFetch } from './lib/api.ts';
import type { ActiveView, Appointment, Department, Doctor, User } from './types.ts';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Auth tokens live strictly in React memory (never persisted to localStorage/sessionStorage).
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  // Booking selection context
  const [bookingDoctorId, setBookingDoctorId] = useState<string | undefined>(undefined);
  const [bookingDepartment, setBookingDepartment] = useState<string | undefined>(undefined);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  // Lightweight notification toast
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadCatalog = useCallback(async () => {
    try {
      const [docRes, deptRes] = await Promise.all([
        apiFetch<{ doctors: Doctor[] }>('/api/doctors'),
        apiFetch<{ departments: Department[] }>('/api/departments'),
      ]);
      setDoctors(docRes.doctors);
      setDepartments(deptRes.departments);
    } catch {
      showToast('Unable to load hospital directory. Please refresh the page.');
    } finally {
      setLoadingCatalog(false);
    }
  }, [showToast]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleNavigate = (view: ActiveView, sectionId?: string) => {
    setActiveView(view);
    if (view === 'home' && sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBookDoctor = (doctorId?: string, department?: string) => {
    setBookingDoctorId(doctorId);
    setBookingDepartment(department);
    setActiveView('book');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBooked = (appointment: Appointment) => {
    setConfirmedAppointment(appointment);
    setActiveView('confirmation');
    showToast(`Appointment ${appointment.appointmentId} confirmed.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePatientAuthenticated = (token: string, user: User) => {
    setAuthToken(token);
    setCurrentUser(user);
    setActiveView('patient-dashboard');
    showToast(`Signed in as ${user.name}.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminAuthenticated = (token: string, user: User) => {
    setAuthToken(token);
    setCurrentUser(user);
    setActiveView('admin-dashboard');
    showToast('Signed in to Hospital Admin Console.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setAuthToken(null);
    setCurrentUser(null);
    setActiveView('home');
    showToast('You have been signed out.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar
        activeView={activeView}
        user={currentUser}
        onNavigate={handleNavigate}
      />

      <main className="flex-1">
        {activeView === 'home' && (
          <HomeView
            doctors={doctors}
            departments={departments}
            loading={loadingCatalog}
            onBookDoctor={handleBookDoctor}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'book' && (
          <BookingView
            doctors={doctors}
            departments={departments}
            initialDoctorId={bookingDoctorId}
            initialDepartment={bookingDepartment}
            user={currentUser}
            token={authToken}
            onBooked={handleBooked}
            onBack={() => handleNavigate('home')}
          />
        )}

        {activeView === 'confirmation' && confirmedAppointment && (
          <ConfirmationView
            appointment={confirmedAppointment}
            user={currentUser}
            onNavigate={handleNavigate}
            onBookAnother={() => handleBookDoctor()}
          />
        )}

        {activeView === 'patient-auth' && (
          <PatientAuthView
            onAuthenticated={handlePatientAuthenticated}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'patient-dashboard' && currentUser && authToken && currentUser.role === 'patient' && (
          <PatientDashboard
            user={currentUser}
            token={authToken}
            onBookNew={() => handleBookDoctor()}
            onLogout={handleLogout}
            onNotify={showToast}
          />
        )}

        {activeView === 'admin-auth' && (
          <AdminAuthView
            onAuthenticated={handleAdminAuthenticated}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'admin-dashboard' && authToken && currentUser?.role === 'admin' && (
          <AdminDashboard
            token={authToken}
            departments={departments}
            onDoctorsChanged={() => void loadCatalog()}
            onLogout={handleLogout}
            onNotify={showToast}
          />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />

      {/* Toast notification banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-xl border border-[#bbf7d0] bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-lg animate-soft-enter"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803d]" />
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
