/**
 * REGISTRO POR VOZ Y LENGUAJE NATURAL CON IA (ESTILO FITIA — 100% LIBRE SIN PAYWALL)
 * Interpreta frases naturales dictadas o escritas en español como:
 * "2 huevos sancochados, 1 taza de avena, media palta y 150g de pechuga de pollo"
 * y las vincula al catálogo unificado calculando gramos y macronutrientes exactos.
 */
import type { Food, Nutrients } from './types';
import { nutrientsFor, sumNutrients } from './nutrients';

export interface ParsedNaturalFoodItem {
  rawSegment: string;
  food: Food;
  amount: number;
  unit: 'g' | 'ml';
  measureNote: string;
  nutrients: Nutrients;
  confidencePct: number;
}

export interface NaturalMealParseResult {
  originalText: string;
  items: ParsedNaturalFoodItem[];
  unmatchedSegments: string[];
  totalNutrients: Nutrients;
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  media: 0.5,
  medio: 0.5,
};

const HOUSEHOLD_UNIT_GRAMS: Record<string, number> = {
  taza: 200,
  tazas: 200,
  vaso: 250,
  vasos: 250,
  cucharada: 15,
  cucharadas: 15,
  cucharadita: 5,
  cucharaditas: 5,
  plato: 350,
  platos: 350,
  filete: 150,
  filetes: 150,
  presa: 140,
  presas: 140,
  lata: 120,
  latas: 120,
  rebanada: 35,
  rebanadas: 35,
  tajada: 40,
  tajadas: 40,
  scoop: 30,
  scoops: 30,
};

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'de', 'del', 'con', 'en', 'al', 'la', 'el', 'los', 'las', 'por', 'para',
  'comi', 'desayune', 'almorce', 'cene', 'tome', 'agrega', 'registrar',
  'gramos', 'gramo', 'gr', 'g', 'ml', 'mililitros', 'unidad', 'unidades',
  'porcion', 'porciones',
]);

/**
 * Encuentra el mejor alimento en el catálogo para una frase limpia
 */
function matchBestFood(queryTokens: string[], catalog: Food[]): { food: Food; score: number } | null {
  if (queryTokens.length === 0 || catalog.length === 0) return null;

  let best: { food: Food; score: number } | null = null;

  for (const food of catalog) {
    const foodNorm = normalizeText(food.name);
    const foodTokens = foodNorm.split(' ').filter((t) => t.length > 1 && !STOPWORDS.has(t));
    const tagNorm = normalizeText((food.tags || []).join(' '));

    let score = 0;
    for (const qt of queryTokens) {
      if (foodNorm === qt) {
        score += 45;
      } else if (foodTokens.includes(qt)) {
        score += 26;
      } else if (qt.length >= 4 && foodTokens.some((ft) => ft.startsWith(qt.slice(0, -1)) || qt.startsWith(ft.slice(0, -1)))) {
        // Plurales: "huevos" <-> "huevo", "papas" <-> "papa"
        score += 22;
      } else if (foodNorm.includes(qt)) {
        score += 14;
      } else if (tagNorm.includes(qt)) {
        score += 8;
      }
    }

    // Penalizar nombres demasiado largos cuando la consulta es de 1 palabra (ej. "pollo" prefiere pechuga/pollo simple sobre guiso enorme)
    if (score > 0) {
      score -= Math.min(8, Math.max(0, foodTokens.length - queryTokens.length) * 1.5);
      if (food.tags?.includes('proteina_magra') || food.tags?.includes('desayuno')) {
        score += 1.5;
      }
    }

    if (score >= 14 && (!best || score > best.score)) {
      best = { food, score };
    }
  }

  return best;
}

/**
 * Parsea una oración en lenguaje natural con uno o varios alimentos y cantidades
 */
export function parseNaturalMealInput(
  transcript: string,
  catalog: Food[]
): NaturalMealParseResult {
  const cleanedIntro = transcript
    .replace(/^(hoy\s+)?(desayun[eé]|almorc[eé]|cen[eé]|com[ií]|tom[eé]|merend[eé])\s+/i, '')
    .trim();

  // Dividir en segmentos por conectores habituales
  const rawSegments = cleanedIntro
    .split(/(?:,|;|\+|\n|\s+y\s+|\s+e\s+|\s+con\s+(?=\d|un\b|una\b|dos\b|tres\b|media\b|medio\b))/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  const items: ParsedNaturalFoodItem[] = [];
  const unmatchedSegments: string[] = [];

  for (const segment of rawSegments) {
    const norm = normalizeText(segment);
    const words = norm.split(' ').filter(Boolean);

    // 1. Detectar gramos o ml explícitos: "150g", "150 g", "250ml"
    const explicitMetric = norm.match(/(\d+(?:\.\d+)?)\s*(g|gr|gramos|ml|mililitros)\b/);
    // 2. Detectar medida casera: "1 taza", "2 cucharadas", "media taza", "1 plato"
    const householdKeys = Object.keys(HOUSEHOLD_UNIT_GRAMS).join('|');
    const householdRegex = new RegExp(
      `(\\d+(?:\\.\\d+)?|un|una|uno|dos|tres|cuatro|cinco|media|medio)\\s+(${householdKeys})\\b`
    );
    const householdMatch = norm.match(householdRegex);
    // 3. Detectar unidades simples al inicio: "2 huevos", "media palta", "3 claras"
    const countMatch = norm.match(
      /^(\d+(?:\.\d+)?|un|una|uno|dos|tres|cuatro|cinco|seis|media|medio)\b/
    );

    // Extraer tokens descriptivos del alimento quitando números y unidades
    const foodQueryTokens = words.filter((w) => {
      if (/^\d+(\.\d+)?(g|gr|ml)?$/.test(w)) return false;
      if (w in NUMBER_WORDS) return false;
      if (w in HOUSEHOLD_UNIT_GRAMS) return false;
      if (STOPWORDS.has(w)) return false;
      return w.length >= 2;
    });

    const match = matchBestFood(foodQueryTokens, catalog);
    if (!match) {
      unmatchedSegments.push(segment);
      continue;
    }

    const { food, score } = match;
    const defaultServing = food.servings?.[0]?.amount || 100;
    let amount = defaultServing;
    let measureNote = food.servings?.[0]?.label || `${defaultServing} ${food.unit}`;

    if (explicitMetric) {
      amount = Math.max(5, Math.round(parseFloat(explicitMetric[1]!)));
      measureNote = `${amount} ${food.unit} (medida exacta)`;
    } else if (householdMatch) {
      const rawQty = householdMatch[1]!;
      const qty = NUMBER_WORDS[rawQty] ?? (parseFloat(rawQty) || 1);
      const unitWord = householdMatch[2]!;
      const baseGrams = HOUSEHOLD_UNIT_GRAMS[unitWord] ?? defaultServing;
      amount = Math.max(5, Math.round(qty * baseGrams));
      measureNote = `${qty} ${unitWord} (~${amount} ${food.unit})`;
    } else if (countMatch) {
      const rawQty = countMatch[1]!;
      const qty = NUMBER_WORDS[rawQty] ?? (parseFloat(rawQty) || 1);
      amount = Math.max(5, Math.round(qty * defaultServing));
      measureNote = `${qty} × (${food.servings?.[0]?.label || `${defaultServing}${food.unit}`})`;
    }

    items.push({
      rawSegment: segment,
      food,
      amount,
      unit: food.unit,
      measureNote,
      nutrients: nutrientsFor(food, amount),
      confidencePct: Math.min(98, Math.max(72, Math.round(68 + score))),
    });
  }

  return {
    originalText: transcript,
    items,
    unmatchedSegments,
    totalNutrients: sumNutrients(items.map((i) => i.nutrients)),
  };
}
