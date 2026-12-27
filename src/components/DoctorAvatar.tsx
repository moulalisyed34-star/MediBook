import { useState } from 'react';
import { getInitials } from '../lib/format.ts';

interface DoctorAvatarProps {
  name: string;
  department: string;
  photoUrl: string | null;
  className?: string;
}

const DEPARTMENT_TINTS: Record<string, { bg: string; ink: string; accent: string }> = {
  Dermatology: { bg: 'from-[#e8f4fb] to-[#e6f5ee]', ink: 'text-[#075985]', accent: '#0284c7' },
  Gynecology: { bg: 'from-[#edf7f2] to-[#e5f1f8]', ink: 'text-[#14532d]', accent: '#15803d' },
  Dentistry: { bg: 'from-[#e9f2f8] to-[#edf7f3]', ink: 'text-[#0c4a6e]', accent: '#0369a1' },
  default: { bg: 'from-[#eef5fa] to-[#edf7f2]', ink: 'text-[#0f3d5e]', accent: '#0369a1' },
};

export function DoctorAvatar({ name, department, photoUrl, className = 'aspect-[3/4] w-full' }: DoctorAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const tint = DEPARTMENT_TINTS[department] ?? DEPARTMENT_TINTS.default;

  if (photoUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={photoUrl}
          alt={`${name}, ${department} specialist`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${tint.bg} flex flex-col items-center justify-center p-6 ${className}`}
      role="img"
      aria-label={`${name}, ${department} specialist`}
    >
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.14]"
        viewBox="0 0 240 320"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="195" cy="52" r="78" stroke={tint.accent} strokeWidth="1.5" />
        <circle cx="44" cy="272" r="92" stroke="#15803d" strokeWidth="1.5" />
        <path d="M24 64H72M48 40V88" stroke={tint.accent} strokeWidth="2" strokeLinecap="round" />
      </svg>
      <div className={`relative z-10 font-display text-4xl sm:text-5xl font-semibold tracking-tight ${tint.ink}`}>
        {getInitials(name)}
      </div>
      <div className="relative z-10 mt-2 text-xs font-medium text-slate-600 text-center">
        {department}
      </div>
    </div>
  );
}
