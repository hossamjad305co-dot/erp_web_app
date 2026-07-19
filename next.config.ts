import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
const maintenanceMode = process.env.ALBARAKA_MAINTENANCE_MODE;

if (isProd) {
  if (maintenanceMode === undefined || maintenanceMode === '') {
    throw new Error(
      'CRITICAL CONFIGURATION ERROR: ALBARAKA_MAINTENANCE_MODE is missing in production. Ensure it is explicitly set to off or full.'
    );
  }
  if (maintenanceMode !== 'off' && maintenanceMode !== 'full') {
    throw new Error(
      `CRITICAL CONFIGURATION ERROR: Invalid ALBARAKA_MAINTENANCE_MODE value "${maintenanceMode}" in production. It must be exactly "off" or "full".`
    );
  }
} else {
  if (maintenanceMode !== undefined && maintenanceMode !== '' && maintenanceMode !== 'off' && maintenanceMode !== 'full') {
    throw new Error(
      `CRITICAL CONFIGURATION ERROR: Invalid ALBARAKA_MAINTENANCE_MODE value "${maintenanceMode}". It must be exactly "off" or "full".`
    );
  }
}

const securityHeaders = [
  {
    // Prevent clickjacking — deny all iframes except same origin
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    // Prevent MIME-type sniffing
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    // Control referrer information
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Restrict browser features
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    // Basic XSS protection for older browsers
    key: "X-XSS-Protection",
    value: "1; mode=block",
  },
  {
    // Content Security Policy — adjust 'script-src' if you add third-party scripts
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // unsafe-eval needed by Next.js HMR in dev
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
    ].join("; "),
  },
  {
    // HSTS for production
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  }
];

const nextConfig: NextConfig = {
  // Prevent bundling of native Node.js packages in the edge/serverless runtime
  serverExternalPackages: ["sqlite3", "sqlite", "pg", "pg-native", "bcryptjs"],

  // Apply security headers to all routes
  async headers() {
    const headers = [...securityHeaders];
    if (process.env.NODE_ENV !== 'production') {
      // Remove HSTS on localhost to prevent automatic HTTPS redirects in local development browsers
      const hstsIndex = headers.findIndex(h => h.key === "Strict-Transport-Security");
      if (hstsIndex > -1) {
        headers.splice(hstsIndex, 1);
      }
    }
    return [
      {
        // Apply to all routes
        source: "/(.*)",
        headers,
      },
    ];
  },

  async redirects() {
    return [];
  },
};

export default nextConfig;

