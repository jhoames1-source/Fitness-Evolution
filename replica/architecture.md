# Arquitectura: Fitness Evolution v2 (Fusión Clean-Room Fitia + Entrenamiento Táctico)

## Stack Tecnológico

| Capa | Elección | Por qué |
| --- | --- | --- |
| Web / PWA | React 19 + TypeScript 7 + Vite 8 | Arranque instantáneo, tipado estricto de extremo a extremo y despliegue estático global sin latencia de servidor. |
| Estilos & Tokens | Tailwind CSS v4 + Variables CSS Semánticas (`replica/design/tokens.json`) | Soporte real para tema Oscuro Táctico y Claro Limpio (estilo Fitia) con contraste verificado WCAG AA. |
| Móvil Nativo | Capacitor (`capacitor.config.ts`) | Empaquetado directo a Android APK desde la misma base de código web responsiva. |
| Base de Datos Local | IndexedDB vía Dexie 4 (`fitness-evolution:<userId>`) | Estrategia *Local-First*: funciona 100% offline, aislamiento multi-usuario en el mismo dispositivo y cero latencia. |
| Base Colaborativa | Dexie Global (`fitness-evolution-community`) + `BroadcastChannel` + Supabase Postgres | Cualquier alimento creado con IA se comparte al instante entre pestañas, perfiles locales y la nube global (`community_foods`). |
| Inteligencia Artificial | Motores deterministas locales (NLP Voz/Texto, Visión, Equivalencias) + Gemini API opcional | Garantiza que ninguna función falle sin conexión ni dependa de suscripciones o muros de pago. |
| Despliegue | GitHub + Vercel SPA (`vercel.json`) | Compilación continua automática en cada `git push` a `main`. |

## Esquema de Datos y Almacenamiento

1. **Base por Usuario (`UserDb` en `src/data/local/db.ts`)**:
   - `profiles`, `preferences`, `goals`: Datos biométricos, ecuaciones Mifflin-St Jeor / Katch-McArdle y metas validadas.
   - `foodLogs`, `customFoods`, `mealPlans`, `meals`, `mealItems`: Diario nutricional inmutable y alimentos propios.
   - `workoutPlans`, `workoutDays`, `workoutExercises`, `workoutSessions`, `workoutSets`: Planes y sesiones ejecutadas con gasto calórico real.
   - `waterLogs`, `stepLogs`, `weightLogs`, `bodyMeasurements`, `symptomLogs`: Telemetría diaria y evolución corporal.
   - `meta`: Almacén clave-valor por usuario para persistir el estado de **Ayuno Intermitente** (`fasting_state`) y la **Lista de Compras** (`grocery_checked_items`, `grocery_days`, `diet_style`).

2. **Almacén Comunitario (`public.community_foods` en `supabase/migrations/002_community_foods.sql`)**:
   - Políticas RLS públicas de lectura, inserción colaborativa y actualización de validaciones (`upvotes`).

## Motores de Dominio Nuevos y Mejorados (`src/domain/nutrition/`)

| Módulo | Responsabilidad | Flujo Replica |
| --- | --- | --- |
| `voice-text-logger.ts` | Analiza frases naturales dictadas por voz o escritas (ej. *"2 huevos sancochados, 1 taza de avena y 150g de pollo"*) y resuelve cantidades + alimentos del catálogo unificado. | F01 |
| `food-swap.ts` | Calcula equivalencias nutricionales isocalóricas o isoproteicas dentro de la misma categoría para intercambiar alimentos en 1 clic sin descuadrar los macros. | F02 |
| `grocery-list.ts` | Agrega y consolida todos los ingredientes del `WeeklyMenuProposal` para N días, agrupados por pasillos de compra con exportación limpia a texto/WhatsApp. | F03 |
| `fasting.ts` | Calcula progreso del ayuno intermitente (16:8, 14:10, 18:6, 12:12, 20:4), ventana de alimentación y etapa fisiológica actual según horas transcurridas. | F04 |
| `community-catalog.ts` | Sincronización de 4 niveles (IndexedDB global, BroadcastChannel, Supabase Realtime y JSON) con manejo robusto de errores. | F05 |

## Puntos Críticos Resueltos ("The Parts That Bite")

- **Inicialización limpia en navegadores nuevos (`seed.ts` & `AppContext.tsx`)**: Si cualquier registro de muestra opcional falla o cambia de ID en el catálogo, jamás debe abortar la carga del perfil del usuario; además `AppContext` garantiza siempre un perfil válido de respaldo para que ningún guardado quede bloqueado silenciosamente.
- **Inmutabilidad histórica de comidas**: `foodLogs` almacena una instantánea de `nutrients` al momento de registrar o intercambiar un alimento, evitando alterar días pasados si luego cambia el catálogo.
- **Persistencia de cronómetros de ayuno**: Basada en marcas de tiempo UTC (`startedAtISO`), no en `setInterval` en memoria, para que cerrar el navegador o reiniciar el teléfono conserve el tiempo exacto transcurrido.

## Orden de Construcción

1. Reparación raíz de `seed.ts`, `AppContext.tsx` y flujo `Guardar y Compartir con la Comunidad` + ampliación del reconocedor IA con frutas/alimentos locales (Papaya, Piña, Fresa, Mandarina, Yuca, Pollo a la brasa, Anticucho, etc.).
2. Motores de dominio limpios y con pruebas unitarias (`voice-text-logger.ts`, `food-swap.ts`, `grocery-list.ts`, `fasting.ts`).
3. Sistema de tokens visuales Claro/Oscuro (`index.css` + `replica/design/tokens.json`) y conexión real de telemetría en `TodayDashboard.tsx`, `TrainingScreen.tsx` y `MayaAssistantModal.tsx`.
4. Rediseño integral de `NutritionScreen.tsx` incorporando la experiencia completa inspirada en Fitia + Comunidad IA.
