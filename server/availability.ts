import type {
  AppointmentDoc,
  AvailabilityResponse,
  DoctorDoc,
  SlotInfo,
  Weekday,
} from './types.ts';

const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ACTIVE_STATUSES = new Set(['Pending', 'Confirmed', 'Approved', 'Completed']);

export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function isValidTimeString(timeStr: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(timeStr)) {
    return false;
  }
  const [hh, mm] = timeStr.split(':').map(Number);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

export function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getWeekdayForDate(dateStr: string): Weekday {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return WEEKDAYS[dt.getUTCDay()];
}

export function formatTimeLabel(time24: string): string {
  const [hhStr, mmStr] = time24.split(':');
  const hh = Number(hhStr);
  const period = hh >= 12 ? 'PM' : 'AM';
  const hour12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(hour12).padStart(2, '0')}:${mmStr} ${period}`;
}

function toMinutes(time24: string): number {
  const [hh, mm] = time24.split(':').map(Number);
  return hh * 60 + mm;
}

function fromMinutes(totalMinutes: number): string {
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function generateDoctorDayTimes(doctor: DoctorDoc): string[] {
  const startMin = toMinutes(doctor.workingHours.start);
  const endMin = toMinutes(doctor.workingHours.end);
  const step = Math.max(15, Math.min(120, doctor.slotDurationMinutes || 30));
  const times: string[] = [];
  for (let t = startMin; t + step <= endMin; t += step) {
    times.push(fromMinutes(t));
  }
  return times;
}

export function getBookedTimesSet(
  appointments: AppointmentDoc[],
  doctorId: string,
  dateStr: string,
  excludeAppointmentId?: string
): Set<string> {
  const booked = new Set<string>();
  for (const appt of appointments) {
    if (
      appt.doctorId === doctorId &&
      appt.date === dateStr &&
      ACTIVE_STATUSES.has(appt.status) &&
      appt.appointmentId !== excludeAppointmentId &&
      appt._id !== excludeAppointmentId
    ) {
      booked.add(appt.time);
    }
  }
  return booked;
}

function buildSlotsForDate(
  doctor: DoctorDoc,
  dateStr: string,
  appointments: AppointmentDoc[],
  excludeAppointmentId?: string
): SlotInfo[] {
  const dayTimes = generateDoctorDayTimes(doctor);
  const booked = getBookedTimesSet(appointments, doctor._id, dateStr, excludeAppointmentId);
  const todayStr = getTodayDateString();
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return dayTimes.map((time) => {
    const label = formatTimeLabel(time);
    if (booked.has(time)) {
      return { time, label, available: false, reason: 'booked' };
    }
    if (dateStr < todayStr) {
      return { time, label, available: false, reason: 'past' };
    }
    if (dateStr === todayStr && toMinutes(time) <= nowMinutes + 15) {
      return { time, label, available: false, reason: 'past' };
    }
    return { time, label, available: true };
  });
}

function findNextAvailableDateAndSlots(
  doctor: DoctorDoc,
  fromDateStr: string,
  appointments: AppointmentDoc[],
  excludeAppointmentId?: string,
  maxLookaheadDays = 30
): { date: string | null; weekday: Weekday | null; slots: SlotInfo[] } {
  if (!doctor.isAvailable) {
    return { date: null, weekday: null, slots: [] };
  }
  const todayStr = getTodayDateString();
  const baseDate = fromDateStr < todayStr ? todayStr : fromDateStr;

  for (let offset = 1; offset <= maxLookaheadDays; offset += 1) {
    const candidate = addDaysToDateString(baseDate, offset);
    const weekday = getWeekdayForDate(candidate);
    if (!doctor.availableDays.includes(weekday)) {
      continue;
    }
    if (doctor.blockedDates.includes(candidate)) {
      continue;
    }
    const slots = buildSlotsForDate(doctor, candidate, appointments, excludeAppointmentId);
    const openSlots = slots.filter((s) => s.available);
    if (openSlots.length > 0) {
      return { date: candidate, weekday, slots };
    }
  }
  return { date: null, weekday: null, slots: [] };
}

export function checkDoctorAvailability(
  doctor: DoctorDoc,
  requestedDate: string,
  appointments: AppointmentDoc[],
  excludeAppointmentId?: string
): AvailabilityResponse {
  const weekday = getWeekdayForDate(requestedDate);
  const todayStr = getTodayDateString();
  const dayTimes = generateDoctorDayTimes(doctor);

  const unavailableSlots = (reason: 'unavailable' | 'past'): SlotInfo[] =>
    dayTimes.map((time) => ({
      time,
      label: formatTimeLabel(time),
      available: false,
      reason,
    }));

  if (!doctor.isAvailable) {
    return {
      doctorId: doctor._id,
      doctorName: doctor.name,
      department: doctor.department,
      requestedDate,
      weekday,
      isDoctorAvailable: false,
      unavailableReason: 'doctor_inactive',
      message: 'Doctor is not available on the selected date.',
      slots: unavailableSlots('unavailable'),
      nextAvailableDate: null,
      nextAvailableWeekday: null,
      nextAvailableSlots: [],
    };
  }

  if (requestedDate < todayStr) {
    const next = findNextAvailableDateAndSlots(
      doctor,
      todayStr,
      appointments,
      excludeAppointmentId
    );
    return {
      doctorId: doctor._id,
      doctorName: doctor.name,
      department: doctor.department,
      requestedDate,
      weekday,
      isDoctorAvailable: false,
      unavailableReason: 'past_date',
      message: 'Doctor is not available on the selected date.',
      slots: unavailableSlots('past'),
      nextAvailableDate: next.date,
      nextAvailableWeekday: next.weekday,
      nextAvailableSlots: next.slots,
    };
  }

  if (!doctor.availableDays.includes(weekday)) {
    const next = findNextAvailableDateAndSlots(
      doctor,
      requestedDate,
      appointments,
      excludeAppointmentId
    );
    return {
      doctorId: doctor._id,
      doctorName: doctor.name,
      department: doctor.department,
      requestedDate,
      weekday,
      isDoctorAvailable: false,
      unavailableReason: 'day_off',
      message: 'Doctor is not available on the selected date.',
      slots: unavailableSlots('unavailable'),
      nextAvailableDate: next.date,
      nextAvailableWeekday: next.weekday,
      nextAvailableSlots: next.slots,
    };
  }

  if (doctor.blockedDates.includes(requestedDate)) {
    const next = findNextAvailableDateAndSlots(
      doctor,
      requestedDate,
      appointments,
      excludeAppointmentId
    );
    return {
      doctorId: doctor._id,
      doctorName: doctor.name,
      department: doctor.department,
      requestedDate,
      weekday,
      isDoctorAvailable: false,
      unavailableReason: 'blocked_date',
      message: 'Doctor is not available on the selected date.',
      slots: unavailableSlots('unavailable'),
      nextAvailableDate: next.date,
      nextAvailableWeekday: next.weekday,
      nextAvailableSlots: next.slots,
    };
  }

  const slots = buildSlotsForDate(doctor, requestedDate, appointments, excludeAppointmentId);
  const openCount = slots.filter((s) => s.available).length;

  if (openCount === 0) {
    const next = findNextAvailableDateAndSlots(
      doctor,
      requestedDate,
      appointments,
      excludeAppointmentId
    );
    return {
      doctorId: doctor._id,
      doctorName: doctor.name,
      department: doctor.department,
      requestedDate,
      weekday,
      isDoctorAvailable: false,
      unavailableReason: 'fully_booked',
      message: 'Doctor is not available on the selected date.',
      slots,
      nextAvailableDate: next.date,
      nextAvailableWeekday: next.weekday,
      nextAvailableSlots: next.slots,
    };
  }

  return {
    doctorId: doctor._id,
    doctorName: doctor.name,
    department: doctor.department,
    requestedDate,
    weekday,
    isDoctorAvailable: true,
    unavailableReason: null,
    message: `${openCount} appointment slot${openCount === 1 ? '' : 's'} available on ${requestedDate}.`,
    slots,
    nextAvailableDate: null,
    nextAvailableWeekday: null,
    nextAvailableSlots: [],
  };
}
