import { sql } from 'drizzle-orm';
import {
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  date,
  timestamp,
  primaryKey,
  unique,
  foreignKey,
  check,
  index,
  bigint,
  boolean,
} from 'drizzle-orm/pg-core';

export const genderEnum = pgEnum('gender', ['male', 'female', 'unspecified']);
export const tasteEnum = pgEnum('taste', ['sweet', 'savoury', 'both']);
export const vibeEnum = pgEnum('vibe', ['cosy', 'practical', 'surprise']);
export const drinkEnum = pgEnum('drink', ['coffee', 'tea', 'neither']);
export const alcoholEnum = pgEnum('alcohol', ['yes', 'no']);
export const rsvpEnum = pgEnum('rsvp', ['pending', 'yes', 'no']);
export const clipStatusEnum = pgEnum('clip_status', ['uploaded', 'processing', 'ready', 'failed']);

// ---------- Auth ----------

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const loginTokens = pgTable('login_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const sessions = pgTable('sessions', {
  idHash: text('id_hash').primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// ---------- Event ----------

export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().default('Secret Santa'),
  timezone: text('timezone').notNull().default('Europe/Budapest'),
  partyDate: date('party_date').notNull(),
  doorsTime: text('doors_time'), // "19:00"
  venueName: text('venue_name'),
  address: text('address'),
  mapUrl: text('map_url'),
  addressVisibleFrom: date('address_visible_from'),
  dressCode: text('dress_code'),
  bring: text('bring'),
  budgetHuf: integer('budget_huf').notNull().default(10000),
  signupCloseAt: timestamp('signup_close_at', { withTimezone: true }).notNull(),
  giftDeadline: date('gift_deadline').notNull(),
  hostInstagram: text('host_instagram'),
  // Needed to sign up with a new email. Shared as /?invite=<code>. Rotate it in the console to kill old links.
  inviteCode: text('invite_code')
    .notNull()
    .default(sql`substr(md5(random()::text), 1, 10)`),
  drawnAt: timestamp('drawn_at', { withTimezone: true }),
  redrawCount: integer('redraw_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const eventPlanItems = pgTable(
  'event_plan_items',
  {
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    time: text('time'),
    label: text('label').notNull(),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.position] })],
);

// ---------- People ----------

export const participants = pgTable(
  'participants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    instagram: text('instagram').notNull(),
    gender: genderEnum('gender').notNull(),
    taste: tasteEnum('taste').notNull(),
    vibe: vibeEnum('vibe').notNull(),
    drink: drinkEnum('drink').notNull(),
    alcohol: alcoholEnum('alcohol').notNull(),
    hardNo: text('hard_no'),
    codename: text('codename'),
    rsvp: rsvpEnum('rsvp').notNull().default('pending'),
    rsvpAt: timestamp('rsvp_at', { withTimezone: true }),
    onboardedAt: timestamp('onboarded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('participants_event_user').on(t.eventId, t.userId),
    unique('participants_event_codename').on(t.eventId, t.codename),
    // Lets assignments / reveal order use composite FKs that guarantee "same event".
    unique('participants_event_id').on(t.eventId, t.id),
  ],
);

export const rsvpChanges = pgTable(
  'rsvp_changes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    status: rsvpEnum('status').notNull(),
    afterDraw: boolean('after_draw').notNull().default(false),
    note: text('note'),
    seenByHostAt: timestamp('seen_by_host_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('rsvp_changes_participant').on(t.participantId)],
);

// ---------- Draw ----------

export const assignments = pgTable(
  'assignments',
  {
    eventId: uuid('event_id').notNull(),
    giverId: uuid('giver_id').notNull(),
    receiverId: uuid('receiver_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.giverId] }),
    unique('assignments_one_santa_each').on(t.eventId, t.receiverId),
    check('assignments_not_self', sql`${t.giverId} <> ${t.receiverId}`),
    foreignKey({ columns: [t.eventId, t.giverId], foreignColumns: [participants.eventId, participants.id] }).onDelete('cascade'),
    foreignKey({ columns: [t.eventId, t.receiverId], foreignColumns: [participants.eventId, participants.id] }).onDelete('cascade'),
  ],
);

export const revealOrder = pgTable(
  'reveal_order',
  {
    eventId: uuid('event_id').notNull(),
    participantId: uuid('participant_id').notNull(),
    position: integer('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.eventId, t.participantId] }),
    unique('reveal_order_position').on(t.eventId, t.position),
    foreignKey({ columns: [t.eventId, t.participantId], foreignColumns: [participants.eventId, participants.id] }).onDelete('cascade'),
  ],
);

// ---------- Clips ----------

export const clips = pgTable(
  'clips',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    objectKey: text('object_key').notNull(),
    originalKey: text('original_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
    status: clipStatusEnum('status').notNull().default('uploaded'),
    error: text('error'),
    uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (t) => [unique('clips_one_per_day').on(t.participantId, t.day), index('clips_status').on(t.status)],
);

// Everything the host changes by hand, so mistakes can be traced. Written in plain words, never who-buys-for-whom.
export const adminActions = pgTable(
  'admin_actions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
    participantId: uuid('participant_id').references(() => participants.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    details: text('details').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('admin_actions_event').on(t.eventId, t.createdAt)],
);

// Recent sign-in link requests, for rate limiting.
export const authRequests = pgTable(
  'auth_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    ip: text('ip').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('auth_requests_email').on(t.email, t.createdAt), index('auth_requests_ip').on(t.ip, t.createdAt)],
);

// Stops a reminder email going out twice for the same person, day and kind.
export const reminderSends = pgTable(
  'reminder_sends',
  {
    participantId: uuid('participant_id').notNull().references(() => participants.id, { onDelete: 'cascade' }),
    day: date('day').notNull(),
    kind: text('kind').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.participantId, t.day, t.kind] })],
);

export type Event = typeof events.$inferSelect;
export type Participant = typeof participants.$inferSelect;
export type Clip = typeof clips.$inferSelect;
