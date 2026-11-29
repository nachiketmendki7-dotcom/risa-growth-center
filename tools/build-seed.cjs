// Build data/seed.json from the original workbook using the SAME normaliser the browser uses for uploads.
const X = require('xlsx'); const fs = require('fs'); const E = require('../js/engine.js');
const wb = X.readFile(process.argv[2] || 'data/Attendee_Dataset.xlsx', { cellDates: false });
const sheets = {}; wb.SheetNames.forEach((n) => { sheets[n] = X.utils.sheet_to_json(wb.Sheets[n], { raw: true, defval: null }); });
const db = E.normalizeWorkbook(sheets, 'Attendee_Dataset.xlsx (original, CampusFest 2025)');
db.meta.imported_at = '2026-11-29T00:00:00Z';
fs.writeFileSync(process.argv[3] || 'data/seed.json', JSON.stringify(db));
console.log('seed bytes', fs.statSync(process.argv[3] || 'data/seed.json').size, Object.fromEntries(Object.entries(db).filter(([k, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])));
