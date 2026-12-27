export type UserRole = 'patient' | 'admin';

export type GenderOption = 'Female' | 'Male' | 'Non-binary' | 'Prefer not to say';

export type Weekday = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export type AppointmentStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Approved'
  | 'Completed'
  | 'Cancelled';

export type NotificationType =
  | 'booking'
  | 'approved'
  | 'rescheduled'
  | 'cancelled'
  | 'reminder';

export interface UserDoc {
  _id: string;
  name: string;
  age: number;
  gender: GenderOption;
  phone: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  _id: string;
  name: string;
  age: number;
  gender: GenderOption;
  phone: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface DepartmentDoc {
  _id: string;
  name: string;
  slug: string;
  description: string;
  floor: string;
  leadDoctorName: string;
}

export interface DoctorDoc {
  _id: string;
  name: string;
  department: string;
  specialization: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  availableDays: Weekday[];
  workingHours: {
    start: string; // HH:MM 24h
    end: string;   // HH:MM 24h
  };
  slotDurationMinutes: number;
  isAvailable: boolean;
  blockedDates: string[]; // YYYY-MM-DD
  photoUrl: string | null;
  bio: string;
  room: string;
  languages: string[];
  createdAt: string;
}

export interface AppointmentDoc {
  _id: string;
  appointmentId: string; // e.g., SC-2026-4812
  patientId: string | null;
  patientName: string;
  patientAge: number;
  patientPhone: string;
  patientEmail: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM 24h
  reason: string;
  consultationFee: number;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationDoc {
  _id: string;
  userId: string | null;
  patientEmail: string;
  appointmentId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface ContactMessageDoc {
  _id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AdminConfigDoc {
  claimedAdminPasswordHash: string | null;
  claimedAdminEmail: string | null;
  claimedAt: string | null;
}

export interface DatabaseSchema {
  users: UserDoc[];
  departments: DepartmentDoc[];
  doctors: DoctorDoc[];
  appointments: AppointmentDoc[];
  notifications: NotificationDoc[];
  contactMessages: ContactMessageDoc[];
  config: AdminConfigDoc;
}

export interface SlotInfo {
  time: string; // HH:MM 24h
  label: string; // e.g. 09:30 AM
  available: boolean;
  reason?: 'booked' | 'past' | 'unavailable';
}

export interface AvailabilityResponse {
  doctorId: string;
  doctorName: string;
  department: string;
  requestedDate: string;
  weekday: Weekday;
  isDoctorAvailable: boolean;
  unavailableReason: 'doctor_inactive' | 'day_off' | 'blocked_date' | 'fully_booked' | 'past_date' | null;
  message: string;
  slots: SlotInfo[];
  nextAvailableDate: string | null;
  nextAvailableWeekday: Weekday | null;
  nextAvailableSlots: SlotInfo[];
}
