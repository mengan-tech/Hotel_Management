# Hotel Management System
A web application for a small hotel: guests search free rooms by date and book online, easy to use for new guests, receptioonists handle check-in and check-out.

## Screenshots
![a home page of hotel management system](docs/screenshots/Home_page.png)
![a login page of our hotel](docs/screenshots/login.png)
![Create account if you don't have one](docs/screenshots/sign_up.png)
![Details of a room and booking](docs/screenshots/bookingRoom.png)


## Architecture:
- M1 (Frontend prototype): **the Vue app talks to a mock api made with json-server: web (HTTP/JSON) -> json-server (service) -> db.json acts as a database for a time being**

- M2 (Backend): **The api exists but the SPA still use the mock (we not yet integrate between frontend and backend). The api (request something) that open on port 3000 and it goes through the prisma which is the data access layer. This layer will fetch data from the PostgreSQL on a port 3001.**

## Run it locally
### 1. Database 
```bash
docker compose up -d
docker compose ps
```

### 2. API -> http://localhost:3000/api/docs
```bash
cd api
npm install # if running this for the first time
cp .env.example .env
npx prisma migrate dev
npm run db:seed
npm run start:dev
```

### 3. Web -> http://localhost:5173
```bash
cd web
npm install # run this for the first time
npm run mock # run this now cause not yet integrate
npm run dev
```

## Frontend structure:
web/src/:
 - views: one page per route (Home, Rooms, Room detail, My bookings, Login, Register, Not found)
 - components: reusable UI
 - services: code that use API to fetch data from json.
 - stores: Pinia stores (auth = logged-in user)
 - router: routes and the route gurard
 - types: create interface of each entity
 - utils: validation rules



## Backend structure:
 api/:
 - main.ts: bootstraps app: global, CORS, Swagger at /api/docs
 - app.module.ts: is a root module that has a `ConfigModule`, `PrismaModule` and the four feature modules
 - prisma: `PrismaModule` and `PrismaService`
 - common: The shared code has `PaginationQueryDto` and `PrismaExceptionFilter`
 - room-types: room type CRUD + availability search
 - rooms: Room CRUD with type/status
 - bookings: booking CRUD
 - users: Read-only user, passwordHash

## Request lifecycle
Http request:
 - mi



## Environment variables

| Name | Purpose | Example |
|---|---|---|
| DATABASE_URL | PostgreSQL connection string | postgresql://hotel:hotel@127.0.0.1:5432/hotel?schema=public |
| PORT | API port | 3000 |
| CORS_ORIGIN | Allowed browser origin | http://localhost:5173 |

## Test accounts (seeded)
| Role| Email| Password|
|---|---|---|
| Guest| mengan@example.com|Password123! |
| Receptionist|reception@example.com | Password123! |

## API documentation
Swagger UI at http://localhost:3000/api/docs · contract in docs/api.md · ERD in docs/erd.md

## Tests
'cd api && npm test' · 'npm run test:e2e'

## Project Documents:
- PROPOSAL.md: problems, roles, user stories, MVP scope
- MILESTONES.md: answers per milestone
- AI_LOG.md: use AI and explanation
- docs/wireframes: draw the wireframe
