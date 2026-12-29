import { ConfigService } from '@nestjs/config';

const INSECURE = 'dev-only-secret-change-me';

export function validateEnv(env: Record<string, any>) {
  const production = env.NODE_ENV === 'production';
  for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
    if (env[key]) continue;
    if (production) throw new Error(`${key} must be set in production`);
    env[key] = `${INSECURE}-${key}`;
  }
  if (production && !env.MONGODB_URI) throw new Error('MONGODB_URI must be set in production');
  env.MONGODB_URI ||= 'mongodb://127.0.0.1:27017/rently';
  env.FRONTEND_URL ||= 'http://localhost:3000';
  env.PORT ||= '4000';
  return env;
}

export const isProduction = (c: ConfigService) => c.get('NODE_ENV') === 'production';
/** Public demo passwords and on-screen email links must never reach production. */
export const isDemo = (c: ConfigService) => !isProduction(c) && c.get('DEMO_MODE') !== 'false';
