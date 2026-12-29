import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

type Where = Record<string, unknown>;

// Booking 5 belongs to user 2. User 1 is "Han Mengan" (GUEST).
const booking5 = {
  id: 5,
  userId: 2,
  status: 'CONFIRMED',
  checkIn: new Date('2027-06-10T00:00:00Z'),
  checkOut: new Date('2027-06-12T00:00:00Z'),
  totalUsd: 90,
  totalKhr: 369000,
  items: [],
  invoice: null,
};

function fakePrisma() {
  const seen: { bookingWhere?: Where } = {};
  const list = () => Promise.resolve([]);
  const zero = () => Promise.resolve(0);
  return {
    seen,
    roomType: { findMany: list, count: zero },
    room: { findMany: list, count: zero },
    user: { findMany: list, count: zero },
    booking: {
      findMany: ({ where }: { where: Where }) => {
        seen.bookingWhere = where;
        return Promise.resolve([]);
      },
      count: zero,
      findUnique: ({ where }: { where: { id: number } }) =>
        Promise.resolve(where.id === 5 ? booking5 : null),
    },
  };
}

describe('Guards, roles and ownership (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: ReturnType<typeof fakePrisma>;
  const cookie: Record<'guest' | 'reception' | 'manager', string> = {
    guest: '',
    reception: '',
    manager: '',
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
    prisma = fakePrisma();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();

    // Make real signed tokens, like /auth/login does
    const jwt = app.get(JwtService);
    cookie.guest = `hms_token=${await jwt.signAsync({ sub: 1, role: 'GUEST' })}`;
    cookie.reception = `hms_token=${await jwt.signAsync({ sub: 2, role: 'RECEPTIONIST' })}`;
    cookie.manager = `hms_token=${await jwt.signAsync({ sub: 3, role: 'MANAGER' })}`;
  });
  afterAll(async () => app.close());

  const http = () => request(app.getHttpServer());
  const message = (res: request.Response) =>
    (res.body as { message: string }).message;

  it('public routes work without login', async () => {
    await http().get('/').expect(200);
    await http().get('/room-types').expect(200);
  });

  it('everything else needs a login -> 401', async () => {
    await http().get('/rooms').expect(401);
    await http().get('/bookings').expect(401);
    await http().post('/room-types').send({}).expect(401);
  });

  it('wrong role -> 403', async () => {
    await http().get('/rooms').set('Cookie', cookie.guest).expect(403);
    await http()
      .post('/room-types')
      .set('Cookie', cookie.reception)
      .send({})
      .expect(403);
    await http().get('/users').set('Cookie', cookie.reception).expect(403);
    await http().delete('/bookings/5').set('Cookie', cookie.guest).expect(403);
  });

  it('right role -> allowed', async () => {
    await http().get('/rooms').set('Cookie', cookie.reception).expect(200);
    await http().get('/users').set('Cookie', cookie.manager).expect(200);
  });

  it('a guest only lists their OWN bookings, even with ?userId=2', async () => {
    await http()
      .get('/bookings?userId=2')
      .set('Cookie', cookie.guest)
      .expect(200);
    expect(prisma.seen.bookingWhere).toMatchObject({ userId: 1 });

    await http()
      .get('/bookings?userId=2')
      .set('Cookie', cookie.reception)
      .expect(200);
    expect(prisma.seen.bookingWhere).toMatchObject({ userId: 2 }); // staff may filter
  });

  it("a guest cannot open someone else's booking -> 403; staff can", async () => {
    const res = await http()
      .get('/bookings/5')
      .set('Cookie', cookie.guest)
      .expect(403);
    expect(message(res)).toBe('This is not your booking');
    await http().get('/bookings/5').set('Cookie', cookie.reception).expect(200);
  });

  it("IDOR fix: a guest cannot book in another user's name -> 400", async () => {
    const res = await http()
      .post('/bookings')
      .set('Cookie', cookie.guest)
      .send({
        userId: 2,
        checkIn: '2027-06-10',
        checkOut: '2027-06-12',
        guests: 2,
        items: [{ roomTypeId: 1, quantity: 1 }],
      })
      .expect(400);
    expect(message(res)).toContain('Guests book for themselves');
  });

  it('check-in in the past -> 400', async () => {
    const res = await http()
      .post('/bookings')
      .set('Cookie', cookie.guest)
      .send({
        checkIn: '2020-01-01',
        checkOut: '2020-01-03',
        guests: 1,
        items: [{ roomTypeId: 1, quantity: 1 }],
      })
      .expect(400);
    expect(message(res)).toBe('checkIn cannot be in the past');
  });

  it('a guest may only cancel, not check in -> 403', async () => {
    const owner = `hms_token=${await app.get(JwtService).signAsync({ sub: 2, role: 'GUEST' })}`;
    const res = await http()
      .patch('/bookings/5')
      .set('Cookie', owner)
      .send({ status: 'CHECKED_IN' })
      .expect(403);
    expect(message(res)).toBe('Guests can only cancel a booking');
  });
});
