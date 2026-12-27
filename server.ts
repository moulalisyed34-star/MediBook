import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {
  createSessionToken,
  extractBearerToken,
  hashPassword,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/auth.ts';
import {
  addDaysToDateString,
  checkDoctorAvailability,
  formatTimeLabel,
  generateDoctorDayTimes,
  getBookedTimesSet,
  getTodayDateString,
  isValidDateString,
  isValidTimeString,
} from './server/availability.ts';
import { generateAppointmentId, generateObjectId, getDb, withDbTransaction } from './server/db.ts';
import type {
  AppointmentStatus,
  DoctorDoc,
  GenderOption,
  NotificationDoc,
  PublicUser,
  UserDoc,
  Weekday,
} from './server/types.ts';

interface AuthedRequest extends Request {
  auth?: SessionPayload;
}

const VALID_WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VALID_GENDERS: GenderOption[] = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];
const VALID_STATUSES: AppointmentStatus[] = [
  'Pending',
  'Confirmed',
  'Approved',
  'Completed',
  'Cancelled',
];

function toPublicUser(user: UserDoc): PublicUser {
  return {
    _id: user._id,
    name: user.name,
    age: user.age,
    gender: user.gender,
    phone: user.phone,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

function asTrimmedString(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function sanitizeImageUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) {
    return null;
  }
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

function attachOptionalAuth(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);
  if (token) {
    const verified = verifySessionToken(token);
    if (verified) {
      req.auth = verified;
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);
  const verified = token ? verifySessionToken(token) : null;
  if (!verified) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  req.auth = verified;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req.headers.authorization);
  const verified = token ? verifySessionToken(token) : null;
  if (!verified || verified.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access is required.' });
    return;
  }
  req.auth = verified;
  next();
}

function hasEnvAdminPasscode(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

function verifyAdminCredential(password: string): boolean {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    return timingSafeStringEqual(password, envPasscode);
  }
  const db = getDb();
  if (db.config.claimedAdminPasswordHash) {
    return verifyPassword(password, db.config.claimedAdminPasswordHash);
  }
  return false;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers suitable for preview iframe hosting.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/api', attachOptionalAuth);

// --- Health & Catalog Routes ---

app.get('/api/departments', (_req, res) => {
  const db = getDb();
  const counts = new Map<string, number>();
  for (const doc of db.doctors) {
    counts.set(doc.department, (counts.get(doc.department) ?? 0) + 1);
  }
  const data = db.departments.map((dept) => ({
    ...dept,
    doctorCount: counts.get(dept.name) ?? 0,
  }));
  res.json({ departments: data });
});

app.get('/api/doctors', (req, res) => {
  const db = getDb();
  const search = asTrimmedString(req.query.search, 100).toLowerCase();
  const department = asTrimmedString(req.query.department, 80);
  const availableOnly = req.query.availableOnly === 'true';

  let list = db.doctors;
  if (department && department !== 'All') {
    list = list.filter((d) => d.department.toLowerCase() === department.toLowerCase());
  }
  if (availableOnly) {
    list = list.filter((d) => d.isAvailable);
  }
  if (search) {
    list = list.filter(
      (d) =>
        d.name.toLowerCase().includes(search) ||
        d.department.toLowerCase().includes(search) ||
        d.specialization.toLowerCase().includes(search) ||
        d.qualification.toLowerCase().includes(search)
    );
  }
  res.json({ doctors: list });
});

app.get('/api/doctors/:id', (req, res) => {
  const db = getDb();
  const doctor = db.doctors.find((d) => d._id === req.params.id);
  if (!doctor) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ doctor });
});

app.get('/api/doctors/:id/availability', (req, res) => {
  const db = getDb();
  const doctor = db.doctors.find((d) => d._id === req.params.id);
  if (!doctor) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  const dateParam = asTrimmedString(req.query.date, 10) || getTodayDateString();
  if (!isValidDateString(dateParam)) {
    res.status(400).json({ error: 'Please provide a valid date in YYYY-MM-DD format.' });
    return;
  }
  const excludeAppointmentId = asTrimmedString(req.query.excludeAppointmentId, 60) || undefined;
  const result = checkDoctorAvailability(doctor, dateParam, db.appointments, excludeAppointmentId);
  res.json(result);
});

// --- Auth Routes ---

app.get('/api/auth/admin/status', (_req, res) => {
  const db = getDb();
  const envConfigured = hasEnvAdminPasscode();
  const claimed = Boolean(db.config.claimedAdminPasswordHash);
  res.json({
    setupRequired: !envConfigured && !claimed,
    envConfigured,
    claimedAdminEmail: envConfigured ? null : db.config.claimedAdminEmail,
  });
});

app.post('/api/auth/admin/setup', async (req, res) => {
  if (hasEnvAdminPasscode()) {
    res.status(403).json({
      error: 'Admin passcode is already configured in server environment variables.',
    });
    return;
  }
  const email = asTrimmedString(req.body?.email, 160).toLowerCase() || 'admin@smartcare.hospital';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid administrator email.' });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
    return;
  }

  try {
    const result = await withDbTransaction((db) => {
      if (db.config.claimedAdminPasswordHash) {
        return { locked: true as const };
      }
      db.config.claimedAdminEmail = email;
      db.config.claimedAdminPasswordHash = hashPassword(password);
      db.config.claimedAt = new Date().toISOString();
      return { locked: false as const };
    });

    if (result.locked) {
      res.status(409).json({ error: 'Administrator password has already been set up.' });
      return;
    }

    const adminUser = {
      _id: 'admin-primary',
      email,
      name: 'Hospital Administrator',
      role: 'admin' as const,
    };
    const token = createSessionToken(adminUser);
    res.status(201).json({ token, user: adminUser });
  } catch {
    res.status(500).json({ error: 'Unable to complete administrator setup.' });
  }
});

app.post('/api/auth/admin/login', (req, res) => {
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    res.status(400).json({ error: 'Please enter the administrator password.' });
    return;
  }

  const db = getDb();
  if (!hasEnvAdminPasscode() && !db.config.claimedAdminPasswordHash) {
    res.status(409).json({
      error: 'Administrator password has not been claimed yet. Please complete first-run setup.',
      setupRequired: true,
    });
    return;
  }

  if (!verifyAdminCredential(password)) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  if (
    !hasEnvAdminPasscode() &&
    db.config.claimedAdminEmail &&
    email &&
    email !== db.config.claimedAdminEmail
  ) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  const adminEmail =
    hasEnvAdminPasscode() ? email || 'admin@smartcare.hospital' : db.config.claimedAdminEmail || 'admin@smartcare.hospital';
  const adminUser = {
    _id: 'admin-primary',
    email: adminEmail,
    name: 'Hospital Administrator',
    role: 'admin' as const,
  };
  const token = createSessionToken(adminUser);
  res.json({ token, user: adminUser });
});

app.post('/api/auth/register', async (req, res) => {
  const name = asTrimmedString(req.body?.name, 100);
  const age = Number(req.body?.age);
  const gender = asTrimmedString(req.body?.gender, 30) as GenderOption;
  const phone = asTrimmedString(req.body?.phone, 24);
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!Number.isInteger(age) || age < 1 || age > 120) {
    res.status(400).json({ error: 'Please enter a valid age between 1 and 120.' });
    return;
  }
  if (!VALID_GENDERS.includes(gender)) {
    res.status(400).json({ error: 'Please select a valid gender option.' });
    return;
  }
  if (!isValidPhone(phone)) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  try {
    const result = await withDbTransaction((db) => {
      const exists = db.users.some((u) => u.email.toLowerCase() === email);
      if (exists) {
        return { duplicate: true as const };
      }
      const user: UserDoc = {
        _id: generateObjectId(),
        name,
        age,
        gender,
        phone,
        email,
        passwordHash: hashPassword(password),
        role: 'patient',
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);

      // Link any prior guest appointments matching this email to the new patient account.
      for (const appt of db.appointments) {
        if (!appt.patientId && appt.patientEmail.toLowerCase() === email) {
          appt.patientId = user._id;
        }
      }
      for (const note of db.notifications) {
        if (!note.userId && note.patientEmail.toLowerCase() === email) {
          note.userId = user._id;
        }
      }
      return { duplicate: false as const, user };
    });

    if (result.duplicate) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const publicUser = toPublicUser(result.user);
    const token = createSessionToken(publicUser);
    res.status(201).json({ token, user: publicUser });
  } catch {
    res.status(500).json({ error: 'Unable to create account right now.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }

  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Incorrect email or password.' });
    return;
  }

  const publicUser = toPublicUser(user);
  const token = createSessionToken(publicUser);
  res.json({ token, user: publicUser });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  if (req.auth!.role === 'admin') {
    res.json({
      user: {
        _id: req.auth!.sub,
        email: req.auth!.email,
        name: req.auth!.name,
        role: 'admin',
      },
    });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u._id === req.auth!.sub);
  if (!user) {
    res.status(401).json({ error: 'Session is no longer valid.' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

// --- Appointment Routes ---

app.post('/api/appointments', async (req: AuthedRequest, res) => {
  const patientName = asTrimmedString(req.body?.patientName, 100);
  const patientAge = Number(req.body?.patientAge);
  const patientPhone = asTrimmedString(req.body?.patientPhone, 24);
  const patientEmail =
    asTrimmedString(req.body?.patientEmail, 160).toLowerCase() ||
    (req.auth?.role === 'patient' ? req.auth.email.toLowerCase() : '');
  const doctorId = asTrimmedString(req.body?.doctorId, 60);
  const date = asTrimmedString(req.body?.date, 10);
  const time = asTrimmedString(req.body?.time, 5);
  const reason = asTrimmedString(req.body?.reason, 500);

  if (patientName.length < 2) {
    res.status(400).json({ error: 'Please enter the patient name.' });
    return;
  }
  if (!Number.isInteger(patientAge) || patientAge < 1 || patientAge > 120) {
    res.status(400).json({ error: 'Please enter a valid age between 1 and 120.' });
    return;
  }
  if (!isValidPhone(patientPhone)) {
    res.status(400).json({ error: 'Please enter a valid phone number.' });
    return;
  }
  if (patientEmail && !isValidEmail(patientEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (!doctorId || !isValidDateString(date) || !isValidTimeString(time)) {
    res.status(400).json({ error: 'Please choose a valid doctor, date, and time slot.' });
    return;
  }
  if (reason.length < 3) {
    res.status(400).json({ error: 'Please briefly describe the reason for consultation.' });
    return;
  }

  try {
    const result = await withDbTransaction((db) => {
      const doctor = db.doctors.find((d) => d._id === doctorId);
      if (!doctor) {
        return { error: 'Selected doctor was not found.', status: 404 as const };
      }

      const availability = checkDoctorAvailability(doctor, date, db.appointments);
      if (!availability.isDoctorAvailable) {
        return {
          error: availability.message,
          status: 409 as const,
          availability,
        };
      }

      const dayTimes = generateDoctorDayTimes(doctor);
      if (!dayTimes.includes(time)) {
        return {
          error: 'Selected time slot is outside the doctor’s working hours.',
          status: 400 as const,
          availability,
        };
      }

      const bookedSet = getBookedTimesSet(db.appointments, doctor._id, date);
      if (bookedSet.has(time)) {
        return {
          error: 'This time slot has just been booked. Please pick another available slot.',
          status: 409 as const,
          availability,
        };
      }

      const nowIso = new Date().toISOString();
      const appointmentId = generateAppointmentId(db.appointments);
      const patientId = req.auth?.role === 'patient' ? req.auth.sub : null;

      const appointment = {
        _id: generateObjectId(),
        appointmentId,
        patientId,
        patientName,
        patientAge,
        patientPhone,
        patientEmail,
        doctorId: doctor._id,
        doctorName: doctor.name,
        department: doctor.department,
        date,
        time,
        reason,
        consultationFee: doctor.consultationFee,
        status: 'Confirmed' as AppointmentStatus,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      db.appointments.unshift(appointment);

      const notification: NotificationDoc = {
        _id: generateObjectId(),
        userId: patientId,
        patientEmail,
        appointmentId,
        type: 'booking',
        title: 'Appointment Confirmed',
        message: `Appointment ${appointmentId} with ${doctor.name} (${doctor.department}) is confirmed for ${date} at ${formatTimeLabel(time)}.`,
        read: false,
        createdAt: nowIso,
      };
      db.notifications.unshift(notification);

      return { status: 201 as const, appointment, notification };
    });

    if ('error' in result) {
      res.status(result.status).json(result);
      return;
    }

    res.status(201).json({
      appointment: result.appointment,
      notification: result.notification,
    });
  } catch {
    res.status(500).json({ error: 'Unable to book appointment right now.' });
  }
});

// Patient appointments & reminders
app.get('/api/appointments/my', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const userId = req.auth!.sub;
  const userEmail = req.auth!.email.toLowerCase();
  const today = getTodayDateString();

  const appointments = db.appointments
    .filter(
      (a) =>
        a.patientId === userId ||
        (a.patientEmail && a.patientEmail.toLowerCase() === userEmail)
    )
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));

  const soonLimit = addDaysToDateString(today, 2);
  const reminders: NotificationDoc[] = appointments
    .filter(
      (a) =>
        (a.status === 'Confirmed' || a.status === 'Approved') &&
        a.date >= today &&
        a.date <= soonLimit
    )
    .map((a) => ({
      _id: `reminder-${a._id}`,
      userId,
      patientEmail: a.patientEmail,
      appointmentId: a.appointmentId,
      type: 'reminder',
      title: a.date === today ? 'Appointment Today' : 'Upcoming Appointment Reminder',
      message: `Reminder: ${a.doctorName} (${a.department}) on ${a.date} at ${formatTimeLabel(a.time)}. Appointment ID: ${a.appointmentId}.`,
      read: false,
      createdAt: new Date().toISOString(),
    }));

  const storedNotes = db.notifications
    .filter(
      (n) =>
        n.userId === userId ||
        (n.patientEmail && n.patientEmail.toLowerCase() === userEmail)
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  res.json({
    appointments,
    notifications: [...reminders, ...storedNotes],
  });
});

// Lookup a single appointment by ID and phone (for guest confirmation receipt lookup)
app.get('/api/appointments/lookup', (req, res) => {
  const appointmentId = asTrimmedString(req.query.appointmentId, 40).toUpperCase();
  const phone = asTrimmedString(req.query.phone, 24).replace(/\D/g, '');
  if (!appointmentId || phone.length < 4) {
    res.status(400).json({ error: 'Enter your Appointment ID and phone number.' });
    return;
  }
  const db = getDb();
  const appt = db.appointments.find(
    (a) =>
      a.appointmentId.toUpperCase() === appointmentId &&
      a.patientPhone.replace(/\D/g, '').endsWith(phone.slice(-4))
  );
  if (!appt) {
    res.status(404).json({ error: 'No matching appointment was found.' });
    return;
  }
  res.json({ appointment: appt });
});

app.put('/api/appointments/:id/reschedule', requireAuth, async (req: AuthedRequest, res) => {
  const newDate = asTrimmedString(req.body?.date, 10);
  const newTime = asTrimmedString(req.body?.time, 5);
  if (!isValidDateString(newDate) || !isValidTimeString(newTime)) {
    res.status(400).json({ error: 'Please select a valid new date and time slot.' });
    return;
  }

  try {
    const result = await withDbTransaction((db) => {
      const appt = db.appointments.find(
        (a) => a._id === req.params.id || a.appointmentId === req.params.id
      );
      if (!appt) {
        return { error: 'Appointment not found.', status: 404 as const };
      }

      const isAdmin = req.auth!.role === 'admin';
      const isOwner =
        appt.patientId === req.auth!.sub ||
        (appt.patientEmail && appt.patientEmail.toLowerCase() === req.auth!.email.toLowerCase());
      if (!isAdmin && !isOwner) {
        return { error: 'You do not have permission to reschedule this appointment.', status: 403 as const };
      }
      if (appt.status === 'Cancelled' || appt.status === 'Completed') {
        return { error: `Cannot reschedule a ${appt.status.toLowerCase()} appointment.`, status: 400 as const };
      }

      const doctor = db.doctors.find((d) => d._id === appt.doctorId);
      if (!doctor) {
        return { error: 'Doctor profile is no longer available.', status: 404 as const };
      }

      const availability = checkDoctorAvailability(doctor, newDate, db.appointments, appt._id);
      if (!availability.isDoctorAvailable) {
        return { error: availability.message, status: 409 as const, availability };
      }

      const bookedSet = getBookedTimesSet(db.appointments, doctor._id, newDate, appt._id);
      if (bookedSet.has(newTime)) {
        return {
          error: 'That time slot is already booked. Please choose another slot.',
          status: 409 as const,
          availability,
        };
      }

      const dayTimes = generateDoctorDayTimes(doctor);
      if (!dayTimes.includes(newTime)) {
        return { error: 'Selected time slot is outside working hours.', status: 400 as const };
      }

      const prevSchedule = `${appt.date} at ${formatTimeLabel(appt.time)}`;
      appt.date = newDate;
      appt.time = newTime;
      appt.status = isAdmin ? appt.status : 'Confirmed';
      appt.updatedAt = new Date().toISOString();

      const notification: NotificationDoc = {
        _id: generateObjectId(),
        userId: appt.patientId,
        patientEmail: appt.patientEmail,
        appointmentId: appt.appointmentId,
        type: 'rescheduled',
        title: 'Appointment Rescheduled',
        message: `${appt.appointmentId} with ${appt.doctorName} moved from ${prevSchedule} to ${newDate} at ${formatTimeLabel(newTime)}.`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(notification);

      return { status: 200 as const, appointment: appt, notification };
    });

    if ('error' in result) {
      res.status(result.status).json(result);
      return;
    }
    res.json({ appointment: result.appointment, notification: result.notification });
  } catch {
    res.status(500).json({ error: 'Unable to reschedule appointment.' });
  }
});

app.put('/api/appointments/:id/cancel', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await withDbTransaction((db) => {
      const appt = db.appointments.find(
        (a) => a._id === req.params.id || a.appointmentId === req.params.id
      );
      if (!appt) {
        return { error: 'Appointment not found.', status: 404 as const };
      }

      const isAdmin = req.auth!.role === 'admin';
      const isOwner =
        appt.patientId === req.auth!.sub ||
        (appt.patientEmail && appt.patientEmail.toLowerCase() === req.auth!.email.toLowerCase());
      if (!isAdmin && !isOwner) {
        return { error: 'You do not have permission to cancel this appointment.', status: 403 as const };
      }
      if (appt.status === 'Cancelled') {
        return { status: 200 as const, appointment: appt };
      }

      appt.status = 'Cancelled';
      appt.updatedAt = new Date().toISOString();

      const notification: NotificationDoc = {
        _id: generateObjectId(),
        userId: appt.patientId,
        patientEmail: appt.patientEmail,
        appointmentId: appt.appointmentId,
        type: 'cancelled',
        title: 'Appointment Cancelled',
        message: `Appointment ${appt.appointmentId} with ${appt.doctorName} on ${appt.date} at ${formatTimeLabel(appt.time)} has been cancelled. The slot is now released.`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(notification);

      return { status: 200 as const, appointment: appt, notification };
    });

    if ('error' in result) {
      res.status(result.status).json(result);
      return;
    }
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Unable to cancel appointment.' });
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthedRequest, res) => {
  await withDbTransaction((db) => {
    const userId = req.auth!.sub;
    const email = req.auth!.email.toLowerCase();
    for (const note of db.notifications) {
      if (note.userId === userId || (note.patientEmail && note.patientEmail.toLowerCase() === email)) {
        note.read = true;
      }
    }
  });
  res.json({ ok: true });
});

// --- Contact Form ---

app.post('/api/contact', async (req, res) => {
  const name = asTrimmedString(req.body?.name, 100);
  const email = asTrimmedString(req.body?.email, 160).toLowerCase();
  const phone = asTrimmedString(req.body?.phone, 24);
  const subject = asTrimmedString(req.body?.subject, 120);
  const message = asTrimmedString(req.body?.message, 1500);

  if (name.length < 2 || !isValidEmail(email) || message.length < 10) {
    res.status(400).json({
      error: 'Please enter your name, a valid email address, and a message (at least 10 characters).',
    });
    return;
  }

  await withDbTransaction((db) => {
    db.contactMessages.unshift({
      _id: generateObjectId(),
      name,
      email,
      phone,
      subject: subject || 'General Inquiry',
      message,
      createdAt: new Date().toISOString(),
    });
  });

  res.status(201).json({ message: 'Thank you for reaching out. Our patient desk will respond shortly.' });
});

// --- Admin Routes ---

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  const db = getDb();
  const today = getTodayDateString();
  const appointments = [...db.appointments].sort((a, b) =>
    `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
  );
  const stats = {
    totalDoctors: db.doctors.length,
    availableDoctors: db.doctors.filter((d) => d.isAvailable).length,
    totalAppointments: appointments.length,
    upcomingAppointments: appointments.filter(
      (a) => a.date >= today && a.status !== 'Cancelled' && a.status !== 'Completed'
    ).length,
    pendingApprovals: appointments.filter((a) => a.status === 'Pending').length,
    cancelledAppointments: appointments.filter((a) => a.status === 'Cancelled').length,
    registeredPatients: db.users.filter((u) => u.role === 'patient').length,
  };
  res.json({
    stats,
    doctors: db.doctors,
    appointments,
    contactMessages: db.contactMessages.slice(0, 20),
  });
});

app.post('/api/admin/doctors', requireAdmin, async (req, res) => {
  const parsed = validateDoctorPayload(req.body);
  if ('error' in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const doctor = await withDbTransaction((db) => {
    const newDoc: DoctorDoc = {
      _id: generateObjectId(),
      ...parsed.data,
      createdAt: new Date().toISOString(),
    };
    db.doctors.unshift(newDoc);
    return newDoc;
  });

  res.status(201).json({ doctor });
});

app.put('/api/admin/doctors/:id', requireAdmin, async (req, res) => {
  const parsed = validateDoctorPayload(req.body, true);
  if ('error' in parsed) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  const result = await withDbTransaction((db) => {
    const idx = db.doctors.findIndex((d) => d._id === req.params.id);
    if (idx === -1) {
      return null;
    }
    const existing = db.doctors[idx];
    const updated: DoctorDoc = {
      ...existing,
      ...parsed.data,
      photoUrl: req.body?.photoUrl === undefined ? existing.photoUrl : parsed.data.photoUrl,
      _id: existing._id,
      createdAt: existing.createdAt,
    };
    db.doctors[idx] = updated;
    return updated;
  });

  if (!result) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ doctor: result });
});

app.patch('/api/admin/doctors/:id/availability', requireAdmin, async (req, res) => {
  const isAvailable = req.body?.isAvailable;
  const blockedDates: string[] | undefined = Array.isArray(req.body?.blockedDates)
    ? req.body.blockedDates.filter((d: unknown): d is string => typeof d === 'string' && isValidDateString(d))
    : undefined;

  const result = await withDbTransaction((db) => {
    const doctor = db.doctors.find((d) => d._id === req.params.id);
    if (!doctor) {
      return null;
    }
    if (typeof isAvailable === 'boolean') {
      doctor.isAvailable = isAvailable;
    }
    if (blockedDates) {
      doctor.blockedDates = Array.from(new Set(blockedDates)).sort();
    }
    return doctor;
  });

  if (!result) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ doctor: result });
});

app.delete('/api/admin/doctors/:id', requireAdmin, async (req, res) => {
  const deleted = await withDbTransaction((db) => {
    const idx = db.doctors.findIndex((d) => d._id === req.params.id);
    if (idx === -1) {
      return false;
    }
    db.doctors.splice(idx, 1);
    return true;
  });

  if (!deleted) {
    res.status(404).json({ error: 'Doctor not found.' });
    return;
  }
  res.json({ ok: true });
});

app.patch('/api/admin/appointments/:id/status', requireAdmin, async (req, res) => {
  const status = asTrimmedString(req.body?.status, 30) as AppointmentStatus;
  if (!VALID_STATUSES.includes(status)) {
    res.status(400).json({ error: 'Invalid appointment status.' });
    return;
  }

  const result = await withDbTransaction((db) => {
    const appt = db.appointments.find(
      (a) => a._id === req.params.id || a.appointmentId === req.params.id
    );
    if (!appt) {
      return null;
    }
    appt.status = status;
    appt.updatedAt = new Date().toISOString();

    const type =
      status === 'Cancelled'
        ? 'cancelled'
        : status === 'Approved'
        ? 'approved'
        : 'booking';
    const title =
      status === 'Cancelled'
        ? 'Appointment Cancelled'
        : status === 'Approved'
        ? 'Appointment Approved'
        : status === 'Completed'
        ? 'Appointment Completed'
        : `Appointment ${status}`;

    const note: NotificationDoc = {
      _id: generateObjectId(),
      userId: appt.patientId,
      patientEmail: appt.patientEmail,
      appointmentId: appt.appointmentId,
      type,
      title,
      message: `Your appointment ${appt.appointmentId} with ${appt.doctorName} on ${appt.date} at ${formatTimeLabel(appt.time)} is now marked as ${status}.`,
      read: false,
      createdAt: new Date().toISOString(),
    };
    db.notifications.unshift(note);
    return appt;
  });

  if (!result) {
    res.status(404).json({ error: 'Appointment not found.' });
    return;
  }
  res.json({ appointment: result });
});

function validateDoctorPayload(
  body: Record<string, unknown> | undefined,
  allowPartialPhoto = false
): { error: string } | { data: Omit<DoctorDoc, '_id' | 'createdAt'> } {
  const name = asTrimmedString(body?.name, 100);
  const department = asTrimmedString(body?.department, 60);
  const specialization = asTrimmedString(body?.specialization, 120);
  const qualification = asTrimmedString(body?.qualification, 120);
  const experienceYears = Number(body?.experienceYears);
  const consultationFee = Number(body?.consultationFee);
  const slotDurationMinutes = Number(body?.slotDurationMinutes ?? 30);
  const room = asTrimmedString(body?.room, 40) || 'Main Wing';
  const bio = asTrimmedString(body?.bio, 600);
  const isAvailable = typeof body?.isAvailable === 'boolean' ? body.isAvailable : true;

  const workingHoursRaw = body?.workingHours as { start?: unknown; end?: unknown } | undefined;
  const start = asTrimmedString(workingHoursRaw?.start, 5) || '09:00';
  const end = asTrimmedString(workingHoursRaw?.end, 5) || '16:00';

  const daysRaw = Array.isArray(body?.availableDays) ? body.availableDays : [];
  const availableDays = daysRaw.filter((d): d is Weekday =>
    typeof d === 'string' && VALID_WEEKDAYS.includes(d as Weekday)
  );

  const blockedRaw = Array.isArray(body?.blockedDates) ? body.blockedDates : [];
  const blockedDates = blockedRaw.filter(
    (d): d is string => typeof d === 'string' && isValidDateString(d)
  );

  const languagesRaw = Array.isArray(body?.languages) ? body.languages : ['English'];
  const languages = languagesRaw
    .map((l) => asTrimmedString(l, 40))
    .filter(Boolean)
    .slice(0, 6);

  if (name.length < 3) return { error: 'Doctor name is required.' };
  if (!department) return { error: 'Department is required.' };
  if (!specialization) return { error: 'Specialization is required.' };
  if (!qualification) return { error: 'Qualification is required.' };
  if (!Number.isFinite(experienceYears) || experienceYears < 0 || experienceYears > 70) {
    return { error: 'Experience years must be between 0 and 70.' };
  }
  if (!Number.isFinite(consultationFee) || consultationFee < 0 || consultationFee > 5000) {
    return { error: 'Consultation fee must be between 0 and 5000.' };
  }
  if (!isValidTimeString(start) || !isValidTimeString(end) || start >= end) {
    return { error: 'Working hours must have a valid start time earlier than the end time.' };
  }
  if (availableDays.length === 0) {
    return { error: 'Please select at least one available working day.' };
  }
  if (!Number.isFinite(slotDurationMinutes) || slotDurationMinutes < 15 || slotDurationMinutes > 120) {
    return { error: 'Slot duration must be between 15 and 120 minutes.' };
  }

  const photoUrl = allowPartialPhoto && body?.photoUrl === undefined
    ? null
    : sanitizeImageUrl(body?.photoUrl);

  return {
    data: {
      name,
      department,
      specialization,
      qualification,
      experienceYears: Math.round(experienceYears),
      consultationFee: Math.round(consultationFee),
      availableDays: Array.from(new Set(availableDays)),
      workingHours: { start, end },
      slotDurationMinutes: Math.round(slotDurationMinutes),
      isAvailable,
      blockedDates: Array.from(new Set(blockedDates)).sort(),
      photoUrl,
      bio: bio || `Experienced ${department.toLowerCase()} specialist at SmartCare Hospital.`,
      room,
      languages: languages.length > 0 ? languages : ['English'],
    },
  };
}

// Generic API 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Error middleware without leaking stack traces.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

// --- Frontend Serving (Vite dev middleware or production dist) ---

async function startServer(): Promise<void> {
  // Initialize DB file on boot.
  getDb();

  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SmartCare Hospital server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartCare server:', err);
  process.exit(1);
});
