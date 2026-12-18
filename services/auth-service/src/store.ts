import crypto from 'node:crypto';

export type AuthProvider = 'email' | 'phone_otp' | 'google' | 'apple';
export type UserRole = 'user' | 'fleet_manager' | 'fleet_driver' | 'mechanic' | 'admin' | 'super_admin';
export type SubscriptionTier = 'free' | 'pro' | 'fleet';
export type DataRegion = 'ap-south-1' | 'us-east-1' | 'eu-west-1';

export interface UserPreferences {
  maintenance_reminder_days_before: number;
  notify_push: boolean;
  notify_sms: boolean;
  notify_email: boolean;
  notify_whatsapp: boolean;
  preferred_distance_unit: 'km' | 'mi';
}

export interface UserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  auth_provider: AuthProvider;
  auth0_sub: string;
  role: UserRole;
  locale: string;
  subscription_tier: SubscriptionTier;
  data_region: DataRegion;
  preferences: UserPreferences;
  created_at: string;
  updated_at: string;
}

export interface RegisterUserInput {
  email?: string;
  phone?: string;
  name: string;
  auth_provider: AuthProvider;
  auth0_sub: string;
  locale?: string;
  data_region?: DataRegion;
}

export class InMemoryUserStore {
  private usersById = new Map<string, UserRecord>();
  private userIdBySub = new Map<string, string>();

  upsertFromAuth(input: RegisterUserInput): { user: UserRecord; created: boolean } {
    const existingId = this.userIdBySub.get(input.auth0_sub);
    if (existingId) {
      const existing = this.usersById.get(existingId)!;
      return { user: existing, created: false };
    }

    const now = new Date().toISOString();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email: input.email ?? null,
      phone: input.phone ?? null,
      name: input.name,
      auth_provider: input.auth_provider,
      auth0_sub: input.auth0_sub,
      role: 'user',
      locale: input.locale ?? 'en',
      subscription_tier: 'free',
      data_region: input.data_region ?? 'ap-south-1',
      preferences: {
        maintenance_reminder_days_before: 14,
        notify_push: true,
        notify_sms: false,
        notify_email: true,
        notify_whatsapp: false,
        preferred_distance_unit: 'km',
      },
      created_at: now,
      updated_at: now,
    };

    this.usersById.set(user.id, user);
    this.userIdBySub.set(user.auth0_sub, user.id);
    return { user, created: true };
  }

  findById(id: string): UserRecord | undefined {
    return this.usersById.get(id);
  }

  updatePreferences(
    id: string,
    patch: Partial<{ name: string; locale: string; preferences: Partial<UserPreferences> }>,
  ): UserRecord | undefined {
    const existing = this.usersById.get(id);
    if (!existing) return undefined;

    const updated: UserRecord = {
      ...existing,
      name: patch.name ?? existing.name,
      locale: patch.locale ?? existing.locale,
      preferences: {
        ...existing.preferences,
        ...(patch.preferences ?? {}),
      },
      updated_at: new Date().toISOString(),
    };
    this.usersById.set(id, updated);
    return updated;
  }
}
