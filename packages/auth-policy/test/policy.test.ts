import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkQuotaEntitlement, hasAllowedRole, TIER_ENTITLEMENTS, type UserRole } from '../src/index.js';

describe('RBAC and subscription tier entitlements', () => {
  it('enforces role checks across all 6 roles with super_admin override', () => {
    const roles: UserRole[] = ['user', 'fleet_manager', 'fleet_driver', 'mechanic', 'admin', 'super_admin'];
    for (const r of roles) {
      assert.equal(hasAllowedRole(r, ['admin']), r === 'admin' || r === 'super_admin');
    }
    assert.equal(hasAllowedRole('fleet_manager', ['fleet_manager', 'admin']), true);
    assert.equal(hasAllowedRole('fleet_driver', ['fleet_manager']), false);
  });

  it('enforces free tier caps (2 vehicles, 5 docs, 10 chats, 0 CV)', () => {
    assert.equal(checkQuotaEntitlement('free', 'vehicles', 1).allowed, true);
    assert.equal(checkQuotaEntitlement('free', 'vehicles', 2).allowed, false);
    assert.equal(checkQuotaEntitlement('free', 'documents', 5).allowed, false);
    assert.equal(checkQuotaEntitlement('free', 'chat_queries', 9).allowed, true);
    assert.equal(checkQuotaEntitlement('free', 'chat_queries', 10).allowed, false);
    assert.equal(checkQuotaEntitlement('free', 'cv_analyses', 0).allowed, false);
  });

  it('allows pro (20 CV/mo, unlimited vehicles) and fleet (unlimited all)', () => {
    assert.equal(checkQuotaEntitlement('pro', 'vehicles', 100).allowed, true);
    assert.equal(checkQuotaEntitlement('pro', 'cv_analyses', 19).allowed, true);
    assert.equal(checkQuotaEntitlement('pro', 'cv_analyses', 20).allowed, false);
    assert.equal(checkQuotaEntitlement('fleet', 'cv_analyses', 500).allowed, true);
    assert.equal(TIER_ENTITLEMENTS.fleet.fleetDashboard, true);
  });
});
