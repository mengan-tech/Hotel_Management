import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import bcrypt from 'bcryptjs';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

type FakeUser = {
  id: number;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: string;
  createdAt: Date;
};

function fakePrisma() {
  const users: FakeUser[] = [
    {
      id: 1,
      name: 'Han Mengan',
      email: 'mengan@example.com',
      phone: '070712323',
      passwordHash: bcrypt.hashSync('Password123!', 10),
      role: 'GUEST',
      createdAt: new Date(),
    },
  ];
  const pick = (u: FakeUser, select?: Record<string, boolean>) =>
    select
      ? Object.fromEntries(
          Object.keys(select).map((k) => [k, u[k as keyof FakeUser]]),
        )
      : u;
  return {
    user: {
      findUnique: ({
        where,
        select,
      }: {
        where: { id?: number; email?: string };
        select?: Record<string, boolean>;
      }) => {
        const u = users.find((x) =>
          where.id ? x.id === where.id : x.email === where.email,
        );
        return Promise.resolve(u ? pick(u, select) : null);
      },
      create: ({
        data,
        select,
      }: {
        data: Omit<FakeUser, 'id' | 'createdAt'>;
        select?: Record<string, boolean>;
      }) => {
        const u = { ...data, id: users.length + 1, createdAt: new Date() };
        users.push(u);
        return Promise.resolve(pick(u, select));
      },
    },
  };
}

async function makeApp(): Promise<INestApplication<App>> {
  process.env.JWT_SECRET = 'test-secret-0123456789abcdef0123456789abcdef';
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(fakePrisma())
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  // same setup as main.ts
  app.use(helmet());
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
  return app;
}

// supertest types the JSON body as `any`; this gives it a shape
type ErrorBody = { statusCode: number; message: string | string[] };
const errorOf = (res: request.Response) => res.body as ErrorBody;

const cookieOf = (res: request.Response) => {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).find((c) => c.startsWith('hms_token=')) ?? '';
};

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  beforeAll(async () => (app = await makeApp()));
  afterAll(async () => app.close());

  it('register: 201, logs in with an httpOnly SameSite cookie, never returns the hash', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'New Guest',
        email: ' New@Example.com ',
        phone: '012 345 678',
        password: 'longpassword',
      })
      .expect(201);
    expect(res.body).toMatchObject({
      email: 'new@example.com',
      phone: '012345678',
      role: 'GUEST',
    });
    expect(res.body).not.toHaveProperty('passwordHash');
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('register: cannot choose a role (400)', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Evil',
        email: 'evil@example.com',
        phone: '012345678',
        password: 'longpassword',
        role: 'MANAGER',
      })
      .expect(400);
    expect(errorOf(res).message).toContain('property role should not exist');
  });

  it('register: same email again -> 409, short password -> 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Copy',
        email: 'mengan@example.com',
        phone: '012345678',
        password: 'longpassword',
      })
      .expect(409);
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'X',
        email: 'not-an-email',
        phone: '123',
        password: 'short',
      })
      .expect(400);
    expect(errorOf(res).message.length).toBeGreaterThanOrEqual(4);
  });

  it('me without a cookie -> 401', async () => {
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });

  it('login: same 401 message for a wrong password and an unknown email', async () => {
    const a = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'mengan@example.com', password: 'wrong' })
      .expect(401);
    const b = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'nobody@example.com', password: 'wrong' })
      .expect(401);
    expect(errorOf(a).message).toBe('Invalid email or password');
    expect(errorOf(b).message).toBe(errorOf(a).message);
  });

  it('login -> me -> logout -> me', async () => {
    const agent = request.agent(app.getHttpServer()); // keeps cookies like a browser
    const login = await agent
      .post('/auth/login')
      .send({ email: 'Mengan@example.com', password: 'Password123!' })
      .expect(200);
    expect(login.body).not.toHaveProperty('token'); // token only in the cookie
    expect(login.headers['x-content-type-options']).toBe('nosniff'); // helmet

    const me = await agent.get('/auth/me').expect(200);
    expect(me.body).toMatchObject({ id: 1, role: 'GUEST' });
    expect(me.body).not.toHaveProperty('passwordHash');

    const out = await agent.post('/auth/logout').expect(204);
    expect(cookieOf(out)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await agent.get('/auth/me').expect(401);
  });

  it('a changed token is rejected -> 401', async () => {
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'mengan@example.com', password: 'Password123!' });
    const token = cookieOf(login).split(';')[0].split('=')[1];
    const [header, , signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ sub: 1, role: 'MANAGER' }),
    ).toString('base64url');
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', `hms_token=${header}.${forged}.${signature}`)
      .expect(401);
  });
});

describe('Auth rate limit (e2e)', () => {
  let app: INestApplication<App>;
  beforeAll(async () => (app = await makeApp()));
  afterAll(async () => app.close());

  it('6th login try within a minute -> 429', async () => {
    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'mengan@example.com', password: 'wrong' })
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'mengan@example.com', password: 'wrong' })
      .expect(429);
  });
});
