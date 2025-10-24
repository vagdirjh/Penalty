import type { NextConfig } from "next";

// Derive basePath for GitHub Pages:
// - If NEXT_BASE_PATH env is set, use it
// - Else if running in GitHub Actions, compute from GITHUB_REPOSITORY and GITHUB_ACTOR
// - Else default to '' (no basePath)
const computeBasePath = (): string => {
  const override = process.env.NEXT_BASE_PATH;
  if (typeof override === "string") return override;

  const repo = process.env.GITHUB_REPOSITORY; // e.g. "owner/repo"
  const actor = process.env.GITHUB_ACTOR; // e.g. "owner"
  if (repo && actor) {
    const repoName = repo.split("/")[1] || "";
    if (repoName.toLowerCase() === `${actor.toLowerCase()}.github.io`) {
      return "";
    }
    return `/${repoName}`;
  }
  return "";
};

const derivedBasePath = computeBasePath();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["react", "react-dom"],
  },
  // Static export for GitHub Pages
  output: "export",
  // Use undefined instead of empty string to disable basePath cleanly
  basePath: derivedBasePath || undefined,
  // Ensure assets are requested from the same base path
  assetPrefix: derivedBasePath || undefined,
  // Safety for static hosting (we don't use next/image optimization here)
  images: { unoptimized: true },
  // Prefer directory-style URLs for static hosting
  trailingSlash: true,
};

export default nextConfig;
