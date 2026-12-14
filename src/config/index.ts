import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(process.cwd(), '.env') });

export default {
  ip_address: process.env.IP_ADDRESS,
  database_url: process.env.DATABASE_URL,
  backup_database_url: process.env.BACKUP_DATABASE_URL,
  node_env: process.env.NODE_ENV,
  port: process.env.PORT,
  bcrypt_salt_rounds: process.env.BCRYPT_SALT_ROUNDS,
  jwt: {
    jwt_secret: process.env.JWT_SECRET,
    jwt_expire_in: process.env.JWT_EXPIRE_IN,
    // refresh tokens: falls back to JWT_SECRET (tokens carry type:"refresh")
    jwt_refresh_secret: process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
    jwt_refresh_expire_in: process.env.JWT_REFRESH_EXPIRE_IN || '365d',
  },
  // In non-production, OTPs are echoed back as `devOtp` so QA can verify
  // without email. Set EXPOSE_DEV_OTP=false to disable it.
  expose_dev_otp:
    process.env.NODE_ENV !== 'production' && process.env.EXPOSE_DEV_OTP !== 'false',
  email: {
    from: process.env.EMAIL_FROM,
    user: process.env.EMAIL_USER,
    port: process.env.EMAIL_PORT,
    host: process.env.EMAIL_HOST,
    pass: process.env.EMAIL_PASS,
  },
  super_admin: {
    email: process.env.SUPER_ADMIN_EMAIL,
    password: process.env.SUPER_ADMIN_PASSWORD,
  },
  stripe: {
    secret_key: process.env.STRIPE_API_SECRET,
    webhook_secret: process.env.WEBHOOK_SECRET,
  },
  frontend_url: process.env.FRONTEND_URL,
  // Veriff identity + age (18+) verification
  veriff: {
    // women-only gate: users must pass Veriff (18+, ID gender F) before using
    // the app. Set REQUIRE_IDENTITY_VERIFICATION=false only for local / QA.
    require_identity_verification: process.env.REQUIRE_IDENTITY_VERIFICATION !== 'false',
    api_key: process.env.VERIFF_API_KEY,
    shared_secret: process.env.VERIFF_SHARED_SECRET,
    // per integration: Veriff Customer Portal > All Integrations > <integration> > API keys
    base_url: (process.env.VERIFF_BASE_URL || '')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/v1$/, '')
      .replace(/^(?!https?:\/\/)(?=.)/, 'https://'),
    // default end-user redirect after the Veriff flow (session `callback`);
    // a returnUrl sent by the app overrides it. The decision webhook URL is
    // configured in the portal ("Webhook decisions URL").
    redirect_url: process.env.VERIFF_REDIRECT_URL,
  },

  redis:{
    host: process.env.REDIS_HOST,
    port: process.env.REDIS_PORT
  },
  kafka:{
    url: process.env.KAFKA_URL
  },
  elasticSearch: {
    url: process.env.ELASTICSEARCH_URL
  },
  google: {
    map_api_key: process.env.GOOGLE_MAP_API_KEY
  }
};
