import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

  jwt: {
    accessSecret: process.env.JWT_SECRET || 'dev-jwt-access-secret-do-not-use-in-prod',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-jwt-refresh-secret-do-not-use-in-prod',
    accessExpiresIn: '15m' as any,
    refreshExpiresIn: '7d' as any,
  },

  bcrypt: {
    rounds: 12,
  },

  database: {
    url: process.env.DATABASE_URL || 'postgresql://pdm_user:pdm_password@localhost:5432/pdm_db?schema=public',
  },
};
