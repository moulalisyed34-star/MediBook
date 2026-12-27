import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { ActiveView, User } from '../types.ts';
import { BrandMark } from './BrandMark.tsx';

interface NavbarProps {
  activeView: ActiveView;
  user: User | null;
  onNavigate: (view: ActiveView, sectionId?: string) => void;
}

export function Navbar({ activeView, user, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (view: ActiveView, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(view, sectionId);
  };

  const portalLabel = user
    ? user.role === 'admin'
      ? 'Admin Console'
      : 'My Appointments'
    : 'Sign In';

  const portalTarget: ActiveView = user
    ? user.role === 'admin'
      ? 'admin-dashboard'
      : 'patient-dashboard'
    : 'patient-auth';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand lockup (single line) */}
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left cursor-pointer"
        >
          <BrandMark className="h-7 w-7 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            SmartCare Hospital
          </span>
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleLink('home', 'doctors')}
            className="hover:text-[#0369a1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Doctors
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'departments')}
            className="hover:text-[#0369a1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Departments
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'services')}
            className="hover:text-[#0369a1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Services
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'contact')}
            className="hover:text-[#0369a1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={() => handleLink(portalTarget)}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === portalTarget || (activeView === 'admin-auth' && portalTarget === 'patient-auth')
                ? 'text-[#0369a1] font-semibold'
                : 'hover:text-[#0369a1]'
            }`}
          >
            {portalLabel}
          </button>
        </nav>

        {/* Zone 3: 1 primary CTA */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('book')}
            className="hidden sm:inline-flex items-center justify-center rounded-lg bg-[#0369a1] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#075985] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Book Appointment
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-lg p-2.5 text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 animate-soft-enter">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => handleLink('home', 'doctors')}
              className="rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Doctors
            </button>
            <button
              type="button"
              onClick={() => handleLink('home', 'departments')}
              className="rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Departments
            </button>
            <button
              type="button"
              onClick={() => handleLink('home', 'services')}
              className="rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => handleLink('home', 'contact')}
              className="rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Contact
            </button>
            <button
              type="button"
              onClick={() => handleLink(portalTarget)}
              className="rounded-lg px-3 py-3 text-left text-sm font-medium text-[#0369a1] hover:bg-[#f0f7fc]"
            >
              {portalLabel}
            </button>
            {!user && (
              <button
                type="button"
                onClick={() => handleLink('admin-auth')}
                className="rounded-lg px-3 py-3 text-left text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Admin Login
              </button>
            )}
            <button
              type="button"
              onClick={() => handleLink('book')}
              className="mt-2 rounded-lg bg-[#0369a1] px-4 py-3 text-center text-sm font-semibold text-white hover:bg-[#075985]"
            >
              Book Appointment
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
