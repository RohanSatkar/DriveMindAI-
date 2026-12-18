# DriveMind

Backend services, database schemas, and shared gRPC contracts for the DriveMind vehicle diagnostics and maintenance platform.

## Project Structure

```text
packages/
  auth-policy/           # Shared RBAC and subscription tier entitlement helpers
  proto/                 # Shared Protobuf / gRPC service definitions
services/
  auth-service/          # User registration and profile service
  template-node/         # Node.js (TypeScript) microservice template
  template-python/       # Python (FastAPI + gRPC) service template
  vehicle-service/       # Vehicle profile CRUD and service record service
database/
  migrations/            # PostgreSQL 16 SQL migrations
infra/
  auth0/                 # Auth0 tenant and OAuth/PKCE Terraform config
docker-compose.yml       # Local PostgreSQL 16 dev instance
```

## Getting Started

### 1. Local Database

Start PostgreSQL 16 with Docker:

```bash
docker compose up -d postgres
```

Run migrations in order from `database/migrations/`:

1. `001_create_users.sql` - `users` and `user_preferences` tables
2. `002_create_vehicles_and_service_records.sql` - `vehicles` and `service_records` tables

### 2. Node.js Service Template

```bash
npm install
npm --workspace=services/template-node test
```

### 3. Python Service Template

```bash
python -m venv services/template-python/.venv
services/template-python/.venv/Scripts/pip install -r services/template-python/requirements.txt
PYTHONPATH=services/template-python services/template-python/.venv/Scripts/pytest services/template-python/tests -v
```

