/* Cronograma de visitas — Agrícola Guapa · No necesitas editar este archivo. */

const $ = s => document.querySelector(s);
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio',
               'agosto','septiembre','octubre','noviembre','diciembre'];

let MODO = 'demo', fb = null, usuario = null;
let ajustes = {}, marcas = {}, visitas = [];

const pad = n => String(n).padStart(2,'0');
const hoy = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const hoyISO = () => { const d = hoy(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const dias = iso => Math.round((new Date(iso+'T00:00:00') - hoy()) / 86400000);
const fecha = iso => iso ? iso.split('-').reverse().join('/') : '';
const mesDe = iso => { const [a,m] = iso.split('-'); return `${MESES[+m-1]} ${a}`; };
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ciudad = c => (PUNTOS.find(p => p.codigo === c) || {}).ciudad || '';
const tipoDe = id => TIPOS.find(t => t.id === id) || {};

function estado(v){
  if (v.hecha) return 'hecha';
  return dias(v.fechaProg) < -3 ? 'vencida' : 'pendiente';
}
const NOMBRE = { hecha:'Hecha', pendiente:'Pendiente', vencida:'Vencida' };

/* Suma meses respetando el día; si el mes no tiene ese día, usa el último. */
function sumarMeses(inicio, meses){
  const [a,m,d] = inicio.split('-').map(Number);
  const total = (a*12 + (m-1)) + meses;
  const anio = Math.floor(total/12), mes = (total%12)+1;
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${anio}-${pad(mes)}-${pad(Math.min(d, ultimo))}`;
}

/* ---------- almacenamiento ---------- */
const local = {
  leer(k,d){ try{ const v=localStorage.getItem('cv_'+k); return v?JSON.parse(v):d; }catch{ return (this.m||={})[k] ?? d; } },
  esc(k,v){ try{ localStorage.setItem('cv_'+k, JSON.stringify(v)); }catch{ (this.m||={})[k]=v; } }
};

function ajustesPorDefecto(){
  return Object.fromEntries(TIPOS.map(t =>
    [t.id, { empresa:t.empresa||'', inicio:t.inicio, cada:t.cada, cantidad:t.cantidad }]));
}

async function cargar(){
  if (MODO === 'demo'){
    ajustes = local.leer('ajustes', ajustesPorDefecto());
    marcas  = local.leer('marcas', {});
  } else {
    const cfg = await fb.fs.getDoc(fb.fs.doc(fb.db,'config','ajustes'));
    ajustes = cfg.exists() ? cfg.data() : ajustesPorDefecto();
    const snap = await fb.fs.getDocs(fb.fs.collection(fb.db,'marcas'));
    marcas = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
  }
  // completa tipos nuevos que aún no estén en los ajustes guardados
  for (const t of TIPOS) ajustes[t.id] ||= { empresa:t.empresa||'', inicio:t.inicio, cada:t.cada, cantidad:t.cantidad };
  construir();
}

async function guardarAjustes(){
  if (MODO === 'demo') return local.esc('ajustes', ajustes);
  await fb.fs.setDoc(fb.fs.doc(fb.db,'config','ajustes'), ajustes);
}

async function guardarMarca(id, dato){
  if (dato) marcas[id] = dato; else delete marcas[id];
  if (MODO === 'demo') return local.esc('marcas', marcas);
  const ref = fb.fs.doc(fb.db,'marcas',id);
  if (dato) await fb.fs.setDoc(ref, dato); else await fb.fs.deleteDoc(ref);
}

/* ---------- construir el cronograma ---------- */
function construir(){
  visitas = [];
  for (const t of TIPOS){
    const a = ajustes[t.id];
    for (let n = 1; n <= (a.cantidad || 0); n++){
      const fechaProg = sumarMeses(a.inicio, a.cada * (n - 1));
      for (const p of PUNTOS){
        const id = `${t.id}-${p.codigo}-${pad(n)}`;
        const m = marcas[id] || {};
        visitas.push({
          id, tipo:t.id, pdv:p.codigo, n, fechaProg,
          empresa: m.empresa || a.empresa || '',
          hecha: m.hecha || null, nota: m.nota || '', por: m.por || null
        });
      }
    }
  }
  visitas.sort((x,y) => x.fechaProg.localeCompare(y.fechaProg)
    || TIPOS.findIndex(t=>t.id===x.tipo) - TIPOS.findIndex(t=>t.id===y.tipo)
    || PUNTOS.findIndex(p=>p.codigo===x.pdv) - PUNTOS.findIndex(p=>p.codigo===y.pdv));
}

/* ---------- pintar ---------- */
function pintar(){
  const ft = $('#f-tipo').value, fp = $('#f-pdv').value, soloPend = $('#f-pend').checked;
  const visibles = visitas.filter(v =>
    (!ft || v.tipo === ft) && (!fp || v.pdv === fp) && (!soloPend || !v.hecha));

  // resumen por tipo
  $('#resumen').innerHTML = TIPOS.map(t => {
    const a = ajustes[t.id];
    const vs = visitas.filter(v => v.tipo === t.id && (!fp || v.pdv === fp));
    const hechas = vs.filter(v => v.hecha).length;
    const cada = a.cada === 1 ? 'mensual' : a.cada === 3 ? 'trimestral'
               : a.cada === 6 ? 'semestral' : a.cada === 12 ? 'anual' : `cada ${a.cada} meses`;
    const cuantos = fp ? '' : ` en ${PUNTOS.length} puntos`;
    return `<div class="tarjeta">
      <span class="tipo ${t.color}">${esc(t.nombre)}</span>
      <p class="empresa">${a.empresa ? esc(a.empresa) : '<em>empresa sin definir</em>'}</p>
      <p class="meta">${cada} · desde el ${fecha(a.inicio)} · ${a.cantidad} visitas${cuantos}</p>
      <p class="meta"><strong>${hechas}</strong> de ${vs.length} hechas</p>
    </div>`;
  }).join('');

  if (!visibles.length){ $('#lista').innerHTML = `<p class="vacio">No hay visitas que mostrar.</p>`; return; }

  const grupos = {};
  visibles.forEach(v => (grupos[v.fechaProg.slice(0,7)] ||= []).push(v));

  $('#lista').innerHTML = Object.entries(grupos).map(([per, vs]) => `
    <section class="mes">
      <h2>${mesDe(per+'-01')}</h2>
      ${vs.map(v => {
        const e = estado(v), t = tipoDe(v.tipo), d = dias(v.fechaProg);
        const detalle = v.hecha
          ? `Hecha el ${fecha(v.hecha)}`
          : `${fecha(v.fechaProg)} · ${d < 0 ? `hace ${Math.abs(d)} día(s)` : d === 0 ? 'hoy' : `en ${d} día(s)`}`;
        return `<div class="fila ${e}">
          <span class="tipo ${t.color}">${esc(t.nombre)}</span>
          <span class="punto"><strong>${esc(v.pdv)}</strong> ${esc(ciudad(v.pdv))}</span>
          <span class="detalle">${detalle}${v.empresa ? ` · ${esc(v.empresa)}` : ''}</span>
          <span class="chip ${e}">${NOMBRE[e]}</span>
          <button class="btn ${v.hecha?'':'verde'}" data-id="${v.id}">${v.hecha ? 'Ver' : 'Marcar'}</button>
        </div>`;
      }).join('')}
    </section>`).join('');
}

/* ---------- ventanas ---------- */
let alGuardar = null, alQuitar = null;
const cerrar = () => { $('#modal-fondo').classList.remove('abierto'); alGuardar = alQuitar = null; };

function abrirModal(titulo, html, guardar, quitar){
  $('#modal-titulo').textContent = titulo;
  $('#modal-cuerpo').innerHTML = html;
  alGuardar = guardar; alQuitar = quitar;
  $('#modal-quitar').style.display = quitar ? '' : 'none';
  $('#modal-fondo').classList.add('abierto');
}

function abrirVisita(id){
  const v = visitas.find(x => x.id === id);
  if (!v) return;
  const t = tipoDe(v.tipo);
  abrirModal(`${t.nombre} · ${v.pdv}`, `
    <p class="nota" style="margin-bottom:16px">Visita ${v.n} · programada para el
      ${fecha(v.fechaProg)} en ${esc(ciudad(v.pdv))}.</p>
    <div class="campo">
      <label>Fecha en que se hizo</label>
      <input id="m-fecha" type="date" value="${v.hecha || hoyISO()}">
    </div>
    <div class="campo">
      <label>Empresa que la realizó</label>
      <input id="m-empresa" type="text" value="${esc(v.empresa)}">
      <p class="nota">Se completa con la empresa de Ajustes; cámbiala si fue otra.</p>
    </div>
    <div class="campo">
      <label>Nota (opcional)</label>
      <input id="m-nota" type="text" value="${esc(v.nota)}" placeholder="Número de acta, observación...">
    </div>`,
    async () => {
      await guardarMarca(v.id, {
        hecha: $('#m-fecha').value || hoyISO(),
        empresa: $('#m-empresa').value.trim(),
        nota: $('#m-nota').value.trim(),
        por: usuario.email
      });
      construir(); cerrar(); pintar();
    },
    v.hecha ? async () => { await guardarMarca(v.id, null); construir(); cerrar(); pintar(); } : null);
}

function abrirAjustes(){
  abrirModal('Ajustes del cronograma',
    TIPOS.map(t => {
      const a = ajustes[t.id];
      return `<div class="bloque">
        <span class="tipo ${t.color}">${esc(t.nombre)}</span>
        <div class="campo">
          <label>Empresa que hace las visitas</label>
          <input id="a-emp-${t.id}" type="text" value="${esc(a.empresa)}" placeholder="Nombre del proveedor">
        </div>
        <div class="fila2">
          <div class="campo">
            <label>Primera visita</label>
            <input id="a-ini-${t.id}" type="date" value="${a.inicio}">
          </div>
          <div class="campo">
            <label>Se repite</label>
            <select id="a-cada-${t.id}">
              ${[[1,'Cada mes'],[2,'Cada 2 meses'],[3,'Cada 3 meses'],[4,'Cada 4 meses'],
                 [6,'Cada 6 meses'],[12,'Cada año']]
                .map(([v,n]) => `<option value="${v}" ${a.cada===v?'selected':''}>${n}</option>`).join('')}
            </select>
          </div>
          <div class="campo">
            <label>Veces por punto</label>
            <input id="a-cant-${t.id}" type="number" min="1" max="60" value="${a.cantidad}">
          </div>
        </div>
      </div>`;
    }).join('') + `
    <p class="nota">Las fechas siguientes se calculan solas desde la primera.
      Lo que ya esté marcado como hecho no se pierde al cambiar estas fechas.</p>`,
    async () => {
      for (const t of TIPOS){
        ajustes[t.id] = {
          empresa:  $(`#a-emp-${t.id}`).value.trim(),
          inicio:   $(`#a-ini-${t.id}`).value || ajustes[t.id].inicio,
          cada:    +$(`#a-cada-${t.id}`).value,
          cantidad: Math.max(1, +$(`#a-cant-${t.id}`).value || 1)
        };
      }
      await guardarAjustes(); construir(); cerrar(); pintar();
    }, null);
}

/* ---------- exportar ---------- */
function exportar(){
  const filas = visitas.map(v => ({
    'Tipo': tipoDe(v.tipo).nombre, 'N°': v.n, 'Punto': v.pdv, 'Ciudad': ciudad(v.pdv),
    'Programada': v.fechaProg, 'Empresa': v.empresa,
    'Hecha': v.hecha || '', 'Estado': NOMBRE[estado(v)], 'Nota': v.nota
  }));
  const cols = Object.keys(filas[0]);
  const q = t => `"${String(t ?? '').replace(/"/g,'""')}"`;
  const csv = '﻿' + [cols.map(q).join(';'), ...filas.map(f => cols.map(c => q(f[c])).join(';'))].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.download = `Cronograma_visitas_${hoyISO()}.csv`;
  a.click();
}

/* ---------- arranque ---------- */
async function iniciar(){
  await cargar();

  $('#f-tipo').innerHTML = '<option value="">Todo</option>' +
    TIPOS.map(t => `<option value="${t.id}">${esc(t.nombre)}</option>`).join('');
  $('#f-pdv').innerHTML = '<option value="">Todos los puntos</option>' +
    PUNTOS.map(p => `<option value="${p.codigo}">${esc(p.codigo)} — ${esc(p.ciudad)}</option>`).join('');

  $('#login').style.display = 'none';
  $('#app').style.display = 'flex';
  if (MODO === 'demo') $('#banner-demo').style.display = 'block';

  $('#f-tipo').onchange = pintar;
  $('#f-pdv').onchange = pintar;
  $('#f-pend').onchange = pintar;
  $('#btn-exportar').onclick = exportar;
  $('#btn-ajustes').onclick = abrirAjustes;
  $('#modal-cerrar').onclick = cerrar;
  $('#modal-cancelar').onclick = cerrar;
  $('#modal-guardar').onclick = () => alGuardar && alGuardar();
  $('#modal-quitar').onclick = () => alQuitar && alQuitar();
  $('#modal-fondo').onclick = e => { if (e.target.id === 'modal-fondo') cerrar(); };
  $('#btn-salir').onclick = async () => { if (MODO==='firebase') await fb.auth.signOut(); location.reload(); };

  document.body.addEventListener('click', e => {
    const b = e.target.closest('[data-id]');
    if (b) abrirVisita(b.dataset.id);
  });

  pintar();
}

$('#btn-demo').onclick = async () => {
  MODO = 'demo';
  usuario = { email:'demostracion@guapa.com.co' };
  await iniciar();
};
$('#clave').addEventListener('keydown', e => { if (e.key === 'Enter') $('#btn-entrar').click(); });

/* ============================================================
   INSTALAR LA APLICACIÓN
   El aviso sale solo si todavía no está instalada.
   ============================================================ */

let promptInstalar = null;

const yaInstalada = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

function rechazadoHacePoco(){
  try {
    const t = +localStorage.getItem('cv_no_instalar');
    return t && (Date.now() - t) < 14 * 86400000;   // vuelve a preguntar a los 14 días
  } catch { return false; }
}

function mostrarAviso(modoIOS){
  if (yaInstalada() || rechazadoHacePoco()) return;
  if (modoIOS){
    $('#instalar-detalle').textContent =
      'Toca Compartir abajo y luego "Añadir a pantalla de inicio".';
    $('#instalar-si').style.display = 'none';
  }
  setTimeout(() => $('#instalar').classList.add('visible'), 1200);
}

function ocultarAviso(recordar){
  $('#instalar').classList.remove('visible');
  if (recordar){ try { localStorage.setItem('cv_no_instalar', Date.now()); } catch {} }
}

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  promptInstalar = e;
  mostrarAviso(false);
});

window.addEventListener('appinstalled', () => ocultarAviso(false));

$('#instalar-si').onclick = async () => {
  if (!promptInstalar) return ocultarAviso(false);
  $('#instalar').classList.remove('visible');
  promptInstalar.prompt();
  await promptInstalar.userChoice;
  promptInstalar = null;
};

$('#instalar-no').onclick = () => ocultarAviso(true);

// En iPhone y iPad no existe el aviso automático: se muestran las instrucciones.
if (esIOS() && !yaInstalada()) mostrarAviso(true);

// El service worker es lo que permite instalar la aplicación.
if ('serviceWorker' in navigator){
  window.addEventListener('load', () =>
    navigator.serviceWorker.register('sw.js').catch(() => {}));
}

/* ============================================================ */

if (FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId){
  const [{initializeApp}, auth, fs] = await Promise.all([
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
    import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  fb = { auth: auth.getAuth(app), db: fs.getFirestore(app), fs };
  MODO = 'firebase';

  auth.onAuthStateChanged(fb.auth, async u => {
    if (!u) return;
    usuario = { email: u.email };
    await iniciar();
  });

  const MENSAJES = {
    'auth/invalid-credential':   'Correo o contraseña incorrectos.',
    'auth/wrong-password':       'La contraseña no es correcta.',
    'auth/user-not-found':       'Ese correo no está registrado en Firebase (Authentication → Users).',
    'auth/invalid-email':        'El correo está mal escrito.',
    'auth/user-disabled':        'Ese usuario está deshabilitado en Firebase.',
    'auth/too-many-requests':    'Demasiados intentos. Espera unos minutos y vuelve a probar.',
    'auth/operation-not-allowed':'Falta activar Correo/contraseña en Firebase → Authentication → Sign-in method.',
    'auth/unauthorized-domain':  'Este dominio no está autorizado. Agrégalo en Firebase → Authentication → Settings → Authorized domains.',
    'auth/network-request-failed':'Sin conexión con Firebase. Revisa la red.'
  };

  $('#btn-entrar').onclick = async () => {
    $('#login-error').textContent = '';
    try {
      await auth.signInWithEmailAndPassword(fb.auth, $('#correo').value.trim(), $('#clave').value);
    } catch (e) {
      $('#login-error').textContent = MENSAJES[e.code] || `Error: ${e.code || e.message}`;
      console.error('Error de inicio de sesión:', e.code, e.message);
    }
  };
} else {
  $('#btn-entrar').onclick = () => {
    $('#login-error').textContent = 'Firebase aún no está configurado. Usa la demostración.';
  };
}
