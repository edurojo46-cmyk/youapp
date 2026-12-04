---
name: atlas-bug-fix
description: Protocolo obligatorio de Systematic Debugging + Regression Guard para YOUAPP / ATLAS. Activar siempre antes de corregir cualquier bug, error en producción, falla de UI, audio, API o regresión para evitar arreglar una cosa y romper otra.
---

# ATLAS — Systematic Debugging + Regression Guard (`atlas-bug-fix`)

Regla esencial:
> **«No alcanza con comprobar que lo nuevo funciona; también hay que comprobar que lo anterior no se rompió».**

## Protocolo obligatorio en 6 pasos

### 1. Existing-First (solo lectura)
- Leer primero el código actual y verificar qué ya existe y qué ya funciona.
- No crear motores, componentes ni endpoints duplicados.
- No tocar migraciones congeladas ni políticas RLS por inferencia.

### 2. Diagnóstico real antes de editar
- **Prohibido adivinar o parchear a ciegas.**
- Reproducir o inspeccionar la causa raíz real primero:
  - Error en navegador/UI → inspeccionar consola y red en vivo (`browser` subagent).
  - Error de API / Edge Function / Storage → probar el endpoint real y leer el código HTTP + mensaje exacto.
  - Error de datos/estado → verificar `localStorage`, props y tipos reales.
- Nombrar la causa raíz en una frase clara antes de abrir `edit_file`.

### 3. Corrección mínima (1 problema → 1 cambio mínimo)
- Modificar únicamente las líneas estrictamente necesarias para resolver la causa raíz.
- No mezclar refactors no pedidos ni cambios cosméticos dentro de un bugfix.
- No agregar dependencias pagas ni reiniciar servicios sanos.
- Al hacer `git add`, incluir **únicamente** los archivos modificados para esa corrección (nunca `git add .`).

### 4. Compuerta obligatoria de compilación ANTES de `git push`
- **NUNCA hacer `git push` a `main` sin verificar compilación/tipos primero.**
- Ejecutar `npx.cmd vite build` (o si hay límite temporal de RAM en Windows, `npx.cmd tsc --noEmit` + verificación de imports/símbolos JSX en todos los archivos tocados).
- Si falla la compilación o falta un import → corregir antes de pushear.

### 5. Prueba del fix + Prueba de regresión
Antes de declarar una corrección terminada, verificar **ambas** cosas:
1. **Prueba del problema resuelto:** confirmar en vivo (endpoint HTTP real o navegador) que el error reportado dejó de ocurrir.
2. **Prueba de regresión de funciones relacionadas:** comprobar que las funciones vecinas en la misma pantalla/flujo siguen funcionando sin errores nuevos en consola ni regresiones visuales/funcionales (por ejemplo: al tocar `Home.tsx`, verificar que Inicio renderiza sin `ReferenceError`; al tocar `PlayerControlsDrawer.tsx`, verificar nota en video + micrófono + compartir; al tocar `lecturas-rss`, verificar que los otros modos siguen devolviendo `200`).
- **Nunca** mostrar un botón o preset en la UI si su backend/modelo no fue verificado en vivo devolviendo `200`.

### 6. STOP
- Si la prueba del fix y la prueba de regresión pasaron: **STOP**.
- No seguir tocando ni "mejorando" código extra.
- Informar brevemente: causa raíz, cambio mínimo aplicado, prueba verificada y resultado de regresión.
