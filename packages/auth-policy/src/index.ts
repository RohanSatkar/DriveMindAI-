export type UserRole = 'user' | 'fleet_manager' | 'fleet_driver' | 'mechanic' | 'admin' | 'super_admin';
export type SubscriptionTier = 'free' | 'pro' | 'fleet';

export interface TierEntitlements {
  maxVehicles: number | null;
  maxDocuments: number | null;
  maxMonthlyChatQueries: number | null;
  maxMonthlyCvAnalyses: number | null;
  communityWriteAccess: boolean;
  predictiveMaintenance: boolean;
  fleetDashboard: boolean;
}

export const TIER_ENTITLEMENTS: Record<SubscriptionTier, TierEntitlements> = {
  free: {
    maxVehicles: 2,
    maxDocuments: 5,
    maxMonthlyChatQueries: 10,
    maxMonthlyCvAnalyses: 0,
    communityWriteAccess: false,
    predictiveMaintenance: false,
    fleetDashboard: false,
  },
  pro: {
    maxVehicles: null,
    maxDocuments: null,
    maxMonthlyChatQueries: null,
    maxMonthlyCvAnalyses: 20,
    communityWriteAccess: true,
    predictiveMaintenance: true,
    fleetDashboard: false,
  },
  fleet: {
    maxVehicles: null,
    maxDocuments: null,
    maxMonthlyChatQueries: null,
    maxMonthlyCvAnalyses: null,
    communityWriteAccess: true,
    predictiveMaintenance: true,
    fleetDashboard: true,
  },
};

export function hasAllowedRole(userRole: UserRole, allowedRoles: readonly UserRole[]): boolean {
  if (userRole === 'super_admin') return true;
  return allowedRoles.includes(userRole);
}

export function checkQuotaEntitlement(
  tier: SubscriptionTier,
  resource: 'vehicles' | 'documents' | 'chat_queries' | 'cv_analyses',
  currentUsage: number,
): { allowed: boolean; limit: number | null } {
  const ent = TIER_ENTITLEMENTS[tier];
  const limitMap = {
    vehicles: ent.maxVehicles,
    documents: ent.maxDocuments,
    chat_queries: ent.maxMonthlyChatQueries,
    cv_analyses: ent.maxMonthlyCvAnalyses,
  };
  const limit = limitMap[resource];
  if (limit === null) return { allowed: true, limit: null };
  return { allowed: currentUsage < limit, limit };
}
