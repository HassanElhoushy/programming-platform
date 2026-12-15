import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdf.js جوا unpdf بيتلغبط لو Next حزّمه جوا الباندل.
  serverExternalPackages: ["unpdf"],
};

export default nextConfig;
