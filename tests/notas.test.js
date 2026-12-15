const { media, aprobado, calificacion } = require('../src/notas');

test('calcula la media de varias notas', () => {
  expect(media([5, 7, 9])).toBe(7);
});

test('un 4,9 no es un aprobado', () => {
  expect(aprobado(4.9)).toBe(false);
});

test('un 7,5 es un notable', () => {
  expect(calificacion(7.5)).toBe('Notable');
});
