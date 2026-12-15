// Funciones de cálculo de notas (escala de 0 a 10)

function validarNota(nota) {
  if (typeof nota !== 'number' || Number.isNaN(nota) || nota < 0 || nota > 10) {
    throw new Error('La nota debe ser un número entre 0 y 10');
  }
}

function media(notas) {
  if (!Array.isArray(notas) || notas.length === 0) {
    throw new Error('Hace falta al menos una nota');
  }
  notas.forEach(validarNota);
  const suma = notas.reduce((total, nota) => total + nota, 0);
  return Math.round((suma / notas.length) * 100) / 100;
}

function aprobado(nota) {
  validarNota(nota);
  return nota >= 5;
}

function calificacion(nota) {
  validarNota(nota);
  if (nota < 5) return 'Suspenso';
  if (nota < 6) return 'Aprobado';
  if (nota < 7) return 'Bien';
  if (nota < 9) return 'Notable';
  return 'Sobresaliente';
}

module.exports = { media, aprobado, calificacion };
