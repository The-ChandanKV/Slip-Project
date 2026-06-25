# PDM System (Police Detail Management)

A monorepo for the Police Detail Management application, facilitating detail slips and invoices management between Utility Companies (e.g., National Grid) and external Vendors/Contractors.

## Architecture
- **Backend:** Node.js, Express, TypeScript, Prisma, PostgreSQL, JWT Auth, Zod Validation
- **Frontend:** Vite, React, TypeScript, Tailwind CSS, React Router, React Query (Scaffold only)

## Prerequisites
- Node.js (v20+)
- Docker & Docker Compose
- npm

## Setup Instructions

1. **Clone the repository:**
   \`\`\`bash
   git clone <repository_url>
   cd pdm-system
   \`\`\`

2. **Install dependencies:**
   \`\`\`bash
   # Install dependencies for both backend and frontend workspaces
   npm install
   \`\`\`

3. **Configure Environment Variables:**
   \`\`\`bash
   cd apps/backend
   cp .env.example .env
   \`\`\`
   Update `.env` with your secure secrets if needed for production.

4. **Start Database:**
   From the root directory:
   \`\`\`bash
   docker-compose up -d postgres
   \`\`\`

5. **Database Migration & Seeding:**
   From the root directory:
   \`\`\`bash
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   \`\`\`

6. **Run the Application:**
   Start the backend (runs on http://localhost:4000):
   \`\`\`bash
   npm run dev:backend
   \`\`\`
   
   Start the frontend (runs on http://localhost:5173):
   \`\`\`bash
   npm run dev:frontend
   \`\`\`

## Seed Credentials

All users share the same password: \`Password123!\`

| Role | User Email | Organisation | Type |
|---|---|---|---|
| Vendor GF | vendor.gf@pdm.com | Compile Craft | Vendor |
| Vendor Billing | vendor.billing@pdm.com | Compile Craft | Vendor |
| Vendor Super Admin | vendor.admin@pdm.com | Compile Craft | Vendor |
| NG Arborist | ng.arborist@pdm.com | National Grid | Utility |
| NG Detail Admin | ng.admin@pdm.com | National Grid | Utility |
| NG Super Admin | ng.superadmin@pdm.com | National Grid | Utility |

## API Integration

- **Base URL:** \`http://localhost:4000/api/v1\`
- **Authentication:** Post to \`/auth/login\` to get an \`accessToken\`. Include it in subsequent requests via the \`Authorization: Bearer <token>\` header. The server also sets HTTP-only cookies for \`access_token\` and \`refresh_token\`.
- **Org Scoping:** Vendor users are automatically scoped to their own organisation's data. Utility users have global visibility.
- **State Machines:**
  - **Slips:** Draft -> Billable -> Confirmed
  - **Invoices:** NotReconciled -> PartiallyReconciled / Reconciled -> Paid

## Note for Frontend Developers (Person 2 & 3)
The frontend folder is currently an empty shell with the basic required configuration (React, Tailwind, React Query). Person 2 will build the core UI components, and Person 3 will add the advanced features.
