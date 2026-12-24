import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["@libsql/client", "libsql"],
  experimental: {
    // Room for spreadsheet imports. Photos are shrunk in the browser first.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default config;
