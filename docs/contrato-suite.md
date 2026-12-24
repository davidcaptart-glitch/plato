# Contrato de datos de Plato con la suite

Cada app funciona sola. Si hay varias en el mismo móvil, **Plato las coordina**, sin cuenta ni servidor:

```
Zancada ──carreras──▶         ──orden──▶ Táper
                      Plato
Dominada ──fuerza───▶         ◀──menú───
Box-E ─────boxeo────▶
   ▲                    │
   └── semana común ────┴──▶ Dominada, Zancada y Box-E
```

Las demás solo hablan con Plato, nunca entre ellas. Plato junta los entrenos, detecta si chocan, les devuelve una semana común y pide a Táper el menú que toca.

| Mensaje | Escribe | Lee | Estado |
|---|---|---|---|
| `plato.orden.v1` | Plato | Táper | Hecho (Plato 0.3, Táper v124) |
| `taper.menu.v1` | Táper | Plato | Hecho (Táper v124, Plato 0.3) |
| `plato.semana.v1` | Plato | Dominada, Zancada y Box-E | Hecho (Plato 0.5, Dominada 6, Zancada 4, Box-E 4) |
| `dominada.carga.v1` | Dominada | Plato | Hecho (Dominada 6) |
| `zancada.carga.v1` | Zancada | Plato | Hecho (Zancada 4) |
| `boxe.carga.v1` | Box-E | Plato | Hecho (Box-E 4, Plato 2.1) |
| `objetivo.meta.v1` | Objetivo | Plato | Propuesta: la app Objetivo aún no existe |

## Reglas

1. **Transporte A, mismo dominio.** Base IndexedDB `suite`, almacén `buzon`, clave = `esquema`. Se abre sin número de versión y se cierra al terminar, para no bloquear a las demás.
2. **Transporte B, archivo.** El mismo documento en un `.json`. Hace falta entre móviles distintos y en iPhone, donde cada app instalada guarda sus datos aparte. Al abrir un archivo, la app lo deja en su buzón tal cual.
3. Cada app escribe solo sus claves. La única excepción es la regla 2.
4. **Ni peso ni motivos.** Plato manda lo que hay que comer y lo que no puede llevar, nunca por qué. Los alérgenos del perfil son un dato de salud: van en `excluidos` sin distinguirse de los gustos, y solo salen del móvil si tú envías el archivo.
5. Quien recibe valida todo: lo que no entiende lo ignora y los números van acotados.
6. Un cambio incompatible sube la versión del esquema.
7. **Nada cambia sin que la persona lo acepte** en la app que recibe. En Plato puede elegir que los entrenos entren solos.

El sobre es común: `esquema`, `origen`, `versionApp`, `generado` (instante ISO, identifica el envío), `desde`, `hasta` y `datos`.

## `plato.orden.v1`: qué necesito comer

Catorce días desde el del envío. `datos`:

| Campo | Significado |
|---|---|
| `ronda` | 1 es la primera petición. Sube con cada renegociación, hasta 3 |
| `dias[]` | `fecha`, `tipo` (`descanso`, `fuerza`, `suave`, `duro`), `kcal`, `proteina_g`, `hidratos_g`, `grasa_g` del día entero, `comidas[]` y `notas[]` |
| `dias[].comidas[]` | `momento` (`comida` o `cena`), `taper`, `kcal`, `proteina_g`, `proteina_min_g`, `hidratos_g`, `grasa_g`, `coste_max_eur` (o `null`) |
| `presupuesto.semana_eur` | Para una persona y todas sus comidas. `null` = sin límite |
| `excluidos[]` | Lo que no come: los nombres de sus alérgenos (`lácteos`, `frutos de cáscara`…) y otros alimentos, con sus palabras. Táper los busca en el nombre y en los alérgenos de cada ingrediente |
| `cocina.minutos_dia` | Tiempo que quiere cocinar |
| `tapers_fuera[]` | Fechas en que come de táper |
| `prioridad[]` | Qué manda si no cabe todo |
| `proteina_barata[]` | Al renegociar: `huevo`, `legumbre`, `atun`, `pollo` |

**Reparto del día**, en energía y en dinero: comida 35 %, cena 35 %, desayuno 15 %, almuerzo 7,5 % y merienda 7,5 %.

**`proteina_min_g` no se rebaja nunca.** `proteina_g` es lo deseable.

## `taper.menu.v1`: qué voy a comer

Táper lo escribe al aceptar la orden y cada vez que cambia el menú, mientras la orden siga vigente. `datos`:

| Campo | Significado |
|---|---|
| `orden` | `generado` de la orden a la que responde. Si no coincide con la última, Plato lo ignora |
| `dias[].platos[]` | `momento`, `receta` (id de Táper), `nombre`, `taper`, `raciones`, `kcal`, `proteina_g`, `hidratos_g`, `grasa_g`, `coste_eur`, `excluidos[]` |
| `cumplimiento` | `comidas`, cuántas llegan a la `proteina` mínima y cuántos platos llevan algo de lo `excluidos` |
| `coste_eur` | Suma de los platos |
| `compra[]` | `producto`, `cantidad`, `unidad`, `coste_eur`: solo la parte de esa persona |
| `comido[]` | Opcional (Táper v132). Lo de los últimos 14 días que ya ha pasado: `fecha`, `momento` y `estado`. Con `comido` lleva los mismos campos que un plato. Con `otra`, se comió algo distinto y Táper no sabe qué |
| `compras[]` | Opcional (Táper v132). Las de cinco semanas: `fecha`, `coste_eur` de la comida (`null` sin ticket) y `productos[]` por su nombre. Son de toda la casa |

Los valores son los de **su ración**. El coste es proporcional a lo que gasta, no a envases enteros. De la familia no va nada más que la compra común. Las comidas fuera, libres o de capricho no aparecen.

**Qué hace Plato con lo comido:** lo pasa solo a su diario, una vez por comida. Si lo borras en Plato, no vuelve. Un día en el que solo hay platos de Táper no cuenta para juzgar las calorías hasta que la persona dice si comió algo más.

## Qué hace Táper con la orden

- Quita de los candidatos los platos que no llegan a `proteina_min_g` o llevan algo excluido. Si no quedara ninguno, pone el mejor que haya y Plato avisa.
- Entre los demás puntúa cercanía en energía, proteína e hidratos, coste por encima del tope y tiempo.
- Propone cambiar la ración de quien lleva la app. Al dejar de seguir a Plato vuelve a la de antes.
- Respeta lo comprado, lo cocinado, lo elegido a mano y el presupuesto de la casa.

## Cómo decide Plato si cumple

Compara cada día solo con la parte que toca a las comidas que hay en el menú: comer fuera no cuenta como fallo.

- **Energía:** entre −15 % y +15 %.
- **Proteína:** cada comida y cena, al menos el mínimo, y el conjunto al menos el 90 % de lo que toca.
- **Excluidos:** ninguno.
- **Coste:** se mira el total, con un 2 % de margen.

Si se pasa de precio, Plato manda otra ronda: baja el tope por plato, quita un 5 % de hidratos y un 15 % de grasa de comida y cena (el objetivo del día no cambia: se completa con comida barata) y pide proteína barata. Táper nunca responde con un menú más caro que el que había. Tras la ronda 3, Plato dice lo que cuesta y sugiere subir el presupuesto.

## `dominada.carga.v1` y `zancada.carga.v1`: qué he entrenado

`datos` es una lista con una entrada por entreno. Van 28 días atrás y 14 adelante, y se reescriben al cambiar. Plato usa estos campos:

| App | Campos que usa | Campos añadidos, opcionales |
|---|---|---|
| Dominada | `fecha`, `estado`, `tipo` (`fuerza` o `descanso`), `seriesEfectivas`, `intensidad`, `grupos`, `piernaDura` | `minutos` de la sesión, y `marcas[]` en lo realizado (Dominada 15): `cadena`, `nombre` y `nivel` de cada ejercicio |
| Zancada | `fecha`, `estado`, `tipo`, `intensidad` | `km`, `kcal` si hay reloj, y `min` si la distancia y el tiempo son medidos (Zancada 9) |

- **Sin `minutos`,** Plato calcula 2 min 45 s por serie más 5 de calentamiento. Si ese día ya tenías minutos puestos, los conserva.
- **Sin `km`,** conserva los del plan. Si no había, no propone nada: Zancada debería enviarlos siempre.
- **Tipo de carrera:** `tirada_larga` es larga. `series`, `competicion` o intensidad `dura` son duro. El resto, suave. `descanso` quita la carrera prevista.
- **Fechas:** 21 días atrás y 14 adelante. Lo `planificada` que ya pasó no cuenta, y lo `realizada` manda sobre lo previsto.
- Varios entrenos de la misma app en un día se suman.

Plato compara con el plan y propone el cambio en **Consulta › Entrenos por revisar**. Lo que respondes no se vuelve a preguntar, salvo que el entreno cambie.

Los días previstos de descanso también van (`tipo: "descanso"`): así, si una sesión se mueve de día, el antiguo se corrige.

## `boxe.carga.v1`: qué he boxeado

Una entrada por sesión hecha, de los últimos 28 días. Box-E aún no tiene calendario, así que no manda sesiones previstas. Nunca envía las molestias.

| Campo | Significado |
|---|---|
| `id`, `fecha`, `estado` | `estado` es `realizada` |
| `tipo` | `sombra`, `pies` o `saco`. `mixta` se admite y cuenta como sombra |
| `minutos` | De principio a fin, con descansos |
| `minutosTrabajo`, `asaltos` | Solo informativos |
| `intensidad` | `suave`, `media` o `dura`: lo que la persona dijo al acabar o, si no dijo nada, la de los asaltos |
| `kcalReloj` | Opcional. Si viene, sustituye al cálculo |

**Gasto:** `(MET − 1) × peso × minutos ÷ 60`. Se resta 1 porque el reposo ya está en el gasto base. Los MET son del [Compendio de actividades físicas 2024](https://pacompendium.com/sports/):

| | Suave | Media | Dura |
|---|---|---|---|
| Saco | 5,8 (15110) | 5,8 (15110) | 7,0 (15113) |
| Sombra y pies | 2,8 (02024) | 3,8 (02022) | 5,8 (15110) |

La sombra y el trabajo de pies no tienen valor propio en el Compendio. Se usan los de la calistenia ligera y moderada, que es una decisión de Plato, prudente a propósito.

**Hidratos:** desde 40 minutos y sin ser suave, el día cuenta como `suave` (igual que una carrera suave). Si no, como `fuerza`. Táper recibe los mismos tipos de día de siempre.

## Garmin

Plato no se conecta a Garmin. Lee la lista de actividades que exporta Garmin Connect en CSV, dentro del móvil:

- Columnas: tipo, fecha, distancia, calorías y tiempo, en inglés o español.
- Running: km y kcal. Fuerza: minutos. Boxeo: minutos y kcal. Los demás deportes se cuentan y se avisa, pero no suman.
- La distancia se toma en km. El archivo no indica la unidad.
- Las kcal son las del reloj, tal cual. Pueden incluir algo del gasto en reposo.
- Si el mismo entreno llega también de otra app, mandan los números de Garmin y se conserva la intensidad de la otra.

También se pueden escribir a mano las kcal del reloj al cambiar un día.

## `plato.semana.v1`: la semana común

`datos` va de ayer a 13 días después, con un elemento por día:

| Campo | Significado |
|---|---|
| `fecha` | |
| `carrera` | `no`, `suave`, `dura` o `larga`. Una suave de 15 km o más cuenta como larga |
| `evita_pierna` | Ese día o el siguiente hay carrera dura o larga |
| `pierna_dura` | Ese día se hizo pierna fuerte en Dominada |
| `deficit` | Se come menos de lo que se gasta para perder grasa. Nunca con aviso de salud o peso bajo |

No lleva peso, calorías ni el motivo. Sustituye a `plato.energia.v1`, que solo escribió Plato 0.4 y nadie leyó.

**Qué hace cada app:**

- **Dominada,** si toca pierna con `evita_pierna`, ofrece dejarla para otro día. Al aceptar, en cuerpo completo quita la pierna de hoy; en la rotación de 4 o más días hace la sesión siguiente y pierna queda pendiente. No lo ofrece si hace más de 8 días que no entrenas pierna.
- **Dominada,** con `deficit`, progresa con más calma: «Fácil» suma como «En plan» y la descarga llega una sesión antes.
- **Box-E** enseña un consejo en Hoy si hay carrera dura o larga, hoy o mañana, o pierna fuerte reciente. No cambia ningún entreno.
- **Zancada** avisa si hoy tocan series o tirada larga y ayer hubo `pierna_dura`. Solo aconseja: su plan no cambia.

La carrera manda sobre la pierna porque el plan de Zancada tiene fecha y el de Dominada se puede mover.

## `objetivo.meta.v1`: propuesta

Para cuando exista la app Objetivo. `datos`: `objetivo` (`musculo`, `mantener` o `grasa`), `fecha_meta` y `peso_objetivo_kg`, opcionales los dos últimos. Es la única excepción a la regla 4, porque la meta la escribe la persona en Objetivo. Plato aplicará sus mismos límites y pedirá permiso. Mientras tanto, el objetivo se prepara en **Consulta › Tu objetivo**, donde ya se pueden juntar varias metas.
