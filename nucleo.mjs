// Motor de SIGMA: lee RSS, reconoce país y tema, junta las notas que cuentan lo mismo y arma la edición del día.
// Es el mismo código en el recolector (Node, todas las fuentes) y adentro de la página (solo las fuentes «directa»,
// que dejan leer su RSS desde el navegador). Por eso no usa nada propio de Node.
// No usa IA ni claves: todo sale de palabras clave y de cuántos medios cuentan cada historia.
export function crearNucleo({ fuentes: F, mundo, soloDirectas = false, log = () => {} }) {
const EN_NODE = typeof window === 'undefined';
const HORA = 36e5, DIA = 864e5;

// ───────── Texto ─────────
const sinTildes = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', hellip: '…', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', iquest: '¿', iexcl: '¡' };
const entidades = s => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (m, e) => { try { return e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m; } catch { return m; } });
const sinCdata = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
const limpio = s => entidades(sinCdata(entidades(sinCdata(String(s || '')))).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const recortar = (s, n = 38) => { const w = s.split(' '); return w.length <= n ? s : w.slice(0, n).join(' ').replace(/[,;:.]?$/, '…'); };
const VACIAS = new Set(('para sobre entre desde hasta contra durante segun tras ante bajo como cuando donde porque aunque mientras tambien ademas luego antes despues este esta estos estas ese esa esos esas aquel cual cuales quien quienes cuyo todo todos toda todas otro otra otros otras mismo misma mucho muchos poco pocos cada solo sola sera seran fue fueron estan estaba hace hacia tiene tienen habia haber hoy ayer manana nuevo nueva nuevos nuevas primer primera dice dijo ultimo ultima ultimos ultimas vivo '
  + 'anuncia anuncio anunciaron intencion revela revelan revelo confirma confirman confirmo advierte advirtio asegura aseguro pide pidio busca buscan buscara podria podrian puede pueden debe deben debio anula anulo claves clave detalles video fotos mira millones ciento ' + 'with from that this have will what about after over says into their they been more than could would how why when who your ' + 'como pela pelo apos dans pour avec sont plus leur cette').split(/\s+/));
const palabrasDe = s => sinTildes(s).split(/[^a-z0-9ñ]+/).filter(w => w.length >= 4 && !VACIAS.has(w) && !/^\d+$/.test(w));
// Las siglas y palabras cortas importantes (FMI, ONU, IA) también cuentan para juntar notas
const raices = s => new Set([...palabrasDe(s).map(w => w.slice(0, 6)), ...(String(s).match(/\b[A-ZÁÉÍÓÚÑ]{2,3}\b/g) || []).map(w => sinTildes(w))]);
const hash = s => { let h = 5381, k = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; k = (k * 31) ^ c; } return (h >>> 0).toString(36) + (k >>> 0).toString(36); };
const FBA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaBA = d => FBA.format(d instanceof Date ? d : new Date(d));
const sumarDias = (dia, n) => new Date(Date.parse(dia + 'T12:00:00Z') + n * DIA).toISOString().slice(0, 10);
const inicioBA = dia => Date.parse(dia + 'T00:00:00-03:00'); // la Argentina no cambia la hora

// ───────── Fuentes ─────────
const vale = m => m && typeof m === 'object' && m.u && (!soloDirectas || m.directa);
const seccion = n => n.replace(/\s*\([^)]*\)$/, ''); // «El País (Cultura)» es El País
const FUENTES = [];
for (const [pais, d] of Object.entries(F.paises)) for (const [mi, m] of Object.entries(d.medios)) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, p: pais, i: d.idioma });
for (const m of F.internacionales) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, i: m.idioma });
for (const m of F.mas) if (vale(m)) FUENTES.push({ n: seccion(m.n), mk: seccion(m.n), u: m.u, p: m.pais, i: m.idioma });
for (const m of F.argentina) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, p: 'AR', i: 'es' });
for (const m of F.cultura) if (vale(m)) FUENTES.push({ n: seccion(m.n), mk: seccion(m.n), u: m.u, i: m.idioma, tema: 'Cultura' });
for (const m of F.innovacion) if (vale(m)) FUENTES.push({ n: seccion(m.n), mk: seccion(m.n), u: m.u, i: m.idioma, tema: 'Tecnología', tec: true });
for (const m of F.temas.neurociencia) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, i: m.idioma, tema: 'Neurociencia', larga: true });
for (const m of F.temas.cosmetologia) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, i: m.idioma, tema: 'Cosmetología', larga: true });
for (const m of F.temas.general) if (vale(m)) FUENTES.push({ n: m.n, mk: m.n, u: m.u, i: m.idioma, tema: 'Ciencia' });
if (!soloDirectas) for (const m of F.google) FUENTES.push({ n: 'Google Noticias', mk: '', u: urlGoogle(m), i: 'es', g: true, tema: m.tema || null, etiqueta: 'Google Noticias: ' + (m.tema || m.n) });
function urlGoogle(m) { const c = 'hl=es-419&gl=AR&ceid=AR:es-419'; return m.seccion ? `https://news.google.com/rss/headlines/section/topic/${m.seccion}?${c}` : m.q ? `https://news.google.com/rss/search?q=${encodeURIComponent(m.q)}&${c}` : `https://news.google.com/rss?${c}`; }

// Cada medio: país y mirada. Sirve también para los que llegan por Google Noticias.
const MEDIOS = new Map(), claveMedio = n => sinTildes(n).replace(/\.(com|net|org|info)(\.[a-z]{2})?$|\.(ar|es|cl|uy|mx|co)$/g, '').replace(/^(diario|el diario|revista)\s+(?=\S)/, '').replace(/[^a-z0-9]+/g, '');
for (const [p, d] of Object.entries(F.paises)) for (const [mi, m] of Object.entries(d.medios)) if (m?.n) MEDIOS.set(claveMedio(m.n), { n: m.n, p, mi });
for (const m of [...F.internacionales, ...F.mas]) { const n = seccion(m.n), k = claveMedio(n); if (!MEDIOS.has(k)) MEDIOS.set(k, { n, p: m.pais || 'int', mi: m.mirada && m.mirada !== 'internacional' ? m.mirada : '' }); }
for (const m of F.argentina) { const k = claveMedio(m.n); if (!MEDIOS.has(k)) MEDIOS.set(k, { n: m.n, p: 'AR', mi: '' }); }
for (const [k, m] of Object.entries(F.alias)) { const x = typeof m === 'string' ? MEDIOS.get(claveMedio(m)) : { n: m.n, p: m.p || 'int', mi: '' }; if (x) MEDIOS.set(claveMedio(k), x); }
const medio = n => MEDIOS.get(claveMedio(n)) || { n, p: '', mi: '' };

// ───────── Países ─────────
const PAISES = new Map();
for (const g of mundo.objects.paises.geometries) if (g.properties?.id) PAISES.set(g.properties.id, g.properties);
const EXTRA = {
  AR: 'argentino,argentina,argentinos,argentinas,milei,casa rosada,conicet,anses,indec,caputo,kicillof,bullrich,bcra', US: 'estados unidos,eeuu,ee.uu.,ee. uu.,estadounidense,estadounidenses,washington,casa blanca,trump,united states,white house,nueva york',
  BR: 'brasileño,brasileña,brasileños,lula,brasilia,brazil,brasil,bolsonaro', CL: 'chileno,chilena,chilenos,santiago de chile,kast', UY: 'uruguayo,uruguaya,montevideo,orsi', PY: 'paraguayo,paraguaya,asuncion',
  BO: 'boliviano,boliviana,la paz bolivia', PE: 'peruano,peruana,lima peru', CO: 'colombiano,colombiana,bogota,petro', VE: 'venezolano,venezolana,caracas,maduro', EC: 'ecuatoriano,ecuatoriana,quito,noboa',
  MX: 'mexicano,mexicana,mexicanos,sheinbaum,mexico', CU: 'cubano,cubana,la habana', CA: 'canadiense,ottawa,canada', GB: 'britanico,britanica,britanicos,londres,gran bretaña,inglaterra,escocia,uk', FR: 'frances,francesa,franceses,paris,macron,france',
  DE: 'aleman,alemana,alemanes,berlin,germany,allemagne,alemanha,merz', ES: 'español,española,españoles,madrid,spain,espagne,espanha,barcelona', IT: 'italiano,italiana,italianos,italy,italie,meloni', RU: 'ruso,rusa,rusos,rusas,moscu,kremlin,putin,russia,russie', UA: 'ucraniano,ucraniana,ucranianos,kiev,kyiv,zelenski,zelensky,ukraine,ucrania',
  CN: 'chino,chinos,pekin,beijing,xi jinping,china,chine', JP: 'japones,japonesa,tokio,japan,japon', KR: 'surcoreano,surcoreana,seul,corea del sur,south korea', KP: 'norcoreano,norcoreana,pyongyang,corea del norte,north korea', IN: 'nueva delhi,india,inde,modi',
  IL: 'israeli,israelies,netanyahu,tel aviv,israel', PS: 'palestino,palestina,palestinos,gaza,cisjordania,hamas,west bank', IR: 'irani,iranies,teheran,tehran,iran,ormuz', SY: 'sirio,damasco,syria,syrie', LB: 'libanes,libanesa,beirut,hezbola,hezbollah,lebanon,liban',
  SA: 'saudi,saudies,arabia saudita,riad,saudi arabia', TR: 'turco,turca,ankara,erdogan,turkey,turquie', EG: 'egipcio,egipcia,el cairo,egypt,egypte', VA: 'vaticano,vatican,papa leon', ZA: 'sudafricano,sudafricana,south africa', AU: 'australiano,australiana,australia,sidney', CD: 'congo,kinshasa', NG: 'nigeriano,nigeriana,abuya',
};
const QUITAR = new Set(['granada', 'georgia', 'chad', 'jersey', 'guernsey', 'niger', 'dominica', 'santa lucia', 'san marino', 'mali', 'jordan', 'san martin', 'san bartolome', 'santa elena', 'montserrat', 'mauricio', 'curazao']);
const PATRONES = [];
for (const [id, p] of PAISES) {
  const formas = new Set([sinTildes(p.n)]);
  for (const f of (EXTRA[id] || '').split(',')) if (f.trim()) formas.add(sinTildes(f.trim()));
  const l = [...formas].filter(f => !QUITAR.has(f)).map(f => f.replace(/[.]/g, '\\.').replace(/ /g, '\\s+'));
  if (l.length) PATRONES.push([id, new RegExp(`(?:^|[^a-z0-9ñ])(?:${l.join('|')})(?![a-z0-9ñ])`)]);
}
const detectarPaises = txt => { const t = sinTildes(txt), s = []; for (const [id, re] of PATRONES) if (re.test(t)) s.push(id); return s; };

// ───────── Temas ─────────
// 13 temas: los nueve de la primera versión y los siete del diario, sin repetir. «Conflictos» quedó adentro de Geopolítica.
const TEMAS = {
  'Geopolítica': 'guerra,explosion,asesinato selectivo,buques,bombarde,misil,ejercito,militar,tropas,ofensiva,alto el fuego,tregua,drones,rehen,terroris,invasion,ataque aereo,atentado,insurgen,milicia,otan,onu ,consejo de seguridad,geopolit,diplomac,diplomat,canciller,embajad,sancion,cumbre,g20,g7 ,brics,mercosur,union europea,tratado,frontera,soberania,malvinas,war ,military,troops,missile,airstrike,ceasefire,hostage,nato,sanction,treaty,diploma,guerre,frappe,otage,cessar-fogo,refem',
  'Política': 'eleccion,electoral,presidente,presidenta,gobierno,congreso,senado,senador,diputad,parlament,ministro,ministra,oposicion,votacion,ley ,leyes,decreto,partido politico,primer ministro,oficialismo,legislat,reforma,casa rosada,gobernador,intendente,jefe de gabinete,veto,coalicion,campana electoral,election,government,congress,senate,minister,lawmaker,white house,republican,democrat,eleicao,governo,deputad,gouvernement,ministre,assemblee,elysee,depute',
  'Economía': 'econom,inflacion,dolar,mercado,bolsa,acciones,pbi,deuda,fmi,banco central,tasa de,tasas,exporta,importacion,arancel,comercio,inversion,empleo,desempleo,salari,precios,petroleo,crudo,brent,cripto,bitcoin,presupuesto,impuesto,fiscal,inmobiliar,empresa,industria,rigi,jubilac,inflation,market,stocks,tariff,trade ,bank,interest rate,jobs,unemployment,wall street,investor,budget,juros,orcamento,marche,bourse,croissance,entreprise',
  'Educación': 'educacion,educativ,escuela,universidad,universitari,estudiante,docente,alumno,ciclo lectivo,colegio,aula,becas,school,education,universit,student,teacher,escola,educacao,estudante,ecole,etudiant,enseignant',
  'Ciencia': 'ciencia,cientific,investigador,astronom,espacial,nasa,telescopio,planeta,galaxia,descubr,fosil,arqueolog,genetic,genoma,fisica,quimica,biolog,conicet,especie,science,scientist,researcher,space ,physics,pesquisa,cientista,chercheur',
  'Tecnología': 'tecnologi,software,ciberataque,ciberseguridad,hacker,chips,semiconductor,nvidia,apple ,google,microsoft,meta ,tiktok,redes sociales,whatsapp,smartphone,celulares,plataforma digital,satelite,robot,startup,technology,cyber,data center,technologie',
  'Salud': 'salud,hospital,vacuna,virus,epidemia,pandemia,brote,enfermedad,medicos,medicament,oms ,cancer,dengue,gripe,ebola,sarampion,obesidad,diabetes,nutricion,health,vaccine,disease,outbreak,drug ,saude,doenca,vacina,sante,maladie,vaccin,hopital',
  'Ambiente': 'cambio climatico,climatic,ambiental,medio ambiente,incendio forestal,incendios,inundacion,sequia,terremoto,sismo,huracan,tormenta,temporal,emisiones,cop3,glaciar,contaminacion,biodiversidad,ola de calor,energia renovable,climate,flood,wildfire,earthquake,hurricane,storm,emissions,pollution,enchente,desmatamento,queimada,climat,inondation,seisme,tempete',
  'Sociedad': 'protesta,manifestacion,huelga,paro ,paro general,migrante,migracion,refugiad,violencia,crimen,derechos humanos,femicid,justicia,tribunal,juicio,condena,detenid,accidente,choque,presos,feriado,transporte,protest,strike,migrant,immigra,refugee,police,court,crime,shooting,rights,greve,policia,direitos,manifestation,droits',
  'Cultura': 'cultura,cultural,libro,libros,novela,escritor,escritora,poeta,poesia,literatur,museo,exposicion,teatro,opera ,orquesta,concierto,festival,bienal,patrimonio,arte ,artes ,artista,pintor,pintura,escultur,fotograf,cine ,cineasta,pelicula,documental,premio cervantes,feria del libro,biblioteca,arquitectur,danza,ballet,musica,musico,book,novel ,writer,poet,museum,exhibition,theater,theatre,orchestra,artist,painting,film ,architecture,livro,museu,livre,ecrivain,musee,cinema,peintre',
};
const PREF = Object.entries(TEMAS).map(([c, l]) => [c, l.split(',')]);
const RE_TEMA = {
  'Inteligencia artificial': /inteligencia artificial|artificial intelligence|intelligence artificielle|aprendizaje automatico|machine learning|deep learning|redes neuronales|modelos? de lenguaje|language models?|\bllms?\b|chatgpt|openai|anthropic|deepmind|deepseek|\bcopilot\b|chatbots?|sam altman|superinteligencia|superintelligence|\bagi\b|\bxai\b|\bgrok\b|ia generativa|generative ai|agentes de ia|ai agents?/,
  'Neurociencia': /neurocien|neurolog|neuron|neuroscien|cerebr|\bbrain|alzheimer|parkinson|demencia|dementia|deterioro cognitiv|cognitive|dopamin|sinap|synap|esclerosis multiple|epileps/,
  'Cosmetología': /cosmet|dermat|\bcuidado de la piel|\bla piel\b|\bskin ?care|\bskin\b|protector solar|sunscreen|filtro solar|\bacne\b|arrugas|wrinkle|colageno|collagen|retinol|niacinamida|niacinamide|hialuronic|hyaluronic/,
};
const LISTA_TEMAS = [...Object.keys(TEMAS), ...Object.keys(RE_TEMA)].sort((a, b) => a.localeCompare(b, 'es'));
// Afuera: deportes, farándula, servicios de consumo y las notas de cotización minuto a minuto (para eso está «Datos»).
const FUERA = /(^|[^a-z])(futbol|futbolista|partido de|gol|goles|goleo|goleada|river|trofeo de campeones|libertadores|copa argentina|copa sudamericana|champions|scaloni|torneo apertura|torneo clausura|mercado de pases|susana gimenez|wanda nara|tinelli|china suarez|stoessel|pettinato|icardi|chalamet|taylor swift|shakira|bad bunny|messi|boca juniors|river plate|seleccion argentina|mundial 2026|tenis|nba|nfl|mlb|formula 1|motogp|horoscopo|signos? del zodiaco|receta|famos[oa]s?|farandula|loteria|quiniela|quini 6|loto|telekino|reality|gran hermano|bake off|influencer|look de|asi vive|a que hora juega|donde ver|hot sale|black friday|descuentos?|ofertas de|dolar hoy|dolar blue|euro hoy|a cuanto (cotiza|cerro|opera)|pronostico del tiempo|clima hoy|como estara el tiempo|carta natal|tarot|numerologia|suenos con|football|soccer|premier league|futebol|celebrit(y|ies)|kardashian|recipes?|horoscope|los \d+ mejores|las \d+ mejores|cuanto cuesta|precio y donde|es feriado|feriado o dia no laborable|fin de semana (extra )?largo|declaran feriado|feriado oficial|descanso obligatorio|cuando cobro|calendario de pagos|como cobrar|wordle|crossword|best deals|gift guide|gifts for|regalos? de navidad|regalos para)([^a-z]|$)/;
const SECCION_FUERA = /\/(teleshow|espectaculos|deportes|deportivo|lifestyle|gente|show|fama|horoscopo|gastronomia|autos|turismo|moda|famosos|sport|sports|esportes|esporte|entretenimento|entertainment|celebrity|style|food|travel|games|puzzles|crosswords|que-paso|loterias|quinielas|recetas)\//;
const SECCION_MUNDO = /\/(el-mundo|mundo|internacional|internacionales|america|america-latina|estados-unidos|europa|world|international|monde)\//;
const MEDIO_FUERA = /^(ole|olecomar|tycsports|marca|mundodeportivo|as|ascom|espn|espndeportes|sport|bolavip|goal|goalcom|infobaedeportes|dobleamarilla|depor|elgrafico|tntsports|foxsports|claromusica|pronto|gente|caras|hola|lecturas|exitoina|teleshow|ciudadmagazine|paparazzi|mdzshow|primiciasya|gobiernode.*|gobierno|municipalidad.*|argentinagobar|youtube|facebook|instagram)$/;

function puntajes(titulo, copete, i, tema, tec, buscado) {
  const t = ' ' + sinTildes(titulo).replace(/[^a-z0-9ñ$-]+/g, ' ') + ' ', c = ' ' + sinTildes(copete).replace(/[^a-z0-9ñ$-]+/g, ' ') + ' ', r = {};
  for (const [k, l] of PREF) { let n = 0; for (const p of l) { if (t.includes(' ' + p)) n += 2; else if (c.includes(' ' + p)) n += 1; } if (n) r[k] = n; }
  const st = sinTildes(titulo), sc = sinTildes(copete), sigla = (i === 'en' ? /\bA\.?I\b/ : /\bIA\b/).test(titulo);
  for (const [k, re] of Object.entries(RE_TEMA)) { if (re.test(st) || (k === 'Inteligencia artificial' && sigla)) r[k] = (r[k] || 0) + (k === 'Inteligencia artificial' && !re.test(st) ? 4 : 7); else if ((tec || tema === k) && re.test(sc)) r[k] = (r[k] || 0) + 3; }
  // Las fuentes y búsquedas de un tema empujan hacia ese tema; las especializadas (neurociencia, cosmetología, cultura) lo deciden.
  if (tema && buscado) { if (r[tema]) r[tema] += 2; }
  else if (tema) { const esp = tema === 'Neurociencia' || tema === 'Cosmetología' ? (tec === false ? 9 : 0) : tema === 'Cultura' ? 6 : 2; if (esp) r[tema] = (r[tema] || 0) + esp; }
  return r;
}

// ───────── Lectura de RSS (RSS 2.0, RDF y Atom) ─────────
const campo = (x, t) => x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i'))?.[1] ?? '';
async function bajar(f, signal) {
  const tiempo = AbortSignal.timeout(EN_NODE ? 12000 : 15000), corte = signal && AbortSignal.any ? AbortSignal.any([signal, tiempo]) : signal || tiempo;
  // En el navegador no se manda ninguna cabecera propia: obligaría a una consulta previa que los medios no contestan.
  const r = await fetch(f.u, { signal: corte, ...(EN_NODE ? { headers: { 'user-agent': 'Mozilla/5.0 (compatible; lector RSS)' } } : {}) });
  if (!r.ok) throw new Error(String(r.status));
  const bytes = new Uint8Array(await r.arrayBuffer());
  const decl = (r.headers.get('content-type') || '').match(/charset=([\w-]+)/i)?.[1] || new TextDecoder('latin1').decode(bytes.slice(0, 200)).match(/encoding=["']([\w-]+)["']/i)?.[1] || 'utf-8';
  try { return new TextDecoder(decl).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
// Google Noticias en español a veces trae notas en otro idioma: se reconocen por sus palabras chicas.
const MARCAS = { fr: /(^|[\s'’])(le|des|du|et|dans|pour|une|aux|avec|est|qui|d)(?=[\s'’])/gi, en: /(^|\s)(the|of|and|for|with|to|in|is|on|by|from)(?=\s)/gi, pt: /(^|\s)(não|uma|do|dos|da|das|em|com|são|ao|na|no|os|pela|pelo)(?=\s)/gi };
const idioma = t => { for (const [k, re] of Object.entries(MARCAS)) if ((t.match(re) || []).length >= (k === 'pt' ? 3 : 2)) return k; return 'es'; };
const FRANCES = /(^|\s)(le|la|les|des|du|et|dans|pour|sur|une|sa|se|aux|avec)\s/gi;
const url = u => { u = entidades(String(u || '').trim()); if (u.includes('*https://')) u = u.slice(u.indexOf('*https://') + 1); try { const x = new URL(u.replace(/^http:\/\//, 'https://')); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };

const calmar = s => { const l = s.replace(/[^a-záéíóúñA-ZÁÉÍÓÚÑ]/g, ''), M = l.replace(/[^A-ZÁÉÍÓÚÑ]/g, ''); return l.length > 20 && M.length > l.length * .7 ? s.toLowerCase().replace(/^([^a-záéíóúñ]*)([a-záéíóúñ])/, (x, a, b) => a + b.toUpperCase()) : s; };
function item(f, { titulo, copete = '', u, m, ts, interes }) {
  titulo = calmar(titulo).replace(/^(en vivo|urgente|último momento)\s*[|:.-]\s*/i, ''); m = String(m || '').split(/\s+[-|–]\s+/)[0].slice(0, 40);
  if (!/[a-z]/i.test(m)) return null;
  const mm = medio(m), km = claveMedio(mm.n), st = sinTildes(titulo);
  if (!titulo || titulo.length < 18 || titulo[0] === '#' || titulo.split(' ').length < 4 || !u || MEDIO_FUERA.test(km) || SECCION_FUERA.test(u) || (!interes && FUERA.test(' ' + st.replace(/[^a-z0-9ñ]+/g, ' ') + ' '))) return null;
  if (sinTildes(copete).startsWith(st.slice(0, 60))) copete = ''; // copete que solo repite el título
  const i = f.g ? idioma(titulo) : f.i === 'en' && (titulo.match(FRANCES) || []).length >= 2 ? 'fr' : f.i;
  const enT = detectarPaises(titulo), enC = copete ? detectarPaises(copete) : [];
  const propio = (f.p || (f.g && mm.p !== 'int' ? mm.p : '')) || '', org = /(^|[^a-z])(union europea|bruselas|onu|otan|naciones unidas|european union|united nations)([^a-z]|$)/.test(st);
  const p = {}; for (const x of enT) p[x] = (p[x] || 0) + 2; for (const x of enC) p[x] = (p[x] || 0) + 1;
  const local = propio && !org && !SECCION_MUNDO.test(u) ? propio : '';
  return { t: titulo.slice(0, 220), c: recortar(copete), u, m: mm.n, mk: km, mi: mm.mi, mp: mm.p, i, ts, p, local, cat: puntajes(titulo, copete, i, f.tema, f.larga ? false : f.tec, f.g), raiz: raices(titulo), int: interes || '' };
}
function leerXML(f, xml) {
  const items = [], ahora = Date.now();
  for (const [x] of xml.matchAll(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi)) {
    let titulo = limpio(campo(x, 'title')), m = f.n;
    const ts = +new Date(limpio(campo(x, 'pubDate') || campo(x, 'dc:date') || campo(x, 'published') || campo(x, 'updated')));
    if (!titulo || !ts || ts > ahora + HORA) continue;
    const u = url(limpio(campo(x, 'link')) || x.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i)?.[1] || x.match(/<link[^>]*href="([^"]+)"/i)?.[1] || x.match(/<item[^>]*rdf:about="([^"]+)"/i)?.[1]);
    if (f.g) {
      m = limpio(campo(x, 'source')) || titulo.split(' - ').pop();
      const cola = ' - ' + m; if (titulo.endsWith(cola)) titulo = titulo.slice(0, -cola.length); else titulo = titulo.replace(/\s+-\s+[^-]{2,40}$/, '');
      titulo = titulo.replace(/\s+[|·]\s+[^|·]{2,40}$/, '');
      const it = item(f, { titulo, u, m, ts, interes: f.int }); if (!it) continue;
      // Las portadas de Google traen, en la descripción, otros medios que cuentan lo mismo
      const rel = [];
      if (!f.q) for (const [, h, tt, mm] of entidades(sinCdata(campo(x, 'description'))).matchAll(/<li><a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<font[^>]*>([\s\S]*?)<\/font>/gi)) { const r = item(f, { titulo: limpio(tt), u: url(h), m: limpio(mm), ts }); if (r && r.mk !== it.mk) rel.push(r); }
      if (rel.length) it.rel = rel;
      items.push(it);
    } else { const it = item(f, { titulo, copete: limpio(campo(x, 'description') || campo(x, 'summary')), u, m, ts, interes: f.int }); if (it) items.push(it); }
  }
  return items;
}
const cache = new Map();
async function leer(lista, { signal, vigencia = 10 * 6e4, aLaVez = 8 } = {}) {
  const res = new Array(lista.length); let i = 0, g = 0;
  const uno = async k => { const f = lista[k], c = cache.get(f.u); if (c && Date.now() - c.ts < vigencia) return c.items;
    let e; for (let n = 0; n < (EN_NODE ? 2 : 1); n++) try { const items = leerXML(f, await bajar(f, signal)); cache.set(f.u, { ts: Date.now(), items }); return items; } catch (x) { e = x; if (signal?.aborted) break; if (x?.message === '429') await new Promise(r => setTimeout(r, 2500 + Math.random() * 1500)); }
    throw e; };
  await Promise.all(Array.from({ length: Math.min(aLaVez, lista.length) }, async () => { while (i < lista.length) { const k = i++; while (lista[k].g && g >= 3) await new Promise(r => setTimeout(r, 120)); if (lista[k].g) g++; try { res[k] = await uno(k); } catch (e) { res[k] = null; log(`No respondió ${lista[k].etiqueta || lista[k].n}: ${e?.message || e}`); } if (lista[k].g) g--; } }));
  const vistas = new Set(), items = res.filter(Boolean).flat().filter(it => !vistas.has(it.u) && vistas.add(it.u));
  return { items, total: lista.length, ok: res.filter(Boolean).length, fallas: [...new Set(lista.filter((_, k) => !res[k]).map(f => f.etiqueta || f.n))] };
}

// ───────── Juntar las notas que cuentan lo mismo ─────────
// Cada palabra pesa según lo rara que es ese día: compartir «Mbappé» dice más que compartir «gobierno».
function agrupar(items, semillas = []) {
  const df = new Map(), sumar = r => { for (const w of r) df.set(w, (df.get(w) || 0) + 1); };
  for (const s of semillas) sumar(s.raiz); for (const it of items) sumar(it.raiz);
  const N = semillas.length + items.length + 2, peso = w => Math.log(N / (df.get(w) || 1)) / Math.log(N), total = r => { let s = 0; for (const w of r) s += peso(w); return s; };
  const grupos = [], indice = new Map();
  const alta = (raiz, i, ts, notas, id, mas) => { const g = { raiz, i, ts, notas, id, ...mas, tot: total(raiz) }, k = grupos.push(g) - 1; for (const w of raiz) if (df.get(w) < N * .12) (indice.get(w) || indice.set(w, []).get(w)).push(k); return g; };
  for (const s of semillas) alta(s.raiz, s.i, s.ts, s.notas, s.id, { extra: s.extra, pm: s.pm, mis: s.mis });
  for (const it of [...items].sort((a, b) => a.ts - b.ts)) {
    const ac = new Map(); for (const w of it.raiz) for (const k of indice.get(w) || []) { const x = ac.get(k) || [0, 0]; x[0] += peso(w); x[1]++; ac.set(k, x); }
    let mejor = null, max = 0; const tot = total(it.raiz);
    for (const [k, [s, n]] of ac) { const g = grupos[k]; if (g.i !== it.i || Math.abs(g.ts - it.ts) > 2 * DIA) continue; const sim = s / Math.min(tot, g.tot); if ((n >= 3 && sim >= .45 || n >= 2 && sim >= .74) && sim > max) { max = sim; mejor = g; } }
    const todas = it.rel ? [it, ...it.rel] : [it];
    if (mejor) mejor.notas.push(...todas); else alta(it.raiz, it.i, it.ts, todas);
  }
  const centro = g => { const n = new Map(), l = g.notas.filter(x => x.raiz); for (const x of l) for (const w of x.raiz) n.set(w, (n.get(w) || 0) + 1); return new Set([...n].filter(([, v]) => v >= Math.max(2, l.length * .3)).map(([w]) => w)); };
  const grandes = grupos.filter(g => g.notas.length >= 3).sort((a, b) => b.notas.length - a.notas.length), C = new Map(grandes.map(g => [g, centro(g)])), fuera = new Set();
  for (let i = 0; i < grandes.length; i++) { const a = grandes[i]; if (fuera.has(a)) continue;
    for (let j = i + 1; j < grandes.length; j++) { const b = grandes[j]; if (fuera.has(b) || a.i !== b.i || (a.id && b.id) || Math.abs(a.ts - b.ts) > 2 * DIA) continue;
      let s = 0, n = 0; for (const w of C.get(b)) if (C.get(a).has(w)) { s += peso(w); n++; }
      if (n >= 3 && s / Math.min(total(C.get(a)), total(C.get(b))) >= .5) { a.notas.push(...b.notas); a.id ||= b.id; a.extra = (a.extra || 0) + (b.extra || 0); fuera.add(b); } } }
  return grupos.filter(g => !fuera.has(g));
}

const ORDEN_MI = ['referencia', 'independiente', 'agencia', 'empresaria', 'humanista', 'izquierda', 'derecha', ''];
const LETRA = { izquierda: 'i', humanista: 'h', independiente: 'n', referencia: 'r', empresaria: 'e', derecha: 'd' }; // las seis miradas, en el orden de las barritas
const LOCALES = new Set(['Política', 'Economía', 'Sociedad', 'Educación', 'Ambiente']);
const esGoogle = u => u.startsWith('https://news.google.com/');
// De un grupo de notas a una historia: elige la nota principal, suma países y temas, y lista quién la cuenta.
function historia(g) {
  const porMedio = new Map();
  for (const n of g.notas) { const v = porMedio.get(n.mk); if (!v || (esGoogle(v.u) && !esGoogle(n.u)) || (!v.c && n.c)) porMedio.set(n.mk, n); }
  const notas = [...porMedio.values()], fr = new Map(); for (const n of notas) for (const w of n.raiz || []) fr.set(w, (fr.get(w) || 0) + 1);
  const central = n => { let s = 0; for (const w of n.raiz || []) s += (fr.get(w) - 1) / notas.length; return s / Math.sqrt((n.raiz?.size || 1) + 2); };
  const val = new Map(notas.map(n => [n, (n.fija ? 9 : 0) + central(n) * 2 + (n.c ? .45 : 0) + (esGoogle(n.u) ? 0 : .35) + (n.mi ? .2 : 0) - (/en vivo|minuto a minuto/i.test(n.t) ? .3 : 0)])), cab = [...notas].sort((a, b) => val.get(b) - val.get(a) || a.ts - b.ts)[0];
  const cat = {}, p = {}; let int = '';
  for (const n of notas) { for (const [k, v] of Object.entries(n.cat || {})) cat[k] = (cat[k] || 0) + v; for (const [k, v] of Object.entries(n.p || {})) p[k] = (p[k] || 0) + v; int ||= n.int || ''; }
  // Un tema vale por cuántas notas del grupo lo dicen: que una sola nombre la IA no hace que la historia sea de IA.
  if (notas.length > 2) for (const k of Object.keys(cat)) { const q = notas.filter(n => n.fija ? n.cat?.[k] : (n.cat?.[k] || 0) > 0).length, tot = notas.filter(n => n.fija || Object.keys(n.cat || {}).length).length || 1; cat[k] *= notas.some(n => n.fija && n.cat?.[k]) ? 1 : Math.min(1, q / tot / .34); }
  const cs = Object.entries(cat).sort((a, b) => b[1] - a[1]), cats = cs.filter(([, v], i) => !i || (v >= cs[0][1] * .6 && v >= 3 * Math.min(notas.length, 2))).slice(0, 3).map(([k]) => k);
  const ps = Object.entries(p).sort((a, b) => b[1] - a[1]), paises = ps.filter(([, v]) => v >= 2 && v * 3 >= ps[0][1]).map(([k]) => k);
  const pm = new Set(notas.map(n => n.mp).filter(Boolean));
  // Si solo la cuentan medios de un país y es un tema de política, economía o sociedad, pasa ahí aunque el título no lo nombre.
  const loc = new Set(notas.map(n => n.local).filter(Boolean));
  if (pm.size === 1 && loc.size === 1 && LOCALES.has(cats[0]) && !paises.includes([...loc][0])) paises.unshift([...loc][0]);
  const extra = g.extra || 0, mis = [...new Set([...(g.mis || ''), ...notas.map(n => LETRA[n.mi]).filter(Boolean)])].join(''), ts = Math.max(...notas.map(n => n.ts));
  return { id: g.id || hash(cab.u), t: cab.t, c: cab.c, u: cab.u, m: cab.m, mi: cab.mi || undefined, i: cab.i === 'es' ? undefined : cab.i, ts, cats, p: paises.slice(0, 4), nm: notas.length + extra, pm: Math.max(pm.size, g.pm || 0), mis: mis || undefined, int: int || undefined,
    cob: notas.filter(n => n !== cab).sort((a, b) => ORDEN_MI.indexOf(a.mi) - ORDEN_MI.indexOf(b.mi)).slice(0, 14).map(n => ({ m: n.m, u: n.u, ...(n.t !== cab.t ? { t: n.t } : {}), ...(n.mi ? { mi: n.mi } : {}) })) };
}
const nMedios = h => h.nm || 1 + h.cob.length;
const puntaje = (h, ahora) => nMedios(h) + .7 * Math.max(0, (h.pm || 1) - 1) + Math.max(0, 1 - (ahora - h.ts) / DIA) + (h.p.includes('AR') ? .4 : 0) + (h.int ? 2 : 0) + (h.i ? -.4 : 0) + (h.c ? .3 : 0);

// ───────── La edición de un día ─────────
const CUPO = { tema: 14, argentina: 34, interes: 20 };
function armarEdicion({ dia, items, previa = null, ahora = Date.now(), desde, hasta, rearmada = false, fuentes = null }) {
  desde ??= Math.max(inicioBA(sumarDias(dia, -1)), ahora - 30 * HORA); hasta ??= ahora + HORA;
  // Las especializadas publican poco: se les acepta hasta 7 días de antigüedad.
  const lento = h => h.cat?.['Neurociencia'] >= 9 || h.cat?.['Cosmetología'] >= 9;
  const enVentana = it => it.ts <= hasta && (it.ts >= desde || (!rearmada && lento(it) && it.ts >= desde - 6 * DIA));
  // Lo que ya estaba en la edición se conserva con su identificador, y las notas nuevas se le suman.
  const viejas = previa?.notas || [], urls = new Set(viejas.flatMap(n => [n.u, ...n.cob.map(c => c.u)]));
  const semillas = viejas.filter(n => n.ts >= desde || rearmada || n.cats.some(c => c === 'Neurociencia' || c === 'Cosmetología')).map(n => {
    const cat = Object.fromEntries(n.cats.map((c, i) => [c, 6 - i * 1.5])), p = Object.fromEntries(n.p.map((x, i) => [x, 4 - i * .5])), base = { i: n.i || 'es', ts: n.ts };
    return { id: n.id, raiz: raices(n.t), ...base, extra: Math.max(0, (n.nm || 0) - 1 - n.cob.length), pm: n.pm, mis: n.mis, notas: [{ ...base, t: n.t, c: n.c, u: n.u, m: n.m, mk: claveMedio(n.m), mi: n.mi || '', mp: medio(n.m).p, cat, p, int: n.int, fija: true }, ...n.cob.map(c => ({ ...base, t: c.t || n.t, c: '', u: c.u, m: c.m, mk: claveMedio(c.m), mi: c.mi || '', mp: medio(c.m).p, cat: {}, p: {} }))] };
  });
  const yaTit = new Set(viejas.map(n => sinTildes(n.t)));
  const nuevas = items.filter(it => enVentana(it) && !urls.has(it.u)), ids = new Set(viejas.map(n => n.id));
  let hs = agrupar(nuevas, semillas).map(historia).filter(h => h.cats.length || nMedios(h) >= 3).map(h => { if (!h.cats.length) h.cats = ['Sociedad']; h.s = Math.round(puntaje(h, ahora) * 10) / 10; return h; });
  // «Nueva»: no estaba en la edición anterior del mismo día
  if (previa && !rearmada) for (const h of hs) if (!ids.has(h.id) && !yaTit.has(sinTildes(h.t))) h.nv = 1;
  hs.sort((a, b) => b.s - a.s);
  const n = {}, otroIdioma = {}, quedan = [], vistos = new Set();
  for (const h of hs) {
    const k = h.int ? 'interes' : h.p[0] === 'AR' ? 'argentina' : h.cats[0], cupo = CUPO[k] || CUPO.tema, t = sinTildes(h.t);
    if (vistos.has(t) || (n[k] || 0) >= cupo) continue;
    if (h.i && (otroIdioma[k] || 0) >= (/Neuro|Cosmet|artificial/.test(k) ? 9 : 5)) continue;
    vistos.add(t); n[k] = (n[k] || 0) + 1; if (h.i) otroIdioma[k] = (otroIdioma[k] || 0) + 1; quedan.push(h);
  }
  return { dia, armada: ahora, ...(rearmada ? { rearmada: 1 } : {}), ...(fuentes ? { fuentes } : previa?.fuentes ? { fuentes: previa.fuentes } : {}), notas: quedan, ...portada(quedan), agenda: rearmada ? [] : agenda(items, dia, previa?.agenda) };
}
// Portada. «top»: las seis historias que cuentan más medios, de más países, con hasta dos por tema.
// «mas»: seis más, una por cada tema que no haya aparecido, para que la portada no sea monotemática.
function portada(notas) {
  const top = [], mas = [], cu = {}, l = [...notas].sort((a, b) => b.s - a.s), rz = new Map(l.map(h => [h, raices(h.t)]));
  const repite = h => [...top, ...mas].some(o => [...rz.get(h)].filter(w => rz.get(o).has(w)).length >= 3);
  for (const h of l) { const c = h.cats[0]; if (h.i || (cu[c] || 0) >= 2 || repite(h)) continue; cu[c] = (cu[c] || 0) + 1; top.push(h); if (top.length === 6) break; }
  const orden = ['Inteligencia artificial', 'Ciencia', 'Neurociencia', 'Cultura', 'Salud', 'Cosmetología', 'Tecnología', 'Educación', 'Ambiente', 'Economía', 'Geopolítica', 'Política', 'Sociedad'];
  for (const c of orden) { if (mas.length === 6) break; if (cu[c]) continue; const h = l.find(h => h.cats[0] === c && !h.i && !repite(h)) || l.find(h => h.cats[0] === c && !repite(h)); if (h) { mas.push(h); cu[c] = 1; } }
  for (const h of l) { if (mas.length >= 6) break; if (!top.includes(h) && !mas.includes(h) && !h.i && !repite(h)) mas.push(h); }
  return { top: top.map(h => h.id), mas: mas.map(h => h.id) };
}

// ───────── Agenda: fechas anunciadas en las notas ─────────
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'], SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const FUTURO = /\b(sera|seran|se vota|votara|votaran|se votara|tratara|trataran|debatira|sesion|cumbre|eleccion|elecciones|balotaje|paro|huelga|marcha|movilizacion|protesta|feriado|asueto|puente|vence|vencen|vencimiento|plazo|comienza|comienzan|comenzara|comenzaran|empieza|empezara|arranca|arrancara|inaugura|inaugurara|llega|llegara|llegaran|lanzara|lanza|audiencia|juicio|reunion|reunira|reuniran|viaja|viajara|visita|visitara|asume|asumira|asuncion|publicara|dara a conocer|daran a conocer|se conocera|licitacion|convoca|convocan|convoco|conferencia|congreso|foro|festival|eclipse|entra en vigencia|entrara|cobran|cobraran|pagan|pagara|investidura|debate|acto|cierra|cerrara|define|definira|presentara|presentaran|anunciara|declarara|declararan)\b/;
const NO_AGENDA = /se cumplen|aniversario|a \d+ anos|hace \d+ anos|cartelera|que ver|estrenos de|agenda cultural|planes para|escapada|efemerides|santoral|que se celebra|calendario de pagos? completo|noticias de hoy|las noticias del|feriado|asueto|quienes cobran|\bbecas?\b|\bbono\b|que letras cobran|locales pueden abrir|como comprobar|que dia cae|resumen de noticias|muri[oe]/;
const semanaDe = dia => new Date(dia + 'T12:00:00Z').getUTCDay();
function fechaEn(txt, pub, titulo) {
  const t = ' ' + sinTildes(txt).replace(/\s+/g, ' ') + ' '; let m;
  if (m = t.match(/\b(\d{1,2})(?:º|°)? de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep?tiembre|octubre|noviembre|diciembre)(?: (?:de|del) (\d{4}))?/)) {
    const me = MESES.indexOf(m[2].replace('setiembre', 'septiembre')), d = +m[1], y = +pub.slice(0, 4), f = a => `${a}-${String(me + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (d < 1 || d > 31) return null; if (m[3]) return { f: f(m[3]), pr: 'dia', firme: true };
    return { f: [y - 1, y, y + 1].map(f).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(pub)) - Math.abs(Date.parse(b) - Date.parse(pub)))[0], pr: 'dia', firme: true };
  }
  if (/\bpasado manana\b/.test(t)) return { f: sumarDias(pub, 2), pr: 'dia' };
  if (/\bmanana\b/.test(t) && !/(esta|la|cada|por la|de la|a la|toda la|una|dia de|media) manana|manana (del|de hoy)|mananas/.test(t)) return { f: sumarDias(pub, 1), pr: 'dia' };
  if (m = t.match(/\b(este|el proximo|proximo) (domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/)) { let n = (SEMANA.indexOf(m[2]) - semanaDe(pub) + 7) % 7; if (!n && m[1] !== 'este') n = 7; return { f: sumarDias(pub, n), pr: 'dia' }; }
  if (/\b(la semana que viene|la proxima semana|la semana proxima)\b/.test(t)) { const n = (1 - semanaDe(pub) + 7) % 7 || 7; return { f: sumarDias(pub, n), pr: 'semana' }; }
  if (titulo && (m = t.match(/\bel (domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/)) && FUTURO.test(t) && !/\b(paso|fue|murio|ocurrio|dejo|anoche)\b/.test(t)) return { f: sumarDias(pub, (SEMANA.indexOf(m[1]) - semanaDe(pub) + 7) % 7 || 7), pr: 'dia' };
  return null;
}
function agenda(items, hoy, previa = []) {
  const max = sumarDias(hoy, 8), l = [];
  for (const it of items) {
    if (it.i !== 'es' || it.ts < Date.parse(hoy) - 4 * DIA) continue;
    const st = sinTildes(it.t); if (NO_AGENDA.test(st)) continue;
    const pub = diaBA(it.ts), f = fechaEn(it.t, pub, true) || (it.c && fechaEn(it.c, pub, false)); if (!f || f.f <= hoy || f.f > max) continue;
    if (!FUTURO.test(' ' + st + ' ')) continue;
    l.push({ ...it, f });
  }
  const porDia = {}; for (const it of l) (porDia[it.f.f + (it.f.pr === 'semana' ? 's' : '')] ||= []).push(it);
  const evs = [];
  for (const g of Object.values(porDia)) for (const x of agrupar(g)) { const h = historia(x), f = x.notas.find(n => n.f)?.f; if (!f || !(h.cats.length || h.p.includes('AR') || h.cob.length)) continue;
    evs.push({ id: 'ev-' + h.id, t: h.t, f: f.f, ...(f.pr === 'semana' ? { sem: 1 } : {}), p: h.p, cats: h.cats.length ? h.cats : ['Sociedad'], u: h.u, m: h.m, ts: h.ts, cob: h.cob.slice(0, 8), s: h.cob.length + (h.p.includes('AR') ? 1 : 0) + (f.firme ? .5 : 0) }); }
  const us = new Set(evs.flatMap(e => [e.u, ...e.cob.map(c => c.u)]));
  for (const e of previa || []) if (e.f > hoy && !us.has(e.u) && !NO_AGENDA.test(sinTildes(e.t))) evs.push(e);
  // La misma cosa anunciada con títulos distintos para el mismo día queda una sola vez
  const n = {}, out = [];
  for (const e of evs.sort((a, b) => b.s - a.s)) { const r = raices(e.t); if (out.some(o => o.f === e.f && [...r].filter(w => o._r.has(w)).length >= 2) || (n[e.f] || 0) >= 10 || out.length >= 45) continue; n[e.f] = (n[e.f] || 0) + 1; out.push({ ...e, _r: r }); }
  return out.map(({ _r, ...e }) => e).sort((a, b) => a.f.localeCompare(b.f) || b.s - a.s);
}

// ───────── Bloques ─────────
const BLOQUES = {
  g20: t => /\bg-?20\b|grupo de los (20|veinte)/.test(t), g7: t => /\bg-?7\b|grupo de los (7|siete)/.test(t), brics: t => /\bbrics\b/.test(t),
  onu: t => /consejo de seguridad|security council|conselho de seguranca|conseil de securite|naciones unidas|united nations|nacoes unidas|nations unies|\bonu\b|guterres/.test(t),
  otan: t => /\botan\b|\bnato\b/.test(t), mercosur: t => /mercosu[rl]/.test(t),
  ue: (t, i) => /union europea|european union|uniao europeia|union europeenne|comision europea|european commission|comissao europeia|bruselas|brussels|bruxelas|bruxelles|\bue\b/.test(t) || (i === 'en' && /\beu\b/.test(t)),
  oea: t => /\boea\b|organizacion de (los )?estados americanos|organization of american states/.test(t),
};
const nombraBloque = (k, h) => BLOQUES[k](sinTildes(h.t), h.i) ? 2 : BLOQUES[k](sinTildes(h.t + '. ' + (h.c || '')), h.i) ? 1 : 0;

return { FUENTES, TEMAS: LISTA_TEMAS, PAISES, leer, item, leerXML, armarEdicion, portada, agrupar, historia, agenda, fechaEn, nombraBloque, urlGoogle, diaBA, sumarDias, inicioBA, sinTildes, palabrasDe, raices, hash, medio, puntajes, nMedios };
}
