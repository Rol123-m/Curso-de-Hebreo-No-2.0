import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const html = read("index.html");
const app = read("app.js");
const portal = read("student-portal-hebreo.js");
const client = read("supabase-client.js");
const loginFunction = read("backend/supabase/functions/login-by-username/index.ts");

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
assert.match(client, /sb-zczssstnolqlcrdbgpzr-hebreo-2-auth-token/, "La sesión debe usar almacenamiento aislado de Hebreo.");
assert.doesNotMatch(client, /service_role|sb_secret_/i, "Nunca exponer claves secretas en el frontend.");

const loginForm = html.match(/<form id="vps-login-form">[\s\S]*?<\/form>/i)?.[0] ?? "";
assert.ok(loginForm, "No se encontró el formulario de acceso.");
assert.match(loginForm, /id="vps-username" type="text"/, "El acceso debe pedir nombre de usuario.");
assert.doesNotMatch(loginForm, /type="email"/i, "El acceso no debe pedir correo.");

assert.match(loginFunction, /username\.includes\("@"\)/, "El backend debe rechazar correos como identificador.");
assert.doesNotMatch(loginFunction, /isEmail|validEmail/, "El backend no debe aceptar inicio de sesión por correo.");

console.log("OK: recursos locales, sintaxis JS, aislamiento de Hebreo y acceso solo por usuario.");
