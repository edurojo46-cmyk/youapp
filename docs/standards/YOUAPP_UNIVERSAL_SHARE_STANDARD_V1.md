# YOUAPP Universal Share Standard V1 (CONGELADO)

- **Estado:** `CONGELADO / APROBADO_POR_USUARIO`
- **Fecha de congelamiento:** `2026-12-02`
- **Implementación canónica:** [GlobalShareSheet.tsx](../../src/components/ui/GlobalShareSheet.tsx) y [youappShareHelper.ts](../../src/lib/tv/youappShareHelper.ts)
- **Test de regresión:** [universal_share_standard_v1.test.ts](../../src/tests/universal_share_standard_v1.test.ts)

## Reglas obligatorias (NO degradar ni bypassear)

1. **Punto único de entrada:** Toda acción de compartir señal, playlist, reel, canal o video en YOUAPP debe invocar `shareContentUniversal(...)` (no usar `navigator.share` directo sin pasar por `GlobalShareSheet`).
2. **Imagen HD grande (`1280 × 900` px JPEG, calidad `0.92`):**
   - **Señales y playlists (`isSignalSharePayload`):** mosaico multi-imagen (imagen principal 62% izquierda + 2 o 3 miniaturas apiladas 38% derecha, separadas por líneas de vidrio, sin bandas negras 4:3) + badge `YOUAPP TV · SEÑAL` + título + descripción breve + `youapptv.com`. Todos los llamadores de señales deben pasar `railThumbnails` (hasta 4 miniaturas reales).
   - **Videos / Reels / Canciones individuales:** portada HD `1280 × 900` full-bleed sin franjas negras (`drawCoverClipped`) + badge `YOUAPP TV` + título + descripción breve + `youapptv.com`.
   - **Precarga inmediata (`readyThumbFile`):** se genera apenas se abre la tarjeta para que `navigator.share({ files: [file], title, text })` se ejecute en el mismo gesto táctil del celular (WhatsApp / Más apps).
3. **Descripción breve obligatoria de YOUAPP TV (`YOUAPP_TV_SHORT_DESC`):**
   - `YOUAPP TV · Tu televisor inteligente gratis con tus señales, cine, deportes y música en un solo lugar.`
4. **URL corta y limpia (`buildCleanShortShareUrl`):**
   - Dominio oficial único `https://youapptv.com` (nunca `localhost`, `youapp.tv`, ni dominios personales).
   - Sin parámetros innecesarios (`sharedSignal`, `utm_*`, `title`, `ch`, etc.). Ejemplos válidos: `https://youapptv.com/misenal1?signal=<id>` o `https://youapptv.com/?v=<videoId>`.
5. **Vista previa ampliada en la tarjeta:**
   - Contenedor a ancho completo (`width: 100%`, `aspect-ratio: 16 / 10`) tanto para mosaico de señales como para videos individuales.
