# Plato: auditoría y hoja de ruta

23 de diciembre de 2026. Fase de análisis: **no incluye cambios de código**.

## Resumen

1. **Plato ya cubre bien el cálculo.** Ninguno de los 14 repositorios mejora su motor. Tampoco conviene cambiar de tecnología.
2. **Lo que falta de verdad son datos.** No hay alimentos genéricos en español, ni alérgenos estructurados, ni micronutrientes. Además, un dato desconocido se guarda como 0.
3. **Los menús deben seguir en Táper.** Táper ya tiene 558 recetas, precios, 14 alérgenos y lista de la compra. Otro planificador en Plato lo duplicaría.
4. **La IA debe ser opcional y proponer, nunca calcular.** En un estudio con 802 comidas pesadas, los ocho modelos estimaron de menos la proteína en las fotos, justo el dato que más importa aquí.
5. **Solo cuatro de los 14 aportan algo directo:** openCalory, dietry, foodscribe (ideas) y food-diary (ideas). Los demás son referencia o se descartan.
6. **Strava queda descartado** si Plato va a tener IA: su política lo prohíbe. Garmin sí es posible, pero necesita un servidor propio pequeño.

**Primer paso recomendado:** la fase 1, «Datos fiables». No necesita servidor, IA ni dependencias nuevas, y todas las demás se apoyan en ella.

### Cómo leer este documento

- **Clasificación:** IMPLEMENTAR (hacerlo nosotros), ADAPTAR (partir de código ajeno con su aviso), INSPIRARSE (solo la idea) y DESCARTAR.
- **(NV):** no verificado. Hay que comprobarlo antes de usarlo.
- **Alcance:** leí ficha, README, estructura y licencia de los 14, y los archivos clave de 10. No instalé ni ejecuté ninguno. La calidad es una valoración por lectura, no una medición.
- **No soy abogado.** Antes de vender Plato o abrirlo a otras personas, las licencias y la protección de datos necesitan una revisión legal.

---

## 1. Estado actual de Plato

### Arquitectura

App web instalable, sin servidor ni cuenta, publicada como archivos estáticos en GitHub Pages. La versión 0.5 está en local, sin guardar en git; la publicada es la 0.4.

| Capa | Carpeta | Líneas | Qué hace |
|---|---|---|---|
| Pantallas | `src/pages`, `src/components` | 5.670 | Hoy, diario, alimentos, platos, progreso, entrenos, Táper y ajustes |
| Motor | `src/plan` | 680 | Calorías, macros, ajuste semanal y cintura. Funciones puras |
| Suite | `src/suite` | 670 | Buzón, órdenes a Táper, entrenos de Dominada, Zancada y Garmin |
| Datos | `src/data`, `src/lib`, `src/hooks` | 2.225 | Alimentos, diario, almacenamiento y Open Food Facts |
| Pruebas | `src/test`, `scripts` | 1.640 | 110 pruebas unitarias y 8 recorridos en navegador, todas correctas hoy |

**Tecnologías:** React 18, TypeScript, Vite 8, Tailwind 3, Radix, recharts y zxing (código de barras). Licencia MIT.

**Modelo de datos:** un único registro en IndexedDB con alimentos, historial de precios, diario, platos, pesos y plan. Se exporta e importa como JSON.

### Funciones por área

| Área | Ya existe | Falta |
|---|---|---|
| Perfil | Objetivo, límites, aviso de salud, presupuesto, exclusiones | Alérgenos y dieta como datos estructurados |
| Alimentos | Manuales, Open Food Facts, código de barras, precios | Genéricos en español, alérgenos, raciones caseras, micronutrientes |
| Nutrición | Mifflin, carga diaria, macros, mínimos, ajuste según tendencia | Referencias de micronutrientes |
| Menús | Orden a Táper, comprobación y renegociación | Nada que deba vivir en Plato |
| Seguimiento | Peso, cintura, hambre, energía, coste, cumplimiento | Agua, importar pesos, otras medidas |
| Reconocimiento | Código de barras | Texto libre, etiqueta, foto, voz |
| IA | – | Todo |
| Integraciones | Dominada, Zancada, Táper, CSV de Garmin | Garmin directo, datos de salud del móvil |

### Puntos débiles encontrados

| # | Hallazgo | Consecuencia | Prioridad |
|---|---|---|---|
| 1 | Un nutriente ausente se convierte en 0 (`num()` en `src/lib/nutrition.ts`) | «Sin dato de fibra» parece «sin fibra». Los totales salen bajos sin avisar | **Alta** |
| 2 | Las exclusiones son texto libre, y Táper ya trabaja con alérgenos estructurados | Para una alergia, el texto no es seguro: «leche» no detecta «suero lácteo» | **Alta** |
| 3 | El origen del alimento es solo `api` o `manual` | No se sabe de qué base ni de qué fecha viene cada dato | **Alta** |
| 4 | Los avisos citan `Venky-94/openCalory` como origen; el más antiguo es `NathanP278/openCalory` (creado el 14/11, frente al 6/12) | El texto de licencia y el titular son correctos; conviene añadir el enlace original | Media |
| 5 | Se usa la versión 2 de la API de Open Food Facts, que su documentación marca como obsoleta | Sigue funcionando, pero habrá que migrar a la 3 | Media |
| 6 | No se muestran las fuentes ni la cobertura de los totales | El usuario no puede valorar cuánto fiarse | Media |
| 7 | Un solo archivo JavaScript de 916 kB | La primera carga es lenta. Las gráficas podrían cargarse aparte | Baja |
| 8 | Todo se guarda en un único registro | Vale para una persona. No serviría para guardar fotos | Baja |

**Duplicidades:** no hay motores repetidos. Los solapamientos están entre apps y se resuelven manteniendo el reparto actual: Táper planifica, Zancada y Dominada entrenan, Plato decide y coordina.

---

## 2. Inventario de repositorios

Datos de GitHub del 23/12/2026.

| Repositorio | Licencia | Tecnología | ★ | Commits / autores | Último cambio | Archivos de prueba |
|---|---|---|---|---|---|---|
| [NathanP278/openCalory](https://github.com/NathanP278/openCalory) | MIT; datos ODbL | Next.js, TypeScript | 303 | 235 / 3 | 21/12/2026 | 80 |
| [pkirilin/food-diary](https://github.com/pkirilin/food-diary) | AGPL-3.0 | .NET, React | 31 | 1.641 / 2 | 19/12/2026 | 187 |
| [tcriess/dietry](https://github.com/tcriess/dietry) | MIT | Flutter, PostgreSQL | 4 | 410 / 1 | 20/12/2026 | 48 |
| [kcal-app/kcal](https://github.com/kcal-app/kcal) | MPL-2.0 | PHP, Laravel | 359 | 484 / 5 | 19/12/2026 | 33 |
| [vladimirvalcourt/opennutritracker](https://github.com/vladimirvalcourt/opennutritracker) | GPL-3.0 | Flutter | 2 | 1.000 / 31 | 30/06/2026 | 80 |
| [zakaria-narjis/nutrimind](https://github.com/zakaria-narjis/nutrimind) | Apache-2.0 | Python, React | 258 | 109 / 1 | 21/03/2026 | 8 |
| [HumbleNutri/HumbleNutri](https://github.com/HumbleNutri/HumbleNutri) | Apache-2.0 | Python | 1 | 186 / 1 | 07/06/2025 | 0 |
| [amalbashar/nutrimind](https://github.com/amalbashar/nutrimind) | Apache-2.0 | Python, React | 1 | 1 / 1 | 02/06/2026 | No concluyente |
| [dcsid/meal-plan-autopilot](https://github.com/dcsid/meal-plan-autopilot) | **Sin licencia** | Flask | 0 | 6 / 1 | 20/07/2026 | 5 |
| [openfoodfacts-server](https://github.com/openfoodfacts/openfoodfacts-server) | AGPL-3.0; datos ODbL | Perl | 1.234 | 37.336 / 100+ | 23/12/2026 | 50+ |
| [food-ingredients-database](https://github.com/EduardoAC/food-ingredients-database) | Apache-2.0 | TypeScript | 4 | 18 / 2 | 20/03/2026 | 7 |
| [usda_fdc_python](https://github.com/mcgarrah/usda_fdc_python) | MIT | Python | 1 | 36 / 2 | 13/07/2026 | 14 |
| [tomcv/nutrimetrics](https://github.com/tomcv/nutrimetrics) | MIT | Python | 8 | 15 / 1 | 06/04/2023 | 0 |
| [harsha-gouda/foodscribe](https://github.com/harsha-gouda/foodscribe) | **Sin licencia** | Python | 4 | 31 / 1 | 05/11/2026 | 4 |

### Fichas

#### openCalory · ADAPTAR
- **Arquitectura:** Next.js con datos locales (Dexie) y rutas de servidor para la IA. El catálogo es SQLite con búsqueda en WebAssembly.
- **Funciones:** 130.362 alimentos, micronutrientes, lectura de etiqueta y de foto con corrección antes de guardar, gasto adaptativo, y paso de Apple Health mediante Atajos.
- **Calidad:** alta. Módulos separados, validación estricta de lo que devuelve la IA, 80 archivos de prueba y publicación automática. Es muy reciente: seis semanas.
- **Dependencias:** muchas (Next 16, React 19, Dexie, zustand, zod, libsql).
- **Reutilizable:** esquemas de validación de la IA (`ai/schemas.ts`), instrucciones de lectura de etiqueta, limpieza de nombres y raciones.
- **Adaptación:** quitar Next y el servidor. zod no es imprescindible: Plato ya valida a mano.
- **Riesgos:** el catálogo (21 MB comprimido) es ODbL y está pensado para otros países. No conviene copiarlo.

#### dietry · ADAPTAR
- **Arquitectura:** Flutter con servicios separados de la interfaz y base de datos en la nube.
- **Funciones:** objetivos, agua, medidas corporales, Health Connect y Apple Health, y descripción de comidas sin IA o con un modelo en el móvil.
- **Calidad:** buena. 48 archivos de prueba, con los casos difíciles bien comentados. Un solo autor. Parte de la versión en la nube es privada.
- **Reutilizable:** `meal_description_parser.dart` separa una frase en alimentos, cantidades y raciones **en español**, sin conexión. Es lo más aprovechable de los 14.
- **Adaptación:** traducir de Dart a TypeScript, ampliar el vocabulario español y añadir pruebas propias.
- **Riesgos:** bajos. Hay que conservar el aviso MIT. El acceso a datos de salud es nativo y no sirve en una web.

#### food-diary · INSPIRARSE
- **Arquitectura:** .NET por capas con React; requiere servidor.
- **Funciones:** diario, foto a nutrición, y un acceso de solo lectura para asistentes de IA.
- **Calidad:** la mejor del grupo: 187 archivos de prueba y publicación automática.
- **Ideas:** cada total indica cuántos alimentos tienen el dato («9 de 12»), y desconocido no es cero. Sus herramientas para IA están muy bien descritas y limitan el rango de fechas.
- **Riesgos:** AGPL. No se puede copiar código sin cambiar la licencia de Plato.

#### foodscribe · INSPIRARSE
- **Arquitectura:** la IA separa el texto en alimentos, un buscador los enlaza con USDA y un cálculo fijo da los nutrientes. **Es el patrón que pides.**
- **Calidad:** buena idea y código claro; proyecto de investigación, pocas pruebas y muchas dependencias de Python.
- **Idea clave:** evitar que «arroz cocido» se enlace con arroz seco, cuyos valores por 100 g son varias veces mayores.
- **Riesgos:** **sin licencia, así que no se puede reutilizar código**. Solo la idea.

#### kcal · INSPIRARSE
- **Arquitectura:** Laravel clásico con servidor; usuarios, recetas y diario.
- **Calidad:** madura, con pruebas e integración continua.
- **Ideas:** conversión entre unidades de peso y volumen, y recetas hechas de otras recetas.
- **Riesgos:** MPL-2.0 obliga a mantener abiertos los archivos copiados. PHP no encaja en Plato.

#### opennutritracker · INSPIRARSE
- **Arquitectura:** Flutter, con el diario en el móvil y parte de los alimentos en la nube. Es una copia del [original](https://github.com/simonoppowa/OpenNutriTracker) (3.288 ★, activo), que es el que hay que seguir.
- **Funciones:** micronutrientes, agua, ayuno y cifrado local.
- **Calidad:** buena en el original; la copia lleva seis meses parada.
- **Ideas:** pantalla de micronutrientes y copias cifradas.
- **Riesgos:** GPL-3.0, incompatible con copiar código y seguir siendo MIT.

#### openfoodfacts-server · INSPIRARSE (código), ya integrado (datos)
- **Arquitectura:** gran aplicación Perl con API pública.
- **Calidad:** proyecto de referencia, con más de cien autores y muy activo.
- **Uso en Plato:** seguir consultando su API y aprovechar los alérgenos e ingredientes, que hoy ignoramos.
- **Riesgos:** los datos los aportan voluntarios, sin garantía. En una consulta de prueba, un producto real devolvió alérgenos e ingredientes vacíos: **vacío no significa «sin alérgenos»**.

#### food-ingredients-database · DESCARTAR
- **Qué es:** herramienta que descarga y trocea datos de USDA en JSON.
- **Calidad:** ordenada, pero incluye bibliotecas de prueba (faker, msw) como dependencias de uso.
- **Motivo:** USDA se puede descargar directamente. La idea de trocear los datos sí es válida.

#### usda_fdc_python · INSPIRARSE
- **Qué es:** cliente de USDA con catálogo de nutrientes, análisis de recetas y pruebas.
- **Uso:** su tabla de identificadores de nutrientes ayuda a preparar nuestra base. Solo como referencia al generar datos; Python no entra en la app.
- **Riesgos:** bajos. MIT, mantenimiento de dos personas.

#### nutrimetrics · DESCARTAR
- **Qué es:** cálculos nutricionales con tablas de referencia y unos cien alimentos.
- **Motivo:** parado desde 2023, sin pruebas y con **referencias antiguas**. Por ejemplo, 5 µg de vitamina D para hombre, cuando la referencia de EE. UU. es de 15 µg desde 2011.

#### zakaria-narjis/nutrimind · DESCARTAR
- **Qué es:** recomendador por parecido sobre 500.000 recetas de Food.com.
- **Motivo:** el objetivo de macros de cada comida se rellena con **números al azar** dentro de un rango (`nutrition.py`). Contradice el cálculo reproducible de Plato.
- **Riesgos:** las recetas vienen de Kaggle/Food.com, con derechos sin aclarar. La licencia del código no cubre esos datos.

#### amalbashar/nutrimind · DESCARTAR
- **Qué es:** copia del anterior con límites para diabetes e hipertensión.
- **Motivo:** un solo commit con las dependencias dentro (23.483 archivos), hereda sus problemas y entra en terreno médico.

#### HumbleNutri · INSPIRARSE
- **Qué es:** menús semanales que combinan recomendación y programación lineal (`optimize_LP.py`).
- **Calidad:** de investigación. Sin pruebas y parado desde junio de 2025.
- **Idea:** plantear el menú como un problema con límites. Si alguna vez hace falta, **iría en Táper**.
- **Riesgos:** reglas clínicas que no debemos copiar.

#### meal-plan-autopilot · INSPIRARSE
- **Qué es:** planificador que puntúa cada receta según despensa, macros y variedad, y explica por qué la elige.
- **Calidad:** legible y con pruebas, pero es un prototipo de seis commits. Busca alérgenos dentro del nombre del ingrediente, que **no es seguro**.
- **Riesgos:** **sin licencia**: no se puede copiar nada. Táper ya hace lo principal.

### Otros proyectos encontrados

| Proyecto | Licencia | Interés | Decisión |
|---|---|---|---|
| [bissbilanz](https://github.com/OrellBuehler/bissbilanz) | PolyForm no comercial | El más parecido a la meta: web, etiqueta en el móvil, 43 nutrientes y asistente | INSPIRARSE |
| [SparkyFitness](https://github.com/CodeWithCJ/SparkyFitness) (7.562 ★) | Propia, no comercial | Diario completo con IA e integraciones | INSPIRARSE |
| [wger](https://github.com/wger-project/wger) (7.452 ★) | AGPL-3.0 | Entrenamiento y nutrición | INSPIRARSE |
| [Mealie](https://github.com/mealie-recipes/mealie), [Tandoor](https://github.com/TandoorRecipes/recipes) | AGPL; Tandoor además limita la venta | Recetas y compra; ya lo cubre Táper | DESCARTAR |
| [Grocy](https://github.com/grocy/grocy) (9.801 ★) | MIT | Despensa; ideas para Táper | INSPIRARSE |
| [jsLPSolver](https://github.com/JWally/jsLPSolver), [highs-js](https://github.com/ERGO-Code/highs-js) | Unlicense, MIT | Optimización en el navegador, para Táper | En reserva |
| [tesseract.js](https://github.com/naptha/tesseract.js) (38.914 ★) | Apache-2.0 | Leer etiquetas sin enviar la foto | Usado en la 0.9 |
| [openScale](https://github.com/oliexdev/openScale) (2.758 ★) | GPL-3.0 | App Android para básculas; usarla aparte e importar sus datos | INSPIRARSE |
| [python-garminconnect](https://github.com/cyberjunky/python-garminconnect) (3.353 ★), [garth](https://github.com/matin/garth) | MIT | Acceso no oficial a Garmin | DESCARTAR: priorizas lo oficial |
| [FIT SDK de Garmin](https://github.com/garmin/fit-javascript-sdk) | Propia de Garmin | Leer archivos del reloj; Zancada ya los importa | DESCARTAR |
| [PulsHealth](https://github.com/PulsHealth/pulshealth) | Apache-2.0 | Exporta Apple Health; app nativa | INSPIRARSE |

---

## 3. Comparativa técnica

✔ completo · ◐ parcial · – no consta. Según lectura y documentación del proyecto.

| | Plato | openCalory | dietry | food-diary | OpenNutriTracker | kcal | foodscribe | HumbleNutri |
|---|---|---|---|---|---|---|---|---|
| Funciona sin servidor propio | ✔ | ✔ (salvo la IA) | – | – | ◐ | – | ✔ | ✔ |
| En español | ✔ | – | ✔ | – | ◐ (NV) | – | – | – |
| Alimentos genéricos incluidos | – | ✔ | ✔ | – | ✔ | – (NV) | ✔ | ◐ |
| Micronutrientes | – | ✔ | – (solo en su versión privada) | – | ✔ | – | ✔ | ◐ |
| Objetivo según entrenamiento | ✔ | ◐ | ◐ | – | ◐ | – | – | – |
| Ajuste por tendencia de peso | ✔ | ✔ | – | – | – | – | – | – |
| Explica el cálculo | ✔ | ◐ | – | – | – | – | – | – |
| Menús y compra | ✔ (Táper) | ◐ (sugiere comidas con IA) | – | – | – | – | – | ◐ |
| Coste | ✔ | – | – | – | – | – | – | – |
| Texto libre | – | – (NV) | ✔ | – | – | – | ✔ | – |
| Foto con IA | – | ✔ | – | ✔ | – | – | – | – |

**Conclusión:** Plato ya destaca en carga de entrenamiento, coste, explicaciones y coordinación. Va por detrás en datos de alimentos y en rapidez para registrar.

---

## 4. Licencias y condiciones

### Código

| Licencia | Proyectos | ¿Copiar en Plato (MIT)? |
|---|---|---|
| MIT, Apache-2.0, Unlicense | openCalory, dietry, nutrimind, HumbleNutri, usda_fdc, jsLPSolver, tesseract.js | Sí, con sus avisos |
| MPL-2.0 | kcal | Solo manteniendo esos archivos bajo MPL. Evitar |
| GPL, AGPL | food-diary, OpenNutriTracker, Open Food Facts, wger, openScale | **No** sin cambiar la licencia. Requiere tu autorización |
| No comercial | SparkyFitness, bissbilanz | **No** |
| Sin licencia | meal-plan-autopilot, foodscribe | **No**: todos los derechos reservados |

### Datos nutricionales

| Fuente | Condiciones | Uso en Plato |
|---|---|---|
| [USDA FoodData Central](https://fdc.nal.usda.gov/api-guide) | Dominio público (CC0); piden citar la fuente | ✔ Incluir una selección |
| [Ciqual (Francia)](https://www.data.gouv.fr/datasets/table-de-composition-nutritionnelle-des-aliments-ciqual-2020) | La edición 2020 figura con Licencia Abierta: exige citar. La nueva versión la sustituye; su web estaba en mantenimiento hoy, licencia **(NV)** | ✔ Preferida para alimentos europeos, tras confirmarla |
| [BEDCA (España)](https://www.bedca.net/bdpub/UsoBD.pdf) | Uso personal, educativo o no comercial; no modificable; otro uso requiere permiso | ✘ **No incluir**. Plato es público y MIT permite uso comercial. Se puede pedir permiso |
| [Open Food Facts](https://world.openfoodfacts.org/terms-of-use) | ODbL: citar y compartir igual la base derivada. Fotos CC BY-SA | ✔ Consulta en vivo, como ahora. **No mezclar** con la base propia |
| Food.com (Kaggle) | Derechos sin aclarar | ✘ |
| Referencias de micronutrientes de la EFSA | Condiciones de reutilización **(NV)** | Comprobar antes de la fase 3 |

### Servicios

| Servicio | Lo comprobado | Decisión |
|---|---|---|
| [API de Open Food Facts](https://openfoodfacts.github.io/openfoodfacts-server/api/) | 15 lecturas y 10 búsquedas por minuto e IP. Prohíbe buscar mientras se escribe. Pide identificar la app | Plato cumple el modo de búsqueda: solo consulta al pulsar |
| API de USDA | 1.000 consultas por hora e IP; admite llamadas desde el navegador | Mejor datos incluidos: funcionan sin conexión y sin clave |
| Garmin personal | Gratis según terceros; uso propio, no comercial. No admite llamadas desde una web (comprobado antes en Zancada) | Necesita servidor. Leer sus condiciones adicionales **(NV)** |
| [Garmin para empresas](https://developer.garmin.com/gc-developer-program/overview/) | Solo organizaciones, con aprobación | Solo si Plato se comercializa |
| [Strava](https://www.strava.com/legal/api_policy) | Prohíbe usar sus datos con IA, incluso derivados o introducidos en una conversación; también limita analizarlos | **DESCARTAR** |
| Apple Health y Health Connect | Solo apps nativas | No accesibles desde Plato. Vía intermedia: archivo exportado |

---

## 5. Componentes reutilizables

| Oportunidad | Origen | Tipo | Decisión |
|---|---|---|---|
| Desconocido ≠ 0 y cobertura de los totales | food-diary | Idea | **IMPLEMENTAR** |
| Alérgenos estructurados, los mismos 14 que Táper | Táper | Código propio | **IMPLEMENTAR** |
| Procedencia de cada dato | Tu requisito | Diseño propio | **IMPLEMENTAR** |
| Base de alimentos genéricos en español | USDA, Ciqual | Datos | **IMPLEMENTAR** |
| Interpretar «dos huevos y 80 g de arroz» | dietry | Código | **ADAPTAR** |
| Distinguir crudo y cocido | foodscribe | Idea | **INSPIRARSE** |
| Raciones caseras | openCalory, kcal | Algoritmo | **ADAPTAR** (openCalory) |
| Validar respuestas de la IA | openCalory | Código | **ADAPTAR** |
| Lectura de etiqueta y foto | openCalory | Código | **ADAPTAR** |
| Agua y otras medidas | dietry, OpenNutriTracker | Idea | **IMPLEMENTAR** |
| Panel de micronutrientes | OpenNutriTracker | Idea | **INSPIRARSE** |
| Herramientas de lectura para el asistente | food-diary | Idea | **INSPIRARSE** |
| Menús por programación lineal | HumbleNutri, jsLPSolver | Algoritmo | En reserva, en Táper |
| Recomendador por parecido | nutrimind | Algoritmo | **DESCARTAR** |
| Otro motor de calorías | Varios | – | **DESCARTAR**: ya existe |
| Otro planificador en Plato | Varios | – | **DESCARTAR**: es Táper |

---

## 6. Arquitectura propuesta

Los ocho motores encajan con las carpetas actuales. **No hace falta reescribir**: cinco ya existen, uno vive en Táper y dos son nuevos.

| Motor | Dónde | Estado |
|---|---|---|
| Perfil | `src/plan` (tipos y normalización) | Existe; añadir alérgenos y dieta |
| Alimentos | `src/data` | Existe; añadir base genérica y procedencia |
| Nutrición | `src/plan` | Existe; no se toca salvo micronutrientes |
| Menús | **Táper**, a través de `src/suite/taper.ts` | Existe |
| Seguimiento | `src/plan`, `src/data` | Existe; ampliar |
| Integraciones | `src/suite` | Existe; ampliar |
| Reconocimiento | `src/reconocer` | Nuevo |
| IA | `src/ia` | Nuevo y opcional |

```mermaid
flowchart TD
  U[Usuario] --> P[Pantallas]
  P --> C[Contexto nutricional común]
  C --> PE[Perfil]
  C --> AL[Alimentos]
  C --> NU[Nutrición: cálculo fijo]
  C --> SE[Seguimiento]
  C --> IN[Integraciones]
  R[Reconocimiento] -->|propone| B[Borrador]
  IA[IA opcional] -->|propone| B
  B -->|el usuario confirma| C
  IA -.->|solo lectura| C
  IN <--> T[Táper: menús]
  IN <--> D[Dominada]
  IN <--> Z[Zancada]
```

**Contexto común:** una función que reúne perfil, objetivo del día, lo comido, lo que queda, tendencia y restricciones. La usarán las pantallas y la IA, de modo que ambas vean las mismas cifras.

### Reglas

1. **Las cifras salen de los motores.** La IA identifica, pregunta y explica; no fija calorías ni macros.
2. **Nada entra sin confirmación.** Foto, etiqueta, texto e IA generan un borrador editable.
3. **Permisos separados.** Leer y modificar se autorizan por separado, y cada cambio se puede deshacer.
4. **La IA no puede saltarse los límites** de salud, alergias ni mínimos: los comprueba el motor después.
5. **Todo lo esencial funciona sin conexión y sin IA.**
6. **Cada dato conserva** su fuente, su versión y su fecha.

---

## 7. Mapa de integración

| Origen | Entra por | Pasa por | Llega a |
|---|---|---|---|
| USDA y Ciqual | Script que genera un archivo, fuera de la app | Revisión y nombres en español | Alimentos |
| Open Food Facts | Consulta al pulsar o escanear | Alérgenos, cobertura y fecha | Alimentos |
| Texto o dictado | Interpretador local | Buscador y borrador | Diario |
| Etiqueta o foto | IA o lectura local | Validación y borrador | Alimentos o diario |
| Pesos de la báscula | Archivo CSV | Vista previa y duplicados | Seguimiento |
| Garmin | CSV hoy; pasarela en el futuro | Propuesta que aceptas | Entrenos |
| Dominada y Zancada | Buzón actual | Semana compartida | Nutrición |
| Táper | Buzón actual | Orden con alérgenos estructurados | Menú |

Ampliar la orden a Táper con alérgenos cambia el contrato. Debe ser un **campo añadido y opcional**, para que la versión actual de Táper siga funcionando.

---

## 8. Hoja de ruta

Cada fase es una versión que se puede usar, con sus pruebas, y que se aprueba por separado. El tamaño es relativo.

| Fase | Qué obtienes | Tamaño | Dependencias nuevas | Necesita de ti |
|---|---|---|---|---|
| **1. Datos fiables** (0.6) | Totales que avisan si faltan datos, 14 alérgenos, fuente visible, API v3 | Medio | Ninguna | Aprobación |
| **2. Alimentos y registro rápido** (0.7) | Cientos de alimentos genéricos en español y «dos huevos y 80 g de arroz» | Grande | Ninguna | Hecha en la 0.7. Solo con USDA: la tabla francesa Ciqual no se pudo descargar ni confirmar su licencia. Falta que revises [los nombres](alimentos-genericos.md) |
| **3. Seguimiento ampliado** (0.8) | Agua, medidas, importar pesos y micronutrientes | Medio | Ninguna | Hecha en la 0.8. Referencias de la UE (Reglamento 1169/2011) en vez de las de la EFSA. Falta probarla con un CSV real de tu báscula |
| **4. Leer etiquetas** (0.9) | Fotografiar la tabla nutricional y corregir | Medio | tesseract.js (Apache 2.0) | Hecha en la 0.9, solo etiquetas y sin IA. Falta probarla con fotos reales |
| **5. Asistente** (1.0, hecha) | Preguntas con tus datos y cambios con permiso | Grande | Ninguna | Decidido: sin IA, no se envía nada |
| **6. Conexiones directas** | Garmin automático | Grande | Servidor pequeño | Aceptar el servidor y las condiciones |

### Fase 1 en detalle

1. Los nutrientes admiten «sin dato», y los registros antiguos se conservan sin inventar nada.
2. Los totales muestran la cobertura: «fibra: 18 g, con dato en 9 de 12 alimentos».
3. Alérgenos en el perfil con tres respuestas: contiene, no declarado y **desconocido**. Desconocido siempre avisa.
4. Los alérgenos se envían a Táper como campo opcional.
5. Cada alimento guarda fuente, identificador y fecha.
6. Paso a la versión 3 de Open Food Facts y corrección del aviso de openCalory.

**Terminada cuando:** una copia de la 0.5 se importa sin pérdidas, los objetivos diarios no cambian ni una caloría y pasan todas las pruebas actuales y las nuevas.

**Antes de empezar:** conviene guardar la 0.5 en git, porque ahora solo existe en este ordenador.

### Voz

No hace falta construirla: el **dictado del teclado** del móvil ya escribe el texto, y la fase 2 lo interpreta.

### Coste de la IA

Estimación propia, con [precios de hoy](https://platform.claude.com/docs/en/about-claude/pricing): una foto con unos 2.500 tokens de entrada y 500 de salida costaría cerca de **0,01 $** con Claude Sonnet 5.6. Cinco al día serían 1,5 $ al mes. La compra mínima de crédito es de 5 $. Hay que medirlo con fotos reales y comparar proveedores.

---

## 9. Dependencias entre módulos

```mermaid
flowchart LR
  F1[1. Datos fiables] --> F2[2. Alimentos y registro]
  F1 --> F3[3. Seguimiento]
  F2 --> F4[4. Etiqueta y foto]
  F2 --> F5[5. Asistente]
  F3 -.-> F5
  F4 --> F5
  S[Decisión: servidor] --> F6[6. Conexiones]
```

- **La fase 1 es obligatoria.** Sin «sin dato» ni procedencia, las demás amplifican el error.
- **La 2 va antes que la IA.** La IA necesita una base propia con la que enlazar lo que reconoce.
- **El agua y las medidas pueden adelantarse.** Los micronutrientes esperan a la fase 2.
- **La 6 es independiente.** Zancada ya diseñó una pasarela para Garmin en `docs/ZANCADA_CONNECT.md`. Debe haber **una sola** para toda la suite.

---

## 10. Riesgos y recomendaciones

| Riesgo | Nivel | Cómo se reduce |
|---|---|---|
| Alérgeno no detectado por datos incompletos | **Alto** | «Desconocido» siempre avisa. Plato nunca dirá «seguro»: hay que leer la etiqueta |
| La foto calcula mal | **Alto** | Borrador obligatorio, cantidades editables y proteína tratada como dudosa |
| La clave de IA queda en el navegador | **Alto** | Solo tu clave, con límite de gasto, fuera de las copias. Si hay más usuarios, servidor |
| Datos de salud enviados a terceros | **Alto** | IA apagada de inicio, vista previa de lo que se envía y mínimo necesario |
| Mezclar bases con licencias distintas | Medio | Base propia separada de Open Food Facts |
| Romper datos al cambiar el modelo | Medio | Migración probada con copias reales y copia previa automática |
| Entrar en terreno de producto sanitario | Medio | No tratar enfermedades ni prometer resultados médicos; mantener el aviso de salud |
| Crecer demasiado para una persona | Medio | Una fase cada vez y sin dependencias que no aporten |
| Perder el trabajo local de la 0.5 | Medio | Guardarlo antes de la fase 1 |

Sobre las fotos: en [el estudio citado](https://arxiv.org/abs/2610.26538) (prepublicación, octubre de 2026), el error medio diario fue moderado en cinco de los ocho modelos, pero comida a comida varió mucho. La proteína se quedó corta sobre todo en los platos con más proteína. Para Plato, la **etiqueta es mejor primer uso que la foto del plato**.

### Decisiones que quedan para más adelante

1. **IA (fase 4):** decidido, solo lectura local de etiquetas. Fotografiar platos queda fuera.
2. **Servidor (fase 6):** aceptar uno pequeño para Garmin o seguir con archivos.
3. **BEDCA:** pedir permiso o trabajar solo con USDA y Ciqual. Recomiendo lo segundo.
4. **Uso futuro:** personal o producto para otros. Cambia licencias, Garmin, IA y protección de datos.

Ninguna impide empezar la fase 1.
