/* Catálogos del Servicio Social (los mismos que valida la base de datos
   y que muestra el portal de alumnos). */
export const LUGARES_SS = [
  "Alcaldía", "Misiones Culturales", "Secundaria Técnica", "Kinder Federico Froebel",
  "Kinder Rosario María Gutiérrez Eskildzen", "CBTA 291", "Biblioteca", "Centro de Salud",
  "Supervisión Escolar", "Otro",
];

export const PROGRAMAS_SS = [
  ["001", "Limpieza de playas, cuerpos de aguas continentales, cuencos, barrancas y cauces de ríos"],
  ["002", "Separación de residuos orgánicos e inorgánicos"],
  ["003", "Pensamiento global, acción local"],
  ["004", "Fomento a la lectura"],
  ["005", "Reforestación de espacios públicos"],
  ["006", "Tutorías entre pares"],
  ["007", "Fomento a la formación con valores cívicos, respeto a la patria y difusión de la cultura regional mexicana"],
  ["008", "Asistencia técnica a familias de la comunidad"],
  ["009", "Apoyo en la Estrategia Nacional de Prevención de Adicciones"],
  ["010", "Apoyo en el cuidado, mantenimiento y transformación de los insumos de los talleres y laboratorios del plantel"],
];

export const nombrePrograma = (c) => (PROGRAMAS_SS.find(([k]) => k === c) || [null, ""])[1];
export const lugarDe = (a) => (a?.lugar === "Otro" ? (a.lugar_otro || "Otro") : a?.lugar) || "";
