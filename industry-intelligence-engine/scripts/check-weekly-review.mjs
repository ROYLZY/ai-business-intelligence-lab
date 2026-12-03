import { readFile } from 'node:fs/promises';
import { validateWeeklyReview } from '../src/weekly-review.mjs';

const source = process.argv[2] ?? new URL('../data/weekly-review.json', import.meta.url);
const review = validateWeeklyReview(JSON.parse(await readFile(source, 'utf8')));
console.log('周度研判已通过校验，核验日期 %s，条目 %s。', review.reviewedAt, review.items.length);
