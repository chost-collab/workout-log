const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  use: {
    baseURL: 'http://localhost:8321/workout-log/',
    viewport: { width: 412, height: 860 },
    hasTouch: true,
    launchOptions: { executablePath: process.env.CHROME_PATH || undefined },
  },
  webServer: { command: 'node tests/serve.js', url: 'http://localhost:8321/workout-log/' },
});
