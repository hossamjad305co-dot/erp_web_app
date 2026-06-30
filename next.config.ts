import type { NextConfig } from "next";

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
];

const nextConfig: NextConfig = {
  // Prevent bundling of native Node.js packages in the edge/serverless runtime
  serverExternalPackages: ["sqlite3", "sqlite", "pg", "pg-native", "bcryptjs"],

  // Apply security headers to all routes
  async headers() {
    return [
      {
        // Apply to all routes
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },

  async redirects() {
    return [
      {
        source: '/:path*',
        destination: 'https://erp-web-app-8jyb.vercel.app/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

