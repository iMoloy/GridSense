<div align="center">

<img src="https://raw.githubusercontent.com/lucide-icons/lucide/main/icons/zap.svg" width="64" height="64" alt="GridSense Logo" />

# GridSense

### Smart Building Energy Intelligence Platform

> **Enterprise-Grade Multi-Tenant Energy Analytics & Building Telemetry**
> Ingesting, aggregating, and analyzing 50,000+ time-series electricity meter readings across multi-tier building hierarchies — with automated Z-score anomaly detection, carbon footprint tracking, and real-time cost projection.

<br/>

[![Next.js 16](https://img.shields.io/badge/Next.js-16.3-black?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![NestJS](https://img.shields.io/badge/NestJS-11-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon_Cloud-336791?style=for-the-badge&logo=postgresql&logoColor=white)](https://neon.tech/)
[![Prisma ORM](https://img.shields.io/badge/Prisma-6.4-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![pnpm Workspaces](https://img.shields.io/badge/pnpm-Workspaces-F69220?style=for-the-badge&logo=pnpm&logoColor=white)](https://pnpm.io/)

<br/>

[**Live Demo**](https://gridsense.vercel.app) · [**API Docs**](http://localhost:5000/api/docs) · [**Report a Bug**](https://github.com/iMoloy/GridSense/issues)

</div>

---

## 📖 Overview

**GridSense** is a Smart Building Energy Intelligence platform built for **university campuses**, **corporate headquarters**, **hospitals**, and **industrial facilities**. It eliminates the operational blindness of lump-sum utility bills by delivering granular electricity monitoring at every level of a facility's hierarchy.

The platform tracks electricity flow down to individual sub-meters (`MAIN_GRID`, `HVAC`, `LIGHTING`, `EQUIPMENT`, `SOLAR`, `EV_CHARGER`), aggregates consumption across floors and departments, highlights statistical consumption anomalies, and delivers cost & carbon emission projections with multi-currency formatting (`BDT`, `USD`, `EUR`, `GBP`, `INR`).

---

## ✨ Key Features

| Feature | Description |
| :---: | :--- |
| 🏢 **Multi-Tenant Hierarchy** | `Organization → Building → Floor → Department → Meter` with org-scoped indexing |
| 📈 **Time-Series Analytics** | 50,000+ hourly diurnal readings (120 days) with compound `(meterId, timestamp)` indexes |
| 🔔 **Anomaly Detection & Rules** | Z-score outlier monitoring (&#124;z&#124; > 2.5σ) and configurable threshold rules across any scope |
| 🌱 **Carbon Intelligence** | Real-time CO₂ tracking (default `0.65 kg/kWh`) with ESG-ready executive previews |
| 💰 **Cost & Tariff Modeling** | Peak/off-peak tariff configuration, energy efficiency scoring, and multi-currency support |
| 🛡️ **5-Tier RBAC Schema** | `SUPER_ADMIN` → `ORG_ADMIN` → `BUILDING_MANAGER` → `ANALYST` → `VIEWER` user roles |
| 📊 **Analytics Studio** | Facility heatmap grid, multi-building comparisons, and cost projection cards |
| ⌘ **Global Command Search** | Keyboard-driven quick navigation across dashboard pages, campus buildings, and meters |
| 📄 **Report Studio & Archive** | Monthly audits, peak tariff, carbon compliance & department invoice reports |

---

## 🏛️ System Architecture

```text
GridSense/                          ← pnpm Monorepo Root
├── neon.ts                         ← Neon branching policy configuration (@neon/config)
├── package.json                    ← Root workspace scripts (dev, build, type-check)
├── pnpm-workspace.yaml             ← Workspace package definitions
│
├── sense-client/                   ← Next.js 16 (App Router) Frontend
│   └── src/
│       ├── app/
│       │   ├── page.tsx            ← Landing page with hero showcase & feature highlights
│       │   └── dashboard/          ← Overview, Buildings ([id]), Analytics, Hierarchy, Alerts, Reports, Settings
│       ├── components/             ← Feature-scoped UI (alerts, analytics, buildings, dashboard, hierarchy, layout, reports, settings)
│       ├── lib/
│       │   ├── api.ts              ← Type-safe REST API client
│       │   └── utils.ts            ← Formatters (kWh/MWh/GWh, multi-currency, CO₂, relative time)
│       └── types/index.ts          ← Shared TypeScript interfaces & enums
│
└── sense-server/                   ← NestJS 11 Modular REST API
    ├── src/
    │   ├── app.controller.ts       ← System health check (/api/health)
    │   ├── analytics/              ← Overview & Studio endpoints (batched queries, no N+1)
    │   ├── buildings/              ← Building directory & detail with kWh/m²/day energy score
    │   ├── alerts/                 ← Alert events, status updates, and alert rule creation
    │   ├── hierarchy/              ← Full 5-tier org tree with live load aggregation
    │   ├── reports/                ← Report archive & executive preview compilation
    │   ├── settings/               ← Org profile, tariff config, DB latency & telemetry status
    │   ├── prisma/                 ← Prisma service singleton
    │   └── main.ts                 ← Global /api prefix, multi-origin CORS, ValidationPipe & Swagger
    └── prisma/
        ├── schema.prisma           ← PostgreSQL models & compound time-series indexes
        └── seed.ts                 ← 50,000+ diurnal hourly readings & campus seed pipeline
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Recharts, Lucide Icons |
| **Backend API** | NestJS 11, Node.js 22+, Swagger OpenAPI, `class-validator`, `class-transformer`, Bcrypt |
| **Database & ORM** | PostgreSQL on Neon Serverless, Prisma ORM 6.4 |
| **Monorepo** | pnpm Workspaces, Concurrently |
| **Validation** | Zod (frontend), NestJS global `ValidationPipe` (backend) |
| **Dev Tooling** | ESLint, TypeScript strict type checking, Prisma migrations |

---

## 🗂️ Database Schema

```text
Organization ──< Building ──< Floor ──< Department ──< Meter ──< Reading
     │
     ├──< AlertRule ──< AlertEvent
     └──< User
```

**Key indexes for time-series and multi-tenant performance:**
- `(meterId, timestamp)` — compound index on `readings` for fast per-meter time-window queries
- `(timestamp)` — standalone index on `readings` for campus-wide window rollups
- `(orgId)`, `(buildingId)`, `(floorId)`, `(departmentId)`, `(ruleId)` — relational traversal & tenant isolation indexes

---

## 🚀 Quickstart

### 1. Clone & Install

```bash
git clone https://github.com/iMoloy/GridSense.git
cd GridSense
pnpm install
```

### 2. Configure Environment

```bash
# Backend
cp sense-server/.env.example sense-server/.env

# Frontend
cp sense-client/.env.example sense-client/.env.local
```

**`sense-server/.env` variables:**

```env
# Application
PORT=5000
NODE_ENV=development

# Database (PostgreSQL / Neon)
DATABASE_URL="postgresql://..."          # Neon pooled connection string
DATABASE_URL_UNPOOLED="postgresql://..." # Neon direct connection string (Prisma directUrl)

# Client CORS (supports comma-separated origins)
CLIENT_URL="http://localhost:3000"

# Auth & Token Configuration
JWT_SECRET="your-jwt-secret"
JWT_EXPIRES_IN="1d"
JWT_REFRESH_SECRET="your-refresh-secret"
JWT_REFRESH_EXPIRES_IN="7d"

# Energy & Climate Defaults
DEFAULT_RATE_PER_KWH=8.5
CARBON_FACTOR_KG=0.65

# Optional Telemetry Integrations
IOT_INGESTION_TOKEN="sk_live_..."
WEBHOOK_URL="https://..."
```

**`sense-client/.env.local` variables:**

```env
NEXT_PUBLIC_API_URL="http://localhost:5000/api"
```

### 3. Generate Prisma Client, Migrate & Seed Database

```bash
# Generate Prisma Client
pnpm --filter sense-server prisma:generate

# Run migrations
pnpm --filter sense-server prisma:migrate

# Seed campus hierarchy & 50,000+ diurnal readings
pnpm --filter sense-server prisma:seed
```

### 4. Run Development Servers

```bash
pnpm dev
```

| Service | URL |
| :--- | :--- |
| 🌐 **Frontend** | http://localhost:3000 |
| ⚡ **Backend API** | http://localhost:5000/api |
| ❤️ **Health Check** | http://localhost:5000/api/health |
| 📚 **Swagger Docs** | http://localhost:5000/api/docs |

### Other Workspace Scripts

```bash
pnpm dev:client    # Run only the Next.js frontend
pnpm dev:server    # Run only the NestJS API
pnpm build         # Build server and client for production
pnpm type-check    # Run TypeScript checks across both packages
```

---

## 📡 API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | API service health check |
| `GET` | `/api/analytics/overview?timeframe=24h` | Dashboard KPIs, time-series curve & building shares (`24h`, `7d`, `30d`) |
| `GET` | `/api/analytics/studio?timeframe=7d&metric=kwh` | Heatmap matrix, facility comparison & cost projections (`kwh`, `cost`, `carbon`) |
| `GET` | `/api/buildings` | All buildings with floor counts, meter counts & live load |
| `GET` | `/api/buildings/:id` | Building detail with floors, departments, meters & energy score |
| `GET` | `/api/hierarchy` | Full 5-tier org asset tree with real-time load aggregation |
| `GET` | `/api/alerts/events?status=&severity=` | Alert events (filterable by `status` and `severity`) |
| `PATCH` | `/api/alerts/events/:id/status` | Acknowledge or resolve an alert event |
| `GET` | `/api/alerts/rules` | Configured threshold and Z-score anomaly rules |
| `POST` | `/api/alerts/rules` | Create a new alert rule |
| `GET` | `/api/reports/preview?type=MONTHLY_AUDIT&period=2026-11` | Executive energy compliance report preview |
| `GET` | `/api/reports/archive` | Historical compiled audit reports archive |
| `GET` | `/api/settings` | Org profile, tariff rates, DB latency, telemetry & team |
| `PATCH` | `/api/settings/org` | Update organization profile (`name`, `industry`, `slug`) |
| `PATCH` | `/api/settings/tariff` | Update tariff rates, currency & carbon factor |

> Interactive OpenAPI documentation is served at **`/api/docs`** when the backend is running.

---

## 🗺️ Application Routes

```text
/                           → Landing page — platform overview, hero showcase & quick navigation
/dashboard                  → Command Center — KPIs, consumption curve, peak distribution & recent alerts
/dashboard/buildings        → Buildings directory with search & live facility load
/dashboard/buildings/[id]   → Building detail — energy score, floors, departments & sub-meters
/dashboard/analytics        → Analytics Studio — heatmap matrix, facility comparisons & projections
/dashboard/hierarchy        → Interactive 5-tier org tree explorer & meter inspector
/dashboard/alerts           → Alert events feed & alert rule management
/dashboard/reports          → Report studio preview & historical archive
/dashboard/settings         → Org profile, tariff configuration, telemetry API & team roles
```

---

## 📄 License

Licensed under the MIT License.

---

<div align="center">

Developed with precision by **[Moloy Krishna Paul (@iMoloy)](https://github.com/iMoloy)**

*GridSense — Because every kilowatt tells a story.*

</div>
