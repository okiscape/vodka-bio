import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: 'standalone',
  async redirects() {
    return [
      { source: '/ratings', destination: '/articles', permanent: true },
      { source: '/ratings/:id', destination: '/articles/:id', permanent: true },
    ]
  },
	env: {
    GITHUB_REPO_URL: process.env.GITHUB_REPO_URL,
		SENKODIGITAL_REFERRAL: process.env.SENKODIGITAL_REFERRAL,
		OTORING_SLUG: process.env.OTORING_SLUG,
    API_BASEURL: process.env.API_BASEURL,
    GIT_COMMIT: process.env.GIT_COMMIT,
  },
};

export default nextConfig;
