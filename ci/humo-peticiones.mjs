// Peticiones HTTP reales contra la API dentro del contenedor (se ejecuta con docker exec, leído por stdin).
const base = `http://127.0.0.1:${process.env.PORT || 3000}`;
const casos = [
  ['GET', '/', 200, { mensaje: 'API de notas CESA7000' }],
  ['GET', '/media?notas=5,7,9', 200, { media: 7, aprobado: true }],
  ['GET', '/calificacion?nota=7.5', 200, { nota: 7.5, calificacion: 'Notable' }],
  ['GET', '/calificacion?nota=11', 400, { error: 'La nota debe ser un número entre 0 y 10' }],
  ['GET', '/no-existe', 404, { error: 'Ruta no encontrada' }],
  ['POST', '/media?notas=5', 405, { error: 'Método no permitido' }],
];

let fallos = 0;
for (const [method, ruta, estado, cuerpo] of casos) {
  const respuesta = await fetch(base + ruta, { method });
  const texto = await respuesta.text();
  const ok =
    respuesta.status === estado &&
    respuesta.headers.get('content-type') === 'application/json' &&
    texto === JSON.stringify(cuerpo);
  console.log(`${ok ? 'OK   ' : 'FALLO'} ${method} ${ruta} -> ${respuesta.status} ${texto}`);
  if (!ok) fallos += 1;
}
process.exit(fallos === 0 ? 0 : 1);
