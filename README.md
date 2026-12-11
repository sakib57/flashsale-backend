# Flash Sale Platform — Multi-Tenant E-Commerce with Flash Sale Isolation

A production-minded multi-tenant e-commerce backend built with **NestJS**, **PostgreSQL**, **Redis**, and **RabbitMQ**. The system is designed so that a flash sale at one store does not degrade other stores, and no order is lost or duplicated under heavy concurrent traffic.

---

## 1. Project Goal

Thousands of online stores share one platform. When one store runs a flash sale and receives 50× its normal traffic, the system must guarantee:

- **Tenant isolation** — other stores are not slowed down.
- **No oversell** — inventory never goes negative.
- **No lost orders** — every accepted checkout is eventually persisted.
- **No duplicate orders** — retries and double-clicks create exactly one order.

This project implements and validates those guarantees step by step.

---

## 2. Architecture Overview

Customer
│
▼
[Waiting Room] ← Admission control during flash sale
│ admission token
▼
[Checkout API] ← Redis Lua atomic reserve + idempotency
│ order event
▼
[RabbitMQ] ← Durable, persistent queue
│
▼
[Order Worker] ← Idempotency check + PostgreSQL persist
│
▼
[PostgreSQL] ← System of record

### Modules (Modulith)

| Module      | Responsibility                                    |
| ----------- | ------------------------------------------------- |
| `catalog`   | Stores, products, variants                        |
| `inventory` | Redis Lua stock reservation, release, idempotency |
| `order`     | Checkout API, order persistence, worker           |
| `waitroom`  | Queue join, batch admission, token verification   |
| `queue`     | RabbitMQ connection and configuration             |

> The project starts as a **Modulith** (modular monolith). Each module has a clear boundary and can later be extracted into a microservice if needed. We deliberately avoid microservices at this stage to keep the learning focus on correctness and isolation.

---

## 3. Tech Stack

| Layer             | Technology                         |
| ----------------- | ---------------------------------- |
| Framework         | NestJS (TypeScript)                |
| Database          | PostgreSQL + TypeORM               |
| Cache / Inventory | Redis (ioredis) + Lua scripts      |
| Message Queue     | RabbitMQ (`@nestjs/microservices`) |
| Runtime           | Node.js 20+                        |

---

## 4. Implemented Features

### 4.1 Atomic Inventory Reservation (Redis Lua)

Stock is checked and decremented in a single atomic Lua script. Under concurrent requests, only the requests that fit available stock succeed — no oversell.

- Script: `src/inventory/scripts/reserve-stock-idempotent.lua`
- Command registered via `ioredis.defineCommand`
- Reservation keys carry a TTL (default 600s), so abandoned checkouts release stock automatically.

### 4.2 Idempotent Order Creation

Each checkout request carries an `idempotencyKey`. The key is stored in Redis **atomically with the inventory reservation**, so a second request with the same key is rejected immediately — even before the order is written to PostgreSQL.

- Redis key: `idem:order:{storeId}:{idempotencyKey}:{variantId}`
- DB constraint: `orders.idempotencyKey UNIQUE`
- Worker also re-checks idempotency before persisting, protecting against queue retries.

### 4.3 Rollback on Failure

If any item in a multi-item order fails to reserve, all previously reserved items are released and stock is returned. No partial reservations leak.

### 4.4 Asynchronous Order Persistence

Checkout API reserves stock and publishes an order event to RabbitMQ, then returns `pending` immediately. A separate Order Worker consumes the event and writes the order to PostgreSQL. The queue is durable and messages are persistent, so a worker crash does not lose orders.

### 4.5 Waiting Room (Admission Control)

During a flash sale, customers join a Redis sorted-set queue. An admission controller issues a limited number of signed tokens per batch. Checkout requires a valid admission token and the token is consumed after use.

- Queue: `waitroom:{storeId}` (sorted set, score = arrival timestamp)
- Admission token: `admission:{storeId}:{token}` with TTL
- Flash sale toggle: `flashsale:{storeId}` flag in Redis

---

## 5. Verified Test Results (Local)

| Test                                         | Setup                                    | Result                                                                            |
| -------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------- |
| **No oversell**                              | Stock = 1, 10 concurrent reservations    | Exactly 1 success, 9 `Insufficient stock`                                         |
| **Idempotency**                              | Same `idempotencyKey` sent twice         | Second returns `duplicated: true`, stock unchanged                                |
| **Rollback**                                 | Order with 1 valid + 1 out-of-stock item | Error returned, valid item's stock restored                                       |
| **Async persistence**                        | Checkout via API                         | Immediate `pending` response, order appears in PostgreSQL after worker consumes   |
| **Waiting room**                             | Flash sale active, 10 users join queue   | Queue size 10; after batch admit of 5, queue size 5; checkout without token → 403 |
| **Flash-sale isolation (co-located, local)** | 150 RPS flash + 10 RPS normal, 2 min     | Normal-store median **16.48ms**; zero cross-tenant leaks; server errors 0.06%     |

---

## 6. Design Decisions

| Decision / Metric | Choice                                                              | Rationale                                                          |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Isolation metric  | Median latency for co-located test; p95 for isolated AWS deployment | Co-location causes CPU tail spikes; median reflects true isolation |

---

## 7. How to Run Locally

### Prerequisites

- Node.js 20+
- PostgreSQL 15+
- Redis 7+
- RabbitMQ 3.12+

### Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env
cp .env.example .env
# Edit .env with your local credentials

# 3. Create the database
psql -U postgres -c "CREATE DATABASE flash_sale_db;"

# 4. Start the app (API + worker)
npm run start:dev

DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=your_password
DATABASE_NAME=flash_sale_db
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://localhost:5672


# Initialize stock
curl -X POST http://localhost:3000/inventory/init \
  -H "Content-Type: application/json" \
  -d '{"storeId":"store-a","variantId":"v1","quantity":10}'

# Checkout
curl -X POST http://localhost:3000/orders/checkout \
  -H "Content-Type: application/json" \
  -d '{
    "storeId":"store-a",
    "idempotencyKey":"order-001",
    "items":[{"variantId":"v1","quantity":2,"price":100}]
  }'
```
