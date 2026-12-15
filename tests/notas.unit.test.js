const { media, aprobado, calificacion } = require('../src/notas');

const ERROR_RANGO = 'La nota debe ser un número entre 0 y 10';

describe('media', () => {
  test('redondea a dos decimales', () => {
    expect(media([1, 1, 2])).toBe(1.33);
    expect(media([2, 2, 3])).toBe(2.33);
    expect(media([4, 5])).toBe(4.5);
  });

  test('acepta una sola nota y los extremos 0 y 10', () => {
    expect(media([8])).toBe(8);
    expect(media([0, 10])).toBe(5);
    expect(media([0])).toBe(0);
    expect(media([10])).toBe(10);
  });

  test('rechaza listas vacías o que no son arrays', () => {
    expect(() => media([])).toThrow('Hace falta al menos una nota');
    expect(() => media()).toThrow('Hace falta al menos una nota');
    expect(() => media('5,7')).toThrow('Hace falta al menos una nota');
  });

  test('rechaza cualquier nota inválida de la lista', () => {
    expect(() => media([5, 11])).toThrow(ERROR_RANGO);
    expect(() => media([5, -0.1])).toThrow(ERROR_RANGO);
    expect(() => media([5, NaN])).toThrow(ERROR_RANGO);
    expect(() => media([5, '7'])).toThrow(ERROR_RANGO);
  });

  // Comportamiento original documentado en el README: el redondeo se hace antes
  // de decidir el aprobado y usa coma flotante binaria.
  test('caracteriza el borde de redondeo original', () => {
    expect(media([4.99, 5])).toBe(5);
    expect(aprobado(media([4.99, 5]))).toBe(true);
    expect(media([4.994])).toBe(4.99);
    expect(media([1.005])).toBe(1);
  });
});

describe('aprobado', () => {
  test('el 5 exacto aprueba y lo inmediatamente inferior no', () => {
    expect(aprobado(5)).toBe(true);
    expect(aprobado(4.99)).toBe(false);
    expect(aprobado(0)).toBe(false);
    expect(aprobado(10)).toBe(true);
  });

  test('valida la nota', () => {
    expect(() => aprobado(10.01)).toThrow(ERROR_RANGO);
    expect(() => aprobado(NaN)).toThrow(ERROR_RANGO);
    expect(() => aprobado('5')).toThrow(ERROR_RANGO);
  });
});

describe('calificacion', () => {
  test.each([
    [0, 'Suspenso'],
    [4.99, 'Suspenso'],
    [5, 'Aprobado'],
    [5.99, 'Aprobado'],
    [6, 'Bien'],
    [6.99, 'Bien'],
    [7, 'Notable'],
    [8.99, 'Notable'],
    [9, 'Sobresaliente'],
    [10, 'Sobresaliente'],
  ])('%p es %p', (nota, esperada) => {
    expect(calificacion(nota)).toBe(esperada);
  });

  test('rechaza notas fuera de rango o que no son números', () => {
    expect(() => calificacion(-1)).toThrow(ERROR_RANGO);
    expect(() => calificacion(10.5)).toThrow(ERROR_RANGO);
    expect(() => calificacion(NaN)).toThrow(ERROR_RANGO);
    expect(() => calificacion(null)).toThrow(ERROR_RANGO);
    expect(() => calificacion(undefined)).toThrow(ERROR_RANGO);
  });
});
