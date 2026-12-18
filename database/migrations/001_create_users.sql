-- Migration 001: Users & User Preferences (DMA-011)
-- SRS Refs: FR-1.1, FR-1.4, Sec 21.1, Sec 22.1, Sec 22.2

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(32) UNIQUE,
    name VARCHAR(255) NOT NULL,
    auth_provider VARCHAR(32) NOT NULL CHECK (auth_provider IN ('email', 'phone_otp', 'google', 'apple')),
    auth0_sub VARCHAR(255) UNIQUE NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'fleet_manager', 'fleet_driver', 'mechanic', 'admin', 'super_admin')),
    locale VARCHAR(16) NOT NULL DEFAULT 'en',
    subscription_tier VARCHAR(16) NOT NULL DEFAULT 'free' CHECK (subscription_tier IN ('free', 'pro', 'fleet')),
    data_region VARCHAR(32) NOT NULL DEFAULT 'ap-south-1' CHECK (data_region IN ('ap-south-1', 'us-east-1', 'eu-west-1')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_email_or_phone CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_users_auth0_sub ON users (auth0_sub);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone) WHERE phone IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    maintenance_reminder_days_before INT NOT NULL DEFAULT 14 CHECK (maintenance_reminder_days_before BETWEEN 1 AND 90),
    notify_push BOOLEAN NOT NULL DEFAULT TRUE,
    notify_sms BOOLEAN NOT NULL DEFAULT FALSE,
    notify_email BOOLEAN NOT NULL DEFAULT TRUE,
    notify_whatsapp BOOLEAN NOT NULL DEFAULT FALSE,
    preferred_distance_unit VARCHAR(8) NOT NULL DEFAULT 'km' CHECK (preferred_distance_unit IN ('km', 'mi')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

