# Guía lista para copiar y pegar — Google Play Store (`YOUAPP TV`)

## 1. Datos de la Ficha de Play Store
- **Nombre de la app:** `YOUAPP TV`
- **Package ID:** `com.youapptv.app`
- **Categoría:** `Música y audio` *(o `Entretenimiento`)*
- **Política de privacidad:** `https://youapptv.com/privacy.html`
- **Términos y condiciones:** `https://youapptv.com/terms.html`
- **Sitio web:** `https://youapptv.com`
- **Correo de contacto:** `edurojo46@gmail.com`

### Descripción breve (máx. 80 caracteres — copiar tal cual)
`Tu señal de TV y música inteligente con ATLAS DJ. Hablale y armá tu Onda.`

### Descripción completa (copiar tal cual)
> **YOUAPP TV** transforma la forma de escuchar música y mirar videos: hablale a **ATLAS** con tu voz natural y armá al instante tu propia señal de TV digital sin perder tiempo buscando.
>
> **Qué podés hacer en YOUAPP TV:**
> • **ATLAS DJ por voz:** pedile artistas, mezclas («Fito Páez, Charly García y Rolling Stones»), géneros, décadas o estados de ánimo y empezá a escuchar en segundos.
> • **Tu Onda Emocional en 6 actos:** elegí qué querés transmitir (emocionar, alegría, descubrir talentos o despertar recuerdos), ajustá el nivel de descubrimiento y el alcance cultural.
> • **Joyas musicales y Cine Oro:** colecciones curadas de música, cine completo y noticias de hoy.
> • **Mi Señal y Ondas compartidas:** guardá tus favoritos, sumá dedicatorias o fotos y compartí tu señal por WhatsApp con un toque.
> • **Sin fricción:** entrá y disfrutá en modo invitado al instante, o iniciá sesión para sincronizar tus listas.

## 2. Gráficos oficiales ya generados
- **Ícono de la app (512×512 PNG):** `docs/play-store/icon-512x512.png`
- **Gráfico de funciones (1024×500 PNG):** `docs/play-store/feature-graphic-1024x500.png`

## 3. Cómo generar el `.aab` firmado en la nube (GitHub Actions)
1. En **GitHub → tu repositorio → Settings → Secrets and variables → Actions**, cargá estos 4 secrets (cuando generemos tu keystore privado y lo respaldemos en `D:`):
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
2. Entrá a **GitHub → Actions → Build Android APK & Play Store AAB (YOUAPP TV) → Run workflow**.
3. En ~3 minutos descargás el artifact **`YOUAPP-TV-PlayStore-Release-AAB`** (`app-release.aab`) y lo subís directo a **Play Console → Prueba cerrada**.
