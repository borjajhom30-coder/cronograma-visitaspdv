/* ============================================================
   Cronograma de visitas — Agrícola Guapa
   Aquí solo van las claves de Firebase y los puntos de venta.
   Las fechas, empresas y frecuencias se editan DENTRO de la app,
   en el botón "Ajustes".
   ============================================================ */

/* 1. Claves de Firebase — YA CONFIGURADAS */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCjUyzBL7ed4UF8t3Qk2yvLa13lpoJhxnQ",
  authDomain: "cronograma-visitaspdv.firebaseapp.com",
  projectId: "cronograma-visitaspdv",
  storageBucket: "cronograma-visitaspdv.firebasestorage.app",
  messagingSenderId: "870138681041",
  appId: "1:870138681041:web:c489b18d27ab11d26b97f0"
};

/* 2. Puntos de venta */
const PUNTOS = [
  { codigo:"PDVM", ciudad:"Medellín"  },
  { codigo:"PDVS", ciudad:"Sincelejo" },
  { codigo:"PDVC", ciudad:"Cartagena" }
];

/* 3. Tipos de visita.
      Los valores de abajo son solo el punto de partida:
      una vez abras la app, cámbialos desde "Ajustes". */
const TIPOS = [
  { id:"plagas",   nombre:"Control de plagas",       color:"verde",
    empresa:"", inicio:"2027-01-15", cada:1,  cantidad:12 },
  { id:"basculas", nombre:"Calibración de básculas", color:"azul",
    empresa:"", inicio:"2027-01-20", cada:3,  cantidad:4  }
];

/* 4. Correos de recordatorio.
      Agrega aquí los demás, cada uno entre comillas y con coma al final:
      "calidad@guapa.com.co",                                        */
const DESTINATARIOS = [
  "fredy.gaviria@guapa.com.co"
];

const AVISO = 7;   // avisar con esta anticipación (días)
