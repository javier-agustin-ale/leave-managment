# Copilot instructions

- The backend lives in `/backend` and uses NestJS, Prisma, and PostgreSQL.
- The Angular frontend lives in `/frontend/leave-managment` and uses Angular with Tailwind CSS.
- Keep TypeScript strict; avoid `any` and preserve type safety.
- Validate API input with DTOs using `class-validator` and `class-transformer`. The global validation pipe enables whitelisting and transformation.
