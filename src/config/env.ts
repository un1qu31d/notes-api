import { z } from 'zod';

/** Environment variables, validated at startup: the app refuses to boot without DATABASE_URL. */
export const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().positive().default(3000),
});

export type Env = z.infer<typeof envSchema>;
