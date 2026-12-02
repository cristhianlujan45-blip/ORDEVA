# Seguridad al quitar productos de las mesas — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el equipo no pueda quitar productos ya pedidos de una cuenta sin la clave del dueño, que un toque equivocado
no borre nada, y que todo lo quitado quede registrado y visible para el jefe.

**Architecture:**
- Un módulo nuevo (`app/31-quitar-seguro.js`) expone `window.ventoQuitar`, que decide si se puede quitar (margen de
  2 minutos, ventana de 60 s, jefe o equipo) y pide la confirmación o la clave reutilizando `autorizar` de app/28.
- Los caminos que quitan unidades (el «−», el ✕ de la cuenta y de la persona, y la voz) lo consultan antes de quitar y
  le avisan después (`hecho`). Así quedan el registro y la re-descarga por «Se dañó».

**Tech Stack:** JS sin framework (PWA), pruebas con Playwright (`pruebas/*.test.js`).

**Spec:** `docs/superpowers/specs/2026-12-02-seguridad-quitar-productos-design.md`

## Global Constraints
- Margen: **2 minutos** (`MARGEN_MS = 120000`), solo para unidades que agregó el MISMO usuario (`history[].by === authUser`).
- Ventana sin repetir la clave: **60 s** (`VENTANA_MS = 60000`), solo en la misma mesa.
- Jefe = `ventoRoles.esJefe()` (dueño o administrador): solo confirma. Equipo: cantidad, motivo y clave.
- Sin clave puesta: el equipo NO puede quitar (aviso que nombra «Ajustes → Negocio → Permisos del equipo»).
- Motivos: `equivoco` «Se equivocó al pedir», `devuelto` «El cliente no lo quiso / lo devolvió», `danado` «Se dañó o se
  regó», `otro` «Otro» (con texto corto).
- «Se dañó o se regó» no devuelve al inventario.
- Registro: `ventoAuditar('producto quitado', detalle, [mesa], { prod, cant, valor, motivo, como })`.
- Textos en español, escapados (sin innerHTML con datos del usuario sin escapar).
- Sin ntfy. Sin claves ni secretos en el código.
- Sin `ventoQuitar` (si falla la carga), el comportamiento de antes sigue funcionando.

## Review Focus
1. Un producto que llegó de otro celular (su `history` no tiene `by` de este usuario): no es libre, pide confirmación o clave.
2. El mismo producto en dos renglones (uno de una persona y otro sin persona): el margen se calcula por renglón (`item`).
3. Quitar varias unidades con el «−» seguidas después de autorizar: no vuelve a pedir la clave durante 60 s en esa mesa,
   pero sí en otra mesa.
4. Por voz, si una línea no es libre: no se quita en silencio, se pide autorizar después y el mensaje lo dice.
5. Mover productos a otra mesa, cobrar y «Reiniciar» no pasan por la puerta.

---

### Task 1: Módulo `ventoQuitar`, y quién agregó cada unidad

**Files:**
- Create: `app/31-quitar-seguro.js`
- Modify: `app/04a-inicio-cuentas-clientes.js` (`recordItemHistory`: agregar `by: authUser`)
- Modify: `index.html` (cargar `app/31-quitar-seguro.js?v=…` después de app/30)
- Modify: `app/28-corregir-liberar-borrar.js` (exponer `autorizar` en `window.ventoVentaFix.autorizar`)
- Test: `pruebas/quitarseguro207.test.js`

**Interfaces (Produces):**
- `ventoQuitar.libres(item) -> number`: suma de las `history[].qty` positivas con `by === authUser` y `at` en los últimos
  2 min, menos las negativas del mismo usuario en ese lapso; como mínimo 0 y como máximo `item.qty`.
- `ventoQuitar.pedir({ mesa, item, cantidad, via }) -> Promise<null | { como: 'margen'|'ventana'|'jefe'|'clave', motivo, devolver }>`
  - Devuelve `null` si se cancela o no se permite.
  - Devuelve `como: 'margen'` sin preguntar si `cantidad <= libres(item)`.
  - Devuelve `'ventana'` sin preguntar si hay una autorización vigente para esa mesa.
- `ventoQuitar.hecho({ mesa, item, cantidad, res })`: si `res.como` no es `'margen'`, anota en la auditoría. Si
  `res.devolver === false`, vuelve a descontar el inventario (`invOnSale({ productId }, cantidad)`).
- `ventoQuitar.quitadosHoy() -> Array<{ t, usuario, mesa, prod, cant, valor, motivo, como }>`.

- [ ] Prueba (falla primero):
  - el mesero agrega 2 y quita 1 con el «−» antes de 2 min: sin ventana y sin registro;
  - pasados 2 min (`history[].at` envejecido): sale la ventana con clave;
  - sin clave puesta: aviso y no se quita;
  - con clave buena: se quita, queda en `quitadosHoy()` con `como: 'clave'` y el motivo;
  - un segundo «−» en los siguientes 60 s no pide nada.
- [ ] Implementar. Ventana propia, con el mismo estilo que `vfOv` de app/28: cantidad (− n +), botones de motivo y luego la
  clave (si es del equipo) o «Sí, quitar» (si es jefe).
- [ ] Correr la prueba (pasa) y `mesa`, `cuentas`.
- [ ] Commit.

### Task 2: Conectar todos los caminos

**Files:**
- Modify: `app/04a-inicio-cuentas-clientes.js`
  - `.li-qty-minus` en `attachQtyStepperHandlers`: se vuelve `async`, `await ventoQuitar.pedir` y luego `hecho`;
  - voz `set` a 0 y `subtract`.
- Modify: `app/04c-personas-voz-ia.js`: `.li-remove` de productos de la cuenta (~l.383) y de la persona (~l.1002). La
  confirmación vieja la reemplaza `pedir`, que ya confirma; con `margen` no se pregunta.
- Test: `pruebas/quitarseguro207.test.js` (más casos)

- [ ] Prueba (falla primero):
  - el ✕ de la cuenta y el de la persona, fuera del margen, con el mesero: piden la clave;
  - el jefe solo confirma;
  - por voz «quita 2 X» fuera del margen: no se quita hasta que se autoriza;
  - el motivo `danado` deja el inventario descontado;
  - el motivo `devuelto` lo devuelve.
- [ ] Implementar. En la voz, las líneas que no son libres no se tocan dentro de `aplicarItemsVoz`: se guardan en una lista,
  y apenas termina se piden en orden (`pedir`, luego quitar y luego `hecho`). En `added` sale «(falta autorizar)».
- [ ] Correr esta prueba y también `mesa`, `cuentas`, `mesapersonas`, `cuentacliente`, `vozcomandos`, `vozundo`,
  `microfono`, `productomesa`, `voz1ra`.
- [ ] Commit.

### Task 3: «🗑️ Productos quitados hoy» y aviso de la clave

**Files:**
- Modify: `app/31-quitar-seguro.js`
- Test: `pruebas/quitarseguro207.test.js`

- [ ] Prueba (falla primero):
  - el jefe ve en Ajustes → Negocio la fila «🗑️ Productos quitados hoy (N · $X)», y al tocarla, la lista con hora, mesa,
    producto × cantidad, valor, quién, motivo y 🔑;
  - el equipo no la ve;
  - sin clave puesta, el jefe ve «Pon la clave de autorización para que tu equipo no pueda quitar productos sin ti».
- [ ] Implementar. Escapar todo lo que viene de los datos.
- [ ] Pasan la prueba, `diseno199` y `apariencias`.
- [ ] Commit.

### Task 4: Publicar

- [ ] Agregar `quitarseguro207` a la lista rápida de CI (`.github/workflows/pruebas-app.yml`, línea 97).
- [ ] Agregar la sección 2.0.8 en `puente/REPORTE-1.99.52.md`.
- [ ] Correr `subir-version.sh 2.0.8`, hacer commit y push a la rama de trabajo y a producción, y programar la revisión de CI.
