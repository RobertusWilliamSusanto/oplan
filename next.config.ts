import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Memastikan Next.js membaca file statis dan routing secara bersih
  distDir: '.next',
};

export default nextConfig;