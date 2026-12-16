/* ================================================================
   REPORTE MENSUAL DE ASISTENCIAS (Recursos Humanos)
   ----------------------------------------------------------------
   Lo emite Recursos Humanos con el Vo. Bo. de Dirección. Solo se
   muestra dentro del módulo de Recursos Humanos (Dirección y RH).

   Solo LEE: checadas y permisos del mes, las mismas tablas que ya
   consultan las pestañas "Todo el personal" y "Permisos". No guarda
   nada. Genera un Word (.docx) editable:
     1. Resumen del mes: una línea por trabajador.
     2. Detalle por trabajador: solo los días con registro o permiso
        (fecha, entrada, salida, horas y observación).
     3. Observaciones generales y firmas (Elaboró / Vo. Bo.).
   ================================================================ */
import React, { useState, useEffect, useMemo } from "react";
import { FileText, Loader2, Download } from "lucide-react";
import { supabase } from "./lib/supabase";
import { textoPermiso, fechaCorta as fechaCortaPermiso } from "./lib/permisos";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS_CORTOS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const ROLES_QUE_CHECAN = ["docente", "personal_administrativo"];

const Card = ({ children, className = "", ...r }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`} {...r}>{children}</div>
);

export const pad = (n) => String(n).padStart(2, "0");
export const hhmm = (t) => (t ? String(t).slice(0, 5) : "");
export const horas = (seg) => {
  if (!seg) return "";
  const h = Math.floor(seg / 3600), m = Math.floor((seg % 3600) / 60);
  return `${h}:${pad(m)}`;
};
const fechaCorta = (iso) => {
  const [a, m, d] = iso.split("-").map(Number);
  const f = new Date(a, m - 1, d);
  return `${DIAS_CORTOS[f.getDay()]} ${pad(d)}`;
};
export const nombreCon = (u) => [u?.tratamiento, u?.nombre].filter(Boolean).join(" ");
/* El checador entrega algunas notas en inglés */
const NOTAS = { late: "Retardo", "early leave": "Salida anticipada", holiday: "Día inhábil" };
/* Notas del checador que no se escriben en el reporte */
const NOTAS_OMITIDAS = ["absent", "missed punch"];
const omitida = (n) => NOTAS_OMITIDAS.includes(String(n || "").trim().toLowerCase());
const traduceNota = (n) => {
  const t = String(n || "").trim();
  if (omitida(t)) return "";
  return NOTAS[t.toLowerCase()] || t;
};

/* Todas las filas de una consulta, en páginas de 1000 */
export async function todas(consulta) {
  const salida = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta().range(desde, desde + 999);
    if (error) throw new Error(error.message);
    salida.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return salida;
}

/* Arma el contenido del reporte (independiente del Word) */
function armar(usuarios, checadas, permisos, soloId) {
  const porUsuario = new Map();
  const de = (id) => {
    if (!porUsuario.has(id)) porUsuario.set(id, new Map());
    return porUsuario.get(id);
  };
  checadas.forEach((c) => { if (c.usuario_id) de(c.usuario_id).set(c.fecha, { ...c, permisos: [] }); });
  const dia = (id, fecha) => {
    const dias = de(id);
    if (!dias.has(fecha)) dias.set(fecha, { fecha, permisos: [], reposiciones: [] });
    const d = dias.get(fecha);
    d.permisos = d.permisos || []; d.reposiciones = d.reposiciones || [];
    return d;
  };
  permisos.forEach((p) => {
    if (p.fecha >= p._desde && p.fecha <= p._hasta) dia(p.usuario_id, p.fecha).permisos.push(textoPermiso(p));
    // Intercambio de días: el día que asiste en su lugar también aparece
    if (p.fecha_reposicion && p.fecha_reposicion >= p._desde && p.fecha_reposicion <= p._hasta)
      dia(p.usuario_id, p.fecha_reposicion).reposiciones.push(`Asiste por intercambio del ${fechaCortaPermiso(p.fecha)}`);
  });

  return usuarios
    .filter((u) => ROLES_QUE_CHECAN.includes(u.rol) && u.activo !== false && porUsuario.has(u.id))
    .filter((u) => !soloId || u.id === soloId)
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"))
    .map((u) => {
      const dias = [...porUsuario.get(u.id).values()].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((d) => {
        const obs = [];
        const nota = traduceNota(d.nota);
        if (d.entrada && !d.salida) obs.push("Sin registro de salida");
        if (!d.entrada && d.salida) obs.push("Sin registro de entrada");
        if (!d.entrada && !d.salida && !d.permisos.length && !(d.reposiciones || []).length && !nota && !omitida(d.nota)) obs.push("Sin registro");
        if (nota) obs.push(nota);
        d.permisos.forEach((m) => obs.push(`Permiso: ${m}`));
        (d.reposiciones || []).forEach((m) => obs.push(m));
        const incompleto = !!(d.entrada || d.salida) && !(d.entrada && d.salida);
        return { fecha: d.fecha, entrada: hhmm(d.entrada), salida: hhmm(d.salida),
          segundos: d.segundos || 0, obs: obs.join(" · "), incompleto, permiso: d.permisos.length > 0,
          completo: !!(d.entrada && d.salida) };
      });
      return {
        nombre: nombreCon(u), rol: u.rol, dias,
        completos: dias.filter((d) => d.completo).length,
        incompletos: dias.filter((d) => d.incompleto).length,
        permisos: dias.reduce((n, d) => n + (d.permiso ? 1 : 0), 0),
        segundos: dias.reduce((n, d) => n + d.segundos, 0),
      };
    });
}

export async function logoPNG() {
  try {
    const r = await fetch(import.meta.env.BASE_URL + "logo.png");
    if (!r.ok) return null;
    const buf = await r.arrayBuffer();
    const url = URL.createObjectURL(new Blob([buf]));
    const dim = await new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth, i.naturalHeight]); i.onerror = () => ok(null); i.src = url; });
    URL.revokeObjectURL(url);
    return dim ? { buf, w: dim[0], h: dim[1] } : null;
  } catch { return null; }
}

/* ---------------------------- Word ---------------------------- */
async function generarWord({ personas, anio, mes, elaboro }) {
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType,
    BorderStyle, Header, Footer, ImageRun, PageNumber, ShadingType, TableLayoutType, VerticalAlign } = d;

  const VERDE = "1F7A3F", GRIS = "4A5A4F", FONDO = "E8F3EC", LINEA = "B7C9BD";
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
    margins: { top: 30, bottom: 30, left: 70, right: 70 },
    children: [p(t(texto, { bold: o.bold, size: o.size || 17, color: o.color }), { align: o.align, despues: 0 })],
  });
  const tabla = (anchos, encab, filas) => new Table({
    width: { size: anchos.reduce((a, b) => a + b, 0), type: WidthType.DXA },
    columnWidths: anchos, layout: TableLayoutType.FIXED, borders: bordes,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true,
        children: encab.map(([txt, al], i) => celda(txt, anchos[i], { bold: true, fondo: FONDO, color: VERDE, align: al })) }),
      ...filas.map((f) => new TableRow({ cantSplit: true,
        children: f.map(([txt, al, o], i) => celda(txt, anchos[i], { align: al, ...(o || {}) })) })),
    ],
  });

  const logo = await logoPNG();
  const C = AlignmentType.CENTER, R = AlignmentType.RIGHT, L = AlignmentType.LEFT;
  const nombreMes = `${MESES[mes]} de ${anio}`;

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
      t(`Reporte Mensual de Asistencias · ${nombreMes} · Página `, { size: 14, color: GRIS }),
      new TextRun({ children: [PageNumber.CURRENT], font: FUENTE, size: 14, color: GRIS }),
      t(" de ", { size: 14, color: GRIS }),
      new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FUENTE, size: 14, color: GRIS }),
    ] }),
  ] });

  const cuerpo = [];
  cuerpo.push(p(t("Reporte Mensual de Asistencias", { size: 30, bold: true, color: VERDE }), { align: C, antes: 120, despues: 40 }));
  cuerpo.push(p(t(`Mes de ${nombreMes}`, { size: 22, bold: true }), { align: C, despues: 40 }));
  const hoy = new Date();
  cuerpo.push(p(t(`Fecha de emisión: ${hoy.getDate()} de ${MESES[hoy.getMonth()]} de ${hoy.getFullYear()}`, { size: 16, color: GRIS }), { align: C, despues: 200 }));

  // 1. Detalle por trabajador
  cuerpo.push(p(t("1. Detalle por trabajador", { size: 22, bold: true, color: VERDE }), { despues: 80, keepNext: true }));
  personas.forEach((x, i) => {
    cuerpo.push(p([t(`${i + 1}. ${x.nombre}`, { size: 19, bold: true }),
      t(`   ·  ${x.completos} días completos · ${horas(x.segundos) || "0:00"} h · ${x.incompletos} incompletos · ${x.permisos} permisos`, { size: 15, color: GRIS })],
      { antes: 160, despues: 60, keepNext: true }));
    cuerpo.push(tabla([1300, 1100, 1100, 1000, 5292],
      [["Fecha", C], ["Entrada", C], ["Salida", C], ["Horas", C], ["Observaciones", L]],
      x.dias.map((dd) => [[fechaCorta(dd.fecha), C], [dd.entrada || "—", C], [dd.salida || "—", C], [horas(dd.segundos) || "—", C],
        [dd.obs, L, dd.incompleto ? { color: "B45309" } : undefined]])));
  });

  // 2. Resumen
  cuerpo.push(p(t("2. Resumen del mes", { size: 22, bold: true, color: VERDE }), { antes: 320, despues: 80, keepNext: true }));
  cuerpo.push(tabla([500, 4492, 1200, 1200, 1200, 1200],
    [["No.", C], ["Trabajador", L], ["Días completos", C], ["Horas", C], ["Registros incompletos", C], ["Permisos", C]],
    personas.map((x, i) => [[String(i + 1), C], [x.nombre, L], [String(x.completos), C], [horas(x.segundos) || "0:00", C],
      [String(x.incompletos), C, x.incompletos ? { color: "B45309", bold: true } : undefined], [String(x.permisos), C]])));
  cuerpo.push(p(t("Horas en formato horas:minutos. Un registro incompleto es un día con entrada sin salida, o al revés.", { size: 14, italics: true, color: GRIS }), { antes: 40, despues: 0 }));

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
    creator: "Mi portal CBTA 291", title: `Reporte Mensual de Asistencias - ${nombreMes}`,
    styles: { default: { document: { run: { font: FUENTE, size: 18 } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1900, bottom: 1100, left: 1224, right: 1224, header: 400, footer: 400 } } },
      headers: { default: encabezado }, footers: { default: pie }, children: cuerpo,
    }],
  });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Reporte_Mensual_de_Asistencias_${MESES[mes]}_${anio}.docx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------------------- Pantalla ---------------------------- */
export default function ReporteMensualRH({ usuarios = [] }) {
  const hoy = new Date();
  const [anio, setAnio] = useState(hoy.getFullYear());
  const [mes, setMes] = useState(hoy.getMonth());
  const [soloId, setSoloId] = useState("");
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [generando, setGenerando] = useState(false);

  /* Abre en el último mes con registros (el reporte del checador llega después) */
  const [ubicado, setUbicado] = useState(false);
  useEffect(() => {
    let vivo = true;
    supabase.from("checadas").select("fecha").order("fecha", { ascending: false }).limit(1).then(({ data }) => {
      if (!vivo) return;
      const u = data?.[0]?.fecha;
      if (u) { setAnio(+u.slice(0, 4)); setMes(+u.slice(5, 7) - 1); }
      setUbicado(true);
    });
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    if (!ubicado) return;
    let vivo = true;
    (async () => {
      setCargando(true); setErr("");
      const desde = `${anio}-${pad(mes + 1)}-01`;
      const hasta = `${anio}-${pad(mes + 1)}-${pad(new Date(anio, mes + 1, 0).getDate())}`;
      try {
        const [ch, pe] = await Promise.all([
          todas(() => supabase.from("checadas").select("usuario_id, fecha, entrada, salida, segundos, nota")
            .gte("fecha", desde).lte("fecha", hasta).not("usuario_id", "is", null).order("fecha").order("id")),
          todas(() => supabase.from("permisos_personal").select("usuario_id, fecha, motivo, tipo, hora_salida, fecha_reposicion")
            .or(`and(fecha.gte.${desde},fecha.lte.${hasta}),and(fecha_reposicion.gte.${desde},fecha_reposicion.lte.${hasta})`)
            .order("fecha").order("id")),
        ]);
        if (vivo) setDatos({ ch, pe: pe.map((p) => ({ ...p, _desde: desde, _hasta: hasta })) });
      } catch (e) { if (vivo) { setErr(e.message); setDatos({ ch: [], pe: [] }); } }
      if (vivo) setCargando(false);
    })();
    return () => { vivo = false; };
  }, [anio, mes, ubicado]);

  const personas = useMemo(() => (datos ? armar(usuarios, datos.ch, datos.pe, soloId) : []), [datos, usuarios, soloId]);
  const elaboro = nombreCon(usuarios.find((u) => u.rol === "jefe_rh" && u.activo !== false));

  const anios = [];
  for (let a = hoy.getFullYear(); a >= 2025; a--) anios.push(a);

  const descargar = async () => {
    setGenerando(true);
    try { await generarWord({ personas, anio, mes, elaboro }); }
    catch (e) { alert("No se pudo generar el Word: " + (e.message || e)); }
    setGenerando(false);
  };

  return (
    <div className="space-y-3">
      <Card className="p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
            <FileText size={19} className="text-[#1a2340]" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-sm">Reporte Mensual de Asistencias</h3>
            <p className="text-sm text-slate-500">
              Entradas y salidas de cada trabajador en el mes, con un resumen al inicio y un apartado de
              Observaciones generales al final. Se descarga en Word para editarlo; lo emite Recursos Humanos con el Vo. Bo. de Dirección.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" value={mes} onChange={(e) => setMes(+e.target.value)}>
            {MESES.map((m, i) => <option key={m} value={i}>{m.charAt(0).toUpperCase() + m.slice(1)}</option>)}
          </select>
          <select className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white" value={anio} onChange={(e) => setAnio(+e.target.value)}>
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <select className="col-span-2 border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white min-w-0" value={soloId} onChange={(e) => setSoloId(e.target.value)}>
            <option value="">Todo el personal</option>
            {usuarios.filter((u) => ROLES_QUE_CHECAN.includes(u.rol) && u.activo !== false)
              .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"))
              .map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
          </select>
        </div>
      </Card>

      {err && <Card className="p-3 text-sm text-rose-700 bg-rose-50 border-rose-200">No se pudo consultar: {err}</Card>}

      {cargando ? (
        <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" />Consultando el mes…
        </Card>
      ) : personas.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          No hay registros del checador ni permisos en {MESES[mes]} de {anio}{soloId ? " para esta persona" : ""}.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 text-sm">
              <b>{personas.length}</b> trabajador{personas.length === 1 ? "" : "es"} con registros en {MESES[mes]} de {anio}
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
                <tr><th className="text-left px-4 py-2">Trabajador</th><th className="px-2 py-2">Días</th><th className="px-2 py-2">Horas</th><th className="px-2 py-2">Incompl.</th><th className="px-2 py-2">Permisos</th></tr>
              </thead>
              <tbody>
                {personas.map((x) => (
                  <tr key={x.nombre} className="border-t border-slate-100">
                    <td className="px-4 py-2 break-words">{x.nombre}</td>
                    <td className="px-2 py-2 text-center">{x.completos}</td>
                    <td className="px-2 py-2 text-center">{horas(x.segundos) || "0:00"}</td>
                    <td className={`px-2 py-2 text-center ${x.incompletos ? "text-amber-600 font-semibold" : ""}`}>{x.incompletos}</td>
                    <td className="px-2 py-2 text-center">{x.permisos}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
