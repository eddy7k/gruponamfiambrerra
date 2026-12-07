// Borra la base de datos local; al arrancar se vuelven a cargar los datos demo.
const fs = require('node:fs');
const path = require('node:path');
const file = process.env.FIAMBRERA_DB || path.join(__dirname, '..', 'data', 'fiambrera.db');
for (const f of [file, file + '-wal', file + '-shm']) if (fs.existsSync(f)) fs.unlinkSync(f);
console.log('Base de datos borrada. Ejecuta "npm start" para empezar de cero con los datos demo.');
