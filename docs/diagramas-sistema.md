# Diagramas Integrales del Sistema — Venta y Validación de Entradas

Documentación gráfica exhaustiva del **Sistema de Venta de Entradas (La Peña del Seminario)** basada en la implementación real del repositorio (`backend/` en Go 1.25 y `frontend/` en Angular 19). Incluye arquitectura física y lógica, modelo de datos, contratos de clases, pipeline de seguridad y middlewares, caché integrada en memoria con `singleflight`, máquinas de estados, control de concurrencia y **todos los diagramas de actividad** del sistema.

---

## Índice

1. [Diagramas de Arquitectura](#1-diagramas-de-arquitectura)
   - [1.1 Arquitectura Física, Despliegue Cloud, Docker y CI/CD](#11-arquitectura-física-despliegue-cloud-docker-y-cicd)
   - [1.2 Arquitectura Lógica en Capas y Componentes Internos](#12-arquitectura-lógica-en-capas-y-componentes-internos)
   - [1.3 Arquitectura de Datos — Diagrama Entidad-Relación (PostgreSQL 15)](#13-arquitectura-de-datos--diagrama-entidad-relación-postgresql-15)
   - [1.4 Arquitectura de Clases, Interfaces e Inyección de Dependencias](#14-arquitectura-de-clases-interfaces-e-inyección-de-dependencias)
2. [Diagramas de Flujo Transversales del Sistema](#2-diagramas-de-flujo-transversales-del-sistema)
   - [2.1 Flujo Completo del Pipeline HTTP: Interceptor, Middlewares, CORS, Anti-CSRF y Rate Limiter](#21-flujo-completo-del-pipeline-http-interceptor-middlewares-cors-anti-csrf-y-rate-limiter)
   - [2.2 Flujo de la Caché Integrada en Memoria, Singleflight e Invalidación](#22-flujo-de-la-caché-integrada-en-memoria-singleflight-e-invalidación)
   - [2.3 Máquinas de Estados del Dominio (Bonos y Usuarios)](#23-máquinas-de-estados-del-dominio-bonos-y-usuarios)
   - [2.4 Secuencia de Concurrencia y Protección Anti-Doble Validación](#24-secuencia-de-concurrencia-y-protección-anti-doble-validación)
3. [Diagramas de Actividad del Sistema (Todos los Casos de Uso)](#3-diagramas-de-actividad-del-sistema-todos-los-casos-de-uso)
   - [3.1 Actividad 01: Registro e Inicio de Sesión con Google (OAuth2 / Firebase / JWT)](#31-actividad-01-registro-e-inicio-de-sesión-con-google-oauth2--firebase--jwt)
   - [3.2 Actividad 02: Renovación Silenciosa de Token, Rotación OWASP, Detección de Reuso y Logout](#32-actividad-02-renovación-silenciosa-de-token-rotación-owasp-detección-de-reuso-y-logout)
   - [3.3 Actividad 03: Emisión de Bono (Anticipada Personal, Bono Libre y Venta en Puerta)](#33-actividad-03-emisión-de-bono-anticipada-personal-bono-libre-y-venta-en-puerta)
   - [3.4 Actividad 04: Consulta Pública del Bono Digital y Rate Limiting por IP](#34-actividad-04-consulta-pública-del-bono-digital-y-rate-limiting-por-ip)
   - [3.5 Actividad 05: Validación de Entrada en Puerta (QR Cámara, Código 4 Dígitos y Búsqueda)](#35-actividad-05-validación-de-entrada-en-puerta-qr-cámara-código-4-dígitos-y-búsqueda)
   - [3.6 Actividad 06: Validación de Entrega de Comida](#36-actividad-06-validación-de-entrega-de-comida)
   - [3.7 Actividad 07: Listado, Filtrado Multicriterio y Anulación de Bono con Reintegro de Cupo](#37-actividad-07-listado-filtrado-multicriterio-y-anulación-de-bono-con-reintegro-de-cupo)
   - [3.8 Actividad 08: Administración de Usuarios, Aprobación y Control RBAC](#38-actividad-08-administración-de-usuarios-aprobación-y-control-rbac)
   - [3.9 Actividad 09: Administración de Cupos (Personales, Libres, Por Defecto) y Auditoría](#39-actividad-09-administración-de-cupos-personales-libres-por-defecto-y-auditoría)
   - [3.10 Actividad 10: Configuración de Precios Vigentes y Analíticas del Dashboard](#310-actividad-10-configuración-de-precios-vigentes-y-analíticas-del-dashboard)
   - [3.11 Actividad 11: Pipeline CI/CD, Testing Automatizado y Escaneo DevSecOps](#311-actividad-11-pipeline-cicd-testing-automatizado-y-escaneo-devsecops)
4. [Matrices Técnicas de Referencia Rápida](#4-matrices-técnicas-de-referencia-rápida)

---

## 1. Diagramas de Arquitectura

### 1.1 Arquitectura Física, Despliegue Cloud, Docker y CI/CD

Representa las conexiones reales de red, infraestructura productiva (Cloudflare Pages + Google Cloud Run + NeonDB PostgreSQL + Firebase), topología local en Docker Compose (Nginx Reverse Proxy + contenedor Go sin privilegios root) y el flujo de entrega continua y seguridad.

```mermaid
flowchart TB
    subgraph Actors["Actores y Dispositivos Cliente"]
        ADMIN["Administrador (Navegador Web Desktop / Móvil)"]
        SELLER["Vendedor / Operador de Puerta y Comida (Cámara WebRTC + Vibración)"]
        BUYER["Comprador Externo sin Cuenta (Acceso URL Pública / Escaneo QR)"]
    end

    subgraph ExternalAuth["Proveedor de Identidad Externo"]
        FIREBASE["Firebase Authentication & Google OAuth 2.0 (signInWithPopup / securetoken.google.com)"]
    end

    subgraph CloudProd["Entorno Cloud (Producción 'main' / Testing 'testing')"]
        CF["Cloudflare Pages (*.pages.dev) | SPA Angular 19 + assets/env.js inyectado con envsubst"]
        CR["Google Cloud Run (sistema-entradas-backend-prod/testing) | Alpine 3.21 non-root UID 10001 | 1 vCPU, 4Gi RAM, 0..5 instancias"]
    end

    subgraph LocalDocker["Entorno Contenerizado Local (docker-compose.yml)"]
        NGINX["Contenedor frontend-spa (Nginx :80 non-root) | Gzip, Cache 6M immutable, Headers OWASP, envsubst API_URL, Proxy /api/"]
        GOBIN["Contenedor backend-monolith (Go 1.25 :8080) | ReadTimeout 10s, WriteTimeout 10s, IdleTimeout 60s, Graceful Shutdown 10s, TZ UTC-3"]
    end

    subgraph DataLayer["Capa de Persistencia Externa"]
        PG[("PostgreSQL 15 / NeonDB | Extensión pgcrypto | Pool sql.DB: MaxOpen=100, MaxIdle=50, MaxLifetime=5m, MaxIdleTime=1m")]
    end

    subgraph CICD["GitHub Actions CI/CD + Calidad y Seguridad"]
        GH["Workflow pipeline.yml | Gitleaks + Unit Tests (>=60% cov) + Fuzzing JWT + Karma Headless"]
        DH["Docker Hub Registry (sistema-entradas-backend:env-sha)"]
        SEC["DevSecOps & Load: gosec (SAST) + govulncheck (SCA) + OWASP ZAP (DAST OpenAPI) + SonarQube + k6"]
    end

    ADMIN -->|"HTTPS :443"| CF
    SELLER -->|"HTTPS :443"| CF
    BUYER -->|"HTTPS GET /tickets/public/:token"| CF

    ADMIN -.->|"Popup OAuth2 Google"| FIREBASE
    SELLER -.->|"Popup OAuth2 Google"| FIREBASE

    CF -->|"HTTPS REST JSON + Cookie HttpOnly SameSite=None + Header X-Requested-With"| CR
    CR -.->|"Validación claims iss/aud project_id"| FIREBASE
    CR -->|"TCP/TLS lib/pq (Transacciones ACID + FOR UPDATE)"| PG

    NGINX -->|"Proxy HTTP interno /api/ -> http://backend:8080"| GOBIN
    GOBIN -->|"Healthcheck cada 10s GET /health"| GOBIN
    GOBIN -->|"TCP/TLS DATABASE_URL"| PG

    GH -->|"Push imagen multi-stage CGO_ENABLED=0"| DH
    DH -->|"Pull imagen en despliegue Workload Identity"| CR
    GH -->|"Inyecta service_url de Cloud Run -> ng build -> Wrangler"| CF
    SEC -.->|"Escaneo dinámico en ambiente TESTING"| CR
```

---

### 1.2 Arquitectura Lógica en Capas y Componentes Internos

Detalla la interacción interna entre todos los módulos de la SPA Angular 19, la cadena exacta de middlewares HTTP en Go, controladores, vistas, servicios de negocio, caché en memoria con `singleflight` y repositorios SQL.

```mermaid
flowchart TB
    subgraph Frontend["Frontend SPA — Angular 19 (Standalone + Signals + Locale es-AR UTC-3)"]
        subgraph FECore["Core Layer (src/app/core)"]
            ERRH["GlobalErrorHandler (Captura errores no controlados -> NgZone -> ToastService)"]
            GUARDS["Route Guards: guestGuard | authGuard (Silent Refresh automático) | adminGuard"]
            INTERCEPTOR["securityInterceptor: Check Offline | Headers X-Requested-With & nosniff | Bearer JWT | withCredentials | Retry(1) GET/502-504 | Catch 401"]
            AUTHS["AuthService: Signals en RAM (accessToken, currentUser) | Mutex refreshInFlight$ con shareReplay(1)"]
            APIS["ApiService: Cliente HTTP tipado | Mapeo snake_case a camelCase | Header Idempotency-Key"]
            FBAS["FirebaseAuthService: SDK Firebase Auth + GoogleAuthProvider (prompt: select_account)"]
            TOASTS["ToastService + QuickSaleService (Bus reactivo ticketCreated$)"]
        end

        subgraph FEFeatures["Features & Shared UI (src/app/features & shared)"]
            UILOGIN["LoginComponent & PendingApprovalComponent"]
            UIDASH["DashboardComponent (KPIs, Ranking Vendedores, Precios, Wizard Emisión 4 Pasos)"]
            UIDRAWER["QuickSaleDrawerComponent (Venta Rápida Móvil <=768px + Link WhatsApp wa.me)"]
            UILIST["TicketListComponent (5 Filtros Reactivos + Detalle QR + Modal Anulación)"]
            UIVAL["ValidateEntryComponent & ValidateFoodComponent (Teclado 4 dígitos + Cámara BarcodeDetector/jsQR 90ms + Buscador)"]
            UIPUB["PublicTicketViewComponent (Vista Comprador sin Login + Contador 429 Retry-After + QR Nivel H)"]
        end
    end

    subgraph Backend["Backend API Monolito Modular — Go 1.25 (net/http)"]
        subgraph GlobalMW["Cadena Global de Middlewares (Orden de Entrada en SetupRoutes)"]
            MW1["1. RequestLogger (Sanitiza CRLF en Path + Log método, ruta, status y latencia)"]
            MW2["2. Recovery (Defer recover panic -> HTTP 500 JSON seguro)"]
            MW3["3. ValidateAntiCSRF (Exige X-Requested-With en POST, PUT, DELETE, PATCH -> 403)"]
            MW4["4. CORS (Valida Origin exacto/*.domain/.pages.dev + Allow-Credentials + OPTIONS 204)"]
            MW5["5. SecurityHeaders (CSP, HSTS, X-Frame-Options DENY, nosniff, X-XSS, COOP)"]
            MW6["6. MaxBodySize (http.MaxBytesReader límite estricto 1 MB anti-DoS)"]
        end

        subgraph RouteMW["Enrutador Go 1.22+ ServeMux y Middlewares por Ruta"]
            RLMW["PublicTicketRateLimiter (10 req / 1 min por IP, bloqueo 60s, Retry-After, GC cada 2m)"]
            AUTHMW["FirebaseAuthMiddleware (Valida JWT HS256 -> Fallback Firebase Token -> Fallback Dev X-User-ID + Check ACTIVE)"]
            RBACMW["RequireRole(ADMIN) (Verifica UserRole desde context.Context -> 403 si SELLER)"]
        end

        subgraph Presentation["Capa de Presentación (controllers + dto + views)"]
            HCTRL["HealthController (/health)"]
            ACTRL["AuthController (/api/auth/*, /api/users/* + Gestión Cookie refresh_token)"]
            TCTRL["TicketController (/api/tickets/*, /api/prices + DTO Validate + Filtro Rol)"]
            QCTRL["QuotaController (/api/quotas/*, /api/admin/quotas/* + DTO Validate)"]
            JVIEW["JSONView (Serialización uniforme Response y mapeo automático de AppError)"]
        end

        subgraph DomainServices["Capa de Servicios y Concurrencia (services + security)"]
            ASVC["AuthService (Upsert Google, Emisión JWT HS256, Rotación Refresh SHA-256, Reuse Detection)"]
            TSVC["TicketService (Idempotencia, Códigos criptográficos, Reintentos 23505, Máquina Estados)"]
            QSVC["QuotaService (Cálculo cupos disponibles, Vendedores agotados, Configuración global)"]
            JWTSEC["security/jwt.go (HS256 Access Token 15m + CSPRNG 32B Refresh + SHA-256 Hash)"]
        end

        subgraph InMemoryCache["Caché Integrada y Coordinación Concurrente (internal/cache)"]
            SF["singleflight.Group (Deduplicación de peticiones concurrentes idénticas en CreateTicket)"]
            MCACHE["memoryCache (sync.RWMutex + map TTL + Goroutine GC cada 30s) | Claves: idempotency: (24h), ticket:public: (15s), tickets:list: (3s), prices:active (5m)"]
        end

        subgraph Persistence["Capa de Repositorios SQL (internal/repository)"]
            UREPO["UserRepository (CRUD, UpsertGoogleUser, SeedInitialAdmin)"]
            TREPO["TokenRepository (CreateRefreshToken, GetByHash, RevokeToken, RevokeAllUserTokens)"]
            TKREPO["TicketRepository (BeginTx, Buyer/Ticket Tx, LATERAL JOINs, FOR UPDATE OF t, Conditional Update, Retry 26000)"]
            QREPO["QuotaRepository (DeductPresaleQuotaTx FOR UPDATE, RestoreQuotaTx, Set Quotas + Audit Log)"]
            PREPO["PriceRepository (GetActivePrice fallback 3000/5000, SetActivePrice Tx)"]
        end
    end

    DB[("PostgreSQL 15")]

    FEFeatures --> GUARDS
    FEFeatures --> APIS
    FEFeatures --> AUTHS
    UILOGIN --> FBAS
    APIS --> INTERCEPTOR
    AUTHS --> INTERCEPTOR
    INTERCEPTOR -->|"HTTP / HTTPS"| MW1

    MW1 --> MW2 --> MW3 --> MW4 --> MW5 --> MW6
    MW6 --> HCTRL
    MW6 --> RLMW --> TCTRL
    MW6 --> ACTRL
    MW6 --> AUTHMW
    AUTHMW --> TCTRL
    AUTHMW --> QCTRL
    AUTHMW --> RBACMW
    RBACMW --> ACTRL
    RBACMW --> TCTRL
    RBACMW --> QCTRL

    HCTRL & ACTRL & TCTRL & QCTRL --> JVIEW
    ACTRL --> ASVC
    TCTRL --> TSVC
    QCTRL --> QSVC

    ASVC --> JWTSEC
    ASVC --> UREPO & TREPO
    QSVC --> QREPO & UREPO
    TSVC --> SF --> MCACHE
    TSVC --> MCACHE
    TSVC --> TKREPO & QREPO & PREPO & UREPO
    AUTHMW --> JWTSEC & UREPO

    UREPO & TREPO & TKREPO & QREPO & PREPO -->|"SQL Parametrizado ($1..$n)"| DB
```

---

### 1.3 Arquitectura de Datos — Diagrama Entidad-Relación (PostgreSQL 15)

Refleja el esquema relacional efectivo tras `schema.sql` y `cmd/migrate/main.go`, incluyendo claves primarias UUID (`pgcrypto`), claves foráneas, restricciones `CHECK`, e índices únicos parciales.

```mermaid
erDiagram
    USERS {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar email UK "NOT NULL UNIQUE"
        varchar name "NOT NULL"
        varchar google_id UK "UNIQUE NULLABLE"
        varchar role "CHECK IN (ADMIN, SELLER)"
        varchar status "DEFAULT PENDING | CHECK IN (PENDING, ACTIVE, DISABLED)"
        varchar password_hash "NULLABLE"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }

    REFRESH_TOKENS {
        uuid id PK "DEFAULT gen_random_uuid()"
        uuid user_id FK "REFERENCES users(id) ON DELETE CASCADE"
        varchar token_hash UK "SHA-256 hex (64 chars) UNIQUE NOT NULL"
        timestamptz expires_at "NOT NULL (+7 days)"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz revoked_at "NULLABLE (Reuse detection)"
    }

    SELLER_QUOTAS {
        uuid seller_id PK "FK REFERENCES users(id) ON DELETE CASCADE"
        int assigned_quota "NOT NULL DEFAULT 0 CHECK >= 0"
        int used_quota "NOT NULL DEFAULT 0 CHECK <= assigned_quota"
        int assigned_free_quota "NOT NULL DEFAULT 5 CHECK >= 0"
        int used_free_quota "NOT NULL DEFAULT 0 CHECK >= 0"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }

    DEFAULT_QUOTA_CONFIGS {
        int id PK "DEFAULT 1 CHECK (id = 1) Singleton"
        int default_personal_quota "NOT NULL DEFAULT 0 CHECK >= 0"
        int default_free_quota "NOT NULL DEFAULT 5 CHECK >= 0"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }

    QUOTA_AUDIT_LOGS {
        uuid id PK "DEFAULT gen_random_uuid()"
        uuid admin_id FK "NOT NULL REFERENCES users(id)"
        uuid seller_id FK "NULLABLE REFERENCES users(id) (NULL = cambio masivo)"
        varchar quota_type "CHECK IN (PERSONAL, FREE)"
        int previous_assigned "NOT NULL CHECK >= 0"
        int new_assigned "NOT NULL CHECK >= 0"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
    }

    TICKET_PRICES {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar ticket_type UK "UNIQUE CHECK IN (SIMPLE, CON_COMIDA)"
        numeric price "NUMERIC(10,2) NOT NULL CHECK >= 0"
        boolean is_active "NOT NULL DEFAULT TRUE"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }

    BUYERS {
        uuid id PK "DEFAULT gen_random_uuid()"
        varchar first_name "VARCHAR(100) NOT NULL"
        varchar last_name "VARCHAR(100) NOT NULL"
        varchar phone "VARCHAR(50) NOT NULL"
        varchar email "VARCHAR(255) NULLABLE"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
    }

    TICKETS {
        uuid id PK "DEFAULT gen_random_uuid()"
        bigint ticket_number UK "GENERATED ALWAYS AS IDENTITY UNIQUE"
        varchar public_token UK "VARCHAR(64) NOT NULL UNIQUE (32B CSPRNG hex)"
        varchar four_digit_code "VARCHAR(4) NOT NULL | Partial UNIQUE idx_active_tickets_4digit_code WHERE status IN (VENDIDO, USADO_ENTRADA)"
        varchar ticket_type "CHECK IN (SIMPLE, CON_COMIDA)"
        varchar sale_source "CHECK IN (ANTICIPADA, PUERTA)"
        varchar quota_source "NOT NULL CHECK IN (PERSONAL, LIBRE, NO_APLICA)"
        numeric price_paid "NUMERIC(10,2) NOT NULL CHECK >= 0 (0.00 si LIBRE)"
        varchar status "DEFAULT VENDIDO | CHECK IN (VENDIDO, USADO_ENTRADA, USADO_COMIDA, ANULADO)"
        uuid buyer_id FK "NOT NULL REFERENCES buyers(id)"
        uuid seller_id FK "NOT NULL REFERENCES users(id)"
        timestamptz created_at "NOT NULL DEFAULT NOW()"
        timestamptz updated_at "NOT NULL DEFAULT NOW()"
    }

    TICKET_VALIDATIONS {
        uuid id PK "DEFAULT gen_random_uuid()"
        uuid ticket_id FK "NOT NULL REFERENCES tickets(id) ON DELETE CASCADE"
        varchar validation_type "CHECK IN (ENTRADA, COMIDA, ANULACION)"
        uuid validated_by FK "NOT NULL REFERENCES users(id)"
        varchar previous_status "NOT NULL"
        varchar new_status "NOT NULL"
        text notes "NULLABLE (Motivo de anulación)"
        timestamptz validated_at "NOT NULL DEFAULT NOW()"
    }

    USERS ||--o{ REFRESH_TOKENS : "posee sesiones"
    USERS ||--o| SELLER_QUOTAS : "tiene cupos"
    USERS ||--o{ QUOTA_AUDIT_LOGS : "audita como admin"
    USERS ||--o{ QUOTA_AUDIT_LOGS : "afecta a seller"
    USERS ||--o{ TICKETS : "emite como seller"
    BUYERS ||--o{ TICKETS : "asociado a compra"
    TICKETS ||--o{ TICKET_VALIDATIONS : "registra auditoría"
    USERS ||--o{ TICKET_VALIDATIONS : "ejecuta validación"
```

---

### 1.4 Arquitectura de Clases, Interfaces e Inyección de Dependencias

Muestra el desacoplamiento mediante interfaces (principios SOLID) en el backend Go para permitir aislamiento total con mocks en tests unitarios, junto con los contratos principales de servicios.

```mermaid
classDiagram
    class CacheService {
        <<interface>>
        +Get(ctx, key) any, bool
        +Set(ctx, key, value, ttl)
        +Delete(ctx, key)
        +InvalidatePrefix(ctx, prefix)
    }

    class memoryCache {
        -RWMutex mu
        -Map~string, cacheItem~ items
        +Get(ctx, key) any, bool
        +Set(ctx, key, value, ttl)
        +Delete(ctx, key)
        +InvalidatePrefix(ctx, prefix)
    }

    class AuthService {
        <<interface>>
        +GetUserByID(ctx, id) UserResponse
        +AuthenticateGoogleUser(ctx, email, name, googleID) TokenResponse
        +RotateRefreshToken(ctx, rawRefreshToken) TokenResponse
        +Logout(ctx, rawRefreshToken) error
        +ListUsers(ctx) List~UserResponse~
        +UpdateUserStatus(ctx, id, status) error
        +UpdateUserRole(ctx, id, role) error
    }

    class TicketService {
        <<interface>>
        +CreateTicket(ctx, sellerID, req) TicketResponse
        +GetPublicTicket(ctx, token) TicketPublicResponse
        +ValidateTicket(ctx, operatorID, req) TicketResponse
        +AnnulTicket(ctx, operatorID, ticketID, reason) error
        +GetActivePrices(ctx) List~TicketPriceResponse~
        +UpdatePrice(ctx, adminID, req) TicketPriceResponse
        +ListTickets(ctx, sellerID) List~TicketResponse~
    }

    class ticketService {
        -TicketRepository ticketRepo
        -QuotaRepository quotaRepo
        -PriceRepository priceRepo
        -UserRepository userRepo
        -CacheService cacheService
        -SingleflightGroup reqGroup
    }

    class QuotaService {
        <<interface>>
        +GetSellerQuotaSummary(ctx, sellerID) SellerQuotaSummaryResponse
        +GetGlobalFreeQuotaSummary(ctx) GlobalFreeQuotaResponse
        +SetSellerQuota(ctx, adminID, sellerID, assigned) error
        +SetAllSellersPersonalQuota(ctx, adminID, assigned) error
        +SetSellerFreeQuota(ctx, adminID, sellerID, assigned) error
        +SetGlobalFreeQuota(ctx, adminID, totalFree) error
        +GetDefaultQuotaConfig(ctx) DefaultQuotaConfigResponse
        +UpdateDefaultQuotaConfig(ctx, adminID, req) error
        +GetAdminQuotaOverview(ctx) AdminQuotaOverviewResponse
        +GetExhaustedSellers(ctx) List~SellerQuotaDetail~
    }

    class UserRepository {
        <<interface>>
        +Create(ctx, user) error
        +GetByID(ctx, id) User
        +GetByEmail(ctx, email) User
        +GetByGoogleID(ctx, googleID) User
        +UpsertGoogleUser(ctx, email, name, googleID) User, bool
        +Update(ctx, user) error
        +List(ctx) List~User~
        +SeedInitialAdmin(ctx, email, name) error
    }

    class TicketRepository {
        <<interface>>
        +BeginTx(ctx) SqlTx
        +CreateBuyerTx(ctx, tx, buyer) error
        +CreateTicketTx(ctx, tx, ticket) error
        +GetByIDTx(ctx, tx, id) Ticket
        +GetByPublicToken(ctx, token) Ticket
        +GetByPublicTokenTx(ctx, tx, token) Ticket
        +GetBy4DigitCodeTx(ctx, tx, code) Ticket
        +Is4DigitCodeExists(ctx, code) bool
        +UpdateStatusTx(ctx, tx, ticketID, status) error
        +UpdateStatusConditionalTx(ctx, tx, ticketID, expected, next) error
        +RecordValidationTx(ctx, tx, val) error
        +ListTickets(ctx, sellerID) List~Ticket~
    }

    class QuotaRepository {
        <<interface>>
        +GetSellerQuota(ctx, sellerID) SellerQuota
        +GetGlobalFreeQuota(ctx) GlobalFreeQuota
        +DeductPresaleQuotaTx(ctx, tx, sellerID, preferred) QuotaSource
        +RestoreQuotaTx(ctx, tx, sellerID, source) error
        +SetSellerQuota(ctx, adminID, sellerID, assigned) error
        +SetAllSellersPersonalQuota(ctx, adminID, assigned) error
        +SetSellerFreeQuota(ctx, adminID, sellerID, assigned) error
        +SetAllSellersFreeQuota(ctx, adminID, assigned) error
        +GetDefaultQuotaConfig(ctx) DefaultQuotaConfig
        +GetAllSellersQuotas(ctx) List~SellerQuotaDetail~
        +GetFreeQuotaUsageBySeller(ctx) List~SellerFreeQuotaUsage~
    }

    class PriceRepository {
        <<interface>>
        +GetActivePrice(ctx, ticketType) float64
        +SetActivePrice(ctx, ticketType, price) error
        +GetAllActivePrices(ctx) Map~TicketType, float64~
    }

    class TokenRepository {
        <<interface>>
        +CreateRefreshToken(ctx, token) error
        +GetByHash(ctx, tokenHash) RefreshToken
        +RevokeToken(ctx, tokenHash) error
        +RevokeAllUserTokens(ctx, userID) error
    }

    CacheService <|.. memoryCache
    TicketService <|.. ticketService
    ticketService --> CacheService
    ticketService --> TicketRepository
    ticketService --> QuotaRepository
    ticketService --> PriceRepository
    ticketService --> UserRepository
    AuthService --> UserRepository
    AuthService --> TokenRepository
    QuotaService --> QuotaRepository
    QuotaService --> UserRepository
```

---

## 2. Diagramas de Flujo Transversales del Sistema

### 2.1 Flujo Completo del Pipeline HTTP: Interceptor, Middlewares, CORS, Anti-CSRF y Rate Limiter

Describe paso a paso cada control de seguridad, validación de cabeceras, límite de tamaño, autenticación multinivel, autorización por roles y tratamiento de respuestas que atraviesa **toda** petición HTTP entre Angular y Go.

```mermaid
flowchart TD
    START(["Componente / Servicio Angular invoca ApiService o AuthService"]) --> ONL{"¿navigator.onLine == true?"}
    ONL -->|No| OFFLINE["ToastService.warning('Sin Conexión') y aborta Observable"]
    ONL -->|Sí| SECINT["securityInterceptor clona HttpRequest: X-Requested-With='XMLHttpRequest', X-Content-Type-Options='nosniff', withCredentials=true, y Authorization='Bearer token' si existe"]

    SECINT --> NET["Envío HTTP/HTTPS (Directo a Cloud Run o vía Nginx /api/ proxy)"]
    NET --> MW1["Middleware 1: RequestLogger | Inicia cronómetro, envuelve ResponseWriter y limpia CRLF de URL.Path"]
    MW1 --> MW2["Middleware 2: Recovery | Registra defer recover() para atrapar panics sin filtrar stacktrace"]
    MW2 --> MW3{"Middleware 3: ValidateAntiCSRF | ¿Método es POST, PUT, DELETE o PATCH?"}

    MW3 -->|Sí| CSRFCHK{"¿Existe cabecera X-Requested-With?"}
    CSRFCHK -->|No| ERR403CSRF["403 Forbidden: 'CSRF protection: X-Requested-With header required'"]
    CSRFCHK -->|Sí| MW4
    MW3 -->|No| MW4["Middleware 4: CORS | Evalúa Origin contra lista blanca (ALLOWED_ORIGINS, *.domain, .pages.dev)"]

    MW4 --> OPTCHK{"¿Método == OPTIONS (Preflight)?"}
    OPTCHK -->|Sí| RES204["Inyecta cabeceras Access-Control-Allow-* y responde 204 No Content"]
    OPTCHK -->|No| MW5["Middleware 5: SecurityHeaders | Inyecta CSP, HSTS, X-Frame-Options=DENY, nosniff, X-XSS-Protection, Referrer-Policy, COOP"]

    MW5 --> MW6["Middleware 6: MaxBodySize | Envuelve r.Body con http.MaxBytesReader (Límite 1 MB = 1048576 bytes)"]
    MW6 --> MUX{"Enrutador http.ServeMux | Tipo de Endpoint"}

    MUX -->|"GET /health"| HCTRL["HealthController.Health -> 200 OK (status, timestamp, uptime)"]
    MUX -->|"POST /api/auth/google, refresh, logout"| ACTRL["AuthController (Rutas públicas de sesión)"]

    MUX -->|"GET /api/tickets/public/{token}"| RL["PublicTicketRateLimiter: Extrae IP (X-Forwarded-For -> X-Real-IP -> RemoteAddr), Lock Mutex"]
    RL --> RLBLK{"¿IP bloqueada actualmente (now < blockedUntil)?"}
    RLBLK -->|Sí| ERR429A["429 Too Many Requests + Header Retry-After (segundos restantes)"]
    RLBLK -->|No| RLWIN{"¿Ventana de 1 min expirada?"}
    RLWIN -->|Sí| RLRESET["Reinicia contador requests = 1, windowStart = now"] --> PUBCTRL["TicketController.GetPublicTicket"]
    RLWIN -->|No| RLINC{"Incrementa requests++ | ¿requests > 10?"}
    RLINC -->|Sí| ERR429B["Bloquea IP por 1 min (blockedUntil = now + 1m) -> 429 Too Many Requests + Retry-After: 60"]
    RLINC -->|No| PUBCTRL

    MUX -->|"Rutas Protegidas (/api/tickets, /api/quotas, /api/prices, /api/users, /api/admin)"| AUTHMW{"FirebaseAuthMiddleware | ¿Existe Header Authorization: Bearer?"}

    AUTHMW -->|No| DEVFB{"¿Existe Header X-User-ID válido en UserRepository?"}
    DEVFB -->|No| ERR401A["401 Unauthorized: 'Missing or invalid authorization token'"]
    DEVFB -->|Sí| STCHK

    AUTHMW -->|Sí| JWTV{"1. ¿ValidateAccessToken (JWT HS256 propio) válido?"}
    JWTV -->|Sí| DBUSR["userRepo.GetByID(claims.UserID)"]
    DBUSR --> USREX{"¿Usuario encontrado?"}
    USREX -->|No| ERR401B["401 Unauthorized: 'User account associated with token not found'"]
    USREX -->|Sí| STCHK

    JWTV -->|No| FBTOK{"2. Fallback Firebase Token: ¿Parseo JWT + iss/aud coinciden con FIREBASE_PROJECT_ID?"}
    FBTOK -->|No| ERR401C["401 Unauthorized: 'Invalid token issuer or audience'"]
    FBTOK -->|Sí| UPSERT["userRepo.UpsertGoogleUser(email, name, sub)"]
    UPSERT --> STCHK{"Verificación de Estado de Cuenta (checkUserStatus)"}

    STCHK -->|"PENDING o recién creado"| ERR403P["403 Forbidden: Cuenta pendiente de activación por administrador"]
    STCHK -->|"DISABLED"| ERR403D["403 Forbidden: 'User account is disabled'"]
    STCHK -->|"ACTIVE"| CTXINJ["Inyecta *models.User en context.Context (UserContextKey)"]

    CTXINJ --> NEEDADM{"¿Ruta exige RequireRole(ADMIN)?"}
    NEEDADM -->|Sí| ISADM{"¿user.Role == ADMIN?"}
    ISADM -->|No| ERR403R["403 Forbidden: 'Insufficient permissions to access this resource'"]
    ISADM -->|Sí| CTRL["Ejecución del Controlador -> Servicio -> JSONView"]
    NEEDADM -->|No| CTRL

    HCTRL & ACTRL & PUBCTRL & CTRL & ERR403CSRF & ERR429A & ERR429B & ERR401A & ERR401B & ERR401C & ERR403P & ERR403D & ERR403R --> LOGOUT["RequestLogger registra status code y duración total"]

    LOGOUT --> FEPIPE{"Recepción en securityInterceptor (Frontend RxJS Pipe)"}
    FEPIPE -->|"Éxito 2xx"| OK(["Entrega respuesta tipada al Componente Angular"])
    FEPIPE -->|"Error en GET o HTTP 502/503/504 (1ra vez)"| RETRY["Operador retry(1) espera timer(1000ms) y reintenta automáticamente"] --> NET
    FEPIPE -->|"Error 401 (fuera de /auth/google y /auth/refresh)"| H401["authService.handle401Error -> Cola single-flight refreshToken() y reintenta petición"]
    FEPIPE -->|"Error 400 / 403 / 409 / 422 / 500"| SKIPCHK{"¿Tiene X-Skip-Toast o URL contiene '/validate'?"}
    SKIPCHK -->|Sí| PROP(["Propaga error al componente (ej. Overlay propio de validación)"])
    SKIPCHK -->|No| TOAST["Muestra ToastService.error automático y propaga error"]
```

---

### 2.2 Flujo de la Caché Integrada en Memoria, Singleflight e Invalidación

Detalla la arquitectura interna de `internal/cache/cache.go` y su integración en `TicketService` para proteger la base de datos ante picos de tráfico (ej. 200 VUs en `spike_public.js`), evitar ventas duplicadas por doble clic y mantener consistencia inmediata tras mutaciones.

```mermaid
flowchart TD
    subgraph BackgroundGC["Proceso Demonio en Segundo Plano (NewMemoryCache)"]
        TICK["Goroutine time.NewTicker(30s)"] --> LOCKGC["c.mu.Lock() (Escritura exclusiva)"]
        LOCKGC --> SWEEP["Itera c.items: si time.Now().After(item.expiresAt) -> delete(c.items, k)"]
        SWEEP --> UNLOCKGC["c.mu.Unlock()"]
    end

    subgraph ReadFlows["Operaciones de Lectura e Idempotencia (Cache-Aside + Singleflight)"]
        R1["POST /api/tickets (con IdempotencyKey)"] --> K1["Clave: 'idempotency:' + sellerID + ':' + key"]
        K1 --> G1{"memoryCache.Get (RLock)"}
        G1 -->|"Hit vigente"| RET1["Retorna *TicketResponse cacheado sin tocar DB"]
        G1 -->|"Miss / Expirado"| SF1["singleflight.Group.Do(cacheKey): agrupa requests concurrentes idénticos"]
        SF1 --> G1B{"Doble chequeo memoryCache.Get"}
        G1B -->|"Hit"| RET1
        G1B -->|"Miss"| EXEC1["Ejecuta transacción SQL CreateTicket"]
        EXEC1 --> S1["memoryCache.Set (Lock) TTL = 24 horas"]
        S1 --> INV1["InvalidatePrefix('tickets:list:')"]

        R2["GET /api/tickets/public/{token}"] --> K2["Clave: 'ticket:public:' + token"]
        K2 --> G2{"memoryCache.Get (RLock)"}
        G2 -->|"Hit vigente"| RET2["Retorna *TicketPublicResponse en <1ms"]
        G2 -->|"Miss / Expirado"| DB2["ticketRepo.GetByPublicToken (SQL JOIN LATERAL)"]
        DB2 --> S2["memoryCache.Set (Lock) TTL = 15 segundos"] --> RET2

        R3["GET /api/tickets?seller_id=..."] --> K3["Clave: 'tickets:list:' + sellerID (vacío si Admin global)"]
        K3 --> G3{"memoryCache.Get (RLock)"}
        G3 -->|"Hit vigente"| RET3["Retorna []*TicketResponse cacheado"]
        G3 -->|"Miss / Expirado"| DB3["ticketRepo.ListTickets (SQL + Retry 26000)"]
        DB3 --> S3["memoryCache.Set (Lock) TTL = 3 segundos"] --> RET3

        R4["GET /api/prices"] --> K4["Clave: 'prices:active'"]
        K4 --> G4{"memoryCache.Get (RLock)"}
        G4 -->|"Hit vigente"| RET4["Retorna []*TicketPriceResponse"]
        G4 -->|"Miss / Expirado"| DB4["priceRepo.GetAllActivePrices (Fallback 3000 / 5000)"]
        DB4 --> S4["memoryCache.Set (Lock) TTL = 5 minutos"] --> RET4
    end

    subgraph WriteInvalidations["Eventos de Mutación e Invalidación Síncrona Post-Commit"]
        W1["POST /api/tickets/validate (ENTRADA o COMIDA)"] --> DEL1["memoryCache.Delete('ticket:public:' + publicToken)"]
        DEL1 --> INV2["memoryCache.InvalidatePrefix('tickets:list:')"]

        W2["POST /api/tickets/{id}/annul (ANULACION)"] --> DEL2["memoryCache.Delete('ticket:public:' + publicToken)"]
        DEL2 --> INV3["memoryCache.InvalidatePrefix('tickets:list:')"]

        W3["PUT /api/prices (Actualización Precio Admin)"] --> DEL3["memoryCache.Delete('prices:active')"]
    end
```

---

### 2.3 Máquinas de Estados del Dominio (Bonos y Usuarios)

#### A) Máquina de Estados de un Bono (`models.TicketStatus`)

```mermaid
stateDiagram-v2
    [*] --> VENDIDO : Emisión exitosa (POST /api/tickets)

    VENDIDO --> USADO_ENTRADA : POST /api/tickets/validate (ENTRADA)
    VENDIDO --> ANULADO : POST /api/tickets/ID/annul (Restaura cupo si ANTICIPADA)

    USADO_ENTRADA --> USADO_COMIDA : POST /api/tickets/validate (COMIDA y TicketType == CON_COMIDA)

    state VENDIDO {
        [*] --> ActivoEnIndice4Digitos
        note right of ActivoEnIndice4Digitos
            Incluido en índice único parcial
            idx_active_tickets_4digit_code.
            Rechaza COMIDA directa (409 Conflict,
            debe registrar ingreso primero).
        end note
    }

    state USADO_ENTRADA {
        [*] --> CheckInRegistrado
        note right of CheckInRegistrado
            Incluido en idx_active_tickets_4digit_code.
            Rechaza nueva ENTRADA (409 Conflict).
            Rechaza ANULACION (409 Conflict).
            Rechaza COMIDA si SIMPLE (400 Bad Request).
        end note
    }

    state USADO_COMIDA {
        [*] --> CicloCompletado
        note right of CicloCompletado
            Libera four_digit_code del índice parcial.
            Rechaza nueva ENTRADA o COMIDA (409).
            Rechaza ANULACION (409).
        end note
    }

    state ANULADO {
        [*] --> InvalidoDefinitivo
        note right of InvalidoDefinitivo
            Libera four_digit_code del índice parcial.
            Rechaza ENTRADA o COMIDA (422 TICKET_ANNULLED).
            Excluido de ingresos y rankings en Dashboard.
        end note
    }
```

#### B) Máquina de Estados de una Cuenta de Usuario (`models.UserStatus`)

```mermaid
stateDiagram-v2
    [*] --> PENDING : Primer Google Login (Auto-registro como SELLER)
    [*] --> ACTIVE : SeedInitialAdmin al iniciar servidor (INITIAL_ADMIN_EMAIL como ADMIN)

    PENDING --> ACTIVE : Admin ejecuta PUT /api/users/ID/status (ACTIVE)
    PENDING --> DISABLED : Admin ejecuta PUT /api/users/ID/status (DISABLED)

    ACTIVE --> DISABLED : Admin ejecuta PUT /api/users/ID/status (DISABLED, id != currentAdminID)
    DISABLED --> ACTIVE : Admin ejecuta PUT /api/users/ID/status (ACTIVE)

    state PENDING {
        [*] --> EsperaAprobacion
        note right of EsperaAprobacion
            GoogleLogin responde 201/202 sin emitir JWT ni Cookie.
            Frontend redirige a /pending-approval.
            FirebaseAuthMiddleware bloquea con 403 Forbidden.
        end note
    }

    state ACTIVE {
        [*] --> OperativoSegunRol
        note right of OperativoSegunRol
            Emite Access Token JWT (15m) + Cookie Refresh (7d).
            Rol cambiable entre SELLER y ADMIN (id != currentAdminID).
        end note
    }

    state DISABLED {
        [*] --> AccesoRevocado
        note right of AccesoRevocado
            Bloqueado en GoogleLogin (403), RotateRefreshToken (403)
            y en cualquier request vía FirebaseAuthMiddleware (403).
        end note
    }
```

---

### 2.4 Secuencia de Concurrencia y Protección Anti-Doble Validación

Ilustra cómo el backend garantiza **cero dobles validaciones** incluso cuando múltiples operadores escanean el mismo QR o código de 4 dígitos en el mismo milisegundo (validado por `go test -race` y `k6 validate_food.js`).

```mermaid
sequenceDiagram
    autonumber
    participant OP1 as Operador 1 (Puerta A)
    participant OP2 as Operador 2 (Puerta B)
    participant API as Backend Go (TicketService)
    participant CACHE as MemoryCache (RWMutex)
    participant PG as PostgreSQL 15 (ACID)

    par Escaneo simultáneo del mismo QR (token = abc123)
        OP1->>API: POST /api/tickets/validate (public_token='abc123', validation_type='ENTRADA')
        OP2->>API: POST /api/tickets/validate (public_token='abc123', validation_type='ENTRADA')
    end

    API->>PG: Tx1: BEGIN
    API->>PG: Tx2: BEGIN

    API->>PG: Tx1: SELECT ... FROM tickets t WHERE t.public_token = $1 FOR UPDATE OF t
    Note over PG: Tx1 adquiere Row-Level Exclusive Lock sobre la fila del ticket

    API->>PG: Tx2: SELECT ... FROM tickets t WHERE t.public_token = $1 FOR UPDATE OF t
    Note over PG: Tx2 queda bloqueada esperando liberación del lock de Tx1

    PG-->>API: Tx1 recibe ticket con status = 'VENDIDO'
    Note over API: Tx1: determineNextStatus('VENDIDO', 'ENTRADA') -> 'USADO_ENTRADA'

    API->>PG: Tx1: UPDATE tickets SET status = 'USADO_ENTRADA' WHERE id = $2 AND status = 'VENDIDO'
    PG-->>API: Tx1: RowsAffected = 1

    API->>PG: Tx1: INSERT INTO ticket_validations (ENTRADA, prev='VENDIDO', new='USADO_ENTRADA')
    API->>PG: Tx1: COMMIT
    Note over PG: Tx1 libera el lock exclusivo y PostgreSQL despierta a Tx2 con la fila actualizada

    API->>CACHE: Delete('ticket:public:abc123') + InvalidatePrefix('tickets:list:')
    API-->>OP1: 200 OK (Overlay Verde: 'La entrada es válida')

    PG-->>API: Tx2 lee fila actualizada: status = 'USADO_ENTRADA'
    Note over API: Tx2: determineNextStatus('USADO_ENTRADA', 'ENTRADA') -> Error 409 Conflict
    API->>PG: Tx2: ROLLBACK (defer)
    API-->>OP2: 409 Conflict ('Entry ticket already used')
    OP2->>API: Fallback GET /api/tickets (obtiene quién y cuándo validó en Tx1)
    API-->>OP2: Lista actualizada con entry_validator_name y entry_validated_at
    Note over OP2: Muestra Overlay Amarillo: 'La entrada ya fue utilizada' + datos de auditoría
```

---

## 3. Diagramas de Actividad del Sistema (Todos los Casos de Uso)

### 3.1 Actividad 01: Registro e Inicio de Sesión con Google (OAuth2 / Firebase / JWT)

```mermaid
flowchart TD
    subgraph UserBrowser["Usuario y Navegador"]
        A1(["Inicio: Usuario accede a /login"]) --> A2{"guestGuard: ¿Sesión en RAM o Cookie refresh_token activa?"}
        A2 -->|"Sí"| A3(["Redirige automáticamente a /dashboard"])
        A2 -->|"No"| A4["Usuario pulsa 'Iniciar sesión con Google' o 'Registrarse con Google'"]
    end

    subgraph AngularAuth["Frontend Angular (LoginComponent + FirebaseAuthService + AuthService)"]
        A4 --> A5["FirebaseAuthService.signInWithGoogle() abre popup OAuth2 (prompt: 'select_account')"]
        A5 --> A6{"¿Popup completado sin bloqueo ni cancelación?"}
        A6 -->|"No (cerrado / bloqueado)"| A7(["Muestra mensaje de error amigable en LoginComponent"])
        A6 -->|"Sí"| A8["Obtiene idToken de Firebase y envía POST /api/auth/google {id_token} con withCredentials=true"]
    end

    subgraph BackendAuth["Backend Go (AuthController + AuthService + UserRepository)"]
        A8 --> A9["Middlewares Globales: ValidateAntiCSRF + CORS + SecurityHeaders + MaxBodySize"]
        A9 --> A10{"GoogleAuthRequest.Validate() y Parseo de claims JWT (sub, email, name)"}
        A10 -->|"Inválido"| A11["Responde 400 Bad Request"] --> A7
        A10 -->|"Válido"| A12["userRepo.UpsertGoogleUser(email, name, googleID)"]

        A12 --> A13{"¿Existe por google_id?"}
        A13 -->|"Sí"| A18{"Evalúa user.Status"}
        A13 -->|"No"| A14{"¿Existe por email (ej. Initial Admin)?"}
        A14 -->|"Sí"| A15["Vincula google_id en tabla users (UPDATE google_id)"] --> A18
        A14 -->|"No"| A16["Crea nuevo usuario en PostgreSQL: role='SELLER', status='PENDING', isNew=true"] --> A17["Retorna 201 Created (si nuevo) o 202 Accepted (si ya existía PENDING) sin tokens"]

        A18 -->|"PENDING"| A17
        A18 -->|"DISABLED"| A19["Retorna 403 Forbidden: 'User account is DISABLED'"] --> A7
        A18 -->|"ACTIVE"| A20["Genera Access Token JWT HS256 (15m, iss, aud, user_id, role)"]
        A20 --> A21["Genera Refresh Token aleatorio (32B hex), calcula SHA-256 e inserta en refresh_tokens (+7d)"]
        A21 --> A22["Set-Cookie: refresh_token (HttpOnly, Secure, SameSite=None, Path=/api/auth, 7d) + 200 OK JSON"]
    end

    subgraph PostLogin["Resolución en Frontend"]
        A17 --> A23(["Navega a /pending-approval mostrando email y nombre en espera de habilitación"])
        A22 --> A24["AuthService guarda accessToken y currentUser únicamente en Signals en memoria (RAM)"]
        A24 --> A25(["Redirige a returnUrl o /dashboard"])
    end
```

---

### 3.2 Actividad 02: Renovación Silenciosa de Token, Rotación OWASP, Detección de Reuso y Logout

```mermaid
flowchart TD
    subgraph Trigger["Disparadores en Frontend Angular"]
        T1(["Caso A: Usuario recarga página (F5) y entra a ruta con authGuard"])
        T2(["Caso B: Petición API protegida recibe HTTP 401 en securityInterceptor"])
        T3(["Caso C: Usuario pulsa Cerrar Sesión (Logout)"])
    end

    subgraph RefreshMutex["Coordinación Single-Flight en AuthService"]
        T1 & T2 --> M1{"¿Existe refreshInFlight$ en curso?"}
        M1 -->|"Sí (peticiones paralelas)"| M2["Suscribe a la misma promesa compartida (shareReplay(1))"]
        M1 -->|"No"| M3["Crea refreshInFlight$: POST /api/auth/refresh {} con withCredentials=true + X-Requested-With"]
        M2 & M3 --> B1
    end

    subgraph BackendRotation["Backend Go: Rotación y Detección de Robo/Reuso (OWASP)"]
        B1{"AuthController.Refresh: ¿Existe cookie 'refresh_token'?"}
        B1 -->|"No"| B2["401 Unauthorized: 'Refresh token cookie missing'"]
        B1 -->|"Sí"| B3["Calcula tokenHash = SHA-256(rawRefreshToken) y busca en refresh_tokens"]
        B3 --> B4{"¿Registro existe en DB?"}
        B4 -->|"No"| B5["Limpia cookie refresh_token + 401 Unauthorized"]
        B4 -->|"Sí"| B6{"¿tokenRecord.IsActive() (revoked_at == nil y no expirado)?"}

        B6 -->|"No (Token revocado o vencido reutilizado)"| B7["ALERTA OWASP REUSE DETECTION: tokenRepo.RevokeAllUserTokens(userID) invalida todas las sesiones del usuario"]
        B7 --> B5

        B6 -->|"Sí"| B8["tokenRepo.RevokeToken(tokenHash): elimina token actual usado"]
        B8 --> B9{"userRepo.GetByID: ¿Usuario existe y status == ACTIVE?"}
        B9 -->|"No"| B10["Limpia cookie refresh_token + 403 Forbidden / 404 Not Found"]
        B9 -->|"Sí"| B11["Emite nuevo Access Token JWT (15m) + nuevo Refresh Token (SHA-256 en DB +7d)"]
        B11 --> B12["Set-Cookie nuevo refresh_token + 200 OK JSON"]
    end

    subgraph Outcome["Resolución de Sesión"]
        B2 & B5 & B10 --> F1(["AuthService.clearSession(): borra Signals en RAM y redirige a /login"])
        B12 --> F2(["Actualiza Signals en RAM; authGuard permite paso o handle401Error reintenta request original"])

        T3 --> L1["POST /api/auth/logout con withCredentials=true"]
        L1 --> L2["AuthController lee cookie refresh_token -> SHA-256 -> DELETE FROM refresh_tokens"]
        L2 --> L3["Set-Cookie vacía con Expires=Unix(0) + 200 OK"]
        L3 --> F1
    end
```

---

### 3.3 Actividad 03: Emisión de Bono (Anticipada Personal, Bono Libre y Venta en Puerta)

Incluye tanto el asistente de 4 pasos de escritorio (`DashboardComponent`) como el panel lateral móvil (`QuickSaleDrawerComponent`), control de idempotencia, `singleflight`, reintentos ante colisión y entrega digital por QR o WhatsApp.

```mermaid
flowchart TD
    subgraph UIEntry["1. Inicio y Preparación en Frontend"]
        E1(["Vendedor pulsa 'Emitir Bono' / Botón '+'"]) --> E2{"¿Ancho de pantalla <= 768px?"}
        E2 -->|"Sí (Móvil)"| E3["Abre QuickSaleDrawerComponent"]
        E2 -->|"No (Escritorio)"| E4["Abre Modal Wizard de 4 Pasos en DashboardComponent"]
        E3 & E4 --> E5["Genera idempotencyKey = crypto.randomUUID()"]
        E5 --> E6["Carga GET /api/prices (Caché 5m) y GET /api/quotas/seller/{id} para mostrar stock restante"]
        E6 --> E7["Vendedor selecciona: Tipo (SIMPLE | CON_COMIDA) y Origen (PERSONAL | LIBRE | PUERTA)"]
        E7 --> E8["Ingresa Comprador: Nombre, Apellido, Código País (+54 default / custom), Teléfono y Email opcional"]
        E8 --> E9{"Validación cliente: ¿Nombre, Apellido y Teléfono completos?"}
        E9 -->|"No"| E10["Muestra alerta de campos obligatorios"] --> E8
        E9 -->|"Sí"| E11["POST /api/tickets con Header Idempotency-Key y payload JSON"]
    end

    subgraph BackendValidation["2. Validación en Frontera, Idempotencia y Singleflight"]
        E11 --> V1["Middlewares: ValidateAntiCSRF + MaxBodySize(1MB) + FirebaseAuthMiddleware (Usuario ACTIVE)"]
        V1 --> V2{"CreateTicketRequest.Validate(): TrimSpace, idempotency <=128, phoneRegex 6..20 chars, email lowercase, enums válidos"}
        V2 -->|"Error"| V3(["400 Bad Request -> Muestra error en formulario"])
        V2 -->|"OK"| V4{"MemoryCache.Get('idempotency:' + sellerID + ':' + key)"}
        V4 -->|"Cache Hit (Reintento de red / Doble clic)"| V5["Retorna TicketResponse previo sin duplicar venta"]
        V4 -->|"Cache Miss"| V6["singleflight.Group.Do(cacheKey) serializa peticiones concurrentes con la misma key"]
        V6 --> V7["Verifica existencia de vendedor en UserRepository y obtiene precio activo en PriceRepository"]
        V7 --> V8["Genera publicToken criptográfico (32 bytes CSPRNG -> 64 hex chars)"]
    end

    subgraph BackendTx["3. Transacción Atómica con Reintentos (createTicketWithRetry: máx 3 intentos)"]
        V8 --> TX1["generateUnique4DigitCode: hasta 100 intentos CSPRNG (0000..9999) verificando Is4DigitCodeExists"]
        TX1 --> TX2["BEGIN TRANSACTION (sql.Tx)"]
        TX2 --> TX3["CreateBuyerTx: INSERT INTO buyers RETURNING id"]
        TX3 --> TX4{"¿SaleSource == ANTICIPADA?"}

        TX4 -->|"No (PUERTA)"| TX5["quotaSource = 'NO_APLICA', finalPricePaid = pricePaid (No consume cupo)"]
        TX4 -->|"Sí (ANTICIPADA)"| TX6["DeductPresaleQuotaTx: SELECT ... FROM seller_quotas WHERE seller_id=$1 FOR UPDATE"]
        TX6 --> TX7{"¿Existe fila en seller_quotas?"}
        TX7 -->|"No"| TX8["Lee default_quota_configs (id=1) e inicializa fila en seller_quotas"] --> TX9
        TX7 -->|"Sí"| TX9{"¿Fuente preferida == PERSONAL o LIBRE?"}

        TX9 -->|"PERSONAL"| TX10{"¿used_quota < assigned_quota?"}
        TX10 -->|"No"| TXERR409(["ROLLBACK -> 409 Conflict: Cuota personal agotada"])
        TX10 -->|"Sí"| TX11["UPDATE seller_quotas SET used_quota = used_quota + 1 | finalPricePaid = pricePaid"]

        TX9 -->|"LIBRE"| TX12{"¿used_free_quota < assigned_free_quota?"}
        TX12 -->|"No"| TXERR409B(["ROLLBACK -> 409 Conflict: Cuota libre agotada"])
        TX12 -->|"Sí"| TX13["UPDATE seller_quotas SET used_free_quota = used_free_quota + 1 | finalPricePaid = 0.00"]

        TX5 & TX11 & TX13 --> TX14["CreateTicketTx: INSERT INTO tickets (status='VENDIDO') RETURNING id, ticket_number"]
        TX14 --> TX15{"¿Error de constraint única SQL 23505 e intento < 3?"}
        TX15 -->|"Sí (Colisión concurrente)"| TX16["ROLLBACK y reintenta desde generación de código de 4 dígitos"] --> TX1
        TX15 -->|"No (Éxito)"| TX17["COMMIT TRANSACTION"]
    end

    subgraph PostCommit["4. Actualización de Caché y Entrega Digital"]
        TX17 --> C1["MemoryCache.InvalidatePrefix('tickets:list:') + MemoryCache.Set('idempotency:...', resp, 24h)"]
        C1 & V5 --> D1["200 OK -> Frontend regenera nueva idempotencyKey y notifica QuickSaleService.ticketCreated$"]
        D1 --> D2["Renderiza QR en cliente (librería qrcode, nivel M) apuntando a /tickets/public/{public_token}"]
        D2 --> D3(["Opciones post-venta: Escanear QR en pantalla | Copiar link | Enviar WhatsApp wa.me/549... | Autorizar Ingreso Ya"])
    end
```

---

### 3.4 Actividad 04: Consulta Pública del Bono Digital y Rate Limiting por IP

```mermaid
flowchart TD
    P1(["Comprador abre enlace /tickets/public/{token} desde WhatsApp o QR"]) --> P2["PublicTicketViewComponent extrae :token de la URL (Sin Guard de autenticación)"]
    P2 --> P3["ApiService.getPublicTicketRaw(token) -> GET /api/tickets/public/{token}"]
    P3 --> P4["Middlewares Globales: RequestLogger -> Recovery -> CORS -> SecurityHeaders -> MaxBodySize"]
    P4 --> P5["PublicTicketRateLimiter: identifica IP real del cliente y adquiere Mutex"]

    P5 --> P6{"¿Supera 10 peticiones en 1 minuto o IP bloqueada?"}
    P6 -->|"Sí"| P7["Backend responde 429 Too Many Requests con cabecera Retry-After (hasta 60s)"]
    P7 --> P8["Frontend activa estado amigable isRateLimited e inicia temporizador regresivo de 1s"]
    P8 --> P9{"¿Contador llega a 0?"}
    P9 -->|"Sí"| P3

    P6 -->|"No"| P10{"TicketService.GetPublicTicket: ¿Existe en MemoryCache ('ticket:public:' + token, TTL 15s)?"}
    P10 -->|"Cache Hit"| P14["Retorna DTO público desde RAM sin consultar PostgreSQL"]
    P10 -->|"Cache Miss"| P11["ticketRepo.GetByPublicToken: SQL JOIN buyers, users y LATERAL JOIN ticket_validations"]
    P11 --> P12{"¿Ticket existe en DB?"}
    P12 -->|"No"| P13(["404 Not Found -> Muestra pantalla 'Bono no encontrado o inactivo'"])
    P12 -->|"Sí"| P15["Construye TicketPublicResponse (oculta IDs internos y teléfono/email del comprador)"]
    P15 --> P16["Guarda en MemoryCache con TTL = 15 segundos"] --> P14

    P14 --> P17["Frontend actualiza título y etiquetas OpenGraph (og:title, og:description)"]
    P17 --> P18["Genera imagen QR de alta resiliencia (errorCorrectionLevel: 'H', 340px) con el four_digit_code"]
    P18 --> P19(["Muestra Bono Digital completo con estado actual, código de 4 cifras, botón Copiar Enlace e Imprimir"])
```

---

### 3.5 Actividad 05: Validación de Entrada en Puerta (QR Cámara, Código 4 Dígitos y Búsqueda)

```mermaid
flowchart TD
    subgraph Capture["1. Modos de Captura en ValidateEntryComponent (/validar-entrada)"]
        S0(["Operador autenticado (SELLER o ADMIN) ingresa a Validar Entrada"]) --> MODE{"Selecciona modo de operación"}

        MODE -->|"Modo 1: Código"| M_CODE["Ingresa dígitos en teclado numérico táctil"]
        M_CODE --> M_C4{"¿Longitud == 4 dígitos?"}
        M_C4 -->|"Sí (Auto-submit)"| REQ["Envía POST /api/tickets/validate {validation_type: 'ENTRADA', four_digit_code | public_token}"]

        MODE -->|"Modo 2: Escáner QR"| M_CAM["Solicita getUserMedia(facingMode: environment, 1280x720)"]
        M_CAM --> M_LOOP["Bucle requestAnimationFrame cada 90ms"]
        M_LOOP --> M_NAT{"¿BarcodeDetector nativo detecta QR?"}
        M_NAT -->|"Sí"| M_PARSE["Detiene cámara y extrae token de URL o código de 4 dígitos"]
        M_NAT -->|"No / No soportado"| M_JSQR[" Escala frame a Canvas <=640px y ejecuta jsQR(attemptBoth)"]
        M_JSQR -->|"QR detectado"| M_PARSE --> REQ
        M_JSQR -->|"Sin QR"| M_LOOP

        MODE -->|"Modo 3: Búsqueda"| M_SRCH["Carga GET /api/tickets y filtra en tiempo real por comprador y/o vendedor"]
        M_SRCH --> M_SEL["Operador selecciona bono de la lista"]
        M_SEL --> M_PRE{"Pre-chequeo rápido en cliente"}
        M_PRE -->|"ANULADO o ya USADO"| OVER_ERR_PRE["Dispara vibración error [100,50,100] y muestra Overlay inmediato"]
        M_PRE -->|"VENDIDO"| REQ
    end

    subgraph BackendVal["2. Validación Atómica en Backend (TicketService.ValidateTicket)"]
        REQ --> BV1["Middlewares: ValidateAntiCSRF + FirebaseAuthMiddleware (extrae operatorID)"]
        BV1 --> BV2{"ValidateTicketRequest.Validate(): ¿Token o código 4 dígitos válido y tipo == ENTRADA?"}
        BV2 -->|"No"| BV400["400 Bad Request"]
        BV2 -->|"Sí"| BV3["BEGIN TRANSACTION"]
        BV3 --> BV4["getTicketForValidationTx: SELECT ... FOR UPDATE OF t (por public_token o four_digit_code)"]
        BV4 --> BV5{"¿Ticket existe?"}
        BV5 -->|"No"| BV404["ROLLBACK -> 404 Not Found"]
        BV5 -->|"Sí"| BV6{"determineNextStatus(ticket, 'ENTRADA')"}

        BV6 -->|"status == ANULADO"| BV422["ROLLBACK -> 422 Unprocessable Entity (TICKET_ANNULLED)"]
        BV6 -->|"status == USADO_ENTRADA o USADO_COMIDA"| BV409["ROLLBACK -> 409 Conflict (Entrada ya utilizada)"]
        BV6 -->|"status == VENDIDO"| BV7["UpdateStatusConditionalTx: UPDATE tickets SET status='USADO_ENTRADA' WHERE id=$2 AND status='VENDIDO'"]
        BV7 --> BV8{"¿RowsAffected == 1?"}
        BV8 -->|"No (Colisión)"| BV409
        BV8 -->|"Sí"| BV9["RecordValidationTx: INSERT INTO ticket_validations (ENTRADA, operatorID)"]
        BV9 --> BV10["COMMIT TRANSACTION"]
        BV10 --> BV11["MemoryCache.Delete('ticket:public:' + token) + InvalidatePrefix('tickets:list:')"]
        BV11 --> BV12["Enriquece respuesta con nombre del operador y timestamp -> 200 OK"]
    end

    subgraph Feedback["3. Respuesta Háptica y Visual (Sin Toast global gracias a filtro '/validate' en Interceptor)"]
        BV12 --> OK_UI(["Vibración éxito (200ms) + Overlay VERDE: 'La entrada es válida' con tipo de bono y comprador"])
        BV400 & BV404 & BV422 & BV409 --> FB_CALL["findFallbackAndHandleError: consulta GET /api/tickets para enriquecer auditoría del bono"]
        FB_CALL --> ERR_KIND{"Clasificación de rechazo"}
        ERR_KIND -->|"Anulado (422)"| E_RED1(["Vibración [100,50,100] + Overlay ROJO: 'La entrada está anulada'"])
        ERR_KIND -->|"Ya usado (409)"| E_WARN(["Vibración [100,50,100] + Overlay AMARILLO: 'La entrada ya fue utilizada' + hora y operador previo"])
        ERR_KIND -->|"Inexistente (404/400)"| E_RED2(["Vibración [100,50,100] + Overlay ROJO: 'La entrada no es válida'"])
    end
```

---

### 3.6 Actividad 06: Validación de Entrega de Comida

```mermaid
flowchart TD
    F1(["Operador de buffet ingresa a /validar-comida"]) --> F2["Captura bono vía Teclado 4 dígitos, Escáner QR (BarcodeDetector / jsQR) o Búsqueda por nombre"]
    F2 --> F3["Envía POST /api/tickets/validate {validation_type: 'COMIDA', four_digit_code | public_token}"]
    F3 --> F4["Middlewares: ValidateAntiCSRF + FirebaseAuthMiddleware -> extrae operatorID"]
    F4 --> F5["BEGIN TRANSACTION + SELECT ... FOR UPDATE OF t"]
    F5 --> F6{"¿Existe el bono en PostgreSQL?"}

    F6 -->|"No"| F_NOTFOUND(["ROLLBACK -> 404 -> Vibración error + Overlay ROJO: 'La entrada no es válida'"])
    F6 -->|"Sí"| F7{"¿ticket.Status == ANULADO?"}

    F7 -->|"Sí"| F_ANN(["ROLLBACK -> 422 -> Vibración error + Overlay ROJO: 'La entrada está anulada'"])
    F7 -->|"No"| F8{"¿ticket.TicketType == CON_COMIDA?"}

    F8 -->|"No (Es SIMPLE)"| F_SIMPLE(["ROLLBACK -> 400 -> Fallback datos -> Overlay ROJO: 'El ticket no incluye comida'"])
    F8 -->|"Sí (Es CON_COMIDA)"| F9{"¿Cuál es ticket.Status actual?"}

    F9 -->|"VENDIDO (Sin ingreso en puerta)"| F_NOENTRY(["ROLLBACK -> 409 -> Fallback datos -> Overlay AMARILLO: 'Debe validar el ingreso'"])
    F9 -->|"USADO_COMIDA (Ya retiró antes)"| F_USED(["ROLLBACK -> 409 -> Fallback datos -> Overlay AMARILLO: 'La comida ya fue entregada' + operador y hora"])
    F9 -->|"USADO_ENTRADA"| F10["UpdateStatusConditionalTx: UPDATE tickets SET status='USADO_COMIDA' WHERE id=$2 AND status='USADO_ENTRADA'"]

    F10 --> F11{"¿RowsAffected == 1?"}
    F11 -->|"No"| F_USED
    F11 -->|"Sí"| F12["RecordValidationTx: INSERT INTO ticket_validations (COMIDA, prev='USADO_ENTRADA', new='USADO_COMIDA')"]
    F12 --> F13["COMMIT TRANSACTION"]
    F13 --> F14["MemoryCache.Delete('ticket:public:' + token) + InvalidatePrefix('tickets:list:')"]
    F14 --> F_OK(["200 OK -> Vibración doble [150,50,150] + Overlay VERDE: 'Bono validado para retirar comida'"])
```

---

### 3.7 Actividad 07: Listado, Filtrado Multicriterio y Anulación de Bono con Reintegro de Cupo

```mermaid
flowchart TD
    subgraph ListFilter["1. Consulta con Aislamiento por Rol y Filtrado Reactivo"]
        L1(["Usuario ingresa a /tickets (TicketListComponent)"]) --> L2["Solicita GET /api/tickets (y GET /api/users si es ADMIN)"]
        L2 --> L3{"TicketController.ListTickets: ¿caller.Role == ADMIN?"}
        L3 -->|"No (SELLER)"| L4["Fuerza sellerIDFilter = caller.ID (Un vendedor jamás puede leer bonos ajenos)"]
        L3 -->|"Sí (ADMIN)"| L5["Usa query param opcional ?seller_id=... o vacío (todos)"]
        L4 & L5 --> L6{"MemoryCache.Get('tickets:list:' + sellerIDFilter, TTL 3s)"}
        L6 -->|"Hit"| L8["Retorna listado a Angular"]
        L6 -->|"Miss"| L7["ticketRepo.ListTickets (SQL + reintento automático si error 26000 prepared statement) -> Set Cache 3s"] --> L8
        L8 --> L9["Signals computed filtran en RAM combinando: Estado + Tipo + Origen Venta + Vendedor + Texto (4 cifras, nro, comprador, vendedor, token)"]
        L9 --> L10["Recalcula totalFilteredCount y totalFilteredRevenue (excluyendo ANULADO)"]
    end

    subgraph AnnulFlow["2. Proceso Transaccional de Anulación y Devolución de Cupo"]
        L10 --> A1["Usuario pulsa 'Anular' sobre un bono en estado VENDIDO e ingresa motivo opcional"]
        A1 --> A2["POST /api/tickets/{id}/annul {reason}"]
        A2 --> A3["Middlewares: ValidateAntiCSRF + FirebaseAuthMiddleware -> extrae operatorID"]
        A3 --> A4["BEGIN TRANSACTION + ticketRepo.GetByIDTx(id) con FOR UPDATE OF t"]
        A4 --> A5{"¿Existe el ticket?"}
        A5 -->|"No"| A404(["ROLLBACK -> 404 Not Found"])
        A5 -->|"Sí"| A6{"¿ticket.Status == VENDIDO?"}
        A6 -->|"No (Ya ingresó o ya estaba anulado)"| A409(["ROLLBACK -> 409 Conflict: 'Only tickets with VENDIDO status can be annulled'"])
        A6 -->|"Sí"| A7["ticketRepo.UpdateStatusTx(id, 'ANULADO')"]
        A7 --> A8{"¿ticket.SaleSource == ANTICIPADA?"}
        A8 -->|"No (PUERTA)"| A11
        A8 -->|"Sí"| A9{"¿ticket.QuotaSource == PERSONAL o LIBRE?"}
        A9 -->|"PERSONAL"| A10A["RestoreQuotaTx: UPDATE seller_quotas SET used_quota = GREATEST(0, used_quota - 1) WHERE seller_id = $1"]
        A9 -->|"LIBRE"| A10B["RestoreQuotaTx: UPDATE seller_quotas SET used_free_quota = GREATEST(0, used_free_quota - 1) WHERE seller_id = $1"]
        A10A & A10B --> A11["RecordValidationTx: INSERT INTO ticket_validations (ANULACION, prev='VENDIDO', new='ANULADO', notes=reason)"]
        A11 --> A12["COMMIT TRANSACTION"]
        A12 --> A13["MemoryCache.Delete('ticket:public:' + token) + InvalidatePrefix('tickets:list:')"]
        A13 --> A14(["200 OK -> UI informa anulación exitosa, notifica cupo restituido y recarga listado"])
    end
```

---

### 3.8 Actividad 08: Administración de Usuarios, Aprobación y Control RBAC

```mermaid
flowchart TD
    U1(["Administrador navega a /admin/users"]) --> U2{"Frontend Guards: authGuard + adminGuard"}
    U2 -->|"No es ADMIN"| U3(["Redirige inmediatamente a /tickets"])
    U2 -->|"Es ADMIN"| U4["Carga GET /api/users (Protegido por FirebaseAuthMiddleware + RequireRole(ADMIN))"]
    U4 --> U5["Muestra tabla de usuarios (Nombre, Email, Rol, Estado: PENDING / ACTIVE / DISABLED)"]

    U5 --> ACT{"Acción ejecutada por el Administrador"}

    ACT -->|"Activar / Deshabilitar cuenta"| S1["PUT /api/users/{id}/status {status: 'ACTIVE' | 'DISABLED'}"]
    S1 --> S2{"Middlewares: ValidateAntiCSRF + FirebaseAuth + RequireRole(ADMIN) + DTO Validate()"}
    S2 -->|"Falla"| SERR(["Responde 400 / 401 / 403"])
    S2 -->|"OK"| S3{"Regla de Seguridad AuthService: ¿targetID == currentAdmin.ID?"}
    S3 -->|"Sí"| SELF1(["403 Forbidden: 'Administrators cannot change their own account status'"])
    S3 -->|"No"| S4["userRepo.GetByID(id) -> UPDATE users SET status = $4, updated_at = NOW()"]
    S4 --> S5(["200 OK -> Si pasó a ACTIVE puede operar; si pasó a DISABLED sus tokens quedan bloqueados al instante"])

    ACT -->|"Cambiar Rol (SELLER <-> ADMIN)"| R1["PUT /api/users/{id}/role {role: 'ADMIN' | 'SELLER'}"]
    R1 --> R2{"Middlewares: ValidateAntiCSRF + FirebaseAuth + RequireRole(ADMIN) + DTO Validate()"}
    R2 -->|"Falla"| SERR
    R2 -->|"OK"| R3{"Regla de Seguridad AuthService: ¿targetID == currentAdmin.ID?"}
    R3 -->|"Sí"| SELF2(["403 Forbidden: 'Administrators cannot change their own role'"])
    R3 -->|"No"| R4["userRepo.GetByID(id) -> UPDATE users SET role = $3, updated_at = NOW()"]
    R4 --> R5(["200 OK -> Actualiza permisos RBAC del usuario en base de datos"])
```

---

### 3.9 Actividad 09: Administración de Cupos (Personales, Libres, Por Defecto) y Auditoría

```mermaid
flowchart TD
    Q1(["Administrador en /admin/users (Sección Gestión de Cupos)"]) --> Q2["GET /api/admin/quotas/overview"]
    Q2 --> Q3["QuotaService agrega: default_quota_configs + sumatoria libre global + detalle por vendedor + vendedores agotados"]
    Q3 --> Q4{"Operación de configuración seleccionada"}

    Q4 -->|"1. Cupo Personal Individual"| P1["PUT /api/quotas {quota_type: 'PERSONAL', seller_id, assigned_quota >= 0}"]
    P1 --> P2["BEGIN TX -> SELECT assigned_quota, used_quota FROM seller_quotas WHERE seller_id=$1 FOR UPDATE"]
    P2 --> P3{"¿assigned_quota < used_quota?"}
    P3 -->|"Sí"| QERR(["ROLLBACK -> 400 Bad Request: No se puede asignar menos de lo ya consumido"])
    P3 -->|"No"| P4["INSERT o UPDATE seller_quotas.assigned_quota"]
    P4 --> AUDIT1["INSERT INTO quota_audit_logs (admin_id, seller_id, 'PERSONAL', prev, new) -> COMMIT"]

    Q4 -->|"2. Cupo Libre Individual"| F1["PUT /api/quotas {quota_type: 'FREE', seller_id, assigned_quota >= 0}"]
    F1 --> F2["BEGIN TX -> SELECT assigned_free_quota, used_free_quota FROM seller_quotas WHERE seller_id=$1 FOR UPDATE"]
    F2 --> F3{"¿assigned_quota < used_free_quota?"}
    F3 -->|"Sí"| QERR
    F3 -->|"No"| F4["INSERT o UPDATE seller_quotas.assigned_free_quota"]
    F4 --> AUDIT2["INSERT INTO quota_audit_logs (admin_id, seller_id, 'FREE', prev, new) -> COMMIT"]

    Q4 -->|"3. Cupo Personal Global / Default"| GP1["PUT /api/admin/quotas/config {default_personal_quota} o PUT /api/quotas {PERSONAL, sin seller_id}"]
    GP1 --> GP2["BEGIN TX -> SELECT MAX(used_quota) FROM seller_quotas"]
    GP2 --> GP3{"¿assigned < MAX(used_quota)?"}
    GP3 -->|"Sí"| QERR
    GP3 -->|"No"| GP4["UPSERT default_quota_configs (id=1) + UPSERT masivo en seller_quotas para todos los ADMIN y SELLER"]
    GP4 --> AUDIT3["INSERT INTO quota_audit_logs (admin_id, seller_id=NULL, 'PERSONAL', 0, new) -> COMMIT"]

    Q4 -->|"4. Cupo Libre Global / Default"| GF1["PUT /api/admin/quotas/config {default_free_quota} o PUT /api/quotas {FREE, sin seller_id}"]
    GF1 --> GF2["BEGIN TX -> SELECT MAX(used_free_quota) FROM seller_quotas"]
    GF2 --> GF3{"¿assigned < MAX(used_free_quota)?"}
    GF3 -->|"Sí"| QERR
    GF3 -->|"No"| GF4["UPSERT default_quota_configs (id=1) + UPSERT masivo assigned_free_quota para todos los ADMIN y SELLER"]
    GF4 --> AUDIT4["INSERT INTO quota_audit_logs (admin_id, seller_id=NULL, 'FREE', 0, new) -> COMMIT"]

    AUDIT1 & AUDIT2 & AUDIT3 & AUDIT4 --> QDONE(["200 OK -> Recarga resumen de cupos y actualiza indicadores de agotamiento"])
```

---

### 3.10 Actividad 10: Configuración de Precios Vigentes y Analíticas del Dashboard

```mermaid
flowchart TD
    subgraph Analytics["1. Carga y Cálculo Reactivo de Analíticas en DashboardComponent"]
        D1(["Usuario autenticado ingresa a /dashboard"]) --> D2["Carga GET /api/prices (Caché 5m)"]
        D2 --> D3{"¿Usuario es ADMIN?"}
        D3 -->|"Sí"| D4["Carga GET /api/users + GET /api/tickets (Todos los bonos del evento)"]
        D3 -->|"No (SELLER)"| D5["Carga GET /api/tickets?seller_id={ownID} (Forzado también en Backend)"]
        D4 & D5 --> D6["Signal filteredTickets aplica filtro de vendedor seleccionado ('ALL' o UUID específico)"]
        D6 --> D7["Signal stats calcula en tiempo real: Recaudación Total, Emitidos, Simple vs Con Comida, Anticipada vs Puerta (% volumen y % ingresos), Ticket Promedio, Ingresos Validados, Comidas Entregadas/Pendientes y Anulados"]
        D7 --> D8["Signal sellerRanking agrupa ventas no anuladas por vendedor y ordena por Recaudación DESC, Cantidad DESC"]
    end

    subgraph PriceConfig["2. Actualización de Precios Vigentes (Solo ADMIN)"]
        D8 --> PR1["Admin modifica inputs numéricos de Bono Simple y Bono Con Comida y pulsa 'Guardar Precios'"]
        PR1 --> PR2["Ejecuta secuencialmente PUT /api/prices {SIMPLE} y PUT /api/prices {CON_COMIDA}"]
        PR2 --> PR3["Middlewares: ValidateAntiCSRF + FirebaseAuth + RequireRole(ADMIN)"]
        PR3 --> PR4{"UpdateTicketPriceRequest.Validate(): ¿Tipo válido y price >= 0?"}
        PR4 -->|"No"| PRERR(["400 Bad Request -> Muestra error"])
        PR4 -->|"Sí"| PR5["TicketService verifica nuevamente admin.Role == ADMIN en DB"]
        PR5 --> PR6["priceRepo.SetActivePrice: BEGIN TX -> DELETE FROM ticket_prices WHERE ticket_type=$1 -> INSERT nuevo precio activo -> COMMIT"]
        PR6 --> PR7["MemoryCache.Delete('prices:active') invalida caché inmediatamente"]
        PR7 --> PR8(["200 OK -> Nuevas ventas toman el nuevo precio; tickets históricos conservan su price_paid inmutable"])
    end
```

---

### 3.11 Actividad 11: Pipeline CI/CD, Testing Automatizado y Escaneo DevSecOps

```mermaid
flowchart TD
    G1(["Evento Git: push / pull_request en develop, testing o main"]) --> CI_PAR["Ejecución paralela Stage 1 (CI)"]

    subgraph Stage1CI["Stage 1: Integración Continua"]
        CI_PAR --> J1["Job ci-secrets: Escaneo de historial completo con Gitleaks"]
        CI_PAR --> J2["Job ci-backend: Go 1.25 build + Unit Tests con cobertura atómica (>= 60% obligatorio) + Fuzzing JWT (15s)"]
        CI_PAR --> J3["Job ci-frontend: Node 22 + pnpm 9 install --frozen-lockfile + ng build prod + Karma ChromeHeadless"]
        J1 & J2 & J3 --> GATE{"Job ci-gate: ¿Los 3 jobs pasaron con éxito?"}
    end

    GATE -->|"No"| FAIL(["Bloquea PR / Aborta Pipeline"])
    GATE -->|"Sí"| BRCHK{"¿Rama destino es 'testing' o 'main'?"}
    BRCHK -->|"No (es develop)"| END_CI(["Finaliza ejecución exitosamente tras validar CI"])

    subgraph StageCD["Stages 2 a 5: Despliegue Continuo (TESTING / PROD)"]
        BRCHK -->|"Sí"| ENVSET["Stage 2 (cd-setup): Define ambiente TESTING (sufijo 'testing') o PROD (sufijo 'prod')"]
        ENVSET --> DOCKER["Stage 3 (build-push-backend): Docker Buildx compila backend multi-stage y publica en Docker Hub"]
        DOCKER --> CRDEP["Stage 4 (cd-deploy-backend): Autentica GCP Workload Identity y despliega en Cloud Run obteniendo service_url"]
        CRDEP --> CFDEP["Stage 5 (cd-deploy-frontend): envsubst inyecta service_url en src/assets/env.js -> ng build -> Despliega en Cloudflare Pages"]
    end

    CFDEP --> ISTEST{"¿Ambiente desplegado == TESTING?"}
    ISTEST -->|"No (PROD)"| DONE_PROD(["Despliegue Productivo Completado"])

    subgraph Stage6Sec["Stage 6: Escaneo Automatizado de Seguridad (Solo TESTING)"]
        ISTEST -->|"Sí"| SAST["1. SAST: gosec ./... (Falla pipeline si detecta vulnerabilidades HIGH -> sast_report.json)"]
        SAST --> SCA["2. SCA: govulncheck ./... (Analiza CVEs en dependencias Go -> sca_report.txt)"]
        SCA --> DAST["3. DAST: Genera OpenAPI con swag init + OWASP ZAP API Scan contra Cloud Run -> zap_report.html"]
        DAST --> ART(["Publica reportes SAST, SCA y DAST como artefactos de GitHub Actions"])
    end
```

---

## 4. Matrices Técnicas de Referencia Rápida

### 4.1 Matriz de la Caché Integrada en Memoria (`internal/cache/cache.go`)

| Prefijo / Clave | Estructura Almacenada | TTL | Concurrencia Adicional | Escrita en | Invalidada en |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `idempotency:{sellerID}:{key}` | `*dto.TicketResponse` | `24h` | `singleflight.Group` (`reqGroup.Do`) | `TicketService.CreateTicket` | Expiración natural TTL + GC `30s` |
| `ticket:public:{publicToken}` | `*dto.TicketPublicResponse` | `15s` | `sync.RWMutex` (`RLock` / `Lock`) | `TicketService.GetPublicTicket` | `Delete` en `ValidateTicket` y `AnnulTicket` |
| `tickets:list:{sellerID}` | `[]*dto.TicketResponse` | `3s` | `sync.RWMutex` (`RLock` / `Lock`) | `TicketService.ListTickets` | `InvalidatePrefix("tickets:list:")` en `CreateTicket`, `ValidateTicket` y `AnnulTicket` |
| `prices:active` | `[]*dto.TicketPriceResponse` | `5m` | `sync.RWMutex` (`RLock` / `Lock`) | `TicketService.GetActivePrices` | `Delete("prices:active")` en `UpdatePrice` |

---

### 4.2 Matriz de Middlewares, Interceptors y Guards

| Capa | Componente | Alcance | Regla / Validación Aplicada | Respuesta ante Fallo |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | `guestGuard` | `/login` | Si hay sesión activa o silent refresh exitoso, impide ver login | Redirección a `/dashboard` |
| **Frontend** | `authGuard` | Rutas internas | Verifica `isAuthenticated()` en Signals o ejecuta `POST /api/auth/refresh` | Redirección a `/login?returnUrl=...` |
| **Frontend** | `adminGuard` | `/admin/users` | Verifica `currentUser()?.role === 'ADMIN'` | Redirección a `/tickets` |
| **Frontend** | `securityInterceptor` | Todo `HttpClient` | Verifica conexión online, inyecta `X-Requested-With`, `nosniff`, `Bearer`, `withCredentials`, `retry(1)` y cola `401` | Toast de error / Refresh automático |
| **Nginx** | `nginx.conf` | Contenedor `:80` | Inyecta CSP, HSTS, `nosniff`, `X-XSS-Protection`, `Referrer-Policy`, Gzip y proxy `/api/` | `50x.html` / Bloqueo CSP navegador |
| **Backend (1)** | `RequestLogger` | Global | Sanitiza `\n` y `\r` del path y registra método, ruta, código HTTP y tiempo | N/A (Observabilidad) |
| **Backend (2)** | `Recovery` | Global | Intercepta `panic` en tiempo de ejecución | `500 Internal Server Error` JSON |
| **Backend (3)** | `ValidateAntiCSRF` | Global (`POST/PUT/DELETE/PATCH`) | Exige presencia de cabecera `X-Requested-With` | `403 Forbidden` |
| **Backend (4)** | `CORS` | Global | Valida `Origin` contra `ALLOWED_ORIGINS` y `*.pages.dev`, soporta credenciales | Sin cabeceras CORS / `204` en `OPTIONS` |
| **Backend (5)** | `SecurityHeaders` | Global | Aplica CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, `COOP` | Protección en cliente |
| **Backend (6)** | `MaxBodySize` | Global | Limita payload entrante a `1 MB` (`1 << 20` bytes) | Error al decodificar body (`400`) |
| **Backend (Ruta)** | `PublicTicketRateLimiter` | `GET /api/tickets/public/{token}` | Máx `10` peticiones cada `1 min` por IP; bloqueo de `60s` + GC cada `2m` | `429 Too Many Requests` + `Retry-After` |
| **Backend (Ruta)** | `FirebaseAuthMiddleware` | Rutas protegidas `/api/*` | Valida JWT HS256 -> Fallback Firebase Token -> Fallback `X-User-ID`; exige usuario `ACTIVE` | `401 Unauthorized` / `403 Forbidden` |
| **Backend (Ruta)** | `RequireRole(ADMIN)` | Rutas administrativas | Exige `user.Role == ADMIN` en contexto HTTP | `403 Forbidden` |

---

### 4.3 Matriz de Validaciones, Criptografía y Concurrencia en Base de Datos

| Dominio | Validación en DTO / Servicio | Mecanismo Criptográfico / Concurrencia | Garantía en PostgreSQL |
| :--- | :--- | :--- | :--- |
| **Sesiones y Tokens** | `id_token` no vacío; usuario `ACTIVE`; prohibido auto-cambio de rol o estado por Admin | Access JWT `HS256` (`15m`); Refresh Token `32B` `crypto/rand` almacenado como `SHA-256`; rotación en cada uso + `RevokeAllUserTokens` ante reuso | `UNIQUE(token_hash)`, `FK ON DELETE CASCADE` |
| **Emisión de Bonos** | `first_name`, `last_name` obligatorios; `phone` regex `^[0-9+\-\s()]{6,20}$`; `idempotency_key <= 128`; enums estrictos | `public_token` `32B` `crypto/rand` hex; `four_digit_code` `crypto/rand` (`0000-9999`, 100 intentos); `singleflight` + hasta 3 reintentos TX ante error `23505` | `UNIQUE(public_token)`, `GENERATED ALWAYS AS IDENTITY(ticket_number)`, índice parcial único `idx_active_tickets_4digit_code` |
| **Control de Cupos** | `assigned_quota >= 0`; prohibido reducir por debajo de `used_quota` o `MAX(used_quota)` | Bloqueo pesimista `SELECT ... FOR UPDATE` sobre `seller_quotas` dentro de la misma transacción de venta o ajuste | `CHECK (used_quota <= assigned_quota)`, trazabilidad en `quota_audit_logs` |
| **Validación Puerta / Comida** | `public_token` o `four_digit_code` (`^[0-9]{4}$`); `ENTRADA` o `COMIDA`; `COMIDA` exige `CON_COMIDA` y `USADO_ENTRADA` previo | `SELECT ... FOR UPDATE OF t` + actualización condicional `UPDATE tickets SET status=$1 WHERE id=$2 AND status=$3` (`RowsAffected == 1`) | Cero condiciones de carrera (`0` dobles lecturas válidas); historial en `ticket_validations` |
| **Anulación de Bonos** | `ticketID` requerido; solo permitido desde estado `VENDIDO` | `SELECT ... FOR UPDATE OF t` + reintegro atómico `GREATEST(0, used - 1)` si `ANTICIPADA` | Consistencia exacta entre `tickets`, `seller_quotas` y `ticket_validations` |
