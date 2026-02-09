import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('demo123', 10);

  const users = await Promise.all(
    [
      { name: 'Ana Torres', email: 'ana@rutea.app' },
      { name: 'Mateo Ríos', email: 'mateo@rutea.app' },
      { name: 'Sara León', email: 'sara@rutea.app' },
      { name: 'Luis Méndez', email: 'luis@rutea.app' },
      { name: 'Valeria Cruz', email: 'valeria@rutea.app' },
    ].map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        update: { name: user.name },
        create: { ...user, passwordHash },
      })
    )
  );

  const [ana, mateo, sara, luis, valeria] = users;

  const team = await prisma.team.upsert({
    where: { id: 'seed-team-1' },
    update: { name: 'Rutea Bogotá' },
    create: {
      id: 'seed-team-1',
      name: 'Rutea Bogotá',
      members: {
        create: [{ userId: ana.id, role: 'OWNER' }],
      },
    },
  });
  const teamMedellin = await prisma.team.upsert({
    where: { id: 'seed-team-2' },
    update: { name: 'Rutea Medellín' },
    create: {
      id: 'seed-team-2',
      name: 'Rutea Medellín',
      members: {
        create: [
          { userId: sara.id, role: 'OWNER' },
          { userId: valeria.id, role: 'MEMBER' },
        ],
      },
    },
  });

  await prisma.teamInvite.createMany({
    data: [
      { teamId: team.id, senderId: ana.id, receiverId: mateo.id },
      { teamId: team.id, senderId: ana.id, receiverId: sara.id },
      { teamId: team.id, senderId: ana.id, receiverId: luis.id },
      { teamId: teamMedellin.id, senderId: sara.id, receiverId: ana.id },
      { teamId: teamMedellin.id, senderId: sara.id, receiverId: mateo.id },
    ],
    skipDuplicates: true,
  });

  await prisma.friendRequest.createMany({
    data: [
      { senderId: ana.id, receiverId: mateo.id, status: 'ACCEPTED' },
      { senderId: sara.id, receiverId: ana.id, status: 'ACCEPTED' },
      { senderId: valeria.id, receiverId: ana.id, status: 'PENDING' },
      { senderId: luis.id, receiverId: mateo.id, status: 'ACCEPTED' },
      { senderId: ana.id, receiverId: luis.id, status: 'PENDING' },
    ],
    skipDuplicates: true,
  });

  await prisma.post.createMany({
    data: [
      {
        id: 'seed-post-1',
        userId: ana.id,
        type: 'RUNNING',
        distance: 12,
        comment: 'Ruta suave por la mañana, gran clima.',
      },
      {
        id: 'seed-post-2',
        userId: mateo.id,
        type: 'CYCLING',
        distance: 28,
        comment: 'Subidas duras hoy, valió la pena.',
      },
      {
        id: 'seed-post-3',
        userId: sara.id,
        type: 'RUNNING',
        distance: 5,
        comment: 'Nuevo récord personal en 5K.',
      },
      {
        id: 'seed-post-4',
        userId: luis.id,
        type: 'CYCLING',
        distance: 18,
        comment: 'Rodada rápida para cerrar el día.',
      },
      {
        id: 'seed-post-5',
        userId: valeria.id,
        type: 'RUNNING',
        distance: 8,
        comment: 'Probando una ruta nueva por el parque.',
      },
      {
        id: 'seed-post-6',
        userId: ana.id,
        type: 'RUNNING',
        distance: 15,
        comment: 'Fondo largo con buenas sensaciones.',
      },
    ],
    skipDuplicates: true,
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
