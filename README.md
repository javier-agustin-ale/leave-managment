# TimeOff — Enterprise Leave Management System

A full-stack Leave Management System built with **Angular**, **NestJS**, **Prisma**, and **PostgreSQL**. Designed with a clean interface and role-based workflows, **TimeOff** streamlines time-off requests, Team Leader approvals, real-time vacation balance tracking, and organization-wide availability planning.

---

## Key Features

### Role-Based Access Control (RBAC)
* **Employee (`EMPLOYEE`):**
  * View real-time annual vacation balances broken down into **Available**, **Pending Approval**, and **Used** days.
  * Submit time-off requests (`Vacation`, `Personal`, `Sick`) with live working-day calculation (automatically excluding weekends) and balance validation.
  * Optionally select an additional active team leader for an individual request; either assigned leader may decide, and request history shows who made the decision and any reviewer comment.
  * Track request history and cancel pending requests.
* **Team Leader (`TEAM_LEADER`):**
  * Includes all Employee capabilities.
  * Dedicated **Team Approvals** inbox displaying pending requests assigned to the leader as primary or backup reviewer, with one-click Approve/Reject workflows and optional reviewer notes.
* **Administrator (`ADMINISTRATOR`):**
  * **User Management:** Create, edit, and deactivate employees and team leaders, assign reporting hierarchies (`teamLeaderId`), and customize annual vacation quotas.
  * **Company Availability Calendar:** Interactive monthly timeline matrix (Gantt view) showing organization-wide presence, approved leaves by category, and weekend shading—complete with filters by month, team leader, presence status, and employee name.

### Security & Architecture Highlights
* **XSS-Safe Session Authentication:** Uses `HttpOnly`, `SameSite=Lax` session cookies instead of `localStorage`, paired with `GET /auth/me` hydration via Angular's `provideAppInitializer`.
* **Real-Time User Validation:** `JwtStrategy` validates active user status against PostgreSQL on every request, ensuring deactivated accounts lose access immediately.
* **Business Rule Enforcement:** Server-side validation prevents overlapping leave dates, enforces `endDate >= startDate`, and blocks vacation requests exceeding available quota.
* **API Documentation:** Interactive OpenAPI / Swagger UI available out of the box at `/api/docs`.

### UI & Frontend Architecture
* **Modern Angular Patterns:** Built entirely with Standalone Components, Angular Signals (`signal`, `computed`), the new built-in control flow (`@if`, `@for`), and Signal Forms.
* **Tailwind CSS Design System:** Styled with utility-first **Tailwind CSS** featuring a clean SaaS palette, responsive sidebar navigation, skeleton loaders, toast notifications, and custom Gantt-style timeline bars.


---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Angular (Standalone Components, Signals, Signal Forms), Tailwind CSS, TypeScript |
| **Backend** | NestJS, Passport (JWT Strategy), Class-Validator, Swagger (OpenAPI) |
| **Database & ORM** | PostgreSQL 16, Prisma ORM |
| **Infrastructure** | Docker & Docker Compose |

---

## Project Structure

```text
leave-managment/
├── .github/                 # Copilot & repository instructions
├── backend/                 # NestJS REST API & Prisma ORM
│   ├── prisma/              # Database schema, migrations & seed script
│   └── src/
│       ├── auth/            # HttpOnly cookie auth, JWT strategy & RBAC guards
│       ├── users/           # Admin user CRUD & availability matrix queries
│       └── leave-requests/  # Balance engine, working-days calculator & workflows
├── docs/
│   └── adr/                 # Architecture Decision Records
├── frontend/
│   └── leave-managment/     # Angular SPA
│       └── src/app/
│           ├── core/        # Signals-based AuthService, interceptors, guards & models
│           ├── features/    # My Space, Team Approvals, Admin Users & Availability Calendar
│           └── layout/      # Responsive authenticated app shell
└── docker-compose.yml       # PostgreSQL 16 container configuration
```

---

## Getting Started

### Prerequisites
* **Node.js** (v20+ recommended)
* **Docker** & **Docker Compose**

### 1. Clone the Repository
```bash
git clone https://github.com
cd leave-managment
```

### 2. Start the Database
From the root directory, spin up the PostgreSQL container:
```bash
docker compose up -d
```

### 3. Configure & Run the Backend
```bash
cd backend
npm install
cp .env.example .env
npx prisma migrate dev
npx prisma db seed
npm run start:dev
```
The API will be running at `http://localhost:3000` and Swagger documentation at `http://localhost:3000/api/docs`.

### 4. Run the Angular Frontend
Open a new terminal in the frontend directory:
```bash
cd frontend/leave-managment
npm install
npm start
```
Navigate to `http://localhost:4200` in your browser.

---

## Demo Credentials

The database seed script pre-populates test accounts for each role (available via one-click fill on the login screen):

---

## Future Roadmap (v2)
* Configurable regional public holidays excluded automatically from working-day counts.
* Automated email notifications on leave request submission and approval/rejection.
* More...
