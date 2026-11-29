/** Temas de interes editorial, no titulares ni hechos de actualidad verificados. */
export const editorialThemes = [
  "Inteligencia artificial y automatización",
  "Ciberseguridad y privacidad digital",
  "Energía y transición energética",
  "Cambio climático y adaptación urbana",
  "Agua y gestión de recursos",
  "Biodiversidad y conservación",
  "Movilidad y transporte sostenible",
  "Exploración espacial y astronomía",
  "Materiales y nuevas tecnologías",
  "Educación y aprendizaje",
  "Empleo y nuevas formas de trabajo",
  "Vivienda y ciudades",
  "Economía circular y consumo",
  "Alimentación y agricultura",
  "Cultura y creación digital",
  "Deporte y tecnología",
  "Demografía y cambios sociales",
  "Investigación científica y sus métodos",
  "Industria y cadenas de suministro",
  "Comunicación y alfabetización mediática",
] as const;

export const editorialAngles = [
  "cómo funciona y qué problemas resuelve",
  "consecuencias prácticas para la vida cotidiana",
  "obstáculos, límites y preguntas pendientes",
  "comparación de enfoques o tecnologías",
  "escenarios futuros y condiciones necesarias",
  "conceptos clave y errores de interpretación",
] as const;

/** Reparte solicitudes diarias y manuales; un reintento cambia el enfoque, no la identidad del trabajo. */
export function editorialFocus(seed: string, attempt = 1) {
  const date = seed.match(/\((\d{4}-\d{2}-\d{2})\)$/)?.[1];
  let hash = 0;
  for (const char of seed) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
  const parsedDay = date ? Date.parse(date) : NaN;
  const index = Number.isFinite(parsedDay) ? Math.floor(parsedDay / 86_400_000) : hash;
  const offset = Math.max(0, attempt - 1);
  return {
    theme: editorialThemes[((index + offset) % editorialThemes.length + editorialThemes.length) % editorialThemes.length],
    angle: editorialAngles[((Math.floor(index / editorialThemes.length) + offset) % editorialAngles.length + editorialAngles.length) % editorialAngles.length],
  };
}
