package co.vento.app;

/** Corre el cliente en vivo contra el servidor de prueba de pruebas/javaenvivo.test.js: imprime «AVISO» cada vez que avisa. */
public class EnVivoPrueba {
    public static void main(String[] a) throws Exception {
        EnVivo.latidoMs = 400;
        EnVivo.sanaMs = 1500;   // 1.99.99: en la app es 1 min
        final long t0 = System.currentTimeMillis();
        EnVivo v = new EnVivo("http://127.0.0.1:" + a[0], "llave-publica", a[1], new EnVivo.Oyente() {
            @Override public void aviso() { System.out.println("AVISO " + (System.currentTimeMillis() - t0)); System.out.flush(); }
            @Override public void prueba(String m) { System.out.println("PRUEBA " + (m.contains("equipo-123") ? "equipo-123" : "otro")); System.out.flush(); }
        });
        v.iniciar();
        final EnVivo vv = v;
        Thread sana = new Thread(() -> { try { while (true) { System.out.println("SANA " + vv.sana()); System.out.flush(); Thread.sleep(200); } } catch (InterruptedException e) { } });
        sana.setDaemon(true); sana.start();
        Thread.sleep(Long.parseLong(a[2]));
        v.parar();
        System.out.println("FIN"); System.out.flush();
    }
}
