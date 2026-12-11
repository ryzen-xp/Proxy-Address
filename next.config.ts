import type { NextConfig } from "next";
const config: NextConfig = {
  webpack(webpackConfig) {
    // Caatinga bindings use .js specifiers for source files that are stored as .ts.
    webpackConfig.resolve.extensionAlias = {
      ...webpackConfig.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"],
    };
    return webpackConfig;
  },
};
export default config;
