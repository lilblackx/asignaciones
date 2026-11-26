import { createRequire } from 'node:module';
const require = createRequire(new URL('../../package.json', import.meta.url));
const { MultiFormatWriter, BarcodeFormat } = require('@zxing/library');
const m = new MultiFormatWriter().encode(process.argv[2], BarcodeFormat.QR_CODE, 29, 29, new Map());
const filas = [];
for (let y = 0; y < m.getHeight(); y += 1) { const f = []; for (let x = 0; x < m.getWidth(); x += 1) f.push(m.get(x, y) ? 1 : 0); filas.push(f); }
console.log(JSON.stringify(filas));
