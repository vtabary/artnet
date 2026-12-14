import { createDefaultPreset } from "ts-jest";

const tsJestTransformCfg = createDefaultPreset({
  tsconfig: "tsconfig.test.json",
}).transform;

/** @type {import("jest").Config} **/
export default {
  preset: "ts-jest",
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  // Used by "npm run test:coverage": the CI builds the README badge from coverage-summary.json
  collectCoverageFrom: [
    "lib/**/*.ts",
    "!lib/**/*.test.ts",
    "!lib/test-utils/**",
  ],
  coverageReporters: ["text", "json-summary"],
  moduleNameMapper: {
    "^(\\.\\.?\\/.+)\\.js$": "$1",
  },
};
