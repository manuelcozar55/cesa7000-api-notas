const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const server = require('../src/server');

let base;

beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function pedir(ruta, opciones) {
  const respuesta = await fetch(base + ruta, opciones);
  return {
    estado: respuesta.status,
    tipo: respuesta.headers.get('content-type'),
    cuerpo: await respuesta.json(),
  };
}

describe('GET con datos válidos', () => {
  test('/ devuelve el mensaje en JSON', async () => {
    expect(await pedir('/')).toEqual({
      estado: 200,
      tipo: 'application/json',
      cuerpo: { mensaje: 'API de notas CESA7000' },
    });
  });

  test.each([
    ['5,7,9', { media: 7, aprobado: true }],
    ['4,5', { media: 4.5, aprobado: false }],
    ['5', { media: 5, aprobado: true }],
    ['1,1,2', { media: 1.33, aprobado: false }],
    [' 6.5 , 7 ', { media: 6.75, aprobado: true }],
    ['4.99,5', { media: 5, aprobado: true }],
  ])('/media?notas=%p', async (notas, esperado) => {
    const r = await pedir(`/media?notas=${encodeURIComponent(notas)}`);
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toEqual(esperado);
  });

  test.each([
    ['7.5', 'Notable'],
    ['5', 'Aprobado'],
    ['4.99', 'Suspenso'],
    ['9', 'Sobresaliente'],
    ['0', 'Suspenso'],
    ['10', 'Sobresaliente'],
  ])('/calificacion?nota=%p', async (nota, esperada) => {
    const r = await pedir(`/calificacion?nota=${nota}`);
    expect(r.estado).toBe(200);
    expect(r.cuerpo).toEqual({ nota: Number(nota), calificacion: esperada });
  });
});

describe('errores', () => {
  test.each([
    ['/media', 'Hace falta al menos una nota'],
    ['/media?notas=', 'Hace falta al menos una nota'],
    ['/media?notas=5,abc', 'La nota debe ser un número entre 0 y 10'],
    ['/media?notas=5,11', 'La nota debe ser un número entre 0 y 10'],
    ['/media?notas=5,-1', 'La nota debe ser un número entre 0 y 10'],
    ['/media?notas=5,,7', 'La nota debe ser un número entre 0 y 10'],
    ['/media?notas=-0', 'La nota debe ser un número entre 0 y 10'],
    ['/calificacion', 'La nota debe ser un número entre 0 y 10'],
    ['/calificacion?nota=6,5', 'La nota debe ser un número entre 0 y 10'],
    ['/calificacion?nota=10.5', 'La nota debe ser un número entre 0 y 10'],
    ['/calificacion?nota=1e1', 'La nota debe ser un número entre 0 y 10'],
    ['/calificacion?nota=-0', 'La nota debe ser un número entre 0 y 10'],
  ])('%s responde 400', async (ruta, mensaje) => {
    const r = await pedir(ruta);
    expect(r.estado).toBe(400);
    expect(r.cuerpo).toEqual({ error: mensaje });
  });

  test('una ruta desconocida responde 404', async () => {
    expect(await pedir('/notas')).toEqual({
      estado: 404,
      tipo: 'application/json',
      cuerpo: { error: 'Ruta no encontrada' },
    });
  });

  test.each(['POST', 'PUT', 'DELETE'])('%s responde 405', async (method) => {
    const r = await pedir('/media?notas=5', { method });
    expect(r.estado).toBe(405);
    expect(r.cuerpo).toEqual({ error: 'Método no permitido' });
  });
});

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const sonda = net.createServer();
    sonda.once('error', reject);
    sonda.listen(0, '127.0.0.1', () => {
      const { port } = sonda.address();
      sonda.close(() => resolve(port));
    });
  });
}

function terminacion(proceso) {
  return new Promise((resolve) => {
    proceso.once('error', (error) => resolve({ error }));
    proceso.once('exit', (codigo, senal) => resolve({ codigo, senal }));
  });
}

function esperarLinea(proceso, terminado, patron) {
  return new Promise((resolve, reject) => {
    let salida = '';
    proceso.stdout.on('data', (trozo) => {
      salida += trozo;
      if (patron.test(salida)) resolve(salida);
    });
    proceso.stderr.on('data', (trozo) => {
      salida += trozo;
    });
    terminado.then((fin) => reject(new Error(`terminó antes de escuchar (${JSON.stringify(fin)}): ${salida}`)));
  });
}

test('el punto de entrada arranca en el puerto de PORT y atiende peticiones', async () => {
  const puerto = await puertoLibre();
  const proceso = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'server.js')], {
    env: { ...process.env, PORT: String(puerto) },
  });
  const terminado = terminacion(proceso);
  try {
    await expect(esperarLinea(proceso, terminado, /Escuchando en el puerto \d+/)).resolves.toContain(
      `Escuchando en el puerto ${puerto}`,
    );
    const respuesta = await fetch(`http://127.0.0.1:${puerto}/calificacion?nota=7.5`);
    expect(await respuesta.json()).toEqual({ nota: 7.5, calificacion: 'Notable' });
  } finally {
    if (proceso.exitCode === null && proceso.signalCode === null) proceso.kill();
    await terminado;
  }
}, 10000);
