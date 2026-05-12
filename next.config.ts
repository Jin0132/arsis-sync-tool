import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.10.103"],
  experimental: {
    serverActions: {
      allowedOrigins: ["localhost:3000", "192.168.10.103:3000"],
    },
  },
};

export default nextConfig;
