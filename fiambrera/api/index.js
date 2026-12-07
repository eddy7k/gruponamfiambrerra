// Función de Vercel: atiende /api/*. Los archivos de public/ los sirve Vercel directamente.
// Modo demo: la base de datos vive en /tmp y se regenera con datos de prueba en cada instancia nueva.
process.env.FIAMBRERA_DB = process.env.FIAMBRERA_DB || '/tmp/fiambrera.db';
const { handleApi } = require('../src/boot');

module.exports = (req, res) => {
  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  return handleApi(req, res, url);
};
