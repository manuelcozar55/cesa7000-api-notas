const http = require('http');
const { media, aprobado, calificacion } = require('./notas');

const PORT = process.env.PORT || 3000;

function responder(res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(datos));
}

// Convierte un texto en número. Solo acepta enteros o decimales con punto (7, 6.5).
// Cualquier otra cosa (vacío, letras, negativos...) devuelve NaN y la validación la rechaza.
function leerNumero(texto) {
  const limpio = (texto || '').trim();
  return /^\d+(\.\d+)?$/.test(limpio) ? Number(limpio) : NaN;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET') {
    return responder(res, 405, { error: 'Método no permitido' });
  }

  const url = new URL(req.url, 'http://localhost');

  try {
    if (url.pathname === '/media') {
      const texto = (url.searchParams.get('notas') || '').trim();
      const notas = texto === '' ? [] : texto.split(',').map(leerNumero);
      const resultado = media(notas);
      return responder(res, 200, { media: resultado, aprobado: aprobado(resultado) });
    }

    if (url.pathname === '/calificacion') {
      const nota = leerNumero(url.searchParams.get('nota'));
      return responder(res, 200, { nota, calificacion: calificacion(nota) });
    }

    if (url.pathname === '/') {
      return responder(res, 200, { mensaje: 'API de notas CESA7000' });
    }

    return responder(res, 404, { error: 'Ruta no encontrada' });
  } catch (error) {
    return responder(res, 400, { error: error.message });
  }
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Escuchando en el puerto ${PORT}`));
}

module.exports = server;
