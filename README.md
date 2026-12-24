# Plato

Qué comer cada día según lo que entrenas: calorías, proteína, hidratos, grasa y coste. Se instala en el móvil desde el navegador, funciona sin conexión y no necesita cuenta: los datos se guardan solo en tu móvil.

**Abrir:** https://davidcaptart-glitch.github.io/plato/

Forma parte de una futura suite (Objetivo, Zancada, Dominada, Box-E, Plato, Táper), pero funciona sola.

> Plato da orientación general para adultos sanos. No sustituye a un médico ni a un dietista.

## Estado

- **Fase 0 (hecha):** app en español, instalable y sin conexión, con copia de seguridad.
- **Fase 1 (hecha):** configuración inicial, semana de entreno, objetivo del día con el desglose de cada número y límites seguros. También funcionan ya el diario, los códigos de barras, los platos guardados, el coste y el peso, que vienen de Nutrito.
- **Fase 2 (hecha):** repetir el día anterior, favoritos, hambre y energía, adherencia, coste por semana, tendencia de peso y ajuste de calorías explicado, que aceptas o descartas.
- **Fase 3 (hecha):** orden de 14 días para Táper, comprobación del menú (macros, coste y lo que no comes) y renegociación del precio sin bajar la proteína mínima. Desde el menú se apuntan los platos en el diario.
- **Fase 4 (hecha):** Plato coordina la suite. Recibe los entrenos de Dominada y Zancada, importa las actividades de Garmin Connect (CSV), detecta choques entre pierna y carreras duras, devuelve a las dos una semana común y actualiza el menú de Táper.
- **Datos fiables (0.6, hecha):** primera fase de la [auditoría](docs/auditoria-repositorios.md). Distingue lo que falta de cero, avisa de alérgenos y guarda la fuente de cada alimento.
- **Alimentos y registro rápido (0.7, hecha):** segunda fase de la auditoría. Alimentos genéricos en español y registro con una frase.
- **Seguimiento ampliado (0.8, hecha):** tercera fase. Agua, más medidas, pesajes desde un archivo y vitaminas y minerales.
- **Leer etiquetas (0.9, hecha):** cuarta fase. Una foto de la tabla nutricional rellena los valores, sin conexión y sin IA.
- **Asistente (1.0, hecha):** quinta fase. Preguntas con tus datos y cambios con tu permiso, sin conexión y sin IA.
- **Consulta (2.0, hecha):** Plato pasa a ser solo el nutricionista, con tres pantallas. Los platos y la compra se ven en Táper.

El plan completo está en [docs/propuesta.md](docs/propuesta.md).

## Tres pantallas

- **Consulta:** tu objetivo, cómo vas y qué falta para la próxima revisión.
- **Mis datos:** cuerpo, deporte, comida y compra. Lo que comes del menú llega solo de Táper; aquí solo añades lo de fuera.
- **Mi plan:** lo que necesitas hoy, de dónde sale cada número y la orden que recibe Táper.

### Objetivo

Hay diez metas: ágil, elasticidad, adelgazar, fibrado, músculo, volumen, fuerza, correr, energía y mantenerse. Se juntan hasta tres, eligiéndolas o contándolo con una frase, y Plato avisa si dos piden comer lo contrario. De la mezcla sale la estrategia de energía, lo que debería pasar y en qué se fija. Sin fecha, dura doce semanas. Está en [src/plan/metas.ts](src/plan/metas.ts).

La revisión junta las señales de ese objetivo: peso, cintura, fuerza (Dominada), ritmo (Zancada) y una pregunta semanal para la agilidad o la elasticidad, que nada mide. Si faltan datos, lo dice. Está en [src/plan/senales.ts](src/plan/senales.ts).

## Cómo calcula

Calorías = gasto en reposo (Mifflin-St Jeor) × vida diaria + running + fuerza ± objetivo. La proteína es fija, los hidratos suben con el running y la grasa es el resto, con un mínimo y un máximo. Nunca baja del gasto en reposo ni de 1500 kcal (hombres) o 1200 kcal (mujeres). Todo está en [src/plan/calculo.ts](src/plan/calculo.ts), en funciones puras con pruebas.

### Ajuste de calorías

Con al menos dos semanas de datos, Plato compara el ritmo de tu peso con el que buscas (por ejemplo, +0,1 a +0,25 kg por semana al ganar músculo, o hasta +0,15 si también buscas estar ágil). Si no encaja, propone entre 100 y 150 kcal más o menos al día, todo en hidratos. Espera otras dos semanas antes de proponer otro cambio. No propone nada si faltan registros, si no estás comiendo lo que pide el objetivo o si marcaste una condición de salud. Tampoco recorta con poca energía o mucha hambre. Está en [src/plan/ajuste.ts](src/plan/ajuste.ts).

### Cintura

En **Mis datos** puedes apuntar la cintura, si quieres. Plato la compara con la de hace unas cuatro semanas y con tu peso, para ver si lo que cambia parece grasa. A las dos semanas de la última medida, te lo recuerda en Consulta. Solo informa: no cambia las calorías ni se envía a otras apps. Está en [src/plan/cintura.ts](src/plan/cintura.ts).

### Datos fiables

- **Sin dato no es cero.** Si a un alimento le falta la fibra, los totales lo dicen: «≥ 18 g, con dato en 9 de 12 alimentos».
- **Alérgenos.** Si marcas los tuyos (los 14 de la UE), Plato avisa cuando un alimento los contiene, cuando puede llevar trazas y también **cuando no lo sabe**. Nunca dice que algo sea seguro: lee la etiqueta. Está en [src/data/alergenos.ts](src/data/alergenos.ts).
- **Fuente.** Cada alimento guarda de dónde sale, su identificador, cuándo se consultó y si lo has cambiado a mano.

### Agua, medidas, pesajes y vitaminas

- **Agua:** se apunta en Mi plan con un toque. La meta de partida es orientativa y se puede cambiar. Con una condición de salud marcada, Plato no propone ninguna ([src/plan/agua.ts](src/plan/agua.ts)).
- **Otras medidas:** pecho, brazo, cadera y muslo, en Mis datos ([src/plan/contornos.ts](src/plan/contornos.ts)).
- **Pesajes desde un archivo:** en Mis datos, «Importar de la báscula» lee un CSV con una columna de fecha y otra de peso. Si no está claro si son kilos o libras, o cuál es el día y cuál el mes, lo pregunta. No toca los días que ya tienen pesaje ([src/data/pesosCsv.ts](src/data/pesosCsv.ts)).
- **Vitaminas y minerales:** media de nueve, en Mis datos › Ver mi comida al detalle. Solo cuentan los alimentos genéricos, y por debajo del 60 % de las calorías cubiertas no se da cifra ([src/plan/micros.ts](src/plan/micros.ts)).

### Registro rápido

En **Añadir alimento** puedes escribir o dictar «dos huevos y 80 g de arroz». Plato lo separa en alimentos y enseña un borrador: nada se guarda hasta que pulsas Añadir. Si un alimento cambia mucho entre crudo y cocido, pregunta cómo lo has pesado. Los gramos de «una manzana» o «un vaso» son aproximados y se pueden corregir. Todo ocurre en el móvil, sin conexión y sin IA ([src/reconocer](src/reconocer)).

La app trae [385 alimentos genéricos](docs/alimentos-genericos.md) con valores de USDA. Para cambiar nombres o medidas, edita [scripts/genericos/lista.txt](scripts/genericos/lista.txt).

### Leer una etiqueta

Al crear o editar un alimento, **Leer etiqueta** hace una foto de la tabla nutricional y propone los valores por 100 g. La foto se lee en el móvil con [Tesseract](https://github.com/naptha/tesseract.js): no se envía ni se guarda. El lector pesa unos 6 MB, se baja la primera vez que se usa y después funciona sin conexión.

- Las cifras se comprueban con las calorías de la propia etiqueta. Lo que no cuadra o se lee mal sale marcado con «Comprueba», y lo que no se lee se queda como estaba.
- Nada se guarda hasta que pulsas Guardar. Los alérgenos no se leen de la foto.
- En 32 etiquetas simuladas que no se usaron para ajustarlo, acertó 209 de 218 valores (96 %). Marcó para comprobar unos 3 de cada 10, casi todos correctos, y uno salió mal sin marcar. Falta medirlo con fotos reales, que son más difíciles: envases curvos, brillos y letra pequeña.

El lector está en [src/reconocer/ocr.ts](src/reconocer/ocr.ts) y la interpretación, en [src/reconocer/etiqueta.ts](src/reconocer/etiqueta.ts).

### Pregunta a Plato

En Consulta, **Pregunta a Plato** responde a frases como «¿cuánta proteína me falta?», «¿por qué hoy como más?» o «¿qué ceno?». No es una IA: son reglas fijas que entienden un conjunto de preguntas y usan los mismos cálculos que el resto de la app. No usa la red ni guarda la conversación.

- **Cambios:** puede apuntar agua, peso y comida, copiar otra comida o cambiar un entreno. Enseña cómo quedaría y solo lo aplica si lo aceptas. Después se puede deshacer.
- **Ideas para comer:** usa tus platos y una lista corta de alimentos genéricos, con los gramos ajustados a lo que te queda. Descarta lo que excluyes y, si marcaste alergias, también lo que las contiene o no se sabe. Si hay menú de Táper para esa comida, lo dice primero.
- **Lo que no hace:** no baja calorías a petición y no responde a preguntas de salud; para eso remite a tu médico o dietista. Si no entiende algo, lo dice.
- **Medida:** con 167 frases que no se habían usado para ajustarlo acertó 146 (87 %). Dio una respuesta que no tocaba en 13 y no respondió en 8. Con esas frases se corrigió después, y ahora sirven de prueba.

Lo que entiende está en [src/asistente/entender.ts](src/asistente/entender.ts) y lo que responde, en [src/asistente/responder.ts](src/asistente/responder.ts).

### Orden a Táper

Plato manda qué necesitas y [Táper](https://davidcaptart-glitch.github.io/taper/) propone los platos cuando lo aceptas allí. Se hablan dentro del móvil, sin servidor, o con un archivo si no comparten datos (otro móvil, o iPhone con las apps instaladas). El formato está en [docs/contrato-suite.md](docs/contrato-suite.md) y la lógica, en [src/suite/taper.ts](src/suite/taper.ts). Táper cuenta también lo que has comido y comprado ([src/suite/comido.ts](src/suite/comido.ts)).

### Entrenos de otras apps

En **Consulta › Tu semana de entrenos**, o en **Ajustes › Traer entrenos de Garmin y otras apps**. Box-E manda tus sesiones de boxeo. Dominada y Zancada mandan también tus marcas y tiempos, para la revisión. La lógica está en [src/suite/entrenos.ts](src/suite/entrenos.ts) y el formato, en [docs/contrato-suite.md](docs/contrato-suite.md).

## Web de presentación

Está en [public/landing/](public/landing/) y se publica en `/plato/landing/`, con el estilo de la de Táper. No forma parte de la app: el service worker no la guarda. Las pantallas son capturas reales con datos inventados; se rehacen con `npm run build && node scripts/capturas-web.mjs`.

## Desarrollo

```
npm install
npm run dev      # en local
npm run check    # tipos
npm test         # pruebas del cálculo y los datos
npm run build && npm run e2e   # prueba completa en Chrome
```

Si las otras apps están al lado (`../Taper`, `../Dominada`, `../Zancada`, `../Box-E`, o en `TAPER_DIR`, `DOMINADA_DIR`, `ZANCADA_DIR` y `BOXE_DIR`), la prueba completa las abre también juntas.

Al subir a `main`, GitHub Actions pasa los tipos y las pruebas y publica en GitHub Pages.

`scripts/sw.js` es la plantilla del service worker. Comparte dominio con Táper, así que solo toca las cachés `plato-*` y vuelve a guardar lo que falte si otra app las borra.

## Licencias

MIT. Incluye código de Nutrito, openCalory y dietry (MIT) y datos de USDA FoodData Central (dominio público), usa Tesseract (Apache 2.0) y consulta Open Food Facts (ODbL): ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
