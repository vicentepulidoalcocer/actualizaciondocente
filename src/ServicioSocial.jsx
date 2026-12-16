/* ================================================================
   VINCULACIÓN · SERVICIO SOCIAL
   ----------------------------------------------------------------
   Para Dirección (ve y hace todo) y el Jefe de Depto. de Vinculación.

   · Inscribir alumnos (del padrón, con filtro por grupo y apellido)
   · Formatos para descargar (los alumnos no los pueden modificar)
   · Revisar cada entrega en orden: aprobar u observar
   · Subir la Carta de Presentación y la Carta de Liberación del CBTA

   El registro vive en este proyecto (tablas ss_*). Los PDF viven en el
   Supabase del PORTAL DE ALUMNOS; se suben y se abren por medio de la
   función "servicio-social", que verifica el rol de quien llama.
   ================================================================ */
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Loader2, Search, UserPlus, FileText, Upload, Check, MessageSquare, ExternalLink,
  ChevronLeft, AlertTriangle, Trash2, GraduationCap, X,
} from "lucide-react";
import { supabase } from "./lib/supabase";
import { LUGARES_SS, PROGRAMAS_SS, nombrePrograma, lugarDe } from "./lib/servicioSocial";

const btnPrim = "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a2340] text-white text-sm font-semibold hover:bg-[#26305a] transition disabled:opacity-50";
const btnSec = "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition disabled:opacity-50";
const inputCls = "mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a2340]/20";
const Card = ({ children, className = "", ...r }) => (
  <div className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`} {...r}>{children}</div>
);

/* ---------- Pasos del trámite (mismo orden que la base: ss_pasos) ---------- */
export function pasosSS(numInformes = 6) {
  const n = Math.max(1, Number(numInformes) || 6);
  return [
    { tipo: "oficio_solicitud", numero: 0, quien: "alumno", nombre: "Oficio de Solicitud" },
    { tipo: "carta_presentacion", numero: 0, quien: "vinculacion", nombre: "Carta de Presentación" },
    { tipo: "carta_aceptacion", numero: 0, quien: "alumno", nombre: "Carta de Aceptación" },
    { tipo: "plan_trabajo", numero: 0, quien: "alumno", nombre: "Plan de Trabajo" },
    ...Array.from({ length: n }, (_, i) => ({ tipo: "informe", numero: i + 1, quien: "alumno", nombre: `Informe mensual ${i + 1}` })),
    { tipo: "carta_liberacion_inst", numero: 0, quien: "alumno", nombre: "Carta de Liberación (institución)" },
    { tipo: "carta_liberacion", numero: 0, quien: "vinculacion", nombre: "Carta de Liberación (CBTA)" },
    { tipo: "informe_final", numero: 0, quien: "alumno", nombre: "Informe Final" },
  ];
}
const docsDePaso = (docs, p) => docs.filter((d) => d.tipo === p.tipo && d.numero === p.numero)
  .sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
export function situacionSS(alumno, docs) {
  const pasos = pasosSS(alumno.num_informes);
  const propios = docs.filter((d) => d.matricula === alumno.matricula);
  const aprobados = pasos.filter((p) => docsDePaso(propios, p).some((d) => d.estado === "aprobado")).length;
  const actual = pasos.find((p) => !docsDePaso(propios, p).some((d) => d.estado === "aprobado")) || null;
  const ultimo = actual ? docsDePaso(propios, actual)[0] : null;
  const porRevisar = !!(actual && actual.quien === "alumno" && ultimo?.estado === "enviado");
  const tocaVinculacion = !!(actual && actual.quien === "vinculacion");
  return { pasos, aprobados, total: pasos.length, actual, ultimo, porRevisar, tocaVinculacion, terminado: !actual };
}

const leerComoBase64 = (file) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(String(fr.result).split(",")[1]);
  fr.onerror = () => rej(new Error("No se pudo leer el archivo."));
  fr.readAsDataURL(file);
});

async function llamar(cuerpo) {
  const { data, error } = await supabase.functions.invoke("servicio-social", { body: cuerpo });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* sin detalle */ }
    throw new Error(msg || "No se pudo completar.");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

async function abrirPDF(ruta) {
  const ventana = window.open("", "_blank");
  try {
    const { url } = await llamar({ accion: "url", ruta });
    if (ventana) ventana.location.href = url; else window.location.href = url;
  } catch (e) {
    if (ventana) ventana.close();
    alert("No se pudo abrir el PDF: " + e.message);
  }
}

const fmtFecha = (iso) => iso ? new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";
const grupoDe = (a) => `${a.semestre || ""}${a.grupo ? "-" + a.grupo : ""}` || "—";
const ESTADO = {
  enviado: ["Por revisar", "bg-amber-100 text-amber-800 border-amber-200"],
  observado: ["Con observaciones", "bg-rose-100 text-rose-800 border-rose-200"],
  aprobado: ["Aprobado", "bg-emerald-100 text-emerald-800 border-emerald-200"],
};
const Pastilla = ({ estado }) => {
  const [t, c] = ESTADO[estado] || ["—", "bg-slate-100 text-slate-600 border-slate-200"];
  return <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${c}`}>{t}</span>;
};

/* ================================================================ */
export default function ServicioSocial({ user }) {
  const [tab, setTab] = useState("alumnos");
  const [alumnos, setAlumnos] = useState(null);
  const [docs, setDocs] = useState([]);
  const [err, setErr] = useState("");
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async () => {
    setErr("");
    const [a, d] = await Promise.all([
      supabase.from("ss_alumnos").select("*").order("nombre"),
      supabase.from("ss_documentos").select("*").order("creado", { ascending: false }),
    ]);
    if (a.error || d.error) setErr((a.error || d.error).message);
    setAlumnos(a.data || []);
    setDocs(d.data || []);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const actual = abierto && alumnos ? alumnos.find((a) => a.matricula === abierto) : null;

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>Servicio Social</h2>
        <p className="text-sm text-slate-500">Vinculación · trámite completo de cada alumno, desde el Oficio de Solicitud hasta el Informe Final.</p>
      </div>

      {!actual && (
        <div className="flex gap-1 bg-slate-100 rounded-xl p-1 w-fit max-w-full overflow-x-auto">
          {[["alumnos", "Alumnos"], ["inscribir", "Inscribir alumnos"], ["formatos", "Formatos"]].map(([id, t]) => (
            <button key={id} onClick={() => setTab(id)}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold whitespace-nowrap transition ${tab === id ? "bg-white shadow-sm text-[#1a2340]" : "text-slate-500 hover:text-slate-700"}`}>{t}</button>
          ))}
        </div>
      )}

      {err && <Card className="p-3 text-sm text-rose-700 bg-rose-50 border-rose-200">No se pudo consultar: {err}</Card>}

      {actual ? (
        <DetalleAlumno alumno={actual} docs={docs.filter((d) => d.matricula === actual.matricula)} user={user}
          volver={() => setAbierto(null)} recargar={cargar} />
      ) : tab === "alumnos" ? (
        <ListaAlumnos alumnos={alumnos} docs={docs} abrir={setAbierto} irInscribir={() => setTab("inscribir")} />
      ) : tab === "inscribir" ? (
        <Inscribir inscritos={alumnos || []} user={user} listo={() => { cargar(); setTab("alumnos"); }} />
      ) : (
        <Formatos user={user} />
      )}
    </div>
  );
}

/* ---------------- Lista de inscritos ---------------- */
function ListaAlumnos({ alumnos, docs, abrir, irInscribir }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("todos");
  if (!alumnos) return <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" />Consultando…</Card>;
  if (!alumnos.length) return (
    <Card className="p-8 text-center space-y-3">
      <GraduationCap size={30} className="mx-auto text-slate-300" />
      <p className="text-sm text-slate-500">Todavía no hay alumnos en servicio social.</p>
      <button className={btnPrim} onClick={irInscribir}><UserPlus size={16} />Inscribir alumnos</button>
    </Card>
  );
  const filas = alumnos.map((a) => ({ a, s: situacionSS(a, docs) }))
    .filter(({ a }) => !q || a.nombre.toLowerCase().includes(q.toLowerCase()))
    .filter(({ a, s }) => filtro === "todos" ? a.activo
      : filtro === "revisar" ? a.activo && s.porRevisar
      : filtro === "vinculacion" ? a.activo && s.tocaVinculacion
      : filtro === "terminados" ? s.terminado
      : !a.activo);
  const cuenta = (f) => alumnos.map((a) => ({ a, s: situacionSS(a, docs) })).filter(({ a, s }) =>
    f === "revisar" ? a.activo && s.porRevisar : a.activo && s.tocaVinculacion).length;

  return (
    <div className="space-y-3">
      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 pl-9"} placeholder="Buscar por nombre o apellido" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className={inputCls + " !mt-0 sm:!w-60"} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
          <option value="todos">Todos los activos</option>
          <option value="revisar">Por revisar ({cuenta("revisar")})</option>
          <option value="vinculacion">Me toca subir carta ({cuenta("vinculacion")})</option>
          <option value="terminados">Terminados</option>
          <option value="baja">Dados de baja</option>
        </select>
      </Card>
      <Card className="overflow-hidden divide-y divide-slate-100">
        {filas.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Sin alumnos en esta vista.</p>}
        {filas.map(({ a, s }) => (
          <button key={a.matricula} onClick={() => abrir(a.matricula)} className="w-full text-left px-4 py-3 hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold break-words">{a.nombre}</div>
              <div className="text-xs text-slate-500">{grupoDe(a)} · {a.lugar ? `${lugarDe(a)} · Programa ${a.programa}` : <span className="text-amber-600">aún no elige lugar ni programa</span>}</div>
            </div>
            <div className="sm:w-56 shrink-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
                <span className="truncate">{s.terminado ? "Trámite terminado" : s.actual.nombre}</span>
                <span>{s.aprobados}/{s.total}</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div className={`h-full ${s.terminado ? "bg-emerald-500" : "bg-[#1a2340]"}`} style={{ width: `${Math.round(100 * s.aprobados / s.total)}%` }} />
              </div>
            </div>
            <div className="sm:w-36 shrink-0 flex sm:justify-end">
              {s.porRevisar ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">Por revisar</span>
                : s.tocaVinculacion ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200">Subir carta</span>
                : s.terminado ? <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">Terminado</span>
                : <span className="text-[11px] text-slate-400">Esperando al alumno</span>}
            </div>
          </button>
        ))}
      </Card>
    </div>
  );
}

/* ---------------- Inscribir alumnos ---------------- */
function Inscribir({ inscritos, user, listo }) {
  const [catalogo, setCatalogo] = useState(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState("");
  const [sel, setSel] = useState(new Set());
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    supabase.rpc("ss_catalogo_alumnos").then(({ data, error }) => {
      if (error) setErr(error.message);
      setCatalogo(data || []);
    });
  }, []);

  const ya = useMemo(() => new Set(inscritos.map((a) => a.matricula)), [inscritos]);
  const grupos = useMemo(() => [...new Set((catalogo || []).map(grupoDe))].sort(), [catalogo]);
  const visibles = (catalogo || [])
    .filter((a) => !grupo || grupoDe(a) === grupo)
    .filter((a) => !q || a.nombre.toLowerCase().includes(q.toLowerCase()));
  const alternar = (m) => setSel((s) => { const n = new Set(s); n.has(m) ? n.delete(m) : n.add(m); return n; });

  const pendientesGrupo = grupo ? (catalogo || []).filter((a) => grupoDe(a) === grupo && !ya.has(a.matricula)) : [];

  const guardar = async (soloEstos) => {
    const elegir = soloEstos ? new Set(soloEstos.map((a) => a.matricula)) : sel;
    setGuardando(true); setErr("");
    const filas = (catalogo || []).filter((a) => elegir.has(a.matricula)).map((a) => ({
      matricula: a.matricula, nombre: a.nombre, grupo: a.grupo, semestre: a.semestre, creado_por: user.id, activo: true,
    }));
    const { error } = await supabase.from("ss_alumnos").upsert(filas, { onConflict: "matricula" });
    setGuardando(false);
    if (error) { setErr(error.message); return; }
    setSel(new Set());
    listo();
  };

  return (
    <div className="space-y-3">
      <Card className="p-3 flex flex-col sm:flex-row gap-2">
        <select className={inputCls + " !mt-0 sm:!w-44"} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
          <option value="">Todos los grupos</option>
          {grupos.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + " !mt-0 pl-9"} placeholder="Buscar por apellido o nombre" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className={btnPrim} disabled={!sel.size || guardando} onClick={() => guardar()}>
          {guardando ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}
          Inscribir {sel.size || ""}
        </button>
      </Card>
      {grupo && (
        <Card className="p-3 flex flex-col sm:flex-row sm:items-center gap-2 bg-sky-50/60 border-sky-200">
          <span className="text-sm flex-1">
            {pendientesGrupo.length
              ? <>Grupo <b>{grupo}</b>: {pendientesGrupo.length} alumno(s) sin inscribir.</>
              : <>Todo el grupo <b>{grupo}</b> ya está inscrito.</>}
          </span>
          {pendientesGrupo.length > 0 && (
            <button className={btnPrim + " !py-2"} disabled={guardando}
              onClick={() => { if (window.confirm(`¿Inscribir a los ${pendientesGrupo.length} alumnos del grupo ${grupo} en servicio social?`)) guardar(pendientesGrupo); }}>
              {guardando ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />}Inscribir todo el grupo {grupo}
            </button>
          )}
        </Card>
      )}
      {err && <Card className="p-3 text-sm text-rose-700 bg-rose-50 border-rose-200">{err}</Card>}
      {!catalogo ? (
        <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" />Consultando el padrón…</Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="px-4 py-2 text-xs text-slate-500 border-b border-slate-100 flex justify-between gap-2">
            <span>{visibles.length} alumno(s)</span>
            {visibles.some((a) => !ya.has(a.matricula)) && (
              <button className="font-semibold text-[#1a2340] hover:underline" onClick={() => setSel((s) => {
                const n = new Set(s); visibles.filter((a) => !ya.has(a.matricula)).forEach((a) => n.add(a.matricula)); return n;
              })}>Marcar los visibles</button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
            {visibles.map((a) => {
              const inscrito = ya.has(a.matricula);
              return (
                <label key={a.matricula} className={`flex items-center gap-3 px-4 py-2.5 text-sm ${inscrito ? "opacity-60" : "cursor-pointer hover:bg-slate-50"}`}>
                  <input type="checkbox" className="w-4 h-4 accent-[#1a2340]" disabled={inscrito}
                    checked={inscrito || sel.has(a.matricula)} onChange={() => alternar(a.matricula)} />
                  <span className="flex-1 min-w-0 break-words">{a.nombre}</span>
                  <span className="text-xs text-slate-500 shrink-0">{grupoDe(a)}</span>
                  {inscrito && <span className="text-[10px] font-bold text-emerald-700 shrink-0">YA INSCRITO</span>}
                </label>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

/* ---------------- Formatos ---------------- */
function Formatos() {
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(null);
  const [err, setErr] = useState("");
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    const { data, error } = await supabase.from("ss_formatos").select("*").order("orden").order("creado");
    if (error) setErr(error.message);
    setLista(data || []);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const guardar = async () => {
    if (!form.titulo.trim()) { setErr("Escribe el nombre del formato."); return; }
    if (!form.archivo) { setErr("Elige el PDF."); return; }
    setGuardando(true); setErr("");
    try {
      const b64 = await leerComoBase64(form.archivo);
      await llamar({ accion: "subir", destino: "formato", titulo: form.titulo.trim(), nombre: form.archivo.name, b64 });
      setForm(null); await cargar();
    } catch (e) { setErr(e.message); }
    setGuardando(false);
  };
  const borrar = async (f) => {
    if (!window.confirm(`¿Quitar el formato «${f.titulo}»? Los alumnos ya no podrán descargarlo.`)) return;
    try {
      if (f.ruta) await llamar({ accion: "borrar", rutas: [f.ruta] });
      const { error } = await supabase.from("ss_formatos").delete().eq("id", f.id);
      if (error) throw error;
      await cargar();
    } catch (e) { alert("No se pudo quitar: " + e.message); }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-sm text-slate-500 flex-1 min-w-[200px]">Los alumnos inscritos los ven en su portal y solo pueden descargarlos.</p>
        <button className={btnPrim + " !px-3 !py-1.5"} onClick={() => { setForm({ titulo: "", archivo: null }); setErr(""); }}><Upload size={15} />Subir formato</button>
      </div>
      {form && (
        <Card className="p-5 space-y-3">
          <label className="block"><span className="text-xs font-semibold text-slate-600">Nombre del formato</span>
            <input className={inputCls} maxLength={150} placeholder="Ej. Formato de Oficio de Solicitud" value={form.titulo}
              onChange={(e) => setForm({ ...form, titulo: e.target.value })} /></label>
          <label className="block"><span className="text-xs font-semibold text-slate-600">Archivo PDF (máx. 5 MB)</span>
            <div className="mt-1"><input type="file" accept=".pdf,application/pdf" className="text-sm"
              onChange={(e) => setForm({ ...form, archivo: e.target.files[0] || null })} /></div></label>
          {err && <p className="text-sm text-rose-600 flex items-start gap-1.5"><AlertTriangle size={14} className="mt-0.5 shrink-0" />{err}</p>}
          <div className="flex justify-end gap-2">
            <button className={btnSec} onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
            <button className={btnPrim} onClick={guardar} disabled={guardando}>{guardando && <Loader2 size={14} className="animate-spin" />}Guardar</button>
          </div>
        </Card>
      )}
      {!lista ? <Card className="p-8 text-center text-slate-400 text-sm"><Loader2 size={16} className="animate-spin inline mr-2" />Consultando…</Card>
        : lista.length === 0 ? <Card className="p-8 text-center text-sm text-slate-400">Aún no hay formatos.</Card>
        : (
          <Card className="overflow-hidden divide-y divide-slate-100">
            {lista.map((f) => (
              <div key={f.id} className="px-4 py-3 flex items-center gap-3">
                <FileText size={18} className="text-slate-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold break-words">{f.titulo}</div>
                  <div className="text-xs text-slate-400 truncate">{f.archivo_nombre} · {fmtFecha(f.creado)}</div>
                </div>
                {f.ruta && <button className="text-xs font-semibold text-[#1a2340] hover:underline shrink-0" onClick={() => abrirPDF(f.ruta)}>Ver</button>}
                <button className="text-rose-500 hover:text-rose-700 shrink-0" title="Quitar" onClick={() => borrar(f)}><Trash2 size={15} /></button>
              </div>
            ))}
          </Card>
        )}
    </div>
  );
}

/* ---------------- Detalle de un alumno ---------------- */
function DetalleAlumno({ alumno, docs, user, volver, recargar }) {
  const s = situacionSS(alumno, docs);
  const [obs, setObs] = useState(null);      // { doc, texto }
  const [ocupado, setOcupado] = useState("");
  const [err, setErr] = useState("");
  const [ajustes, setAjustes] = useState(null);

  const avisar = (texto) => supabase.from("ss_notifs_alumno").insert({ matricula: alumno.matricula, texto });

  const aprobar = async (doc, paso) => {
    setOcupado(doc.id); setErr("");
    const { error } = await supabase.from("ss_documentos").update({
      estado: "aprobado", revisado_por: user.id, revisado_en: new Date().toISOString(),
    }).eq("id", doc.id);
    if (!error) await avisar(`✅ Vinculación aprobó tu ${paso.nombre}.`);
    setOcupado("");
    if (error) setErr(error.message); else recargar();
  };
  const observar = async () => {
    const texto = (obs.texto || "").trim();
    if (!texto) { setErr("Escribe las observaciones para el alumno."); return; }
    setOcupado(obs.doc.id); setErr("");
    const { error } = await supabase.from("ss_documentos").update({
      estado: "observado", observaciones: texto, revisado_por: user.id, revisado_en: new Date().toISOString(),
    }).eq("id", obs.doc.id);
    if (!error) await avisar(`📝 Vinculación hizo observaciones a tu ${obs.paso.nombre}. Corrígelo y vuelve a subirlo.`);
    setOcupado("");
    if (error) { setErr(error.message); return; }
    setObs(null); recargar();
  };
  const subirCarta = async (paso, archivo) => {
    if (!archivo) return;
    setOcupado(paso.tipo); setErr("");
    try {
      const b64 = await leerComoBase64(archivo);
      await llamar({ accion: "subir", destino: paso.tipo, matricula: alumno.matricula, nombre: archivo.name, b64 });
      recargar();
    } catch (e) { setErr(e.message); }
    setOcupado("");
  };
  const guardarAjustes = async () => {
    const n = Number(ajustes.num_informes);
    if (ajustes.lugar === "Otro" && ajustes.lugar_otro.trim().length < 3) { setErr("Escribe el nombre del lugar."); return; }
    if (!(n >= 1 && n <= 12)) { setErr("El número de informes debe estar entre 1 y 12."); return; }
    const { error } = await supabase.from("ss_alumnos").update({
      num_informes: n, activo: ajustes.activo,
      lugar: ajustes.lugar || null, programa: ajustes.programa || null,
      lugar_otro: ajustes.lugar === "Otro" ? ajustes.lugar_otro.trim() : "",
      institucion: ajustes.lugar === "Otro" ? ajustes.lugar_otro.trim() : (ajustes.lugar || ""),
    }).eq("matricula", alumno.matricula);
    if (error) { setErr(error.message); return; }
    setAjustes(null); recargar();
  };
  const borrarArchivos = async () => {
    const rutas = docs.map((d) => d.ruta).filter(Boolean);
    if (!rutas.length) { alert("Este alumno no tiene archivos guardados."); return; }
    const t = window.prompt(`Se borrarán los ${rutas.length} PDF de ${alumno.nombre} (el registro del trámite se conserva). No se puede deshacer.\n\nEscribe BORRAR para confirmar:`);
    if (t !== "BORRAR") return;
    try {
      await llamar({ accion: "borrar", rutas });
      await supabase.from("ss_documentos").update({ ruta: null }).eq("matricula", alumno.matricula);
      recargar();
    } catch (e) { alert("No se pudieron borrar: " + e.message); }
  };

  /* Quita al alumno del servicio social por completo: sus PDF, su
     registro, sus entregas y sus avisos. Útil para pruebas o errores. */
  const eliminarAlumno = async () => {
    const t = window.prompt(`Se eliminará a ${alumno.nombre} del servicio social: sus PDF, sus entregas, observaciones y avisos. Dejará de ver el menú en su portal. No se puede deshacer.\n\nEscribe BORRAR para confirmar:`);
    if (t !== "BORRAR") return;
    try {
      const rutas = docs.map((d) => d.ruta).filter(Boolean);
      if (rutas.length) await llamar({ accion: "borrar", rutas });
      const n = await supabase.from("ss_notifs_alumno").delete().eq("matricula", alumno.matricula);
      if (n.error) throw n.error;
      const a = await supabase.from("ss_alumnos").delete().eq("matricula", alumno.matricula);
      if (a.error) throw a.error;
      await recargar();
      volver();
    } catch (e) { alert("No se pudo eliminar: " + e.message); }
  };

  return (
    <div className="space-y-3">
      <button className="text-sm font-semibold text-slate-500 hover:text-[#1a2340] flex items-center gap-1" onClick={volver}><ChevronLeft size={16} />Todos los alumnos</button>
      <Card className="p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start gap-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-lg break-words" style={{ fontFamily: "'Archivo', sans-serif" }}>{alumno.nombre}</h3>
            <p className="text-sm text-slate-500">{grupoDe(alumno)} · Matrícula {alumno.matricula}</p>
            <p className="text-sm text-slate-600 mt-1">
              {alumno.lugar
                ? <><b>{lugarDe(alumno)}</b> · Programa {alumno.programa} – {nombrePrograma(alumno.programa)}</>
                : <span className="text-amber-700">El alumno aún no elige lugar ni programa en su portal.</span>}
            </p>
            {!alumno.activo && <p className="text-xs font-bold text-rose-600 mt-1">DADO DE BAJA del servicio social</p>}
          </div>
          <div className="flex gap-2 shrink-0">
            <button className={btnSec + " !px-3 !py-1.5"} onClick={() => setAjustes({ num_informes: alumno.num_informes, lugar: alumno.lugar || "", lugar_otro: alumno.lugar_otro || "", programa: alumno.programa || "", activo: alumno.activo })}>Ajustes</button>
          </div>
        </div>
        <div>
          <div className="flex justify-between text-xs text-slate-500 mb-1"><span>{s.terminado ? "Trámite terminado" : `Paso actual: ${s.actual.nombre}`}</span><span>{s.aprobados} de {s.total}</span></div>
          <div className="h-2 rounded-full bg-slate-200 overflow-hidden"><div className={`h-full ${s.terminado ? "bg-emerald-500" : "bg-[#1a2340]"}`} style={{ width: `${Math.round(100 * s.aprobados / s.total)}%` }} /></div>
        </div>
      </Card>

      {ajustes && (
        <Card className="p-5 space-y-3">
          <h4 className="font-bold text-sm">Ajustes del trámite</h4>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block"><span className="text-xs font-semibold text-slate-600">Lugar donde lo realiza</span>
              <select className={inputCls} value={ajustes.lugar} onChange={(e) => setAjustes({ ...ajustes, lugar: e.target.value })}>
                <option value="">— Sin elegir —</option>
                {LUGARES_SS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select></label>
            {ajustes.lugar === "Otro" && (
              <label className="block"><span className="text-xs font-semibold text-slate-600">Nombre del lugar</span>
                <input className={inputCls} maxLength={150} value={ajustes.lugar_otro} onChange={(e) => setAjustes({ ...ajustes, lugar_otro: e.target.value })} /></label>
            )}
            <label className="block sm:col-span-2"><span className="text-xs font-semibold text-slate-600">Programa</span>
              <select className={inputCls} value={ajustes.programa} onChange={(e) => setAjustes({ ...ajustes, programa: e.target.value })}>
                <option value="">— Sin elegir —</option>
                {PROGRAMAS_SS.map(([k, t]) => <option key={k} value={k}>{k} · {t}</option>)}
              </select></label>
            <label className="block"><span className="text-xs font-semibold text-slate-600">Número de informes mensuales</span>
              <input type="number" min={1} max={12} className={inputCls} value={ajustes.num_informes} onChange={(e) => setAjustes({ ...ajustes, num_informes: e.target.value })} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4 accent-[#1a2340]" checked={ajustes.activo}
            onChange={(e) => setAjustes({ ...ajustes, activo: e.target.checked })} />Activo en servicio social (si lo desmarcas, el alumno deja de ver el menú)</label>
          <div className="flex flex-wrap justify-between gap-2 pt-1">
            <div className="flex flex-col gap-1.5">
              <button className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1" onClick={borrarArchivos}><Trash2 size={13} />Borrar los PDF de este alumno</button>
              <button className="text-xs font-semibold text-rose-700 hover:underline flex items-center gap-1" onClick={eliminarAlumno}><Trash2 size={13} />Eliminar del servicio social (todo)</button>
            </div>
            <div className="flex gap-2">
              <button className={btnSec} onClick={() => setAjustes(null)}>Cancelar</button>
              <button className={btnPrim} onClick={guardarAjustes}>Guardar</button>
            </div>
          </div>
        </Card>
      )}

      {err && <Card className="p-3 text-sm text-rose-700 bg-rose-50 border-rose-200 flex gap-2"><AlertTriangle size={15} className="shrink-0 mt-0.5" />{err}</Card>}

      <Card className="overflow-hidden divide-y divide-slate-100">
        {s.pasos.map((p, i) => {
          const historial = docsDePaso(docs, p);
          const ultimo = historial[0];
          const aprobado = historial.some((d) => d.estado === "aprobado");
          const esActual = s.actual && s.actual.tipo === p.tipo && s.actual.numero === p.numero;
          const bloqueado = !aprobado && !esActual;
          return (
            <div key={p.tipo + p.numero} className={`px-4 py-3 ${esActual ? "bg-sky-50/60" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${aprobado ? "bg-emerald-500 text-white" : esActual ? "bg-[#1a2340] text-white" : "bg-slate-100 text-slate-400"}`}>
                  {aprobado ? <Check size={14} /> : i + 1}
                </span>
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm font-semibold ${bloqueado ? "text-slate-400" : ""}`}>{p.nombre}</span>
                    <span className="text-[10px] text-slate-400 uppercase">{p.quien === "alumno" ? "Sube el alumno" : "Sube Vinculación"}</span>
                    {ultimo && <Pastilla estado={ultimo.estado} />}
                  </div>

                  {historial.map((d, k) => (
                    <div key={d.id} className={`text-xs ${k ? "text-slate-400" : "text-slate-600"} flex flex-wrap items-center gap-x-2 gap-y-0.5`}>
                      <span>{k ? "Versión anterior" : "Entregado"} el {fmtFecha(d.creado)}</span>
                      {d.ruta ? <button className="font-semibold text-[#1a2340] hover:underline inline-flex items-center gap-0.5" onClick={() => abrirPDF(d.ruta)}>Ver PDF<ExternalLink size={11} /></button>
                        : <span className="italic">archivo borrado</span>}
                      {d.estado === "observado" && d.observaciones && <span className="block w-full text-rose-700 bg-rose-50 rounded-lg px-2 py-1 mt-0.5">Observaciones: {d.observaciones}</span>}
                    </div>
                  ))}

                  {/* Acciones */}
                  {esActual && p.quien === "alumno" && ultimo?.estado === "enviado" && (
                    obs?.doc.id === ultimo.id ? (
                      <div className="space-y-2">
                        <textarea className={inputCls + " resize-none"} rows={3} maxLength={1500} autoFocus
                          placeholder="Qué debe corregir el alumno" value={obs.texto} onChange={(e) => setObs({ ...obs, texto: e.target.value })} />
                        <div className="flex gap-2 justify-end">
                          <button className={btnSec + " !px-3 !py-1.5"} onClick={() => setObs(null)}><X size={14} />Cancelar</button>
                          <button className={btnPrim + " !px-3 !py-1.5"} disabled={ocupado === ultimo.id} onClick={observar}>Enviar observaciones</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 pt-0.5">
                        <button className={btnPrim + " !px-3 !py-1.5 !bg-emerald-600 hover:!bg-emerald-700"} disabled={ocupado === ultimo.id} onClick={() => aprobar(ultimo, p)}>
                          {ocupado === ultimo.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}Aprobar</button>
                        <button className={btnSec + " !px-3 !py-1.5"} onClick={() => { setObs({ doc: ultimo, paso: p, texto: "" }); setErr(""); }}><MessageSquare size={14} />Hacer observaciones</button>
                      </div>
                    )
                  )}
                  {esActual && p.quien === "alumno" && (!ultimo || ultimo.estado === "observado") && (
                    <p className="text-xs text-slate-400">Esperando a que el alumno {ultimo ? "suba la corrección" : "lo suba"}.</p>
                  )}
                  {esActual && p.quien === "vinculacion" && (
                    <label className={btnPrim + " !px-3 !py-1.5 cursor-pointer w-fit"}>
                      {ocupado === p.tipo ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                      Subir {p.nombre} (PDF)
                      <input type="file" accept=".pdf,application/pdf" className="hidden" disabled={!!ocupado}
                        onChange={(e) => { subirCarta(p, e.target.files[0]); e.target.value = ""; }} />
                    </label>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

/* ================================================================
   Resumen para el Dashboard del Jefe de Vinculación
   ================================================================ */
export function ResumenServicioSocial({ irA }) {
  const [datos, setDatos] = useState(null);
  useEffect(() => {
    Promise.all([
      supabase.from("ss_alumnos").select("*"),
      supabase.from("ss_documentos").select("matricula, tipo, numero, estado, creado"),
    ]).then(([a, d]) => setDatos({ alumnos: a.data || [], docs: d.data || [] }));
  }, []);
  if (!datos) return <Card className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2"><Loader2 size={16} className="animate-spin" />Consultando…</Card>;
  const activos = datos.alumnos.filter((a) => a.activo).map((a) => ({ a, s: situacionSS(a, datos.docs) }));
  const porRevisar = activos.filter((x) => x.s.porRevisar);
  const cartas = activos.filter((x) => x.s.tocaVinculacion);
  const terminados = activos.filter((x) => x.s.terminado).length;
  const Tile = ({ t, v, c = "" }) => (
    <Card className="p-4"><div className="text-[11px] uppercase font-semibold text-slate-400">{t}</div>
      <div className={`text-2xl font-bold ${c}`} style={{ fontFamily: "'Archivo', sans-serif" }}>{v}</div></Card>
  );
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold" style={{ fontFamily: "'Archivo', sans-serif" }}>Servicio Social</h2>
        <p className="text-sm text-slate-500">Lo que está pendiente en Vinculación.</p>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 [&>*]:min-w-0">
        <Tile t="Alumnos activos" v={activos.length} />
        <Tile t="Por revisar" v={porRevisar.length} c={porRevisar.length ? "text-amber-600" : ""} />
        <Tile t="Cartas por subir" v={cartas.length} c={cartas.length ? "text-sky-700" : ""} />
        <Tile t="Terminados" v={terminados} c="text-emerald-600" />
      </div>
      <div className="grid lg:grid-cols-2 gap-4 [&>*]:min-w-0">
        {[["Documentos por revisar", porRevisar, (x) => x.s.actual.nombre], ["Cartas que te toca subir", cartas, (x) => x.s.actual.nombre]].map(([t, lista, f]) => (
          <Card key={t} className="p-4">
            <h3 className="font-bold text-sm mb-2">{t}</h3>
            {lista.length === 0 ? <p className="text-sm text-slate-400">Nada pendiente.</p> : (
              <ul className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                {lista.map((x) => (
                  <li key={x.a.matricula} className="py-2 text-sm">
                    <div className="font-medium break-words">{x.a.nombre}</div>
                    <div className="text-xs text-slate-500">{grupoDe(x.a)} · {f(x)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
      <EstadisticasSS activos={activos} />
      {irA && <div className="text-right"><button onClick={() => irA("servicio_social")} className="text-sm font-semibold text-[#1a2340] hover:underline">Ir a Servicio Social →</button></div>}
    </div>
  );
}

/* Estadísticas: por lugar, por programa y avance por grupo (solo activos) */
function EstadisticasSS({ activos }) {
  if (!activos.length) return null;
  const contar = (f) => {
    const m = new Map();
    activos.forEach((x) => { const k = f(x.a); m.set(k, (m.get(k) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const porLugar = contar((a) => a.lugar ? lugarDe(a) : "Sin elegir");
  const porPrograma = contar((a) => a.programa || "Sin elegir");
  const grupos = new Map();
  activos.forEach(({ a, s }) => {
    const g = grupoDe(a);
    const v = grupos.get(g) || { n: 0, suma: 0, terminados: 0, sinElegir: 0 };
    v.n++; v.suma += s.aprobados / s.total; if (s.terminado) v.terminados++; if (!a.lugar) v.sinElegir++;
    grupos.set(g, v);
  });
  const filasGrupo = [...grupos.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const Barras = ({ titulo, filas, etiqueta }) => {
    const max = Math.max(...filas.map(([, v]) => v));
    return (
      <Card className="p-4">
        <h3 className="font-bold text-sm mb-3">{titulo}</h3>
        <div className="space-y-2.5">
          {filas.map(([k, v]) => (
            <div key={k}>
              <div className="flex justify-between gap-2 text-xs mb-1">
                <span className={`min-w-0 break-words ${k === "Sin elegir" ? "text-amber-700" : "text-slate-700"}`}>{etiqueta(k)}</span>
                <span className="font-bold shrink-0">{v}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full ${k === "Sin elegir" ? "bg-amber-400" : "bg-[#1a2340]"}`} style={{ width: `${(100 * v) / max}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  };
  return (
    <div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4 [&>*]:min-w-0">
        <Barras titulo="Alumnos por lugar" filas={porLugar} etiqueta={(k) => k} />
        <Barras titulo="Alumnos por programa" filas={porPrograma} etiqueta={(k) => k === "Sin elegir" ? k : `${k} · ${nombrePrograma(k)}`} />
      </div>
      <Card className="p-4">
        <h3 className="font-bold text-sm mb-3">Avance por grupo</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[11px] uppercase text-slate-400">
              <tr><th className="text-left py-1.5">Grupo</th><th className="py-1.5">Alumnos</th><th className="text-left py-1.5 pl-3 w-1/2">Avance promedio</th><th className="py-1.5">Terminados</th><th className="py-1.5">Sin elegir lugar</th></tr>
            </thead>
            <tbody>
              {filasGrupo.map(([g, v]) => {
                const pct = Math.round((100 * v.suma) / v.n);
                return (
                  <tr key={g} className="border-t border-slate-100">
                    <td className="py-2 font-semibold">{g}</td>
                    <td className="py-2 text-center">{v.n}</td>
                    <td className="py-2 pl-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden min-w-[60px]"><div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                        <span className="text-xs font-bold w-9 text-right">{pct}%</span>
                      </div>
                    </td>
                    <td className="py-2 text-center">{v.terminados}</td>
                    <td className={`py-2 text-center ${v.sinElegir ? "text-amber-600 font-semibold" : ""}`}>{v.sinElegir}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
