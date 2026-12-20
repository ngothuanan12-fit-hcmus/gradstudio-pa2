-- GradStudio schema (PostgreSQL 17). Run by the seed (src/db/seed.js) on an empty or a seeded database: every table is
-- dropped and made again, so `npm run seed` always gives the same state. Names follow docs/api/ in snake_case; ids are
-- the contract's strings (u-linh, c-anh, GS-1024). Statuses are the brief's Vietnamese names, checked here.

DROP SEQUENCE IF EXISTS payment_number;
CREATE SEQUENCE payment_number;
DROP SEQUENCE IF EXISTS message_number, proposal_number;
CREATE SEQUENCE message_number;
CREATE SEQUENCE proposal_number;
DROP SEQUENCE IF EXISTS booking_number;
CREATE SEQUENCE booking_number START 1024;
DROP SEQUENCE IF EXISTS preview_number;
CREATE SEQUENCE preview_number;

DROP TABLE IF EXISTS selections, previews, jobs, reminders, payments, bookings, proposals, messages, conversations,
  settings, holidays, reviews, photos, extras, packages, services, rooms, staff, users CASCADE;

-- Accounts of every role. password_hash is null for a customer who has never signed up (seen in old conversations).
CREATE TABLE users (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  password_hash text,
  role text NOT NULL CHECK (role IN ('customer', 'admin', 'staff', 'superadmin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_lower ON users (lower(email));

-- The studio's people who take jobs (04-schedule.md); one row per staff user.
CREATE TABLE staff (
  user_id text PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  specialty text NOT NULL CHECK (specialty IN ('makeup', 'photographer')),
  position integer NOT NULL
);

CREATE TABLE rooms (
  id text PRIMARY KEY,
  name text NOT NULL
);

-- The catalogue (02-catalogue.md). `position` keeps the order of the lists as the seed gives it.
CREATE TABLE services (
  id text PRIMARY KEY,
  name text NOT NULL,
  summary text NOT NULL,
  price_from integer NOT NULL CHECK (price_from >= 0),
  price_unit text,
  position integer NOT NULL
);

CREATE TABLE packages (
  id text PRIMARY KEY,
  service_id text NOT NULL REFERENCES services (id),
  name text NOT NULL,
  price integer NOT NULL CHECK (price >= 0),
  price_unit text,
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0),
  edited_photos integer CHECK (edited_photos > 0),
  includes text[] NOT NULL DEFAULT '{}',
  position integer NOT NULL
);

-- Extras (make-up, costume rental); a costume's models and sizes as the contract lists them.
CREATE TABLE extras (
  id text PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL,
  note text NOT NULL,
  models jsonb NOT NULL DEFAULT '[]',
  position integer NOT NULL
);

CREATE TABLE photos (
  id text PRIMARY KEY,
  service_id text REFERENCES services (id),
  src text NOT NULL,
  src_small text NOT NULL,
  small_width integer NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  alt text NOT NULL,
  credit jsonb NOT NULL,
  position integer NOT NULL
);

CREATE TABLE reviews (
  id text PRIMARY KEY,
  customer_name text NOT NULL,
  service_id text REFERENCES services (id),
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text text NOT NULL,
  date date NOT NULL,
  position integer NOT NULL
);

-- Read-only holiday suggestions for the Superadmin (10-admin.md): month and day, and its name.
CREATE TABLE holidays (
  month_day text PRIMARY KEY,
  name text NOT NULL
);

-- The system settings (10-admin.md): one row. Opening hours per day of the week (mon..sun, null = closed), dated
-- exceptions, and how many hours before the earliest milestone a reminder goes out (R4, R9).
CREATE TABLE settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  opening_hours jsonb NOT NULL,
  exceptions jsonb NOT NULL DEFAULT '[]',
  reminder_hours_before integer NOT NULL CHECK (reminder_hours_before > 0)
);

-- Conversations and their messages (03-conversations.md). booking_id is the booking made from it, once there is one.
CREATE TABLE conversations (
  id text PRIMARY KEY,
  customer_id text NOT NULL REFERENCES users (id),
  status text NOT NULL CHECK (status IN ('Chưa trả lời', 'Đang tư vấn', 'Đã chốt lịch', 'Hoàn thành')),
  booking_id text UNIQUE,
  position serial NOT NULL
);

-- A proposed time; makeup ({from, to, staffId}) is null when the shoot has no make-up; shoot holds roomId too.
-- voided: the customer's booking request changed the time (03-conversations.md).
CREATE TABLE proposals (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  date date NOT NULL,
  makeup jsonb,
  shoot jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('open', 'agreed', 'declined', 'replaced', 'voided')),
  position serial NOT NULL
);

-- `from_role` is the contract's `from` (customer or studio); `request` holds a booking request; `proposal_id` links a
-- message of kind proposal or answer to its proposal. Messages are read in `position` order.
CREATE TABLE messages (
  id text PRIMARY KEY,
  conversation_id text NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  from_role text NOT NULL CHECK (from_role IN ('customer', 'studio')),
  author_name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('text', 'request', 'proposal', 'answer')),
  text text NOT NULL,
  at timestamptz NOT NULL,
  request jsonb,
  proposal_id text REFERENCES proposals (id),
  position serial NOT NULL
);

-- Bookings (05-bookings.md). The slots are columns so the clash check (R1, R7) can query them; the price, deposit and
-- remainder are not stored: the server computes them from the package (R3).
CREATE TABLE bookings (
  id text PRIMARY KEY,
  conversation_id text REFERENCES conversations (id),
  customer_id text NOT NULL REFERENCES users (id),
  admin_id text REFERENCES users (id),
  service_id text NOT NULL REFERENCES services (id),
  package_id text NOT NULL REFERENCES packages (id),
  session_type text NOT NULL,
  people integer NOT NULL CHECK (people > 0),
  extras jsonb NOT NULL DEFAULT '[]',
  date date NOT NULL,
  makeup_from time,
  makeup_to time,
  makeup_staff_id text REFERENCES users (id),
  shoot_from time NOT NULL,
  shoot_to time NOT NULL,
  shoot_staff_id text NOT NULL REFERENCES users (id),
  room_id text NOT NULL REFERENCES rooms (id),
  edit_staff_id text REFERENCES users (id),
  status text NOT NULL CHECK (status IN ('Chờ cọc 30%', 'Đã đặt lịch', 'Hoàn thành', 'Đã hủy')),
  deposit_status text NOT NULL DEFAULT 'unpaid' CHECK (deposit_status IN ('unpaid', 'paid')),
  deposit_paid_at timestamptz,
  remainder_status text NOT NULL DEFAULT 'unpaid' CHECK (remainder_status IN ('unpaid', 'paid')),
  remainder_paid_at timestamptz,
  file_link text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (shoot_from < shoot_to),
  CHECK ((makeup_from IS NULL AND makeup_to IS NULL AND makeup_staff_id IS NULL)
    OR (makeup_from < makeup_to AND makeup_staff_id IS NOT NULL))
);
CREATE INDEX bookings_date ON bookings (date);
CREATE UNIQUE INDEX bookings_conversation_id_unique ON bookings (conversation_id) WHERE conversation_id IS NOT NULL;

-- Payments through the gateway (06-payments.md). The amount is computed by the server (R3).
CREATE TABLE payments (
  id text PRIMARY KEY,
  booking_id text NOT NULL REFERENCES bookings (id),
  customer_id text NOT NULL REFERENCES users (id),
  kind text NOT NULL CHECK (kind IN ('deposit', 'remainder')),
  amount integer NOT NULL CHECK (amount > 0),
  status text NOT NULL,
  message text,
  created_at timestamptz NOT NULL,
  expires_at timestamptz,
  completed_at timestamptz,
  -- VNPay: the reference sent with the payment, its signed page, and the result applied (rule 8).
  txn_ref text UNIQUE,
  pay_url text,
  result_code text,
  -- Money a verified result brought after expiry (rule 7).
  received_late_amount integer,
  received_late_at timestamptz
);
CREATE UNIQUE INDEX payments_one_pending ON payments (booking_id, kind) WHERE status = 'pending';

-- Reminders before the earliest milestone (07-reminders.md, R4, R9).
CREATE TABLE reminders (
  id text PRIMARY KEY,
  booking_id text NOT NULL REFERENCES bookings (id),
  customer_id text NOT NULL REFERENCES users (id),
  due_at timestamptz NOT NULL,
  hours_before integer NOT NULL,
  channels text[] NOT NULL,
  email_status text NOT NULL,
  email_sent_at timestamptz,
  message text NOT NULL
);

-- Staff jobs (08-jobs.md): make-up, shoot and edit of a booking. time_from and time_to are the contract's from and to.
CREATE TABLE jobs (
  id text PRIMARY KEY,
  booking_id text NOT NULL REFERENCES bookings (id),
  staff_id text NOT NULL REFERENCES users (id),
  role text NOT NULL CHECK (role IN ('makeup', 'shoot', 'edit')),
  date date NOT NULL,
  time_from time,
  time_to time,
  room_name text,
  status text NOT NULL CHECK (status IN ('Chưa bắt đầu', 'Đang làm', 'Hoàn thành'))
);

-- Preview photos (08-jobs.md upload, 09-gallery.md). The file sits in UPLOAD_DIR under stored_name, a name the server
-- makes up (S5); filename is the name it was sent with, shown only as text.
CREATE TABLE previews (
  id text PRIMARY KEY,
  booking_id text NOT NULL REFERENCES bookings (id),
  filename text NOT NULL,
  mime_type text NOT NULL,
  size integer NOT NULL CHECK (size > 0),
  stored_name text NOT NULL UNIQUE,
  uploaded_by text NOT NULL REFERENCES users (id),
  uploaded_at timestamptz NOT NULL
);

-- The customer's photo choice (09-gallery.md, R5).
CREATE TABLE selections (
  booking_id text NOT NULL REFERENCES bookings (id),
  preview_id text NOT NULL REFERENCES previews (id),
  -- The order the photos were sent in, and when.
  position serial NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (booking_id, preview_id)
);
