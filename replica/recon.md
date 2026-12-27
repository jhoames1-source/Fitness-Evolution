# Mapa de Reconocimiento (Recon Map): Fitness Evolution v2 (Fusión Fitia + Gym Fitness + Desafío 21 + Hoja Macros)

Alcance: Ecosistema integral de nutrición inteligente estilo Fitia (anillo energético dinámico, registro por foto/voz/texto IA, intercambio equivalente de alimentos, lista de compras automática, ayuno intermitente y catálogo colaborativo) fusionado con entrenamiento biomecánico de gimnasio, calistenia militar de 21 días y telemetría diaria.
Para: Atletas, usuarios hispanohablantes (Perú / Cajamarca / Celendín / Latinoamérica) y entrenadores que buscan precisión nutricional y sobrecarga progresiva sin muros de pago.
Fecha: 2026-12-27

## Fuentes Analizadas (Clean-Room)

| # | Fuente | Referencia / Ubicación | Qué aporta al rediseño |
| --- | --- | --- | --- |
| 1 | Fitia (Público / Store / Web) | https://fitia.app | Anillo calórico dinámico, puntaje nutricional, intercambio equivalente de ingredientes, lista de compras por pasillos, registro por voz/foto IA y ayuno intermitente. |
| 2 | Medidor de Macro Nutrientes | `APK/Medidor de Macro Nutrientes-Dieta.xlsx` | 95 alimentos y platos compuestos peruanos reales (Anticucho, Chaufa, Ceviche, Cuy frito, Lomo saltado, Quesillo, Trucha) + fórmula TMB y cuadro diario. |
| 3 | Gym Fitness Workout + American Line | `APK/Gym Fitness Workout` y `docs/rutina-original-american-line.jpg` | Biblioteca técnica por grupo muscular y equipamiento, series dinámicas, RIR y sustituciones articulares seguras. |
| 4 | Desafío 21 (Calistenia Militar) | `APK/Desafio 21` | Progresión táctica de 21 días sin equipamiento y temporizadores de intervalos HIIT/Tabata. |

## Bucle Principal (Core Loop)

El usuario consulta su **Anillo Energético Dinámico** del día (Meta Base + Calorías Quemadas por Entreno/Pasos − Comidas Registradas), registra sus comidas en segundos (por texto, voz IA, foto IA o intercambio equivalente del plan semanal), ejecuta su sesión de gimnasio o calistenia militar con series adaptativas, y recibe ajustes en vivo del Coach IA Maya.

## Inventario de Pantallas

| ID | Pantalla | Ruta / Pestaña | Propósito | Componentes Clave | Estados Soportados |
| --- | --- | --- | --- | --- | --- |
| S01 | Panel Hoy (Fitia Ring & Táctico) | `today` | Balance energético en tiempo real, macros, puntaje nutricional, ayuno activo, agua, pasos/km y entreno de hoy | Anillo SVG Calórico, Barras de Macros, Tarjeta Ayuno, Hidratación, Pasos/Km, Sesión del Día | vacío, cargando, con registros, superávit/déficit, tema claro/oscuro |
| S02 | Nutrición Inteligente (Estilo Fitia) | `nutrition` | Registro diario por bloques de comida, voz/texto natural IA, foto IA, intercambio equivalente, menú semanal, lista de compras, ayuno y comunidad | Tarjetas por Comida, Modal Voz/Texto IA, Escáner Foto IA, Modal Smart Swap, Lista de Compras, Reloj de Ayuno, Grilla Comunidad IA | vacío, buscando, analizando IA, sincronizado, error validado |
| S03 | Entrenamiento Adaptativo | `training` | Ejecución de rutina Gym (American Line) o Calistenia Militar (21 días) sincronizada al horario y días del perfil | Selector de Protocolo, Tarjetas Desplegables, Control +/- Series, Inputs Peso/Reps/RIR, Modal Sustitución Articular, Botón Finalizar Sesión | pendiente, en progreso, serie completada, sesión guardada |
| S04 | Biblioteca Técnica & Suplementos | `exercises` | Consulta biomecánica de máquinas, pesos libres, calistenia, kettlebells, bandas y evidencia de suplementos | Filtros por Equipo y Músculo, Buscador, Modal de Guía Biomecánica y Errores Comunes | listado, filtrado, sin resultados, detalle abierto |
| S05 | Plan Maestro & OCR | `plan` | Visualización del objetivo fisiológico, distribución de macros, horario circadiano e importación OCR de rutinas | Resumen Metabólico, Selector de Horario, Importador de Imagen con Revisión | activo, procesando OCR, confirmado |
| S06 | Temporizador Táctico & HIIT | `timer` | Reloj Tabata/HIIT, cuenta regresiva y cronómetro con alertas sonoras Web Audio | Anillo de Fase (Prep/Trabajo/Descanso), Controles de Rondas, Síntesis Sonora | inactivo, corriendo, pausado, finalizado |
| S07 | Progreso & Adherencia | `progress` | Evolución de peso, cintura, síntomas, disposición diaria y puntaje semanal de adherencia | Formulario Peso/Cintura, Historial Gráfico/Tabla, Semáforo de Adherencia, Exportador CSV | sin historial, con tendencia, exportado |
| S08 | Perfil Antropométrico Multi-Usuario | `profile` | Gestión multi-cuenta aislada, cálculo TMB/TDEE, motor de viabilidad de metas y preferencias | Selector de Usuario, Modal Antropométrico con Previsualización de Viabilidad | perfil activo, editando, meta riesgosa con alternativas |
| S09 | Asistente Coach Maya IA (HUD) | `modal global` | Consultoría táctica y nutricional conectada a la telemetría real del día (calorías restantes, proteína faltante, entreno, agua y ayuno) | Chat Contextual, Chips de Consulta Rápida, Motor Gemini + Fallback Heurístico Offline | reposo, respondiendo, offline/online |

## Flujos de Usuario Principales

```
F01 Registro rápido por Voz o Lenguaje Natural IA (Estilo Fitia sin paywall)
    S02 Nutrición -> Botón "🎙️ Dictar / Texto IA" -> Dictar o escribir "2 huevos cocidos, 100g avena y 1 papaya" -> Previsualización editable de ítems y gramos -> Confirmar en Desayuno
    clics camino feliz: 3
    casos borde: navegador sin micrófono (usa entrada de texto natural), medidas caseras ("1 taza", "2 unidades", "media palta").

F02 Intercambio Inteligente Equivalente (Smart Food Swap)
    S02 Nutrición (Hoy o Menú Semanal) -> Clic en "🔄 Cambiar" junto a un alimento -> Lista de equivalentes de la misma categoría con gramos auto-calculados para igualar kcal/proteína -> Seleccionar reemplazo
    clics camino feliz: 2
    casos borde: alimento con densidad calórica muy distinta (limita porción razonable y muestra delta exacto).

F03 Generación de Menú Semanal y Lista de Compras por Pasillos
    S02 Nutrición -> Pestaña "Menú Semanal" -> Elegir estilo de dieta (Alta Proteína / Balanceada / Low-Carb / Andina) -> Pasar a "🛒 Lista de Compras" -> Marcar ingredientes comprados o copiar lista para WhatsApp
    clics camino feliz: 3
    casos borde: consolidación de gramos del mismo alimento repetido en varios días (3, 5 o 7 días).

F04 Control de Ventana de Ayuno Intermitente
    S02 Nutrición (o S01 Inicio) -> Pestaña "⏳ Ayuno" -> Elegir protocolo (16:8, 14:10, 18:6) -> Iniciar Ayuno -> Ver progreso, fase metabólica y hora exacta de apertura de ventana
    clics camino feliz: 2
    casos borde: recarga de página o cierre del navegador (persiste timestamp de inicio en almacenamiento local).

F05 Creación y Publicación Colaborativa en Catálogo Comunitario IA
    S02 Nutrición -> "+ Crear Alimento IA" -> Escribir alimento (ej. "Papaya") -> Autocompletado CENAN/USDA -> Activar "Compartir con Comunidad" -> Guardar -> Disponible al instante para todos los perfiles y pestaña Comunidad IA
    clics camino feliz: 3
    casos borde: perfil recién inicializado, alimento ya existente en comunidad (suma validación 👍 sin duplicar).

F06 Ejecución de Entrenamiento con Impacto Energético en Vivo
    S01 Inicio / S03 Entreno -> Completar series dinámicas (+/- series, peso, reps) -> "Finalizar y Registrar Sesión" -> Guarda en Dexie workoutSessions y suma calorías quemadas al Anillo Energético de Hoy
    clics camino feliz: 3
    casos borde: sustitución biomecánica por molestia articular o máquina ocupada.
```

## Modelo de Datos Inferido y Consolidado

- `ProfileRecord`, `PreferenceRecord`, `GoalRecord`: Antropometría, horarios, equipamiento y presupuesto de macros validados por motor fisiológico.
- `FoodLogRecord`, `CustomFoodRecord`, `CommunityFoodItem`: Registro inmutable por comida, catálogo personal y almacén global colaborativo (`fitness-evolution-community` + Supabase `community_foods`).
- `FastingState` (nuevo modelo persistido por usuario): Protocolo (`16:8`, `14:10`, `18:6`, `12:12`), `startedAt`, `targetHours`, `isActive`, historial de rachas.
- `GroceryChecklistState` (nuevo estado persistido): Días seleccionados (`3 | 5 | 7`), estilo dietético e ítems marcados como comprados.
- `WorkoutSessionRecord` y `WorkoutSetRecord`: Sesiones reales finalizadas en el día con estimación de gasto calórico activo (`kcalBurned`) conectadas al balance energético.

## Fuera de Alcance (Clean-Room)

- No se descompila ni reutiliza código, logotipos, tipografías licenciadas, textos propietarios ni APIs privadas de Fitia, Gym Fitness Workout o Desafío 21.
- Toda la base nutricional proviene de tablas públicas (CENAN/INS Perú, USDA FoodData Central), la hoja propia del usuario y aportes colaborativos de los usuarios.

## Tamaño del Proyecto

9 pantallas/módulos integrados, 6 flujos maestros, sincronización local-first + tiempo real multi-pestaña + Supabase opcional. Tamaño: **M-L** (verticales ya operativas, rediseño cohesivo e integración funcional completa).
