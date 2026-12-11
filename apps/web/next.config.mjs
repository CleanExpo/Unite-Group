import path from 'node:path';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // UNI-2297: the command-centre registry reads the prebuild-generated
  // data/command-centre/portfolio.yaml at request time (fs.readFile, not an
  // import), so force it into the lambda bundle for every surface that calls
  // getProjects(). Without this the read ENOENTs in production.
  outputFileTracingIncludes: {
    '/founder/command-centre': [
      './data/command-centre/portfolio.yaml',
      './data/command-centre/control-plane.v1.json',
      './data/command-centre/founder-queue.md',
    ],
    '/api/command-centre/**': [
      './data/command-centre/portfolio.yaml',
      './data/command-centre/control-plane.v1.json',
    ],
    // The IAQ Magazine board page (read with fs.readFile behind the portal guard, never from public/).
    '/portal/board': ['./data/portal/iaq-magazine/board-concept.html'],
  },

  // Note: zustand and @clerk/nextjs removed from serverExternalPackages.
  // zustand MUST be bundled to share React instance (prevents useRef null errors during SSG).
  // @clerk/nextjs is unused (v1 cruft — Nexus 2.0 uses Supabase auth).
  //
  // @1password/sdk is WASM-backed — keep it external so its core_bg.wasm resolves
  // from node_modules at runtime instead of being copied to a broken bundled path
  // (UNI-2310). The Node runtime is required; the read helper imports it lazily.
  serverExternalPackages: ['@1password/sdk', '@1password/sdk-core'],

  // UNI-3215: @cleanexpo/premium-visuals ships TypeScript source (main: src/index.ts), so Next compiles it.
  transpilePackages: ['@cleanexpo/premium-visuals'],

  experimental: {
    // Enable optimized compilation
    optimizeCss: true,
    // Phase 10: Extended package import optimization for better tree-shaking
    // Note: zustand removed to avoid conflict with serverExternalPackages (Turbopack requirement)
    optimizePackageImports: [
      'lucide-react',
      '@anthropic-ai/sdk',
      'recharts',
      'date-fns',

      'framer-motion',
      '@radix-ui/react-icons',
      'zod',
    ],
    // Note: instrumentationHook removed - available by default in Next.js 16
  },

  // Turbopack configuration (required for Next.js 16)
  turbopack: {
    // UNI-2779: src/lib/mission-authority/* imports the single canonical
    // scripts/nexus-runner/mission-authority.json, which lives outside apps/web.
    // Turbopack refuses files outside its root, so under Turbopack (the default
    // `next build` / `next dev`) the root is the monorepo root.
    //
    // Next resolves outputFileTracingRoot from this same value, and that changes
    // the emitted server layout (relativeAppDir, *.nft.json). Production builds
    // with `next build --webpack` (package.json "build", vercel.json), so webpack
    // keeps the exact previous root (process.cwd()) and its output is unchanged.
    // Next sets process.env.TURBOPACK before loading this file whenever Turbopack
    // is the selected bundler, and child workers inherit it. `next start` does not
    // set it, so a local Turbopack build served by `next start` reports the cwd
    // root at serve time; production (webpack) is unaffected.
    root: process.env.TURBOPACK
      ? path.resolve(import.meta.dirname, '..', '..')
      : // Normalise root directory path for Windows file system consistency
        path.resolve(process.cwd()),
  },

  // standalone output disabled — Vercel deployment does not require it
  // (also incompatible with Windows NTFS due to colon in chunk filenames)
  // output: 'standalone',

  // Compression
  compress: true,

  // Note: swcMinify is deprecated in Next.js 16 (always enabled by default)
  // Removed: swcMinify: true

  // Note: webpack config may not work with Turbopack (used in dev).
  // Only light-touch client-side optimization — Next.js handles
  // server-side code splitting internally (do NOT override it).
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.optimization = {
        ...config.optimization,
        moduleIds: 'deterministic',
      };
    }
    return config;
  },

  // Configure external image domains
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
        pathname: '/**',
      },
      ...(process.env.NEXT_PUBLIC_SUPABASE_URL
        ? [
            {
              protocol: 'https',
              hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname,
              pathname: '/storage/v1/object/**',
            },
          ]
        : []),
    ],
    qualities: [75, 85],
  },

  // Redirect policy PDF URLs to canonical HTML pages
  redirects: async () => [
    ...[
      '/founder',
      '/dashboard',
      '/command-centre',
      '/mission-control',
      '/founder/dashboard',
      '/founder/workspace',
      '/founder/nexus-status',
    ].map((source) => ({
      source,
      destination: '/founder/command-centre',
      permanent: false,
    })),
    // Go-live audit D11: /terms is the guess for the terms page.
    // /contact is a real page (the enquiry form). Do not redirect it back to /#contact.
    { source: '/terms', destination: '/terms-of-service', permanent: false },
    { source: '/privacy', destination: '/privacy-policy', permanent: false },
    { source: '/signup', destination: '/pricing', permanent: false },
    { source: '/auth/signup', destination: '/pricing', permanent: false },
    {
      source: '/policies/unite-group-application-privacy-policy.pdf',
      destination: '/privacy-policy',
      permanent: true,
    },
    {
      source: '/policies/unite-group-application-terms-of-service.pdf',
      destination: '/terms-of-service',
      permanent: true,
    },
  ],

  // Security and caching headers
  headers: async () => [
    // Retired Founder OS service worker must always revalidate so old clients
    // can fetch the tombstone worker that clears caches and unregisters itself.
    {
      source: '/founder-os-sw.js',
      headers: [
        {
          key: 'Cache-Control',
          value: 'no-store, must-revalidate',
        },
      ],
    },
    // Aggressive caching for public static files
    {
      source: '/static/:path*',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=31536000, immutable',
        },
      ],
    },
    // Image optimization caching with stale-while-revalidate
    {
      source: '/_next/image',
      headers: [
        {
          key: 'Cache-Control',
          value: 'public, max-age=3600, stale-while-revalidate=86400',
        },
      ],
    },
    // No caching for API routes (use Redis instead)
    {
      source: '/api/:path*',
      headers: [
        {
          key: 'Cache-Control',
          value: 'no-store, must-revalidate',
        },
      ],
    },
    // Security headers for all routes
    {
      source: '/:path*',
      headers: [
        {
          key: 'X-DNS-Prefetch-Control',
          value: 'on',
        },
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
        {
          key: 'X-Frame-Options',
          value: 'DENY',
        },
        {
          key: 'X-Content-Type-Options',
          value: 'nosniff',
        },
        {
          key: 'X-XSS-Protection',
          value: '1; mode=block',
        },
        {
          key: 'Referrer-Policy',
          value: 'origin-when-cross-origin',
        },
        {
          key: 'Permissions-Policy',
          value: 'camera=(), microphone=(), geolocation=()',
        },
        // Content-Security-Policy is set dynamically in middleware.ts
        // with a per-request nonce. A static CSP here would conflict.
      ],
    },
  ],
};

export default nextConfig;
