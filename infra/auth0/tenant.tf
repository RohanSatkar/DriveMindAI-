# Auth0 Tenant & Connection Configuration (DMA-011)
# SRS Refs: FR-1.1, Sec 20.2, Sec 22.1 (OAuth 2.0 + PKCE, 15m JWT, 30d rotating refresh)

terraform {
  required_providers {
    auth0 = {
      source  = "auth0/auth0"
      version = "~> 1.0"
    }
  }
}

resource "auth0_client" "drivemind_mobile" {
  name                = "DriveMind AI Mobile App"
  app_type            = "native"
  oidc_conformant     = true
  grant_types         = ["authorization_code", "refresh_token"]
  callbacks           = ["drivemind://auth/callback"]
  allowed_logout_urls = ["drivemind://auth/logout"]

  jwt_configuration {
    alg                 = "RS256"
    lifetime_in_seconds = 900 # 15-minute access token TTL (Sec 22.1)
  }

  refresh_token {
    rotation_type                = "rotating"
    expiration_type              = "expiring"
    token_lifetime               = 2592000 # 30-day refresh token TTL (Sec 22.1)
    idle_token_lifetime          = 1296000
    infinite_token_lifetime      = false
    infinite_idle_token_lifetime = false
  }
}

resource "auth0_resource_server" "drivemind_api" {
  name                                            = "DriveMind AI Core API"
  identifier                                      = "https://api.drivemind.ai/v1"
  signing_alg                                     = "RS256"
  token_lifetime                                  = 900
  allow_offline_access                            = true
  enforce_policies                                = true
  token_dialect                                   = "access_token_authz"
}

# Connections: Email/Passwordless, Phone SMS OTP, Google OAuth, Apple Sign-In
resource "auth0_connection" "email_db" {
  name     = "Username-Password-Authentication"
  strategy = "auth0"
}

resource "auth0_connection" "sms_otp" {
  name     = "sms"
  strategy = "sms"
}

resource "auth0_connection" "google_oauth2" {
  name     = "google-oauth2"
  strategy = "google-oauth2"
}

resource "auth0_connection" "apple" {
  name     = "apple"
  strategy = "apple"
}

