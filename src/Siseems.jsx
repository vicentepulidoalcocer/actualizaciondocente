/* ================================================================
   SISEEMS · Captura asistida de calificaciones
   ----------------------------------------------------------------
   Sección informativa para docentes y Dirección. Explica y entrega
   la extensión de Chrome que llena en el SISEEMS la calificación y
   la asistencia del parcial desde el Excel del docente.

   Es autocontenida: no lee ni escribe nada en Supabase. El ZIP vive
   en public/descargas/ y se publica junto con el portal.

   Para actualizar la extensión: reemplazar
   public/descargas/captura-siseems-cbta291.zip y cambiar VERSION.
   ================================================================ */
import React, { useState } from "react";
import {
  AlertTriangle, Download, ShieldCheck, Hand, Lock, FolderDown,
  Puzzle, ToggleRight, FolderOpen, HelpCircle,
} from "lucide-react";

const VERSION = "1.3.0";
const ZIP = "descargas/captura-siseems-cbta291.zip";

const Card = ({ children, className = "", ...r }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`} {...r}>{children}</div>
);

const INSTALACION = [
  { ico: FolderDown, t: "Descarga y descomprime", d: "Guarda la carpeta en un lugar que no vayas a borrar, por ejemplo Documentos." },
  { ico: Puzzle, t: "Abre las extensiones", d: "En Chrome escribe chrome://extensions en la barra de direcciones." },
  { ico: ToggleRight, t: "Modo de desarrollador", d: "Actívalo con el interruptor de arriba a la derecha." },
  { ico: FolderOpen, t: "Cargar sin empaquetar", d: "Pulsa ese botón y elige la carpeta que contiene manifest.json." },
];

/* Mismos tonos que usan los estados del resto del portal */
const ESTADOS = [
  { t: "Listo", tono: "bg-emerald-100 text-emerald-800 border-emerald-200", d: "El nombre coincide con el del SISEEMS y se llenará." },
  { t: "Revisar", tono: "bg-amber-100 text-amber-800 border-amber-200", d: "El nombre se parece pero no es idéntico (por ejemplo, una letra distinta). Verifícalo." },
  { t: "Falta", tono: "bg-amber-100 text-amber-800 border-amber-200", d: "El alumno no está en tu Excel. Su renglón no se toca." },
  { t: "Vacía", tono: "bg-amber-100 text-amber-800 border-amber-200", d: "Está en tu Excel pero sin calificación. No se toca." },
  { t: "Inválida", tono: "bg-rose-100 text-rose-800 border-rose-200", d: "El valor no es un número de 0 a 10. No se toca." },
  { t: "Cerrada", tono: "bg-slate-100 text-slate-700 border-slate-200", d: "El parcial ya está cerrado en el SISEEMS." },
];

const FAQ = [
  { q: "¿La extensión guarda por mí?", a: "No. Nunca presiona Guardar. Guardar, y revisar antes de hacerlo, te corresponde a ti." },
  { q: "¿Qué pasa con las calificaciones menores a 5?", a: "El SISEEMS solo acepta de 5 a 10. Por defecto se capturan como 5 y quedan señaladas en la revisión; puedes desactivar esa opción." },
  { q: "¿Qué datos necesita mi Excel?", a: "Nombre del estudiante y su calificación final. No importa el orden del nombre ni los acentos: “José Manuel Aké Chan” coincide con “AKE CHAN JOSE MANUEL”." },
  { q: "¿A dónde se sube mi Excel?", a: "A ningún servidor. Al elegirlo, tu navegador lo lee ahí mismo, en tu computadora, para llenar las casillas. No se guarda en el portal ni en el SISEEMS, ni lo ve nadie más. Al SISEEMS solo llegan las calificaciones y asistencias, y solo cuando tú presionas Guardar." },
  { q: "¿Cómo la actualizo cuando haya una versión nueva?", a: "Descarga el nuevo .zip, descomprímelo encima de la carpeta anterior y pulsa el botón de recargar de la extensión en chrome://extensions." },
];

const Titulo = ({ children, extra }) => (
  <h3 className="font-bold text-base text-slate-900" style={{ fontFamily: "'Archivo', sans-serif" }}>
    {children}{extra && <span className="font-medium text-slate-400 text-sm"> · {extra}</span>}
  </h3>
);

export default function Siseems() {
  const [aceptado, setAceptado] = useState(false);
  const zipUrl = import.meta.env.BASE_URL + ZIP;

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h2 className="text-xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>SISEEMS</h2>
        <p className="text-sm text-slate-500">Captura asistida de calificaciones y asistencia del parcial desde tu Excel.</p>
      </div>

      {/* Encabezado, con el mismo estilo del saludo del Dashboard */}
      <section className="rounded-3xl p-5 sm:p-7 text-white" style={{ background: "linear-gradient(135deg, #1a2340, #2a3660)" }}>
        <div className="text-xs sm:text-sm text-slate-300">Servicios Escolares · SISEEMS</div>
        <h1 className="text-2xl sm:text-3xl font-bold mt-1 leading-tight" style={{ fontFamily: "'Archivo', sans-serif" }}>
          Captura asistida de calificaciones
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-300 mt-2 max-w-2xl leading-relaxed">
          Una extensión de Google Chrome que, a partir de tu Excel, llena en el SISEEMS la calificación y la asistencia del parcial en curso. Tú revisas y tú guardas.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          {[[ShieldCheck, "Solo calificación y asistencia"], [Hand, "Nunca presiona Guardar"], [Lock, "Tu Excel no se guarda en ningún servidor"]].map(([I, t]) => (
            <span key={t} className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold px-3 py-1.5 rounded-full bg-white/10 text-white">
              <I size={14} />{t}
            </span>
          ))}
        </div>
      </section>

      {/* Aviso de responsabilidad */}
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:p-5 flex gap-4">
        <div className="w-11 h-11 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
          <AlertTriangle size={22} className="text-amber-700" />
        </div>
        <div className="min-w-0 space-y-2.5">
          <h3 className="font-bold text-base text-amber-900" style={{ fontFamily: "'Archivo', sans-serif" }}>
            La captura es responsabilidad de cada docente
          </h3>
          <p className="text-sm leading-relaxed text-amber-900/90">
            Esta extensión es <b>solo una herramienta de apoyo</b>. El registro de calificaciones y asistencias en el SISEEMS es <b>enteramente responsabilidad de quien captura</b>: la extensión no guarda, no valida los criterios de evaluación y puede equivocarse si tu Excel tiene errores o nombres incompletos.
          </p>
          <p className="text-sm leading-relaxed text-amber-900/90">
            Antes de presionar <b>Guardar</b>, revisa alumno por alumno que la calificación y la asistencia sean las correctas. Es una herramienta interna del CBTA No. 291, no oficial de la SEMS ni de la DGETAyCM.
          </p>
          <label className="flex gap-2.5 items-start text-sm font-semibold text-amber-950 pt-1 cursor-pointer">
            <input type="checkbox" checked={aceptado} onChange={(e) => setAceptado(e.target.checked)}
              className="w-5 h-5 mt-0.5 shrink-0 accent-[#1a2340]" />
            Entiendo que soy responsable de revisar y guardar mis calificaciones en el SISEEMS.
          </label>
        </div>
      </section>

      {/* Descarga */}
      <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-4 flex-1 min-w-0">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
            <Download size={22} className="text-[#1a2340]" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-[15px]">Captura SISEEMS · CBTA 291</div>
            <div className="text-xs text-slate-500">Versión {VERSION} · Google Chrome en computadora · 0.3 MB</div>
          </div>
        </div>
        {aceptado ? (
          <a href={zipUrl} download="captura-siseems-cbta291.zip"
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1a2340] text-white text-sm font-semibold hover:bg-[#2a3660] transition">
            <Download size={17} />Descargar extensión (.zip)
          </a>
        ) : (
          <button type="button" disabled
            className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-100 text-slate-500 text-sm font-semibold cursor-not-allowed">
            Marca la casilla de arriba para descargar
          </button>
        )}
      </Card>

      {/* Instalación */}
      <section className="space-y-3">
        <Titulo extra="una sola vez, unos 2 minutos">Instalación</Titulo>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 [&>*]:min-w-0">
          {INSTALACION.map((s, i) => (
            <Card key={s.t} className="p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[#1a2340] text-white text-sm font-bold flex items-center justify-center">{i + 1}</span>
                <s.ico size={18} className="text-slate-400" />
              </div>
              <div className="font-semibold text-sm">{s.t}</div>
              <div className="text-xs leading-relaxed text-slate-500 break-words">{s.d}</div>
            </Card>
          ))}
        </div>
      </section>

      {/* Uso */}
      <Card className="p-4 sm:p-5 space-y-3">
        <Titulo>Cómo usarla en cada parcial</Titulo>
        <ol className="space-y-2.5">
          {[
            <>Entra al SISEEMS › <b>Acreditación semestral</b> y elige tu grupo y asignatura, como siempre.</>,
            <>Abajo a la derecha aparece el botón <b>Capturar desde Excel</b>. Ábrelo y sube tu archivo.</>,
            <>Revisa que la <b>columna de calificación</b> sugerida sea la correcta y escribe la <b>asistencia</b> que llevará todo el grupo.</>,
            <>Revisa el semáforo y corrige en tu Excel lo que haga falta.</>,
            <>Presiona <b>Llenar</b>. Las casillas llenadas quedan en verde; los renglones que no se tocaron, en amarillo.</>,
            <><b>Revisa la tabla completa</b> y presiona <b>Guardar</b> del SISEEMS. Si algo no cuadra, usa <b>Deshacer</b> o recarga la página antes de guardar.</>,
          ].map((paso, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-slate-700">
              <span className="w-6 h-6 rounded-full bg-slate-100 text-[#1a2340] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
              <span className="min-w-0">{paso}</span>
            </li>
          ))}
        </ol>
      </Card>

      {/* Estados */}
      <section className="space-y-3">
        <Titulo>Qué significa cada estado</Titulo>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 [&>*]:min-w-0">
          {ESTADOS.map((e) => (
            <Card key={e.t} className="p-4 space-y-2">
              <span className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${e.tono}`}>{e.t}</span>
              <div className="text-sm leading-relaxed text-slate-600">{e.d}</div>
            </Card>
          ))}
        </div>
      </section>

      {/* Preguntas frecuentes */}
      <Card className="p-4 sm:p-5">
        <Titulo>Preguntas frecuentes</Titulo>
        <div className="divide-y divide-slate-100 mt-2">
          {FAQ.map((f) => (
            <div key={f.q} className="py-3">
              <div className="font-semibold text-sm flex gap-2"><HelpCircle size={16} className="text-slate-400 shrink-0 mt-0.5" />{f.q}</div>
              <div className="text-sm leading-relaxed text-slate-600 mt-1 pl-6">{f.a}</div>
            </div>
          ))}
        </div>
      </Card>

      <p className="text-sm text-slate-500">¿Dudas o algo no funciona? Comunícate con la Subdirección Académica.</p>
    </div>
  );
}
