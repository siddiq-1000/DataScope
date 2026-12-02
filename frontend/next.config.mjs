/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Published as a static export served by the FastAPI container on the same origin.
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || "/api",
  },
};
export default nextConfig;
