// Prepara la base de datos (y carga los datos demo si está vacía).
const { db } = require('./db');
const { seedAll } = require('./seed');
if (!db.prepare('SELECT COUNT(*) n FROM users').get().n) {
  console.log('Base de datos vacía: cargando datos de demostración…');
  seedAll();
}
module.exports = require('./api');
