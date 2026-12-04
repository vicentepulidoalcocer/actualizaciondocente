/* ================================================================
   PERMISOS DEL PERSONAL · tipos y textos compartidos
   ----------------------------------------------------------------
   Los permisos nuevos guardan un "tipo" de una lista fija. Los que se
   registraron antes conservan su motivo libre (tipo nulo) y se
   muestran igual que siempre.
     · Salida anticipada → hora_salida
     · Intercambio de días → fecha_reposicion (día que asiste en su lugar)
   ================================================================ */
export const TIPOS_PERMISO = [
  ["comision", "Comisión"],
  ["licencia_medica", "Licencia Médica"],
  ["salida_anticipada", "Salida anticipada"],
  ["tramites", "Trámites"],
  ["sindical", "Sindical"],
  ["intercambio", "Intercambio de días"],
  ["otro", "Otro"],
];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export const hora12 = (h) => {
  if (!h) return "";
  const [hh, mm] = String(h).split(":").map(Number);
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "a. m." : "p. m."}`;
};

/* "jueves 10 de diciembre" */
export const fechaLarga = (iso) => {
  if (!iso) return "";
  const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return `${DIAS[new Date(a, m - 1, d).getDay()]} ${d} de ${MESES[m - 1]}`;
};
/* "10 dic" */
export const fechaCorta = (iso) => {
  if (!iso) return "";
  const [, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return `${d} ${MESES[m - 1].slice(0, 3)}`;
};

/* Detalle que acompaña al motivo (vacío si no aplica) */
export function detallePermiso(p) {
  if (!p) return "";
  if (p.hora_salida) return `Sale a las ${hora12(p.hora_salida)}`;
  if (p.fecha_reposicion) return `Asiste en su lugar el ${fechaLarga(p.fecha_reposicion)}`;
  return "";
}

/* Motivo y detalle en una sola línea, para listas y reportes */
export function textoPermiso(p) {
  const d = detallePermiso(p);
  return [p?.motivo, d].filter(Boolean).join(" · ");
}
