import { copyFileSync, cpSync, mkdirSync } from 'node:fs';

const out = 'coverage/points';
mkdirSync(out + '/_next', { recursive: true });
cpSync('.next/static', out + '/_next/static', { recursive: true });
copyFileSync('.next/server/app/index.html', out + '/index.html');
copyFileSync('public/logo.svg', out + '/logo.svg');
