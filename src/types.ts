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

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  age?: number;
  gender?: GenderOption;
  phone?: string;
  createdAt?: string;
}

export interface Department {
  _id: string;
  name: string;
  slug: string;
  description: string;
  floor: string;
  leadDoctorName: string;
  doctorCount: number;
}

export interface Doctor {
  _id: string;
  name: string;
  department: string;
  specialization: string;
  qualification: string;
  experienceYears: number;
  consultationFee: number;
  availableDays: Weekday[];
  workingHours: {
    start: string;
    end: string;
  };
  slotDurationMinutes: number;
  isAvailable: boolean;
  blockedDates: string[];
  photoUrl: string | null;
  bio: string;
  room: string;
  languages: string[];
  createdAt: string;
}

export interface SlotInfo {
  time: string;
  label: string;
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

export interface Appointment {
  _id: string;
  appointmentId: string;
  patientId: string | null;
  patientName: string;
  patientAge: number;
  patientPhone: string;
  patientEmail: string;
  doctorId: string;
  doctorName: string;
  department: string;
  date: string;
  time: string;
  reason: string;
  consultationFee: number;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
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

export interface ContactMessage {
  _id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AdminStats {
  totalDoctors: number;
  availableDoctors: number;
  totalAppointments: number;
  upcomingAppointments: number;
  pendingApprovals: number;
  cancelledAppointments: number;
  registeredPatients: number;
}

export type ActiveView =
  | 'home'
  | 'book'
  | 'patient-auth'
  | 'patient-dashboard'
  | 'admin-auth'
  | 'admin-dashboard'
  | 'confirmation';
