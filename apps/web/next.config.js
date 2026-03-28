/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allow three.js / R3F to work without transpile issues
  transpilePackages: ['three'],
  webpack: (config) => {
    // Azure Speech SDK ships CommonJS — ensure webpack handles it
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
    };
    return config;
  },
};

module.exports = nextConfig;
