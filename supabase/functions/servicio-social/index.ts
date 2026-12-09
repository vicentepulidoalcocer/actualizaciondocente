// ================================================================
// Función Edge "servicio-social" (proyecto del PORTAL DOCENTE)
// ----------------------------------------------------------------
// Los PDF del servicio social se guardan en el Supabase del PORTAL DE
// ALUMNOS, para no llenar este proyecto. Esta función es el puente:
// verifica que quien llama sea Dirección (admin) o Jefe de Vinculación
// y le pide a la función "servicio-social" del portal de alumnos que
// guarde, entregue o borre el archivo, usando la llave secreta que
// solo vive en los servidores (portal_alumno_config).
//
// Acciones:
//   subir  { destino: "formato", titulo, nombre, b64 }
//          { destino: "carta_presentacion" | "carta_liberacion", matricula, nombre, b64 }
//   url    { ruta }                 → enlace temporal para abrir el PDF
//   borrar { rutas: [...] }         → borra PDFs del portal de alumnos
// La revisión (aprobar / observaciones) no pasa por aquí: se hace
// directo en la base, protegida por sus reglas de acceso.
// ================================================================
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const PORTAL_ALUMNOS = "https://rfyzwtiwegvcbvifqmum.supabase.co/functions/v1/servicio-social";
const MAX_B64 = 7_000_000; // ≈ 5 MB de PDF

const resp = (cuerpo: unknown, status = 200) => Response.json(cuerpo, { status, headers: CORS });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // ---- ¿Quién llama? Solo Dirección o Jefe de Vinculación activos ----
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: quien } = await admin.auth.getUser(token);
    if (!quien?.user) return resp({ error: "Sesión no válida. Vuelve a entrar al portal." }, 401);
    const { data: perfil } = await admin.from("perfiles").select("rol, activo").eq("id", quien.user.id).single();
    if (!perfil?.activo || !["admin", "jefe_vinculacion"].includes(perfil.rol)) {
      return resp({ error: "Solo Dirección y Vinculación pueden hacer esto." }, 403);
    }

    const { data: conf } = await admin.from("portal_alumno_config").select("llave").eq("id", 1).single();
    const llave = conf?.llave;
    if (!llave) return resp({ error: "Falta la llave de conexión con el portal de alumnos." }, 500);

    const alPortal = async (cuerpo: Record<string, unknown>) => {
      const r = await fetch(PORTAL_ALUMNOS, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...cuerpo, llave }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.status === 404) throw new Error("El portal de alumnos todavía no está conectado para el servicio social.");
      if (!r.ok || j.error) throw new Error(j.error || `El portal de alumnos respondió ${r.status}.`);
      return j;
    };

    const cuerpo = await req.json();
    const accion = cuerpo.accion;

    // ---------------- SUBIR ----------------
    if (accion === "subir") {
      const { destino, b64 } = cuerpo;
      const nombre = String(cuerpo.nombre || "documento.pdf").slice(0, 150);
      if (!b64 || typeof b64 !== "string") return resp({ error: "El archivo llegó vacío." }, 400);
      if (b64.length > MAX_B64) return resp({ error: "El PDF supera 5 MB. Redúcelo e inténtalo de nuevo." }, 400);
      if (!nombre.toLowerCase().endsWith(".pdf")) return resp({ error: "Solo se aceptan archivos PDF." }, 400);
      const sello = Date.now();

      if (destino === "formato") {
        const titulo = String(cuerpo.titulo || "").trim().slice(0, 150);
        if (!titulo) return resp({ error: "Escribe el nombre del formato." }, 400);
        const id = crypto.randomUUID();
        const ruta = `formatos/${id}.pdf`;
        await alPortal({ accion: "guardar", ruta, b64 });
        const { error } = await admin.from("ss_formatos").insert({
          id, titulo, ruta, archivo_nombre: nombre, creado_por: quien.user.id,
          orden: Math.floor(sello / 1000) % 32000,
        });
        if (error) { await alPortal({ accion: "borrar", rutas: [ruta] }).catch(() => {}); throw error; }
        return resp({ ok: true });
      }

      if (destino === "carta_presentacion" || destino === "carta_liberacion") {
        const matricula = String(cuerpo.matricula || "");
        const { data: al } = await admin.from("ss_alumnos").select("matricula, nombre").eq("matricula", matricula).maybeSingle();
        if (!al) return resp({ error: "Ese alumno no está inscrito en servicio social." }, 400);
        // Debe ser justo el paso que toca
        const { data: pasos } = await admin.from("ss_documentos").select("tipo, numero, estado")
          .eq("matricula", matricula).eq("estado", "aprobado");
        const aprobado = (t: string) => (pasos || []).some((d) => d.tipo === t);
        const listo = destino === "carta_presentacion" ? aprobado("oficio_solicitud") && !aprobado("carta_presentacion")
          : aprobado("carta_liberacion_inst") && !aprobado("carta_liberacion");
        if (!listo) {
          return resp({ error: destino === "carta_presentacion"
            ? "La Carta de Presentación se sube cuando el Oficio de Solicitud ya está aprobado."
            : "La Carta de Liberación del CBTA se sube cuando la Carta de Liberación de la institución ya está aprobada." }, 400);
        }
        const ruta = `${matricula}/${destino}_${sello}.pdf`;
        await alPortal({ accion: "guardar", ruta, b64 });
        const ahora = new Date().toISOString();
        const { error } = await admin.from("ss_documentos").insert({
          matricula, tipo: destino, numero: 0, ruta, archivo_nombre: nombre,
          subido_por: "vinculacion", subido_por_id: quien.user.id,
          estado: "aprobado", revisado_por: quien.user.id, revisado_en: ahora,
        });
        if (error) { await alPortal({ accion: "borrar", rutas: [ruta] }).catch(() => {}); throw error; }
        const nombreDoc = destino === "carta_presentacion" ? "Carta de Presentación" : "Carta de Liberación";
        await admin.from("ss_notifs_alumno").insert({
          matricula, texto: `📄 Vinculación te envió tu ${nombreDoc}. Descárgala en Servicio Social.`,
        });
        return resp({ ok: true });
      }
      return resp({ error: "Destino no reconocido." }, 400);
    }

    // ---------------- ABRIR ----------------
    if (accion === "url") {
      const ruta = String(cuerpo.ruta || "");
      if (!ruta || ruta.includes("..")) return resp({ error: "Ruta no válida." }, 400);
      const j = await alPortal({ accion: "url", ruta });
      return resp({ url: j.url });
    }

    // ---------------- BORRAR ----------------
    if (accion === "borrar") {
      const rutas = (Array.isArray(cuerpo.rutas) ? cuerpo.rutas : []).map(String)
        .filter((r: string) => r && !r.includes(".."));
      if (!rutas.length) return resp({ ok: true, borrados: 0 });
      const j = await alPortal({ accion: "borrar", rutas });
      return resp({ ok: true, borrados: j.borrados ?? rutas.length });
    }

    return resp({ error: "Acción no reconocida." }, 400);
  } catch (e) {
    return resp({ error: (e as Error).message || "Error inesperado." }, 500);
  }
});
