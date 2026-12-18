-- Migration 002: Vehicles & Service Records (DMA-020)
-- SRS Refs: FR-1.2, FR-1.3, Sec 21.1

CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vin VARCHAR(17),
    registration_no VARCHAR(32),
    make VARCHAR(64) NOT NULL,
    model VARCHAR(64) NOT NULL,
    year INT NOT NULL CHECK (year BETWEEN 1980 AND 2035),
    fuel_type VARCHAR(32) NOT NULL CHECK (fuel_type IN ('petrol', 'diesel', 'cng', 'hybrid', 'ev')),
    vehicle_type VARCHAR(16) NOT NULL CHECK (vehicle_type IN ('car', 'bike', 'ev')),
    odometer_km INT NOT NULL DEFAULT 0 CHECK (odometer_km >= 0),
    purchase_date DATE,
    health_score SMALLINT CHECK (health_score BETWEEN 0 AND 100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vehicles_user_id ON vehicles (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicles_vin_unique ON vehicles (vin) WHERE vin IS NOT NULL;

CREATE TABLE IF NOT EXISTS service_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
    performed_at DATE NOT NULL,
    performed_by_mechanic_id UUID, -- Nullable until mechanics table is created in Phase 2 (DMA-058)
    tasks_completed TEXT[] NOT NULL DEFAULT '{}',
    parts_used JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    receipt_url TEXT,
    odometer_at_service INT CHECK (odometer_at_service >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_service_records_vehicle_id ON service_records (vehicle_id, performed_at DESC);

