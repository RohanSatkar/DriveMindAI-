import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PROTO_PATH = path.resolve(__dirname, '../../../packages/proto/drivemind/ai/v1/prediction.proto');

export interface HealthScoreRequestPayload {
  vehicle_id: string;
  vehicle_type: string;
  odometer_km: number;
  latest_telemetry: {
    rpm: number;
    speed_kmph: number;
    coolant_temp_c: number;
    engine_load_pct: number;
    battery_voltage: number;
    active_dtc_codes: string[];
  };
}

export interface HealthScoreResponsePayload {
  vehicle_id: string;
  health_score: number;
  model_version: string;
  risk_drivers: string[];
}

/**
 * Creates a typed gRPC client for the Python PredictionService.
 */
export function createPredictionGrpcClient(address: string, protoPath = DEFAULT_PROTO_PATH) {
  const packageDef = protoLoader.loadSync(protoPath, {
    keepCase: true,
    longs: String,
    enums: String,
    defaults: true,
    oneofs: true,
  });
  const grpcObj = grpc.loadPackageDefinition(packageDef) as unknown as {
    drivemind: { ai: { v1: { PredictionService: grpc.ServiceClientConstructor } } };
  };
  const Client = grpcObj.drivemind.ai.v1.PredictionService;
  return new Client(address, grpc.credentials.createInsecure());
}

