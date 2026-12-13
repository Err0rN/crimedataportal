import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';

// Load root .env first (when run via npm workspace from /server), then local .env if present
const candidates = [
  path.resolve(process.cwd(), '../.env'),
  path.resolve(process.cwd(), '.env'),
];

for (const file of candidates) {
  if (fs.existsSync(file)) {
    dotenv.config({ path: file });
  }
}
