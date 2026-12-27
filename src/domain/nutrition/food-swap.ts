/**
 * MOTOR DE INTERCAMBIO INTELIGENTE DE ALIMENTOS (SMART SWAP - ESTILO FITIA)
 * Permite sustituir cualquier alimento registrado o del menú semanal por otro
 * equivalente nutricional de su misma categoría, recalculando automáticamente
 * los gramos exactos para mantener las calorías o proteínas del bloque de comida.
 */
import type { Food, Nutrients } from './types';
import { nutrientsFor } from './nutrients';

export type SwapMatchMode = 'isocaloric' | 'isoprotein';

export interface SmartFoodSwapOption {
  food: Food;
  suggestedAmount: number;
  unit: 'g' | 'ml';
  nutrients: Nutrients;
  deltaKcal: number;
  deltaProteinG: number;
  similarityScore: number;
  reason: string;
}

/**
 * Redondea gramos a múltiplos prácticos de cocina (5 g) manteniendo límites realistas
 */
function roundPracticalAmount(rawAmount: number, unit: 'g' | 'ml'): number {
  const minAmt = unit === 'ml' ? 30 : 15;
  const maxAmt = unit === 'ml' ? 750 : 600;
  const clamped = Math.max(minAmt, Math.min(maxAmt, rawAmount));
  return Math.max(minAmt, Math.round(clamped / 5) * 5);
}

/**
 * Busca los mejores alimentos equivalentes para sustituir `sourceFood` con `currentAmount`
 */
export function findSmartFoodSwaps(
  sourceFood: Food,
  currentAmount: number,
  catalog: Food[],
  mode: SwapMatchMode = 'isocaloric',
  limit = 10
): SmartFoodSwapOption[] {
  const targetNutrients = nutrientsFor(sourceFood, currentAmount);
  const targetKcal = Math.max(15, targetNutrients.kcal);
  const targetProt = Math.max(1, targetNutrients.proteinG);

  // Determinar si priorizamos equivalencia proteica automática
  const effectiveMode: SwapMatchMode =
    mode === 'isoprotein' || (sourceFood.category === 'protein' && targetProt >= 12)
      ? 'isoprotein'
      : 'isocaloric';

  const candidates = catalog.filter((candidate) => {
    if (candidate.id === sourceFood.id) return false;
    if (candidate.per100.kcal <= 5) return false;

    // Coincidencia de categoría principal o familia proteica
    if (candidate.category === sourceFood.category) return true;
    if (
      sourceFood.category === 'protein' &&
      candidate.category === 'dairy' &&
      candidate.per100.proteinG >= 10
    ) {
      return true;
    }
    return false;
  });

  const options: SmartFoodSwapOption[] = [];

  for (const candidate of candidates) {
    let rawSuggested = 100;

    if (effectiveMode === 'isoprotein' && candidate.per100.proteinG >= 5) {
      rawSuggested = (targetProt / candidate.per100.proteinG) * 100;
    } else {
      rawSuggested = (targetKcal / Math.max(10, candidate.per100.kcal)) * 100;
    }

    const suggestedAmount = roundPracticalAmount(rawSuggested, candidate.unit);
    const eqNutrients = nutrientsFor(candidate, suggestedAmount);

    const deltaKcal = Math.round(eqNutrients.kcal - targetNutrients.kcal);
    const deltaProteinG = parseFloat((eqNutrients.proteinG - targetNutrients.proteinG).toFixed(1));

    // Puntuar qué tan limpio y cercano es el intercambio
    const kcalErrorPct = Math.abs(deltaKcal) / targetKcal;
    const protErrorG = Math.abs(deltaProteinG);
    const regionalBonus =
      candidate.tags?.includes('cajamarca') || candidate.tags?.includes('peru') ? 4 : 0;

    const similarityScore = Math.max(
      10,
      Math.round(100 - kcalErrorPct * 45 - protErrorG * 2.2 + regionalBonus)
    );

    const reason =
      effectiveMode === 'isoprotein'
        ? `Mantiene ~${eqNutrients.proteinG}g de proteína (${deltaKcal >= 0 ? '+' : ''}${deltaKcal} kcal)`
        : `Equivalencia energética de ${eqNutrients.kcal} kcal (${eqNutrients.proteinG}g prot)`;

    options.push({
      food: candidate,
      suggestedAmount,
      unit: candidate.unit,
      nutrients: eqNutrients,
      deltaKcal,
      deltaProteinG,
      similarityScore,
      reason,
    });
  }

  return options
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, limit);
}
