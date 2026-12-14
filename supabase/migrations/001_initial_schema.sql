-- Smart GPS Vehicle Safety & Road Intelligence System
-- Complete Supabase PostgreSQL Schema + Row Level Security (RLS) + Realtime

-- Enable required extensions
create extension if not exists "pgcrypto";

-- 1. Profiles & Roles (linked to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  phone text,
  role text not null default 'owner' check (role in ('owner', 'family', 'parent', 'driver', 'admin')),
  created_at timestamptz not null default now()
);

-- 2. Registered Vehicles
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  make text not null,
  model text not null,
  plate_number text not null unique,
  vin text,
  device_id text not null unique,
  status text not null default 'online' check (status in ('online', 'offline', 'parked', 'alert')),
  impact_threshold_g numeric(4,2) not null default 3.50,
  last_lat double precision,
  last_lng double precision,
  last_speed_kmh double precision default 0,
  last_accuracy_m double precision default 5,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. GPS Telemetry & Location History (supports offline batch sync)
create table if not exists public.telemetry_logs (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  speed_kmh double precision not null default 0,
  heading_deg double precision default 0,
  accuracy_m double precision default 5,
  accel_x double precision default 0,
  accel_y double precision default 0,
  accel_z double precision default 9.81,
  vibration_rms double precision default 0.1,
  is_offline_buffered boolean not null default false,
  recorded_at timestamptz not null default now(),
  synced_at timestamptz not null default now()
);

create index if not exists idx_telemetry_vehicle_time on public.telemetry_logs(vehicle_id, recorded_at desc);

-- 4. Smart Road Hazard Detection
create table if not exists public.road_hazards (
  id uuid primary key default gen_random_uuid(),
  reported_by uuid references public.profiles(id) on delete set null,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  hazard_type text not null check (hazard_type in ('pothole', 'rough_road', 'speed_bump', 'waterlogging', 'debris', 'construction')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  source text not null default 'sensor' check (source in ('sensor', 'manual')),
  vibration_rms double precision,
  lat double precision not null,
  lng double precision not null,
  description text,
  photo_path text, -- Supabase Storage path (hazard-evidence bucket)
  verified_count integer not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_hazards_active on public.road_hazards(active, severity);

-- 5. Smart Accident Alerts & Emergency Contacts
create table if not exists public.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  phone text not null,
  email text,
  relation text,
  created_at timestamptz not null default now()
);

create table if not exists public.accident_alerts (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  impact_g double precision not null,
  threshold_g double precision not null,
  status text not null default 'possible_impact' check (status in ('possible_impact', 'confirmed', 'cancelled_false_alarm', 'escalated_unanswered')),
  lat double precision not null,
  lng double precision not null,
  countdown_seconds integer not null default 15,
  notified_contacts jsonb not null default '[]'::jsonb,
  detected_at timestamptz not null default now(),
  resolved_at timestamptz
);

-- 6. Intelligent Parking Assistant
create table if not exists public.parking_sessions (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  zone_label text,
  reminder_at timestamptz,
  reminder_sent boolean not null default false,
  active boolean not null default true,
  parked_at timestamptz not null default now(),
  ended_at timestamptz
);

-- 7. Smart School Transport Tracking (Privacy-Protected)
create table if not exists public.school_buses (
  id uuid primary key default gen_random_uuid(),
  bus_number text not null unique,
  route_name text not null,
  driver_id uuid references public.profiles(id) on delete set null,
  current_lat double precision,
  current_lng double precision,
  eta_minutes integer,
  status text not null default 'on_route' check (status in ('idle', 'on_route', 'arriving', 'completed', 'delayed')),
  updated_at timestamptz not null default now()
);

create table if not exists public.bus_stops (
  id uuid primary key default gen_random_uuid(),
  bus_id uuid not null references public.school_buses(id) on delete cascade,
  stop_name text not null,
  stop_order integer not null,
  lat double precision not null,
  lng double precision not null
);

create table if not exists public.student_assignments (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.profiles(id) on delete cascade,
  bus_id uuid not null references public.school_buses(id) on delete cascade,
  stop_id uuid references public.bus_stops(id) on delete set null,
  student_alias text not null, -- Privacy-safe alias, never expose full PII publicly
  pickup_status text not null default 'waiting' check (pickup_status in ('waiting', 'boarded', 'dropped_off', 'absent')),
  updated_at timestamptz not null default now()
);

-- 8. Privacy-Based Family Tracking & Access Audit Log (No Covert Tracking)
create table if not exists public.family_shares (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  member_email text not null,
  member_id uuid references public.profiles(id) on delete set null,
  permission text not null check (permission in ('view_live', 'view_history', 'emergency_only')),
  owner_consent_granted boolean not null default true,
  expires_at timestamptz, -- null = ongoing until revoked
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.access_audit_logs (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  actor_email text not null,
  action text not null,
  details text,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS) on all tables
alter table public.profiles enable row level security;
alter table public.vehicles enable row level security;
alter table public.telemetry_logs enable row level security;
alter table public.road_hazards enable row level security;
alter table public.emergency_contacts enable row level security;
alter table public.accident_alerts enable row level security;
alter table public.parking_sessions enable row level security;
alter table public.school_buses enable row level security;
alter table public.bus_stops enable row level security;
alter table public.student_assignments enable row level security;
alter table public.family_shares enable row level security;
alter table public.access_audit_logs enable row level security;

-- Helper function: checks transparent owner-authorized access
create or replace function public.has_vehicle_access(v_id uuid)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1 from public.vehicles v
    where v.id = v_id and v.owner_id = auth.uid()
  )
  or exists (
    select 1 from public.family_shares fs
    where fs.vehicle_id = v_id
      and fs.owner_consent_granted = true
      and fs.revoked_at is null
      and (fs.expires_at is null or fs.expires_at > now())
      and (fs.member_id = auth.uid() or fs.member_email = (select email from public.profiles where id = auth.uid()))
  );
$$;

-- RLS Policies
create policy "Users can view own profile" on public.profiles
  for select using (id = auth.uid());

create policy "Users can update own profile" on public.profiles
  for update using (id = auth.uid());

create policy "Owners and authorized family can view vehicles" on public.vehicles
  for select using (public.has_vehicle_access(id));

create policy "Owners can manage own vehicles" on public.vehicles
  for all using (owner_id = auth.uid());

create policy "Authorized users can view telemetry" on public.telemetry_logs
  for select using (public.has_vehicle_access(vehicle_id));

create policy "Owners can insert telemetry" on public.telemetry_logs
  for insert with check (
    exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = auth.uid())
  );

create policy "Authenticated users can view active road hazards" on public.road_hazards
  for select using (auth.role() = 'authenticated');

create policy "Authenticated users can report road hazards" on public.road_hazards
  for insert with check (auth.uid() = reported_by);

create policy "Users manage own emergency contacts" on public.emergency_contacts
  for all using (user_id = auth.uid());

create policy "Authorized users can view accident alerts" on public.accident_alerts
  for select using (public.has_vehicle_access(vehicle_id));

create policy "Owners manage parking sessions" on public.parking_sessions
  for all using (user_id = auth.uid());

create policy "Authorized parents, drivers, admins view assigned buses" on public.school_buses
  for select using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
    or driver_id = auth.uid()
    or exists (select 1 from public.student_assignments sa where sa.bus_id = id and sa.parent_id = auth.uid())
  );

create policy "Admins and assigned drivers update school buses" on public.school_buses
  for update using (
    exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
    or driver_id = auth.uid()
  );

create policy "Parents view own student assignments" on public.student_assignments
  for select using (
    parent_id = auth.uid()
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin', 'driver'))
  );

create policy "Owners manage family shares" on public.family_shares
  for all using (owner_id = auth.uid());

create policy "Invited members can see their share grant" on public.family_shares
  for select using (member_id = auth.uid() or member_email = (select email from public.profiles where id = auth.uid()));

create policy "Owners view access audit logs" on public.access_audit_logs
  for select using (
    exists (select 1 from public.vehicles v where v.id = vehicle_id and v.owner_id = auth.uid())
  );

-- Enable Supabase Realtime for live tracking & safety alerts
alter publication supabase_realtime add table public.vehicles;
alter publication supabase_realtime add table public.road_hazards;
alter publication supabase_realtime add table public.accident_alerts;
alter publication supabase_realtime add table public.school_buses;
alter publication supabase_realtime add table public.student_assignments;
