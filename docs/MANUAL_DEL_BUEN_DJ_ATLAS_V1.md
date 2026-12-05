# MANUAL DEL BUEN DJ — ATLAS MUSIC ENGINE V1

Regla rectora:
> **«Un buen DJ no tira canciones al azar: atrapa en 5 segundos, respira en olas de energía, tiende puentes suaves y escucha a la pista en tiempo real.»**

## Las 7 Leyes Obligatorias de ATLAS DJ

### Ley 1 — El Anzuelo (Tema #1 infalible)
- El primer tema de cualquier set **siempre** debe ser un clásico reconocible y querido en los primeros 5 segundos (nunca un tema experimental ni un artista que el oyente haya saltado antes).
- En la mezcla de décadas / 30–59 años: Queen, Soda Stereo, Guns N' Roses, Los Redondos, Mercedes Sosa o León Gieco.

### Ley 2 — Curva de Energía en Olas (Nunca plano, nunca caótico)
Todo set de 12 temas sigue una respiración musical real (escala de energía `1` a `5`):
1. **Apertura / Anzuelo (`3–4`):** reconocimiento inmediato.
2. **Subida / Himno (`4–5`):** momento alto del set.
3. **Puente (`3`):** transición melódica/acústica o folklore clásico.
4. **Respiro emocional / Descubrimiento (`2–3`):** baja con elegancia y sorprende sin chocar.
5. **Segunda ola (`4–5` → `3`):** retoma energía y cierra con un clásico memorable.

### Ley 3 — La Ley del Puente (Cero latigazos de clima)
- Nunca saltar de golpe más de **2 puntos de energía** entre temas consecutivos (`|E[n] - E[n-1]| <= 2`).
- Si el set pasa de rock de estadio (`5`) a una balada íntima o folklore suave (`2`), ATLAS intercala obligatoriamente un **tema puente (`3`)** (ej. Charly García, León Gieco, Spinetta, Pink Floyd o acústico en vivo).

### Ley 4 — Regla 70 / 20 / 10
- **70 %** himnos y clásicos de alta afinidad para el oyente.
- **20 %** versiones en vivo, acústicos y joyas de la misma época.
- **10 %** descubrimiento cercano (siempre rodeado por clásicos seguros).

### Ley 5 — Leer la Pista y Corregir en el Acto
- **Skip rápido (`< 20 s`):** penaliza `-2` a ese artista/década y suma al contador de skips seguidos.
- **2 skips seguidos:** pivote inmediato hacia otra energía/clima distinto.
- **Escucha completa (`≥ 55 s` o `> 72 %`):** premia `+3` y refuerza la transición ganadora `A → B`.
- **Guardar / Recortar / Compartir:** premio máximo `+5`.

### Ley 6 — Cero Saturación
- Nunca 2 temas seguidos del mismo artista ni del mismo canal.
- Memoria de enfriamiento (*cooldown*): últimos **60 videos** y **10 artistas** recientes.

### Ley 7 — La Hora del Día Manda
- **Mañana (06–13 hs):** apertura luminosa y ritmo amable.
- **Tarde (13–20 hs):** clásicos en vivo y mezcla dinámica de décadas.
- **Noche (20–06 hs):** acústicos, baladas, rock clásico profundo, jazz/blues y clima íntimo.

---
8. **Ley 8 — Cero Temas Repetidos en una Señal (Regla General YOUAPP TV):** nunca puede sonar dos veces el mismo tema/canción dentro de una misma señal, aunque provenga de otro `videoId`, otro canal, versión en vivo o remasterizada (`dedupeSignalVideosByTrack` en `atlasSignalBuilder.ts`, aplicado obligatoriamente al construir cualquier señal).

Implementación viva: `src/lib/tv/atlasSignalBuilder.ts` + `src/lib/tv/atlasMusicDjEngine.ts` + señales de escucha en `src/components/player/PlayerControlsDrawer.tsx`.
