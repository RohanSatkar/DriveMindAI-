import crypto from 'node:crypto';

export type VehicleType = 'car' | 'bike' | 'ev';
export type FuelType = 'petrol' | 'diesel' | 'cng' | 'hybrid' | 'ev';

export interface VehicleRecord {
  id: string;
  user_id: string;
  vin: string | null;
  registration_no: string | null;
  make: string;
  model: string;
  year: number;
  fuel_type: FuelType;
  vehicle_type: VehicleType;
  odometer_km: number;
  purchase_date: string | null;
  health_score: number | null;
  created_at: string;
  updated_at: string;
}

export interface ServiceRecord {
  id: string;
  vehicle_id: string;
  performed_at: string;
  performed_by_mechanic_id: string | null;
  tasks_completed: string[];
  parts_used: Array<{ name: string; cost: number }>;
  total_cost: number;
  currency: string;
  odometer_at_service: number | null;
  created_at: string;
}

export class InMemoryVehicleStore {
  private vehicles = new Map<string, VehicleRecord>();
  private serviceRecords = new Map<string, ServiceRecord[]>();
  public emittedEvents: Array<{ topic: string; payload: unknown }> = [];

  listByUser(userId: string): VehicleRecord[] {
    return Array.from(this.vehicles.values()).filter((v) => v.user_id === userId);
  }

  countByUser(userId: string): number {
    return this.listByUser(userId).length;
  }

  findById(id: string): VehicleRecord | undefined {
    return this.vehicles.get(id);
  }

  createVehicle(
    userId: string,
    input: Omit<VehicleRecord, 'id' | 'user_id' | 'health_score' | 'created_at' | 'updated_at'>,
  ): VehicleRecord {
    const now = new Date().toISOString();
    const record: VehicleRecord = {
      id: crypto.randomUUID(),
      user_id: userId,
      ...input,
      health_score: null,
      created_at: now,
      updated_at: now,
    };
    this.vehicles.set(record.id, record);
    return record;
  }

  updateVehicle(
    id: string,
    patch: Partial<Pick<VehicleRecord, 'odometer_km' | 'registration_no' | 'vin'>>,
  ): VehicleRecord | undefined {
    const existing = this.vehicles.get(id);
    if (!existing) return undefined;
    const updated: VehicleRecord = {
      ...existing,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    this.vehicles.set(id, updated);
    return updated;
  }

  deleteVehicle(id: string): boolean {
    this.serviceRecords.delete(id);
    return this.vehicles.delete(id);
  }

  addServiceRecord(
    vehicleId: string,
    input: Omit<ServiceRecord, 'id' | 'vehicle_id' | 'created_at'>,
  ): ServiceRecord {
    const record: ServiceRecord = {
      id: crypto.randomUUID(),
      vehicle_id: vehicleId,
      ...input,
      created_at: new Date().toISOString(),
    };
    const list = this.serviceRecords.get(vehicleId) ?? [];
    list.push(record);
    this.serviceRecords.set(vehicleId, list);
    this.emittedEvents.push({
      topic: 'service.completed',
      payload: { vehicle_id: vehicleId, service_record_id: record.id, performed_at: record.performed_at },
    });
    return record;
  }

  listServiceRecords(vehicleId: string): ServiceRecord[] {
    return this.serviceRecords.get(vehicleId) ?? [];
  }
}

