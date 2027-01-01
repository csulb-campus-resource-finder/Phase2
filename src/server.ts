// Imports dotenv configuration to load environment variables from .env file
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../.env') });

// Imports the Express framework, HTTP server, and Socket.io for real-time chat.
import express from 'express';
import http from 'http';
import { Server, Socket } from 'socket.io';
// Imports CORS middleware to handle cross-origin resource sharing.
import cors from 'cors';
// Imports the Pool class from node-postgres for managing PostgreSQL database connections.
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, StudyMode } from '@prisma/client';
// Imports multer for handling multipart/form-data file uploads (OCR images, .ics files & listing photos).
import multer from 'multer';
// Imports tesseract.js for pure JavaScript/WASM OCR image text extraction.
import { createWorker } from 'tesseract.js';
import nodemailer from 'nodemailer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import speakeasy from 'speakeasy';

// Phase 1 modules
import { SSOService } from './phase1/auth/ssoService';
import { authRouter } from './phase1/backend/authRouter';
import { mfaRouter } from './phase1/auth/mfaRouter';
import { AuthService } from './phase1/auth/authService';
import { busTrackerRouter } from './phase2/routes/busTrackRouter';
import { simulatedLiveParkingSnapshot } from './phase2/services/campusPlaces';
import { CATALOG, mergeCachedCourses, searchCatalog } from './phase1/backend/courseCatalog';

// Phase 2 modules
import { MarketplaceService } from './phase2/marketplace/marketplaceService';
import { RewardsEngine } from './phase2/gamification/rewardsEngine';
import { EventsAndClubsService } from './phase2/events/eventsService';
import { sendRsvpConfirmation, sendClubRegistrationConfirmation, sendRewardRedemptionEmail, sendAccountConfirmationEmail } from './phase2/utils/emailService';
import { checkPasswordStrength, checkUsername } from './phase1/auth/passwordPolicy';
import routes from './phase2/routes/index';
import { createCarpoolRouter, startCarpoolReminders } from './phase2/routes/carpoolPosts.routes';
import { sendPushToUser } from './phase2/services/pushNotifications';
import { liveEngageRouter } from './phase2/routes/liveEngage.routes';
import { createCampusAlertsRouter, startEngageEventNotifier } from './phase2/routes/campusAlerts.routes';
import marketplaceRouter from './phase2/routes/marketplace';
import type {
  MarketplaceListing,
  MarketplaceChat,
  MarketplaceMessage,
  MarketplaceChatMessage,
} from './phase2/types/marketplace';

export type {
  MarketplaceListing,
  MarketplaceChat,
  MarketplaceMessage,
  MarketplaceChatMessage,
};

const app = express();
const PORT = process.env.PORT || 3001;
const server = http.createServer(app);

const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5000',
  'http://localhost:3000',
  'http://10.187.1.144:3000',
  'http://10.187.1.144:5173',
];

const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

const upload = multer({ storage: multer.memoryStorage() });

app.use(
  cors({
    origin: ALLOWED_ORIGINS,
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../public')));
app.use(express.static(path.join(__dirname, '../dist')));

// Configures the PostgreSQL database connection pool for NeonDB (with cloud SSL support).
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// Initialize services
const authService = new AuthService();
const marketplace = new MarketplaceService();
const rewards = new RewardsEngine();
const eventsAndClubs = new EventsAndClubsService();

async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  if (!storedHash) return false;
  try {
    return await bcrypt.compare(plainPassword, storedHash);
  } catch {
    return false;
  }
}

// Helper to resolve email + role from NeonDB
async function resolveUserEmailAndRole(targetEmail: string) {
  const cleanEmail = targetEmail.trim().toLowerCase();
  const userRes = await pool.query(
    `SELECT email, name, role FROM users WHERE LOWER(email) = LOWER($1)`,
    [cleanEmail]
  );

  let email = userRes.rows[0]?.email || cleanEmail;
  let name = userRes.rows[0]?.name || cleanEmail.split('@')[0];
  let role = (userRes.rows[0]?.role || '').trim();

  if (!role) {
    const accRes = await pool.query(
      `SELECT email, username, role FROM campus_accounts WHERE LOWER(email) = LOWER($1)`,
      [cleanEmail]
    );
    if (accRes.rows[0]) {
      email = accRes.rows[0].email || email;
      name = accRes.rows[0].username || name;
      role = (accRes.rows[0].role || '').trim();
    }
  }

  return { email: email.trim().toLowerCase(), name, role };
}

// Configure Nodemailer transporter using environment credentials
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

if (process.env.NODE_ENV !== 'test' && process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  transporter.verify((error) => {
    if (error) {
      console.error('❌ Nodemailer SMTP Connection Error:', error);
    } else {
      console.log('✅ Nodemailer is authenticated and ready to send emails!');
    }
  });
}

// Helper validation function for CSULB student email addresses
function isValidCsulbEmail(email: string): boolean {
  if (!email) return false;
  const lower = email.toLowerCase().trim();
  return lower.endsWith('@student.csulb.edu') || lower.endsWith('@csulb.edu');
}

// Helper to extract user identifier from JWT Authorization header with strict 401 check
function getRequiredUserEmail(req: any): string | null {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return null;

  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET || 'csulb-dev-secret-key-2026');
    return decoded.email || decoded.id || null;
  } catch {
    return null;
  }
}

// Helper to extract user identifier from JWT Authorization header (with fallback)
function getUserEmailFromReq(req: any): string {
  if (req.marketplaceUser?.email) return String(req.marketplaceUser.email).trim().toLowerCase();
  if (req.authUser?.email) return String(req.authUser.email).trim().toLowerCase();

  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  let userEmail = 'nadhirah.michael-ho01@student.csulb.edu';
  if (token) {
    try {
      const decoded: any = jwt.verify(token, process.env.JWT_SECRET || 'csulb-dev-secret-key-2026');
      if (decoded && decoded.email) userEmail = decoded.email;
      else if (decoded && decoded.id) userEmail = decoded.id;
    } catch {}
  }
  return String(userEmail).trim().toLowerCase();
}

async function seedPrismaTables() {
  try {
    // Seed demo rows only once. Without this, any demo listing, event, study group or
    // club a user deleted was re-created every time the server restarted.
    await pool.query(`CREATE TABLE IF NOT EXISTS app_seed_state (key TEXT PRIMARY KEY, seeded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
    const seedKey = 'prisma_demo_v1';
    const alreadySeeded = await pool.query(`SELECT 1 FROM app_seed_state WHERE key = $1`, [seedKey]);
    if (alreadySeeded.rows.length > 0) return;
    const [itemCount, eventCount] = await Promise.all([
      prisma.marketplaceItem.count(),
      prisma.campusEvent.count(),
    ]);
    if (itemCount > 0 || eventCount > 0) {
      // Database is already in use: record that, and keep the user's changes.
      await pool.query(`INSERT INTO app_seed_state (key) VALUES ($1) ON CONFLICT DO NOTHING`, [seedKey]);
      return;
    }

    const seedEmail = 'nadhirah.michael-ho01@student.csulb.edu';
    const buyerEmail = 'buyer.demo@student.csulb.edu';

    const sellerUser = await prisma.user.upsert({
      where: { email: seedEmail },
      update: {},
      create: {
        id: seedEmail,
        email: seedEmail,
        name: 'Nadhirah Michael-Ho',
        points: 340,
        badges: ['New Student', 'Campus Helper'],
      },
    });

    const buyerUser = await prisma.user.upsert({
      where: { email: buyerEmail },
      update: {},
      create: {
        id: buyerEmail,
        email: buyerEmail,
        name: 'Campus Buyer',
        points: 100,
        badges: ['New Student'],
      },
    });

    const safeZone = await prisma.safeMeetupZone.upsert({
      where: { zoneName: 'University Library Lobby' },
      update: {},
      create: {
        zoneName: 'University Library Lobby',
        description: 'Well-lit main campus meetup spot near Student Union',
      },
    });

    let item = await prisma.marketplaceItem.findFirst({
      where: { sellerId: sellerUser.id, title: 'CECS 328 Algorithms Notes & Book' },
    });
    if (!item) {
      item = await prisma.marketplaceItem.create({
        data: {
          sellerId: sellerUser.id,
          title: 'CECS 328 Algorithms Notes & Book',
          description: 'Clean study guide and textbook in great condition',
          price: 25,
          category: 'Textbooks',
          imageUrl: '',
          safeMeetupZoneId: safeZone.id,
          status: 'ACTIVE',
        },
      });
    }

    const existingMsg = await prisma.message.findFirst({
      where: { listingId: item.id },
    });
    if (!existingMsg) {
      await prisma.message.create({
        data: {
          listingId: item.id,
          senderId: buyerUser.id,
          receiverId: sellerUser.id,
          content: 'Is this still available to pick up at University Library Lobby?',
        },
      });
    }

    const org = await prisma.studentOrganization.upsert({
      where: { orgName: 'CSULB ACM & AI Collective' },
      update: {},
      create: {
        orgName: 'CSULB ACM & AI Collective',
        email: 'acm.csulb@student.csulb.edu',
        discordLink: 'https://discord.gg/csulb-acm',
      },
    });

    let campusEvent = await prisma.campusEvent.findFirst({
      where: { orgId: org.id, eventName: 'Fall Tech & ML Study Night' },
    });
    if (!campusEvent) {
      campusEvent = await prisma.campusEvent.create({
        data: {
          orgId: org.id,
          eventName: 'Fall Tech & ML Study Night',
          eventDate: new Date('2026-12-05T18:00:00.000Z'),
          location: 'ECS 302',
        },
      });
    }

    const existingRsvp = await prisma.eventRSVP.findFirst({
      where: { eventId: campusEvent.id, userId: sellerUser.id },
    });
    if (!existingRsvp) {
      await prisma.eventRSVP.create({
        data: {
          eventId: campusEvent.id,
          userId: sellerUser.id,
          status: 'Attending',
        },
      });
    }

    let group = await prisma.studyGroup.findFirst({
      where: { courseCode: 'CECS 457', title: 'Applied ML & PyTorch Review' },
    });
    if (!group) {
      group = await prisma.studyGroup.create({
        data: {
          courseCode: 'CECS 457',
          title: 'Applied ML & PyTorch Review',
          description: 'Autoencoders, VAEs, and model evaluation walkthroughs',
          mode: StudyMode.HYBRID,
          maxMembers: 6,
          members: {
            create: {
              userId: sellerUser.id,
            },
          },
        },
      });
    }

    let club = await prisma.club.findFirst({
      where: { name: 'Beach Running & Fitness Club' },
    });
    if (!club) {
      club = await prisma.club.create({
        data: {
          name: 'Beach Running & Fitness Club',
          description: 'Campus and coastal running sessions',
          category: 'Sports & Recreation',
          discordUrl: 'https://discord.gg/beach-run',
          isActive: true,
          members: {
            create: {
              userId: sellerUser.id,
              role: 'ADMIN',
            },
          },
          events: {
            create: {
              title: 'SRWC Afternoon Loop',
              startsAt: new Date('2026-12-04T16:00:00.000Z'),
              location: 'SRWC Plaza',
            },
          },
          linkReports: {
            create: {
              linkUrl: 'https://example.com/outdated-form',
              reason: 'Registration link is broken',
            },
          },
        },
      });
    }

    let carpoolPost = await prisma.carpoolPost.findFirst({
      where: { userId: sellerUser.id, destination: 'CSULB ECS' },
    });
    if (!carpoolPost) {
      carpoolPost = await prisma.carpoolPost.create({
        data: {
          userId: sellerUser.id,
          displayName: 'Nadhirah M.',
          role: 'DRIVER',
          originArea: 'Torrance',
          destination: 'CSULB ECS',
          departureDate: '2026-12-03',
          departureTime: '08:00 AM',
          availableSeats: 2,
          savedAlert: true,
        },
      });
    }

    let matchReq = await prisma.carpoolMatchRequest.findFirst({
      where: { postId: carpoolPost.id, requesterId: buyerUser.id },
    });
    if (!matchReq) {
      matchReq = await prisma.carpoolMatchRequest.create({
        data: {
          postId: carpoolPost.id,
          requesterId: buyerUser.id,
          requesterName: 'Campus Buyer',
          status: 'PENDING',
        },
      });
    }

    const existingCarpoolMsg = await prisma.carpoolMessage.findFirst({
      where: { requestId: matchReq.requestId },
    });
    if (!existingCarpoolMsg) {
      await prisma.carpoolMessage.create({
        data: {
          requestId: matchReq.requestId,
          senderId: buyerUser.id,
          text: 'Hi! Do you still have a seat open for the 8:00 AM drive?',
        },
      });
    }

    console.log('✅ Seeded Prisma tables successfully!');

    await pool.query(`INSERT INTO app_seed_state (key) VALUES ($1) ON CONFLICT DO NOTHING`, [seedKey]);
  } catch (err) {
    console.error('❌ Prisma seed error:', err);
  }
}

// Asynchronous function to auto-initialize all Phase 1 & Phase 2 database tables and seed records
async function initializeDatabase() {
  try {
    // 1. Phase 1 tables and indexes
    await pool.query(`
      CREATE TABLE IF NOT EXISTS cached_courses (
          id SERIAL PRIMARY KEY,
          course_code VARCHAR(50) NOT NULL,
          course_name VARCHAR(255) NOT NULL,
          days TEXT[] NOT NULL,
          start_time VARCHAR(10) NOT NULL,
          end_time VARCHAR(10) NOT NULL,
          building VARCHAR(50) NOT NULL,
          room VARCHAR(50) NOT NULL,
          semester VARCHAR(50) DEFAULT 'Fall 2026',
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    await pool.query(`DROP INDEX IF EXISTS idx_cached_courses_code;`);
    await pool.query(`CREATE UNIQUE INDEX idx_cached_courses_code ON cached_courses (course_code);`);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_enrollments (
          id SERIAL PRIMARY KEY,
          student_identifier VARCHAR(255) NOT NULL,
          course_code VARCHAR(50) NOT NULL,
          course_name VARCHAR(255),
          days TEXT[],
          start_time VARCHAR(10),
          end_time VARCHAR(10),
          building VARCHAR(50),
          room VARCHAR(50)
      );
    `);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN course_name DROP NOT NULL;`);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN days DROP NOT NULL;`);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN start_time DROP NOT NULL;`);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN end_time DROP NOT NULL;`);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN building DROP NOT NULL;`);
    await pool.query(`ALTER TABLE student_enrollments ALTER COLUMN room DROP NOT NULL;`);

    await pool.query(`DROP INDEX IF EXISTS idx_student_enrollments_identifier_code;`);
    await pool.query(
      `CREATE UNIQUE INDEX idx_student_enrollments_identifier_code ON student_enrollments (student_identifier, course_code);`
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(255) PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'student',
        mfa_enabled BOOLEAN DEFAULT FALSE,
        mfa_secret TEXT,
        pending_secret TEXT
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS mfa_challenges (
        jti VARCHAR(255) PRIMARY KEY,
        consumed_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_schedules (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          course_code VARCHAR(100) NOT NULL,
          course_name VARCHAR(255),
          days TEXT[],
          start_time VARCHAR(50),
          end_time VARCHAR(50),
          building VARCHAR(50),
          room VARCHAR(50),
          color VARCHAR(20) DEFAULT '#002B49',
          time_window VARCHAR(100),
          location VARCHAR(255),
          created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS course_name VARCHAR(255);`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS days TEXT[];`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS start_time VARCHAR(50);`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS end_time VARCHAR(50);`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS building VARCHAR(50);`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS room VARCHAR(50);`);
    await pool.query(`ALTER TABLE user_schedules ADD COLUMN IF NOT EXISTS color VARCHAR(20) DEFAULT '#002B49';`);
    await pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_schedules_user_course ON user_schedules (user_id, course_code);`
    );

    await pool.query(`
      CREATE TABLE IF NOT EXISTS campus_accounts (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        username VARCHAR(100) NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) DEFAULT 'Student Buyer',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_type VARCHAR(50);`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS sms_code VARCHAR(10);`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS sms_code_expires TIMESTAMP;`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number VARCHAR(50);`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash VARCHAR(255);`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS major VARCHAR(255) DEFAULT 'Computer Science';`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS standing VARCHAR(255) DEFAULT 'Undergraduate (Senior)';`);
    await pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT DEFAULT 'CSULB student building tools for the Beach community.';`
    );
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT;`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS github_url VARCHAR(255);`);
    await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(255);`);

    // 2. Phase 2 marketplace, chat, food alerts & study spots tables
    await pool.query(`
      CREATE TABLE IF NOT EXISTS marketplace_listings (
          id SERIAL PRIMARY KEY,
          seller_email VARCHAR(255) NOT NULL,
          title VARCHAR(255) NOT NULL,
          description TEXT,
          price DECIMAL(10, 2) NOT NULL,
          image_data TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS marketplace_chats (
          id SERIAL PRIMARY KEY,
          listing_id TEXT NOT NULL,
          buyer_email VARCHAR(255) NOT NULL,
          seller_email VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      ALTER TABLE marketplace_chats ALTER COLUMN listing_id TYPE TEXT USING listing_id::TEXT;

      CREATE TABLE IF NOT EXISTS marketplace_messages (
          id SERIAL PRIMARY KEY,
          chat_id INT REFERENCES marketplace_chats(id) ON DELETE CASCADE,
          sender_email VARCHAR(255) NOT NULL,
          message_text TEXT NOT NULL,
          sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS food_alerts (
          id VARCHAR(100) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          type VARCHAR(50) NOT NULL,
          zone_id VARCHAR(50) NOT NULL,
          location_label VARCHAR(255) NOT NULL,
          distance_meters INT NOT NULL DEFAULT 100,
          expires_at TIMESTAMPTZ,
          description TEXT NOT NULL,
          perks_or_hours VARCHAR(255) NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS study_spots (
          id VARCHAR(100) PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          zone_id VARCHAR(50) NOT NULL,
          floor_or_area VARCHAR(255) NOT NULL,
          occupancy_percent INT,
          crowd_level VARCHAR(50) NOT NULL DEFAULT 'Unavailable',
          last_updated VARCHAR(50),
          notes TEXT
      );
    `);

    // 3. Seed initial records
    const existingFoodCount = await pool.query(`SELECT COUNT(*)::int AS count FROM food_alerts`);
    if (existingFoodCount.rows[0]?.count === 0) {
      await pool.query(
        `
        INSERT INTO food_alerts
          (id, name, type, zone_id, location_label, distance_meters, expires_at, description, perks_or_hours, is_active)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE),
          ($10, $11, $12, $13, $14, $15, $16, $17, $18, TRUE),
          ($19, $20, $21, $22, $23, $24, $25, $26, $27, TRUE),
          ($28, $29, $30, $31, $32, $33, $34, $35, $36, TRUE)
        ON CONFLICT (id) DO NOTHING
        `,
        [
          'bb-lib-1',
          'Beach Bites: Leftover Catering @ Library Reading Room',
          'Beach Bites',
          'library',
          'Library 1st Floor Lounge',
          45,
          new Date(Date.now() + 60 * 60 * 1000).toISOString(),
          'Complimentary sandwich boxes, salads, and drinks for CSULB students.',
          'Claim while supplies last',

          'bb-1',
          'Beach Bites: Leftover Catering @ USU Ballroom',
          'Beach Bites',
          'usu',
          'USU East Patio',
          85,
          new Date(Date.now() + 45 * 60 * 1000).toISOString(),
          'Free boxed Mediterranean wraps, fruit cups, and bottled water for CSULB students.',
          'Claim while supplies last',

          'ft-1',
          'Seoul Street Taco Truck',
          'Food Truck',
          'engineering-ecs',
          'ECS Courtyard Curb',
          120,
          null,
          'Korean BBQ tacos, loaded fries, and citrus refresher.',
          '11:00 AM – 2:30 PM',

          'rest-1',
          'Outpost Grill & Coffee',
          'Restaurant',
          'horn-center',
          'Horn Center Ground Level',
          95,
          null,
          'Breakfast burritos, iced lattes, and grab-and-go sandwiches.',
          '7:30 AM – 5:00 PM',
        ]
      );
    }

    // Everyday dining spots, one or more per campus area. Added on every start if missing,
    // so older databases get them too. Each only shows while it is open (see campusAlerts.routes.ts).
    await pool.query(
      `
      INSERT INTO food_alerts
        (id, name, type, zone_id, location_label, distance_meters, expires_at, description, perks_or_hours, is_active)
      VALUES
        ('rest-library-cafe', 'Library Café', 'Restaurant', 'library', 'Library 1st Floor Entrance', 30, NULL,
         'Coffee, tea, pastries and grab-and-go snacks.', '7:30 AM – 8:00 PM', TRUE),
        ('rest-usu-food-court', 'USU Food Court', 'Restaurant', 'usu', 'USU Level 1', 40, NULL,
         'Burgers, bowls, pizza and salads in one place.', '8:00 AM – 7:00 PM', TRUE),
        ('ft-north-coffee-cart', 'North Campus Coffee Cart', 'Food Truck', 'north-campus', 'Walkway by the Pyramid', 60, NULL,
         'Iced coffee, smoothies and breakfast sandwiches.', '7:30 AM – 3:00 PM', TRUE),
        ('ft-ecs-evening-snacks', 'ECS Evening Snack Cart', 'Food Truck', 'engineering-ecs', 'ECS Courtyard', 80, NULL,
         'Wraps, chips, energy drinks and fruit cups for evening classes.', '3:00 PM – 9:00 PM', TRUE)
      ON CONFLICT (id) DO NOTHING
      `
    );

    const existingSpotsCount = await pool.query(`SELECT COUNT(*)::int AS count FROM study_spots`);
    if (existingSpotsCount.rows[0]?.count === 0) {
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      await pool.query(
        `
        INSERT INTO study_spots
          (id, name, zone_id, floor_or_area, occupancy_percent, crowd_level, last_updated, notes)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8),
          ($9, $10, $11, $12, $13, $14, $15, $16),
          ($17, $18, $19, $20, $21, $22, $23, $24)
        ON CONFLICT (id) DO NOTHING
        `,
        [
          'university-library',
          'University Library',
          'library',
          'Floors 1–4 Quiet & Group Zones',
          68,
          'Moderate',
          nowLabel,
          '4th floor has open individual desks; 2nd floor group tables filling up.',

          'horn-center',
          'Horn Center',
          'horn-center',
          'Undergraduate Success & Study Labs',
          34,
          'Quiet',
          nowLabel,
          'Plenty of seating and power outlets available.',

          'usu',
          'USU',
          'usu',
          'Student Union Lounges & Study Nooks',
          89,
          'Busy',
          nowLabel,
          'High foot traffic near dining and lounge areas.',
        ]
      );
    }

    const seedEmail = 'nadhirah.michael-ho01@student.csulb.edu';
    const defaultPasswordHash = await bcrypt.hash('password123', 10);

    await pool.query(
      `
      INSERT INTO users (id, email, name, role, mfa_enabled, phone_number, major, standing, bio, password_hash)
      VALUES ($1, $1, 'Nadhirah Michael-Ho', 'student', FALSE, '+13104087465', 'Computer Science', 'Undergraduate (Senior)', 'CSULB student building tools for the Beach community.', $2)
      ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        role = COALESCE(NULLIF(users.role, ''), EXCLUDED.role),
        password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash);
    `,
      [seedEmail, defaultPasswordHash]
    );

    await pool.query(
      `
      INSERT INTO campus_accounts (email, username, password, role)
      VALUES ($1, 'Nadhirah M.', $2, 'Student Buyer')
      ON CONFLICT (email) DO UPDATE SET
        role = COALESCE(NULLIF(campus_accounts.role, ''), EXCLUDED.role);
    `,
      [seedEmail, defaultPasswordHash]
    );

    await seedPrismaTables();

    console.log('✅ Database tables created and all default records seeded successfully!');
  } catch (err) {
    console.error('❌ Database auto-init error:', err);
  }
}
// ----------------------------------------------------
// PHASE 1: PERSISTENT SCHEDULE CRUD ENDPOINTS
// ----------------------------------------------------

app.get('/api/schedules', async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const result = await pool.query(
      `SELECT course_code as code, course_name as name, days, start_time as "startTime", end_time as "endTime", building, room, color 
       FROM user_schedules 
       WHERE user_id = $1 
       ORDER BY id DESC`,
      [userEmail]
    );
    return res.json(result.rows);
  } catch (err: any) {
    console.error('Fetch Schedules Error:', err);
    return res.status(500).json({ error: 'Failed to fetch user schedules.' });
  }
});

app.get('/api/schedules/my-schedule', async (req: any, res: any) => {
  const userEmail = getRequiredUserEmail(req);
  if (!userEmail) {
    return res.status(401).json({ error: 'Unauthorized: No token provided.' });
  }

  try {
    const result = await pool.query(
      `SELECT course_code as code, course_name as name, days, start_time as "startTime", end_time as "endTime", building, room, color 
       FROM user_schedules 
       WHERE user_id = $1 
       ORDER BY id DESC`,
      [userEmail]
    );
    return res.json({ courses: result.rows });
  } catch (err: any) {
    console.error('Fetch My Schedule Error:', err);
    return res.status(500).json({ error: 'Failed to fetch user schedule.' });
  }
});

const handleAddCourse = async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const c = req.body;
    const code = (c.code || c.course_code || '').trim();
    const name = c.name || c.course_name || code;
    const days = Array.isArray(c.days)
      ? c.days
      : typeof c.days === 'string'
      ? c.days.split(',').map((d: string) => d.trim())
      : ['Mon', 'Wed'];
    const startTime = c.startTime || c.start_time || '10:00 AM';
    const endTime = c.endTime || c.end_time || '11:15 AM';
    const building = c.building || 'ECS';
    const room = c.room || '100';

    if (!code) {
      return res.status(400).json({ error: 'Course code is required.' });
    }

    const existingRes = await pool.query(
      `SELECT color FROM user_schedules WHERE user_id = $1 AND TRIM(course_code) = $2`,
      [userEmail, code]
    );
    const existingColor = existingRes.rows[0]?.color;
    const color =
      c.color && c.color !== '#002B49'
        ? c.color
        : existingColor && existingColor !== '#002B49'
        ? existingColor
        : c.color || existingColor || '#002B49';

    await pool.query(
      `INSERT INTO user_schedules (user_id, course_code, course_name, days, start_time, end_time, building, room, color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (user_id, course_code) DO UPDATE SET 
         course_name = EXCLUDED.course_name,
         days = EXCLUDED.days,
         start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         building = EXCLUDED.building,
         room = EXCLUDED.room,
         color = CASE
           WHEN EXCLUDED.color IS NOT NULL AND EXCLUDED.color <> '#002B49' THEN EXCLUDED.color
           WHEN user_schedules.color IS NOT NULL AND user_schedules.color <> '#002B49' THEN user_schedules.color
           ELSE COALESCE(EXCLUDED.color, user_schedules.color, '#002B49')
         END`,
      [userEmail, code, name, days, startTime, endTime, building, room, color]
    );

    const updatedList = await pool.query(
      `SELECT course_code as code, course_name as name, days, start_time as "startTime", end_time as "endTime", building, room, color 
       FROM user_schedules 
       WHERE user_id = $1 
       ORDER BY id DESC`,
      [userEmail]
    );

    return res.json({ success: true, courses: updatedList.rows });
  } catch (err: any) {
    console.error('Add Schedule Error:', err);
    return res.status(500).json({ error: 'Failed to add course to database.' });
  }
};

// UC #3: search the course catalog (course → sections) before adding a class.
app.get('/api/v1/courses/catalog', async (req: any, res: any) => {
  const q = String(req.query.q || '').slice(0, 80);
  const subject = String(req.query.subject || '').slice(0, 10);
  let catalog = CATALOG;
  try {
    const cached = await pool.query(
      'SELECT course_code, course_name, days, start_time, end_time, building, room FROM cached_courses LIMIT 500'
    );
    catalog = mergeCachedCourses(CATALOG, cached.rows);
  } catch (err) {
    console.warn('Course catalog: cached_courses unavailable, using seeded catalog only.');
  }
  const subjects = Array.from(new Set(catalog.map((c) => c.subject))).sort();
  return res.json({ courses: searchCatalog(catalog, q, subject), subjects });
});

app.post('/api/schedules', handleAddCourse);
app.post('/api/schedules/add', handleAddCourse);

// Persist single-course color changes immediately to PostgreSQL
app.patch('/api/schedules/:code/color', async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const courseCode = decodeURIComponent(req.params.code).trim();
    const { color } = req.body || {};

    if (!courseCode || !color) {
      return res.status(400).json({ error: 'Course code and color are required.' });
    }

    await pool.query(
      `UPDATE user_schedules
       SET color = $1
       WHERE user_id = $2 AND TRIM(course_code) = $3`,
      [color, userEmail, courseCode]
    );

    return res.json({ success: true, code: courseCode, color });
  } catch (err: any) {
    console.error('Update Course Color Error:', err);
    return res.status(500).json({ error: 'Failed to update course color.' });
  }
});

app.post('/api/schedules/sync', async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const { courses, replaceAll } = req.body;

    if (!courses || !Array.isArray(courses)) {
      return res.status(400).json({ error: 'Invalid course payload.' });
    }

    const existingColorsRes = await pool.query(
      'SELECT course_code, color FROM user_schedules WHERE user_id = $1',
      [userEmail]
    );
    const existingColors: Record<string, string> = {};
    for (const row of existingColorsRes.rows) {
      if (row.course_code && row.color) {
        existingColors[row.course_code.trim()] = row.color;
      }
    }

    if (replaceAll === true || courses.length === 0) {
      await pool.query('DELETE FROM user_schedules WHERE user_id = $1', [userEmail]);
    }

    const seenCodes = new Set<string>();

    for (const c of courses) {
      const code = (c.code || c.course_code || '').trim();
      if (!code || seenCodes.has(code)) continue;
      seenCodes.add(code);

      const name = c.name || code;
      const days = Array.isArray(c.days)
        ? c.days
        : typeof c.days === 'string'
        ? c.days.split(',').map((d: string) => d.trim())
        : ['Mon', 'Wed'];
      const startTime = c.startTime || c.start_time || '10:00 AM';
      const endTime = c.endTime || c.end_time || '11:15 AM';
      const building = c.building || 'ECS';
      const room = c.room || '100';
      const incomingColor = c.color && c.color !== '#002B49' ? c.color : undefined;
      const color = incomingColor || existingColors[code] || c.color || '#002B49';

      await pool.query(
        `INSERT INTO user_schedules (user_id, course_code, course_name, days, start_time, end_time, building, room, color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id, course_code) DO UPDATE SET
           course_name = EXCLUDED.course_name,
           days = EXCLUDED.days,
           start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time,
           building = EXCLUDED.building,
           room = EXCLUDED.room,
           color = CASE
             WHEN EXCLUDED.color IS NOT NULL AND EXCLUDED.color <> '#002B49' THEN EXCLUDED.color
             WHEN user_schedules.color IS NOT NULL AND user_schedules.color <> '#002B49' THEN user_schedules.color
             ELSE COALESCE(EXCLUDED.color, user_schedules.color, '#002B49')
           END`,
        [userEmail, code, name, days, startTime, endTime, building, room, color]
      );
    }

    const updatedList = await pool.query(
      `SELECT course_code as code, course_name as name, days, start_time as "startTime", end_time as "endTime", building, room, color 
       FROM user_schedules 
       WHERE user_id = $1 
       ORDER BY id DESC`,
      [userEmail]
    );

    return res.json({ success: true, courses: updatedList.rows });
  } catch (err: any) {
    console.error('Sync Schedule Error:', err);
    return res.status(500).json({ error: 'Failed to save schedules to database.' });
  }
});

app.delete('/api/schedules/:code', async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const courseCode = decodeURIComponent(req.params.code);

    await pool.query('DELETE FROM user_schedules WHERE course_code = $1 AND user_id = $2', [
      courseCode,
      userEmail,
    ]);

    await pool.query(
      'DELETE FROM student_enrollments WHERE course_code = $1 AND student_identifier = $2',
      [courseCode, userEmail]
    );

    return res.json({ success: true, message: 'Course deleted successfully.' });
  } catch (err: any) {
    console.error('Delete Course Error:', err);
    return res.status(500).json({ error: 'Failed to delete course.' });
  }
});

app.use('/api/bus', busTrackerRouter);

// ----------------------------------------------------
// PHASE 1: CAMPUS ACCOUNTS, AUTH, 2FA/MFA & PROFILE
// ----------------------------------------------------

app.post('/api/v1/auth/register', async (req: any, res: any) => {
  try {
    const { email, username, password, role } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();
    const cleanUsername = (username || '').trim();

    if (!cleanEmail || !cleanUsername || !password) {
      return res.status(400).json({ error: 'Missing required registration fields.' });
    }

    // UC #1 step 4 + ext. 4a–4c: validate before creating anything.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Enter a valid email address.', field: 'email' });
    }
    const usernameProblem = checkUsername(cleanUsername);
    if (usernameProblem) {
      return res.status(400).json({ error: usernameProblem, field: 'username' });
    }
    const passwordProblem = checkPasswordStrength(password);
    if (passwordProblem) {
      return res.status(400).json({ error: passwordProblem, field: 'password' });
    }
    const emailTaken = await pool.query(
      `SELECT 1 FROM users WHERE LOWER(email) = $1
       UNION SELECT 1 FROM campus_accounts WHERE LOWER(email) = $1 LIMIT 1`,
      [cleanEmail]
    );
    if (emailTaken.rows.length > 0) {
      return res.status(400).json({ error: 'This email is already registered. Please sign in.', field: 'email' });
    }
    const usernameTaken = await pool.query(
      `SELECT 1 FROM campus_accounts WHERE LOWER(username) = LOWER($1) LIMIT 1`,
      [cleanUsername]
    );
    if (usernameTaken.rows.length > 0) {
      return res.status(400).json({ error: 'This username is already taken. Please choose another.', field: 'username' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const assignedRole = (role || 'Student Buyer').trim();

    const query = `
      INSERT INTO users (id, email, name, role, password_hash)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING email, name as username, role;
    `;
    const result = await pool.query(query, [
      cleanEmail,
      cleanEmail,
      cleanUsername,
      assignedRole,
      hashedPassword,
    ]);

    await pool.query(
      `INSERT INTO campus_accounts (email, username, password, role)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET username = EXCLUDED.username, role = EXCLUDED.role;`,
      [cleanEmail, cleanUsername, hashedPassword, assignedRole]
    );

    // UC #1 step 5: confirmation email (skipped when SMTP isn't configured; never blocks sign-up).
    let confirmationEmail: 'sent' | 'not_configured' | 'failed' = 'not_configured';
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      try {
        await sendAccountConfirmationEmail(cleanEmail, cleanUsername);
        confirmationEmail = 'sent';
      } catch (mailErr: any) {
        console.error('Account confirmation email failed:', mailErr?.message || mailErr);
        confirmationEmail = 'failed';
      }
    }

    return res.json({ success: true, account: result.rows[0], confirmationEmail });
  } catch (err: any) {
    console.error('Registration Error:', err);
    if (err.code === '23505') {
      return res.status(400).json({ error: 'This email is already registered. Please sign in.' });
    }
    return res.status(500).json({ error: err.message || 'Database registration error.' });
  }
});

app.put('/api/v1/auth/profile', async (req: any, res: any) => {
  try {
    const { email, username, role } = req.body;
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanRole = (role || '').trim();

    if (!cleanEmail || !cleanRole) {
      return res.status(400).json({ error: 'Both email and role are required.' });
    }

    await pool.query(
      `UPDATE users SET name = COALESCE($1, name), role = $2 WHERE LOWER(email) = LOWER($3);`,
      [username, cleanRole, cleanEmail]
    );

    const result = await pool.query(
      `UPDATE campus_accounts
       SET username = COALESCE($1, username), role = $2
       WHERE LOWER(email) = LOWER($3)
       RETURNING id, email, username, role;`,
      [username, cleanRole, cleanEmail]
    );

    const updated = result.rows[0] || { email: cleanEmail, username, role: cleanRole };
    return res.json({ success: true, account: updated });
  } catch (err: any) {
    console.error('Profile Update Error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

app.post('/api/auth/mfa/choose-method', async (req: any, res: any) => {
  try {
    const body = req.body || {};
    const method = body.method || 'email';
    const challenge = body.challenge || 'initial-app-challenge';

    if (method === 'email') {
      return res.status(200).json({ requires2FA: true, challenge });
    }
    if (method === 'sms') {
      return res.status(200).json({
        requiresSmsMfa: true,
        userId: 'nadhirah.michael-ho01@student.csulb.edu',
        maskedPhone: '(310) •••-7465',
      });
    }
    if (method === 'totp') {
      return res.status(200).json({ requiresMFA: true, challenge });
    }

    return res.status(400).json({ error: 'Invalid MFA method chosen.' });
  } catch (err: any) {
    console.error('MFA Choose Method Error:', err);
    return res.status(500).json({ error: err.message || 'Server error processing MFA method.' });
  }
});

app.post('/api/auth/send-email-otp', async (req: any, res: any) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email address is required.' });
  }

  if (!isValidCsulbEmail(email)) {
    return res.status(400).json({
      error: 'Please use a valid CSULB student email ending with @student.csulb.edu.',
    });
  }

  const otp = authService.generateAndStoreOtp(email);

  try {
    await transporter.sendMail({
      from: `"CSULB Resource Finder Security" <${process.env.EMAIL_USER}>`,
      replyTo: process.env.EMAIL_USER,
      to: email,
      subject: 'Your Login Verification Code',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F7F7F5; padding: 30px 0;">
          <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="background-color: #002B49; padding: 20px 24px; text-align: left;">
              <h2 style="color: #FFC72C; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">CSULB Security</h2>
            </div>
            <div style="padding: 28px 24px; color: #111827;">
              <p style="margin-top: 0; font-size: 15px; color: #4B5563;">Your login verification code is:</p>
              <div style="background: #F9FAFB; border: 1.5px solid #E5E7EB; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: 900; color: #D97706; letter-spacing: 6px; font-family: monospace;">${otp}</span>
              </div>
              <p style="font-size: 14px; color: #6B7280; margin-bottom: 24px;">This code expires in <strong>5 minutes</strong>.</p>
            </div>
          </div>
        </div>
      `,
    });

    return res.status(200).json({
      success: true,
      requires2FA: true,
      message: 'Verification code sent to your email.',
    });
  } catch (error: any) {
    console.error('Failed to send email OTP:', error);
    return res.status(500).json({ error: error.message || 'Failed to send verification email.' });
  }
});

app.post('/api/auth/mfa/send-sms', async (req: any, res: any) => {
  const { userId, phoneNumber } = req.body;
  const targetEmail =
    userId && userId.includes('@') ? userId : 'nadhirah.michael-ho01@student.csulb.edu';

  if (!isValidCsulbEmail(targetEmail)) {
    return res
      .status(400)
      .json({ error: 'Associated account must have a valid @student.csulb.edu email.' });
  }

  const otp = authService.generateAndStoreOtp(targetEmail);

  try {
    await transporter.sendMail({
      from: `"CSULB Resource Finder Security" <${process.env.EMAIL_USER}>`,
      replyTo: process.env.EMAIL_USER,
      to: targetEmail,
      subject: 'Your SMS Login Verification Code',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F7F7F5; padding: 30px 0;">
          <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="background-color: #002B49; padding: 20px 24px; text-align: left;">
              <h2 style="color: #FFC72C; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">CSULB Security</h2>
            </div>
            <div style="padding: 28px 24px; color: #111827;">
              <p style="margin-top: 0; font-size: 15px; color: #4B5563;">Your SMS code is:</p>
              <div style="background: #F9FAFB; border: 1.5px solid #E5E7EB; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: 900; color: #D97706; letter-spacing: 6px; font-family: monospace;">${otp}</span>
              </div>
              <p style="font-size: 14px; color: #6B7280; margin-bottom: 24px;">Expires in <strong>5 minutes</strong>.</p>
            </div>
          </div>
        </div>
      `,
    });

    const cleanPhone = phoneNumber || '3104087465';
    const masked = `(${cleanPhone.slice(0, 3)}) •••-${cleanPhone.slice(-4)}`;

    return res.status(200).json({
      success: true,
      requiresSmsMfa: true,
      userId: targetEmail,
      maskedPhone: masked,
    });
  } catch (error: any) {
    console.error('❌ Failed to send SMS-to-email OTP:', error);
    return res.status(500).json({ error: error.message || 'Failed to send verification code.' });
  }
});

app.post('/api/auth/mfa/verify-sms', (req: any, res: any) => {
  const { userId, code } = req.body;
  const targetEmail = userId || 'nadhirah.michael-ho01@student.csulb.edu';

  if (!targetEmail || !code) {
    return res
      .status(400)
      .json({ error: 'User identifier and verification code are required.' });
  }

  const result = authService.verifyOtp(targetEmail, code);

  if (!result.success) {
    return res.status(400).json({ error: result.message });
  }

  const token = jwt.sign(
    { email: targetEmail, id: targetEmail },
    process.env.JWT_SECRET || 'csulb-dev-secret-key-2026',
    { expiresIn: '7d' }
  );

  return res.status(200).json({
    success: true,
    message: 'Authentication complete. Welcome!',
    token,
    user: {
      email: targetEmail,
      name: 'Nadhirah Michael-Ho',
    },
  });
});

app.post('/api/auth/login', async (req: any, res: any) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  if (!isValidCsulbEmail(email)) {
    return res.status(400).json({
      error: 'Please use a valid CSULB student email ending with @student.csulb.edu.',
    });
  }

  try {
    const userResult = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [
      email.trim(),
    ]);

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const user = userResult.rows[0];
    const passwordColumn = user.password_hash !== undefined ? 'password_hash' : 'password';
    const storedPasswordHash = user[passwordColumn];

    if (!storedPasswordHash) {
      return res.status(400).json({
        error: 'No password set for this account. Please update your password in profile settings.',
      });
    }

    const isPasswordValid = await verifyPassword(password, storedPasswordHash);
    if (!isPasswordValid) {
      return res.status(401).json({ error: 'Incorrect password. Please try again.' });
    }

    const otp = authService.generateAndStoreOtp(email);

    const hasMailCredentials = Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
    if (process.env.NODE_ENV !== 'test' && hasMailCredentials) {
      await transporter.sendMail({
        from: `"CSULB Resource Finder Security" <${process.env.EMAIL_USER}>`,
        replyTo: process.env.EMAIL_USER,
        to: email,
        subject: 'Your Login Verification Code',
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F7F7F5; padding: 30px 0;">
            <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
              <div style="background-color: #002B49; padding: 20px 24px; text-align: left;">
                <h2 style="color: #FFC72C; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">CSULB Security</h2>
              </div>
              <div style="padding: 28px 24px; color: #111827;">
                <p style="margin-top: 0; font-size: 15px; color: #4B5563;">Your login verification code is:</p>
                <div style="background: #F9FAFB; border: 1.5px solid #E5E7EB; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
                  <span style="font-size: 32px; font-weight: 900; color: #D97706; letter-spacing: 6px; font-family: monospace;">${otp}</span>
                </div>
                <p style="font-size: 14px; color: #6B7280; margin-bottom: 24px;">This code expires in <strong>5 minutes</strong>.</p>
              </div>
            </div>
          </div>
        `,
      });
    }

    return res.status(200).json({
      requires2FA: true,
      message: 'Verification code sent to your email.',
    });
  } catch (error: any) {
    console.error('Login Error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error during login.' });
  }
});

const handleVerifyOtpUnified = async (req: any, res: any) => {
  const { email, otp, code } = req.body;
  const rawEmail = (email || req.body.userId || 'nadhirah.michael-ho01@student.csulb.edu')
    .toString()
    .trim()
    .toLowerCase();
  const targetOtp = String(otp || code || '').trim();

  if (!rawEmail || !targetOtp) {
    return res
      .status(400)
      .json({ error: 'Email/identifier and verification code are required.' });
  }

  let verified = false;
  let dbUser: any = null;

  try {
    const userResult = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1) OR id = $1',
      [rawEmail]
    );
    if (userResult.rows.length > 0) {
      dbUser = userResult.rows[0];
    }
  } catch (err) {
    console.error('User lookup error during OTP/TOTP verification:', err);
  }

  const emailOtpResult = authService.verifyOtp(rawEmail, targetOtp);
  if (emailOtpResult.success) {
    verified = true;
  } else if (dbUser?.mfa_secret) {
    try {
      const totpValid = speakeasy.totp.verify({
        secret: dbUser.mfa_secret,
        encoding: 'base32',
        token: targetOtp,
        window: 1,
      });
      if (totpValid) {
        verified = true;
      }
    } catch (err) {
      console.error('TOTP verification fallback error:', err);
    }
  }

  if (!verified) {
    return res
      .status(400)
      .json({ error: 'Invalid or expired verification code. Please try again.' });
  }

  let resolvedEmail = (dbUser?.email || rawEmail).trim().toLowerCase();
  let resolvedName =
    dbUser?.name ||
    (resolvedEmail === 'nadhirah.michael-ho01@student.csulb.edu'
      ? 'Nadhirah Michael-Ho'
      : resolvedEmail.split('@')[0]);
  let resolvedRole = (dbUser?.role || '').toString().trim();

  if (!resolvedRole) {
    try {
      const accResult = await pool.query(
        'SELECT email, username, role FROM campus_accounts WHERE LOWER(email) = LOWER($1)',
        [resolvedEmail]
      );
      if (accResult.rows.length > 0) {
        resolvedEmail = (accResult.rows[0].email || resolvedEmail).trim().toLowerCase();
        resolvedName = accResult.rows[0].username || resolvedName;
        resolvedRole = (accResult.rows[0].role || '').toString().trim();
      }
    } catch (err) {
      console.error('campus_accounts fallback error during verification:', err);
    }
  }

  if (!resolvedEmail || !resolvedRole) {
    return res.status(401).json({
      error: 'Authentication failed: account must have both an email address and a role.',
    });
  }

  const token = jwt.sign(
    { email: resolvedEmail, id: resolvedEmail, role: resolvedRole },
    process.env.JWT_SECRET || 'csulb-dev-secret-key-2026',
    { expiresIn: '7d' }
  );

  return res.status(200).json({
    success: true,
    message: 'Authentication complete. Welcome!',
    token,
    user: {
      email: resolvedEmail,
      name: resolvedName,
      role: resolvedRole,
    },
  });
};

app.post('/api/auth/verify-2fa', handleVerifyOtpUnified);
app.post('/api/v1/auth/verify-2fa', handleVerifyOtpUnified);
app.post('/api/auth/mfa/verify-login', handleVerifyOtpUnified);
app.post('/api/v1/auth/mfa/verify-login', handleVerifyOtpUnified);

app.post('/api/auth/resend-2fa', async (req: any, res: any) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required.' });
  }

  const otp = authService.generateAndStoreOtp(email);

  try {
    await transporter.sendMail({
      from: `"CSULB Resource Finder Security" <${process.env.EMAIL_USER}>`,
      replyTo: process.env.EMAIL_USER,
      to: email,
      subject: 'Your Login Verification Code',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F7F7F5; padding: 30px 0;">
          <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="background-color: #002B49; padding: 20px 24px; text-align: left;">
              <h2 style="color: #FFC72C; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">CSULB Security</h2>
            </div>
            <div style="padding: 28px 24px; color: #111827;">
              <p style="margin-top: 0; font-size: 15px; color: #4B5563;">Your login verification code is:</p>
              <div style="background: #F9FAFB; border: 1.5px solid #E5E7EB; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: 900; color: #D97706; letter-spacing: 6px; font-family: monospace;">${otp}</span>
              </div>
              <p style="font-size: 14px; color: #6B7280; margin-bottom: 24px;">This code expires in <strong>5 minutes</strong>.</p>
            </div>
          </div>
        </div>
      `,
    });

    return res.status(200).json({ message: 'New verification code sent successfully.' });
  } catch (error: any) {
    console.error('❌ Nodemailer Resend Error:', error);
    return res.status(500).json({ error: error.message || 'Failed to resend verification code.' });
  }
});

app.get('/api/v1/profile', async (req: any, res: any) => {
  try {
    const email = getUserEmailFromReq(req);
    const userResult = await pool.query('SELECT * FROM users WHERE id = $1 OR email = $1', [email]);

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    const user = userResult.rows[0];
    return res.json({
      name: user.name || '',
      email: user.email || user.id,
      major: user.major || 'Computer Science',
      standing: user.standing || 'Undergraduate (Senior)',
      bio: user.bio || 'CSULB student building tools for the Beach community.',
      phoneNumber: user.phone_number || '',
      profilePicture: user.profile_picture || '',
      githubUrl: user.github_url || '',
      linkedinUrl: user.linkedin_url || '',
    });
  } catch (err: any) {
    console.error('Fetch Profile Error:', err);
    return res.status(500).json({ error: 'Failed to fetch user profile.' });
  }
});

app.put('/api/v1/profile', async (req: any, res: any) => {
  try {
    const email = getUserEmailFromReq(req);
    const { name, major, standing, bio, phoneNumber, githubUrl, linkedinUrl } = req.body;

    await pool.query(
      `
      UPDATE users 
      SET name = COALESCE($1, name),
          major = COALESCE($2, major),
          standing = COALESCE($3, standing),
          bio = COALESCE($4, bio),
          phone_number = COALESCE($5, phone_number),
          github_url = COALESCE($6, github_url),
          linkedin_url = COALESCE($7, linkedin_url)
      WHERE id = $8 OR email = $8;
    `,
      [name, major, standing, bio, phoneNumber, githubUrl, linkedinUrl, email]
    );

    return res.json({ success: true, message: 'Profile updated successfully!' });
  } catch (err: any) {
    console.error('Update Profile Error:', err);
    return res.status(500).json({ error: 'Failed to update user profile.' });
  }
});

app.post('/api/v1/profile/avatar', upload.single('file'), async (req: any, res: any) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please upload a valid image file.' });
  }

  try {
    const email = getUserEmailFromReq(req);
    const b64 = Buffer.from(req.file.buffer).toString('base64');
    const mimeType = req.file.mimetype || 'image/jpeg';
    const dataUri = `data:${mimeType};base64,${b64}`;

    await pool.query(`UPDATE users SET profile_picture = $1 WHERE id = $2 OR email = $2;`, [
      dataUri,
      email,
    ]);

    return res.json({ success: true, profilePicture: dataUri });
  } catch (err: any) {
    console.error('Avatar Upload Error:', err);
    return res.status(500).json({ error: 'Failed to upload profile picture.' });
  }
});

// Secure SSO / Login Callback with Password Verification
const handleSecureLoginOrSSO = async (req: any, res: any) => {
  const rawEmail = (req.body?.email || '').toString().trim().toLowerCase();
  const password = req.body?.password;
  let resolvedDbName: string | undefined;

  // Fail closed: a token is only issued after a real account's password checks out.
  if (!rawEmail || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  try {
    const userResult = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
      [rawEmail]
    );
    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }

    const user = userResult.rows[0];
    resolvedDbName = user.name;
    const storedPasswordHash = user.password_hash ?? user.password;

    if (!storedPasswordHash || !(await verifyPassword(password, storedPasswordHash))) {
      return res.status(401).json({ error: 'Incorrect email or password.' });
    }
  } catch (err) {
    console.error('Password validation error during SSO/Login:', err);
    return res.status(500).json({ error: 'Unable to verify your password right now. Please try again.' });
  }

  req.body = {
    ...req.body,
    email: rawEmail,
    name: resolvedDbName || req.body?.name,
  };
  return SSOService.handleSSOCallback(req, res);
};

app.post('/api/auth/sso', handleSecureLoginOrSSO);
app.post('/api/auth/sso-login', handleSecureLoginOrSSO);
app.post('/api/v1/auth/sso', handleSecureLoginOrSSO);
app.post('/api/v1/auth/sso-login', handleSecureLoginOrSSO);

app.use('/api/auth/mfa', mfaRouter);
app.use('/api/v1/auth/mfa', mfaRouter);
app.use('/api/auth', authRouter);
app.use('/api/v1/auth', authRouter);

// ----------------------------------------------------
// PHASE 1: SCHEDULE PARSER ENDPOINTS (OCR & .ics)
// ----------------------------------------------------

// ---- OCR schedule parser: reads code, title, days, time and room for each class ----
type OcrWord = { text: string; x0: number; y0: number; x1: number; y1: number };

type OcrParsedClass = {
  code: string;
  name: string;
  days: string[];
  startTime: string;
  endTime: string;
  building: string;
  room: string;
  time_window: string;
  location: string;
};

const OCR_DAY_NAMES: Record<string, string> = {
  mo: 'Mon', tu: 'Tue', we: 'Wed', th: 'Thu', fr: 'Fri', sa: 'Sat', su: 'Sun',
};
const OCR_LABEL_RE = /^(days?|time|times|room|location|where|units?|instructor|section|status)\s*:?$/i;

function ocrWordsFromPage(page: any): OcrWord[] {
  const words: OcrWord[] = [];
  for (const block of page?.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        for (const w of line.words || []) {
          const text = String(w.text || '').trim();
          if (text) words.push({ text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 });
        }
      }
    }
  }
  return words;
}

function ocrFormatClock(h: number, m: number, ampm: string): string {
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ampm}`;
}

function ocrParseTime(text: string): { start: string; end: string } | null {
  const m = text.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?\s*[-–—]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (!m) return null;
  const sh = Number(m[1]), sm = Number(m[2] || 0), eh = Number(m[4]), em = Number(m[5] || 0);
  const endAmPm = m[6].toUpperCase();
  let startAmPm = (m[3] || endAmPm).toUpperCase();
  const toMin = (h: number, mm: number, ap: string) => ((h % 12) + (ap === 'PM' ? 12 : 0)) * 60 + mm;
  // "11:00-12:15PM": a start later than the end means the start is in the morning.
  if (!m[3] && toMin(sh, sm, startAmPm) > toMin(eh, em, endAmPm)) startAmPm = 'AM';
  if (sh < 1 || sh > 12 || eh < 1 || eh > 12 || sm > 59 || em > 59) return null;
  return { start: ocrFormatClock(sh, sm, startAmPm), end: ocrFormatClock(eh, em, endAmPm) };
}

function ocrParseDays(tokens: string[]): string[] {
  for (const t of tokens) {
    const clean = t.replace(/[^A-Za-z]/g, '');
    if (/^(Mo|Tu|We|Th|Fr|Sa|Su)+$/.test(clean)) {
      return (clean.match(/Mo|Tu|We|Th|Fr|Sa|Su/g) || []).map((d) => OCR_DAY_NAMES[d.toLowerCase()]);
    }
  }
  return [];
}

const OCR_ROOM_RE = /^([A-Z]{2,4}\d?)[-–](\d{2,4}[A-Z]?)$/;

function parseScheduleWords(words: OcrWord[]): OcrParsedClass[] {
  // 1. Find course codes: an all-caps subject (CECS, MATH, ENGR...) followed by a number like 491A.
  const anchors: { code: string; x0: number; y0: number; used: Set<number> }[] = [];
  const anchorWordIdx = new Set<number>();
  for (let i = 0; i < words.length - 1; i++) {
    const a = words[i], b = words[i + 1];
    const sameLine = Math.abs(a.y0 - b.y0) < (a.y1 - a.y0) * 0.6;
    if (sameLine && /^[A-Z]{2,4}$/.test(a.text) && /^\d{3}[A-Z]?$/.test(b.text)) {
      anchors.push({ code: `${a.text} ${b.text}`, x0: a.x0, y0: Math.min(a.y0, b.y0), used: new Set() });
      anchorWordIdx.add(i); anchorWordIdx.add(i + 1);
    }
  }
  if (anchors.length === 0) return [];

  // 2. Give every other word to the class card it sits in: the nearest code above it in its column.
  const cardWords: OcrWord[][] = anchors.map(() => []);
  words.forEach((w, i) => {
    if (anchorWordIdx.has(i)) return;
    const candidates = anchors
      .map((a, idx) => ({ a, idx }))
      .filter(({ a }) => a.x0 <= w.x0 + 40 && a.y0 <= w.y0 + 5);
    if (candidates.length === 0) return;
    const colX = Math.max(...candidates.map(({ a }) => a.x0));
    const inColumn = candidates.filter(({ a }) => Math.abs(a.x0 - colX) < 80);
    const best = inColumn.reduce((p, c) => (c.a.y0 > p.a.y0 ? c : p));
    cardWords[best.idx].push(w);
  });

  // 3. Read each card's lines.
  const results: OcrParsedClass[] = [];
  const seen = new Set<string>();
  anchors.forEach((anchor, idx) => {
    if (seen.has(anchor.code)) return;
    seen.add(anchor.code);

    const ws = cardWords[idx].sort((p, q) => p.y0 - q.y0 || p.x0 - q.x0);
    const lines: OcrWord[][] = [];
    for (const w of ws) {
      const last = lines[lines.length - 1];
      const h = w.y1 - w.y0;
      if (last && Math.abs(last[0].y0 - w.y0) < h * 0.6) last.push(w);
      else lines.push([w]);
    }
    lines.forEach((l) => l.sort((p, q) => p.x0 - q.x0));
    const lineTexts = lines.map((l) => l.map((w) => w.text));
    const allTokens = lineTexts.flat();
    const allText = lineTexts.map((t) => t.join(' ')).join('\n');

    const time = ocrParseTime(allText);
    const days = ocrParseDays(allTokens);
    const roomToken = allTokens.find((t) => OCR_ROOM_RE.test(t.replace(/[,.;]$/, '')));
    const roomMatch = roomToken ? roomToken.replace(/[,.;]$/, '').match(OCR_ROOM_RE) : null;

    // Title: the words before the first labelled line (Days:, Time:, Room:...),
    // leaving out anything that is a day, a time or a room.
    const titleWords: string[] = [];
    for (const tokens of lineTexts) {
      if (tokens.length && OCR_LABEL_RE.test(tokens[0])) break;
      for (const t of tokens) {
        if (OCR_ROOM_RE.test(t) || /\d{1,2}:\d{2}/.test(t) || ocrParseDays([t]).length) continue;
        titleWords.push(t);
      }
    }
    // OCR often reads the Roman numeral "I"/"II" at the end of a title as "|", "l" or "Il".
    if (titleWords.length > 1 && /^[Il1|]{1,3}$/.test(titleWords[titleWords.length - 1])) {
      titleWords[titleWords.length - 1] = titleWords[titleWords.length - 1].replace(/[l1|]/g, 'I');
    }
    let name = titleWords.join(' ').replace(/\s+\|\s+/g, ' I ').trim();
    if (!name) name = anchor.code;

    const building = roomMatch ? roomMatch[1] : 'TBA';
    const room = roomMatch ? roomMatch[2] : '';
    const startTime = time?.start || '09:30 AM';
    const endTime = time?.end || '10:45 AM';
    results.push({
      code: anchor.code,
      name,
      days: days.length ? days : ['Tue', 'Thu'],
      startTime,
      endTime,
      building,
      room,
      time_window: `${startTime} - ${endTime}`,
      location: room ? `${building} ${room}` : building,
    });
  });
  return results;
}

function parseScheduleFromOcrPage(page: any): OcrParsedClass[] {
  return parseScheduleWords(ocrWordsFromPage(page));
}

app.post('/api/v1/schedule/upload-image', upload.single('file'), async (req: any, res: any) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'Please upload a valid image file.' });
  }

  try {
    const worker = await createWorker('eng');
    // blocks: true returns each word's position, so the parser can tell which card
    // (or column) a title, day, time or room belongs to.
    const ret = await worker.recognize(req.file.buffer, {}, { text: true, blocks: true });
    await worker.terminate();

    const userEmail = getUserEmailFromReq(req);
    const parsedClasses: OcrParsedClass[] = parseScheduleFromOcrPage(ret.data);

    // "02:00 PM" -> "14:00" for the tables that store 24-hour times.
    const to24h = (clock: string) => {
      const m = clock.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
      if (!m) return clock;
      const h = (Number(m[1]) % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
      return `${String(h).padStart(2, '0')}:${m[2]}`;
    };

    for (const cls of parsedClasses) {
      const courseCode = cls.code;

      try {
        await pool.query(
          `
          INSERT INTO user_schedules (user_id, course_code, course_name, days, start_time, end_time, building, room, time_window, location)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
          ON CONFLICT (user_id, course_code) DO UPDATE SET
            course_name = EXCLUDED.course_name,
            days = EXCLUDED.days,
            start_time = EXCLUDED.start_time,
            end_time = EXCLUDED.end_time,
            building = EXCLUDED.building,
            room = EXCLUDED.room,
            time_window = EXCLUDED.time_window,
            location = EXCLUDED.location
        `,
          [
            userEmail,
            courseCode,
            cls.name,
            cls.days,
            cls.startTime,
            cls.endTime,
            cls.building,
            cls.room,
            cls.time_window,
            cls.location,
          ]
        );
      } catch (dbErr) {
        console.log('Error syncing OCR course to user_schedules:', dbErr);
      }

      try {
        await pool.query(
          `
          INSERT INTO cached_courses (course_code, course_name, days, start_time, end_time, building, room)
          VALUES ($1, $2, $3, $4, $5, $6, $7)
          ON CONFLICT (course_code) DO UPDATE SET
            course_name = EXCLUDED.course_name;
        `,
          [courseCode, cls.name, cls.days, to24h(cls.startTime), to24h(cls.endTime), cls.building, cls.room]
        );
      } catch {}

      try {
        await pool.query(
          `
          INSERT INTO student_enrollments (student_identifier, course_code, course_name, days, start_time, end_time, building, room)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (student_identifier, course_code)
          DO UPDATE SET course_name = EXCLUDED.course_name, days = EXCLUDED.days,
            start_time = EXCLUDED.start_time, end_time = EXCLUDED.end_time,
            building = EXCLUDED.building, room = EXCLUDED.room;
        `,
          [userEmail, courseCode, cls.name, cls.days, to24h(cls.startTime), to24h(cls.endTime), cls.building, cls.room]
        );
      } catch {}
    }

    if (parsedClasses.length === 0) {
      return res
        .status(422)
        .json({ detail: 'No valid course schedules could be detected in this image.' });
    }

    return res.json(parsedClasses);
  } catch (err: any) {
    console.error('OCR Processing Error:', err);
    return res.status(500).json({ detail: 'Failed to process schedule image via OCR.' });
  }
});

app.post('/api/v1/schedule/upload-ics', upload.single('file'), async (req: any, res: any) => {
  if (!req.file) {
    return res.status(400).json({ detail: 'Please upload a valid .ics file.' });
  }

  try {
    const fileContent = req.file.buffer.toString('utf8');
    const lines = fileContent.split(/\r?\n/);

    const parsedClasses = [];
    const seen = new Set();
    let currentEvent: any = null;
    const userEmail = getUserEmailFromReq(req);

    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed === 'BEGIN:VEVENT') {
        currentEvent = {};
      } else if (trimmed === 'END:VEVENT' && currentEvent) {
        if (currentEvent.summary && currentEvent.dtstart) {
          const summary = currentEvent.summary;
          const locationVal = currentEvent.location || 'On Campus';

          const startStr = currentEvent.dtstart;
          const year = parseInt(startStr.substring(0, 4), 10) || 2026;
          const rawMonthIndex = parseInt(startStr.substring(4, 6), 10) - 1;
          const month = Number.isNaN(rawMonthIndex) ? 9 : rawMonthIndex;
          const day = parseInt(startStr.substring(6, 8), 10) || 20;
          const hour = parseInt(startStr.substring(9, 11) || '0', 10);
          const minute = parseInt(startStr.substring(11, 13) || '0', 10);

          const startDate = new Date(year, month, day, hour, minute);
          const startTimeStr = startDate.toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          });

          let endTimeStr = '10:45 AM';
          if (currentEvent.dtend) {
            const endStr = currentEvent.dtend;
            const endH = parseInt(endStr.substring(9, 11) || '0', 10);
            const endM = parseInt(endStr.substring(11, 13) || '0', 10);
            const endDate = new Date(year, month, day, endH, endM);
            endTimeStr = endDate.toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit',
              hour12: true,
            });
          }

          let daysArr = [startDate.toLocaleDateString('en-US', { weekday: 'short' })];
          if (currentEvent.rrule && currentEvent.rrule.includes('BYDAY=')) {
            const rruleMatch = currentEvent.rrule.match(/BYDAY=([A-Z,]+)/);
            if (rruleMatch && rruleMatch[1]) {
              const dayMap: Record<string, string> = {
                MO: 'Mon',
                TU: 'Tue',
                WE: 'Wed',
                TH: 'Thu',
                FR: 'Fri',
                SA: 'Sat',
                SU: 'Sun',
              };
              daysArr = rruleMatch[1]
                .split(',')
                .map((d: string) => dayMap[d.trim()] || d.trim());
            }
          }

          if (summary && !seen.has(summary)) {
            seen.add(summary);
            const timeWin = `${startTimeStr} - ${endTimeStr}`;
            parsedClasses.push({
              code: summary,
              name: summary,
              days: daysArr,
              startTime: startTimeStr,
              endTime: endTimeStr,
              building: locationVal,
              room: 'Room 101',
              time_window: timeWin,
              location: locationVal,
            });

            try {
              await pool.query(
                `
                INSERT INTO user_schedules (user_id, course_code, course_name, days, start_time, end_time, building, room, time_window, location)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                ON CONFLICT (user_id, course_code) DO UPDATE SET
                  course_name = EXCLUDED.course_name,
                  days = EXCLUDED.days,
                  start_time = EXCLUDED.start_time,
                  end_time = EXCLUDED.end_time,
                  building = EXCLUDED.building,
                  room = EXCLUDED.room,
                  time_window = EXCLUDED.time_window,
                  location = EXCLUDED.location
              `,
                [
                  userEmail,
                  summary,
                  summary,
                  daysArr,
                  startTimeStr,
                  endTimeStr,
                  locationVal,
                  'Room 101',
                  timeWin,
                  locationVal,
                ]
              );
            } catch (dbErr) {
              console.log('Error syncing .ics course to user_schedules:', dbErr);
            }

            try {
              await pool.query(
                `
                INSERT INTO cached_courses (course_code, course_name, days, start_time, end_time, building, room)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (course_code) DO UPDATE SET 
                  course_name = EXCLUDED.course_name;
              `,
                [summary, summary, daysArr, startTimeStr, endTimeStr, locationVal, 'Room 101']
              );
            } catch {}

            try {
              await pool.query(
                `
                INSERT INTO student_enrollments (student_identifier, course_code, course_name, days, start_time, end_time, building, room)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                ON CONFLICT (student_identifier, course_code) 
                DO UPDATE SET course_name = EXCLUDED.course_name;
              `,
                [userEmail, summary, summary, daysArr, startTimeStr, endTimeStr, locationVal, 'Room 101']
              );
            } catch {}
          }
        }
        currentEvent = null;
      } else if (currentEvent) {
        const colonIdx = line.indexOf(':');
        if (colonIdx !== -1) {
          const key = line.substring(0, colonIdx).split(';')[0].trim().toLowerCase();
          const val = line.substring(colonIdx + 1).trim();
          currentEvent[key] = val;
        }
      }
    }

    if (parsedClasses.length === 0) {
      return res
        .status(422)
        .json({ detail: 'No valid calendar events could be parsed from this .ics file.' });
    }

    return res.json(parsedClasses);
  } catch (err: any) {
    console.error('.ics Parsing Error:', err);
    return res.status(500).json({ detail: 'Failed to process .ics calendar file.' });
  }
});

app.post('/api/auth/change-password', async (req: any, res: any) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No authorization token provided.' });
    }

    const token = authHeader.split(' ')[1];
    const JWT_SECRET = process.env.JWT_SECRET || 'csulb-dev-secret-key-2026';

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      return res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }

    const userEmail = decoded.email || decoded.userId || (decoded.user && decoded.user.email);
    const userId = decoded.id || decoded.userId || (decoded.user && decoded.user.id);
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required.' });
    }

    let userResult;
    if (userEmail) {
      userResult = await pool.query('SELECT * FROM users WHERE email = $1', [userEmail]);
    } else if (userId) {
      userResult = await pool.query('SELECT * FROM users WHERE id = $1', [userId]);
    } else {
      return res.status(400).json({ error: 'Token payload missing user identifier.' });
    }

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User account not found in database.' });
    }

    const user = userResult.rows[0];
    const passwordColumn =
      user.password_hash !== undefined
        ? 'password_hash'
        : user.password !== undefined
        ? 'password'
        : user.passwordHash !== undefined
        ? 'passwordHash'
        : user.passwd !== undefined
        ? 'passwd'
        : 'password_hash';

    const storedPasswordHash = user[passwordColumn];

    if (storedPasswordHash) {
      const isPasswordValid = await verifyPassword(currentPassword, storedPasswordHash);
      if (!isPasswordValid) {
        return res.status(400).json({ error: 'Incorrect current password.' });
      }
    }

    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    if (userEmail) {
      await pool.query(`UPDATE users SET ${passwordColumn} = $1 WHERE email = $2`, [
        newPasswordHash,
        userEmail,
      ]);
    } else {
      await pool.query(`UPDATE users SET ${passwordColumn} = $1 WHERE id = $2`, [
        newPasswordHash,
        userId,
      ]);
    }

    console.log('✅ Password successfully updated for:', userEmail || userId);
    return res.json({ success: true, message: 'Password updated successfully!' });
  } catch (err: any) {
    console.error('💥 Error in /change-password:', err);
    return res.status(500).json({ error: `Internal server error: ${err.message}` });
  }
});

app.post('/api/auth/forgot-password', async (req: any, res: any) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Student email address is required.' });
  }

  if (!isValidCsulbEmail(email)) {
    return res.status(400).json({ error: 'Please enter a valid @student.csulb.edu email.' });
  }

  try {
    const userResult = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'No account found with this email address.' });
    }

    const otp = authService.generateAndStoreOtp(email);

    await transporter.sendMail({
      from: `"CSULB Resource Finder Security" <${process.env.EMAIL_USER}>`,
      replyTo: process.env.EMAIL_USER,
      to: email,
      subject: 'Password Reset Verification Code',
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #F7F7F5; padding: 30px 0;">
          <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
            <div style="background-color: #002B49; padding: 20px 24px; text-align: left;">
              <h2 style="color: #FFC72C; margin: 0; font-size: 20px; font-weight: 800; letter-spacing: -0.5px;">CSULB Password Reset</h2>
            </div>
            <div style="padding: 28px 24px; color: #111827;">
              <p style="margin-top: 0; font-size: 15px; color: #4B5563;">Use the verification code below to reset your password:</p>
              <div style="background: #F9FAFB; border: 1.5px solid #E5E7EB; border-radius: 12px; padding: 18px; text-align: center; margin: 20px 0;">
                <span style="font-size: 32px; font-weight: 900; color: #D97706; letter-spacing: 6px; font-family: monospace;">${otp}</span>
              </div>
              <p style="font-size: 14px; color: #6B7280; margin-bottom: 0;">This code expires in <strong>5 minutes</strong>.</p>
            </div>
          </div>
        </div>
      `,
    });

    console.log(`✅ Password reset code ${otp} sent to: ${email}`);
    return res.status(200).json({ success: true, message: 'Reset code sent to your CSULB email.' });
  } catch (err: any) {
    console.error('Forgot Password Error:', err);
    return res.status(500).json({ error: 'Failed to send password reset code.' });
  }
});

app.post('/api/auth/reset-password', async (req: any, res: any) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res
      .status(400)
      .json({ error: 'Email, verification code, and new password are required.' });
  }

  const verification = authService.verifyOtp(email, otp);
  if (!verification.success) {
    return res.status(400).json({ error: verification.message || 'Invalid or expired reset code.' });
  }

  try {
    const newPasswordHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = $1 WHERE email = $2', [
      newPasswordHash,
      email,
    ]);

    console.log(`✅ Password successfully reset via OTP for: ${email}`);
    return res
      .status(200)
      .json({ success: true, message: 'Password has been reset! You can now log in.' });
  } catch (err: any) {
    console.error('Reset Password DB Error:', err);
    return res.status(500).json({ error: 'Failed to update password in database.' });
  }
});

// ----------------------------------------------------
// PHASE 2: MARKETPLACE, CHATS, REWARDS, EVENTS & SOCKET.IO
// ----------------------------------------------------

const ALLOWED_MARKETPLACE_ROLES = new Set([
  'student',
  'buyer',
  'seller',
  'admin',
  'Student Buyer',
  'Campus Seller',
  'Faculty / Admin',
]);

const ALLOWED_MARKETPLACE_ROLES_LOWER = new Set(
  Array.from(ALLOWED_MARKETPLACE_ROLES).map((r) => r.toLowerCase())
);

function extractEmailAndRole(req: any) {
  const email = (
    req.headers['x-user-email'] ||
    req.body?.userEmail ||
    req.body?.email ||
    req.query?.email ||
    ''
  )
    .toString()
    .trim()
    .toLowerCase();

  const role = (
    req.headers['x-user-role'] ||
    req.body?.userRole ||
    req.body?.role ||
    req.query?.role ||
    ''
  )
    .toString()
    .trim();

  return { email, role };
}

interface AuthorizeOptions {
  allowedRoles?: string[] | Set<string>;
  allowedEmails?: string[];
}

export function authorizeMarketplaceUser(options: AuthorizeOptions = {}) {
  const rawAllowedRoles = options.allowedRoles
    ? Array.from(options.allowedRoles).map((r) => String(r).trim().toLowerCase())
    : Array.from(ALLOWED_MARKETPLACE_ROLES_LOWER);
  const allowedEmails = (options.allowedEmails || []).map((e) => e.toLowerCase());

  return async (req: any, res: any, next: any) => {
    try {
      let { email, role } = extractEmailAndRole(req);

      const authHeader = req.headers['authorization'];
      const token =
        authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
      if (token) {
        try {
          const decoded: any = jwt.verify(
            token,
            process.env.JWT_SECRET || 'csulb-dev-secret-key-2026'
          );
          if (!email && decoded?.email) email = String(decoded.email).trim().toLowerCase();
          if (!role && decoded?.role) role = String(decoded.role).trim();
        } catch {
          return res.status(401).json({ error: 'Unauthorized: Invalid or expired token.' });
        }
      }

      if (email && !role) {
        const resolved = await resolveUserEmailAndRole(email);
        if (resolved.role) role = resolved.role;
      }

      if (!email || !role) {
        return res.status(401).json({
          error:
            'Authentication required: both a logged-in email address and a role are required.',
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Invalid email address format.' });
      }

      const normalizedRole = role.toLowerCase();
      if (
        !ALLOWED_MARKETPLACE_ROLES_LOWER.has(normalizedRole) ||
        !rawAllowedRoles.includes(normalizedRole)
      ) {
        return res.status(403).json({
          error: `Forbidden: role "${role}" is not permitted to access marketplace or chat features.`,
        });
      }

      if (allowedEmails.length > 0 && !allowedEmails.includes(email)) {
        return res.status(403).json({
          error: 'Forbidden: Your email is not authorized for this resource.',
        });
      }

      req.marketplaceUser = { email, role };
      req.authUser = { email, role: normalizedRole };
      return next();
    } catch (err) {
      console.error('Authorization Middleware Error:', err);
      return res
        .status(500)
        .json({ error: 'Internal server error during authorization.' });
    }
  };
}

io.use((socket, next) => {
  const email = (socket.handshake.auth?.email || '').toString().trim().toLowerCase();
  const role = (socket.handshake.auth?.role || '').toString().trim();

  if (!email || !role) {
    return next(new Error('Unauthorized: both email and role are required for chat.'));
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return next(new Error('Unauthorized: invalid email address format.'));
  }
  if (!ALLOWED_MARKETPLACE_ROLES_LOWER.has(role.toLowerCase())) {
    return next(new Error(`Forbidden: role "${role}" is not permitted for chat.`));
  }

  socket.data.user = { email, role };
  next();
});

app.get('/api/marketplace', (req, res) => {
  const category = req.query.category as string;
  res.json(marketplace.getPosts(category));
});

app.post(
  '/api/marketplace',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  (req, res) => {
    const newPost = marketplace.createPost(req.body);
    rewards.awardPoints(req.body.sellerId || 'current_user', 20, 'Posted marketplace item');
    res.status(201).json(newPost);
  }
);

const handleGetListings = async (_req: any, res: any) => {
  try {
    const prismaItems = await prisma.marketplaceItem.findMany({
      orderBy: { createdAt: 'desc' },
    });

    const userIds = Array.from(new Set(prismaItems.map((i) => i.sellerId).filter(Boolean)));
    const prismaUsers = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, email: true },
        })
      : [];

    const emailByUserId = new Map<string, string>();
    for (const u of prismaUsers) {
      if (u.email) emailByUserId.set(u.id, u.email);
    }

    const pgUsers = await pool.query(`SELECT id, email FROM users`);
    for (const row of pgUsers.rows) {
      if (row.id && row.email && !emailByUserId.has(row.id)) {
        emailByUserId.set(row.id, row.email);
      }
    }

    const formattedPrisma = prismaItems.map((item) => {
      const resolvedSellerEmail = emailByUserId.get(item.sellerId) || item.sellerId;
      return {
        ...item,
        id: item.id,
        source: 'prisma',
        seller_email: resolvedSellerEmail,
        sellerEmail: resolvedSellerEmail,
        image_data: item.imageUrl,
        created_at: item.createdAt,
      };
    });

    const legacyRes = await pool.query(
      `SELECT id, seller_email, title, description, price, image_data, created_at
       FROM marketplace_listings
       ORDER BY created_at DESC, id DESC`
    );

    const existingKeys = new Set(
      formattedPrisma.map(
        (i) => `${String(i.title).trim().toLowerCase()}|${Number(i.price).toFixed(2)}`
      )
    );

    const formattedLegacy = legacyRes.rows
      .filter((row) => {
        const key = `${String(row.title).trim().toLowerCase()}|${Number(row.price).toFixed(2)}`;
        return !existingKeys.has(key);
      })
      .map((row) => ({
        id: row.id,
        legacyId: row.id,
        source: 'legacy',
        sellerId: row.seller_email,
        seller_email: row.seller_email,
        title: row.title,
        description: row.description || '',
        price: Number(row.price),
        category: 'General',
        imageUrl: row.image_data || '',
        image_data: row.image_data || '',
        status: 'ACTIVE',
        createdAt: row.created_at,
        created_at: row.created_at,
      }));

    res.json([...formattedPrisma, ...formattedLegacy]);
  } catch (err: any) {
    console.error('Fetch Listings Error:', err);
    res.status(500).json({ error: 'Failed to retrieve marketplace listings.' });
  }
};

const handleCreateListing = async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req);
    const {
      title,
      description,
      price,
      category,
      safeMeetupZoneId,
      imageUrl,
      image_data,
      status,
    } = req.body || {};

    if (!title || price === undefined || price === null || price === '') {
      return res.status(400).json({ error: 'Title and price are required.' });
    }

    const numericPrice = Number(price);
    if (Number.isNaN(numericPrice)) {
      return res.status(400).json({ error: 'Price must be a valid number.' });
    }

    const sellerUser = await prisma.user.upsert({
      where: { email: userEmail },
      update: {},
      create: {
        id: userEmail,
        email: userEmail,
        name: userEmail.split('@')[0],
        points: 0,
        badges: [],
      },
    });

    let resolvedZoneId = safeMeetupZoneId ? String(safeMeetupZoneId).trim() : '';
    if (resolvedZoneId) {
      const zoneById = await prisma.safeMeetupZone.findUnique({
        where: { id: resolvedZoneId },
      });
      if (!zoneById) {
        const zoneByName = await prisma.safeMeetupZone.findFirst({
          where: { zoneName: resolvedZoneId },
        });
        resolvedZoneId = zoneByName?.id || '';
      }
    }

    if (!resolvedZoneId) {
      const defaultZone = await prisma.safeMeetupZone.upsert({
        where: { zoneName: 'University Library Lobby' },
        update: {},
        create: {
          zoneName: 'University Library Lobby',
          description: 'Well-lit main campus meetup spot near Student Union',
        },
      });
      resolvedZoneId = defaultZone.id;
    }

    let resolvedImageUrl = '';
    if (req.file) {
      const b64 = Buffer.from(req.file.buffer).toString('base64');
      const mimeType = req.file.mimetype || 'image/jpeg';
      resolvedImageUrl = `data:${mimeType};base64,${b64}`;
    } else if (typeof imageUrl === 'string' && imageUrl.trim()) {
      resolvedImageUrl = imageUrl.trim();
    } else if (typeof image_data === 'string' && image_data.trim()) {
      resolvedImageUrl = image_data.trim();
    }

    const normalizedStatus = ['ACTIVE', 'PENDING', 'SOLD'].includes(String(status || '').toUpperCase())
      ? String(status).toUpperCase()
      : 'ACTIVE';

    const createdItem = await prisma.marketplaceItem.create({
      data: {
        sellerId: sellerUser.id,
        title: String(title).trim(),
        description: description ? String(description).trim() : '',
        price: numericPrice,
        category: category ? String(category).trim() : 'General',
        imageUrl: resolvedImageUrl,
        safeMeetupZoneId: resolvedZoneId,
        status: normalizedStatus as any,
      },
    });

    await pool.query(
      `INSERT INTO marketplace_listings (seller_email, title, description, price, image_data)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        userEmail,
        String(title).trim(),
        description ? String(description).trim() : '',
        numericPrice,
        resolvedImageUrl || null,
      ]
    );

    rewards.awardPoints(userEmail, 20, 'Posted marketplace item with photo');

    res.status(201).json({
      success: true,
      message: 'Listing created successfully!',
      listing: {
        ...createdItem,
        seller_email: userEmail,
        image_data: createdItem.imageUrl,
        created_at: createdItem.createdAt,
      },
    });
  } catch (err: any) {
    console.error('Create Listing Error:', err);
    res.status(500).json({ error: 'Failed to create marketplace listing.' });
  }
};

const SELLER_ID_ALIASES: Record<string, string[]> = {
  'nadhirah.michael-ho01@student.csulb.edu': [
    'nadhirah.michael-ho01@student.csulb.edu',
    'ff47816c-a6e9-46af-a1ee-dbeb7890deb9',
  ],
};

function canModifyListing(
  sellerId: string | null | undefined,
  userEmail: string,
  role?: string
): boolean {
  if (String(role || '').trim().toLowerCase() === 'admin') return true;
  const owner = String(sellerId || '').trim().toLowerCase();
  const requester = String(userEmail || '').trim().toLowerCase();
  if (!owner || !requester) return false;
  if (owner === requester) return true;
  return (SELLER_ID_ALIASES[requester] || []).includes(owner);
}

// New listings store the seller's user ID (a UUID), not their email. Look that user up so
// any seller, not only the accounts listed in SELLER_ID_ALIASES, can edit or delete
// listings they created.
async function canModifyMarketplaceItem(
  sellerId: string | null | undefined,
  userEmail: string,
  role?: string
): Promise<boolean> {
  if (canModifyListing(sellerId, userEmail, role)) return true;
  const owner = String(sellerId || '').trim();
  const requester = String(userEmail || '').trim().toLowerCase();
  if (!owner || !requester) return false;
  try {
    const sellerUser = await prisma.user.findUnique({ where: { id: owner } });
    return String(sellerUser?.email || '').trim().toLowerCase() === requester;
  } catch {
    return false;
  }
}

const handleUpdateListing = async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req).trim().toLowerCase();
    const rawId = String(req.params.id || '').trim();
    const { title, description, price, category, safeMeetupZoneId, status } = req.body || {};

    if (!rawId) {
      return res.status(400).json({ error: 'Invalid listing ID.' });
    }

    const existing = await prisma.marketplaceItem.findUnique({
      where: { id: rawId },
    });

    if (!existing) {
      // Older listings exist only in the legacy marketplace_listings table.
      const legacy = /^\d+$/.test(rawId)
        ? (await pool.query(`SELECT * FROM marketplace_listings WHERE id = $1`, [Number(rawId)])).rows[0]
        : undefined;
      if (!legacy) {
        return res.status(404).json({ error: 'Listing not found.' });
      }
      if (!canModifyListing(legacy.seller_email, userEmail, req.authUser?.role)) {
        return res.status(403).json({ error: 'Forbidden: Only the seller can edit this listing.' });
      }
      const legacyPrice =
        price !== undefined && price !== null && price !== '' ? Number(price) : undefined;
      if (legacyPrice !== undefined && Number.isNaN(legacyPrice)) {
        return res.status(400).json({ error: 'Price must be a valid number.' });
      }
      const updatedLegacy = await pool.query(
        `UPDATE marketplace_listings
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             price = COALESCE($3, price)
         WHERE id = $4
         RETURNING *`,
        [
          typeof title === 'string' && title.trim() ? title.trim() : null,
          typeof description === 'string' ? description : null,
          legacyPrice ?? null,
          Number(rawId),
        ]
      );
      const row = updatedLegacy.rows[0];
      return res.json({
        success: true,
        listing: {
          id: row.id,
          legacyId: row.id,
          source: 'legacy',
          sellerId: row.seller_email,
          seller_email: row.seller_email,
          title: row.title,
          description: row.description || '',
          price: Number(row.price),
          image_data: row.image_data || '',
          imageUrl: row.image_data || '',
          ...(status ? { status: String(status).toUpperCase() } : {}),
          created_at: row.created_at,
        },
      });
    }

    if (!(await canModifyMarketplaceItem(existing.sellerId, userEmail, req.authUser?.role))) {
      return res.status(403).json({ error: 'Forbidden: Only the seller can edit this listing.' });
    }

    const parsedPrice =
      price !== undefined && price !== null && price !== '' ? Number(price) : undefined;
    if (parsedPrice !== undefined && Number.isNaN(parsedPrice)) {
      return res.status(400).json({ error: 'Price must be a valid number.' });
    }

    const cleanedTitle =
      typeof title === 'string' && title.trim().length > 0 ? title.trim() : undefined;
    const cleanedDescription = typeof description === 'string' ? description : undefined;
    const cleanedCategory =
      typeof category === 'string' && category.trim().length > 0 ? category.trim() : undefined;

    let resolvedZoneId: string | undefined;
    if (safeMeetupZoneId !== undefined && safeMeetupZoneId !== null && String(safeMeetupZoneId).trim()) {
      const zoneInput = String(safeMeetupZoneId).trim();
      const zoneById = await prisma.safeMeetupZone.findUnique({ where: { id: zoneInput } });
      if (zoneById) {
        resolvedZoneId = zoneById.id;
      } else {
        const zoneByName = await prisma.safeMeetupZone.findFirst({ where: { zoneName: zoneInput } });
        if (zoneByName) resolvedZoneId = zoneByName.id;
      }
    }

    const normalizedStatus =
      status && ['ACTIVE', 'PENDING', 'SOLD'].includes(String(status).toUpperCase())
        ? (String(status).toUpperCase() as any)
        : undefined;

    const updatedItem = await prisma.marketplaceItem.update({
      where: { id: rawId },
      data: {
        ...(cleanedTitle !== undefined ? { title: cleanedTitle } : {}),
        ...(cleanedDescription !== undefined ? { description: cleanedDescription } : {}),
        ...(parsedPrice !== undefined ? { price: parsedPrice } : {}),
        ...(cleanedCategory !== undefined ? { category: cleanedCategory } : {}),
        ...(resolvedZoneId !== undefined ? { safeMeetupZoneId: resolvedZoneId } : {}),
        ...(normalizedStatus !== undefined ? { status: normalizedStatus } : {}),
      },
    });

    // Every new listing is also written to the legacy marketplace_listings table.
    // Update that copy too; otherwise the old title/price shows up again as a second listing.
    await pool.query(
      `UPDATE marketplace_listings
       SET title = $1, description = $2, price = $3
       WHERE LOWER(TRIM(title)) = LOWER(TRIM($4)) AND price = ROUND($5::numeric, 2)`,
      [updatedItem.title, updatedItem.description || '', updatedItem.price, existing.title, existing.price]
    );

    // sellerId is a user ID; send back the seller's email like the listings list does,
    // so the page still recognises the seller after an edit or status change.
    const sellerAccount = await prisma.user
      .findUnique({ where: { id: updatedItem.sellerId } })
      .catch(() => null);
    const sellerEmail = sellerAccount?.email || updatedItem.sellerId;

    return res.json({
      success: true,
      listing: {
        ...updatedItem,
        seller_email: sellerEmail,
        sellerEmail,
        image_data: updatedItem.imageUrl,
        created_at: updatedItem.createdAt,
      },
    });
  } catch (err: any) {
    console.error('Update Listing Error:', err);
    return res.status(500).json({ error: 'Failed to update marketplace listing.' });
  }
};

const handleDeleteListing = async (req: any, res: any) => {
  try {
    const userEmail = getUserEmailFromReq(req).trim().toLowerCase();
    const rawId = String(req.params.id || '').trim();

    if (!rawId) {
      return res.status(400).json({ error: 'Invalid listing ID.' });
    }

    const existing = await prisma.marketplaceItem.findUnique({
      where: { id: rawId },
    });

    if (!existing) {
      // Older listings exist only in the legacy marketplace_listings table.
      const legacy = /^\d+$/.test(rawId)
        ? (await pool.query(`SELECT * FROM marketplace_listings WHERE id = $1`, [Number(rawId)])).rows[0]
        : undefined;
      if (!legacy) {
        return res.status(404).json({ error: 'Listing not found.' });
      }
      if (!canModifyListing(legacy.seller_email, userEmail, req.authUser?.role)) {
        return res.status(403).json({ error: 'Forbidden: Only the seller can delete this listing.' });
      }
      await pool.query(`DELETE FROM marketplace_listings WHERE id = $1`, [Number(rawId)]);
      return res.json({ success: true, message: 'Listing deleted successfully.' });
    }

    if (!(await canModifyMarketplaceItem(existing.sellerId, userEmail, req.authUser?.role))) {
      return res.status(403).json({ error: 'Forbidden: Only the seller can delete this listing.' });
    }

    await prisma.message.deleteMany({ where: { listingId: rawId } });
    await prisma.marketplaceItem.delete({ where: { id: rawId } });

    // Remove the legacy copy as well, or the deleted listing reappears on the next load.
    await pool.query(
      `DELETE FROM marketplace_listings WHERE LOWER(TRIM(title)) = LOWER(TRIM($1)) AND price = ROUND($2::numeric, 2)`,
      [existing.title, existing.price]
    );

    return res.json({ success: true, message: 'Listing deleted successfully.' });
  } catch (err: any) {
    console.error('Delete Listing Error:', err);
    return res.status(500).json({ error: 'Failed to delete marketplace listing.' });
  }
};

app.get('/api/v1/marketplace/listings', handleGetListings);
app.get('/api/marketplace/listings', handleGetListings);

app.post(
  '/api/v1/marketplace/listings',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  upload.single('image'),
  handleCreateListing
);
app.post(
  '/api/marketplace/listings',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  upload.single('image'),
  handleCreateListing
);

app.put(
  '/api/v1/marketplace/listings/:id',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  handleUpdateListing
);
app.delete(
  '/api/v1/marketplace/listings/:id',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  handleDeleteListing
);

app.put(
  '/api/marketplace/listings/:id',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  handleUpdateListing
);
app.delete(
  '/api/marketplace/listings/:id',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  handleDeleteListing
);

// Helper: resolve or create a Prisma User row so userId foreign keys always match NeonDB
async function resolvePrismaUser(rawIdentifier: string) {
  const clean = String(rawIdentifier || 'nadhirah.michael-ho01@student.csulb.edu').trim();
  const byId = await prisma.user.findUnique({ where: { id: clean } });
  if (byId) return byId;

  const lower = clean.toLowerCase();
  const byEmail = await prisma.user.findUnique({ where: { email: lower } });
  if (byEmail) return byEmail;

  const pgUser = await pool.query(
    `SELECT id, email, name FROM users WHERE LOWER(email) = $1 OR id = $2 LIMIT 1`,
    [lower, clean]
  );
  const row = pgUser.rows[0];
  const email = (row?.email || (lower.includes('@') ? lower : 'nadhirah.michael-ho01@student.csulb.edu'))
    .trim()
    .toLowerCase();
  const id = row?.id || email;
  const name = row?.name || email.split('@')[0];

  return prisma.user.upsert({
    where: { email },
    update: {},
    create: { id, email, name, points: 340, badges: ['New Student', 'Campus Helper'] },
  });
}

// Live CSULB Engage events & organizations (before the other /api/v1/events routes)
app.use(liveEngageRouter);
// UC #9 food alert posting, UC #10 verified study spot check-ins, Web Push subscriptions
app.use(createCampusAlertsRouter({ pool, io, getUserEmail: getRequiredUserEmail }));

// GET all CampusEvents + StudentOrganizations from NeonDB
app.get(['/api/v1/events', '/api/events'], async (_req, res) => {
  try {
    const dbEvents = await prisma.campusEvent.findMany({
      include: {
        organization: true,
        rsvps: { include: { user: { select: { id: true, email: true } } } },
      },
      orderBy: { eventDate: 'asc' },
    });

    const formatted = dbEvents.map((ev) => {
      const attendees = Array.from(
        new Set(
          ev.rsvps.flatMap((r) =>
            [r.userId, r.user?.email?.toLowerCase()].filter(Boolean) as string[]
          )
        )
      );
      return {
        id: ev.id,
        orgId: ev.orgId,
        eventName: ev.eventName,
        title: ev.eventName,
        organization: ev.organization?.orgName || 'CSULB Student Organization',
        eventDate: ev.eventDate,
        date: new Date(ev.eventDate).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        }),
        location: ev.location,
        attendees,
        rsvps: ev.rsvps.map((r) => `${r.userId}:${r.status}`),
      };
    });

    return res.json(formatted);
  } catch (err: any) {
    console.error('Fetch CampusEvents Error:', err);
    return res.status(500).json({ error: 'Failed to load campus events from NeonDB.' });
  }
});

// POST create a new StudentOrganization (upserted) + CampusEvent in NeonDB
app.post(['/api/v1/events', '/api/events'], async (req, res) => {
  try {
    const { orgName, orgEmail, discordLink, eventName, title, eventDate, location } = req.body || {};
    const finalEventName = String(eventName || title || '').trim();
    const finalOrgName = String(orgName || 'CSULB Student Organization').trim();
    const finalLocation = String(location || 'CSULB Campus').trim();

    if (!finalEventName) {
      return res.status(400).json({ error: 'Event name is required.' });
    }

    const cleanedEmail = orgEmail ? String(orgEmail).trim().toLowerCase() : '';
    const cleanedDiscord = discordLink ? String(discordLink).trim() : '';
    const defaultDiscord = finalOrgName.toLowerCase().includes('acm')
      ? 'https://discord.com/invite/zYRBYU2nqD'
      : 'https://discord.gg/csulb';

    const org = await prisma.studentOrganization.upsert({
      where: { orgName: finalOrgName },
      update: {
        ...(cleanedEmail ? { email: cleanedEmail } : {}),
        ...(cleanedDiscord ? { discordLink: cleanedDiscord } : {}),
      },
      create: {
        orgName: finalOrgName,
        email: cleanedEmail || 'events@student.csulb.edu',
        discordLink: cleanedDiscord || defaultDiscord,
      },
    });

    const parsedDate = eventDate ? new Date(eventDate) : new Date(Date.now() + 86400000);
    const createdEvent = await prisma.campusEvent.create({
      data: {
        orgId: org.id,
        eventName: finalEventName,
        eventDate: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
        location: finalLocation,
      },
      include: { organization: true, rsvps: true },
    });

    return res.status(201).json({ success: true, event: createdEvent, organization: org });
  } catch (err: any) {
    console.error('Create CampusEvent Error:', err);
    return res.status(500).json({ error: 'Failed to create campus event in NeonDB.' });
  }
});

// POST RSVP for a CampusEvent -> inserts into EventRSVP + sends confirmation email
app.post(['/api/v1/events/:id/rsvp', '/api/events/:id/rsvp'], async (req, res) => {
  try {
    const eventId = String(req.params.id || '').trim();
    const rawUser = req.body?.email || req.body?.userId || getUserEmailFromReq(req);
    const status = String(req.body?.status || 'Attending').trim();

    const dbUser = await resolvePrismaUser(rawUser);
    const recipientEmail = (req.body?.email || dbUser.email).trim().toLowerCase();

    const campusEvent = await prisma.campusEvent.findUnique({
      where: { id: eventId },
      include: { organization: true },
    });

    if (!campusEvent) {
      return res.status(404).json({ error: 'Campus event not found in database.' });
    }

    const existing = await prisma.eventRSVP.findFirst({
      where: { eventId: campusEvent.id, userId: dbUser.id },
    });

    if (existing) {
      return res.status(400).json({ error: 'You have already RSVPed for this event.' });
    }

    const rsvp = await prisma.eventRSVP.create({
      data: {
        eventId: campusEvent.id,
        userId: dbUser.id,
        status,
      },
    });

    rewards.awardPoints(recipientEmail, 20, `RSVP to ${campusEvent.eventName}`);

    let emailSent = false;
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS && recipientEmail) {
      try {
        const formattedDate = new Date(campusEvent.eventDate).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });
        await sendRsvpConfirmation(
          recipientEmail,
          campusEvent.eventName,
          formattedDate,
          campusEvent.location,
          campusEvent.organization?.orgName
        );
        emailSent = true;
      } catch (mailErr) {
        console.error('RSVP email error:', mailErr);
      }
    }

    return res.status(201).json({
      success: true,
      rsvp,
      emailSent,
      message: `RSVP confirmed for ${campusEvent.eventName}`,
    });
  } catch (err: any) {
    console.error('Event RSVP DB Error:', err);
    return res.status(500).json({ error: 'Failed to save RSVP in NeonDB.' });
  }
});

// POST exit/cancel RSVP for a CampusEvent -> only succeeds if user has an EventRSVP
app.post(['/api/v1/events/:id/exit', '/api/events/:id/exit'], async (req, res) => {
  try {
    const eventId = String(req.params.id || '').trim();
    const rawUser = req.body?.email || req.body?.userId || getUserEmailFromReq(req);
    const dbUser = await resolvePrismaUser(rawUser);

    const campusEvent = await prisma.campusEvent.findUnique({
      where: { id: eventId },
    });
    if (!campusEvent) {
      return res.status(404).json({ error: 'Campus event not found in database.' });
    }

    const deleted = await prisma.eventRSVP.deleteMany({
      where: {
        eventId: campusEvent.id,
        userId: dbUser.id,
      },
    });

    if (deleted.count === 0) {
      return res.status(400).json({ error: 'You are not RSVPed for this event.' });
    }

    return res.json({
      success: true,
      message: `Exited ${campusEvent.eventName}`,
    });
  } catch (err: any) {
    console.error('Event Exit DB Error:', err);
    return res.status(500).json({ error: 'Failed to remove RSVP in NeonDB.' });
  }
});

// DELETE a CampusEvent (and its RSVPs) from NeonDB.
// The frontend already called this URL, but the route was missing, so deletes were never saved.
app.delete(['/api/v1/events/:id', '/api/events/:id'], async (req, res) => {
  try {
    const eventId = String(req.params.id || '').trim();
    const campusEvent = await prisma.campusEvent.findUnique({ where: { id: eventId } });
    if (!campusEvent) {
      return res.status(404).json({ error: 'Campus event not found in database.' });
    }
    await prisma.$transaction([
      prisma.eventRSVP.deleteMany({ where: { eventId } }),
      prisma.campusEvent.delete({ where: { id: eventId } }),
    ]);
    return res.json({ success: true });
  } catch (err: any) {
    console.error('Delete CampusEvent DB Error:', err);
    return res.status(500).json({ error: 'Failed to delete campus event in NeonDB.' });
  }
});

// POST exit/leave a Club -> only succeeds if user has a ClubMember record
app.post(['/api/v1/clubs/:clubId/exit', '/api/clubs/:clubId/exit'], async (req, res) => {
  try {
    const clubId = String(req.params.clubId || '').trim();
    const rawUser = String(req.body?.email || req.body?.userId || getUserEmailFromReq(req) || '').trim();
    const dbUser = await resolvePrismaUser(rawUser);

    const club = await prisma.club.findUnique({ where: { id: clubId } });
    if (!club) {
      return res.status(404).json({ error: 'Club not found in database.' });
    }

    const candidateUserIds = Array.from(
      new Set(
        [dbUser.id, dbUser.email, rawUser, rawUser.toLowerCase()]
          .map((v) => String(v || '').trim())
          .filter(Boolean)
      )
    );

    const deleted = await prisma.clubMember.deleteMany({
      where: {
        clubId: club.id,
        userId: { in: candidateUserIds },
      },
    });

    if (deleted.count === 0) {
      return res.status(400).json({ error: 'You are not registered for this club.' });
    }

    return res.json({
      success: true,
      message: `Exited ${club.name}`,
    });
  } catch (err: any) {
    console.error('Club Exit DB Error:', err);
    return res.status(500).json({ error: 'Failed to leave club in NeonDB.' });
  }
});

// GET all Clubs + ClubMembers + ClubEvents from NeonDB
app.get(['/api/v1/clubs', '/api/clubs'], async (_req, res) => {
  try {
    const dbClubs = await prisma.club.findMany({
      where: { isActive: true },
      include: {
        members: true,
        events: { orderBy: { startsAt: 'asc' } },
      },
      orderBy: { createdAt: 'asc' },
    });

    const memberUserIds = Array.from(
      new Set(
        dbClubs.flatMap((c) => c.members.map((m) => m.userId).filter(Boolean))
      )
    );

    const emailByUserId = new Map<string, string>();
    if (memberUserIds.length > 0) {
      const prismaUsers = await prisma.user.findMany({
        where: {
          OR: [
            { id: { in: memberUserIds } },
            { email: { in: memberUserIds.map((id) => id.toLowerCase()) } },
          ],
        },
        select: { id: true, email: true },
      });
      for (const u of prismaUsers) {
        if (u.id && u.email) emailByUserId.set(u.id, u.email.toLowerCase());
        if (u.email) emailByUserId.set(u.email.toLowerCase(), u.email.toLowerCase());
      }

      const pgUsers = await pool.query(
        `SELECT id, email FROM users WHERE id = ANY($1::text[]) OR LOWER(email) = ANY($2::text[])`,
        [memberUserIds, memberUserIds.map((id) => id.toLowerCase())]
      );
      for (const row of pgUsers.rows) {
        if (row.id && row.email && !emailByUserId.has(row.id)) {
          emailByUserId.set(row.id, row.email.toLowerCase());
        }
        if (row.email && !emailByUserId.has(row.email.toLowerCase())) {
          emailByUserId.set(row.email.toLowerCase(), row.email.toLowerCase());
        }
      }
    }

    const formatted = dbClubs.map((c) => {
      const nextEvent = c.events[0];
      const memberEmails = Array.from(
        new Set(
          c.members.flatMap((m) =>
            [m.userId, emailByUserId.get(m.userId)].filter(Boolean) as string[]
          )
        )
      );
      return {
        id: c.id,
        name: c.name,
        orgName: c.name,
        description: c.description,
        category: c.category,
        discordUrl: c.discordUrl || 'https://discord.gg/csulb',
        discordLink: c.discordUrl || 'https://discord.gg/csulb',
        meetingTime: nextEvent
          ? `${nextEvent.title} • ${new Date(nextEvent.startsAt).toLocaleString('en-US', {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}`
          : 'Weekly Campus Meetup',
        location: nextEvent?.location || 'CSULB Campus',
        members: c.members,
        memberEmails,
        events: c.events,
      };
    });

    return res.json(formatted);
  } catch (err: any) {
    console.error('Fetch Clubs Error:', err);
    return res.status(500).json({ error: 'Failed to fetch clubs from NeonDB.' });
  }
});


// POST create a new Club AND an initial ClubEvent (+ ADMIN ClubMember) in NeonDB
app.post(['/api/v1/clubs', '/api/clubs'], async (req, res) => {
  try {
    const {
      name,
      orgName,
      description,
      category,
      discordUrl,
      eventTitle,
      eventStartsAt,
      eventLocation,
      initialEvent,
      userId,
      email,
    } = req.body || {};

    const cleanName = String(name || orgName || '').trim();
    const cleanCategory = String(category || 'Academic / Student Org').trim();

    if (!cleanName || !cleanCategory) {
      return res.status(400).json({ error: 'Club name and category are required.' });
    }

    const nestedEvent = initialEvent && typeof initialEvent === 'object' ? initialEvent : {};
    const resolvedEventTitle = String(
      eventTitle || nestedEvent.title || nestedEvent.eventName || `${cleanName} Kickoff Meetup`
    ).trim();
    const rawStartInput =
      eventStartsAt || nestedEvent.startsAt || nestedEvent.eventDate || null;
    const parsedStart = rawStartInput ? new Date(rawStartInput) : new Date(Date.now() + 86400000);
    const resolvedEventLocation = String(
      eventLocation || nestedEvent.location || 'CSULB USU'
    ).trim();

    const dbUser = await resolvePrismaUser(email || userId || getUserEmailFromReq(req));

    const { createdClub, createdClubEvent } = await prisma.$transaction(async (tx) => {
      const club = await tx.club.create({
        data: {
          name: cleanName,
          description: String(description || 'CSULB student organization').trim(),
          category: cleanCategory,
          discordUrl: discordUrl ? String(discordUrl).trim() : null,
          isActive: true,
          members: {
            create: {
              userId: dbUser.id,
              role: 'ADMIN',
            },
          },
        },
        include: { members: true },
      });

      const clubEvent = await tx.clubEvent.create({
        data: {
          clubId: club.id,
          title: resolvedEventTitle,
          startsAt: Number.isNaN(parsedStart.getTime())
            ? new Date(Date.now() + 86400000)
            : parsedStart,
          location: resolvedEventLocation,
        },
      });

      return {
        createdClub: { ...club, events: [clubEvent] },
        createdClubEvent: clubEvent,
      };
    });

    return res.status(201).json({
      success: true,
      club: createdClub,
      clubEvent: createdClubEvent,
      event: createdClubEvent,
    });
  } catch (err: any) {
    console.error('Create Club Error:', err);
    return res.status(500).json({ error: 'Failed to create club and club event in NeonDB.' });
  }
});

// POST standalone ClubEvent creation (exact match, partial match, or auto-creates Club if missing)
app.post(['/api/v1/club-events', '/api/club-events'], async (req, res) => {
  try {
    const {
      clubId,
      orgName,
      name,
      title,
      eventName,
      startsAt,
      eventDate,
      location,
      category,
      discordUrl,
      email,
      userId,
    } = req.body || {};

    const resolvedTitle = String(title || eventName || '').trim();
    if (!resolvedTitle) {
      return res.status(400).json({ error: 'Club event title is required.' });
    }

    let resolvedClubId = clubId ? String(clubId).trim() : '';
    const lookupName = String(orgName || name || '').trim();

    if (!resolvedClubId) {
      if (!lookupName) {
        return res.status(400).json({ error: 'clubId or club/orgName is required.' });
      }

      let foundClub = await prisma.club.findFirst({
        where: { name: { equals: lookupName, mode: 'insensitive' } },
      });

      if (!foundClub) {
        foundClub = await prisma.club.findFirst({
          where: { name: { contains: lookupName, mode: 'insensitive' } },
        });
      }

      if (!foundClub) {
        const dbUser = await resolvePrismaUser(email || userId || getUserEmailFromReq(req));
        foundClub = await prisma.club.create({
          data: {
            name: lookupName,
            description: 'CSULB student organization',
            category: category ? String(category).trim() : 'Academic / Student Org',
            discordUrl: discordUrl ? String(discordUrl).trim() : null,
            isActive: true,
            members: {
              create: {
                userId: dbUser.id,
                role: 'ADMIN',
              },
            },
          },
        });
      }

      resolvedClubId = foundClub.id;
    }

    const rawStart = startsAt || eventDate;
    const parsedStart = rawStart ? new Date(rawStart) : new Date(Date.now() + 86400000);

    const clubEvent = await prisma.clubEvent.create({
      data: {
        clubId: resolvedClubId,
        title: resolvedTitle,
        startsAt: Number.isNaN(parsedStart.getTime())
          ? new Date(Date.now() + 86400000)
          : parsedStart,
        location: String(location || 'CSULB Campus').trim(),
      },
    });

    return res.status(201).json({ success: true, clubEvent, event: clubEvent });
  } catch (err: any) {
    console.error('Create ClubEvent Error:', err);
    return res.status(500).json({ error: 'Failed to create club event in NeonDB.' });
  }
});

// POST register/join a Club -> inserts into ClubMember + sends confirmation email
app.post(['/api/v1/clubs/:clubId/join', '/api/clubs/:clubId/join'], async (req, res) => {
  try {
    const clubId = String(req.params.clubId || '').trim();
    const rawUser = req.body?.email || req.body?.userId || getUserEmailFromReq(req);
    const role = String(req.body?.role || 'MEMBER').trim().toUpperCase();

    const dbUser = await resolvePrismaUser(rawUser);
    const recipientEmail = (req.body?.email || dbUser.email).trim().toLowerCase();

    const club = await prisma.club.findUnique({ where: { id: clubId } });
    if (!club) {
      return res.status(404).json({ error: 'Club not found in database.' });
    }

    const existingMember = await prisma.clubMember.findUnique({
      where: { clubId_userId: { clubId: club.id, userId: dbUser.id } },
    });

    if (existingMember) {
      return res.status(400).json({ error: 'You are already registered for this club.' });
    }

    const member = await prisma.clubMember.create({
      data: {
        clubId: club.id,
        userId: dbUser.id,
        role,
      },
    });

    rewards.awardPoints(recipientEmail, 20, `Registered for ${club.name}`);

    let emailSent = false;
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS && recipientEmail) {
      try {
        await sendClubRegistrationConfirmation(
          recipientEmail,
          club.name,
          member.role,
          club.category,
          club.discordUrl
        );
        emailSent = true;
      } catch (mailErr) {
        console.error('Club registration email error:', mailErr);
      }
    }

    return res.status(201).json({
      success: true,
      member,
      emailSent,
      message: `Successfully registered for ${club.name}!`,
    });
  } catch (err: any) {
    console.error('Club Join DB Error:', err);
    return res.status(500).json({ error: 'Failed to register for club in NeonDB.' });
  }
});

// POST add a ClubEvent to an existing Club in NeonDB
app.post(['/api/v1/clubs/:clubId/events', '/api/clubs/:clubId/events'], async (req, res) => {
  try {
    const clubId = String(req.params.clubId || '').trim();
    const { title, startsAt, location } = req.body || {};
    if (!title) {
      return res.status(400).json({ error: 'Club event title is required.' });
    }

    const clubEvent = await prisma.clubEvent.create({
      data: {
        clubId,
        title: String(title).trim(),
        startsAt: startsAt ? new Date(startsAt) : new Date(Date.now() + 86400000),
        location: String(location || 'CSULB Campus').trim(),
      },
    });

    return res.status(201).json({ success: true, clubEvent });
  } catch (err: any) {
    console.error('Create ClubEvent Error:', err);
    return res.status(500).json({ error: 'Failed to create club event in NeonDB.' });
  }
});

// POST exit/leave a Club -> deletes ClubMember row from NeonDB
// DELETE a Club -> removes related members/events/reports and deletes Club from NeonDB
app.delete(['/api/v1/clubs/:clubId', '/api/clubs/:clubId'], async (req, res) => {
  try {
    const clubId = String(req.params.clubId || '').trim();
    await prisma.$transaction([
      prisma.clubMember.deleteMany({ where: { clubId } }),
      prisma.clubEvent.deleteMany({ where: { clubId } }),
      prisma.brokenClubLinkReport.deleteMany({ where: { clubId } }),
      prisma.club.delete({ where: { id: clubId } }),
    ]);
    return res.json({ success: true });
  } catch (err: any) {
    console.error('Delete Club DB Error:', err);
    return res.status(500).json({ error: 'Failed to delete club in NeonDB.' });
  }
});

// POST report a broken club link -> inserts into BrokenClubLinkReport in NeonDB
app.post(['/api/v1/clubs/:clubId/report-link', '/api/clubs/:clubId/report-link'], async (req, res) => {
  try {
    const clubId = String(req.params.clubId || '').trim();
    const { linkUrl, reason } = req.body || {};

    const club = await prisma.club.findUnique({ where: { id: clubId } });
    if (!club) {
      return res.status(404).json({ error: 'Club not found.' });
    }

    const report = await prisma.brokenClubLinkReport.create({
      data: {
        clubId: club.id,
        linkUrl: String(linkUrl || club.discordUrl || 'https://discord.gg/csulb').trim(),
        reason: String(reason || 'Broken or expired Discord invite link').trim(),
      },
    });

    return res.status(201).json({ success: true, report });
  } catch (err: any) {
    console.error('Broken Link Report Error:', err);
    return res.status(500).json({ error: 'Failed to save broken link report in NeonDB.' });
  }
});

// Mount Phase 2 routers under /api/v1 (after explicit marketplace_listings routes so existing behavior stays intact)
app.use('/api/v1', marketplaceRouter);
app.use('/api/v1', routes);
// UC #11: Carpool Matching & Ride Requests (used by the Carpool tab)
// Who is posting/requesting comes from the sign-in token. Older posts may be saved under the
// student's user id or an alias instead of their email, so those count as theirs too.
app.use(
  '/api/carpool',
  createCarpoolRouter(prisma, {
    getUserEmail: getRequiredUserEmail,
    // Push alerts for new requests, answers, messages and ride changes (if the student turned notifications on).
    notify: (email, payload) => sendPushToUser(pool, email, payload),
    idsForEmail: async (email: string) => {
      const ids = [...(SELLER_ID_ALIASES[email] || [])];
      const prismaUser = await prisma.user.findUnique({ where: { email } }).catch(() => null);
      if (prismaUser?.id) ids.push(prismaUser.id);
      return ids;
    },
  })
);

app.post(
  '/api/v1/marketplace/chats',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  async (req: any, res: any) => {
    try {
      const buyerEmail = getUserEmailFromReq(req);
      const { listingId, sellerEmail } = req.body;

      if (!listingId || !sellerEmail) {
        return res.status(400).json({ error: 'listingId and sellerEmail are required.' });
      }

      const normalizedListingId = String(listingId).trim();

      const chatResult = await pool.query(
        `
        SELECT * FROM marketplace_chats 
        WHERE listing_id = $1 AND LOWER(buyer_email) = $2
      `,
        [normalizedListingId, buyerEmail]
      );

      let chat;
      if (chatResult.rows.length === 0) {
        const newChat = await pool.query(
          `
          INSERT INTO marketplace_chats (listing_id, buyer_email, seller_email)
          VALUES ($1, $2, $3)
          RETURNING *;
        `,
          [normalizedListingId, buyerEmail, String(sellerEmail).trim().toLowerCase()]
        );
        chat = newChat.rows[0];
      } else {
        chat = chatResult.rows[0];
      }

      return res.json({ success: true, chat });
    } catch (err) {
      console.error('Chat Init Error:', err);
      return res.status(500).json({ error: 'Failed to initialize chat.' });
    }
  }
);

app.get(
  '/api/v1/marketplace/chats/:chatId/messages',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  async (req: any, res: any) => {
    try {
      const { chatId } = req.params;
      const requesterEmail = getUserEmailFromReq(req);
      const requesterRole = req.authUser?.role;

      const chatRes = await pool.query(
        `SELECT buyer_email, seller_email FROM marketplace_chats WHERE id = $1`,
        [chatId]
      );
      if (chatRes.rows.length === 0) {
        return res.status(404).json({ error: 'Chat not found.' });
      }

      const { buyer_email, seller_email } = chatRes.rows[0];
      const isParticipant =
        requesterEmail === String(buyer_email).trim().toLowerCase() ||
        requesterEmail === String(seller_email).trim().toLowerCase();

      if (!isParticipant && requesterRole !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: You are not part of this chat.' });
      }

      const messages = await pool.query(
        `
        SELECT * FROM marketplace_messages 
        WHERE chat_id = $1 
        ORDER BY sent_at ASC;
      `,
        [chatId]
      );

      return res.json(messages.rows);
    } catch (err) {
      console.error('Fetch Messages Error:', err);
      return res.status(500).json({ error: 'Failed to fetch messages.' });
    }
  }
);

app.post(
  '/api/v1/marketplace/chats/:chatId/messages',
  authorizeMarketplaceUser({ allowedRoles: ALLOWED_MARKETPLACE_ROLES }),
  async (req: any, res: any) => {
    try {
      const senderEmail = getUserEmailFromReq(req);
      const { chatId } = req.params;
      const { text, listingId } = req.body;

      if (!text) return res.status(400).json({ error: 'Message text is required.' });

      const chatCheck = await pool.query(
        `
        SELECT * FROM marketplace_chats WHERE id = $1;
      `,
        [chatId]
      );

      if (chatCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Chat not found.' });
      }

      const chatRow = chatCheck.rows[0];
      const isParticipant =
        senderEmail === String(chatRow.buyer_email).trim().toLowerCase() ||
        senderEmail === String(chatRow.seller_email).trim().toLowerCase();

      if (!isParticipant && req.authUser?.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: You cannot post in this chat.' });
      }

      const msgResult = await pool.query(
        `
        INSERT INTO marketplace_messages (chat_id, sender_email, message_text)
        VALUES ($1, $2, $3)
        RETURNING *;
      `,
        [chatId, senderEmail, text]
      );

      const savedMessage = msgResult.rows[0];
      const targetListingId = listingId ? String(listingId).trim() : String(chatRow.listing_id);
      if (targetListingId) {
        io.to(`listing_${targetListingId}`).emit('receive-message', savedMessage);
      }

      return res.status(201).json({ success: true, message: savedMessage });
    } catch (err) {
      console.error('Send Message Error:', err);
      return res.status(500).json({ error: 'Failed to send message.' });
    }
  }
);

app.get('/api/rewards/:userId', (req, res) => {
  res.json(rewards.getProfile(req.params.userId));
});

app.post('/api/rewards/award', (req, res) => {
  const { userId, points, reason } = req.body || {};
  if (!userId || typeof points !== 'number') {
    return res.status(400).json({ error: 'userId and numeric points are required.' });
  }
  const profile = rewards.awardPoints(
    String(userId).trim().toLowerCase(),
    points,
    reason || 'Points awarded'
  );
  return res.json({ success: true, profile });
});

// Reward points and badges saved per account in Postgres, so every device
// (laptop, phone) signed in to the same account shows the same balance.
async function ensureRewardsTable() {
  await pool.query(`CREATE TABLE IF NOT EXISTS user_rewards (
    email TEXT PRIMARY KEY,
    points INTEGER NOT NULL,
    badges JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
}

app.get(['/api/v1/rewards/sync', '/api/rewards/sync'], async (req: any, res: any) => {
  const email = getRequiredUserEmail(req);
  if (!email) return res.status(401).json({ error: 'Sign in to load your reward points.' });
  try {
    await ensureRewardsTable();
    const result = await pool.query(
      `SELECT points, badges FROM user_rewards WHERE email = $1`,
      [String(email).trim().toLowerCase()]
    );
    const row = result.rows[0];
    return res.json({ profile: row ? { points: Number(row.points), badges: row.badges || [] } : null });
  } catch (err) {
    console.error('Load rewards error:', err);
    return res.status(500).json({ error: 'Could not load reward points.' });
  }
});

app.put(['/api/v1/rewards/sync', '/api/rewards/sync'], async (req: any, res: any) => {
  const email = getRequiredUserEmail(req);
  if (!email) return res.status(401).json({ error: 'Sign in to save your reward points.' });

  const points = Number(req.body?.points);
  const badges = Array.isArray(req.body?.badges)
    ? req.body.badges.map((b: unknown) => String(b).slice(0, 80)).slice(0, 50)
    : [];
  if (!Number.isInteger(points) || points < 0 || points > 1000000) {
    return res.status(400).json({ error: 'points must be a whole number from 0 to 1,000,000.' });
  }

  try {
    await ensureRewardsTable();
    await pool.query(
      `INSERT INTO user_rewards (email, points, badges, updated_at)
       VALUES ($1, $2, $3::jsonb, CURRENT_TIMESTAMP)
       ON CONFLICT (email) DO UPDATE
       SET points = EXCLUDED.points, badges = EXCLUDED.badges, updated_at = CURRENT_TIMESTAMP`,
      [String(email).trim().toLowerCase(), points, JSON.stringify(badges)]
    );
    return res.json({ success: true });
  } catch (err) {
    console.error('Save rewards error:', err);
    return res.status(500).json({ error: 'Could not save reward points.' });
  }
});

app.post('/api/rewards/redeem', async (req: any, res: any) => {
  const { userId, email, rewardTitle, pointCost, points } = req.body || {};
  const recipientEmail = String(email || userId || getUserEmailFromReq(req))
    .trim()
    .toLowerCase();
  const cost = Number(pointCost ?? points);

  if (!recipientEmail || !rewardTitle || !Number.isFinite(cost) || cost <= 0) {
    return res
      .status(400)
      .json({ error: 'recipient email/userId, rewardTitle, and pointCost are required.' });
  }

  const result = rewards.redeemReward(recipientEmail, rewardTitle, cost);
  if (!result.success) {
    return res.status(400).json({ error: result.error || 'Unable to redeem award.' });
  }

  let emailStatus = 'Not Sent (SMTP Not Configured)';
  try {
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
      await sendRewardRedemptionEmail(
        recipientEmail,
        result.rewardTitle!,
        result.pointsSpent!,
        result.remainingPoints!
      );
      emailStatus = 'Sent Successfully';
      console.log(`✅ Award redemption email sent to ${recipientEmail} for "${result.rewardTitle}"`);
    } else {
      console.warn('Skipping award email: EMAIL_USER or EMAIL_PASS is missing.');
    }
  } catch (err: any) {
    console.error('❌ Failed to send award redemption email:', err.message || err);
    emailStatus = `Failed to Send: ${err.message || 'Unknown error'}`;
  }

  return res.json({
    success: true,
    message: `Redeemed ${result.rewardTitle}`,
    pointsSpent: result.pointsSpent,
    remainingPoints: result.remainingPoints,
    profile: result.profile,
    emailStatus,
  });
});
// Use Case #8: Campus Resource Discovery – Parking Telemetry
// Simulated sensor feed (typical demand for this day/time plus small live variation),
// built from the same lot list the Campus Life page uses. Swap in real sensor data here.
app.get('/api/v1/parking/telemetry', (_req, res) => {
  const now = new Date();
  return res.json({ lots: simulatedLiveParkingSnapshot(now), updatedAt: now.toISOString() });
});




io.on('connection', (socket: Socket) => {
  const connectedUser = socket.data.user || {};
  console.log(
    `Device connected: ${socket.id} (${connectedUser.email}, ${connectedUser.role})`
  );

  socket.on(
    'join-room',
    ({
      listingId,
      userId,
      role,
    }: {
      listingId: string | number;
      userId?: string;
      role?: string;
    }) => {
      const effectiveEmail = String(userId || connectedUser.email || '')
        .trim()
        .toLowerCase();
      const effectiveRole = String(role || connectedUser.role || '').trim();

      if (
        !effectiveEmail ||
        !effectiveRole ||
        !ALLOWED_MARKETPLACE_ROLES_LOWER.has(effectiveRole.toLowerCase())
      ) {
        socket.emit('message-error', {
          error: 'Unauthorized: Valid email and role required to join room.',
        });
        return;
      }

      const roomName = `listing_${listingId}`;
      socket.join(roomName);
      console.log(
        `Socket ${socket.id} (${effectiveEmail}, ${effectiveRole}) joined room: ${roomName}`
      );
    }
  );

  socket.on('leave-room', ({ listingId }: { listingId: string | number }) => {
    const roomName = `listing_${listingId}`;
    socket.leave(roomName);
    console.log(`Socket ${socket.id} left room: ${roomName}`);
  });

  socket.on(
    'send-message',
    async (data: {
      listingId: string | number;
      chatId?: number;
      senderId?: string;
      receiverId?: string;
      role?: string;
      content: string;
    }) => {
      try {
        const effectiveSender = String(data.senderId || connectedUser.email || '')
          .trim()
          .toLowerCase();
        const effectiveRole = String(data.role || connectedUser.role || '').trim();

        if (
          !effectiveSender ||
          !effectiveRole ||
          !ALLOWED_MARKETPLACE_ROLES_LOWER.has(effectiveRole.toLowerCase())
        ) {
          socket.emit('message-error', {
            error: 'Forbidden: Both email and allowed role are required to send messages.',
          });
          return;
        }

        const stringListingId = String(data.listingId).trim();
        let targetChatId = data.chatId;

        if (!targetChatId) {
          const existingChat = await pool.query(
            `SELECT id FROM marketplace_chats WHERE listing_id = $1 AND (LOWER(buyer_email) = $2 OR LOWER(seller_email) = $2) ORDER BY id ASC LIMIT 1`,
            [stringListingId, effectiveSender]
          );
          if (existingChat.rows.length > 0) {
            targetChatId = existingChat.rows[0].id;
          } else {
            const itemRes = await prisma.marketplaceItem.findUnique({
              where: { id: stringListingId },
              select: { sellerId: true },
            });
            const sellerEmail =
              data.receiverId ||
              itemRes?.sellerId ||
              'nadhirah.michael-ho01@student.csulb.edu';
            const createdChat = await pool.query(
              `INSERT INTO marketplace_chats (listing_id, buyer_email, seller_email) VALUES ($1, $2, $3) RETURNING id`,
              [stringListingId, effectiveSender, sellerEmail.trim().toLowerCase()]
            );
            targetChatId = createdChat.rows[0].id;
          }
        }

        const msgResult = await pool.query(
          `INSERT INTO marketplace_messages (chat_id, sender_email, message_text)
           VALUES ($1, $2, $3)
           RETURNING *`,
          [targetChatId, effectiveSender, data.content]
        );

        const row = msgResult.rows[0];
        const payload = {
          id: String(row.id),
          chatId: row.chat_id,
          listingId: stringListingId,
          senderId: row.sender_email,
          receiverId: data.receiverId || '',
          content: row.message_text,
          createdAt: row.sent_at,
        };

        io.to(`listing_${stringListingId}`).emit('receive-message', payload);
      } catch (error) {
        console.error('Failed to save and route message:', error);
        socket.emit('message-error', { error: 'Failed to send message' });
      }
    }
  );

  socket.on('disconnect', () => {
    console.log(`Device disconnected: ${socket.id}`);
  });
});

// ----------------------------------------------------
// INITIALIZE DATABASE AND START COMBINED SERVER
// ----------------------------------------------------
initializeDatabase().then(() => {
  server.listen(PORT, () => {
    console.log(`🚀 Combined Phase 1 & Phase 2 server running on http://localhost:${PORT}`);
    startEngageEventNotifier(pool); // push alerts for newly posted CSULB events
    // "Remind me before departure": a push 30 minutes before rides that asked for it.
    startCarpoolReminders({ prisma, pool, notify: (email, payload) => sendPushToUser(pool, email, payload) });
  });
});

export { app, server, io, pool, prisma };