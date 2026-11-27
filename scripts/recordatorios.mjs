/* Recordatorio diario — Cronograma de visitas, Agrícola Guapa.
   Lo ejecuta GitHub. Las fechas y empresas salen de los Ajustes
   guardados en Firebase; los puntos de venta, de config.js. */

import { readFileSync } from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio',
               'agosto','septiembre','octubre','noviembre','diciembre'];
const pad = n => String(n).padStart(2,'0');

const fuente = readFileSync(new URL('../config.js', import.meta.url), 'utf8');
const { PUNTOS, TIPOS, DESTINATARIOS, AVISO } =
  new Function(fuente + '; return { PUNTOS, TIPOS, DESTINATARIOS, AVISO };')();

if (!DESTINATARIOS?.length){ console.log('Sin destinatarios en config.js.'); process.exit(0); }

const cuenta = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || '{}');
if (!cuenta.project_id){ console.error('Falta el secreto FIREBASE_SERVICE_ACCOUNT.'); process.exit(1); }
initializeApp({ credential: cert(cuenta) });
const db = getFirestore();

const hoyISO = new Date(Date.now() - 5*3600*1000).toISOString().slice(0,10);
const hoy = new Date(hoyISO + 'T00:00:00Z');
const dias = iso => Math.round((new Date(iso+'T00:00:00Z') - hoy) / 86400000);
const fecha = iso => iso.split('-').reverse().join('/');
const ciudad = c => (PUNTOS.find(p => p.codigo === c) || {}).ciudad || '';

function sumarMeses(inicio, meses){
  const [a,m,d] = inicio.split('-').map(Number);
  const total = (a*12 + (m-1)) + meses;
  const anio = Math.floor(total/12), mes = (total%12)+1;
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${anio}-${pad(mes)}-${pad(Math.min(d, ultimo))}`;
}

// Ajustes guardados desde la app; si no existen, los de config.js
const cfgDoc = await db.doc('config/ajustes').get();
const ajustes = cfgDoc.exists ? cfgDoc.data() : {};
for (const t of TIPOS)
  ajustes[t.id] ||= { empresa:t.empresa||'', inicio:t.inicio, cada:t.cada, cantidad:t.cantidad };

const marcas = Object.fromEntries((await db.collection('marcas').get()).docs.map(d => [d.id, d.data()]));

const lista = [];
for (const t of TIPOS){
  const a = ajustes[t.id];
  for (let n = 1; n <= (a.cantidad || 0); n++){
    const fechaProg = sumarMeses(a.inicio, a.cada * (n - 1));
    for (const p of PUNTOS){
      const id = `${t.id}-${p.codigo}-${pad(n)}`;
      if (marcas[id]?.hecha) continue;
      lista.push({ id, tipo:t.nombre, empresa:a.empresa||'', pdv:p.codigo, fechaProg });
    }
  }
}

const vencidas = lista.filter(v => dias(v.fechaProg) < -3)
                      .sort((a,b) => a.fechaProg.localeCompare(b.fechaProg));
const proximas = lista.filter(v => { const d = dias(v.fechaProg); return d >= -3 && d <= (AVISO ?? 7); })
                      .sort((a,b) => a.fechaProg.localeCompare(b.fechaProg));

if (!vencidas.length && !proximas.length){
  console.log('Nada pendiente. No se envía correo.');
  process.exit(0);
}

const fila = v => {
  const d = dias(v.fechaProg);
  const cuando = d < 0 ? `hace ${Math.abs(d)} día(s)` : d === 0 ? 'hoy' : `en ${d} día(s)`;
  return `<tr>
    <td style="padding:10px 12px;border-bottom:1px solid #eef2f7">${v.tipo}
      ${v.empresa ? `<br><span style="color:#64748b;font-size:12px">${v.empresa}</span>` : ''}</td>
    <td style="padding:10px 12px;border-bottom:1px solid #eef2f7"><strong>${v.pdv}</strong>
      <span style="color:#64748b"> ${ciudad(v.pdv)}</span></td>
    <td style="padding:10px 12px;border-bottom:1px solid #eef2f7">${fecha(v.fechaProg)}</td>
    <td style="padding:10px 12px;border-bottom:1px solid #eef2f7">${cuando}</td>
  </tr>`;
};

const tabla = (titulo, color, filas) => filas.length ? `
  <h3 style="font-size:15px;margin:24px 0 8px;color:${color}">${titulo}</h3>
  <table style="width:100%;border-collapse:collapse;font-size:13.5px">
    <tr style="background:#f8fafc;color:#64748b;font-size:11.5px;text-transform:uppercase">
      <th style="text-align:left;padding:8px 12px">Visita</th>
      <th style="text-align:left;padding:8px 12px">Punto</th>
      <th style="text-align:left;padding:8px 12px">Fecha</th>
      <th style="text-align:left;padding:8px 12px">Plazo</th>
    </tr>${filas.map(fila).join('')}</table>` : '';

const html = `<!DOCTYPE html><html><body style="margin:0;background:#f6f8f7;padding:24px;
  font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1e293b">
  <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
    <div style="background:#14532d;color:#fff;padding:18px 22px">
      <div style="font-weight:700;font-size:16px">AGRÍCOLA GUAPA</div>
      <div style="opacity:.8;font-size:13px">Cronograma de visitas · ${fecha(hoyISO)}</div>
    </div>
    <div style="padding:20px 22px">
      ${tabla('Sin marcar', '#b91c1c', vencidas)}
      ${tabla('Próximas', '#b45309', proximas)}
      <p style="font-size:12.5px;color:#64748b;margin-top:24px;border-top:1px solid #eef2f7;padding-top:14px">
        Mensaje automático. Marca la visita en el cronograma cuando se realice.</p>
    </div>
  </div></body></html>`;

const asunto = vencidas.length
  ? `${vencidas.length} visita(s) sin marcar en el cronograma`
  : `${proximas.length} visita(s) programada(s) esta semana`;

const r = await fetch('https://api.resend.com/emails', {
  method:'POST',
  headers:{ 'Authorization':`Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type':'application/json' },
  body: JSON.stringify({ from: process.env.REMITENTE || 'onboarding@resend.dev',
                         to: DESTINATARIOS, subject: asunto, html })
});

if (!r.ok){ console.error('Error al enviar:', r.status, await r.text()); process.exit(1); }
console.log(`Enviado. Sin marcar: ${vencidas.length}, próximas: ${proximas.length}.`);
