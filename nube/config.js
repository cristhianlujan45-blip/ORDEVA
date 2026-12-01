/* ORDEVA Nube · conexión por defecto para TODOS los celulares.
   Si se llenan estos dos datos (Supabase → Project Settings → API), cada celular que abra ORDEVA ya
   queda conectado a la base de datos sin tener que pegarlos a mano.
   Solo va la clave PÚBLICA (anon / publishable). NUNCA la service_role / secret key. */
window.VENTO_NUBE_DEFAULT = {
  url: 'https://ixpmvrsreenvpcnxbfsy.supabase.co',   // ej. 'https://abcdefghijklmnop.supabase.co'
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml4cG12cnNyZWVudnBjbnhiZnN5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMzk0NzcsImV4cCI6MjExMTcxNTQ3N30.nh7lh_2_EhCGVF3JodzPjYjuhKYvnU-cOI5j9rn_Lug'    // ej. 'eyJhbGciOiJIUzI1NiIs…'  o  'sb_publishable_…'
};
