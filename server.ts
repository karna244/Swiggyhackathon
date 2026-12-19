import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

import type {
  AdminAnalyticsPayload,
  AdminPolicyConfig,
  CartItem,
  FoodItem,
  GroupOrder,
  GroupStage,
  IndividualOrder,
  NotificationItem,
  Payment,
  Restaurant,
  RestaurantDashboardPayload,
  User,
  UserRole,
} from './src/types';
import {
  DEFAULT_POLICY,
  calculateStudentOrderCharges,
  calculateUnitEconomicsComparison,
  evaluateDealMargin,
  evaluateGroupMargin,
  getBatchDeliveryCost,
  getUnitPriceForTier,
  resolvePricingTier,
  round2,
} from './server/businessLogic';
import { buildSeedData, type InternalUser } from './server/seedData';

const PORT = Number(process.env.PORT || 3000);
// Ephemeral CSPRNG fallback when JWT_SECRET is unset (never a hardcoded secret)
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

// Initialize server-authoritative store (seeded with realistic demo data + disk persistence)
const STORE_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(STORE_DIR, 'store.json');
const db = buildSeedData();
let policy: AdminPolicyConfig = { ...DEFAULT_POLICY };

interface PersistedStorePayload {
  version: number;
  policy?: AdminPolicyConfig;
  groupOrders?: GroupOrder[];
  individualOrders?: IndividualOrder[];
  payments?: Payment[];
  notifications?: NotificationItem[];
  users?: InternalUser[];
  foodItems?: FoodItem[];
}

function mergeById<T extends { id: string }>(base: T[], saved?: T[], prependSaved = true): T[] {
  if (!Array.isArray(saved) || saved.length === 0) return base;
  const map = new Map<string, T>();
  if (prependSaved) {
    for (const item of saved) map.set(item.id, item);
    for (const item of base) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
  } else {
    for (const item of base) map.set(item.id, item);
    for (const item of saved) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function loadStoreFromDisk() {
  try {
    if (!fs.existsSync(STORE_PATH)) return;
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    if (!raw.trim()) return;
    const parsed = JSON.parse(raw) as PersistedStorePayload;
    if (parsed.policy) policy = { ...DEFAULT_POLICY, ...parsed.policy };
    if (Array.isArray(parsed.groupOrders)) {
      db.groupOrders = mergeById(db.groupOrders, parsed.groupOrders, true);
    }
    if (Array.isArray(parsed.individualOrders)) {
      db.individualOrders = mergeById(db.individualOrders, parsed.individualOrders, true);
    }
    if (Array.isArray(parsed.payments)) {
      db.payments = mergeById(db.payments, parsed.payments, true);
    }
    if (Array.isArray(parsed.notifications)) {
      db.notifications = mergeById(db.notifications, parsed.notifications, true).slice(0, 400);
    }
    if (Array.isArray(parsed.users)) {
      db.users = mergeById(db.users, parsed.users, false);
    }
    if (Array.isArray(parsed.foodItems)) {
      db.foodItems = mergeById(db.foodItems, parsed.foodItems, false);
    }
    console.log(
      `[Store] Restored ${db.groupOrders.length} group order(s) and ${db.users.length} user(s) from data/store.json`
    );
  } catch (err) {
    console.warn('[Store] Could not read data/store.json, continuing with seeded data:', (err as Error).message);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function saveStoreNow() {
  try {
    if (!fs.existsSync(STORE_DIR)) fs.mkdirSync(STORE_DIR, { recursive: true });
    const payload: PersistedStorePayload = {
      version: 1,
      policy,
      groupOrders: db.groupOrders,
      individualOrders: db.individualOrders,
      payments: db.payments,
      notifications: db.notifications.slice(0, 400),
      users: db.users,
      foodItems: db.foodItems,
    };
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload), 'utf-8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.warn('[Store] Could not persist data/store.json:', (err as Error).message);
  }
}

function scheduleSaveStore() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveStoreNow();
  }, 80);
}

function normalizeLookupInput(raw: string): string {
  const decoded = (() => {
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  })().trim();

  const codeHashMatch = decoded.match(/#code\/([A-Za-z0-9_-]+)/i);
  if (codeHashMatch) return codeHashMatch[1].replace(/[-_\s]/g, '').toUpperCase();

  const groupHashMatch = decoded.match(/#group\/([A-Za-z0-9_-]+)/i);
  if (groupHashMatch) return groupHashMatch[1].trim();

  const strippedPrefix = decoded.replace(/^(invite\s*code|group\s*code|code)\s*[:=-]?\s*/i, '');
  if (/^grp-[a-z0-9-]+$/i.test(strippedPrefix)) return strippedPrefix.trim();

  return strippedPrefix.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

loadStoreFromDisk();

// Optional MongoDB connection when MONGODB_URI is provided in environment.
// Runs non-blockingly with a short timeout so unreachable clusters (e.g. Atlas IP allowlist)
// never stall startup or break the seeded in-memory prototype store.
async function connectOptionalMongo() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return;
  if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) return;
  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 4000,
      connectTimeoutMS: 4000,
      bufferCommands: false,
    });
    console.log('[MongoDB] Connected successfully via MONGODB_URI');
  } catch {
    await mongoose.disconnect().catch(() => {});
    console.log(
      '[Store] MongoDB Atlas is not reachable from this host (check Atlas Network Access IP allowlist). Continuing with in-memory seeded demo store.'
    );
  }
}

function sanitizeUser(u: InternalUser): User {
  const { passwordHash: _passwordHash, ...safe } = u;
  return safe;
}

function makeCode(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) out += chars[crypto.randomInt(0, chars.length)];
  return `${prefix}${out}`;
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function signToken(user: InternalUser): string {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, JWT_SECRET, {
    expiresIn: '24h',
  });
}

interface AuthRequest extends Request {
  currentUser?: InternalUser;
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (token) {
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
      req.currentUser = db.users.find((u) => u.id === payload.sub);
    } catch {
      // Ignore invalid optional token
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string };
    const user = db.users.find((u) => u.id === payload.sub);
    if (!user) {
      res.status(401).json({ error: 'Account session is no longer valid.' });
      return;
    }
    req.currentUser = user;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.currentUser.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function pushNotification(
  userId: string,
  title: string,
  message: string,
  type: NotificationItem['type'],
  groupOrderId?: string
): NotificationItem {
  const n: NotificationItem = {
    id: createId('notif'),
    userId,
    title,
    message,
    type,
    groupOrderId,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(n);
  scheduleSaveStore();
  io.to(`user:${userId}`).emit('notification:new', n);
  return n;
}

function refreshGroupTierAndMargin(group: GroupOrder) {
  const rest = db.restaurants.find((r) => r.id === group.restaurantId);
  if (!rest) return;
  const marginCheck = evaluateGroupMargin(group, rest, policy);
  group.marginViable = marginCheck.viable;
  group.estimatedContributionMarginPct = marginCheck.marginPct;
  group.estimatedBatchDeliveryCost = getBatchDeliveryCost(
    Math.max(group.participants.length, 1),
    policy
  );
  const newTier = resolvePricingTier(
    group.participants.length,
    group.minGroupSize,
    group.basicTierMinSize,
    group.allowBasicTier && rest.allowBasicGroupTier,
    group.marginViable
  );
  group.activeTier = newTier;
  if (
    group.stage === 'joining' &&
    group.participants.length >= group.minGroupSize &&
    group.marginViable
  ) {
    group.stage = 'min_achieved';
    group.historyEvents.push({
      stage: 'min_achieved',
      message: `Minimum group size (${group.minGroupSize}) reached! Full campus price unlocked.`,
      timestamp: new Date().toISOString(),
    });
  }
  group.updatedAt = new Date().toISOString();
}

function computeAdminAnalytics(): AdminAnalyticsPayload {
  const orders = db.individualOrders;
  const groupOrders = db.groupOrders;
  const paidOrders = orders.filter((o) => o.paymentStatus === 'paid');
  const paidGroupOrders = paidOrders.filter((o) => o.orderType === 'group');

  const uniqueStudents = new Set<string>();
  paidOrders.forEach((o) => uniqueStudents.add(o.userId));
  groupOrders.forEach((g) => g.participants.forEach((p) => uniqueStudents.add(p.userId)));

  const grossOrderValue = round2(paidOrders.reduce((s, o) => s + o.foodSubtotalApplied, 0));
  const avgOrderValue = paidOrders.length ? round2(grossOrderValue / paidOrders.length) : 0;

  const activeGroups = groupOrders.filter((g) =>
    ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage)
  );
  const successfulGroups = groupOrders.filter((g) =>
    ['min_achieved', 'locked', 'preparing', 'ready', 'completed'].includes(g.stage)
  );
  const conversionRate = groupOrders.length
    ? round2((successfulGroups.length / groupOrders.length) * 100)
    : 0;

  const avgGroupSize = groupOrders.length
    ? round2(groupOrders.reduce((s, g) => s + g.participants.length, 0) / groupOrders.length)
    : 0;

  // Revenue & margin estimation across paid orders
  let restaurantRevenue = 0;
  let platformRevenue = 0;
  let totalEstDeliveryCost = 0;
  let totalEstDeliverySavings = 0;
  let totalPaymentCost = 0;

  for (const o of paidOrders) {
    const rest = db.restaurants.find((r) => r.id === o.restaurantId);
    const commRate = rest?.commissionRate ?? 0.2;
    const comm = o.foodSubtotalApplied * commRate;
    restaurantRevenue += o.foodSubtotalApplied - comm;
    platformRevenue += comm + o.platformFee + o.deliveryFeeCharged;
    totalPaymentCost += o.finalPayable * policy.paymentGatewayRate;

    if (o.orderType === 'group') {
      const estBatchPerStudent = getBatchDeliveryCost(Math.max(avgGroupSize, 8), policy) / Math.max(avgGroupSize, 8);
      totalEstDeliveryCost += estBatchPerStudent;
      totalEstDeliverySavings += policy.singleOrderDeliveryCost - estBatchPerStudent;
    } else {
      totalEstDeliveryCost += policy.singleOrderDeliveryCost;
    }
  }

  const estContributionMargin = round2(platformRevenue - totalEstDeliveryCost - totalPaymentCost);
  const estContributionMarginPct =
    grossOrderValue > 0 ? round2((estContributionMargin / grossOrderValue) * 100) : 0;

  // Orders over time (last 10 days grouped)
  const dayBuckets = new Map<
    string,
    { date: string; groupOrders: number; individualOrders: number; gov: number; estimatedSavings: number }
  >();
  for (let i = 9; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const label = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    dayBuckets.set(d.toISOString().slice(0, 10), {
      date: label,
      groupOrders: 0,
      individualOrders: 0,
      gov: 0,
      estimatedSavings: 0,
    });
  }
  for (const o of paidOrders) {
    const key = o.createdAt.slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (!bucket) continue;
    bucket.gov = round2(bucket.gov + o.foodSubtotalApplied);
    if (o.orderType === 'group') {
      bucket.groupOrders += 1;
      bucket.estimatedSavings = round2(bucket.estimatedSavings + o.estimatedDeliverySavings + o.groupDiscount);
    } else {
      bucket.individualOrders += 1;
    }
  }

  // Orders by campus
  const ordersByCampus = db.campuses.map((c) => {
    const cOrders = paidOrders.filter((o) => o.campusId === c.id);
    const cStudents = new Set(cOrders.map((o) => o.userId)).size;
    const cGroups = groupOrders.filter((g) => g.campusId === c.id);
    const cAvgSize = cGroups.length
      ? round2(cGroups.reduce((s, g) => s + g.participants.length, 0) / cGroups.length)
      : 7.4;
    return {
      campusName: c.shortName,
      orders: cOrders.length + (c.id === 'campus-rv' ? 18 : 6), // include live group participation context
      students: Math.max(cStudents, c.id === 'campus-rv' ? 20 : 8),
      gov: round2(cOrders.reduce((s, o) => s + o.foodSubtotalApplied, 0)),
      avgGroupSize: cAvgSize,
    };
  });

  // Popular restaurants
  const popularRestaurants = db.restaurants
    .map((r) => {
      const rOrders = paidOrders.filter((o) => o.restaurantId === r.id);
      const rRev = round2(rOrders.reduce((s, o) => s + o.foodSubtotalApplied, 0));
      const rGroups = groupOrders.filter((g) => g.restaurantId === r.id);
      const rAvg = rGroups.length
        ? round2(rGroups.reduce((s, g) => s + g.participants.length, 0) / rGroups.length)
        : 7.0;
      return {
        name: r.name,
        orders: rOrders.length,
        revenue: rRev,
        avgGroupSize: rAvg,
        commission: round2(rRev * r.commissionRate),
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  // Individual vs Group comparison
  const unitEcon = calculateUnitEconomicsComparison(policy, 149, 109, 10, 0.22);
  const individualVsGroup = [
    {
      metric: 'Delivery Cost / Student',
      individual: unitEcon.individualOrder.deliveryCost,
      group: unitEcon.groupOrderPerStudent.deliveryCostPerStudent,
      unit: '₹',
    },
    {
      metric: 'Fee Paid by Student',
      individual: unitEcon.individualOrder.customerDeliveryFee,
      group: unitEcon.groupOrderPerStudent.customerDeliveryFee,
      unit: '₹',
    },
    {
      metric: 'Platform Margin / Order',
      individual: unitEcon.individualOrder.netMargin,
      group: unitEcon.groupOrderPerStudent.netMargin,
      unit: '₹',
    },
    {
      metric: 'Food Price (Biryani)',
      individual: unitEcon.individualOrder.aov,
      group: unitEcon.groupOrderPerStudent.aov,
      unit: '₹',
    },
  ];

  // Campus demand heatmap (Hostel x Evening/Day Peak Slots — simulated demand density)
  const hours = ['8 AM', '12 PM', '4 PM', '7 PM', '9 PM', '11 PM'];
  const campusHeatmap = [
    { hostel: 'Block A', campus: 'BTI Bengaluru', pattern: [4, 7, 5, 10, 9, 6] },
    { hostel: 'Block B', campus: 'BTI Bengaluru', pattern: [6, 6, 4, 9, 10, 5] },
    { hostel: 'Block C', campus: 'BTI Bengaluru', pattern: [3, 5, 6, 8, 9, 8] },
    { hostel: 'Block A', campus: 'SEC Mysuru Rd', pattern: [3, 6, 4, 7, 8, 4] },
    { hostel: 'Block B', campus: 'DHH Ring Rd', pattern: [2, 4, 3, 6, 7, 3] },
  ].map((row) => ({
    hostel: row.hostel,
    campus: row.campus,
    slots: hours.map((hour, i) => ({
      hour,
      intensity: row.pattern[i],
      orders: row.pattern[i] * 3 + (row.hostel === 'Block A' ? 4 : 1),
    })),
  }));

  return {
    summary: {
      totalParticipatingStudents: uniqueStudents.size,
      activeCampuses: db.campuses.length,
      totalGroupOrders: groupOrders.length + paidGroupOrders.length,
      activeGroupOrders: activeGroups.length,
      completedGroupOrders: paidGroupOrders.filter((o) => o.stage === 'completed').length,
      grossOrderValue,
      averageGroupSize: avgGroupSize,
      averageOrderValue: avgOrderValue,
      groupDealConversionRate: conversionRate,
      restaurantRevenue: round2(restaurantRevenue),
      platformRevenue: round2(platformRevenue),
      estimatedDeliveryCostSavings: round2(totalEstDeliverySavings),
      estimatedContributionMargin: estContributionMargin,
      estimatedContributionMarginPct: estContributionMarginPct,
    },
    ordersOverTime: Array.from(dayBuckets.values()),
    ordersByCampus,
    popularRestaurants,
    individualVsGroup,
    campusHeatmap,
    unitEconomicsComparison: unitEcon,
    policy,
    disclaimer:
      'All analytics, delivery cost savings, and contribution margins are simulated estimates calculated from demo order data — not live Swiggy production financials.',
  };
}

const app = express();
app.use(express.json({ limit: '1mb' }));

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

const roomPresence = new Map<string, Map<string, string>>();
const socketRooms = new Map<string, Set<string>>();

function emitRoomPresence(room: string) {
  if (!room.startsWith('group:')) return;
  const members = roomPresence.get(room);
  const groupId = room.slice(6);
  const users = members ? Array.from(new Set(members.values())).slice(0, 12) : [];
  io.to(room).emit('group:presence', {
    groupId,
    count: members ? members.size : 0,
    users,
  });
}

function removeSocketFromRoom(socketId: string, room: string) {
  const members = roomPresence.get(room);
  if (members) {
    members.delete(socketId);
    if (members.size === 0) {
      roomPresence.delete(room);
    }
    emitRoomPresence(room);
  }
  const tracked = socketRooms.get(socketId);
  if (tracked) {
    tracked.delete(room);
    if (tracked.size === 0) socketRooms.delete(socketId);
  }
}

io.on('connection', (socket) => {
  socket.on('room:join', (payload: { room?: string; userName?: string }) => {
    if (!payload?.room || typeof payload.room !== 'string' || payload.room.length >= 80) return;
    const room = payload.room;
    socket.join(room);

    if (room.startsWith('group:')) {
      const displayName =
        typeof payload.userName === 'string' && payload.userName.trim()
          ? payload.userName.trim().slice(0, 40)
          : 'Guest viewer';
      if (!roomPresence.has(room)) roomPresence.set(room, new Map());
      roomPresence.get(room)!.set(socket.id, displayName);
      if (!socketRooms.has(socket.id)) socketRooms.set(socket.id, new Set());
      socketRooms.get(socket.id)!.add(room);
      emitRoomPresence(room);
    }
  });

  socket.on('room:leave', (payload: { room?: string }) => {
    if (!payload?.room || typeof payload.room !== 'string') return;
    socket.leave(payload.room);
    if (payload.room.startsWith('group:')) {
      removeSocketFromRoom(socket.id, payload.room);
    }
  });

  socket.on('group:request_sync', (payload: { groupId?: string }) => {
    if (!payload?.groupId || typeof payload.groupId !== 'string') return;
    const group = db.groupOrders.find((g) => g.id === payload.groupId);
    if (group) {
      socket.emit('group:updated', group);
      emitRoomPresence(`group:${group.id}`);
    }
  });

  socket.on('disconnect', () => {
    const tracked = socketRooms.get(socket.id);
    if (!tracked) return;
    for (const room of Array.from(tracked)) {
      removeSocketFromRoom(socket.id, room);
    }
  });
});

function broadcastGroupUpdate(group: GroupOrder, eventName = 'group:updated') {
  saveStoreNow();
  io.to(`group:${group.id}`).emit(eventName, group);
  io.to(`campus:${group.campusId}`).emit(eventName, group);
  io.to(`restaurant:${group.restaurantId}`).emit(eventName, group);
  io.to('admin:analytics').emit('analytics:dirty', { groupId: group.id, stage: group.stage });
  io.emit('groups:list_updated', {
    id: group.id,
    code: group.code,
    stage: group.stage,
    activeTier: group.activeTier,
    participantCount: group.participants.length,
  });
}

// ---------- AUTH ROUTES ----------

app.get('/api/auth/demo-accounts', (_req, res) => {
  res.json({
    accounts: [
      {
        role: 'student',
        label: 'Student (Aarav Sharma · Block A)',
        email: 'aarav@bti.edu.in',
        passwordHint: 'Student@123',
      },
      {
        role: 'restaurant',
        label: 'Restaurant Partner (Paradise Biryani)',
        email: 'partner@paradise.demo',
        passwordHint: 'Partner@123',
      },
      {
        role: 'admin',
        label: 'Swiggy Admin (Analytics & Policy)',
        email: 'admin@swiggy.demo',
        passwordHint: 'Admin@123',
      },
    ],
  });
});

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(100),
  campusId: z.string().optional(),
  hostelId: z.string().optional(),
  studentId: z.string().trim().min(3).max(40).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  referralCodeUsed: z.string().trim().max(20).optional(),
  deliveryLocation: z
    .object({
      address: z.string().min(2).max(240),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      placeId: z.string().max(200).optional(),
      landmark: z.string().max(120).optional(),
    })
    .optional(),
});

app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data.' });
    return;
  }
  const { name, email, password, campusId, hostelId, studentId, phone, referralCodeUsed, deliveryLocation } = parsed.data;
  const lower = email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === lower)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const campus = (campusId && db.campuses.find((c) => c.id === campusId)) || db.campuses[0];
  const hostel =
    (hostelId && db.hostels.find((h) => h.id === hostelId && h.campusId === campus.id)) ||
    db.hostels.find((h) => h.campusId === campus.id) ||
    db.hostels[0];

  // Handle referral tracking if provided
  if (referralCodeUsed) {
    const referrer = db.users.find(
      (u) => u.referralCode.toUpperCase() === referralCodeUsed.toUpperCase()
    );
    if (referrer) {
      referrer.referralCount += 1;
      pushNotification(
        referrer.id,
        'Referral joined CampusBite',
        `${name} signed up with your referral code ${referrer.referralCode}.`,
        'deal'
      );
    }
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const newUser: InternalUser = {
    id: createId('user-stu'),
    name,
    email: lower,
    passwordHash,
    role: 'student',
    campusId: campus.id,
    hostelId: hostel.id,
    studentId: studentId || `DEMO-${crypto.randomInt(1000, 9999)}`,
    isVerified: true, // demo verification
    referralCode: makeCode('CB'),
    referralCount: 0,
    phone,
    favourites: [],
    deliveryLocation,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  saveStoreNow();

  const token = signToken(newUser);
  res.status(201).json({ token, user: sanitizeUser(newUser) });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid email and password.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!ok) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

app.get('/api/auth/me', requireAuth, (req: AuthRequest, res) => {
  res.json({ user: sanitizeUser(req.currentUser!) });
});

const deliveryLocationSchema = z.object({
  address: z.string().min(2).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  placeId: z.string().max(200).optional(),
  landmark: z.string().max(120).optional(),
});

const profileUpdateSchema = z.object({
  campusId: z.string().optional(),
  hostelId: z.string().optional(),
  phone: z.string().max(20).optional(),
  studentId: z.string().max(40).optional(),
  deliveryLocation: deliveryLocationSchema.optional(),
});

app.patch('/api/profile', requireAuth, (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile update payload.' });
    return;
  }
  const u = req.currentUser!;
  if (parsed.data.campusId) {
    if (!db.campuses.some((c) => c.id === parsed.data.campusId)) {
      res.status(400).json({ error: 'Invalid campus.' });
      return;
    }
    u.campusId = parsed.data.campusId;
  }
  if (parsed.data.hostelId) {
    const h = db.hostels.find((x) => x.id === parsed.data.hostelId);
    if (!h) {
      res.status(400).json({ error: 'Invalid hostel.' });
      return;
    }
    u.hostelId = h.id;
    u.campusId = h.campusId;
  }
  if (parsed.data.phone !== undefined) u.phone = parsed.data.phone;
  if (parsed.data.studentId !== undefined) u.studentId = parsed.data.studentId;
  if (parsed.data.deliveryLocation) u.deliveryLocation = parsed.data.deliveryLocation;
  res.json({ user: sanitizeUser(u) });
});

// ---------- CAMPUSES & RESTAURANTS ----------

app.get('/api/campuses', (_req, res) => {
  res.json({ campuses: db.campuses, hostels: db.hostels, policy });
});

app.get('/api/restaurants', (req, res) => {
  const campusId = typeof req.query.campusId === 'string' ? req.query.campusId : undefined;
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category : '';

  let list = db.restaurants;
  if (campusId) list = list.filter((r) => r.campusIds.includes(campusId));
  if (search) {
    list = list.filter(
      (r) =>
        r.name.toLowerCase().includes(search) ||
        r.cuisine.some((c) => c.toLowerCase().includes(search)) ||
        db.foodItems.some((fi) => fi.restaurantId === r.id && fi.name.toLowerCase().includes(search))
    );
  }
  if (category && category !== 'All') {
    list = list.filter(
      (r) =>
        r.cuisine.includes(category) ||
        db.foodItems.some((fi) => fi.restaurantId === r.id && fi.category === category)
    );
  }

  const enriched = list.map((r) => {
    const items = db.foodItems.filter((fi) => fi.restaurantId === r.id);
    const activeGroupsCount = db.groupOrders.filter(
      (g) => g.restaurantId === r.id && ['created', 'joining', 'min_achieved'].includes(g.stage)
    ).length;
    const minGroupPrice = items.length ? Math.min(...items.map((i) => i.groupPrice)) : 0;
    return { ...r, itemCount: items.length, activeGroupsCount, minGroupPrice };
  });

  res.json({ restaurants: enriched });
});

app.get('/api/restaurants/:id', (req, res) => {
  const r = db.restaurants.find((x) => x.id === req.params.id || x.slug === req.params.id);
  if (!r) {
    res.status(404).json({ error: 'Restaurant not found.' });
    return;
  }
  const items = db.foodItems.filter((fi) => fi.restaurantId === r.id);
  const activeGroups = db.groupOrders.filter(
    (g) => g.restaurantId === r.id && ['created', 'joining', 'min_achieved'].includes(g.stage)
  );
  res.json({ restaurant: r, items, activeGroups, policy });
});

// ---------- DEALS, FAVOURITES & NOTIFICATIONS ----------

app.get('/api/deals', (req, res) => {
  const campusId = typeof req.query.campusId === 'string' ? req.query.campusId : undefined;
  const list = campusId
    ? db.campusDeals.filter((d) => d.campusId === campusId && d.isActive)
    : db.campusDeals.filter((d) => d.isActive);
  res.json({ deals: list });
});

app.post('/api/favourites/toggle', requireAuth, (req: AuthRequest, res) => {
  const foodItemId = typeof req.body?.foodItemId === 'string' ? req.body.foodItemId : '';
  if (!db.foodItems.some((fi) => fi.id === foodItemId)) {
    res.status(404).json({ error: 'Food item not found.' });
    return;
  }
  const u = req.currentUser!;
  if (u.favourites.includes(foodItemId)) {
    u.favourites = u.favourites.filter((id) => id !== foodItemId);
  } else {
    u.favourites.push(foodItemId);
  }
  scheduleSaveStore();
  res.json({ favourites: u.favourites });
});

app.get('/api/notifications', requireAuth, (req: AuthRequest, res) => {
  const items = db.notifications
    .filter((n) => n.userId === req.currentUser!.id)
    .slice(0, 30);
  res.json({ notifications: items });
});

app.patch('/api/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
  db.notifications.forEach((n) => {
    if (n.userId === req.currentUser!.id) n.isRead = true;
  });
  res.json({ ok: true });
});

app.get('/api/items', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  let items = db.foodItems.filter((fi) => fi.isAvailable);
  if (category && category !== 'All') items = items.filter((fi) => fi.category === category);
  if (search) {
    items = items.filter(
      (fi) =>
        fi.name.toLowerCase().includes(search) || fi.category.toLowerCase().includes(search)
    );
  }
  const enriched = items.map((fi) => {
    const rest = db.restaurants.find((r) => r.id === fi.restaurantId);
    return { ...fi, restaurantName: rest?.name || 'Partner' };
  });
  res.json({ items: enriched });
});

// ---------- GROUP ORDERS ENGINE ----------

app.get('/api/groups', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const campusId = typeof req.query.campusId === 'string' ? req.query.campusId : undefined;
  const hostelId = typeof req.query.hostelId === 'string' ? req.query.hostelId : undefined;
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';

  let list = [...db.groupOrders];
  if (campusId && campusId !== 'all') list = list.filter((g) => g.campusId === campusId);
  if (hostelId && hostelId !== 'all') list = list.filter((g) => g.hostelId === hostelId);
  if (status === 'active') {
    list = list.filter((g) => ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage));
  } else if (status === 'open') {
    list = list.filter((g) => ['created', 'joining', 'min_achieved'].includes(g.stage));
  }
  list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  res.json({ groups: list, policy });
});

app.get('/api/groups/code/:code', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const rawInput = req.params.code || '';
  const normalized = normalizeLookupInput(rawInput);

  if (!normalized) {
    res.status(400).json({ error: 'Please enter a valid 6-character group invite code.' });
    return;
  }

  let matchedBy: 'code' | 'id' | 'otp' = 'code';
  let group = db.groupOrders.find(
    (g) => g.code.replace(/[^A-Za-z0-9]/g, '').toUpperCase() === normalized
  );

  if (!group) {
    group = db.groupOrders.find((g) => g.id.toLowerCase() === rawInput.trim().toLowerCase() || g.id.toLowerCase() === normalized.toLowerCase());
    if (group) matchedBy = 'id';
  }

  if (!group && /^\d{4}$/.test(normalized)) {
    const activeByOtp = db.groupOrders.filter(
      (g) =>
        g.deliveryOtp === normalized &&
        !['expired', 'cancelled'].includes(g.stage)
    );
    if (activeByOtp.length > 0) {
      group = activeByOtp[0];
      matchedBy = 'otp';
    }
  }

  if (!group) {
    const availableCodes = db.groupOrders
      .filter((g) => ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage))
      .slice(0, 5)
      .map((g) => g.code)
      .join(', ');
    res.status(404).json({
      error: `No group order found with code "${normalized}". Make sure both tabs are on the same app URL and copy the 6-character Invite Code from the orange banner.${availableCodes ? ` Active codes: ${availableCodes}.` : ''}`,
    });
    return;
  }

  const restaurant = db.restaurants.find((r) => r.id === group.restaurantId);
  const menuItems = db.foodItems.filter((fi) => fi.restaurantId === group.restaurantId && fi.isAvailable);
  res.json({ group, restaurant, menuItems, policy, matchedBy });
});

app.get('/api/groups/:id', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  const restaurant = db.restaurants.find((r) => r.id === group.restaurantId);
  const menuItems = db.foodItems.filter((fi) => fi.restaurantId === group.restaurantId && fi.isAvailable);
  res.json({ group, restaurant, menuItems, policy });
});

const cartItemSchema = z.object({
  foodItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(10),
  preferences: z.string().max(160).optional(),
});

const createGroupSchema = z.object({
  title: z.string().trim().min(3).max(80),
  restaurantId: z.string().min(1),
  hostelId: z.string().min(1),
  pickupPoint: z.string().trim().min(2).max(240),
  deliveryLocation: deliveryLocationSchema.optional(),
  minGroupSize: z.number().int().min(3).max(30),
  maxGroupSize: z.number().int().min(4).max(50),
  durationMins: z.number().int().min(5).max(180),
  items: z.array(cartItemSchema).min(1),
});

function hydrateCartItems(restaurantId: string, rawItems: z.infer<typeof cartItemSchema>[]): CartItem[] {
  const out: CartItem[] = [];
  for (const raw of rawItems) {
    const fi = db.foodItems.find((x) => x.id === raw.foodItemId && x.restaurantId === restaurantId);
    if (!fi || !fi.isAvailable) {
      throw new Error(`Item ${raw.foodItemId} is unavailable at this restaurant.`);
    }
    out.push({
      foodItemId: fi.id,
      name: fi.name,
      quantity: raw.quantity,
      individualPrice: fi.individualPrice,
      basicGroupPrice: fi.basicGroupPrice,
      groupPrice: fi.groupPrice,
      isVeg: fi.isVeg,
      category: fi.category,
      image: fi.image,
      preferences: raw.preferences,
    });
  }
  return out;
}

app.post('/api/groups', requireAuth, (req: AuthRequest, res) => {
  const parsed = createGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid group order details.' });
    return;
  }
  const data = parsed.data;
  if (data.maxGroupSize < data.minGroupSize) {
    res.status(400).json({ error: 'Maximum group size must be at least the minimum group size.' });
    return;
  }
  const rest = db.restaurants.find((r) => r.id === data.restaurantId);
  const hostel = db.hostels.find((h) => h.id === data.hostelId);
  if (!rest || !hostel) {
    res.status(400).json({ error: 'Invalid restaurant or hostel selection.' });
    return;
  }
  const campus = db.campuses.find((c) => c.id === hostel.campusId)!;

  let cartItems: CartItem[];
  try {
    cartItems = hydrateCartItems(rest.id, data.items);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
    return;
  }

  const featured = db.foodItems.find((fi) => fi.id === cartItems[0].foodItemId)!;
  const user = req.currentUser!;
  const groupId = createId('grp');
  const code = makeCode(rest.name.slice(0, 2).toUpperCase().replace(/[^A-Z]/g, 'C'));

  const nowIso = new Date().toISOString();
  const closesAt = new Date(Date.now() + data.durationMins * 60_000).toISOString();

  const group: GroupOrder = {
    id: groupId,
    code,
    title: data.title,
    campusId: campus.id,
    hostelId: hostel.id,
    hostelName: hostel.name,
    campusName: campus.shortName,
    restaurantId: rest.id,
    restaurantName: rest.name,
    restaurantImage: rest.image,
    creatorId: user.id,
    creatorName: user.name,
    featuredItemId: featured.id,
    featuredItemName: featured.name,
    featuredImage: featured.image,
    pickupPoint: data.deliveryLocation?.address || data.pickupPoint,
    deliveryLocation: data.deliveryLocation,
    deliveryOtp: String(crypto.randomInt(1000, 9999)),
    otpVerified: false,
    minGroupSize: data.minGroupSize,
    basicTierMinSize: Math.min(policy.basicTierMinSize, Math.max(2, Math.ceil(data.minGroupSize / 2))),
    maxGroupSize: data.maxGroupSize,
    closesAt,
    stage: 'joining',
    activeTier: 'individual',
    participants: [
      {
        id: createId('part'),
        groupOrderId: groupId,
        userId: user.id,
        userName: user.name,
        hostelName: hostel.name,
        items: cartItems,
        paymentStatus: 'pending',
        paidAmount: 0,
        joinedAt: nowIso,
      },
    ],
    sampleIndividualPrice: featured.individualPrice,
    sampleBasicPrice: featured.basicGroupPrice,
    sampleGroupPrice: featured.groupPrice,
    allowBasicTier: rest.allowBasicGroupTier,
    estimatedSingleDeliveryFee: policy.singleOrderDeliveryCost,
    estimatedBatchDeliveryCost: getBatchDeliveryCost(data.minGroupSize, policy),
    marginViable: true,
    estimatedContributionMarginPct: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
    isDemo: true,
    historyEvents: [
      {
        stage: 'created',
        message: `${user.name} created group "${data.title}" (${code}) for ${hostel.name}.`,
        timestamp: nowIso,
      },
    ],
  };

  refreshGroupTierAndMargin(group);
  db.groupOrders.unshift(group);
  pushNotification(
    user.id,
    `Group ${code} created · OTP ${group.deliveryOtp}`,
    `Share code ${code} with friends. All group members share delivery OTP ${group.deliveryOtp} for rider handover.`,
    'group',
    group.id
  );
  broadcastGroupUpdate(group, 'group:created');

  res.status(201).json({ group });
});

const joinGroupSchema = z.object({
  items: z.array(cartItemSchema).min(1),
  notes: z.string().max(160).optional(),
});

app.post('/api/groups/:id/join', requireAuth, (req: AuthRequest, res) => {
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  if (!['created', 'joining', 'min_achieved'].includes(group.stage)) {
    res.status(400).json({ error: 'This group order is no longer accepting new participants.' });
    return;
  }
  const user = req.currentUser!;
  if (group.participants.some((p) => p.userId === user.id)) {
    res.status(409).json({ error: 'You have already joined this group order.' });
    return;
  }
  if (group.participants.length >= group.maxGroupSize) {
    res.status(400).json({ error: 'This group order has reached its maximum size.' });
    return;
  }

  const parsed = joinGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Select at least one item.' });
    return;
  }

  let cartItems: CartItem[];
  try {
    cartItems = hydrateCartItems(group.restaurantId, parsed.data.items);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
    return;
  }

  const hostel = db.hostels.find((h) => h.id === user.hostelId);
  const prevTier = group.activeTier;

  group.participants.push({
    id: createId('part'),
    groupOrderId: group.id,
    userId: user.id,
    userName: user.name,
    hostelName: hostel?.name || group.hostelName,
    items: cartItems,
    notes: parsed.data.notes,
    paymentStatus: 'pending',
    paidAmount: 0,
    joinedAt: new Date().toISOString(),
  });

  group.historyEvents.push({
    stage: group.stage,
    message: `${user.name} joined (${group.participants.length}/${group.minGroupSize}).`,
    timestamp: new Date().toISOString(),
  });

  refreshGroupTierAndMargin(group);

  if (!group.deliveryOtp) {
    group.deliveryOtp = String(crypto.randomInt(1000, 9999));
  }
  pushNotification(
    user.id,
    `Joined ${group.title} · Shared OTP: ${group.deliveryOtp}`,
    `Your group shares one delivery OTP (${group.deliveryOtp}). Give it to the rider at handover to validate the order.`,
    'group',
    group.id
  );

  if (prevTier !== group.activeTier) {
    const label =
      group.activeTier === 'full_group'
        ? `Full Group Deal (₹${group.sampleGroupPrice})`
        : `Basic Group Deal (₹${group.sampleBasicPrice})`;
    for (const p of group.participants) {
      pushNotification(
        p.userId,
        `${group.title}: ${label} unlocked!`,
        `Your group hit ${group.participants.length} members. Shared Delivery OTP: ${group.deliveryOtp}. Complete checkout to lock your meal.`,
        'deal',
        group.id
      );
    }
  }

  broadcastGroupUpdate(group, 'group:participant_joined');
  res.json({ group });
});

app.put('/api/groups/:id/cart', requireAuth, (req: AuthRequest, res) => {
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  const participant = group.participants.find((p) => p.userId === req.currentUser!.id);
  if (!participant) {
    res.status(404).json({ error: 'Join this group first to edit your items.' });
    return;
  }
  if (participant.paymentStatus === 'paid') {
    res.status(400).json({ error: 'Cannot modify items after payment is confirmed.' });
    return;
  }
  const parsed = joinGroupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide at least one valid item.' });
    return;
  }
  try {
    participant.items = hydrateCartItems(group.restaurantId, parsed.data.items);
    participant.notes = parsed.data.notes;
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
    return;
  }
  group.updatedAt = new Date().toISOString();
  broadcastGroupUpdate(group, 'group:updated');
  res.json({ group });
});

app.post('/api/groups/:id/leave', requireAuth, (req: AuthRequest, res) => {
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  if (!['created', 'joining', 'min_achieved'].includes(group.stage)) {
    res.status(400).json({ error: 'Cannot leave after orders are locked with the restaurant.' });
    return;
  }
  const idx = group.participants.findIndex((p) => p.userId === req.currentUser!.id);
  if (idx === -1) {
    res.status(404).json({ error: 'You are not in this group.' });
    return;
  }
  const part = group.participants[idx];
  // Simulated refund if student had already paid before leaving
  if (part.paymentStatus === 'paid' && part.orderId) {
    const ord = db.individualOrders.find((o) => o.id === part.orderId);
    if (ord) {
      ord.paymentStatus = 'refunded';
      ord.stage = 'cancelled';
    }
    const pay = db.payments.find((p) => p.orderId === part.orderId);
    if (pay) {
      pay.status = 'refunded';
      pay.refundReason = 'Student left group before lock deadline (simulated refund).';
    }
    pushNotification(
      req.currentUser!.id,
      'Simulated refund processed',
      `₹${part.paidAmount} refunded for leaving ${group.title}.`,
      'refund',
      group.id
    );
  }
  group.participants.splice(idx, 1);
  group.historyEvents.push({
    stage: group.stage,
    message: `${req.currentUser!.name} left the group.`,
    timestamp: new Date().toISOString(),
  });
  refreshGroupTierAndMargin(group);
  broadcastGroupUpdate(group, 'group:updated');
  res.json({ group });
});

const checkoutSchema = z.object({
  paymentMethod: z.enum(['upi', 'card', 'wallet', 'netbanking', 'paylater', 'cash']),
  paymentDetail: z.string().max(120).optional(),
  deliveryLocation: deliveryLocationSchema.optional(),
});

app.post('/api/groups/:id/checkout', requireAuth, (req: AuthRequest, res) => {
  const parsed = checkoutSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a valid payment method.' });
    return;
  }
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  const rest = db.restaurants.find((r) => r.id === group.restaurantId)!;
  if (parsed.data.paymentMethod === 'cash' && !rest.allowCashOnDelivery) {
    res.status(400).json({ error: `${rest.name} does not accept Cash at Pickup.` });
    return;
  }
  const participant = group.participants.find((p) => p.userId === req.currentUser!.id);
  if (!participant) {
    res.status(400).json({ error: 'Join this group order before checking out.' });
    return;
  }
  if (participant.paymentStatus === 'paid' && participant.orderId) {
    const existing = db.individualOrders.find((o) => o.id === participant.orderId);
    res.json({ order: existing, group });
    return;
  }

  refreshGroupTierAndMargin(group);
  const charges = calculateStudentOrderCharges(
    participant.items,
    'group',
    group.activeTier,
    policy
  );

  const ordId = createId('ord');
  const payId = createId('pay');
  const nowIso = new Date().toISOString();
  const order: IndividualOrder = {
    id: ordId,
    orderCode: `CB-${crypto.randomInt(1000, 9999)}-${group.code.slice(0, 3)}`,
    userId: req.currentUser!.id,
    userName: req.currentUser!.name,
    campusId: group.campusId,
    hostelId: group.hostelId,
    hostelName: group.hostelName,
    restaurantId: rest.id,
    restaurantName: rest.name,
    groupOrderId: group.id,
    groupCode: group.code,
    orderType: 'group',
    pricingTier: charges.pricingTier,
    items: participant.items.map((ci) => {
      const unitApplied = getUnitPriceForTier(ci, charges.pricingTier);
      return {
        foodItemId: ci.foodItemId,
        name: ci.name,
        quantity: ci.quantity,
        unitIndividualPrice: ci.individualPrice,
        unitAppliedPrice: unitApplied,
        lineTotal: round2(unitApplied * ci.quantity),
        preferences: ci.preferences,
      };
    }),
    foodSubtotalAtIndividual: charges.foodSubtotalAtIndividual,
    foodSubtotalApplied: charges.foodSubtotalApplied,
    groupDiscount: charges.groupDiscount,
    packagingFee: charges.packagingFee,
    platformFee: charges.platformFee,
    deliveryFeeCharged: charges.deliveryFeeCharged,
    estimatedDeliverySavings: charges.estimatedDeliverySavings,
    taxAmount: charges.taxAmount,
    finalPayable: charges.finalPayable,
    paymentMethod: parsed.data.paymentMethod,
    paymentDetail: parsed.data.paymentDetail,
    paymentStatus: 'paid',
    paymentId: payId,
    stage: group.stage,
    pickupPoint: parsed.data.deliveryLocation?.address || group.pickupPoint,
    deliveryLocation: parsed.data.deliveryLocation || group.deliveryLocation,
    pickupOtp: (group.deliveryOtp ||= String(crypto.randomInt(1000, 9999))),
    isDemo: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const payment: Payment = {
    id: payId,
    orderId: ordId,
    userId: req.currentUser!.id,
    groupOrderId: group.id,
    amount: charges.finalPayable,
    method: parsed.data.paymentMethod,
    detail: parsed.data.paymentDetail,
    status: 'paid',
    transactionRef: `SIM-${parsed.data.paymentMethod.toUpperCase()}-${crypto.randomInt(100000, 999999)}`,
    isSimulated: true,
    createdAt: nowIso,
  };

  db.individualOrders.unshift(order);
  db.payments.unshift(payment);

  participant.paymentStatus = 'paid';
  participant.paidAmount = charges.finalPayable;
  participant.orderId = ordId;
  participant.paymentId = payId;
  participant.pricingTierAtPayment = charges.pricingTier;

  pushNotification(
    req.currentUser!.id,
    `Payment confirmed (${order.orderCode}) · OTP ${order.pickupOtp}`,
    `Paid ₹${charges.finalPayable.toFixed(2)} via ${parsed.data.paymentDetail || parsed.data.paymentMethod.toUpperCase()} (simulated). Shared Group OTP for all members: ${order.pickupOtp}.`,
    'payment',
    group.id
  );

  broadcastGroupUpdate(group, 'group:updated');
  res.status(201).json({ order, payment, group });
});

// Lock group manually (for demo / creator / admin)
app.post('/api/groups/:id/lock', requireAuth, (req: AuthRequest, res) => {
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  const u = req.currentUser!;
  if (group.creatorId !== u.id && u.role !== 'admin' && u.role !== 'restaurant') {
    res.status(403).json({ error: 'Only the group creator, restaurant, or admin can lock this group.' });
    return;
  }
  if (group.participants.length < group.minGroupSize && !group.allowBasicTier) {
    res.status(400).json({ error: 'Minimum group size has not been achieved.' });
    return;
  }
  group.stage = 'locked';
  group.historyEvents.push({
    stage: 'locked',
    message: `Orders locked at ${group.participants.length} students (${group.activeTier.replace('_', ' ')} tier). Sent to ${group.restaurantName}.`,
    timestamp: new Date().toISOString(),
  });
  group.updatedAt = new Date().toISOString();
  db.individualOrders.forEach((o) => {
    if (o.groupOrderId === group.id) o.stage = 'locked';
  });
  if (!group.deliveryOtp) {
    group.deliveryOtp = String(crypto.randomInt(1000, 9999));
  }
  group.participants.forEach((p) =>
    pushNotification(
      p.userId,
      `${group.title} locked · Shared OTP: ${group.deliveryOtp}`,
      `Batch order sent to ${group.restaurantName}. All group members share OTP ${group.deliveryOtp} for rider validation.`,
      'status',
      group.id
    )
  );
  broadcastGroupUpdate(group, 'group:stage_changed');
  res.json({ group });
});

// Rider OTP Validation — verifies the shared 4-digit group OTP and completes the entire group order
const verifyOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'Enter a valid 4-digit numeric OTP.'),
});

app.post('/api/groups/:id/verify-otp', requireAuth, (req: AuthRequest, res) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid 4-digit OTP.' });
    return;
  }
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  if (['expired', 'cancelled'].includes(group.stage)) {
    res.status(400).json({ error: 'Cannot verify OTP for a cancelled or expired group order.' });
    return;
  }
  if (group.otpVerified) {
    res.json({ group, alreadyVerified: true, message: 'Order OTP was already verified.' });
    return;
  }
  if (!group.deliveryOtp) {
    group.deliveryOtp = String(crypto.randomInt(1000, 9999));
  }
  if (parsed.data.otp !== group.deliveryOtp) {
    res.status(400).json({
      error: 'Incorrect OTP. Please ask the group members for the 4-digit delivery OTP shown on their dashboard.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  group.otpVerified = true;
  group.otpVerifiedAt = nowIso;
  group.otpVerifiedBy = req.currentUser?.name || 'Delivery Partner';
  group.stage = 'completed';
  group.updatedAt = nowIso;
  group.historyEvents.push({
    stage: 'completed',
    message: `Rider verified shared OTP ${group.deliveryOtp} — order handed over & completed for all ${group.participants.length} group members.`,
    timestamp: nowIso,
  });

  db.individualOrders.forEach((o) => {
    if (o.groupOrderId === group.id) {
      o.stage = 'completed';
      o.updatedAt = nowIso;
    }
  });

  group.participants.forEach((p) =>
    pushNotification(
      p.userId,
      `${group.title} Delivered & Verified!`,
      `Rider verified shared OTP ${group.deliveryOtp}. Enjoy your meal from ${group.restaurantName}!`,
      'status',
      group.id
    )
  );

  broadcastGroupUpdate(group, 'group:stage_changed');
  res.json({
    group,
    verified: true,
    message: `OTP ${group.deliveryOtp} verified! Order marked delivered for all ${group.participants.length} members.`,
  });
});

// Simulate deadline missed -> deal NOT unlocked, refunds triggered if paid
app.post('/api/groups/:id/simulate-expire', requireAuth, (req: AuthRequest, res) => {
  const group = db.groupOrders.find((g) => g.id === req.params.id);
  if (!group) {
    res.status(404).json({ error: 'Group order not found.' });
    return;
  }
  if (group.participants.length >= group.minGroupSize) {
    res.status(400).json({ error: 'Group already reached its minimum size and cannot expire unmet.' });
    return;
  }
  group.stage = 'expired';
  group.activeTier = 'individual';
  group.historyEvents.push({
    stage: 'expired',
    message: `Deadline ended with ${group.participants.length}/${group.minGroupSize} students. Group discount not activated; simulated refunds initiated for prepaid participants.`,
    timestamp: new Date().toISOString(),
  });
  group.updatedAt = new Date().toISOString();

  let refundCount = 0;
  for (const p of group.participants) {
    if (p.paymentStatus === 'paid') {
      p.paymentStatus = 'refunded';
      refundCount += 1;
      if (p.orderId) {
        const ord = db.individualOrders.find((o) => o.id === p.orderId);
        if (ord) {
          ord.paymentStatus = 'refunded';
          ord.stage = 'expired';
        }
        const pay = db.payments.find((x) => x.orderId === p.orderId);
        if (pay) {
          pay.status = 'refunded';
          pay.refundReason = 'Group did not reach minimum size before deadline (simulated refund).';
        }
      }
      pushNotification(
        p.userId,
        `Refund processed for ${group.title}`,
        `Minimum group size wasn't met. ₹${p.paidAmount.toFixed(2)} refunded (simulated).`,
        'refund',
        group.id
      );
    }
  }
  broadcastGroupUpdate(group, 'group:cancelled');
  res.json({ group, refundCount });
});

// Restaurant / Admin stage transitions
const stageSchema = z.object({
  stage: z.enum(['locked', 'preparing', 'ready', 'completed', 'cancelled']),
  reason: z.string().max(180).optional(),
});

app.patch(
  '/api/groups/:id/status',
  requireAuth,
  requireRole('restaurant', 'admin'),
  (req: AuthRequest, res) => {
    const parsed = stageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid status update.' });
      return;
    }
    const group = db.groupOrders.find((g) => g.id === req.params.id);
    if (!group) {
      res.status(404).json({ error: 'Group order not found.' });
      return;
    }
    if (
      req.currentUser!.role === 'restaurant' &&
      req.currentUser!.restaurantId !== group.restaurantId
    ) {
      res.status(403).json({ error: 'You can only manage orders for your own restaurant.' });
      return;
    }
    const { stage, reason } = parsed.data;
    group.stage = stage as GroupStage;
    if (reason) group.rejectionReason = reason;
    if (!group.deliveryOtp) {
      group.deliveryOtp = String(crypto.randomInt(1000, 9999));
    }
    const labels: Record<string, string> = {
      locked: `Restaurant accepted the consolidated batch. Shared OTP: ${group.deliveryOtp}.`,
      preparing: `${group.restaurantName} started preparing all parcels. Shared OTP: ${group.deliveryOtp}.`,
      ready: `Order is out for handover at ${group.pickupPoint}! Give shared OTP ${group.deliveryOtp} to the rider.`,
      completed: `Consolidated order completed at ${group.pickupPoint}.`,
      cancelled: `Restaurant rejected the order${reason ? `: ${reason}` : ''}. Simulated refunds issued.`,
    };
    group.historyEvents.push({
      stage,
      message: labels[stage],
      timestamp: new Date().toISOString(),
    });
    group.updatedAt = new Date().toISOString();

    db.individualOrders.forEach((o) => {
      if (o.groupOrderId === group.id) {
        o.stage = stage;
        if (stage === 'cancelled') o.paymentStatus = 'refunded';
      }
    });
    if (stage === 'cancelled') {
      group.participants.forEach((p) => {
        if (p.paymentStatus === 'paid') p.paymentStatus = 'refunded';
      });
    }
    group.participants.forEach((p) =>
      pushNotification(
        p.userId,
        `${group.title}: ${stage.charAt(0).toUpperCase() + stage.slice(1)}`,
        labels[stage],
        stage === 'cancelled' ? 'refund' : 'status',
        group.id
      )
    );
    broadcastGroupUpdate(group, 'group:stage_changed');
    res.json({ group });
  }
);

// ---------- INDIVIDUAL ORDERS (NO GROUP DISCOUNT ENFORCED) ----------

const individualOrderSchema = z.object({
  restaurantId: z.string().min(1),
  hostelId: z.string().min(1),
  items: z.array(cartItemSchema).min(1),
  paymentMethod: z.enum(['upi', 'card', 'wallet', 'netbanking', 'paylater', 'cash']),
  paymentDetail: z.string().max(120).optional(),
  deliveryLocation: deliveryLocationSchema.optional(),
});

app.post('/api/orders/individual', requireAuth, (req: AuthRequest, res) => {
  const parsed = individualOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order details.' });
    return;
  }
  const rest = db.restaurants.find((r) => r.id === parsed.data.restaurantId);
  const hostel = db.hostels.find((h) => h.id === parsed.data.hostelId);
  if (!rest || !hostel) {
    res.status(400).json({ error: 'Invalid restaurant or hostel.' });
    return;
  }
  if (parsed.data.paymentMethod === 'cash' && !rest.allowCashOnDelivery) {
    res.status(400).json({ error: `${rest.name} does not accept Cash on Delivery.` });
    return;
  }

  let cartItems: CartItem[];
  try {
    cartItems = hydrateCartItems(rest.id, parsed.data.items);
  } catch (e) {
    res.status(400).json({ error: (e as Error).message });
    return;
  }

  // Strictly enforce NO group discount on individual orders
  const charges = calculateStudentOrderCharges(cartItems, 'individual', 'individual', policy);
  if (charges.foodSubtotalApplied < rest.minOrderValue) {
    res.status(400).json({
      error: `Minimum order value at ${rest.name} is ₹${rest.minOrderValue}.`,
    });
    return;
  }

  const ordId = createId('ord');
  const payId = createId('pay');
  const nowIso = new Date().toISOString();
  const order: IndividualOrder = {
    id: ordId,
    orderCode: `IND-${crypto.randomInt(1000, 9999)}`,
    userId: req.currentUser!.id,
    userName: req.currentUser!.name,
    campusId: hostel.campusId,
    hostelId: hostel.id,
    hostelName: hostel.name,
    restaurantId: rest.id,
    restaurantName: rest.name,
    orderType: 'individual',
    pricingTier: 'individual',
    items: cartItems.map((ci) => ({
      foodItemId: ci.foodItemId,
      name: ci.name,
      quantity: ci.quantity,
      unitIndividualPrice: ci.individualPrice,
      unitAppliedPrice: ci.individualPrice,
      lineTotal: round2(ci.individualPrice * ci.quantity),
      preferences: ci.preferences,
    })),
    foodSubtotalAtIndividual: charges.foodSubtotalAtIndividual,
    foodSubtotalApplied: charges.foodSubtotalApplied,
    groupDiscount: 0,
    packagingFee: charges.packagingFee,
    platformFee: charges.platformFee,
    deliveryFeeCharged: charges.deliveryFeeCharged,
    estimatedDeliverySavings: 0,
    taxAmount: charges.taxAmount,
    finalPayable: charges.finalPayable,
    paymentMethod: parsed.data.paymentMethod,
    paymentDetail: parsed.data.paymentDetail,
    paymentStatus: 'paid',
    paymentId: payId,
    stage: 'preparing',
    pickupPoint: parsed.data.deliveryLocation?.address || hostel.pickupPoints[0],
    deliveryLocation: parsed.data.deliveryLocation,
    pickupOtp: String(crypto.randomInt(1000, 9999)),
    isDemo: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const payment: Payment = {
    id: payId,
    orderId: ordId,
    userId: req.currentUser!.id,
    amount: charges.finalPayable,
    method: parsed.data.paymentMethod,
    detail: parsed.data.paymentDetail,
    status: 'paid',
    transactionRef: `SIM-IND-${crypto.randomInt(100000, 999999)}`,
    isSimulated: true,
    createdAt: nowIso,
  };

  db.individualOrders.unshift(order);
  db.payments.unshift(payment);
  scheduleSaveStore();
  pushNotification(
    req.currentUser!.id,
    `Individual order ${order.orderCode} placed`,
    `Standard menu pricing applied (₹${charges.finalPayable.toFixed(2)}). Join a group next time to save!`,
    'payment'
  );
  io.to('admin:analytics').emit('analytics:dirty', { orderId: ordId });
  res.status(201).json({ order, payment });
});

app.get('/api/orders/my', requireAuth, (req: AuthRequest, res) => {
  const orders = db.individualOrders.filter((o) => o.userId === req.currentUser!.id);
  res.json({ orders });
});

app.get('/api/orders/:id', requireAuth, (req: AuthRequest, res) => {
  const order = db.individualOrders.find((o) => o.id === req.params.id);
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  if (
    order.userId !== req.currentUser!.id &&
    req.currentUser!.role === 'student'
  ) {
    res.status(403).json({ error: 'You cannot view another student order.' });
    return;
  }
  const payment = db.payments.find((p) => p.orderId === order.id);
  res.json({ order, payment });
});

// ---------- RESTAURANT PARTNER PORTAL ----------

app.get('/api/restaurant/dashboard', requireAuth, requireRole('restaurant', 'admin'), (req: AuthRequest, res) => {
  const requestedId =
    typeof req.query.restaurantId === 'string' && req.currentUser!.role === 'admin'
      ? req.query.restaurantId
      : req.currentUser!.restaurantId || db.restaurants[0].id;

  const restaurant = db.restaurants.find((r) => r.id === requestedId);
  if (!restaurant) {
    res.status(404).json({ error: 'Restaurant not found.' });
    return;
  }
  const items = db.foodItems.filter((fi) => fi.restaurantId === restaurant.id);
  const incomingGroupOrders = db.groupOrders.filter((g) => g.restaurantId === restaurant.id);
  const rOrders = db.individualOrders.filter(
    (o) => o.restaurantId === restaurant.id && o.paymentStatus === 'paid'
  );
  const dailyRevenue = round2(rOrders.reduce((s, o) => s + o.foodSubtotalApplied, 0));
  const avgGroupSize = incomingGroupOrders.length
    ? round2(
        incomingGroupOrders.reduce((s, g) => s + g.participants.length, 0) /
          incomingGroupOrders.length
      )
    : 0;

  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const volumeChart = days.map((day, idx) => ({
    day,
    groupOrders: 3 + ((idx * 2 + restaurant.name.length) % 6),
    individualOrders: 2 + (idx % 3),
    revenue: 4200 + ((idx * 950 + restaurant.reviewCount) % 4800),
  }));

  const popularItems = items
    .map((i) => ({
      name: i.name,
      orders: i.ordersCount,
      revenue: round2(i.ordersCount * i.groupPrice),
      marginPct: round2(
        ((i.groupPrice * (1 - restaurant.commissionRate) - i.costEstimate) / i.groupPrice) * 100
      ),
    }))
    .sort((a, b) => b.orders - a.orders);

  const payload: RestaurantDashboardPayload = {
    restaurant,
    items,
    incomingGroupOrders,
    metrics: {
      dailyRevenue,
      totalOrders: rOrders.length,
      activeGroupOrders: incomingGroupOrders.filter((g) =>
        ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage)
      ).length,
      avgGroupSize,
      repeatCampusRate: 68.4,
    },
    volumeChart,
    popularItems,
  };
  res.json(payload);
});

const foodItemPayloadSchema = z.object({
  name: z.string().trim().min(2).max(90),
  description: z.string().trim().min(5).max(240),
  category: z.enum(['Biryani', 'South Indian', 'North Indian', 'Pizza', 'Burgers', 'Rolls', 'Chinese']),
  isVeg: z.boolean(),
  individualPrice: z.number().positive().max(2000),
  basicGroupPrice: z.number().positive().max(2000),
  groupPrice: z.number().positive().max(2000),
  costEstimate: z.number().positive().max(1500),
  minGroupSize: z.number().int().min(3).max(40),
  isAvailable: z.boolean().optional(),
  isBestseller: z.boolean().optional(),
  image: z.string().optional(),
});

app.post('/api/restaurants/:id/items', requireAuth, requireRole('restaurant', 'admin'), (req: AuthRequest, res) => {
  const rest = db.restaurants.find((r) => r.id === req.params.id);
  if (!rest) {
    res.status(404).json({ error: 'Restaurant not found.' });
    return;
  }
  if (req.currentUser!.role === 'restaurant' && req.currentUser!.restaurantId !== rest.id) {
    res.status(403).json({ error: 'Unauthorized restaurant edit.' });
    return;
  }
  const parsed = foodItemPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu item data.' });
    return;
  }
  const check = evaluateDealMargin(parsed.data, rest, policy);
  if (!check.viable) {
    res.status(400).json({ error: check.reason || 'Price violates margin threshold.' });
    return;
  }

  const categoryImageMap: Record<string, string> = {
    Biryani: '/src/assets/images/food_biryani_1797685649826.jpg',
    'South Indian': '/src/assets/images/food_dosa_1797685653101.jpg',
    Pizza: '/src/assets/images/food_pizza_1797685651950.jpg',
    'North Indian': '/src/assets/images/food_north_indian_1797685651671.jpg',
    Burgers: '/src/assets/images/food_burger_rolls_1797685649223.jpg',
    Rolls: '/src/assets/images/food_burger_rolls_1797685649223.jpg',
    Chinese: '/src/assets/images/food_north_indian_1797685651671.jpg',
  };

  const newItem: FoodItem = {
    id: createId('item'),
    restaurantId: rest.id,
    name: parsed.data.name,
    description: parsed.data.description,
    category: parsed.data.category,
    isVeg: parsed.data.isVeg,
    individualPrice: parsed.data.individualPrice,
    basicGroupPrice: parsed.data.basicGroupPrice,
    groupPrice: parsed.data.groupPrice,
    costEstimate: parsed.data.costEstimate,
    minGroupSize: parsed.data.minGroupSize,
    isBestseller: parsed.data.isBestseller ?? false,
    isAvailable: parsed.data.isAvailable ?? true,
    image: parsed.data.image || categoryImageMap[parsed.data.category] || rest.image,
    prepTimeMins: 16,
    ordersCount: 0,
  };
  db.foodItems.push(newItem);
  scheduleSaveStore();
  io.emit('menu:updated', { restaurantId: rest.id });
  res.status(201).json({ item: newItem, marginCheck: check });
});

app.put('/api/items/:id', requireAuth, requireRole('restaurant', 'admin'), (req: AuthRequest, res) => {
  const item = db.foodItems.find((fi) => fi.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Menu item not found.' });
    return;
  }
  const rest = db.restaurants.find((r) => r.id === item.restaurantId)!;
  if (req.currentUser!.role === 'restaurant' && req.currentUser!.restaurantId !== rest.id) {
    res.status(403).json({ error: 'Unauthorized menu edit.' });
    return;
  }
  const parsed = foodItemPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid menu item update.' });
    return;
  }
  const check = evaluateDealMargin(parsed.data, rest, policy);
  if (!check.viable) {
    res.status(400).json({ error: check.reason || 'Deal violates margin rules.' });
    return;
  }
  Object.assign(item, {
    ...parsed.data,
    isAvailable: parsed.data.isAvailable ?? item.isAvailable,
    isBestseller: parsed.data.isBestseller ?? item.isBestseller,
  });
  scheduleSaveStore();
  io.emit('menu:updated', { restaurantId: rest.id });
  res.json({ item, marginCheck: check });
});

app.delete('/api/items/:id', requireAuth, requireRole('restaurant', 'admin'), (req: AuthRequest, res) => {
  const idx = db.foodItems.findIndex((fi) => fi.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Menu item not found.' });
    return;
  }
  const item = db.foodItems[idx];
  if (req.currentUser!.role === 'restaurant' && req.currentUser!.restaurantId !== item.restaurantId) {
    res.status(403).json({ error: 'Unauthorized delete.' });
    return;
  }
  db.foodItems.splice(idx, 1);
  scheduleSaveStore();
  io.emit('menu:updated', { restaurantId: item.restaurantId });
  res.json({ ok: true });
});

// ---------- SWIGGY ADMIN ANALYTICS & POLICY ----------

app.get('/api/admin/analytics', requireAuth, requireRole('admin'), (_req, res) => {
  res.json(computeAdminAnalytics());
});

const policyUpdateSchema = z.object({
  defaultMinGroupSize: z.number().int().min(3).max(25).optional(),
  basicTierMinSize: z.number().int().min(2).max(15).optional(),
  minContributionMarginPct: z.number().min(0).max(25).optional(),
  maxGroupDiscountPct: z.number().min(5).max(50).optional(),
  groupDeliveryFeePerStudent: z.number().min(0).max(30).optional(),
});

app.patch('/api/admin/policy', requireAuth, requireRole('admin'), (req, res) => {
  const parsed = policyUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid policy parameters.' });
    return;
  }
  policy = { ...policy, ...parsed.data };
  db.groupOrders.forEach((g) => refreshGroupTierAndMargin(g));
  scheduleSaveStore();
  io.to('admin:analytics').emit('analytics:dirty', { reason: 'policy_updated' });
  res.json({ policy, analytics: computeAdminAnalytics() });
});

// Error handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[Server Error]', err.message);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Swiggy CampusBite server listening on http://localhost:${PORT}`);
    void connectOptionalMongo();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
