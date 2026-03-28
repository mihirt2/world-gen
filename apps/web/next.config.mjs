/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    "three",
    "@world-gen/scene-schema",
    "@world-gen/asset-registry",
    "@world-gen/world-engine",
    "@recast-navigation/core",
    "@recast-navigation/three",
    "@recast-navigation/generators",
    "@recast-navigation/wasm",
  ],
  turbopack: {},
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
    };

    return config;
  },
};

export default nextConfig;
