import { defineUilintConfig } from '@uilint/cli';

export default defineUilintConfig({
  layout: {
    distDir: './coverage/points',
    build: 'node tests/layout-export.mjs',
    server: { host: '127.0.0.1', port: 4378 },
    viewports: { phone: { width: 360, height: 740 }, desktop: { width: 1440, height: 960 } },
    scenarios: { balances: { module: './tests/points.layout.mjs', viewports: ['phone', 'desktop'] } }
  }
});
