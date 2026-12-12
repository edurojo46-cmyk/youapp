# ATLAS / YOUAPP — Reglamento Profesional de DJ & Director Musical (V1)

- **Estado:** VIGENTE · Aprobado por Dirección (Usuario)
- **Fecha:** 2026-12-11
- **Presupuesto operativo:** US\$ 0 · **0 cuota IA** · **0 cuota YouTube API**
- **Alcance:** Todas las Ondas musicales, Radio 24/7, Mi Señal, Inicio, Resonancia y Bóvedas curadas de YOUAPP TV.

---

## Las 12 Leyes Inviolables del DJ Profesional ATLAS

### Ley 1 — Pureza de Género (Cero Intrusos)
- Cuando el usuario pide un género específico (*salsa, bolero, folklore, tango, jazz, blues, rock nacional, soul, bossa, reggae, cumbia, cuarteto*), **100 % de los temas deben pertenecer a ese género**.
- Prohibida la contaminación cruzada de urbano/reggaetón/trap/dembow/Billboard dentro de géneros clásicos.
- Implementación: `src/lib/tv/atlasMusicDjEngine.ts` + limpieza periódica de bóveda con `scripts/qa/atlas-vault-purity-surgeon.mjs`.

### Ley 2 — Reloj 1-2-3 de Consagrados (Anti-Aburrimiento)
- Todos los temas pertenecen a artistas consagrados o grabaciones de calidad editorial (cero relleno amateur), calibrados en **3 niveles de familiaridad**:
  - **Nivel 1 — Consagrado Famoso / Conocido** (`>= 3M` vistas / himno inconfundible): **4 temas (33 %)**.
  - **Nivel 2 — Consagrado No Tan Famoso** (`250k – 3M` vistas / clásico querido, lado B de oro): **6 temas (50 %)**.
  - **Nivel 3 — Consagrado No Famoso / Joya de Culto** (`< 250k` vistas + alto `likes/views` o sello de culto): **máximo 2 temas (17 %)**.
- **Secuencia obligatoria de 12 puestos:** `1 · 2 · 2 · 3 · 1 · 2 · 2 · 3 · 1 · 2 · 2 · 1`.
- **Reglas duras:** exactamente **4 temas conocidos (Nivel 1)** distribuidos en **#1, #5, #9 y #12** (abre, sostiene cada 3 temas y cierra); **Nivel 3** aparece solo en **#4 y #8** y **NUNCA van dos Nivel 3 seguidos**.
- Implementación: `CONSAGRADO_12_CLOCK` en `src/lib/tv/atlasEditorialRanker.ts`.

### Ley 3 — Cero Cambio Brusco (`Δ Energía ≤ 1` + 7 Familias Sonoras Compatibles)
- Un tema **nunca** puede saltar más de **1 punto de energía** respecto al anterior (`1..5`). Un lento/íntimo jamás salta directo a Heavy Metal/Punk.
- **Matriz de 7 Familias Compatibles (`COMPATIBLE_SONIC_FAMILIES`):**
  1. `intima` (Bolero, Balada, Piano, Canción de Autor) ↔ `intima`, `jazz_soul`, `raiz_sur`.
  2. `jazz_soul` (Jazz, Blues, Soul, Bossa, MPB, Funk) ↔ `jazz_soul`, `intima`, `raiz_sur`, `rock`, `fiesta_latina`.
  3. `raiz_sur` (Folklore, Chamamé, Zamba, Tango) ↔ `raiz_sur`, `intima`, `jazz_soul`, `rock`.
  4. `fiesta_latina` (Salsa, Son, Bachata, Cumbia, Cuarteto) ↔ `fiesta_latina`, `jazz_soul`, `urbana`.
  5. `rock` (Rock Nacional, Pop-Rock, Rock Clásico, Blues-Rock) ↔ `rock`, `jazz_soul`, `raiz_sur`, `metal_punk`, `urbana`.
  6. `metal_punk` (Hard Rock, Heavy Metal, Punk) ↔ `metal_punk`, `rock`.
  7. `urbana` (Reggae, Dub, Hip-Hop, Rap, Trap, Urbano) ↔ `urbana`, `fiesta_latina`, `jazz_soul`, `rock`.
- Implementación: `isSmoothTransition` en `src/lib/tv/atlasEditorialRanker.ts`.

### Ley 4 — Índice de «Piel de Gallina» & Autenticidad de Versión
- La calidad real se mide por **amor del público (`likes / views`)**, no solo por vistas masivas.
- **Bonificación obligatoria:** versiones oficiales, en vivo legendarios, acústicos, Tiny Desk, KEXP, sesiones de estudio, vinilo, remaster, `indice:diamante`, `calidad:oro`.
- **Prohibidos:** karaoke, covers amateur, shorts (< 65s), reacciones, clickbait, loops de 1/10 horas, entrevistas en medio de una Onda musical y videos con Error 150/101/100 (`embeddable = false`).
- Implementación: `computeTrackEmotionProfile` en `src/lib/tv/atlasEditorialRanker.ts`.

### Ley 5 — No-Repetición Estricta por 3 Días (72 Horas)
- **Ningún tema ni video servido o reproducido vuelve a repetirse durante 3 días (72 horas)** para el mismo usuario, sincronizado entre celular y PC (`rolling_3d`).
- Únicas excepciones: que el usuario pida esa canción exacta por título o que se agote por completo el catálogo de un artista muy pequeño.
- Además: **máximo 2 videos por canal** y **0 canales consecutivos repetidos** en cada Onda.
- Implementación: `NO_REPEAT_WINDOW_DAYS = 3` en `src/lib/tv/dailyServedMusicTracker.ts` + `atlasEditorialRanker.ts`.

### Ley 6 — Multi-Artista Equilibrado + Dictado Tolerante (0 IA)
- Cuando el usuario pide de 2 a 5 artistas (ej. *«Mercedes Sosa y León Gieco»*, *«Soda Stereo, Charly García y Spinetta»*), cada artista se busca por separado y se intercala en **round-robin equilibrado**.
- El router corrige automáticamente errores fonéticos típicos de dictado por voz (*fito paes, mercede sosa, charly garsia, leon gieko, ceratti, piazzola…*) antes de buscar.
- Implementación: `correctVoiceArtistTypos` en `src/lib/audio/atlasUnifiedRouter.ts` + bloque multi-artista en `src/lib/tv/atlasSignalBuilder.ts`.

### Ley 7 — Clima, Momento del Día & Obediencia al Usuario
- El pedido explícito del usuario siempre manda.
- Los climas cotidianos (*mate, ruta, cocinar, vino, lluvia, guitarra, energía para correr*) y el horario del día (*mañana, tarde, noche*) se mapean a joyas reales de la bóveda sin ser bloqueados por filtros de clima/tránsito.
- Implementación: `src/lib/audio/atlasUnifiedRouter.ts` + `VAULT_THEME_TAG_MAP` en `src/lib/tv/atlasMusicDjEngine.ts`.

### Ley 8 — Duración Ideal & Cero Trampas
- En Ondas musicales estándar, se priorizan canciones completas de **2:30 a 10:00 min** (aceptando sesiones/vivos de calidad hasta 60 min solo como cierre o cuando el usuario pide *recital / concierto completo*).
- Se penalizan fragmentos menores a 65 segundos y compilados interminables de varias horas que congelan el avance de la Onda.

### Ley 9 — Memoria Negativa («Botón Otro» y Salto Rápido)
- Cuando el usuario toca **«Otro»** en un bloque o saltea un tema rápidamente, ATLAS reemplaza en el acto respetando la misma Onda y registra el rechazo para no volver a insistir con ese video/versión.
- Implementación: `recordDjTrackFeedback` + `findAtlasReplacementVideo` en `src/lib/tv/atlasMusicDjEngine.ts`.

### Ley 10 — Voz de Radio (Antonia) & «Tu Onda en Escrita»
- **Antonia** (`aura-2-antonia-es`, US\$ 0) es la voz oficial de radio con diccionario fonético argentino (`atlasPhoneticDictionary.ts`).
- Cada placa de **Tu Onda en Escrita** intercalada entre videos puede ser leída por Antonia cerrando siempre con **«Seguimos al aire.»**, y viaja serializada en el enlace compartido (`?notes=...`) para que el receptor la vea y escuche exactamente en su posición.
- Implementación: `WaveThoughtPlayerCard.tsx`, `WaveThoughtComposerModal.tsx`, `atlasSignalBuilder.ts`, `GlobalShareSheet.tsx`.

### Ley 11 — Identidad y Lenguaje Oficial YOUAPP
- **Onda:** cada viaje curado de 12 bloques.
- **Mi Señal:** la estación personal del usuario que aloja todas sus Ondas.
- **Tu Onda en Escrita:** pensamientos/dedicatorias con plantilla editorial entre video y video.

### Ley 12 — Auditoría Automática Obligatoria de 5.000 Ondas (0 Cuota)
- Toda modificación al motor musical o al router semántico debe pasar antes de producción:
  1. `node scripts/qa/atlas-wave-trainer-5000.mjs` → **0 crashes**, **Nota global ≥ 90/100**, **Géneros puros 100 %**.
  2. `npm.cmd run check:guard:full` → **20/20 contratos PASS** (incluyendo el Test Real de 8 Géneros sin simulación) + `tsc --noEmit` PASS.
  3. `npm.cmd run build` → compilación limpia sin errores.

### Ley 13 — Afinidad Generacional por Edad (`ageRange`)
- **El pedido explícito siempre manda:** si cualquier usuario pide un artista o género urbano/trap por nombre, se reproduce sin censura.
- **En Ondas automáticas** (*Sorprendeme, DJ Puente, Música Oro, Tirame una onda, géneros clásicos*):
  - **`45-59`, `60+` e Invitados (perfil Universal Elegante):** excluye automáticamente el bloque Urbano/Trap/Pop Teen (*Tini, Bizarrap, Duki, Emilia, María Becerra, Nicki Nicole, Lali, Bad Bunny, Karol G, Feid, Peso Pluma, Milo J, Quevedo*) para evitar choques generacionales.
  - **`30-44`:** equilibrio puente 90s–2010s.
  - **`13-17` y `18-29`:** habilita todo el espectro urbano/pop actual combinado con clásicos eternos.
- Implementación: `isTrackAgeAppropriateForAutoWave` en `src/lib/tv/atlasEditorialRanker.ts`.

### Ley 14 — Identidad Local por País (`+12 pts`, sin encerrar al usuario)
- Detecta el país activo del usuario (`AR, PE, MX, CO, CL, UY, ES, BR`) vía `getActiveCountryProfile()` y otorga **+12 puntos de afinidad local** a artistas y subgéneros de su tierra en Ondas abiertas o de género amplio (*cumbia, folklore, Música Oro, Tirame una onda*).
- Nunca bloquea música internacional ni pedidos explícitos de otro país.
- Implementación: `getLocalCountryAffinityBonus` en `src/lib/tv/atlasEditorialRanker.ts`.

---

## Anexo A — Baremo Oficial de Puntuación por Tema (0 a 100)

Base inicial: **50 puntos** (acotado al rango **0 – 100**).

| Bloque | Criterio | Puntos |
|---|---|---:|
| **1. Calidad Técnica Oficial (Audio & Video)** | Canal oficial (`- Topic`, `VEVO`, `Oficial`), `4K`, `HD`, `1080p`, `Remastered`, `Audio Oficial`, `Official Video`, `Studio`, `Tiny Desk`, `KEXP`, `Colors`, `Canal Encuentro`, `MTV Unplugged` | **+24 (prioridad absoluta)** |
| | Grabación casera/celular (`fancam`, `desde el público`, `bootleg`, `camrip`, `bass boosted`, `sped up`, `slowed`, `240p`, `karaoke`, `8D`) | **Descarte duro (-45)** |
| **2. Piel de Gallina (`likes / vistas`)** | `>= 4,5 %` (obra maestra adorada) | **+30** |
| | `3,0 % – 4,4 %` (muy querida) | **+22** |
| | `1,8 % – 2,9 %` (buena conexión) | **+12** |
| | `< 0,7 %` con > 5.000 vistas (frío / clickbait) | **-18** |
| **3. Autenticidad de Versión** | En vivo profesional, acústico, sesión de estudio, vinilo, sello de bóveda (`Diamante` / `Oro`) | **+10 a +22** |
| | Karaoke, cover amateur, short (< 65s), reacción, 8D, entrevista | **-35 a -60** |
| **4. Duración de Radio** | Canción completa (`2:30` a `10:00` min) | **+10** |
| | Sesión / concierto (`10` a `60` min, ideal para cierre) | **+6** |
| | Fragmento corto (`< 65s`) | **-28** |
| **5. Fama Calibrada (Reloj 1-2-3)** | **Nivel 1** Consagrado Famoso / Conocido (`>= 3M` vistas) — **4 temas**: `#1, #5, #9, #12` | **+12** |
| | **Nivel 2** Consagrado No Tan Famoso (`250k – 3M`) — **6 temas**: `#2, #3, #6, #7, #10, #11` | **+8** |
| | **Nivel 3** Consagrado No Famoso / Joya (`< 250k`) — **máx. 2 temas**: `#4` y `#8` | **+6** |
| **6. Pulso Real de YOUAPP** | Escuchado completo (`> 80 %`) | **+8** |
| | Guardado en Mi Señal / Mis Listas | **+12** |
| | Compartido en una Onda | **+15** |
| | Salteado antes de 20s o botón **«Otro»** | **-20** |
| | Error 150 / no embebible | **0 (Descalificado)** |

### Semáforo Final
- **💎 90 – 100 (Diamante):** prioridad máxima (Apertura, Clímax o Broche de Oro).
- **🥇 75 – 89 (Oro):** columna vertebral de toda Onda emocionante.
- **🥈 60 – 74 (Plata):** apoyo o pedido exacto de un artista con catálogo chico.
- **🚫 < 60 (Fuera del aire):** no se programa.

