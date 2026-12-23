# Plato — propuesta antes de programar

> **Decisiones del 23/12/2026.** Aprobadas la base (Nutrito + cálculo adaptado de openCalory), React + Vite y las fases 0 y 1. El código va en un repositorio público con GitHub Pages. En la fase 3 se añadirá un buzón a Táper en vez de leer sus datos internos.
>
> **Cambio sobre la sección 5:** el buzón no será `localStorage`, sino la base IndexedDB `suite`, almacén `buzon`, con el nombre del esquema como clave (por ejemplo, `plato.orden.v1`). Es el que ya define el contrato de Dominada.

Fecha: 15/12/2026. Análisis hecho sobre el código de openCalory (v0.3.2), Nutrito (v1.0.0) y Táper (repositorio actual).

---

## 1. Lo que he encontrado

### openCalory (Venky-94/openCalory, copia de NathanP278/openCalory) — MIT
- **Stack:** Next.js 16 + React 19 + Dexie (IndexedDB) + Tailwind 4. 278 archivos, muchos tests.
- **Lo mejor:** el motor de cálculo. `adaptive-tdee.ts` (353 líneas) calcula el gasto real con la tendencia del peso (media exponencial) y las calorías registradas en una ventana de 21 días. Exige un mínimo de datos (10 días de comida, 4 pesajes, 10 días de margen) y limita cada ajuste semanal a ±200 kcal. `goals.ts` usa Mifflin-St Jeor y tiene objetivos por día de la semana. Todo son funciones puras, sin depender de la interfaz.
- **Problemas para Plato:**
  - **Necesita servidor.** La búsqueda de alimentos, el código de barras y Open Food Facts pasan por rutas `/api/...` de Next.js. En GitHub Pages, que es donde está Táper, nada de eso funciona.
  - **Pesa mucho para un móvil:** un catálogo SQLite de 21 MB con licencia ODbL, más SQLite y un ranker en WebAssembly.
  - Trae funciones de IA (escaneo de platos, ideas de comidas) que necesitan claves de pago, sincronización en la nube y Apple Health. Nada de eso hace falta.

### Nutrito (ElMaxito/nutrito) — MIT
- **Stack:** Vite + React 18 + Tailwind 3 + wouter. 140 archivos.
- **Lo mejor:**
  - **Modo local sin cuenta:** `localApi.ts` guarda todo en IndexedDB en el móvil, con copia de seguridad en JSON.
  - **Open Food Facts desde el móvil**, sin servidor intermedio (`openFoodFacts.ts`), con el nombre del producto en el idioma del usuario.
  - **Escáner de códigos de barras** con el detector nativo de Android o zxing en WebAssembly en el iPhone (sin depender de una CDN).
  - **Precio y coste por gramo en cada alimento**, con historial de precios. Encaja directamente con el presupuesto.
  - Comidas guardadas, repetir comidas anteriores, alimentos recientes y peso.
- **Problemas para Plato:**
  - El cálculo de objetivos es sencillo: macros fijos, sin TDEE adaptativo.
  - Solo está en inglés y alemán.
  - **No tiene service worker:** no funciona sin conexión, aunque se pueda instalar.
  - Trae piezas que sobran: backend en Cloudflare, login, servidor MCP y una landing con three.js.

### Táper (lo que ya existe)
- JavaScript sin framework, sin compilación, en GitHub Pages. Guarda el estado en `localStorage["taper-v2"]`.
- Tiene 558 recetas con `nutricion {kcal, proteina, hidratos, grasa}` por ración, más precios por supermercado.
- Ya hace algo de nutrición por su cuenta: proteína de 1,6–2 g/kg si hay peso, más hidratos antes de correr y más proteína después.
- **Dato clave:** Táper vive en `davidcaptart-glitch.github.io/taper/`. Si Plato se publica en `davidcaptart-glitch.github.io/plato/`, **las dos apps comparten origen.** Pueden pasarse datos en el propio móvil, sin servidor, sin cuenta y sin conexión.

---

## 2. Base elegida: **Nutrito**, con el motor adaptativo de openCalory adaptado dentro

**Por qué Nutrito:**
1. Ya cumple «sin cuenta, datos en el móvil y sin servidor». openCalory necesita un servidor Next.js para lo más básico, que es buscar alimentos y escanear códigos.
2. Ya tiene coste por alimento, que es la mitad del trabajo de presupuesto. openCalory no tiene nada de dinero.
3. Pesa poco y se publica como archivos estáticos en GitHub Pages, igual que Táper, en el mismo origen.
4. El código de barras con Open Food Facts ya funciona desde el móvil.

**Por qué no openCalory como base:** tendría que quitarle el servidor, el catálogo de 21 MB, la IA y la sincronización. Quedaría más o menos lo que Nutrito ya es. Lo que tiene de valioso es el cálculo, que son funciones puras y se pueden adaptar a Plato sin arrastrar el resto.

**Licencias:** las dos son MIT. Mantendré los dos avisos de copyright en `LICENSE` y `THIRD_PARTY_NOTICES.md`, y una cabecera en cada archivo adaptado de openCalory. Los datos de Open Food Facts son ODbL: se citan en la app («Datos: Open Food Facts») y no se redistribuye ninguna base de datos propia.

---

## 3. Qué se reutiliza, qué se reescribe y qué se quita

| Pieza | Origen | Decisión |
|---|---|---|
| Almacenamiento local en IndexedDB + copia JSON (`localApi.ts`) | Nutrito | **Reutilizar.** Se amplía el esquema con perfil, carga, registros de hambre/energía y órdenes a Táper. |
| Open Food Facts + código de barras (`openFoodFacts.ts`, `barcode.ts`, `BarcodeScanner.tsx`) | Nutrito | **Reutilizar** tal cual, con nombres en español y búsqueda que prioriza España. |
| Diario, comidas guardadas, recientes, repetir comidas anteriores | Nutrito | **Reutilizar** y añadir un botón «Repetir ayer» y favoritos. |
| Precio y coste por gramo | Nutrito | **Reutilizar.** Es la base del coste diario y del presupuesto. |
| Tendencia de peso (EMA) + TDEE observado (`adaptive-tdee.ts`) | openCalory | **Adaptar** a Plato: mismo cálculo, otras reglas de ajuste (ver 4). |
| Mifflin-St Jeor (`goals.ts`) | openCalory | **Adaptar.** Solo la fórmula. El factor de actividad se sustituye por la carga real. |
| Cálculo de objetivos por carga (running + fuerza) | — | **Nuevo.** Es el corazón de Plato. |
| Orden para Táper y lectura de su respuesta | — | **Nuevo.** |
| Avisos sanitarios y límites seguros | — | **Nuevo.** |
| Interfaz | Nutrito | **Reescribir en español** y simplificar a 4 pantallas: Hoy, Registrar, Progreso y Ajustes. |
| Service worker para funcionar sin conexión | — | **Nuevo**, con `vite-plugin-pwa`: guarda la app en caché y Open Food Facts con estrategia de red primero. |
| Servidor Cloudflare, login, MCP, landing con three.js, modo demo, alemán | Nutrito | **Quitar.** |
| Rutas API, IA, catálogo SQLite, sincronización, Apple Health | openCalory | **No se trae.** |

---

## 4. Cómo calculará Plato (todo regulable en Ajustes)

**Calorías del día** = gasto base + extra por la carga de ese día + ajuste del objetivo
- **Gasto base:** Mifflin-St Jeor × un factor de vida diaria *sin* el ejercicio (1,3 por defecto, regulable).
- **Running (de Zancada o metido a mano):** ≈ 1 kcal × kg × km. Si hay gasto de Garmin, se usa ese número.
- **Fuerza (de Dominada o metida a mano):** según volumen o duración, unas 5 kcal/min por defecto (regulable).
- **Objetivo:** ganar músculo es superávit pequeño (+5–10 %, regulable). Mantener es 0. Perder grasa es un déficit de como máximo el 20 %.

**Macros**
- **Proteína alta y estable**, igual todos los días: 1,8–2,0 g/kg (regulable). Mínimo por comida de unos 0,3–0,4 g/kg.
- **Hidratos según el running:** día de descanso unos 3–4 g/kg, día suave unos 5 g/kg, día duro o tirada larga unos 6–7 g/kg.
- **Grasa: el resto**, con un mínimo de 0,8 g/kg y del 20 % de las calorías.

**Ajuste semanal (nada de dieta fija)**
- Con el motor de openCalory: tendencia de peso + calorías registradas → gasto real observado.
- Si en **2–3 semanas** la tendencia no va hacia el objetivo (por ejemplo, ganar músculo debería ser ~0,1–0,25 kg/semana), Plato **propone** un cambio de ±100–150 kcal. **Nunca toca la proteína:** mueve primero hidratos y luego grasa.
- Siempre con una explicación en lenguaje claro: «En 14 días tu tendencia ha subido 0,05 kg/sem y el objetivo es 0,15–0,25. Propongo +120 kcal, todo en hidratos.» Tú aceptas o descartas.
- Si la adherencia es baja (registros incompletos), **no ajusta.** Avisa de que primero hay que registrar mejor.

**Prudencia**
- Nunca por debajo del metabolismo basal ni de un mínimo absoluto (regulable hacia arriba, nunca hacia abajo).
- Al empezar, una casilla «¿Tienes alguna patología, embarazo, TCA o medicación relevante?». Si la marcas, Plato muestra un aviso fijo y no propone déficits.
- Menores de 18: no soportado.
- Texto permanente en Ajustes: Plato no sustituye a un profesional sanitario.

---

## 5. Comunicación con Táper (y con el resto de la suite)

> Es el borrador inicial. Lo que está hecho se describe en [contrato-suite.md](contrato-suite.md).

**Propuesta: un buzón en el mismo móvil.** Plato y Táper comparten origen, así que:
- Plato escribe la orden en `localStorage["suite:plato→taper"]`, un JSON con versión (`v: 1`).
- Táper, cuando esté preparado, escribe su respuesta en `localStorage["suite:taper→plato"]`.
- **Plan B** si algún día cambian de dominio: exportar o importar la orden con un enlace o un archivo, o compartir con la hoja del móvil.

**Orden de Plato a Táper (v1), un ejemplo:**
```json
{
  "v": 1, "origen": "plato", "creado": "2026-12-15T08:00:00Z",
  "dias": [{
    "fecha": "2026-12-16", "tipo": "duro",
    "kcal": 2850, "proteina_g": 150, "hidratos_g": 380, "grasa_g": 80,
    "comidas": [{"momento": "comida", "taper": true, "proteina_min_g": 35}],
    "notas": ["series por la tarde: hidratos en la comida"]
  }],
  "presupuesto": {"semana_eur": 40},
  "excluidos": ["champiñón"],
  "cocina": {"minutos_dia": 20, "lotes": true},
  "tapers_fuera": ["2026-12-16", "2026-12-17"],
  "prioridad": ["proteina", "kcal", "coste"]
}
```

**Respuesta de Táper (v1):** el menú (ids de receta y raciones), el coste estimado, y los macros y el cumplimiento por día. Si el presupuesto no da, Plato **renegocia**: baja primero los hidratos o grasas caros y propone fuentes de proteína más baratas, como huevo, legumbre, atún o pollo. **La proteína mínima no se rompe nunca.**

**Contrato para Objetivo, Zancada y Dominada:** solo **documentado** en esta fase (`docs/contrato-suite.md`), con el formato de lo que Plato espera recibir:
- `objetivo`: meta, fecha y peso objetivo.
- `zancada.carga`: km, días duros o suaves y kcal de Garmin.
- `dominada.carga`: días de fuerza y volumen.

Mientras esas apps no existan, todo esto se mete a mano en Plato.

---

## 6. Plan por fases (cada fase deja algo usable)

**Fase 0 — Esqueleto (rápida)**
Nutrito limpio y en español, solo con el modo local. PWA instalable que funciona sin conexión. Publicable en `…github.io/plato/`. Avisos de licencia.

**Fase 1 — «Qué como hoy»** → criterios 1 y 4
Configuración inicial: objetivo, peso, altura, edad, fecha, presupuesto, excluidos, tiempo de cocina y avisos sanitarios. Carga de la semana metida a mano (running: km y días duros o suaves; fuerza: días y volumen). La pantalla **Hoy** muestra calorías, proteína, hidratos y grasa del día, con el desglose «por qué» (base + running + fuerza + objetivo).

**Fase 2 — Registro y ajuste** → criterio 2
Búsqueda en Open Food Facts, código de barras, «Repetir ayer», favoritos, comidas guardadas y precio por alimento. Peso, hambre, energía y adherencia. Gráfica de tendencia y propuesta de ajuste explicada, con aceptar o descartar. Coste real por día y por semana.

**Fase 3 — Orden para Táper** → criterio 3
Generar la orden diaria o semanal en el buzón, y exportarla como plan B. **Verificar el menú:** Plato lee el menú de Táper y calcula con `recetas.json` de Táper si cumple macros y coste, con un semáforo por día. Renegociación por presupuesto sin romper la proteína.

**Fase 4 — Contrato de la suite**
Documentar los contratos con Objetivo, Zancada, Dominada y Táper. Importación manual del gasto de Garmin (escribir el número o importar CSV).

---

## 7. Decisiones que necesito de ti

1. **¿Apruebas Nutrito como base con el motor adaptado de openCalory?**
2. **Stack:** React + Vite, como Nutrito, aunque Táper sea JavaScript sin framework. Recomendado: compilar da tipos y tests, y en GitHub Pages se publica igual.
3. **Respuesta de Táper en la Fase 3:** para ver si el menú cumple sin cambiar Táper todavía, Plato tendría que **leer** `localStorage["taper-v2"]` (solo lectura) y `/taper/data/recetas.json`. Es rápido, pero depende de detalles internos de Táper. La alternativa limpia es añadir a Táper un pequeño lector del buzón y que escriba su respuesta. Eso es tocar Táper, que el prompt deja fuera de esta fase. **¿Cuál prefieres?** Mi recomendación: leer en modo solo lectura ahora, y el buzón en Táper cuando toque.
4. **¿Dónde vive el código?** ¿Repositorio nuevo `davidcaptart-glitch/plato` en GitHub Pages, o una carpeta en tu ordenador de momento?
