# rutea-be

Backend base para Rutea (Node.js + Express + TypeScript).

## Requisitos
- Node.js 18+

## Instalación
```bash
npm install
```

## Variables de entorno
1. Copia `.env.example` a `.env`
2. Ajusta `DATABASE_URL` con tu Postgres

## Desarrollo
```bash
npm run dev
```

## Build y start
```bash
npm run build
npm start
```

## Endpoints iniciales
- `GET /api/health` → estado del servicio

## Prisma
```bash
npm run prisma:generate
npm run prisma:migrate
```
