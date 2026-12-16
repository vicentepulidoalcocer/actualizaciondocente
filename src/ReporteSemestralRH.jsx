/* ================================================================
   REPORTE SEMESTRAL DE ASISTENCIAS (Recursos Humanos)
   ----------------------------------------------------------------
   Semestres: agosto–enero y febrero–julio. Solo se muestra dentro del
   módulo de Recursos Humanos (Dirección y RH).

   Solo LEE checadas y permisos (las mismas tablas del reporte
   mensual). No guarda nada. Por trabajador calcula:
     · días trabajados (entrada y salida) y horas totales
     · puntualidad: entrada hasta las 7:45 = puntual; después = retardo
       Los días con permiso (salvo "salida anticipada", que no justifica
       la llegada) no cuentan ni como puntual ni como retardo.
   Genera un Word (.docx) editable con resumen, horas por mes,
   Observaciones generales y firmas (Elaboró / Vo. Bo.).
   ================================================================ */
import React, { useState, useEffect, useMemo } from "react";
import { CalendarRange, Loader2, Download } from "lucide-react";
import { supabase } from "./lib/supabase";
import { ROLES_QUE_CHECAN, pad, hhmm, horas, nombreCon, todas, logoPNG } from "./ReporteMensualRH";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const HORA_ENTRADA = "07:45";
const NOMBRE_ROL = { docente: "Docentes", personal_administrativo: "Personal administrativo" };

const Card = ({ children, className = "", ...r }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`} {...r}>{children}</div>
);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* Semestre "AAAA-A" (agosto AAAA – enero AAAA+1) o "AAAA-F" (febrero – julio AAAA) */
function semestre(clave) {
  const [a, t] = clave.split("-");
  const anio = Number(a);
  if (t === "A") {
    return { clave, desde: `${anio}-08-01`, hasta: `${anio + 1}-01-31`,
      meses: [[anio, 7], [anio, 8], [anio, 9], [anio, 10], [anio, 11], [anio + 1, 0]],
      nombre: `Agosto ${anio} – Enero ${anio + 1}` };
  }
  return { clave, desde: `${anio}-02-01`, hasta: `${anio}-07-31`,
    meses: [1, 2, 3, 4, 5, 6].map((m) => [anio, m]),
    nombre: `Febrero – Julio ${anio}` };
}
/* Semestre al que pertenece una fecha */
function claveDe(f) {
  const a = f.getFullYear(), m = f.getMonth();
  if (m >= 7) return `${a}-A`;
  if (m === 0) return `${a - 1}-A`;
  return `${a}-F`;
}
function listaSemestres() {
  const out = [];
  let c = claveDe(new Date());
  while (Number(c.slice(0, 4)) >= 2025) {
    out.push(c);
    const [a, t] = c.split("-");
    c = t === "A" ? `${a}-F` : `${Number(a) - 1}-A`;
  }
  return out;
}

const porcentaje = (n, d) => (d ? `${Math.round((100 * n) / d)} %` : "—");

/* Orden (dentro de cada grupo: docentes y personal administrativo) */
const ORDENES = [
  ["nombre", "Nombre"], ["dias", "Días trabajados"], ["horas", "Horas totales"],
  ["puntuales", "Puntuales"], ["retardos", "Retardos"], ["puntualidad", "Puntualidad"],
];
const valorOrden = {
  dias: (x) => x.dias, horas: (x) => x.segundos, puntuales: (x) => x.puntuales, retardos: (x) => x.retardos,
  puntualidad: (x) => (x.conEntrada ? x.puntuales / x.conEntrada : -1),
};
function ordenar(personas, orden, asc) {
  const grupo = (x) => (x.rol === "docente" ? 0 : 1);
  const porNombre = (a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es");
  const v = valorOrden[orden];
  return [...personas].sort((a, b) => grupo(a) - grupo(b)
    || (v ? (asc ? v(a) - v(b) : v(b) - v(a)) : 0)
    || (orden === "nombre" && !asc ? porNombre(b, a) : porNombre(a, b)));
}

/* Arma el contenido (independiente del Word) */
function armar(usuarios, checadas, permisos, sem, filtro) {
  // Días con permiso que justifican la llegada (todo menos salida anticipada)
  const justificados = new Set();
  permisos.forEach((p) => { if (p.tipo !== "salida_anticipada") justificados.add(`${p.usuario_id}|${p.fecha}`); });

  const por = new Map();
  checadas.forEach((c) => {
    if (!c.usuario_id) return;
    if (!por.has(c.usuario_id)) por.set(c.usuario_id, []);
    por.get(c.usuario_id).push(c);
  });

  return usuarios
    .filter((u) => ROLES_QUE_CHECAN.includes(u.rol) && u.activo !== false && por.has(u.id))
    .filter((u) => !filtro || u.rol === filtro)
    .sort((a, b) => (a.rol === b.rol ? 0 : a.rol === "docente" ? -1 : 1) || (a.nombre || "").localeCompare(b.nombre || "", "es"))
    .map((u) => {
      const regs = por.get(u.id);
      const mes = Object.fromEntries(sem.meses.map(([a, m]) => [`${a}-${pad(m + 1)}`, 0]));
      let dias = 0, segundos = 0, conEntrada = 0, puntuales = 0, retardos = 0;
      regs.forEach((c) => {
        const s = c.segundos || 0;
        segundos += s;
        const k = c.fecha.slice(0, 7);
        if (k in mes) mes[k] += s;
        if (c.entrada && c.salida) dias++;
        const e = hhmm(c.entrada);
        if (!e || justificados.has(`${u.id}|${c.fecha}`)) return;
        conEntrada++;
        if (e <= HORA_ENTRADA) puntuales++; else retardos++;
      });
      return { nombre: nombreCon(u), rol: u.rol, dias, segundos, conEntrada, puntuales, retardos, mes };
    });
}

/* ---------------------------- Word ---------------------------- */
async function generarWord({ personas, sem, elaboro }) {
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType,
    BorderStyle, Header, Footer, ImageRun, PageNumber, ShadingType, TableLayoutType, VerticalAlign } = d;

  const VERDE = "1F7A3F", GRIS = "4A5A4F", FONDO = "E8F3EC", LINEA = "B7C9BD", ROJO = "B91C1C";
  const FUENTE = "Arial";
  const t = (text, o = {}) => new TextRun({ text, font: FUENTE, size: o.size || 18, bold: o.bold, color: o.color, italics: o.italics });
  const p = (hijos, o = {}) => new Paragraph({ children: Array.isArray(hijos) ? hijos : [hijos], alignment: o.align,
    spacing: { before: o.antes || 0, after: o.despues ?? 60 }, keepNext: o.keepNext, keepLines: o.keepNext });
  const borde = { style: BorderStyle.SINGLE, size: 4, color: LINEA };
  const bordes = { top: borde, bottom: borde, left: borde, right: borde, insideHorizontal: borde, insideVertical: borde };
  const celda = (texto, ancho, o = {}) => new TableCell({
    width: { size: ancho, type: WidthType.DXA },
    shading: o.fondo ? { type: ShadingType.CLEAR, color: "auto", fill: o.fondo } : undefined,
    verticalAlign: VerticalAlign.CENTER,
    margins: { top: 30, bottom: 30, left: 60, right: 60 },
    children: [p(t(texto, { bold: o.bold, size: o.size || 16, color: o.color }), { align: o.align, despues: 0 })],
  });
  const tabla = (anchos, encab, filas) => new Table({
    width: { size: anchos.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: anchos, layout: TableLayoutType.FIXED, borders: bordes,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true,
        children: encab.map(([txt, al], i) => celda(txt, anchos[i], { bold: true, fondo: FONDO, color: VERDE, align: al, size: 15 })) }),
      ...filas.map((f) => new TableRow({ cantSplit: true,
        children: f.map(([txt, al, o], i) => celda(txt, anchos[i], { align: al, ...(o || {}) })) })),
    ],
  });

  const logo = await logoPNG();
  const C = AlignmentType.CENTER, R = AlignmentType.RIGHT, L = AlignmentType.LEFT;

  const encabezado = new Header({ children: [
    new Table({
      width: { size: 9792, type: WidthType.DXA }, columnWidths: [2000, 7792], layout: TableLayoutType.FIXED,
      borders: { top: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE }, right: { style: BorderStyle.NONE },
        insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE },
        bottom: { style: BorderStyle.SINGLE, size: 18, color: VERDE } },
      rows: [new TableRow({ children: [
        new TableCell({ width: { size: 2000, type: WidthType.DXA }, children: [
          logo ? new Paragraph({ children: [new ImageRun({ type: "png", data: logo.buf,
            transformation: { width: Math.round(62 * logo.w / logo.h), height: 62 } })] }) : p(t("")),
        ] }),
        new TableCell({ width: { size: 7792, type: WidthType.DXA }, children: [
          p(t("SEMS - DGETAYCM", { size: 14, bold: true, color: GRIS }), { align: R, despues: 0 }),
          p(t("Centro de Bachillerato Tecnológico Agropecuario No. 291", { size: 20, bold: true, color: VERDE }), { align: R, despues: 0 }),
          p(t("“Ignacio Ramírez Calzada”", { size: 17, bold: true }), { align: R, despues: 0 }),
          p(t("C.C.T. 23DTA0291Z · Departamento de Recursos Humanos", { size: 15, color: GRIS }), { align: R, despues: 80 }),
        ] }),
      ] })],
    }),
  ] });

  const pie = new Footer({ children: [
    p(t("Carretera Federal 184, Km 121, Dziuché, Quintana Roo, C.P. 77800", { size: 14, color: GRIS }), { align: C, despues: 0 }),
    new Paragraph({ alignment: C, children: [
      t(`Reporte Semestral de Asistencias · ${sem.nombre} · Página `, { size: 14, color: GRIS }),
      new TextRun({ children: [PageNumber.CURRENT], font: FUENTE, size: 14, color: GRIS }),
      t(" de ", { size: 14, color: GRIS }),
      new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FUENTE, size: 14, color: GRIS }),
    ] }),
  ] });

  const cuerpo = [];
  cuerpo.push(p(t("Reporte Semestral de Asistencias", { size: 30, bold: true, color: VERDE }), { align: C, antes: 120, despues: 40 }));
  cuerpo.push(p(t(`Semestre ${sem.nombre}`, { size: 22, bold: true }), { align: C, despues: 40 }));
  const hoy = new Date();
  cuerpo.push(p(t(`Fecha de emisión: ${hoy.getDate()} de ${MESES[hoy.getMonth()]} de ${hoy.getFullYear()}`, { size: 16, color: GRIS }), { align: C, despues: 200 }));

  const grupos = ["docente", "personal_administrativo"]
    .map((rol) => [rol, personas.filter((x) => x.rol === rol)]).filter(([, l]) => l.length);

  // 1. Horas y puntualidad
  cuerpo.push(p(t("1. Horas trabajadas y puntualidad", { size: 22, bold: true, color: VERDE }), { despues: 80, keepNext: true }));
  grupos.forEach(([rol, lista]) => {
    cuerpo.push(p(t(NOMBRE_ROL[rol], { size: 19, bold: true }), { antes: 120, despues: 60, keepNext: true }));
    cuerpo.push(tabla([450, 3342, 900, 1100, 1000, 1000, 1000, 1000],
      [["No.", C], ["Trabajador", L], ["Días trab.", C], ["Horas totales", C], ["Días con entrada", C], ["Puntuales", C], ["Retardos", C], ["Puntualidad", C]],
      lista.map((x, i) => [[String(i + 1), C], [x.nombre, L], [String(x.dias), C], [horas(x.segundos) || "0:00", C, { bold: true }],
        [String(x.conEntrada), C], [String(x.puntuales), C], [String(x.retardos), C, x.retardos ? { color: ROJO, bold: true } : undefined],
        [porcentaje(x.puntuales, x.conEntrada), C, { bold: true }]])));
  });
  cuerpo.push(p(t(`Horas en formato horas:minutos. Entrada hasta las ${HORA_ENTRADA} es puntual; después de las ${HORA_ENTRADA} es retardo. `
    + "Los días con permiso (excepto salida anticipada) no cuentan para la puntualidad. Días trabajados: días con entrada y salida.",
  { size: 14, italics: true, color: GRIS }), { antes: 60, despues: 0 }));

  // 2. Horas por mes
  cuerpo.push(p(t("2. Horas por mes", { size: 22, bold: true, color: VERDE }), { antes: 320, despues: 80, keepNext: true }));
  const claves = sem.meses.map(([a, m]) => `${a}-${pad(m + 1)}`);
  grupos.forEach(([rol, lista]) => {
    cuerpo.push(p(t(NOMBRE_ROL[rol], { size: 19, bold: true }), { antes: 120, despues: 60, keepNext: true }));
    cuerpo.push(tabla([450, 3042, 850, 850, 850, 850, 850, 850, 1200],
      [["No.", C], ["Trabajador", L], ...sem.meses.map(([, m]) => [cap(MESES[m].slice(0, 3)), C]), ["Total", C]],
      lista.map((x, i) => [[String(i + 1), C], [x.nombre, L], ...claves.map((k) => [horas(x.mes[k]) || "—", C]),
        [horas(x.segundos) || "0:00", C, { bold: true }]])));
  });

  // 3. Observaciones generales
  cuerpo.push(p(t("3. Observaciones generales", { size: 22, bold: true, color: VERDE }), { antes: 320, despues: 80, keepNext: true }));
  cuerpo.push(new Table({
    width: { size: 9792, type: WidthType.DXA }, columnWidths: [9792], layout: TableLayoutType.FIXED, borders: bordes,
    rows: [new TableRow({ height: { value: 2200, rule: "atLeast" }, children: [new TableCell({ width: { size: 9792, type: WidthType.DXA },
      margins: { top: 100, bottom: 100, left: 120, right: 120 }, children: [p(t(""))] })] })],
  }));

  // Firmas
  const sinBordes = { top: { style: BorderStyle.NONE }, bottom: { style: BorderStyle.NONE }, left: { style: BorderStyle.NONE },
    right: { style: BorderStyle.NONE }, insideHorizontal: { style: BorderStyle.NONE }, insideVertical: { style: BorderStyle.NONE } };
  const firma = (titulo, nombre, cargo) => new TableCell({ width: { size: 4896, type: WidthType.DXA }, children: [
    p(t(titulo, { bold: true, size: 18 }), { align: C, despues: 700 }),
    p(t("_______________________________________", { color: GRIS }), { align: C, despues: 40 }),
    p(t(nombre || " ", { bold: true, size: 18 }), { align: C, despues: 0 }),
    p(t(cargo, { size: 16, color: GRIS }), { align: C, despues: 0 }),
  ] });
  cuerpo.push(p(t(""), { antes: 400, despues: 0, keepNext: true }));
  cuerpo.push(new Table({ width: { size: 9792, type: WidthType.DXA }, columnWidths: [4896, 4896], layout: TableLayoutType.FIXED, borders: sinBordes,
    rows: [new TableRow({ cantSplit: true, children: [
      firma("Elaboró", elaboro, "Jefe(a) del Departamento de Recursos Humanos"),
      firma("Vo. Bo.", "", "Dirección del plantel"),
    ] })] }));

  const doc = new Document({
    creator: "Mi portal CBTA 291", title: `Reporte Semestral de Asistencias - ${sem.nombre}`,
    styles: { default: { document: { run: { font: FUENTE, size: 18 } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1900, bottom: 1100, left: 1224, right: 1224, header: 400, footer: 400 } } },
      headers: { default: encabezado }, footers: { default: pie }, children: cuerpo,
    }],
  });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Reporte_Semestral_de_Asistencias_${sem.nombre.replace(/[^0-9A-Za-z]+/g, "_")}.docx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------------------- Pantalla ---------------------------- */
export default function ReporteSemestralRH({ usuarios = [] }) {
  const semestres = useMemo(listaSemestres, []);
  const [clave, setClave] = useState(semestres[0]);
  const [filtro, setFiltro] = useState("");
  const [orden, setOrden] = useState("nombre");
  const [asc, setAsc] = useState(true);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [generando, setGenerando] = useState(false);
  const sem = useMemo(() => semestre(clave), [clave]);

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true); setErr("");
      try {
        const [ch, pe] = await Promise.all([
          todas(() => supabase.from("checadas").select("usuario_id, fecha, entrada, salida, segundos")
            .gte("fecha", sem.desde).lte("fecha", sem.hasta).not("usuario_id", "is", null).order("fecha").order("id")),
          todas(() => supabase.from("permisos_personal").select("usuario_id, fecha, tipo")
            .gte("fecha", sem.desde).lte("fecha", sem.hasta).order("fecha").order("id")),
        ]);
        if (vivo) setDatos({ ch, pe });
      } catch (e) { if (vivo) { setErr(e.message); setDatos({ ch: [], pe: [] }); } }
      if (vivo) setCargando(false);
    })();
    return () => { vivo = false; };
  }, [sem]);

  const personas = useMemo(() => (datos ? ordenar(armar(usuarios, datos.ch, datos.pe, sem, filtro), orden, asc) : []),
    [datos, usuarios, sem, filtro, orden, asc]);
  /* Nombre: A→Z primero; números: de mayor a menor primero. Otro clic invierte. */
  const elegirOrden = (o) => {
    if (o === orden) setAsc(!asc);
    else { setOrden(o); setAsc(o === "nombre"); }
  };
  const Encab = ({ o, children, className = "px-2 py-2" }) => (
    <th className={className}>
      <button onClick={() => elegirOrden(o)} className={`inline-flex items-center gap-1 uppercase hover:text-slate-800 ${orden === o ? "text-[#1a2340] font-bold" : ""}`}>
        {children}{orden === o && <span aria-hidden>{asc ? "▲" : "▼"}</span>}
      </button>
    </th>
  );
  const elaboro = nombreCon(usuarios.find((u) => u.rol === "jefe_rh" && u.activo !== false));

  const descargar = async () => {
    setGenerando(true);
    try { await generarWord({ personas, sem, elaboro }); }
    catch (e) { alert("No se pudo generar el Word: " + (e.message || e)); }
    setGenerando(false);
  };

  return (
    <div className="space-y-3">
      <Card className="p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
            <CalendarRange size={19} className="text-[#1a2340]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-sm">Reporte Semestral de Asistencias</h3>
            <p className="text-sm text-slate-500">
              Horas totales trabajadas por cada trabajador en el semestre (agosto–enero o febrero–julio), sus horas por mes y su
              puntualidad: entrada hasta las {HORA_ENTRADA} es puntual; después, retardo. Se descarga en Word para editarlo.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" value={clave} onChange={(e) => setClave(e.target.value)}>
            {semestres.map((c) => <option key={c} value={c}>{semestre(c).nombre}</option>)}
          </select>
          <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
            <option value="">Todo el personal</option>
            <option value="docente">Solo docentes</option>
            <option value="personal_administrativo">Solo personal administrativo</option>
          </select>
          <div className="flex gap-2 min-w-0">
            <select className="flex-1 min-w-0 border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" value={orden}
              onChange={(e) => { setOrden(e.target.value); setAsc(e.target.value === "nombre"); }} aria-label="Ordenar por">
              {ORDENES.map(([v, t]) => <option key={v} value={v}>Ordenar por: {t}</option>)}
            </select>
            <button onClick={() => setAsc(!asc)} title={asc ? "Ascendente" : "Descendente"}
              className="shrink-0 border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white hover:bg-slate-50">
              {orden === "nombre" ? (asc ? "A→Z" : "Z→A") : (asc ? "Menor→mayor" : "Mayor→menor")}
            </button>
          </div>
        </div>
      </Card>

      {err && <Card className="p-3 text-sm text-rose-700 bg-rose-50 border-rose-200">No se pudo consultar: {err}</Card>}

      {cargando ? (
        <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" />Consultando el semestre…
        </Card>
      ) : personas.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          No hay registros del checador en el semestre {sem.nombre}.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 text-sm">
              <b>{personas.length}</b> trabajador{personas.length === 1 ? "" : "es"} con registros en {sem.nombre}
            </div>
            <button onClick={descargar} disabled={generando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1a2340] text-white text-sm font-semibold hover:bg-[#2a3660] disabled:opacity-50 transition">
              {generando ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
              {generando ? "Generando…" : "Descargar Word"}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <Encab o="nombre" className="text-left px-4 py-2">Trabajador</Encab><Encab o="dias">Días</Encab><Encab o="horas">Horas</Encab>
                  <Encab o="puntuales">Puntuales</Encab><Encab o="retardos">Retardos</Encab><Encab o="puntualidad">Puntualidad</Encab>
                </tr>
              </thead>
              <tbody>
                {personas.map((x, i) => (
                  <React.Fragment key={x.nombre + i}>
                    {(i === 0 || personas[i - 1].rol !== x.rol) && (
                      <tr className="bg-slate-50/60"><td colSpan={6} className="px-4 py-1.5 text-xs font-bold text-slate-600">{NOMBRE_ROL[x.rol]}</td></tr>
                    )}
                    <tr className="border-t border-slate-100">
                      <td className="px-4 py-2 break-words">{x.nombre}</td>
                      <td className="px-2 py-2 text-center">{x.dias}</td>
                      <td className="px-2 py-2 text-center font-semibold">{horas(x.segundos) || "0:00"}</td>
                      <td className="px-2 py-2 text-center">{x.puntuales}</td>
                      <td className={`px-2 py-2 text-center ${x.retardos ? "text-rose-600 font-semibold" : ""}`}>{x.retardos}</td>
                      <td className="px-2 py-2 text-center font-semibold">{porcentaje(x.puntuales, x.conEntrada)}</td>
                    </tr>
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
