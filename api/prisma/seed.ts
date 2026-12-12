import { BookingStatus, PrismaClient, Role, RoomStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Every seeded account uses this password. Login arrives in M3.
const PASSWORD = 'Password123!';

const d = (isoDate: string) => new Date(`${isoDate}T00:00:00.000Z`);

type SeedItem = {
  roomTypeId: number;
  roomId: number;
  priceUsd: number;
  priceKhr: number;
};

type SeedBooking = {
  userId: number;
  checkIn: string;
  checkOut: string;
  guests: number;
  status: BookingStatus;
  specialRequest?: string;
  totalUsd: number;
  totalKhr: number;
  createdAt?: string;
  items: SeedItem[];
};

const bookings: SeedBooking[] = [
  {
    userId: 1, checkIn: '2026-11-20', checkOut: '2026-11-22', guests: 2,
    status: BookingStatus.CONFIRMED, specialRequest: 'Late arrival around 22:00',
    totalUsd: 90, totalKhr: 369000,
    items: [{ roomTypeId: 3, roomId: 9, priceUsd: 45, priceKhr: 184500 }],
  },
  {
    userId: 1, checkIn: '2026-12-24', checkOut: '2026-12-27', guests: 4,
    status: BookingStatus.CANCELLED, totalUsd: 240, totalKhr: 984000,
    items: [{ roomTypeId: 4, roomId: 14, priceUsd: 80, priceKhr: 328000 }],
  },
  {
    userId: 1, checkIn: '2026-10-03', checkOut: '2026-10-05', guests: 2,
    status: BookingStatus.CHECKED_OUT, totalUsd: 76, totalKhr: 311600,
    items: [{ roomTypeId: 2, roomId: 5, priceUsd: 38, priceKhr: 155800 }],
  },
  {
    userId: 1, checkIn: '2026-09-11', checkOut: '2026-09-12', guests: 1,
    status: BookingStatus.CANCELLED, totalUsd: 25, totalKhr: 102500,
    items: [{ roomTypeId: 1, roomId: 1, priceUsd: 25, priceKhr: 102500 }],
  },
  {
    userId: 1, checkIn: '2026-11-28', checkOut: '2026-11-29', guests: 4,
    status: BookingStatus.PENDING, totalUsd: 80, totalKhr: 328000,
    items: [{ roomTypeId: 4, roomId: 14, priceUsd: 80, priceKhr: 328000 }],
  },
  {
    userId: 1, checkIn: '2026-11-28', checkOut: '2026-11-29', guests: 2,
    status: BookingStatus.PENDING, totalUsd: 25, totalKhr: 102500,
    items: [{ roomTypeId: 1, roomId: 1, priceUsd: 25, priceKhr: 102500 }],
  },
  {
    userId: 1, checkIn: '2026-12-08', checkOut: '2026-12-10', guests: 2,
    status: BookingStatus.PENDING, totalUsd: 50, totalKhr: 205000,
    items: [{ roomTypeId: 1, roomId: 1, priceUsd: 25, priceKhr: 102500 }],
  },
  {
    userId: 1, checkIn: '2026-12-20', checkOut: '2026-12-22', guests: 5,
    status: BookingStatus.CONFIRMED, specialRequest: 'Rooms next to each other if possible',
    totalUsd: 242, totalKhr: 992200, createdAt: '2026-12-01T09:30:00.000Z',
    items: [
      { roomTypeId: 2, roomId: 5, priceUsd: 38, priceKhr: 155800 },
      { roomTypeId: 2, roomId: 6, priceUsd: 38, priceKhr: 155800 },
      { roomTypeId: 3, roomId: 10, priceUsd: 45, priceKhr: 184500 },
    ],
  },
  {
    userId: 1, checkIn: '2026-12-08', checkOut: '2026-12-17', guests: 3,
    status: BookingStatus.PENDING, totalUsd: 792, totalKhr: 3247200,
    createdAt: '2026-12-07T07:40:32.815Z',
    items: [
      { roomTypeId: 1, roomId: 2, priceUsd: 25, priceKhr: 102500 },
      { roomTypeId: 1, roomId: 4, priceUsd: 25, priceKhr: 102500 },
      { roomTypeId: 2, roomId: 5, priceUsd: 38, priceKhr: 155800 },
    ],
  },
  {
    userId: 1, checkIn: '2026-12-24', checkOut: '2026-12-31', guests: 2,
    status: BookingStatus.PENDING, totalUsd: 175, totalKhr: 717500,
    createdAt: '2026-12-07T10:11:29.715Z',
    items: [{ roomTypeId: 1, roomId: 1, priceUsd: 25, priceKhr: 102500 }],
  },
];

async function main() {
  const passwordHash = bcrypt.hashSync(PASSWORD, 10);

  // Start from an empty database so ids stay identical to web/mock/db.json on every run.
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "BookedRoom", "Invoice", "Booking", "Room", "RoomType", "User" RESTART IDENTITY CASCADE;',
  );

  await prisma.user.createMany({
    data: [
      { name: 'Han Mengan', email: 'mengan@example.com', phone: '070712323', role: Role.GUEST, passwordHash },
      { name: 'Sok Dara', email: 'reception@example.com', phone: '012345678', role: Role.RECEPTIONIST, passwordHash },
      { name: 'Chan Sopheap', email: 'manager@example.com', phone: '016222111', role: Role.MANAGER, passwordHash },
    ],
  });

  await prisma.roomType.createMany({
    data: [
      {
        name: 'Standard Single', bed: 'Single bed', sizeM2: 18, capacity: 3,
        priceUsd: 25, priceKhr: 102500,
        description: 'a good room with good view and for solo travelers.',
        features: ['Free Wi-Fi', 'Air conditioning', 'Hot shower'],
        photos: [
          'https://images.unsplash.com/photo-1702255489644-392758161f1f?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1594560913095-8cf34bab82ad?auto=format&fit=crop&w=1200&q=80',
        ],
      },
      {
        name: 'Twin Room', bed: '2 single beds', sizeM2: 24, capacity: 6,
        priceUsd: 38, priceKhr: 155800,
        description: 'Two single beds, good for friends or colleagues.',
        features: ['Free Wi-Fi', 'Air conditioning', 'Smart TV'],
        photos: [
          'https://images.unsplash.com/photo-1790774883982-7136ce871bc5?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1790774888379-dd545dfa3343?auto=format&fit=crop&w=1200&q=80',
        ],
      },
      {
        name: 'Deluxe Double', bed: 'Queen bed', sizeM2: 28, capacity: 3,
        priceUsd: 45, priceKhr: 184500,
        description: 'A queen bed, a work desk and a large window over the city.',
        features: ['Free Wi-Fi', 'Air conditioning', 'Smart TV', 'Work desk'],
        photos: ['https://images.unsplash.com/photo-1631049421450-348ccd7f8949?auto=format&fit=crop&w=1200&q=80'],
      },
      {
        name: 'Family Suite', bed: '2 queen beds', sizeM2: 42, capacity: 8,
        priceUsd: 80, priceKhr: 328000,
        description: 'Space for the whole family with two queen beds.',
        features: ['Free Wi-Fi', 'Air conditioning', 'Smart TV', 'Daily housekeeping'],
        photos: ['https://images.unsplash.com/photo-1680210851458-b7dc5685e06e?auto=format&fit=crop&w=1200&q=80'],
      },
    ],
  });

  await prisma.room.createMany({
    data: [
      { number: '101', floor: 1, roomTypeId: 1, status: RoomStatus.AVAILABLE },
      { number: '102', floor: 1, roomTypeId: 1, status: RoomStatus.CLEANING },
      { number: '103', floor: 1, roomTypeId: 1, status: RoomStatus.MAINTENANCE },
      { number: '104', floor: 1, roomTypeId: 1, status: RoomStatus.AVAILABLE },
      { number: '111', floor: 1, roomTypeId: 2, status: RoomStatus.AVAILABLE },
      { number: '112', floor: 1, roomTypeId: 2, status: RoomStatus.AVAILABLE },
      { number: '113', floor: 1, roomTypeId: 2, status: RoomStatus.CLEANING },
      { number: '114', floor: 1, roomTypeId: 2, status: RoomStatus.AVAILABLE },
      { number: '201', floor: 2, roomTypeId: 3, status: RoomStatus.AVAILABLE },
      { number: '202', floor: 2, roomTypeId: 3, status: RoomStatus.AVAILABLE },
      { number: '203', floor: 2, roomTypeId: 3, status: RoomStatus.AVAILABLE },
      { number: '204', floor: 2, roomTypeId: 3, status: RoomStatus.CLEANING },
      { number: '205', floor: 2, roomTypeId: 3, status: RoomStatus.AVAILABLE },
      { number: '301', floor: 3, roomTypeId: 4, status: RoomStatus.AVAILABLE },
      { number: '302', floor: 3, roomTypeId: 4, status: RoomStatus.AVAILABLE },
      { number: '303', floor: 3, roomTypeId: 4, status: RoomStatus.AVAILABLE },
      { number: '304', floor: 3, roomTypeId: 4, status: RoomStatus.MAINTENANCE },
      { number: '305', floor: 3, roomTypeId: 4, status: RoomStatus.AVAILABLE },
    ],
  });

  for (const booking of bookings) {
    await prisma.booking.create({
      data: {
        userId: booking.userId,
        checkIn: d(booking.checkIn),
        checkOut: d(booking.checkOut),
        guests: booking.guests,
        status: booking.status,
        specialRequest: booking.specialRequest ?? null,
        totalUsd: booking.totalUsd,
        totalKhr: booking.totalKhr,
        createdAt: booking.createdAt ? new Date(booking.createdAt) : undefined,
        items: {
          create: booking.items.map((item) => ({
            roomTypeId: item.roomTypeId,
            roomId: item.roomId,
            priceUsd: item.priceUsd,
            priceKhr: item.priceKhr,
          })),
        },
      },
    });
  }

  // One invoice for the stay that was already checked out, so the relation is not empty.
  await prisma.invoice.create({
    data: {
      bookingId: 3,
      number: 'INV-2026-0001',
      roomTotal: 76,
      extrasTotal: 0,
      total: 76,
      paymentMethod: 'CASH',
      paidAt: new Date('2026-10-05T10:00:00.000Z'),
    },
  });

  const [users, roomTypes, rooms, bookingCount, invoices] = await Promise.all([
    prisma.user.count(),
    prisma.roomType.count(),
    prisma.room.count(),
    prisma.booking.count(),
    prisma.invoice.count(),
  ]);

  console.log(
    `Seeded: ${users} users, ${roomTypes} room types, ${rooms} rooms, ${bookingCount} bookings, ${invoices} invoice.`,
  );
  console.log(`Test accounts: mengan@ / reception@ / manager@ example.com — password ${PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });