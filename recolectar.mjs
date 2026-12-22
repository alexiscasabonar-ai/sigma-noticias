// Recolector de SIGMA: baja las noticias de todas las fuentes, arma la edición de hoy y completa los días que falten.
//   node recolectar.mjs                      la edición de hoy, más los días que falten de la última semana
//   node recolectar.mjs --desde 2026-12-01   también rearma los días que falten desde esa fecha
//   node recolectar.mjs --fecha 2026-12-10   (re)arma un solo día
//   node recolectar.mjs --solo-hoy           no completa días anteriores
//   node recolectar.mjs --nube               para el robot de GitHub: no arma SIGMA.html, deja listo datos/indice.json
// No usa claves ni servicios pagos. Al terminar arma SIGMA.html.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { crearNucleo } from './nucleo.mjs';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), DATOS = path.join(AQUI, 'datos');
const lee = f => JSON.parse(fs.readFileSync(path.join(AQUI, f), 'utf8')), archivo = dia => path.join(DATOS, dia + '.json');
const arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] || ''; }, hay = n => process.argv.includes('--' + n);
const esDia = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
fs.mkdirSync(DATOS, { recursive: true });
const F = lee('fuentes.json'), N = crearNucleo({ fuentes: F, mundo: lee('pagina/mundo.json'), log: t => console.log('  ' + t) });
const hoy = N.diaBA(new Date()), google = (q, extra = {}) => ({ n: 'Google Noticias', mk: '', u: N.urlGoogle({ q }), i: 'es', g: true, etiqueta: 'Google Noticias: ' + q.slice(0, 40), ...extra });
// Se escribe en un archivo aparte y después se renombra: si se corta a la mitad, la edición anterior queda sana.
const guardar = (f, d) => { fs.writeFileSync(f + '.tmp', JSON.stringify(d)); fs.renameSync(f + '.tmp', f); };
const previa = dia => { try { return JSON.parse(fs.readFileSync(archivo(dia), 'utf8')); } catch { return null; } };

async function edicionDeHoy() {
  console.log(`Edición de hoy, ${hoy}`);
  const r = await N.leer([...N.FUENTES, ...F.agenda.map(q => google(q, { etiqueta: 'Google Noticias: agenda' }))]);
  if (!r.items.length) { console.log('  No se pudo leer ninguna fuente. ¿Hay internet? Queda la edición anterior.'); return false; }
  const ant = previa(hoy), e = N.armarEdicion({ dia: hoy, items: r.items, previa: ant?.rearmada ? null : ant, fuentes: { ok: r.ok, total: r.total, fallaron: r.fallas } });
  guardar(archivo(hoy), e);
  console.log(`  ${e.notas.length} historias, ${e.notas.filter(n => n.nv).length} nuevas, ${e.agenda.length} fechas en agenda. Respondieron ${r.ok} de ${r.total} fuentes.`);
  return true;
}
// Un día pasado se rearma con el buscador de Google Noticias, que acepta fechas. No tiene copetes ni agenda.
async function rearmar(dia) {
  const sig = N.sumarDias(dia, 1), r = await N.leer(F.pasados.map(q => google(`${q} after:${dia} before:${sig}`)), { vigencia: 0 });
  const desde = N.inicioBA(dia), hasta = N.inicioBA(sig) - 1;
  if (r.items.filter(i => i.ts >= desde && i.ts <= hasta).length < 20) { console.log(`  ${dia}: no hubo resultados suficientes, queda para la próxima.`); return; }
  const e = N.armarEdicion({ dia, items: r.items, ahora: hasta, desde, hasta, rearmada: true, fuentes: { ok: r.ok, total: r.total, fallaron: r.fallas } });
  guardar(archivo(dia), e); console.log(`  ${dia}: ${e.notas.length} historias (rearmada).`);
}
async function monedas() {
  try {
    const u = 'https://api.bcra.gob.ar/estadisticascambiarias/v1.0/Cotizaciones', pedir = async q => { const r = await fetch(u + q, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(r.status); return (await r.json()).results; };
    const h = await pedir(''); let a = null;
    for (let n = 1; n <= 6 && !a; n++) { const x = await pedir('?fecha=' + N.sumarDias(h.fecha, -n)); if (x?.detalle?.length) a = x; }
    guardar(path.join(DATOS, 'monedas.json'), { h, a, ts: Date.now() }); console.log(`  Monedas del BCRA al ${h.fecha}.`);
  } catch (e) { console.log('  El BCRA no respondió: ' + e.message); }
}

// Lo que baja la página: qué días hay y cuándo se armó cada uno. Se guardan 45 días.
function indice() {
  const l = fs.readdirSync(DATOS).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().reverse(); for (const f of l.splice(45)) fs.unlinkSync(path.join(DATOS, f));
  guardar(path.join(DATOS, 'indice.json'), { v: 1, armada: Date.now(), dias: l.map(f => { const e = JSON.parse(fs.readFileSync(path.join(DATOS, f), 'utf8')); return [e.dia, e.armada]; }) }); return `Índice con ${l.length} días.`;
}

const t0 = Date.now(), una = arg('fecha'), nube = hay('nube');
if (una !== null) { if (!esDia(una) || una > hoy) { console.error('Escribí la fecha así: --fecha 2026-12-10'); process.exit(1); } if (una !== hoy) await rearmar(una); else await edicionDeHoy(); }
else {
  const [bien] = await Promise.all([edicionDeHoy(), nube ? null : monedas()]);
  if (nube && !bien) process.exit(1); // el robot no publica nada y queda la edición anterior
  if (!hay('solo-hoy')) {
    const d = arg('desde'); if (d !== null && !esDia(d)) { console.error('Escribí la fecha así: --desde 2026-12-01'); process.exit(1); }
    const faltan = []; for (let x = N.sumarDias(hoy, -1), fin = d || N.sumarDias(hoy, -7); x >= fin; x = N.sumarDias(x, -1)) if (!fs.existsSync(archivo(x))) faltan.push(x);
    if (faltan.length) { console.log(`Días que faltan: ${faltan.length}`); for (const x of faltan) await rearmar(x); }
  }
}
console.log(nube ? indice() : (await import('./armar.mjs')).armar()); console.log(`Listo en ${Math.round((Date.now() - t0) / 1000)} segundos.`);
