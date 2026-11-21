/** @type {import('next').NextConfig} */
const config = {
  output: 'export', trailingSlash: true, images: { unoptimized: true },
  poweredByHeader: false, devIndicators: false, experimental: { cpus: 2, agentUpgrade: 'security' }
};
export default config;
