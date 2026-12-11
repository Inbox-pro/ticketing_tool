export const BASE_URL = __ENV.TARGET_URL || 'http://127.0.0.1:4105/api';

export const DEFAULT_THRESHOLDS = {
  http_req_failed: ['rate<0.01'], // Less than 1% errors
  http_req_duration: ['p(95)<300', 'p(99)<800'], // 95% of requests must complete within 300ms
};

export const AUTH_CREDENTIALS = {
  admin: {
    emailOrId: __ENV.ADMIN_EMAIL || 'tejas@inbox.GoldMine.io',
    password: __ENV.ADMIN_PASSWORD || 'admin123',
  },
  support: {
    emailOrId: __ENV.SUPPORT_EMAIL || 'rahul.s@inbox.GoldMine.io',
    password: __ENV.SUPPORT_PASSWORD || 'support123',
  },
};

