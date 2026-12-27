import type { ActiveView } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';

interface FooterProps {
  onNavigate: (view: ActiveView, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-slate-200 bg-[#f6f9fc]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-6 w-6 shrink-0" />
              <span className="font-display text-base font-bold text-slate-900">
                SmartCare Hospital
              </span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-600">
              Coordinated outpatient and specialist care with live doctor availability, transparent scheduling, and instant appointment confirmations.
            </p>
            <p className="mt-4 text-xs text-slate-500">
              420 Meridian Avenue, Medical District · 24/7 Emergency Desk: +1 (555) 010-9110
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900">Patients</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <button type="button" onClick={() => onNavigate('book')} className="hover:text-[#0369a1] cursor-pointer">
                  Book Appointment
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'doctors')} className="hover:text-[#0369a1] cursor-pointer">
                  Find a Doctor
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'departments')} className="hover:text-[#0369a1] cursor-pointer">
                  Departments
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('patient-auth')} className="hover:text-[#0369a1] cursor-pointer">
                  Patient Login
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900">Hospital</h3>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
              <li>
                <button type="button" onClick={() => onNavigate('home', 'services')} className="hover:text-[#0369a1] cursor-pointer">
                  Clinical Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('home', 'contact')} className="hover:text-[#0369a1] cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('admin-auth')} className="hover:text-[#0369a1] cursor-pointer">
                  Admin Login
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-sm font-semibold text-slate-900">Outpatient Hours</h3>
            <div className="mt-3 space-y-1.5 text-sm text-slate-600 tabular-nums">
              <p>Monday – Friday: 08:30 AM – 05:00 PM</p>
              <p>Saturday: 09:00 AM – 04:00 PM</p>
              <p>Emergency Care: Open 24 hours</p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} SmartCare Hospital Appointment System. All rights reserved.</p>
          <p>Sample schedule data is pre-loaded for appointment testing.</p>
        </div>
      </div>
    </footer>
  );
}
