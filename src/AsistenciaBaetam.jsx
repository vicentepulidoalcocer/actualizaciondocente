/* ================================================================
   CONTROL DE ASISTENCIA CON CÓDIGOS QR
   Escaneo con cámara, registro en Supabase, historial permanente,
   panel de indicadores y aviso a tutores por WhatsApp.

   El historial vive en la nube: ya no se pierde al borrar el caché
   ni queda encerrado en una sola computadora.
   ================================================================ */

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  Camera, CameraOff, Users, Clock, CheckCircle2, AlertTriangle, Download,
  Upload, Search, Loader2, TrendingUp, MessageCircle, CalendarDays, X, RefreshCw,
  Trash2, UserMinus, UserCheck, ClipboardCheck, Pencil, ChevronLeft, ChevronRight,
  Paperclip, Bell, FileText,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell,
  LineChart, Line, Legend,
} from "recharts";
import { supabase } from "./lib/supabase";
import { guardarArchivo, leerArchivo, eliminarArchivo, MAX_FILE_B64 } from "./lib/nube";

/* ---------------- utilidades ---------------- */
const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fmtFechaLarga = (iso) => {
  if (!iso) return "";
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-MX",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" });
};
const soloDigitos = (t) => (t || "").toString().replace(/\D/g, "");
/* Compara nombres sin acentos ni mayúsculas, para que "Nuñez"
   encuentre a "Núñez" y "jose" a "JOSÉ". */
const normaliza = (t) => (t || "").toString()
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const btnPrim = "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a2340] text-white text-sm font-semibold hover:bg-[#26305a] transition disabled:opacity-50";
const btnSec = "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition disabled:opacity-50";
const inputCls = "mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a2340]/20";
/* "min-w-0" evita que una tarjeta con contenido ancho estire la
   página: dentro de una cuadrícula o una fila flexible, sin esto
   toma su ancho natural en vez del disponible. */
const Card = ({ children, className = "", ...r }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm min-w-0 ${className}`} {...r}>{children}</div>
);
/* La etiqueta se parte en dos renglones si hace falta. Antes no podía
   encogerse y, en pantallas angostas, empujaba el ancho de toda la
   página: por eso el encabezado se veía cortado en el teléfono. */
const Stat = ({ icono: Ico, label, valor, sub, color = "text-slate-900" }) => (
  <Card className="p-3 sm:p-4">
    <div className="flex items-start gap-1.5 text-slate-400 mb-1 min-w-0">
      <Ico size={15} className="shrink-0 mt-0.5" />
      <span className="text-[11px] uppercase font-semibold leading-tight break-words min-w-0">{label}</span>
    </div>
    <div className={`text-2xl font-bold ${color}`} style={{ fontFamily: "'Archivo', sans-serif" }}>{valor}</div>
    {sub && <div className="text-[11px] text-slate-400 mt-0.5">{sub}</div>}
  </Card>
);

/* Cola local para no perder registros cuando falla la conexión.
   En Dziuché la señal se cae a ratos: el escaneo sigue funcionando y
   los registros se envían solos cuando vuelve el internet. */
const CLAVE_COLA = "baetam_asistencia_pendiente_v1";
const leerCola = () => {
  try { return JSON.parse(localStorage.getItem(CLAVE_COLA) || "[]"); } catch { return []; }
};
const escribirCola = (c) => {
  try { localStorage.setItem(CLAVE_COLA, JSON.stringify(c)); } catch { /* sin espacio */ }
};

/* ================================================================
   PANTALLA PRINCIPAL
   ================================================================ */
export default function AsistenciaBaetam({ user, usuarios = [] }) {
  const [tab, setTab] = useState("escaneo");
  const [alumnos, setAlumnos] = useState([]);
  const [registrosHoy, setRegistrosHoy] = useState([]);
  const [justificaciones, setJustificaciones] = useState([]);
  const [diaEspecial, setDiaEspecial] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [horaLimite, setHoraLimite] = useState(
    () => localStorage.getItem("baetam_asistencia_hora_limite") || "08:00");
  const [pendientes, setPendientes] = useState(leerCola().length);

  const fecha = hoyISO();

  const cargar = useCallback(async () => {
    setCargando(true); setErr("");
    try {
      const [al, as, ju, dc] = await Promise.all([
        supabase.from("alumnos_baetam").select("*").order("nombre"),
        supabase.from("asistencias_baetam").select("*").eq("fecha", hoyISO()).order("hora"),
        supabase.from("justificaciones_baetam").select("*").eq("fecha", hoyISO()),
        supabase.from("dias_clase_baetam").select("*").eq("fecha", hoyISO()).maybeSingle(),
      ]);
      if (al.error) throw new Error(al.error.message);
      if (as.error) throw new Error(as.error.message);
      if (USA_HORARIO) {
        const ho = await supabase.from("horario_semestres_baetam").select("*");
        HORARIO = new Map((ho.error ? [] : (ho.data || []))
          .map(h => [String(h.semestre), { dias: (h.dias || []).map(Number), hora_limite: h.hora_limite || "" }]));
      }
      setAlumnos(al.data || []);
      setRegistrosHoy(as.data || []);
      /* Si la tabla de justificaciones aún no existe, se trabaja sin
         ellas en lugar de dejar inservible toda la pantalla. */
      setJustificaciones(ju.error ? [] : (ju.data || []));
      setDiaEspecial(dc.error ? null : (dc.data || null));
    } catch (e) { setErr(e.message); }
    setCargando(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => { localStorage.setItem("baetam_asistencia_hora_limite", horaLimite); }, [horaLimite]);

  /* Envía los registros que quedaron en cola por falta de conexión */
  const sincronizarCola = useCallback(async () => {
    const cola = leerCola();
    if (!cola.length) return;
    const quedan = [];
    for (const r of cola) {
      const { error } = await supabase.from("asistencias_baetam").insert(r);
      // El código 23505 es "ya existe": el alumno ya estaba registrado
      if (error && error.code !== "23505") quedan.push(r);
    }
    escribirCola(quedan);
    setPendientes(quedan.length);
    if (quedan.length < cola.length) cargar();
  }, [cargar]);

  useEffect(() => {
    sincronizarCola();
    const alVolver = () => sincronizarCola();
    window.addEventListener("online", alVolver);
    return () => window.removeEventListener("online", alVolver);
  }, [sincronizarCola]);

  /* Registra una asistencia: primero en pantalla, luego en la nube */
  const registrar = useCallback(async (datos) => {
    const { id, manual = false } = datos;   // manual: se buscó por nombre
    if (!id) return { ok: false, msg: "Código no reconocido" };
    const yaEsta = registrosHoy.find(r => r.alumno_id === id);
    if (yaEsta) {
      return { ok: false, tipo: "repetido",
        msg: `Ya registrado hoy a las ${(yaEsta.hora || "").slice(0, 5)}: ${yaEsta.nombre}` };
    }

    // Los datos vigentes salen del padrón
    const enPadron = alumnos.find(a => a.id === id);

    const ahora = new Date();
    const hora = ahora.toTimeString().slice(0, 8);
    /* Con horario por semestre, cada semestre puede tener su propia
       hora límite; si no la tiene, se usa la general. */
    const limite = (USA_HORARIO && enPadron && HORARIO.get(String(enPadron.semestre || ""))?.hora_limite) || horaLimite;
    const [lh, lm] = limite.split(":").map(Number);
    const tarde = ahora.getHours() * 60 + ahora.getMinutes() > lh * 60 + lm;
    const estado = tarde ? "Retardo" : "Asistencia";
    if (!enPadron) {
      return { ok: false, tipo: "desconocido",
        msg: `El ID ${id} no está en el padrón. Verifica la credencial o actualiza la lista de alumnos.` };
    }
    if (enPadron.activo === false) {
      return { ok: false, tipo: "baja",
        msg: `${enPadron.nombre} está dado de baja en el padrón.` };
    }
    const fila = {
      alumno_id: id,
      fecha: hoyISO(),
      hora,
      estado,
      nombre: enPadron.nombre,
      grupo: enPadron.grupo || "",
      semestre: enPadron.semestre || "",
      manual,
      registrado_por: user.id,
    };

    setRegistrosHoy(prev => [...prev, { ...fila, id: "tmp_" + id }]);

    const { error } = await supabase.from("asistencias_baetam").insert(fila);
    if (error) {
      if (error.code === "23505") {
        return { ok: false, tipo: "repetido", msg: `Ya registrado hoy: ${fila.nombre}` };
      }
      // Sin conexión: se guarda en cola y se enviará solo
      const cola = leerCola(); cola.push(fila); escribirCola(cola);
      setPendientes(cola.length);
      return { ok: true, tipo: "encolado", estado,
        msg: `${fila.nombre} · guardado sin conexión, se enviará solo` };
    }
    return { ok: true, estado, msg: `${estado === "Retardo" ? "Retardo" : "Registrado"}: ${fila.nombre}` };
  }, [registrosHoy, alumnos, horaLimite, user.id]);

  /* Avisos al tutor pendientes (para el número junto a Seguimiento).
     Si la tabla aún no existe, simplemente no aparece nada. */
  const [avisosPend, setAvisosPend] = useState(0);
  useEffect(() => {
    supabase.from("avisos_tutor_baetam").select("id", { count: "exact", head: true })
      .eq("estado", "pendiente").eq("periodo", inicioSemestre())
      .then(({ count, error }) => { if (!error) setAvisosPend(count || 0); });
  }, []);

  const tabs = [
    ["escaneo", "Escanear", Camera],
    ["dashboard", "Panel del día", TrendingUp],
    ["pases", "Pase de salida", UserMinus],
    ["historial", "Historial", CalendarDays],
    ["seguimiento", "Seguimiento", AlertTriangle],
    ["estadisticas", "Estadísticas", TrendingUp],
    ["padron", "Alumnos", Users],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>Asistencia BAETAM</h2>
          <p className="text-sm text-slate-500">{fmtFechaLarga(fecha)}</p>
        </div>
        <div className="flex items-center gap-2">
          {pendientes > 0 && (
            <button className={btnSec + " !px-3 !py-1.5"} onClick={sincronizarCola} title="Enviar registros guardados sin conexión">
              <RefreshCw size={13} />{pendientes} por enviar
            </button>
          )}
          <label className="text-xs text-slate-500 flex items-center gap-1.5">
            Hora límite
            <input type="time" className={inputCls + " !mt-0 !w-auto !py-1"} value={horaLimite}
              onChange={e => setHoraLimite(e.target.value || "08:00")} />
          </label>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-100 rounded-xl p-1 overflow-x-auto">
        {tabs.map(([id, txt, Ico]) => (
          <button key={id} onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${tab === id ? "bg-white text-[#1a2340] shadow-sm" : "text-slate-500 hover:text-slate-700"}`}>
            <Ico size={14} />{txt}
            {id === "seguimiento" && avisosPend > 0 && (
              <span className="text-[10px] font-bold bg-rose-600 text-white rounded-full px-1.5 py-0.5 leading-none"
                title="Avisos al tutor pendientes">{avisosPend}</span>
            )}
          </button>
        ))}
      </div>

      {err && <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl p-3 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
      {cargando && <Card className="p-8 text-center text-sm text-slate-400"><Loader2 size={18} className="animate-spin inline mr-2" />Cargando…</Card>}

      {!cargando && tab === "escaneo" && (
        <PanelEscaneo registrar={registrar} registrosHoy={registrosHoy} horaLimite={horaLimite} alumnos={alumnos} />
      )}
      {!cargando && tab === "dashboard" && (
        <PanelDia alumnos={alumnos} registros={registrosHoy} fecha={fecha}
          justificaciones={justificaciones} user={user} recargar={cargar}
          diaEspecial={diaEspecial} />
      )}
      {!cargando && tab === "pases" && <PanelPaseSalida alumnos={alumnos} user={user} />}
      {!cargando && tab === "historial" && <PanelHistorial alumnos={alumnos} user={user} />}
      {!cargando && tab === "seguimiento" && <PanelSeguimiento alumnos={alumnos} user={user} onPendientes={setAvisosPend} />}
      {!cargando && tab === "estadisticas" && <PanelEstadisticas alumnos={alumnos} />}
      {!cargando && tab === "padron" && <PanelPadron alumnos={alumnos} recargar={cargar} user={user} usuarios={usuarios} />}
    </div>
  );
}

/* ================================================================
   ESCANEO CON CÁMARA
   ================================================================ */
function PanelEscaneo({ registrar, registrosHoy, horaLimite, alumnos }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const corriendo = useRef(false);
  const ultimoRef = useRef({ texto: "", t: 0 });
  const [activa, setActiva] = useState(false);
  const [estado, setEstado] = useState({ msg: "Cámara apagada", tipo: "" });
  const [busqueda, setBusqueda] = useState("");

  const procesarTexto = useCallback(async (texto, manual = false) => {
    // Evita releer el mismo código varias veces por segundo
    const ahora = Date.now();
    if (texto === ultimoRef.current.texto && ahora - ultimoRef.current.t < 3000) return;
    ultimoRef.current = { texto, t: ahora };

    /* La credencial lleva ÚNICAMENTE el ID del alumno. El nombre, el
       grupo y el semestre se consultan en el padrón al escanear, así el
       dato siempre está vigente aunque la credencial sea de hace años.
       Las credenciales antiguas traían "ID|Nombre|Grupo|Generación":
       se sigue leyendo el primer campo y se ignora el resto. */
    const datos = { id: texto.split("|")[0].trim(), manual };

    const r = await registrar(datos);
    setEstado({ msg: r.msg, tipo: !r.ok ? (r.tipo === "repetido" ? "warn" : "err")
      : r.tipo === "encolado" ? "warn" : r.estado === "Retardo" ? "warn" : "ok" });
    if (r.ok && navigator.vibrate) navigator.vibrate(r.estado === "Retardo" ? [120, 60, 120] : 90);
  }, [registrar]);

  const encender = async () => {
    setEstado({ msg: "Iniciando cámara…", tipo: "" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, audio: false,
      });
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      corriendo.current = true;
      setActiva(true);
      setEstado({ msg: "Apunta la credencial al recuadro", tipo: "" });
      const jsQR = (await import("jsqr")).default;
      const tick = () => {
        if (!corriendo.current) return;
        const v = videoRef.current, c = canvasRef.current;
        if (v && v.readyState === v.HAVE_ENOUGH_DATA && c) {
          c.width = v.videoWidth; c.height = v.videoHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const cod = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (cod?.data) procesarTexto(cod.data);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch (e) {
      setEstado({ msg: "No se pudo abrir la cámara: " + e.message + ". Revisa el permiso del navegador.", tipo: "err" });
    }
  };

  const apagar = useCallback(() => {
    corriendo.current = false;
    const v = videoRef.current;
    if (v?.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; }
    setActiva(false);
    setEstado({ msg: "Cámara apagada", tipo: "" });
  }, []);

  useEffect(() => () => apagar(), [apagar]);

  /* Coincidencias mientras se escribe. Cada palabra tecleada debe
     aparecer en el nombre, sin importar el orden: así "canul edwin"
     encuentra a "CANUL CASTILLO EDWIN ALFONSO", aunque el padrón
     guarde primero los apellidos. */
  const sugerencias = React.useMemo(() => {
    const partes = normaliza(busqueda).split(/\s+/).filter(Boolean);
    if (!partes.length) return [];
    return (alumnos || [])
      .filter(a => a.activo !== false)
      .filter(a => {
        const n = normaliza(a.nombre);
        return partes.every(p => n.includes(p));
      })
      .slice(0, 8);
  }, [alumnos, busqueda]);

  const registrarPorNombre = async (alumno) => {
    await procesarTexto(alumno.id, true);   // sin credencial: queda marcado
    setBusqueda("");
  };

  const colorEstado = estado.tipo === "ok" ? "bg-emerald-50 border-emerald-200 text-emerald-800"
    : estado.tipo === "warn" ? "bg-amber-50 border-amber-200 text-amber-800"
    : estado.tipo === "err" ? "bg-rose-50 border-rose-200 text-rose-700"
    : "bg-slate-50 border-slate-200 text-slate-600";

  const asistencias = registrosHoy.filter(r => r.estado === "Asistencia").length;
  const retardos = registrosHoy.filter(r => r.estado === "Retardo").length;

  /* "min-w-0" en la cuadrícula y en su columna: sin ellos, el
     contenido toma su ancho natural en lugar del disponible y estira
     la página más allá de la pantalla del teléfono. */
  return (
    <div className="grid lg:grid-cols-2 gap-4 min-w-0">
      <div className="space-y-3 min-w-0">
        <Card className="p-4 space-y-3">
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3]">
            <video ref={videoRef} playsInline autoPlay muted className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
            {!activa && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2">
                <CameraOff size={30} />
                <span className="text-xs">Cámara apagada</span>
              </div>
            )}
            {activa && (
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-3/5 aspect-square border-4 border-white/70 rounded-2xl" />
              </div>
            )}
          </div>

          <div className={`text-sm rounded-xl border p-3 font-medium ${colorEstado}`}>{estado.msg}</div>

          <div className="flex gap-2">
            {!activa
              ? <button className={btnPrim + " flex-1"} onClick={encender}><Camera size={15} />Encender cámara</button>
              : <button className={btnSec + " flex-1"} onClick={apagar}><CameraOff size={15} />Apagar cámara</button>}
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs text-slate-500 mb-1">¿La credencial no lee? Busca al alumno por su nombre:</p>
            <div className="relative">
              <input className={inputCls + " !mt-0 w-full"}
                placeholder="Apellidos y nombre…"
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && sugerencias.length === 1) registrarPorNombre(sugerencias[0]);
                  if (e.key === "Escape") setBusqueda("");
                }} />
              {busqueda.trim() && (
                <div className="absolute z-10 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-60 overflow-y-auto">
                  {sugerencias.length === 0 && (
                    <p className="text-xs text-slate-400 px-3 py-2.5">Sin coincidencias en el padrón.</p>
                  )}
                  {sugerencias.map(a => {
                    const yaEsta = registrosHoy.some(r => r.alumno_id === a.id);
                    return (
                      <button key={a.id} type="button"
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 border-b border-slate-50 last:border-0"
                        onClick={() => registrarPorNombre(a)}>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium truncate">{a.nombre}</span>
                          <span className="block text-xs text-slate-400 truncate">
                            {a.semestre ? `${a.semestre}° ` : ""}{a.grupo ? `Grupo ${a.grupo}` : ""}
                          </span>
                        </span>
                        {yaEsta && <span className="text-[10px] font-bold text-emerald-600 shrink-0">YA REGISTRADO</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Stat icono={CheckCircle2} label="Asistencias" valor={asistencias} />
          <Stat icono={Clock} label="Retardos" valor={retardos} color="text-amber-600" />
          <Stat icono={Users} label="Total del día" valor={registrosHoy.length} sub={`límite ${horaLimite}`} />
        </div>
      </div>

      <Card className="p-4">
        <h3 className="font-bold text-sm mb-2">Registrados hoy · {registrosHoy.length}</h3>
        {registrosHoy.length === 0 && <p className="text-sm text-slate-400 py-8 text-center">Aún no hay registros. Enciende la cámara para comenzar.</p>}
        <div className="max-h-[28rem] overflow-y-auto">
          {[...registrosHoy].reverse().map((r, i) => (
            <div key={r.id || i} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
              <span className={`w-2 h-2 rounded-full shrink-0 ${r.estado === "Retardo" ? "bg-amber-500" : "bg-emerald-500"}`} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{r.nombre}</div>
                <div className="text-xs text-slate-500">
                  {r.semestre ? `${r.semestre}° ` : ""}{r.grupo || "—"} · ID {r.alumno_id}
                  {r.manual && (
                    <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-700">
                      MANUAL
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xs font-semibold">{(r.hora || "").slice(0, 5)}</div>
                <div className={`text-[10px] font-bold ${r.estado === "Retardo" ? "text-amber-600" : "text-emerald-600"}`}>{r.estado}</div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ================================================================
   PANEL DEL DÍA: indicadores, ausentes y WhatsApp
   ================================================================ */
/* ---------------- avisos a tutores ----------------
   Quiénes ya recibieron aviso se guarda en este navegador, por fecha.
   Así, si control escolar se interrumpe a la mitad o recarga la
   página, no vuelve a avisar a las mismas familias. */
const clave_avisados = (fecha) => `baetam_avisos_tutor_${fecha}`;

const leerAvisados = (fecha) => {
  try { return new Set(JSON.parse(localStorage.getItem(clave_avisados(fecha)) || "[]")); }
  catch { return new Set(); }
};

const guardarAvisados = (fecha, conjunto) => {
  try { localStorage.setItem(clave_avisados(fecha), JSON.stringify([...conjunto])); }
  catch { /* si el navegador no deja guardar, se sigue sin registro */ }
};

/* Número listo para WhatsApp: a 10 dígitos se le antepone 52 */
const numeroWhats = (tel) => {
  const t = soloDigitos(tel);
  if (!t) return null;
  return t.length === 10 ? "52" + t : t;
};

/* El mismo texto para el aviso individual y para el envío por lotes */
const mensajeAusencia = (al, fecha) => {
  const ubica = [al.semestre ? `${al.semestre}° semestre` : null, al.grupo ? `grupo ${al.grupo}` : null]
    .filter(Boolean).join(", ");
  return `Buen día. Le informamos que ${al.nombre}${ubica ? ` (${ubica})` : ""} no registró asistencia hoy ${fmtFechaLarga(fecha)}. CBTA No. 291 · BAETAM.`;
};

/* ---------------- días especiales ----------------
   Un día marcado indica qué grupos SÍ tuvieron clase. Si un grupo no
   está en la lista, ese día no cuenta para él: ni ausentes ni falta.
   Sin marca, el día es normal y cuenta para todos. */
const claveGrupo = (sem, letra) => `${sem || ""}|${letra || ""}`;

/* ---------------- días de clase por semestre ----------------
   Solo para BAETAM, donde cada semestre tiene clase un día distinto
   (por ejemplo, 1° los miércoles y 3° los sábados). En la asistencia
   escolarizada este interruptor está apagado y todo funciona como
   siempre: todos los semestres tienen clase todos los días de lista.

   El horario se guarda en la base y se carga junto con el padrón.
   Un semestre sin horario configurado cuenta todos los días. */
const USA_HORARIO = true;
/* Solo en BAETAM: la administración elige qué docentes ven a los
   alumnos de cada semestre en su pantalla de "Alumnos ausentes". */
const ES_BAETAM = true;
let HORARIO = new Map();   // semestre → { dias: [0..6], hora_limite: "15:00" }

const diaSemanaDe = (fecha) => {
  const [a, m, d] = String(fecha).slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d).getDay();
};
/* ¿Al semestre le toca clase en esa fecha según su horario? */
const tocaPorHorario = (fecha, sem) => {
  if (!USA_HORARIO || !fecha) return true;
  const h = HORARIO.get(String(sem || ""));
  if (!h || !(h.dias || []).length) return true;
  return h.dias.includes(diaSemanaDe(fecha));
};

const tuvoClase = (excepcion, sem, letra, fecha) =>
  (!excepcion || (excepcion.grupos || []).includes(claveGrupo(sem, letra)))
  && tocaPorHorario(fecha, sem);

/* ---------------- documento del justificante ----------------
   La foto o el PDF se guarda con una clave formada por el alumno y
   la fecha. Como no puede haber dos justificaciones del mismo alumno
   el mismo día, esa clave es única por sí sola y al reemplazar una
   justificación el documento se sobrescribe, que es lo correcto. */
const claveJustificante = (alumnoId, fecha) => `baetam_justif_${alumnoId}_${fecha}`;

const leerComoBase64 = (file) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(",")[1]);
  fr.onerror = () => rej(new Error("No se pudo leer el archivo."));
  fr.readAsDataURL(file);
});

/* Reconstruye el documento guardado para abrirlo en otra pestaña */
const abrirJustificante = async (alumnoId, fecha) => {
  const f = await leerArchivo(claveJustificante(alumnoId, fecha));
  if (!f) { alert("No se pudo abrir el justificante."); return; }
  const bytes = atob(f.base64);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([arr], { type: f.mime || "application/pdf" }));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

/* Etiquetas legibles del tipo de justificación */
const TIPOS_JUSTIFICACION = { medica: "Médica", personal: "Personal", otra: "Otra" };

function PanelDia({ alumnos, registros, fecha, justificaciones = [], user, recargar, diaEspecial = null }) {
  const [marcandoDia, setMarcandoDia] = useState(false);
  const [justificando, setJustificando] = useState(null);
  const [lote, setLote] = useState(false);
  const [avisados, setAvisados] = useState(() => leerAvisados(fecha));

  // Al cambiar de día se lee el registro de avisos de ese día
  useEffect(() => { setAvisados(leerAvisados(fecha)); }, [fecha]);

  const marcarAvisado = (id) => {
    setAvisados(prev => {
      const n = new Set(prev); n.add(id);
      guardarAvisados(fecha, n);
      return n;
    });
  };
  const [grupo, setGrupo] = useState("todos");
  const [semestre, setSemestre] = useState("todos");
  const grupos = [...new Set(alumnos.map(a => a.grupo).filter(Boolean))].sort();
  const semestres = [...new Set(alumnos.map(a => a.semestre).filter(Boolean))]
    .sort((x, y) => Number(x) - Number(y));

  const delGrupo = (lista) => lista
    .filter(x => grupo === "todos" || (x.grupo || "") === grupo)
    .filter(x => semestre === "todos" || String(x.semestre || "") === semestre);
  const padron = delGrupo(alumnos.filter(a => a.activo !== false && tocaPorHorario(fecha, a.semestre)));
  const presentes = delGrupo(registros);
  const idsPresentes = new Set(presentes.map(r => r.alumno_id));
  /* Si el día está marcado como especial, los grupos que no tuvieron
     clase quedan fuera: no son ausentes, simplemente no les tocaba. */
  const ausentes = padron
    .filter(a => !idsPresentes.has(a.id))
    .filter(a => tuvoClase(diaEspecial, a.semestre, a.grupo, fecha));
  const pct = padron.length ? Math.round(100 * presentes.length / padron.length) : 0;

  // Justificación vigente de cada ausente, por su ID
  const justPorAlumno = new Map((justificaciones || []).map(j => [j.alumno_id, j]));
  const justificadosCount = ausentes.filter(a => justPorAlumno.has(a.id)).length;

  const guardarJustificacion = async (datos) => {
    await guardarConJustificante(datos, fecha, user, justPorAlumno);
    await recargar();
  };

  const quitarJustificacion = async (alumno_id) => {
    const { error } = await supabase.from("justificaciones_baetam")
      .delete().eq("alumno_id", alumno_id).eq("fecha", fecha);
    if (error) throw new Error(error.message);
    /* El documento se retira con la justificación: si no, quedaría
       ocupando espacio sin nada que lo relacione con nadie. */
    await eliminarArchivo(claveJustificante(alumno_id, fecha));
    await recargar();
  };

  /* Un mismo grupo "A" existe en varios semestres, así que se agrupa
     por la combinación semestre + grupo. */
  const combos = [...new Set(alumnos.filter(a => a.activo !== false && tocaPorHorario(fecha, a.semestre))
    .map(a => `${a.semestre || "?"}|${a.grupo || "?"}`))]
    .sort((x, y) => x.localeCompare(y, "es", { numeric: true }));

  const porGrupo = combos.map(c => {
    const [sem, gr] = c.split("|");
    const total = alumnos.filter(a => a.activo !== false
      && String(a.semestre || "?") === sem && (a.grupo || "?") === gr).length;
    const pres = registros.filter(r => String(r.semestre || "?") === sem && (r.grupo || "?") === gr).length;
    const ret = registros.filter(r => String(r.semestre || "?") === sem && (r.grupo || "?") === gr
      && r.estado === "Retardo").length;
    return { grupo: `${sem}° ${gr}`, total, presentes: pres, retardos: ret,
      ausentes: Math.max(total - pres, 0), pct: total ? Math.round(100 * pres / total) : 0 };
  });

  const exportarCSV = () => {
    const filas = [["ID", "Nombre", "Semestre", "Grupo", "Fecha", "Hora", "Estado", "Registro"]];
    presentes.forEach(r => filas.push([r.alumno_id, r.nombre, r.semestre, r.grupo, r.fecha, r.hora,
      r.estado, r.manual ? "Manual" : "Escaneado"]));
    ausentes.forEach(a => {
      const j = justPorAlumno.get(a.id);
      filas.push([a.id, a.nombre, a.semestre, a.grupo, fecha, "",
        j ? `Justificado (${TIPOS_JUSTIFICACION[j.tipo] || j.tipo})` : "Ausente", ""]);
    });
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `baetam_asistencia_${fecha}${grupo !== "todos" ? "_" + grupo : ""}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const avisarTutor = (al) => {
    const numero = numeroWhats(al.telefono);
    if (!numero) { alert(`No hay teléfono registrado para el tutor de ${al.nombre}.`); return; }
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensajeAusencia(al, fecha))}`, "_blank");
    marcarAvisado(al.id);
  };

  /* A quiénes falta avisar: ausentes sin justificación, con teléfono
     y a los que todavía no se les ha mandado el mensaje hoy. */
  const porAvisar = ausentes.filter(a =>
    !justPorAlumno.has(a.id) && numeroWhats(a.telefono) && !avisados.has(a.id));
  const sinTelefono = ausentes.filter(a => !justPorAlumno.has(a.id) && !numeroWhats(a.telefono));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <select className={inputCls + " !mt-0 !w-auto"} value={semestre} onChange={e => setSemestre(e.target.value)}>
            <option value="todos">Todos los semestres</option>
            {semestres.map(s => <option key={s} value={s}>{s}° semestre</option>)}
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={grupo} onChange={e => setGrupo(e.target.value)}>
            <option value="todos">Todos los grupos</option>
            {grupos.map(g => <option key={g} value={g}>Grupo {g}</option>)}
          </select>
        </div>
        <button className={btnSec + " !px-3 !py-1.5"} onClick={exportarCSV}><Download size={13} />Exportar a Excel</button>
      </div>

      {diaEspecial ? (
        <Card className="p-3 bg-sky-50 border-sky-200 flex flex-wrap items-center gap-2">
          <ClipboardCheck size={15} className="text-sky-700 shrink-0" />
          <span className="text-sm text-sky-900 flex-1 min-w-[180px]">
            <b>Día especial</b>
            {diaEspecial.motivo && ` · ${diaEspecial.motivo}`}
            {" · "}
            {(diaEspecial.grupos || []).length === 0
              ? "sin clases para nadie"
              : `solo con clase: ${(diaEspecial.grupos || []).map(g => g.replace("|", "° ")).join(", ")}`}
          </span>
          <button className="text-xs font-semibold text-sky-700 hover:underline"
            onClick={() => setMarcandoDia(true)}>Cambiar</button>
        </Card>
      ) : (
        <div className="text-right">
          <button className="text-xs font-semibold text-slate-400 hover:text-slate-600 hover:underline"
            onClick={() => setMarcandoDia(true)}>
            ¿Hoy no hubo clases normales? Márcalo
          </button>
        </div>
      )}

      {/* Ausentes son todos los que no se presentaron; los justificados
          son una parte de ellos, no un grupo aparte. Por eso la tarjeta
          de ausentes lo aclara cuando los hay. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <Stat icono={Users} label="En el padrón" valor={padron.length} />
        <Stat icono={CheckCircle2} label="Presentes" valor={presentes.length} sub={`${pct}% de asistencia`} />
        <Stat icono={Clock} label="Retardos" valor={presentes.filter(r => r.estado === "Retardo").length} color="text-amber-600" />
        <Stat icono={AlertTriangle} label="Ausentes" valor={ausentes.length}
          color={ausentes.length ? "text-rose-600" : "text-slate-900"}
          sub={justificadosCount > 0 ? `${ausentes.length - justificadosCount} sin justificar` : undefined} />
        <Stat icono={ClipboardCheck} label="Justificados" valor={justificadosCount}
          color={justificadosCount ? "text-sky-600" : "text-slate-900"}
          sub={justificadosCount > 0 ? "de los ausentes" : undefined} />
      </div>

      {padron.length === 0 && (
        <Card className="p-4 text-sm text-amber-800 bg-amber-50 border-amber-200">
          Todavía no hay alumnos en el padrón, así que no se puede calcular quién falta.
          Cárgalo desde la pestaña <b>Alumnos</b>.
        </Card>
      )}

      {porGrupo.length > 0 && (
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Asistencia por semestre y grupo</h3>
          <ResponsiveContainer width="100%" height={Math.max(180, porGrupo.length * 38)}>
            <BarChart data={porGrupo} layout="vertical" margin={{ top: 4, right: 20, left: 4, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="grupo" width={60} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v, n, p) => [`${v}% (${p.payload.presentes} de ${p.payload.total})`, "Asistencia"]} />
              <Bar dataKey="pct" radius={[0, 6, 6, 0]}>
                {porGrupo.map((g, i) => (
                  <Cell key={i} fill={g.pct >= 90 ? "#059669" : g.pct >= 75 ? "#E8871E" : "#e11d48"} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      )}

      <Card className="p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-bold text-sm">Ausentes {grupo !== "todos" && `· grupo ${grupo}`}</h3>
          {porAvisar.length > 0 && (
            <button className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => setLote(true)}>
              <MessageCircle size={13} />Avisar a los tutores ({porAvisar.length})
            </button>
          )}
          <span className="text-xs text-slate-400">
            {ausentes.length}
            {justificadosCount > 0 && <span className="text-sky-600 font-semibold"> · {justificadosCount} justificado(s)</span>}
          </span>
        </div>
        {ausentes.length === 0 && <p className="text-sm text-emerald-700 py-6 text-center">Asistencia completa. No hay ausentes.</p>}
        <div className="max-h-96 overflow-y-auto">
          {ausentes.map(a => {
            const just = justPorAlumno.get(a.id);
            return (
              <div key={a.id} className={`flex flex-col sm:flex-row sm:items-center gap-2 py-2 border-b border-slate-100 last:border-0 ${a.activo === false ? "opacity-60" : ""}`}>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium break-words">
                    {a.nombre}
                    {a.activo === false && <span className="ml-1.5 text-[10px] font-bold text-slate-400">BAJA</span>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {a.semestre ? `${a.semestre}° ` : ""}{a.grupo || "—"} · ID {a.id}
                    {a.tutor && <> · Tutor: {a.tutor}</>}
                  </div>
                  {just && (
                    <span className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-sky-800">
                        <ClipboardCheck size={10} />Justificado · {TIPOS_JUSTIFICACION[just.tipo] || just.tipo}
                      </span>
                      {just.archivo_guardado && (
                        <button className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:underline"
                          onClick={() => abrirJustificante(a.id, fecha)}
                          title={just.archivo_nombre || "Ver el justificante"}>
                          <Paperclip size={10} />Ver justificante
                        </button>
                      )}
                    </span>
                  )}
                  {!just && avisados.has(a.id) && (
                    <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-800">
                      <CheckCircle2 size={10} />Tutor avisado
                    </span>
                  )}
                </div>
                {just ? (
                  <button className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-600 hover:bg-slate-50 shrink-0 w-full sm:w-auto"
                    onClick={() => setJustificando(a)} title="Editar o quitar la justificación">
                    <Pencil size={13} />Editar
                  </button>
                ) : (
                  <div className="flex gap-1.5 shrink-0">
                    <button className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-sky-300 text-sky-700 hover:bg-sky-50"
                      onClick={() => setJustificando(a)} title="Marcar la falta como justificada">
                      <ClipboardCheck size={13} />Justificar
                    </button>
                    <button className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      onClick={() => avisarTutor(a)} title={a.telefono ? "Avisar al tutor por WhatsApp" : "Sin teléfono registrado"}>
                      <MessageCircle size={13} />WhatsApp
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {marcandoDia && (
        <MarcarDiaEspecial
          fecha={fecha}
          alumnos={alumnos}
          actual={diaEspecial}
          user={user}
          onCerrar={() => setMarcandoDia(false)}
          onListo={async () => { setMarcandoDia(false); await recargar(); }}
        />
      )}

      {lote && (
        <EnvioPorLotes
          pendientes={porAvisar}
          sinTelefono={sinTelefono}
          fecha={fecha}
          onAvisado={marcarAvisado}
          onCerrar={() => setLote(false)}
        />
      )}

      {justificando && (
        <ModalJustificar
          alumno={justificando}
          existente={justPorAlumno.get(justificando.id) || null}
          fecha={fecha}
          user={user}
          onClose={() => setJustificando(null)}
          onGuardar={async (datos) => { await guardarJustificacion(datos); setJustificando(null); }}
          onQuitar={async () => { await quitarJustificacion(justificando.id); setJustificando(null); }}
        />
      )}
    </div>
  );
}

/* ================================================================
   ENVÍO POR LOTES · avisa a los tutores uno tras otro
   ----------------------------------------------------------------
   No envía solo: WhatsApp no permite que una página mande mensajes
   por su cuenta. Lo que hace es encadenar el trabajo: abre WhatsApp
   con el mensaje ya escrito y, al volver, muestra al siguiente. Se
   evita buscar cada nombre en la lista y se lleva la cuenta.
   ================================================================ */

/* ================================================================
   MARCAR UN DÍA ESPECIAL
   ----------------------------------------------------------------
   Se eligen los grupos que SÍ tuvieron clase. Los demás quedan fuera
   de las ausencias de ese día y el día no les cuenta en el
   seguimiento de faltas. Si no se elige ninguno, es un día sin
   clases para todo el plantel.
   ================================================================ */

function MarcarDiaEspecial({ fecha, alumnos, actual, user, onCerrar, onListo }) {
  const [motivo, setMotivo] = useState(actual?.motivo || "");
  const [elegidos, setElegidos] = useState(() => new Set(actual?.grupos || []));
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");

  /* Todos los grupos del padrón, ordenados */
  const grupos = [...new Set(alumnos.filter(a => a.activo !== false)
    .map(a => claveGrupo(a.semestre, a.grupo)))]
    .sort((x, y) => x.localeCompare(y, "es", { numeric: true }));

  const alternar = (g) => setElegidos(prev => {
    const n = new Set(prev);
    n.has(g) ? n.delete(g) : n.add(g);
    return n;
  });

  const guardar = async () => {
    setGuardando(true); setErr("");
    const { error } = await supabase.from("dias_clase_baetam").upsert({
      fecha, motivo: motivo.trim(), grupos: [...elegidos], registrado_por: user?.id,
    }, { onConflict: "fecha" });
    if (error) { setErr(error.message); setGuardando(false); return; }
    await onListo();
    setGuardando(false);
  };

  const quitarMarca = async () => {
    if (!window.confirm("¿Quitar la marca? El día volverá a contar como normal para todos los grupos.")) return;
    setGuardando(true); setErr("");
    const { error } = await supabase.from("dias_clase_baetam").delete().eq("fecha", fecha);
    if (error) { setErr(error.message); setGuardando(false); return; }
    await onListo();
    setGuardando(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md my-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-bold text-base" style={{ fontFamily: "'Archivo', sans-serif" }}>
            Día especial
          </h3>
          <button onClick={onCerrar} className="p-1 rounded-lg hover:bg-slate-100"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3">
          <p className="text-sm text-slate-600">{fmtFechaLarga(fecha)}</p>

          <label className="block">
            <span className="text-xs font-semibold text-slate-600">¿Qué pasó ese día?</span>
            <input className={inputCls} maxLength={120}
              placeholder="Consejo técnico · Solo se citó a 5° C · Media jornada"
              value={motivo} onChange={e => setMotivo(e.target.value)} />
          </label>

          <div>
            <span className="text-xs font-semibold text-slate-600">
              ¿Qué grupos SÍ tuvieron clase?
            </span>
            <p className="text-[11px] text-slate-400 mb-2">
              Los que no marques quedan fuera: ese día no se les cuenta como falta.
              Si no marcas ninguno, no hubo clases para nadie.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {grupos.map(g => {
                const activo = elegidos.has(g);
                return (
                  <button key={g} type="button" onClick={() => alternar(g)}
                    className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition ${
                      activo ? "bg-[#1a2340] text-white border-[#1a2340]"
                             : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
                    {g.replace("|", "° ")}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-3 mt-2">
              <button type="button" className="text-[11px] text-slate-400 hover:underline"
                onClick={() => setElegidos(new Set(grupos))}>Marcar todos</button>
              <button type="button" className="text-[11px] text-slate-400 hover:underline"
                onClick={() => setElegidos(new Set())}>Ninguno</button>
            </div>
          </div>

          {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}

          <div className="flex items-center justify-between pt-1">
            {actual
              ? <button className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50"
                  onClick={quitarMarca} disabled={guardando}>Quitar la marca</button>
              : <span />}
            <div className="flex gap-2">
              <button className={btnSec} onClick={onCerrar} disabled={guardando}>Cancelar</button>
              <button className={btnPrim} onClick={guardar} disabled={guardando}>
                {guardando && <Loader2 size={14} className="animate-spin" />}Guardar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function EnvioPorLotes({ pendientes, sinTelefono, fecha, onAvisado, onCerrar }) {
  const [i, setI] = useState(0);
  const [enviados, setEnviados] = useState(0);
  const [omitidos, setOmitidos] = useState(0);

  const total = pendientes.length;
  const actual = pendientes[i] || null;
  const terminado = i >= total;

  const enviar = () => {
    if (!actual) return;
    const numero = numeroWhats(actual.telefono);
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensajeAusencia(actual, fecha))}`, "_blank");
    onAvisado(actual.id);
    setEnviados(n => n + 1);
    setI(n => n + 1);
  };

  const omitir = () => { setOmitidos(n => n + 1); setI(n => n + 1); };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md my-8">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-bold text-base" style={{ fontFamily: "'Archivo', sans-serif" }}>
            Avisar a los tutores
          </h3>
          <button onClick={onCerrar} className="p-1 rounded-lg hover:bg-slate-100"><X size={18} /></button>
        </div>

        {terminado ? (
          <div className="p-6 text-center space-y-3">
            <CheckCircle2 size={36} className="text-emerald-600 mx-auto" />
            <p className="font-semibold">Terminaste la lista</p>
            <p className="text-sm text-slate-600">
              {enviados} aviso(s) enviado(s){omitidos > 0 && `, ${omitidos} omitido(s)`}.
            </p>
            {sinTelefono.length > 0 && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-left">
                {sinTelefono.length} alumno(s) ausentes no tienen teléfono de tutor en el padrón,
                así que no se les pudo avisar: {sinTelefono.slice(0, 5).map(a => a.nombre).join(", ")}
                {sinTelefono.length > 5 && ` y ${sinTelefono.length - 5} más`}.
              </p>
            )}
            <button className={btnPrim + " w-full"} onClick={onCerrar}>Cerrar</button>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            {/* Avance */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                <span><b className="text-[#1a2340]">{i + 1}</b> de {total}</span>
                <span>{enviados} enviado(s){omitidos > 0 && ` · ${omitidos} omitido(s)`}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${Math.round(100 * i / total)}%` }} />
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-3">
              <p className="text-sm font-semibold break-words">{actual.nombre}</p>
              <p className="text-xs text-slate-500">
                {actual.semestre ? `${actual.semestre}° ` : ""}{actual.grupo || "—"}
                {actual.tutor && <> · Tutor: {actual.tutor}</>}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">Se enviará al {numeroWhats(actual.telefono)}</p>
            </div>

            <div className="bg-slate-50 rounded-xl p-3">
              <p className="text-[11px] uppercase font-semibold text-slate-400 mb-1">Mensaje</p>
              <p className="text-sm text-slate-700">{mensajeAusencia(actual, fecha)}</p>
            </div>

            <button className={btnPrim + " w-full !bg-emerald-600 hover:!bg-emerald-700"} onClick={enviar}>
              <MessageCircle size={15} />Abrir WhatsApp y enviar
            </button>
            <div className="flex items-center justify-between">
              <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={omitir}>
                Omitir a este alumno
              </button>
              <button className="text-xs font-semibold text-slate-400 hover:underline" onClick={onCerrar}>
                Pausar y cerrar
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Al tocar el botón se abre WhatsApp con el mensaje escrito; ahí tienes que presionar
              enviar. Cuando regreses a esta pantalla ya estará el siguiente alumno. Si cierras,
              puedes retomar después: no se repiten los que ya avisaste hoy.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================
   Justificar (o editar/quitar) la falta de un alumno
   ================================================================ */
/* Guarda la justificación junto con su documento, si lo hay.
   La usan por igual el panel del día y el historial, para que
   justificar hoy o justificar un día pasado funcionen idéntico.

   El orden importa: primero se sube el documento y solo si eso sale
   bien se registra la justificación. Al revés, un fallo de red
   dejaría una justificación diciendo que tiene documento cuando no
   lo tiene. */
async function guardarConJustificante({ alumno_id, tipo, motivo, archivo, quitarDoc }, fecha, user, previas) {
  const clave = claveJustificante(alumno_id, fecha);
  const antes = previas?.get?.(alumno_id) || null;

  let nombre = antes?.archivo_nombre || null;
  let guardado = !!antes?.archivo_guardado;

  if (archivo) {
    const b64 = await leerComoBase64(archivo);
    if (b64.length > MAX_FILE_B64) {
      throw new Error("El justificante supera el límite de ~7.5 MB. Toma la foto con menos resolución o comprime el PDF.");
    }
    const r = await guardarArchivo(clave, b64, archivo.type || "application/pdf", archivo.name);
    if (!r.guardado) throw new Error("No se pudo guardar el justificante. " + (r.error || ""));
    nombre = archivo.name;
    guardado = true;
  } else if (quitarDoc && guardado) {
    await eliminarArchivo(clave);
    nombre = null;
    guardado = false;
  }

  const { error } = await supabase.from("justificaciones_baetam").upsert(
    { alumno_id, fecha, tipo, motivo,
      archivo_nombre: nombre, archivo_guardado: guardado,
      registrado_por: user?.id },
    { onConflict: "alumno_id,fecha" });
  if (error) throw new Error(error.message);
}

/* ================================================================
   JUSTIFICAR VARIOS DÍAS
   ----------------------------------------------------------------
   Desde el mismo botón "Justificar", el justificante puede abarcar
   varios días a partir del día que se está viendo ("hasta el
   viernes"), incluidos días futuros. Se registra una justificación
   por cada día, igual que si se justificara día por día, así que el
   panel del día, el historial y el seguimiento la reconocen solos.

   - Los días en que el alumno YA tiene asistencia se omiten.
   - Si un día ya tenía justificación, se actualiza (y conserva su
     documento si no se elige otro).
   - El documento se guarda en cada día, para abrirlo desde cualquiera.
   ================================================================ */
const MAX_DIAS_RANGO = 31;

/* Fechas ISO entre dos fechas (ambas incluidas), opcionalmente sin
   sábados ni domingos */
const fechasEntre = (desde, hasta, soloHabiles) => {
  if (!desde || !hasta || hasta < desde) return [];
  const [a1, m1, d1] = desde.split("-").map(Number);
  const [a2, m2, d2] = hasta.split("-").map(Number);
  const f = new Date(a1, m1 - 1, d1), fin = new Date(a2, m2 - 1, d2);
  const salida = [];
  while (f <= fin && salida.length <= 400) {
    const dow = f.getDay();
    if (!soloHabiles || (dow !== 0 && dow !== 6)) {
      salida.push(`${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`);
    }
    f.setDate(f.getDate() + 1);
  }
  return salida;
};

const fmtCorta = (iso) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d).toLocaleDateString("es-MX", { weekday: "short", day: "numeric", month: "short" });
};

/* Justifica los días adicionales (los que van después del día que se
   está viendo). Devuelve cuáles se guardaron y cuáles se omitieron. */
async function justificarDiasExtra({ alumno_id, tipo, motivo, archivo }, fechas, user, avisar) {
  if (!fechas.length) return { guardados: [], omitidos: [] };
  const [as, ju] = await Promise.all([
    supabase.from("asistencias_baetam").select("fecha").eq("alumno_id", alumno_id).in("fecha", fechas),
    supabase.from("justificaciones_baetam").select("*").eq("alumno_id", alumno_id).in("fecha", fechas),
  ]);
  if (as.error) throw new Error(as.error.message);
  if (ju.error) throw new Error(ju.error.message);
  const asistio = new Set((as.data || []).map(x => x.fecha));
  const previas = new Map((ju.data || []).map(j => [j.fecha, j]));
  const aGuardar = fechas.filter(f => !asistio.has(f));
  for (let i = 0; i < aGuardar.length; i++) {
    const f = aGuardar[i];
    avisar?.(`Guardando día ${i + 2} de ${aGuardar.length + 1}…`);
    const previa = previas.get(f);
    await guardarConJustificante({ alumno_id, tipo, motivo, archivo, quitarDoc: false },
      f, user, new Map(previa ? [[alumno_id, previa]] : []));
  }
  return { guardados: aGuardar, omitidos: fechas.filter(f => asistio.has(f)) };
}

function ModalJustificar({ alumno, existente, fecha, user, onClose, onGuardar, onQuitar }) {
  const [hasta, setHasta] = useState(fecha);          // igual a "fecha" = solo ese día
  const [soloHabiles, setSoloHabiles] = useState(true);
  const [progreso, setProgreso] = useState("");
  const [tipo, setTipo] = useState(existente?.tipo || "medica");
  const [motivo, setMotivo] = useState(existente?.motivo || "");
  const [archivo, setArchivo] = useState(null);     // el que se acaba de elegir
  const [quitarDoc, setQuitarDoc] = useState(false); // retirar el que ya había
  const [guardando, setGuardando] = useState(false);
  const [quitando, setQuitando] = useState(false);
  const [err, setErr] = useState("");

  /* Días adicionales después del día que se está viendo */
  const variosDias = hasta > fecha;
  const extras = variosDias ? fechasEntre(fecha, hasta, soloHabiles).filter(f => f !== fecha) : [];
  const demasiados = extras.length + 1 > MAX_DIAS_RANGO;

  const guardar = async () => {
    if (demasiados) { setErr(`Son más de ${MAX_DIAS_RANGO} días. Divide el periodo.`); return; }
    setGuardando(true); setErr("");
    try {
      const datos = { alumno_id: alumno.id, tipo, motivo: motivo.trim(), archivo, quitarDoc };
      /* Primero los días adicionales; al final el día que se está
         viendo, que es el que recarga la pantalla y cierra la ventana. */
      if (extras.length) await justificarDiasExtra(datos, extras, user, setProgreso);
      setProgreso("");
      await onGuardar(datos);
    }
    catch (e) {
      setProgreso("");
      setErr(e.message + (extras.length ? " Los días que alcanzaron a guardarse quedaron registrados." : ""));
      setGuardando(false);
    }
  };

  const quitar = async () => {
    if (!window.confirm(`¿Quitar la justificación de ${alumno.nombre}? Volverá a aparecer como ausente sin justificar.`)) return;
    setQuitando(true); setErr("");
    try { await onQuitar(); }
    catch (e) { setErr(e.message); setQuitando(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md my-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h3 className="font-bold text-base" style={{ fontFamily: "'Archivo', sans-serif" }}>
            {existente ? "Editar justificación" : "Justificar falta"}
          </h3>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-sm text-slate-600">{alumno.nombre}</p>

          {/* Días que abarca: por omisión, solo el día de la lista */}
          <div className="border border-slate-200 rounded-xl p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="block min-w-0">
                <span className="text-xs font-semibold text-slate-600">Desde</span>
                <input type="date" className={inputCls + " bg-slate-50"} value={fecha} disabled />
              </label>
              <label className="block min-w-0">
                <span className="text-xs font-semibold text-slate-600">Hasta</span>
                <input type="date" className={inputCls} value={hasta} min={fecha} disabled={guardando}
                  onChange={e => setHasta(e.target.value && e.target.value >= fecha ? e.target.value : fecha)} />
              </label>
            </div>
            {variosDias ? (
              <>
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <input type="checkbox" checked={soloHabiles} disabled={guardando}
                    onChange={e => setSoloHabiles(e.target.checked)} />
                  Solo de lunes a viernes
                </label>
                <p className={`text-xs rounded-lg px-2.5 py-1.5 border ${demasiados ? "text-rose-700 bg-rose-50 border-rose-200" : "text-sky-800 bg-sky-50 border-sky-200"}`}>
                  {demasiados
                    ? `Son ${extras.length + 1} días; el máximo es ${MAX_DIAS_RANGO}.`
                    : <><b>{extras.length + 1} días:</b> {[fecha, ...extras].map(fmtCorta).join(", ")}</>}
                </p>
                <p className="text-[11px] text-slate-400">
                  Si el alumno registra asistencia en alguno de los días siguientes, ese día no se justifica.
                </p>
              </>
            ) : (
              <p className="text-[11px] text-slate-400">
                Solo este día. Si el justificante abarca más, elige hasta qué fecha (puede ser futura).
              </p>
            )}
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Tipo de justificación</span>
            <select className={inputCls} value={tipo} onChange={e => setTipo(e.target.value)}>
              <option value="medica">Médica</option>
              <option value="personal">Personal</option>
              <option value="otra">Otra</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Motivo breve (opcional)</span>
            <textarea className={inputCls + " resize-none"} rows={2} maxLength={200}
              placeholder="Ej. Cita médica, trámite familiar…"
              value={motivo} onChange={e => setMotivo(e.target.value)} />
          </label>
          {/* Documento del justificante: receta, oficio o constancia */}
          <div className="border border-slate-200 rounded-xl p-3 space-y-2">
            <span className="text-xs font-semibold text-slate-600">
              Justificante (opcional)
            </span>

            {/* El que ya estaba guardado, si lo hay */}
            {existente?.archivo_guardado && !quitarDoc && !archivo && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-sky-50 border border-sky-200 rounded-lg px-2.5 py-1.5">
                <Paperclip size={12} className="text-sky-600 shrink-0" />
                <button type="button" className="flex-1 min-w-0 text-left text-sky-700 font-medium truncate hover:underline"
                  onClick={() => abrirJustificante(alumno.id, fecha)}>
                  {existente.archivo_nombre || "Ver justificante"}
                </button>
                <button type="button" className="text-rose-500 hover:text-rose-700 shrink-0"
                  title="Quitar este documento" onClick={() => setQuitarDoc(true)}>
                  <X size={13} />
                </button>
              </div>
            )}

            {quitarDoc && !archivo && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                El documento se retirará al guardar.{" "}
                <button type="button" className="font-semibold hover:underline"
                  onClick={() => setQuitarDoc(false)}>Conservarlo</button>
              </p>
            )}

            {/* Elegir uno nuevo */}
            {!archivo ? (
              <input type="file" className="text-sm w-full"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/*"
                onChange={e => { setArchivo(e.target.files[0] || null); setQuitarDoc(false); }} />
            ) : (
              <div className="flex items-center gap-2 text-xs bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                <Paperclip size={12} className="text-emerald-600 shrink-0" />
                <span className="flex-1 truncate">{archivo.name}</span>
                <button type="button" className="text-rose-500 hover:text-rose-700 shrink-0"
                  onClick={() => setArchivo(null)}><X size={13} /></button>
              </div>
            )}

            <p className="text-[11px] text-slate-400">
              Foto o PDF de la receta, el oficio o la constancia. Hasta ~7.5 MB.
              {existente?.archivo_guardado && !quitarDoc && " Si eliges otro, reemplaza al actual."}
            </p>
          </div>

          <p className="text-[11px] text-slate-400">
            El motivo y el justificante solo los ven la coordinación BAETAM y la
            administración general. A los docentes asignados únicamente les aparece
            que el alumno está justificado y el tipo.
          </p>
          {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
          <div className="flex items-center justify-between pt-2">
            {existente
              ? <button className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-50"
                  onClick={quitar} disabled={quitando || guardando}>
                  {quitando ? "Quitando…" : "Quitar justificación"}
                </button>
              : <span />}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {progreso && <span className="text-xs text-slate-500 flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" />{progreso}</span>}
              <button className={btnSec} onClick={onClose} disabled={guardando || quitando}>Cancelar</button>
              <button className={btnPrim} onClick={guardar} disabled={guardando || quitando || demasiados}>
                {guardando ? "Guardando…" : variosDias ? `Guardar ${extras.length + 1} días` : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   PASE DE SALIDA
   ----------------------------------------------------------------
   Alumnos que SÍ asistieron pero se retiraron antes por un motivo
   médico o personal. Se registra aparte: la asistencia del día no
   cambia (sigue contando como presente en todas las cifras) y no es
   una justificación. Sirve para tener constancia de quién salió, a
   qué hora, por qué y quién lo recogió, y para detectar alumnos que
   salen con frecuencia.
   ================================================================ */
const TIPOS_PASE = { medica: "Médico", personal: "Personal", otra: "Otro" };
const horaAhora = () => new Date().toTimeString().slice(0, 5);

const mensajePase = (al, p) =>
  `Buen día. Le informamos que ${al.nombre} se retiró del plantel hoy ${fmtFechaLarga(p.fecha)} a las ${p.hora} con pase de salida`
  + `${p.motivo ? ` (${p.motivo})` : ""}${p.recoge ? `, acompañado(a) por ${p.recoge}` : ""}. CBTA No. 291 · BAETAM.`;

function PanelPaseSalida({ alumnos, user }) {
  const [fecha, setFecha] = useState(hoyISO());
  const [presentes, setPresentes] = useState([]);   // asistencias del día
  const [pases, setPases] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [faltaSQL, setFaltaSQL] = useState(false);

  // Formulario
  const [q, setQ] = useState("");
  const [alumno, setAlumno] = useState(null);
  const [hora, setHora] = useState(horaAhora());
  const [tipo, setTipo] = useState("personal");
  const [motivo, setMotivo] = useState("");
  const [recoge, setRecoge] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");

  const porId = useMemo(() => new Map(alumnos.map(a => [a.id, a])), [alumnos]);

  const cargar = useCallback(async () => {
    setCargando(true); setErr("");
    const [as, ps] = await Promise.all([
      supabase.from("asistencias_baetam").select("alumno_id, nombre, semestre, grupo, hora, estado").eq("fecha", fecha).order("nombre"),
      supabase.from("pases_salida_baetam").select("*").eq("fecha", fecha).order("hora"),
    ]);
    if (as.error) setErr(as.error.message);
    setPresentes(as.data || []);
    if (ps.error) { setFaltaSQL(true); setPases([]); }
    else { setFaltaSQL(false); setPases(ps.data || []); }
    setCargando(false);
  }, [fecha]);
  useEffect(() => { cargar(); }, [cargar]);

  const conPase = new Set(pases.map(p => p.alumno_id));
  const coincidencias = q.trim().length < 2 ? [] : presentes.filter(r => {
    const t = normaliza(q);
    return normaliza(r.nombre || porId.get(r.alumno_id)?.nombre).includes(t)
      || String(r.alumno_id).includes(soloDigitos(q) || "@@");
  }).slice(0, 8);

  const elegir = (r) => {
    const al = porId.get(r.alumno_id) || { id: r.alumno_id, nombre: r.nombre, semestre: r.semestre, grupo: r.grupo };
    setAlumno({ ...al, entrada: r.hora });
    setQ(""); setMsg("");
    if (fecha === hoyISO()) setHora(horaAhora());
  };

  const guardar = async () => {
    if (!alumno) return;
    setGuardando(true); setErr(""); setMsg("");
    const fila = { alumno_id: alumno.id, fecha, hora: hora || horaAhora(), tipo,
      motivo: motivo.trim(), recoge: recoge.trim(), registrado_por: user?.id };
    const { error } = await supabase.from("pases_salida_baetam").insert(fila);
    setGuardando(false);
    if (error) { setErr("No se pudo guardar: " + error.message); return; }
    setMsg(`Pase de salida registrado para ${alumno.nombre}.`);
    setAlumno(null); setMotivo(""); setRecoge(""); setTipo("personal");
    await cargar();
  };

  const quitar = async (p) => {
    const al = porId.get(p.alumno_id);
    if (!window.confirm(`¿Eliminar el pase de salida de ${al?.nombre || p.alumno_id}?`)) return;
    const { error } = await supabase.from("pases_salida_baetam").delete().eq("id", p.id);
    if (error) { setErr(error.message); return; }
    await cargar();
  };

  const avisar = (p) => {
    const al = porId.get(p.alumno_id);
    const numero = numeroWhats(al?.telefono);
    if (!al || !numero) return;
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensajePase(al, p))}`, "_blank");
  };

  if (faltaSQL) return (
    <Card className="p-6 text-sm text-amber-800 bg-amber-50 border-amber-200">
      <b>Falta preparar la base de datos.</b>
      <span className="block text-xs mt-1">¿Ya se ejecutó pase_salida.sql en Supabase?</span>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Registrar */}
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm">Registrar pase de salida</h3>
            <label className="text-xs text-slate-500 flex items-center gap-1.5">
              Día
              <input type="date" className={inputCls + " !mt-0 !w-auto !py-1"} value={fecha} max={hoyISO()}
                onChange={e => { setFecha(e.target.value || hoyISO()); setAlumno(null); setMsg(""); }} />
            </label>
          </div>

          {alumno ? (
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold break-words">{alumno.nombre}</span>
                <span className="block text-xs text-slate-400">
                  {alumno.semestre}° {alumno.grupo} · Entrada {String(alumno.entrada || "").slice(0, 5)}
                </span>
              </span>
              <button className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
                onClick={() => setAlumno(null)}>Cambiar</button>
            </div>
          ) : (
            <div>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-[calc(50%+2px)] -translate-y-1/2 text-slate-400" />
                <input className={inputCls + " !pl-9"} placeholder="Busca entre los alumnos que asistieron…"
                  value={q} onChange={e => setQ(e.target.value)} disabled={cargando} />
              </div>
              {coincidencias.length > 0 && (
                <div className="mt-1 border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {coincidencias.map(r => (
                    <button key={r.alumno_id} className="w-full text-left px-3 py-2 hover:bg-slate-50" onClick={() => elegir(r)}>
                      <span className="block text-sm break-words">{r.nombre || porId.get(r.alumno_id)?.nombre}</span>
                      <span className="block text-[11px] text-slate-400">
                        {r.semestre}° {r.grupo} · Entrada {String(r.hora || "").slice(0, 5)}
                        {conPase.has(r.alumno_id) && <span className="text-amber-600"> · ya tiene pase este día</span>}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {q.trim().length >= 2 && coincidencias.length === 0 && !cargando && (
                <p className="text-xs text-slate-400 mt-1">
                  Ningún alumno con asistencia ese día coincide. El pase solo se da a quien registró asistencia.
                </p>
              )}
              {!cargando && presentes.length === 0 && (
                <p className="text-xs text-slate-400 mt-1">Ese día no hay asistencias registradas.</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <label className="block min-w-0">
              <span className="text-xs font-semibold text-slate-600">Hora de salida</span>
              <input type="time" className={inputCls} value={hora} onChange={e => setHora(e.target.value)} />
            </label>
            <label className="block min-w-0">
              <span className="text-xs font-semibold text-slate-600">Motivo</span>
              <select className={inputCls} value={tipo} onChange={e => setTipo(e.target.value)}>
                <option value="medica">Médico</option>
                <option value="personal">Personal</option>
                <option value="otra">Otro</option>
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Detalle (opcional)</span>
            <input className={inputCls} maxLength={200} placeholder="Ej. Dolor de cabeza, cita en el IMSS…"
              value={motivo} onChange={e => setMotivo(e.target.value)} />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-600">Quién lo recoge o autoriza (opcional)</span>
            <input className={inputCls} maxLength={120} placeholder="Ej. Su mamá, Sra. María Pech"
              value={recoge} onChange={e => setRecoge(e.target.value)} />
          </label>

          {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
          {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
          <div className="flex justify-end">
            <button className={btnPrim} onClick={guardar} disabled={!alumno || guardando}>
              {guardando ? "Guardando…" : "Registrar salida"}
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            La asistencia del alumno no cambia: sigue contando como presente. El pase no es una justificación.
          </p>
        </Card>

        {/* Pases del día */}
        <Card className="p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="font-bold text-sm">Salidas del {fecha === hoyISO() ? "día de hoy" : fmtFechaLarga(fecha)}</h3>
            <span className="text-xs text-slate-400">{pases.length}</span>
          </div>
          {cargando ? (
            <p className="text-sm text-slate-400 py-6 text-center"><Loader2 size={14} className="animate-spin inline mr-1" />Cargando…</p>
          ) : pases.length === 0 ? (
            <p className="text-sm text-slate-400 py-6 text-center">Sin pases de salida este día.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {pases.map(p => {
                const al = porId.get(p.alumno_id);
                const tel = numeroWhats(al?.telefono);
                return (
                  <div key={p.id} className="py-2.5 flex flex-wrap items-start gap-2">
                    <span className="text-sm font-bold w-12 shrink-0">{p.hora}</span>
                    <span className="flex-1 min-w-[160px]">
                      <span className="block text-sm font-semibold break-words">{al?.nombre || p.alumno_id}</span>
                      <span className="block text-xs text-slate-500">
                        {al ? `${al.semestre}° ${al.grupo} · ` : ""}{TIPOS_PASE[p.tipo] || p.tipo}
                        {p.motivo && ` · ${p.motivo}`}
                      </span>
                      {p.recoge && <span className="block text-xs text-slate-400">Lo recoge: {p.recoge}</span>}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {tel && (
                        <button className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50" title="Avisar al tutor por WhatsApp"
                          onClick={() => avisar(p)}><MessageCircle size={15} /></button>
                      )}
                      <button className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50" title="Eliminar"
                        onClick={() => quitar(p)}><Trash2 size={15} /></button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <ResumenPases alumnos={alumnos} porId={porId} />
    </div>
  );
}

/* Resumen de un periodo: cuántas salidas hubo, de qué tipo y qué
   alumnos salen con más frecuencia. No altera ninguna estadística. */
function ResumenPases({ alumnos, porId }) {
  const [desde, setDesde] = useState(() => {
    const d = new Date(); d.setDate(1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  });
  const [hasta, setHasta] = useState(hoyISO());
  const [filas, setFilas] = useState(null);

  useEffect(() => {
    let vivo = true;
    setFilas(null);
    supabase.from("pases_salida_baetam").select("*").gte("fecha", desde).lte("fecha", hasta)
      .order("fecha", { ascending: false }).limit(1000)
      .then(({ data, error }) => { if (vivo) setFilas(error ? [] : (data || [])); });
    return () => { vivo = false; };
  }, [desde, hasta]);

  const lista = filas || [];
  const porTipo = Object.keys(TIPOS_PASE).map(t => [t, lista.filter(p => p.tipo === t).length]);
  const conteo = new Map();
  lista.forEach(p => conteo.set(p.alumno_id, (conteo.get(p.alumno_id) || 0) + 1));
  const frecuentes = [...conteo.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);

  const exportar = () => {
    const f = [["Fecha", "Hora", "ID / Matrícula", "Alumno", "Semestre", "Grupo", "Motivo", "Detalle", "Lo recoge"]];
    lista.forEach(p => {
      const al = porId.get(p.alumno_id);
      f.push([p.fecha, p.hora, p.alumno_id, al?.nombre || "", al?.semestre || "", al?.grupo || "",
        TIPOS_PASE[p.tipo] || p.tipo, p.motivo || "", p.recoge || ""]);
    });
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "﻿" + f.map(r => r.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `baetam_pases_salida_${desde}_a_${hasta}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h3 className="font-bold text-sm">Resumen de pases de salida</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-slate-500">Desde
            <input type="date" className={inputCls + " !py-1"} value={desde} onChange={e => setDesde(e.target.value)} />
          </label>
          <label className="text-xs text-slate-500">Hasta
            <input type="date" className={inputCls + " !py-1"} value={hasta} onChange={e => setHasta(e.target.value)} />
          </label>
          <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar} disabled={!lista.length}>
            <Download size={13} />Exportar a Excel
          </button>
        </div>
      </div>
      {filas === null ? (
        <p className="text-sm text-slate-400"><Loader2 size={14} className="animate-spin inline mr-1" />Cargando…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Stat icono={UserMinus} label="Pases en el periodo" valor={lista.length} />
            {porTipo.map(([t, n]) => <Stat key={t} icono={Clock} label={TIPOS_PASE[t]} valor={n} />)}
          </div>
          <div>
            <div className="text-xs font-semibold text-slate-600 mb-1">Alumnos con más salidas</div>
            {frecuentes.length === 0 ? (
              <p className="text-sm text-slate-400">Sin pases de salida en este periodo.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {frecuentes.map(([id, n]) => {
                  const al = porId.get(id);
                  return (
                    <div key={id} className="flex items-center gap-2 px-3 py-2 text-sm">
                      <span className="flex-1 min-w-0 break-words">{al?.nombre || id}
                        {al && <span className="text-xs text-slate-400"> · {al.semestre}° {al.grupo}</span>}
                      </span>
                      <span className={`font-bold ${n >= 3 ? "text-amber-600" : "text-slate-700"}`}>{n}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </Card>
  );
}

/* ================================================================
   EXPEDIENTE DEL ALUMNO (desde el Historial y desde Seguimiento)
   ----------------------------------------------------------------
   Busca a un alumno y muestra todo su registro en un periodo, día
   por día: asistencias y retardos con su hora, faltas, faltas
   justificadas (con tipo, motivo y cuándo se registró la
   justificación) y pases de salida (hora y quién lo recogió).

   Una falta se cuenta igual que en el seguimiento: un día en que se
   pasó lista, su grupo tuvo clase y el alumno no registró asistencia.
   ================================================================ */
const fmtHora = (h) => String(h || "").slice(0, 5);
const fmtFechaHora = (ts) => {
  if (!ts) return "";
  const d = new Date(ts);
  return isNaN(d) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};
const ETIQUETA_DIA = { asistencia: "Asistencia", retardo: "Retardo", justificada: "Falta justificada", falta: "Falta" };

/* Junta asistencias, justificaciones y pases de un alumno en una
   lista por día, de la fecha más reciente a la más antigua. */
async function cargarExpediente(alumno, desde, hasta) {
  const [fe, dc, as, ju, ps] = await Promise.all([
    supabase.rpc("fechas_con_lista_baetam", { desde, hasta }),
    supabase.from("dias_clase_baetam").select("fecha, grupos, motivo").gte("fecha", desde).lte("fecha", hasta),
    supabase.from("asistencias_baetam").select("fecha, hora, estado, manual")
      .eq("alumno_id", alumno.id).gte("fecha", desde).lte("fecha", hasta),
    supabase.from("justificaciones_baetam").select("*")
      .eq("alumno_id", alumno.id).gte("fecha", desde).lte("fecha", hasta),
    supabase.from("pases_salida_baetam").select("*")
      .eq("alumno_id", alumno.id).gte("fecha", desde).lte("fecha", hasta),
  ]);
  if (as.error) return { filas: [], error: as.error.message };
  const dia = (f) => String(f).slice(0, 10);
  const exc = new Map((dc.error ? [] : dc.data || []).map(d => [dia(d.fecha), d]));
  const asis = new Map((as.data || []).map(r => [dia(r.fecha), r]));
  const just = new Map((ju.error ? [] : ju.data || []).map(j => [dia(j.fecha), j]));
  const pases = new Map();
  (ps.error ? [] : ps.data || []).forEach(p => { const k = dia(p.fecha); pases.set(k, [...(pases.get(k) || []), p]); });

  const fechas = new Set([...(fe.error ? [] : (fe.data || []).map(x => dia(x.fecha))), ...asis.keys(), ...just.keys(), ...pases.keys()]);
  const filas = [];
  [...fechas].sort().reverse().forEach(f => {
    const a = asis.get(f), j = just.get(f), p = pases.get(f) || [];
    const tocaba = tuvoClase(exc.get(f), alumno.semestre, alumno.grupo, f);
    let tipo;
    if (a) tipo = a.estado === "Retardo" ? "retardo" : "asistencia";
    else if (j) tipo = "justificada";
    else if (tocaba && f <= hoyISO()) tipo = "falta";
    else return;            // sin clase para su grupo y sin registros
    filas.push({ fecha: f, tipo, a, j, p });
  });
  return { filas, error: "" };
}

/* ---------- Reporte en PDF para padres o tutores ----------------
   El generador de PDF se descarga solo la primera vez que alguien
   lo usa (no hace más pesado el portal para los demás). En el
   celular se abre el menú de compartir para mandarlo por WhatsApp;
   en la computadora se descarga. */
const CDN_JSPDF = "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/+esm";
const CDN_AUTOTABLE = "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.mjs";
let promesaLibPDF = null;
const funcionDe = (m, nombre) =>
  [m?.[nombre], m?.default?.[nombre], m?.default, m?.default?.default].find(f => typeof f === "function");
const cargarLibPDF = () => {
  if (!promesaLibPDF) {
    promesaLibPDF = Promise.all([import("jspdf").catch(() => import(/* @vite-ignore */ CDN_JSPDF)), import("jspdf-autotable").catch(() => import(/* @vite-ignore */ CDN_AUTOTABLE))])
      .then(([a, b]) => {
        const lib = { jsPDF: funcionDe(a, "jsPDF"), autoTable: funcionDe(b, "autoTable") };
        if (!lib.jsPDF || !lib.autoTable) throw new Error("No se reconoció el generador de PDF.");
        return lib;
      })
      .catch(e => { promesaLibPDF = null; throw e; });
  }
  return promesaLibPDF;
};
let promesaLogo = null;
const cargarLogo = () => {
  if (!promesaLogo) {
    promesaLogo = fetch(import.meta.env.BASE_URL + "logo.png")
      .then(r => r.ok ? r.blob() : Promise.reject(new Error("sin logo")))
      .then(b => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); }))
      .then(d => new Promise(ok => { const i = new Image(); i.onload = () => ok({ d, w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => ok(null); i.src = d; }))
      .catch(() => null);
  }
  return promesaLogo;
};
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];
// "mar 13 oct 2026"
const fmtDiaCorto = (f) => {
  const [a, m, d] = f.split("-").map(Number);
  return `${DIAS_SEMANA[new Date(a, m - 1, d).getDay()].slice(0, 3)} ${d} ${MESES_CORTOS[m - 1]} ${a}`;
};
// "13 de octubre de 2026"
const fmtFechaTexto = (f) => {
  const [a, m, d] = f.split("-").map(Number);
  return `${d} de ${MESES_LARGOS[m - 1]} de ${a}`;
};

async function generarReportePDF({ alumno, desde, hasta, filas }) {
  const [{ jsPDF, autoTable }, logo] = await Promise.all([cargarLibPDF(), cargarLogo()]);
  const VERDE = [31, 122, 63], AMARILLO = [232, 185, 49], TXT = [24, 33, 27], GRIS = [74, 90, 79];
  const COLOR_TIPO = { asistencia: [4, 120, 87], retardo: [180, 83, 9], justificada: [3, 105, 161], falta: [190, 18, 60] };
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 42;

  const encabezado = () => {
    if (logo) { const h = 62, w = h * logo.w / logo.h; doc.addImage(logo.d, "PNG", M, 26, w, h); }
    doc.setTextColor(...GRIS); doc.setFont("helvetica", "bold"); doc.setFontSize(7.5);
    doc.text("SEMS - DGETAYCM", W - M, 36, { align: "right" });
    doc.setTextColor(...VERDE); doc.setFontSize(11);
    doc.text("Centro de Bachillerato Tecnológico", W - M, 51, { align: "right" });
    doc.text("Agropecuario No. 291", W - M, 64, { align: "right" });
    doc.setTextColor(...TXT); doc.setFontSize(9);
    doc.text("“Ignacio Ramírez Calzada”", W - M, 76, { align: "right" });
    doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(8);
    doc.text("C.C.T. 23DTA0291Z", W - M, 87, { align: "right" });
    doc.setDrawColor(...VERDE); doc.setLineWidth(2.4); doc.line(M, 97, W - M, 97);
  };
  const pie = (n, total) => {
    doc.setDrawColor(...VERDE); doc.setLineWidth(0.8); doc.line(M, H - 50, W - M, H - 50);
    doc.setTextColor(61, 74, 65); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
    doc.text("Carretera Federal 184, Km 121, Dziuché, Quintana Roo, C.P. 77800", W / 2, H - 39, { align: "center" });
    const ancho = W - 2 * M;
    doc.setFillColor(...VERDE); doc.rect(M, H - 32, ancho * 0.857, 6, "F");
    doc.setFillColor(...AMARILLO); doc.rect(M + ancho * 0.857, H - 32, ancho * 0.143, 6, "F");
    doc.setTextColor(140, 150, 143); doc.setFontSize(7);
    doc.text(`Generado desde Mi portal CBTA 291 · Página ${n} de ${total}`, W / 2, H - 16, { align: "center" });
  };

  encabezado();
  const hoy = new Date();
  doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text(`Dziuché, Q. Roo, a ${hoy.getDate()} de ${MESES_LARGOS[hoy.getMonth()]} de ${hoy.getFullYear()}`,
    W - M, 120, { align: "right" });
  doc.setTextColor(...TXT); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.text("Reporte de asistencia del alumno", M, 140);
  if (ES_BAETAM) {
    doc.setTextColor(...VERDE); doc.setFontSize(9.5);
    doc.text("Bachillerato BAETAM", M, 154);
  }

  // Datos del alumno
  const tel = soloDigitos(alumno.telefono);
  autoTable(doc, {
    startY: ES_BAETAM ? 164 : 152,
    theme: "plain",
    margin: { left: M, right: M },
    styles: { font: "helvetica", fontSize: 9, textColor: TXT, cellPadding: { top: 3, bottom: 3, left: 0, right: 6 } },
    columnStyles: { 0: { fontStyle: "bold", textColor: GRIS, cellWidth: 92 }, 2: { fontStyle: "bold", textColor: GRIS, cellWidth: 70 } },
    body: [
      ["Alumno(a):", alumno.nombre || "", "Matrícula:", String(alumno.id)],
      ["Semestre y grupo:", `${alumno.semestre ? alumno.semestre + "° " : ""}${alumno.grupo || ""}`, "Periodo:", `${fmtFechaTexto(desde)} al ${fmtFechaTexto(hasta)}`],
      ["Madre, padre o tutor:", alumno.tutor || "—", "Teléfono:", tel || "—"],
    ],
  });

  // Resumen en cifras
  const cuenta = (t) => filas.filter(f => f.tipo === t).length;
  const nPases = filas.reduce((n, f) => n + f.p.length, 0);
  const asistio = cuenta("asistencia") + cuenta("retardo");
  const conClase = filas.length;
  const cajas = [["Días con clase", conClase, TXT], ["Asistencias", cuenta("asistencia"), COLOR_TIPO.asistencia],
    ["Retardos", cuenta("retardo"), COLOR_TIPO.retardo], ["Faltas", cuenta("falta"), COLOR_TIPO.falta],
    ["Justificadas", cuenta("justificada"), COLOR_TIPO.justificada], ["Pases de salida", nPases, [109, 40, 217]]];
  let y = doc.lastAutoTable.finalY + 12;
  const gap = 6, wc = (W - 2 * M - gap * (cajas.length - 1)) / cajas.length;
  cajas.forEach(([t, n, c], i) => {
    const x = M + i * (wc + gap);
    doc.setDrawColor(220, 226, 222); doc.setFillColor(247, 249, 248); doc.setLineWidth(0.6);
    doc.roundedRect(x, y, wc, 44, 4, 4, "FD");
    doc.setTextColor(...c); doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    doc.text(String(n), x + wc / 2, y + 22, { align: "center" });
    doc.setTextColor(...GRIS); doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
    doc.text(t, x + wc / 2, y + 35, { align: "center" });
  });
  y += 60;
  doc.setTextColor(...TXT); doc.setFontSize(9.5); doc.setFont("helvetica", "normal");
  const pct = conClase ? Math.round(100 * asistio / conClase) : 0;
  doc.text(conClase
    ? `Asistió ${asistio} de los ${conClase} día(s) en que su grupo tuvo clase en el periodo (${pct}% de asistencia).`
    : "No hay días con clase registrados en este periodo.", M, y);

  // Detalle día por día, en orden cronológico
  const cuerpo = [...filas].reverse().map(f => {
    const obs = [];
    if (f.a?.manual) obs.push("Registro manual (sin credencial)");
    if (f.j) obs.push(`Justificación ${(TIPOS_JUSTIFICACION[f.j.tipo] || f.j.tipo || "").toLowerCase()}`
      + (f.j.motivo ? `: ${f.j.motivo}` : "") + (f.j.creado ? ` (registrada el ${fmtFechaHora(f.j.creado)})` : ""));
    f.p.forEach(p => obs.push(`Pase de salida a las ${p.hora}` + (p.motivo ? ` · ${p.motivo}` : "") + (p.recoge ? ` · lo recogió ${p.recoge}` : "")));
    return [fmtDiaCorto(f.fecha), ETIQUETA_DIA[f.tipo], f.a ? fmtHora(f.a.hora) : "—", obs.join("\n")];
  });
  autoTable(doc, {
    startY: y + 12,
    margin: { left: M, right: M, top: 112, bottom: 64 },
    head: [["Fecha", "Situación", "Entrada", "Observaciones"]],
    body: cuerpo.length ? cuerpo : [["—", "Sin registros", "—", ""]],
    styles: { font: "helvetica", fontSize: 8.5, textColor: TXT, cellPadding: 4, lineColor: [226, 232, 228], lineWidth: 0.5, valign: "middle" },
    headStyles: { fillColor: VERDE, textColor: [255, 255, 255], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 250, 249] },
    columnStyles: { 0: { cellWidth: 88 }, 1: { cellWidth: 92, fontStyle: "bold" }, 2: { cellWidth: 50, halign: "center" } },
    didParseCell: (d) => {
      if (d.section !== "body" || d.column.index !== 1) return;
      const tipo = Object.keys(ETIQUETA_DIA).find(k => ETIQUETA_DIA[k] === d.cell.raw);
      if (tipo) d.cell.styles.textColor = COLOR_TIPO[tipo];
    },
    didDrawPage: (d) => { if (d.pageNumber > 1) encabezado(); },
  });

  // Nota y firma
  y = doc.lastAutoTable.finalY + 14;
  if (y > H - 170) { doc.addPage(); encabezado(); y = 130; }
  doc.setTextColor(...GRIS); doc.setFont("helvetica", "italic"); doc.setFontSize(7.5);
  doc.text("Se cuenta como falta cada día en que su grupo tuvo clase y no se registró su asistencia. "
    + "Los días justificados no se consideran faltas.", M, y, { maxWidth: W - 2 * M });
  y += 62;
  doc.setTextColor(...TXT); doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
  doc.text("A T E N T A M E N T E", W / 2, y, { align: "center" });
  doc.setDrawColor(...TXT); doc.setLineWidth(0.6); doc.line(W / 2 - 110, y + 34, W / 2 + 110, y + 34);
  doc.text(ES_BAETAM ? "Coordinación BAETAM" : "Control Escolar", W / 2, y + 47, { align: "center" });

  const total = doc.internal.getNumberOfPages();
  for (let i = 1; i <= total; i++) { doc.setPage(i); pie(i, total); }

  const nombre = `Reporte_asistencia_${String(alumno.id).replace(/[^\w-]/g, "")}${ES_BAETAM ? "_BAETAM" : ""}.pdf`;
  const archivo = new File([doc.output("blob")], nombre, { type: "application/pdf" });
  const movil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (movil && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: "Reporte de asistencia", text: `Reporte de asistencia de ${alumno.nombre}` });
      return "compartido";
    } catch (e) {
      if (e?.name === "AbortError") return "cancelado";   // cerró el menú
      // si el celular no dejó compartir, se descarga
    }
  }
  const el = document.createElement("a");
  el.href = URL.createObjectURL(archivo);
  el.download = nombre;
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 4000);
  return "descargado";
}

function BuscarAlumnoHistorial({ alumnos, onElegir }) {
  const [q, setQ] = useState("");
  const t = normaliza(q);
  const lista = t.length < 2 ? [] : alumnos.filter(a =>
    normaliza(a.nombre).includes(t) || String(a.id).includes(soloDigitos(q) || "@@")).slice(0, 8);
  return (
    <Card className="p-3">
      <div className="text-xs font-semibold text-slate-600 mb-1">Registro completo de un alumno</div>
      <div className="relative">
        <Search size={14} className="absolute left-3 top-[calc(50%+2px)] -translate-y-1/2 text-slate-400" />
        <input className={inputCls + " !pl-9"} placeholder="Busca por nombre o matrícula…"
          value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {lista.length > 0 && (
        <div className="mt-1 border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
          {lista.map(a => (
            <button key={a.id} className="w-full text-left px-3 py-2 hover:bg-slate-50"
              onClick={() => { onElegir(a); setQ(""); }}>
              <span className="block text-sm break-words">{a.nombre}
                {a.activo === false && <span className="ml-1.5 text-[11px] text-rose-500">(baja)</span>}</span>
              <span className="block text-[11px] text-slate-400">{a.semestre}° {a.grupo} · {a.id}</span>
            </button>
          ))}
        </div>
      )}
      {t.length >= 2 && lista.length === 0 && <p className="text-xs text-slate-400 mt-1">Ningún alumno coincide.</p>}
    </Card>
  );
}

function ExpedienteAlumno({ alumno, onCerrar, desdeInicial, hastaInicial }) {
  const [desde, setDesde] = useState(desdeInicial || inicioSemestre());
  const [hasta, setHasta] = useState(hastaInicial || hoyISO());
  const [dias, setDias] = useState(null);
  const [err, setErr] = useState("");
  const [filtro, setFiltro] = useState("todo");
  const [pdf, setPdf] = useState("");          // "", "generando", o un mensaje

  useEffect(() => {
    let vivo = true;
    setDias(null); setErr("");
    cargarExpediente(alumno, desde, hasta).then(({ filas, error }) => {
      if (!vivo) return;
      setErr(error); setDias(filas);
    });
    return () => { vivo = false; };
  }, [alumno.id, alumno.semestre, alumno.grupo, desde, hasta]);

  // Se prepara el generador de PDF en segundo plano, para que el
  // botón responda al instante (y el celular deje compartir).
  useEffect(() => { cargarLibPDF().catch(() => {}); cargarLogo(); }, []);

  const hacerPDF = async () => {
    setPdf("generando");
    try {
      const r = await generarReportePDF({ alumno, desde, hasta, filas: dias || [] });
      setPdf(r === "descargado" ? "Reporte descargado." : r === "compartido" ? "Reporte compartido." : "");
    } catch (e) {
      setPdf("No se pudo generar el PDF. Revisa tu conexión a internet e inténtalo de nuevo.");
    }
  };

  const cuenta = (t) => (dias || []).filter(d => d.tipo === t).length;
  const nPases = (dias || []).reduce((n, d) => n + d.p.length, 0);
  const visibles = (dias || []).filter(d => filtro === "todo" || d.tipo === filtro || (filtro === "pase" && d.p.length));

  const exportar = () => {
    const f = [["Fecha", "Día", "Situación", "Hora de entrada", "Registro", "Justificación", "Motivo", "Justificación registrada", "Pase de salida", "Lo recogió"]];
    (dias || []).forEach(d => f.push([d.fecha, DIAS_SEMANA[diaSemanaDe(d.fecha)], ETIQUETA_DIA[d.tipo],
      d.a ? fmtHora(d.a.hora) : "", d.a ? (d.a.manual ? "Manual" : "QR") : "",
      d.j ? (TIPOS_JUSTIFICACION[d.j.tipo] || d.j.tipo) : "", d.j?.motivo || "", d.j ? fmtFechaHora(d.j.creado) : "",
      d.p.map(p => p.hora).join(" / "), d.p.map(p => p.recoge || "").filter(Boolean).join(" / ")]));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "﻿" + f.map(r => r.map(esc).join(",")).join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el.download = `baetam_registro_${alumno.id}_${desde}_a_${hasta}.csv`;
    el.click();
    URL.revokeObjectURL(el.href);
  };

  const ESTILO = {
    asistencia: ["Asistencia", "bg-emerald-50 text-emerald-700 border-emerald-200"],
    retardo: ["Retardo", "bg-amber-50 text-amber-700 border-amber-200"],
    justificada: ["Falta justificada", "bg-sky-50 text-sky-700 border-sky-200"],
    falta: ["Falta", "bg-rose-50 text-rose-700 border-rose-200"],
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl my-8 min-w-0" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="font-bold text-base break-words" style={{ fontFamily: "'Archivo', sans-serif" }}>{alumno.nombre}</h3>
            <p className="text-xs text-slate-500">{alumno.semestre}° {alumno.grupo} · {alumno.id}
              {alumno.tutor ? ` · Tutor: ${alumno.tutor}` : ""}</p>
          </div>
          <button onClick={onCerrar} className="p-1 rounded-lg hover:bg-slate-100 shrink-0"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-500">Desde
              <input type="date" className={inputCls} value={desde} onChange={e => setDesde(e.target.value || inicioSemestre())} />
            </label>
            <label className="text-xs text-slate-500">Hasta
              <input type="date" className={inputCls} value={hasta} max={hoyISO()} onChange={e => setHasta(e.target.value || hoyISO())} />
            </label>
            <div className="flex flex-wrap gap-2 ml-auto">
              <button className={btnSec + " !px-3 !py-2"} onClick={exportar} disabled={!dias?.length}>
                <Download size={13} />Excel
              </button>
              <button className={btnPrim + " !px-3 !py-2"} onClick={hacerPDF} disabled={dias === null || pdf === "generando"}
                title="Reporte con membrete para la madre, padre o tutor">
                {pdf === "generando" ? <Loader2 size={13} className="animate-spin" /> : <FileText size={13} />}Reporte PDF
              </button>
            </div>
          </div>
          {pdf && pdf !== "generando" && <p className="text-xs text-slate-500 -mt-2 text-right">{pdf}</p>}

          {dias === null ? (
            <p className="text-sm text-slate-400 py-8 text-center"><Loader2 size={15} className="animate-spin inline mr-2" />Consultando…</p>
          ) : err ? (
            <p className="text-sm text-rose-600">{err}</p>
          ) : (
            <>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {[["todo", "Días", dias.length, "text-slate-800"], ["asistencia", "Asistencias", cuenta("asistencia"), "text-emerald-600"],
                  ["retardo", "Retardos", cuenta("retardo"), "text-amber-600"], ["falta", "Faltas", cuenta("falta"), "text-rose-600"],
                  ["justificada", "Justificadas", cuenta("justificada"), "text-sky-600"]].map(([id, t, n, c]) => (
                  <button key={id} onClick={() => setFiltro(id)}
                    className={`rounded-xl border p-2 text-center transition ${filtro === id ? "border-[#1a2340] ring-2 ring-[#1a2340]/15" : "border-slate-200 hover:bg-slate-50"}`}>
                    <div className={`text-lg font-bold ${c}`}>{n}</div>
                    <div className="text-[11px] text-slate-500">{t}</div>
                  </button>
                ))}
              </div>
              {nPases > 0 && (
                <button onClick={() => setFiltro("pase")}
                  className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${filtro === "pase" ? "bg-violet-600 text-white border-violet-600" : "bg-violet-50 text-violet-700 border-violet-200"}`}>
                  {nPases} pase(s) de salida
                </button>
              )}

              {visibles.length === 0 ? (
                <p className="text-sm text-slate-400 py-6 text-center">Sin registros en este periodo.</p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-[28rem] overflow-y-auto">
                  {visibles.map(d => (
                    <div key={d.fecha} className="px-3 py-2.5 flex flex-wrap items-start gap-x-3 gap-y-1">
                      <div className="w-36 shrink-0">
                        <div className="text-sm font-semibold capitalize">{DIAS_SEMANA[diaSemanaDe(d.fecha)]}</div>
                        <div className="text-xs text-slate-500">{fmtFechaLarga(d.fecha).replace(/^[^,]+, /, "")}</div>
                      </div>
                      <div className="flex-1 min-w-[200px] space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-lg border ${ESTILO[d.tipo][1]}`}>{ESTILO[d.tipo][0]}</span>
                          {d.a && <span className="text-sm text-slate-700">Entrada {fmtHora(d.a.hora)}
                            <span className="text-[11px] text-slate-400"> · {d.a.manual ? "registro manual" : "QR"}</span></span>}
                        </div>
                        {d.j && (
                          <div className="text-xs text-slate-600">
                            <ClipboardCheck size={12} className="inline mr-1 text-sky-600" />
                            Justificación {TIPOS_JUSTIFICACION[d.j.tipo] || d.j.tipo}{d.j.motivo ? `: ${d.j.motivo}` : ""}
                            {d.j.creado && <span className="text-slate-400"> · registrada el {fmtFechaHora(d.j.creado)}</span>}
                            {d.j.archivo_guardado && (
                              <button className="ml-1.5 text-indigo-600 font-semibold hover:underline"
                                onClick={() => abrirJustificante(alumno.id, d.fecha)}>
                                <Paperclip size={11} className="inline" /> ver justificante
                              </button>
                            )}
                          </div>
                        )}
                        {d.p.map(p => (
                          <div key={p.id} className="text-xs text-violet-700">
                            <UserMinus size={12} className="inline mr-1" />
                            Pase de salida a las {p.hora}{p.motivo ? ` · ${p.motivo}` : ""}{p.recoge ? ` · lo recogió ${p.recoge}` : ""}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <p className="text-[11px] text-slate-400">
                Se cuentan como falta los días en que se pasó lista, su grupo tuvo clase y no registró asistencia.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   AVISOS AUTOMÁTICOS AL TUTOR
   ----------------------------------------------------------------
   Todos los días a las 5:15 pm el servidor revisa a cada alumno con
   los límites del semáforo. Si alguno llegó al amarillo o al rojo de
   faltas o de retardos, deja un aviso pendiente (uno por nivel en el
   semestre) y suena la campanita de control escolar. Aquí se manda
   el mensaje por WhatsApp en un toque y queda registrado quién lo
   mandó y cuándo.

   WhatsApp no permite mandar mensajes solos sin su servicio de pago
   para empresas; por eso el último toque lo da una persona.

   Si avisos_tutor.sql aún no se ejecuta, todo sigue funcionando como
   antes y solo aparece una nota para activarlo.
   ================================================================ */
const mensajeTutor = (nombre, tipo, cantidad, nivel) => {
  const urgente = nivel === "rojo" ? " Es importante que se comunique con el plantel a la brevedad." : "";
  return tipo === "retardos"
    ? `Buen día. Le informamos que ${nombre} acumula ${cantidad} retardo(s) en lo que va del semestre. ` +
      `Le pedimos apoyarnos para que llegue a tiempo.${urgente} CBTA No. 291 · BAETAM.`
    : `Buen día. Le informamos que ${nombre} acumula ${cantidad} inasistencia(s) en lo que va del semestre. ` +
      `Le pedimos comunicarse con el plantel.${urgente} CBTA No. 291 · BAETAM.`;
};

function useAvisosTutor(user) {
  const [avisos, setAvisos] = useState(null);
  const [disponible, setDisponible] = useState(true);
  const [cfg, setCfg] = useState(null);
  const periodo = inicioSemestre();

  const cargar = useCallback(async (revisar = false) => {
    // Si el reloj del servidor no estuviera activo, abrir Seguimiento
    // hace la misma revisión (no duplica avisos).
    if (revisar) await supabase.rpc("generar_avisos_tutor_baetam");
    const [av, cf] = await Promise.all([
      supabase.from("avisos_tutor_baetam").select("*").eq("periodo", periodo).order("creado", { ascending: false }),
      supabase.from("avisos_tutor_config_baetam").select("*").eq("id", 1).maybeSingle(),
    ]);
    if (av.error) { setDisponible(false); setAvisos([]); return; }
    setDisponible(true);
    setAvisos(av.data || []);
    if (!cf.error && cf.data) setCfg(cf.data);
  }, [periodo]);

  useEffect(() => { cargar(true); }, [cargar]);

  const atender = useCallback(async (aviso, estado) => {
    const cambios = { estado, atendido: new Date().toISOString(), atendido_por: user?.nombre || user?.email || "" };
    setAvisos(l => (l || []).map(a => a.id === aviso.id ? { ...a, ...cambios } : a));
    const { error } = await supabase.from("avisos_tutor_baetam").update(cambios).eq("id", aviso.id);
    if (error) { alert("No se pudo guardar el aviso: " + error.message); cargar(); }
  }, [user, cargar]);

  const guardarCfg = useCallback(async (cambios, revisar = false) => {
    setCfg(c => ({ ...(c || {}), ...cambios, ajustado: true }));
    const { error } = await supabase.from("avisos_tutor_config_baetam")
      .upsert({ id: 1, ...cambios, ajustado: true, actualizado: new Date().toISOString() });
    if (!error && revisar) cargar(true);
    return error;
  }, [cargar]);

  return { avisos, disponible, cfg, cargar, atender, guardarCfg };
}

function AvisosTutor({ av, alumnos, onVerRegistro }) {
  const [verAtendidos, setVerAtendidos] = useState(false);
  if (!av.disponible) {
    return (
      <Card className="p-3 text-xs text-slate-500 flex items-start gap-2">
        <Bell size={14} className="mt-0.5 shrink-0" />
        <span>Para activar los <b>avisos automáticos al tutor</b>, ejecuta <b>avisos_tutor.sql</b> en Supabase.</span>
      </Card>
    );
  }
  if (av.avisos === null) return null;

  const porId = new Map(alumnos.map(a => [a.id, a]));
  const pendientes = av.avisos.filter(a => a.estado === "pendiente");
  const atendidos = av.avisos.filter(a => a.estado !== "pendiente");
  const activo = av.cfg ? av.cfg.activo !== false : true;

  const enviar = (aviso) => {
    const al = porId.get(aviso.alumno_id);
    const tel = soloDigitos(al?.telefono);
    if (!tel) { alert(`No hay teléfono registrado para el tutor de ${al?.nombre || "este alumno"}.`); return; }
    const numero = tel.length === 10 ? "52" + tel : tel;
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensajeTutor(al.nombre, aviso.tipo, aviso.cantidad, aviso.nivel))}`, "_blank");
    av.atender(aviso, "enviado");
  };

  const chip = (a) => (
    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${COLORES_SEM[a.nivel].chip}`}>
      {a.cantidad} {a.tipo === "retardos" ? "retardo(s)" : "falta(s)"} · {ETIQUETA_SEM[a.tipo][a.nivel]}
    </span>
  );
  const nombreDe = (a) => porId.get(a.alumno_id)?.nombre || `(${a.alumno_id})`;
  const grupoDe = (a) => { const al = porId.get(a.alumno_id); return al ? `${al.semestre ? al.semestre + "° " : ""}${al.grupo || ""}` : ""; };

  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-[220px]">
          <h3 className="font-bold text-sm flex items-center gap-1.5">
            <Bell size={15} />Avisos al tutor
            {pendientes.length > 0 && <span className="text-[11px] font-bold bg-rose-600 text-white rounded-full px-2 py-0.5">{pendientes.length}</span>}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {activo
              ? "Se revisa solo todos los días a las 5:15 pm con los límites del semáforo. Toca WhatsApp para mandar el mensaje; queda registrado quién lo mandó y cuándo."
              : "La revisión automática está apagada. Los límites del semáforo siguen funcionando como siempre."}
          </p>
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer select-none">
          <input type="checkbox" className="w-4 h-4 accent-[#1a2340]" checked={activo}
            onChange={e => av.guardarCfg({ activo: e.target.checked }, e.target.checked)} />
          Revisión automática
        </label>
      </div>

      {pendientes.length === 0 ? (
        <p className="text-sm text-slate-400 py-2">Sin avisos pendientes.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-80 overflow-y-auto">
          {pendientes.map(a => {
            const al = porId.get(a.alumno_id);
            return (
              <div key={a.id} className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2">
                <button className="flex-1 min-w-0 text-left hover:underline" onClick={() => al && onVerRegistro(al)} title="Ver su registro completo">
                  <div className="text-sm font-medium break-words">
                    <span className="w-2.5 h-2.5 rounded-full inline-block mr-1.5 align-middle" style={{ background: COLORES_SEM[a.nivel].punto }} />
                    {nombreDe(a)}
                  </div>
                  <div className="text-xs text-slate-500">{grupoDe(a)} · detectado el {fmtFechaHora(a.creado)}</div>
                </button>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {chip(a)}
                  <button className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                    onClick={() => enviar(a)} disabled={!soloDigitos(al?.telefono)}
                    title={soloDigitos(al?.telefono) ? "Mandar el aviso por WhatsApp" : "Sin teléfono registrado"}>
                    <MessageCircle size={13} />WhatsApp
                  </button>
                  <button className="text-xs text-slate-400 hover:text-slate-600 px-1.5 py-1.5" onClick={() => av.atender(a, "descartado")}
                    title="No mandar este aviso">
                    Descartar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {atendidos.length > 0 && (
        <div>
          <button className="text-xs font-semibold text-slate-500 hover:underline" onClick={() => setVerAtendidos(v => !v)}>
            {verAtendidos ? "Ocultar" : "Ver"} avisos atendidos ({atendidos.length})
          </button>
          {verAtendidos && (
            <div className="mt-2 divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
              {atendidos.map(a => (
                <div key={a.id} className="px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <div className="flex-1 min-w-[180px]">
                    <div className="text-sm break-words">{nombreDe(a)} <span className="text-xs text-slate-400">{grupoDe(a)}</span></div>
                    <div className="text-[11px] text-slate-500">
                      {a.estado === "enviado" ? `Enviado por WhatsApp${a.atendido_por ? ` por ${a.atendido_por}` : ""} el ${fmtFechaHora(a.atendido)}`
                        : a.estado === "descartado" ? `Descartado${a.atendido_por ? ` por ${a.atendido_por}` : ""} el ${fmtFechaHora(a.atendido)}`
                        : "Pasó a rojo antes de mandarse; se avisó con el nivel rojo"}
                    </div>
                  </div>
                  {chip(a)}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/* ================================================================
   HISTORIAL: consulta de días anteriores
   ================================================================ */
function PanelHistorial({ alumnos, user }) {
  const [desde, setDesde] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() - 14);
    return d.toISOString().slice(0, 10);
  });
  const [hasta, setHasta] = useState(hoyISO());
  const [porDia, setPorDia] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [err, setErr] = useState("");
  const [detalle, setDetalle] = useState(null);      // fecha abierta
  const [filasDia, setFilasDia] = useState([]);      // alumnos de esa fecha
  const [justDia, setJustDia] = useState([]);        // justificaciones de esa fecha
  const [excepDia, setExcepDia] = useState(null);    // ¿fue día especial?
  const [marcandoDia, setMarcandoDia] = useState(false);
  const [vistaDia, setVistaDia] = useState("presentes");
  const [justificando, setJustificando] = useState(null);
  const [cargandoDia, setCargandoDia] = useState(false);
  const [borrando, setBorrando] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [expediente, setExpediente] = useState(null);   // alumno cuyo registro se consulta

  /* El resumen lo calcula la base y devuelve una fila por día. Traer
     los registros completos aquí fallaría: con 371 alumnos, tres días
     ya pasan el tope de 1000 filas de Supabase. */
  const consultar = useCallback(async () => {
    setCargando(true); setErr("");
    const { data, error } = await supabase.rpc("resumen_asistencia_baetam", { desde, hasta });
    if (error) { setErr(error.message); setPorDia([]); }
    else setPorDia((data || []).map(d => ({
      fecha: d.fecha, presentes: Number(d.presentes) || 0, retardos: Number(d.retardos) || 0,
    })));
    setCargando(false);
  }, [desde, hasta]);

  useEffect(() => { consultar(); }, [consultar]);

  /* El detalle de un día sí se pide completo, pero es un solo día:
     nunca pasa del padrón. */
  const cargarDia = useCallback(async (fecha) => {
    setCargandoDia(true);
    const [as, ju, dc] = await Promise.all([
      supabase.from("asistencias_baetam").select("*").eq("fecha", fecha).order("hora"),
      supabase.from("justificaciones_baetam").select("*").eq("fecha", fecha),
      supabase.from("dias_clase_baetam").select("*").eq("fecha", fecha).maybeSingle(),
    ]);
    setFilasDia(as.error ? [] : (as.data || []));
    setJustDia(ju.error ? [] : (ju.data || []));
    setExcepDia(dc.error ? null : (dc.data || null));
    setCargandoDia(false);
  }, []);

  /* Quién faltó ese día: el padrón vigente menos quienes registraron. */
  const justPorAlumnoDia = new Map(justDia.map(j => [j.alumno_id, j]));
  const idsPresentesDia = new Set(filasDia.map(r => r.alumno_id));
  const ausentesDia = alumnos
    .filter(a => a.activo !== false && !idsPresentesDia.has(a.id))
    .filter(a => tuvoClase(excepDia, a.semestre, a.grupo, detalle))
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));

  const abrirDia = async (fecha) => {
    setDetalle(fecha); setFilasDia([]); setJustDia([]); setVistaDia("presentes");
    await cargarDia(fecha);
  };

  /* Justificar una falta de un día anterior. Es el mismo mecanismo del
     Panel del día, pero aplicado a la fecha que se está consultando:
     no siempre se sabe el mismo día que alguien traía justificante. */
  const guardarJustificacionDia = async (datos) => {
    await guardarConJustificante(datos, detalle, user, justPorAlumnoDia);
    await cargarDia(detalle);
  };

  const quitarJustificacionDia = async (alumno_id) => {
    const { error } = await supabase.from("justificaciones_baetam")
      .delete().eq("alumno_id", alumno_id).eq("fecha", detalle);
    if (error) throw new Error(error.message);
    await eliminarArchivo(claveJustificante(alumno_id, detalle));
    await cargarDia(detalle);
  };

  /* Con horario por semestre, cada día se compara solo contra los
     semestres a los que les tocaba clase ese día. */
  const totalPadronDe = (fecha) => alumnos.filter(a => a.activo !== false && tocaPorHorario(fecha, a.semestre)).length;
  const dias = porDia.map(d => {
    const totalPadron = totalPadronDe(d.fecha);
    return { ...d, pct: totalPadron ? Math.round(100 * d.presentes / totalPadron) : 0 };
  });

  /* Borra todos los registros de un día. Se pide confirmación escrita
     porque no hay forma de recuperarlos después. */
  const borrarDia = async (fecha, cuantos) => {
    const texto = window.prompt(
      `Se eliminarán los ${cuantos} registro(s) del ${fmtFechaLarga(fecha)}.\n\n` +
      `Esta acción no se puede deshacer. Escribe BORRAR para confirmar:`);
    if (texto !== "BORRAR") return;
    setBorrando(fecha);
    const { error } = await supabase.from("asistencias_baetam").delete().eq("fecha", fecha);
    setBorrando(null);
    if (error) { setErr("No se pudo borrar: " + error.message); return; }
    setPorDia(prev => prev.filter(d => d.fecha !== fecha));
    setDetalle(null); setFilasDia([]);
  };

  /* Para el archivo sí hacen falta todos los registros, así que se
     piden por tandas de 1000 hasta terminar. */
  const exportarRango = async () => {
    setExportando(true); setErr("");
    const TAM = 1000;
    let inicio = 0, todos = [];
    for (;;) {
      const { data, error } = await supabase.from("asistencias_baetam")
        .select("*").gte("fecha", desde).lte("fecha", hasta)
        .order("fecha", { ascending: false }).order("hora")
        .range(inicio, inicio + TAM - 1);
      if (error) { setErr("No se pudo exportar: " + error.message); setExportando(false); return; }
      todos = todos.concat(data || []);
      if (!data || data.length < TAM) break;
      inicio += TAM;
    }
    const filas = [["Fecha", "ID", "Nombre", "Semestre", "Grupo", "Hora", "Estado", "Registro"]];
    todos.forEach(r => filas.push([r.fecha, r.alumno_id, r.nombre, r.semestre, r.grupo, r.hora,
      r.estado, r.manual ? "Manual" : "Escaneado"]));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `baetam_asistencia_${desde}_a_${hasta}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    setExportando(false);
  };

  return (
    <div className="space-y-4">
      <BuscarAlumnoHistorial alumnos={alumnos} onElegir={setExpediente} />
      {expediente && <ExpedienteAlumno alumno={expediente} onCerrar={() => setExpediente(null)} />}
      <Card className="p-3 flex flex-wrap gap-2 items-end">
        <label className="text-xs text-slate-500">Desde
          <input type="date" className={inputCls} value={desde} onChange={e => setDesde(e.target.value)} />
        </label>
        <label className="text-xs text-slate-500">Hasta
          <input type="date" className={inputCls} value={hasta} onChange={e => setHasta(e.target.value)} />
        </label>
        <button className={btnSec} onClick={consultar} disabled={cargando}>
          {cargando ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}Consultar
        </button>
        <button className={btnSec + " ml-auto"} onClick={exportarRango} disabled={!dias.length || exportando}>
          {exportando ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
          {exportando ? "Preparando…" : "Exportar"}
        </button>
      </Card>

      {err && <p className="text-sm text-rose-600 flex items-center gap-1.5"><AlertTriangle size={14} />{err}</p>}

      {dias.length > 1 && (
        <Card className="p-4">
          <h3 className="font-bold text-sm mb-3">Tendencia de asistencia</h3>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={[...dias].reverse()} margin={{ top: 4, right: 8, left: -20, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="fecha" tick={{ fontSize: 10 }} tickFormatter={f => f.slice(5)} />
              <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} unit="%" />
              <Tooltip formatter={(v, n, p) => [`${v}% (${p.payload.presentes} alumnos)`, "Asistencia"]} />
              <Line type="monotone" dataKey="pct" stroke="#1a2340" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      <Card className="p-4">
        <h3 className="font-bold text-sm mb-2">Días registrados · {dias.length}</h3>
        {dias.length === 0 && !cargando && <p className="text-sm text-slate-400 py-6 text-center">No hay registros en este periodo.</p>}
        {dias.map(d => (
          <div key={d.fecha}
            className="flex flex-wrap items-center gap-3 py-2.5 border-b border-slate-100 last:border-0 hover:bg-slate-50 px-2 -mx-2 rounded-lg transition">
            <button onClick={() => abrirDia(d.fecha)} className="flex-1 min-w-[160px] text-left">
              <div className="text-sm font-medium capitalize">{fmtFechaLarga(d.fecha)}</div>
              <div className="text-xs text-slate-500">{d.presentes} presentes · {d.retardos} retardo(s)</div>
            </button>
            <div className="w-28">
              <div className="text-[11px] text-slate-500 text-right mb-0.5">{d.pct}%</div>
              <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className={`h-full ${d.pct >= 90 ? "bg-emerald-600" : d.pct >= 75 ? "bg-[#E8871E]" : "bg-rose-500"}`}
                  style={{ width: Math.min(d.pct, 100) + "%" }} />
              </div>
            </div>
            <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 shrink-0"
              title="Eliminar este día del historial" disabled={borrando === d.fecha}
              onClick={() => borrarDia(d.fecha, d.presentes)}>
              {borrando === d.fecha ? <Loader2 size={15} className="animate-spin"/> : <Trash2 size={15}/>}
            </button>
          </div>
        ))}
      </Card>

      {detalle && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto"
          onClick={() => setDetalle(null)} data-formulario-abierto>
          <div className="bg-white rounded-2xl w-full max-w-2xl mt-8" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="font-bold text-sm capitalize">{fmtFechaLarga(detalle)}</h3>
              <div className="flex items-center gap-1">
                <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500" title="Eliminar este día"
                  onClick={() => borrarDia(detalle, filasDia.length)}><Trash2 size={16}/></button>
                <button onClick={() => setDetalle(null)} className="p-1 rounded-lg hover:bg-slate-100"><X size={18} /></button>
              </div>
            </div>
            <div className="p-4 max-h-[70vh] overflow-y-auto">
              {excepDia && (
                <div className="mb-3 text-xs bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-2.5">
                  <b>Día especial</b>{excepDia.motivo && ` · ${excepDia.motivo}`}
                  {" · "}
                  {(excepDia.grupos || []).length === 0
                    ? "sin clases para nadie"
                    : `solo con clase: ${(excepDia.grupos || []).map(g => g.replace("|", "° ")).join(", ")}`}
                </div>
              )}
              <div className="mb-3 text-right">
                <button className="text-xs font-semibold text-slate-400 hover:text-slate-600 hover:underline"
                  onClick={() => setMarcandoDia(true)}>
                  {excepDia ? "Cambiar la marca del día" : "Marcar como día especial"}
                </button>
              </div>

              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit mb-3">
                {[["presentes", `Asistieron (${filasDia.length})`],
                  ["ausentes", `Faltaron (${ausentesDia.length})`]].map(([id, txt]) => (
                  <button key={id} onClick={() => setVistaDia(id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                      vistaDia === id ? "bg-white shadow-sm text-[#1a2340]" : "text-slate-500 hover:text-slate-700"}`}>
                    {txt}
                  </button>
                ))}
              </div>

              {cargandoDia && (
                <p className="text-sm text-slate-400 py-6 text-center flex items-center justify-center gap-2">
                  <Loader2 size={15} className="animate-spin" />Consultando…
                </p>
              )}

              {!cargandoDia && vistaDia === "presentes" && filasDia.map(r => (
                <div key={r.id} className="flex items-center gap-3 py-2 border-b border-slate-100 last:border-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${r.estado === "Retardo" ? "bg-amber-500" : "bg-emerald-500"}`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium truncate">{r.nombre}</div>
                    <div className="text-xs text-slate-500">
                      {r.semestre ? `${r.semestre}° ` : ""}{r.grupo || "—"} · ID {r.alumno_id}
                      {r.manual && (
                        <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-violet-700">
                          MANUAL
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-xs font-semibold shrink-0">{(r.hora || "").slice(0, 5)}</div>
                </div>
              ))}

              {!cargandoDia && vistaDia === "ausentes" && (
                <>
                  {ausentesDia.length === 0 && (
                    <p className="text-sm text-emerald-700 py-6 text-center">
                      Ese día no faltó nadie del padrón.
                    </p>
                  )}
                  {ausentesDia.map(a => {
                    const just = justPorAlumnoDia.get(a.id);
                    return (
                      <div key={a.id} className="flex flex-col sm:flex-row sm:items-center gap-2 py-2 border-b border-slate-100 last:border-0">
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium break-words">{a.nombre}</div>
                          <div className="text-xs text-slate-500">
                            {a.semestre ? `${a.semestre}° ` : ""}{a.grupo || "—"} · ID {a.id}
                          </div>
                          {just && (
                            <span className="flex flex-wrap items-center gap-1.5 mt-1">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-100 border border-sky-200 text-sky-800">
                                <ClipboardCheck size={10} />Justificado · {TIPOS_JUSTIFICACION[just.tipo] || just.tipo}
                              </span>
                              {just.archivo_guardado && (
                                <button className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-600 hover:underline"
                                  onClick={() => abrirJustificante(a.id, detalle)}
                                  title={just.archivo_nombre || "Ver el justificante"}>
                                  <Paperclip size={10} />Ver justificante
                                </button>
                              )}
                            </span>
                          )}
                        </div>
                        <button className={`inline-flex items-center justify-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border shrink-0 ${
                          just ? "border-slate-300 text-slate-600 hover:bg-slate-50"
                               : "border-sky-300 text-sky-700 hover:bg-sky-50"}`}
                          onClick={() => setJustificando(a)}>
                          {just ? <><Pencil size={13} />Editar</> : <><ClipboardCheck size={13} />Justificar</>}
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {marcandoDia && detalle && (
        <MarcarDiaEspecial
          fecha={detalle}
          alumnos={alumnos}
          actual={excepDia}
          user={user}
          onCerrar={() => setMarcandoDia(false)}
          onListo={async () => { setMarcandoDia(false); await cargarDia(detalle); }}
        />
      )}

      {justificando && (
        <ModalJustificar
          alumno={justificando}
          existente={justPorAlumnoDia.get(justificando.id) || null}
          fecha={detalle}
          user={user}
          onClose={() => setJustificando(null)}
          onGuardar={async (datos) => { await guardarJustificacionDia(datos); setJustificando(null); }}
          onQuitar={async () => { await quitarJustificacionDia(justificando.id); setJustificando(null); }}
        />
      )}
    </div>
  );
}

/* ================================================================
   PADRÓN DE ALUMNOS
   ================================================================ */
/* ================================================================
   SEGUIMIENTO DE INASISTENCIAS · semáforo por alumno
   ----------------------------------------------------------------
   Verde: pocas o ninguna falta. Amarillo: empieza a acumular.
   Rojo: faltas suficientes para atenderlo.

   Las faltas justificadas NO cuentan para el semáforo, pero se
   muestran aparte para que control escolar tenga el panorama.

   El denominador son los días en que realmente se pasó lista, no
   los días del calendario: si un día no hubo clases, no perjudica
   a nadie.
   ================================================================ */

/* Inicio del semestre en curso: agosto-enero o febrero-julio */
const inicioSemestre = () => {
  const h = new Date();
  const a = h.getFullYear(), m = h.getMonth() + 1;
  if (m >= 8) return `${a}-08-01`;           // agosto a diciembre
  if (m === 1) return `${a - 1}-08-01`;      // enero cierra el primer semestre
  return `${a}-02-01`;                        // febrero a julio
};

const haceDias = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDe(d);
};

const isoDe = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* Clasifica a un alumno según sus faltas y los límites elegidos */
const semaforoDe = (faltas, amarillo, rojo) =>
  faltas >= rojo ? "rojo" : faltas >= amarillo ? "amarillo" : "verde";

const COLORES_SEM = {
  verde:    { chip: "bg-emerald-50 border-emerald-200 text-emerald-800", punto: "#059669", txt: "Al corriente" },
  amarillo: { chip: "bg-amber-50 border-amber-200 text-amber-800",      punto: "#E8871E", txt: "En riesgo" },
  rojo:     { chip: "bg-rose-50 border-rose-200 text-rose-800",         punto: "#e11d48", txt: "Atención urgente" },
};

/* Etiquetas del semáforo según lo que se está midiendo */
const ETIQUETA_SEM = {
  faltas:   { verde: "Al corriente", amarillo: "En riesgo",            rojo: "Atención urgente" },
  retardos: { verde: "Puntuales",    amarillo: "Llegan tarde seguido", rojo: "Atención urgente" },
};

function PanelSeguimiento({ alumnos, user, onPendientes }) {
  /* Faltas y retardos son problemas distintos: uno es no venir, el
     otro es venir tarde. Cada uno tiene su propio semáforo y sus
     propios límites, porque 5 faltas y 5 retardos no pesan igual. */
  const [modo, setModo] = useState(
    () => localStorage.getItem("baetam_seguimiento_modo") === "retardos" ? "retardos" : "faltas");
  const [amarilloR, setAmarilloR] = useState(
    () => Number(localStorage.getItem("baetam_seguimiento_retardos_amarillo")) || 3);
  const [rojoR, setRojoR] = useState(
    () => Number(localStorage.getItem("baetam_seguimiento_retardos_rojo")) || 6);
  const [periodo, setPeriodo] = useState("semestre");
  const [amarillo, setAmarillo] = useState(
    () => Number(localStorage.getItem("baetam_seguimiento_amarillo")) || 3);
  const [rojo, setRojo] = useState(
    () => Number(localStorage.getItem("baetam_seguimiento_rojo")) || 6);
  const [datos, setDatos] = useState(null);
  const [manuales, setManuales] = useState([]);
  const [diasGrupo, setDiasGrupo] = useState(new Map());
  const [dias, setDias] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [grupo, setGrupo] = useState("todos");
  const [detalleAlumno, setDetalleAlumno] = useState(null);

  /* Avisos automáticos al tutor. Los límites del semáforo ahora se
     guardan también en la base de datos, para que todos usen los
     mismos y la revisión diaria del servidor los conozca. */
  const av = useAvisosTutor(user);
  const tGuardar = useRef(null);
  useEffect(() => {
    const c = av.cfg;
    if (!c?.actualizado) return;
    if (c.ajustado === false) {
      // Primera vez: la base de datos toma los límites que ya se usaban aquí
      av.guardarCfg({ faltas_amarillo: amarillo, faltas_rojo: rojo,
        retardos_amarillo: amarilloR, retardos_rojo: rojoR }, true);
      return;
    }
    setAmarillo(c.faltas_amarillo); setRojo(c.faltas_rojo);
    setAmarilloR(c.retardos_amarillo); setRojoR(c.retardos_rojo);
    try {
      localStorage.setItem("baetam_seguimiento_amarillo", String(c.faltas_amarillo));
      localStorage.setItem("baetam_seguimiento_rojo", String(c.faltas_rojo));
      localStorage.setItem("baetam_seguimiento_retardos_amarillo", String(c.retardos_amarillo));
      localStorage.setItem("baetam_seguimiento_retardos_rojo", String(c.retardos_rojo));
    } catch { /* sin almacenamiento local: no pasa nada */ }
  }, [av.cfg?.actualizado]);   // solo cuando llega de la base de datos
  useEffect(() => {
    if (av.avisos) onPendientes?.(av.avisos.filter(a => a.estado === "pendiente").length);
  }, [av.avisos]);

  const desde = periodo === "semestre" ? inicioSemestre()
    : periodo === "30" ? haceDias(30) : haceDias(7);
  const hasta = hoyISO();

  const consultar = useCallback(async () => {
    setCargando(true); setErr("");
    const [res, dd, dg] = await Promise.all([
      supabase.rpc("resumen_inasistencias_baetam", { desde, hasta }),
      supabase.rpc("dias_con_registro_baetam", { desde, hasta }),
      supabase.rpc("dias_por_grupo_baetam", { desde, hasta }),
    ]);
    if (res.error || dd.error) { setErr((res.error || dd.error).message); setCargando(false); return; }
    setDatos(res.data || []);
    setDias(Number(dd.data) || 0);
    /* Cada grupo tiene su propio número de días: los días marcados
       como especiales solo cuentan para quienes sí tuvieron clase.
       Si la función aún no existe, se usa el conteo general. */
    setDiasGrupo(dg.error ? new Map()
      : new Map((dg.data || []).map(r => [`${r.semestre}|${r.grupo}`, Number(r.dias) || 0])));

    /* Registros hechos a mano: alumnos que asistieron pero no
       presentaron credencial. Se piden por tandas porque, aunque hoy
       son pocos, con los meses podrían pasar del tope de 1000. */
    const TAM = 1000;
    let inicio = 0, todos = [];
    for (;;) {
      const { data, error } = await supabase.from("asistencias_baetam")
        .select("alumno_id, fecha")
        .eq("manual", true)
        .gte("fecha", desde).lte("fecha", hasta)
        .order("fecha", { ascending: false })
        .range(inicio, inicio + TAM - 1);
      if (error) break;                      // si falla, la sección no aparece
      todos = todos.concat(data || []);
      if (!data || data.length < TAM) break;
      inicio += TAM;
    }
    setManuales(todos);
    setCargando(false);
  }, [desde, hasta]);

  useEffect(() => { consultar(); }, [consultar]);

  const guardarLimites = (a, r) => {
    if (modo === "retardos") {
      setAmarilloR(a); setRojoR(r);
      localStorage.setItem("baetam_seguimiento_retardos_amarillo", String(a));
      localStorage.setItem("baetam_seguimiento_retardos_rojo", String(r));
    } else {
      setAmarillo(a); setRojo(r);
      localStorage.setItem("baetam_seguimiento_amarillo", String(a));
      localStorage.setItem("baetam_seguimiento_rojo", String(r));
    }
    if (av.disponible) {
      const cambios = modo === "retardos"
        ? { retardos_amarillo: a, retardos_rojo: r } : { faltas_amarillo: a, faltas_rojo: r };
      clearTimeout(tGuardar.current);
      tGuardar.current = setTimeout(() => av.guardarCfg(cambios, true), 900);
    }
  };

  const cambiarModo = (m) => {
    setModo(m); setFiltro("todos");
    localStorage.setItem("baetam_seguimiento_modo", m);
  };

  // Límites vigentes según lo que se está viendo
  const limA = modo === "retardos" ? amarilloR : amarillo;
  const limR = modo === "retardos" ? rojoR : rojo;
  const unidad = modo === "retardos" ? "retardos" : "faltas";

  const grupos = [...new Set(alumnos.map(a => `${a.semestre || "?"}|${a.grupo || "?"}`))]
    .sort((x, y) => x.localeCompare(y, "es", { numeric: true }));

  const lista = useMemo(() => {
    if (!datos) return [];
    const porAlumno = new Map(datos.map(d => [d.alumno_id, d]));
    return alumnos
      .filter(a => a.activo !== false)
      .map(a => {
        const d = porAlumno.get(a.id) || { presentes: 0, retardos: 0, justificadas: 0 };
        const presentes = Number(d.presentes) || 0;
        const justificadas = Number(d.justificadas) || 0;
        /* Días que de verdad le tocaban a este alumno, según su grupo */
        const suyos = diasGrupo.has(`${a.semestre || ""}|${a.grupo || ""}`)
          ? diasGrupo.get(`${a.semestre || ""}|${a.grupo || ""}`) : dias;
        const faltas = Math.max(0, suyos - presentes - justificadas);
        const retardos = Number(d.retardos) || 0;
        const sem = modo === "retardos"
          ? semaforoDe(retardos, amarilloR, rojoR)
          : semaforoDe(faltas, amarillo, rojo);
        return { ...a, presentes, justificadas, retardos, diasSuyos: suyos, faltas, sem,
          // de las veces que vino, qué porcentaje llegó tarde
          pctRetardo: presentes ? Math.round(100 * retardos / presentes) : 0 };
      })
      .sort((a, b) => {
        const k = modo === "retardos" ? "retardos" : "faltas";
        return (b[k] - a[k]) || (a.nombre || "").localeCompare(b.nombre || "", "es");
      });
  }, [datos, alumnos, dias, diasGrupo, amarillo, rojo, modo, amarilloR, rojoR]);

  /* Quiénes asistieron sin credencial, cuántas veces y qué días */
  const sinCredencial = useMemo(() => {
    const porAlumno = new Map();
    manuales.forEach(m => {
      if (!porAlumno.has(m.alumno_id)) porAlumno.set(m.alumno_id, []);
      porAlumno.get(m.alumno_id).push(m.fecha);
    });
    return [...porAlumno.entries()]
      .map(([id, fechas]) => {
        const al = alumnos.find(a => a.id === id);
        return { id, nombre: al?.nombre || "(fuera del padrón)",
          semestre: al?.semestre, grupo: al?.grupo,
          veces: fechas.length, fechas: [...fechas].sort().reverse() };
      })
      .sort((a, b) => (b.veces - a.veces) || (a.nombre || "").localeCompare(b.nombre || "", "es"));
  }, [manuales, alumnos]);

  const visibles = lista
    .filter(a => filtro === "todos" || a.sem === filtro)
    .filter(a => grupo === "todos" || `${a.semestre || "?"}|${a.grupo || "?"}` === grupo);

  const cuenta = (c) => lista.filter(a => a.sem === c).length;

  const exportar = () => {
    const filas = [["Alumno", "ID", "Semestre", "Grupo", "Días con registro",
      "Asistencias", "Retardos", "Faltas", "Justificadas", "Situación", "Tutor", "Teléfono"]];
    visibles.forEach(a => filas.push([a.nombre, a.id, a.semestre, a.grupo, a.diasSuyos,
      a.presentes, a.retardos, a.faltas, a.justificadas, ETIQUETA_SEM[modo][a.sem],
      a.tutor || "", a.telefono || ""]));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el.download = `baetam_seguimiento_${modo}_${desde}_a_${hasta}.csv`;
    el.click();
    URL.revokeObjectURL(el.href);
  };

  const avisarTutor = (al) => {
    const tel = soloDigitos(al.telefono);
    if (!tel) { alert(`No hay teléfono registrado para el tutor de ${al.nombre}.`); return; }
    const numero = tel.length === 10 ? "52" + tel : tel;
    const msg = modo === "retardos"
      ? `Buen día. Le informamos que ${al.nombre} acumula ${al.retardos} retardo(s) ` +
        `en lo que va del periodo. Le pedimos apoyarnos para que llegue a tiempo. CBTA No. 291 · BAETAM.`
      : `Buen día. Le informamos que ${al.nombre} acumula ${al.faltas} inasistencia(s) ` +
        `en lo que va del periodo. Le pedimos comunicarse con el plantel. CBTA No. 291 · BAETAM.`;
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(msg)}`, "_blank");
    // Si había un aviso automático pendiente para este alumno, queda atendido
    (av.avisos || []).filter(x => x.estado === "pendiente" && x.alumno_id === al.id && x.tipo === modo)
      .forEach(x => av.atender(x, "enviado"));
  };

  return (
    <div className="space-y-4">
      <AvisosTutor av={av} alumnos={alumnos} onVerRegistro={setDetalleAlumno} />

      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl w-fit">
        {[["faltas", "Faltas"], ["retardos", "Retardos"]].map(([id, txt]) => (
          <button key={id} onClick={() => cambiarModo(id)}
            className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
              modo === id ? "bg-white shadow-sm text-[#1a2340]" : "text-slate-500 hover:text-slate-700"}`}>
            {txt}
          </button>
        ))}
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <select className={inputCls + " !mt-0 !w-auto"} value={periodo} onChange={e => setPeriodo(e.target.value)}>
            <option value="semestre">Semestre en curso</option>
            <option value="30">Últimos 30 días</option>
            <option value="7">Últimos 7 días</option>
          </select>
          <select className={inputCls + " !mt-0 !w-auto"} value={grupo} onChange={e => setGrupo(e.target.value)}>
            <option value="todos">Todos los grupos</option>
            {grupos.map(g => {
              const [s, l] = g.split("|");
              return <option key={g} value={g}>{s}° {l}</option>;
            })}
          </select>
          <button className={btnSec + " !px-3 !py-1.5"} onClick={consultar}>
            <RefreshCw size={13} className={cargando ? "animate-spin" : ""} />Actualizar
          </button>
          <button className={btnSec + " !px-3 !py-1.5 ml-auto"} onClick={exportar} disabled={!visibles.length}>
            <Download size={13} />Exportar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Del {desde} al {hasta} · <b>{dias}</b> día(s) con lista pasada.</span>
          <span className="flex items-center gap-1.5 ml-auto">
            Amarillo desde
            <input type="number" min="1" className={inputCls + " !mt-0 !w-16 !py-1"} value={limA}
              onChange={e => guardarLimites(Math.max(1, Number(e.target.value) || 1), limR)} />
            {unidad} · Rojo desde
            <input type="number" min="1" className={inputCls + " !mt-0 !w-16 !py-1"} value={limR}
              onChange={e => guardarLimites(limA, Math.max(1, Number(e.target.value) || 1))} />
            {unidad}
          </span>
        </div>
      </Card>

      {err && (
        <Card className="p-4 text-sm text-rose-700 bg-rose-50 border-rose-200 flex items-start gap-2">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          No se pudo consultar: {err}
          <span className="block text-xs">¿Ya ejecutaste asistencia_baetam.sql en Supabase?</span>
        </Card>
      )}

      <div className="grid grid-cols-3 gap-3">
        {["verde", "amarillo", "rojo"].map(c => (
          <button key={c} onClick={() => setFiltro(filtro === c ? "todos" : c)}
            className={`rounded-2xl border p-4 text-left transition ${COLORES_SEM[c].chip} ${filtro === c ? "ring-2 ring-offset-1 ring-slate-400" : ""}`}>
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: COLORES_SEM[c].punto }} />
              <span className="text-[11px] uppercase font-semibold truncate">{ETIQUETA_SEM[modo][c]}</span>
            </div>
            <div className="text-2xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>{cuenta(c)}</div>
          </button>
        ))}
      </div>

      {filtro !== "todos" && (
        <button className="text-xs text-slate-400 hover:underline" onClick={() => setFiltro("todos")}>
          Ver a todos los alumnos
        </button>
      )}

      <Card className="p-4">
        {cargando ? (
          <p className="text-sm text-slate-400 py-8 text-center flex items-center justify-center gap-2">
            <Loader2 size={16} className="animate-spin" />Calculando…
          </p>
        ) : dias === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">
            Todavía no se ha pasado lista en este periodo, así que no hay {unidad} que contar.
          </p>
        ) : visibles.length === 0 ? (
          <p className="text-sm text-slate-400 py-8 text-center">Ningún alumno en esta categoría.</p>
        ) : (
          <div className="max-h-[32rem] overflow-y-auto">
            {visibles.map(a => (
              <div key={a.id} className="flex flex-col sm:flex-row sm:items-center gap-2 py-2.5 border-b border-slate-100 last:border-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0 hidden sm:block"
                  style={{ background: COLORES_SEM[a.sem].punto }} />
                <button className="flex-1 min-w-0 text-left hover:underline"
                  onClick={() => setDetalleAlumno(a)}
                  title="Ver su registro completo">
                  <div className="text-sm font-medium break-words">
                    <span className="w-2.5 h-2.5 rounded-full inline-block mr-1.5 sm:hidden align-middle"
                      style={{ background: COLORES_SEM[a.sem].punto }} />
                    {a.nombre}
                  </div>
                  <div className="text-xs text-slate-500">
                    {a.semestre ? `${a.semestre}° ` : ""}{a.grupo || "—"}
                    {modo === "retardos"
                      ? <> · llegó tarde {a.retardos} de {a.presentes} vez(ces) que asistió
                          {a.presentes > 0 && ` (${a.pctRetardo}%)`}</>
                      : <> · asistió {a.presentes} de {a.diasSuyos}
                          {a.retardos > 0 && ` · ${a.retardos} retardo(s)`}
                          {a.justificadas > 0 && <span className="text-sky-600"> · {a.justificadas} justificada(s)</span>}</>}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${COLORES_SEM[a.sem].chip}`}>
                    {modo === "retardos" ? `${a.retardos} retardo(s)` : `${a.faltas} falta(s)`}
                  </span>
                  {a.sem !== "verde" && (
                    <button className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                      onClick={() => avisarTutor(a)} title={a.telefono ? "Avisar al tutor por WhatsApp" : "Sin teléfono registrado"}>
                      <MessageCircle size={13} />WhatsApp
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      {sinCredencial.length > 0 && <SinCredencial lista={sinCredencial} />}

      {detalleAlumno && (
        <ExpedienteAlumno
          alumno={detalleAlumno}
          desdeInicial={desde}
          onCerrar={() => setDetalleAlumno(null)}
        />
      )}
    </div>
  );
}

/* ================================================================
   QUÉ DÍAS LLEGÓ TARDE UN ALUMNO
   ----------------------------------------------------------------
   Lista sus retardos con la hora exacta de llegada, y cuántos días
   llegó a tiempo, para ver si es algo ocasional o ya un hábito.
   ================================================================ */

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function RetardosDelAlumno({ alumno, desde, hasta, onCerrar }) {
  const [registros, setRegistros] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true); setErr("");
      const { data, error } = await supabase.from("asistencias_baetam")
        .select("fecha, hora, estado")
        .eq("alumno_id", alumno.id)
        .gte("fecha", desde).lte("fecha", hasta)
        .order("fecha", { ascending: false });
      if (!vivo) return;
      if (error) { setErr(error.message); setCargando(false); return; }
      setRegistros(data || []);
      setCargando(false);
    })();
    return () => { vivo = false; };
  }, [alumno.id, desde, hasta]);

  const retardos = registros.filter(r => r.estado === "Retardo");
  const aTiempo = registros.length - retardos.length;

  /* ¿En qué día de la semana se concentran? A veces el patrón dice
     más que el total: siempre los lunes, por ejemplo. */
  const porDia = useMemo(() => {
    const c = new Map();
    retardos.forEach(r => {
      const [a, m, d] = String(r.fecha).slice(0, 10).split("-").map(Number);
      const dia = DIAS_SEMANA[new Date(a, m - 1, d).getDay()];
      c.set(dia, (c.get(dia) || 0) + 1);
    });
    return [...c.entries()].sort((x, y) => y[1] - x[1]);
  }, [retardos]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md my-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="font-bold text-base break-words" style={{ fontFamily: "'Archivo', sans-serif" }}>
              {alumno.nombre}
            </h3>
            <p className="text-xs text-slate-500">
              {alumno.semestre ? `${alumno.semestre}° ` : ""}{alumno.grupo || "—"} · del {desde} al {hasta}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1 rounded-lg hover:bg-slate-100 shrink-0"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {err && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
              No se pudo consultar: {err}
            </p>
          )}

          {cargando ? (
            <p className="text-sm text-slate-400 py-6 text-center flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin" />Consultando…
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                  <div className="text-lg font-bold text-emerald-700">{aTiempo}</div>
                  <div className="text-[10px] uppercase font-semibold text-emerald-700">A tiempo</div>
                </div>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-2">
                  <div className="text-lg font-bold text-amber-700">{retardos.length}</div>
                  <div className="text-[10px] uppercase font-semibold text-amber-700">Retardos</div>
                </div>
              </div>

              {porDia.length > 0 && retardos.length >= 3 && (
                <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2">
                  Llega tarde sobre todo los <b>{porDia[0][0]}</b>
                  {" "}({porDia[0][1]} de {retardos.length}).
                </p>
              )}

              {retardos.length === 0 ? (
                <p className="text-sm text-emerald-700 py-4 text-center">
                  No tiene retardos en este periodo.
                </p>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-slate-600 mb-1.5">Días que llegó tarde</p>
                  <div className="space-y-1">
                    {retardos.map(r => (
                      <div key={r.fecha}
                        className="flex items-center gap-2 text-sm rounded-lg px-2.5 py-1.5 border bg-amber-50 border-amber-200">
                        <span className="capitalize flex-1 min-w-0">{fmtFechaLarga(r.fecha)}</span>
                        <span className="text-xs font-bold text-amber-700 shrink-0">
                          {(r.hora || "").slice(0, 5)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                La hora es la de su registro de entrada. Se cuenta como retardo
                cuando llegó después de la hora límite fijada en el escáner.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   EN QUÉ FECHAS FALTÓ UN ALUMNO
   ----------------------------------------------------------------
   Se comparan los días que le tocaron a su grupo contra los días en
   que sí registró asistencia. Lo que queda son sus faltas, con las
   justificadas señaladas aparte.
   ================================================================ */

function FaltasDelAlumno({ alumno, desde, hasta, onCerrar }) {
  const [faltas, setFaltas] = useState([]);
  const [presentes, setPresentes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let vivo = true;
    (async () => {
      setCargando(true); setErr("");
      const [fe, dc, as, ju] = await Promise.all([
        supabase.rpc("fechas_con_lista_baetam", { desde, hasta }),
        supabase.from("dias_clase_baetam").select("fecha, grupos, motivo")
          .gte("fecha", desde).lte("fecha", hasta),
        supabase.from("asistencias_baetam").select("fecha, estado, manual")
          .eq("alumno_id", alumno.id).gte("fecha", desde).lte("fecha", hasta),
        supabase.from("justificaciones_baetam").select("fecha, tipo, motivo")
          .eq("alumno_id", alumno.id).gte("fecha", desde).lte("fecha", hasta),
      ]);
      if (!vivo) return;
      if (fe.error) { setErr(fe.error.message); setCargando(false); return; }

      const excepciones = new Map((dc.error ? [] : (dc.data || []))
        .map(d => [String(d.fecha).slice(0, 10), d]));
      const asistio = new Map((as.error ? [] : (as.data || []))
        .map(r => [String(r.fecha).slice(0, 10), r]));
      const justificada = new Map((ju.error ? [] : (ju.data || []))
        .map(j => [String(j.fecha).slice(0, 10), j]));

      const sinVenir = [];
      (fe.data || []).forEach(f => {
        const dia = String(f.fecha).slice(0, 10);
        const exc = excepciones.get(dia);
        // Si ese día su grupo no tuvo clase, no es falta
        if (!tuvoClase(exc, alumno.semestre, alumno.grupo, dia)) return;
        if (asistio.has(dia)) return;
        sinVenir.push({ fecha: dia, just: justificada.get(dia) || null });
      });

      setFaltas(sinVenir.reverse());
      setPresentes([...asistio.entries()].map(([f, r]) => ({ fecha: f, ...r })).reverse());
      setCargando(false);
    })();
    return () => { vivo = false; };
  }, [alumno.id, alumno.semestre, alumno.grupo, desde, hasta]);

  const sinJustificar = faltas.filter(f => !f.just);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/50 p-4 overflow-y-auto" onClick={onCerrar}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md my-8" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 px-5 py-4 border-b border-slate-200">
          <div className="min-w-0">
            <h3 className="font-bold text-base break-words" style={{ fontFamily: "'Archivo', sans-serif" }}>
              {alumno.nombre}
            </h3>
            <p className="text-xs text-slate-500">
              {alumno.semestre ? `${alumno.semestre}° ` : ""}{alumno.grupo || "—"} · del {desde} al {hasta}
            </p>
          </div>
          <button onClick={onCerrar} className="p-1 rounded-lg hover:bg-slate-100 shrink-0"><X size={18} /></button>
        </div>

        <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
          {err && (
            <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
              No se pudo consultar: {err}
            </p>
          )}

          {cargando ? (
            <p className="text-sm text-slate-400 py-6 text-center flex items-center justify-center gap-2">
              <Loader2 size={15} className="animate-spin" />Consultando…
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                  <div className="text-lg font-bold text-emerald-700">{presentes.length}</div>
                  <div className="text-[10px] uppercase font-semibold text-emerald-700">Asistió</div>
                </div>
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-2">
                  <div className="text-lg font-bold text-rose-700">{sinJustificar.length}</div>
                  <div className="text-[10px] uppercase font-semibold text-rose-700">Faltó</div>
                </div>
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-2">
                  <div className="text-lg font-bold text-sky-700">{faltas.length - sinJustificar.length}</div>
                  <div className="text-[10px] uppercase font-semibold text-sky-700">Justificó</div>
                </div>
              </div>

              {faltas.length === 0 ? (
                <p className="text-sm text-emerald-700 py-4 text-center">
                  No faltó ningún día en este periodo.
                </p>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-slate-600 mb-1.5">Días que no asistió</p>
                  <div className="space-y-1">
                    {faltas.map(f => (
                      <div key={f.fecha} className={`flex flex-wrap items-center gap-2 text-sm rounded-lg px-2.5 py-1.5 border ${
                        f.just ? "bg-sky-50 border-sky-200" : "bg-rose-50 border-rose-200"}`}>
                        <span className="capitalize flex-1 min-w-0">{fmtFechaLarga(f.fecha)}</span>
                        {f.just && (
                          <span className="text-[10px] font-bold text-sky-700 shrink-0">
                            JUSTIFICADA · {(TIPOS_JUSTIFICACION[f.just.tipo] || f.just.tipo || "").toUpperCase()}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="text-[11px] text-slate-400">
                No se cuentan los días en que su grupo no tuvo clase.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ================================================================
   ALUMNOS SIN CREDENCIAL
   ----------------------------------------------------------------
   Quienes se registraron buscándolos por nombre: sí asistieron, pero
   no traían credencial o no leyó. Sirve para saber a quién hay que
   reponérsela y con qué frecuencia ocurre.
   ================================================================ */

function SinCredencial({ lista }) {
  const [abierto, setAbierto] = useState(null);

  const exportar = () => {
    const filas = [["Alumno", "ID / Matrícula", "Semestre", "Grupo", "Veces sin credencial", "Fechas"]];
    lista.forEach(a => filas.push([a.nombre, a.id, a.semestre || "", a.grupo || "",
      a.veces, a.fechas.join("; ")]));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + filas.map(f => f.map(esc).join(",")).join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el.download = "baetam_alumnos_sin_credencial.csv";
    el.click();
    URL.revokeObjectURL(el.href);
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <h3 className="font-bold text-sm">Alumnos sin credencial</h3>
        <button className={btnSec + " !px-3 !py-1.5"} onClick={exportar}>
          <Download size={13} />Exportar
        </button>
      </div>
      <p className="text-xs text-slate-500 mb-3">
        Asistieron y se registraron a mano porque no traían credencial o no leyó.
        Toca un nombre para ver en qué días ocurrió.
      </p>
      <div className="max-h-80 overflow-y-auto">
        {lista.map(a => (
          <div key={a.id} className="border-b border-slate-100 last:border-0">
            <button className="w-full text-left py-2.5 flex items-center gap-3 hover:bg-slate-50 px-2 -mx-2 rounded-lg"
              onClick={() => setAbierto(abierto === a.id ? null : a.id)}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium break-words">{a.nombre}</div>
                <div className="text-xs text-slate-500">
                  {a.semestre ? `${a.semestre}° ` : ""}{a.grupo || "—"} · ID {a.id}
                </div>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-violet-100 border border-violet-200 text-violet-800 shrink-0">
                {a.veces} vez(ces)
              </span>
            </button>
            {abierto === a.id && (
              <div className="pb-3 pl-2 flex flex-wrap gap-1.5">
                {a.fechas.map(f => (
                  <span key={f} className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {f}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}

/* ================================================================
   ESTADÍSTICAS POR GRUPO
   ----------------------------------------------------------------
   Dos indicadores distintos, que conviene no confundir:

   ASISTENCIA  = de todas las veces que un alumno del grupo debió
                 presentarse, cuántas se presentó. Se calcula sobre
                 los días que le tocaron a ESE grupo, así que los
                 días marcados como especiales no lo perjudican.

   PUNTUALIDAD = de las veces que sí llegaron, cuántas fueron antes
                 de la hora límite. Un grupo puede tener asistencia
                 baja y puntualidad alta: pocos vienen, pero los que
                 vienen llegan temprano.
   ================================================================ */

const PERIODOS_EST = [
  ["semana", "Semanal"],
  ["mes", "Mensual"],
  ["semestre", "Semestral"],
];

/* Rango de fechas según el periodo y cuántos saltos atrás */
function rangoPeriodo(tipo, desplazamiento) {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  if (tipo === "semana") {
    const d = new Date(hoy);
    const dow = d.getDay();
    d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1) + desplazamiento * 7);
    const fin = new Date(d); fin.setDate(fin.getDate() + 5);  // lunes a sábado
    return { desde: isoDe(d), hasta: isoDe(fin),
      titulo: `${d.toLocaleDateString("es-MX", { day: "numeric", month: "short" })} al ${fin.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" })}` };
  }
  if (tipo === "mes") {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() + desplazamiento, 1);
    const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { desde: isoDe(d), hasta: isoDe(fin),
      titulo: d.toLocaleDateString("es-MX", { month: "long", year: "numeric" }) };
  }
  // Semestre: agosto-enero o febrero-julio
  const a = hoy.getFullYear(), m = hoy.getMonth() + 1;
  const desde = m >= 8 ? `${a}-08-01` : m === 1 ? `${a - 1}-08-01` : `${a}-02-01`;
  const hasta = m >= 8 ? `${a + 1}-01-31` : m === 1 ? `${a}-01-31` : `${a}-07-31`;
  const nombre = (m >= 8 || m === 1) ? "agosto – enero" : "febrero – julio";
  return { desde, hasta, titulo: `Semestre ${nombre}` };
}

const colorPct = (p) => p >= 90 ? "#059669" : p >= 75 ? "#E8871E" : "#e11d48";

function PanelEstadisticas({ alumnos }) {
  const [tipo, setTipo] = useState("semana");
  const [salto, setSalto] = useState(0);
  const [datos, setDatos] = useState([]);
  const [diasNormales, setDiasNormales] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");

  const { desde, hasta, titulo } = rangoPeriodo(tipo, salto);

  const consultar = useCallback(async () => {
    setCargando(true); setErr("");
    const est = await supabase.rpc("estadisticas_asistencia_baetam", { desde, hasta });
    if (est.error) { setErr(est.error.message); setCargando(false); return; }
    setDatos(est.data || []);
    /* Los días normales del periodo: el mismo número para todos los
       grupos, porque los días especiales quedan fuera. */
    setDiasNormales(Number(est.data?.[0]?.dias) || 0);
    setCargando(false);
  }, [desde, hasta]);

  useEffect(() => { consultar(); }, [consultar]);

  const filas = useMemo(() => {
    const porGrupo = new Map(datos.map(d => [`${d.semestre}|${d.grupo}`, d]));
    const grupos = [...new Set(alumnos.filter(a => a.activo !== false)
      .map(a => `${a.semestre || ""}|${a.grupo || ""}`))]
      .sort((x, y) => x.localeCompare(y, "es", { numeric: true }));

    return grupos.map(g => {
      const [sem, letra] = g.split("|");
      const d = porGrupo.get(g) || { registros: 0, retardos: 0 };
      const registros = Number(d.registros) || 0;
      const retardos = Number(d.retardos) || 0;
      const inscritos = alumnos.filter(a => a.activo !== false
        && (a.semestre || "") === sem && (a.grupo || "") === letra).length;
      const dias = USA_HORARIO && d.dias != null ? Number(d.dias) || 0 : diasNormales;
      const esperados = inscritos * dias;
      return {
        clave: g, nombre: `${sem}° ${letra}`, inscritos, dias, registros, retardos,
        asistencia: esperados ? Math.round(100 * registros / esperados) : null,
        puntualidad: registros ? Math.round(100 * (registros - retardos) / registros) : null,
      };
    });
  }, [datos, alumnos, diasNormales]);

  const conDatos = filas.filter(f => f.dias > 0);
  const promedioAsis = conDatos.length
    ? Math.round(conDatos.reduce((s, f) => s + (f.asistencia || 0), 0) / conDatos.length) : 0;
  const promedioPunt = conDatos.length
    ? Math.round(conDatos.reduce((s, f) => s + (f.puntualidad || 0), 0) / conDatos.length) : 0;

  const exportar = () => {
    const f = [["Periodo", "Grupo", "Inscritos", "Días con clase", "Asistencias registradas",
      "Retardos", "% de asistencia", "% de puntualidad"]];
    conDatos.forEach(x => f.push([titulo, x.nombre, x.inscritos, x.dias, x.registros,
      x.retardos, x.asistencia, x.puntualidad]));
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = "\uFEFF" + f.map(r => r.map(esc).join(",")).join("\n");
    const el = document.createElement("a");
    el.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    el.download = `baetam_estadisticas_${desde}_a_${hasta}.csv`;
    el.click();
    URL.revokeObjectURL(el.href);
  };

  return (
    <div className="space-y-4">
      <Card className="p-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 bg-slate-100 p-1 rounded-xl">
            {PERIODOS_EST.map(([id, txt]) => (
              <button key={id} onClick={() => { setTipo(id); setSalto(0); }}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition ${
                  tipo === id ? "bg-white shadow-sm text-[#1a2340]" : "text-slate-500 hover:text-slate-700"}`}>
                {txt}
              </button>
            ))}
          </div>
          <button className={btnSec + " !px-3 !py-1.5 ml-auto"} onClick={exportar} disabled={!conDatos.length}>
            <Download size={13} />Exportar
          </button>
        </div>

        {tipo !== "semestre" && (
          <div className="flex items-center justify-between gap-2">
            <button className={btnSec + " !px-3 !py-1.5"} onClick={() => setSalto(n => n - 1)}>
              <ChevronLeft size={15} />Anterior
            </button>
            <span className="text-sm font-bold text-center capitalize">{titulo}</span>
            <button className={btnSec + " !px-3 !py-1.5"} disabled={salto >= 0}
              onClick={() => setSalto(n => n + 1)}>
              Siguiente<ChevronRight size={15} />
            </button>
          </div>
        )}
        {tipo === "semestre" && (
          <p className="text-sm font-bold text-center capitalize">{titulo}</p>
        )}
      </Card>

      {err && (
        <Card className="p-4 text-sm text-rose-700 bg-rose-50 border-rose-200 flex items-start gap-2">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <span>No se pudo consultar: {err}
            <span className="block text-xs">¿Ya se ejecutó asistencia_baetam.sql en Supabase?</span>
          </span>
        </Card>
      )}

      {cargando ? (
        <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin" />Calculando…
        </Card>
      ) : conDatos.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-400">
          No se pasó lista en este periodo.
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4">
              <div className="text-[11px] uppercase font-semibold text-slate-400 mb-1">Asistencia del plantel</div>
              <div className="text-2xl font-bold" style={{ fontFamily: "'Archivo', sans-serif", color: colorPct(promedioAsis) }}>
                {promedioAsis}%
              </div>
              <div className="text-[11px] text-slate-400">promedio de los {conDatos.length} grupos</div>
            </Card>
            <Card className="p-4">
              <div className="text-[11px] uppercase font-semibold text-slate-400 mb-1">Puntualidad del plantel</div>
              <div className="text-2xl font-bold" style={{ fontFamily: "'Archivo', sans-serif", color: colorPct(promedioPunt) }}>
                {promedioPunt}%
              </div>
              <div className="text-[11px] text-slate-400">de quienes sí asistieron</div>
            </Card>
          </div>

          <Card className="p-4">
            <h3 className="font-bold text-sm mb-3">Comparación entre grupos</h3>
            <ResponsiveContainer width="100%" height={Math.max(200, conDatos.length * 40)}>
              <BarChart data={conDatos} layout="vertical" margin={{ top: 4, right: 30, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="nombre" width={55} tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v, n) => [`${v}%`, n === "asistencia" ? "Asistencia" : "Puntualidad"]} />
                <Legend formatter={v => v === "asistencia" ? "Asistencia" : "Puntualidad"} wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="asistencia" fill="#1a2340" radius={[0, 4, 4, 0]} />
                <Bar dataKey="puntualidad" fill="#38bdf8" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <Card className="overflow-hidden">
            <div className="hidden sm:grid grid-cols-[1fr_1fr_1fr_1.2fr] gap-2 px-4 py-2 bg-slate-50 border-b border-slate-200 text-[11px] uppercase font-semibold text-slate-400">
              <span>Grupo</span><span>Asistencia</span><span>Puntualidad</span><span>Detalle</span>
            </div>
            {conDatos.map(f => (
              <div key={f.clave} className="px-4 py-3 border-b border-slate-100 last:border-0">
                <div className="sm:grid sm:grid-cols-[1fr_1fr_1fr_1.2fr] sm:gap-2 sm:items-center">
                  <div className="text-sm font-bold">{f.nombre}</div>

                  <div className="flex items-center gap-2 mt-1 sm:mt-0">
                    <span className="sm:hidden text-[11px] text-slate-400 w-20">Asistencia</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden max-w-[120px]">
                      <div className="h-full rounded-full"
                        style={{ width: `${f.asistencia ?? 0}%`, background: colorPct(f.asistencia ?? 0) }} />
                    </div>
                    <span className="text-sm font-semibold" style={{ color: colorPct(f.asistencia ?? 0) }}>
                      {f.asistencia ?? "—"}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2 mt-1 sm:mt-0">
                    <span className="sm:hidden text-[11px] text-slate-400 w-20">Puntualidad</span>
                    <div className="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden max-w-[120px]">
                      <div className="h-full rounded-full"
                        style={{ width: `${f.puntualidad ?? 0}%`, background: colorPct(f.puntualidad ?? 0) }} />
                    </div>
                    <span className="text-sm font-semibold" style={{ color: colorPct(f.puntualidad ?? 0) }}>
                      {f.puntualidad ?? "—"}%
                    </span>
                  </div>

                  <div className="text-xs text-slate-500 mt-1 sm:mt-0">
                    {f.inscritos} inscritos · {f.dias} día(s) · {f.retardos} retardo(s)
                  </div>
                </div>
              </div>
            ))}
          </Card>

          <p className="text-[11px] text-slate-400">
            Los días marcados como especiales quedan fuera de estas estadísticas: un día en
            que solo se citó a un grupo distorsionaría el panorama. La puntualidad se mide
            únicamente entre quienes sí asistieron.
          </p>
        </>
      )}
    </div>
  );
}

/* Días de clase y hora límite de cada semestre (solo BAETAM) */
const NOMBRES_DIA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function HorarioSemestres({ alumnos, recargar }) {
  const semestres = [...new Set(alumnos.filter(a => a.activo !== false).map(a => String(a.semestre || "")))]
    .filter(Boolean).sort((x, y) => Number(x) - Number(y));
  const [edicion, setEdicion] = useState(() => {
    const o = {};
    semestres.forEach(s => {
      const h = HORARIO.get(s);
      o[s] = { dias: h ? [...h.dias] : [], hora_limite: h?.hora_limite || "" };
    });
    return o;
  });
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const alternar = (s, d) => setEdicion(e => {
    const actual = e[s]?.dias || [];
    const dias = actual.includes(d) ? actual.filter(x => x !== d) : [...actual, d].sort();
    return { ...e, [s]: { ...(e[s] || {}), dias } };
  });

  const guardar = async () => {
    setGuardando(true); setErr(""); setMsg("");
    const filas = semestres.map(s => ({ semestre: s, dias: edicion[s]?.dias || [],
      hora_limite: edicion[s]?.hora_limite || "" }));
    const { error } = await supabase.from("horario_semestres_baetam").upsert(filas, { onConflict: "semestre" });
    setGuardando(false);
    if (error) { setErr("No se pudo guardar: " + error.message + " ¿Ya se ejecutó horario_baetam.sql en Supabase?"); return; }
    setMsg("Horario guardado.");
    await recargar();
  };

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="font-bold text-sm">Días de clase por semestre</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Marca qué día tiene clase cada semestre. Solo se esperará a sus alumnos esos días: en el
          panel del día, el historial, el seguimiento y las estadísticas. Un semestre sin días
          marcados cuenta todos los días en que se pase lista.
        </p>
      </div>
      {semestres.length === 0 ? (
        <p className="text-sm text-slate-400">Primero carga el padrón de alumnos.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {semestres.map(s => (
            <div key={s} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <span className="text-sm font-semibold w-24 shrink-0">{s}° semestre</span>
              <div className="flex flex-wrap gap-1">
                {NOMBRES_DIA.map((n, d) => {
                  const on = (edicion[s]?.dias || []).includes(d);
                  return (
                    <button key={d} type="button" onClick={() => alternar(s, d)}
                      className={`w-11 py-1 rounded-lg text-xs font-semibold border transition ${on
                        ? "bg-[#1a2340] text-white border-[#1a2340]" : "bg-white text-slate-500 border-slate-300 hover:bg-slate-50"}`}>
                      {n}
                    </button>
                  );
                })}
              </div>
              <label className="text-xs text-slate-500 flex items-center gap-1.5 ml-auto">
                Hora límite
                <input type="time" className={inputCls + " !mt-0 !w-auto !py-1"}
                  value={edicion[s]?.hora_limite || ""}
                  onChange={e => setEdicion(x => ({ ...x, [s]: { ...(x[s] || { dias: [] }), hora_limite: e.target.value } }))} />
              </label>
            </div>
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate-400">
        La hora límite marca el retardo de ese semestre. Si la dejas vacía, se usa la hora límite general de arriba.
      </p>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
      <div className="flex justify-end">
        <button className={btnPrim} onClick={guardar} disabled={guardando || !semestres.length}>
          {guardando ? "Guardando…" : "Guardar horario"}
        </button>
      </div>
    </Card>
  );
}

/* Qué docentes dan clase en cada semestre (solo BAETAM y solo la
   administración general). Esos docentes ven a los alumnos de ese
   semestre en su pantalla de "Alumnos ausentes". */
function DocentesPorSemestre({ alumnos, usuarios }) {
  const semestres = [...new Set(alumnos.filter(a => a.activo !== false).map(a => String(a.semestre || "")))]
    .filter(Boolean).sort((x, y) => Number(x) - Number(y));
  const docentes = usuarios.filter(u => u.rol === "docente" && u.activo !== false)
    .sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es"));
  const [original, setOriginal] = useState(null);   // Set "docente|semestre"
  const [sel, setSel] = useState(new Set());
  const [abierto, setAbierto] = useState(null);     // semestre en edición
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("docentes_semestre_baetam").select("docente_id, semestre");
    if (error) { setErr("¿Ya se ejecutó docentes_baetam.sql en Supabase? " + error.message); setOriginal(new Set()); return; }
    const c = new Set((data || []).map(x => `${x.docente_id}|${x.semestre}`));
    setOriginal(c); setSel(new Set(c));
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const alternar = (id, s) => setSel(prev => {
    const n = new Set(prev); const k = `${id}|${s}`;
    n.has(k) ? n.delete(k) : n.add(k); return n;
  });

  const cambios = original ? [...sel].filter(k => !original.has(k)).length + [...original].filter(k => !sel.has(k)).length : 0;

  const guardar = async () => {
    setGuardando(true); setErr(""); setMsg("");
    const nuevos = [...sel].filter(k => !original.has(k)).map(k => { const [docente_id, semestre] = k.split("|"); return { docente_id, semestre }; });
    const quitar = [...original].filter(k => !sel.has(k));
    try {
      if (nuevos.length) {
        const { error } = await supabase.from("docentes_semestre_baetam").insert(nuevos);
        if (error) throw new Error(error.message);
      }
      for (const k of quitar) {
        const [docente_id, semestre] = k.split("|");
        const { error } = await supabase.from("docentes_semestre_baetam").delete().eq("docente_id", docente_id).eq("semestre", semestre);
        if (error) throw new Error(error.message);
      }
      setMsg("Docentes guardados. Lo verán la próxima vez que abran “Alumnos ausentes”.");
      await cargar();
    } catch (e) { setErr("No se pudo guardar: " + e.message); }
    setGuardando(false);
  };

  return (
    <Card className="p-4 space-y-3">
      <div>
        <h3 className="font-bold text-sm">Docentes por semestre</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Los docentes que elijas verán a los alumnos BAETAM de ese semestre en su pantalla de
          “Alumnos ausentes”, junto a sus grupos escolarizados: ausentes, justificados, retardos,
          pases de salida y faltas acumuladas. No ven teléfonos, tutores ni motivos. Solo la
          administración general puede cambiar esta lista.
        </p>
      </div>
      {original === null ? (
        <p className="text-sm text-slate-400"><Loader2 size={14} className="animate-spin inline mr-1" />Cargando…</p>
      ) : semestres.length === 0 ? (
        <p className="text-sm text-slate-400">Primero carga el padrón de alumnos.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
          {semestres.map(s => {
            const elegidos = docentes.filter(d => sel.has(`${d.id}|${s}`));
            return (
              <div key={s} className="px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold w-24 shrink-0">{s}° semestre</span>
                  <span className="flex-1 min-w-[160px] text-xs text-slate-600">
                    {elegidos.length ? elegidos.map(d => d.nombre).join(", ") : <span className="text-slate-400">Sin docentes asignados</span>}
                  </span>
                  <button className="text-xs font-semibold text-indigo-600 hover:underline shrink-0"
                    onClick={() => setAbierto(abierto === s ? null : s)}>
                    {abierto === s ? "Listo" : "Elegir docentes"}
                  </button>
                </div>
                {abierto === s && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {docentes.map(d => {
                      const on = sel.has(`${d.id}|${s}`);
                      return (
                        <button key={d.id} type="button" onClick={() => alternar(d.id, s)}
                          className={`text-xs px-2.5 py-1 rounded-full border transition ${on
                            ? "bg-[#1a2340] text-white border-[#1a2340]" : "bg-white text-slate-600 border-slate-300 hover:bg-slate-50"}`}>
                          {on && <CheckCircle2 size={11} className="inline mr-1 -mt-0.5" />}{d.nombre}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {err && <p className="text-sm text-rose-600">{err}</p>}
      {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
      <div className="flex justify-end">
        <button className={btnPrim} onClick={guardar} disabled={guardando || !cambios}>
          {guardando ? "Guardando…" : cambios ? `Guardar cambios (${cambios})` : "Sin cambios"}
        </button>
      </div>
    </Card>
  );
}

function PanelPadron({ alumnos, recargar, user, usuarios = [] }) {
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState("todos");
  const [subiendo, setSubiendo] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [modo, setModo] = useState("reemplazar");   // reemplazar | eliminar | agregar
  const [limpiando, setLimpiando] = useState(false);

  /* Quita alumnos del padrón. Los que ya tienen asistencias registradas
     NO se borran: se dan de baja, para no dejar registros de asistencia
     apuntando a un alumno inexistente. Devuelve cuántos de cada caso. */
  const quitarDelPadron = async (ids) => {
    if (!ids.length) return { borrados: 0, conservados: 0 };
    const protegidos = new Set();
    for (let i = 0; i < ids.length; i += 100) {
      const tanda = ids.slice(i, i + 100);
      const { data } = await supabase.from("asistencias_baetam")
        .select("alumno_id").in("alumno_id", tanda);
      (data || []).forEach(r => protegidos.add(r.alumno_id));
    }
    const aBorrar = ids.filter(id => !protegidos.has(id));
    for (let i = 0; i < aBorrar.length; i += 100) {
      const { error } = await supabase.from("alumnos_baetam").delete().in("id", aBorrar.slice(i, i + 100));
      if (error) throw new Error(error.message);
    }
    if (protegidos.size) {
      const lista = [...protegidos];
      for (let i = 0; i < lista.length; i += 100) {
        await supabase.from("alumnos_baetam").update({ activo: false }).in("id", lista.slice(i, i + 100));
      }
    }
    return { borrados: aBorrar.length, conservados: protegidos.size };
  };

  /* Botón para vaciar de una vez los que ya estaban dados de baja */
  const limpiarBajas = async () => {
    const bajas = alumnos.filter(a => a.activo === false);
    if (!bajas.length) return;
    if (!window.confirm(
      `¿Borrar del padrón a ${bajas.length} alumno(s) dados de baja?\n\n` +
      `Quien tenga asistencias registradas se conservará dado de baja para no perder su historial.\n\n` +
      `Esto no se puede deshacer.`)) return;
    setLimpiando(true); setErr(""); setMsg("");
    try {
      const r = await quitarDelPadron(bajas.map(a => a.id));
      setMsg(`Se borraron ${r.borrados} alumno(s) del padrón.` +
        (r.conservados ? ` ${r.conservados} se conservaron porque ya tienen asistencias registradas.` : ""));
      await recargar();
    } catch (e) { setErr("No se pudo limpiar: " + e.message); }
    setLimpiando(false);
  };
  const [semSel, setSemSel] = useState("todos");
  const [verBajas, setVerBajas] = useState(false);
  const [pendiente, setPendiente] = useState(null); // confirmación de bajas

  const grupos = [...new Set(alumnos.map(a => a.grupo).filter(Boolean))].sort();
  const semestres = [...new Set(alumnos.map(a => a.semestre).filter(Boolean))]
    .sort((x, y) => Number(x) - Number(y));
  const activos = alumnos.filter(a => a.activo !== false);
  const bajas = alumnos.filter(a => a.activo === false);
  const lista = (verBajas ? bajas : activos)
    .filter(a => grupo === "todos" || a.grupo === grupo)
    .filter(a => semSel === "todos" || String(a.semestre || "") === semSel)
    .filter(a => !q || (a.nombre || "").toLowerCase().includes(q.toLowerCase()) || a.id.includes(q));

  const reactivar = async (al) => {
    const { error } = await supabase.from("alumnos_baetam").update({ activo: true }).eq("id", al.id);
    if (error) { setErr(error.message); return; }
    await recargar();
  };

  /* Eliminar definitivamente solo tiene sentido para altas equivocadas.
     Si el alumno ya tiene asistencias registradas, conviene dejarlo
     dado de baja para no dejar huecos en el historial. */
  const eliminar = async (al) => {
    const { count } = await supabase.from("asistencias_baetam")
      .select("id", { count: "exact", head: true }).eq("alumno_id", al.id);
    const aviso = count
      ? `${al.nombre} tiene ${count} registro(s) de asistencia. Si lo eliminas, esos registros quedarán sin nombre en el padrón.\n\n`
      : "";
    if (!window.confirm(`${aviso}¿Eliminar definitivamente a ${al.nombre} del padrón?`)) return;
    const { error } = await supabase.from("alumnos_baetam").delete().eq("id", al.id);
    if (error) { setErr(error.message); return; }
    await recargar();
  };

  /* Carga desde el mismo Excel que usas para generar las credenciales:
     ID, apellidos, nombre(s), generación, grupo, tutor y teléfono. */
  const cargarExcel = async (file) => {
    if (!file) return;
    setSubiendo(true); setErr(""); setMsg("");
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const hoja = wb.Sheets[wb.SheetNames[0]];
      const filas = XLSX.utils.sheet_to_json(hoja, { defval: "" });

      const clave = (obj, ...nombres) => {
        const llaves = Object.keys(obj);
        for (const n of nombres) {
          const k = llaves.find(x => x.trim().toUpperCase().replace(/\s+/g, " ") === n);
          if (k) return obj[k];
        }
        return "";
      };

      const registros = filas.map(f => {
        const id = String(clave(f, "ID", "MATRICULA", "MATRÍCULA")).trim();
        if (!id) return null;
        const nombre = [
          clave(f, "APELLIDO PATERNO"), clave(f, "APELLIDO MATERNO"), clave(f, "NOMBRE (S)", "NOMBRE", "NOMBRES"),
        ].map(x => String(x).trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
          || String(clave(f, "NOMBRE COMPLETO", "NOMBRE")).trim();
        if (!nombre) return null;
        return {
          id,
          nombre,
          grupo: String(clave(f, "GRUPO")).trim(),
          semestre: String(clave(f, "SEMESTRE", "SEM")).trim(),
          generacion: String(clave(f, "GENERACION", "GENERACIÓN")).trim(),
          tutor: String(clave(f, "NOMBRE DEL TUTOR", "TUTOR")).trim(),
          telefono: String(clave(f, "TELEFONO DEL TUTOR", "TELÉFONO DEL TUTOR", "TELEFONO", "TELÉFONO")).trim(),
          activo: true,
        };
      }).filter(Boolean);

      if (!registros.length) {
        setErr("No se encontraron alumnos. Revisa que el archivo tenga las columnas ID, APELLIDO PATERNO, APELLIDO MATERNO, NOMBRE (S) y GRUPO.");
        setSubiendo(false); return;
      }

      // Se actualiza por ID: los alumnos existentes se corrigen, no se duplican
      const { error } = await supabase.from("alumnos_baetam").upsert(registros, { onConflict: "id" });
      if (error) throw new Error(error.message);

      /* Los que estaban en el padrón y ya no vienen en el archivo:
         en modo "reemplazar" se dan de baja (no se borran, para que su
         historial de asistencia siga teniendo sentido). */
      const idsNuevos = new Set(registros.map(r => r.id));
      const sobrantes = alumnos.filter(a => a.activo !== false && !idsNuevos.has(a.id));

      if (modo === "reemplazar" && sobrantes.length) {
        const { error: e2 } = await supabase.from("alumnos_baetam")
          .update({ activo: false }).in("id", sobrantes.map(a => a.id));
        if (e2) throw new Error(e2.message);
        setMsg(`${registros.length} alumno(s) cargados o actualizados. ` +
          `${sobrantes.length} que ya no aparecen en la lista fueron dados de baja.`);
      } else if (modo === "eliminar" && sobrantes.length) {
        const r = await quitarDelPadron(sobrantes.map(a => a.id));
        setMsg(`${registros.length} alumno(s) cargados o actualizados. ` +
          `${r.borrados} que ya no aparecen en la lista se borraron del padrón.` +
          (r.conservados ? ` ${r.conservados} se dieron de baja en vez de borrarse porque ya tienen asistencias registradas.` : ""));
      } else if (sobrantes.length) {
        setMsg(`${registros.length} alumno(s) cargados o actualizados. ` +
          `${sobrantes.length} del padrón no venían en el archivo y se conservaron activos.`);
      } else {
        setMsg(`${registros.length} alumno(s) cargados o actualizados.`);
      }
      await recargar();
    } catch (e) { setErr("No se pudo leer el archivo: " + e.message); }
    setSubiendo(false);
  };

  return (
    <div className="space-y-4">
      {USA_HORARIO && <HorarioSemestres alumnos={alumnos} recargar={recargar} />}
      {ES_BAETAM && user?.rol === "admin" && <DocentesPorSemestre alumnos={alumnos} usuarios={usuarios} />}
      <Card className="p-4 space-y-3">
        <div>
          <h3 className="font-bold text-sm">Padrón de alumnos</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Sirve para saber quién faltó y para avisar a los tutores. Carga el mismo archivo de
            Excel que usas para generar las credenciales; los alumnos que ya existan se actualizan
            en lugar de duplicarse.
          </p>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600">¿Qué hacer con los alumnos que ya no aparezcan en el archivo?</p>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="radio" className="mt-1" checked={modo === "reemplazar"} onChange={() => setModo("reemplazar")} />
            <span>
              <b>Darlos de baja</b> — la lista queda igual al archivo.
              <span className="block text-xs text-slate-500">Úsalo cuando subas el padrón completo del plantel.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="radio" className="mt-1" checked={modo === "eliminar"} onChange={() => setModo("eliminar")} />
            <span>
              <b>Borrarlos del padrón</b> — el archivo manda, sin acumular.
              <span className="block text-xs text-slate-500">
                Úsalo si solo te interesa la lista vigente. Quien tenga asistencias registradas
                se da de baja en lugar de borrarse, para no perder su historial.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="radio" className="mt-1" checked={modo === "agregar"} onChange={() => setModo("agregar")} />
            <span>
              <b>Conservarlos</b> — solo agrega y corrige.
              <span className="block text-xs text-slate-500">Úsalo si subes la lista de un solo grupo o generación.</span>
            </span>
          </label>
          <p className="text-[11px] text-slate-400">
            Dar de baja no borra a nadie: el alumno deja de contar para la asistencia, pero su
            historial se conserva y puedes reactivarlo cuando quieras. Borrar sí lo quita de la lista.
          </p>
        </div>

        <label className={btnPrim + " cursor-pointer w-fit" + (subiendo ? " opacity-50 pointer-events-none" : "")}>
          {subiendo ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
          {subiendo ? "Cargando…" : "Cargar lista desde Excel"}
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden"
            onChange={e => { cargarExcel(e.target.files[0]); e.target.value = ""; }} />
        </label>
        {msg && <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2">{msg}</p>}
        {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
      </Card>

      <Card className="p-3 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 !pl-8"} placeholder="Buscar por nombre o ID…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <select className={inputCls + " !mt-0 !w-auto"} value={semSel} onChange={e => setSemSel(e.target.value)}>
          <option value="todos">Todos los semestres</option>
          {semestres.map(s => <option key={s} value={s}>{s}° semestre</option>)}
        </select>
        <select className={inputCls + " !mt-0 !w-auto"} value={grupo} onChange={e => setGrupo(e.target.value)}>
          <option value="todos">Todos los grupos</option>
          {grupos.map(g => <option key={g} value={g}>Grupo {g}</option>)}
        </select>
        <button onClick={() => setVerBajas(v => !v)}
          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition ${verBajas ? "bg-[#1a2340] text-white border-[#1a2340]" : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50"}`}>
          {verBajas ? `Viendo bajas (${bajas.length})` : `Ver bajas (${bajas.length})`}
        </button>
        {verBajas && bajas.length > 0 && (
          <button onClick={limpiarBajas} disabled={limpiando}
            className="px-3 py-2 rounded-xl text-xs font-semibold border border-rose-300 text-rose-600 hover:bg-rose-50 disabled:opacity-50">
            {limpiando ? "Borrando…" : `Borrar las ${bajas.length} bajas del padrón`}
          </button>
        )}
        <span className="text-xs text-slate-400">{lista.length} de {verBajas ? bajas.length : activos.length}</span>
      </Card>

      <Card className="p-4">
        {lista.length === 0 && (
          <p className="text-sm text-slate-400 py-8 text-center">
            {verBajas ? "No hay alumnos dados de baja." : "No hay alumnos que coincidan."}
          </p>
        )}
        <div className="max-h-[32rem] overflow-y-auto">
          {lista.map(a => (
            <div key={a.id} className={`flex items-center gap-3 py-2 border-b border-slate-100 last:border-0 ${a.activo === false ? "opacity-60" : ""}`}>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">
                  {a.nombre}
                  {a.activo === false && <span className="ml-1.5 text-[10px] font-bold text-slate-400">BAJA</span>}
                </div>
                <div className="text-xs text-slate-500 truncate">
                  ID {a.id} · {a.semestre ? `${a.semestre}° semestre` : "Semestre —"} · Grupo {a.grupo || "—"}
                  {a.tutor && <> · Tutor: {a.tutor}</>}
                </div>
              </div>
              {!a.telefono && <span className="text-[10px] font-bold text-amber-600 shrink-0">SIN TELÉFONO</span>}
              {a.activo === false ? (
                <button className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border border-emerald-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
                  onClick={() => reactivar(a)} title="Volver a incluirlo en el padrón">
                  <UserCheck size={12}/>Reactivar
                </button>
              ) : (
                <button className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-600 shrink-0" title="Dar de baja"
                  onClick={async () => {
                    if (!window.confirm(`¿Dar de baja a ${a.nombre}? Dejará de contar para la asistencia, pero su historial se conserva.`)) return;
                    await supabase.from("alumnos_baetam").update({ activo: false }).eq("id", a.id);
                    await recargar();
                  }}><UserMinus size={14}/></button>
              )}
              <button className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 shrink-0" title="Eliminar del padrón"
                onClick={() => eliminar(a)}><Trash2 size={14}/></button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
