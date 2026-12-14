# Smart GPS Vehicle Safety & Road Intelligence System

Full-stack connected vehicle safety, IoT road hazard intelligence, accident escalation, offline telemetry sync, school transport tracking, parking assistant, and privacy-first family sharing platform.

## Architecture

- **`frontend/`**: React 19 + Vite + TypeScript + Tailwind CSS + Leaflet + Recharts + Supabase client (deployable to **Vercel**)
- **`backend/`**: Node.js + Express + WebSocket (`ws`) + background alert/escalation worker + Supabase Admin/PostgreSQL integration with local in-memory fallback (deployable to **Render**)
- **`supabase/migrations/`**: Complete PostgreSQL schema, Row Level Security (RLS) policies, and Realtime publication setup

## Quick Start (Local)

1. **Backend** (runs on `http://localhost:4000` + `ws://localhost:4000/ws`):
   ```bash
   cd backend
   npm install
   npm run dev
   ```
2. **Frontend** (runs on `http://localhost:5173`):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. **Supabase (Optional for local demo, required for production)**:
   - Run `supabase/migrations/001_initial_schema.sql` in your Supabase SQL Editor.
   - Create a Storage bucket named `hazard-evidence`.
   - Copy `backend/.env.example` → `backend/.env` and `frontend/.env.example` → `frontend/.env`.
