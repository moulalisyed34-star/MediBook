import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { addDaysToDateString, getTodayDateString, getWeekdayForDate } from './availability.ts';
import type {
  AppointmentDoc,
  DatabaseSchema,
  DepartmentDoc,
  DoctorDoc,
  NotificationDoc,
  Weekday,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'smartcare-db.json');

export function generateObjectId(): string {
  return crypto.randomBytes(12).toString('hex');
}

export function generateAppointmentId(existingAppointments: AppointmentDoc[]): string {
  const year = new Date().getFullYear();
  const existing = new Set(existingAppointments.map((a) => a.appointmentId));
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const num = crypto.randomInt(1000, 9999);
    const candidate = `SC-${year}-${num}`;
    if (!existing.has(candidate)) {
      return candidate;
    }
  }
  return `SC-${year}-${Date.now().toString().slice(-6)}`;
}

function nextMatchingDate(startDate: string, allowedDays: Weekday[], offsetStart = 1): string {
  for (let offset = offsetStart; offset <= 21; offset += 1) {
    const candidate = addDaysToDateString(startDate, offset);
    if (allowedDays.includes(getWeekdayForDate(candidate))) {
      return candidate;
    }
  }
  return addDaysToDateString(startDate, offsetStart);
}

function buildInitialSeed(): DatabaseSchema {
  const now = new Date().toISOString();
  const today = getTodayDateString();

  const departments: DepartmentDoc[] = [
    {
      _id: generateObjectId(),
      name: 'General Medicine',
      slug: 'general-medicine',
      description: 'Comprehensive primary care, preventive health checkups, chronic condition management, and acute illness consultations.',
      floor: 'Ground Floor, Wing A',
      leadDoctorName: 'Dr. David Mitchell',
    },
    {
      _id: generateObjectId(),
      name: 'Cardiology',
      slug: 'cardiology',
      description: 'Preventive heart screening, echocardiography, arrhythmia evaluation, hypertension care, and cardiac rehabilitation.',
      floor: 'Floor 2, Wing B',
      leadDoctorName: 'Dr. Priya Sharma',
    },
    {
      _id: generateObjectId(),
      name: 'Neurology',
      slug: 'neurology',
      description: 'Diagnosis and treatment for migraines, epilepsy, sleep disorders, neuropathy, and stroke prevention.',
      floor: 'Floor 3, Wing A',
      leadDoctorName: 'Dr. Hannah Lee',
    },
    {
      _id: generateObjectId(),
      name: 'Orthopedics',
      slug: 'orthopedics',
      description: 'Joint preservation, sports injury recovery, spine evaluation, fracture care, and guided physical therapy plans.',
      floor: 'Floor 1, Wing C',
      leadDoctorName: 'Dr. Samuel Okafor',
    },
    {
      _id: generateObjectId(),
      name: 'Dermatology',
      slug: 'dermatology',
      description: 'Clinical skin exams, acne and eczema treatment, mole mapping, allergy testing, and hair and scalp care.',
      floor: 'Floor 2, Wing A',
      leadDoctorName: 'Dr. Nadia Benali',
    },
    {
      _id: generateObjectId(),
      name: 'Pediatrics',
      slug: 'pediatrics',
      description: 'Well-child checkups, immunization schedules, newborn guidance, developmental milestones, and urgent pediatric visits.',
      floor: 'Floor 1, Wing A',
      leadDoctorName: 'Dr. Elena Vargas',
    },
    {
      _id: generateObjectId(),
      name: 'Gynecology',
      slug: 'gynecology',
      description: 'Women’s wellness exams, prenatal counseling, hormonal health, fertility guidance, and preventive screenings.',
      floor: 'Floor 3, Wing B',
      leadDoctorName: 'Dr. Meera Krishnan',
    },
    {
      _id: generateObjectId(),
      name: 'Dentistry',
      slug: 'dentistry',
      description: 'Routine cleanings, restorative dental care, endodontics, digital X-rays, and pediatric oral hygiene.',
      floor: 'Ground Floor, Wing C',
      leadDoctorName: 'Dr. Thomas Bennett',
    },
  ];

  const doctors: DoctorDoc[] = [
    {
      _id: '676f1a01b2c3d4e5f6070801',
      name: 'Dr. Priya Sharma',
      department: 'Cardiology',
      specialization: 'Interventional & Preventive Cardiology',
      qualification: 'MD, DM (Cardiology), FACC',
      experienceYears: 14,
      consultationFee: 160,
      availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      workingHours: { start: '09:00', end: '16:00' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: '/src/assets/images/doctor_cardiology_female_1798352711873.jpg',
      bio: 'Specializes in early detection of coronary artery disease, complex hypertension management, and personalized heart-health prevention.',
      room: 'Suite 204B',
      languages: ['English', 'Hindi'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070802',
      name: 'Dr. David Mitchell',
      department: 'General Medicine',
      specialization: 'Internal Medicine & Preventive Care',
      qualification: 'MD, FACP',
      experienceYears: 18,
      consultationFee: 95,
      availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      workingHours: { start: '08:30', end: '15:30' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: '/src/assets/images/doctor_general_male_1798352712207.jpg',
      bio: 'Dedicated family and internal medicine physician focusing on annual diagnostics, metabolic health, and long-term patient partnerships.',
      room: 'Suite 102A',
      languages: ['English'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070803',
      name: 'Dr. Hannah Lee',
      department: 'Neurology',
      specialization: 'Headache Medicine & Clinical Neurology',
      qualification: 'MD, PhD (Neuroscience)',
      experienceYears: 11,
      consultationFee: 175,
      availableDays: ['Tue', 'Thu', 'Fri'],
      workingHours: { start: '09:30', end: '16:30' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: '/src/assets/images/doctor_neurology_female_1798352711712.jpg',
      bio: 'Treats chronic migraines, nerve disorders, and sleep-related neurological conditions with evidence-based diagnostic precision.',
      room: 'Suite 310A',
      languages: ['English', 'Korean'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070804',
      name: 'Dr. Samuel Okafor',
      department: 'Orthopedics',
      specialization: 'Sports Injuries & Joint Reconstruction',
      qualification: 'MD, FAAOS',
      experienceYears: 13,
      consultationFee: 150,
      availableDays: ['Mon', 'Wed', 'Thu', 'Fri'],
      workingHours: { start: '09:00', end: '17:00' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: '/src/assets/images/doctor_orthopedics_male_1798352713056.jpg',
      bio: 'Focuses on minimally invasive arthroscopy, ligament repair, and functional rehabilitation to help patients return to pain-free movement.',
      room: 'Suite 118C',
      languages: ['English'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070805',
      name: 'Dr. Elena Vargas',
      department: 'Pediatrics',
      specialization: 'Child Development & Preventive Pediatrics',
      qualification: 'MD, FAAP',
      experienceYears: 9,
      consultationFee: 110,
      availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
      workingHours: { start: '09:00', end: '16:00' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: '/src/assets/images/doctor_pediatrics_female_1798352713434.jpg',
      bio: 'Provides compassionate care for infants, children, and adolescents including routine immunizations, asthma care, and wellness counseling.',
      room: 'Suite 108A',
      languages: ['English', 'Spanish'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070806',
      name: 'Dr. Nadia Benali',
      department: 'Dermatology',
      specialization: 'Clinical Dermatology & Allergy',
      qualification: 'MD, FAAD',
      experienceYears: 10,
      consultationFee: 130,
      availableDays: ['Mon', 'Wed', 'Fri'],
      workingHours: { start: '10:00', end: '16:00' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: null,
      bio: 'Experienced dermatologist caring for sensitive skin conditions, full-body cancer screenings, eczema, and therapeutic skin treatments.',
      room: 'Suite 208A',
      languages: ['English', 'French', 'Arabic'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070807',
      name: 'Dr. Meera Krishnan',
      department: 'Gynecology',
      specialization: 'Obstetrics & Women’s Health',
      qualification: 'MD, FACOG',
      experienceYears: 15,
      consultationFee: 145,
      availableDays: ['Tue', 'Wed', 'Thu', 'Sat'],
      workingHours: { start: '09:00', end: '15:30' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [],
      photoUrl: null,
      bio: 'Guides women through preventive screenings, reproductive health, prenatal consultations, and menopausal wellness.',
      room: 'Suite 305B',
      languages: ['English', 'Tamil'],
      createdAt: now,
    },
    {
      _id: '676f1a01b2c3d4e5f6070808',
      name: 'Dr. Thomas Bennett',
      department: 'Dentistry',
      specialization: 'Restorative & Family Dentistry',
      qualification: 'DDS, MS',
      experienceYears: 12,
      consultationFee: 90,
      availableDays: ['Mon', 'Tue', 'Thu', 'Fri'],
      workingHours: { start: '09:00', end: '16:30' },
      slotDurationMinutes: 30,
      isAvailable: true,
      blockedDates: [nextMatchingDate(today, ['Mon', 'Tue', 'Thu', 'Fri'], 1)],
      photoUrl: null,
      bio: 'Performs gentle preventive dentistry, digital diagnostics, crown restorations, and pain-free endodontic procedures for all ages.',
      room: 'Suite 114C',
      languages: ['English'],
      createdAt: now,
    },
  ];

  const priyaNext = nextMatchingDate(today, doctors[0].availableDays, 1);
  const davidNext = nextMatchingDate(today, doctors[1].availableDays, 1);
  const hannahNext = nextMatchingDate(today, doctors[2].availableDays, 1);
  const samuelNext = nextMatchingDate(today, doctors[3].availableDays, 1);
  const pastDate1 = addDaysToDateString(today, -12);
  const pastDate2 = addDaysToDateString(today, -28);

  const appointments: AppointmentDoc[] = [
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-1042`,
      patientId: null,
      patientName: 'Maya Patel',
      patientAge: 46,
      patientPhone: '+1-555-0142',
      patientEmail: 'maya.patel@example.com',
      doctorId: doctors[0]._id,
      doctorName: doctors[0].name,
      department: doctors[0].department,
      date: priyaNext,
      time: '10:00',
      reason: 'Annual blood pressure review and ECG follow-up',
      consultationFee: doctors[0].consultationFee,
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-1088`,
      patientId: null,
      patientName: 'Daniel Brooks',
      patientAge: 52,
      patientPhone: '+1-555-0188',
      patientEmail: 'daniel.brooks@example.com',
      doctorId: doctors[0]._id,
      doctorName: doctors[0].name,
      department: doctors[0].department,
      date: priyaNext,
      time: '11:30',
      reason: 'Chest tightness during brisk exercise evaluation',
      consultationFee: doctors[0].consultationFee,
      status: 'Approved',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-1120`,
      patientId: null,
      patientName: 'Sophia Lin',
      patientAge: 34,
      patientPhone: '+1-555-0120',
      patientEmail: 'sophia.lin@example.com',
      doctorId: doctors[1]._id,
      doctorName: doctors[1].name,
      department: doctors[1].department,
      date: davidNext,
      time: '09:30',
      reason: 'Preventive annual physical and lab referral',
      consultationFee: doctors[1].consultationFee,
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-1156`,
      patientId: null,
      patientName: 'Liam Carter',
      patientAge: 29,
      patientPhone: '+1-555-0156',
      patientEmail: 'liam.carter@example.com',
      doctorId: doctors[2]._id,
      doctorName: doctors[2].name,
      department: doctors[2].department,
      date: hannahNext,
      time: '10:30',
      reason: 'Recurring tension migraines over past 3 months',
      consultationFee: doctors[2].consultationFee,
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-1194`,
      patientId: null,
      patientName: 'Grace Kim',
      patientAge: 41,
      patientPhone: '+1-555-0194',
      patientEmail: 'grace.kim@example.com',
      doctorId: doctors[3]._id,
      doctorName: doctors[3].name,
      department: doctors[3].department,
      date: samuelNext,
      time: '14:00',
      reason: 'Right knee mobility check after running injury',
      consultationFee: doctors[3].consultationFee,
      status: 'Confirmed',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-0931`,
      patientId: null,
      patientName: 'Omar Hassan',
      patientAge: 38,
      patientPhone: '+1-555-0131',
      patientEmail: 'omar.hassan@example.com',
      doctorId: doctors[1]._id,
      doctorName: doctors[1].name,
      department: doctors[1].department,
      date: pastDate1,
      time: '11:00',
      reason: 'Post-travel fatigue and vitamin screening',
      consultationFee: doctors[1].consultationFee,
      status: 'Completed',
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: generateObjectId(),
      appointmentId: `SC-${new Date().getFullYear()}-0875`,
      patientId: null,
      patientName: 'Claire Dubois',
      patientAge: 33,
      patientPhone: '+1-555-0175',
      patientEmail: 'claire.dubois@example.com',
      doctorId: doctors[4]._id,
      doctorName: doctors[4].name,
      department: doctors[4].department,
      date: pastDate2,
      time: '13:30',
      reason: 'Child routine immunization visit',
      consultationFee: doctors[4].consultationFee,
      status: 'Completed',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const notifications: NotificationDoc[] = [
    {
      _id: generateObjectId(),
      userId: null,
      patientEmail: 'maya.patel@example.com',
      appointmentId: appointments[0].appointmentId,
      type: 'booking',
      title: 'Appointment Confirmed',
      message: `Your visit with Dr. Priya Sharma on ${priyaNext} at 10:00 AM is confirmed.`,
      read: false,
      createdAt: now,
    },
  ];

  return {
    users: [],
    departments,
    doctors,
    appointments,
    notifications,
    contactMessages: [],
    config: {
      claimedAdminPasswordHash: null,
      claimedAdminEmail: null,
      claimedAt: null,
    },
  };
}

let cachedDb: DatabaseSchema | null = null;
let writeLock: Promise<void> = Promise.resolve();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function persistDbSync(db: DatabaseSchema): void {
  ensureDataDir();
  const tmpFile = `${DB_FILE}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function getDb(): DatabaseSchema {
  if (cachedDb) {
    return cachedDb;
  }
  ensureDataDir();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      if (parsed && Array.isArray(parsed.doctors) && Array.isArray(parsed.appointments)) {
        cachedDb = {
          users: Array.isArray(parsed.users) ? parsed.users : [],
          departments: Array.isArray(parsed.departments) ? parsed.departments : [],
          doctors: parsed.doctors,
          appointments: parsed.appointments,
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
          contactMessages: Array.isArray(parsed.contactMessages) ? parsed.contactMessages : [],
          config: parsed.config ?? {
            claimedAdminPasswordHash: null,
            claimedAdminEmail: null,
            claimedAt: null,
          },
        };
        return cachedDb;
      }
    } catch {
      // Corrupt or unreadable file — reseed safely.
    }
  }
  cachedDb = buildInitialSeed();
  persistDbSync(cachedDb);
  return cachedDb;
}

/**
 * Serialized atomic transaction helper to prevent double-booking races.
 */
export async function withDbTransaction<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  let release!: () => void;
  const previous = writeLock;
  writeLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    const db = getDb();
    const result = await fn(db);
    persistDbSync(db);
    return result;
  } finally {
    release();
  }
}
