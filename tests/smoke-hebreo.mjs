import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const app = read("app.js");
const portal = read("student-portal-hebreo.js");
const client = read("supabase-client.js");
const loginFunction = read("backend/supabase/functions/login-by-username/index.ts");
const examFunction = read("backend/supabase/functions/course-exams/index.ts");

for (const [name, source] of [
  ["app.js", app],
  ["student-portal-hebreo.js", portal],
  ["supabase-client.js", client],
]) {
  new vm.Script(source, { filename: name });
}

for (const [, path] of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/gi)) {
  if (/^(?:https?:)?\/\//i.test(path) || path.startsWith("data:")) continue;
  const localPath = path.split("?")[0];
  assert.ok(existsSync(new URL(`../${localPath}`, import.meta.url)), `Falta el recurso local: ${localPath}`);
}

assert.match(portal, /08991c19-1ae5-4189-aab1-403c046df2ff/, "El portal debe estar ligado al curso de Hebreo.");
assert.match(app, /hebreo-biblico/, "El inicio de sesión debe comprobar la matrícula de Hebreo.");
assert.match(app, /auth\.getSession\(\)/, "El campus debe recuperar una sesión válida al recargar.");
assert.match(app, /async cargarUsuarioAutenticado\(user, db\)/, "El acceso y la restauración deben validar la misma identidad y matrícula.");
assert.match(app, /this\.__gpPortal\?\.destroy\(\)/, "Cerrar sesión debe detener los procesos del campus.");
assert.match(portal, /destroy\(\)\{if\(this\.poller\)/, "El portal debe liberar intervalos y suscripciones al salir.");
assert.match(client, /sb-zczssstnolqlcrdbgpzr-hebreo-2-auth-token/, "La sesión debe usar almacenamiento aislado de Hebreo.");
assert.doesNotMatch(client, /service_role|sb_secret_/i, "Nunca exponer claves secretas en el frontend.");

const loginForm = app.match(/<form id="vps-login-form">[\s\S]*?<\/form>/i)?.[0] ?? "";
assert.ok(loginForm, "No se encontró el formulario de acceso.");
assert.match(loginForm, /id="vps-username" type="text"/, "El acceso debe pedir nombre de usuario.");
assert.doesNotMatch(loginForm, /type="email"/i, "El acceso no debe pedir correo.");

assert.match(loginFunction, /username\.includes\("@"\)/, "El backend debe rechazar correos como identificador.");
assert.doesNotMatch(loginFunction, /isEmail|validEmail/, "El backend no debe aceptar inicio de sesión por correo.");

assert.ok(portal.indexOf("e.preventDefault();let db=await this.db()") > portal.indexOf("async submit(e){const form=e.target;"), "Los formularios deben cancelar el envío del navegador antes de esperar a Supabase.");
assert.match(portal, /autoSubmitted/, "La entrega automática del examen debe evitar dobles envíos.");
const styles = read("style.css");
assert.ok(styles.includes(".gp-brand-logo") && styles.includes("border-radius:50%!important"), "El logotipo del campus debe tener formato circular.");
assert.ok(portal.includes("async navigateResource(delta)"), "El modal debe permitir avanzar y retroceder entre recursos de una lección.");
assert.ok(portal.includes("data-resource-nav"), "El modal debe mostrar controles de navegación.");
assert.match(portal, /teacherLessonTools\(\)/, "La pestaña de unidades debe incluir las herramientas docentes.");
assert.match(portal, /teacherForumTool\(\)/, "La pestaña Foro debe incluir la creación de temas.");
assert.match(portal, /teacherExamTools\(\)/, "La pestaña Evaluaciones debe incluir la creación y preparación de pruebas.");
assert.match(portal, /teacherAnnouncementTool\(\)/, "La pestaña Avisos debe incluir la publicación de comunicados.");
assert.doesNotMatch(portal, /t\.push\(\['gestion'/, "No debe existir una pestaña general de gestión que duplique las herramientas.");

assert.match(examFunction, /SUBMISSION_GRACE_MS = 5000/, "La entrega cronometrada debe tolerar la latencia de red al agotarse el tiempo.");
assert.match(examFunction, /attempt\.status === "graded"/, "El servidor debe recuperar una calificación si el cliente perdió la respuesta.");
assert.match(examFunction, /savedGrade/, "La recuperación de una entrega debe consultar la nota ya guardada.");
assert.match(examFunction, /60000 \+ SUBMISSION_GRACE_MS/g, "El servidor debe aplicar el margen de entrega tanto al reanudar como al entregar.");
assert.ok(html.includes("app.js?v=20261211-hebreo-pro-3"), "El HTML debe cargar el app.js actualizado.");
assert.ok(html.includes("student-portal-hebreo.js?v=20261211-hebreo-logo-modal-2"), "El HTML debe cargar el portal actualizado.");
console.log("OK: recursos locales, sintaxis JS, sesión persistente, aislamiento del curso, formularios y exámenes cronometrados.");
