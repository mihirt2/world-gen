/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@world-gen/scene-schema", "@world-gen/asset-registry", "@world-gen/world-engine"]
};

export default nextConfig;
