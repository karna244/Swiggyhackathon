# Swiggy CampusBite — Collective Campus Food Ordering (Prototype)

> **Important Notice**: All restaurants, campuses, payments, delivery cost savings, and analytics figures in this prototype are **simulated demo data**. No live Swiggy integration or real payment processing is performed.

**"Make food affordable through collective demand, not unlimited discounts."**

Swiggy CampusBite enables verified college hostel students to pool individual restaurant orders into one consolidated batch delivery. Once the minimum group size is reached, exclusive restaurant group prices and shared delivery savings unlock — while maintaining positive estimated platform contribution margins.

---

## Key Business Rules Enforced

1. **No Group Discounts on Solo Orders**: Individual orders always pay full menu prices and solo delivery fees.
2. **Tiered Group Unlocking**:
   - `1–2 students`: Individual pricing
   - `3–4 students`: Basic group tier (if restaurant enables it)
   - `5+ students`: Full campus group deal + shared hostel delivery
3. **Separate Bills & Payments**: Every student maintains their own cart, order summary, payment record, and unique pickup OTP.
4. **Margin Guardrails**: Restaurant deal creation and active groups are validated against commission, payment gateway cost, batch delivery cost, discount cap, and minimum contribution margin threshold.
5. **Unmet Deadline Protection**: If a group misses its minimum size before the deadline, exclusive deals are blocked and simulated refunds are processed for prepaid participants.

---

## Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, Recharts, Lucide React, Socket.IO Client
- **Backend**: Node.js, Express, Socket.IO, JWT Auth (`jsonwebtoken`), Password Hashing (`bcryptjs`), Zod Validation
- **Database Models**: Mongoose schemas for all 11 collections (`server/models/schemas.ts`) — runs out of the box with a seeded in-memory store, and connects to MongoDB automatically when `MONGODB_URI` is set.

---

## Local Setup & Execution

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Configure environment variables
cp .env.example .env
# Set MONGODB_URI to connect a live MongoDB instance (optional)
# Set JWT_SECRET for persistent session signing (optional)

# 3. (Optional) Seed MongoDB if MONGODB_URI is set
npx tsx server/seed.ts

# 4. Run full-stack dev server (Express + Socket.IO + Vite on port 3000)
npm run dev

# 5. Build frontend for production
npm run build
```

---

## Demo Login Credentials

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Student** | `aarav@bti.edu.in` | `Student@123` | Browse food, join/create groups, separate checkout, live OTP tracking, profile & referrals |
| **Restaurant Partner** | `partner@paradise.demo` | `Partner@123` | Accept/reject group batches, update live kitchen stages, menu CRUD with margin guardrails |
| **Swiggy Admin** | `admin@swiggy.demo` | `Admin@123` | Unit economics simulator, campus heatmap, revenue charts, platform margin policy controls |

Sample group invite codes to try: `BRY710` (Biryani Night · 7/10 joined), `DSA842` (Morning Dosa Run · 8/8 full deal unlocked), `PZA319` (Lab Submission Pizza Pool · 4/8), `EMP504` (Midnight Rolls · 5/6).

---

## Testing Guide (End-to-End Flows)

1. **Collective Demand Flow**: Sign in as Student → open **Biryani Night (`BRY710`)** → observe live countdown, 7-stage tracker, and tiered pricing (`₹149` solo → `₹129` basic → `₹109` full) → join with your own item → proceed to **Pay My Share Separately** → complete simulated UPI checkout → receive individual pickup OTP.
2. **Solo Order Rule Verification**: Open **Explore Food** → select any restaurant → click **Add Solo** → inspect the Solo Cart warning proving **no group discount** applies.
3. **Unmet Deadline Simulation**: Open a group under minimum size (e.g., `PZA319`) as host/admin → click **Simulate Unmet Deadline & Refund** to verify discount blocking and simulated refunds.
4. **Real-Time Kitchen Sync**: Open **Partner Portal** → accept or advance a group batch (`Locked` → `Preparing` → `Ready`) → watch the student tracker update instantly via Socket.IO.
5. **Executive Profitability Dashboard**: Sign in as **Swiggy Admin** → explore **Why CampusBite is Profitable for Swiggy** interactive batch-size slider, Recharts analytics, hostel demand heatmap, and live margin policy editor.
