import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  LayoutDashboard, Upload, BookOpen, Trophy, Award, FileText, Settings,
  GraduationCap, Bell, Search, LogOut, CheckCircle2, XCircle, Clock,
  AlertTriangle, ChevronRight, Users, Target, TrendingUp, FileCheck,
  Download, Filter, Plus, Pencil, Trash2, Eye, Medal, Star, Loader2,
  FolderOpen, User, Activity, ShieldCheck, Menu, X, Megaphone,
  Paperclip, Link2, Archive, Send, Sparkles, CalendarDays, ScanLine, RefreshCw, FileSpreadsheet,
  Image as ImageIcon, HardDrive, History
, Save, ChevronDown, Handshake } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie,
  Cell, LineChart, Line, Legend, CartesianGrid, LabelList
} from "recharts";

/* ================================================================
   SISTEMA DE SEGUIMIENTO Y DESARROLLO DOCENTE
   Versión web autoalojada: interfaz en GitHub Pages, datos y
   archivos en Supabase, extracción con IA vía función Edge (Gemini).
   ================================================================ */

import { supabase, configurada } from "./lib/supabase";
import { textoPermiso } from "./lib/permisos";
import { temaActivo, variablesTema, FranjaTema, AdornoTema, MensajeTema, LluviaTema, ConfigTemas } from "./Temas";
import {
  cargarTodo, sincronizar, guardarArchivo, leerArchivo, eliminarArchivo,
  extraerConIA, crearDocente, restablecerPassword, cambiarEmailDocente,
  marcarEnterado, MAX_FILE_B64, registrarAcceso, guardarEntrega, borrarEntrega,
} from "./lib/nube";
const Asistencia = React.lazy(() => import("./Asistencia"));
const AsistenciaBaetam = React.lazy(() => import("./AsistenciaBaetam"));
const AsistenciaDocente = React.lazy(() => import("./AsistenciaDocente"));
const ResumenRH = React.lazy(() => import("./AsistenciaDocente").then(m => ({ default: m.ResumenRH })));
const Finanzas = React.lazy(() => import("./Finanzas"));
const Ausentes = React.lazy(() => import("./Ausentes"));
const Siseems = React.lazy(() => import("./Siseems"));
const ServicioSocial = React.lazy(() => import("./ServicioSocial"));
const ResumenServicioSocial = React.lazy(() => import("./ServicioSocial").then(m => ({ default: m.ResumenServicioSocial })));
const Bitacora = React.lazy(() => import("./Bitacora"));
import { VistaDocumento, posiblesDuplicados, AvisoDuplicados } from "./Revision";
const ExpedientesIncompletos = React.lazy(() => import("./ExpedientesIncompletos"));
const ArchivosSobrantes = React.lazy(() => import("./ArchivosSobrantes"));
const ConstanciasEntregas = React.lazy(() => import("./ConstanciasEntregas"));
const Paec = React.lazy(() => import("./Paec")); import { Sprout as IconoPaec } from "lucide-react"; // PAEC
import {
  soportaPush, esIOS, instaladoEnInicio, permisoActual,
  activarNotificaciones, desactivarNotificaciones, estaActivo, enviarPush, registrarServicio,
} from "./lib/push";

const CATEGORIAS = [
  "Formación pedagógica", "Evaluación", "Tecnología educativa",
  "Inteligencia artificial", "Matemáticas", "Ciencias", "Lenguaje",
  "Inclusión educativa", "Habilidades socioemocionales", "Gestión escolar", "Otro"
];

/* Código de colores único para estados en todo el portal:
   verde = completo/validado · ámbar = pendiente · rojo = falta/rechazado
   azul = información · gris = neutro · violeta = pase de salida */
const TONO = {
  ok: "bg-emerald-100 text-emerald-800",
  pendiente: "bg-amber-100 text-amber-800",
  error: "bg-rose-100 text-rose-800",
  info: "bg-sky-100 text-sky-800",
  neutro: "bg-slate-100 text-slate-600",
  apagado: "bg-slate-200 text-slate-500",
};

const ESTADOS_CERT = {
  procesando: { label: "Procesando", color: TONO.neutro },
  revision_docente: { label: "Pendiente de revisión del docente", color: TONO.info },
  pendiente_validacion: { label: "Pendiente de validación", color: TONO.pendiente },
  validada: { label: "Validada", color: TONO.ok },
  rechazada: { label: "Rechazada", color: TONO.error },
};

const ESTADOS_GRADO = {
  sin_documento: { label: "Sin documento", color: TONO.neutro },
  cargado: { label: "Documento cargado", color: TONO.info },
  pendiente: { label: "Pendiente de validación", color: TONO.pendiente },
  validado: { label: "Validado", color: TONO.ok },
  rechazado: { label: "Rechazado", color: TONO.error },
};

const NIVELES = ["Licenciatura", "Maestría", "Doctorado"];

/* ---- Roles ----
   admin           → administrador general
   jefe_formacion  → Jefe del Depto. de Formación Docente
   jefe_academico  → Jefe del Depto. Académico y de Competencias Docentes
   docente         → personal docente */
const NOMBRE_ROL = {
  admin: "Administración general",
  jefe_formacion: "Jefe de Formación Docente",
  jefe_academico: "Jefe Académico y de Competencias",
  administrativo: "Control escolar",
  coord_tutorias: "Coordinación de Tutorías",
  jefe_rh: "Jefe de Recursos Humanos",
  jefe_vinculacion: "Jefe de Vinculación",
  personal_administrativo: "Personal administrativo",
  coord_baetam: "Coordinación BAETAM",
  docente: "Docente",
};
const esRolValidador = (r) => r === "admin" || r === "jefe_formacion";
const esRolAcademico = (r) => r === "admin" || r === "jefe_academico";
const esRolControlEscolar = (r) => r === "admin" || r === "administrativo";
const esRolTutorias = (r) => r === "admin" || r === "coord_tutorias";
const esRolRH = (r) => r === "admin" || r === "jefe_rh";
/* Asistencia BAETAM: aparte de la escolarizada, con su propio padrón */
const esRolBaetam = (r) => r === "admin" || r === "coord_baetam";
/* Vinculación (servicio social): Dirección y el Jefe de Vinculación */
const esRolVinculacion = (r) => r === "admin" || r === "jefe_vinculacion";
/* Pueden subir y editar calendarios */
const esEditorCalendario = (r) => esRolAcademico(r) || r === "jefe_vinculacion";
/* Roles que tienen un tablero de inicio. Los demás aterrizan en su
   pantalla de trabajo: si esta lista no existiera, cualquier rol
   nuevo caería en el tablero del docente por omisión. */
const tieneTablero = (r) =>
  r === "admin" || r === "jefe_formacion" || r === "jefe_academico" || r === "docente" || r === "jefe_rh"
  || r === "jefe_vinculacion";
/* Pantalla en la que inicia cada rol al entrar */
const paginaInicial = (r) =>
  tieneTablero(r) ? "dashboard"
  : r === "administrativo" ? "asistencia"
  : r === "coord_tutorias" ? "tutorias"
  : r === "coord_baetam" ? "asistencia_baetam"
  : r === "personal_administrativo" || r === "jefe_rh" ? "asistencia_docente"
  : "avisos";
/* Quiénes ven su tarjeta de tiempo del checador: el personal docente,
   el personal administrativo y quien administra Recursos Humanos. */
const veAsistenciaDocente = (r) =>
  r === "docente" || r === "personal_administrativo" || esRolRH(r);
const esRolComunicador = (r) => r !== "docente" && r !== "personal_administrativo";

/* ---- Programas de estudio ----
   Las mallas conviven en cuatro rubros. De cada uno sale un número de
   planeaciones distinto:
     propósitos   → una por propósito (1.º y 3.er semestre)
     progresiones → una por progresión (5.º semestre)
     BAETAM       → una sola, sea cual sea el programa
     módulos      → tres por semestre                                  */
const RUBROS_PROGRAMA = [
  ["propositos", "Propósitos", "1.º y 3.er semestre · una planeación por propósito"],
  ["progresiones", "Progresiones", "5.º semestre · una planeación por progresión"],
  ["baetam", "BAETAM", "Todos los semestres · una sola planeación"],
  ["modulos", "Módulos profesionales", "Todos los semestres · tres planeaciones"],
];
const nombreRubro = (r) => (RUBROS_PROGRAMA.find(x => x[0] === r) || ["", r || "Sin rubro"])[1];

/* Semestre al que pertenece un grupo ("3° B", "BAETAM 1° A", "5°C"). */
function semestreDeGrupo(grupo) {
  const m = normTexto(grupo).match(/\b([135])\b/);
  return m ? Number(m[1]) : null;
}

/* Rubro que corresponde a una asignatura según su semestre:
   1.º y 3.er van por propósitos; 5.º por progresiones. */
const rubroDeSemestre = (sem) => (sem === 5 ? "progresiones" : sem ? "propositos" : null);

/* ---- Avisos y circulares ---- */
const TIPOS_AVISO = ["Circular", "Curso", "Reunión", "Información general", "Actividad", "Importante", "Urgente"];
const PRIORIDADES = ["Normal", "Importante", "Urgente"];
const COLOR_PRIORIDAD = {
  Normal:     { chip: TONO.neutro,    borde: "border-slate-200", punto: "" },
  Importante: { chip: TONO.pendiente, borde: "border-amber-300", punto: "🟠" },
  Urgente:    { chip: TONO.error,     borde: "border-rose-400",  punto: "🔴" },
};
const ESTADO_AVISO = { draft: "Borrador", scheduled: "Programado", published: "Publicado", archived: "Archivado" };
/* Fecha y hora legibles de un aviso programado */
const fmtProgramado = (iso) => iso ? new Date(iso).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Cancun" }) : "";
/* Valor por omisión para programar: mañana a las 7:00 a.m. (hora local) */
const mananaSieteAM = () => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 0, 0, 0); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T07:00`; };

/* Las insignias cubren las dos áreas del trabajo docente: la capacitación
   y el cumplimiento de planeaciones, planes de trabajo e informes. */
const LOGROS_DEF = [
  // --- Capacitación ---
  { clave: "primer_curso", nombre: "Primer curso registrado", icono: "🎓", area: "Capacitación", desc: "Tu primera constancia validada" },
  { clave: "h20", nombre: "20 horas acumuladas", icono: "⏱️", area: "Capacitación", desc: "20 horas de capacitación validadas" },
  { clave: "h50", nombre: "50 horas acumuladas", icono: "🔥", area: "Capacitación", desc: "50 horas de capacitación validadas" },
  { clave: "h100", nombre: "100 horas acumuladas", icono: "💎", area: "Capacitación", desc: "100 horas de capacitación validadas" },
  { clave: "meta", nombre: "Meta anual alcanzada", icono: "🏁", area: "Capacitación", desc: "Alcanzaste tu meta del ciclo" },
  // --- Planeaciones, planes de trabajo e informes ---
  { clave: "primera_entrega", nombre: "Primera entrega", icono: "📄", area: "Planeaciones", desc: "Subiste tu primera planeación, plan o informe" },
  { clave: "avance50", nombre: "Media asignación cubierta", icono: "📈", area: "Planeaciones", desc: "50% de tus entregas del semestre" },
  { clave: "planeaciones_completas", nombre: "Planeaciones completas", icono: "📚", area: "Planeaciones", desc: "Todas las planeaciones que te corresponden" },
  { clave: "comisiones_completas", nombre: "Comisiones al día", icono: "🗂️", area: "Planeaciones", desc: "Planes de trabajo e informes de tus comisiones" },
  { clave: "entrega_total", nombre: "Asignación completa", icono: "✅", area: "Planeaciones", desc: "100% de tus entregas del semestre" },
];

/* Insignias retiradas del sistema. Los registros antiguos siguen en la
   base de datos (no se borra nada), pero ya no se muestran ni se cuentan:
   - "top3": Top 3 en capacitación.
   - "puntual": Entrega anticipada. Los informes se entregan al término de
     cada parcial, así que no era posible adelantarse. */
const LOGROS_RETIRADOS = ["top3", "puntual"];
const logroVigente = (claveConCiclo) =>
  !LOGROS_RETIRADOS.includes(String(claveConCiclo).split("@")[0]);

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/* Imágenes institucionales (archivos dentro de la carpeta /public) */
const LOGO = import.meta.env.BASE_URL + "logo.png";
const MASCOTA = import.meta.env.BASE_URL + "mascota.png";
const hoy = () => new Date().toISOString().slice(0, 10);
const ahora = () => new Date().toISOString();

const fmtFecha = (f) => {
  if (!f) return "—";
  try {
    const d = new Date(f + (f.length === 10 ? "T12:00:00" : ""));
    return d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
  } catch { return f; }
};

/* ---------------- Lógica de negocio ------------------------------ */

const certsDeCiclo = (certs, ciclo) =>
  ciclo === "historico" ? certs : certs.filter(c => c.ciclo === ciclo);

/* Formación complementaria: los DIPLOMADOS suman horas de capacitación
   (las especialidades, certificaciones y otros estudios no). Cuentan en
   el ciclo de su fecha, igual que las constancias. Las horas salen del
   campo "horas"; en registros anteriores se leen de la duración
   escrita (p. ej. "120 horas"). */
const compSumaHoras = (c) => c.tipo === "Diplomado";
const horasDeComp = (c) => {
  const n = Number(c.horas);
  if (n > 0) return n;
  const m = String(c.duracion || "").match(/(\d+(?:[.,]\d+)?)\s*(h\b|hr|hrs|hora)/i);
  return m ? Number(m[1].replace(",", ".")) : 0;
};
const cicloDeComp = (c) => cicloDeFecha(c.fecha || null);
const horasComp = (db, docenteId, ciclo, estado) =>
  (db.comp || []).filter(c => c.docenteId === docenteId && compSumaHoras(c) && c.estado === estado
    && (ciclo === "historico" || cicloDeComp(c) === ciclo))
    .reduce((s, c) => s + horasDeComp(c), 0);

const horasValidadas = (db, docenteId, ciclo) =>
  certsDeCiclo(db.certs, ciclo).filter(c => c.docenteId === docenteId && c.estado === "validada")
    .reduce((s, c) => s + (Number(c.datos.horas) || 0), 0)
  + horasComp(db, docenteId, ciclo, "validado");

const horasPendientes = (db, docenteId, ciclo) =>
  certsDeCiclo(db.certs, ciclo).filter(c => c.docenteId === docenteId &&
    ["pendiente_validacion", "revision_docente", "procesando"].includes(c.estado))
    .reduce((s, c) => s + (Number(c.datos.horas) || 0), 0)
  + horasComp(db, docenteId, ciclo, "pendiente");

const metaDe = (db, docenteId) =>
  db.config.metasPorDocente[docenteId] ?? db.config.metaAnual;

const semaforoDe = (db, pct) =>
  pct >= db.config.semVerde ? "verde" : pct >= db.config.semAmarillo ? "amarillo" : "rojo";

const SEM_COLORS = { verde: "#2E7D5B", amarillo: "#D9A404", rojo: "#C9463D" };

/* Desempate final de todos los rankings: orden alfabético.
   Sin esto, quienes empatan en todos los criterios quedaban en el
   orden en que venían los datos, que es arbitrario y da la impresión
   de que el sistema favorece a alguien. */
const porNombre = (a, b) =>
  (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" });

/* Nombre con su tratamiento (Lic., Ing., Mtra., Dr.…). El tratamiento lo
   calcula el servidor según el título validado más alto y el sexo de la
   ficha; si no hay títulos validados, queda solo el nombre. */
const nombreT = (u) => u ? `${u.tratamiento ? u.tratamiento + " " : ""}${(u.nombre || "").trim()}` : "";

/* Asigna el lugar a cada persona reconociendo los empates: quienes
   tienen el mismo valor comparten lugar, y el siguiente salta según
   cuántos iban empatados (1, 1, 3…), como en los rankings deportivos. */
function conLugares(lista, valorDe) {
  let lugar = 0, previo = null;
  return lista.map((r, i) => {
    const v = valorDe(r);
    if (previo === null || v !== previo) { lugar = i + 1; previo = v; }
    return { ...r, lugar, empatado: false };
  }).map((r, i, arr) => ({
    ...r,
    empatado: arr.filter(x => x.lugar === r.lugar).length > 1,
  }));
}

const rankingDe = (db, ciclo) =>
  db.users.filter(u => u.rol === "docente" && u.activo)
    .map(u => ({ ...u, horas: horasValidadas(db, u.id, ciclo) }))
    .sort((a, b) => b.horas - a.horas || porNombre(a, b));

/* Ranking de cumplimiento de entregas (planeaciones, planes e informes).
   Ordena por porcentaje de avance; a igual porcentaje, gana quien más
   entregas haya cubierto en términos absolutos, y si aun así empatan,
   se ordena alfabéticamente. */
const rankingEntregas = (db, ciclo, periodo) =>
  db.users.filter(u => u.rol === "docente" && u.activo)
    .map(u => {
      const asig = asignacionDe(db, u.id, ciclo, periodo);
      const av = asig ? avanceDe(db, asig) : { requeridas: 0, entregadas: 0, pct: 0, indeterminado: false };
      return { ...u, ...av, conAsignacion: !!asig };
    })
    .sort((a, b) => b.pct - a.pct || b.entregadas - a.entregadas || porNombre(a, b));

/* Ranking general del docente: combina capacitación y entregas.
   Ambas mitades valen lo mismo (50 y 50) para que ninguna eclipse a la
   otra, y la de capacitación se mide contra la meta anual del plantel. */
function rankingGeneral(db, ciclo, periodo) {
  const meta = Number(db.config.metaAnual) || 0;
  return db.users.filter(u => u.rol === "docente" && u.activo)
    .map(u => {
      const horas = horasValidadas(db, u.id, ciclo);
      const asig = asignacionDe(db, u.id, ciclo, periodo);
      const av = asig ? avanceDe(db, asig) : null;
      const pctCap = meta ? Math.min(100, Math.round(100 * horas / meta)) : (horas > 0 ? 100 : 0);
      const pctEnt = av && av.requeridas ? av.pct : null;
      // Si el docente aún no tiene asignación, su puntaje se basa solo en
      // capacitación: no se le penaliza por algo que no le han cargado.
      const puntos = pctEnt === null ? pctCap : Math.round(0.5 * pctCap + 0.5 * pctEnt);
      return { ...u, horas, pctCap, pctEnt, av, puntos };
    })
    .sort((a, b) => b.puntos - a.puntos || b.horas - a.horas || porNombre(a, b));
}

function detectarDuplicado(db, cert) {
  const norm = (s) => (s || "").toString().toLowerCase().trim();
  return db.certs.find(c => {
    if (c.id === cert.id || c.docenteId !== cert.docenteId || c.estado === "rechazada") return false;
    if (cert.datos.folio && c.datos.folio && norm(c.datos.folio) === norm(cert.datos.folio)) return true;
    let pts = 0;
    if (norm(c.datos.curso) && norm(c.datos.curso) === norm(cert.datos.curso)) pts += 2;
    if (c.datos.fecha_termino && c.datos.fecha_termino === cert.datos.fecha_termino) pts += 1;
    if (Number(c.datos.horas) && Number(c.datos.horas) === Number(cert.datos.horas)) pts += 1;
    return pts >= 3;
  });
}

// Las insignias se ganan dentro de cada ciclo escolar: la clave guardada
// combina el logro y el ciclo (por ejemplo "h20@2025-2026"), de modo que
// un docente vuelve a conquistarlas cada ciclo.
const claveLogro = (clave, ciclo) => `${clave}@${ciclo}`;

function otorgarLogros(db, docenteId, cicloRef) {
  const ciclo = cicloRef || db.config.cicloActual;
  const tiene = (clave) => db.logros.some(l => l.docenteId === docenteId && l.clave === claveLogro(clave, ciclo));
  const dar = (clave) => {
    if (tiene(clave)) return;
    db.logros.push({ id: uid(), docenteId, clave: claveLogro(clave, ciclo), ciclo, fecha: ahora() });
    const def = LOGROS_DEF.find(l => l.clave === clave);
    notificar(db, docenteId, `🏅 Insignia obtenida (ciclo ${ciclo}): ${def.nombre}`);
  };
  const h = horasValidadas(db, docenteId, ciclo);
  const nCursos = db.certs.filter(c => c.docenteId === docenteId && c.estado === "validada" && c.ciclo === ciclo).length;
  if (nCursos >= 1) dar("primer_curso");
  if (h >= 20) dar("h20");
  if (h >= 50) dar("h50");
  if (h >= 100) dar("h100");
  if (h >= metaDe(db, docenteId)) dar("meta");

  /* --- Insignias de planeaciones, planes de trabajo e informes ---
     Se calculan sobre la asignación del semestre en curso. */
  const asig = asignacionDe(db, docenteId, ciclo, periodoDeFecha());
  if (!asig) return;
  const entregasSem = db.entregas.filter(e => e.docenteId === docenteId
    && e.ciclo === ciclo && (e.periodo || "ago-ene") === (asig.periodo || "ago-ene"));
  if (entregasSem.length >= 1) dar("primera_entrega");

  const av = avanceDe(db, asig);
  if (av.requeridas > 0) {
    if (av.entregadas >= Math.ceil(av.requeridas / 2)) dar("avance50");
    if (av.entregadas >= av.requeridas && !av.indeterminado) {
      dar("entrega_total");
    }
  }

  // Por bloques: planeaciones (grupo y módulos) y comisiones (planes e informes)
  const encargos = encargosDe(db, asig);
  const cubierto = (tipos, filtro) => {
    const items = encargos.filter(filtro);
    if (!items.length) return false;
    return items.every(e => tipos.every(t => {
      const n = e.requisitos[t];
      if (n === null) return false;   // requisito sin definir: no cuenta
      if (!n) return true;
      return entregasDe(db, docenteId, ciclo, e.clave, t, asig.periodo || "ago-ene").length >= n;
    }));
  };
  if (cubierto(["planeacion"], e => e.tipo === "asignatura" || e.tipo === "modulo" || e.tipo === "baetam")) dar("planeaciones_completas");
  // Las tutorías cuentan como comisión para esta insignia, e incluyen
  // además su ficha de identificación.
  if (cubierto(["plan", "informe", "ficha"], e => e.tipo === "comision" || e.tipo === "tutoria")) dar("comisiones_completas");
}

function notificar(db, userId, texto) {
  db.notifs.unshift({ id: uid(), userId, texto, fecha: ahora(), leida: false });
  db.notifs = db.notifs.slice(0, 200);
}

function registrarActividad(db, texto) {
  db.activity.unshift({ id: uid(), texto, fecha: ahora() });
  db.activity = db.activity.slice(0, 100);
}

function completitudExpediente(db, docenteId) {
  const u = db.users.find(x => x.id === docenteId);
  const partes = [];
  partes.push({ nombre: "Perfil personal", ok: !!(u?.area && u?.asignaturas), cuenta: true });
  for (const nivel of NIVELES) {
    const g = db.grados.find(x => x.docenteId === docenteId && x.nivel === nivel);
    // Maestría y doctorado se registran y se muestran, pero no afectan el
    // porcentaje: no todos los docentes cuentan con posgrado.
    partes.push({
      nombre: nivel, ok: g?.estado === "validado",
      opcional: nivel !== "Licenciatura", registrado: !!g,
      cuenta: nivel === "Licenciatura",
    });
  }
  partes.push({ nombre: "Formación complementaria", ok: db.comp.some(x => x.docenteId === docenteId), cuenta: false });
  partes.push({ nombre: "Capacitación", ok: db.certs.some(c => c.docenteId === docenteId && c.estado === "validada"), cuenta: true });
  const evaluadas = partes.filter(p => p.cuenta);
  const pct = Math.round(100 * evaluadas.filter(p => p.ok).length / evaluadas.length);
  return { partes, pct };
}

/* El ciclo escolar corre de agosto a julio: una fecha de agosto en adelante
   pertenece al ciclo que inicia ese año; de enero a julio, al que inició el
   año anterior. */
function cicloDeFecha(fecha) {
  const f = fecha ? new Date(fecha) : new Date();
  const d = isNaN(f) ? new Date() : f;
  const anio = d.getFullYear();
  const inicio = d.getMonth() >= 7 ? anio : anio - 1; // getMonth: 7 = agosto
  return `${inicio}-${inicio + 1}`;
}

// Ciclo al que corresponde una constancia. Manda la FECHA DE EMISIÓN del
// documento; solo si no aparece se recurre a las fechas del curso.
const cicloDeConstancia = (datos = {}) =>
  cicloDeFecha(datos.fecha_emision || datos.fecha_termino || datos.fecha_inicio || null);

// ¿Se pudo determinar el ciclo con una fecha real del documento?
const tieneFechaDeCiclo = (datos = {}) =>
  !!(datos.fecha_emision || datos.fecha_termino || datos.fecha_inicio);

/* Las asignaciones son SEMESTRALES: cada ciclo escolar (agosto–julio)
   se divide en dos periodos. */
const PERIODOS = [
  ["ago-ene", "Agosto – Enero"],
  ["feb-jul", "Febrero – Julio"],
];
const nombrePeriodo = (p) => (PERIODOS.find(x => x[0] === p) || ["", p || "—"])[1];

// Periodo al que pertenece una fecha (por omisión, hoy)
function periodoDeFecha(fecha) {
  const f = fecha ? new Date(fecha) : new Date();
  const d = isNaN(f) ? new Date() : f;
  const m = d.getMonth(); // 0 = enero
  return (m >= 1 && m <= 6) ? "feb-jul" : "ago-ene"; // feb–jul / ago–ene
}

// Ciclos disponibles: los configurados más los que aparezcan en constancias
function ciclosDisponibles(db) {
  const set = new Set(db.config.ciclos || []);
  set.add(cicloDeFecha());
  db.certs.forEach(c => c.ciclo && set.add(c.ciclo));
  return [...set].sort().reverse();
}

/* ---------------- Programas, asignaciones y entregas ------------- */

// Normaliza texto para comparar nombres (sin acentos, mayúsculas, sin signos)
const normTexto = (t) => (t || "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/* Clasifica cada renglón de la asignación:
   - "modulo": módulos profesionales → 3 planeaciones por semestre
   - "comision": tutoría, orientación educativa, activación física, becas,
     cargos y comisiones → 1 plan de trabajo + 3 informes
   - "asignatura": frente a grupo → tantas planeaciones como propósitos o
     progresiones tenga su programa de estudio */
const PALABRAS_COMISION = /(TUTOR|ORIENTACION EDUCATIVA|ACTIVACION FISICA|PARAESCOLAR|BECA|YO NO ABAND|DIRECCION|SUBDIRECCION|DEPARTAMENTO|COORDINAD|ENCARGAD|AUXILIAR|SECRETARI|RECURSOS HUMANOS|PROMOCION Y DIFUSION|PROYECTOS|PRESIDENTE DE ACADEMIA|OFICINA|VINCULACION|CENTRO DE COMPUTO|FORMACION SOCIOEMOCIONAL)/;

/* BAETAM es una modalidad distinta: sus asignaciones entregan UNA sola
   planeación, sin importar cuántos propósitos tenga el programa. Aparece
   tanto en el nombre de la actividad como en la columna de grupo
   (por ejemplo "BAETAM 1° A"), así que se revisan ambos. */
const esBaetam = (actividad, grupos = []) =>
  /BAETAM/.test(normTexto(actividad)) || grupos.some(g => /BAETAM/.test(normTexto(g)));

/* La tutoría es una comisión con requisitos propios: además del plan de
   trabajo y los informes, el tutor entrega una ficha de identificación
   de su grupo. Se detecta por separado para no alterar el resto de las
   comisiones, que siguen igual.

   Importante: el cargo de COORDINADOR DE TUTORÍAS no es una tutoría de
   grupo, sino una comisión administrativa; a esa persona no le toca
   entregar ficha de identificación. */
const esTutoria = (nombre) => {
  const n = normTexto(nombre);
  if (/COORDINAD|ENCARGAD|JEFE|RESPONSABLE|OFICINA|DEPARTAMENTO/.test(n)) return false;
  return /\bTUTOR/.test(n);
};

function clasificarActividad(nombre, grupos = []) {
  if (esBaetam(nombre, grupos)) return "baetam";
  const n = normTexto(nombre);
  if (/MODULO/.test(n)) return "modulo";
  if (esTutoria(nombre)) return "tutoria";
  if (PALABRAS_COMISION.test(n)) return "comision";
  return "asignatura";
}

/* Cada programa de estudio cubre VARIAS asignaturas (por ejemplo, el
   programa de Pensamiento Matemático desarrolla I, II y III), cada una
   con su propio número de planeaciones. */
const asignaturasDe = (p) => Array.isArray(p.asignaturas) ? p.asignaturas : [];

// Todas las asignaturas del repositorio, con su programa de origen
const todasLasAsignaturas = (db) =>
  db.programas.flatMap(p => asignaturasDe(p).map((a, i) => ({ ...a, programa: p, idx: i })));

/* Separa un nombre en su parte descriptiva y su numeral romano.
   "Ciencias Sociales I. Estado, ciudadanía y relaciones de poder"
   se convierte en { base: "CIENCIAS SOCIALES", num: "I" }.        */
const ROMANOS = new Set(["I", "II", "III", "IV", "V", "VI", "VII", "VIII"]);

/* Palabras que no aportan al formar una sigla */
const VACIAS = new Set(["DE", "DEL", "LA", "LAS", "EL", "LOS", "Y", "E", "EN", "A", "AL", "UN", "UNA", "PARA", "CON"]);

/* Siglas posibles de un nombre. Las asignaciones suelen venir abreviadas
   ("CNET I") mientras el programa trae el nombre completo ("Ciencias
   Naturales, Experimentales y Tecnología I"), así que se generan las
   variantes usuales y basta con que una coincida:
     - iniciales de todas las palabras      → PFYH, LYC, CS
     - iniciales sin palabras vacías        → CNET, TSM
     - primera palabra + palabras con peso  → LEPVD                */
function siglasDe(tokens) {
  if (!tokens.length) return new Set();
  const inicial = (w) => w[0];
  const todas = tokens.map(inicial).join("");
  const significativas = tokens.filter(t => !VACIAS.has(t));
  const soloFuertes = significativas.map(inicial).join("");
  const conPrimera = (VACIAS.has(tokens[0]) ? [tokens[0], ...significativas] : significativas)
    .map(inicial).join("");
  return new Set([todas, soloFuertes, conPrimera].filter(x => x.length >= 2));
}
function partesNombre(texto) {
  const toks = normTexto(texto).split(" ").filter(Boolean);
  let idx = -1;
  for (let i = 0; i < toks.length; i++) if (ROMANOS.has(toks[i])) { idx = i; break; }
  const num = idx >= 0 ? toks[idx] : null;
  const base = (idx >= 0 ? toks.slice(0, idx) : toks);
  return { base, num, toks };
}

/* Busca la asignatura del repositorio que corresponde a una actividad.

   El numeral tiene que coincidir EXACTAMENTE: "Ciencias Sociales I" no
   puede emparejarse con "Ciencias Sociales III" aunque una cadena
   contenga a la otra. Ese descuido hacía que una asignatura de primer
   semestre tomara el número de planeaciones de la de tercero.

   Cuando se conoce el semestre se prioriza su rubro: propósitos para
   1.º y 3.º, progresiones para 5.º.                                  */
function buscarPrograma(db, actividad, semestre) {
  const a = partesNombre(actividad);
  if (!a.base.length && !a.num) return null;
  const todas = todasLasAsignaturas(db);
  const rubro = rubroDeSemestre(semestre);

  const puntuar = (cand) => {
    const c = partesNombre(cand.nombre);
    // El numeral manda: si difieren, no son la misma asignatura
    if ((a.num || null) !== (c.num || null)) return 0;
    if (!a.base.length || !c.base.length) return a.num ? 0.5 : 0;

    // Coincidencia exacta de la parte descriptiva
    if (a.base.join(" ") === c.base.join(" ")) return 1;

    /* Una de las dos puede venir abreviada: "CNET I" contra
       "Ciencias Naturales, Experimentales y Tecnología I". */
    if (a.base.length === 1 && siglasDe(c.base).has(a.base[0])) return 0.98;
    if (c.base.length === 1 && siglasDe(a.base).has(c.base[0])) return 0.98;

    const setA = new Set(a.base), setC = new Set(c.base);
    let comunes = 0;
    for (const t of setA) if (setC.has(t)) comunes++;
    return comunes / Math.max(setA.size, setC.size);
  };

  const elegir = (lista) => {
    let mejor = null, mejorP = 0;
    for (const cand of lista) {
      const p = puntuar(cand);
      if (p > mejorP) { mejorP = p; mejor = cand; }
    }
    return mejorP >= 0.6 ? mejor : null;   // por debajo de eso no es fiable
  };

  if (rubro) {
    const delRubro = todas.filter(x => (x.programa?.rubro || "propositos") === rubro);
    const hallado = elegir(delRubro);
    if (hallado) return hallado;
  }
  return elegir(todas);
}

/* Agrupa los renglones de una asignación por actividad y calcula qué debe
   entregar el docente por cada encargo. */
function encargosDe(db, asig) {
  const mapa = new Map();
  (asig?.items || []).forEach(it => {
    const clave = normTexto(it.actividad);
    if (!clave || /^RECESO/.test(clave)) return;
    const e = mapa.get(clave) || { clave, actividad: it.actividad, grupos: [], horas: 0 };
    if (it.grupo) e.grupos.push(it.grupo);
    e.horas += Number(it.horas) || 0;
    mapa.set(clave, e);
  });
  /* La administración general puede ajustar a mano cuántas entregas
     corresponden a un encargo (incluido 0). Ese ajuste manda sobre el
     cálculo automático y queda guardado en la asignación. */
  const ajustes = asig?.ajustes || {};
  const aplicarAjuste = (clave, req) => {
    const a = ajustes[clave];
    if (!a) return req;
    const val = (t) => (a[t] === undefined || a[t] === null || a[t] === "") ? req[t] : Number(a[t]);
    /* Se conservan todos los tipos del cálculo automático, incluida la
       ficha de identificación. Antes se perdía: los ajustes guardados
       antes de que existiera ese requisito lo anulaban sin querer. */
    const salida = { planeacion: val("planeacion"), plan: val("plan"), informe: val("informe") };
    if (req.ficha !== undefined || a.ficha !== undefined) salida.ficha = val("ficha");
    return salida;
  };

  return [...mapa.values()].map(e => {
    const tipo = clasificarActividad(e.actividad, e.grupos);
    const ajustado = !!ajustes[e.clave];
    // Semestre del encargo: el primero que aparezca en sus grupos
    const semestre = e.grupos.map(semestreDeGrupo).find(x => x) || null;
    if (tipo === "baetam") {
      return { ...e, tipo, ajustado, semestre, programa: buscarPrograma(db, e.actividad),
        requisitos: aplicarAjuste(e.clave, { planeacion: 1, plan: 0, informe: 0 }) };
    }
    if (tipo === "modulo") {
      return { ...e, tipo, ajustado, semestre, programa: buscarPrograma(db, e.actividad),
        requisitos: aplicarAjuste(e.clave, { planeacion: 3, plan: 0, informe: 0 }) };
    }
    if (tipo === "tutoria") {
      /* Mismo plan e informes que cualquier comisión, más la ficha de
         identificación del grupo. Los planes e informes que los tutores
         ya subieron siguen contando: solo se suma el requisito nuevo. */
      return { ...e, tipo, ajustado, semestre: null, programa: null,
        requisitos: aplicarAjuste(e.clave, { planeacion: 0, plan: 1, informe: 3, ficha: 1 }) };
    }
    if (tipo === "comision") {
      return { ...e, tipo, ajustado, semestre: null, programa: null,
        requisitos: aplicarAjuste(e.clave, { planeacion: 0, plan: 1, informe: 3 }) };
    }
    const prog = buscarPrograma(db, e.actividad, semestre);
    const num = prog && prog.numPlaneaciones != null && prog.numPlaneaciones !== ""
      ? Number(prog.numPlaneaciones) : null;
    return { ...e, tipo, ajustado, semestre, programa: prog,
      requisitos: aplicarAjuste(e.clave, { planeacion: num, plan: 0, informe: 0 }) };
  }).sort((a, b) => a.actividad.localeCompare(b.actividad));
}

// Entregas del docente para un encargo y tipo dados, dentro de un semestre
const entregasDe = (db, docenteId, ciclo, clave, tipo, periodo) =>
  db.entregas.filter(e => e.docenteId === docenteId && e.ciclo === ciclo
    && (periodo ? (e.periodo || "ago-ene") === periodo : true)
    && e.encargoClave === clave && e.tipo === tipo);

// Avance total de un docente sobre su asignación de un ciclo
/* Clave con la que se guarda la captura de seguimiento institucional.
   No pertenece a ningún encargo en particular: es una sola por
   semestre, así que se agrupa bajo esta clave fija. */
const CLAVE_CAPTURA = "__captura__";

// La captura del docente para un semestre, o null si aún no la sube
const capturaDe = (db, docenteId, ciclo, periodo) =>
  db.entregas.find(e => e.docenteId === docenteId && e.ciclo === ciclo
    && (e.periodo || "ago-ene") === (periodo || "ago-ene")
    && e.tipo === "captura") || null;

function avanceDe(db, asig) {
  if (!asig) return { requeridas: 0, entregadas: 0, pct: 0, indeterminado: false };
  let req = 0, ent = 0, indeterminado = false;
  for (const e of encargosDe(db, asig)) {
    for (const t of ["planeacion", "plan", "informe", "ficha"]) {
      const n = e.requisitos[t];
      // Sin definir (null) queda pendiente de calcular; ausente
      // (undefined) significa que ese tipo no aplica a este encargo.
      if (n === undefined) continue;
      if (n === null) { indeterminado = true; continue; }
      req += n;
      ent += Math.min(entregasDe(db, asig.docenteId, asig.ciclo, e.clave, t, asig.periodo || "ago-ene").length, n);
    }
  }
  // La captura de seguimiento es obligatoria: una por semestre
  req += 1;
  if (capturaDe(db, asig.docenteId, asig.ciclo, asig.periodo)) ent += 1;
  return { requeridas: req, entregadas: ent, pct: req ? Math.round(100 * ent / req) : 0, indeterminado };
}

/* La asignación de un docente en un ciclo y periodo concretos. Sin
   argumentos, la vigente: la del periodo actual, o la más reciente. */
const asignacionDe = (db, docenteId, ciclo, periodo) => {
  const suyas = db.asignaciones.filter(a => a.docenteId === docenteId);
  if (ciclo) return suyas.find(a => a.ciclo === ciclo && (!periodo || (a.periodo || "ago-ene") === periodo)) || null;
  const cicloHoy = cicloDeFecha(), periodoHoy = periodoDeFecha();
  return suyas.find(a => a.ciclo === cicloHoy && (a.periodo || "ago-ene") === periodoHoy)
    || suyas.sort((a, b) => (b.ciclo + (b.periodo || "")).localeCompare(a.ciclo + (a.periodo || "")))[0]
    || null;
};

// Funciones que usa la pantalla de Constancias de entregas (archivo aparte)
const AYUDAS_ENTREGAS = {
  encargosDe: (...a) => encargosDe(...a), entregasDe: (...a) => entregasDe(...a), capturaDe: (...a) => capturaDe(...a),
  nombrePeriodo: (...a) => nombrePeriodo(...a), cicloDeFecha: (...a) => cicloDeFecha(...a), periodoDeFecha: (...a) => periodoDeFecha(...a),
  get NOMBRE_TIPO_ENTREGA() { return NOMBRE_TIPO_ENTREGA; },
};

// Entregas que le faltan al docente (para la insignia del menú)
function pendientesEntrega(db, docenteId) {
  const asig = asignacionDe(db, docenteId);
  if (!asig) return 0;
  const av = avanceDe(db, asig);
  return Math.max(av.requeridas - av.entregadas, 0);
}

// Empareja el nombre extraído del PDF con una cuenta de docente
function emparejarDocente(db, nombreExtraido) {
  const n = normTexto(nombreExtraido);
  let mejor = null, mejorPunt = 0;
  for (const d of db.users.filter(u => u.rol === "docente")) {
    const palabras = normTexto(d.nombre).split(" ").filter(w => w.length > 2);
    if (!palabras.length) continue;
    const punt = palabras.filter(w => n.includes(w)).length / palabras.length;
    if (punt > mejorPunt) { mejorPunt = punt; mejor = d; }
  }
  return mejorPunt >= 0.6 ? mejor : null;
}

const NOMBRE_TIPO_ENTREGA = { planeacion: "Planeación", plan: "Plan de trabajo", informe: "Informe", ficha: "Ficha de identificación", captura: "Captura de seguimiento" };
const NOMBRE_TIPO_ENCARGO = {
  asignatura: "Frente a grupo",
  modulo: "Módulo profesional",
  comision: "Comisión / cargo",
  tutoria: "Tutoría",
  baetam: "BAETAM",
};
const PLURAL_TIPO_ENTREGA = { planeacion: "Planeaciones", plan: "Planes de trabajo", informe: "Informes", ficha: "Fichas de identificación" };
// Devuelve singular o plural según la cantidad
const tipoEntrega = (t, n) => (n === 1 ? NOMBRE_TIPO_ENTREGA[t] : PLURAL_TIPO_ENTREGA[t]) || t;
// "1 planeación" / "8 planeaciones"
const nPlaneaciones = (n) => `${n} ${Number(n) === 1 ? "planeación" : "planeaciones"}`;
// Concordancia para palabras con acento que lo pierden en plural
const nAsignaciones = (n) => `${n} ${Number(n) === 1 ? "asignación" : "asignaciones"}`;

/* ---------------- Avisos y circulares ---------------------------- */

/* Destinatarios de un aviso.
   Los avisos antiguos guardan destino { tipo: "todos" } y siguen llegando
   solo a los docentes activos, igual que siempre (sus acuses y su avance
   no cambian). Los nuevos guardan { tipo: "grupos", grupos: [...] } con
   uno o varios de los grupos de GRUPOS_AVISO. */
const ROLES_JEFE_DEPTO = ["jefe_formacion", "jefe_academico", "jefe_rh", "jefe_vinculacion"];
/* Control Escolar y Tutorías no son jefaturas: son responsables de programas */
const ROLES_RESPONSABLE = ["administrativo", "coord_tutorias"];
const GRUPOS_AVISO = [
  { id: "docentes", label: "Docentes", es: (r) => r === "docente" },
  { id: "administrativos", label: "Personal administrativo", es: (r) => r === "personal_administrativo" },
  { id: "jefes", label: "Jefes de departamento", es: (r) => ROLES_JEFE_DEPTO.includes(r) },
  { id: "responsables", label: "Responsables de programas", es: (r) => ROLES_RESPONSABLE.includes(r) },
];
/* Personal que publica avisos y además los recibe (pestaña “Recibidos”) */
const esJefeDepto = (r) => ROLES_JEFE_DEPTO.includes(r) || ROLES_RESPONSABLE.includes(r);
const gruposDeAviso = (aviso) => {
  const d = aviso?.destino || { tipo: "todos" };
  return d.tipo === "grupos" && Array.isArray(d.grupos) ? d.grupos : (d.tipo === "grupos" ? [] : ["docentes"]);
};
/* Personas elegidas una a una (además de los grupos completos) */
const idsDeAviso = (aviso) => {
  const d = aviso?.destino || {};
  return d.tipo === "grupos" && Array.isArray(d.ids) ? d.ids : [];
};
const tieneDestinatarios = (aviso) => gruposDeAviso(aviso).length > 0 || idsDeAviso(aviso).length > 0;
/* Miembros activos de un grupo que pueden recibir el aviso */
const miembrosGrupo = (db, g, excluirId) => db.users
  .filter(u => u.activo && u.id !== excluirId && g.es(u.rol))
  .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
function textoDestino(aviso, db) {
  const g = gruposDeAviso(aviso), ids = idsDeAviso(aviso);
  const partes = GRUPOS_AVISO.map(x => {
    if (g.includes(x.id)) return x.label;
    const n = db ? db.users.filter(u => ids.includes(u.id) && x.es(u.rol)).length : 0;
    return n ? `${n} de ${x.label.toLowerCase()}` : null;
  }).filter(Boolean);
  return partes.join(", ") || "Sin destinatarios";
}
function destinatariosDe(db, aviso) {
  const destino = aviso?.destino || { tipo: "todos" };
  if (destino.tipo === "grupos") {
    const grupos = GRUPOS_AVISO.filter(g => (destino.grupos || []).includes(g.id));
    const ids = Array.isArray(destino.ids) ? destino.ids : [];
    return db.users.filter(u => u.activo && u.id !== aviso.creadoPorId
      && (grupos.some(g => g.es(u.rol)) || ids.includes(u.id)));
  }
  const activos = db.users.filter(u => u.rol === "docente" && u.activo);
  if (destino.tipo === "docentes" && Array.isArray(destino.ids)) {
    return activos.filter(u => destino.ids.includes(u.id));
  }
  if (destino.tipo === "area" && destino.area) {
    return activos.filter(u => u.area === destino.area);
  }
  return activos;
}

const acuseDe = (db, avisoId, usuarioId) =>
  db.acuses.find(a => a.avisoId === avisoId && a.usuarioId === usuarioId);

function seguimientoDe(db, aviso) {
  const total = destinatariosDe(db, aviso);
  const enterados = total.filter(d => acuseDe(db, aviso.id, d.id));
  const pct = total.length ? Math.round(1000 * enterados.length / total.length) / 10 : 0;
  return { total, enterados, pendientes: total.filter(d => !acuseDe(db, aviso.id, d.id)), pct };
}

const avisoVencido = (aviso) =>
  !!aviso.fechaLimite && new Date(aviso.fechaLimite + "T23:59:59") < new Date();

// Avisos que un docente todavía no ha confirmado
const avisosPendientes = (db, user) =>
  db.avisos.filter(a => a.estado === "published"
    && destinatariosDe(db, a).some(d => d.id === user.id)
    && !acuseDe(db, a.id, user.id));

/* ---------------- Utilidades de exportación ---------------------- */

function descargarCSV(nombre, filas) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* Convierte texto en HTML seguro. Los nombres de cursos, instituciones o
   docentes los escribe la gente; sin esto, un texto con etiquetas podría
   ejecutar código en la ventana del reporte con la sesión de quien lo abre. */
const escaparHtml = (v) => String(v ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function imprimirReporte(titulo, html) {
  titulo = escaparHtml(titulo);
  const w = window.open("", "_blank");
  w.document.write(`<html><head><title>${titulo}</title><style>
    body{font-family:Georgia,serif;padding:32px;color:#1a2340}
    h1{font-size:22px;border-bottom:3px solid #1a2340;padding-bottom:8px}
    table{border-collapse:collapse;width:100%;margin-top:16px;font-size:13px}
    th,td{border:1px solid #cbd2e0;padding:6px 10px;text-align:left}
    th{background:#eef1f7}.pie{margin-top:24px;font-size:11px;color:#667}
  </style></head><body><h1>${titulo}</h1>${html}
  <p class="pie">Mi portal CBTA 291 · Generado el ${new Date().toLocaleString("es-MX")}</p>
  <script>window.print()</script></body></html>`);
  w.document.close();
}

const leerComoBase64 = (file) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result.split(",")[1]);
  r.onerror = () => rej(new Error("No se pudo leer el archivo"));
  r.readAsDataURL(file);
});

/* ================================================================
   COMPONENTES BASE DE INTERFAZ
   ================================================================ */

const Card = ({ children, className = "", ...resto }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`} {...resto}>{children}</div>
);

const Badge = ({ estado, mapa = ESTADOS_CERT }) => {
  const e = mapa[estado] || { label: estado, color: TONO.neutro };
  return <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${e.color}`}>{e.label}</span>;
};

/* ---------- Siluetas de carga ----------
   Mientras llegan los datos se dibuja la forma de la pantalla en gris
   (como en las apps del celular), en lugar de una pantalla en blanco. */
const EsqueletoSeccion = () => (
  <div className="space-y-4" aria-label="Cargando…">
    <div className="space-y-2"><div className="esqueleto h-6 w-56" /><div className="esqueleto h-4 w-80 max-w-full" /></div>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {[0, 1, 2, 3].map(i => <div key={i} className="esqueleto h-20" />)}
    </div>
    <div className="esqueleto h-48" />
    <div className="esqueleto h-32" />
  </div>
);
const EsqueletoPortal = () => (
  <div className="min-h-screen bg-[#f2f4f8]" aria-label="Cargando el portal…">
    <div className="h-16 bg-[#1a2340] flex items-center gap-4 px-4">
      <div className="esqueleto-oscuro w-10 h-10 !rounded-full" />
      <div className="esqueleto-oscuro h-5 w-32" />
      <div className="esqueleto-oscuro h-9 flex-1 max-w-md mx-auto hidden sm:block" />
      <div className="esqueleto-oscuro h-8 w-28 ml-auto" />
    </div>
    <div className="flex">
      <div className="hidden lg:block w-72 p-4 space-y-3">
        {[0, 1, 2, 3, 4, 5, 6].map(i => <div key={i} className="esqueleto h-9" />)}
      </div>
      <div className="flex-1 p-4 lg:p-6 max-w-7xl"><EsqueletoSeccion /></div>
    </div>
  </div>
);

/* ---------- Saludo del tablero (Dirección y jefaturas) ----------
   Saludo según la hora y lo que pasó en los últimos 7 días. */
function SaludoTablero({ db, user, irA }) {
  const hace7 = Date.now() - 7 * 864e5;
  const enSemana = (f) => f && new Date(f).getTime() >= hace7;
  const horasSemana = db.certs.filter(c => c.estado === "validada" && enSemana(c.validadoEn))
    .reduce((a, c) => a + (Number(c.datos?.horas) || 0), 0);
  const porValidar = db.certs.filter(c => c.estado === "pendiente_validacion").length;
  const entregasSemana = (db.entregas || []).filter(e => enSemana(e.fecha)).length;
  const hoy = new Date().toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
  const chips = [
    { ico: TrendingUp, txt: `+${horasSemana} h validadas esta semana`, on: horasSemana > 0, tono: "bg-emerald-400/20 text-emerald-100" },
    { ico: FileCheck, txt: `${porValidar} constancia${porValidar === 1 ? "" : "s"} por validar`, on: porValidar > 0, tono: "bg-amber-400/25 text-amber-100", ir: esRolValidador(user.rol) ? "validaciones" : null },
    { ico: FileText, txt: `+${entregasSemana} entrega${entregasSemana === 1 ? "" : "s"} esta semana`, on: entregasSemana > 0, tono: "bg-sky-400/20 text-sky-100" },
  ].filter(c => !(user.rol === "jefe_academico" && c.ico !== FileText)   // el Jefe Académico no maneja horas ni constancias
            && !(user.rol === "jefe_formacion" && c.ico === FileText)   // y el de Formación no maneja entregas
            && user.rol !== "jefe_rh" && user.rol !== "jefe_vinculacion"); // RH y Vinculación tienen su propio resumen
  return (
    <div className="rounded-3xl bg-gradient-to-br from-[#1a2340] to-[#2f3d6b] text-white p-5 sm:p-6 mb-5 relative overflow-hidden">
      <img src={MASCOTA} alt="" className="absolute -right-3 -bottom-5 w-24 sm:w-28 object-contain opacity-90 pointer-events-none" />
      <div className="relative pr-20 sm:pr-24">
        <p className="text-sm text-slate-300 first-letter:uppercase">{hoy}</p>
        <h2 className="text-2xl font-bold leading-tight" style={{fontFamily:"'Archivo', sans-serif"}}>
          {saludoHora()}, {nombreT(user)}
        </h2>
        <div className="flex flex-wrap gap-2 mt-3">
          {chips.map(({ ico: Ic, txt, on, tono, ir }) => (
            <button key={txt} disabled={!ir || !irA} onClick={() => ir && irA?.(ir)}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${on ? tono : "bg-white/10 text-slate-300"} ${ir ? "hover:bg-white/20" : "cursor-default"}`}>
              <Ic size={13} />{txt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* Color del círculo del icono según el tono del número */
const circuloStat = (color) =>
  /emerald|green/.test(color) ? "bg-emerald-100 text-emerald-700"
  : /rose|red/.test(color) ? "bg-rose-100 text-rose-600"
  : /amber|E8871E|orange/.test(color) ? "bg-amber-100 text-amber-700"
  : /sky|blue/.test(color) ? "bg-sky-100 text-sky-700"
  : "bg-indigo-50 text-[#1a2340]";
const Stat = ({ icono: Ic, label, valor, sub, color = "text-slate-900" }) => (
  <Card className="p-4 flex items-start gap-3">
    <div className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${circuloStat(color)}`}><Ic size={20} /></div>
    <div className="min-w-0">
      <div className={`text-2xl font-bold leading-tight ${color}`} style={{fontFamily:"'Archivo', sans-serif"}}>{valor}</div>
      <div className="text-xs text-slate-500 font-medium">{label}</div>
      {sub && <div className="text-xs text-slate-400 mt-0.5">{sub}</div>}
    </div>
  </Card>
);

const Progreso = ({ actual, meta, semaforo }) => {
  const pct = meta > 0 ? Math.min(100, Math.round(100 * actual / meta)) : 0;
  const color = SEM_COLORS[semaforo] || "#1a2340";
  return (
    <div>
      <div className="flex items-end justify-between mb-1">
        <span className="text-2xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{actual} <span className="text-sm font-medium text-slate-500">/ {meta} horas</span></span>
        <span className="text-lg font-bold" style={{ color }}>{pct}%</span>
      </div>
      <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: pct + "%", background: color }} />
      </div>
      <p className="text-sm text-slate-600 mt-1.5">
        {actual >= meta ? "🎉 ¡Alcanzaste tu meta de capacitación!" : `Te faltan ${meta - actual} horas para alcanzar tu meta.`}
      </p>
    </div>
  );
};

/* La ventana solo se cierra si el clic EMPIEZA y TERMINA en el fondo
   oscuro. Así, seleccionar texto dentro de un campo y soltar el ratón
   fuera de la ventana ya no la cierra (y no se pierde lo escrito). */
const Modal = ({ titulo, onClose, children, ancho = "max-w-2xl" }) => {
  const enFondo = useRef(false);
  return (
  <div data-formulario-abierto className="portal-fondo fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto"
    onMouseDown={e => { enFondo.current = e.target === e.currentTarget; }}
    onClick={e => { if (enFondo.current && e.target === e.currentTarget) onClose(); enFondo.current = false; }}>
    <div className={`portal-ventana bg-white rounded-2xl shadow-xl w-full ${ancho} my-8`} onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
        <h3 className="font-bold text-lg" style={{fontFamily:"'Archivo', sans-serif"}}>{titulo}</h3>
        <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100"><X size={18} /></button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>
  );
};

const Campo = ({ label, children, detectado }) => (
  <label className="block">
    <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
      {label}
      {detectado === true && <span className="text-emerald-600 text-[10px] font-bold">● detectado por IA</span>}
      {detectado === false && <span className="text-amber-600 text-[10px] font-bold">○ no detectado — captúralo</span>}
    </span>
    {children}
  </label>
);

const inputCls = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 bg-white";

/* ---------- Contraseñas: reglas mínimas para TODAS las cuentas ----------
   Mínimo 10 caracteres, con letras y números, y que no sea una de las
   contraseñas obvias. Devuelve el problema en texto, o "" si está bien. */
const PASS_MIN = 10;
const PASS_OBVIAS = ["docente123", "1234567890", "0123456789", "contraseña", "contrasena", "password12", "cbta291cbta", "qwertyuiop"];
function problemaPass(p) {
  const t = String(p || "");
  if (t.length < PASS_MIN) return `La contraseña debe tener al menos ${PASS_MIN} caracteres.`;
  if (!/[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(t) || !/\d/.test(t)) return "La contraseña debe combinar letras y números.";
  if (PASS_OBVIAS.includes(t.toLowerCase()) || /^(.)\1+$/.test(t)) return "Esa contraseña es demasiado fácil de adivinar. Elige otra.";
  return "";
}
const AYUDA_PASS = `Mínimo ${PASS_MIN} caracteres, con letras y números. No uses tu nombre, fechas ni una contraseña que uses en otro sitio.`;
const btnPrim = "inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1a2340] text-white text-sm font-semibold hover:bg-[#2a3660] disabled:opacity-50 transition";
const btnSec = "inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition";

/* ================================================================
   PANTALLA DE ACCESO
   ================================================================ */

function Login({ aviso }) {
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [err, setErr] = useState("");
  const [entrando, setEntrando] = useState(false);
  const entrar = async (e) => {
    e.preventDefault();
    setErr(""); setEntrando(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    setEntrando(false);
    if (error) {
      setErr(/invalid/i.test(error.message) ? "Correo o contraseña incorrectos." : error.message);
    }
    // Si el acceso es correcto, App detecta la sesión y carga los datos.
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#1a2340] p-4" style={{fontFamily:"'Inter', sans-serif"}}>
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <img src={LOGO} alt="CBTA No. 291" className="w-24 h-24 mx-auto mb-3 rounded-full bg-white p-1 shadow-lg" />
          <h1 className="text-white text-2xl font-bold leading-tight" style={{fontFamily:"'Archivo', sans-serif"}}>Mi portal<br />CBTA 291</h1>
          <p className="text-slate-300 text-sm mt-1 max-w-sm mx-auto">
            Todo lo que necesita el docente en un solo lugar: capacitación, expedientes,
            planeaciones, calendarios y más.
          </p>
        </div>
        <Card className="p-6">
          {aviso && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 flex gap-2">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <span>{aviso}</span>
            </div>
          )}
          <form onSubmit={entrar} className="space-y-4">
            <Campo label="Correo institucional">
              <input className={inputCls} type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@escuela.mx" required />
            </Campo>
            <Campo label="Contraseña">
              <input className={inputCls} type="password" value={pass} onChange={e => setPass(e.target.value)} required />
            </Campo>
            {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}
            <button className={btnPrim + " w-full justify-center"} disabled={entrando}>
              {entrando && <Loader2 size={15} className="animate-spin" />}Iniciar sesión
            </button>
          </form>
          <p className="mt-4 text-[11px] text-slate-400 leading-snug">
            Las cuentas las crea la administración escolar. Puedes cambiar tu contraseña
            desde “Mi cuenta” una vez que entres. Si la olvidaste, solicita a la
            administración que te asigne una nueva.
          </p>
        </Card>
        <div className="flex items-end justify-center mt-4">
          <img src={MASCOTA} alt="" className="w-28 drop-shadow-xl" />
          <p className="text-slate-200 text-xs mb-6 -ml-2 bg-white/10 rounded-2xl rounded-bl-sm px-3 py-2 leading-snug">
            ¡Bienvenido!<br />CBTA No. 291
          </p>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   CAMBIO DE CONTRASEÑA OBLIGATORIO
   Aparece la primera vez que alguien entra con la contraseña que le
   asignó la administración (o tras un restablecimiento). Hasta que
   elija una propia, no puede usar el portal.
   ================================================================ */
function CambioObligatorio({ correo, listo, salir }) {
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);
  const guardar = async (e) => {
    e.preventDefault();
    const prob = problemaPass(p1);
    if (prob) { setErr(prob); return; }
    if (p1 !== p2) { setErr("Las dos contraseñas no coinciden."); return; }
    setGuardando(true); setErr("");
    const { error } = await supabase.auth.updateUser({ password: p1, data: { debe_cambiar_pass: false } });
    setGuardando(false);
    if (error) {
      setErr(/different|same/i.test(error.message) ? "La nueva contraseña debe ser distinta de la que te dieron."
        : "No se pudo guardar: " + error.message);
      return;
    }
    listo();
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#1a2340] p-4" style={{fontFamily:"'Inter', sans-serif"}}>
      <div className="w-full max-w-md">
        <div className="text-center mb-5">
          <img src={LOGO} alt="CBTA No. 291" className="w-20 h-20 mx-auto mb-3 rounded-full bg-white p-1 shadow-lg" />
          <h1 className="text-white text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Elige tu contraseña</h1>
          <p className="text-slate-300 text-sm mt-1">Por seguridad, cambia la contraseña que te asignaron antes de continuar.</p>
        </div>
        <Card className="p-6">
          <form onSubmit={guardar} className="space-y-4">
            <input type="text" name="username" autoComplete="username" value={correo || ""} readOnly hidden aria-hidden="true" tabIndex={-1} />
            <Campo label="Nueva contraseña">
              <input className={inputCls} type="password" autoComplete="new-password" value={p1} onChange={e => setP1(e.target.value)} required />
            </Campo>
            <Campo label="Repítela">
              <input className={inputCls} type="password" autoComplete="new-password" value={p2} onChange={e => setP2(e.target.value)} required />
            </Campo>
            <p className="text-[11px] text-slate-500">{AYUDA_PASS}</p>
            {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
            <button className={btnPrim + " w-full justify-center"} disabled={guardando}>
              {guardando && <Loader2 size={15} className="animate-spin" />}Guardar y entrar
            </button>
            <button type="button" className="w-full text-xs text-slate-400 hover:text-slate-600"
              onClick={salir}>Salir</button>
          </form>
        </Card>
      </div>
    </div>
  );
}

/* ================================================================
   RAÍZ DE LA APLICACIÓN
   ================================================================ */

/* Grupo del menú lateral con secciones dentro. Se abre solo cuando la
   pantalla activa pertenece al grupo, para que el docente o el
   administrador siempre vea dónde está parado. */
function GrupoMenu({ item, pagina, irA }) {
  const activo = item.hijos.some(h => h.id === pagina);
  const [abierto, setAbierto] = useState(activo);
  useEffect(() => { if (activo) setAbierto(true); }, [activo]);
  const pendientes = item.hijos.reduce((n, h) => n + (h.badge || 0), 0);

  return (
    <div>
      <button onClick={() => setAbierto(a => !a)}
        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${activo && !abierto ? "bg-slate-100 text-[#1a2340]" : "text-slate-600 hover:bg-slate-100"}`}>
        <item.icono size={17} />
        <span className="flex-1 text-left">{item.label}</span>
        {pendientes > 0 && !abierto && (
          <span className="min-w-[20px] h-5 px-1 rounded-full bg-[#E8871E] text-white text-[11px] font-bold flex items-center justify-center">{pendientes}</span>
        )}
        <ChevronRight size={15} className={`transition-transform ${abierto ? "rotate-90" : ""} text-slate-400`} />
      </button>

      {abierto && (
        <div className="ml-3 pl-3 border-l border-slate-200 mt-1 space-y-1">
          {item.hijos.map(h => (
            <button key={h.id} onClick={() => irA(h.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[13px] font-medium transition ${pagina === h.id ? "bg-[#1a2340] text-white" : "text-slate-600 hover:bg-slate-100"}`}
              style={pagina === h.id ? { background: "var(--color-tema, #1a2340)" } : undefined}>
              <h.icono size={15} />
              <span className="flex-1 text-left">{h.label}</span>
              {h.badge > 0 && <span className="min-w-[18px] h-4.5 px-1 rounded-full bg-[#E8871E] text-white text-[10px] font-bold flex items-center justify-center">{h.badge}</span>}
              {h.nuevo && <span className="px-1.5 py-0.5 rounded-full bg-[#E8871E] text-white text-[9px] font-bold uppercase tracking-wide">Nuevo</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [db, setDb] = useState(null);
  const [user, setUser] = useState(null);
  const [sesion, setSesion] = useState(undefined); // undefined = aún no se sabe; null = sin sesión; string = id del usuario
  /* Aviso para la pantalla de acceso cuando la sesión se cerró sola
     (expiró, o se cerró la cuenta desde otro lugar) */
  const [avisoSesion, setAvisoSesion] = useState("");
  const saliendoAdrede = useRef(false);
  /* La cuenta debe cambiar la contraseña que le asignaron */
  const [debeCambiar, setDebeCambiar] = useState(false);
  const ultimaCarga = useRef(0);
  const cargadaPara = useRef(null); // id de usuario cuyos datos ya están cargados
  const [pagina, setPagina] = useState("dashboard");
  const [paginaCtx, setPaginaCtx] = useState(null); // p.ej. id de docente a abrir
  const [cargando, setCargando] = useState(true);
  const [errCarga, setErrCarga] = useState("");
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [verNotifs, setVerNotifs] = useState(false);
  /* El panel de notificaciones se cierra solo al tocar cualquier otra
     parte de la pantalla (el menú, el contenido, el buscador…). El toque
     sigue su curso: si fue en una opción del menú, también la abre. */
  const refNotifs = useRef(null);
  useEffect(() => {
    if (!verNotifs) return;
    const fuera = (e) => { if (e.target.closest?.("[data-campana-notifs]")) return; // la campana ya alterna el panel
      if (refNotifs.current && !refNotifs.current.contains(e.target)) setVerNotifs(false); };
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [verNotifs]);
  const snapRef = useRef(null); // último estado confirmado en la nube

  useEffect(() => {
    if (!configurada) return;
    supabase.auth.getSession().then(({ data }) => {
      setSesion(data.session?.user?.id ?? null);
      setDebeCambiar(!!data.session?.user?.user_metadata?.debe_cambiar_pass);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      // Solo interesa QUIÉN está conectado, no el token: así una renovación
      // de sesión no vuelve a montar la pantalla ni borra lo que se escribe.
      setSesion(prev => {
        const id = s?.user?.id ?? null;
        return prev === id ? prev : id;
      });
      if (s?.user) setDebeCambiar(!!s.user.user_metadata?.debe_cambiar_pass);
      if (ev === "SIGNED_IN") setAvisoSesion("");
      // Se cerró sin que la persona pulsara "Salir": avisar en vez de dejar
      // la pantalla con errores que confunden.
      if (ev === "SIGNED_OUT") {
        if (!saliendoAdrede.current) setAvisoSesion("Tu sesión se cerró (venció o se cerró desde otro lugar). Vuelve a entrar para continuar.");
        saliendoAdrede.current = false;
      }
    });
    /* Al volver a la pestaña, confirmar con el servidor que la sesión sigue
       viva. Si la cerraron en otro lugar, salir de inmediato con el aviso
       (antes, la pantalla seguía abierta y todo fallaba sin explicación). */
    const revisar = async () => {
      if (document.visibilityState !== "visible") return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      const { error } = await supabase.auth.getUser();
      if (error && (error.status === 401 || error.status === 403 || /session|jwt|token/i.test(error.message || ""))) {
        await supabase.auth.signOut({ scope: "local" });   // dispara SIGNED_OUT → aviso
      }
    };
    document.addEventListener("visibilitychange", revisar);
    window.addEventListener("focus", revisar);
    return () => {
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", revisar);
      window.removeEventListener("focus", revisar);
    };
  }, []);

  /* Salir a propósito: solo en ESTE aparato (las demás sesiones siguen) */
  const salir = useCallback(() => {
    saliendoAdrede.current = true;
    setAvisoSesion("");
    return supabase.auth.signOut({ scope: "local" });
  }, []);

  const recargar = useCallback(async (uid, esPrimeraCarga = false) => {
    const d = await cargarTodo(uid);
    const yo = d.users.find(u => u.id === uid);
    if (!yo || (yo.rol === "docente" && !yo.activo)) {
      saliendoAdrede.current = true;
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("Esta cuenta está desactivada. Contacta a la administración.");
    }
    snapRef.current = JSON.parse(JSON.stringify(d));
    setDb(d);
    setUser(yo);
    // Al iniciar sesión, cada rol aterriza en su pantalla de trabajo;
    // en recargas posteriores no se toca la pantalla en la que esté.
    if (esPrimeraCarga) registrarAcceso(yo.id);
    if (esPrimeraCarga) setPagina(paginaInicial(yo.rol));
    /* Resguardo: si por cualquier motivo quedara en una pantalla que
       su rol no puede ver, se le lleva a la suya en vez de dejarlo
       ante una pantalla en blanco o ajena. */
    setPagina(prev => (prev === "dashboard" && !tieneTablero(yo.rol))
      ? paginaInicial(yo.rol) : prev);
  }, []);

  useEffect(() => {
    if (!configurada || sesion === undefined) return;
    if (!sesion) {
      cargadaPara.current = null;
      setUser(null); setDb(null); snapRef.current = null; setCargando(false);
      return;
    }
    // Si los datos de este mismo usuario ya están en pantalla, no se
    // vuelve a cargar: evita reinicios al renovarse la sesión.
    if (cargadaPara.current === sesion) return;
    cargadaPara.current = sesion;
    setCargando(true); setErrCarga("");
    recargar(sesion, true)
      .catch(e => { cargadaPara.current = null; setErrCarga(e.message); })
      .finally(() => { setCargando(false); ultimaCarga.current = Date.now(); });
  }, [sesion, recargar]);

  // Prepara la recepción de notificaciones y atiende los toques en ellas
  useEffect(() => {
    if (!soportaPush()) return;
    registrarServicio().catch(() => {});
    const alMensaje = (ev) => {
      if (ev.data?.tipo === "ir_a" && ev.data.ruta) setPagina(ev.data.ruta);
    };
    navigator.serviceWorker.addEventListener("message", alMensaje);
    return () => navigator.serviceWorker.removeEventListener("message", alMensaje);
  }, []);

  // Refresca datos al volver a la pestaña, para ver los cambios de otros
  // usuarios. Nunca muestra la pantalla de carga ni desmonta nada: los
  // formularios abiertos conservan lo que se haya escrito. Además se
  // omite si hay un formulario en pantalla o si se recargó hace poco.
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== "visible" || !sesion) return;
      if (document.querySelector("[data-formulario-abierto]")) return;
      if (Date.now() - ultimaCarga.current < 15000) return;
      ultimaCarga.current = Date.now();
      recargar(sesion).catch(() => {});
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [sesion, recargar]);

  // Mutación central: aplica cambios en memoria y sincroniza solo las
  // diferencias con Supabase (altas, cambios y bajas por tabla).
  /* Referencia siempre actualizada a los datos. Sin esto, dos guardados
     seguidos usaban la misma copia inicial: el segundo trabajaba sobre
     datos viejos y borraba de la pantalla lo que acababa de agregar el
     primero. Por eso una entrega recién subida desaparecía hasta
     recargar, aunque en la base de datos sí estuviera. */
  const dbRef = useRef(db);
  useEffect(() => { dbRef.current = db; }, [db]);

  const mutar = useCallback(async (fn) => {
    const base = dbRef.current;
    if (!base) return null;
    const nuevo = JSON.parse(JSON.stringify(base));
    await fn(nuevo);
    dbRef.current = nuevo;   // queda disponible de inmediato para el siguiente guardado
    setDb(nuevo);
    try {
      await sincronizar(snapRef.current, nuevo);
      snapRef.current = JSON.parse(JSON.stringify(nuevo));
    } catch (e) {
      console.error("Error guardando", e);
      alert("No se pudieron guardar los cambios: " + e.message);
    }
    return nuevo;
  }, []);

  if (!configurada) return (
    <div className="min-h-screen flex items-center justify-center bg-[#1a2340] text-white p-6">
      <div className="max-w-md text-sm leading-relaxed bg-white/10 rounded-2xl p-6">
        <b>Falta configurar la conexión.</b><br />
        Define <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> como
        secretos del repositorio (o en un archivo <code>.env</code> local) y vuelve a publicar.
        Consulta el README del proyecto.
      </div>
    </div>
  );

  if (!db && (cargando || sesion === undefined)) return <EsqueletoPortal />;

  if (!user) return (
    <>
      <Login aviso={avisoSesion} />
      {errCarga && (
        <div className="fixed bottom-4 inset-x-0 flex justify-center px-4">
          <p className="bg-rose-600 text-white text-sm rounded-xl px-4 py-2 shadow-lg">{errCarga}</p>
        </div>
      )}
    </>
  );

  if (debeCambiar) return <CambioObligatorio correo={user.email} listo={() => setDebeCambiar(false)} salir={salir} />;

  const esAdmin = user.rol === "admin";
  const misNotifs = db.notifs.filter(n => n.userId === user.id);
  const noLeidas = misNotifs.filter(n => !n.leida).length;

  const pendValidacion = db.certs.filter(c => c.estado === "pendiente_validacion").length
    + db.grados.filter(g => g.estado === "pendiente").length
    + db.comp.filter(x => x.estado === "pendiente").length;

  const nav = user.rol === "admin" ? [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
    { id: "g_formacion", label: "Formación Docente", icono: Award, hijos: [
      { id: "validaciones", label: "Validaciones", icono: FileCheck, badge: pendValidacion },
      { id: "exp_incompletos", label: "Expedientes incompletos", icono: FolderOpen },
      { id: "metas", label: "Metas y ciclos", icono: Target },
      { id: "perfil_inst", label: "Perfil institucional", icono: GraduationCap },
      { id: "ranking", label: "Ranking de capacitación", icono: Trophy },
    ]},
    { id: "g_academico", label: "Académico y Competencias", icono: BookOpen, hijos: [
      { id: "programas", label: "Programas de Estudio", icono: BookOpen },
      { id: "asignaciones", label: "Asignaciones", icono: FolderOpen },
      { id: "ranking_entregas", label: "Ranking de entregas", icono: Trophy },
      { id: "constancias_entregas", label: "Constancias de entregas", icono: Award },
      { id: "tutorias", label: "Tutorías", icono: Users },
    ]},
    { id: "g_servicios", label: "Servicios Escolares", icono: ScanLine, hijos: [
      { id: "asistencia", label: "Asistencia (QR)", icono: ScanLine },
      { id: "asistencia_baetam", label: "Asistencia BAETAM", icono: ScanLine },
      { id: "siseems", label: "SISEEMS", icono: FileSpreadsheet, nuevo: true },
    ]},
    { id: "g_rh", label: "Recursos Humanos", icono: Clock, hijos: [
      { id: "asistencia_docente", label: "Asistencia del personal", icono: Clock },
      { id: "docentes", label: "Docentes y administrativos", icono: Users },
    ]},
    { id: "g_vinculacion", label: "Vinculación", icono: Handshake, hijos: [
      { id: "servicio_social", label: "Servicio Social", icono: GraduationCap, nuevo: true },
    ]},
    { id: "paec", label: "PAEC", icono: IconoPaec }, // PAEC
    { id: "finanzas", label: "Finanzas", icono: TrendingUp },
    { id: "ranking_general", label: "Ranking general", icono: Medal },
    { id: "respaldo", label: "Respaldo", icono: Download },
    { id: "bitacora", label: "Bitácora de cambios", icono: History },
    { id: "admin", label: "Administración", icono: Settings },
  ] : user.rol === "jefe_formacion" ? [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "validaciones", label: "Validaciones", icono: FileCheck, badge: pendValidacion },
    { id: "docentes", label: "Expedientes docentes", icono: Users },
    { id: "exp_incompletos", label: "Expedientes incompletos", icono: FolderOpen },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
    { id: "ranking", label: "Ranking de capacitación", icono: Trophy },
    { id: "perfil_inst", label: "Perfil académico institucional", icono: GraduationCap },
    { id: "metas", label: "Metas y ciclos", icono: Target },
  ] : user.rol === "coord_tutorias" ? [
    { id: "tutorias", label: "Tutorías", icono: Users },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
  ] : user.rol === "coord_baetam" ? [
    { id: "asistencia_baetam", label: "Asistencia BAETAM", icono: ScanLine },
  ] : user.rol === "administrativo" ? [
    { id: "asistencia", label: "Asistencia (QR)", icono: ScanLine },
    { id: "finanzas", label: "Finanzas", icono: TrendingUp },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
  ] : user.rol === "personal_administrativo" ? [
    { id: "asistencia_docente", label: "Recursos Humanos", icono: Clock },
    { id: "paec", label: "PAEC", icono: IconoPaec }, // PAEC
    { id: "avisos", label: "Avisos", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
  ] : user.rol === "jefe_vinculacion" ? [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
    { id: "servicio_social", label: "Servicio Social", icono: GraduationCap },
  ] : user.rol === "jefe_rh" ? [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos", icono: Megaphone },
    { id: "asistencia_docente", label: "Recursos Humanos", icono: Clock },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
  ] : user.rol === "jefe_academico" ? [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos y Circulares", icono: Megaphone },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
    { id: "programas", label: "Programas de Estudio", icono: BookOpen },
    { id: "asignaciones", label: "Asignaciones", icono: FolderOpen },
    { id: "ranking_entregas", label: "Ranking de entregas", icono: Trophy },
    { id: "constancias_entregas", label: "Constancias de entregas", icono: Award },
  ] : [
    { id: "dashboard", label: "Dashboard", icono: LayoutDashboard },
    { id: "avisos", label: "Avisos", icono: Megaphone, badge: avisosPendientes(db, user).length },
    { id: "mi_asignacion", label: "Mi asignación", icono: FolderOpen, badge: pendientesEntrega(db, user.id) },
    { id: "paec", label: "PAEC", icono: IconoPaec }, // PAEC
    { id: "ausentes", label: "Alumnos ausentes", icono: Users },
    { id: "siseems", label: "SISEEMS", icono: FileSpreadsheet, nuevo: true },
    { id: "asistencia_docente", label: "Recursos Humanos", icono: Clock },
    { id: "calendario", label: "Calendarios", icono: CalendarDays },
    { id: "programas", label: "Programas de Estudio", icono: BookOpen },
    { id: "cursos", label: "Mis cursos", icono: BookOpen },
    { id: "expediente", label: "Mi perfil académico", icono: GraduationCap },
    ...(db.config.rankingPublico ? [{ id: "ranking", label: "Ranking general", icono: Trophy }] : []),
    { id: "logros", label: "Logros", icono: Award },
  ];

  const irA = (p, ctx = null) => { setPagina(p); setPaginaCtx(ctx); setMenuAbierto(false); setBusqueda(""); setVerNotifs(false); };

  const marcarLeidas = () => mutar(d => { d.notifs.forEach(n => { if (n.userId === user.id) n.leida = true; }); });

  /* Tema conmemorativo del día (o el que fije la administración) */
  const tema = temaActivo(db.config);

  return (
    <div className="min-h-screen bg-[#f2f4f8]" style={{fontFamily:"'Inter', sans-serif", ...variablesTema(tema)}}>
      <LluviaTema tema={tema} />
      {cargando && (
        <div className="fixed top-2 right-3 z-[60] text-[11px] text-slate-500 bg-white/90 border border-slate-200 rounded-full px-2.5 py-1 flex items-center gap-1.5 shadow-sm">
          <Loader2 size={11} className="animate-spin" /> Actualizando…
        </div>
      )}
      {/* Barra superior */}
      <header className="sticky top-0 z-40 bg-[#1a2340] text-white" style={{ background: "var(--fondo-tema, #1a2340)" }}>
        <div className="flex items-center gap-3 px-4 py-2.5">
          <button className="lg:hidden p-1.5 rounded-lg hover:bg-white/10" onClick={() => setMenuAbierto(v => !v)}><Menu size={20} /></button>
          <div className="flex items-center gap-2 font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>
            <img src={LOGO} alt="CBTA 291" className="w-9 h-9 rounded-full bg-white p-0.5" />
            <span className="hidden sm:inline leading-tight text-[13px]">Mi portal<br />CBTA 291</span>
            <AdornoTema tema={tema} />
          </div>
          {/* La Coordinación BAETAM no tiene buscador: solo usa su asistencia */}
          {user.rol === "coord_baetam" ? <div className="flex-1" /> : (
          <div className="flex-1 max-w-md mx-auto relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={busqueda} onChange={e => setBusqueda(e.target.value)}
              type="search" name="buscar-portal" autoComplete="off" autoCorrect="off" spellCheck={false}
              placeholder={
                user.rol === "admin" ? "Buscar docente, curso, programa, asignación…" :
                user.rol === "jefe_formacion" ? "Buscar docente, constancia, institución…" :
                user.rol === "jefe_academico" ? "Buscar programa, asignatura, docente, entrega…" :
                "Buscar en mis cursos, programas y entregas…"}
              className="w-full rounded-xl bg-white/10 border border-white/15 pl-9 pr-3 py-1.5 text-sm placeholder:text-slate-400 focus:outline-none focus:bg-white/15" />
            {busqueda.trim() && <Buscador db={db} user={user} q={busqueda} irA={irA} cerrar={() => setBusqueda("")} />}
          </div>
          )}
          {/* Coordinación BAETAM no recibe avisos ni notificaciones */}
          {user.rol !== "coord_baetam" && <button data-campana-notifs className="relative p-2 rounded-lg hover:bg-white/10" onClick={() => { setVerNotifs(v => !v); if (!verNotifs) marcarLeidas(); }}>
            <Bell size={19} />
            {noLeidas > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E8871E] text-[10px] font-bold flex items-center justify-center">{noLeidas}</span>}
          </button>}
          <div className="hidden md:block text-right leading-tight">
            <div className="text-sm font-semibold">{user.nombre}</div>
            <div className="text-[11px] text-slate-300">{user.rol === "docente" ? (user.area || "Docente") : NOMBRE_ROL[user.rol]}</div>
          </div>
          <button className="p-2 rounded-lg hover:bg-white/10" title="Cerrar sesión" onClick={salir}><LogOut size={18} /></button>
        </div>
        <FranjaTema tema={tema} />
        {verNotifs && (
          <div ref={refNotifs} className="absolute right-4 top-14 w-80 max-h-96 overflow-y-auto bg-white text-slate-800 rounded-2xl shadow-xl border border-slate-200 z-50">
            <div className="px-4 py-2.5 font-bold text-sm border-b border-slate-100">Notificaciones</div>
            {misNotifs.length === 0 && <p className="p-4 text-sm text-slate-500">Sin notificaciones por ahora.</p>}
            {misNotifs.slice(0, 30).map(n => (
              <div key={n.id} className="px-4 py-2.5 border-b border-slate-50 text-sm">
                <p>{n.texto}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{new Date(n.fecha).toLocaleString("es-MX")}</p>
              </div>
            ))}
          </div>
        )}
      </header>

      <div className="flex">
        {/* Navegación lateral */}
        <aside className={`${menuAbierto ? "block" : "hidden"} lg:block w-60 shrink-0 bg-white border-r border-slate-200 min-h-[calc(100vh-52px)] fixed lg:static z-30`}>
          <nav className="p-3 space-y-1">
            {nav.filter(Boolean).map(it => it.id === "avisos" && it.badge === undefined ? { ...it, badge: avisosPendientes(db, user).length } : it).map(item => item.hijos ? (
              <GrupoMenu key={item.id} item={item} pagina={pagina} irA={irA} />
            ) : (
              <button key={item.id} onClick={() => irA(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition ${pagina === item.id ? "bg-[#1a2340] text-white" : "text-slate-600 hover:bg-slate-100"}`}
                style={pagina === item.id ? { background: "var(--color-tema, #1a2340)" } : undefined}>
                <item.icono size={17} />
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge > 0 && <span className="min-w-[20px] h-5 px-1 rounded-full bg-[#E8871E] text-white text-[11px] font-bold flex items-center justify-center">{item.badge}</span>}
                {item.nuevo && <span className="px-1.5 py-0.5 rounded-full bg-[#E8871E] text-white text-[9px] font-bold uppercase tracking-wide">Nuevo</span>}
              </button>
            ))}
          </nav>
        </aside>

        {/* Contenido */}
        {/* "min-w-0" es necesario: sin él, un elemento ancho dentro del
            contenido estira la página más allá de la pantalla del
            teléfono, y el encabezado —que sí mide el ancho de la
            ventana— aparece cortado. */}
        <main className="flex-1 min-w-0 p-4 lg:p-6 max-w-7xl mx-auto w-full">
          <MensajeTema tema={tema} />
          {/* "key" hace que cada sección entre con una transición suave */}
          <div key={pagina} className="portal-entrada">
          {pagina === "dashboard" && tieneTablero(user.rol) && user.rol !== "docente" && <SaludoTablero db={db} user={user} irA={irA} />}
          {pagina === "dashboard" && user.rol === "jefe_vinculacion" && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <ResumenServicioSocial irA={irA} />
            </React.Suspense>
          )}
          {pagina === "servicio_social" && esRolVinculacion(user.rol) && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <ServicioSocial user={user} />
            </React.Suspense>
          )}
          {pagina === "dashboard" && user.rol === "jefe_rh" && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <ResumenRH usuarios={db.users} irRH={() => irA("asistencia_docente")} />
            </React.Suspense>
          )}
          {pagina === "dashboard" && tieneTablero(user.rol) && user.rol !== "jefe_rh" && user.rol !== "jefe_vinculacion" && (user.rol === "jefe_academico"
            ? <DashboardAcademico db={db} irA={irA} />
            : user.rol === "admin"
              ? <DashboardGeneral db={db} irA={irA} />
              : esRolValidador(user.rol)
                ? <DashboardAdmin db={db} irA={irA} />
                : <DashboardDocente db={db} user={user} irA={irA} />)}
          {pagina === "panel_entregas" && esRolAcademico(user.rol) && <DashboardAcademico db={db} irA={irA} />}
          {pagina === "subir" && <MisCursos db={db} user={user} mutar={mutar} irA={irA} />}
          {pagina === "cursos" && <MisCursos db={db} user={user} mutar={mutar} irA={irA} />}
          {pagina === "expediente" && <PerfilAcademico db={db} user={user} docenteId={user.id} mutar={mutar} editable />}
          {pagina === "ranking" && (user.rol === "docente"
            ? <RankingGeneral db={db} user={user} />
            : <Ranking db={db} user={user} />)}
          {pagina === "ranking_entregas" && esRolAcademico(user.rol) && <RankingEntregas db={db} />}
          {pagina === "constancias_entregas" && esRolAcademico(user.rol) && <React.Suspense fallback={<EsqueletoSeccion />}><ConstanciasEntregas db={db} h={AYUDAS_ENTREGAS} /></React.Suspense>}
          {pagina === "finanzas" && esRolControlEscolar(user.rol) && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <Finanzas user={user} />
            </React.Suspense>
          )}
          {pagina === "asistencia_docente" && veAsistenciaDocente(user.rol) && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <AsistenciaDocente user={user} usuarios={db.users} />
            </React.Suspense>
          )}
          {pagina === "ranking_general" && esRolComunicador(user.rol) && <RankingGeneral db={db} user={user} />}
          {pagina === "logros" && <Logros db={db} user={user} />}
          {pagina === "avisos" && user.rol !== "coord_baetam" && (esRolComunicador(user.rol) && user.rol !== "jefe_rh"
            ? <Avisos db={db} user={user} mutar={mutar} recargar={() => recargar(user.id)} />
            : <MisAvisos db={db} user={user} recargar={() => recargar(user.id)} />)}
          {pagina === "asistencia" && esRolControlEscolar(user.rol) && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <Asistencia user={user} />
            </React.Suspense>
          )}
          {pagina === "asistencia_baetam" && esRolBaetam(user.rol) && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <AsistenciaBaetam user={user} usuarios={db.users} />
            </React.Suspense>
          )}
          {pagina === "siseems" && (user.rol === "docente" || user.rol === "admin") && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <Siseems />
            </React.Suspense>
          )}
          {pagina === "ausentes" && user.rol === "docente" && (
            <React.Suspense fallback={<EsqueletoSeccion />}>
              <Ausentes db={db} user={user} />
            </React.Suspense>
          )}
          {pagina === "tutorias" && esRolTutorias(user.rol) && <PanelTutorias db={db} irA={irA} />}
          {pagina === "calendario" && user.rol !== "coord_baetam" && <PantallaCalendarios db={db} user={user} mutar={mutar} puedeEditar={esEditorCalendario(user.rol)} />}
          {pagina === "programas" && (esRolAcademico(user.rol)
            ? <ProgramasEstudio db={db} user={user} mutar={mutar} />
            : <ProgramasDocente db={db} />)}
          {pagina === "asignaciones" && esRolAcademico(user.rol) && <Asignaciones db={db} user={user} mutar={mutar} irAPanel={() => irA(user.rol === "jefe_academico" ? "dashboard" : "panel_entregas")} />}
          {pagina === "mi_asignacion" && user.rol === "docente" && <MiAsignacion db={db} user={user} mutar={mutar} />}
          {pagina === "validaciones" && esRolValidador(user.rol) && <Validaciones db={db} user={user} mutar={mutar} />}
          {pagina === "docentes" && esRolValidador(user.rol) && <Docentes db={db} mutar={mutar} irA={irA} esAdmin={esAdmin} />}
          {pagina === "exp_incompletos" && esRolValidador(user.rol) && <React.Suspense fallback={<EsqueletoSeccion />}><ExpedientesIncompletos db={db} irA={irA} completitud={completitudExpediente} /></React.Suspense>}
          {pagina === "expediente_docente" && esRolValidador(user.rol) && <ExpedienteIntegral db={db} docenteId={paginaCtx} mutar={mutar} user={user} volver={() => irA("docentes")} />}
          {pagina === "reportes" && esRolValidador(user.rol) && <Reportes db={db} />}
          {pagina === "perfil_inst" && esRolValidador(user.rol) && <PerfilInstitucional db={db} />}
          {pagina === "actividad" && esAdmin && <BitacoraYAccesos db={db} inicial="accesos" />}
          {pagina === "respaldo" && esAdmin && <Respaldo db={db} user={user} />}
          {pagina === "bitacora" && esAdmin && <BitacoraYAccesos db={db} />}
          {pagina === "paec" && (esAdmin || user.rol === "docente" || user.rol === "personal_administrativo") && <React.Suspense fallback={<EsqueletoSeccion />}><Paec db={db} user={user} /></React.Suspense>} {/* PAEC */}
          {pagina === "metas" && esRolValidador(user.rol) && <Administracion db={db} user={user} mutar={mutar} esAdmin={esAdmin} modo="metas" />}
          {pagina === "admin" && esRolValidador(user.rol) && <Administracion db={db} user={user} mutar={mutar} esAdmin={esAdmin} modo={esAdmin ? "sistema" : "todo"} />}
          </div>
        </main>
      </div>
    </div>
  );
}

/* ---------------- Buscador global -------------------------------- */
function Buscador({ db, user, q, irA, cerrar }) {
  const rol = user.rol;
  const esValidador = esRolValidador(rol);
  const esAcademico = esRolAcademico(rol);
  const t = q.toLowerCase();
  const coincide = (...vs) => vs.some(v => (v || "").toLowerCase().includes(t));

  /* Cada rol busca en lo que usa: Formación Docente en expedientes y
     constancias; el Académico en programas, asignaturas y asignaciones;
     el docente en lo suyo. */
  const docentes = (esValidador || esAcademico)
    ? db.users.filter(u => u.rol === "docente" && coincide(u.nombre, u.area)).slice(0, 5) : [];
  const certs = (esValidador || rol === "docente")
    ? db.certs.filter(c => (esValidador || c.docenteId === user.id)
        && coincide(c.datos.curso, c.datos.institucion, c.datos.folio, c.datos.categoria)).slice(0, 6) : [];
  const grados = esValidador
    ? db.grados.filter(g => coincide(g.datos?.programa, g.datos?.institucion, g.nivel)).slice(0, 4) : [];
  const programas = esAcademico || rol === "docente"
    ? db.programas.filter(p => coincide(p.nombre) || asignaturasDe(p).some(a => coincide(a.nombre))).slice(0, 5) : [];
  const asignaciones = esAcademico
    ? db.asignaciones.filter(a => coincide(a.nombreExtraido)
        || (a.items || []).some(i => coincide(i.actividad))).slice(0, 5) : [];
  const entregas = esAcademico
    ? db.entregas.filter(e => coincide(e.actividad, e.titulo)).slice(0, 5)
    : rol === "docente" ? db.entregas.filter(e => e.docenteId === user.id && coincide(e.actividad, e.titulo)).slice(0, 4) : [];
  const avisos = db.avisos.filter(a => (esRolComunicador(rol) || a.estado !== "draft")
    && coincide(a.titulo, a.tipo, a.descripcion)).slice(0, 4);

  const nombreDe = (id) => db.users.find(u => u.id === id)?.nombre || "Docente";
  const vacio = ![docentes, certs, grados, programas, asignaciones, entregas, avisos].some(x => x.length);

  const Seccion = ({ titulo, children }) => (<>
    <div className="px-3 pt-2 text-[11px] font-bold text-slate-400 uppercase">{titulo}</div>
    {children}
  </>);
  const Fila = ({ onClick, icono: Ico, children }) => (
    <button onClick={onClick} className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50 flex items-center gap-2">
      {Ico && <Ico size={14} className="text-slate-400 shrink-0" />}<span className="truncate">{children}</span>
    </button>
  );

  return (
    <div className="absolute left-0 right-0 top-10 bg-white text-slate-800 rounded-2xl shadow-xl border border-slate-200 overflow-hidden z-50 max-h-[70vh] overflow-y-auto">
      {docentes.length > 0 && <Seccion titulo="Docentes">
        {docentes.map(d => <Fila key={d.id} icono={User}
          onClick={() => { irA(esValidador ? "expediente_docente" : "asignaciones", d.id); cerrar(); }}>
          {d.nombre} <span className="text-xs text-slate-400">· {d.area || "sin área"}</span>
        </Fila>)}
      </Seccion>}

      {programas.length > 0 && <Seccion titulo="Programas de estudio">
        {programas.map(p => <Fila key={p.id} icono={BookOpen} onClick={() => { irA("programas"); cerrar(); }}>
          {p.nombre} <span className="text-xs text-slate-400">· {asignaturasDe(p).length} asignatura(s)</span>
        </Fila>)}
      </Seccion>}

      {asignaciones.length > 0 && <Seccion titulo="Asignaciones">
        {asignaciones.map(a => <Fila key={a.id} icono={FolderOpen} onClick={() => { irA("asignaciones"); cerrar(); }}>
          {a.nombreExtraido} <span className="text-xs text-slate-400">· ciclo {a.ciclo}</span>
        </Fila>)}
      </Seccion>}

      {entregas.length > 0 && <Seccion titulo="Planeaciones y entregas">
        {entregas.map(e => <Fila key={e.id} icono={FileCheck}
          onClick={() => { irA(rol === "docente" ? "mi_asignacion" : "asignaciones"); cerrar(); }}>
          {e.actividad} <span className="text-xs text-slate-400">· {NOMBRE_TIPO_ENTREGA[e.tipo]}{esAcademico ? ` · ${nombreDe(e.docenteId)}` : ""}</span>
        </Fila>)}
      </Seccion>}

      {certs.length > 0 && <Seccion titulo="Constancias">
        {certs.map(c => <Fila key={c.id} icono={FileText}
          onClick={() => { irA(esValidador ? "validaciones" : "cursos"); cerrar(); }}>
          {c.datos.curso || "(sin título)"} <span className="text-xs text-slate-400">· {c.datos.institucion || "—"}{esValidador ? ` · ${nombreDe(c.docenteId)}` : ""}</span>
        </Fila>)}
      </Seccion>}

      {grados.length > 0 && <Seccion titulo="Grados académicos">
        {grados.map(g => <Fila key={g.id} icono={GraduationCap}
          onClick={() => { irA("expediente_docente", g.docenteId); cerrar(); }}>
          {g.nivel} — {g.datos?.programa || "sin programa"} <span className="text-xs text-slate-400">· {nombreDe(g.docenteId)}</span>
        </Fila>)}
      </Seccion>}

      {avisos.length > 0 && <Seccion titulo="Avisos">
        {avisos.map(a => <Fila key={a.id} icono={Megaphone} onClick={() => { irA("avisos"); cerrar(); }}>
          {a.titulo} <span className="text-xs text-slate-400">· {a.tipo}</span>
        </Fila>)}
      </Seccion>}

      {vacio && <p className="px-3 py-3 text-sm text-slate-500">Sin resultados para “{q}”.</p>}
    </div>
  );
}

/* ================================================================
   DASHBOARD DEL ADMINISTRADOR
   ================================================================ */

const PIE_COLORS = ["#1a2340", "#E8871E", "#2E7D5B", "#D9A404", "#C9463D", "#5B6EE8", "#8B5CA8", "#3A9BB5", "#B5703A", "#6b7280", "#94a3b8"];

function usarFiltros(db) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const [categoria, setCategoria] = useState("todas");
  const [docente, setDocente] = useState("todos");
  const [estado, setEstado] = useState("todos");
  const certs = db.certs.filter(c =>
    (ciclo === "historico" || c.ciclo === ciclo) &&
    (categoria === "todas" || c.datos.categoria === categoria) &&
    (docente === "todos" || c.docenteId === docente) &&
    (estado === "todos" || c.estado === estado)
  );
  const UI = (
    <div className="flex flex-wrap gap-2 items-center">
      <Filter size={15} className="text-slate-400" />
      <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
        {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
        <option value="historico">Histórico</option>
      </select>
      <select className={inputCls + " !mt-0 !w-auto"} value={categoria} onChange={e => setCategoria(e.target.value)}>
        <option value="todas">Todas las categorías</option>
        {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
      </select>
      <select className={inputCls + " !mt-0 !w-auto"} value={docente} onChange={e => setDocente(e.target.value)}>
        <option value="todos">Todos los docentes</option>
        {db.users.filter(u => u.rol === "docente").map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
      </select>
      <select className={inputCls + " !mt-0 !w-auto"} value={estado} onChange={e => setEstado(e.target.value)}>
        <option value="todos">Todos los estados</option>
        {Object.entries(ESTADOS_CERT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
    </div>
  );
  return { certs, ciclo, UI };
}

/* El administrador general ve las dos áreas en un mismo tablero:
   capacitación (Formación Docente) y planeaciones (Académico), más los
   reportes descargables de cada una. */
/* Etiqueta del eje X que parte el texto en renglones de pocas palabras,
   para que en el celular se lean todos los nombres sin encimarse. */
const TickRenglones = ({ x, y, payload }) => {
  const palabras = String(payload?.value || "").split(" ");
  const lineas = [];
  palabras.forEach(w => {
    const ult = lineas[lineas.length - 1];
    if (ult && (ult + " " + w).length <= 12) lineas[lineas.length - 1] = ult + " " + w;
    else lineas.push(w);
  });
  return (
    <text x={x} y={y + 12} textAnchor="middle" fontSize={11} fill="#666">
      {lineas.map((l, i) => <tspan key={i} x={x} dy={i ? 12 : 0}>{l}</tspan>)}
    </text>
  );
};

function DashboardGeneral({ db, irA }) {
  const [area, setArea] = useState("formacion");
  const tabs = [
    ["formacion", "Formación Docente", Award],
    ["academico", "Académico y Competencias", FileCheck],
    ["rh", "Recursos Humanos", Clock],
    ["servicio", "Vinculación", Handshake],
    ["docente", "Por docente", Users],
  ];
  return (
    <div className="space-y-4">
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {tabs.map(([id, txt, Ico]) => (
          <button key={id} onClick={() => setArea(id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${area === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            <Ico size={14}/>{txt}
          </button>
        ))}
      </div>
      {area === "formacion" && <DashboardAdmin db={db} irA={irA} />}
      {area === "academico" && <DashboardAcademico db={db} irA={irA} compacto />}
      {area === "docente" && <PorDocente db={db} irA={irA} />}
      {area === "rh" && (
        <React.Suspense fallback={<EsqueletoSeccion />}>
          <ResumenRH usuarios={db.users} irRH={() => irA("asistencia_docente")} />
        </React.Suspense>
      )}
      {area === "servicio" && (
        <React.Suspense fallback={<EsqueletoSeccion />}>
          <ResumenServicioSocial irA={irA} />
        </React.Suspense>
      )}
    </div>
  );
}

/* ================================================================
   CAPACITACIÓN POR CURSO
   ----------------------------------------------------------------
   Agrupa las constancias validadas por el nombre del curso, para ver
   quiénes tomaron cada uno. Los nombres se comparan sin acentos, sin
   mayúsculas y sin espacios de más, porque la lectura con IA no
   siempre los transcribe idénticos: "Apropiación del MCCEMS" y
   "APROPIACION DEL MCCEMS " deben contarse como el mismo curso.
   ================================================================ */

/* ================================================================
   Etiquetas de las gráficas de avance (recibidas / pendientes)
   ----------------------------------------------------------------
   La gráfica pinta el texto del mismo color que su barra. La barra de
   pendientes es gris muy claro, así que su texto casi no se leía. Aquí
   el texto se colorea aparte: verde lo recibido y rojo lo pendiente,
   sin cambiar el aspecto de las barras.
   ================================================================ */
const COLOR_RECIBIDO = "#059669";
const COLOR_PENDIENTE = "#e11d48";

function TooltipAvance({ active, payload, label, recibidoTxt = "Recibidas" }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: 10,
                  padding: "8px 12px", boxShadow: "0 4px 12px rgba(15,23,42,.08)" }}>
      <div style={{ fontWeight: 600, marginBottom: 4, color: "#0f172a" }}>{label}</div>
      {payload.map((it) => {
        const pendiente = it.dataKey === "pendientes";
        return (
          <div key={it.dataKey} style={{ color: pendiente ? COLOR_PENDIENTE : COLOR_RECIBIDO, fontWeight: 600 }}>
            {pendiente ? "Pendientes" : recibidoTxt} : {it.value}
          </div>
        );
      })}
    </div>
  );
}

const leyendaAvance = (recibidoTxt) => (v) => (
  <span style={{ color: v === "pendientes" ? COLOR_PENDIENTE : COLOR_RECIBIDO, fontWeight: 600 }}>
    {v === "pendientes" ? "Pendientes" : recibidoTxt}
  </span>
);

const claveCurso = (t) => (t || "")
  .toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();

function CapacitacionPorCurso({ db, certs, irA }) {
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [orden, setOrden] = useState("docentes"); // docentes | nombre

  const nombreDe = (id) => db.users.find(u => u.id === id)?.nombre || "—";

  const cursos = useMemo(() => {
    const mapa = new Map();
    certs.filter(c => c.estado === "validada" && !c._publico).forEach(c => {
      // Se colapsan los espacios de más, sin tocar acentos ni mayúsculas
      const titulo = (c.datos.curso || "").replace(/\s+/g, " ").trim();
      const clave = claveCurso(titulo);
      if (!clave) return;                       // sin título legible
      if (!mapa.has(clave)) {
        mapa.set(clave, { clave, titulo, participantes: new Map() });
      }
      const g = mapa.get(clave);
      /* Se conserva el título más largo: suele ser el más completo
         de las distintas transcripciones del mismo curso. */
      if (titulo.length > g.titulo.length) g.titulo = titulo;
      if (!g.participantes.has(c.docenteId)) {
        g.participantes.set(c.docenteId, {
          id: c.docenteId, horas: Number(c.datos.horas) || 0,
          fecha: c.datos.fecha_termino || "", institucion: c.datos.institucion || "",
        });
      }
    });
    return [...mapa.values()].map(g => ({
      ...g,
      lista: [...g.participantes.values()]
        .sort((a, b) => nombreDe(a.id).localeCompare(nombreDe(b.id), "es")),
      horas: Math.max(...[...g.participantes.values()].map(p => p.horas), 0),
    }));
  }, [certs, db.users]);

  const visibles = cursos
    .filter(c => !q || claveCurso(c.titulo).includes(claveCurso(q)))
    .sort((a, b) => orden === "nombre"
      ? a.titulo.localeCompare(b.titulo, "es")
      : (b.lista.length - a.lista.length) || a.titulo.localeCompare(b.titulo, "es"));

  const docentesActivos = db.users.filter(u => u.rol === "docente" && u.activo).length;

  const exportar = () => {
    const filas = [["Curso", "Docentes que lo tomaron", "Horas", "Docente", "Institución", "Fecha de término"]];
    visibles.forEach(c => c.lista.forEach(p => filas.push([
      c.titulo, c.lista.length, p.horas, nombreDe(p.id), p.institucion, p.fecha,
    ])));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = "capacitacion_por_curso.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Card className="p-4 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-bold text-sm">Capacitación por curso</h3>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={inputCls + " !mt-0 !pl-9 !w-52"} placeholder="Buscar curso…"
              value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <select className={inputCls + " !mt-0 !w-auto"} value={orden} onChange={e => setOrden(e.target.value)}>
            <option value="docentes">Más tomados primero</option>
            <option value="nombre">Por nombre</option>
          </select>
          <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar} disabled={!visibles.length}>
            <Download size={13} />Exportar
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 mb-3">
        {cursos.length} curso(s) distinto(s) con constancia validada. Toca uno para ver quiénes lo tomaron.
      </p>

      {visibles.length === 0 ? (
        <p className="text-sm text-slate-400 py-8 text-center">
          {q ? "Ningún curso coincide con la búsqueda." : "Aún no hay cursos validados con estos filtros."}
        </p>
      ) : (
        <div className="max-h-[28rem] overflow-y-auto">
          {visibles.map(c => {
            const abre = abierto === c.clave;
            const pct = docentesActivos ? Math.round(100 * c.lista.length / docentesActivos) : 0;
            return (
              <div key={c.clave} className="border-b border-slate-100 last:border-0">
                <button className="w-full text-left py-2.5 flex items-start gap-3 hover:bg-slate-50 px-2 -mx-2 rounded-lg"
                  onClick={() => setAbierto(abre ? null : c.clave)}>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-medium break-words">{c.titulo}</span>
                    <span className="block text-xs text-slate-400">
                      {c.horas > 0 && `${c.horas} h · `}{pct}% de los docentes activos
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {c.lista.length}
                  </span>
                  <ChevronRight size={15}
                    className={`shrink-0 text-slate-300 transition-transform mt-0.5 ${abre ? "rotate-90" : ""}`} />
                </button>
                {abre && (
                  <div className="pb-3 pl-2 space-y-1">
                    {c.lista.map(p => (
                      <button key={p.id} onClick={() => irA && irA("docentes", p.id)}
                        className="w-full text-left text-xs px-2.5 py-1.5 rounded-lg hover:bg-indigo-50 flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{nombreDe(p.id)}</span>
                        {p.institucion && <span className="text-slate-400">{p.institucion}</span>}
                        {p.fecha && <span className="text-slate-400">· {p.fecha}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function DashboardAdmin({ db, irA }) {
  const { certs, ciclo, UI } = usarFiltros(db);
  const docentes = db.users.filter(u => u.rol === "docente" && u.activo);
  const validadas = certs.filter(c => c.estado === "validada");
  const horasTot = validadas.reduce((s, c) => s + (Number(c.datos.horas) || 0), 0);
  const pendientes = db.certs.filter(c => c.estado === "pendiente_validacion").length;
  const cumplieron = docentes.filter(d => horasValidadas(db, d.id, ciclo) >= metaDe(db, d.id)).length;

  const MESES = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
  const porMes = MESES.map((m, i) => ({ mes: m, horas: validadas.filter(c => c.datos.fecha_termino && new Date(c.datos.fecha_termino + "T12:00").getMonth() === i).reduce((s, c) => s + (Number(c.datos.horas) || 0), 0) }));
  const porDocente = docentes.map(d => ({ nombre: d.nombre.split(" ")[0] + " " + (d.nombre.split(" ")[1]?.[0] || "") + ".", horas: certs.filter(c => c.docenteId === d.id && c.estado === "validada").reduce((s, c) => s + (Number(c.datos.horas) || 0), 0) })).sort((a, b) => b.horas - a.horas);
  const porCat = CATEGORIAS.map(cat => ({ name: cat, value: validadas.filter(c => c.datos.categoria === cat).length })).filter(x => x.value > 0);
  const cumpl = [
    { name: "Meta alcanzada", value: docentes.filter(d => { const p = 100 * horasValidadas(db, d.id, ciclo) / metaDe(db, d.id); return p >= db.config.semVerde; }).length, color: SEM_COLORS.verde },
    { name: "En proceso", value: docentes.filter(d => { const p = 100 * horasValidadas(db, d.id, ciclo) / metaDe(db, d.id); return p >= db.config.semAmarillo && p < db.config.semVerde; }).length, color: SEM_COLORS.amarillo },
    { name: "Bajo cumplimiento", value: docentes.filter(d => { const p = 100 * horasValidadas(db, d.id, ciclo) / metaDe(db, d.id); return p < db.config.semAmarillo; }).length, color: SEM_COLORS.rojo },
  ].filter(x => x.value > 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Panorama institucional</h2>
          <p className="text-sm text-slate-500">Capacitación del personal docente: horas, constancias y avance hacia la meta.</p>
        </div>
        {UI}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <Stat icono={Users} label="Docentes activos" valor={docentes.length} />
        <Stat icono={BookOpen} label="Cursos registrados" valor={certs.length} />
        <Stat icono={Clock} label="Horas validadas" valor={horasTot} />
        <Stat icono={TrendingUp} label="Promedio por docente" valor={docentes.length ? (horasTot / docentes.length).toFixed(1) : 0} />
        <Stat icono={FileCheck} label="Constancias pendientes" valor={pendientes} color={pendientes > 0 ? "text-amber-600" : "text-slate-900"} />
        <Stat icono={Target} label="Alcanzaron la meta" valor={docentes.length ? Math.round(100 * cumplieron / docentes.length) + "%" : "—"} sub={`${cumplieron} de ${docentes.length}`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Horas de capacitación por mes</h3>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={porMes}><CartesianGrid strokeDasharray="3 3" stroke="#e5e9f0" />
              <XAxis dataKey="mes" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip />
              <Bar dataKey="horas" fill="#1a2340" radius={[4, 4, 0, 0]} /></BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Horas por docente</h3>
          {/* Barras horizontales: los nombres se leen completos también en el celular */}
          <ResponsiveContainer width="100%" height={Math.max(220, porDocente.length * 26 + 30)}>
            <BarChart data={[...porDocente].sort((a, b) => b.horas - a.horas)} layout="vertical" margin={{ top: 4, right: 34, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e9f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="nombre" width={92} tick={{ fontSize: 11 }} interval={0} />
              <Tooltip />
              <Bar dataKey="horas" fill="#E8871E" radius={[0, 4, 4, 0]} barSize={16}>
                <LabelList dataKey="horas" position="right" style={{ fontSize: 11, fontWeight: 700, fill: "#334155" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Cursos por categoría</h3>
          {porCat.length === 0 ? <p className="text-sm text-slate-400 py-8 text-center">Aún no hay cursos validados con estos filtros.</p> :
          <ResponsiveContainer width="100%" height={300}>
            <PieChart margin={{ top: 22, right: 12, bottom: 4, left: 12 }}><Pie data={porCat} dataKey="value" nameKey="name" cy="42%" outerRadius="62%" label={{ fontSize: 12, fontWeight: 700 }}>
              {porCat.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}</Pie>
              <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
          </ResponsiveContainer>}
        </Card>
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Docentes según cumplimiento de meta</h3>
          {cumpl.length === 0 ? <p className="text-sm text-slate-400 py-8 text-center">Sin docentes registrados.</p> :
          <ResponsiveContainer width="100%" height={280}>
            <PieChart margin={{ top: 22, right: 12, bottom: 4, left: 12 }}><Pie data={cumpl} dataKey="value" nameKey="name" cy="44%" innerRadius="38%" outerRadius="64%" label={{ fontSize: 13, fontWeight: 700 }}>
              {cumpl.map((x, i) => <Cell key={i} fill={x.color} />)}</Pie>
              <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
          </ResponsiveContainer>}
        </Card>
        <CapacitacionPorCurso db={db} certs={certs} irA={irA} />
      </div>

      <div>
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-2">Semáforo de docentes · ciclo {ciclo === "historico" ? "histórico" : ciclo}</h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {docentes.map(d => {
              const h = horasValidadas(db, d.id, ciclo); const m = metaDe(db, d.id);
              const pct = m ? Math.round(100 * h / m) : 0; const sem = semaforoDe(db, pct);
              return (
                <button key={d.id} onClick={() => irA("expediente_docente", d.id)} className="w-full flex items-center gap-2 text-sm py-1 hover:bg-slate-50 rounded-lg px-1">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: SEM_COLORS[sem] }} />
                  <span className="flex-1 text-left truncate">{d.nombre}</span>
                  <span className="text-xs font-semibold text-slate-500">{h}/{m} h · {pct}%</span>
                  <ChevronRight size={14} className="text-slate-300" />
                </button>
              );
            })}
            {docentes.length === 0 && <p className="text-sm text-slate-400 py-2">Agrega docentes en la sección Docentes.</p>}
          </div>
        </Card>
      </div>
      <Reportes db={db} dentroDeTablero />
    </div>
  );
}

/* ================================================================
   DASHBOARD DEL DOCENTE
   ================================================================ */

/* Saludo según la hora, como en un portal de uso diario */
const saludoHora = () => {
  const h = new Date().getHours();
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
};

/* Acceso rápido: azulejo con ícono, etiqueta y contador opcional */
function Azulejo({ icono: Ico, label, color, badge, onClick }) {
  return (
    <button onClick={onClick}
      className="relative bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex flex-col items-center justify-center gap-2 text-center hover:shadow-md hover:-translate-y-0.5 transition active:scale-95">
      <span className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: color + "1a" }}>
        <Ico size={21} style={{ color }} />
      </span>
      <span className="text-[11px] font-semibold text-slate-700 leading-tight">{label}</span>
      {badge > 0 && (
        <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E8871E] text-white text-[10px] font-bold flex items-center justify-center">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
    </button>
  );
}

function DashboardDocente({ db, user, irA }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const h = horasValidadas(db, user.id, ciclo);
  const hp = horasPendientes(db, user.id, ciclo);
  const meta = metaDe(db, user.id);
  const pct = meta ? Math.round(100 * h / meta) : 0;
  const sem = semaforoDe(db, pct);
  /* El lugar que se muestra aquí debe ser el del RANKING GENERAL (el
     mismo que ve al entrar a "Ranking"), no el de capacitación: si no,
     el docente ve un número en el tablero y otro distinto adentro. */
  const rank = conLugares(rankingGeneral(db, ciclo, periodoDeFecha()), r => r.puntos);
  const miFila = rank.find(r => r.id === user.id);
  const pos = miFila?.lugar || 0;
  const misCerts = db.certs.filter(c => c.docenteId === user.id);
  const validados = misCerts.filter(c => c.estado === "validada");
  const pendCount = misCerts.filter(c => ["pendiente_validacion", "revision_docente"].includes(c.estado)).length;
  const exp = completitudExpediente(db, user.id);
  const misLogros = db.logros.filter(l => l.docenteId === user.id
    && l.clave.endsWith("@" + ciclo) && logroVigente(l.clave));
  const pendAvisos = avisosPendientes(db, user);
  const pendEntregas = pendientesEntrega(db, user.id);
  const asig = asignacionDe(db, user.id);
  const avEnt = asig ? avanceDe(db, asig) : null;

  // Los accesos llevan a las mismas secciones del menú lateral
  const accesos = [
    { id: "avisos", label: "Avisos", icono: Megaphone, color: "#E8871E", badge: pendAvisos.length },
    { id: "mi_asignacion", label: "Mi asignación", icono: FolderOpen, color: "#7c3aed", badge: pendEntregas },
    { id: "ausentes", label: "Alumnos ausentes", icono: Users, color: "#e11d48" },
    { id: "cursos", label: "Subir constancia", icono: Upload, color: "#059669" },
    { id: "calendario", label: "Calendario", icono: CalendarDays, color: "#0ea5e9" },
    { id: "programas", label: "Programas", icono: BookOpen, color: "#2563eb" },
    { id: "expediente", label: "Mi perfil", icono: GraduationCap, color: "#db2777" },
    ...(db.config.rankingPublico ? [{ id: "ranking", label: "Ranking", icono: Trophy, color: "#ca8a04" }] : []),
    { id: "logros", label: "Logros", icono: Award, color: "#e11d48" },
  ];

  return (
    <div className="space-y-5">
      {/* Encabezado: saludo y resumen del ciclo */}
      <div className="rounded-3xl bg-gradient-to-br from-[#1a2340] to-[#2f3d6b] text-white p-5 sm:p-6 relative overflow-hidden">
        <img src={MASCOTA} alt="" className="absolute -right-3 -bottom-4 w-28 sm:w-32 object-contain opacity-90 pointer-events-none" />
        <div className="relative">
          <p className="text-sm text-slate-300">{saludoHora()},</p>
          <h2 className="text-2xl font-bold leading-tight" style={{fontFamily:"'Archivo', sans-serif"}}>
            {(() => { const t = db.users.find(u => u.id === user.id)?.tratamiento; return `${t ? t + " " : ""}${user.nombre.split(" ")[0]}`; })()}
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">{user.area || "Docente"}</p>
          {(() => {
            // Tendencia: horas validadas en los últimos 7 días
            const hace7 = Date.now() - 7 * 864e5;
            const hs = db.certs.filter(c => c.docenteId === user.id && c.estado === "validada" && c.validadoEn && new Date(c.validadoEn).getTime() >= hace7)
              .reduce((a, c) => a + (Number(c.datos?.horas) || 0), 0);
            return hs > 0 && (
              <span className="inline-flex items-center gap-1 mt-2 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-400/20 text-emerald-100">
                <TrendingUp size={13} />+{hs} h validadas esta semana
              </span>
            );
          })()}

          <div className="flex flex-wrap gap-4 mt-4 pr-24 sm:pr-28">
            <div>
              <div className="text-2xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{h}<span className="text-sm font-normal text-slate-300">/{meta} h</span></div>
              <div className="text-[11px] text-slate-300">Capacitación</div>
            </div>
            {avEnt && avEnt.requeridas > 0 && (
              <div>
                <div className="text-2xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{avEnt.entregadas}<span className="text-sm font-normal text-slate-300">/{avEnt.requeridas}</span></div>
                <div className="text-[11px] text-slate-300">Entregas</div>
              </div>
            )}
            <div>
              <div className="text-2xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{pos > 0 && (miFila?.puntos || 0) > 0 ? `#${pos}` : "—"}</div>
              <div className="text-[11px] text-slate-300">Ranking general</div>
            </div>
          </div>

          <div className="mt-3 pr-24 sm:pr-28">
            <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: Math.min(pct, 100) + "%", background: SEM_COLORS[sem] }} />
            </div>
            <p className="text-[11px] text-slate-300 mt-1">
              {sem === "verde" ? "Meta del ciclo alcanzada" : sem === "amarillo" ? `Vas al ${pct}% de tu meta` : `Vas al ${pct}% de tu meta: aún hay tiempo`}
            </p>
          </div>
        </div>
      </div>

      {/* Accesos rápidos */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-sm">Accesos rápidos</h3>
          <select className={inputCls + " !mt-0 !w-auto !py-1 !text-xs"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
            {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
          {accesos.map(a => (
            <Azulejo key={a.id} icono={a.icono} label={a.label} color={a.color}
              badge={a.badge} onClick={() => irA(a.id)} />
          ))}
        </div>
      </div>

      {/* Lo que requiere atención */}
      {(pendAvisos.length > 0 || pendEntregas > 0 || exp.pct < 100 || pendCount > 0) && (
        <div className="space-y-2">
          <h3 className="font-bold text-sm">Pendientes</h3>

          {pendAvisos.length > 0 && (
            <button onClick={() => irA("avisos")}
              className={`w-full text-left p-3 rounded-2xl border flex items-center gap-3 transition ${
                pendAvisos.some(a => a.prioridad === "Urgente")
                  ? "bg-rose-50 border-rose-200 hover:bg-rose-100"
                  : "bg-amber-50 border-amber-200 hover:bg-amber-100"}`}>
              <Megaphone className={pendAvisos.some(a => a.prioridad === "Urgente") ? "text-rose-600 shrink-0" : "text-amber-600 shrink-0"} size={20} />
              <div className="flex-1 text-sm">
                <b>{pendAvisos.length} aviso{pendAvisos.length > 1 ? "s" : ""} por confirmar.</b>{" "}
                Consulta los comunicados y marca que los leíste.
              </div>
              <ChevronRight size={16} className="text-slate-400" />
            </button>
          )}

          {pendEntregas > 0 && (
            <button onClick={() => irA("mi_asignacion")}
              className="w-full text-left p-3 rounded-2xl bg-violet-50 border border-violet-200 flex items-center gap-3 hover:bg-violet-100 transition">
              <FolderOpen className="text-violet-600 shrink-0" size={20} />
              <div className="flex-1 text-sm text-violet-900">
                <b>{pendEntregas} entrega{pendEntregas > 1 ? "s" : ""} pendiente{pendEntregas > 1 ? "s" : ""}.</b>{" "}
                Revisa tus planeaciones, planes de trabajo e informes.
              </div>
              <ChevronRight size={16} className="text-violet-400" />
            </button>
          )}

          {exp.pct < 100 && (
            <button onClick={() => irA("expediente")} className="w-full text-left p-3 rounded-2xl bg-sky-50 border border-sky-200 flex items-center gap-3 hover:bg-sky-100 transition">
              <GraduationCap className="text-sky-600 shrink-0" size={20} />
              <div className="flex-1 text-sm text-sky-900">
                <b>Perfil académico al {exp.pct}%.</b> Complétalo para que la escuela conozca tu formación.
              </div>
              <ChevronRight size={16} className="text-sky-400" />
            </button>
          )}

          {pendCount > 0 && (
            <button onClick={() => irA("cursos")} className="w-full text-left p-3 rounded-2xl bg-slate-50 border border-slate-200 flex items-center gap-3 hover:bg-slate-100 transition">
              <Clock className="text-slate-500 shrink-0" size={20} />
              <div className="flex-1 text-sm text-slate-700">
                <b>{pendCount} constancia(s) en revisión</b> · {hp} hora(s) por validar.
              </div>
              <ChevronRight size={16} className="text-slate-400" />
            </button>
          )}
        </div>
      )}

      {/* Cifras del ciclo */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat icono={BookOpen} label="Cursos validados" valor={validados.filter(c => c.ciclo === ciclo).length} sub={`${validados.length} en total`} />
        <Stat icono={Clock} label="Horas acumuladas" valor={h} sub="este ciclo" />
        <Stat icono={FileCheck} label="Horas pendientes" valor={hp} sub={`${pendCount} constancia(s)`} color={hp > 0 ? "text-amber-600" : "text-slate-900"} />
        <Stat icono={Award} label="Insignias del ciclo" valor={misLogros.length} sub={`de ${LOGROS_DEF.length} posibles`} />
      </div>

      {/* Historial */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-sm">Historial de cursos</h3>
          <button className="text-xs text-indigo-600 font-semibold" onClick={() => irA("cursos")}>Ver todos</button>
        </div>
        <TablaCursos certs={misCerts.slice().sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || "")).slice(0, 5)} db={db} />
      </Card>
    </div>
  );
}

function TablaCursos({ certs, db, acciones }) {
  if (certs.length === 0) return <p className="text-sm text-slate-400 py-6 text-center">Todavía no hay constancias aquí. Sube tu primera constancia para comenzar.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="text-left text-[11px] uppercase text-slate-400 border-b border-slate-200">
          <th className="py-2 pr-3">Curso</th><th className="py-2 pr-3 hidden md:table-cell">Institución</th>
          <th className="py-2 pr-3">Horas</th><th className="py-2 pr-3 hidden lg:table-cell">Categoría</th>
          <th className="py-2 pr-3 hidden md:table-cell">Término</th>
          <th className="py-2 pr-3 hidden sm:table-cell">Ciclo</th><th className="py-2 pr-3">Estado</th>
          {acciones && <th className="py-2"></th>}
        </tr></thead>
        <tbody>
          {certs.map(c => (
            <tr key={c.id} className="border-b border-slate-100 last:border-0">
              <td className="py-2.5 pr-3 font-medium sm:max-w-[220px]">
                {/* En el celular el nombre se ve completo; en pantalla grande, en un renglón */}
                <div className="break-words sm:truncate">{c.datos.curso || <span className="text-slate-400 italic">Sin título detectado</span>}</div>
                {c.dupFlag && <span className="text-[10px] font-bold text-amber-600 flex items-center gap-1"><AlertTriangle size={11}/>Posible constancia duplicada</span>}
              </td>
              <td className="py-2.5 pr-3 hidden md:table-cell text-slate-500 max-w-[180px] truncate">{c.datos.institucion || "—"}</td>
              <td className="py-2.5 pr-3 font-semibold">{c.datos.horas ?? "—"}</td>
              <td className="py-2.5 pr-3 hidden lg:table-cell text-slate-500">{c.datos.categoria || "—"}</td>
              <td className="py-2.5 pr-3 hidden md:table-cell text-slate-500">{fmtFecha(c.datos.fecha_termino)}</td>
              <td className="py-2.5 pr-3 hidden sm:table-cell text-slate-500 whitespace-nowrap">
                {c.ciclo || "—"}
                {!tieneFechaDeCiclo(c.datos) && (
                  <span title="Sin fecha de emisión registrada: captúrala para archivar la constancia en el ciclo correcto."
                    className="ml-1 text-amber-500">⚠</span>
                )}
              </td>
              <td className="py-2.5 pr-3"><Badge estado={c.estado} />
                {c.estado === "rechazada" && c.motivoRechazo && <div className="text-[11px] text-rose-600 mt-0.5 max-w-[180px]">Motivo: {c.motivoRechazo}</div>}
              </td>
              {acciones && <td className="py-2.5">{acciones(c)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ================================================================
   CARGA DE CONSTANCIAS · flujo con IA
   ================================================================ */

const camposConstancia = [
  ["curso", "Nombre del curso", "text"],
  ["institucion", "Institución que lo impartió", "text"],
  ["fecha_inicio", "Fecha de inicio", "date"],
  ["fecha_termino", "Fecha de término", "date"],
  ["horas", "Duración en horas", "number"],
  ["modalidad", "Modalidad", "text"],
  ["folio", "Folio de la constancia", "text"],
  ["fecha_emision", "Fecha de emisión", "date"],
];

function FormularioConstancia({ cert, onChange }) {
  const d = cert.datos;
  const set = (k, v) => onChange({ ...cert, datos: { ...d, [k]: v === "" ? null : v } });
  const detectado = (k) => cert.detectados ? cert.detectados.includes(k) : undefined;
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      {camposConstancia.map(([k, label, tipo]) => (
        <Campo key={k} label={label} detectado={detectado(k)}>
          <input className={inputCls} type={tipo} value={d[k] ?? ""} onChange={e => set(k, tipo === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />
        </Campo>
      ))}
      <Campo label="Categoría o área de capacitación" detectado={detectado("categoria")}>
        <select className={inputCls} value={d.categoria ?? ""} onChange={e => set("categoria", e.target.value)}>
          <option value="">— Selecciona —</option>
          {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
        </select>
      </Campo>
      <Campo label="Otros datos detectados">
        <input className={inputCls} value={d.otros ?? ""} onChange={e => set("otros", e.target.value)} />
      </Campo>
    </div>
  );
}

function SubirConstancia({ db, user, mutar, irA, compacto = false }) {
  const [fase, setFase] = useState("elegir"); // elegir | subiendo | ia | revisar | enviado | error
  const [progreso, setProgreso] = useState(0);
  const [cert, setCert] = useState(null);
  const [errMsg, setErrMsg] = useState("");
  const [avisoArchivo, setAvisoArchivo] = useState("");
  const inputRef = useRef();
  const exp = completitudExpediente(db, user.id);
  const bloqueado = db.config.perfilObligatorio && exp.pct < 100;

  const procesar = async (file) => {
    if (!file) return;
    if (file.type !== "application/pdf") { setErrMsg("Solo se aceptan archivos PDF para constancias."); setFase("error"); return; }
    setFase("subiendo"); setProgreso(10); setErrMsg(""); setAvisoArchivo("");
    try {
      const base64 = await leerComoBase64(file);
      setProgreso(35);
      const id = uid();
      const guardado = await guardarArchivo(id, base64, file.type, file.name);
      if (!guardado.guardado) setAvisoArchivo("El PDF supera el límite de almacenamiento; se registrarán los datos pero el archivo no quedará guardado. Conserva tu original.");
      setProgreso(55); setFase("ia");
      let datos = {}, detectados = [], fallo = false;
      try {
        datos = await extraerConIA({ base64, mime: "application/pdf", tipo: "constancia" });
        detectados = Object.entries(datos).filter(([k, v]) => v !== null && v !== "" && k !== "docente").map(([k]) => k);
      } catch (e) { fallo = true; }
      setProgreso(90);
      const nuevo = {
        id, docenteId: user.id, ciclo: cicloDeConstancia(datos),
        archivoNombre: file.name, archivoGuardado: guardado.guardado,
        estado: "revision_docente",
        datos: {
          curso: datos.curso ?? null, institucion: datos.institucion ?? null,
          fecha_inicio: datos.fecha_inicio ?? null, fecha_termino: datos.fecha_termino ?? null,
          horas: datos.horas ?? null, modalidad: datos.modalidad ?? null,
          categoria: CATEGORIAS.includes(datos.categoria) ? datos.categoria : (datos.categoria ? "Otro" : null),
          folio: datos.folio ?? null, fecha_emision: datos.fecha_emision ?? null, otros: datos.otros ?? null,
        },
        detectados, iaFallo: fallo, creadoEn: ahora(),
        historial: [{ fecha: ahora(), accion: "Constancia cargada" + (fallo ? " (la IA no pudo procesarla; captura manual)" : " y procesada con IA"), por: user.nombre }],
      };
      setCert(nuevo); setProgreso(100); setFase("revisar");
    } catch (e) {
      setErrMsg("Ocurrió un problema al procesar el archivo: " + e.message); setFase("error");
    }
  };

  const enviarValidacion = async () => {
    if (!cert.datos.curso || !cert.datos.horas) {
      setErrMsg("Antes de enviar, captura al menos el nombre del curso y las horas."); return;
    }
    await mutar(d => {
      const dup = detectarDuplicado(d, cert);
      const c = { ...cert, estado: "pendiente_validacion", dupFlag: !!dup };
      c.historial.push({ fecha: ahora(), accion: "Enviada a validación por el docente" + (dup ? " · marcada como posible duplicado" : ""), por: user.nombre });
      d.certs.unshift(c);
      registrarActividad(d, `${user.nombre} subió una nueva constancia: “${c.datos.curso}”.`);
      d.users.filter(u => esRolValidador(u.rol) && u.activo).forEach(a =>
        notificar(d, a.id, `📄 ${user.nombre} envió la constancia “${c.datos.curso}” a validación.${dup ? " ⚠️ Posible duplicado." : ""}`));
    });
    setFase("enviado");
  };

  const noDetectados = cert ? camposConstancia.map(([k]) => k).concat(["categoria"]).filter(k => !(cert.detectados || []).includes(k)) : [];

  return (
    <div className={compacto ? "space-y-4" : "max-w-3xl mx-auto space-y-4"}>
      {!compacto && <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Subir constancia</h2>
        <p className="text-sm text-slate-500">Sube el PDF de tu constancia; la IA lee los datos y tú solo los revisas.</p>
      </div>}
      <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 flex-wrap">
        {["Subir", "Extraer con IA", "Revisar", "Enviar a validación"].map((p, i) => (
          <React.Fragment key={p}>
            {i > 0 && <ChevronRight size={12} />}
            <span className={["elegir","subiendo"].includes(fase) && i === 0 || fase === "ia" && i === 1 || fase === "revisar" && i === 2 || fase === "enviado" && i === 3 ? "text-[#E8871E]" : ""}>{p}</span>
          </React.Fragment>
        ))}
      </div>

      {bloqueado && (
        <Card className="p-4 border-amber-300 bg-amber-50 text-sm text-amber-900 flex gap-2">
          <AlertTriangle size={18} className="shrink-0" />
          <span>La administración activó el <b>perfil obligatorio</b>: completa tu perfil académico ({exp.pct}%) antes de registrar capacitaciones. Ve a <b>Mi perfil académico</b>.</span>
        </Card>
      )}

      {fase === "elegir" && !bloqueado && (
        <Card className="p-8 text-center border-2 border-dashed border-slate-300 hover:border-[#E8871E] transition cursor-pointer" >
          <input ref={inputRef} type="file" accept="application/pdf" className="hidden" onChange={e => procesar(e.target.files[0])} />
          <div onClick={() => inputRef.current.click()}>
            <Upload size={36} className="mx-auto text-slate-300 mb-3" />
            <p className="font-semibold">Selecciona el PDF de tu constancia</p>
            <p className="text-sm text-slate-500 mt-1">El sistema leerá el documento con IA y te mostrará los datos detectados para que los revises.</p>
            <button className={btnPrim + " mt-4"}>Elegir archivo PDF</button>
          </div>
        </Card>
      )}

      {(fase === "subiendo" || fase === "ia") && (
        <Card className="p-8 text-center">
          <Loader2 size={32} className="mx-auto animate-spin text-[#E8871E] mb-3" />
          <p className="font-semibold">{fase === "subiendo" ? "Guardando tu archivo…" : "La IA está leyendo tu constancia…"}</p>
          <div className="h-2 rounded-full bg-slate-200 mt-4 max-w-xs mx-auto overflow-hidden">
            <div className="h-full bg-[#E8871E] rounded-full transition-all duration-500" style={{ width: progreso + "%" }} />
          </div>
        </Card>
      )}

      {fase === "revisar" && cert && (
        <Card className="p-5 space-y-4" data-formulario-abierto>
          <div className="flex items-center gap-2 text-sm">
            <FileText size={16} className="text-slate-400" />
            <span className="font-medium">{cert.archivoNombre}</span>
            <Badge estado="revision_docente" />
          </div>
          {avisoArchivo && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">{avisoArchivo}</p>}
          {cert.iaFallo
            ? <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">La IA no pudo extraer información de este documento. Captura los datos manualmente.</p>
            : <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
                La IA detectó <b>{(cert.detectados || []).length}</b> campo(s). {noDetectados.length > 0 && <>No pudo detectar: <b>{noDetectados.length}</b> campo(s) (marcados en ámbar). La IA nunca inventa datos: revisa y completa lo que falte.</>}
              </p>}
          <FormularioConstancia cert={cert} onChange={setCert} />
          {errMsg && <p className="text-sm text-rose-600">{errMsg}</p>}
          <div className="flex flex-wrap gap-2 justify-end">
            <button className={btnSec} onClick={() => {
              // El PDF ya se había guardado al elegirlo: si se descarta, se borra
              if (cert?.archivoGuardado && cert?.id) eliminarArchivo(cert.id);
              setCert(null); setFase("elegir");
            }}>Descartar</button>
            <button className={btnPrim} onClick={enviarValidacion}><CheckCircle2 size={15} /> Enviar a validación</button>
          </div>
        </Card>
      )}

      {fase === "enviado" && (
        <Card className="p-8 text-center">
          <CheckCircle2 size={40} className="mx-auto text-emerald-600 mb-3" />
          <p className="font-bold text-lg">Constancia enviada a validación</p>
          <p className="text-sm text-slate-500 mt-1">Las horas se sumarán a tu historial cuando la administración la valide. Puedes seguir su estado en “Mis cursos”.</p>
          <div className="flex gap-2 justify-center mt-4">
            <button className={btnSec} onClick={() => { setCert(null); setFase("elegir"); }}>Subir otra</button>
            <button className={btnPrim} onClick={() => irA("cursos")}>Ir a mis cursos</button>
          </div>
        </Card>
      )}

      {fase === "error" && (
        <Card className="p-6 text-center">
          <XCircle size={32} className="mx-auto text-rose-500 mb-2" />
          <p className="text-sm text-slate-700">{errMsg}</p>
          <button className={btnSec + " mt-3"} onClick={() => setFase("elegir")}>Intentar de nuevo</button>
        </Card>
      )}
    </div>
  );
}

/* ================================================================
   MIS CURSOS (docente)
   ================================================================ */

function VerArchivoBtn({ certId, guardado }) {
  const [abriendo, setAbriendo] = useState(false);
  if (!guardado) return null;
  const abrir = async () => {
    setAbriendo(true);
    const f = await leerArchivo(certId);
    setAbriendo(false);
    if (!f) return;
    const bytes = atob(f.base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: f.mime }));
    window.open(url, "_blank");
  };
  return <button onClick={abrir} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Ver documento">{abriendo ? <Loader2 size={15} className="animate-spin"/> : <Eye size={15} />}</button>;
}

/* Confirmación reforzada para borrados de la dirección: hay que
   escribir BORRAR (mayúsculas o minúsculas) para continuar. */
function confirmarBorrado(mensaje) {
  const r = window.prompt(`${mensaje}\n\nPara confirmar, escribe BORRAR:`);
  if (r === null) return false;
  if (r.trim().toUpperCase() !== "BORRAR") { alert("No se borró nada: no escribiste BORRAR."); return false; }
  return true;
}

/* Descarga el documento con un nombre claro (docente + tipo), en su
   formato original (PDF o imagen). */
function DescargarArchivoBtn({ clave, guardado, nombre }) {
  const [bajando, setBajando] = useState(false);
  if (!guardado) return null;
  const bajar = async () => {
    setBajando(true);
    try {
      const f = await leerArchivo(clave);
      if (!f) { alert("No se encontró el archivo."); return; }
      const bytes = atob(f.base64);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      const ext = (f.nombre && f.nombre.includes(".")) ? f.nombre.split(".").pop().toLowerCase()
        : (f.mime || "").includes("pdf") ? "pdf" : (f.mime || "").includes("png") ? "png" : "jpg";
      const url = URL.createObjectURL(new Blob([arr], { type: f.mime }));
      const a = document.createElement("a");
      a.href = url; a.download = `${nombre}.${ext}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } finally { setBajando(false); }
  };
  return <button onClick={bajar} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Descargar documento">{bajando ? <Loader2 size={15} className="animate-spin"/> : <Download size={15} />}</button>;
}

function MisCursos({ db, user, mutar, irA }) {
  const [cicloF, setCicloF] = useState("todos");
  const [estado, setEstado] = useState("todos");
  const [cat, setCat] = useState("todas");
  const [editando, setEditando] = useState(null);
  const mis = db.certs.filter(c => c.docenteId === user.id)
    .filter(c => cicloF === "todos" || c.ciclo === cicloF)
    .filter(c => estado === "todos" || c.estado === estado)
    .filter(c => cat === "todas" || c.datos.categoria === cat)
    .sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || ""));
  const misCiclos = [...new Set(db.certs.filter(c => c.docenteId === user.id).map(c => c.ciclo).filter(Boolean))].sort().reverse();

  // El docente puede quitar de su historial una constancia rechazada
  const descartarRechazada = async (c) => {
    if (c.estado !== "rechazada") return;
    if (!window.confirm(`¿Quitar de tu historial la constancia “${c.datos.curso || c.archivoNombre}”?\n\nNo pasó la validación, así que no suma horas. Esta acción no se puede deshacer.`)) return;
    await mutar(d => { d.certs = d.certs.filter(x => x.id !== c.id); });
    await eliminarArchivo(c.id);
  };

  const guardarEdicion = async () => {
    await mutar(d => {
      const c = d.certs.find(x => x.id === editando.id);
      if (!c || c.estado === "validada") return; // no editable tras validación
      c.datos = editando.datos;
      c.ciclo = cicloDeConstancia(editando.datos); // corte de ciclo en agosto
      c.estado = "pendiente_validacion";
      c.dupFlag = !!detectarDuplicado(d, c);
      c.historial.push({ fecha: ahora(), accion: "Datos corregidos por el docente y reenviados a validación", por: user.nombre });
      d.users.filter(u => esRolValidador(u.rol) && u.activo).forEach(a => notificar(d, a.id, `✏️ ${user.nombre} corrigió la constancia “${c.datos.curso}”.`));
    });
    setEditando(null);
  };

  const ciclo = db.config.cicloActual;
  const hValidadas = horasValidadas(db, user.id, ciclo);
  const hPend = horasPendientes(db, user.id, ciclo);
  const meta = metaDe(db, user.id);
  const pct = meta ? Math.round(100 * hValidadas / meta) : 0;
  const sem = semaforoDe(db, pct);
  const nValidadas = db.certs.filter(c => c.docenteId === user.id && c.estado === "validada").length;
  const nPend = db.certs.filter(c => c.docenteId === user.id
    && ["pendiente_validacion", "revision_docente"].includes(c.estado)).length;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mis cursos</h2>
        <p className="text-sm text-slate-500">
          Sube aquí tus constancias de capacitación y consulta abajo tu historial.
        </p>
      </div>

      {/* Subida de constancias */}
      <SubirConstancia db={db} user={user} mutar={mutar} irA={irA} compacto />

      {/* Resumen del ciclo en curso */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat icono={Clock} label="Horas validadas" valor={hValidadas} sub={`meta: ${meta} h`} />
        <Stat icono={FileCheck} label="Horas por validar" valor={hPend} sub={`${nPend} constancia(s)`}
          color={hPend > 0 ? "text-amber-600" : "text-slate-900"} />
        <Stat icono={BookOpen} label="Cursos validados" valor={nValidadas} sub="en total" />
        <Card className="p-4">
          <div className="flex items-center gap-2 text-slate-400 mb-1">
            <Target size={15} /><span className="text-[11px] uppercase font-semibold">Avance del ciclo</span>
          </div>
          <div className="text-2xl font-bold" style={{fontFamily:"'Archivo', sans-serif", color: SEM_COLORS[sem]}}>{pct}%</div>
          <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1.5">
            <div className="h-full rounded-full" style={{ width: Math.min(pct, 100) + "%", background: SEM_COLORS[sem] }} />
          </div>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h3 className="font-bold text-sm">Historial de constancias</h3>
        <div className="flex flex-wrap gap-2">
          <select className={inputCls + " !mt-0 !w-auto"} value={cicloF} onChange={e => setCicloF(e.target.value)}>
            <option value="todos">Todos los ciclos</option>{misCiclos.map(a => <option key={a} value={a}>Ciclo {a}</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={cat} onChange={e => setCat(e.target.value)}>
            <option value="todas">Todas las categorías</option>{CATEGORIAS.map(c => <option key={c}>{c}</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={estado} onChange={e => setEstado(e.target.value)}>
            <option value="todos">Todos los estados</option>
            {Object.entries(ESTADOS_CERT).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
      </div>
      <Card className="p-4">
        <TablaCursos certs={mis} db={db} acciones={(c) => (
          <div className="flex gap-1">
            <VerArchivoBtn certId={c.id} guardado={c.archivoGuardado} />
            {["revision_docente", "pendiente_validacion", "rechazada"].includes(c.estado) &&
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Corregir datos" onClick={() => setEditando(JSON.parse(JSON.stringify(c)))}><Pencil size={15} /></button>}
            {c.estado === "rechazada" &&
              <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Quitar de mi historial" onClick={() => descartarRechazada(c)}><Trash2 size={15} /></button>}
          </div>
        )} />
      </Card>
      {editando && (
        <Modal titulo="Corregir constancia" onClose={() => setEditando(null)}>
          <FormularioConstancia cert={editando} onChange={setEditando} />
          <p className="text-xs text-slate-500 mt-3">Al guardar, la constancia volverá a la fila de validación de la administración.</p>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setEditando(null)}>Cancelar</button>
            <button className={btnPrim} onClick={guardarEdicion}>Guardar y reenviar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ================================================================
   RANKING Y PODIO
   ================================================================ */

/* ================================================================
   RANKING DE ENTREGAS (jefe académico y administrador)
   ================================================================ */

/* ================================================================
   PANEL DE TUTORÍAS (coordinador de tutorías y administración)
   Reúne lo que entregan los tutores: plan de trabajo, ficha de
   identificación e informes. Solo consulta: el coordinador revisa y
   descarga, no modifica el trabajo de nadie.
   ================================================================ */

const TIPOS_TUTORIA = [
  ["plan", "Plan de trabajo"],
  ["ficha", "Ficha de identificación"],
  ["informe", "Informes"],
];

function PanelTutorias({ db, irA }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const [periodo, setPeriodo] = useState(periodoDeFecha());
  const [q, setQ] = useState("");
  const [soloPendientes, setSoloPendientes] = useState(false);

  /* Tutores del semestre: quienes tienen una actividad de tutoría en su
     asignación. De cada uno se toma únicamente ese encargo. */
  const tutores = useMemo(() => {
    return db.asignaciones
      .filter(a => a.ciclo === ciclo && (a.periodo || "ago-ene") === periodo)
      .map(a => {
        const encargo = encargosDe(db, a).find(e => e.tipo === "tutoria");
        if (!encargo) return null;
        const req = encargo.requisitos;
        const detalle = TIPOS_TUTORIA.map(([t, etiqueta]) => {
          const n = t === "informe" ? (req.informe ?? 0) : (req[t] ?? 0);
          const subidas = a.docenteId
            ? entregasDe(db, a.docenteId, ciclo, encargo.clave, t, periodo) : [];
          return { tipo: t, etiqueta, requeridas: n, entregas: subidas, completo: n > 0 && subidas.length >= n };
        }).filter(d => d.requeridas > 0);

        const req_total = detalle.reduce((s, d) => s + d.requeridas, 0);
        const ent_total = detalle.reduce((s, d) => s + Math.min(d.entregas.length, d.requeridas), 0);
        return {
          asig: a, encargo, detalle,
          grupos: [...new Set(encargo.grupos)],
          requeridas: req_total, entregadas: ent_total,
          pct: req_total ? Math.round(100 * ent_total / req_total) : 0,
        };
      })
      .filter(Boolean)
      .filter(t => !q || normTexto(t.asig.nombreExtraido).includes(normTexto(q)))
      .filter(t => !soloPendientes || t.pct < 100)
      .sort((a, b) => a.pct - b.pct || a.asig.nombreExtraido.localeCompare(b.asig.nombreExtraido));
  }, [db, ciclo, periodo, q, soloPendientes]);

  const totalReq = tutores.reduce((s, t) => s + t.requeridas, 0);
  const totalEnt = tutores.reduce((s, t) => s + t.entregadas, 0);
  const alCorriente = tutores.filter(t => t.pct >= 100).length;
  const sinNada = tutores.filter(t => t.entregadas === 0).length;

  // Avance por tipo de documento, para ver dónde está el rezago
  const porTipo = TIPOS_TUTORIA.map(([t, etiqueta]) => {
    let req = 0, ent = 0;
    tutores.forEach(x => {
      const d = x.detalle.find(y => y.tipo === t);
      if (!d) return;
      req += d.requeridas;
      ent += Math.min(d.entregas.length, d.requeridas);
    });
    return { nombre: etiqueta, requeridas: req, entregadas: ent,
      pendientes: Math.max(req - ent, 0), pct: req ? Math.round(100 * ent / req) : 0 };
  }).filter(x => x.requeridas > 0);

  const exportar = () => {
    const filas = [["Tutor", "Grupo(s)", "Documento", "Requeridos", "Entregados", "Archivos"]];
    tutores.forEach(t => t.detalle.forEach(d => filas.push([
      t.asig.nombreExtraido, t.grupos.join(" "), d.etiqueta,
      d.requeridas, d.entregas.length, d.entregas.map(e => e.titulo).join(" | "),
    ])));
    descargarCSV(`tutorias_${ciclo}_${periodo}`, filas);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Tutorías</h2>
          <p className="text-sm text-slate-500">
            Documentos que entregan los tutores: plan de trabajo, ficha de identificación e informes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar} disabled={!tutores.length}>
            <Download size={13}/>CSV
          </button>
          <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
            {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={periodo} onChange={e => setPeriodo(e.target.value)}>
            {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </div>
      </div>

      {tutores.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          No hay tutores con asignación en {nombrePeriodo(periodo)} del ciclo {ciclo}.
          {irA && <> Revisa que las asignaciones estén cargadas en <button className="underline font-semibold" onClick={() => irA("asignaciones")}>Asignaciones</button>.</>}
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat icono={Users} label="Tutores" valor={tutores.length} />
            <Stat icono={FileCheck} label="Documentos recibidos" valor={`${totalEnt}/${totalReq}`} />
            <Stat icono={Award} label="Al corriente" valor={alCorriente} />
            <Stat icono={AlertTriangle} label="Sin entregar nada" valor={sinNada}
              color={sinNada ? "text-rose-600" : "text-slate-900"} />
          </div>

          {porTipo.length > 0 && (
            <Card className="p-4">
              <h3 className="font-bold text-sm mb-3">Avance por tipo de documento</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={porTipo} margin={{ top: 4, right: 8, left: -18, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="nombre" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip content={<TooltipAvance recibidoTxt="Recibidos" />} />
                  <Legend formatter={leyendaAvance("Recibidos")} wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="entregadas" stackId="a" fill="#059669" />
                  <Bar dataKey="pendientes" stackId="a" fill="#e2e8f0" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          )}

          <Card className="p-3 flex flex-wrap gap-2 items-center">
            <div className="relative flex-1 min-w-[180px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar tutor…" value={q} onChange={e => setQ(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={soloPendientes} onChange={e => setSoloPendientes(e.target.checked)} />
              Solo con pendientes
            </label>
          </Card>

          {tutores.map(t => (
            <Card key={t.asig.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <div className="flex-1 min-w-[200px]">
                  <div className="font-bold text-sm">{t.asig.nombreExtraido}</div>
                  <div className="text-xs text-slate-500">
                    {t.grupos.length ? `Grupo ${t.grupos.join(", ")}` : "Sin grupo indicado"}
                    {!t.asig.docenteId && <span className="text-amber-600 font-semibold"> · ⚠ sin cuenta vinculada</span>}
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-sm font-bold ${t.pct >= 100 ? "text-emerald-700" : t.pct > 0 ? "text-[#E8871E]" : "text-rose-600"}`}>
                    {t.entregadas}/{t.requeridas}
                  </div>
                  <div className="w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1">
                    <div className={`h-full ${t.pct >= 100 ? "bg-emerald-600" : t.pct >= 50 ? "bg-[#E8871E]" : "bg-rose-500"}`}
                      style={{ width: Math.min(t.pct, 100) + "%" }} />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                {t.detalle.map(d => (
                  <div key={d.tipo} className="flex flex-wrap items-center gap-2 text-sm border border-slate-100 rounded-xl p-2.5">
                    <span className="w-44 font-medium text-slate-700 shrink-0">{d.etiqueta}</span>
                    <span className={`text-xs font-bold shrink-0 ${d.completo ? "text-emerald-700" : "text-slate-500"}`}>
                      {d.entregas.length} de {d.requeridas}{d.completo && " ✓"}
                    </span>
                    <div className="flex flex-wrap gap-1.5 flex-1">
                      {d.entregas.map(e => (
                        <span key={e.id} className="inline-flex items-center gap-1 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                          <FileText size={11} className="text-slate-400"/>
                          <span className="truncate max-w-[160px]">{e.titulo}</span>
                          <span className="text-slate-400">{fmtFecha((e.fecha || "").slice(0, 10))}</span>
                          <VerEntregaBtn entrega={e} />
                        </span>
                      ))}
                      {d.entregas.length === 0 && (
                        <span className="text-xs text-amber-700">Sin entregar</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </>
      )}
    </div>
  );
}

function RankingEntregas({ db }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const rank = conLugares(
    rankingEntregas(db, ciclo).filter(r => r.conAsignacion),
    r => r.pct);
  const podio = rank.slice(0, 3);
  const resto = rank.slice(3);
  const medallas = ["🥇", "🥈", "🥉"];

  const exportar = () => {
    const filas = [["Lugar", "Docente", "Área", "Entregas requeridas", "Entregas recibidas", "% de cumplimiento"]];
    rank.forEach(r => filas.push([r.lugar, nombreT(r), r.area || "", r.requeridas, r.entregadas, r.pct + "%"]));
    descargarCSV(`ranking_entregas_${ciclo}`, filas);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Ranking de entregas</h2>
          <p className="text-sm text-slate-500">Cumplimiento de planeaciones, planes de trabajo e informes.</p>
        </div>
        <div className="flex gap-2">
          <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar}><Download size={13}/>CSV</button>
          <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
            {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
        </div>
      </div>

      {rank.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          No hay asignaciones cargadas en este ciclo, así que todavía no hay nada que comparar.
        </Card>
      )}

      {podio.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {[1, 0, 2].map(pos => {
            const r = podio[pos];
            if (!r) return <div key={pos} />;
            return (
              <Card key={pos} className={`p-2.5 sm:p-4 text-center ${pos === 0 ? "ring-2 ring-[#E8871E]" : ""}`}>
                <div className="text-3xl">{medallas[r.lugar - 1] || "🏅"}</div>
                <div className="font-bold text-[13px] sm:text-sm mt-1 leading-tight break-words">{nombreT(r)}</div>
                <div className="text-xs text-slate-500">
                  {r.area || "Sin área"}{r.empatado ? " · empatado" : ""}
                </div>
                <div className="text-2xl font-bold text-[#1a2340] mt-2">{r.pct}%</div>
                <div className="text-[11px] text-slate-500">{r.entregadas} de {r.requeridas} entregas</div>
              </Card>
            );
          })}
        </div>
      )}

      {resto.length > 0 && (
        <Card className="p-4">
          {resto.map((r, i) => (
            <div key={r.id} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
              <span className="w-6 text-sm font-bold text-slate-400">{r.lugar}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium leading-snug break-words">{nombreT(r)}</div>
                <div className="text-xs text-slate-500">{r.entregadas} de {r.requeridas} entregas{r.indeterminado && " · algunos requisitos por definir"}</div>
              </div>
              <div className="w-28">
                <div className="text-[11px] text-slate-500 text-right mb-0.5">{r.pct}%</div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div className={`h-full ${r.pct >= 100 ? "bg-emerald-600" : r.pct >= 60 ? "bg-[#E8871E]" : "bg-rose-500"}`} style={{ width: Math.min(r.pct, 100) + "%" }} />
                </div>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

/* ================================================================
   RANKING GENERAL DEL DOCENTE (capacitación + entregas)
   ================================================================ */

function RankingGeneral({ db, user }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const [periodo, setPeriodo] = useState(periodoDeFecha());
  const esStaff = user.rol !== "docente";
  // El interruptor de ranking público solo afecta a los docentes
  if (!esStaff && !db.config.rankingPublico) return (
    <Card className="p-8 text-center text-sm text-slate-500">La administración ha desactivado la visualización pública del ranking.</Card>
  );
  const rank = conLugares(rankingGeneral(db, ciclo, periodo), r => r.puntos);

  const exportar = () => {
    const filas = [["Lugar", "Docente", "Área", "Horas de capacitación", "% capacitación",
      "Entregas recibidas", "Entregas requeridas", "% entregas", "Puntaje general"]];
    rank.forEach(r => filas.push([r.lugar, nombreT(r), r.area || "", r.horas, r.pctCap + "%",
      r.av?.entregadas ?? "", r.av?.requeridas ?? "", r.pctEnt === null ? "sin asignación" : r.pctEnt + "%", r.puntos]));
    descargarCSV(`ranking_general_${ciclo}_${periodo}`, filas);
  };
  const yo = rank.findIndex(r => r.id === user.id);
  const podio = rank.slice(0, 3);
  const resto = rank.slice(3);
  const medallas = ["🥇", "🥈", "🥉"];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Ranking general</h2>
          <p className="text-sm text-slate-500">Combina capacitación y entrega de planeaciones, con el mismo peso cada una.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {esStaff && <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar}><Download size={13}/>CSV</button>}
          <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
            {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={periodo} onChange={e => setPeriodo(e.target.value)}>
            {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </div>
      </div>

      {esStaff && rank.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat icono={Users} label="Docentes" valor={rank.length} />
          <Stat icono={Target} label="Puntaje promedio" valor={Math.round(rank.reduce((s, r) => s + r.puntos, 0) / rank.length)} />
          <Stat icono={Award} label="Con 80 o más" valor={rank.filter(r => r.puntos >= 80).length} />
          <Stat icono={AlertTriangle} label="Por debajo de 50" valor={rank.filter(r => r.puntos < 50).length} />
        </div>
      )}

      {!esStaff && yo >= 0 && (
        <Card className="p-4 bg-[#1a2340] text-white">
          <div className="flex flex-wrap items-center gap-4">
            <div className="text-center">
              <div className="text-3xl font-bold">#{rank[yo].lugar}</div>
              <div className="text-[11px] text-slate-300">
                de {rank.length}{rank[yo].empatado ? " · empatado" : ""}
              </div>
            </div>
            <div className="flex-1 min-w-[180px] grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-lg font-bold">{rank[yo].puntos}</div>
                <div className="text-[11px] text-slate-300">puntos</div>
              </div>
              <div>
                <div className="text-lg font-bold">{rank[yo].pctCap}%</div>
                <div className="text-[11px] text-slate-300">capacitación</div>
              </div>
              <div>
                <div className="text-lg font-bold">{rank[yo].pctEnt === null ? "—" : rank[yo].pctEnt + "%"}</div>
                <div className="text-[11px] text-slate-300">entregas</div>
              </div>
            </div>
          </div>
          {rank[yo].pctEnt === null && (
            <p className="text-[11px] text-slate-300 mt-2">
              Aún no tienes asignación cargada, así que tu puntaje considera solo la capacitación.
            </p>
          )}
        </Card>
      )}

      <div className="grid grid-cols-3 gap-3">
        {[1, 0, 2].map(pos => {
          const r = podio[pos];
          if (!r) return <div key={pos} />;
          return (
            <Card key={pos} className={`p-2.5 sm:p-4 text-center ${r.id === user.id ? "ring-2 ring-[#E8871E]" : ""}`}>
              <div className="text-3xl">{medallas[r.lugar - 1] || "🏅"}</div>
              <div className="font-bold text-[13px] sm:text-sm mt-1 leading-tight break-words">{nombreT(r)}</div>
              <div className="text-2xl font-bold text-[#1a2340] mt-2">{r.puntos}</div>
              <div className="text-[11px] text-slate-500">
                {r.horas} h · {r.pctEnt === null ? "sin asignación" : r.pctEnt + "% entregas"}
                {r.empatado ? " · empatado" : ""}
              </div>
            </Card>
          );
        })}
      </div>

      {resto.length > 0 && (
        <Card className="p-4">
          {resto.map((r, i) => (
            <div key={r.id} className={`flex items-center gap-3 py-2 border-b border-slate-100 last:border-0 ${r.id === user.id ? "bg-amber-50 -mx-4 px-4" : ""}`}>
              <span className="w-6 text-sm font-bold text-slate-400">{r.lugar}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium leading-snug break-words">{nombreT(r)}</div>
                <div className="text-xs text-slate-500">{r.horas} h de capacitación · {r.pctEnt === null ? "sin asignación" : `${r.entregadas ?? r.av?.entregadas ?? 0} de ${r.av?.requeridas ?? 0} entregas`}</div>
              </div>
              <span className="text-sm font-bold text-[#1a2340]">{r.puntos}</span>
            </div>
          ))}
        </Card>
      )}

      <p className="text-[11px] text-slate-400">
        El puntaje va de 0 a 100: la mitad corresponde al avance hacia la meta anual de capacitación
        y la otra mitad al porcentaje de planeaciones, planes e informes entregados.
      </p>
    </div>
  );
}

function Ranking({ db, user }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const esAdmin = user.rol === "admin";
  if (!db.config.rankingPublico && !esAdmin) return (
    <Card className="p-8 text-center text-sm text-slate-500">La administración ha desactivado la visualización pública del ranking.</Card>
  );
  const rank = conLugares(rankingDe(db, ciclo), r => r.horas);
  const podio = rank.slice(0, 3);
  const resto = rank.slice(3);
  /* La altura de la columna depende del LUGAR, no de la posición en la
     lista: si tres personas empatan en el primero, las tres columnas
     miden lo mismo. Antes se veían escalonadas y contradecía el texto
     que decía "empatado". */
  const alturaDeLugar = { 1: "h-32", 2: "h-24", 3: "h-20" };
  const orden = [1, 0, 2]; // 2do, 1ro, 3ro visual
  const medallas = ["🥇", "🥈", "🥉"];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Podio de capacitación</h2>
          <p className="text-sm text-slate-500">Quiénes suman más horas de capacitación validadas en el ciclo.</p>
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
          {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          <option value="historico">Histórico</option>
        </select>
      </div>
      {!db.config.rankingPublico && esAdmin &&
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">El ranking está oculto para los docentes. Puedes activarlo en Administración.</p>}
      <Card className="p-6 bg-gradient-to-b from-[#1a2340] to-[#232f52]">
        {podio.filter(p => p.horas > 0).length === 0
          ? <p className="text-center text-slate-300 text-sm py-6">Aún no hay horas validadas en este periodo. El podio espera a sus campeones. 🏆</p>
          : <div className="flex items-end justify-center gap-3 sm:gap-6">
              {orden.map(i => podio[i] && (
                <div key={podio[i].id} className="flex flex-col items-center flex-1 max-w-[160px]">
                  <div className="text-3xl mb-1">{medallas[podio[i].lugar - 1] || "🏅"}</div>
                  <div className="text-white text-sm font-bold text-center leading-tight mb-0.5">{nombreT(podio[i])}</div>
                  <div className="text-[#E8871E] text-xs font-bold mb-2">
                    {podio[i].horas} horas{podio[i].empatado ? " · empatado" : ""}
                  </div>
                  <div className={`w-full ${alturaDeLugar[podio[i].lugar] || "h-20"} rounded-t-xl bg-gradient-to-b from-[#E8871E] to-[#c26d10] flex items-start justify-center pt-2 text-white font-bold text-xl`} style={{fontFamily:"'Archivo', sans-serif"}}>{podio[i].lugar}</div>
                </div>
              ))}
            </div>}
      </Card>
      <Card className="p-4">
        <h3 className="font-bold text-sm mb-2">Tabla general</h3>
        {rank.map((r, i) => {
          const m = metaDe(db, r.id);
          const pct = m ? Math.min(100, Math.round(100 * r.horas / m)) : 0;
          const sem = semaforoDe(db, m ? Math.round(100 * r.horas / m) : 0);
          return (
            <div key={r.id} className={`flex items-center gap-3 py-2 border-b border-slate-100 last:border-0 ${r.id === user.id ? "bg-amber-50 -mx-2 px-2 rounded-lg" : ""}`}>
              <span className="w-8 text-center font-bold text-slate-400" style={{fontFamily:"'Archivo', sans-serif"}}>{r.lugar}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">
                  {nombreT(r)}
                  {r.id === user.id && <span className="text-[10px] text-[#E8871E] font-bold ml-1.5">TÚ</span>}
                  {r.empatado && <span className="text-[10px] text-slate-400 font-semibold ml-1.5">empatado</span>}
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: pct + "%", background: SEM_COLORS[sem] }} /></div>
              </div>
              <span className="text-sm font-bold w-16 text-right">{r.horas} h</span>
            </div>
          );
        })}
        {rank.length === 0 && <p className="text-sm text-slate-400 py-4 text-center">Sin docentes registrados todavía.</p>}
      </Card>
    </div>
  );
}

/* ================================================================
   LOGROS
   ================================================================ */

function Logros({ db, user }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const mios = db.logros.filter(l => l.docenteId === user.id && logroVigente(l.clave));
  const totalCiclo = mios.filter(m => m.clave.endsWith("@" + ciclo)).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mis logros</h2>
          <p className="text-sm text-slate-500">{totalCiclo} de {LOGROS_DEF.length} insignias en el ciclo {ciclo}</p>
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
          {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
        </select>
      </div>
      {["Capacitación", "Planeaciones"].map(area => {
        const del = LOGROS_DEF.filter(l => l.area === area);
        const ganadas = del.filter(l => mios.some(m => m.clave === claveLogro(l.clave, ciclo))).length;
        return (
          <div key={area} className="space-y-2">
            <div className="flex items-baseline gap-2">
              <h3 className="font-bold text-sm">
                {area === "Capacitación" ? "Capacitación y formación" : "Planeaciones, planes de trabajo e informes"}
              </h3>
              <span className="text-xs text-slate-400">{ganadas} de {del.length}</span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {del.map(l => {
                const ganado = mios.find(m => m.clave === claveLogro(l.clave, ciclo));
                return (
                  <Card key={l.clave} className={`p-4 flex items-center gap-3 ${ganado ? "border-[#E8871E] bg-amber-50/60" : "opacity-55"}`}>
                    <span className="text-3xl">{l.icono}</span>
                    <div>
                      <div className="font-bold text-sm">{l.nombre}</div>
                      <div className="text-xs text-slate-500">{l.desc}</div>
                      {ganado ? <div className="text-[11px] text-[#E8871E] font-bold mt-0.5">Obtenida el {fmtFecha(ganado.fecha.slice(0,10))}</div>
                              : <div className="text-[11px] text-slate-400 mt-0.5">Aún por conseguir</div>}
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-slate-400">
        Las insignias se renuevan cada ciclo escolar. Las de planeaciones se calculan sobre la
        asignación del semestre en curso.
      </p>
    </div>
  );
}

/* ================================================================
   MI CUENTA (administrador y docente)
   ================================================================ */

function MiCuenta({ user, soloTarjeta = false }) {
  const [passActual, setPassActual] = useState("");
  const [passNueva, setPassNueva] = useState("");
  const [passRepetir, setPassRepetir] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cambiar = async () => {
    setMsg(""); setErr("");
    const prob = problemaPass(passNueva);
    if (prob) { setErr(prob); return; }
    if (passNueva !== passRepetir) { setErr("Las contraseñas nuevas no coinciden."); return; }
    if (passNueva === passActual) { setErr("La nueva contraseña debe ser distinta de la actual."); return; }
    setGuardando(true);
    // Se comprueba la contraseña actual reautenticando antes de cambiarla
    const { error: e1 } = await supabase.auth.signInWithPassword({ email: user.email, password: passActual });
    if (e1) { setErr("La contraseña actual no coincide."); setGuardando(false); return; }
    const { error: e2 } = await supabase.auth.updateUser({ password: passNueva });
    setGuardando(false);
    if (e2) { setErr("No se pudo actualizar: " + e2.message); return; }
    setPassActual(""); setPassNueva(""); setPassRepetir("");
    setMsg("Contraseña actualizada. Úsala la próxima vez que inicies sesión.");
  };

  const tarjeta = (
    <Card className="p-5 space-y-3">
      <div>
        <h3 className="font-bold text-sm">Cambiar mi contraseña</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Tu cuenta: <b>{user.email}</b>. Nadie más puede ver tu contraseña.
        </p>
      </div>
      {/* Campo oculto con el correo: Chrome necesita un "usuario" junto a la
          contraseña; sin él, rellenaba el buscador de arriba con el correo. */}
      <input type="text" name="username" autoComplete="username" value={user.email || ""}
        readOnly hidden aria-hidden="true" tabIndex={-1} />
      <Campo label="Contraseña actual">
        <input className={inputCls} type="password" autoComplete="current-password"
          value={passActual} onChange={e => setPassActual(e.target.value)} />
      </Campo>
      <div className="grid sm:grid-cols-2 gap-3">
        <Campo label="Nueva contraseña">
          <input className={inputCls} type="password" autoComplete="new-password"
            value={passNueva} onChange={e => setPassNueva(e.target.value)} />
        </Campo>
        <Campo label="Repetir nueva contraseña">
          <input className={inputCls} type="password" autoComplete="new-password"
            value={passRepetir} onChange={e => setPassRepetir(e.target.value)} />
        </Campo>
      </div>
      <p className="text-[11px] text-slate-400">{AYUDA_PASS}</p>
      {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
      <button className={btnSec} disabled={guardando} onClick={cambiar}>
        {guardando && <Loader2 size={14} className="animate-spin"/>}Cambiar contraseña
      </button>
    </Card>
  );

  if (soloTarjeta) return tarjeta;

  return (
    <div className="space-y-4 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mi cuenta</h2>
        <p className="text-sm text-slate-500">Datos de acceso al sistema.</p>
      </div>
      <Card className="p-5">
        <h3 className="font-bold text-sm mb-2">Mis datos</h3>
        <div className="grid sm:grid-cols-2 gap-y-2 text-sm">
          <div><span className="text-slate-500">Nombre: </span>{user.nombre}</div>
          <div><span className="text-slate-500">Correo: </span>{user.email}</div>
          <div><span className="text-slate-500">Área: </span>{user.area || "—"}</div>
          <div><span className="text-slate-500">Asignaturas: </span>{user.asignaturas || "—"}</div>
        </div>
        <p className="text-[11px] text-slate-400 mt-3">
          Si algún dato es incorrecto, solicita a la administración escolar que lo corrija.
        </p>
      </Card>
      {tarjeta}
    </div>
  );
}

/* ================================================================
   RESPALDO (administrador)
   Descarga todo el acervo en un solo archivo ZIP: los documentos
   originales con nombres legibles, organizados por docente, más los
   índices en CSV. Todo ocurre en el navegador; nada se envía a
   ningún servidor externo.
   ================================================================ */

// Deja un texto apto para nombre de archivo en cualquier sistema
function nombreSeguro(txt, max = 60) {
  return (txt || "sin_nombre")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")   // quita acentos
    .replace(/[^a-zA-Z0-9 _-]/g, "")                     // quita signos
    .trim().replace(/\s+/g, "_").slice(0, max) || "sin_nombre";
}

/* Trae una tabla completa para el respaldo. Supabase entrega máximo
   1000 filas por consulta, y la asistencia de alumnos las supera en
   pocos días: sin esto, el respaldo saldría incompleto sin avisar. */
async function tablaCompleta(tabla, columnas = "*", orden = null) {
  const TAM = 1000;
  let inicio = 0, todo = [];
  for (;;) {
    let q = supabase.from(tabla).select(columnas).range(inicio, inicio + TAM - 1);
    if (orden) q = q.order(orden);
    const { data, error } = await q;
    if (error) return { data: [], error };          // tabla ausente o sin permiso
    todo = todo.concat(data || []);
    if (!data || data.length < TAM) return { data: todo, error: null };
    inicio += TAM;
  }
}

const csvTexto = (filas) => {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  return "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
};

/* Genera el ZIP con el expediente completo de UN docente: constancias,
   grados y sus cédulas, formación complementaria, constancia de
   situación fiscal y planeaciones, con índices en CSV. */
async function generarRespaldoDocente(db, u) {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const sello = new Date().toISOString().slice(0, 10);
  const carpeta = nombreSeguro(u.nombre, 40);

  const certs = db.certs.filter(c => c.docenteId === u.id && !c._publico);
  const grados = db.grados.filter(g => g.docenteId === u.id);
  const comp = db.comp.filter(c => c.docenteId === u.id);
  const entregas = db.entregas.filter(e => e.docenteId === u.id);

  const fC = [["Curso", "Institución", "Horas", "Categoría", "Modalidad", "Fecha de emisión", "Folio", "Ciclo", "Estado", "Validado por", "Fecha de validación"]];
  certs.forEach(c => fC.push([c.datos.curso, c.datos.institucion, c.datos.horas, c.datos.categoria,
    c.datos.modalidad, c.datos.fecha_emision, c.datos.folio, c.ciclo,
    ESTADOS_CERT[c.estado]?.txt || c.estado, c.validadoPor || "", (c.validadoEn || "").slice(0, 10)]));
  zip.file(`${carpeta}/constancias_de_capacitacion.csv`, csvTexto(fC));

  const fG = [["Nivel", "Programa", "Institución", "Año", "Cédula", "Estado"]];
  grados.forEach(g => fG.push([g.nivel, g.datos?.programa || "", g.datos?.institucion || "",
    g.datos?.fecha_expedicion || "", g.datos?.cedula || "", g.estado]));
  zip.file(`${carpeta}/grados_academicos.csv`, csvTexto(fG));

  if (comp.length) {
    const fK = [["Tipo", "Nombre", "Institución", "Fecha", "Duración", "Horas que suma", "Estado"]];
    comp.forEach(c => fK.push([c.tipo, c.nombre, c.institucion, c.fecha, c.duracion, compSumaHoras(c) ? horasDeComp(c) : "", c.estado]));
    zip.file(`${carpeta}/formacion_complementaria.csv`, csvTexto(fK));
  }

  if (entregas.length) {
    const fE = [["Ciclo", "Semestre", "Actividad", "Tipo de entrega", "Archivo", "Fecha"]];
    entregas.forEach(e => fE.push([e.ciclo, nombrePeriodo(e.periodo || "ago-ene"), e.actividad,
      NOMBRE_TIPO_ENTREGA[e.tipo] || e.tipo, e.titulo,
      e.fecha ? new Date(e.fecha).toLocaleString("es-MX") : ""]));
    zip.file(`${carpeta}/planeaciones_planes_e_informes.csv`, csvTexto(fE));
  }

  const docs = [
    ...certs.filter(c => c.archivoGuardado).map(c => ({ clave: c.id,
      ruta: `${carpeta}/Constancias_de_capacitacion/${nombreSeguro(c.datos.curso || "constancia", 50)}__${c.ciclo || "sin_ciclo"}` })),
    ...grados.filter(g => g.archivoGuardado).map(g => ({ clave: g.id,
      ruta: `${carpeta}/Grados_academicos/${nombreSeguro(g.nivel || "grado", 30)}__${nombreSeguro(g.datos?.programa || "titulo", 40)}` })),
    ...comp.filter(c => c.archivoGuardado).map(c => ({ clave: c.id,
      ruta: `${carpeta}/Formacion_complementaria/${nombreSeguro(c.nombre || "documento", 50)}` })),
    ...Object.entries(u.cedulas || {}).filter(([, c]) => c?.clave).map(([nivel, c]) => ({ clave: c.clave,
      ruta: `${carpeta}/Grados_academicos/Cedula_${nombreSeguro(nivel, 20)}` })),
    ...(u.csf?.clave ? [{ clave: u.csf.clave,
      ruta: `${carpeta}/Constancia_de_situacion_fiscal__${(u.csf.cargadaEn || "").slice(0, 10)}` }] : []),
    ...entregas.map(e => ({ clave: "ent_" + e.id,
      ruta: `${carpeta}/Planeaciones_planes_e_informes/${nombreSeguro(e.ciclo + "_" + (e.periodo || ""), 20)}__${nombreSeguro(e.actividad, 35)}__${NOMBRE_TIPO_ENTREGA[e.tipo] || e.tipo}__${nombreSeguro(e.titulo, 25)}` })),
  ];

  let ok = 0, fallidos = 0;
  for (const d of docs) {
    try {
      const f = await leerArchivo(d.clave);
      if (!f) { fallidos++; continue; }
      const ext = (f.nombre && f.nombre.includes(".")) ? f.nombre.split(".").pop().toLowerCase()
        : (f.mime || "").includes("pdf") ? "pdf" : "jpg";
      zip.file(`${d.ruta}.${ext}`, f.base64, { base64: true });
      ok++;
    } catch { fallidos++; }
  }

  const exp = completitudExpediente(db, u.id);
  const asig = asignacionDe(db, u.id);
  const av = asig ? avanceDe(db, asig) : null;
  zip.file(`${carpeta}/LEEME.txt`,
`EXPEDIENTE DOCENTE
Mi portal CBTA 291

Docente: ${u.nombre}
Correo: ${u.email}
Área: ${u.area || "—"}
Generado el: ${new Date().toLocaleString("es-MX")}

CAPACITACIÓN
Constancias registradas: ${certs.length} (validadas: ${certs.filter(c => c.estado === "validada").length})
Horas validadas en el ciclo ${db.config.cicloActual}: ${horasValidadas(db, u.id, db.config.cicloActual)}
Grados académicos: ${grados.length} (cédulas cargadas: ${Object.keys(u.cedulas || {}).length})
Formación complementaria: ${comp.length}
Constancia de situación fiscal: ${u.csf ? `cargada el ${(u.csf.cargadaEn || "").slice(0, 10)}` : "no cargada"}
Completitud del expediente: ${exp.pct}%

PLANEACIONES Y PLANES DE TRABAJO
Documentos entregados: ${entregas.length}
${av ? `Avance de la asignación vigente: ${av.entregadas} de ${av.requeridas} (${av.pct}%)` : "Sin asignación cargada"}

CONTENIDO
- Archivos CSV con el índice de cada apartado (se abren con Excel).
- Carpetas con los documentos originales en PDF o imagen.
Documentos incluidos: ${ok}${fallidos ? ` (no se pudieron recuperar ${fallidos})` : ""}
`);

  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `expediente_${carpeta}_${sello}.zip`;
  a.click();
  URL.revokeObjectURL(a.href);
  return { documentos: ok, fallidos, peso: (blob.size / 1048576).toFixed(1) };
}

function Respaldo({ db, user }) {
  const [estado, setEstado] = useState("listo"); // listo | trabajando | terminado | error
  const [progreso, setProgreso] = useState({ hechos: 0, total: 0, actual: "" });
  const [resultado, setResultado] = useState(null);
  const [err, setErr] = useState("");
  const [incluirArchivos, setIncluirArchivos] = useState(true);
  const [docenteSel, setDocenteSel] = useState("");
  const [indiv, setIndiv] = useState(null);
  const [resultadoIndiv, setResultadoIndiv] = useState(null);

  const docentes = db.users.filter(u => u.rol === "docente");
  const nombreDe = (id) => docentes.find(d => d.id === id)?.nombre || "Docente";

  // Todo lo que tiene documento adjunto, con su ruta dentro del ZIP
  const inventario = () => {
    const items = [];
    db.certs.filter(c => c.archivoGuardado && !c._publico).forEach(c => {
      const d = nombreSeguro(nombreDe(c.docenteId), 40);
      items.push({
        clave: c.id,
        ruta: `Docentes/${d}/Constancias/${nombreSeguro(c.datos.curso || "constancia", 50)}__${c.ciclo || "sin_ciclo"}`,
      });
    });
    db.grados.filter(g => g.archivoGuardado).forEach(g => {
      const d = nombreSeguro(nombreDe(g.docenteId), 40);
      items.push({
        clave: g.id,
        ruta: `Docentes/${d}/Grados_academicos/${nombreSeguro(g.nivel || "grado", 30)}__${nombreSeguro(g.datos?.programa || g.programa || "titulo", 40)}`,
      });
    });
    db.comp.filter(c => c.archivoGuardado).forEach(c => {
      const d = nombreSeguro(nombreDe(c.docenteId), 40);
      items.push({
        clave: c.id,
        ruta: `Docentes/${d}/Formacion_complementaria/${nombreSeguro(c.nombre || c.datos?.nombre || "documento", 50)}`,
      });
    });
    db.avisos.forEach(a => {
      const adjs = adjuntosDe(a);
      adjs.forEach((adj, i) => {
        items.push({
          clave: adj.clave,
          /* Con más de un archivo se numeran para que no se pisen entre
             sí dentro de la carpeta del aviso. */
          ruta: adjs.length > 1
            ? `Avisos/${nombreSeguro(a.titulo, 50)}/${String(i + 1).padStart(2, "0")}__${nombreSeguro(adj.nombre || "archivo", 40)}`
            : `Avisos/${nombreSeguro(a.titulo, 50)}`,
        });
      });
    });
    db.programas.filter(p => p.archivoGuardado).forEach(p => {
      items.push({
        clave: "prog_" + p.id,
        ruta: `Programas_de_estudio/${nombreSeguro(nombreRubro(p.rubro || "propositos"), 30)}/${nombreSeguro(p.nombre, 55)}`,
      });
    });
    db.entregas.forEach(e => {
      const d = nombreSeguro(nombreDe(e.docenteId), 40);
      items.push({
        clave: "ent_" + e.id,
        ruta: `Docentes/${d}/Planeaciones_y_planes/${nombreSeguro(e.actividad, 40)}__${e.tipo}__${nombreSeguro(e.titulo, 30)}`,
      });
    });
    (db.calendarios || []).filter(c => c.archivoGuardado).forEach(c => {
      items.push({
        clave: "cal_" + c.id,
        ruta: `Calendarios_academicos/${nombreSeguro(c.titulo, 50)}__${c.ciclo || ""}`,
      });
    });
    return items;
  };

  const totalArchivos = inventario().length;

  const generar = async () => {
    setEstado("trabajando"); setErr(""); setResultado(null);
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      const hoy = new Date();
      const sello = hoy.toISOString().slice(0, 10);

      /* ---- Índices en CSV ---- */
      const fCerts = [["Docente", "Área", "Curso", "Institución", "Horas", "Categoría", "Modalidad",
                       "Fecha inicio", "Fecha término", "Fecha emisión", "Folio", "Ciclo", "Estado",
                       "Validada por", "Fecha de validación", "Archivo adjunto"]];
      db.certs.filter(c => !c._publico).forEach(c => {
        const d = docentes.find(x => x.id === c.docenteId);
        const val = (c.historial || []).filter(h => /valid/i.test(h.accion)).slice(-1)[0];
        fCerts.push([nombreDe(c.docenteId), d?.area || "", c.datos.curso, c.datos.institucion,
          c.datos.horas, c.datos.categoria, c.datos.modalidad, c.datos.fecha_inicio,
          c.datos.fecha_termino, c.datos.fecha_emision, c.datos.folio, c.ciclo,
          ESTADOS_CERT[c.estado]?.txt || c.estado, val?.por || "", val ? val.fecha : "",
          c.archivoGuardado ? "Sí" : "No"]);
      });
      zip.file(`Indices/constancias_${sello}.csv`, csvTexto(fCerts));

      const fGrados = [["Docente", "Nivel", "Programa", "Institución", "Campus", "País",
                        "Año de titulación", "Cédula", "Número de título", "Estado"]];
      db.grados.forEach(g => fGrados.push([nombreDe(g.docenteId), g.nivel,
        g.datos?.programa || "", g.datos?.institucion || "", g.datos?.campus || "",
        g.datos?.pais || "", g.datos?.fecha_expedicion || "", g.datos?.cedula || "",
        g.datos?.num_titulo || "", g.estado]));
      zip.file(`Indices/grados_academicos_${sello}.csv`, csvTexto(fGrados));

      const fComp = [["Docente", "Tipo", "Nombre", "Institución", "Fecha", "Duración", "Estado"]];
      db.comp.forEach(c => fComp.push([nombreDe(c.docenteId), c.tipo, c.nombre,
        c.institucion, c.fecha, c.duracion, c.estado]));
      zip.file(`Indices/formacion_complementaria_${sello}.csv`, csvTexto(fComp));

      const fDoc = [["Nombre", "Correo", "Área", "Asignaturas", "Estado", "Expediente %"]];
      docentes.forEach(d => fDoc.push([d.nombre, d.email, d.area || "", d.asignaturas || "",
        d.activo ? "Activo" : "Inactivo", completitudExpediente(db, d.id).pct + "%"]));
      zip.file(`Indices/docentes_${sello}.csv`, csvTexto(fDoc));

      const fAvisos = [["Título", "Tipo", "Prioridad", "Estado", "Publicado",
                        "Fecha límite", "Enterados", "Total destinatarios"]];
      db.avisos.forEach(a => {
        const s = seguimientoDe(db, a);
        fAvisos.push([a.titulo, a.tipo, a.prioridad, ESTADO_AVISO[a.estado],
          a.fechaPublicacion || "", a.fechaLimite || "", s.enterados.length, s.total.length]);
      });
      zip.file(`Indices/avisos_${sello}.csv`, csvTexto(fAvisos));

      const fAcuses = [["Aviso", "Docente", "Estado", "Fecha y hora del acuse"]];
      db.avisos.filter(a => a.estado === "published" || a.estado === "archived").forEach(a => {
        destinatariosDe(db, a).forEach(d => {
          const ac = acuseDe(db, a.id, d.id);
          fAcuses.push([a.titulo, d.nombre, ac ? "Enterado" : "Pendiente",
            ac ? new Date(ac.fecha).toLocaleString("es-MX") : ""]);
        });
      });
      zip.file(`Indices/acuses_de_enterado_${sello}.csv`, csvTexto(fAcuses));

      const fEnt = [["Docente", "Ciclo", "Semestre", "Actividad", "Tipo", "Archivo", "Fecha de entrega"]];
      db.entregas.forEach(e => fEnt.push([nombreDe(e.docenteId), e.ciclo, nombrePeriodo(e.periodo || "ago-ene"), e.actividad,
        NOMBRE_TIPO_ENTREGA[e.tipo] || e.tipo, e.titulo, e.fecha ? new Date(e.fecha).toLocaleString("es-MX") : ""]));
      zip.file(`Indices/entregas_planeaciones_${sello}.csv`, csvTexto(fEnt));

      /* ================================================================
         Control escolar, personal y finanzas
         ----------------------------------------------------------------
         Estas tablas no pasan por el "db" de la aplicación, así que se
         consultan aquí directamente. Si alguna todavía no existe en la
         base, se omite sin romper el respaldo: por eso cada una revisa
         su propio error en lugar de interrumpir todo.
         ================================================================ */
      setProgreso({ hechos: 0, total: 0, actual: "control escolar y finanzas" });

      /* Documentos que no viven en el "db": facturas de egresos y
         comprobantes de permisos. Se juntan aquí para bajarlos junto
         con el resto de los archivos. */
      const docsExtra = [];
      const nombreAlumno = new Map();

      const alum = await tablaCompleta("alumnos", "*", "nombre");
      if (!alum.error && alum.data.length) {
        alum.data.forEach(a => nombreAlumno.set(a.id, a.nombre));
        const f = [["ID / Matrícula", "Alumno", "Semestre", "Grupo", "Tutor", "Teléfono", "Situación"]];
        alum.data.forEach(a => f.push([a.id, a.nombre, a.semestre, a.grupo,
          a.tutor || "", a.telefono || "", a.activo === false ? "Baja" : "Activo"]));
        zip.file(`Indices/alumnos_padron_${sello}.csv`, csvTexto(f));
      }

      const asis = await tablaCompleta("asistencias", "*", "fecha");
      if (!asis.error && asis.data.length) {
        const f = [["Fecha", "ID / Matrícula", "Alumno", "Semestre", "Grupo", "Hora", "Estado"]];
        asis.data.forEach(r => f.push([r.fecha, r.alumno_id, r.nombre, r.semestre,
          r.grupo, r.hora, r.estado]));
        zip.file(`Indices/alumnos_asistencias_${sello}.csv`, csvTexto(f));
      }

      const just = await tablaCompleta("justificaciones", "*", "fecha");
      if (!just.error && just.data.length) {
        const f = [["Fecha", "ID / Matrícula", "Alumno", "Tipo", "Motivo"]];
        just.data.forEach(j => f.push([j.fecha, j.alumno_id,
          nombreAlumno.get(j.alumno_id) || "", j.tipo, j.motivo || ""]));
        zip.file(`Indices/alumnos_justificaciones_${sello}.csv`, csvTexto(f));
      }

      const pases = await tablaCompleta("pases_salida", "*", "fecha");
      if (!pases.error && pases.data.length) {
        const f = [["Fecha", "Hora", "ID / Matrícula", "Alumno", "Motivo", "Detalle", "Lo recoge"]];
        pases.data.forEach(p => f.push([p.fecha, p.hora, p.alumno_id,
          nombreAlumno.get(p.alumno_id) || "", p.tipo, p.motivo || "", p.recoge || ""]));
        zip.file(`Indices/alumnos_pases_salida_${sello}.csv`, csvTexto(f));
      }

      /* Asistencia BAETAM: tablas propias, se guardan en archivos aparte */
      const nombreBaetam = new Map();
      const alumB = await tablaCompleta("alumnos_baetam", "*", "nombre");
      if (!alumB.error && alumB.data.length) {
        alumB.data.forEach(a => nombreBaetam.set(a.id, a.nombre));
        const f = [["ID / Matrícula", "Alumno", "Semestre", "Grupo", "Tutor", "Teléfono", "Situación"]];
        alumB.data.forEach(a => f.push([a.id, a.nombre, a.semestre, a.grupo,
          a.tutor || "", a.telefono || "", a.activo === false ? "Baja" : "Activo"]));
        zip.file(`Indices/baetam_padron_${sello}.csv`, csvTexto(f));
      }

      const asisB = await tablaCompleta("asistencias_baetam", "*", "fecha");
      if (!asisB.error && asisB.data.length) {
        const f = [["Fecha", "ID / Matrícula", "Alumno", "Semestre", "Grupo", "Hora", "Estado"]];
        asisB.data.forEach(r => f.push([r.fecha, r.alumno_id, r.nombre, r.semestre,
          r.grupo, r.hora, r.estado]));
        zip.file(`Indices/baetam_asistencias_${sello}.csv`, csvTexto(f));
      }

      const justB = await tablaCompleta("justificaciones_baetam", "*", "fecha");
      if (!justB.error && justB.data.length) {
        const f = [["Fecha", "ID / Matrícula", "Alumno", "Tipo", "Motivo"]];
        justB.data.forEach(j => f.push([j.fecha, j.alumno_id,
          nombreBaetam.get(j.alumno_id) || "", j.tipo, j.motivo || ""]));
        zip.file(`Indices/baetam_justificaciones_${sello}.csv`, csvTexto(f));
      }

      const pasesB = await tablaCompleta("pases_salida_baetam", "*", "fecha");
      if (!pasesB.error && pasesB.data.length) {
        const f = [["Fecha", "Hora", "ID / Matrícula", "Alumno", "Motivo", "Detalle", "Lo recoge"]];
        pasesB.data.forEach(p => f.push([p.fecha, p.hora, p.alumno_id,
          nombreBaetam.get(p.alumno_id) || "", p.tipo, p.motivo || "", p.recoge || ""]));
        zip.file(`Indices/baetam_pases_salida_${sello}.csv`, csvTexto(f));
      }

      const nombrePersonal = (id) => db.users.find(u => u.id === id)?.nombre || "";

      const chec = await tablaCompleta("checadas", "*", "fecha");
      if (!chec.error && chec.data.length) {
        const f = [["Fecha", "Persona", "Número de reloj", "Entrada", "Salida", "Horas trabajadas", "Nota"]];
        chec.data.forEach(c => {
          const seg = Number(c.segundos) || 0;
          f.push([c.fecha, nombrePersonal(c.usuario_id), c.reloj_id, c.entrada || "", c.salida || "",
            `${Math.floor(seg / 3600)}:${String(Math.floor((seg % 3600) / 60)).padStart(2, "0")}`,
            c.nota || ""]);
        });
        zip.file(`Indices/personal_checadas_${sello}.csv`, csvTexto(f));
      }

      const perm = await tablaCompleta("permisos_personal", "*", "fecha");
      if (!perm.error && perm.data.length) {
        const f = [["Fecha", "Persona", "Motivo", "Observaciones", "Documento", "Registrado por"]];
        perm.data.forEach(x => f.push([x.fecha, nombrePersonal(x.usuario_id), textoPermiso(x),
          x.observaciones || "", x.archivo_nombre || "", nombrePersonal(x.registrado_por)]));
        zip.file(`Indices/personal_permisos_${sello}.csv`, csvTexto(f));
        perm.data.filter(x => x.archivo_guardado).forEach(x => docsExtra.push({
          clave: "permiso_" + x.id,
          ruta: `Personal/Permisos/${nombreSeguro(nombrePersonal(x.usuario_id) || "personal", 40)}__${x.fecha}`,
        }));
      }

      const firm = await tablaCompleta("firmas_semana", "*", "lunes");
      if (!firm.error && firm.data.length) {
        const f = [["Semana (lunes)", "Persona", "Horas avaladas", "Fecha y hora de la firma"]];
        firm.data.forEach(x => {
          const seg = Number(x.segundos) || 0;
          f.push([x.lunes, nombrePersonal(x.usuario_id),
            `${Math.floor(seg / 3600)}:${String(Math.floor((seg % 3600) / 60)).padStart(2, "0")}`,
            x.firmado_en ? new Date(x.firmado_en).toLocaleString("es-MX") : ""]);
        });
        zip.file(`Indices/personal_firmas_semana_${sello}.csv`, csvTexto(f));
      }

      const fin = await tablaCompleta("finanzas", "*", "fecha");
      if (!fin.error && fin.data.length) {
        const f = [["Fecha", "Tipo", "Concepto", "Monto", "Observaciones",
                    "¿Con factura?", "Archivo de la factura", "Registrado por"]];
        fin.data.forEach(m => f.push([m.fecha, m.tipo === "egreso" ? "Egreso" : "Ingreso",
          m.concepto, m.monto, m.observaciones || "",
          m.con_factura ? "Sí" : "No", m.archivo_nombre || "", nombrePersonal(m.registrado_por)]));
        zip.file(`Indices/finanzas_movimientos_${sello}.csv`, csvTexto(f));
        fin.data.filter(m => m.archivo_guardado).forEach(m => docsExtra.push({
          clave: "factura_" + m.id,
          ruta: `Finanzas/Facturas/${m.fecha}__${nombreSeguro(m.concepto, 50)}`,
        }));
      }

      /* ---- Documentos originales ---- */
      let fallidos = 0, guardados = 0;
      if (incluirArchivos) {
        const items = [...inventario(), ...docsExtra];
        setProgreso({ hechos: 0, total: items.length, actual: "" });
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          setProgreso({ hechos: i, total: items.length, actual: it.ruta.split("/").pop() });
          try {
            const f = await leerArchivo(it.clave);
            if (!f) { fallidos++; continue; }
            const ext = (f.nombre && f.nombre.includes(".")) ? f.nombre.split(".").pop().toLowerCase()
              : (f.mime || "").includes("pdf") ? "pdf"
              : (f.mime || "").includes("png") ? "png" : "jpg";
            zip.file(`${it.ruta}.${ext}`, f.base64, { base64: true });
            guardados++;
          } catch { fallidos++; }
        }
        setProgreso({ hechos: items.length, total: items.length, actual: "" });
      }

      /* ---- Nota explicativa ---- */
      zip.file("LEEME.txt",
`RESPALDO DEL SISTEMA
Mi portal CBTA 291

Generado el: ${hoy.toLocaleString("es-MX")}
Generado por: ${user.nombre}

CONTENIDO
- Indices/ .............. Tablas en formato CSV (se abren con Excel).
- Docentes/ ............. Documentos originales, en una carpeta por docente:
                          constancias de cursos, títulos y grados académicos,
                          y formación complementaria.
- Avisos/ ............... Archivos adjuntos de las circulares publicadas.

RESUMEN
Docentes registrados: ${docentes.length}
Constancias: ${db.certs.filter(c => !c._publico).length}
Grados académicos: ${db.grados.length}
Formación complementaria: ${db.comp.length}
Avisos: ${db.avisos.length}
Documentos incluidos: ${guardados}${fallidos ? ` (no se pudieron recuperar ${fallidos})` : ""}

NOTA
Este archivo es una copia de seguridad. Consérvalo en un lugar distinto
de la computadora de uso diario (por ejemplo, un disco externo o una
carpeta en la nube del plantel). Conviene generar un respaldo al cierre
de cada ciclo escolar.
`);

      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `respaldo_formacion_docente_${sello}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);

      setResultado({ guardados, fallidos, peso: (blob.size / 1048576).toFixed(1) });
      setEstado("terminado");
    } catch (e) {
      setErr(e.message || "No se pudo generar el respaldo.");
      setEstado("error");
    }
  };

  const pct = progreso.total ? Math.round(100 * progreso.hechos / progreso.total) : 0;

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Respaldo del sistema</h2>
        <p className="text-sm text-slate-500">
          Descarga todo el acervo en un solo archivo ZIP: documentos originales organizados por
          docente e índices en Excel. Se recomienda hacerlo al cierre de cada ciclo escolar.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat icono={Users} label="Docentes" valor={docentes.length} />
        <Stat icono={FileCheck} label="Constancias" valor={db.certs.filter(c => !c._publico).length} />
        <Stat icono={GraduationCap} label="Grados y complementaria" valor={db.grados.length + db.comp.length} />
        <Stat icono={FolderOpen} label="Documentos adjuntos" valor={totalArchivos} />
      </div>

      <Card className="p-5 space-y-4">
        <div>
          <h3 className="font-bold text-sm mb-2">Qué incluye el respaldo</h3>
          <ul className="text-sm text-slate-600 space-y-1">
            <li>• <b>Formación docente</b>: constancias, grados, formación complementaria, docentes, avisos, acuses y entregas.</li>
            <li>• <b>Control escolar</b>: padrón de alumnos, asistencias del QR, justificaciones y pases de salida.</li>
            <li>• <b>Asistencia BAETAM</b>: su padrón, asistencias y justificaciones, en archivos aparte.</li>
            <li>• <b>Personal</b>: checadas del reloj, permisos y firmas semanales.</li>
            <li>• <b>Finanzas</b>: ingresos y egresos, con sus facturas.</li>
            <li>• <b>Documentos originales</b> con nombres legibles, organizados por carpetas.</li>
            <li>• <b>Nota explicativa</b> con la fecha del respaldo y el resumen del contenido.</li>
          </ul>
        </div>

        <label className="flex items-start gap-3 text-sm bg-slate-50 rounded-xl p-3">
          <input type="checkbox" className="mt-0.5" checked={incluirArchivos}
            onChange={e => setIncluirArchivos(e.target.checked)} disabled={estado === "trabajando"} />
          <span>
            Incluir los documentos originales (PDF e imágenes): al menos {totalArchivos},
            más las facturas y comprobantes de permisos.
            <span className="block text-xs text-slate-500 mt-0.5">
              Si lo desmarcas, el respaldo solo trae los índices en Excel: se genera en segundos y pesa muy poco.
            </span>
          </span>
        </label>

        {estado === "trabajando" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="flex items-center gap-1.5"><Loader2 size={13} className="animate-spin"/>
                {progreso.total ? `Recuperando documentos… ${progreso.hechos} de ${progreso.total}` : "Preparando índices…"}
              </span>
              <span>{pct}%</span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-[#E8871E] transition-all" style={{ width: pct + "%" }} />
            </div>
            {progreso.actual && <p className="text-[11px] text-slate-400 truncate">{progreso.actual}</p>}
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
              No cierres esta pestaña hasta que termine. El archivo se descargará solo.
            </p>
          </div>
        )}

        {estado === "terminado" && resultado && (
          <div className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3">
            <b>Respaldo descargado.</b> {resultado.guardados} documento(s) incluidos · {resultado.peso} MB.
            {resultado.fallidos > 0 && (
              <span className="block text-amber-700 mt-1">
                {resultado.fallidos} documento(s) no se pudieron recuperar; sus datos sí están en los índices.
              </span>
            )}
            <span className="block text-xs mt-1">Guárdalo fuera de esta computadora: disco externo o nube del plantel.</span>
          </div>
        )}

        {estado === "error" && (
          <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>
        )}

        <button className={btnPrim} disabled={estado === "trabajando"} onClick={generar}>
          {estado === "trabajando" ? <Loader2 size={15} className="animate-spin"/> : <Download size={15}/>}
          {estado === "trabajando" ? "Generando respaldo…" : "Generar y descargar respaldo"}
        </button>
      </Card>

      <Card className="p-5 space-y-3">
        <div>
          <h3 className="font-bold text-sm">Respaldo de un solo docente</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Genera el expediente completo de una persona: constancias de capacitación, grados,
            formación complementaria y sus planeaciones, planes de trabajo e informes. Útil cuando
            un docente solicita su expediente o cuando cambia de plantel.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <select className={inputCls + " !mt-0 flex-1 min-w-[200px]"} value={docenteSel} onChange={e => setDocenteSel(e.target.value)}>
            <option value="">Selecciona un docente…</option>
            {[...docentes].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es", { sensitivity: "base" }))
              .map(d => <option key={d.id} value={d.id}>{d.nombre}{!d.activo ? " (inactivo)" : ""}</option>)}
          </select>
          <button className={btnPrim} disabled={!docenteSel || !!indiv}
            onClick={async () => {
              const u = docentes.find(x => x.id === docenteSel);
              if (!u) return;
              setIndiv("trabajando"); setErr("");
              try {
                const r = await generarRespaldoDocente(db, u);
                setIndiv(null);
                setResultadoIndiv({ nombre: u.nombre, ...r });
              } catch (e) { setIndiv(null); setErr("No se pudo generar: " + e.message); }
            }}>
            {indiv ? <Loader2 size={15} className="animate-spin"/> : <Download size={15}/>}
            {indiv ? "Generando…" : "Descargar expediente"}
          </button>
        </div>
        {resultadoIndiv && (
          <p className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg p-2.5">
            Expediente de <b>{resultadoIndiv.nombre}</b> descargado · {resultadoIndiv.documentos} documento(s) · {resultadoIndiv.peso} MB.
          </p>
        )}
        <p className="text-[11px] text-slate-400">También puedes hacerlo desde Docentes, con el ícono de descarga de cada persona.</p>
      </Card>

      <EspacioAlmacenamiento />

      <Card className="p-5">
        <React.Suspense fallback={null}><ArchivosSobrantes /></React.Suspense>
      </Card>

      <Card className="p-5">
        <h3 className="font-bold text-sm mb-2">Recomendaciones</h3>
        <div className="text-sm text-slate-600 space-y-2">
          <p>Genera un respaldo <b>al cierre de cada ciclo escolar</b>, en julio, y consérvalo en un lugar distinto de la computadora de uso diario.</p>
          <p>Este archivo también sirve para entregar el expediente completo de un docente: basta con abrir el ZIP y tomar su carpeta.</p>
          <p className="text-xs text-slate-400">Con muchos documentos el proceso puede tardar varios minutos, porque cada archivo se descarga uno por uno desde el almacenamiento.</p>
        </div>
      </Card>
    </div>
  );
}

/* ================================================================
   JEFES DE DEPARTAMENTO (solo el administrador general)
   Cuentas rotativas: cuando cambia la persona, se crea una cuenta
   nueva con su correo y contraseña, y la anterior se desactiva en
   el mismo paso — el jefe saliente pierde el acceso de inmediato.
   ================================================================ */

function JefesDepartamento({ db, mutar }) {
  const [form, setForm] = useState(null); // { rol, nombre, email, pass }
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const ROLES_JEFE = [
    ["jefe_formacion", "Jefe del Depto. de Formación Docente",
      "Avisos, validaciones, expedientes, metas, ciclos, perfil institucional y reportes."],
    ["jefe_academico", "Jefe del Depto. Académico y de Competencias Docentes",
      "Avisos, Programas de Estudio y Asignaciones (planeaciones, planes e informes)."],
    ["administrativo", "Control escolar (asistencia)",
      "Registro de asistencia con códigos QR, padrón de alumnos, historial y avisos."],
    ["coord_tutorias", "Coordinación de Tutorías",
      "Revisa planes de trabajo, fichas de identificación e informes de los tutores; publica avisos."],
    ["jefe_rh", "Jefe de Recursos Humanos",
      "Carga semanalmente el reporte del checador y consulta la asistencia de todo el personal."],
    ["jefe_vinculacion", "Jefe del Depto. de Vinculación",
      "Servicio Social: inscribe alumnos, sube formatos, revisa sus documentos y emite las cartas. También avisos y calendarios."],
    ["coord_baetam", "Coordinación BAETAM",
      "Asistencia BAETAM con códigos QR: su propio padrón de alumnos, historial, seguimiento y mensajes a tutores. No ve la asistencia escolarizada."],
  ];

  const actualDe = (rol) => db.users.find(u => u.rol === rol && u.activo);

  const reemplazar = async () => {
    const f = form;
    if (!f.nombre.trim() || !f.email.trim()) { setErr("Completa nombre y correo."); return; }
    if (problemaPass(f.pass)) { setErr(problemaPass(f.pass)); return;
    }
    setGuardando(true); setErr("");
    try {
      const anterior = actualDe(f.rol);
      const creado = await crearDocente({
        email: f.email.trim(), password: f.pass, nombre: f.nombre.trim(), rol: f.rol,
      });
      await mutar(d => {
        // Desactivar al jefe anterior: pierde el acceso de inmediato
        if (anterior) {
          const u = d.users.find(x => x.id === anterior.id);
          if (u) u.activo = false;
        }
        if (!d.users.some(x => x.id === creado.id)) {
          d.users.push({ id: creado.id, nombre: f.nombre.trim(), email: f.email.trim(),
            rol: f.rol, activo: true, creadoEn: ahora() });
        }
        registrarActividad(d, `Cambio de titular: ${NOMBRE_ROL[f.rol]} → ${f.nombre.trim()}.`);
      });
      setMsg(`Cuenta creada para ${f.nombre.trim()}.${anterior ? ` La cuenta anterior (${anterior.nombre}) quedó desactivada.` : ""}`);
      setForm(null);
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };

  const restablecer = async (jefe) => {
    const nueva = window.prompt(`Contraseña temporal para ${jefe.nombre} (mínimo ${PASS_MIN} caracteres, con letras y números). Al entrar se le pedirá cambiarla:`);
    if (nueva === null) return;
    if (problemaPass(nueva)) { alert(problemaPass(nueva)); return; }
    try {
      await restablecerPassword({ id: jefe.id, password: nueva });
      alert("Contraseña actualizada. Compártela con la persona de forma segura.");
    } catch (e) { alert("No se pudo actualizar: " + e.message); }
  };

  return (
    <Card className="p-5 space-y-4">
      <div>
        <h3 className="font-bold text-sm">Jefes de departamento y control escolar</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Cuentas con permisos parciales que puedes renovar cuando cambie la persona en el cargo.
          Al registrar un nuevo titular, la cuenta del anterior se desactiva automáticamente.
        </p>
      </div>

      {ROLES_JEFE.map(([rol, titulo, alcance]) => {
        const actual = actualDe(rol);
        return (
          <div key={rol} className="border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[220px]">
                <div className="font-semibold text-sm">{titulo}</div>
                <div className="text-xs text-slate-500 mt-0.5">{alcance}</div>
                <div className="text-xs mt-1.5">
                  {actual ? (
                    <span className="text-slate-700">Titular actual: <b>{actual.nombre}</b> · {actual.email}</span>
                  ) : (
                    <span className="text-amber-600 font-semibold">Sin titular asignado</span>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                {actual && <button className={btnSec + " !px-3 !py-1.5"} onClick={() => restablecer(actual)}>Restablecer contraseña</button>}
                <button className={btnPrim + " !px-3 !py-1.5"} onClick={() => { setForm({ rol, nombre: "", email: "", pass: "" }); setErr(""); setMsg(""); }}>
                  {actual ? "Cambiar titular" : "Asignar titular"}
                </button>
              </div>
            </div>
          </div>
        );
      })}

      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}

      {form && (
        <Modal titulo={`Nuevo titular · ${NOMBRE_ROL[form.rol]}`} onClose={() => setForm(null)}>
          <div className="space-y-3">
            {actualDe(form.rol) && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                Al guardar, la cuenta de <b>{actualDe(form.rol).nombre}</b> se desactivará y dejará de tener acceso.
              </p>
            )}
            <Campo label="Nombre completo">
              <input className={inputCls} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
            </Campo>
            <div className="grid sm:grid-cols-2 gap-3">
              <Campo label="Correo de acceso">
                <input className={inputCls} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
              </Campo>
              <Campo label="Contraseña inicial">
                <input className={inputCls} value={form.pass} onChange={e => setForm({ ...form, pass: e.target.value })} />
              </Campo>
            </div>
            {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setForm(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={reemplazar}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar titular
            </button>
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ================================================================
   NOTIFICACIONES AL CELULAR
   ================================================================ */

function NotificacionesCelular({ user }) {
  const [activo, setActivo] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { estaActivo().then(setActivo); }, []);

  const soporta = soportaPush();
  const iosPendiente = soporta && esIOS() && !instaladoEnInicio();

  const activar = async () => {
    setTrabajando(true); setErr(""); setMsg("");
    const r = await activarNotificaciones(user.id);
    setTrabajando(false);
    if (r.ok) {
      setActivo(true);
      setMsg("Listo. Este dispositivo recibirá los avisos aunque el portal esté cerrado.");
      return;
    }
    const razones = {
      no_soportado: "Este navegador no admite notificaciones. Prueba con Chrome en Android o Safari en iPhone.",
      ios_sin_instalar: "En iPhone primero agrega el portal a la pantalla de inicio (botón Compartir → “Agregar a inicio”) y ábrelo desde ese ícono.",
      permiso_denegado: "No se concedió el permiso. Puedes habilitarlo en los ajustes del navegador para este sitio.",
      guardado: "No se pudo registrar el dispositivo: " + (r.detalle || ""),
    };
    setErr(razones[r.motivo] || "No se pudieron activar las notificaciones.");
  };

  const desactivar = async () => {
    setTrabajando(true); setErr(""); setMsg("");
    await desactivarNotificaciones();
    setTrabajando(false); setActivo(false);
    setMsg("Este dispositivo dejará de recibir notificaciones.");
  };

  const probar = async () => {
    setTrabajando(true); setErr(""); setMsg("");
    const r = await enviarPush({
      destinatarios: [user.id],
      titulo: "Notificación de prueba",
      cuerpo: "Si ves esto, tu dispositivo está bien configurado.",
    });
    setTrabajando(false);
    if (r.enviadas > 0) { setMsg("Enviada. Debe aparecer en unos segundos."); return; }
    // Se muestra el motivo real para poder corregirlo
    setErr(r.error || "No se pudo enviar. Vuelve a activar las notificaciones en este dispositivo.");
  };

  return (
    <Card className="p-5 space-y-3">
      <div>
        <h3 className="font-bold text-sm flex items-center gap-1.5"><Bell size={15}/>Notificaciones en este dispositivo</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Recibe los avisos y circulares en tu celular, aunque no tengas el portal abierto.
          Cada dispositivo se activa por separado.
        </p>
      </div>

      {!soporta && (
        <p className="text-sm text-slate-500 bg-slate-50 rounded-lg p-2.5">
          Este navegador no admite notificaciones. Funcionan en Chrome (Android y computadora) y en
          Safari de iPhone con el portal agregado a la pantalla de inicio.
        </p>
      )}

      {iosPendiente && (
        <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <b>Un paso previo en iPhone:</b> toca el botón <b>Compartir</b> de Safari, elige
          <b> “Agregar a inicio”</b> y abre el portal desde ese nuevo ícono. Desde ahí podrás
          activar las notificaciones. Es un requisito de Apple, no del portal.
        </div>
      )}

      {soporta && !iosPendiente && (
        <div className="flex flex-wrap items-center gap-2">
          {activo ? (
            <>
              <span className="text-sm text-emerald-700 font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={15}/>Activas en este dispositivo
              </span>
              <button className={btnSec + " !px-3 !py-1.5"} disabled={trabajando} onClick={probar}>
                {trabajando ? <Loader2 size={13} className="animate-spin"/> : <Send size={13}/>}Enviar prueba
              </button>
              <button className={btnSec + " !px-3 !py-1.5"} disabled={trabajando} onClick={desactivar}>Desactivar</button>
            </>
          ) : (
            <button className={btnPrim} disabled={trabajando} onClick={activar}>
              {trabajando ? <Loader2 size={14} className="animate-spin"/> : <Bell size={14}/>}
              Activar notificaciones
            </button>
          )}
        </div>
      )}

      {permisoActual() === "denied" && (
        <p className="text-xs text-slate-500">
          El permiso está bloqueado para este sitio. Habilítalo desde el candado de la barra de
          direcciones (o Ajustes → Notificaciones) y vuelve a intentarlo.
        </p>
      )}
      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
      {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>}
    </Card>
  );
}

/* ================================================================
   CALENDARIO ACADÉMICO
   Lo publica el Depto. de Formación Docente (o la administración
   general) como imagen o PDF; todo el personal lo consulta en
   pantalla, sin necesidad de descargarlo.
   ================================================================ */

const esImagenCal = (c) =>
  (c.archivoTipo || "").startsWith("image/") ||
  /\.(jpe?g|png|webp|gif)$/i.test(c.archivoNombre || "");

// Visor: muestra imágenes directamente y PDFs incrustados en la página
function VisorCalendario({ cal }) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(false);
  const [nombre, setNombre] = useState("");

  useEffect(() => {
    let vivo = true, creada = null;
    (async () => {
      try {
        const f = await leerArchivo("cal_" + cal.id);
        if (!f || !vivo) { if (vivo) setErr(true); return; }
        const bytes = atob(f.base64);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        creada = URL.createObjectURL(new Blob([arr], { type: f.mime }));
        setUrl(creada); setNombre(f.nombre || "calendario");
      } catch { if (vivo) setErr(true); }
    })();
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [cal.id]);

  const descargar = () => {
    const a = document.createElement("a");
    a.href = url; a.download = nombre || (cal.titulo + ".pdf"); a.click();
  };

  if (err) return <p className="text-sm text-slate-400 py-6 text-center">El archivo de este calendario no está disponible.</p>;
  if (!url) return (
    <div className="h-64 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm gap-2">
      <Loader2 size={16} className="animate-spin" /> Cargando calendario…
    </div>
  );

  return (
    <div className="space-y-2">
      {esImagenCal(cal) ? (
        <a href={url} target="_blank" rel="noreferrer" title="Abrir en tamaño completo">
          <img src={url} alt={cal.titulo} className="w-full rounded-xl border border-slate-200" />
        </a>
      ) : (
        <object data={url} type="application/pdf" className="w-full rounded-xl border border-slate-200" style={{ height: "70vh" }}>
          {/* Algunos navegadores móviles no incrustan PDF: se ofrece abrirlo */}
          <div className="p-6 text-center text-sm text-slate-500">
            Tu navegador no puede mostrar el PDF aquí.
            <a href={url} target="_blank" rel="noreferrer" className="text-indigo-600 font-semibold underline ml-1">Ábrelo en una pestaña nueva</a>.
          </div>
        </object>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={btnSec + " !px-3 !py-1.5"} onClick={descargar}><Download size={13}/>Descargar</button>
        <a className={btnSec + " !px-3 !py-1.5"} href={url} target="_blank" rel="noreferrer"><Eye size={13}/>Ver en pantalla completa</a>
      </div>
    </div>
  );
}

/* Los dos calendarios (académico y de homenajes) comparten la misma
   mecánica; solo cambia el tipo de registro y los textos. Los
   calendarios que ya existían no tenían "tipo" guardado: se tratan
   como "academico" para no perder lo ya publicado. */
const TIPOS_CALENDARIO = [
  /* "Fechas clave" va primero porque es lo único que cambia seguido y
     lo que conviene que el personal vea al entrar. Los demás son PDF
     que se consultan cuando hacen falta. */
  ["fechas", "Fechas clave", "Fechas importantes",
   "Fechas sueltas que todo el personal debe tener presente."],
  ["academico", "Académico", "Calendario académico",
   "Fechas del ciclo: exámenes, entregas, vacaciones y eventos institucionales."],
  ["homenajes", "Homenajes", "Calendario de Homenajes",
   "Quién organiza el homenaje cívico de cada fecha del mes."],
  ["baetam", "BAETAM", "Calendario BAETAM",
   "Horarios y fechas del Bachillerato en Ambientes Educativos Tecnológicos y Modalidades."],
  ["mural", "Periódico mural", "Periódico mural",
   "A qué grupo o academia le toca el periódico mural de cada periodo."],
];

function PantallaCalendarios({ db, user, mutar, puedeEditar }) {
  const [tipo, setTipo] = useState("fechas");
  const info = TIPOS_CALENDARIO.find(t => t[0] === tipo) || TIPOS_CALENDARIO[0];
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Calendarios</h2>
        <p className="text-sm text-slate-500">Fechas clave, calendario académico, homenajes y periódico mural del plantel.</p>
      </div>

      {/* Con cuatro pestañas ya no caben en el ancho de un teléfono, así
          que la fila se desliza en lugar de encimarse. Las etiquetas son
          cortas a propósito; el nombre completo va en el encabezado. */}
      <div className="-mx-1 px-1 overflow-x-auto">
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 w-max min-w-full">
          {TIPOS_CALENDARIO.map(([id, corto]) => (
            <button key={id} onClick={() => setTipo(id)}
              className={`flex-1 whitespace-nowrap px-3 py-2 rounded-lg text-sm font-semibold transition ${tipo === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              {corto}
            </button>
          ))}
        </div>
      </div>

      {tipo === "fechas"
        ? <FechasImportantes user={user} puedeEditar={puedeEditar}
            titulo={info[2]} descripcion={info[3]} />
        : <CalendarioAcademico db={db} user={user} mutar={mutar} puedeEditar={puedeEditar}
            tipo={tipo} titulo={info[2]} descripcion={info[3]} />}
    </div>
  );
}

/* ================================================================
   FECHAS IMPORTANTES · el cuarto calendario
   ----------------------------------------------------------------
   No lleva PDF: son fechas sueltas que se capturan a mano y que todo
   el personal ve resaltadas. Las próximas se destacan según lo cerca
   que estén; las que ya pasaron se guardan aparte para no estorbar.
   ================================================================ */

const diasFaltantes = (iso) => {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return Math.round((new Date(a, m - 1, d) - hoy) / 86400000);
};

/* Fecha + hora de Quintana Roo (UTC-5 todo el año) */
const momentoFecha = (fecha, hora) => new Date(`${String(fecha).slice(0, 10)}T${String(hora || "00:00").slice(0, 5)}:00-05:00`);
const fmtHora12 = (h) => {
  if (!h) return "";
  const [hh, mm] = String(h).split(":").map(Number);
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "a. m." : "p. m."}`;
};

const fmtFechaCorta = (iso) => {
  const [a, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-MX",
    { weekday: "long", day: "numeric", month: "long" });
};

/* El color depende de qué tan cerca está, para que se vea de un
   vistazo qué es urgente y qué todavía no. */
const tonoFecha = (dias) =>
  dias < 0  ? { caja: "bg-slate-50 border-slate-200", texto: "text-slate-400", etiqueta: "Ya pasó" }
: dias === 0 ? { caja: "bg-rose-50 border-rose-300", texto: "text-rose-700", etiqueta: "HOY" }
: dias === 1 ? { caja: "bg-rose-50 border-rose-200", texto: "text-rose-700", etiqueta: "Mañana" }
: dias <= 7  ? { caja: "bg-amber-50 border-amber-200", texto: "text-amber-700", etiqueta: `En ${dias} días` }
:              { caja: "bg-white border-slate-200", texto: "text-slate-500", etiqueta: `En ${dias} días` };

function FechasImportantes({ user, puedeEditar, titulo, descripcion }) {
  const [lista, setLista] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [form, setForm] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [verPasadas, setVerPasadas] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true); setErr("");
    const { data, error } = await supabase
      .from("fechas_importantes").select("*").order("fecha");
    if (error) setErr(error.message);
    setLista(error ? [] : (data || []));
    setCargando(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const guardar = async () => {
    if (!form.titulo.trim()) { setErr("Escribe de qué se trata la fecha."); return; }
    if (!form.fecha) { setErr("Elige la fecha."); return; }
    if (!form.hora) { setErr("Elige la hora: a esa hora le llega la notificación a todo el personal."); return; }
    setGuardando(true); setErr("");
    const hora = String(form.hora).slice(0, 5);
    const fila = {
      fecha: form.fecha, hora, titulo: form.titulo.trim(),
      detalle: (form.detalle || "").trim(), publicado_por: user.id,
    };
    /* La notificación se envía (una vez) cuando llega la fecha y hora.
       Si se cambia la fecha o la hora, vuelve a quedar pendiente; si ese
       momento ya pasó, se marca como hecha para no avisar tarde. */
    const original = form.id ? lista.find(f => f.id === form.id) : null;
    const cambio = !original || original.fecha !== form.fecha || String(original.hora || "").slice(0, 5) !== hora;
    if (cambio) fila.notificado_en = momentoFecha(form.fecha, hora) <= new Date() ? new Date().toISOString() : null;
    const { error } = form.id
      ? await supabase.from("fechas_importantes").update(fila).eq("id", form.id)
      : await supabase.from("fechas_importantes").insert(fila);
    if (error) { setErr(error.message); setGuardando(false); return; }
    await cargar();
    setForm(null); setGuardando(false);
  };

  const eliminar = async (f) => {
    if (!window.confirm(`¿Eliminar "${f.titulo}"? Dejará de verse para todo el personal.`)) return;
    const { error } = await supabase.from("fechas_importantes").delete().eq("id", f.id);
    if (error) { alert("No se pudo eliminar: " + error.message); return; }
    await cargar();
  };

  const proximas = lista.filter(f => diasFaltantes(f.fecha) >= 0);
  const pasadas = lista.filter(f => diasFaltantes(f.fecha) < 0).reverse();

  const Renglon = ({ f }) => {
    const dias = diasFaltantes(f.fecha);
    const t = tonoFecha(dias);
    return (
      <div className={`border rounded-xl p-3 ${t.caja}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-sm font-bold break-words">{f.titulo}</span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${t.caja} ${t.texto}`}>
                {t.etiqueta}
              </span>
            </div>
            <div className={`text-xs ${t.texto}`}>
              <span>{(t => t.charAt(0).toUpperCase() + t.slice(1))(fmtFechaCorta(f.fecha))}</span>
              {f.hora && <span> · {fmtHora12(f.hora)}</span>}
            </div>
            {puedeEditar && f.hora && dias >= 0 && (
              <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                <Bell size={11} />{f.notificado_en ? "Notificación enviada" : "Se notificará a todo el personal a esa hora"}
              </div>
            )}
            {f.detalle && <p className="text-xs text-slate-600 mt-1 break-words">{f.detalle}</p>}
          </div>
          {puedeEditar && (
            <div className="flex gap-1 shrink-0">
              <button className="p-1.5 rounded-lg hover:bg-white/70 text-slate-500" title="Editar"
                onClick={() => { setForm({ ...f }); setErr(""); }}><Pencil size={15}/></button>
              <button className="p-1.5 rounded-lg hover:bg-white/70 text-rose-500" title="Eliminar"
                onClick={() => eliminar(f)}><Trash2 size={15}/></button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{titulo}</h3>
          <p className="text-sm text-slate-500">{descripcion}</p>
        </div>
        {puedeEditar && (
          <button className={btnPrim} onClick={() => {
            setForm({ fecha: "", hora: "", titulo: "", detalle: "" }); setErr("");
          }}><Plus size={15}/>Agregar fecha</button>
        )}
      </div>

      {err && !form && (
        <Card className="p-4 text-sm text-rose-700 bg-rose-50 border-rose-200 flex items-start gap-2">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>No se pudo consultar: {err}
            <span className="block text-xs">¿Ya se ejecutó fechas_importantes.sql en Supabase?</span>
          </span>
        </Card>
      )}

      {cargando ? (
        <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" />Consultando…
        </Card>
      ) : (
        <>
          {proximas.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-400">
              {puedeEditar ? "No hay fechas próximas. Agrega la primera."
                           : "Por ahora no hay fechas marcadas."}
            </Card>
          ) : (
            <div className="space-y-2">
              {proximas.map(f => <Renglon key={f.id} f={f} />)}
            </div>
          )}

          {pasadas.length > 0 && (
            <div className="space-y-2">
              <button className="text-xs font-semibold text-slate-400 hover:underline"
                onClick={() => setVerPasadas(v => !v)}>
                {verPasadas ? "Ocultar" : "Ver"} las {pasadas.length} fecha(s) que ya pasaron
              </button>
              {verPasadas && pasadas.map(f => <Renglon key={f.id} f={f} />)}
            </div>
          )}
        </>
      )}

      {form && (
        <Modal titulo={form.id ? "Editar fecha" : "Nueva fecha importante"} onClose={() => setForm(null)} ancho="max-w-md">
          <div className="space-y-3">
            <Campo label="¿De qué se trata?">
              <input className={inputCls} maxLength={120} placeholder="Cierre de captura de calificaciones"
                value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo label="Fecha">
                <input type="date" className={inputCls} value={form.fecha}
                  onChange={e => setForm({ ...form, fecha: e.target.value })} />
              </Campo>
              <Campo label="Hora">
                <input type="time" className={inputCls} value={String(form.hora || "").slice(0, 5)}
                  onChange={e => setForm({ ...form, hora: e.target.value })} />
              </Campo>
            </div>
            <p className="text-[11px] text-slate-500 -mt-1 flex items-start gap-1">
              <Bell size={12} className="mt-0.5 shrink-0" />
              A esa fecha y hora le llegará una notificación a todo el personal (en el portal y en el celular de quien las tenga activadas). Si la hora ya pasó, no se envía.
            </p>
            <Campo label="Detalle (opcional)">
              <textarea className={inputCls + " resize-none"} rows={2} maxLength={300}
                placeholder="Hasta las 6:00 p. m. en el sistema de control escolar"
                value={form.detalle} onChange={e => setForm({ ...form, detalle: e.target.value })} />
            </Campo>
            <p className="text-[11px] text-slate-400">
              Todo el personal la verá resaltada, y con más color conforme se acerque.
            </p>
            {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
            <button className={btnPrim} onClick={guardar} disabled={guardando}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function CalendarioAcademico({ db, user, mutar, puedeEditar, tipo = "academico", titulo: tituloPantalla = "Calendario académico", descripcion }) {
  const [form, setForm] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");

  const tipoDe = (c) => c.tipo || "academico"; // compatibilidad con lo ya publicado
  const lista = db.calendarios.filter(c => tipoDe(c) === tipo)
    .sort((a, b) =>
    (b.ciclo || "").localeCompare(a.ciclo || "") || (b.creadoEn || "").localeCompare(a.creadoEn || ""));
  const [verId, setVerId] = useState(null);
  const actual = lista.find(c => c.id === verId) || lista[0] || null;

  const guardar = async () => {
    const f = form;
    if (!f.titulo.trim()) { setErr("Ponle un título al calendario."); return; }
    if (!f._archivo && !f.archivoGuardado) { setErr("Selecciona la imagen o el PDF del calendario."); return; }
    setGuardando(true); setErr("");
    try {
      const id = f.id || uid();
      let guardado = f.archivoGuardado, archTipo = f.archivoTipo, nombreArch = f.archivoNombre;
      if (f._archivo) {
        const b64 = await leerComoBase64(f._archivo);
        if (b64.length > MAX_FILE_B64) { setErr("El archivo supera el límite (~7.5 MB). Comprímelo e inténtalo de nuevo."); setGuardando(false); return; }
        const r = await guardarArchivo("cal_" + id, b64, f._archivo.type || "application/pdf", f._archivo.name);
        if (!r.guardado) { setErr("No se pudo guardar el archivo."); setGuardando(false); return; }
        guardado = true; archTipo = f._archivo.type || ""; nombreArch = f._archivo.name;
      }
      const esNuevo = !db.calendarios.some(c => c.id === id);
      await mutar(d => {
        const base = { id, tipo, titulo: f.titulo.trim(), ciclo: f.ciclo, periodo: f.periodo || "",
          nota: f.nota || "", archivoNombre: nombreArch, archivoTipo: archTipo,
          archivoGuardado: guardado, creadoEn: f.creadoEn || ahora(), publicadoPor: user.nombre };
        const i = d.calendarios.findIndex(c => c.id === id);
        if (i >= 0) d.calendarios[i] = { ...d.calendarios[i], ...base };
        else d.calendarios.push(base);
        if (esNuevo) {
          const emoji = tipo === "homenajes" ? "🎖️" : tipo === "baetam" ? "📘" : tipo === "mural" ? "📰" : "🗓️";
          d.users.filter(u => u.rol === "docente" && u.activo).forEach(u =>
            notificar(d, u.id, `${emoji} Se publicó “${base.titulo}” (${tituloPantalla}).`));
          registrarActividad(d, `Se publicó “${base.titulo}” (${tituloPantalla}).`);
        }
      });
      setVerId(id);
      setForm(null);
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };

  const eliminar = async (c) => {
    if (!window.confirm(`¿Eliminar “${c.titulo}”?`)) return;
    await mutar(d => { d.calendarios = d.calendarios.filter(x => x.id !== c.id); });
    await eliminarArchivo("cal_" + c.id);
    setVerId(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{tituloPantalla}</h2>
          <p className="text-sm text-slate-500">
            {descripcion} {puedeEditar ? " Los docentes lo verán en pantalla y podrán descargarlo." : " Puedes verlo aquí mismo o descargarlo."}
          </p>
        </div>
        {puedeEditar && (
          <button className={btnPrim} onClick={() => { setForm({ titulo: "", ciclo: db.config.cicloActual, periodo: "", nota: "", _archivo: null }); setErr(""); }}>
            <Plus size={15}/>Publicar
          </button>
        )}
      </div>

      {lista.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          {puedeEditar ? "Aún no has publicado nada aquí." : "Todavía no se ha publicado nada en esta sección."}
        </Card>
      )}

      {lista.length > 1 && (
        <Card className="p-3 flex flex-wrap gap-2 items-center">
          <span className="text-sm text-slate-500">Ver:</span>
          <select className={inputCls + " !mt-0 !w-auto"} value={actual?.id || ""} onChange={e => setVerId(e.target.value)}>
            {lista.map(c => <option key={c.id} value={c.id}>{c.titulo} · {c.ciclo}{c.periodo ? " · " + nombrePeriodo(c.periodo) : ""}</option>)}
          </select>
        </Card>
      )}

      {actual && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm">{actual.titulo}</h3>
              <p className="text-xs text-slate-500">
                Ciclo {actual.ciclo}{actual.periodo ? ` · ${nombrePeriodo(actual.periodo)}` : ""}
                {actual.publicadoPor && ` · publicado por ${actual.publicadoPor}`}
              </p>
            </div>
            {puedeEditar && (
              <div className="flex gap-1">
                <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Editar"
                  onClick={() => { setForm({ ...actual, _archivo: null }); setErr(""); }}><Pencil size={15}/></button>
                <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Eliminar"
                  onClick={() => eliminar(actual)}><Trash2 size={15}/></button>
              </div>
            )}
          </div>
          {actual.nota && <p className="text-sm text-slate-600 bg-slate-50 rounded-lg p-2.5">{actual.nota}</p>}
          <VisorCalendario cal={actual} />
        </Card>
      )}

      {form && (
        <Modal titulo={form.id ? "Editar" : `Publicar · ${tituloPantalla}`} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Campo label="Título">
              <input className={inputCls} placeholder={tipo === "homenajes" ? "Homenajes — septiembre 2026" : tipo === "baetam" ? "Horarios BAETAM — agosto 2026" : tipo === "mural" ? "Periódico mural — octubre 2026" : "Calendario académico 2026–2027"}
                value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} />
            </Campo>
            <div className="grid sm:grid-cols-2 gap-3">
              <Campo label="Ciclo escolar">
                <select className={inputCls} value={form.ciclo} onChange={e => setForm({ ...form, ciclo: e.target.value })}>
                  {ciclosDisponibles(db).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </Campo>
              <Campo label="Semestre (opcional)">
                <select className={inputCls} value={form.periodo || ""} onChange={e => setForm({ ...form, periodo: e.target.value })}>
                  <option value="">Todo el ciclo</option>
                  {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              </Campo>
            </div>
            <Campo label="Nota (opcional)">
              <input className={inputCls} placeholder="Vigente a partir del 17 de agosto"
                value={form.nota || ""} onChange={e => setForm({ ...form, nota: e.target.value })} />
            </Campo>
            <Campo label="Archivo: imagen o PDF">
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="text-sm"
                onChange={e => setForm({ ...form, _archivo: e.target.files[0] || null })} />
              <p className="text-[11px] text-slate-400 mt-1">
                Las imágenes se muestran directamente; los PDF se incrustan en la página. En ambos
                casos el docente puede descargarlo.
              </p>
              {form.archivoNombre && !form._archivo &&
                <p className="text-xs text-slate-500 mt-1">Archivo actual: {form.archivoNombre}</p>}
            </Campo>
            {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setForm(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={guardar}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ================================================================
   PROGRAMAS DE ESTUDIO (repositorio)
   ================================================================ */

function DescargarProgramaBtn({ programa, texto = false }) {
  const [abriendo, setAbriendo] = useState(false);
  const abrir = async () => {
    setAbriendo(true);
    const f = await leerArchivo("prog_" + programa.id);
    setAbriendo(false);
    if (!f) { alert("El archivo de este programa no está disponible."); return; }
    const bytes = atob(f.base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: f.mime }));
    if (texto) { const a = document.createElement("a"); a.href = url; a.download = f.nombre || (programa.nombre + ".pdf"); a.click(); }
    else window.open(url, "_blank");
  };
  if (texto) return (
    <button onClick={abrir} className="inline-flex items-center gap-1.5 text-sm text-indigo-600 font-semibold hover:underline">
      {abriendo ? <Loader2 size={14} className="animate-spin"/> : <Download size={14}/>}Descargar PDF
    </button>
  );
  return (
    <button onClick={abrir} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Ver programa">
      {abriendo ? <Loader2 size={15} className="animate-spin"/> : <Eye size={15}/>}
    </button>
  );
}

// Vista del jefe académico y del administrador: administra el repositorio
function ProgramasEstudio({ db, user, mutar }) {
  const [rubro, setRubro] = useState("propositos");
  const [cola, setCola] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [editando, setEditando] = useState(null);
  const [reintentando, setReintentando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");

  // Los programas antiguos, sin rubro, se consideran de propósitos
  const rubroDe = (p) => p.rubro || "propositos";
  const delRubro = db.programas.filter(p => rubroDe(p) === rubro);
  const lista = delRubro
    .filter(p => !q || normTexto(p.nombre).includes(normTexto(q))
      || asignaturasDe(p).some(a => normTexto(a.nombre).includes(normTexto(q))))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));

  const pendientes = delRubro.flatMap(asignaturasDe)
    .filter(a => a.numPlaneaciones == null || a.numPlaneaciones === "").length;
  const totalAsig = delRubro.reduce((n, p) => n + asignaturasDe(p).length, 0);

  /* Subida masiva dentro del rubro activo. La IA cuenta propósitos o
     progresiones según el rubro; en BAETAM y módulos el número es fijo. */
  const subirLote = async (files) => {
    const archivos = [...files].filter(f => f.name.toLowerCase().endsWith(".pdf"));
    if (!archivos.length) return;
    setResumen(null); setErr("");
    let ok = 0, asigs = 0, revisar = 0, fallidos = [], motivos = [], funcionVieja = false;
    let cuotaAgotada = false;
    const RESPIRO_MS = 5000;
    const fijo = rubro === "baetam" ? 1 : rubro === "modulos" ? 3 : null;

    for (let i = 0; i < archivos.length; i++) {
      const f = archivos[i];
      setCola({ total: archivos.length, hechos: i, actual: f.name });
      if (i > 0) {
        setCola({ total: archivos.length, hechos: i, actual: f.name, esperando: true });
        await new Promise(r => setTimeout(r, RESPIRO_MS));
        setCola({ total: archivos.length, hechos: i, actual: f.name });
      }
      try {
        const b64 = await leerComoBase64(f);
        if (b64.length > MAX_FILE_B64) { fallidos.push(f.name + " (supera ~7.5 MB)"); continue; }
        let nombrePrograma = "", asignaturas = [], motivo = "";
        try {
          const d = await extraerConIA({ base64: b64, mime: f.type || "application/pdf", tipo: "programa", rubro });
          nombrePrograma = d.programa || "";
          asignaturas = (d.asignaturas || []).filter(a => a && a.nombre).map(a => ({
            nombre: a.nombre,
            numPlaneaciones: fijo ?? (a.num_planeaciones ?? null),
            semestre: a.semestre || "",
          }));
          if (!asignaturas.length && d.nombre) {
            asignaturas = [{ nombre: d.nombre, numPlaneaciones: fijo ?? (d.num_planeaciones ?? null), semestre: "" }];
            nombrePrograma = nombrePrograma || d.nombre;
            motivo = "funcion_vieja";
          } else if (!asignaturas.length) {
            motivo = "La IA respondió sin asignaturas";
          }
        } catch (e) {
          motivo = e.message || "Error del servicio de IA";
          if (/límite de uso|cuota|quota|429/i.test(motivo)) cuotaAgotada = true;
        }
        const id = uid();
        const r = await guardarArchivo("prog_" + id, b64, f.type || "application/pdf", f.name);
        if (!r.guardado) { fallidos.push(f.name + " (no se pudo guardar)"); continue; }
        await mutar(d => {
          d.programas.push({
            id, rubro,
            nombre: nombrePrograma || f.name.replace(/\.pdf$/i, ""),
            asignaturas, archivoNombre: f.name, archivoGuardado: true, creadoEn: ahora(),
          });
        });
        ok++; asigs += asignaturas.length;
        revisar += asignaturas.filter(a => a.numPlaneaciones == null).length + (asignaturas.length ? 0 : 1);
        if (motivo === "funcion_vieja") funcionVieja = true;
        else if (motivo) motivos.push(f.name + ": " + motivo);
        if (cuotaAgotada) {
          fallidos.push(`Se detuvo en “${f.name}”: quedan ${archivos.length - i - 1} sin leer.`);
          break;
        }
      } catch (e) { fallidos.push(f.name + " (" + e.message + ")"); }
    }
    setCola(null);
    setResumen({ ok, asigs, revisar, fallidos, motivos, funcionVieja, cuotaAgotada });
  };

  const reintentar = async (p) => {
    setReintentando(p.id); setErr("");
    const fijo = rubroDe(p) === "baetam" ? 1 : rubroDe(p) === "modulos" ? 3 : null;
    try {
      const f = await leerArchivo("prog_" + p.id);
      if (!f) { setErr("El PDF de este programa ya no está disponible."); setReintentando(null); return; }
      const d = await extraerConIA({ base64: f.base64, mime: f.mime || "application/pdf",
        tipo: "programa", rubro: rubroDe(p) });
      let asigs = (d.asignaturas || []).filter(a => a && a.nombre).map(a => ({
        nombre: a.nombre, numPlaneaciones: fijo ?? (a.num_planeaciones ?? null), semestre: a.semestre || "",
      }));
      if (!asigs.length && d.nombre) {
        asigs = [{ nombre: d.nombre, numPlaneaciones: fijo ?? (d.num_planeaciones ?? null), semestre: "" }];
        setErr("La función “extraer” de Supabase aún responde con el formato anterior. Actualízala para leer todas las asignaturas.");
      } else if (!asigs.length) {
        setErr("La IA leyó el documento pero no identificó asignaturas. Agrégalas manualmente con el lápiz.");
      }
      if (asigs.length) {
        await mutar(dd => {
          const i = dd.programas.findIndex(x => x.id === p.id);
          if (i >= 0) dd.programas[i] = { ...dd.programas[i],
            nombre: d.programa || dd.programas[i].nombre, asignaturas: asigs, actualizadoEn: ahora() };
        });
      }
    } catch (e) { setErr("No se pudo leer: " + e.message); }
    setReintentando(null);
  };

  const abrirEdicion = (p) => {
    setEditando({ id: p.id, nombre: p.nombre || "", rubro: rubroDe(p),
      asignaturas: asignaturasDe(p).map(a => ({ ...a, numPlaneaciones: a.numPlaneaciones ?? "" })) });
    setErr("");
  };

  const guardarEdicion = async () => {
    const e = editando;
    if (!e.nombre.trim()) { setErr("El nombre del programa es obligatorio."); return; }
    if (e.asignaturas.some(a => !a.nombre.trim())) { setErr("Todas las asignaturas necesitan nombre."); return; }
    setGuardando(true); setErr("");
    try {
      await mutar(d => {
        const i = d.programas.findIndex(x => x.id === e.id);
        if (i >= 0) d.programas[i] = { ...d.programas[i], nombre: e.nombre.trim(), rubro: e.rubro,
          asignaturas: e.asignaturas.map(a => ({ ...a, nombre: a.nombre.trim(),
            numPlaneaciones: a.numPlaneaciones === "" ? null : Number(a.numPlaneaciones) })),
          actualizadoEn: ahora() };
      });
      setEditando(null);
    } catch (er) { setErr(er.message); }
    setGuardando(false);
  };

  const eliminar = async (p) => {
    if (!window.confirm(`¿Eliminar el programa “${p.nombre}” y sus ${asignaturasDe(p).length} asignatura(s)?\n\nLas asignaciones que dependan de él quedarán marcadas como “sin programa”.`)) return;
    await mutar(d => { d.programas = d.programas.filter(x => x.id !== p.id); });
    await eliminarArchivo("prog_" + p.id);
  };

  const desc = (RUBROS_PROGRAMA.find(r => r[0] === rubro) || [])[2];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Programas de Estudio</h2>
          <p className="text-sm text-slate-500">
            Las mallas se organizan en cuatro rubros. Sube cada programa en el que le corresponde:
            de ahí sale cuántas planeaciones entregará el docente.
          </p>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {RUBROS_PROGRAMA.map(([id, txt]) => {
          const n = db.programas.filter(p => rubroDe(p) === id).length;
          return (
            <button key={id} onClick={() => { setRubro(id); setResumen(null); setErr(""); setQ(""); }}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${rubro === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
              {txt}
              {n > 0 && <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${rubro === id ? "bg-[#1a2340] text-white" : "bg-slate-200 text-slate-600"}`}>{n}</span>}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">{desc}</p>
        <label className={btnPrim + " cursor-pointer" + (cola ? " opacity-50 pointer-events-none" : "")}>
          <Upload size={15}/>Subir a {nombreRubro(rubro)}
          <input type="file" accept=".pdf" multiple className="hidden"
            onChange={e => { subirLote(e.target.files); e.target.value = ""; }} />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat icono={BookOpen} label="Programas en este rubro" valor={delRubro.length} />
        <Stat icono={FileText} label="Asignaturas cubiertas" valor={totalAsig} />
        <Stat icono={AlertTriangle} label="Por revisar" valor={pendientes} />
      </div>

      {cola && (
        <Card className="p-4 space-y-2" data-formulario-abierto>
          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-1.5 font-semibold">
              <Loader2 size={14} className="animate-spin"/>Procesando {cola.hechos + 1} de {cola.total}…
            </span>
            <span className="text-slate-500">{Math.round(100 * cola.hechos / cola.total)}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full bg-[#E8871E] transition-all" style={{ width: (100 * cola.hechos / cola.total) + "%" }} />
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            {cola.esperando ? "Pausa breve para respetar el límite de la API…" : cola.actual}
          </p>
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
            Cada programa se lee con IA y se guarda de inmediato. Entre uno y otro se hace una pausa
            corta para no exceder el límite gratuito de Gemini. No cierres esta pestaña.
          </p>
        </Card>
      )}

      {err && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>}

      {resumen && (
        <div className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-3">
          <b>{resumen.ok} programa(s) subidos</b> a {nombreRubro(rubro)} con {resumen.asigs} asignatura(s) detectada(s).
          {resumen.revisar > 0 && <span className="block text-amber-700 mt-1">⚠ {resumen.revisar} asignatura(s) sin número de planeaciones: complétalas con el lápiz.</span>}
          {resumen.cuotaAgotada && (
            <span className="block text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-2">
              <b>Se alcanzó el límite de la API de Gemini.</b> Los PDF quedaron guardados; faltó la
              lectura automática. Espera unos minutos y usa ✨ en cada programa para reintentar.
            </span>
          )}
          {resumen.funcionVieja && (
            <span className="block text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 mt-2">
              <b>La función “extraer” de Supabase no está actualizada.</b> Actualízala en
              Edge Functions → extraer → Deploy y vuelve a subir estos programas.
            </span>
          )}
          {resumen.motivos?.length > 0 && <span className="block text-amber-700 mt-1 text-xs">Detalle: {resumen.motivos.join(" · ")}</span>}
          {resumen.fallidos.length > 0 && <span className="block text-rose-600 mt-1">No se subieron: {resumen.fallidos.join("; ")}</span>}
        </div>
      )}

      <Card className="p-3">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 !pl-8"} placeholder={`Buscar en ${nombreRubro(rubro)}…`} value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </Card>

      {lista.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          Aún no hay programas en {nombreRubro(rubro)}. Selecciona todos los PDF de una vez con el botón de arriba.
        </Card>
      )}

      {lista.map(p => {
        const asigs = asignaturasDe(p);
        return (
          <Card key={p.id} className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex-1 min-w-[200px]">
                <div className="font-bold text-sm">{p.nombre}</div>
                <div className="text-xs text-slate-500">
                  {asigs.length} asignatura(s){!p.archivoGuardado && <span className="text-amber-600"> · sin PDF</span>}
                </div>
              </div>
              <DescargarProgramaBtn programa={p} />
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Reintentar lectura con IA"
                disabled={reintentando === p.id} onClick={() => reintentar(p)}>
                {reintentando === p.id ? <Loader2 size={15} className="animate-spin"/> : <Sparkles size={15}/>}
              </button>
              <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Editar asignaturas"
                onClick={() => abrirEdicion(p)}><Pencil size={15}/></button>
              <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Eliminar"
                onClick={() => eliminar(p)}><Trash2 size={15}/></button>
            </div>
            {asigs.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                ⚠ Sin asignaturas detectadas. Usa ✨ para reintentar la lectura, o el lápiz para agregarlas a mano.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {asigs.map((a, i) => {
                  const sin = a.numPlaneaciones == null || a.numPlaneaciones === "";
                  return (
                    <span key={i} className={`text-xs px-2.5 py-1 rounded-full border ${sin ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-slate-50 border-slate-200 text-slate-700"}`}>
                      {a.nombre} · {sin ? "⚠ sin definir" : nPlaneaciones(a.numPlaneaciones)}
                    </span>
                  );
                })}
              </div>
            )}
          </Card>
        );
      })}

      {editando && (
        <Modal titulo="Editar programa y asignaturas" onClose={() => setEditando(null)} ancho="max-w-3xl">
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Campo label="Nombre del programa">
                <input className={inputCls} value={editando.nombre} onChange={e => setEditando({ ...editando, nombre: e.target.value })} />
              </Campo>
              <Campo label="Rubro">
                <select className={inputCls} value={editando.rubro} onChange={e => setEditando({ ...editando, rubro: e.target.value })}>
                  {RUBROS_PROGRAMA.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
                </select>
              </Campo>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-600">Asignaturas que desarrolla</span>
                <button className="text-xs font-semibold text-indigo-600 hover:underline"
                  onClick={() => setEditando({ ...editando, asignaturas: [...editando.asignaturas, { nombre: "", numPlaneaciones: "", semestre: "" }] })}>
                  + Agregar asignatura
                </button>
              </div>
              <div className="space-y-2">
                {editando.asignaturas.map((a, i) => (
                  <div key={i} className="flex gap-2 items-start">
                    <input className={inputCls + " !mt-0 flex-1"} placeholder="Nombre de la asignatura, UAC o módulo"
                      value={a.nombre} onChange={e => setEditando({ ...editando,
                        asignaturas: editando.asignaturas.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x) })} />
                    <input type="number" min="0" className={inputCls + " !mt-0 !w-28"} placeholder="Planeac."
                      value={a.numPlaneaciones} onChange={e => setEditando({ ...editando,
                        asignaturas: editando.asignaturas.map((x, j) => j === i ? { ...x, numPlaneaciones: e.target.value } : x) })} />
                    <button className="p-2 rounded-lg hover:bg-rose-50 text-rose-500 shrink-0" title="Quitar"
                      onClick={() => setEditando({ ...editando, asignaturas: editando.asignaturas.filter((_, j) => j !== i) })}><Trash2 size={15}/></button>
                  </div>
                ))}
                {editando.asignaturas.length === 0 && <p className="text-xs text-slate-400">Sin asignaturas. Agrega al menos una.</p>}
              </div>
            </div>
            <p className="text-[11px] text-slate-400">
              El nombre debe coincidir con el que aparece en las asignaciones para que el sistema
              los relacione. Las asignaturas de 1.º y 3.er semestre se buscan en Propósitos; las de
              5.º, en Progresiones.
            </p>
            {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setEditando(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={guardarEdicion}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// Vista del docente: consulta y descarga
function ProgramasDocente({ db }) {
  const [q, setQ] = useState("");
  const [rubro, setRubro] = useState("todos");
  const rubroDe = (p) => p.rubro || "propositos";
  const lista = db.programas
    .filter(p => rubro === "todos" || rubroDe(p) === rubro)
    .filter(p => !q || normTexto(p.nombre).includes(normTexto(q))
      || asignaturasDe(p).some(a => normTexto(a.nombre).includes(normTexto(q))))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Programas de Estudio</h2>
        <p className="text-sm text-slate-500">Repositorio oficial del plantel. Consulta y descarga los programas vigentes.</p>
      </div>

      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {[["todos", "Todos"], ...RUBROS_PROGRAMA.map(([v, n]) => [v, n])].map(([id, txt]) => (
          <button key={id} onClick={() => setRubro(id)}
            className={`px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${rubro === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            {txt}
          </button>
        ))}
      </div>

      <Card className="p-3">
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar programa o asignatura…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </Card>

      {lista.map(p => (
        <Card key={p.id} className="p-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[200px]">
              <div className="font-bold text-sm">{p.nombre}</div>
              <div className="text-xs text-slate-500">
                {nombreRubro(rubroDe(p))} · {asignaturasDe(p).length} asignatura(s)
              </div>
            </div>
            {p.archivoGuardado ? <DescargarProgramaBtn programa={p} texto />
              : <span className="text-xs text-slate-400">PDF no disponible</span>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {asignaturasDe(p).map((a, i) => (
              <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-700">
                {a.nombre}{a.numPlaneaciones != null && a.numPlaneaciones !== "" && ` · ${nPlaneaciones(a.numPlaneaciones)}`}
              </span>
            ))}
          </div>
        </Card>
      ))}
      {lista.length === 0 && <Card className="p-8 text-center text-sm text-slate-400">No hay programas en esta categoría.</Card>}
    </div>
  );
}

/* ================================================================
   DASHBOARD ACADÉMICO (jefe académico y administrador)
   Panorama del cumplimiento de planeaciones, planes e informes.
   ================================================================ */

/* ================================================================
   AVANCE DETALLADO POR DOCENTE
   ----------------------------------------------------------------
   Para cada docente, cuánto lleva de cada tipo de entrega. Un tipo
   solo aparece si le corresponde: a quien no es tutor no se le pide
   ficha de identificación, y mostrarle "0 de 0" sería ruido.

   Al tocar un docente se abre el detalle por actividad, que es
   donde se ve exactamente qué falta.
   ================================================================ */

const TIPOS_SEGUIMIENTO = ["planeacion", "plan", "informe", "ficha"];

const colorAvance = (pct) =>
  pct >= 100 ? "#059669" : pct >= 60 ? "#E8871E" : pct > 0 ? "#eab308" : "#e11d48";

/* Barra de avance con su cifra al lado */
const BarraAvance = ({ pct, ancho = "w-full" }) => (
  <span className={`inline-block h-2 rounded-full bg-slate-200 overflow-hidden ${ancho}`}>
    <span className="block h-full rounded-full transition-all"
      style={{ width: `${Math.min(pct, 100)}%`, background: colorAvance(pct) }} />
  </span>
);

function AvanceDetallado({ db, filas, ciclo, periodo, irA }) {
  const [q, setQ] = useState("");
  const [soloRezago, setSoloRezago] = useState(false);
  const [abierto, setAbierto] = useState(null);

  /* Por docente: cuánto lleva de cada tipo, contando solo los tipos
     que de verdad le tocan. */
  const detalle = useMemo(() => filas.map(f => {
    const tipos = TIPOS_SEGUIMIENTO.map(t => {
      let req = 0, ent = 0;
      f.encargos.forEach(e => {
        const n = e.requisitos[t];
        if (n === undefined || n === null || !n) return;
        req += n;
        ent += Math.min(entregasDe(db, f.asig.docenteId, ciclo, e.clave, t, periodo).length, n);
      });
      return { tipo: t, nombre: PLURAL_TIPO_ENTREGA[t], req, ent,
        pct: req ? Math.round(100 * ent / req) : 0 };
    }).filter(x => x.req > 0);          // lo que no le toca, no se muestra

    /* El detalle por actividad: qué pide cada encargo y qué lleva */
    const actividades = f.encargos.map(e => {
      const partes = TIPOS_SEGUIMIENTO.map(t => {
        const n = e.requisitos[t];
        if (n === undefined || n === null || !n) return null;
        const ent = Math.min(entregasDe(db, f.asig.docenteId, ciclo, e.clave, t, periodo).length, n);
        return { tipo: t, nombre: NOMBRE_TIPO_ENTREGA[t], req: n, ent,
          pct: Math.round(100 * ent / n) };
      }).filter(Boolean);
      const req = partes.reduce((s, x) => s + x.req, 0);
      const ent = partes.reduce((s, x) => s + x.ent, 0);
      return { ...e, partes, req, ent, pct: req ? Math.round(100 * ent / req) : 0 };
    }).filter(a => a.partes.length > 0)
      .sort((a, b) => a.pct - b.pct);

    return { ...f, tipos, actividades,
      captura: !!capturaDe(db, f.asig.docenteId, ciclo, periodo) };
  }), [filas, db, ciclo, periodo]);

  const visibles = detalle
    .filter(f => !soloRezago || f.av.pct < 100)
    .filter(f => {
      const t = q.trim().toLowerCase();
      return !t || (f.asig.nombreExtraido || "").toLowerCase().includes(t);
    });

  const exportar = () => {
    const fs = [["Docente", "Ciclo", "Semestre", "Tipo de entrega",
      "Requeridas", "Entregadas", "Pendientes", "% de avance"]];
    detalle.forEach(f => {
      f.tipos.forEach(t => fs.push([f.asig.nombreExtraido, ciclo, nombrePeriodo(periodo),
        t.nombre, t.req, t.ent, Math.max(t.req - t.ent, 0), t.pct + "%"]));
      fs.push([f.asig.nombreExtraido, ciclo, nombrePeriodo(periodo),
        "Captura de seguimiento", 1, f.captura ? 1 : 0, f.captura ? 0 : 1,
        f.captura ? "100%" : "0%"]);
    });
    descargarCSV(`avance_por_tipo_${ciclo}_${periodo}`, fs);
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="font-bold text-sm">Avance detallado por docente</h3>
        <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar} disabled={!detalle.length}>
          <Download size={13} />Exportar
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[160px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 !pl-9"} placeholder="Buscar docente…"
            value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <button onClick={() => setSoloRezago(v => !v)}
          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${
            soloRezago ? "bg-[#1a2340] text-white border-[#1a2340]"
                       : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
          Solo con pendientes
        </button>
      </div>

      {visibles.length === 0 ? (
        <p className="text-sm text-slate-400 py-8 text-center">
          {q ? "Ningún docente coincide con la búsqueda."
             : soloRezago ? "Todos los docentes están al corriente."
             : "No hay asignaciones en este periodo."}
        </p>
      ) : (
        <div className="max-h-[36rem] overflow-y-auto -mx-1 px-1">
          {visibles.map(f => {
            const abre = abierto === f.asig.id;
            return (
              <div key={f.asig.id} className="border-b border-slate-100 last:border-0 py-2.5">
                <button className="w-full text-left" onClick={() => setAbierto(abre ? null : f.asig.id)}>
                  <div className="flex items-center gap-3">
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-semibold break-words">
                        {f.asig.nombreExtraido || "Sin nombre"}
                      </span>
                      <span className="block text-xs text-slate-400">
                        {f.encargos.length} actividad(es)
                        {f.asig.totalHoras ? ` · ${f.asig.totalHoras} h` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 w-24 hidden sm:block"><BarraAvance pct={f.av.pct} /></span>
                    <span className="shrink-0 text-sm font-bold w-12 text-right"
                      style={{ color: colorAvance(f.av.pct) }}>{f.av.pct}%</span>
                    <ChevronRight size={15}
                      className={`shrink-0 text-slate-300 transition-transform ${abre ? "rotate-90" : ""}`} />
                  </div>

                  {/* Desglose por tipo: solo los que le corresponden */}
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {f.tipos.map(t => (
                      <span key={t.tipo}
                        className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2 py-1 rounded-lg border"
                        style={{ borderColor: colorAvance(t.pct) + "55",
                                 background: colorAvance(t.pct) + "12",
                                 color: colorAvance(t.pct) }}>
                        {t.nombre} {t.ent}/{t.req}
                      </span>
                    ))}
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border"
                      style={{ borderColor: (f.captura ? "#059669" : "#e11d48") + "55",
                               background: (f.captura ? "#059669" : "#e11d48") + "12",
                               color: f.captura ? "#059669" : "#e11d48" }}>
                      {f.captura ? <CheckCircle2 size={11} /> : <AlertTriangle size={11} />}
                      Captura de seguimiento
                    </span>
                  </div>
                </button>

                {/* Detalle por actividad */}
                {abre && (
                  <div className="mt-3 space-y-2 pl-1">
                    {f.actividades.map(a => (
                      <div key={a.clave} className="bg-slate-50 rounded-xl p-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                          <span className="text-xs font-bold break-words">{a.actividad}</span>
                          {a.grupos.length > 0 && (
                            <span className="text-[11px] text-slate-400">{a.grupos.join(", ")}</span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {a.partes.map(p => (
                            <div key={p.tipo} className="flex items-center gap-2">
                              <span className="text-[11px] text-slate-600 flex-1 min-w-0 truncate">{p.nombre}</span>
                              <BarraAvance pct={p.pct} ancho="w-16 sm:w-24" />
                              <span className="text-[11px] font-semibold w-10 text-right"
                                style={{ color: colorAvance(p.pct) }}>{p.ent}/{p.req}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                    {f.asig.docenteId && (
                      <button className="text-xs font-semibold text-indigo-600 hover:underline"
                        onClick={() => irA && irA("docentes", f.asig.docenteId)}>
                        Abrir el expediente de este docente
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-400 mt-3">
        Cada docente solo muestra los tipos de entrega que le corresponden según su
        asignación. La captura de seguimiento se pide una vez por semestre a todos.
      </p>
    </Card>
  );
}

/* ================================================================
   POR DOCENTE (tablero de la administración general)
   ----------------------------------------------------------------
   Una tarjeta por docente con todo su avance de un vistazo:
   capacitación, entregas de su asignación (planeaciones, planes de
   trabajo, informes, fichas de identificación), captura de
   seguimiento, expediente, avisos sin confirmar y permisos.
   Al tocar la tarjeta se abre el detalle completo.

   Solo LEE información; no modifica nada.
   ================================================================ */

// Rango de fechas de un ciclo escolar "2026-2027" → agosto a julio
const rangoCiclo = (ciclo) => {
  const ini = Number(String(ciclo || "").slice(0, 4));
  if (!ini) return null;
  return { desde: `${ini}-08-01`, hasta: `${ini + 1}-07-31` };
};

const iniciales = (nombre = "") =>
  nombre.split(" ").filter(Boolean).map(p => p[0]).slice(0, 2).join("").toUpperCase();

/* Todo lo que se sabe de un docente para un ciclo y semestre */
function resumenDocente(db, d, ciclo, periodo) {
  const h = horasValidadas(db, d.id, ciclo);
  const hPend = horasPendientes(db, d.id, ciclo);
  const meta = metaDe(db, d.id);
  const pctHoras = meta ? Math.round(100 * h / meta) : 0;
  const asig = asignacionDe(db, d.id, ciclo, periodo);
  let av = null, tipos = [], actividades = [], captura = null;
  if (asig) {
    av = avanceDe(db, asig);
    const encargos = encargosDe(db, asig);
    tipos = TIPOS_SEGUIMIENTO.map(t => {
      let req = 0, ent = 0;
      encargos.forEach(e => {
        const n = e.requisitos[t];
        if (!n) return;
        req += n;
        ent += Math.min(entregasDe(db, d.id, ciclo, e.clave, t, periodo).length, n);
      });
      return { tipo: t, nombre: PLURAL_TIPO_ENTREGA[t], req, ent, pct: req ? Math.round(100 * ent / req) : 0 };
    }).filter(x => x.req > 0);
    actividades = encargos.map(e => {
      const partes = TIPOS_SEGUIMIENTO.map(t => {
        const n = e.requisitos[t];
        if (!n) return null;
        const lista = entregasDe(db, d.id, ciclo, e.clave, t, periodo);
        return { tipo: t, nombre: NOMBRE_TIPO_ENTREGA[t], req: n, ent: Math.min(lista.length, n), lista };
      }).filter(Boolean);
      return { ...e, partes };
    }).filter(a => a.partes.length > 0);
    captura = capturaDe(db, d.id, ciclo, periodo);
  }
  const exp = completitudExpediente(db, d.id);
  const avisos = avisosPendientes(db, d);
  const sem = semaforoDe(db, pctHoras);
  return { d, h, hPend, meta, pctHoras, sem, asig, av, tipos, actividades, captura, exp, avisos };
}

function PorDocente({ db, irA }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const [periodo, setPeriodo] = useState(periodoDeFecha());
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState("nombre");
  const [abierto, setAbierto] = useState(null);
  const [permisos, setPermisos] = useState(null);   // null = cargando

  /* Permisos del personal en el ciclo. Viven en su propia tabla (no en
     el "db"), así que se consultan aquí. Si la tabla no existe o no
     hay acceso, simplemente no se muestran. */
  useEffect(() => {
    const r = rangoCiclo(ciclo);
    if (!r) { setPermisos([]); return; }
    let vivo = true;
    setPermisos(null);
    supabase.from("permisos_personal").select("*")
      .gte("fecha", r.desde).lte("fecha", r.hasta).order("fecha", { ascending: false })
      .then(({ data, error }) => { if (vivo) setPermisos(error ? [] : (data || [])); });
    return () => { vivo = false; };
  }, [ciclo]);

  const docentes = db.users.filter(u => u.rol === "docente" && u.activo);
  const resumenes = useMemo(
    () => docentes.map(d => resumenDocente(db, d, ciclo, periodo)),
    [db, ciclo, periodo]); // eslint-disable-line react-hooks/exhaustive-deps

  const permisosDe = (id) => (permisos || []).filter(p => p.usuario_id === id);

  const visibles = resumenes
    .filter(r => {
      const t = normTexto(q);
      return !t || normTexto(r.d.nombre).includes(t) || normTexto(r.d.area || "").includes(t);
    })
    .sort((a, b) => {
      if (orden === "entregas") return (a.av ? a.av.pct : 101) - (b.av ? b.av.pct : 101);
      if (orden === "horas") return a.pctHoras - b.pctHoras;
      return a.d.nombre.localeCompare(b.d.nombre);
    });

  const actual = abierto ? resumenes.find(r => r.d.id === abierto) : null;

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600">Ciclo</span>
            <select className={inputCls + " !w-36"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
              {ciclosDisponibles(db).map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600">Semestre (entregas)</span>
            <select className={inputCls + " !w-44"} value={periodo} onChange={e => setPeriodo(e.target.value)}>
              {PERIODOS.map(([id, txt]) => <option key={id} value={id}>{txt}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600">Ordenar por</span>
            <select className={inputCls + " !w-48"} value={orden} onChange={e => setOrden(e.target.value)}>
              <option value="nombre">Nombre</option>
              <option value="entregas">Menor avance de entregas</option>
              <option value="horas">Menor avance de capacitación</option>
            </select>
          </label>
          <div className="relative flex-1 min-w-[180px]">
            <Search size={14} className="absolute left-3 top-[calc(50%+2px)] -translate-y-1/2 text-slate-400" />
            <input className={inputCls + " !pl-9"} placeholder="Buscar docente o área…"
              value={q} onChange={e => setQ(e.target.value)} />
          </div>
        </div>
      </Card>

      {visibles.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          {q ? "Ningún docente coincide con la búsqueda." : "No hay docentes activos."}
        </Card>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibles.map(r => (
            <TarjetaDocente key={r.d.id} r={r} permisos={permisos === null ? null : permisosDe(r.d.id)}
              onAbrir={() => setAbierto(r.d.id)} />
          ))}
        </div>
      )}

      {actual && (
        <DetalleDocente db={db} r={actual} ciclo={ciclo} periodo={periodo}
          permisos={permisos === null ? null : permisosDe(actual.d.id)}
          irA={irA} onClose={() => setAbierto(null)} />
      )}
    </div>
  );
}

/* Píldora de avance: "Planeaciones 3/8" con el color según el avance */
const Pildora = ({ pct, children }) => (
  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg border"
    style={{ borderColor: colorAvance(pct) + "55", background: colorAvance(pct) + "12", color: colorAvance(pct) }}>
    {children}
  </span>
);

function TarjetaDocente({ r, permisos, onAbrir }) {
  const colorHoras = SEM_COLORS[r.sem];
  return (
    <button onClick={onAbrir}
      className="w-full flex flex-col justify-start text-left bg-white rounded-2xl border border-slate-200 shadow-sm p-4 hover:border-[#1a2340]/40 hover:shadow transition min-w-0">
      <div className="w-full flex items-center gap-3 min-w-0">
        <span className="w-10 h-10 rounded-xl bg-[#1a2340] text-white flex items-center justify-center text-sm font-bold shrink-0">
          {iniciales(r.d.nombre)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold leading-tight break-words">{r.d.nombre}</span>
          <span className="block text-xs text-slate-400 truncate">{r.d.area || "Sin área"}</span>
        </span>
        <ChevronRight size={16} className="text-slate-300 shrink-0" />
      </div>

      {/* Capacitación */}
      <div className="w-full mt-3">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-slate-600">Capacitación</span>
          <span className="font-bold" style={{ color: colorHoras }}>{r.h}/{r.meta} h</span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 overflow-hidden mt-1">
          <div className="h-full rounded-full" style={{ width: Math.min(r.pctHoras, 100) + "%", background: colorHoras }} />
        </div>
        {r.hPend > 0 && <div className="text-[11px] text-amber-600 mt-0.5">{r.hPend} h por validar</div>}
      </div>

      {/* Entregas */}
      <div className="w-full mt-3">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-slate-600">Entregas del semestre</span>
          {r.av
            ? <span className="font-bold" style={{ color: colorAvance(r.av.pct) }}>{r.av.pct}%</span>
            : <span className="text-slate-400">Sin asignación</span>}
        </div>
        {r.av && (
          <>
            <div className="mt-1"><BarraAvance pct={r.av.pct} /></div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {r.tipos.map(t => <Pildora key={t.tipo} pct={t.pct}>{t.nombre} {t.ent}/{t.req}</Pildora>)}
              <Pildora pct={r.captura ? 100 : 0}>
                {r.captura ? <CheckCircle2 size={10} /> : <AlertTriangle size={10} />} Captura
              </Pildora>
            </div>
          </>
        )}
      </div>

      {/* Indicadores */}
      <div className="w-full mt-auto pt-3"><div className="grid grid-cols-3 gap-1.5 pt-3 border-t border-slate-100 text-center">
        <div>
          <div className="text-sm font-bold" style={{ color: colorAvance(r.exp.pct) }}>{r.exp.pct}%</div>
          <div className="text-[10px] text-slate-400 leading-tight">Expediente</div>
        </div>
        <div>
          <div className={`text-sm font-bold ${r.avisos.length ? "text-rose-600" : "text-emerald-600"}`}>{r.avisos.length}</div>
          <div className="text-[10px] text-slate-400 leading-tight">Avisos sin confirmar</div>
        </div>
        <div>
          <div className="text-sm font-bold text-slate-700">{permisos === null ? "…" : permisos.length}</div>
          <div className="text-[10px] text-slate-400 leading-tight">Permisos del ciclo</div>
        </div>
      </div></div>
    </button>
  );
}

/* Resumen del checador del docente en el ciclo */
function ChecadorDocente({ docenteId, ciclo }) {
  const [res, setRes] = useState(undefined);   // undefined = cargando, null = sin datos/acceso
  useEffect(() => {
    const r = rangoCiclo(ciclo);
    if (!r) { setRes(null); return; }
    let vivo = true;
    setRes(undefined);
    supabase.from("checadas").select("fecha, entrada, salida, segundos, nota")
      .eq("usuario_id", docenteId).gte("fecha", r.desde).lte("fecha", r.hasta)
      .order("fecha", { ascending: false }).limit(1000)
      .then(({ data, error }) => {
        if (!vivo) return;
        if (error || !data || !data.length) { setRes(null); return; }
        const asistio = data.filter(c => c.entrada || c.salida);
        setRes({
          dias: data.length,
          asistio: asistio.length,
          faltas: data.filter(c => !c.entrada && !c.salida).length,
          unaChecada: data.filter(c => c.nota === "Missed Punch" || (!!c.entrada !== !!c.salida)).length,
          tardias: data.filter(c => c.nota === "Late In").length,
          horas: Math.round(data.reduce((s, c) => s + (Number(c.segundos) || 0), 0) / 360) / 10,
          ultima: data[0]?.fecha,
        });
      });
    return () => { vivo = false; };
  }, [docenteId, ciclo]);

  if (res === undefined) return <p className="text-sm text-slate-400"><Loader2 size={14} className="animate-spin inline mr-1" />Consultando el checador…</p>;
  if (res === null) return <p className="text-sm text-slate-400">Sin registros del checador en este ciclo (o la persona aún no está vinculada a su número de reloj).</p>;
  return (
    <div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {[
          ["Días con registro", res.asistio, "text-slate-800"],
          ["Días sin checar", res.faltas, res.faltas ? "text-rose-600" : "text-emerald-600"],
          ["Falta una checada", res.unaChecada, res.unaChecada ? "text-amber-600" : "text-emerald-600"],
          ["Entradas tardías", res.tardias, res.tardias ? "text-amber-600" : "text-emerald-600"],
          ["Horas trabajadas", res.horas, "text-slate-800"],
        ].map(([t, v, c]) => (
          <div key={t} className="bg-slate-50 rounded-xl p-2.5 text-center">
            <div className={`text-lg font-bold ${c}`}>{v}</div>
            <div className="text-[11px] text-slate-500 leading-tight">{t}</div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-slate-400 mt-1.5">
        Según las semanas cargadas del checador; último día cargado: {fmtFecha(res.ultima)}.
        Los permisos se registran aparte, más abajo.
      </p>
    </div>
  );
}

const Seccion2 = ({ titulo, icono: Ic, children, extra }) => (
  <section className="border border-slate-200 rounded-2xl p-4">
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
      <h4 className="font-bold text-sm flex items-center gap-2"><Ic size={15} className="text-slate-500" />{titulo}</h4>
      {extra}
    </div>
    {children}
  </section>
);

function DetalleDocente({ db, r, ciclo, periodo, permisos, irA, onClose }) {
  const d = r.d;
  const certs = db.certs.filter(c => c.docenteId === d.id && (ciclo === "historico" || c.ciclo === ciclo));
  const colorHoras = SEM_COLORS[r.sem];
  const ir = (p, ctx) => { onClose(); irA && irA(p, ctx); };

  return (
    <Modal titulo={d.nombre} onClose={onClose} ancho="max-w-4xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-500">
          <span>{d.area || "Sin área"}</span>
          {d.asignaturas && <span>· {d.asignaturas}</span>}
          <span>· {d.email}</span>
          <span className="ml-auto text-xs bg-slate-100 rounded-lg px-2 py-1">
            Ciclo {ciclo} · {nombrePeriodo(periodo)}
          </span>
        </div>

        {/* Números principales */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-slate-50 rounded-xl p-3 text-center">
            <div className="text-xl font-bold" style={{ color: colorHoras }}>{r.h}/{r.meta}</div>
            <div className="text-[11px] text-slate-500">Horas de capacitación</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 text-center">
            <div className="text-xl font-bold" style={{ color: r.av ? colorAvance(r.av.pct) : "#94a3b8" }}>{r.av ? r.av.pct + "%" : "—"}</div>
            <div className="text-[11px] text-slate-500">Entregas del semestre</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 text-center">
            <div className="text-xl font-bold" style={{ color: colorAvance(r.exp.pct) }}>{r.exp.pct}%</div>
            <div className="text-[11px] text-slate-500">Expediente</div>
          </div>
          <div className="bg-slate-50 rounded-xl p-3 text-center">
            <div className={`text-xl font-bold ${r.avisos.length ? "text-rose-600" : "text-emerald-600"}`}>{r.avisos.length}</div>
            <div className="text-[11px] text-slate-500">Avisos sin confirmar</div>
          </div>
        </div>

        {/* Entregas */}
        <Seccion2 titulo="Entregas de su asignación" icono={FolderOpen}
          extra={r.asig && <span className="text-xs text-slate-400">{r.av.entregadas} de {r.av.requeridas} entregadas</span>}>
          {!r.asig ? (
            <p className="text-sm text-slate-400">No tiene asignación registrada para {nombrePeriodo(periodo)} de {ciclo}.</p>
          ) : (
            <div className="space-y-2">
              {r.actividades.map(a => (
                <div key={a.clave} className="bg-slate-50 rounded-xl p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                    <span className="text-xs font-bold break-words">
                      {a.actividad}
                      <span className="ml-1.5 font-normal text-slate-400">· {NOMBRE_TIPO_ENCARGO[a.tipo] || a.tipo}</span>
                    </span>
                    {a.grupos.length > 0 && <span className="text-[11px] text-slate-400">{a.grupos.join(", ")}</span>}
                  </div>
                  <div className="space-y-1">
                    {a.partes.map(p => {
                      const pct = Math.round(100 * p.ent / p.req);
                      return (
                        <div key={p.tipo} className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] text-slate-600 flex-1 min-w-[120px]">{tipoEntrega(p.tipo, p.req)}</span>
                          <span className="flex items-center gap-0.5">
                            {p.lista.map(e => <VerEntregaBtn key={e.id} entrega={e} />)}
                          </span>
                          <BarraAvance pct={pct} ancho="w-16 sm:w-24" />
                          <span className="text-[11px] font-semibold w-10 text-right" style={{ color: colorAvance(pct) }}>{p.ent}/{p.req}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2 text-xs font-semibold"
                style={{ color: r.captura ? "#059669" : "#e11d48" }}>
                {r.captura ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
                Captura de seguimiento institucional: {r.captura ? "entregada" : "pendiente"}
                {r.captura && <VerEntregaBtn entrega={r.captura} />}
              </div>
              {r.av.indeterminado && (
                <p className="text-[11px] text-amber-700">Alguna asignatura no tiene programa de estudio vinculado; sus planeaciones aún no se cuentan.</p>
              )}
              <p className="text-[11px] text-slate-400">El ícono del ojo abre cada documento entregado.</p>
            </div>
          )}
        </Seccion2>

        {/* Capacitación */}
        <Seccion2 titulo="Capacitación docente" icono={Award}
          extra={<span className="text-xs text-slate-400">{r.hPend > 0 ? `${r.hPend} h por validar` : ""}</span>}>
          <div className="flex items-baseline justify-between">
            <span className="text-xl font-bold">{r.h} <span className="text-sm font-medium text-slate-500">/ {r.meta} horas validadas</span></span>
            <span className="font-bold" style={{ color: colorHoras }}>{r.pctHoras}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden mt-1">
            <div className="h-full rounded-full" style={{ width: Math.min(r.pctHoras, 100) + "%", background: colorHoras }} />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {r.h >= r.meta ? "Alcanzó su meta de capacitación del ciclo." : `Le faltan ${r.meta - r.h} horas para su meta.`}
          </p>
          <div className="mt-3"><TablaCursos certs={certs} db={db} /></div>
        </Seccion2>

        {/* Asistencia y permisos */}
        <Seccion2 titulo="Asistencia del checador" icono={Clock}>
          <ChecadorDocente docenteId={d.id} ciclo={ciclo} />
        </Seccion2>

        <Seccion2 titulo="Permisos" icono={FileText}
          extra={permisos && <span className="text-xs text-slate-400">{permisos.length} en el ciclo</span>}>
          {permisos === null ? (
            <p className="text-sm text-slate-400"><Loader2 size={14} className="animate-spin inline mr-1" />Cargando…</p>
          ) : permisos.length === 0 ? (
            <p className="text-sm text-slate-400">Sin permisos registrados en este ciclo.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {permisos.map(p => (
                <div key={p.id} className="py-2 flex flex-wrap gap-x-3 gap-y-0.5 text-sm">
                  <span className="font-semibold w-28 shrink-0">{fmtFecha(p.fecha)}</span>
                  <span className="flex-1 min-w-[160px] break-words">{textoPermiso(p) || "Sin motivo"}
                    {p.observaciones && <span className="block text-xs text-slate-400">{p.observaciones}</span>}
                  </span>
                  {p.archivo_guardado && <span className="text-xs text-slate-400 flex items-center gap-1"><Paperclip size={12} />Con documento</span>}
                </div>
              ))}
            </div>
          )}
        </Seccion2>

        {/* Avisos y expediente */}
        <div className="grid md:grid-cols-2 gap-4">
          <Seccion2 titulo="Avisos sin confirmar" icono={Megaphone}>
            {r.avisos.length === 0
              ? <p className="text-sm text-emerald-600 flex items-center gap-1.5"><CheckCircle2 size={14} />Ha confirmado todos los avisos.</p>
              : <ul className="space-y-1">{r.avisos.map(a => (
                  <li key={a.id} className="text-sm flex items-start gap-1.5">
                    <AlertTriangle size={13} className={`mt-0.5 shrink-0 ${avisoVencido(a) ? "text-rose-600" : "text-amber-500"}`} />
                    <span className="min-w-0 break-words">{a.titulo}
                      {a.fechaLimite && <span className={`ml-1 text-xs ${avisoVencido(a) ? "text-rose-600" : "text-slate-400"}`}>· límite {fmtFecha(a.fechaLimite)}</span>}
                    </span>
                  </li>))}</ul>}
          </Seccion2>
          <Seccion2 titulo="Expediente académico" icono={GraduationCap}>
            <ul className="space-y-1">
              {r.exp.partes.map(p => (
                <li key={p.nombre} className="text-sm flex items-center gap-1.5">
                  {p.ok ? <CheckCircle2 size={14} className="text-emerald-600" />
                        : <XCircle size={14} className={p.cuenta ? "text-rose-500" : "text-slate-300"} />}
                  <span className={p.cuenta ? "" : "text-slate-500"}>{p.nombre}</span>
                  {!p.cuenta && <span className="text-[10px] text-slate-400">(opcional)</span>}
                </li>
              ))}
            </ul>
          </Seccion2>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button className={btnPrim} onClick={() => ir("docentes", d.id)}><User size={14} />Abrir expediente completo</button>
          <button className={btnSec} onClick={() => ir("asignaciones")}><FolderOpen size={14} />Ir a Asignaciones</button>
        </div>
      </div>
    </Modal>
  );
}

function DashboardAcademico({ db, irA, compacto = false }) {
  const [cicloSel, setCicloSel] = useState(db.config.cicloActual);
  const [periodoSel, setPeriodoSel] = useState(periodoDeFecha());
  const delCiclo = db.asignaciones.filter(a => a.ciclo === cicloSel && (a.periodo || "ago-ene") === periodoSel);

  const filas = delCiclo.map(a => {
    const av = avanceDe(db, a);
    const encargos = encargosDe(db, a);
    return { asig: a, av, encargos,
      sinPrograma: encargos.filter(e => e.tipo === "asignatura" && (!e.programa || e.requisitos.planeacion === null)).length };
  }).sort((x, y) => x.av.pct - y.av.pct);

  const totReq = filas.reduce((s, f) => s + f.av.requeridas, 0);
  const totEnt = filas.reduce((s, f) => s + f.av.entregadas, 0);
  const pctGlobal = totReq ? Math.round(100 * totEnt / totReq) : 0;
  const alCien = filas.filter(f => f.av.requeridas > 0 && f.av.entregadas >= f.av.requeridas).length;
  const sinVinculo = delCiclo.filter(a => !a.docenteId).length;
  const conPendPrograma = filas.filter(f => f.sinPrograma > 0).length;

  /* Reparto por tipo de entrega: muestra dónde está el rezago
     (planeaciones, planes de trabajo o informes). */
  const porTipo = ["planeacion", "plan", "informe", "ficha"].map(t => {
    let req = 0, ent = 0;
    filas.forEach(f => f.encargos.forEach(e => {
      const n = e.requisitos[t];
      if (n === null || !n) return;
      req += n;
      ent += Math.min(entregasDe(db, f.asig.docenteId, cicloSel, e.clave, t, periodoSel).length, n);
    }));
    return { nombre: PLURAL_TIPO_ENTREGA[t], requeridas: req, entregadas: ent,
      pendientes: Math.max(req - ent, 0), pct: req ? Math.round(100 * ent / req) : 0 };
  }).filter(x => x.requeridas > 0);

  // Cuántos docentes hay en cada tramo de cumplimiento
  const tramos = [
    { nombre: "Completo (100%)", color: "#059669", n: filas.filter(f => f.av.pct >= 100).length },
    { nombre: "Avanzado (60–99%)", color: "#E8871E", n: filas.filter(f => f.av.pct >= 60 && f.av.pct < 100).length },
    { nombre: "Inicial (1–59%)", color: "#eab308", n: filas.filter(f => f.av.pct > 0 && f.av.pct < 60).length },
    { nombre: "Sin entregas", color: "#e11d48", n: filas.filter(f => f.av.pct === 0).length },
  ].filter(t => t.n > 0);

  // Reparto de la carga por tipo de actividad
  const porActividad = [
    { nombre: "Frente a grupo", color: "#1a2340", n: 0 },
    { nombre: "Módulos", color: "#E8871E", n: 0 },
    { nombre: "BAETAM", color: "#0ea5e9", n: 0 },
    { nombre: "Comisiones", color: "#64748b", n: 0 },
  ];
  filas.forEach(f => f.encargos.forEach(e => {
    if (e.tipo === "asignatura") porActividad[0].n++;
    else if (e.tipo === "modulo") porActividad[1].n++;
    else if (e.tipo === "baetam") porActividad[2].n++;
    else porActividad[3].n++;
  }));

  const exportarResumen = () => {
    const fs = [["Lugar", "Docente", "Ciclo", "Semestre", "Actividades", "Horas", "Entregas requeridas", "Entregas recibidas", "% de avance", "Requisitos por definir"]];
    [...filas].sort((a, b) => b.av.pct - a.av.pct).forEach((f, i) => fs.push([
      i + 1, f.asig.nombreExtraido, cicloSel, nombrePeriodo(periodoSel), f.encargos.length,
      f.asig.totalHoras ?? "", f.av.requeridas, f.av.entregadas, f.av.pct + "%",
      f.sinPrograma > 0 ? `${f.sinPrograma} asignatura(s) sin programa` : "",
    ]));
    descargarCSV(`cumplimiento_planeaciones_${cicloSel}_${periodoSel}`, fs);
  };

  const exportarDetalle = () => {
    const fs = [["Docente", "Ciclo", "Semestre", "Actividad", "Tipo", "Grupos", "Horas", "Tipo de entrega", "Requeridas", "Recibidas", "Archivos recibidos"]];
    filas.forEach(f => f.encargos.forEach(e => {
      [["planeacion", e.requisitos.planeacion], ["plan", e.requisitos.plan],
       ["informe", e.requisitos.informe], ["ficha", e.requisitos.ficha]]
        .filter(([, n]) => n === null || n > 0)
        .forEach(([t, n]) => {
          const ent = f.asig.docenteId ? entregasDe(db, f.asig.docenteId, cicloSel, e.clave, t, periodoSel) : [];
          fs.push([f.asig.nombreExtraido, cicloSel, nombrePeriodo(periodoSel), e.actividad,
            NOMBRE_TIPO_ENCARGO[e.tipo] || e.tipo,
            [...new Set(e.grupos)].join(" "), e.horas,
            NOMBRE_TIPO_ENTREGA[t], n === null ? "Por definir" : n, ent.length,
            ent.map(x => x.titulo).join(" | ")]);
        });
    }));
    descargarCSV(`detalle_entregas_${cicloSel}_${periodoSel}`, fs);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={compacto ? "text-lg font-bold" : "text-xl font-bold"} style={{fontFamily:"'Archivo', sans-serif"}}>
            Cumplimiento de planeaciones
          </h2>
          <p className="text-sm text-slate-500">Avance de planeaciones, planes de trabajo e informes.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className={inputCls + " !mt-0 !w-auto"} value={cicloSel} onChange={e => setCicloSel(e.target.value)}>
            {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={periodoSel} onChange={e => setPeriodoSel(e.target.value)}>
            {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat icono={Users} label="Docentes con asignación" valor={delCiclo.length} />
        <Stat icono={FileCheck} label="Entregas recibidas" valor={`${totEnt}/${totReq}`} />
        <Stat icono={TrendingUp} label="Avance global" valor={pctGlobal + "%"} />
        <Stat icono={Award} label="Docentes al 100%" valor={alCien} />
      </div>

      {(sinVinculo > 0 || conPendPrograma > 0) && (
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1">
          {sinVinculo > 0 && <p>⚠ <b>{sinVinculo}</b> {sinVinculo === 1 ? "asignación" : "asignaciones"} sin cuenta vinculada: esos docentes no pueden ver ni subir sus entregas. Corrígelo en <button className="underline font-semibold" onClick={() => irA("asignaciones")}>Asignaciones</button>.</p>}
          {conPendPrograma > 0 && <p>⚠ <b>{conPendPrograma}</b> docente(s) con asignaturas sin programa en el repositorio: su requisito no se puede calcular. Súbelos en <button className="underline font-semibold" onClick={() => irA("programas")}>Programas de Estudio</button>.</p>}
        </div>
      )}

      {filas.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          No hay asignaciones cargadas en {nombrePeriodo(periodoSel)} del ciclo {cicloSel}.
        </Card>
      ) : (
        <>
          <div className="grid lg:grid-cols-2 gap-4">
            {porTipo.length > 0 && (
              <Card className="p-4">
                <h3 className="font-bold text-sm mb-3">Avance por tipo de entrega</h3>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={porTipo} margin={{ top: 22, right: 8, left: -18, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                    {/* Todos los nombres visibles; en pantallas angostas se parten en renglones */}
                    <XAxis dataKey="nombre" interval={0} height={44} tick={<TickRenglones />} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip content={<TooltipAvance recibidoTxt="Recibidas" />} />
                    <Legend formatter={leyendaAvance("Recibidas")} wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="entregadas" stackId="a" fill="#059669" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="pendientes" stackId="a" fill="#e2e8f0" radius={[6, 6, 0, 0]}>
                      {/* Porcentaje de avance sobre cada barra */}
                      <LabelList dataKey="pendientes" content={({ x, y, width, index }) => {
                        const t = porTipo[index]; if (!t) return null;
                        const total = (t.entregadas || 0) + (t.pendientes || 0);
                        const pct = total ? Math.round((t.entregadas / total) * 100) : 0;
                        return <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={700}
                          fill={pct === 100 ? "#059669" : "#334155"}>{pct}%</text>;
                      }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}

            <Card className="p-4">
              <h3 className="font-bold text-sm mb-3">Docentes por nivel de cumplimiento</h3>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={tramos} dataKey="n" nameKey="nombre" cx="50%" cy="50%" outerRadius={78} label={({ n }) => n}>
                    {tramos.map((t, i) => <Cell key={i} fill={t.color} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [`${v} docente(s)`, n]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </Card>
          </div>

          <AvanceDetallado db={db} filas={filas} ciclo={cicloSel}
            periodo={periodoSel} irA={irA} />

          <div className="grid lg:grid-cols-2 gap-4">
            <Card className="p-4">
              <h3 className="font-bold text-sm mb-3">Reparto de la carga académica</h3>
              <ResponsiveContainer width="100%" height={240}>
                <PieChart margin={{ top: 22, right: 10, bottom: 6, left: 10 }}>
                  <Pie data={porActividad.filter(a => a.n > 0)} dataKey="n" nameKey="nombre" cx="50%" cy="50%"
                    innerRadius={45} outerRadius={72} label={({ n }) => n}>
                    {porActividad.filter(a => a.n > 0).map((a, i) => <Cell key={i} fill={a.color} />)}
                  </Pie>
                  <Tooltip formatter={(v, n) => [`${v} encargo(s)`, n]} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </Card>

            <Card className="p-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-sm">Reportes</h3>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Descarga el cumplimiento de {nombrePeriodo(periodoSel)} en formato Excel.
              </p>
              <div className="space-y-2">
                <button className={btnSec + " w-full justify-start"} onClick={exportarResumen}>
                  <Download size={14}/>Resumen por docente
                </button>
                <button className={btnSec + " w-full justify-start"} onClick={exportarDetalle}>
                  <Download size={14}/>Detalle por actividad y entrega
                </button>
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500 space-y-1">
                <div className="flex justify-between"><span>Con rezago (menos del 60%)</span><b>{filas.filter(f => f.av.pct < 60).length}</b></div>
                <div className="flex justify-between"><span>Entregas pendientes</span><b>{Math.max(totReq - totEnt, 0)}</b></div>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

/* ================================================================
   ASIGNACIONES (jefe académico y administrador)
   ================================================================ */

function Asignaciones({ db, user, mutar, irAPanel }) {
  const [fase, setFase] = useState("lista"); // lista | subiendo | ia | revisar
  const [progreso, setProgreso] = useState(0);
  const [extraidos, setExtraidos] = useState(null); // [{nombre, items, total_horas, docenteId}]
  const [loteArchivo, setLoteArchivo] = useState(null);
  const [cicloSel, setCicloSel] = useState(db.config.cicloActual);
  const [periodoSel, setPeriodoSel] = useState(periodoDeFecha());
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [detalle, setDetalle] = useState(null); // asignación abierta
  const [ultimoIntento, setUltimoIntento] = useState(null); // para reintentar sin volver a elegir archivo

  const docentes = db.users.filter(u => u.rol === "docente" && u.activo);
  const delCiclo = db.asignaciones.filter(a => a.ciclo === cicloSel && (a.periodo || "ago-ene") === periodoSel);

  const procesar = async (file) => {
    if (!file) return;
    setErr("");
    const b64 = await leerComoBase64(file);
    if (b64.length > MAX_FILE_B64) { setErr("El PDF supera el límite (~7.5 MB). Divídelo o comprímelo."); return; }
    await procesarB64({ file, b64 });
  };

  const procesarB64 = async ({ file, b64 }) => {
    setErr("");
    setLoteArchivo({ file, b64 });
    setFase("ia"); setProgreso(30);
    const timer = setInterval(() => setProgreso(p => Math.min(p + 4, 92)), 700);
    try {
      const r = await extraerConIA({ base64: b64, mime: file.type || "application/pdf", tipo: "asignaciones" });
      clearInterval(timer); setProgreso(100);
      const lista = (r.docentes || []).map(d => ({
        nombre: d.nombre || "", titulo: d.titulo || "",
        items: (d.items || []).filter(i => i.actividad),
        horario: Array.isArray(d.horario) ? d.horario.filter(h => h && h.hora) : [],
        totalHoras: d.total_horas ?? null,
        docenteId: emparejarDocente(db, d.nombre)?.id || "",
      }));
      if (!lista.length) { setErr("La IA no encontró docentes en el documento. Verifica que sea el PDF de asignaciones."); setFase("lista"); return; }
      setExtraidos(lista); setFase("revisar");
    } catch (e) {
      clearInterval(timer);
      const msg = e.message || "";
      if (/límite de uso|cuota|quota|429|RESOURCE_EXHAUSTED/i.test(msg)) {
        setErr("cuota");
        setUltimoIntento({ file, b64 });
      } else {
        setErr("No se pudo leer el documento: " + msg);
      }
      setFase("lista");
    }
  };

  const confirmar = async () => {
    const sinMatch = extraidos.filter(x => !x.docenteId).length;
    if (sinMatch && !window.confirm(`${sinMatch} docente(s) del PDF no quedaron vinculados a una cuenta y no podrán ver su asignación. ¿Guardar de todos modos?`)) return;
    setGuardando(true); setErr("");
    const aNotificar = [];
    try {
      const loteId = uid();
      await guardarArchivo("asig_" + loteId, loteArchivo.b64, loteArchivo.file.type || "application/pdf", loteArchivo.file.name);
      await mutar(d => {
        for (const x of extraidos) {
          // Si el docente ya tenía asignación en este ciclo, se reemplaza
          d.asignaciones = d.asignaciones.filter(a => !(a.ciclo === cicloSel
            && (a.periodo || "ago-ene") === periodoSel && a.docenteId && a.docenteId === x.docenteId));
          d.asignaciones.push({
            id: uid(), loteId, ciclo: cicloSel, periodo: periodoSel,
            docenteId: x.docenteId || null,
            nombreExtraido: (x.titulo ? x.titulo + " " : "") + x.nombre,
            items: x.items, horario: x.horario || [], totalHoras: x.totalHoras,
            creadoEn: ahora(), creadoPor: user.nombre,
          });
          if (x.docenteId) {
            notificar(d, x.docenteId,
              `📋 Ya está disponible tu asignación del semestre ${nombrePeriodo(periodoSel)} (ciclo ${cicloSel}). Revisa en “Mi asignación” qué planeaciones, planes e informes te corresponden.`);
            aNotificar.push(x.docenteId);
          }
        }
        registrarActividad(d, `Se cargaron asignaciones de ${nombrePeriodo(periodoSel)} del ciclo ${cicloSel} (${extraidos.length} docentes).`);
      });
      if (aNotificar.length) {
        enviarPush({
          destinatarios: aNotificar,
          titulo: "Tu asignación está disponible",
          cuerpo: `Semestre ${nombrePeriodo(periodoSel)} · ciclo ${cicloSel}. Revisa qué debes entregar.`,
          ruta: "mi_asignacion",
        });
      }
      setFase("lista"); setExtraidos(null); setLoteArchivo(null);
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };

  const eliminarAsig = async (a) => {
    if (!window.confirm(`¿Eliminar la asignación de ${a.nombreExtraido}? Las entregas ya subidas se conservan.`)) return;
    await mutar(d => { d.asignaciones = d.asignaciones.filter(x => x.id !== a.id); });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Asignaciones</h2>
          <p className="text-sm text-slate-500">
            Sube el PDF de asignaciones del semestre; la IA extrae cada docente con sus actividades y
            horas, y el sistema calcula qué debe entregar cada quien según los programas de estudio.
          </p>
        </div>
        {fase === "lista" && (
          <div className="flex gap-2">
            <button className={btnSec} onClick={() => irAPanel && irAPanel()}><TrendingUp size={15}/>Panel de cumplimiento</button>
          <label className={btnPrim + " cursor-pointer"}>
            <Upload size={15}/>Subir PDF de asignaciones
            <input type="file" accept=".pdf" className="hidden" onChange={e => { procesar(e.target.files[0]); e.target.value = ""; }} />
          </label>
          </div>
        )}
      </div>

      {err === "cuota" ? (
        <div className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 space-y-2">
          <p className="flex items-start gap-1.5">
            <AlertTriangle size={15} className="mt-0.5 shrink-0"/>
            <span>
              <b>Se alcanzó el límite de uso de la API de Gemini.</b> El nivel gratuito permite unas
              pocas lecturas por minuto. Espera un momento y vuelve a intentarlo; el documento no se
              perdió. Si el aviso se repite todo el día, es la cuota diaria, que se restablece de
              madrugada.
            </span>
          </p>
          {ultimoIntento && (
            <button className={btnSec + " !px-3 !py-1.5"} onClick={() => { setErr(""); procesarB64(ultimoIntento); }}>
              <Sparkles size={13}/>Reintentar con el mismo PDF
            </button>
          )}
        </div>
      ) : err ? (
        <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>
      ) : null}

      {fase === "ia" && (
        <Card className="p-6 text-center space-y-3">
          <Loader2 className="animate-spin mx-auto text-[#E8871E]" size={28} />
          <p className="text-sm font-semibold">La IA está leyendo el documento…</p>
          <p className="text-xs text-slate-500">Extrae cada docente, sus actividades y horas. Con muchos docentes puede tardar un par de minutos.</p>
          <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden max-w-md mx-auto">
            <div className="h-full bg-[#E8871E] transition-all" style={{ width: progreso + "%" }} />
          </div>
        </Card>
      )}

      {fase === "revisar" && extraidos && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Revisa lo extraído · {extraidos.length} docente(s)</h3>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-500">Ciclo:</span>
              <select className={inputCls + " !mt-0 !w-auto"} value={cicloSel} onChange={e => setCicloSel(e.target.value)}>
                {ciclosDisponibles(db).map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="text-slate-500">Semestre:</span>
              <select className={inputCls + " !mt-0 !w-auto"} value={periodoSel} onChange={e => setPeriodoSel(e.target.value)}>
                {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
              </select>
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Se guardarán en <b>{nombrePeriodo(periodoSel)}</b> del ciclo <b>{cicloSel}</b>; si un docente
            ya tenía asignación en ese semestre, se reemplaza. Verifica que cada docente esté
            vinculado a su cuenta: los datos con ⚠ requieren tu atención.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase text-slate-400 border-b border-slate-200">
                <th className="py-2 pr-3">Docente en el PDF</th><th className="py-2 pr-3">Cuenta vinculada</th>
                <th className="py-2 pr-3">Actividades</th><th className="py-2">Horas</th>
              </tr></thead>
              <tbody>
                {extraidos.map((x, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <td className="py-2 pr-3 font-medium">{x.titulo && <span className="text-slate-400">{x.titulo} </span>}{x.nombre}</td>
                    <td className="py-2 pr-3">
                      <select className={inputCls + " !mt-0"} value={x.docenteId}
                        onChange={e => setExtraidos(list => list.map((y, j) => j === i ? { ...y, docenteId: e.target.value } : y))}>
                        <option value="">⚠ Sin vincular</option>
                        {docentes.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                      </select>
                    </td>
                    <td className="py-2 pr-3 text-slate-500">{x.items.length}</td>
                    <td className="py-2 font-semibold">{x.totalHoras ?? "⚠"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2">
            <button className={btnSec} onClick={() => { setFase("lista"); setExtraidos(null); }}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={confirmar}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar asignaciones
            </button>
          </div>
        </Card>
      )}

      {fase === "lista" && (
        <>
          <Card className="p-3 flex flex-wrap gap-2 items-center">
            <span className="text-sm text-slate-500">Ciclo:</span>
            <select className={inputCls + " !mt-0 !w-auto"} value={cicloSel} onChange={e => setCicloSel(e.target.value)}>
              {ciclosDisponibles(db).map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <span className="text-sm text-slate-500">Semestre:</span>
            <select className={inputCls + " !mt-0 !w-auto"} value={periodoSel} onChange={e => setPeriodoSel(e.target.value)}>
              {PERIODOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <span className="text-xs text-slate-400 ml-auto">{nAsignaciones(delCiclo.length)} en este semestre</span>
          </Card>
          {user.rol !== "admin" && delCiclo.length > 0 && (
            <p className="text-[11px] text-slate-400">
              Para corregir una comisión, sus horas o el número de entregas de un docente,
              solicítalo a la administración general.
            </p>
          )}
          <Card className="p-4">
            {delCiclo.length === 0 && <p className="text-sm text-slate-400 py-8 text-center">No hay asignaciones cargadas en este ciclo.</p>}
            {delCiclo.sort((a, b) => a.nombreExtraido.localeCompare(b.nombreExtraido)).map(a => {
              const av = avanceDe(db, a);
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-3 py-3 border-b border-slate-100 last:border-0">
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-sm">{a.nombreExtraido}</span>
                      <VerCapturaBtn db={db} asig={a} />
                    </div>
                    <div className="text-xs text-slate-500">
                      {a.docenteId ? (docentes.find(d => d.id === a.docenteId)?.nombre || "Cuenta desactivada")
                        : <span className="text-amber-600 font-semibold">⚠ Sin cuenta vinculada</span>}
                      {" · "}{(a.items || []).length} actividades · {a.totalHoras ?? "—"} h
                    </div>
                  </div>
                  <div className="text-center min-w-[110px]">
                    <div className="text-xs font-bold">{av.entregadas}/{av.requeridas}{av.indeterminado && " ⚠"}</div>
                    <div className="w-24 h-1.5 rounded-full bg-slate-200 overflow-hidden mx-auto mt-1">
                      <div className={`h-full ${av.pct >= 100 ? "bg-emerald-600" : "bg-[#E8871E]"}`} style={{ width: av.pct + "%" }} />
                    </div>
                  </div>
                  <button className={btnSec + " !px-3 !py-1.5"} onClick={() => setDetalle(a)}>Ver detalle</button>
                  <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Eliminar" onClick={() => eliminarAsig(a)}><Trash2 size={15}/></button>
                </div>
              );
            })}
          </Card>
        </>
      )}

      {detalle && <DetalleAsignacion db={db} asig={detalle} docentes={docentes} mutar={mutar}
        onClose={() => setDetalle(null)} esAdmin={user.rol === "admin"} puedeEditarHorario={esRolAcademico(user.rol)} />}
    </div>
  );
}

function DetalleAsignacion({ db, asig, docentes, mutar, onClose, esAdmin = false, puedeEditarHorario = false }) {
  const encargos = encargosDe(db, asig);
  const [editando, setEditando] = useState(null);
  const [editandoHorario, setEditandoHorario] = useState(false);
  const cambiarVinculo = (id) => mutar(d => {
    const a = d.asignaciones.find(x => x.id === asig.id);
    if (a) a.docenteId = id || null;
  });

  /* Edición manual (solo administración general): cambiar el nombre de la
     actividad o comisión, sus horas, y cuántas entregas corresponden. */
  const abrirEdicion = (e) => setEditando({
    clave: e.clave,
    actividad: e.actividad,
    horas: e.horas,
    planeacion: e.requisitos.planeacion ?? "",
    plan: e.requisitos.plan ?? "",
    informe: e.requisitos.informe ?? "",
    ficha: e.requisitos.ficha ?? "",
    // Solo las tutorías piden ficha de identificación
    esTutoria: e.tipo === "tutoria",
  });

  const guardarEdicion = async () => {
    const ed = editando;
    const nuevaClave = normTexto(ed.actividad);
    if (!nuevaClave) return;
    await mutar(d => {
      const a = d.asignaciones.find(x => x.id === asig.id);
      if (!a) return;

      // 1. Renombrar la actividad en los renglones y repartir las horas
      const renglones = (a.items || []).filter(i => normTexto(i.actividad) === ed.clave);
      if (renglones.length) {
        const nuevasHoras = Number(ed.horas);
        const total = renglones.reduce((s, i) => s + (Number(i.horas) || 0), 0);
        renglones.forEach((i, idx) => {
          i.actividad = ed.actividad;
          if (!isNaN(nuevasHoras)) {
            // Se reparte proporcionalmente; el último absorbe el redondeo
            i.horas = total > 0
              ? (idx === renglones.length - 1
                  ? nuevasHoras - renglones.slice(0, -1).reduce((s, r) => s + Math.round(nuevasHoras * (Number(r.horas) || 0) / total), 0)
                  : Math.round(nuevasHoras * (Number(i.horas) || 0) / total))
              : (idx === 0 ? nuevasHoras : 0);
          }
        });
      }
      a.totalHoras = (a.items || []).reduce((s, i) => s + (Number(i.horas) || 0), 0);

      // 2. Guardar el ajuste de entregas bajo la clave nueva
      a.ajustes = { ...(a.ajustes || {}) };
      if (ed.clave !== nuevaClave) delete a.ajustes[ed.clave];
      a.ajustes[nuevaClave] = {
        planeacion: ed.planeacion === "" ? null : Number(ed.planeacion),
        plan: ed.plan === "" ? null : Number(ed.plan),
        informe: ed.informe === "" ? null : Number(ed.informe),
        ficha: ed.ficha === "" ? null : Number(ed.ficha),
      };

      // 3. Si cambió el nombre, mover las entregas ya subidas a la clave nueva
      //    para que no se pierda el trabajo del docente
      if (ed.clave !== nuevaClave) {
        d.entregas.filter(x => x.docenteId === a.docenteId && x.ciclo === a.ciclo
          && (x.periodo || "ago-ene") === (a.periodo || "ago-ene") && x.encargoClave === ed.clave)
          .forEach(x => { x.encargoClave = nuevaClave; x.actividad = ed.actividad; });
      }

      registrarActividad(d, `Se ajustó la asignación de ${a.nombreExtraido}: “${ed.actividad}”.`);
    });
    setEditando(null);
  };

  const quitarAjuste = async (clave) => {
    await mutar(d => {
      const a = d.asignaciones.find(x => x.id === asig.id);
      if (a && a.ajustes) { delete a.ajustes[clave]; a.ajustes = { ...a.ajustes }; }
    });
  };
  return (
    <Modal titulo={`Asignación · ${asig.nombreExtraido}`} onClose={onClose} ancho="max-w-3xl">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-slate-500">Ciclo {asig.ciclo} · {asig.totalHoras ?? "—"} horas totales</span>
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-slate-500">Cuenta:</span>
            <select className={inputCls + " !mt-0 !w-auto"} value={asig.docenteId || ""} onChange={e => cambiarVinculo(e.target.value)}>
              <option value="">Sin vincular</option>
              {docentes.map(d => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
        </div>

        {puedeEditarHorario && (asig.horario || []).length > 0 && (
          <div className="flex items-center justify-between bg-slate-50 rounded-xl p-3">
            <span className="text-xs text-slate-500">
              La IA extrajo un horario semanal para esta persona. Compáralo contra el PDF original;
              en filas con una sola clase al día es donde con más frecuencia se equivoca de columna.
            </span>
            <button className={btnSec + " !px-3 !py-1.5 shrink-0 ml-3"} onClick={() => setEditandoHorario(true)}>
              <Pencil size={13}/>Corregir horario
            </button>
          </div>
        )}

        {encargos.map(e => {
          const filas = [
            ["planeacion", e.requisitos.planeacion],
            ["plan", e.requisitos.plan],
            ["informe", e.requisitos.informe],
            ["ficha", e.requisitos.ficha],
          ].filter(([, n]) => n === null || n > 0);
          return (
            <Card key={e.clave} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-sm">{e.actividad}</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {NOMBRE_TIPO_ENCARGO[e.tipo] || e.tipo}
                </span>
                {e.grupos.length > 0 && <span className="text-xs text-slate-400">{[...new Set(e.grupos)].join(", ")}</span>}
                {e.ajustado && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                    AJUSTADO A MANO
                  </span>
                )}
                <span className="text-xs text-slate-400 ml-auto">{e.horas} h</span>
                {esAdmin && (
                  <>
                    <button className="p-1 rounded hover:bg-slate-100 text-slate-500" title="Editar actividad, horas y entregas"
                      onClick={() => abrirEdicion(e)}><Pencil size={14}/></button>
                    {e.ajustado && (
                      <button className="p-1 rounded hover:bg-slate-100 text-slate-400" title="Quitar el ajuste manual y volver al cálculo automático"
                        onClick={() => quitarAjuste(e.clave)}><X size={14}/></button>
                    )}
                  </>
                )}
              </div>
              {e.tipo === "asignatura" && !e.programa && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                  ⚠ No hay programa de estudio que coincida con esta asignatura: no se puede calcular cuántas
                  planeaciones corresponden. Súbelo en Programas de Estudio (el nombre debe coincidir).
                </p>
              )}
              {e.programa && <p className="text-[11px] text-slate-400 mt-1">Programa: {e.programa.programa?.nombre} · {e.programa.nombre}</p>}
              <div className="mt-2 space-y-1">
                {filas.map(([t, n]) => {
                  const ent = asig.docenteId ? entregasDe(db, asig.docenteId, asig.ciclo, e.clave, t, asig.periodo || "ago-ene") : [];
                  return (
                    <div key={t} className="flex items-center gap-2 text-sm">
                      <span className="w-32 text-slate-500">{tipoEntrega(t, n)}:</span>
                      <span className={`font-semibold ${n !== null && ent.length >= n ? "text-emerald-700" : ""}`}>
                        {ent.length} de {n === null ? "?" : n}
                      </span>
                      {ent.map(x => <VerEntregaBtn key={x.id} entrega={x} />)}
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}
      </div>

      {editando && (
        <Modal titulo="Editar actividad de la asignación" onClose={() => setEditando(null)}>
          <div className="space-y-3">
            <Campo label="Actividad, comisión o cargo">
              <input className={inputCls} value={editando.actividad}
                onChange={e => setEditando({ ...editando, actividad: e.target.value })} />
            </Campo>
            <Campo label="Horas totales de esta actividad">
              <input type="number" min="0" className={inputCls} value={editando.horas}
                onChange={e => setEditando({ ...editando, horas: e.target.value })} />
            </Campo>
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1">Entregas que debe subir el docente</p>
              <div className="grid grid-cols-3 gap-2">
                <Campo label="Planeaciones">
                  <input type="number" min="0" className={inputCls} value={editando.planeacion}
                    onChange={e => setEditando({ ...editando, planeacion: e.target.value })} />
                </Campo>
                <Campo label="Planes de trabajo">
                  <input type="number" min="0" className={inputCls} value={editando.plan}
                    onChange={e => setEditando({ ...editando, plan: e.target.value })} />
                </Campo>
                <Campo label="Informes">
                  <input type="number" min="0" className={inputCls} value={editando.informe}
                    onChange={e => setEditando({ ...editando, informe: e.target.value })} />
                </Campo>
              </div>
              {(editando.esTutoria || editando.ficha !== "") && (
                <div className="grid grid-cols-3 gap-2 mt-2">
                  <Campo label="Fichas de identificación">
                    <input type="number" min="0" className={inputCls} value={editando.ficha}
                      onChange={e => setEditando({ ...editando, ficha: e.target.value })} />
                  </Campo>
                </div>
              )}
              <p className="text-[11px] text-slate-400 mt-1">
                Puedes poner <b>0</b> para que no se pida ese tipo de entrega. Deja el campo vacío
                para volver al cálculo automático de ese renglón.
              </p>
            </div>
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
              Si cambias el nombre de la actividad, los documentos que el docente ya subió se
              conservan y se mueven a la actividad renombrada.
            </p>
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setEditando(null)}>Cancelar</button>
            <button className={btnPrim} onClick={guardarEdicion}>Guardar cambios</button>
          </div>
        </Modal>
      )}

      {editandoHorario && (
        <EditorHorario asig={asig} mutar={mutar} onClose={() => setEditandoHorario(false)} />
      )}
    </Modal>
  );
}

/* ================================================================
   CORRECCIÓN MANUAL DEL HORARIO
   La IA lee el PDF de asignaciones y a veces confunde la columna de
   una celda, sobre todo en renglones donde solo hay una clase en
   medio de varios días vacíos. Esta pantalla permite corregir esos
   casos directamente, comparando contra el documento original.
   ================================================================ */
function EditorHorario({ asig, mutar, onClose }) {
  const [filas, setFilas] = useState(() =>
    (asig.horario || []).map(f => ({ ...f })));
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");

  const cambiarCelda = (i, dia, valor) => {
    setFilas(prev => prev.map((f, idx) => idx === i ? { ...f, [dia]: valor || null } : f));
  };

  // Mueve el contenido de una celda a otro día de la MISMA fila, para
  // el error más común: la clase quedó en la columna vecina equivocada.
  const moverA = (i, diaOrigen, diaDestino) => {
    setFilas(prev => prev.map((f, idx) => {
      if (idx !== i) return f;
      const valor = f[diaOrigen];
      return { ...f, [diaOrigen]: null, [diaDestino]: valor };
    }));
  };

  const marcarReceso = (i) => {
    setFilas(prev => prev.map((f, idx) => idx === i
      ? { ...f, lunes: "RECESO", martes: "RECESO", miercoles: "RECESO", jueves: "RECESO", viernes: "RECESO" }
      : f));
  };

  const guardar = async () => {
    setGuardando(true);
    await mutar(d => {
      const a = d.asignaciones.find(x => x.id === asig.id);
      if (a) a.horario = filas;
    });
    setGuardando(false);
    setMsg("Horario actualizado.");
    setTimeout(onClose, 700);
  };

  // Filas con una sola clase entre varios días vacíos: donde más se
  // equivoca la lectura automática, así que se resaltan para revisar primero.
  const esSospechosa = (f) => {
    if (/RECESO/i.test(f.hora || "")) return false;
    const llenos = DIAS_SEMANA.filter(([k]) => (f[k] || "").trim()).length;
    return llenos === 1;
  };

  return (
    <Modal titulo={`Corregir horario · ${asig.nombreExtraido}`} onClose={onClose} ancho="max-w-4xl">
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Compara cada renglón contra el documento original. Las filas en ámbar tienen una sola
          clase entre varios días vacíos: son las que con más frecuencia quedan en la columna
          equivocada. Usa las flechas para moverla al día correcto, o edita el texto directamente.
        </p>

        <div className="overflow-x-auto -mx-1">
          <table className="w-full text-xs border-separate" style={{ borderSpacing: "3px" }}>
            <thead>
              <tr>
                <th className="text-left font-semibold text-slate-400 uppercase text-[10px] px-2 py-1 w-24">Hora</th>
                {DIAS_SEMANA.map(([k, n]) => (
                  <th key={k} className="font-semibold text-slate-400 uppercase text-[10px] px-1 py-1">{n.slice(0, 3)}</th>
                ))}
                <th className="w-8"></th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => {
                const receso = /RECESO/i.test(f.hora || "");
                const sospechosa = esSospechosa(f);
                return (
                  <tr key={i} className={sospechosa ? "bg-amber-50" : ""}>
                    <td className="whitespace-nowrap text-[11px] text-slate-500 font-medium px-2 py-1 align-middle">
                      {f.hora} {sospechosa && <span title="Revisar: una sola clase esta fila">⚠</span>}
                    </td>
                    {DIAS_SEMANA.map(([k], di) => (
                      <td key={k} className="px-0.5 py-0.5 align-middle">
                        <input
                          className="w-full text-[11px] px-1.5 py-1.5 rounded-lg border border-slate-200 text-center focus:outline-none focus:ring-2 focus:ring-[#1a2340]/20"
                          value={f[k] || ""}
                          placeholder="—"
                          onChange={e => cambiarCelda(i, k, e.target.value)}
                        />
                        {!receso && di < DIAS_SEMANA.length - 1 && f[k] && (
                          <button type="button" title={`Mover a ${DIAS_SEMANA[di + 1][1]}`}
                            className="text-[9px] text-indigo-500 hover:text-indigo-700 mt-0.5 block mx-auto"
                            onClick={() => moverA(i, k, DIAS_SEMANA[di + 1][0])}>
                            → {DIAS_SEMANA[di + 1][1].slice(0, 3)}
                          </button>
                        )}
                      </td>
                    ))}
                    <td className="align-middle">
                      {!receso && (
                        <button type="button" title="Marcar toda la fila como receso"
                          className="p-1 rounded hover:bg-slate-100 text-slate-400"
                          onClick={() => marcarReceso(i)}>
                          <Clock size={13}/>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <button className={btnSec} onClick={onClose}>Cancelar</button>
        <button className={btnPrim} disabled={guardando} onClick={guardar}>
          {guardando && <Loader2 size={14} className="animate-spin"/>}Guardar horario
        </button>
      </div>
    </Modal>
  );
}

function VerEntregaBtn({ entrega }) {
  const [abriendo, setAbriendo] = useState(false);
  const abrir = async () => {
    setAbriendo(true);
    const f = await leerArchivo("ent_" + entrega.id);
    setAbriendo(false);
    if (!f) return;
    const bytes = atob(f.base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    window.open(URL.createObjectURL(new Blob([arr], { type: f.mime })), "_blank");
  };
  return (
    <button onClick={abrir} title={`${entrega.titulo || "Entrega"} · ${fmtFecha((entrega.fecha || "").slice(0,10))}`}
      className="p-1 rounded hover:bg-slate-100 text-slate-400">
      {abriendo ? <Loader2 size={13} className="animate-spin"/> : <Eye size={13}/>}
    </button>
  );
}

/* ================================================================
   HORARIO SEMANAL DEL DOCENTE
   Se extrae del mismo PDF de asignaciones; cada quien ve solo el suyo.
   ================================================================ */

const DIAS_SEMANA = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"],
  ["jueves", "Jueves"], ["viernes", "Viernes"],
];

/* Colorea cada materia distinta para poder ubicarla de un vistazo */
const PALETA_HORARIO = ["#1a2340", "#E8871E", "#059669", "#7c3aed", "#0ea5e9",
                        "#db2777", "#ca8a04", "#0891b2", "#65a30d", "#e11d48"];
function colorDeCelda(texto, mapa) {
  const clave = normTexto(texto);
  if (!clave) return null;
  if (/^RECESO/.test(clave)) return "#94a3b8";
  if (!mapa.has(clave)) mapa.set(clave, PALETA_HORARIO[mapa.size % PALETA_HORARIO.length]);
  return mapa.get(clave);
}

function HorarioSemanal({ asig }) {
  const [abierto, setAbierto] = useState(true);
  const [diaSel, setDiaSel] = useState(() => {
    // En celular abre en el día de hoy; en fin de semana, en lunes
    const d = new Date().getDay();
    return d >= 1 && d <= 5 ? DIAS_SEMANA[d - 1][0] : "lunes";
  });

  const filas = (asig?.horario || []).filter(h => h && h.hora);
  if (!filas.length) return null;

  const mapa = new Map();

  /* Receso SOLO cuando el documento lo dice. Un renglón sin clases es
     una hora libre del docente, no un receso. */
  const esReceso = (f) =>
    /RECESO/i.test(f.hora || "") || DIAS_SEMANA.some(([k]) => /RECESO/i.test(f[k] || ""));

  // Vista de celular: las clases del día elegido, en orden
  const delDia = filas
    .filter(f => !esReceso(f) && (f[diaSel] || "").trim())
    .map(f => ({ hora: f.hora, texto: f[diaSel].trim() }));

  const totalDia = (k) => filas.filter(f => !esReceso(f) && (f[k] || "").trim()).length;

  return (
    <Card className="p-4">
      <button className="w-full flex items-center justify-between" onClick={() => setAbierto(a => !a)}>
        <h3 className="font-bold text-sm flex items-center gap-1.5"><CalendarDays size={15}/>Mi horario semanal</h3>
        <span className="text-xs text-slate-400">{abierto ? "Ocultar" : "Mostrar"}</span>
      </button>

      {abierto && (<>
        {/* ---------- Celular: un día a la vez ---------- */}
        <div className="md:hidden mt-3">
          <div className="grid grid-cols-5 gap-1">
            {DIAS_SEMANA.map(([k, n]) => (
              <button key={k} onClick={() => setDiaSel(k)}
                className={`py-2 rounded-xl text-center transition ${diaSel === k ? "bg-[#1a2340] text-white" : "bg-slate-100 text-slate-600"}`}>
                <div className="text-[11px] font-bold leading-none">{n.slice(0, 3)}</div>
                <div className={`text-[10px] mt-0.5 ${diaSel === k ? "text-slate-300" : "text-slate-400"}`}>
                  {totalDia(k) || "—"}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-3 space-y-1.5">
            {delDia.length === 0 && (
              <p className="text-sm text-slate-400 text-center py-6">Sin clases asignadas este día.</p>
            )}
            {delDia.map((c, i) => {
              const color = colorDeCelda(c.texto, mapa);
              return (
                <div key={i} className="flex items-stretch gap-2.5">
                  <div className="text-[11px] text-slate-500 font-medium w-24 shrink-0 pt-2 leading-tight">{c.hora}</div>
                  <div className="w-1 rounded-full shrink-0" style={{ background: color }} />
                  <div className="flex-1 rounded-xl px-3 py-2 text-sm font-semibold"
                    style={{ background: color + "1f", color }}>
                    {c.texto}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ---------- Pantalla amplia: la semana completa ---------- */}
        <div className="hidden md:block mt-3 overflow-x-auto">
          <table className="w-full text-xs border-separate" style={{ borderSpacing: "2px" }}>
            <thead>
              <tr>
                <th className="text-left font-semibold text-slate-400 uppercase text-[10px] px-2 py-1">Hora</th>
                {DIAS_SEMANA.map(([k, n]) => (
                  <th key={k} className="font-semibold text-slate-400 uppercase text-[10px] px-2 py-1">{n}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f, i) => {
                if (esReceso(f)) {
                  return (
                    <tr key={i}>
                      <td className="whitespace-nowrap text-[11px] text-slate-500 font-medium px-2 py-1.5">{f.hora}</td>
                      <td colSpan={5} className="text-center text-[11px] font-semibold text-slate-400 bg-slate-50 rounded-lg py-1.5">
                        RECESO
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={i}>
                    <td className="whitespace-nowrap text-[11px] text-slate-500 font-medium px-2 py-1.5 align-middle">{f.hora}</td>
                    {DIAS_SEMANA.map(([k]) => {
                      const txt = (f[k] || "").trim();
                      const color = txt ? colorDeCelda(txt, mapa) : null;
                      return (
                        <td key={k} className="px-1 py-0.5 align-middle">
                          {txt ? (
                            <div className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-center leading-tight"
                              style={{ background: color + "1f", color }}>
                              {txt}
                            </div>
                          ) : (
                            <div className="rounded-lg py-1.5 bg-slate-50/60" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-slate-400 mt-2">
          Tomado del documento de asignaciones del semestre. Los renglones sin materia son horas
          libres. Si algún dato no coincide, avisa al Departamento Académico.
        </p>
      </>)}
    </Card>
  );
}

/* ================================================================
   MI ASIGNACIÓN (docente)
   ================================================================ */

/* ================================================================
   CAPTURA DE SEGUIMIENTO INSTITUCIONAL
   Una imagen por semestre, tomada de la plataforma de seguimiento.
   Cuenta como una entrega obligatoria dentro del avance.
   ================================================================ */

function CapturaSeguimiento({ db, user, asig, mutar }) {
  const captura = capturaDe(db, user.id, asig.ciclo, asig.periodo);
  const [subiendo, setSubiendo] = useState(false);
  const [err, setErr] = useState("");
  const [verGrande, setVerGrande] = useState(false);

  const subir = async (file) => {
    if (!file) return;
    setErr(""); setSubiendo(true);
    try {
      const b64 = await leerComoBase64(file);
      if (b64.length > MAX_FILE_B64) {
        setErr("La imagen supera el límite (~7.5 MB). Redúcela e inténtalo de nuevo.");
        setSubiendo(false); return;
      }
      const id = uid();
      const r = await guardarArchivo("ent_" + id, b64, file.type || "image/png", file.name);
      if (!r.guardado) { setErr("No se pudo guardar la imagen: " + (r.error || "inténtalo de nuevo.")); return; }

      const anterior = capturaDe(db, user.id, asig.ciclo, asig.periodo);
      const fila = {
        id, docenteId: user.id, ciclo: asig.ciclo, periodo: asig.periodo || "ago-ene",
        encargoClave: CLAVE_CAPTURA, actividad: "Seguimiento institucional",
        tipo: "captura", titulo: file.name, estado: "entregada", fecha: ahora(),
      };
      const g = await guardarEntrega(fila);
      if (!g.ok) { setErr("La imagen se guardó, pero no se pudo registrar: " + g.error); return; }
      // Solo puede haber una por semestre: se retira la anterior
      if (anterior) { await borrarEntrega(anterior.id); await eliminarArchivo("ent_" + anterior.id); }

      await mutar(d => {
        d.entregas = d.entregas.filter(e => !(anterior && e.id === anterior.id));
        if (!d.entregas.some(e => e.id === fila.id)) d.entregas.push(fila);
        d.users.filter(u => esRolAcademico(u.rol) && u.rol !== "admin" && u.activo).forEach(j =>
          notificar(d, j.id, `🖼️ ${user.nombre} subió su captura de seguimiento institucional.`));
      });
      try { await mutar(d => { otorgarLogros(d, user.id, asig.ciclo); }); } catch { /* no crítico */ }
    } catch (e) {
      setErr("No se pudo completar la subida: " + (e.message || "error desconocido"));
    } finally {
      setSubiendo(false);
    }
  };

  const quitar = async () => {
    if (!window.confirm("¿Quitar la captura? Podrás subir otra en su lugar.")) return;
    const id = captura.id;
    const b = await borrarEntrega(id);
    if (!b.ok) { setErr("No se pudo quitar: " + b.error); return; }
    await mutar(d => { d.entregas = d.entregas.filter(x => x.id !== id); });
    await eliminarArchivo("ent_" + id);
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
        <div>
          <h3 className="font-bold text-sm flex items-center gap-1.5">
            <ImageIcon size={15}/>Captura de seguimiento institucional
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Sube la captura de pantalla de la plataforma de seguimiento. Es obligatoria y cuenta
            dentro de tu avance; se sube una por semestre y puedes reemplazarla cuando quieras.
          </p>
        </div>
        <span className={`text-[11px] font-bold px-2 py-1 rounded-full shrink-0 ${captura ? "bg-emerald-100 text-emerald-800 border border-emerald-200" : "bg-amber-100 text-amber-800 border border-amber-200"}`}>
          {captura ? "ENTREGADA" : "PENDIENTE"}
        </span>
      </div>

      {err && <p className="text-sm text-rose-600 flex items-start gap-1.5 mb-2"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>}

      {captura ? (
        <div className="space-y-2">
          <button className="block w-full" onClick={() => setVerGrande(true)} title="Ver en grande">
            <VistaCaptura entregaId={captura.id} alto="max-h-72" />
          </button>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <FileText size={13} className="text-slate-400"/>
            <span className="truncate flex-1">{captura.titulo}</span>
            <span>{fmtFecha((captura.fecha || "").slice(0, 10))}</span>
            <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50">
              {subiendo ? <Loader2 size={13} className="animate-spin"/> : <Upload size={13}/>}Reemplazar
              <input type="file" accept="image/*" className="hidden" disabled={subiendo}
                onChange={ev => { subir(ev.target.files[0]); ev.target.value = ""; }} />
            </label>
            <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Quitar" onClick={quitar}>
              <Trash2 size={13}/>
            </button>
          </div>
        </div>
      ) : (
        <label className={`flex flex-col items-center justify-center gap-2 py-8 rounded-xl border-2 border-dashed cursor-pointer transition ${subiendo ? "border-slate-200 text-slate-400" : "border-slate-300 text-slate-500 hover:border-[#E8871E] hover:bg-amber-50/40"}`}>
          {subiendo ? <Loader2 size={22} className="animate-spin"/> : <Upload size={22}/>}
          <span className="text-sm font-semibold">{subiendo ? "Subiendo…" : "Subir captura de pantalla"}</span>
          <span className="text-[11px]">Formato de imagen (JPG, PNG). Máximo ~7.5 MB.</span>
          <input type="file" accept="image/*" className="hidden" disabled={subiendo}
            onChange={ev => { subir(ev.target.files[0]); ev.target.value = ""; }} />
        </label>
      )}

      {verGrande && captura && (
        <Modal titulo="Captura de seguimiento" onClose={() => setVerGrande(false)} ancho="max-w-4xl">
          <VistaCaptura entregaId={captura.id} alto="max-h-[75vh]" />
        </Modal>
      )}
    </Card>
  );
}

/* Muestra una imagen guardada en el almacenamiento, a partir del id de
   la entrega. Se usa tanto en el panel del docente como en el del
   jefe académico. */
function VistaCaptura({ entregaId, alto = "max-h-72" }) {
  const [url, setUrl] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let vivo = true, creada = null;
    (async () => {
      try {
        const f = await leerArchivo("ent_" + entregaId);
        if (!f || !vivo) { if (vivo) setErr(true); return; }
        const bytes = atob(f.base64);
        const arr = new Uint8Array(bytes.length);
        for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
        creada = URL.createObjectURL(new Blob([arr], { type: f.mime }));
        setUrl(creada);
      } catch { if (vivo) setErr(true); }
    })();
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [entregaId]);

  if (err) return <p className="text-sm text-slate-400 py-6 text-center">La imagen no está disponible.</p>;
  if (!url) return (
    <div className="h-40 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm gap-2">
      <Loader2 size={16} className="animate-spin"/>Cargando…
    </div>
  );
  return <img src={url} alt="Captura de seguimiento" className={`w-full ${alto} object-contain rounded-xl border border-slate-200 bg-slate-50`} />;
}

/* Botón que abre la captura de un docente. Lo usan el jefe académico y
   la administración desde la lista de asignaciones. */
function VerCapturaBtn({ db, asig }) {
  const [abierto, setAbierto] = useState(false);
  const captura = asig.docenteId
    ? capturaDe(db, asig.docenteId, asig.ciclo, asig.periodo) : null;

  if (!captura) return (
    <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200 shrink-0"
      title="Este docente aún no sube su captura de seguimiento">
      SIN CAPTURA
    </span>
  );

  return (
    <>
      <button className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
        onClick={() => setAbierto(true)} title="Ver la captura de seguimiento que subió">
        <ImageIcon size={12}/>Captura
      </button>
      {abierto && (
        <Modal titulo={`Captura de seguimiento · ${asig.nombreExtraido}`} onClose={() => setAbierto(false)} ancho="max-w-4xl">
          <VistaCaptura entregaId={captura.id} alto="max-h-[75vh]" />
          <p className="text-xs text-slate-500 mt-2">
            {captura.titulo} · subida el {fmtFecha((captura.fecha || "").slice(0, 10))}
          </p>
        </Modal>
      )}
    </>
  );
}

function MiAsignacion({ db, user, mutar }) {
  const misAsigs = db.asignaciones.filter(a => a.docenteId === user.id)
    .sort((a, b) => (b.ciclo + (b.periodo || "")).localeCompare(a.ciclo + (a.periodo || "")));
  const vigente = asignacionDe(db, user.id);
  const [sel, setSel] = useState(vigente ? `${vigente.ciclo}|${vigente.periodo || "ago-ene"}`
    : `${db.config.cicloActual}|${periodoDeFecha()}`);
  const [cicloSel, periodoSel] = sel.split("|");
  const asig = misAsigs.find(a => a.ciclo === cicloSel && (a.periodo || "ago-ene") === periodoSel) || null;
  const [subiendo, setSubiendo] = useState(null); // clave del slot en proceso
  const [err, setErr] = useState("");

  const subir = async (encargo, tipo, file) => {
    if (!file) return;
    setErr("");
    const slot = encargo.clave + "|" + tipo;
    setSubiendo(slot);
    try {
      const b64 = await leerComoBase64(file);
      if (b64.length > MAX_FILE_B64) { setErr("El archivo supera el límite (~7.5 MB)."); return; }
      const id = uid();
      const r = await guardarArchivo("ent_" + id, b64, file.type || "application/pdf", file.name);
      if (!r.guardado) { setErr("No se pudo guardar el archivo: " + (r.error || "inténtalo de nuevo.")); return; }

      const fila = {
        id, docenteId: user.id, ciclo: asig.ciclo, periodo: asig.periodo || "ago-ene",
        encargoClave: encargo.clave,
        actividad: encargo.actividad, tipo, titulo: file.name,
        estado: "entregada", fecha: ahora(),
      };

      /* Se escribe directamente en la tabla: si algo falla, aquí se ve
         el motivo en vez de perderse silenciosamente. */
      const g = await guardarEntrega(fila);
      if (!g.ok) { setErr("El archivo se guardó, pero no se pudo registrar la entrega: " + g.error); return; }

      await mutar(d => {
        if (!d.entregas.some(e => e.id === fila.id)) d.entregas.push(fila);
        d.users.filter(u => esRolAcademico(u.rol) && u.rol !== "admin" && u.activo).forEach(j =>
          notificar(d, j.id, `📥 ${user.nombre} subió ${NOMBRE_TIPO_ENTREGA[tipo].toLowerCase()} de “${encargo.actividad}”.`));
      });

      /* Las insignias van en un guardado aparte: si algo fallara al
         otorgarlas, la entrega del docente ya quedó registrada. */
      try {
        await mutar(d => { otorgarLogros(d, user.id, asig.ciclo); });
      } catch { /* la insignia se otorgará en la siguiente entrega */ }
    } catch (e) {
      setErr("No se pudo completar la subida: " + (e.message || "error desconocido"));
    } finally {
      // Pase lo que pase, el botón vuelve a su estado normal: antes se
      // quedaba girando indefinidamente si algo no respondía.
      setSubiendo(null);
    }
  };

  const quitar = async (entrega) => {
    if (!window.confirm(`¿Quitar “${entrega.titulo}”? Podrás subir otro archivo en su lugar.`)) return;
    const b = await borrarEntrega(entrega.id);
    if (!b.ok) { setErr("No se pudo quitar: " + b.error); return; }
    await mutar(d => { d.entregas = d.entregas.filter(x => x.id !== entrega.id); });
    await eliminarArchivo("ent_" + entrega.id);
  };

  if (!misAsigs.length) return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mi asignación</h2>
        <p className="text-sm text-slate-500">Tu carga académica del semestre y lo que te corresponde entregar.</p>
      </div>
      <Card className="p-8 text-center text-sm text-slate-400">
        Aún no tienes una asignación cargada. Cuando el Departamento Académico la publique, aparecerá aquí
        junto con las planeaciones, planes de trabajo e informes que te corresponden.
      </Card>
    </div>
  );

  const av = asig ? avanceDe(db, asig) : null;
  const encargos = asig ? encargosDe(db, asig) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mi asignación</h2>
            <p className="text-sm text-slate-500">{asig ? `${asig.totalHoras ?? "—"} horas · ${encargos.length} actividades` : "Sin asignación en este semestre"}</p>
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={sel} onChange={e => setSel(e.target.value)}>
          {[...new Set([...misAsigs.map(a => `${a.ciclo}|${a.periodo || "ago-ene"}`),
                        `${db.config.cicloActual}|${periodoDeFecha()}`])]
            .sort().reverse()
            .map(v => <option key={v} value={v}>{nombrePeriodo(v.split("|")[1])} · {v.split("|")[0]}</option>)}
        </select>
      </div>

      {asig && <HorarioSemanal asig={asig} />}

      {av && (
        <Card className="p-4">
          <div className="flex items-center justify-between text-sm mb-1.5">
            <span className="font-semibold">Avance de entregas</span>
            <span className="text-slate-500">{av.entregadas} de {av.requeridas}{av.indeterminado ? " (+ pendientes por definir)" : ""}</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
            <div className={`h-full transition-all ${av.pct >= 100 ? "bg-emerald-600" : "bg-[#E8871E]"}`} style={{ width: av.pct + "%" }} />
          </div>
        </Card>
      )}

      {asig && <CapturaSeguimiento db={db} user={user} asig={asig} mutar={mutar} />}

      {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}

      {encargos.map(e => {
        const filas = [
          ["planeacion", e.requisitos.planeacion],
          ["plan", e.requisitos.plan],
          ["informe", e.requisitos.informe],
          ["ficha", e.requisitos.ficha],
        ].filter(([, n]) => n === null || n > 0);
        return (
          <Card key={e.clave} className="p-4">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="font-semibold text-sm">{e.actividad}</span>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                {NOMBRE_TIPO_ENCARGO[e.tipo] || e.tipo}
              </span>
              {e.grupos.length > 0 && <span className="text-xs text-slate-400">{[...new Set(e.grupos)].join(", ")}</span>}
            </div>
            {e.programa && (
              <p className="text-[11px] text-slate-400 mb-1 flex items-center gap-2">
                Programa: {e.programa.programa?.nombre} · {e.programa.nombre}
                {e.programa.programa && <DescargarProgramaBtn programa={e.programa.programa} texto />}
              </p>
            )}
            {e.tipo === "asignatura" && !e.programa && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mb-2">
                El programa de esta asignatura aún no está en el repositorio; cuando el Departamento
                Académico lo suba, aquí verás cuántas planeaciones te corresponden.
              </p>
            )}
            <div className="space-y-2 mt-2">
              {filas.map(([t, n]) => {
                const ent = entregasDe(db, user.id, asig.ciclo, e.clave, t, asig.periodo || "ago-ene");
                const faltan = n === null ? 0 : Math.max(n - ent.length, 0);
                const slot = e.clave + "|" + t;
                return (
                  <div key={t} className="border border-slate-100 rounded-xl p-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{tipoEntrega(t, n ?? 2)}</span>
                      <span className={`text-xs font-bold ${n !== null && ent.length >= n ? "text-emerald-700" : "text-slate-500"}`}>
                        {ent.length} de {n === null ? "?" : n} {n !== null && ent.length >= n && "✓"}
                      </span>
                    </div>
                    {ent.map(x => (
                      <div key={x.id} className="flex items-center gap-2 text-xs text-slate-600 mt-1.5">
                        <FileText size={13} className="text-slate-400 shrink-0"/>
                        <span className="truncate flex-1">{x.titulo}</span>
                        <span className="text-slate-400 shrink-0">{fmtFecha((x.fecha || "").slice(0,10))}</span>
                        <VerEntregaBtn entrega={x} />
                        <button className="p-1 rounded hover:bg-rose-50 text-rose-400" title="Quitar y volver a subir" onClick={() => quitar(x)}><Trash2 size={13}/></button>
                      </div>
                    ))}
                    {faltan > 0 && (
                      <label className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-lg border ${subiendo === slot ? "text-slate-400 border-slate-200" : "text-[#1a2340] border-slate-300 hover:bg-slate-50"}`}>
                        {subiendo === slot ? <Loader2 size={13} className="animate-spin"/> : <Upload size={13}/>}
                        Subir {NOMBRE_TIPO_ENTREGA[t].toLowerCase()} ({faltan} pendiente{faltan > 1 ? "s" : ""})
                        <input type="file" accept=".pdf,.doc,.docx" className="hidden" disabled={!!subiendo}
                          onChange={ev => { subir(e, t, ev.target.files[0]); ev.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

/* ================================================================
   AVISOS Y CIRCULARES
   ================================================================ */

/* Los avisos admiten varios archivos adjuntos. Cada uno guarda su
   propia clave de almacenamiento, así que los avisos publicados antes
   de este cambio —que tenían un solo archivo bajo la clave
   "aviso_<id>"— se siguen leyendo igual, sin migrar nada. */
const adjuntosDe = (aviso) => {
  if (Array.isArray(aviso.adjuntos) && aviso.adjuntos.length) return aviso.adjuntos;
  if (aviso.archivoGuardado) return [{
    clave: "aviso_" + aviso.id,
    nombre: aviso.archivoNombre || "Archivo adjunto",
    tipo: aviso.archivoTipo || "",
  }];
  return [];
};

const esImagenAdjunta = (adj) =>
  (adj.tipo || "").startsWith("image/") ||
  /\.(jpe?g|png|webp|gif)$/i.test(adj.nombre || "");

function ChipPrioridad({ prioridad }) {
  const c = COLOR_PRIORIDAD[prioridad] || COLOR_PRIORIDAD.Normal;
  return <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${c.chip}`}>{c.punto} {prioridad.toUpperCase()}</span>;
}

// Texto con saltos de línea, **negritas**, *cursivas*, listas y enlaces
function TextoAviso({ texto }) {
  const lineas = (texto || "").split("\n");
  const inline = (t, k) => {
    const partes = t.split(/(\*\*[^*]+\*\*|\*[^*]+\*|https?:\/\/\S+)/g).filter(Boolean);
    return partes.map((p, i) => {
      if (p.startsWith("**") && p.endsWith("**")) return <b key={i}>{p.slice(2, -2)}</b>;
      if (p.startsWith("*") && p.endsWith("*")) return <i key={i}>{p.slice(1, -1)}</i>;
      if (/^https?:\/\//.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer" className="text-indigo-600 underline break-all">{p}</a>;
      return <span key={i}>{p}</span>;
    });
  };
  return (
    <div className="text-sm text-slate-600 space-y-1">
      {lineas.map((l, i) => {
        const li = l.match(/^\s*[-*•]\s+(.*)$/);
        if (li) return <div key={i} className="flex gap-2 pl-1"><span className="text-slate-400">•</span><span>{inline(li[1], i)}</span></div>;
        if (!l.trim()) return <div key={i} className="h-1.5" />;
        return <p key={i}>{inline(l, i)}</p>;
      })}
    </div>
  );
}

/* ---------------- Administrador ---------------- */

function Avisos({ db, user, mutar, recargar }) {
  /* Los jefes de departamento publican avisos y, además, reciben los
     que van dirigidos a ellos: los ven en la pestaña “Recibidos”. */
  const [vista, setVista] = useState("publicar");
  const recibe = esJefeDepto(user.rol);
  const pendRecibidos = recibe ? avisosPendientes(db, user).length : 0;
  const pestanas = recibe && (
    <div className="flex gap-2">
      {[["publicar", "Publicar y seguimiento"], ["recibidos", `Recibidos${pendRecibidos ? ` (${pendRecibidos} por confirmar)` : ""}`]].map(([k, l]) => (
        <button key={k} onClick={() => setVista(k)}
          className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold ${vista === k ? "bg-[#1a2340] text-white" : "bg-white border border-slate-200 text-slate-600"}`}>{l}</button>
      ))}
    </div>
  );
  if (recibe && vista === "recibidos") {
    return <div className="space-y-4">{pestanas}<MisAvisos db={db} user={user} recargar={recargar} /></div>;
  }
  return <AvisosPublicar db={db} user={user} mutar={mutar} pestanas={pestanas} />;
}

function AvisosPublicar({ db, user, mutar, pestanas }) {
  const [editando, setEditando] = useState(null);
  const [confirmar, setConfirmar] = useState(null);   // aviso por publicar
  const [siguiendo, setSiguiendo] = useState(null);   // aviso en seguimiento
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [fTipo, setFTipo] = useState("todos");
  const [fEstado, setFEstado] = useState("todos");
  const [fPrio, setFPrio] = useState("todas");

  const lista = db.avisos
    .filter(a => !q || (a.titulo || "").toLowerCase().includes(q.toLowerCase()))
    .filter(a => fTipo === "todos" || a.tipo === fTipo)
    .filter(a => fEstado === "todos" || a.estado === fEstado)
    .filter(a => fPrio === "todas" || a.prioridad === fPrio);

  const nuevo = () => setEditando({
    id: uid(), titulo: "", descripcion: "", tipo: "Circular", prioridad: "Normal",
    fechaLimite: "", enlace: "", archivoNombre: null, archivoGuardado: false,
    estado: "draft", destino: { tipo: "grupos", grupos: ["docentes"] },
    creadoEn: ahora(), creadoPor: user.nombre, creadoPorId: user.id,
    adjuntos: [], _nuevos: [], _borrar: [],
  });

  /* Sube los archivos recién elegidos. Cada uno recibe su propia clave;
     los que ya estaban guardados no se vuelven a subir. */
  const subirAdjuntos = async (aviso) => {
    const subidos = [];
    for (const f of aviso._nuevos || []) {
      const b64 = await leerComoBase64(f);
      if (b64.length > MAX_FILE_B64) {
        throw new Error(`“${f.name}” supera el límite de ~7.5 MB. Comprímelo e inténtalo de nuevo.`);
      }
      const clave = `aviso_${aviso.id}_${uid()}`;
      const r = await guardarArchivo(clave, b64, f.type, f.name);
      if (!r.guardado) throw new Error(`No se pudo guardar “${f.name}”. ${r.error || ""}`.trim());
      subidos.push({ clave, nombre: f.name, tipo: f.type || "" });
    }
    return subidos;
  };

  /* publicar: true publica ya. programarEn (ISO): deja el aviso programado;
     lo publica el servidor a esa hora (función avisos-programados). */
  const guardar = async (publicar, programarEnArg = null) => {
    let paraPush = [];
    // Guardar cambios de un aviso programado conserva su programación
    const programarEn = programarEnArg || (!publicar && editando.estado === "scheduled" ? editando.publicarEn : null);
    if (!editando.titulo.trim() || !editando.descripcion.trim()) {
      setErr("El título y la descripción son obligatorios."); return;
    }
    if (!tieneDestinatarios(editando)) {
      setErr("Elige al menos un destinatario."); return;
    }
    setGuardando(true); setErr("");
    try {
      const subidos = await subirAdjuntos(editando);
      const adjuntosFinal = [...(editando.adjuntos || []), ...subidos];
      const claveVieja = "aviso_" + editando.id;
      const conservaVieja = adjuntosFinal.find(a => a.clave === claveVieja);
      await mutar(d => {
        const { _nuevos, _borrar, ...limpio } = editando;
        const base = {
          ...limpio,
          adjuntos: adjuntosFinal,
          /* Se mantienen los campos antiguos en coherencia con la lista:
             si el archivo original se quitó, dejan de apuntar a él. */
          archivoGuardado: !!conservaVieja,
          archivoNombre: conservaVieja ? conservaVieja.nombre : null,
          archivoTipo: conservaVieja ? conservaVieja.tipo : "",
          estado: programarEn ? "scheduled" : publicar ? "published" : "draft",
          actualizadoEn: ahora(),
        };
        if (programarEn) base.publicarEn = programarEn;
        else delete base.publicarEn;
        if (programarEn) registrarActividad(d, `Se programó el aviso “${base.titulo}” para ${fmtProgramado(programarEn)}.`);
        if (publicar && !base.fechaPublicacion) base.fechaPublicacion = ahora();
        const i = d.avisos.findIndex(a => a.id === base.id);
        if (i >= 0) d.avisos[i] = { ...d.avisos[i], ...base };
        else d.avisos.unshift(base);
        if (publicar) {
          destinatariosDe(d, base).forEach(doc => notificar(d, doc.id,
            `${base.prioridad === "Urgente" ? "🔴 URGENTE · " : "📢 "}Nuevo aviso: “${base.titulo}”. Márcalo como enterado en la sección Avisos.`));
          registrarActividad(d, `Se publicó el aviso “${base.titulo}”.`);
          paraPush = destinatariosDe(d, base).map(doc => doc.id);
        }
      });

      /* Los archivos que se quitaron se borran DESPUÉS de guardar: si
         algo fallara antes, el aviso no se quedaría apuntando a un
         archivo inexistente. */
      for (const clave of editando._borrar || []) await eliminarArchivo(clave);

      /* Notificación al celular. Va después de guardar y sin bloquear:
         si el envío falla, el aviso igual quedó publicado. */
      if (paraPush.length) {
        enviarPush({
          destinatarios: paraPush,
          titulo: (editando.prioridad === "Urgente" ? "🔴 URGENTE · " : "") + "Nuevo aviso",
          cuerpo: editando.titulo,
          ruta: "avisos",
          urgente: editando.prioridad === "Urgente",
        });
      }
      setEditando(null); setConfirmar(null);
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };

  const cambiarEstado = async (aviso, estado) => {
    if (estado === "draft") {
      if (!window.confirm(`¿Cancelar la programación de “${aviso.titulo}”?\n\nEl aviso queda como borrador y no se publicará.`)) return;
      await mutar(d => {
        const a = d.avisos.find(x => x.id === aviso.id);
        if (a.estado !== "scheduled") return;
        a.estado = "draft"; delete a.publicarEn; a.actualizadoEn = ahora();
        registrarActividad(d, `Se canceló la programación del aviso “${a.titulo}”.`);
      });
      return;
    }
    const verbo = estado === "archived" ? "archivar" : "reactivar";
    const efecto = estado === "archived"
      ? "Dejará de verse para todas las personas; solo la Dirección lo seguirá viendo hasta que lo reactive."
      : "Volverá a verse para sus destinatarios.";
    if (!window.confirm(`¿Deseas ${verbo} el aviso “${aviso.titulo}”?\n\n${efecto}\nLos acuses ya registrados se conservan.`)) return;
    await mutar(d => {
      const a = d.avisos.find(x => x.id === aviso.id);
      a.estado = estado; a.actualizadoEn = ahora();
      registrarActividad(d, `Se ${estado === "archived" ? "archivó" : "reactivó"} el aviso “${a.titulo}”.`);
    });
  };
  const copiaEditable = (a) => ({ ...JSON.parse(JSON.stringify(a)), adjuntos: adjuntosDe(a), _nuevos: [], _borrar: [] });

  return (
    <div className="space-y-4">
      {pestanas}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Avisos y Circulares</h2>
          <p className="text-sm text-slate-500">Publica comunicados y consulta el seguimiento de los acuses de enterado.</p>
        </div>
        <button className={btnPrim} onClick={nuevo}><Plus size={15}/>Nuevo aviso</button>
      </div>

      <Card className="p-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar por título…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={fTipo} onChange={e => setFTipo(e.target.value)}>
          <option value="todos">Todos los tipos</option>{TIPOS_AVISO.map(t => <option key={t}>{t}</option>)}
        </select>
        <select className={inputCls + " !mt-0 !w-auto"} value={fPrio} onChange={e => setFPrio(e.target.value)}>
          <option value="todas">Toda prioridad</option>{PRIORIDADES.map(t => <option key={t}>{t}</option>)}
        </select>
        <select className={inputCls + " !mt-0 !w-auto"} value={fEstado} onChange={e => setFEstado(e.target.value)}>
          <option value="todos">Todos los estados</option>
          {Object.entries(ESTADO_AVISO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Card>

      <Card className="p-4">
        {lista.length === 0 && <p className="text-sm text-slate-400 py-8 text-center">No hay avisos que coincidan. Crea el primero con “Nuevo aviso”.</p>}
        {lista.map(a => {
          const s = seguimientoDe(db, a);
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-3 py-3 border-b border-slate-100 last:border-0">
              <div className="flex-1 min-w-[200px]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{a.titulo}</span>
                  <ChipPrioridad prioridad={a.prioridad} />
                  <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{a.tipo}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {a.estado === "draft" ? "Sin publicar"
                    : a.estado === "scheduled" ? (new Date(a.publicarEn) <= new Date() ? "Publicándose…" : `Se publicará el ${fmtProgramado(a.publicarEn)}`)
                    : `Publicado ${fmtFecha((a.fechaPublicacion || "").slice(0,10))}`}
                  {a.fechaLimite && ` · Límite ${fmtFecha(a.fechaLimite)}`}
                  {` · Para: ${textoDestino(a, db)}`}
                  {adjuntosDe(a).length > 0 && ` · 📎 ${adjuntosDe(a).length === 1
                    ? adjuntosDe(a)[0].nombre
                    : `${adjuntosDe(a).length} archivos`}`}
                </div>
              </div>
              {(a.estado === "published" || a.estado === "archived") && (
                <div className="text-center min-w-[86px]">
                  <div className="text-sm font-bold">{s.enterados.length}/{s.total.length}</div>
                  <div className="w-20 h-1.5 rounded-full bg-slate-200 overflow-hidden mx-auto mt-1">
                    <div className="h-full bg-emerald-600" style={{ width: s.pct + "%" }} />
                  </div>
                </div>
              )}
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                a.estado === "published" ? TONO.ok
                : a.estado === "scheduled" ? TONO.pendiente
                : a.estado === "draft" ? TONO.neutro : TONO.apagado}`}>
                {ESTADO_AVISO[a.estado]}
              </span>
              <div className="flex gap-1">
                {(a.estado === "published" || a.estado === "archived") &&
                  <button className={btnSec + " !px-3 !py-1.5"} onClick={() => setSiguiendo(a)}>Ver seguimiento</button>}
                {a.estado === "scheduled" && new Date(a.publicarEn) > new Date() && <>
                  <button className={btnSec + " !px-3 !py-1.5"} title="Publicar ahora"
                    onClick={() => { const c = copiaEditable(a); setEditando(c); setConfirmar(c); }}><Send size={14}/>Publicar ahora</button>
                  <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Cancelar programación"
                    onClick={() => cambiarEstado(a, "draft")}><X size={15}/></button>
                </>}
                <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Editar"
                  onClick={() => setEditando({
                    ...JSON.parse(JSON.stringify(a)),
                    adjuntos: adjuntosDe(a),
                    _nuevos: [], _borrar: [],
                  })}><Pencil size={15}/></button>
                {/* Solo la Dirección archiva y reactiva: un aviso archivado deja de
                    verse para todas las demás personas, incluidos los jefes */}
                {a.estado === "published" && user.rol === "admin" &&
                  <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Archivar"
                    onClick={() => cambiarEstado(a, "archived")}><Archive size={15}/></button>}
                {a.estado === "archived" && user.rol === "admin" &&
                  <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Reactivar"
                    onClick={() => cambiarEstado(a, "published")}><Send size={15}/></button>}
              </div>
            </div>
          );
        })}
      </Card>

      {/* Formulario */}
      {editando && (
        <Modal titulo={db.avisos.some(a => a.id === editando.id) ? "Editar aviso" : "Nuevo aviso"} onClose={() => setEditando(null)} ancho="max-w-2xl">
          <div className="space-y-3">
            <Campo label="Título">
              <input className={inputCls} value={editando.titulo} placeholder="Curso de actualización docente 2026"
                onChange={e => setEditando({ ...editando, titulo: e.target.value })} />
            </Campo>
            <Campo label="Descripción">
              <textarea className={inputCls + " min-h-[140px]"} value={editando.descripcion}
                placeholder={"Se informa al personal docente que…\n\nPuedes usar **negritas**, *cursivas*, listas con - y pegar ligas."}
                onChange={e => setEditando({ ...editando, descripcion: e.target.value })} />
            </Campo>
            <Campo label="Destinatarios">
              <SelectorDestinatarios db={db} aviso={editando} yoId={editando.creadoPorId || user.id}
                onChange={(destino) => setEditando({ ...editando, destino })} />
            </Campo>
            <p className="text-[11px] text-slate-400 -mt-1">Formato: **negritas**, *cursivas*, líneas que empiezan con “- ” para listas. Las direcciones web se convierten en enlaces.</p>
            <div className="grid sm:grid-cols-3 gap-3">
              <Campo label="Tipo de aviso">
                <select className={inputCls} value={editando.tipo} onChange={e => setEditando({ ...editando, tipo: e.target.value })}>
                  {TIPOS_AVISO.map(t => <option key={t}>{t}</option>)}
                </select>
              </Campo>
              <Campo label="Prioridad">
                <select className={inputCls} value={editando.prioridad} onChange={e => setEditando({ ...editando, prioridad: e.target.value })}>
                  {PRIORIDADES.map(t => <option key={t}>{t}</option>)}
                </select>
              </Campo>
              <Campo label="Fecha límite de enterado (opcional)">
                <input type="date" className={inputCls} value={editando.fechaLimite || ""}
                  onChange={e => setEditando({ ...editando, fechaLimite: e.target.value })} />
              </Campo>
            </div>
            <Campo label="Enlace externo (opcional)">
              <input className={inputCls} placeholder="https://…" value={editando.enlace || ""}
                onChange={e => setEditando({ ...editando, enlace: e.target.value })} />
            </Campo>
            <Campo label="Archivos adjuntos (opcional): PDF o imágenes">
              <input type="file" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.gif" className="text-sm"
                onChange={e => {
                  const nuevos = [...e.target.files];
                  if (nuevos.length) setEditando({ ...editando, _nuevos: [...(editando._nuevos || []), ...nuevos] });
                  e.target.value = ""; // permite volver a elegir el mismo archivo
                }} />
              <p className="text-[11px] text-slate-400 mt-1">
                Puedes seleccionar varios a la vez, o agregarlos de uno en uno. Las imágenes
                (cartel, invitación, infografía) se muestran dentro del aviso; los PDF se abren al tocarlos.
              </p>

              {(editando.adjuntos || []).length > 0 && (
                <div className="mt-2 space-y-1">
                  {(editando.adjuntos || []).map(adj => (
                    <div key={adj.clave} className="flex items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                      <Paperclip size={12} className="text-slate-400 shrink-0" />
                      <span className="flex-1 truncate">{adj.nombre}</span>
                      <button type="button" className="text-rose-500 hover:text-rose-700 shrink-0" title="Quitar este archivo"
                        onClick={() => setEditando({
                          ...editando,
                          adjuntos: editando.adjuntos.filter(x => x.clave !== adj.clave),
                          _borrar: [...(editando._borrar || []), adj.clave],
                        })}><X size={13}/></button>
                    </div>
                  ))}
                </div>
              )}

              {(editando._nuevos || []).length > 0 && (
                <div className="mt-2 space-y-1">
                  {(editando._nuevos || []).map((f, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                      <Upload size={12} className="text-emerald-600 shrink-0" />
                      <span className="flex-1 truncate">{f.name}</span>
                      <span className="text-[10px] text-emerald-700 font-bold shrink-0">POR SUBIR</span>
                      <button type="button" className="text-rose-500 hover:text-rose-700 shrink-0" title="Quitar de la lista"
                        onClick={() => setEditando({ ...editando, _nuevos: editando._nuevos.filter((_, j) => j !== i) })}>
                        <X size={13}/>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Campo>
            {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          </div>
          <div className="flex flex-wrap justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setEditando(null)}>Cancelar</button>
            <button className={btnSec} disabled={guardando} onClick={() => guardar(false)}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}{editando.estado === "scheduled" ? "Guardar cambios" : "Guardar borrador"}
            </button>
            {editando.estado !== "published" && editando.estado !== "archived" &&
              <button className={btnSec} disabled={guardando} onClick={() => {
                if (!editando.titulo.trim() || !editando.descripcion.trim()) { setErr("El título y la descripción son obligatorios."); return; }
                if (!tieneDestinatarios(editando)) { setErr("Elige al menos un destinatario."); return; }
                setErr("");
                setConfirmar({ ...editando, _modo: "programar", _cuando: editando.publicarEn ? (() => { const d = new Date(editando.publicarEn); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; })() : mananaSieteAM() });
              }}><Clock size={15}/>Programar</button>}
            <button className={btnPrim} disabled={guardando} onClick={() => {
              if (!editando.titulo.trim() || !editando.descripcion.trim()) { setErr("El título y la descripción son obligatorios."); return; }
              if (!tieneDestinatarios(editando)) { setErr("Elige al menos un destinatario."); return; }
              setConfirmar(editando);
            }}><Send size={15}/>{editando.estado === "published" ? "Publicar aviso" : "Publicar ahora"}</button>
          </div>
        </Modal>
      )}

      {/* Confirmación de publicación */}
      {confirmar && confirmar._modo === "programar" && (
        <Modal titulo="Programar publicación" onClose={() => setConfirmar(null)}>
          <p className="text-sm text-slate-600">El aviso se publicará solo en la fecha y hora que elijas, aunque nadie tenga el portal abierto. Ese momento les llegará la notificación a: <b>{textoDestino(confirmar, db)}</b> ({destinatariosDe(db, confirmar).length} personas).</p>
          <Campo label="Fecha y hora de publicación">
            <input type="datetime-local" className={inputCls} value={confirmar._cuando}
              onChange={e => setConfirmar({ ...confirmar, _cuando: e.target.value })} />
          </Campo>
          <p className="text-[11px] text-slate-400 mt-1">Puede tardar hasta 5 minutos después de la hora elegida. Mientras tanto puedes editarlo, publicarlo antes o cancelar la programación.</p>
          {err && <p className="text-sm text-rose-600 mt-2">{err}</p>}
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setConfirmar(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={() => {
              const t = new Date(confirmar._cuando);
              if (!confirmar._cuando || isNaN(t)) { setErr("Elige la fecha y la hora."); return; }
              if (t.getTime() < Date.now() + 60000) { setErr("Elige una hora futura (al menos un minuto después de ahora)."); return; }
              guardar(false, t.toISOString());
            }}>{guardando && <Loader2 size={14} className="animate-spin"/>}<Clock size={15}/>Programar</button>
          </div>
        </Modal>
      )}
      {confirmar && confirmar._modo !== "programar" && (
        <Modal titulo="Confirmar publicación" onClose={() => setConfirmar(null)}>
          <p className="text-sm text-slate-600">¿Deseas publicar este aviso? Una vez publicado será visible para: <b>{textoDestino(confirmar, db)}</b> ({destinatariosDe(db, confirmar).length} personas).</p>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setConfirmar(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={() => guardar(true)}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Sí, publicar
            </button>
          </div>
        </Modal>
      )}

      {siguiendo && <SeguimientoAviso db={db} aviso={siguiendo} onClose={() => setSiguiendo(null)} />}
    </div>
  );
}

/* Elección de destinatarios: cada grupo se marca completo con su casilla,
   o se abre su lista para elegir a las personas una a una. */
function SelectorDestinatarios({ db, aviso, yoId, onChange }) {
  const [abierto, setAbierto] = useState(null);
  const grupos = gruposDeAviso(aviso), ids = idsDeAviso(aviso);
  const fijar = (g, i) => onChange({ tipo: "grupos", grupos: g, ids: i });

  return (
    <div className="space-y-2 mt-1">
      {GRUPOS_AVISO.map(g => {
        const miembros = miembrosGrupo(db, g, yoId);
        const mIds = miembros.map(u => u.id);
        const completo = grupos.includes(g.id);
        const elegidos = completo ? miembros.length : mIds.filter(id => ids.includes(id)).length;
        const parcial = !completo && elegidos > 0;
        const sinMiembros = ids.filter(id => !mIds.includes(id));

        const toggleGrupo = () => completo
          ? fijar(grupos.filter(x => x !== g.id), sinMiembros)
          : fijar([...grupos, g.id], sinMiembros);

        const togglePersona = (id) => {
          let sel = completo ? mIds : mIds.filter(x => ids.includes(x));
          sel = sel.includes(id) ? sel.filter(x => x !== id) : [...sel, id];
          if (sel.length === miembros.length && miembros.length > 0) {
            fijar([...grupos.filter(x => x !== g.id), g.id], sinMiembros);
          } else {
            fijar(grupos.filter(x => x !== g.id), [...sinMiembros, ...sel]);
          }
        };

        return (
          <div key={g.id} className={`rounded-xl border ${completo || parcial ? "border-emerald-400 bg-emerald-50/50" : "border-slate-200 bg-white"}`}>
            <div className="flex items-center gap-2 px-3 py-2">
              <input type="checkbox" className="accent-emerald-600 w-4 h-4" checked={completo}
                ref={el => { if (el) el.indeterminate = parcial; }} onChange={toggleGrupo} />
              <button type="button" className="flex-1 text-left text-sm font-semibold text-slate-700" onClick={toggleGrupo}>
                {g.label}
              </button>
              <span className="text-[11px] text-slate-500">{elegidos}/{miembros.length}</span>
              <button type="button" className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-0.5"
                onClick={() => setAbierto(abierto === g.id ? null : g.id)}>
                {abierto === g.id ? "Ocultar lista" : "Elegir personas"}
                <ChevronDown size={13} className={abierto === g.id ? "rotate-180 transition" : "transition"} />
              </button>
            </div>
            {abierto === g.id && (
              <div className="border-t border-slate-200 px-3 py-2 max-h-56 overflow-y-auto grid sm:grid-cols-2 gap-x-3">
                {miembros.length === 0 && <p className="text-xs text-slate-400 py-1">No hay personas activas en este grupo.</p>}
                {miembros.map(u => (
                  <label key={u.id} className="flex items-center gap-2 py-1 text-sm cursor-pointer">
                    <input type="checkbox" className="accent-emerald-600" checked={completo || ids.includes(u.id)}
                      onChange={() => togglePersona(u.id)} />
                    <span className="truncate">{u.nombre}
                      {(g.id === "jefes" || g.id === "responsables") && <span className="text-[11px] text-slate-400"> · {NOMBRE_ROL[u.rol]}</span>}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <p className="text-[11px] text-slate-400">
        Marca un grupo completo o abre su lista para elegir personas una a una. Solo los destinatarios verán el aviso y deberán marcarlo como enterado.
      </p>
    </div>
  );
}

function SeguimientoAviso({ db, aviso, onClose }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const s = seguimientoDe(db, aviso);
  const filas = s.total
    .map(d => ({ d, ac: acuseDe(db, aviso.id, d.id) }))
    .filter(({ ac }) => filtro === "todos" || (filtro === "enterados" ? ac : !ac))
    .filter(({ d }) => !q || d.nombre.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.d.nombre.localeCompare(b.d.nombre));

  const exportar = () => {
    const filasCSV = [["Nombre", "Área o puesto", "Estado", "Fecha", "Hora"]];
    s.total.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)).forEach(d => {
      const ac = acuseDe(db, aviso.id, d.id);
      const f = ac ? new Date(ac.fecha) : null;
      filasCSV.push([d.nombre, d.rol === "docente" ? (d.area || "Docente") : (NOMBRE_ROL[d.rol] || ""), ac ? "Enterado" : "Pendiente",
        f ? f.toLocaleDateString("es-MX") : "", f ? f.toLocaleTimeString("es-MX") : ""]);
    });
    descargarCSV(`seguimiento_${aviso.titulo.slice(0, 30).replace(/\s+/g, "_")}`, filasCSV);
  };

  return (
    <Modal titulo="Seguimiento del aviso" onClose={onClose} ancho="max-w-3xl">
      <div className="space-y-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold">{aviso.titulo}</h3>
            <ChipPrioridad prioridad={aviso.prioridad} />
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Publicado: {aviso.fechaPublicacion ? new Date(aviso.fechaPublicacion).toLocaleString("es-MX") : "—"}
            {aviso.fechaLimite && ` · Fecha límite: ${fmtFecha(aviso.fechaLimite)}`}
            {` · Para: ${textoDestino(aviso, db)}`}
          </p>
          {avisoVencido(aviso) && s.pendientes.length > 0 && (
            <p className="text-xs text-rose-600 font-semibold mt-1 flex items-center gap-1.5">
              <AlertTriangle size={13}/>{s.pendientes.length} persona(s) pendiente(s) después de la fecha límite.
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat icono={Users} label="Destinatarios" valor={s.total.length} />
          <Stat icono={CheckCircle2} label="Enterados" valor={s.enterados.length} />
          <Stat icono={Clock} label="Pendientes" valor={s.pendientes.length} color={s.pendientes.length ? "text-amber-600" : "text-slate-900"} />
          <Stat icono={TrendingUp} label="Avance" valor={s.pct + "%"} />
        </div>
        <div className="w-full h-3 rounded-full bg-slate-200 overflow-hidden">
          <div className="h-full bg-emerald-600 transition-all" style={{ width: s.pct + "%" }} />
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[160px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar persona…" value={q} onChange={e => setQ(e.target.value)} />
          </div>
          <select className={inputCls + " !mt-0 !w-auto"} value={filtro} onChange={e => setFiltro(e.target.value)}>
            <option value="todos">Todos</option>
            <option value="enterados">Solo enterados</option>
            <option value="pendientes">Solo pendientes</option>
          </select>
          <button className={btnSec} onClick={exportar}><Download size={14}/>Exportar seguimiento</button>
        </div>

        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white">
              <tr className="text-left text-[11px] uppercase text-slate-400 border-b border-slate-200">
                <th className="py-2 pr-3">Nombre</th><th className="py-2 pr-3">Estado</th><th className="py-2">Fecha de enterado</th>
              </tr>
            </thead>
            <tbody>
              {filas.map(({ d, ac }) => (
                <tr key={d.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-3">{d.nombre}<span className="block text-[11px] text-slate-400">{d.rol === "docente" ? (d.area || "Docente") : (NOMBRE_ROL[d.rol] || "—")}</span></td>
                  <td className="py-2 pr-3">
                    {ac ? <span className="text-emerald-700 font-semibold text-xs">✓ Enterado</span>
                        : <span className="text-amber-600 font-semibold text-xs">⚠ Pendiente</span>}
                  </td>
                  <td className="py-2 text-slate-500 text-xs">{ac ? new Date(ac.fecha).toLocaleString("es-MX") : "—"}</td>
                </tr>
              ))}
              {filas.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-slate-400 text-sm">Sin resultados con estos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------- Docente ---------------- */

function MisAvisos({ db, user, recargar }) {
  const [tab, setTab] = useState("pendientes");
  const [mostrarPush, setMostrarPush] = useState(false);
  // Si aún no las activó, se ofrece de forma discreta
  useEffect(() => { estaActivo().then(a => setMostrarPush(!a && permisoActual() === "default")); }, []);
  const [confirmando, setConfirmando] = useState(null);
  const [firmando, setFirmando] = useState(false);
  const [err, setErr] = useState("");

  /* El personal administrativo consulta los avisos publicados aunque no
     figure como destinatario: así el seguimiento de enterados de los
     avisos ya publicados conserva exactamente los mismos números. */
  const mios = db.avisos.filter(a => a.estado === "published" && (
    destinatariosDe(db, a).some(d => d.id === user.id) ||
    (user.rol === "personal_administrativo" && a.destino?.tipo !== "grupos")));
  const pendientes = mios.filter(a => a.estado === "published" && !acuseDe(db, a.id, user.id));
  const atendidos = mios.filter(a => acuseDe(db, a.id, user.id));
  const lista = tab === "pendientes" ? pendientes : atendidos;

  const confirmar = async () => {
    setFirmando(true); setErr("");
    try {
      // El servidor fija usuario y hora; aquí solo se envía el aviso.
      await marcarEnterado(confirmando.id);
      setConfirmando(null);
      await recargar();
    } catch (e) { setErr("No se pudo registrar el acuse: " + e.message); }
    setFirmando(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Avisos y Circulares</h2>
        <p className="text-sm text-slate-500">Comunicados del plantel. Marca cada uno como enterado cuando lo hayas leído.</p>
      </div>

      <div className="flex gap-2">
        {[["pendientes", `Pendientes (${pendientes.length})`], ["atendidos", `Atendidos (${atendidos.length})`]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold ${tab === k ? "bg-[#1a2340] text-white" : "bg-white border border-slate-200 text-slate-600"}`}>{l}</button>
        ))}
        {!mostrarPush && soportaPush() && (
          <button onClick={() => setMostrarPush(true)}
            className="ml-auto text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
            <Bell size={13}/>Recibir avisos en mi celular
          </button>
        )}
      </div>

      {mostrarPush && <NotificacionesCelular user={user} />}

      {lista.length === 0 && (
        <Card className="p-8 text-center text-sm text-slate-400">
          {tab === "pendientes" ? "No tienes avisos pendientes. Todo al día. ✨" : "Todavía no has confirmado ningún aviso."}
        </Card>
      )}

      <div className="space-y-3">
        {lista.map(a => {
          const ac = acuseDe(db, a.id, user.id);
          const c = COLOR_PRIORIDAD[a.prioridad] || COLOR_PRIORIDAD.Normal;
          const vencido = avisoVencido(a) && !ac;
          return (
            <Card key={a.id} className={`p-5 border-l-4 ${c.borde}`}>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <ChipPrioridad prioridad={a.prioridad} />
                <span className="text-[11px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{a.tipo}</span>
                {a.estado === "archived" && <span className="text-[11px] text-slate-400">· Archivado</span>}
              </div>
              <h3 className="font-bold text-base" style={{fontFamily:"'Archivo', sans-serif"}}>{a.titulo}</h3>
              <p className="text-xs text-slate-400 mb-3">
                Publicado: {a.fechaPublicacion ? new Date(a.fechaPublicacion).toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" }) : "—"}
              </p>

              <TextoAviso texto={a.descripcion} />

              {adjuntosDe(a).filter(esImagenAdjunta).map(adj => (
                <ImagenAviso key={adj.clave} adj={adj} />
              ))}

              <div className="flex flex-wrap gap-3 mt-3">
                {adjuntosDe(a).filter(adj => !esImagenAdjunta(adj)).map(adj => (
                  <AdjuntoAviso key={adj.clave} adj={adj} />
                ))}
                {/^https?:\/\//i.test(a.enlace || "") && (
                  <a href={a.enlace} target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-indigo-600 font-semibold hover:underline">
                    <Link2 size={15}/>Más información
                  </a>
                )}
              </div>

              {a.fechaLimite && (
                <p className={`text-xs mt-3 font-semibold ${vencido ? "text-rose-600" : "text-slate-500"}`}>
                  {vencido ? "🔴 Fecha límite vencida: " : "Fecha límite para enterarse: "}
                  {fmtFecha(a.fechaLimite)}
                </p>
              )}

              <div className="mt-4 pt-3 border-t border-slate-100">
                {ac ? (
                  <p className="text-sm text-emerald-700 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 size={16}/>✓ Enterado · Confirmado el {new Date(ac.fecha).toLocaleString("es-MX")}
                  </p>
                ) : (
                  <button className={btnPrim} onClick={() => { setConfirmando(a); setErr(""); }}>
                    <ShieldCheck size={15}/>Marcar como enterado
                  </button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {confirmando && (
        <Modal titulo="Confirmar acuse de enterado" onClose={() => setConfirmando(null)}>
          <p className="text-sm text-slate-600">¿Confirmas que has leído y estás enterado de este aviso?</p>
          <p className="text-sm font-semibold mt-2">“{confirmando.titulo}”</p>
          <p className="text-xs text-slate-400 mt-2">Se registrará la fecha y hora del servidor. El acuse no puede deshacerse.</p>
          {err && <p className="text-sm text-rose-600 mt-2 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setConfirmando(null)}>Cancelar</button>
            <button className={btnPrim} disabled={firmando} onClick={confirmar}>
              {firmando && <Loader2 size={14} className="animate-spin"/>}Sí, estoy enterado
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ImagenAviso({ adj }) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let vivo = true, creada = null;
    (async () => {
      const f = await leerArchivo(adj.clave);
      if (!f || !vivo) { if (vivo) setError(true); return; }
      const bytes = atob(f.base64);
      const arr = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      creada = URL.createObjectURL(new Blob([arr], { type: f.mime }));
      setUrl(creada);
    })();
    return () => { vivo = false; if (creada) URL.revokeObjectURL(creada); };
  }, [adj.clave]);

  if (error) return <AdjuntoAviso adj={adj} />;
  if (!url) return (
    <div className="mt-3 h-40 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm gap-2">
      <Loader2 size={16} className="animate-spin" /> Cargando imagen…
    </div>
  );
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block mt-3" title="Abrir en tamaño completo">
      <img src={url} alt={adj.nombre || "Imagen del aviso"}
        className="max-h-96 w-auto rounded-xl border border-slate-200 hover:opacity-95 transition" />
    </a>
  );
}

function AdjuntoAviso({ adj }) {
  const [abriendo, setAbriendo] = useState(false);
  const abrir = async () => {
    setAbriendo(true);
    const f = await leerArchivo(adj.clave);
    setAbriendo(false);
    if (!f) { alert(`No se pudo abrir “${adj.nombre || "el archivo"}”.`); return; }
    const bytes = atob(f.base64);
    const arr = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
    window.open(URL.createObjectURL(new Blob([arr], { type: f.mime })), "_blank");
  };
  return (
    <button onClick={abrir} className="inline-flex items-center gap-1.5 text-sm text-indigo-600 font-semibold hover:underline">
      {abriendo ? <Loader2 size={15} className="animate-spin"/> : <Paperclip size={15}/>}
      {adj.nombre || "Archivo adjunto"}
    </button>
  );
}

/* ================================================================
   VALIDACIONES (administrador)
   ================================================================ */

function Validaciones({ db, user, mutar }) {
  const [tab, setTab] = useState("constancias");
  const [revisando, setRevisando] = useState(null); // cert en revisión
  const [gradoRev, setGradoRev] = useState(null);
  const [motivo, setMotivo] = useState("");
  const [soloPend, setSoloPend] = useState(true);

  const certs = db.certs
    .filter(c => !soloPend || ["pendiente_validacion", "procesando", "revision_docente"].includes(c.estado))
    .sort((a, b) => (b.creadoEn || "").localeCompare(a.creadoEn || ""));
  const grados = db.grados.filter(g => !soloPend || g.estado === "pendiente");
  const comps = db.comp.filter(g => !soloPend || g.estado === "pendiente");
  const nombreDe = (id) => db.users.find(u => u.id === id)?.nombre || "—";

  const validarCert = async (cert) => {
    let avisarAlCelular = null;
    await mutar(d => {
      const c = d.certs.find(x => x.id === cert.id);
      c.datos = cert.datos; // correcciones del admin
      c.estado = "validada"; c.validadoPor = user.nombre; c.validadoEn = ahora(); c.motivoRechazo = null;
      c.historial.push({ fecha: ahora(), accion: "Validada por la administración", por: user.nombre });
      notificar(d, c.docenteId, `✅ Tu constancia “${c.datos.curso}” fue validada. Se sumaron ${c.datos.horas || 0} horas a tu historial.`);
      registrarActividad(d, `Se validó la constancia “${c.datos.curso}” de ${nombreDe(c.docenteId)} (${c.datos.horas || 0} h).`);
      avisarAlCelular = { id: c.docenteId, ok: true, curso: c.datos.curso };
      const h = horasValidadas(d, c.docenteId, d.config.cicloActual);
      const m = metaDe(d, c.docenteId);
      if (h >= m) registrarActividad(d, `🎉 ${nombreDe(c.docenteId)} alcanzó ${h} horas y cumplió su meta del ciclo.`);
      else if (h >= 20 && h - (Number(c.datos.horas)||0) < 20) registrarActividad(d, `${nombreDe(c.docenteId)} alcanzó ${h} horas de capacitación.`);
    });

    /* Las insignias se otorgan en un guardado aparte: si algo fallara
       ahí, la validación y las horas ya quedaron registradas y no se
       interrumpe el trabajo de quien valida. */
    try {
      await mutar(d => { otorgarLogros(d, cert.docenteId, cert.ciclo); });
    } catch { /* se otorgarán en la siguiente validación */ }
    if (avisarAlCelular) {
      enviarPush({
        destinatarios: [avisarAlCelular.id],
        titulo: "Constancia validada ✅",
        cuerpo: `“${avisarAlCelular.curso}” ya cuenta en tu historial.`,
        ruta: "cursos",
      });
    }
    setRevisando(null);
  };

  const rechazarCert = async (cert) => {
    if (!motivo.trim()) return;
    let avisarRechazo = null;
    await mutar(d => {
      const c = d.certs.find(x => x.id === cert.id);
      c.estado = "rechazada"; c.motivoRechazo = motivo.trim();
      c.historial.push({ fecha: ahora(), accion: `Rechazada · motivo: ${motivo.trim()}`, por: user.nombre });
      notificar(d, c.docenteId, `❌ Tu constancia “${c.datos.curso || c.archivoNombre}” fue rechazada. Motivo: ${motivo.trim()}`);
      avisarRechazo = { id: c.docenteId, curso: c.datos.curso || c.archivoNombre };
    });
    if (avisarRechazo) {
      enviarPush({
        destinatarios: [avisarRechazo.id],
        titulo: "Constancia rechazada",
        cuerpo: `“${avisarRechazo.curso}”. Revisa el motivo en Mis cursos.`,
        ruta: "cursos",
      });
    }
    setMotivo(""); setRevisando(null);
  };

  const eliminarCert = async (c) => {
    const eraValidada = c.estado === "validada";
    const aviso = eraValidada
      ? `Esta constancia está VALIDADA. Al eliminarla se restarán ${c.datos.horas || 0} horas del ciclo ${c.ciclo} de ${nombreDe(c.docenteId)}.\n\n¿Eliminar definitivamente?`
      : "¿Eliminar definitivamente este registro? Esta acción no se puede deshacer.";
    if (!window.confirm(aviso)) return;
    await mutar(d => {
      d.certs = d.certs.filter(x => x.id !== c.id);
      notificar(d, c.docenteId, `🗑️ La administración eliminó tu constancia “${c.datos.curso || c.archivoNombre}”${eraValidada ? ` y se restaron ${c.datos.horas || 0} horas de tu historial` : ""}.`);
      registrarActividad(d, `Se eliminó la constancia “${c.datos.curso || "sin título"}” de ${nombreDe(c.docenteId)}.`);
    });
    await eliminarArchivo(c.id);
    setRevisando(null);
  };

  const resolverGrado = async (item, coleccion, aprobar) => {
    if (!aprobar && !motivo.trim()) return;
    await mutar(d => {
      const g = d[coleccion].find(x => x.id === item.id);
      if (coleccion === "grados") g.datos = item.datos;
      if (coleccion === "comp" && compSumaHoras(item)) { g.horas = horasDeComp(item) || null; g.fecha = item.fecha || g.fecha; }
      g.estado = aprobar ? "validado" : "rechazado";
      g.motivoRechazo = aprobar ? null : motivo.trim();
      g.validadoEn = aprobar ? ahora() : null; g.validadoPor = user.nombre;
      const que = coleccion === "grados" ? `tu ${g.nivel}` : `“${g.nombre}”`;
      const extra = aprobar && coleccion === "comp" && compSumaHoras(g) && horasDeComp(g) ? ` Suma ${horasDeComp(g)} horas a tu capacitación del ciclo ${cicloDeComp(g)}.` : "";
      notificar(d, g.docenteId, aprobar ? `✅ Se validó ${que} en tu expediente académico.${extra}` : `❌ Se rechazó ${que}. Motivo: ${motivo.trim()}`);
    });
    setMotivo(""); setGradoRev(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Validaciones</h2>
          <p className="text-sm text-slate-500">Revisa y valida las constancias y títulos que suben los docentes.</p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={soloPend} onChange={e => setSoloPend(e.target.checked)} /> Solo pendientes
        </label>
      </div>
      <div className="flex gap-2">
        {[["constancias", `Constancias (${certs.length})`], ["grados", `Grados académicos (${grados.length})`], ["comp", `Formación complementaria (${comps.length})`]].map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold ${tab === k ? "bg-[#1a2340] text-white" : "bg-white border border-slate-200 text-slate-600"}`}>{l}</button>
        ))}
      </div>

      {tab === "constancias" && (
        <Card className="p-4">
          {certs.length === 0 && <p className="text-sm text-slate-400 py-6 text-center">No hay constancias {soloPend ? "pendientes de validación" : "registradas"}. Todo al día. ✨</p>}
          {certs.map(c => (
            <div key={c.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 py-2.5 border-b border-slate-100 last:border-0">
              <div className="basis-full sm:basis-auto sm:flex-1 min-w-0">
                <div className="text-sm font-medium break-words sm:truncate">{c.datos.curso || <i className="text-slate-400">Sin título</i>}
                  {c.dupFlag && <span className="ml-2 text-[10px] font-bold text-amber-600">⚠️ Posible constancia duplicada</span>}
                </div>
                <div className="text-xs text-slate-500">{nombreDe(c.docenteId)} · {c.datos.horas ?? "?"} h · {c.datos.institucion || "—"} · ciclo {c.ciclo}</div>
              </div>
              <Badge estado={c.estado} />
              <VerArchivoBtn certId={c.id} guardado={c.archivoGuardado} />
              <button className={btnSec + " !px-3 !py-1.5"} onClick={() => { setRevisando(JSON.parse(JSON.stringify(c))); setMotivo(""); }}>Revisar</button>
              <button title="Eliminar constancia" className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                onClick={() => eliminarCert(c)}><Trash2 size={16} /></button>
            </div>
          ))}
        </Card>
      )}

      {(tab === "grados" || tab === "comp") && (
        <Card className="p-4">
          {(tab === "grados" ? grados : comps).length === 0 && <p className="text-sm text-slate-400 py-6 text-center">Nada pendiente en esta sección.</p>}
          {(tab === "grados" ? grados : comps).map(g => (
            <div key={g.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 py-2.5 border-b border-slate-100 last:border-0">
              <div className="basis-full sm:basis-auto sm:flex-1 min-w-0">
                <div className="text-sm font-medium break-words">{tab === "grados" ? `${g.nivel} · ${g.datos?.programa || "—"}` : `${g.tipo}: ${g.nombre}`}</div>
                <div className="text-xs text-slate-500">{nombreDe(g.docenteId)} · {(tab === "grados" ? g.datos?.institucion : g.institucion) || "—"}</div>
              </div>
              <Badge estado={g.estado} mapa={ESTADOS_GRADO} />
              <VerArchivoBtn certId={g.id} guardado={g.archivoGuardado} />
              <button className={btnSec + " !px-3 !py-1.5"} onClick={() => { setGradoRev({ item: JSON.parse(JSON.stringify(g)), coleccion: tab === "grados" ? "grados" : "comp" }); setMotivo(""); }}>Revisar</button>
            </div>
          ))}
        </Card>
      )}

      {revisando && (
        <Modal titulo={`Revisar constancia · ${nombreDe(revisando.docenteId)}`} onClose={() => setRevisando(null)} ancho={revisando.archivoGuardado ? "max-w-6xl" : "max-w-3xl"}>
          <div className={revisando.archivoGuardado ? "grid lg:grid-cols-2 gap-5" : ""}>
          {revisando.archivoGuardado && (
            <div className="lg:sticky lg:top-4 self-start"><VistaDocumento clave={revisando.id} guardado={revisando.archivoGuardado} /></div>
          )}
          <div className="space-y-3 min-w-0">
          {(() => {
            const dups = posiblesDuplicados(db, { id: revisando.id, docenteId: revisando.docenteId, nombre: revisando.datos?.curso, folio: revisando.datos?.folio });
            if (dups.length) return <AvisoDuplicados lista={dups} />;
            return revisando.dupFlag ? <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 flex gap-2"><AlertTriangle size={16} className="shrink-0"/>Posible constancia duplicada: existe otro registro del mismo docente con curso, fecha, horas o folio coincidentes. Decide si procede validarla.</p> : null;
          })()}
          <FormularioConstancia cert={revisando} onChange={setRevisando} />
          <div className="mt-4 border-t border-slate-100 pt-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase mb-1">Historial de cambios</h4>
            {(revisando.historial || []).map((h, i) => <p key={i} className="text-xs text-slate-500">· {new Date(h.fecha).toLocaleString("es-MX")} — {h.accion} ({h.por})</p>)}
            {revisando.validadoPor && <p className="text-xs text-emerald-700 mt-1">Validada por {revisando.validadoPor} el {new Date(revisando.validadoEn).toLocaleString("es-MX")}</p>}
          </div>
          </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 justify-between">
            <button className="text-rose-600 text-sm font-semibold inline-flex items-center gap-1.5" onClick={() => eliminarCert(revisando)}><Trash2 size={15}/>Eliminar registro</button>
            <div className="flex flex-wrap gap-2 items-center">
              <input className={inputCls + " !mt-0 !w-56"} placeholder="Motivo del rechazo…" value={motivo} onChange={e => setMotivo(e.target.value)} />
              <button className={btnSec + " !text-rose-600 !border-rose-300"} disabled={!motivo.trim()} onClick={() => rechazarCert(revisando)}><XCircle size={15}/>Rechazar</button>
              <button className={btnPrim + " !bg-emerald-700 hover:!bg-emerald-800"} onClick={() => validarCert(revisando)}><ShieldCheck size={15}/>Validar y sumar horas</button>
            </div>
          </div>
        </Modal>
      )}

      {gradoRev && (
        <Modal titulo={`Revisar documento académico · ${nombreDe(gradoRev.item.docenteId)}`} onClose={() => setGradoRev(null)} ancho={gradoRev.item.archivoGuardado ? "max-w-6xl" : "max-w-2xl"}>
          <div className={gradoRev.item.archivoGuardado ? "grid lg:grid-cols-2 gap-5" : ""}>
          {gradoRev.item.archivoGuardado && (
            <div className="lg:sticky lg:top-4 self-start"><VistaDocumento clave={gradoRev.item.id} guardado={gradoRev.item.archivoGuardado} /></div>
          )}
          <div className="space-y-3 min-w-0">
          {gradoRev.coleccion === "comp" && <AvisoDuplicados lista={posiblesDuplicados(db, { id: gradoRev.item.id, docenteId: gradoRev.item.docenteId, nombre: gradoRev.item.nombre })} />}
          {gradoRev.coleccion === "grados" ? (
            <div className="grid sm:grid-cols-2 gap-3">
              {[["programa","Programa"],["institucion","Institución"],["campus","Campus"],["pais","País"],["inicio","Inicio"],["fin","Terminación"],["titulacion","Año de titulación"],["cedula","Cédula profesional"],["numTitulo","Número de título"]].map(([k,l]) => (
                <Campo key={k} label={l}><input className={inputCls} value={gradoRev.item.datos?.[k] ?? ""} onChange={e => setGradoRev(g => ({ ...g, item: { ...g.item, datos: { ...g.item.datos, [k]: e.target.value || null } } }))} /></Campo>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">{gradoRev.item.tipo}: <b>{gradoRev.item.nombre}</b> · {gradoRev.item.institucion || "—"} · {fmtFecha(gradoRev.item.fecha)} {gradoRev.item.duracion ? `· ${gradoRev.item.duracion}` : ""}</p>
              {compSumaHoras(gradoRev.item) && (
                <div className="grid sm:grid-cols-2 gap-3 items-end">
                  <Campo label="Horas del diplomado (revísalas en el documento)">
                    <input className={inputCls} type="number" min="0" value={gradoRev.item.horas ?? (horasDeComp(gradoRev.item) || "")}
                      onChange={e => setGradoRev(g => ({ ...g, item: { ...g.item, horas: e.target.value === "" ? null : Number(e.target.value) } }))} />
                  </Campo>
                  <Campo label="Fecha del diplomado">
                    <input className={inputCls} type="date" value={gradoRev.item.fecha || ""}
                      onChange={e => setGradoRev(g => ({ ...g, item: { ...g.item, fecha: e.target.value || null } }))} />
                  </Campo>
                  <p className="sm:col-span-2 text-xs text-emerald-700">Al validarlo suma {horasDeComp(gradoRev.item) || 0} horas al ciclo {cicloDeComp(gradoRev.item)}.</p>
                </div>
              )}
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2 justify-end items-center">
            <input className={inputCls + " !mt-0 !w-56"} placeholder="Motivo del rechazo…" value={motivo} onChange={e => setMotivo(e.target.value)} />
            <button className={btnSec + " !text-rose-600 !border-rose-300"} disabled={!motivo.trim()} onClick={() => resolverGrado(gradoRev.item, gradoRev.coleccion, false)}>Rechazar</button>
            <button className={btnPrim + " !bg-emerald-700 hover:!bg-emerald-800"} onClick={() => resolverGrado(gradoRev.item, gradoRev.coleccion, true)}>Validar</button>
          </div>
          </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ================================================================
   GESTIÓN DE DOCENTES (administrador)
   ================================================================ */

function Docentes({ db, mutar, irA, esAdmin = true }) {
  const [editando, setEditando] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errAlta, setErrAlta] = useState("");
  const [orden, setOrden] = useState("az");
  const [qD, setQD] = useState("");
  const [respaldando, setRespaldando] = useState(null);

  /* Orden por APELLIDO: en México se usan dos apellidos al final del
     nombre, así que se toman las dos últimas palabras. Con nombres
     compuestos ("Yahaira Aracely Domínguez Tello") esto acierta, mientras
     que tomar todo menos la primera palabra fallaría. */
  const claveApellido = (n) => {
    const ps = (n || "").trim().split(/\s+/);
    if (ps.length <= 1) return n || "";
    const apellidos = ps.length >= 3 ? ps.slice(-2) : ps.slice(-1);
    const nombres = ps.slice(0, ps.length - apellidos.length);
    return apellidos.join(" ") + " " + nombres.join(" ");
  };
  const cmp = (a, b) => a.localeCompare(b, "es", { sensitivity: "base" });

  const docentes = db.users.filter(u => u.rol === "docente")
    .filter(u => !qD || normTexto(u.nombre).includes(normTexto(qD))
      || normTexto(u.email).includes(normTexto(qD))
      || normTexto(u.area || "").includes(normTexto(qD)))
    .sort((a, b) => {
      if (orden === "az") return cmp(a.nombre || "", b.nombre || "");
      if (orden === "za") return cmp(b.nombre || "", a.nombre || "");
      if (orden === "apellido") return cmp(claveApellido(a.nombre), claveApellido(b.nombre));
      if (orden === "area") return cmp(a.area || "zzz", b.area || "zzz") || cmp(a.nombre || "", b.nombre || "");
      if (orden === "expediente") return completitudExpediente(db, a.id).pct - completitudExpediente(db, b.id).pct;
      return 0;
    });

  // Respaldo del expediente de un solo docente
  const respaldarDocente = async (u) => {
    setRespaldando(u.id);
    try { await generarRespaldoDocente(db, u); }
    catch (e) { alert("No se pudo generar el respaldo: " + e.message); }
    setRespaldando(null);
  };

  const guardar = async () => {
    const e = editando;
    if (!e.nombre.trim() || !e.email.trim()) return;
    if (!e.id && !e.nuevaPass) { setErrAlta("Escribe una contraseña inicial para la cuenta."); return; }
    if (e.nuevaPass && problemaPass(e.nuevaPass)) { setErrAlta(problemaPass(e.nuevaPass)); return; }
    setGuardando(true); setErrAlta("");
    try {
      if (e.id) {
        const original = db.users.find(x => x.id === e.id);
        if (e.email.trim() !== original.email) {
          await cambiarEmailDocente({ id: e.id, email: e.email.trim() });
        }
        if (e.nuevaPass) {
          await restablecerPassword({ id: e.id, password: e.nuevaPass });
        }
        await mutar(d => {
          const u = d.users.find(x => x.id === e.id);
          Object.assign(u, { nombre: e.nombre, email: e.email.trim(), area: e.area, asignaturas: e.asignaturas, sexo: e.sexo || "" });
          // El tratamiento se recalcula en el servidor; aquí solo se ajusta el género para verlo al momento
          const fem = e.sexo === "M";
          if (/^Mtr[oa]\.$/.test(u.tratamiento || "")) u.tratamiento = fem ? "Mtra." : "Mtro.";
          if (/^Dra?\.$/.test(u.tratamiento || "")) u.tratamiento = fem ? "Dra." : "Dr.";
        });
      } else {
        // Crea la cuenta real (correo + contraseña) mediante la función Edge
        const creado = await crearDocente({
          email: e.email.trim(), password: e.nuevaPass,
          nombre: e.nombre, area: e.area || "", asignaturas: e.asignaturas || "",
        });
        await mutar(d => {
          const u = d.users.find(x => x.id === creado.id);
          if (u) Object.assign(u, { nombre: e.nombre, area: e.area || "", asignaturas: e.asignaturas || "", sexo: e.sexo || "", creadoEn: ahora() });
          else d.users.push({ id: creado.id, nombre: e.nombre, email: e.email.trim(), rol: "docente", area: e.area || "", asignaturas: e.asignaturas || "", sexo: e.sexo || "", activo: true, creadoEn: ahora() });
          registrarActividad(d, `Se dio de alta al docente ${e.nombre}.`);
        });
      }
      setEditando(null);
    } catch (err) {
      setErrAlta(err.message);
    }
    setGuardando(false);
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{esAdmin ? "Docentes y administrativos" : "Expedientes docentes"}</h2>
          <p className="text-sm text-slate-500">{esAdmin ? "Cuentas del personal, sus datos y su expediente." : "Consulta el expediente académico de cada docente."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {esAdmin && <button className={btnSec} onClick={async () => {
            /* Excel con los nombres completos del personal activo:
               docentes y personal administrativo, en orden alfabético. */
            const XLSX = await import("xlsx");
            // Dos columnas: el nombre solo y el nombre con su título (Ing. …, Mtra. …);
            // si la persona no tiene títulos validados, ambas columnas dicen lo mismo
            const filas = db.users
              .filter(u => u.activo !== false && (u.rol === "docente" || u.rol === "personal_administrativo") && (u.nombre || "").trim())
              .map(u => { const n = u.nombre.replace(/\s+/g, " ").trim(); return [n, u.tratamiento ? `${u.tratamiento} ${n}` : n]; })
              .sort((a, b) => a[0].localeCompare(b[0], "es"));
            const hoja = XLSX.utils.aoa_to_sheet([["Nombre completo", "Nombre con título"], ...filas]);
            hoja["!cols"] = [0, 1].map(i => ({ wch: Math.max(18, ...filas.map(f => f[i].length + 2)) }));
            const libro = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(libro, hoja, "Personal");
            XLSX.writeFile(libro, `Personal_CBTA291_${new Date().toLocaleDateString("en-CA", { timeZone: "America/Cancun" })}.xlsx`);
          }}><Download size={15}/>Descargar listado (Excel)</button>}
          {esAdmin && <button className={btnPrim} onClick={() => setEditando({ nombre: "", email: "", area: "", asignaturas: "", nuevaPass: "" })}><Plus size={15}/>Agregar docente</button>}
        </div>
      </div>
      <Card className="p-4">
        <div className="flex flex-wrap gap-2 items-center pb-3 mb-1 border-b border-slate-100">
          <div className="relative flex-1 min-w-[160px]">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar docente…" value={qD} onChange={e => setQD(e.target.value)} />
          </div>
          <select className={inputCls + " !mt-0 !w-auto"} value={orden} onChange={e => setOrden(e.target.value)}>
            <option value="az">A – Z por nombre</option>
            <option value="za">Z – A por nombre</option>
            <option value="apellido">A – Z por apellido</option>
            <option value="area">Por área</option>
            <option value="expediente">Expediente menos completo</option>
          </select>
          <span className="text-xs text-slate-400">{docentes.length}</span>
        </div>
        {docentes.length === 0 && <p className="text-sm text-slate-400 py-6 text-center">No hay docentes que coincidan.</p>}
        {docentes.map(u => {
          const exp = completitudExpediente(db, u.id);
          return (
            <div key={u.id} className={`flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 py-2.5 border-b border-slate-100 last:border-0 ${!u.activo ? "opacity-50" : ""}`}>
              {/* En el celular, el nombre ocupa su propio renglón y los botones van debajo */}
              <div className="flex items-center gap-3 basis-full sm:basis-auto sm:flex-1 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#1a2340] text-white flex items-center justify-center text-sm font-bold shrink-0">{u.nombre.split(" ").map(p=>p[0]).slice(0,2).join("")}</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium break-words sm:truncate">{nombreT(u)} {!u.activo && <span className="text-[10px] font-bold text-rose-500">DESACTIVADO</span>}</div>
                  <div className="text-xs text-slate-500 truncate">{u.email}</div>
                  <div className="text-xs text-slate-500 truncate">{u.area || "Sin área"} · Expediente {exp.pct}%</div>
                </div>
              </div>
              <div className="flex items-center gap-1 pl-12 sm:pl-0 shrink-0">
              <button className={btnSec + " !px-3 !py-1.5"} onClick={() => irA("expediente_docente", u.id)}><FolderOpen size={14}/>Expediente</button>
              {esAdmin && <>
                <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Respaldar expediente en ZIP"
                  disabled={respaldando === u.id} onClick={() => respaldarDocente(u)}>
                  {respaldando === u.id ? <Loader2 size={15} className="animate-spin"/> : <Download size={15}/>}
                </button>
                <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title="Editar" onClick={() => setEditando({ ...u, nuevaPass: "" })}><Pencil size={15}/></button>
                <button className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500" title={u.activo ? "Desactivar" : "Reactivar"}
                  onClick={() => mutar(d => { const x = d.users.find(y => y.id === u.id); x.activo = !x.activo; })}>
                  {u.activo ? <XCircle size={15}/> : <CheckCircle2 size={15}/>}
                </button>
              </>}
              </div>
            </div>
          );
        })}
      </Card>
      {editando && (
        <Modal titulo={editando.id ? "Editar docente" : "Agregar docente"} onClose={() => setEditando(null)}>
          <div className="grid sm:grid-cols-2 gap-3">
            <Campo label="Nombre completo"><input className={inputCls} value={editando.nombre} onChange={e => setEditando({ ...editando, nombre: e.target.value })} /></Campo>
            <Campo label="Correo institucional"><input className={inputCls} type="email" value={editando.email} onChange={e => setEditando({ ...editando, email: e.target.value })} /></Campo>
            <Campo label="Área o academia"><input className={inputCls} value={editando.area || ""} onChange={e => setEditando({ ...editando, area: e.target.value })} /></Campo>
            <Campo label="Sexo (para Mtro./Mtra., Dr./Dra.)">
              <select className={inputCls} value={editando.sexo || ""} onChange={e => setEditando({ ...editando, sexo: e.target.value })}>
                <option value="">Sin indicar</option><option value="H">Hombre</option><option value="M">Mujer</option>
              </select>
            </Campo>
            <Campo label="Asignatura(s) que imparte"><input className={inputCls} value={editando.asignaturas || ""} onChange={e => setEditando({ ...editando, asignaturas: e.target.value })} /></Campo>
            <Campo label={editando.id ? "Nueva contraseña (opcional)" : "Contraseña inicial"}><input className={inputCls} value={editando.nuevaPass} onChange={e => setEditando({ ...editando, nuevaPass: e.target.value })} placeholder={editando.id ? "Dejar en blanco para no cambiar" : `Mínimo ${PASS_MIN} caracteres, letras y números`} /></Campo>
          </div>
          {errAlta && <p className="text-sm text-rose-600 mt-3 flex items-center gap-1.5"><AlertTriangle size={14} />{errAlta}</p>}
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setEditando(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={guardar}>
              {guardando && <Loader2 size={14} className="animate-spin" />}Guardar
            </button>
          </div>
        </Modal>
      )}

      {/* El personal administrativo vive aquí, junto a los docentes:
          son las dos clases de personal con cuenta en el portal. */}
      {esAdmin && <PersonalAdministrativo db={db} mutar={mutar} />}
    </div>
  );
}

/* ================================================================
   PERFIL ACADÉMICO DEL DOCENTE (expediente)
   ================================================================ */

function PerfilAcademico({ db, user, docenteId, mutar, editable }) {
  const docente = db.users.find(u => u.id === docenteId);
  const [subiendo, setSubiendo] = useState(null); // { nivel } o { comp:true }
  const [form, setForm] = useState(null);
  const [procesandoIA, setProcesandoIA] = useState(false);
  const [err, setErr] = useState("");
  const inputRef = useRef();
  const exp = completitudExpediente(db, docenteId);
  const gradoDe = (nivel) => db.grados.find(g => g.docenteId === docenteId && g.nivel === nivel);
  const misComp = db.comp.filter(c => c.docenteId === docenteId);

  /* Cédulas de cada grado y constancia de situación fiscal. Se anotan
     en el perfil del docente (no en el grado, que una vez validado ya
     no se modifica). La constancia fiscal se guarda como csf_<docente>_…
     y solo la abren el docente, RH y la administración. */
  const cedulas = docente?.cedulas || {};
  const csf = docente?.csf || null;
  const extraRef = useRef();
  const [extra, setExtra] = useState(null);           // { tipo: "cedula", nivel } | { tipo: "csf" }
  const [subiendoExtra, setSubiendoExtra] = useState("");
  const nombreBase = nombreSeguro(docente?.nombre || "docente", 40);
  const elegirExtra = (obj) => { setExtra(obj); if (extraRef.current) { extraRef.current.value = ""; extraRef.current.click(); } };
  const subirExtra = async (file) => {
    if (!file || !extra) return;
    const permitidos = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
    if (!permitidos.includes(file.type)) { alert("Formatos permitidos: PDF, JPG, JPEG o PNG."); return; }
    const llave = extra.tipo === "csf" ? "csf" : extra.nivel;
    setSubiendoExtra(llave);
    try {
      const base64 = await leerComoBase64(file);
      const clave = extra.tipo === "csf" ? `csf_${docenteId}_${uid()}` : `ced_${uid()}`;
      const r = await guardarArchivo(clave, base64, file.type, file.name);
      if (!r.guardado) { alert("No se pudo subir: " + (r.error || "error desconocido")); return; }
      const registro = { clave, nombre: file.name, cargadaEn: ahora() };
      // La versión anterior se toma de los datos más recientes (no de la
      // pantalla), para borrarla aunque se suban dos archivos seguidos.
      let anterior = null;
      await mutar(d => {
        const u = d.users.find(x => x.id === docenteId);
        if (!u) return;
        if (extra.tipo === "csf") { anterior = u.csf || null; u.csf = registro; }
        else { anterior = u.cedulas?.[extra.nivel] || null; u.cedulas = { ...(u.cedulas || {}), [extra.nivel]: registro }; }
      });
      if (anterior?.clave && anterior.clave !== clave) eliminarArchivo(anterior.clave);
    } catch (e) { alert("No se pudo subir: " + e.message); }
    finally { setSubiendoExtra(""); setExtra(null); }
  };
  const diasDesde = (iso) => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null;

  /* La administración general (dirección) puede borrar títulos, cédulas,
     la constancia fiscal y la formación complementaria de un docente. */
  const puedeBorrar = user?.rol === "admin";
  const btnBorrar = (titulo, fn) => (
    <button onClick={fn} className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50" title={titulo}><Trash2 size={15} /></button>
  );
  const borrarGrado = async (g) => {
    const ced = cedulas[g.nivel];
    if (!confirmarBorrado(`¿Borrar el título de ${g.nivel} de ${docente?.nombre || "este docente"}?${ced ? "\n\nTambién se borrará su cédula." : ""}\n\nEsta acción no se puede deshacer.`)) return;
    await mutar(d => {
      d.grados = d.grados.filter(x => x.id !== g.id);
      const u = d.users.find(x => x.id === docenteId);
      if (u?.cedulas?.[g.nivel]) { const c = { ...u.cedulas }; delete c[g.nivel]; u.cedulas = c; }
    });
    await eliminarArchivo(g.id);
    if (ced?.clave) await eliminarArchivo(ced.clave);
  };
  const borrarCedula = async (nivel) => {
    const ced = cedulas[nivel];
    if (!ced || !confirmarBorrado(`¿Borrar la cédula de ${nivel}?\n\nEsta acción no se puede deshacer.`)) return;
    await mutar(d => {
      const u = d.users.find(x => x.id === docenteId);
      if (u?.cedulas) { const c = { ...u.cedulas }; delete c[nivel]; u.cedulas = c; }
    });
    await eliminarArchivo(ced.clave);
  };
  const borrarCsf = async () => {
    if (!csf || !confirmarBorrado("¿Borrar la constancia de situación fiscal?\n\nEsta acción no se puede deshacer.")) return;
    await mutar(d => { const u = d.users.find(x => x.id === docenteId); if (u) delete u.csf; });
    await eliminarArchivo(csf.clave);
  };
  /* Corregir horas y fecha de un diplomado (también ya validado) */
  const [editComp, setEditComp] = useState(null);      // { id, horas, fecha }
  const guardarEditComp = async () => {
    const h = Number(editComp.horas);
    if (!(h >= 0)) { alert("Escribe un número de horas válido."); return; }
    if (!editComp.fecha) { alert("Escribe la fecha del diplomado."); return; }
    await mutar(d => {
      const c = d.comp.find(x => x.id === editComp.id);
      if (!c) return;
      const antes = horasDeComp(c);
      c.horas = h || null; c.fecha = editComp.fecha;
      if (c.estado === "validado" && antes !== h)
        notificar(d, c.docenteId, `✏️ La administración ajustó las horas de “${c.nombre}”: ${antes} → ${h} h (ciclo ${cicloDeComp(c)}).`);
    });
    setEditComp(null);
  };
  const borrarComp = async (c) => {
    if (!confirmarBorrado(`¿Borrar “${c.nombre}” de la formación complementaria?\n\nEsta acción no se puede deshacer.`)) return;
    await mutar(d => { d.comp = d.comp.filter(x => x.id !== c.id); });
    if (c.archivoGuardado) await eliminarArchivo(c.id);
  };

  const cargarDoc = async (file) => {
    if (!file) return;
    const permitidos = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
    if (!permitidos.includes(file.type)) { setErr("Formatos permitidos: PDF, JPG, JPEG o PNG."); return; }
    setErr(""); setProcesandoIA(true);
    try {
      const base64 = await leerComoBase64(file);
      const id = uid();
      const guardado = await guardarArchivo(id, base64, file.type, file.name);
      let datos = {}, fallo = false;
      try { datos = await extraerConIA({ base64, mime: file.type === "image/jpg" ? "image/jpeg" : file.type, tipo: "titulo" }); }
      catch { fallo = true; }
      if (subiendo.comp) {
        setForm({ id, comp: true, archivoGuardado: guardado.guardado, archivoNombre: file.name, tipo: "Diplomado",
          nombre: datos.programa || "", institucion: datos.institucion || "", fecha: datos.fecha_expedicion || "", duracion: "" , iaFallo: fallo });
      } else {
        setForm({ id, nivel: subiendo.nivel, archivoGuardado: guardado.guardado, archivoNombre: file.name, iaFallo: fallo,
          datos: { programa: datos.programa ?? null, institucion: datos.institucion ?? null, campus: datos.campus ?? null,
            pais: datos.pais ?? null, inicio: datos.fecha_terminacion ? null : null, fin: datos.fecha_terminacion ?? null,
            titulacion: (datos.fecha_expedicion || "").slice(0, 4) || null, cedula: datos.cedula ?? null, numTitulo: datos.num_titulo ?? null },
          detectados: Object.entries(datos).filter(([_, v]) => v !== null && v !== "").map(([k]) => k) });
      }
    } catch (e) { setErr("No se pudo procesar el documento: " + e.message); }
    setProcesandoIA(false);
  };

  const enviarGrado = async () => {
    await mutar(d => {
      d.grados = d.grados.filter(g => !(g.docenteId === docenteId && g.nivel === form.nivel)); // reemplaza registro previo
      d.grados.push({ id: form.id, docenteId, nivel: form.nivel, datos: form.datos, archivoGuardado: form.archivoGuardado,
        archivoNombre: form.archivoNombre, estado: "pendiente", cargadoEn: ahora(), motivoRechazo: null });
      d.users.filter(u => esRolValidador(u.rol) && u.activo).forEach(a => notificar(d, a.id, `🎓 ${docente.nombre} cargó su ${form.nivel} para validación.`));
      registrarActividad(d, `${docente.nombre} registró su ${form.nivel}.`);
    });
    setForm(null); setSubiendo(null);
  };

  const enviarComp = async () => {
    if (!form.nombre.trim()) { setErr("Escribe el nombre del estudio."); return; }
    const horasDip = Number(form.horas);
    if (form.tipo === "Diplomado" && !(horasDip > 0)) { setErr("Escribe cuántas horas tiene el diplomado (vienen en el documento)."); return; }
    if (form.tipo === "Diplomado" && !form.fecha) { setErr("Escribe la fecha del diplomado: con ella se sabe a qué ciclo suman sus horas."); return; }
    await mutar(d => {
      d.comp.push({ id: form.id, docenteId, tipo: form.tipo, nombre: form.nombre, institucion: form.institucion,
        fecha: form.fecha || null, duracion: form.duracion || null, horas: form.tipo === "Diplomado" ? horasDip : null,
        archivoGuardado: form.archivoGuardado,
        archivoNombre: form.archivoNombre, estado: "pendiente", cargadoEn: ahora() });
      d.users.filter(u => esRolValidador(u.rol) && u.activo).forEach(a => notificar(d, a.id, `📜 ${docente.nombre} registró formación complementaria: ${form.nombre}.`));
    });
    setForm(null); setSubiendo(null); setErr("");
  };

  /* Si se sale del formulario sin enviar, se borra el documento que ya
     se había guardado al elegirlo (si no, queda como archivo sobrante). */
  const descartarForm = () => {
    if (form?.archivoGuardado && form?.id) eliminarArchivo(form.id);
    setForm(null);
  };

  const iconoEstado = (g) => {
    if (!g) return <span className="text-slate-300">○</span>;
    if (g.estado === "validado") return <span className="text-emerald-600">✓</span>;
    if (g.estado === "rechazado") return <span className="text-rose-500">✕</span>;
    return <span className="text-amber-500">◐</span>;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Mi perfil académico</h2>
          <p className="text-sm text-slate-500">Tus títulos, cédulas, formación complementaria y constancia de situación fiscal.</p>
        </div>
        <div className="text-sm font-semibold px-3 py-1.5 rounded-xl bg-white border border-slate-200">
          Expediente docente: <span className={exp.pct === 100 ? "text-emerald-600" : "text-[#E8871E]"}>{exp.pct}%</span>
        </div>
      </div>

      {/* Perfil profesional */}
      <Card className="p-5">
        <h3 className="font-bold text-sm mb-3 flex items-center gap-2"><User size={16}/>Perfil profesional</h3>
        <div className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
          <div><span className="text-slate-400 text-xs block">Nombre</span>{docente.nombre}</div>
          <div><span className="text-slate-400 text-xs block">Correo institucional</span>{docente.email}</div>
          <div><span className="text-slate-400 text-xs block">Área / academia</span>{docente.area || "—"}</div>
          <div><span className="text-slate-400 text-xs block">Asignaturas</span>{docente.asignaturas || "—"}</div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {exp.partes.map(p => (
            <span key={p.nombre} className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${p.ok ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
              {p.ok ? "✓" : "—"} {p.nombre}{!p.cuenta && <span className="font-normal opacity-70"> · no cuenta</span>}
            </span>
          ))}
        </div>
      </Card>

      {/* Línea de formación */}
      <Card className="p-5">
        <h3 className="font-bold text-sm mb-4 flex items-center gap-2"><GraduationCap size={16}/>Formación académica</h3>
        <div className="space-y-1">
          {NIVELES.map((nivel, i) => {
            const g = gradoDe(nivel);
            return (
              <React.Fragment key={nivel}>
                {i > 0 && <div className="ml-3.5 h-4 border-l-2 border-slate-200" />}
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full border-2 border-slate-300 flex items-center justify-center text-sm font-bold bg-white shrink-0">{iconoEstado(g)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm">{nivel}</span>
                      {g && <Badge estado={g.estado} mapa={ESTADOS_GRADO} />}
                      {!g && <span className="text-xs text-slate-400">Sin registrar</span>}
                    </div>
                    {g && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        {g.datos?.programa || "Programa por confirmar"} · {g.datos?.institucion || "—"} {g.datos?.titulacion ? `· ${g.datos.titulacion}` : ""}
                        {g.estado === "rechazado" && g.motivoRechazo && <span className="block text-rose-600">Motivo del rechazo: {g.motivoRechazo}</span>}
                      </div>
                    )}
                    {g && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-slate-600">Cédula:</span>
                        {cedulas[nivel]
                          ? <>
                              <span className="text-emerald-700">cargada el {fmtFecha(cedulas[nivel].cargadaEn)}</span>
                              <VerArchivoBtn certId={cedulas[nivel].clave} guardado />
                              <DescargarArchivoBtn clave={cedulas[nivel].clave} guardado nombre={`${nombreBase}_Cedula_${nombreSeguro(nivel, 20)}`} />
                              {puedeBorrar && btnBorrar(`Borrar cédula de ${nivel}`, () => borrarCedula(nivel))}
                            </>
                          : <span className="text-slate-400">sin cargar</span>}
                        {editable && (
                          <button className="ml-1 inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                            disabled={!!subiendoExtra} onClick={() => elegirExtra({ tipo: "cedula", nivel })}>
                            {subiendoExtra === nivel ? <Loader2 size={12} className="animate-spin"/> : <Upload size={12}/>}
                            {cedulas[nivel] ? "Reemplazar" : "Subir cédula"}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {g?.archivoGuardado && (
                    <div className="flex shrink-0">
                      <VerArchivoBtn certId={g.id} guardado={g.archivoGuardado} />
                      <DescargarArchivoBtn clave={g.id} guardado={g.archivoGuardado}
                        nombre={`${nombreSeguro(docente?.nombre || "docente", 40)}_${nombreSeguro(nivel, 20)}`} />
                    </div>
                  )}
                  {g && puedeBorrar && btnBorrar(`Borrar título de ${nivel}`, () => borrarGrado(g))}
                  {editable && (!g || g.estado === "rechazado") && (
                    <button className={btnSec + " !px-3 !py-1.5 shrink-0"} onClick={() => { setSubiendo({ nivel }); setForm(null); setErr(""); }}>
                      <Upload size={13}/>{g ? "Volver a subir" : "Subir documento"}
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>
      </Card>

      {/* Constancia de situación fiscal */}
      <Card className="p-5">
        <input ref={extraRef} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={e => subirExtra(e.target.files[0])} />
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="font-bold text-sm flex items-center gap-2"><FileText size={16}/>Constancia de situación fiscal</h3>
          {editable && (
            <button className={btnSec + " !px-3 !py-1.5"} disabled={!!subiendoExtra} onClick={() => elegirExtra({ tipo: "csf" })}>
              {subiendoExtra === "csf" ? <Loader2 size={13} className="animate-spin"/> : <Upload size={13}/>}{csf ? "Actualizar" : "Subir constancia"}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400 mb-2">Constancia del SAT actualizada (PDF o imagen). Solo la ven tú y la administración.</p>
        {!csf
          ? <p className="text-sm text-slate-400 py-1">Sin cargar todavía.</p>
          : (() => {
              const dias = diasDesde(csf.cargadaEn);
              const vieja = dias !== null && dias > 90;
              return (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">Cargada el {fmtFecha(csf.cargadaEn)}</span>
                  <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${vieja ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {vieja ? "Conviene actualizarla (más de 3 meses)" : "Actualizada"}
                  </span>
                  <VerArchivoBtn certId={csf.clave} guardado />
                  <DescargarArchivoBtn clave={csf.clave} guardado nombre={`${nombreBase}_Constancia_situacion_fiscal`} />
                  {puedeBorrar && btnBorrar("Borrar constancia de situación fiscal", borrarCsf)}
                </div>
              );
            })()}
      </Card>

      {/* Formación complementaria */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-sm flex items-center gap-2"><Star size={16}/>Formación complementaria</h3>
          {editable && <button className={btnSec + " !px-3 !py-1.5"} onClick={() => { setSubiendo({ comp: true }); setForm(null); setErr(""); }}><Plus size={13}/>Agregar</button>}
        </div>
        <p className="text-xs text-slate-400 mb-2">Especialidades, diplomados y certificaciones. No se contabilizan como grados académicos. Los <b>diplomados</b> validados sí suman horas de capacitación.</p>
        {misComp.length === 0 && <p className="text-sm text-slate-400 py-2">Sin registros todavía.</p>}
        {misComp.map(c => (
          <div key={c.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5 py-2 border-b border-slate-100 last:border-0 text-sm">
            <span className="text-[11px] font-bold text-slate-400 uppercase sm:w-24 shrink-0 order-1 sm:order-none">{c.tipo}</span>
            {/* En el celular el nombre ocupa todo el ancho y los botones van debajo */}
            <div className="basis-full sm:basis-auto sm:flex-1 min-w-0 order-2 sm:order-none">
              <div className="font-medium break-words sm:truncate">{c.nombre}</div>
              <div className="text-xs text-slate-500">{c.institucion || "—"} · {fmtFecha(c.fecha)} {compSumaHoras(c) ? `· ${horasDeComp(c) || "?"} h · suma horas al ciclo ${cicloDeComp(c)}` : c.duracion ? `· ${c.duracion}` : ""}</div>
            </div>
            <div className="flex items-center gap-1 order-3 sm:order-none">
            <Badge estado={c.estado} mapa={ESTADOS_GRADO} />
            {puedeBorrar && compSumaHoras(c) && (
              <button onClick={() => setEditComp({ id: c.id, horas: horasDeComp(c) || "", fecha: c.fecha || "" })}
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50" title="Corregir horas y fecha"><Pencil size={15} /></button>
            )}
            <VerArchivoBtn certId={c.id} guardado={c.archivoGuardado} />
            <DescargarArchivoBtn clave={c.id} guardado={c.archivoGuardado}
              nombre={`${nombreSeguro(docente?.nombre || "docente", 40)}_${nombreSeguro(c.tipo || "Formacion", 20)}_${nombreSeguro(c.nombre || "documento", 40)}`} />
            {puedeBorrar && btnBorrar("Borrar", () => borrarComp(c))}
            </div>
          </div>
        ))}
        {editComp && (() => {
          const c = misComp.find(x => x.id === editComp.id);
          return (
            <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
              <p className="text-sm font-semibold">Corregir diplomado: {c?.nombre}</p>
              <div className="grid sm:grid-cols-2 gap-3">
                <Campo label="Horas"><input className={inputCls} type="number" min="0" value={editComp.horas} onChange={e => setEditComp({ ...editComp, horas: e.target.value })} /></Campo>
                <Campo label="Fecha"><input className={inputCls} type="date" value={editComp.fecha} onChange={e => setEditComp({ ...editComp, fecha: e.target.value })} /></Campo>
              </div>
              <p className="text-xs text-slate-500">{editComp.fecha ? `Contará en el ciclo ${cicloDeFecha(editComp.fecha)}.` : ""} {c?.estado === "validado" ? "Ya está validado: el cambio se refleja de inmediato en sus horas y se le avisa al docente." : "Las horas se sumarán cuando se valide."}</p>
              <div className="flex justify-end gap-2">
                <button className={btnSec} onClick={() => setEditComp(null)}>Cancelar</button>
                <button className={btnPrim} onClick={guardarEditComp}>Guardar</button>
              </div>
            </div>
          );
        })()}
      </Card>

      {/* Modal de carga */}
      {subiendo && (
        <Modal titulo={subiendo.comp ? "Agregar formación complementaria" : `Subir documento de ${subiendo.nivel}`} onClose={() => { setSubiendo(null); descartarForm(); }}>
          {!form && (
            <div className="text-center py-4">
              <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={e => cargarDoc(e.target.files[0])} />
              {procesandoIA
                ? <div className="py-6"><Loader2 size={28} className="mx-auto animate-spin text-[#E8871E] mb-2" /><p className="text-sm">La IA está leyendo el documento…</p></div>
                : <>
                    <p className="text-sm text-slate-600 mb-3">{subiendo.comp ? "Sube el documento acreditativo (opcional pero recomendado)." : `Sube el ${subiendo.nivel === "Licenciatura" ? "título" : "grado"} en PDF, JPG, JPEG o PNG. La IA extraerá los datos para que los revises.`}</p>
                    <button className={btnPrim} onClick={() => inputRef.current.click()}><Upload size={15}/>Elegir archivo</button>
                    {subiendo.comp && <button className={btnSec + " ml-2"} onClick={() => setForm({ id: uid(), comp: true, tipo: "Diplomado", nombre: "", institucion: "", fecha: "", duracion: "", archivoGuardado: false })}>Capturar sin documento</button>}
                  </>}
              {err && <p className="text-sm text-rose-600 mt-3">{err}</p>}
            </div>
          )}
          {form && !form.comp && (
            <div className="space-y-3">
              {form.iaFallo ? <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">La IA no pudo leer este documento; captura los datos manualmente.</p>
                : <p className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2">Revisa los datos detectados. Los campos vacíos no aparecieron en el documento: la IA no inventa información.</p>}
              <div className="grid sm:grid-cols-2 gap-3">
                {[["programa","Nombre del programa"],["institucion","Institución educativa"],["campus","Campus (si aplica)"],["pais","País"],["inicio","Año/fecha de inicio"],["fin","Año/fecha de terminación"],["titulacion","Año de titulación / grado"],["cedula","Cédula profesional (si existe)"],["numTitulo","Número de título (si aparece)"]].map(([k,l]) => (
                  <Campo key={k} label={l}><input className={inputCls} value={form.datos[k] ?? ""} onChange={e => setForm(f => ({ ...f, datos: { ...f.datos, [k]: e.target.value || null } }))} /></Campo>
                ))}
              </div>
              <div className="flex justify-end gap-2"><button className={btnSec} onClick={descartarForm}>Atrás</button>
                <button className={btnPrim} onClick={enviarGrado}>Enviar a validación</button></div>
            </div>
          )}
          {form && form.comp && (
            <div className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <Campo label="Tipo"><select className={inputCls} value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}>
                  {["Especialidad","Diplomado","Certificación","Otro estudio"].map(t => <option key={t}>{t}</option>)}</select></Campo>
                <Campo label="Nombre"><input className={inputCls} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} /></Campo>
                <Campo label="Institución"><input className={inputCls} value={form.institucion} onChange={e => setForm({ ...form, institucion: e.target.value })} /></Campo>
                <Campo label="Fecha"><input className={inputCls} type="date" value={form.fecha || ""} onChange={e => setForm({ ...form, fecha: e.target.value })} /></Campo>
                {form.tipo === "Diplomado"
                  ? <Campo label="Horas del diplomado"><input className={inputCls} type="number" min="1" value={form.horas ?? ""} onChange={e => setForm({ ...form, horas: e.target.value })} placeholder="p. ej. 120" /></Campo>
                  : <Campo label="Duración (si aplica)"><input className={inputCls} value={form.duracion || ""} onChange={e => setForm({ ...form, duracion: e.target.value })} placeholder="p. ej. 2 años" /></Campo>}
              </div>
              <p className="text-xs text-slate-500">
                {form.tipo === "Diplomado"
                  ? <>✅ Los diplomados <b>suman horas de capacitación</b> cuando se validan, en el ciclo de su fecha{form.fecha ? ` (${cicloDeFecha(form.fecha)})` : ""}.</>
                  : "Las especialidades, certificaciones y otros estudios se registran en tu expediente, pero no suman horas de capacitación."}
              </p>
              {err && <p className="text-sm text-rose-600">{err}</p>}
              <div className="flex justify-end gap-2"><button className={btnSec} onClick={descartarForm}>Atrás</button>
                <button className={btnPrim} onClick={enviarComp}>Enviar a validación</button></div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

/* ================================================================
   EXPEDIENTE INTEGRAL (vista del administrador)
   ================================================================ */

/* La dirección corrige los datos de una constancia ya registrada (por
   ejemplo, una fecha que la IA leyó mal). El ciclo solo se recalcula
   si se cambia alguna fecha. */
function EditarConstanciaAdmin({ cert, docente, user, mutar }) {
  const [edit, setEdit] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const FECHAS = ["fecha_emision", "fecha_termino", "fecha_inicio"];
  const cambioFecha = edit && FECHAS.some(k => (edit.datos[k] || null) !== (cert.datos[k] || null));
  const cicloNuevo = edit ? (cambioFecha && tieneFechaDeCiclo(edit.datos) ? cicloDeConstancia(edit.datos) : cert.ciclo) : cert.ciclo;

  const guardar = async () => {
    setGuardando(true);
    const cambios = Object.keys(edit.datos).filter(k => String(edit.datos[k] ?? "") !== String(cert.datos[k] ?? ""));
    await mutar(d => {
      const c = d.certs.find(x => x.id === cert.id);
      if (!c) return;
      const antesH = Number(c.datos.horas) || 0, antesCiclo = c.ciclo;
      c.datos = edit.datos;
      c.ciclo = cicloNuevo;
      (c.historial = c.historial || []).push({ fecha: ahora(), accion: `Datos corregidos por la dirección: ${cambios.join(", ") || "sin cambios"}${antesCiclo !== c.ciclo ? ` · ciclo ${antesCiclo} → ${c.ciclo}` : ""}`, por: user.nombre });
      const h = Number(c.datos.horas) || 0;
      if (c.estado === "validada" && (h !== antesH || antesCiclo !== c.ciclo))
        notificar(d, c.docenteId, `✏️ La dirección corrigió tu constancia “${c.datos.curso}”${h !== antesH ? `: ${antesH} → ${h} h` : ""}${antesCiclo !== c.ciclo ? ` (ahora cuenta en el ciclo ${c.ciclo})` : ""}.`);
    });
    setGuardando(false); setEdit(null);
  };

  return (
    <>
      <button title="Corregir datos" className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"
        onClick={() => setEdit(JSON.parse(JSON.stringify(cert)))}><Pencil size={15} /></button>
      {edit && (
        <Modal titulo={`Corregir constancia · ${docente?.nombre || ""}`} onClose={() => setEdit(null)} ancho={cert.archivoGuardado ? "max-w-6xl" : "max-w-3xl"}>
          <div className={cert.archivoGuardado ? "grid lg:grid-cols-2 gap-5" : ""}>
            {cert.archivoGuardado && <div className="lg:sticky lg:top-4 self-start"><VistaDocumento clave={cert.id} guardado={cert.archivoGuardado} /></div>}
            <div className="space-y-3 min-w-0">
              <FormularioConstancia cert={edit} onChange={setEdit} />
              <p className={`text-xs ${cicloNuevo !== cert.ciclo ? "text-amber-700 font-semibold" : "text-slate-500"}`}>
                Ciclo: {cicloNuevo}{cicloNuevo !== cert.ciclo ? ` (antes ${cert.ciclo}): las horas pasarán a ese ciclo.` : " (sin cambio)."}
              </p>
              <div className="flex justify-end gap-2">
                <button className={btnSec} onClick={() => setEdit(null)} disabled={guardando}>Cancelar</button>
                <button className={btnPrim} onClick={guardar} disabled={guardando}>{guardando ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Guardar cambios</button>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* Descarga en un ZIP todos los documentos del docente (mismo respaldo
   que el botón ⬇ de la lista de docentes). */
function BotonZipExpediente({ db, u }) {
  const [bajando, setBajando] = useState(false);
  return (
    <button className={btnSec + " !px-3 !py-1.5"} disabled={bajando} title="Títulos, cédulas, constancias, formación complementaria y constancia fiscal"
      onClick={async () => {
        setBajando(true);
        try { await generarRespaldoDocente(db, u); }
        catch (e) { alert("No se pudo generar el ZIP: " + e.message); }
        setBajando(false);
      }}>
      {bajando ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}{bajando ? "Preparando…" : "Descargar expediente (ZIP)"}
    </button>
  );
}

function ExpedienteIntegral({ db, docenteId, mutar, user, volver }) {
  const [tab, setTab] = useState("academica");
  const d = db.users.find(u => u.id === docenteId);
  if (!d) return <p>Docente no encontrado.</p>;
  const ciclo = db.config.cicloActual;
  const h = horasValidadas(db, docenteId, ciclo);
  const meta = metaDe(db, docenteId);
  const pos = conLugares(rankingDe(db, ciclo), r => r.horas)
    .find(r => r.id === docenteId)?.lugar || 0;
  const exp = completitudExpediente(db, docenteId);
  const certs = db.certs.filter(c => c.docenteId === docenteId);
  return (
    <div className="space-y-4">
      <button className="text-sm text-indigo-600 font-semibold" onClick={volver}>← Volver a docentes</button>
      <Card className="p-5 flex flex-wrap items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-[#1a2340] text-white flex items-center justify-center text-xl font-bold">{d.nombre.split(" ").map(p=>p[0]).slice(0,2).join("")}</div>
        <div className="flex-1 min-w-[200px]">
          <h2 className="text-lg font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>{nombreT(d)}</h2>
          <p className="text-sm text-slate-500">{d.area || "Sin área"} · {d.asignaturas || "Sin asignaturas"} · {d.email}</p>
        </div>
        <div className="text-center px-4"><div className="text-xl font-bold">{exp.pct}%</div><div className="text-[11px] text-slate-400">Expediente</div></div>
        <div className="text-center px-4"><div className="text-xl font-bold">{h}/{meta}</div><div className="text-[11px] text-slate-400">Horas ciclo</div></div>
        <div className="text-center px-4"><div className="text-xl font-bold">{pos > 0 ? "#" + pos : "—"}</div><div className="text-[11px] text-slate-400">Ranking</div></div>
        {user?.rol === "admin" && <div className="w-full sm:w-auto"><BotonZipExpediente db={db} u={d} /></div>}
      </Card>
      <div className="flex gap-2">
        <button onClick={() => setTab("academica")} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold ${tab === "academica" ? "bg-[#1a2340] text-white" : "bg-white border border-slate-200 text-slate-600"}`}>Formación académica</button>
        <button onClick={() => setTab("capacitacion")} className={`px-3.5 py-1.5 rounded-xl text-sm font-semibold ${tab === "capacitacion" ? "bg-[#1a2340] text-white" : "bg-white border border-slate-200 text-slate-600"}`}>Capacitación docente</button>
      </div>
      {tab === "academica" && <PerfilAcademico db={db} user={user} docenteId={docenteId} mutar={mutar} editable={false} />}
      {tab === "capacitacion" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat icono={BookOpen} label="Cursos validados" valor={certs.filter(c => c.estado === "validada").length} />
            <Stat icono={Clock} label="Horas del ciclo" valor={h} />
            <Stat icono={FileCheck} label="Horas pendientes" valor={horasPendientes(db, docenteId, ciclo)} />
            <Stat icono={Award} label="Insignias del ciclo" valor={db.logros.filter(l => l.docenteId === docenteId && l.clave.endsWith("@" + ciclo) && logroVigente(l.clave)).length} />
          </div>
          <Card className="p-5"><Progreso actual={h} meta={meta} semaforo={semaforoDe(db, meta ? Math.round(100*h/meta) : 0)} /></Card>
          <Card className="p-4"><h3 className="font-bold text-sm mb-2">Constancias</h3>
            <TablaCursos certs={certs} db={db} acciones={user?.rol === "admin" ? (c => (
              <div className="flex items-center">
                <EditarConstanciaAdmin cert={c} docente={d} user={user} mutar={mutar} />
                <VerArchivoBtn certId={c.id} guardado={c.archivoGuardado} />
                <button title="Borrar constancia" className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  onClick={async () => {
                    if (!confirmarBorrado(`¿Borrar la constancia “${c.datos.curso || c.archivoNombre || "sin título"}” de ${d.nombre}?${c.estado === "validada" ? `\n\nEstá validada: se le restarán ${c.datos.horas || 0} horas.` : ""}\n\nEsta acción no se puede deshacer.`)) return;
                    await mutar(x => { x.certs = x.certs.filter(y => y.id !== c.id); });
                    if (c.archivoGuardado) await eliminarArchivo(c.id);
                  }}><Trash2 size={15} /></button>
              </div>
            )) : undefined} />
          </Card>
        </div>
      )}
    </div>
  );
}

/* ================================================================
   REPORTES
   ================================================================ */

function Reportes({ db, dentroDeTablero = false }) {
  const [ciclo, setCiclo] = useState(db.config.cicloActual);
  const docentes = db.users.filter(u => u.rol === "docente");
  const nombreDe = (id) => docentes.find(u => u.id === id)?.nombre || "—";
  const certsC = certsDeCiclo(db.certs, ciclo).filter(c => c.estado === "validada");

  const filasGeneral = () => [["Docente","Curso","Institución","Horas","Categoría","Fecha término","Folio","Ciclo","Validado por","Fecha de validación"],
    ...certsC.map(c => [nombreDe(c.docenteId), c.datos.curso, c.datos.institucion, c.datos.horas, c.datos.categoria, c.datos.fecha_termino, c.datos.folio, c.ciclo, c.validadoPor, c.validadoEn?.slice(0,10)])];

  const filasResumen = () => [["Docente","Área","Cursos validados","Horas validadas","Meta","% cumplimiento","Estado"],
    ...docentes.map(d => { const h = horasValidadas(db, d.id, ciclo); const m = metaDe(db, d.id);
      const pct = m ? Math.round(100*h/m) : 0;
      return [d.nombre, d.area, certsC.filter(c => c.docenteId === d.id).length, h, m, pct + "%", pct >= 100 ? "Meta alcanzada" : pct >= db.config.semAmarillo ? "En proceso" : "Bajo cumplimiento"]; })];

  const filasCategoria = () => [["Categoría","Cursos","Horas totales"],
    ...CATEGORIAS.map(cat => { const cs = certsC.filter(c => c.datos.categoria === cat);
      return [cat, cs.length, cs.reduce((s, c) => s + (Number(c.datos.horas)||0), 0)]; }).filter(f => f[1] > 0)];

  const filasRanking = () => [["Lugar","Docente","Horas validadas"],
    ...conLugares(rankingDe(db, ciclo), r => r.horas).map(r => [r.lugar, r.nombre, r.horas])];

  const filasMeta = (cumple) => [["Docente","Área","Horas","Meta","% cumplimiento"],
    ...docentes.map(d => { const h = horasValidadas(db, d.id, ciclo); const m = metaDe(db, d.id); return { d, h, m, pct: m ? Math.round(100*h/m) : 0 }; })
      .filter(x => cumple ? x.pct >= 100 : x.pct < 100)
      .map(x => [x.d.nombre, x.d.area, x.h, x.m, x.pct + "%"])];

  const aHtml = (filas) => `<table><tr>${filas[0].map(h => `<th>${escaparHtml(h)}</th>`).join("")}</tr>${filas.slice(1).map(f => `<tr>${f.map(c => `<td>${escaparHtml(c)}</td>`).join("")}</tr>`).join("")}</table>`;

  const reportes = [
    { nombre: "Reporte general de capacitación", filas: filasGeneral },
    { nombre: "Resumen individual por docente", filas: filasResumen },
    { nombre: "Reporte por categoría", filas: filasCategoria },
    { nombre: "Ranking de capacitación", filas: filasRanking },
    { nombre: "Docentes que ya cumplieron la meta", filas: () => filasMeta(true) },
    { nombre: "Docentes que aún no cumplen la meta", filas: () => filasMeta(false) },
  ];

  return (
    <div className="space-y-4">
      <div className={"flex flex-wrap items-center justify-between gap-3" + (dentroDeTablero ? " pt-2 border-t border-slate-200 mt-2" : "")}>
        <h2 className={dentroDeTablero ? "text-lg font-bold" : "text-xl font-bold"} style={{fontFamily:"'Archivo', sans-serif"}}>
          Reportes de capacitación
        </h2>
        <select className={inputCls + " !mt-0 !w-auto"} value={ciclo} onChange={e => setCiclo(e.target.value)}>
          {ciclosDisponibles(db).map(c => <option key={c} value={c}>Ciclo {c}</option>)}
          <option value="historico">Histórico</option>
        </select>
      </div>
      <p className="text-sm text-slate-500">Incluyen únicamente constancias validadas. El CSV abre en Excel; el botón PDF abre la vista de impresión para guardar como PDF.</p>
      <div className="grid md:grid-cols-2 gap-3">
        {reportes.map(r => (
          <Card key={r.nombre} className="p-4 flex items-center gap-3">
            <FileText size={20} className="text-slate-400 shrink-0" />
            <span className="flex-1 text-sm font-medium">{r.nombre}</span>
            <button className={btnSec + " !px-3 !py-1.5"} onClick={() => descargarCSV(r.nombre.replace(/\s+/g, "_") + `_${ciclo}.csv`, r.filas())}><Download size={13}/>CSV / Excel</button>
            <button className={btnSec + " !px-3 !py-1.5"} onClick={() => imprimirReporte(`${r.nombre} · ${ciclo === "historico" ? "Histórico" : "Ciclo " + ciclo}`, aHtml(r.filas()))}>PDF</button>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* ================================================================
   PERFIL ACADÉMICO INSTITUCIONAL (administrador)
   ================================================================ */

function PerfilInstitucional({ db }) {
  const [area, setArea] = useState("todas");
  const docentes = db.users.filter(u => u.rol === "docente" && u.activo)
    .filter(d => area === "todas" || d.area === area);
  const areas = [...new Set(db.users.filter(u => u.rol === "docente").map(u => u.area).filter(Boolean))];
  // Grado máximo validado de cada docente: se cuenta una sola vez, en su
  // nivel más alto (quien tiene doctorado no suma también en licenciatura).
  const gradoMaximo = (docenteId) => {
    for (const nivel of [...NIVELES].reverse()) {
      if (db.grados.some(g => g.docenteId === docenteId && g.nivel === nivel && g.estado === "validado")) return nivel;
    }
    return "Sin grado validado";
  };
  const maximos = docentes.map(d => gradoMaximo(d.id));
  const con = (nivel) => maximos.filter(m => m === nivel).length;
  const conComp = docentes.filter(d => db.comp.some(c => c.docenteId === d.id && c.estado === "validado")).length;
  const completos = docentes.filter(d => completitudExpediente(db, d.id).pct === 100).length;
  const dist = [...NIVELES, "Sin grado validado"]
    .map(n => ({ name: n, value: maximos.filter(m => m === n).length }))
    .filter(x => x.value > 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>Perfil académico institucional</h2>
          <p className="text-sm text-slate-500">Grados académicos y formación del personal docente, por área.</p>
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={area} onChange={e => setArea(e.target.value)}>
          <option value="todas">Todas las áreas</option>{areas.map(a => <option key={a}>{a}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 [&>*]:min-w-0">
        <Stat icono={GraduationCap} label="Máximo grado: licenciatura" valor={con("Licenciatura")} />
        <Stat icono={GraduationCap} label="Máximo grado: maestría" valor={con("Maestría")} />
        <Stat icono={GraduationCap} label="Máximo grado: doctorado" valor={con("Doctorado")} />
        <Stat icono={Star} label="Con formación complementaria" valor={conComp} />
        <Stat icono={FolderOpen} label="Expedientes completos" valor={docentes.length ? Math.round(100 * completos / docentes.length) + "%" : "—"} sub={`${completos} de ${docentes.length}`} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-1">Distribución por grado máximo</h3>
          <p className="text-[11px] text-slate-400 mb-2">Cada docente se cuenta una sola vez, en su nivel de estudios más alto.</p>
          {dist.length === 0 ? <p className="text-sm text-slate-400 py-8 text-center">Aún no hay docentes registrados.</p> :
          <ResponsiveContainer width="100%" height={290}>
            <PieChart margin={{ top: 22, right: 12, bottom: 4, left: 12 }}><Pie data={dist} dataKey="value" nameKey="name" cy="44%" outerRadius="62%" label={{ fontSize: 13, fontWeight: 700 }}>
              {dist.map((_, i) => <Cell key={i} fill={PIE_COLORS[i]} />)}</Pie><Tooltip /><Legend wrapperStyle={{fontSize:11}}/></PieChart>
          </ResponsiveContainer>}
        </Card>
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-2">Completitud de expedientes</h3>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {docentes.map(d => {
              const e = completitudExpediente(db, d.id);
              return (
                <div key={d.id} className="flex items-center gap-3 text-sm">
                  <span className="flex-1 min-w-0 truncate" title={d.nombre}>{d.nombre}</span>
                  <div className="w-20 sm:w-28 shrink-0 h-2 rounded-full bg-slate-200 overflow-hidden"><div className="h-full bg-[#1a2340]" style={{ width: e.pct + "%" }} /></div>
                  <span className="w-10 text-right text-xs font-bold">{e.pct}%</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

/* ================================================================
   ACTIVIDAD RECIENTE
   ================================================================ */

/* Bitácora de cambios con una segunda pestaña "Quién ha entrado"
   (antes estaba en "Actividad reciente", que se retiró del menú). */
function BitacoraYAccesos({ db, inicial = "cambios" }) {
  const [t, setT] = useState(inicial);
  return (
    <div className="space-y-4">
      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 w-fit">
        {[["cambios", "Cambios", History], ["accesos", "Quién ha entrado", User]].map(([id, txt, Ico]) => (
          <button key={id} onClick={() => setT(id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition ${t === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            <Ico size={14}/>{txt}
          </button>
        ))}
      </div>
      {t === "cambios"
        ? <React.Suspense fallback={<EsqueletoSeccion />}><Bitacora /></React.Suspense>
        : <>
            <h2 className="text-xl font-bold flex items-center gap-2" style={{fontFamily:"'Archivo', sans-serif"}}><User size={20} />Quién ha entrado</h2>
            <ActividadReciente db={db} />
          </>}
    </div>
  );
}

/* Quién ha entrado al portal (resumen de accesos por persona) */
function ActividadReciente({ db }) {
  const tab = "accesos";
  const [accesos, setAccesos] = useState(null);
  const [totales, setTotales] = useState(null);   // resumen calculado en la base
  const [cargando, setCargando] = useState(false);
  const [err, setErr] = useState("");
  const [dias, setDias] = useState(30);

  const nombreDe = (id) => db.users.find(u => u.id === id)?.nombre || "Cuenta eliminada";
  const rolDe = (id) => NOMBRE_ROL[db.users.find(u => u.id === id)?.rol] || "";

  const cargarAccesos = useCallback(async () => {
    setCargando(true); setErr("");
    const desde = new Date();
    desde.setDate(desde.getDate() - dias);
    /* El listado de abajo solo muestra las últimas entradas, así que
       basta con traer un tramo. Las CIFRAS, en cambio, se piden a la
       base: contarlas aquí fallaría al pasar del tope de 1000 filas,
       y las entradas más antiguas del periodo quedarían fuera. */
    const [det, res] = await Promise.all([
      supabase.from("accesos")
        .select("id, usuario_id, fecha, dispositivo")
        .gte("fecha", desde.toISOString())
        .order("fecha", { ascending: false })
        .limit(1000),
      supabase.rpc("resumen_accesos", { dias }),
    ]);
    if (det.error) setErr(det.error.message); else setAccesos(det.data || []);
    setTotales(res.error ? null : (res.data || []));
    if (res.error && !det.error) setErr(res.error.message);
    setCargando(false);
  }, [dias]);

  useEffect(() => { if (tab === "accesos") cargarAccesos(); }, [tab, cargarAccesos]);

  /* Resumen por persona: cuántas veces entró y cuándo fue la última.
     Incluye a quienes NUNCA han entrado, que suele ser lo más útil. */
  const resumen = useMemo(() => {
    if (!accesos) return [];
    const porUsuario = new Map();
    if (totales) {
      // Cifras exactas, contadas por la base de datos
      totales.forEach(t => porUsuario.set(t.usuario_id, {
        id: t.usuario_id, veces: Number(t.veces) || 0, ultimo: t.ultimo, ultimoTotal: t.ultimo_total || t.ultimo,
      }));
    } else {
      // Reserva: si la función aún no existe en la base, se cuenta
      // con lo que se alcanzó a traer (puede quedarse corto)
      accesos.forEach(a => {
        const r = porUsuario.get(a.usuario_id) || { id: a.usuario_id, veces: 0, ultimo: null };
        r.veces++;
        if (!r.ultimo || a.fecha > r.ultimo) r.ultimo = a.fecha;
        porUsuario.set(a.usuario_id, r);
      });
    }
    const filas = db.users.filter(u => u.activo).map(u => {
      const r = porUsuario.get(u.id);
      return { id: u.id, nombre: u.nombre, rol: u.rol, veces: r?.veces || 0, ultimo: r?.ultimo || null, ultimoTotal: r?.ultimoTotal || r?.ultimo || null };
    });
    return filas.sort((a, b) => {
      if (!a.ultimo && !b.ultimo) {
        // Primero quienes entraron antes del periodo (más reciente arriba), al final quienes nunca
        if (a.ultimoTotal && b.ultimoTotal) return b.ultimoTotal.localeCompare(a.ultimoTotal);
        if (a.ultimoTotal) return -1;
        if (b.ultimoTotal) return 1;
        return a.nombre.localeCompare(b.nombre);
      }
      if (!a.ultimo) return 1;
      if (!b.ultimo) return -1;
      return b.ultimo.localeCompare(a.ultimo);
    });
  }, [accesos, totales, db.users]);

  /* Total real de entradas del periodo. Se suma el conteo que hizo la
     base; solo si esa función no estuviera disponible se recurre a las
     filas traídas, que pueden venir topadas. */
  const totalEntradas = totales
    ? totales.reduce((n, t) => n + (Number(t.veces) || 0), 0)
    : (accesos ? accesos.length : 0);
  const topado = !totales && accesos && accesos.length >= 1000;

  const nunca = resumen.filter(r => !r.ultimo).length;
  const nuncaJamas = resumen.filter(r => !r.ultimoTotal).length;

  const exportar = () => {
    const filas = [["Nombre", "Rol", "Entradas en el periodo", "Último acceso"]];
    resumen.forEach(r => filas.push([r.nombre, NOMBRE_ROL[r.rol] || r.rol, r.veces,
      r.ultimo ? new Date(r.ultimo).toLocaleString("es-MX")
        : r.ultimoTotal ? `Sin entrar en el periodo (última vez: ${new Date(r.ultimoTotal).toLocaleString("es-MX")})`
        : "Nunca ha entrado"]));
    descargarCSV(`accesos_ultimos_${dias}_dias`, filas);
  };

  const haceCuanto = (iso) => {
    const min = Math.round((Date.now() - new Date(iso)) / 60000);
    if (min < 1) return "hace un momento";
    if (min < 60) return `hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? "ayer" : `hace ${d} días`;
  };

  return (
    <div className="space-y-4">
      {tab === "accesos" && (
        <>
          <Card className="p-3 flex flex-wrap gap-2 items-center">
            <span className="text-sm text-slate-500">Periodo:</span>
            <select className={inputCls + " !mt-0 !w-auto"} value={dias} onChange={e => setDias(Number(e.target.value))}>
              <option value={7}>Últimos 7 días</option>
              <option value={30}>Últimos 30 días</option>
              <option value={90}>Últimos 3 meses</option>
              <option value={365}>Último año</option>
            </select>
            <button className={btnSec + " !px-3 !py-1.5"} onClick={cargarAccesos} disabled={cargando}>
              {cargando ? <Loader2 size={13} className="animate-spin"/> : <RefreshCw size={13}/>}Actualizar
            </button>
            <button className={btnSec + " !px-3 !py-1.5 ml-auto"} onClick={exportar} disabled={!accesos}>
              <Download size={13}/>CSV
            </button>
          </Card>

          {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14}/>{err}</p>}
          {cargando && !accesos && <Card className="p-8 text-center text-sm text-slate-400"><Loader2 size={16} className="animate-spin inline mr-2"/>Consultando…</Card>}

          {accesos && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Stat icono={Users} label="Han entrado" valor={resumen.filter(r => r.ultimo).length} sub={`de ${resumen.length} cuentas activas`} />
                <Stat icono={Activity} label="Entradas registradas" valor={totalEntradas}
                  sub={topado ? `últimos ${dias} días (cifra incompleta)` : `últimos ${dias} días`} />
                <Stat icono={AlertTriangle} label="Sin entrar en el periodo" valor={nunca} color={nunca ? "text-amber-600" : "text-slate-900"}
                  sub={nunca ? (nuncaJamas ? `${nuncaJamas} nunca ha(n) entrado` : "todas han entrado antes") : `últimos ${dias} días`} />
              </div>

              {nunca > 0 && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  ⚠ Hay {nunca} cuenta(s) que no han entrado en este periodo{nuncaJamas > 0 ? `, y ${nuncaJamas} de ellas nunca ha entrado` : ""}. Puede ser que la persona
                  no conozca sus datos de acceso o tenga problemas para entrar; conviene preguntarle.
                </p>
              )}

              <Card className="p-4">
                <h3 className="font-bold text-sm mb-2">Por persona</h3>
                {resumen.map(r => (
                  <div key={r.id} className="flex flex-wrap items-center gap-3 py-2.5 border-b border-slate-100 last:border-0">
                    <div className="flex-1 min-w-[180px]">
                      <div className="text-sm font-medium">{r.nombre}</div>
                      <div className="text-xs text-slate-500">{NOMBRE_ROL[r.rol] || r.rol}</div>
                    </div>
                    <div className="text-right">
                      {r.ultimo ? (
                        <>
                          <div className="text-xs font-semibold">{new Date(r.ultimo).toLocaleString("es-MX")}</div>
                          <div className="text-[11px] text-slate-400">{haceCuanto(r.ultimo)} · {r.veces} entrada(s)</div>
                        </>
                      ) : r.ultimoTotal ? (
                        <>
                          <div className="text-xs font-bold text-amber-600">Sin entrar en estos {dias} días</div>
                          <div className="text-[11px] text-slate-400">Última vez: {new Date(r.ultimoTotal).toLocaleString("es-MX")} · {haceCuanto(r.ultimoTotal)}</div>
                        </>
                      ) : (
                        <span className="text-xs font-bold text-rose-600">Nunca ha entrado</span>
                      )}
                    </div>
                  </div>
                ))}
              </Card>

              <Card className="p-4">
                <h3 className="font-bold text-sm mb-2">Últimas entradas</h3>
                <div className="max-h-96 overflow-y-auto">
                  {accesos.slice(0, 200).map(a => (
                    <div key={a.id} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
                      <User size={14} className="text-slate-400 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm truncate">{nombreDe(a.usuario_id)}</div>
                        <div className="text-[11px] text-slate-400">{rolDe(a.usuario_id)}{a.dispositivo ? ` · ${a.dispositivo}` : ""}</div>
                      </div>
                      <div className="text-xs text-slate-500 shrink-0">{new Date(a.fecha).toLocaleString("es-MX")}</div>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}

/* La pantalla sirve para dos cosas distintas:
   - modo "metas": lo académico (metas, semáforo, ciclos), que vive en
     el área de Formación Docente;
   - modo completo: la administración del sistema (cuentas, reglas). */
/* ================================================================
   PERSONAL ADMINISTRATIVO
   ----------------------------------------------------------------
   A diferencia de los jefes de departamento, aquí puede haber varias
   personas a la vez, así que dar de alta a una NO desactiva a las
   demás. No suben constancias ni entregas: solo consultan su
   asistencia, los avisos y el calendario.
   ================================================================ */

function PersonalAdministrativo({ db, mutar }) {
  const [form, setForm] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

  const lista = db.users
    .filter(u => u.rol === "personal_administrativo")
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));

  const alta = async () => {
    const f = form;
    if (!f.nombre.trim() || !f.email.trim()) { setErr("Completa nombre y correo."); return; }
    if (problemaPass(f.pass)) { setErr(problemaPass(f.pass)); return;
    }
    setGuardando(true); setErr("");
    try {
      const creado = await crearDocente({
        email: f.email.trim(), password: f.pass, nombre: f.nombre.trim(),
        rol: "personal_administrativo",
      });
      await mutar(d => {
        const u = d.users.find(x => x.id === creado.id);
        if (u) Object.assign(u, { nombre: f.nombre.trim(), rol: "personal_administrativo", activo: true });
        else d.users.push({ id: creado.id, nombre: f.nombre.trim(), email: f.email.trim(),
          rol: "personal_administrativo", activo: true, creadoEn: ahora() });
        registrarActividad(d, `Se dio de alta al personal administrativo ${f.nombre.trim()}.`);
      });
      setMsg(`Cuenta creada para ${f.nombre.trim()}.`);
      setForm(null);
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };

  const cambiarEstado = async (p) => {
    const activar = p.activo === false;
    if (!window.confirm(`¿${activar ? "Reactivar" : "Desactivar"} la cuenta de ${p.nombre}?`)) return;
    await mutar(d => {
      const u = d.users.find(x => x.id === p.id);
      if (u) u.activo = activar;
    });
  };

  /* Cambiar el nombre: todo está ligado a la cuenta (id), así que el
     checador, los avisos y el resto siguen funcionando igual. */
  const editarNombre = async (p) => {
    const nuevo = window.prompt(`Nombre completo de ${p.nombre}:`, p.nombre || "");
    if (nuevo === null) return;
    const limpio = nuevo.replace(/\s+/g, " ").trim();
    if (limpio.length < 3) { alert("Escribe el nombre completo."); return; }
    if (limpio === p.nombre) return;
    await mutar(d => {
      const u = d.users.find(x => x.id === p.id);
      if (u) u.nombre = limpio;
      registrarActividad(d, `Se cambió el nombre de ${p.nombre} a ${limpio}.`);
    });
    setMsg(`Nombre actualizado: ${limpio}.`);
  };

  const nuevaPass = async (p) => {
    const np = window.prompt(`Contraseña temporal para ${p.nombre} (mínimo ${PASS_MIN} caracteres, con letras y números). Al entrar se le pedirá cambiarla:`);
    if (np === null) return;
    if (problemaPass(np)) { alert(problemaPass(np)); return; }
    try {
      await restablecerPassword({ id: p.id, password: np });
      alert("Contraseña actualizada. Compártela de forma segura.");
    } catch (e) { alert("No se pudo actualizar: " + e.message); }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-sm">Personal administrativo</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Consultan su asistencia del checador, los avisos y el calendario.
            No registran constancias ni entregas.
          </p>
        </div>
        <button className={btnPrim + " !px-3 !py-1.5"}
          onClick={() => { setForm({ nombre: "", email: "", pass: "" }); setErr(""); setMsg(""); }}>
          <Plus size={14} />Agregar
        </button>
      </div>

      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}

      {lista.length === 0 && (
        <p className="text-sm text-slate-400 py-3 text-center">Todavía no hay personal administrativo dado de alta.</p>
      )}

      {lista.map(p => (
        <div key={p.id} className="flex flex-wrap items-center gap-2 border border-slate-200 rounded-xl p-3">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-medium truncate">
              {p.nombre}
              {p.activo === false && <span className="ml-1.5 text-[10px] font-bold text-slate-400">INACTIVO</span>}
            </div>
            <div className="text-xs text-slate-500 truncate">{p.email}</div>
          </div>
          <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => editarNombre(p)}>
            Editar nombre
          </button>
          <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => nuevaPass(p)}>
            Cambiar contraseña
          </button>
          <button className={`text-xs font-semibold hover:underline ${p.activo === false ? "text-emerald-600" : "text-rose-600"}`}
            onClick={() => cambiarEstado(p)}>
            {p.activo === false ? "Reactivar" : "Desactivar"}
          </button>
        </div>
      ))}

      {form && (
        <Modal titulo="Nuevo personal administrativo" onClose={() => setForm(null)}>
          <div className="space-y-3">
            <Campo label="Nombre completo">
              <input className={inputCls} value={form.nombre}
                onChange={e => setForm({ ...form, nombre: e.target.value })} />
            </Campo>
            <Campo label="Correo electrónico">
              <input className={inputCls} type="email" value={form.email}
                onChange={e => setForm({ ...form, email: e.target.value })} />
            </Campo>
            <Campo label="Contraseña temporal">
              <input className={inputCls} value={form.pass}
                onChange={e => setForm({ ...form, pass: e.target.value })} />
              <p className="text-[11px] text-slate-400 mt-1">
                {AYUDA_PASS} Compártesela de forma segura: al entrar por primera vez se le pedirá cambiarla.
              </p>
            </Campo>
            {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{err}</p>}
          </div>
          <div className="flex justify-end gap-2 mt-4">
            <button className={btnSec} onClick={() => setForm(null)}>Cancelar</button>
            <button className={btnPrim} disabled={guardando} onClick={alta}>
              {guardando && <Loader2 size={14} className="animate-spin"/>}Crear cuenta
            </button>
          </div>
        </Modal>
      )}
    </Card>
  );
}

/* ================================================================
   ESPACIO DE ALMACENAMIENTO (Supabase Storage, datos reales)
   ================================================================ */
function EspacioAlmacenamiento() {
  const [datos, setDatos] = useState(null); // { bytes, archivos }
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [limiteMB, setLimiteMB] = useState(() => Number(localStorage.getItem("espacio_limite_mb")) || 1024);
  const [editando, setEditando] = useState(false);
  const [nuevoLimite, setNuevoLimite] = useState(limiteMB);

  const consultar = useCallback(async () => {
    setCargando(true); setErr("");
    const { data, error } = await supabase.rpc("uso_almacenamiento");
    if (error) { setErr(error.message); setCargando(false); return; }
    const total = (data || []).reduce((acc, fila) => ({
      bytes: acc.bytes + Number(fila.bytes || 0),
      archivos: acc.archivos + Number(fila.archivos || 0),
    }), { bytes: 0, archivos: 0 });
    setDatos(total);
    setCargando(false);
  }, []);

  useEffect(() => { consultar(); }, [consultar]);

  const guardarLimite = () => {
    const v = Number(nuevoLimite) || 1024;
    localStorage.setItem("espacio_limite_mb", String(v));
    setLimiteMB(v);
    setEditando(false);
  };

  const fmt = (mb) => mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  const usadoMB = datos ? datos.bytes / (1024 * 1024) : 0;
  const pct = limiteMB ? Math.min(100, Math.round((usadoMB / limiteMB) * 100)) : 0;
  const promedioKB = datos && datos.archivos ? Math.round((datos.bytes / datos.archivos) / 1024) : 0;

  return (
    <Card className="p-5 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold text-sm flex items-center gap-2">
          <HardDrive size={15} className="text-slate-400" />Espacio de almacenamiento
        </h3>
        <button className="text-slate-400 hover:text-slate-600" onClick={consultar} title="Actualizar">
          <RefreshCw size={13} className={cargando ? "animate-spin" : ""} />
        </button>
      </div>

      {err && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2">
          No se pudo consultar: {err}
        </p>
      )}

      {cargando && !datos && !err && <p className="text-sm text-slate-400 py-1">Consultando Supabase…</p>}

      {datos && (
        <>
          <div className="text-2xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>{fmt(usadoMB)}</div>
          <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-700"
              style={{ width: `${pct}%`, background: pct >= 90 ? "#e11d48" : pct >= 70 ? "#E8871E" : "#059669" }} />
          </div>
          <p className="text-xs text-slate-500">
            {pct}% de {fmt(limiteMB)} · {datos.archivos} archivo(s)
            {datos.archivos > 0 && ` · promedio ${promedioKB} KB`}
          </p>
        </>
      )}

      {editando ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input type="number" className={inputCls + " !mt-0 !w-28"} value={nuevoLimite}
            onChange={e => setNuevoLimite(e.target.value)} />
          <span className="text-xs text-slate-500">MB de tu plan Supabase</span>
          <button className="text-xs font-semibold text-[#1a2340]" onClick={guardarLimite}>Guardar</button>
          <button className="text-xs text-slate-400" onClick={() => { setEditando(false); setNuevoLimite(limiteMB); }}>Cancelar</button>
        </div>
      ) : (
        <button className="text-[11px] text-slate-400 hover:underline" onClick={() => setEditando(true)}>
          Ajustar límite del plan ({fmt(limiteMB)} ahora)
        </button>
      )}

      <p className="text-[11px] text-slate-400">
        Es la suma real de los archivos guardados en el bucket <code>archivos</code> de Supabase
        Storage. El límite de tu plan no se puede leer automáticamente (revísalo en Supabase →
        Settings → Billing) y se guarda solo en este navegador.
      </p>
    </Card>
  );
}

function Administracion({ db, user, mutar, esAdmin = true, modo = "todo" }) {
  const cfg = db.config;
  const [meta, setMeta] = useState(cfg.metaAnual);
  const [verde, setVerde] = useState(cfg.semVerde);
  const [amarillo, setAmarillo] = useState(cfg.semAmarillo);
  const [nuevoCiclo, setNuevoCiclo] = useState("");
  const [msg, setMsg] = useState("");
  const docentes = db.users.filter(u => u.rol === "docente");

  const guardarGeneral = () => mutar(d => {
    d.config.metaAnual = Number(meta) || 0;
    d.config.semVerde = Number(verde) || 100;
    d.config.semAmarillo = Number(amarillo) || 60;
  }).then(() => setMsg("Configuración guardada."));

  const agregarCiclo = () => {
    if (!/^\d{4}-\d{4}$/.test(nuevoCiclo.trim())) { setMsg("Escribe el ciclo con formato 2026-2027."); return; }
    mutar(d => { if (!d.config.ciclos.includes(nuevoCiclo.trim())) d.config.ciclos.push(nuevoCiclo.trim()); });
    setNuevoCiclo("");
  };

  const verMetas = modo !== "sistema";
  const verSistema = modo !== "metas";

  return (
    <div className="space-y-4 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold" style={{fontFamily:"'Archivo', sans-serif"}}>
          {modo === "metas" ? "Metas y ciclos escolares" : "Administración"}
        </h2>
        <p className="text-sm text-slate-500">{modo === "metas" ? "Meta de horas, ciclo escolar vigente y semáforo de cumplimiento." : "Configuración general del portal."}</p>
      </div>
      {modo === "metas" && (
        <p className="text-sm text-slate-500 -mt-2">
          Meta anual de capacitación, umbrales del semáforo y ciclos escolares.
        </p>
      )}
      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}

      {verMetas && (<>
      <Card className="p-5 space-y-3">
        <h3 className="font-bold text-sm">Metas y semáforo</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <Campo label="Meta anual de horas (general)"><input className={inputCls} type="number" value={meta} onChange={e => setMeta(e.target.value)} /></Campo>
          <Campo label="Verde desde (% de la meta)"><input className={inputCls} type="number" value={verde} onChange={e => setVerde(e.target.value)} /></Campo>
          <Campo label="Amarillo desde (% de la meta)"><input className={inputCls} type="number" value={amarillo} onChange={e => setAmarillo(e.target.value)} /></Campo>
        </div>
        <p className="text-xs text-slate-400">Debajo del umbral amarillo, el docente aparece en rojo (bajo cumplimiento).</p>
        <button className={btnPrim} onClick={guardarGeneral}>Guardar</button>
      </Card>

      <Card className="p-5 space-y-2">
        <h3 className="font-bold text-sm">Metas individuales por docente (opcional)</h3>
        {docentes.length === 0 && <p className="text-sm text-slate-400">Agrega docentes para configurar metas individuales.</p>}
        {docentes.map(d => (
          <div key={d.id} className="flex items-center gap-3 text-sm">
            <span className="flex-1 truncate">{d.nombre}</span>
            <input className={inputCls + " !mt-0 !w-24"} type="number" placeholder={String(cfg.metaAnual)}
              value={cfg.metasPorDocente[d.id] ?? ""}
              onChange={e => mutar(x => { const v = e.target.value; if (v === "") delete x.config.metasPorDocente[d.id]; else x.config.metasPorDocente[d.id] = Number(v); })} />
            <span className="text-xs text-slate-400">horas</span>
          </div>
        ))}
      </Card>

      <Card className="p-5 space-y-3">
        <h3 className="font-bold text-sm">Ciclos escolares</h3>
        <div className="flex flex-wrap gap-2 items-center">
          {cfg.ciclos.map(c => (
            <button key={c} onClick={() => mutar(d => { d.config.cicloActual = c; })}
              className={`px-3 py-1.5 rounded-xl text-sm font-semibold border ${cfg.cicloActual === c ? "bg-[#1a2340] text-white border-[#1a2340]" : "bg-white border-slate-300 text-slate-600"}`}>
              {c}{cfg.cicloActual === c && " · actual"}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <input className={inputCls + " !mt-0 !w-40"} placeholder="2026-2027" value={nuevoCiclo} onChange={e => setNuevoCiclo(e.target.value)} />
          <button className={btnSec} onClick={agregarCiclo}><Plus size={14}/>Agregar ciclo</button>
        </div>
        <p className="text-xs text-slate-400">
          El ciclo escolar corre de <b>agosto a julio</b>. Cada constancia se registra
          automáticamente en el ciclo que le corresponde según la fecha del curso, sin importar
          cuándo se suba al sistema. El ciclo marcado como actual es el que se usa en los
          tableros y el ranking.
        </p>
        {cicloDeFecha() !== cfg.cicloActual && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 flex flex-wrap items-center gap-2">
            <AlertTriangle size={14} />
            Por la fecha de hoy, el ciclo en curso es <b>{cicloDeFecha()}</b>.
            <button className="underline font-semibold" onClick={() => mutar(d => {
              if (!d.config.ciclos.includes(cicloDeFecha())) d.config.ciclos.push(cicloDeFecha());
              d.config.cicloActual = cicloDeFecha();
            })}>Cambiar al ciclo {cicloDeFecha()}</button>
          </div>
        )}
      </Card>

      </>)}

      {verSistema && esAdmin && (
        <Card className="p-5 space-y-3">
          <h3 className="font-bold text-sm">Visibilidad y reglas</h3>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={cfg.rankingPublico} onChange={e => mutar(d => { d.config.rankingPublico = e.target.checked; })} />
            Mostrar el ranking públicamente a los docentes
          </label>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" checked={cfg.perfilObligatorio} onChange={e => mutar(d => { d.config.perfilObligatorio = e.target.checked; })} />
            Perfil académico obligatorio antes de registrar capacitaciones
          </label>
        </Card>
      )}

      {verSistema && esAdmin && <ConfigTemas config={cfg} mutar={mutar} />}

      {verSistema && esAdmin && <JefesDepartamento db={db} mutar={mutar} />}


      {verSistema && <NotificacionesCelular user={user} />}
      {verSistema && <MiCuenta user={user} soloTarjeta />}
    </div>
  );
}
