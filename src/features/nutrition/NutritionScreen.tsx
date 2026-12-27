import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../app/AppContext';
import { FOODS } from '../../seed-content/foods';
import { nutrientsFor, sumNutrients } from '../../domain/nutrition/nutrients';
import {
  generateWeeklyMenu,
  WeeklyMenuProposal,
  DietStyle,
  DIET_STYLE_LABELS,
  DayMenuProposal,
} from '../../domain/nutrition/generator';
import {
  analyzeMealPhoto,
  PlatePhotoAnalysisResult,
  DetectedFoodComponent,
  recalculatePlateNutrients,
} from '../../domain/nutrition/photo-analysis';
import {
  recognizeAndEstimateFood,
  FoodEstimateResult,
} from '../../domain/nutrition/ai-food-recognizer';
import {
  CommunityCatalogService,
  CommunityFoodItem,
  communityItemToFood,
} from '../../domain/nutrition/community-catalog';
import {
  findSmartFoodSwaps,
  SmartFoodSwapOption,
  SwapMatchMode,
} from '../../domain/nutrition/food-swap';
import {
  buildSmartGroceryList,
  formatGroceryListForShare,
} from '../../domain/nutrition/grocery-list';
import {
  evaluateFastingStatus,
  FASTING_PROTOCOLS,
  METABOLIC_STAGES,
  FastingState,
  FastingProtocolId,
} from '../../domain/nutrition/fasting';
import {
  parseNaturalMealInput,
  NaturalMealParseResult,
} from '../../domain/nutrition/voice-text-logger';
import type { CustomFoodRecord, FoodLogRecord } from '../../data/local/schema';
import {
  Food,
  FoodCategory,
  FOOD_CATEGORY_LABELS,
  MealSlot,
  MEAL_SLOT_LABELS,
} from '../../domain/nutrition/types';

export const NutritionScreen: React.FC = () => {
  const { profile, goal, db, activeUserId } = useApp();
  const effectiveUserId = profile?.id || activeUserId || 'demo-user-1';
  const todayStr = new Date().toISOString().slice(0, 10);

  const [foodLogs, setFoodLogs] = useState<FoodLogRecord[]>([]);
  const [customFoods, setCustomFoods] = useState<CustomFoodRecord[]>([]);
  const [communityFoods, setCommunityFoods] = useState<CommunityFoodItem[]>([]);
  const [isSyncingCommunity, setIsSyncingCommunity] = useState(false);
  const [communitySyncMessage, setCommunitySyncMessage] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<MealSlot>('lunch');
  const [selectedFoodId, setSelectedFoodId] = useState(FOODS[0]!.id);
  const [amountInput, setAmountInput] = useState('150');
  const [searchFilter, setSearchFilter] = useState('');
  const [catalogCategory, setCatalogCategory] = useState<
    'all' | 'popular' | 'protein' | 'carbs' | 'vegetables' | 'dairy' | 'cajamarca' | 'community'
  >('popular');
  const [activeTab, setActiveTab] = useState<
    | 'today'
    | 'weekly_plan'
    | 'grocery_list'
    | 'fasting'
    | 'sierra_catalog'
    | 'custom_foods'
    | 'community_catalog'
  >('today');

  // Estados para creación y reconocimiento de alimentos con IA
  const [isAiFoodModalOpen, setIsAiFoodModalOpen] = useState(false);
  const [aiFoodQuery, setAiFoodQuery] = useState('');
  const [isAiAnalyzingFood, setIsAiAnalyzingFood] = useState(false);
  const [aiEstimate, setAiEstimate] = useState<FoodEstimateResult | null>(null);
  const [aiFoodSuccessMsg, setAiFoodSuccessMsg] = useState<string | null>(null);
  const [aiFoodErrorMsg, setAiFoodErrorMsg] = useState<string | null>(null);
  const [isSavingCustomFood, setIsSavingCustomFood] = useState(false);
  const [formShareWithCommunity, setFormShareWithCommunity] = useState(true);
  const [formContributorName, setFormContributorName] = useState('');

  // Estados estilo Fitia: Dictado por Voz y Lenguaje Natural IA
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [voiceTextQuery, setVoiceTextQuery] = useState('');
  const [voiceSlot, setVoiceSlot] = useState<MealSlot>('breakfast');
  const [isListeningMic, setIsListeningMic] = useState(false);
  const [voiceParsedResult, setVoiceParsedResult] = useState<NaturalMealParseResult | null>(null);
  const speechRecRef = useRef<any>(null);

  // Estados estilo Fitia: Intercambio Equivalente de Alimentos (Smart Swap)
  const [swapTargetLog, setSwapTargetLog] = useState<FoodLogRecord | null>(null);
  const [swapMode, setSwapMode] = useState<SwapMatchMode>('isocaloric');

  // Estados estilo Fitia: Estilo Dietético, Lista de Compras y Ayuno Intermitente
  const [dietStyle, setDietStyle] = useState<DietStyle>('balanced');
  const [groceryDays, setGroceryDays] = useState<3 | 5 | 7>(7);
  const [checkedGroceryIds, setCheckedGroceryIds] = useState<string[]>([]);
  const [groceryCopiedMsg, setGroceryCopiedMsg] = useState<string | null>(null);
  const [fastingState, setFastingState] = useState<FastingState>({
    protocol: '16:8',
    isActive: false,
    startedAt: null,
    completedFasts: 0,
  });
  const [fastingNowTick, setFastingNowTick] = useState<number>(() => Date.now());

  // Modal para importar y exportar catálogo comunitario
  const [isExportImportModalOpen, setIsExportImportModalOpen] = useState(false);
  const [jsonImportInput, setJsonImportInput] = useState('');
  const [importStatusMsg, setImportStatusMsg] = useState<string | null>(null);

  // Formulario del nuevo alimento reconocido por IA (editable)
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState<FoodCategory>('dishes');
  const [formUnit, setFormUnit] = useState<'g' | 'ml'>('g');
  const [formServingLabel, setFormServingLabel] = useState('1 porción (100g)');
  const [formServingAmount, setFormServingAmount] = useState('100');
  const [formKcal, setFormKcal] = useState('150');
  const [formProteinG, setFormProteinG] = useState('10');
  const [formCarbsG, setFormCarbsG] = useState('15');
  const [formFatG, setFormFatG] = useState('5');
  const [formFiberG, setFormFiberG] = useState('2');
  const [formNotes, setFormNotes] = useState('');
  const [formAlsoLogToday, setFormAlsoLogToday] = useState(false);
  const [formLogSlot, setFormLogSlot] = useState<MealSlot>('lunch');

  // Estados para subida y análisis con IA de foto del plato de comida
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [dishDescription, setDishDescription] = useState('');
  const [isAnalyzingPhoto, setIsAnalyzingPhoto] = useState(false);
  const [photoAnalysisResult, setPhotoAnalysisResult] = useState<PlatePhotoAnalysisResult | null>(null);
  const [savePhotoSuccess, setSavePhotoSuccess] = useState(false);

  // Estados para añadir componente manual al plato de foto
  const [isAddingExtraComponent, setIsAddingExtraComponent] = useState(false);
  const [extraFoodId, setExtraFoodId] = useState('huevo_cocido_sancochado');
  const [extraFoodGrams, setExtraFoodGrams] = useState('100');

  const [weeklyMenu, setWeeklyMenu] = useState<WeeklyMenuProposal | null>(null);

  const loadLogs = async () => {
    const logs = await db.foodLogs.where('date').equals(todayStr).toArray();
    setFoodLogs(logs.filter((x) => !x.deletedAt));
  };

  const loadCustomFoods = async () => {
    const list = await db.customFoods.toArray();
    setCustomFoods(list.filter((x) => !x.deletedAt));
  };

  const loadCommunityFoods = async () => {
    try {
      const list = await CommunityCatalogService.getAll();
      setCommunityFoods(list);
    } catch (err) {
      console.warn('Error cargando alimentos comunitarios:', err);
    }
  };

  // Catálogo unificado: Alimentos base + Alimentos personalizados del usuario + Catálogo Comunitario IA
  const allFoods: Food[] = useMemo(() => {
    const communityNameSet = new Set(communityFoods.map((cf) => cf.name.toLowerCase().trim()));

    const customAsFoods: Food[] = customFoods.map((cf) => {
      const alsoInCommunity = communityNameSet.has(cf.name.toLowerCase().trim());
      return {
        id: cf.id,
        name: cf.name,
        category: (cf.category as FoodCategory) || 'dishes',
        unit: cf.unit || 'g',
        per100: cf.per100,
        servings: cf.servings?.length
          ? cf.servings
          : [{ label: `1 porción (${cf.unit || 'g'})`, amount: 100 }],
        source: (cf.source as any) || 'estimado',
        tags: [
          'usuario',
          'ia_custom',
          ...(alsoInCommunity ? ['comunidad'] : []),
          ...(cf.tags || []),
        ],
        notes: cf.notes,
      };
    });

    const communityAsFoods: Food[] = communityFoods.map(communityItemToFood);

    const userFoodNames = new Set(customAsFoods.map((f) => f.name.toLowerCase().trim()));
    const filteredCommunity = communityAsFoods.filter(
      (cf) => !userFoodNames.has(cf.name.toLowerCase().trim())
    );

    return [...customAsFoods, ...filteredCommunity, ...FOODS];
  }, [customFoods, communityFoods]);

  useEffect(() => {
    loadLogs();
    loadCustomFoods();
    loadCommunityFoods();

    // Cargar estado persistido de ayuno, estilo dietético y lista de compras
    (async () => {
      try {
        const [fastMeta, groceryMeta, styleMeta] = await Promise.all([
          db.meta.get('fasting_state'),
          db.meta.get('grocery_checked_ids'),
          db.meta.get('diet_style'),
        ]);
        if (fastMeta?.value) setFastingState(JSON.parse(fastMeta.value));
        if (groceryMeta?.value) setCheckedGroceryIds(JSON.parse(groceryMeta.value));
        if (styleMeta?.value) setDietStyle(styleMeta.value as DietStyle);
      } catch {
        // continuar con valores por defecto
      }
    })();

    // Sincronización en segundo plano con la nube
    CommunityCatalogService.syncWithCloud().then((res) => {
      if (res.synced > 0) {
        loadCommunityFoods();
      }
    });

    // Suscripción reactiva en tiempo real (BroadcastChannel y/o Supabase)
    const unsubscribeCommunity = CommunityCatalogService.onUpdate(() => {
      loadCommunityFoods();
    });

    return () => {
      unsubscribeCommunity();
    };
  }, [profile, db]);

  // Regenerar menú semanal al cambiar estilo de dieta, meta o catálogo
  useEffect(() => {
    const targetCalories = goal?.planCalories ?? 1850;
    const targetProteinG = goal?.proteinG ?? 150;
    const targetCarbsG = goal?.carbsG ?? 180;
    const targetFatG = goal?.fatG ?? 55;
    const menu = generateWeeklyMenu({
      targetCalories,
      targetProteinG,
      targetCarbsG,
      targetFatG,
      dietStyle,
      availableFoods: allFoods.length > 0 ? allFoods : FOODS,
    });
    setWeeklyMenu(menu);
  }, [goal, dietStyle, allFoods.length]);

  useEffect(() => {
    if (!fastingState.isActive) return;
    const timer = window.setInterval(() => setFastingNowTick(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [fastingState.isActive]);

  const handleSaveMeal = async () => {
    const food = allFoods.find((f) => f.id === selectedFoodId);
    if (!food) return;

    const amt = parseFloat(amountInput);
    if (isNaN(amt) || amt <= 0) return;

    const now = new Date().toISOString();
    const nutrients = nutrientsFor(food, amt);

    await db.foodLogs.put({
      id: crypto.randomUUID(),
      userId: effectiveUserId,
      date: todayStr,
      slot: selectedSlot,
      foodId: food.id,
      foodName: food.name,
      amount: amt,
      unit: food.unit,
      nutrients,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    });

    await loadLogs();
    setIsModalOpen(false);
  };

  // Eliminar un alimento registrado en el día
  const handleDeleteFoodLog = async (logId: string) => {
    const existing = await db.foodLogs.get(logId);
    if (!existing) return;
    const now = new Date().toISOString();
    await db.foodLogs.put({
      ...existing,
      deletedAt: now,
      updatedAt: now,
    });
    await loadLogs();
  };

  // Aplicar Intercambio Equivalente (Smart Swap) sobre un registro del día
  const handleApplySmartSwap = async (option: SmartFoodSwapOption) => {
    if (!swapTargetLog) return;
    const now = new Date().toISOString();
    await db.foodLogs.put({
      ...swapTargetLog,
      foodId: option.food.id,
      foodName: option.food.name,
      amount: option.suggestedAmount,
      unit: option.unit,
      nutrients: option.nutrients,
      updatedAt: now,
      version: (swapTargetLog.version || 1) + 1,
    });
    setSwapTargetLog(null);
    await loadLogs();
  };

  // Dictado por Voz (Web Speech API) + Parser Natural IA
  const handleAnalyzeNaturalVoiceOrText = (textOverride?: string) => {
    const txt = (textOverride ?? voiceTextQuery).trim();
    if (!txt) {
      setVoiceParsedResult(null);
      return;
    }
    const parsed = parseNaturalMealInput(txt, allFoods);
    setVoiceParsedResult(parsed);
  };

  const handleToggleMicDictation = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Tu navegador no soporta dictado directo por micrófono. Puedes escribir la frase natural en el recuadro y la IA la procesará igual.');
      return;
    }
    if (isListeningMic && speechRecRef.current) {
      speechRecRef.current.stop();
      setIsListeningMic(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'es-PE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;

    rec.onstart = () => setIsListeningMic(true);
    rec.onend = () => setIsListeningMic(false);
    rec.onerror = () => setIsListeningMic(false);
    rec.onresult = (event: any) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        const nextText = voiceTextQuery ? `${voiceTextQuery}, ${spoken}` : spoken;
        setVoiceTextQuery(nextText);
        handleAnalyzeNaturalVoiceOrText(nextText);
      }
    };

    speechRecRef.current = rec;
    rec.start();
  };

  const handleUpdateVoiceItemAmount = (idx: number, newAmt: number) => {
    if (!voiceParsedResult) return;
    const clamped = Math.max(5, Math.min(1200, newAmt || 5));
    const nextItems = voiceParsedResult.items.map((it, i) => {
      if (i !== idx) return it;
      return {
        ...it,
        amount: clamped,
        nutrients: nutrientsFor(it.food, clamped),
      };
    });
    setVoiceParsedResult({
      ...voiceParsedResult,
      items: nextItems,
      totalNutrients: sumNutrients(nextItems.map((x) => x.nutrients)),
    });
  };

  const handleConfirmVoiceItems = async () => {
    if (!voiceParsedResult || voiceParsedResult.items.length === 0) return;
    const now = new Date().toISOString();
    for (const item of voiceParsedResult.items) {
      await db.foodLogs.put({
        id: crypto.randomUUID(),
        userId: effectiveUserId,
        date: todayStr,
        slot: voiceSlot,
        foodId: item.food.id,
        foodName: item.food.name,
        amount: item.amount,
        unit: item.unit,
        nutrients: item.nutrients,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        version: 1,
      });
    }
    await loadLogs();
    setIsVoiceModalOpen(false);
    setVoiceTextQuery('');
    setVoiceParsedResult(null);
  };

  // Cambiar estilo de dieta del plan semanal
  const handleSelectDietStyle = async (style: DietStyle) => {
    setDietStyle(style);
    await db.meta.put({ key: 'diet_style', value: style });
  };

  // Copiar un día completo del menú semanal al registro de Hoy
  const handleCopyMenuDayToToday = async (day: DayMenuProposal) => {
    const now = new Date().toISOString();
    for (const meal of day.meals) {
      for (const item of meal.items) {
        await db.foodLogs.put({
          id: crypto.randomUUID(),
          userId: effectiveUserId,
          date: todayStr,
          slot: meal.slot,
          foodId: item.foodId,
          foodName: item.foodName,
          amount: item.amount,
          unit: item.unit,
          nutrients: item.nutrients,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          version: 1,
        });
      }
    }
    await loadLogs();
    setActiveTab('today');
  };

  // Lista de compras interactiva
  const handleToggleGroceryItem = async (foodId: string) => {
    const exists = checkedGroceryIds.includes(foodId);
    const next = exists
      ? checkedGroceryIds.filter((x) => x !== foodId)
      : [...checkedGroceryIds, foodId];
    setCheckedGroceryIds(next);
    await db.meta.put({ key: 'grocery_checked_ids', value: JSON.stringify(next) });
  };

  const handleClearGroceryChecks = async () => {
    setCheckedGroceryIds([]);
    await db.meta.put({ key: 'grocery_checked_ids', value: '[]' });
  };

  // Control de Ayuno Intermitente
  const handleToggleFasting = async () => {
    const evalFast = evaluateFastingStatus(fastingState);
    const next: FastingState = fastingState.isActive
      ? {
          ...fastingState,
          isActive: false,
          startedAt: null,
          completedFasts: fastingState.completedFasts + (evalFast.goalCompleted ? 1 : 0),
        }
      : {
          ...fastingState,
          isActive: true,
          startedAt: new Date().toISOString(),
        };
    setFastingState(next);
    setFastingNowTick(Date.now());
    await db.meta.put({ key: 'fasting_state', value: JSON.stringify(next) });
  };

  const handleSelectFastingProtocol = async (protocol: FastingProtocolId) => {
    const next: FastingState = { ...fastingState, protocol };
    setFastingState(next);
    await db.meta.put({ key: 'fasting_state', value: JSON.stringify(next) });
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    const url = URL.createObjectURL(file);
    setPhotoPreviewUrl(url);
    setPhotoAnalysisResult(null);
    setSavePhotoSuccess(false);
  };

  const handleRunPhotoAnalysis = () => {
    if (!photoFile) return;
    setIsAnalyzingPhoto(true);

    setTimeout(() => {
      const result = analyzeMealPhoto(photoFile.name, dishDescription);
      setPhotoAnalysisResult(result);
      setIsAnalyzingPhoto(false);
    }, 1200);
  };

  // Modificar gramos de un componente detectado en la foto
  const handleUpdateComponentGrams = (idx: number, newGrams: number) => {
    if (!photoAnalysisResult) return;
    const clamped = Math.max(10, Math.min(1000, newGrams));
    const updated = photoAnalysisResult.components.map((c, i) => {
      if (i !== idx) return c;
      const factor = clamped / 100;
      return {
        ...c,
        estimatedGrams: clamped,
        nutrients: {
          kcal: Math.round(c.per100g.kcal * factor),
          proteinG: parseFloat((c.per100g.proteinG * factor).toFixed(1)),
          carbsG: parseFloat((c.per100g.carbsG * factor).toFixed(1)),
          fatG: parseFloat((c.per100g.fatG * factor).toFixed(1)),
          fiberG: parseFloat((c.per100g.fiberG * factor).toFixed(1)),
        },
      };
    });
    setPhotoAnalysisResult(recalculatePlateNutrients(updated, photoAnalysisResult.suggestedSlot));
  };

  // Eliminar un componente erróneo detectado en la foto
  const handleRemoveComponent = (idx: number) => {
    if (!photoAnalysisResult) return;
    const updated = photoAnalysisResult.components.filter((_, i) => i !== idx);
    setPhotoAnalysisResult(recalculatePlateNutrients(updated, photoAnalysisResult.suggestedSlot));
  };

  // Añadir un componente manual adicional al plato
  const handleAddExtraComponent = () => {
    if (!photoAnalysisResult) return;
    const food = allFoods.find((f) => f.id === extraFoodId) || allFoods[0] || FOODS[0]!;
    const grams = parseFloat(extraFoodGrams) || 100;
    const factor = grams / 100;
    const newComp: DetectedFoodComponent = {
      name: food.name,
      category: food.tags?.includes('cajamarca')
        ? 'cajamarca_regional'
        : (food.category as DetectedFoodComponent['category']) || 'protein',
      estimatedGrams: grams,
      confidencePct: 100,
      per100g: food.per100,
      nutrients: {
        kcal: Math.round(food.per100.kcal * factor),
        proteinG: parseFloat((food.per100.proteinG * factor).toFixed(1)),
        carbsG: parseFloat((food.per100.carbsG * factor).toFixed(1)),
        fatG: parseFloat((food.per100.fatG * factor).toFixed(1)),
        fiberG: parseFloat((food.per100.fiberG * factor).toFixed(1)),
      },
      visualCue: 'Componente incorporado manualmente por el usuario',
    };
    const updated = [...photoAnalysisResult.components, newComp];
    setPhotoAnalysisResult(recalculatePlateNutrients(updated, photoAnalysisResult.suggestedSlot));
    setIsAddingExtraComponent(false);
  };

  const handleConfirmPhotoAnalysis = async () => {
    if (!photoAnalysisResult) return;
    const now = new Date().toISOString();

    for (const comp of photoAnalysisResult.components) {
      await db.foodLogs.put({
        id: crypto.randomUUID(),
        userId: effectiveUserId,
        date: todayStr,
        slot: photoAnalysisResult.suggestedSlot,
        foodId: `photo_detected_${comp.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        foodName: comp.name,
        amount: comp.estimatedGrams,
        unit: 'g',
        nutrients: comp.nutrients,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        version: 1,
      });
    }

    setSavePhotoSuccess(true);
    await loadLogs();
    setTimeout(() => {
      setIsPhotoModalOpen(false);
      setPhotoFile(null);
      setPhotoPreviewUrl(null);
      setDishDescription('');
      setPhotoAnalysisResult(null);
      setSavePhotoSuccess(false);
    }, 1800);
  };

  // Ejecutar reconocimiento y estimación automática de macros con IA
  const handleRunAiFoodRecognition = (overrideQuery?: string) => {
    const q = (overrideQuery ?? aiFoodQuery).trim();
    if (!q) return;
    setIsAiAnalyzingFood(true);

    setTimeout(() => {
      const estimate = recognizeAndEstimateFood(q);
      setAiEstimate(estimate);
      setFormName(estimate.name);
      setFormCategory(estimate.category);
      setFormUnit(estimate.unit);
      setFormServingLabel(estimate.defaultServingLabel);
      setFormServingAmount(String(estimate.defaultServingAmount));
      setFormKcal(String(estimate.per100.kcal));
      setFormProteinG(String(estimate.per100.proteinG));
      setFormCarbsG(String(estimate.per100.carbsG));
      setFormFatG(String(estimate.per100.fatG));
      setFormFiberG(String(estimate.per100.fiberG));
      setFormNotes(estimate.notes);
      setIsAiAnalyzingFood(false);
    }, 450);
  };

  // Abrir modal de IA prellenando texto si viene del buscador
  const handleOpenAiFoodModalWithQuery = (prefill?: string) => {
    const q = prefill ?? searchFilter;
    setAiFoodQuery(q);
    setIsAiFoodModalOpen(true);
    setAiFoodSuccessMsg(null);
    if (q.trim()) {
      handleRunAiFoodRecognition(q);
    }
  };

  // Guardar alimento en Dexie customFoods, publicar en Comunidad IA y opcionalmente registrar hoy
  const handleSaveCustomFood = async () => {
    const finalName = (formName.trim() || aiFoodQuery.trim());
    if (!finalName) {
      setAiFoodErrorMsg('Escribe el nombre del alimento antes de guardar.');
      return;
    }

    setIsSavingCustomFood(true);
    setAiFoodErrorMsg(null);
    setAiFoodSuccessMsg(null);

    try {
      // Si el usuario escribió en el buscador IA pero no presionó "Calcular con IA", inferimos al vuelo
      const autoEst = !formName.trim() && aiFoodQuery.trim() ? recognizeAndEstimateFood(finalName) : null;

      const kcal = Math.max(0, Math.round(autoEst ? autoEst.per100.kcal : parseFloat(formKcal) || 0));
      const proteinG = Math.max(0, autoEst ? autoEst.per100.proteinG : parseFloat(formProteinG) || 0);
      const carbsG = Math.max(0, autoEst ? autoEst.per100.carbsG : parseFloat(formCarbsG) || 0);
      const fatG = Math.max(0, autoEst ? autoEst.per100.fatG : parseFloat(formFatG) || 0);
      const fiberG = Math.max(0, autoEst ? autoEst.per100.fiberG : parseFloat(formFiberG) || 0);
      const servingAmt = Math.max(
        1,
        autoEst ? autoEst.defaultServingAmount : parseFloat(formServingAmount) || 100
      );
      const categoryToSave = autoEst ? autoEst.category : formCategory;
      const unitToSave = autoEst ? autoEst.unit : formUnit;
      const servingLabelToSave =
        formServingLabel.trim() ||
        autoEst?.defaultServingLabel ||
        `1 porción (${servingAmt} ${unitToSave})`;
      const notesToSave = formNotes.trim() || autoEst?.notes || '';

      const now = new Date().toISOString();
      const newId = `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newRecord: CustomFoodRecord = {
        id: newId,
        userId: effectiveUserId,
        name: finalName,
        category: categoryToSave,
        unit: unitToSave,
        per100: {
          kcal,
          proteinG,
          carbsG,
          fatG,
          fiberG,
        },
        servings: [
          {
            label: servingLabelToSave,
            amount: servingAmt,
          },
        ],
        tags: [
          'usuario',
          'ia_custom',
          categoryToSave,
          ...(formShareWithCommunity ? ['comunidad'] : []),
        ],
        notes: notesToSave,
        source: 'estimado',
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
        version: 1,
      };

      await db.customFoods.put(newRecord);
      await loadCustomFoods();

      if (formAlsoLogToday) {
        const factor = servingAmt / 100;
        await db.foodLogs.put({
          id: crypto.randomUUID(),
          userId: effectiveUserId,
          date: todayStr,
          slot: formLogSlot,
          foodId: newId,
          foodName: finalName,
          amount: servingAmt,
          unit: unitToSave,
          nutrients: {
            kcal: Math.round(kcal * factor),
            proteinG: parseFloat((proteinG * factor).toFixed(1)),
            carbsG: parseFloat((carbsG * factor).toFixed(1)),
            fatG: parseFloat((fatG * factor).toFixed(1)),
            fiberG: parseFloat((fiberG * factor).toFixed(1)),
          },
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
          version: 1,
        });
        await loadLogs();
      }

      // Compartir en el Catálogo Comunitario para que todos los usuarios lo encuentren
      let publishedId = newId;
      if (formShareWithCommunity) {
        const published = await CommunityCatalogService.publishFood({
          name: finalName,
          category: categoryToSave,
          unit: unitToSave,
          per100: {
            kcal,
            proteinG,
            carbsG,
            fatG,
            fiberG,
          },
          servings: [
            {
              label: servingLabelToSave,
              amount: servingAmt,
            },
          ],
          notes: notesToSave,
          contributorName: formContributorName.trim() || profile?.firstName || 'Atleta Comunidad',
          confidencePct: aiEstimate?.confidencePct ?? autoEst?.confidencePct ?? 92,
          dietaryInsights: aiEstimate?.dietaryInsights || autoEst?.dietaryInsights || [],
          tags: [categoryToSave, 'comunidad', 'ia_colaborativo'],
        });
        publishedId = published.id;
        await loadCommunityFoods();
      }

      setSelectedFoodId(publishedId);
      const authorLabel = formContributorName.trim() || profile?.firstName || 'Comunidad';
      setAiFoodSuccessMsg(
        formShareWithCommunity
          ? `¡"${finalName}" guardado y publicado en Comunidad IA por ${authorLabel}!`
          : `¡"${finalName}" guardado en tu catálogo personal!`
      );

      if (formShareWithCommunity && !formAlsoLogToday) {
        setCommunitySyncMessage(
          `✓ Nuevo aporte activo: "${finalName}" (por ${authorLabel}) ya está disponible para todos los usuarios.`
        );
        setActiveTab('community_catalog');
      }

      setTimeout(() => {
        setIsAiFoodModalOpen(false);
        setAiFoodSuccessMsg(null);
      }, 1100);
    } catch (err: any) {
      console.error('Error guardando alimento personalizado/comunitario:', err);
      setAiFoodErrorMsg(
        `No se pudo guardar el alimento: ${err?.message || 'Error de almacenamiento local'}. Intenta de nuevo.`
      );
    } finally {
      setIsSavingCustomFood(false);
    }
  };

  // Validar (upvote) un alimento comunitario aportado por otro usuario
  const handleUpvoteCommunityFood = async (foodId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    await CommunityCatalogService.upvote(foodId);
    await loadCommunityFoods();
  };

  // Sincronización manual con la nube
  const handleManualCloudSync = async () => {
    setIsSyncingCommunity(true);
    setCommunitySyncMessage(null);
    try {
      const res = await CommunityCatalogService.syncWithCloud();
      if (res.error === 'cloud_not_configured') {
        setCommunitySyncMessage('Catálogo comunitario local sincronizado. Listo para sincronización con Supabase.');
      } else if (res.error) {
        setCommunitySyncMessage(`Aviso de sincronización: ${res.error}`);
      } else {
        setCommunitySyncMessage(`✓ ¡Sincronizado! ${res.synced} alimentos comunitarios actualizados desde la nube.`);
        await loadCommunityFoods();
      }
    } finally {
      setIsSyncingCommunity(false);
      setTimeout(() => setCommunitySyncMessage(null), 4000);
    }
  };

  // Exportar catálogo comunitario a JSON
  const handleExportCommunityJson = async () => {
    const jsonStr = await CommunityCatalogService.exportCatalogJson();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitness-evolution-comunidad-${todayStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Importar catálogo comunitario desde JSON
  const handleImportCommunityJson = async () => {
    if (!jsonImportInput.trim()) return;
    try {
      const count = await CommunityCatalogService.importCatalogJson(jsonImportInput);
      setImportStatusMsg(`✓ Se importaron ${count} alimentos comunitarios con éxito.`);
      await loadCommunityFoods();
      setTimeout(() => {
        setIsExportImportModalOpen(false);
        setImportStatusMsg(null);
        setJsonImportInput('');
      }, 1500);
    } catch {
      setImportStatusMsg('Error: El formato JSON no es válido.');
    }
  };

  const handleDeleteCustomFood = async (id: string) => {
    const now = new Date().toISOString();
    const existing = await db.customFoods.get(id);
    if (existing) {
      await db.customFoods.put({
        ...existing,
        deletedAt: now,
        updatedAt: now,
      });
      await loadCustomFoods();
    }
  };

  const selectedFood = allFoods.find((f) => f.id === selectedFoodId) ?? allFoods[0] ?? FOODS[0]!;
  const previewNutrients = nutrientsFor(selectedFood, parseFloat(amountInput) || 0);

  // Normalizador para búsqueda insensible a mayúsculas y acentos
  const normalize = (t: string) =>
    t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  // Conjunto de alimentos básicos y frecuentes para orden preferente
  const POPULAR_FOOD_IDS = useMemo(
    () =>
      new Set([
        'huevo_cocido_sancochado',
        'huevo_frito',
        'clara_de_huevo_cocida',
        'pechuga_pollo_plancha',
        'pollo_al_horno_presa',
        'carne_res_guisada',
        'atun_lata_al_agua',
        'arroz_cocido',
        'papa_sancochada',
        'zanahoria_sancochada',
        'vainitas_sancochadas',
        'ensalada_lechuga_cebolla',
        'avena_cocida_casera',
        'palta',
        'quesillo_fresco_celendin',
        'cuy_frito',
      ]),
    []
  );

  // Catálogo inteligente filtrado
  const filteredFoods = useMemo(() => {
    let list = allFoods;

    // Filtro por categoría seleccionada
    if (catalogCategory === 'popular') {
      list = list.filter((f) => POPULAR_FOOD_IDS.has(f.id) || f.tags?.includes('usuario'));
    } else if (catalogCategory === 'protein') {
      list = list.filter(
        (f) =>
          f.category === 'protein' ||
          f.tags?.includes('huevo') ||
          f.tags?.includes('proteina_magra')
      );
    } else if (catalogCategory === 'carbs') {
      list = list.filter((f) => f.category === 'carbs');
    } else if (catalogCategory === 'vegetables') {
      list = list.filter(
        (f) =>
          f.category === 'vegetables' ||
          f.tags?.includes('verdura') ||
          f.tags?.includes('ensalada')
      );
    } else if (catalogCategory === 'dairy') {
      list = list.filter((f) => f.category === 'dairy');
    } else if (catalogCategory === 'cajamarca') {
      list = list.filter((f) => f.tags?.includes('cajamarca') || f.tags?.includes('celendin'));
    } else if (catalogCategory === 'community') {
      list = list.filter((f) => f.tags?.includes('comunidad'));
    }

    // Búsqueda por texto multi-término
    if (searchFilter.trim()) {
      const tokens = normalize(searchFilter).split(/\s+/).filter(Boolean);
      list = list.filter((f) => {
        const searchable = normalize(
          `${f.name} ${f.tags?.join(' ') || ''} ${f.category} ${f.notes || ''}`
        );
        return tokens.every((token) => searchable.includes(token));
      });
    } else if (catalogCategory === 'all') {
      // Si está en 'all' y sin búsqueda, mostrar primero alimentos del usuario, luego de la comunidad, luego populares
      list = [...list].sort((a, b) => {
        const aScore = a.tags?.includes('usuario') ? 3 : a.tags?.includes('comunidad') ? 2 : 0;
        const bScore = b.tags?.includes('usuario') ? 3 : b.tags?.includes('comunidad') ? 2 : 0;
        if (aScore !== bScore) return bScore - aScore;
        const aPop = POPULAR_FOOD_IDS.has(a.id) ? 1 : 0;
        const bPop = POPULAR_FOOD_IDS.has(b.id) ? 1 : 0;
        if (aPop !== bPop) return bPop - aPop;
        return a.name.localeCompare(b.name);
      });
    }

    return list;
  }, [catalogCategory, searchFilter, POPULAR_FOOD_IDS, allFoods]);

  const totalKcal = Math.round(foodLogs.reduce((acc, f) => acc + f.nutrients.kcal, 0));
  const totalProt = Math.round(foodLogs.reduce((acc, f) => acc + f.nutrients.proteinG, 0));
  const totalCarbs = Math.round(foodLogs.reduce((acc, f) => acc + f.nutrients.carbsG, 0));
  const totalFat = Math.round(foodLogs.reduce((acc, f) => acc + f.nutrients.fatG, 0));
  const totalFiber = Math.round(foodLogs.reduce((acc, f) => acc + (f.nutrients.fiberG || 0), 0));

  const targetCal = goal?.planCalories ?? 1850;
  const remainingCal = targetCal - totalKcal;
  const fastingEval = evaluateFastingStatus(fastingState, fastingNowTick);
  const smartGrocery = useMemo(
    () => (weeklyMenu ? buildSmartGroceryList(weeklyMenu, groceryDays, allFoods) : null),
    [weeklyMenu, groceryDays, allFoods]
  );

  const swapOptions: SmartFoodSwapOption[] = useMemo(() => {
    if (!swapTargetLog) return [];
    const sourceFood =
      allFoods.find((f) => f.id === swapTargetLog.foodId) ||
      allFoods.find((f) => f.name.toLowerCase() === swapTargetLog.foodName.toLowerCase());
    if (!sourceFood) return [];
    return findSmartFoodSwaps(sourceFood, swapTargetLog.amount, allFoods, swapMode, 8);
  }, [swapTargetLog, allFoods, swapMode]);

  const handleCopyGroceryShare = async () => {
    if (!smartGrocery) return;
    const text = formatGroceryListForShare(smartGrocery, new Set(checkedGroceryIds));
    try {
      await navigator.clipboard.writeText(text);
      setGroceryCopiedMsg('✓ Lista copiada al portapapeles (lista para pegar en WhatsApp o Notas).');
      setTimeout(() => setGroceryCopiedMsg(null), 3500);
    } catch {
      setGroceryCopiedMsg('No se pudo acceder al portapapeles automáticamente.');
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-6 animate-fade-in">
      {/* 1. Encabezado Estilo Fitia + Navegación Completa de Módulos */}
      <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] text-emerald-400 font-bold uppercase tracking-wider">
              NUTRICIÓN INTELIGENTE • IA MULTIMODAL + COLABORATIVA
            </span>
            <h1 className="text-2xl font-extrabold text-white mt-0.5">
              Planificador & Contador Adaptativo
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Meta: <strong className="text-white">{targetCal} kcal</strong> •{' '}
              <strong className="text-cyan-300">{goal?.proteinG ?? 150}g P</strong> •{' '}
              <strong className="text-amber-300">{goal?.carbsG ?? 180}g C</strong> •{' '}
              <strong className="text-rose-300">{goal?.fatG ?? 55}g G</strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="px-3.5 py-2 rounded-xl bg-slate-800/80 border border-slate-700 text-right">
              <span className="text-[10px] text-slate-400 uppercase block">
                {remainingCal >= 0 ? 'Kcal Restantes' : 'Exceso Hoy'}
              </span>
              <span
                className={`text-base font-black font-mono ${
                  remainingCal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {Math.abs(remainingCal)} kcal
              </span>
            </div>
          </div>
        </div>

        {/* Carrusel deslizable horizontalmente en móvil, envolvente en tablet/PC */}
        <div className="flex overflow-x-auto no-scrollbar gap-1.5 pt-2 pb-1 -mx-1 px-1 sm:mx-0 sm:px-0 sm:flex-wrap border-t border-slate-800">
          <button
            onClick={() => setActiveTab('today')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'today'
                ? 'bg-emerald-500 text-slate-950 shadow-lg'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            🥗 Diario Hoy ({totalKcal} kcal)
          </button>
          <button
            onClick={() => setActiveTab('weekly_plan')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'weekly_plan'
                ? 'bg-emerald-500 text-slate-950 shadow-lg'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            📅 Menú Semanal IA
          </button>
          <button
            onClick={() => setActiveTab('grocery_list')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'grocery_list'
                ? 'bg-emerald-500 text-slate-950 shadow-lg'
                : 'bg-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            🛒 Lista de Compras
          </button>
          <button
            onClick={() => setActiveTab('fasting')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex-shrink-0 ${
              activeTab === 'fasting'
                ? 'bg-indigo-500 text-white shadow-lg'
                : 'bg-slate-800 text-indigo-300 hover:text-white border border-indigo-500/30'
            }`}
          >
            ⏳ Ayuno ({fastingState.protocol})
          </button>
          <button
            onClick={() => setActiveTab('sierra_catalog')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
              activeTab === 'sierra_catalog'
                ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/20'
                : 'bg-slate-800 text-amber-300 hover:text-white border border-amber-500/30'
            }`}
          >
            <span>🏔️</span>
            <span>Despensa Sierra</span>
          </button>
          <button
            onClick={() => setActiveTab('custom_foods')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
              activeTab === 'custom_foods'
                ? 'bg-gradient-to-r from-teal-400 to-emerald-400 text-slate-950 shadow-lg shadow-teal-500/20'
                : 'bg-slate-800 text-teal-300 hover:text-white border border-teal-500/30'
            }`}
          >
            <span>✨</span>
            <span>Mis Alimentos ({customFoods.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('community_catalog')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 ${
              activeTab === 'community_catalog'
                ? 'bg-gradient-to-r from-sky-400 to-blue-500 text-slate-950 shadow-lg shadow-sky-500/20 font-extrabold'
                : 'bg-slate-800 text-sky-300 hover:text-white border border-sky-500/30'
            }`}
          >
            <span>🌐</span>
            <span>Comunidad IA ({communityFoods.length})</span>
          </button>
        </div>
      </div>

      {/* PESTAÑA 1: DIARIO DE HOY POR BLOQUES DE COMIDA + VOZ + FOTO + INTERCAMBIO EQUIVALENTE */}
      {activeTab === 'today' && (
        <>
          {/* Resumen de Macros del Día con Fibra */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-slate-900 border border-slate-800 p-4 rounded-xl text-center">
              <div className="text-[10px] text-slate-400 uppercase font-semibold">Calorías Hoy</div>
              <div className="text-xl font-extrabold text-emerald-400 mt-1">{totalKcal}</div>
              <div className="text-[10px] text-slate-500">Meta: {targetCal} kcal</div>
            </div>
            <div className="bg-slate-900 border border-cyan-500/20 p-4 rounded-xl text-center">
              <div className="text-[10px] text-cyan-400 uppercase font-semibold">Proteína</div>
              <div className="text-xl font-extrabold text-cyan-300 mt-1">{totalProt}g</div>
              <div className="text-[10px] text-slate-500">Meta: {goal?.proteinG ?? 150}g</div>
            </div>
            <div className="bg-slate-900 border border-amber-500/20 p-4 rounded-xl text-center">
              <div className="text-[10px] text-amber-400 uppercase font-semibold">Carbohidratos</div>
              <div className="text-xl font-extrabold text-amber-300 mt-1">{totalCarbs}g</div>
              <div className="text-[10px] text-slate-500">Meta: {goal?.carbsG ?? 180}g</div>
            </div>
            <div className="bg-slate-900 border border-rose-500/20 p-4 rounded-xl text-center">
              <div className="text-[10px] text-rose-400 uppercase font-semibold">Grasas</div>
              <div className="text-xl font-extrabold text-rose-300 mt-1">{totalFat}g</div>
              <div className="text-[10px] text-slate-500">Meta: {goal?.fatG ?? 55}g</div>
            </div>
            <div className="col-span-2 sm:col-span-1 bg-slate-900 border border-teal-500/20 p-4 rounded-xl text-center">
              <div className="text-[10px] text-teal-400 uppercase font-semibold">Fibra</div>
              <div className="text-xl font-extrabold text-teal-300 mt-1">{totalFiber}g</div>
              <div className="text-[10px] text-slate-500">Meta: {goal?.fiberG ?? 28}g</div>
            </div>
          </div>

          {/* Barra Multimodal de Registro Rápido (Sin Paywall) */}
          <div className="bg-slate-900/90 border border-slate-800 p-4 rounded-2xl flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
            <div>
              <h3 className="text-sm font-bold text-white">Registro Multimodal Inteligente</h3>
              <p className="text-xs text-slate-400">
                Dicta por voz, sube foto de tu plato, crea alimentos con IA o intercambia equivalentes en 1 clic.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 w-full md:w-auto">
              <button
                type="button"
                onClick={() => {
                  setVoiceTextQuery('');
                  setVoiceParsedResult(null);
                  setIsVoiceModalOpen(true);
                }}
                className="px-3 py-2.5 sm:py-2 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>🎙️</span>
                <span>Dictar / Texto IA</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPhotoModalOpen(true)}
                className="px-3 py-2.5 sm:py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>📸</span>
                <span>Foto Plato IA</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiFoodQuery('');
                  setAiEstimate(null);
                  setFormName('');
                  setFormCategory('dishes');
                  setFormUnit('g');
                  setFormServingLabel('1 porción (100g)');
                  setFormServingAmount('100');
                  setFormKcal('150');
                  setFormProteinG('10');
                  setFormCarbsG('15');
                  setFormFatG('5');
                  setFormFiberG('2');
                  setFormNotes('');
                  setAiFoodSuccessMsg(null);
                  setAiFoodErrorMsg(null);
                  setIsAiFoodModalOpen(true);
                }}
                className="px-3 py-2.5 sm:py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>🤖</span>
                <span>+ Crear con IA</span>
              </button>
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="px-3 py-2.5 sm:py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1"
              >
                <span>+</span>
                <span>Buscar Alimento</span>
              </button>
            </div>
          </div>

          {/* Bloques Estructurados por Momento de Comida (Estilo Fitia) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                { slot: 'breakfast' as MealSlot, icon: '🌅', title: 'Desayuno' },
                { slot: 'lunch' as MealSlot, icon: '☀️', title: 'Almuerzo' },
                { slot: 'dinner' as MealSlot, icon: '🌙', title: 'Cena' },
                { slot: 'snack' as MealSlot, icon: '⚡', title: 'Snacks / Pre-Post Entreno' },
              ] as const
            ).map(({ slot, icon, title }) => {
              const slotLogs = foodLogs.filter((l) => l.slot === slot);
              const slotKcal = Math.round(slotLogs.reduce((a, b) => a + b.nutrients.kcal, 0));
              const slotProt = Math.round(slotLogs.reduce((a, b) => a + b.nutrients.proteinG, 0));

              return (
                <div
                  key={slot}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col justify-between space-y-3"
                >
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{icon}</span>
                      <div>
                        <h4 className="text-sm font-bold text-white">{title}</h4>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {slotKcal} kcal • {slotProt}g proteína
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSlot(slot);
                        setIsModalOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors"
                    >
                      + Agregar
                    </button>
                  </div>

                  {slotLogs.length === 0 ? (
                    <div className="py-5 text-center text-xs text-slate-400">
                      Sin registros en {title.toLowerCase()}. Pulsa <strong>+ Agregar</strong> o usa <strong>Dictar IA</strong>.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/80">
                      {slotLogs.map((log) => (
                        <div
                          key={log.id}
                          className="py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-white truncate">
                              {log.foodName}{' '}
                              <span className="text-slate-400 font-normal font-mono">
                                ({log.amount} {log.unit})
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono">
                              <strong className="text-emerald-400">{Math.round(log.nutrients.kcal)} kcal</strong> •{' '}
                              <span className="text-cyan-300">{log.nutrients.proteinG}g P</span> •{' '}
                              <span className="text-amber-300">{log.nutrients.carbsG}g C</span> •{' '}
                              <span className="text-rose-300">{log.nutrients.fatG}g G</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => setSwapTargetLog(log)}
                              title="Intercambiar por alimento equivalente (Smart Swap)"
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-cyan-500/20 text-cyan-300 border border-slate-700 hover:border-cyan-500/40 text-[11px] font-bold transition-colors"
                            >
                              🔄 Cambiar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFoodLog(log.id)}
                              title="Eliminar registro"
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* PESTAÑA 2: MENÚ SEMANAL CON ESTILOS DE DIETA + LISTA DE COMPRAS + COPIAR A HOY */}
      {activeTab === 'weekly_plan' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Planificador Automático Semanal (Estilo Fitia)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Elige tu enfoque dietético: las porciones se escalan automáticamente para acercarse a tus {targetCal} kcal y {goal?.proteinG ?? 150}g de proteína.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('grocery_list')}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs shadow-lg transition-transform active:scale-95 whitespace-nowrap"
              >
                🛒 Generar Lista de Compras Semanal
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              {(Object.keys(DIET_STYLE_LABELS) as DietStyle[]).map((styleKey) => {
                const meta = DIET_STYLE_LABELS[styleKey];
                const selected = dietStyle === styleKey;
                return (
                  <button
                    key={styleKey}
                    type="button"
                    onClick={() => handleSelectDietStyle(styleKey)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      selected
                        ? 'bg-emerald-500/15 border-emerald-500 text-white shadow-md'
                        : 'bg-slate-800/60 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-emerald-400">{meta.badge}</div>
                    <div className="text-xs font-bold text-white mt-0.5">{meta.label}</div>
                    <div className="text-[10px] text-slate-400 mt-1 line-clamp-2">{meta.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {weeklyMenu?.days.map((day) => (
              <div
                key={day.weekday}
                className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-xl space-y-3"
              >
                <div className="flex justify-between items-center border-b border-slate-800 pb-2.5 gap-2">
                  <div>
                    <h4 className="font-bold text-white text-base">{day.weekdayLabel}</h4>
                    <div className="text-xs text-emerald-400 font-semibold font-mono">
                      {Math.round(day.totalNutrients.kcal)} kcal • {Math.round(day.totalNutrients.proteinG)}g P •{' '}
                      {Math.round(day.totalNutrients.carbsG)}g C • {Math.round(day.totalNutrients.fatG)}g G
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopyMenuDayToToday(day)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-emerald-500 hover:text-slate-950 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold transition-all whitespace-nowrap"
                  >
                    + Aplicar a Hoy
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  {day.meals.map((meal, mIdx) => (
                    <div key={mIdx} className="bg-slate-800/50 p-2.5 rounded-xl border border-slate-800">
                      <div className="text-[10px] font-bold uppercase text-emerald-400 mb-1 flex justify-between">
                        <span>{MEAL_SLOT_LABELS[meal.slot] || meal.slot}</span>
                        <span className="font-mono">{Math.round(meal.nutrients.kcal)} kcal</span>
                      </div>
                      <div className="text-slate-300 leading-relaxed">
                        {meal.items.map((i) => `${i.foodName} (${i.amount}${i.unit})`).join(' • ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 3: LISTA DE COMPRAS AUTOMÁTICA POR PASILLOS (ESTILO FITIA) */}
      {activeTab === 'grocery_list' && smartGrocery && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-emerald-500/30 p-5 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">🛒</span>
                <h3 className="text-lg font-bold text-white">
                  Lista de Compras Inteligente ({DIET_STYLE_LABELS[dietStyle].label})
                </h3>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Cantidades exactas consolidadas a partir de tu Menú Semanal para evitar desperdicios.{' '}
                <strong className="text-emerald-400">
                  {checkedGroceryIds.length} / {smartGrocery.totalItems} comprados
                </strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex bg-slate-800 p-1 rounded-xl border border-slate-700">
                {([3, 5, 7] as const).map((dCount) => (
                  <button
                    key={dCount}
                    type="button"
                    onClick={() => setGroceryDays(dCount)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                      groceryDays === dCount
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {dCount} días
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleCopyGroceryShare}
                className="px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow transition-transform active:scale-95"
              >
                📋 Copiar para WhatsApp
              </button>

              {checkedGroceryIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearGroceryChecks}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl border border-slate-700"
                >
                  Limpiar marcas
                </button>
              )}
            </div>
          </div>

          {groceryCopiedMsg && (
            <div className="p-3 bg-emerald-950/60 border border-emerald-500 text-emerald-300 text-xs font-bold rounded-xl animate-fade-in">
              {groceryCopiedMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {smartGrocery.aisles.map((aisle) => (
              <div
                key={aisle.id}
                className="bg-slate-900 border border-slate-800 p-5 rounded-2xl shadow-lg space-y-3"
              >
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{aisle.icon}</span>
                    <h4 className="text-sm font-bold text-white">{aisle.title}</h4>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                    {aisle.items.length} ítems
                  </span>
                </div>

                <div className="space-y-1.5">
                  {aisle.items.map((item) => {
                    const checked = checkedGroceryIds.includes(item.foodId);
                    return (
                      <label
                        key={item.foodId}
                        onClick={() => handleToggleGroceryItem(item.foodId)}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-all text-xs ${
                          checked
                            ? 'bg-emerald-950/20 border-emerald-500/30 opacity-60 line-through'
                            : 'bg-slate-800/40 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="w-4 h-4 rounded text-emerald-500 bg-slate-900 border-slate-700"
                          />
                          <div className="truncate">
                            <span className="font-semibold text-white">{item.foodName}</span>
                            {item.isRegional && (
                              <span className="ml-1.5 text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded">
                                🏔️ Andino
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono whitespace-nowrap">
                          <span className="font-bold text-emerald-400">{item.displayAmount}</span>
                          <span className="text-[10px] text-slate-400 block">
                            {item.mealsCount} {item.mealsCount === 1 ? 'comida' : 'comidas'}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PESTAÑA 4: AYUNO INTERMITENTE Y ETAPAS METABÓLICAS */}
      {activeTab === 'fasting' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 bg-slate-900 border border-indigo-500/30 p-6 rounded-2xl shadow-xl flex flex-col items-center text-center space-y-5">
            <div>
              <span className="text-[10px] uppercase tracking-widest font-bold text-indigo-300">
                CRONÓMETRO METABÓLICO PERSISTENTE
              </span>
              <h3 className="text-xl font-extrabold text-white mt-1">
                {fastingEval.protocolSpec.label}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {fastingEval.protocolSpec.description}
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-1.5">
              {FASTING_PROTOCOLS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectFastingProtocol(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    fastingState.protocol === p.id
                      ? 'bg-indigo-500 text-white shadow-lg'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {p.id}
                </button>
              ))}
            </div>

            <div className="w-44 h-44 rounded-full border-8 border-slate-800 flex flex-col items-center justify-center bg-slate-950/60 shadow-inner px-3">
              <span className="text-[10px] uppercase font-bold text-indigo-300">
                {fastingEval.isActive ? `${fastingEval.progressPct}% Completado` : 'Listo para iniciar'}
              </span>
              <span className="text-xl font-black font-mono text-white mt-1">
                {fastingEval.elapsedFormatted}
              </span>
              <span className="text-[10px] text-slate-400 mt-1 font-mono">
                {fastingEval.isActive
                  ? `Faltan: ${fastingEval.remainingFormatted}`
                  : `Meta: ${fastingEval.protocolSpec.fastHours} horas`}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleFasting}
              className={`w-full py-3 rounded-xl font-extrabold text-xs transition-all ${
                fastingEval.isActive
                  ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40'
                  : 'bg-gradient-to-r from-indigo-500 to-cyan-500 hover:from-indigo-400 hover:to-cyan-400 text-slate-950 shadow-lg'
              }`}
            >
              {fastingEval.isActive
                ? '⏹ Finalizar Ventana de Ayuno'
                : `▶ Iniciar Ayuno ${fastingState.protocol} Ahora`}
            </button>
          </div>

          <div className="lg:col-span-7 bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-base font-bold text-white">Etapas Fisiológicas del Ayuno</h4>
                <p className="text-xs text-slate-400">
                  Evolución metabólica de tu organismo según las horas transcurridas.
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-indigo-300 bg-indigo-500/15 px-3 py-1 rounded-xl border border-indigo-500/30">
                Ayunos logrados: {fastingState.completedFasts}
              </span>
            </div>

            <div className="space-y-2.5">
              {METABOLIC_STAGES.map((stage) => {
                const isCurrent =
                  fastingEval.isActive && fastingEval.currentStage.name === stage.name;
                const isReached =
                  fastingEval.isActive && fastingEval.elapsedHours >= stage.minHours;
                return (
                  <div
                    key={stage.name}
                    className={`p-3.5 rounded-xl border transition-all ${
                      isCurrent
                        ? 'bg-indigo-500/15 border-indigo-400 shadow-md'
                        : isReached
                        ? 'bg-emerald-950/20 border-emerald-500/30'
                        : 'bg-slate-800/40 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        {isReached ? '✓ ' : ''}
                        {stage.name}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 text-indigo-300 border border-slate-700">
                        {stage.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                      {stage.summary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* PESTAÑA 5: DESPENSA SIERRA / CAJAMARCA / CELENDÍN */}
      {activeTab === 'sierra_catalog' && (
        /* Catálogo de Productos y Gastronomía de la Sierra / Cajamarca / Celendín */
        <div className="space-y-5">
          <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-900 border border-amber-500/30 p-5 rounded-2xl shadow-xl space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🏔️</span>
              <div>
                <h3 className="text-base font-bold text-white">Despensa Nutricional Andina: Cajamarca & Celendín</h3>
                <p className="text-xs text-amber-200">
                  Tabla de Composición de Alimentos del CENAN / INS adaptada a tu objetivo de fitness, pérdida de grasa y retención muscular.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-xs">
              <div className="bg-slate-850/80 p-2.5 rounded-xl border border-slate-800">
                <span className="text-amber-400 font-bold block">🥩 Proteínas de Alto Valor</span>
                <span className="text-slate-300 text-[11px]">Cuy (19% prot, bajo colesterol), Trucha andina (Omega-3), Quesillo fresco de Celendín.</span>
              </div>
              <div className="bg-slate-850/80 p-2.5 rounded-xl border border-slate-800">
                <span className="text-emerald-400 font-bold block">🥔 Carbohidratos Complejos</span>
                <span className="text-slate-300 text-[11px]">Papa nativa, Oca asoleada, Olluco, Chochoca y Mote: saciedad prolongada y almidón resistente.</span>
              </div>
              <div className="bg-slate-850/80 p-2.5 rounded-xl border border-slate-800">
                <span className="text-cyan-400 font-bold block">🌿 Fitonutrientes & Digestión</span>
                <span className="text-slate-300 text-[11px]">Caldo verde (paico, chamuca, hierbabuena), aguaymanto (antioxidantes) y cacao celendino.</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {FOODS.filter((f) => f.tags?.includes('cajamarca') || f.tags?.includes('celendin') || f.tags?.includes('sierra')).map((f) => (
              <div
                key={f.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 p-4 rounded-xl transition-all shadow-md space-y-2 flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-xs font-bold text-white">{f.name}</span>
                    <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.5 rounded font-mono uppercase whitespace-nowrap">
                      {f.category}
                    </span>
                  </div>
                  {f.notes && (
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                      {f.notes}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/80">
                  <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Kcal</span>
                      <span className="font-extrabold text-emerald-400">{f.per100.kcal}</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Prot</span>
                      <span className="font-extrabold text-cyan-300">{f.per100.proteinG}g</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Carb</span>
                      <span className="font-extrabold text-amber-300">{f.per100.carbsG}g</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Grasa</span>
                      <span className="font-extrabold text-rose-300">{f.per100.fatG}g</span>
                    </div>
                  </div>
                  <div className="text-[10px] text-slate-500 text-right mt-1.5 font-mono">
                    Valores por cada 100 {f.unit} • {f.source}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Pestaña de Alimentos Personalizados Creados con IA */}
      {activeTab === 'custom_foods' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-teal-500/30 p-5 rounded-2xl shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">✨</span>
                <h3 className="text-lg font-bold text-white">Mis Alimentos Creados con IA</h3>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-xl">
                Tus preparaciones caseras, platos locales y suplementos reconocidos y calculados
                automáticamente con base en CENAN / USDA y gastronomía peruana.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAiFoodQuery('');
                setAiEstimate(null);
                setFormName('');
                setFormCategory('dishes');
                setFormUnit('g');
                setFormServingLabel('1 porción (100g)');
                setFormServingAmount('100');
                setFormKcal('150');
                setFormProteinG('10');
                setFormCarbsG('15');
                setFormFatG('5');
                setFormFiberG('2');
                setFormNotes('');
                setAiFoodSuccessMsg(null);
                setIsAiFoodModalOpen(true);
              }}
              className="px-4 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2"
            >
              <span>🤖</span>
              <span>+ Crear Nuevo Alimento con IA</span>
            </button>
          </div>

          {customFoods.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-4">
              <div className="text-4xl">🍲</div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h4 className="text-sm font-bold text-white">Aún no tienes alimentos personalizados</h4>
                <p className="text-xs text-slate-400">
                  Usa el asistente de IA para agregar cualquier plato típico, batido o preparación.
                  La IA detectará automáticamente sus ingredientes y calculará proteínas, carbohidratos, grasas y calorías.
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-2 pt-2">
                {[
                  'Lomo saltado casero',
                  'Caldo verde con quesillo',
                  'Tarwi con papa sancochada',
                  'Batido whey con avena y plátano',
                  'Sango de trigo con queso',
                  'Seco de res con frijoles',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleOpenAiFoodModalWithQuery(sample)}
                    className="text-[11px] bg-slate-800 hover:bg-slate-700 text-teal-300 px-3 py-1.5 rounded-lg border border-teal-500/20 transition-colors"
                  >
                    + {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {customFoods.map((cf) => (
                <div
                  key={cf.id}
                  className="bg-slate-900/90 border border-teal-500/30 hover:border-teal-400/60 p-4 rounded-xl transition-all shadow-md flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1">
                    <div className="flex justify-between items-start gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] bg-teal-500/20 text-teal-300 border border-teal-500/30 px-1.5 py-0.5 rounded font-mono uppercase">
                          ✨ IA
                        </span>
                        <h4 className="text-xs font-bold text-white">{cf.name}</h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomFood(cf.id)}
                        className="text-slate-500 hover:text-rose-400 p-1 text-xs transition-colors rounded"
                        title="Eliminar alimento de mi catálogo"
                      >
                        🗑️
                      </button>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                      <span className="capitalize">{FOOD_CATEGORY_LABELS[cf.category as FoodCategory] || cf.category}</span>
                      <span>•</span>
                      <span>{cf.servings?.[0]?.label || `1 porción (${cf.unit})`}</span>
                    </div>

                    {cf.notes && (
                      <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                        {cf.notes}
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                      <div className="bg-slate-850 p-1 rounded">
                        <span className="text-slate-500 block">Kcal</span>
                        <span className="font-extrabold text-emerald-400">{cf.per100.kcal}</span>
                      </div>
                      <div className="bg-slate-850 p-1 rounded">
                        <span className="text-slate-500 block">Prot</span>
                        <span className="font-extrabold text-cyan-300">{cf.per100.proteinG}g</span>
                      </div>
                      <div className="bg-slate-850 p-1 rounded">
                        <span className="text-slate-500 block">Carb</span>
                        <span className="font-extrabold text-amber-300">{cf.per100.carbsG}g</span>
                      </div>
                      <div className="bg-slate-850 p-1 rounded">
                        <span className="text-slate-500 block">Grasa</span>
                        <span className="font-extrabold text-rose-300">{cf.per100.fatG}g</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-500 font-mono">
                        Por cada 100 {cf.unit}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFoodId(cf.id);
                          setAmountInput(String(cf.servings?.[0]?.amount || 100));
                          setIsModalOpen(true);
                        }}
                        className="text-[11px] font-bold text-teal-300 hover:text-white bg-teal-500/10 hover:bg-teal-500/30 px-2 py-1 rounded transition-colors"
                      >
                        + Registrar consumo
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. Pestaña de Catálogo Comunitario & Aprendizaje Colectivo con IA */}
      {activeTab === 'community_catalog' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-sky-500/30 p-5 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">🌐</span>
                <h3 className="text-lg font-bold text-white">Catálogo Comunitario & Aprendizaje Colectivo IA</h3>
                <span className="text-[10px] bg-sky-500/20 text-sky-300 border border-sky-500/30 px-2 py-0.5 rounded-full font-bold">
                  {communityFoods.length} alimentos
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Base colaborativa viva. Cada vez que tú u otro usuario crea un nuevo alimento con IA,
                se sincroniza para que todos puedan buscarlo, usarlo en sus dietas y validar su composición.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleManualCloudSync}
                disabled={isSyncingCommunity}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-300 font-semibold text-xs rounded-xl border border-sky-500/30 transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50"
              >
                <span className={isSyncingCommunity ? 'animate-spin' : ''}>🔄</span>
                <span>{isSyncingCommunity ? 'Sincronizando...' : 'Sincronizar Nube'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsExportImportModalOpen(true)}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl border border-slate-700 transition-all flex items-center gap-1.5 active:scale-95"
              >
                <span>📋</span>
                <span>Importar / Exportar</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAiFoodQuery('');
                  setAiEstimate(null);
                  setFormName('');
                  setFormCategory('dishes');
                  setFormUnit('g');
                  setFormServingLabel('1 porción (100g)');
                  setFormServingAmount('100');
                  setFormKcal('150');
                  setFormProteinG('10');
                  setFormCarbsG('15');
                  setFormFatG('5');
                  setFormFiberG('2');
                  setFormNotes('');
                  setFormShareWithCommunity(true);
                  setAiFoodSuccessMsg(null);
                  setIsAiFoodModalOpen(true);
                }}
                className="px-3.5 py-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center gap-1.5"
              >
                <span>🤖</span>
                <span>+ Aportar con IA</span>
              </button>
            </div>
          </div>

          {communitySyncMessage && (
            <div className="p-3 bg-sky-950/40 border border-sky-500/40 text-sky-200 text-xs rounded-xl animate-fade-in flex items-center gap-2">
              <span>ℹ️</span>
              <span>{communitySyncMessage}</span>
            </div>
          )}

          {/* Grilla de Alimentos Comunitarios */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {communityFoods.map((cf) => (
              <div
                key={cf.id}
                className="bg-slate-900/90 border border-slate-800 hover:border-sky-500/50 p-4 rounded-xl transition-all shadow-md flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <span className="text-[9px] bg-sky-500/20 text-sky-300 border border-sky-500/30 px-1.5 py-0.5 rounded font-mono uppercase whitespace-nowrap">
                        🌐 Comunidad
                      </span>
                      <h4 className="text-xs font-bold text-white truncate">{cf.name}</h4>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleUpvoteCommunityFood(cf.id, e)}
                      className="flex items-center gap-1 text-[11px] bg-slate-800 hover:bg-amber-500/20 text-amber-300 border border-slate-700 hover:border-amber-500/40 px-2 py-0.5 rounded-lg transition-all active:scale-90 font-mono"
                      title="Validar y apoyar este alimento para la comunidad"
                    >
                      <span>👍</span>
                      <span>{cf.upvotes}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] text-slate-400">
                    <span className="capitalize">{FOOD_CATEGORY_LABELS[cf.category as FoodCategory] || cf.category}</span>
                    <span>•</span>
                    <span>{cf.servings?.[0]?.label || `1 porción (${cf.unit})`}</span>
                  </div>

                  <div className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                    <span>Aportado por:</span>
                    <span className="text-sky-300 font-semibold">{cf.contributorName}</span>
                    <span>• {cf.confidencePct}% conf. IA</span>
                  </div>

                  {cf.notes && (
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed bg-slate-950/60 p-2 rounded-lg border border-slate-800">
                      {cf.notes}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-800/80 space-y-2">
                  <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Kcal</span>
                      <span className="font-extrabold text-emerald-400">{cf.per100.kcal}</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Prot</span>
                      <span className="font-extrabold text-cyan-300">{cf.per100.proteinG}g</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Carb</span>
                      <span className="font-extrabold text-amber-300">{cf.per100.carbsG}g</span>
                    </div>
                    <div className="bg-slate-850 p-1 rounded">
                      <span className="text-slate-500 block">Grasa</span>
                      <span className="font-extrabold text-rose-300">{cf.per100.fatG}g</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10px] text-slate-500 font-mono">
                      Por cada 100 {cf.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFoodId(cf.id);
                        setAmountInput(String(cf.servings?.[0]?.amount || 100));
                        setIsModalOpen(true);
                      }}
                      className="text-[11px] font-bold text-sky-300 hover:text-white bg-sky-500/10 hover:bg-sky-500/30 px-2 py-1 rounded transition-colors"
                    >
                      + Registrar consumo
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal de Registro de Comida */}
      {isModalOpen && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-slate-800 max-w-md p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-white">Registrar Alimento</h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Momento del día */}
            <div>
              <label className="text-xs text-slate-300 font-semibold block mb-1">Comida:</label>
              <div className="flex gap-1">
                {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((slot) => (
                  <button
                    key={slot}
                    onClick={() => setSelectedSlot(slot)}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg capitalize transition-colors ${
                      selectedSlot === slot
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {slot}
                  </button>
                ))}
              </div>
            </div>

            {/* Buscador inteligente de alimentos y selector por categoría */}
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <label className="text-xs text-slate-300 font-semibold block">Buscar en Catálogo:</label>
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    handleOpenAiFoodModalWithQuery(searchFilter);
                  }}
                  className="text-[11px] font-bold text-teal-400 hover:text-teal-300 flex items-center gap-1 transition-colors"
                >
                  <span>✨</span>
                  <span>+ Crear con IA</span>
                </button>
              </div>

              {/* Pestañas rápidas de categorías */}
              <div className="flex flex-wrap gap-1">
                {[
                  { id: 'popular', label: '🔥 Populares' },
                  { id: 'community', label: '🌐 Comunidad IA' },
                  { id: 'protein', label: '🍳 Huevos & Proteína' },
                  { id: 'carbs', label: '🥔 Tubérculos & Arroz' },
                  { id: 'vegetables', label: '🥗 Verduras' },
                  { id: 'cajamarca', label: '🏔️ Cajamarca / Celendín' },
                  { id: 'dairy', label: '🥛 Lácteos' },
                  { id: 'all', label: 'Todos' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCatalogCategory(cat.id as any)}
                    className={`text-[10px] px-2 py-1 rounded-lg font-bold transition-all ${
                      catalogCategory === cat.id
                        ? 'bg-emerald-500 text-slate-950 shadow-md font-extrabold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Input de búsqueda multi-término */}
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ej. Huevo cocido, frito, papa, pollo, cuy, atún, mango..."
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-3 pr-8 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                {searchFilter && (
                  <button
                    type="button"
                    onClick={() => setSearchFilter('')}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-white text-xs font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Lista scrollable de resultados */}
              <div className="max-h-48 overflow-y-auto space-y-1 bg-slate-950 p-2 rounded-xl border border-slate-800">
                {filteredFoods.length === 0 ? (
                  <div className="text-center py-5 px-3 space-y-2.5">
                    <div className="text-xs text-slate-400">
                      No se encontraron alimentos para &quot;{searchFilter}&quot;.
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsModalOpen(false);
                        handleOpenAiFoodModalWithQuery(searchFilter);
                      }}
                      className="px-3.5 py-2 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 inline-flex items-center gap-1.5"
                    >
                      <span>🤖</span>
                      <span>Crear &quot;{searchFilter}&quot; con IA y autocompletar</span>
                    </button>
                  </div>
                ) : (
                  filteredFoods.slice(0, 40).map((f) => {
                    const isRegional = f.tags?.includes('cajamarca') || f.tags?.includes('celendin');
                    const isCustomAi = f.tags?.includes('ia_custom') || f.tags?.includes('usuario');
                    const isCommunity = f.tags?.includes('comunidad');
                    const isSelected = selectedFoodId === f.id;
                    return (
                      <button
                        key={f.id}
                        onClick={() => setSelectedFoodId(f.id)}
                        className={`w-full text-left p-2 rounded-lg text-xs transition-colors flex justify-between items-center ${
                          isSelected
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold'
                            : 'text-slate-300 hover:bg-slate-850 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-1 min-w-0 pr-2">
                          {isCommunity ? (
                            <span className="text-[9px] bg-sky-500/20 text-sky-300 px-1.5 py-0.5 rounded border border-sky-500/30 whitespace-nowrap flex items-center gap-1">
                              <span>🌐 Comunidad</span>
                              <span
                                onClick={(e) => handleUpvoteCommunityFood(f.id, e)}
                                title="Votar / Validar alimento"
                                className="cursor-pointer hover:text-white"
                              >
                                👍
                              </span>
                            </span>
                          ) : isCustomAi ? (
                            <span className="text-[9px] bg-teal-500/20 text-teal-300 px-1.5 py-0.5 rounded border border-teal-500/30 whitespace-nowrap">
                              ✨ Mi Alimento
                            </span>
                          ) : isRegional ? (
                            <span className="text-[9px] bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30 whitespace-nowrap">
                              🏔️ Andino
                            </span>
                          ) : null}
                          <span className="truncate">{f.name}</span>
                        </div>
                        <div className="text-right text-[10px] text-slate-400 whitespace-nowrap font-mono">
                          <span className="text-emerald-400 font-bold">{f.per100.kcal} kcal</span> •{' '}
                          <span>{f.per100.proteinG}g P</span>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Cantidad con atajos rápidos */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-xs text-slate-300 font-semibold">
                  Cantidad ({selectedFood.unit}):
                </label>
                <div className="flex gap-1">
                  {['50', '100', '150', '200', '250'].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setAmountInput(g)}
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono transition-colors ${
                        amountInput === g
                          ? 'bg-emerald-500 text-slate-950 font-bold'
                          : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                      }`}
                    >
                      {g}g
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono"
              />
            </div>

            {/* Preview de Nutrientes */}
            <div className="p-3 bg-slate-800/60 rounded-xl border border-slate-700/60 text-xs text-slate-300 flex justify-around">
              <div>
                <span className="text-slate-500 block text-[10px]">Calorías</span>
                <span className="font-bold text-emerald-400">{previewNutrients.kcal} kcal</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Proteína</span>
                <span className="font-bold text-cyan-400">{previewNutrients.proteinG}g</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Carbs</span>
                <span className="font-bold text-amber-400">{previewNutrients.carbsG}g</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Grasas</span>
                <span className="font-bold text-rose-400">{previewNutrients.fatG}g</span>
              </div>
            </div>

            <button
              onClick={handleSaveMeal}
              className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-sm rounded-xl transition-all shadow-lg shadow-emerald-500/20"
            >
              Guardar en Registro Diario
            </button>
          </div>
        </div>
      )}

      {/* Modal de Subida y Evaluación de Foto de Plato por IA */}
      {isPhotoModalOpen && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-purple-500/30 max-w-lg p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">📸</span>
                <div>
                  <h3 className="text-base font-bold text-white">Evaluación Nutricional por Fotografía</h3>
                  <p className="text-[11px] text-purple-300">Visión computacional y cálculo biomecánico-dietético</p>
                </div>
              </div>
              <button
                onClick={() => setIsPhotoModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Zona de subida de imagen */}
            <div className="space-y-3">
              <div className="border-2 border-dashed border-purple-500/40 hover:border-purple-400 rounded-2xl p-5 text-center transition-all bg-purple-950/10">
                <input
                  type="file"
                  accept="image/*"
                  id="meal-photo-upload"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <label htmlFor="meal-photo-upload" className="cursor-pointer space-y-2 block">
                  {photoPreviewUrl ? (
                    <div className="space-y-2">
                      <img
                        src={photoPreviewUrl}
                        alt="Plato analizado"
                        className="max-h-48 mx-auto rounded-xl object-cover shadow-lg border border-purple-500/40"
                      />
                      <span className="text-xs font-semibold text-purple-300 block">
                        ✓ {photoFile?.name} (Haz clic para cambiar foto)
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <span className="text-3xl block">🍽️</span>
                      <span className="text-xs font-bold text-purple-300 block">
                        Toca aquí para subir o tomar foto de tu plato
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        Identificará arroz, pollo, trucha, cuy, verduras, legumbres, quesillo, etc.
                      </span>
                    </div>
                  )}
                </label>
              </div>

              {/* Nota opcional del plato */}
              <div>
                <label className="text-xs text-slate-300 font-semibold block mb-1">
                  Nota o ingredientes especiales (Opcional):
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pechuga a la plancha con arroz blanco y ensalada fresca"
                  value={dishDescription}
                  onChange={(e) => setDishDescription(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                />
              </div>

              {/* Botón para iniciar análisis IA */}
              {photoFile && !photoAnalysisResult && (
                <button
                  onClick={handleRunPhotoAnalysis}
                  disabled={isAnalyzingPhoto}
                  className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs rounded-xl shadow-lg transition-transform active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {isAnalyzingPhoto ? (
                    <>
                      <span className="animate-spin text-sm">⚙️</span>
                      <span>Analizando alimentos, volumen y densidad calórica...</span>
                    </>
                  ) : (
                    <>
                      <span>✨</span>
                      <span>Analizar Plato con IA Especializada</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Resultado del análisis computacional de la foto con edición interactiva */}
            {photoAnalysisResult && (
              <div className="space-y-4 pt-2 border-t border-slate-800">
                <div className="bg-slate-850 p-4 rounded-xl border border-purple-500/30 space-y-3">
                  {/* Título y Selector de Momento de Comida */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                        {photoAnalysisResult.plateTitle}
                      </span>
                      <p className="text-xs text-slate-300 mt-1 font-medium">
                        {photoAnalysisResult.overallDescription}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-slate-400 font-semibold px-1">Registrar en:</span>
                      {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() =>
                            setPhotoAnalysisResult({ ...photoAnalysisResult, suggestedSlot: slot })
                          }
                          className={`text-[10px] px-2 py-0.5 rounded font-bold capitalize transition-all ${
                            photoAnalysisResult.suggestedSlot === slot
                              ? 'bg-purple-600 text-white shadow'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {slot === 'breakfast'
                            ? 'Desayuno'
                            : slot === 'lunch'
                            ? 'Almuerzo'
                            : slot === 'dinner'
                            ? 'Cena'
                            : 'Snack'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Resumen de Macros Detectados en Vivo */}
                  <div className="grid grid-cols-5 gap-1.5 text-center">
                    <div className="bg-slate-900 p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] text-slate-400 block font-semibold">Calorías</span>
                      <span className="text-base font-extrabold text-emerald-400">
                        {photoAnalysisResult.totalNutrients.kcal}
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-cyan-500/20">
                      <span className="text-[10px] text-cyan-400 block font-semibold">Proteína</span>
                      <span className="text-base font-extrabold text-cyan-300">
                        {photoAnalysisResult.totalNutrients.proteinG}g
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-amber-500/20">
                      <span className="text-[10px] text-amber-400 block font-semibold">Carbs</span>
                      <span className="text-base font-extrabold text-amber-300">
                        {photoAnalysisResult.totalNutrients.carbsG}g
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-rose-500/20">
                      <span className="text-[10px] text-rose-400 block font-semibold">Grasas</span>
                      <span className="text-base font-extrabold text-rose-300">
                        {photoAnalysisResult.totalNutrients.fatG}g
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2 rounded-lg border border-teal-500/20">
                      <span className="text-[10px] text-teal-400 block font-semibold">Fibra</span>
                      <span className="text-base font-extrabold text-teal-300">
                        {photoAnalysisResult.totalNutrients.fiberG}g
                      </span>
                    </div>
                  </div>

                  {/* Componentes individuales detectados con edición en tiempo real */}
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">
                        Componentes del plato ({photoAnalysisResult.components.length}):
                      </div>
                      <span className="text-[10px] text-purple-300">
                        Toca + / - o edita los gramos para ajustar tu porción
                      </span>
                    </div>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {photoAnalysisResult.components.map((c, cIdx) => (
                        <div
                          key={cIdx}
                          className="bg-slate-900/90 p-2.5 rounded-xl border border-slate-800/90 space-y-1.5 hover:border-slate-700 transition-all"
                        >
                          <div className="flex justify-between items-start gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-bold text-white text-xs">{c.name}</span>
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 uppercase font-mono">
                                  {c.category}
                                </span>
                                <span className="text-[9px] text-emerald-400 font-mono">
                                  ({c.confidencePct}% conf.)
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">{c.visualCue}</p>
                            </div>

                            {/* Botón para eliminar componente erróneo */}
                            <button
                              type="button"
                              onClick={() => handleRemoveComponent(cIdx)}
                              className="text-slate-500 hover:text-rose-400 p-1 text-sm transition-colors rounded hover:bg-slate-800"
                              title="Eliminar este alimento del plato"
                            >
                              🗑️
                            </button>
                          </div>

                          {/* Controles de ajuste de gramos y macros en vivo */}
                          <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 text-xs">
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-400">Porción:</span>
                              <button
                                type="button"
                                onClick={() => handleUpdateComponentGrams(cIdx, c.estimatedGrams - 25)}
                                className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded flex items-center justify-center text-xs active:scale-95"
                              >
                                -
                              </button>
                              <input
                                type="number"
                                value={c.estimatedGrams}
                                onChange={(e) =>
                                  handleUpdateComponentGrams(cIdx, parseFloat(e.target.value) || 0)
                                }
                                className="w-14 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-center text-xs text-white font-mono"
                              />
                              <span className="text-[10px] text-slate-400">g</span>
                              <button
                                type="button"
                                onClick={() => handleUpdateComponentGrams(cIdx, c.estimatedGrams + 25)}
                                className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded flex items-center justify-center text-xs active:scale-95"
                              >
                                +
                              </button>
                            </div>

                            <div className="text-[11px] text-slate-300 font-mono">
                              <span className="text-emerald-400 font-bold">{c.nutrients.kcal} kcal</span> •{' '}
                              <span className="text-cyan-300">{c.nutrients.proteinG}g P</span> •{' '}
                              <span className="text-amber-300">{c.nutrients.carbsG}g C</span> •{' '}
                              <span className="text-rose-300">{c.nutrients.fatG}g G</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Botón y panel para añadir alimento extra que no fue detectado */}
                    {isAddingExtraComponent ? (
                      <div className="bg-slate-900 p-3 rounded-xl border border-purple-500/40 space-y-2 mt-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-bold text-purple-300">Añadir Componente Extra al Plato:</span>
                          <button
                            type="button"
                            onClick={() => setIsAddingExtraComponent(false)}
                            className="text-slate-400 hover:text-white text-xs font-bold"
                          >
                            ✕
                          </button>
                        </div>
                        <div className="flex gap-2">
                          <select
                            value={extraFoodId}
                            onChange={(e) => setExtraFoodId(e.target.value)}
                            className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                          >
                            {allFoods.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name} ({f.per100.kcal} kcal/100g)
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              value={extraFoodGrams}
                              onChange={(e) => setExtraFoodGrams(e.target.value)}
                              className="w-16 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white text-center font-mono"
                              placeholder="g"
                            />
                            <span className="text-xs text-slate-400">g</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleAddExtraComponent}
                          className="w-full py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs rounded-lg transition-colors"
                        >
                          ✓ Añadir al Plato y Recalcular Macros
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setIsAddingExtraComponent(true)}
                        className="w-full py-1.5 bg-slate-800 hover:bg-slate-750 text-purple-300 hover:text-purple-200 border border-purple-500/30 border-dashed rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>➕</span>
                        <span>¿Falta algún alimento? Toca aquí para agregarlo</span>
                      </button>
                    )}
                  </div>

                  {/* Veredicto de especialista y recomendaciones */}
                  <div className="bg-indigo-950/30 p-3 rounded-lg border border-indigo-500/30 text-xs space-y-1">
                    <div className="font-bold text-indigo-300 flex items-center gap-1">
                      <span>🩺</span> Veredicto de Nutricionista Deportivo:
                    </div>
                    <p className="text-slate-300 text-[11px] leading-relaxed">
                      {photoAnalysisResult.dietitianVerdict}
                    </p>
                    <ul className="list-disc list-inside text-[10px] text-slate-400 space-y-0.5 mt-1">
                      {photoAnalysisResult.recommendations.map((rec, rIdx) => (
                        <li key={rIdx}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {savePhotoSuccess ? (
                  <div className="p-3 bg-emerald-950/60 border border-emerald-500 text-emerald-300 text-xs text-center font-bold rounded-xl animate-fade-in">
                    ✓ ¡Alimentos y macronutrientes del plato guardados en tu registro de hoy!
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <button
                      onClick={handleConfirmPhotoAnalysis}
                      className="flex-1 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95"
                    >
                      ✓ Confirmar e Incorporar ({photoAnalysisResult.totalNutrients.kcal} kcal • {photoAnalysisResult.totalNutrients.proteinG}g Prot)
                    </button>
                    <button
                      onClick={() => setPhotoAnalysisResult(null)}
                      className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs rounded-xl transition-colors"
                    >
                      Reintentar
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal de Reconocimiento y Creación de Alimento con IA */}
      {isAiFoodModalOpen && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-teal-500/30 max-w-xl p-5 sm:p-6 space-y-4 shadow-2xl">
            {/* Cabecera */}
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🤖</span>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Asistente de IA: Crear Nuevo Alimento
                  </h3>
                  <p className="text-[11px] text-teal-300">
                    Autocompleta proteínas, carbohidratos, grasas y calorías según CENAN / USDA
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAiFoodModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold p-1 text-sm transition-colors"
              >
                ✕
              </button>
            </div>

            {/* Entrada de Consulta de IA */}
            <div className="space-y-2 bg-slate-950 p-4 rounded-xl border border-teal-500/20">
              <label className="text-xs font-semibold text-slate-300 block">
                Escribe o describe el alimento / plato a reconocer:
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiFoodQuery}
                  onChange={(e) => setAiFoodQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRunAiFoodRecognition();
                    }
                  }}
                  placeholder="Ej. Seco de res con frijoles, Caldo verde con huevo, Batido de avena y whey..."
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
                />
                <button
                  type="button"
                  onClick={() => handleRunAiFoodRecognition()}
                  disabled={isAiAnalyzingFood || !aiFoodQuery.trim()}
                  className="px-4 py-2 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs rounded-xl shadow transition-all flex items-center gap-1.5 whitespace-nowrap active:scale-95"
                >
                  {isAiAnalyzingFood ? (
                    <>
                      <span className="animate-spin text-sm">⚙️</span>
                      <span>Calculando...</span>
                    </>
                  ) : (
                    <>
                      <span>✨</span>
                      <span>Calcular con IA</span>
                    </>
                  )}
                </button>
              </div>

              {/* Sugerencias rápidas para probar con un clic */}
              <div className="pt-1">
                <span className="text-[10px] text-slate-400 block mb-1">Prueba rápida:</span>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Lomo saltado casero',
                    'Caldo verde con quesillo y huevo',
                    'Tarwi sancochado con papa',
                    'Ají de gallina con arroz',
                    'Batido whey con plátano y avena',
                    'Sango de trigo con queso',
                  ].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => {
                        setAiFoodQuery(chip);
                        handleRunAiFoodRecognition(chip);
                      }}
                      className="text-[10px] bg-slate-850 hover:bg-slate-800 text-teal-300/90 border border-teal-500/20 px-2 py-0.5 rounded-lg transition-colors"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Veredicto / Razonamiento de IA */}
            {aiEstimate && (
              <div className="bg-teal-950/20 border border-teal-500/30 p-3 rounded-xl space-y-1.5 text-xs animate-fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-teal-300 font-bold">
                    <span>🧠</span>
                    <span>Reconocido por IA: {aiEstimate.name}</span>
                  </div>
                  <span className="text-[10px] bg-teal-500/20 text-teal-300 px-2 py-0.5 rounded font-mono font-bold">
                    {aiEstimate.confidencePct}% confianza
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {aiEstimate.notes}
                </p>
                {aiEstimate.dietaryInsights && aiEstimate.dietaryInsights.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-[10px] text-slate-400">Análisis nutricional:</span>
                    {aiEstimate.dietaryInsights.map((insight: string, i: number) => (
                      <span
                        key={i}
                        className="text-[10px] bg-slate-800 text-teal-200 px-1.5 py-0.5 rounded border border-teal-500/20"
                      >
                        {insight}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Formulario Editable de Macronutrientes */}
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                    Nombre del alimento:
                  </label>
                  <input
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ej. Lomo saltado"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                    Categoría:
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as FoodCategory)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    {(
                      [
                        'dishes',
                        'protein',
                        'carbs',
                        'vegetables',
                        'fruits',
                        'fats',
                        'dairy',
                        'drinks',
                        'processed',
                      ] as FoodCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {FOOD_CATEGORY_LABELS[cat] || cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Porción sugerida y unidad */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                    Unidad:
                  </label>
                  <select
                    value={formUnit}
                    onChange={(e) => setFormUnit(e.target.value as 'g' | 'ml')}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white"
                  >
                    <option value="g">Gramos (g)</option>
                    <option value="ml">Mililitros (ml)</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                    Cantidad porción:
                  </label>
                  <input
                    type="number"
                    value={formServingAmount}
                    onChange={(e) => setFormServingAmount(e.target.value)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                    Etiqueta porción:
                  </label>
                  <input
                    type="text"
                    value={formServingLabel}
                    onChange={(e) => setFormServingLabel(e.target.value)}
                    placeholder="1 plato (350g)"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              {/* Macronutrientes por 100g */}
              <div>
                <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                  Macronutrientes (por cada 100 {formUnit}):
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  <div className="bg-slate-800/80 p-2 rounded-lg border border-slate-700/70 text-center">
                    <span className="text-[10px] text-slate-400 block font-semibold">Kcal</span>
                    <input
                      type="number"
                      value={formKcal}
                      onChange={(e) => setFormKcal(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded mt-1 px-1 py-0.5 text-center text-xs font-bold text-emerald-400 font-mono"
                    />
                  </div>

                  <div className="bg-slate-800/80 p-2 rounded-lg border border-cyan-500/20 text-center">
                    <span className="text-[10px] text-cyan-400 block font-semibold">Prot (g)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={formProteinG}
                      onChange={(e) => setFormProteinG(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded mt-1 px-1 py-0.5 text-center text-xs font-bold text-cyan-300 font-mono"
                    />
                  </div>

                  <div className="bg-slate-800/80 p-2 rounded-lg border border-amber-500/20 text-center">
                    <span className="text-[10px] text-amber-400 block font-semibold">Carb (g)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={formCarbsG}
                      onChange={(e) => setFormCarbsG(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded mt-1 px-1 py-0.5 text-center text-xs font-bold text-amber-300 font-mono"
                    />
                  </div>

                  <div className="bg-slate-800/80 p-2 rounded-lg border border-rose-500/20 text-center">
                    <span className="text-[10px] text-rose-400 block font-semibold">Grasa (g)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={formFatG}
                      onChange={(e) => setFormFatG(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded mt-1 px-1 py-0.5 text-center text-xs font-bold text-rose-300 font-mono"
                    />
                  </div>

                  <div className="bg-slate-800/80 p-2 rounded-lg border border-teal-500/20 text-center">
                    <span className="text-[10px] text-teal-400 block font-semibold">Fibra (g)</span>
                    <input
                      type="number"
                      step="0.1"
                      value={formFiberG}
                      onChange={(e) => setFormFiberG(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded mt-1 px-1 py-0.5 text-center text-xs font-bold text-teal-300 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Previsualización para la porción habitual completa */}
              {(() => {
                const amt = parseFloat(formServingAmount) || 100;
                const factor = amt / 100;
                const servingKcal = Math.round((parseFloat(formKcal) || 0) * factor);
                const servingP = ((parseFloat(formProteinG) || 0) * factor).toFixed(1);
                const servingC = ((parseFloat(formCarbsG) || 0) * factor).toFixed(1);
                const servingF = ((parseFloat(formFatG) || 0) * factor).toFixed(1);
                return (
                  <div className="p-2.5 bg-slate-950 rounded-xl border border-slate-800 text-xs flex justify-between items-center text-slate-300 font-mono">
                    <span className="text-slate-400 text-[11px]">
                      Totales por porción ({amt} {formUnit}):
                    </span>
                    <span className="text-[11px]">
                      <strong className="text-emerald-400">{servingKcal} kcal</strong> •{' '}
                      <span className="text-cyan-300">{servingP}g P</span> •{' '}
                      <span className="text-amber-300">{servingC}g C</span> •{' '}
                      <span className="text-rose-300">{servingF}g G</span>
                    </span>
                  </div>
                );
              })()}

              {/* Notas y origen */}
              <div>
                <label className="text-[11px] text-slate-300 font-semibold block mb-1">
                  Notas / Descripción / Fuente:
                </label>
                <input
                  type="text"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Detalles sobre la preparación o ingredientes..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white"
                />
              </div>

              {/* Opción de Compartir con la Comunidad */}
              <div className="bg-gradient-to-r from-sky-950/40 to-blue-950/40 p-3.5 rounded-xl border border-sky-500/30 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs text-sky-200">
                  <input
                    type="checkbox"
                    checked={formShareWithCommunity}
                    onChange={(e) => setFormShareWithCommunity(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded text-sky-500 focus:ring-sky-500 bg-slate-800 border-slate-700"
                  />
                  <div>
                    <span className="font-bold text-sky-300">
                      🌐 Compartir en el Catálogo Comunitario IA (Colaborativo)
                    </span>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Este alimento se sincronizará automáticamente para que otros usuarios y dispositivos puedan buscarlo, usarlo en sus dietas y validar sus macronutrientes.
                    </p>
                  </div>
                </label>

                {formShareWithCommunity && (
                  <div className="pt-2 pl-6 border-t border-sky-500/20 flex flex-col sm:flex-row sm:items-center gap-1.5">
                    <label className="text-[10px] text-slate-400 whitespace-nowrap">
                      Tu nombre o alias de autor:
                    </label>
                    <input
                      type="text"
                      value={formContributorName}
                      onChange={(e) => setFormContributorName(e.target.value)}
                      placeholder="Ej: Chef Fitness / Atleta Cajamarca"
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white placeholder-slate-500"
                    />
                  </div>
                )}
              </div>

              {/* Opción de registrar directamente hoy */}
              <div className="bg-slate-850 p-3 rounded-xl border border-slate-800 flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={formAlsoLogToday}
                    onChange={(e) => setFormAlsoLogToday(e.target.checked)}
                    className="w-4 h-4 rounded text-teal-500 focus:ring-teal-500 bg-slate-800 border-slate-700"
                  />
                  <span>Registrar también en mi consumo de hoy</span>
                </label>

                {formAlsoLogToday && (
                  <select
                    value={formLogSlot}
                    onChange={(e) => setFormLogSlot(e.target.value as MealSlot)}
                    className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-white capitalize"
                  >
                    {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((s) => (
                      <option key={s} value={s}>
                        {MEAL_SLOT_LABELS[s] || s}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            {aiFoodErrorMsg && (
              <div className="p-3 bg-rose-950/60 border border-rose-500 text-rose-300 text-xs text-center font-bold rounded-xl animate-fade-in">
                ⚠️ {aiFoodErrorMsg}
              </div>
            )}

            {aiFoodSuccessMsg && (
              <div className="p-3 bg-emerald-950/60 border border-emerald-500 text-emerald-300 text-xs text-center font-bold rounded-xl animate-fade-in">
                ✓ {aiFoodSuccessMsg}
              </div>
            )}

            {/* Acciones del Modal */}
            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsAiFoodModalOpen(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveCustomFood}
                disabled={isSavingCustomFood || (!formName.trim() && !aiFoodQuery.trim())}
                className="flex-1 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-400 hover:to-emerald-400 disabled:opacity-50 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-1.5"
              >
                <span>{isSavingCustomFood ? '⏳' : formShareWithCommunity ? '🌐' : '💾'}</span>
                <span>
                  {isSavingCustomFood
                    ? 'Guardando y Sincronizando...'
                    : formShareWithCommunity
                    ? 'Guardar y Compartir con la Comunidad'
                    : 'Guardar Alimento en mi Catálogo'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Estilo Fitia: Dictado por Voz y Lenguaje Natural IA */}
      {isVoiceModalOpen && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-cyan-500/30 max-w-xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="text-2xl">🎙️</span>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Registro Rápido por Voz y Lenguaje Natural IA
                  </h3>
                  <p className="text-[11px] text-cyan-300">
                    Dicta o escribe todo lo que comiste en una sola frase (100% libre, sin muros de pago)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(false)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            {/* Selector de comida */}
            <div className="flex gap-1.5">
              {(['breakfast', 'lunch', 'dinner', 'snack'] as MealSlot[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setVoiceSlot(s)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    voiceSlot === s
                      ? 'bg-cyan-500 text-slate-950 shadow'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {MEAL_SLOT_LABELS[s] || s}
                </button>
              ))}
            </div>

            {/* Caja de dictado y texto natural */}
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <textarea
                  rows={3}
                  value={voiceTextQuery}
                  onChange={(e) => {
                    setVoiceTextQuery(e.target.value);
                    handleAnalyzeNaturalVoiceOrText(e.target.value);
                  }}
                  placeholder="Ejemplo: 2 huevos sancochados, 1 taza de avena, media palta y 150g de pechuga de pollo..."
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
                <button
                  type="button"
                  onClick={handleToggleMicDictation}
                  className={`px-4 rounded-xl font-extrabold text-xs flex flex-col items-center justify-center gap-1 transition-all border ${
                    isListeningMic
                      ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse'
                      : 'bg-slate-800 hover:bg-slate-700 border-cyan-500/40 text-cyan-300'
                  }`}
                >
                  <span className="text-xl">{isListeningMic ? '⏹' : '🎤'}</span>
                  <span>{isListeningMic ? 'Escuchando' : 'Dictar'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  '2 huevos sancochados, 50g avena y 1 papaya',
                  '150g pechuga de pollo, 200g arroz cocido y media palta',
                  '1 lata de atún, 150g papa sancochada y ensalada',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setVoiceTextQuery(sample);
                      handleAnalyzeNaturalVoiceOrText(sample);
                    }}
                    className="text-[10px] bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/20 px-2.5 py-1 rounded-lg transition-colors"
                  >
                    + &quot;{sample}&quot;
                  </button>
                ))}
              </div>
            </div>

            {/* Desglose detectado en vivo */}
            {voiceParsedResult && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <span className="text-xs font-bold text-white">
                    Alimentos detectados ({voiceParsedResult.items.length})
                  </span>
                  <span className="text-xs font-mono text-emerald-400 font-bold">
                    Total: {Math.round(voiceParsedResult.totalNutrients.kcal)} kcal •{' '}
                    {Math.round(voiceParsedResult.totalNutrients.proteinG)}g P
                  </span>
                </div>

                {voiceParsedResult.items.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-2">
                    Sigue escribiendo alimentos del catálogo (ej. huevos, pollo, arroz, avena, palta, papaya, trucha...).
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {voiceParsedResult.items.map((it, idx) => (
                      <div
                        key={`${it.food.id}-${idx}`}
                        className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-white truncate">{it.food.name}</div>
                          <div className="text-[10px] text-slate-400 font-mono">
                            {it.measureNote} →{' '}
                            <strong className="text-emerald-400">{Math.round(it.nutrients.kcal)} kcal</strong> •{' '}
                            {it.nutrients.proteinG}g P
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            value={it.amount}
                            onChange={(e) =>
                              handleUpdateVoiceItemAmount(idx, parseFloat(e.target.value) || 10)
                            }
                            className="w-16 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-right font-mono text-xs text-white"
                          />
                          <span className="text-[10px] text-slate-400">{it.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setIsVoiceModalOpen(false)}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-xl"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmVoiceItems}
                disabled={!voiceParsedResult || voiceParsedResult.items.length === 0}
                className="flex-1 py-2.5 bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 disabled:opacity-40 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg"
              >
                ✓ Registrar {voiceParsedResult?.items.length || 0} Alimentos en{' '}
                {MEAL_SLOT_LABELS[voiceSlot] || voiceSlot}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Estilo Fitia: Intercambio Inteligente de Alimentos Equivalentes (Smart Swap) */}
      {swapTargetLog && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-cyan-500/30 max-w-lg p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-cyan-400 tracking-wider">
                  🔄 INTERCAMBIO NUTRICIONAL EQUIVALENTE
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  Sustituir {swapTargetLog.foodName} ({swapTargetLog.amount} {swapTargetLog.unit})
                </h3>
                <p className="text-[11px] text-slate-400 font-mono">
                  Actual: {Math.round(swapTargetLog.nutrients.kcal)} kcal • {swapTargetLog.nutrients.proteinG}g P •{' '}
                  {swapTargetLog.nutrients.carbsG}g C • {swapTargetLog.nutrients.fatG}g G
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSwapTargetLog(null)}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSwapMode('isocaloric')}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  swapMode === 'isocaloric'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                ⚖️ Igualar Calorías
              </button>
              <button
                type="button"
                onClick={() => setSwapMode('isoprotein')}
                className={`flex-1 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  swapMode === 'isoprotein'
                    ? 'bg-cyan-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                🥩 Igualar Proteínas
              </button>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {swapOptions.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-400">
                  No se encontraron equivalentes directos para este ítem personalizado.
                </div>
              ) : (
                swapOptions.map((opt) => (
                  <div
                    key={opt.food.id}
                    className="p-3 rounded-xl bg-slate-800/60 border border-slate-800 hover:border-cyan-500/40 flex items-center justify-between gap-3 transition-all"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-white truncate">
                        {opt.food.name}{' '}
                        <span className="text-emerald-400 font-mono">
                          → {opt.suggestedAmount} {opt.unit}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{opt.reason}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleApplySmartSwap(opt)}
                      className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-extrabold text-xs whitespace-nowrap transition-transform active:scale-95"
                    >
                      Intercambiar
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal para Sincronización e Importar/Exportar Catálogo Comunitario */}
      {isExportImportModalOpen && (
        <div className="fe-modal-backdrop">
          <div className="fe-modal-panel bg-slate-900 border border-sky-500/30 max-w-lg p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">🌐</span>
                <div>
                  <h3 className="text-base font-bold text-white">
                    Compartir & Respaldar Catálogo Comunitario
                  </h3>
                  <p className="text-[11px] text-sky-300">
                    Sincronización multiusuario, exportación e importación de alimentos creados con IA
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsExportImportModalOpen(false);
                  setImportStatusMsg(null);
                }}
                className="text-slate-400 hover:text-white font-bold p-1"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div className="bg-slate-850 p-4 rounded-xl border border-slate-800 space-y-2">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <span>📥 Exportar Catálogo</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Descarga un archivo JSON con todos los {communityFoods.length} alimentos compartidos por la comunidad en este dispositivo para transferirlos o compartirlos con amigos.
                </p>
                <button
                  type="button"
                  onClick={handleExportCommunityJson}
                  className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                >
                  <span>💾</span>
                  <span>Descargar Archivo JSON Comunitario</span>
                </button>
              </div>

              <div className="bg-slate-850 p-4 rounded-xl border border-slate-800 space-y-3">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <span>📤 Importar Alimentos Compartidos (JSON)</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Pega aquí el contenido JSON exportado por otro usuario o dispositivo para incorporarlo a tu catálogo de inmediato.
                </p>
                <textarea
                  rows={4}
                  value={jsonImportInput}
                  onChange={(e) => setJsonImportInput(e.target.value)}
                  placeholder='Pegar aquí el JSON (ej. [{"name": "Mango", "per100": {...}}])'
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white font-mono placeholder-slate-600 focus:outline-none focus:border-sky-500"
                />

                {importStatusMsg && (
                  <div className={`p-2.5 rounded-lg text-xs font-semibold text-center ${
                    importStatusMsg.startsWith('✓')
                      ? 'bg-emerald-950/60 border border-emerald-500 text-emerald-300'
                      : 'bg-rose-950/60 border border-rose-500 text-rose-300'
                  }`}>
                    {importStatusMsg}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleImportCommunityJson}
                  disabled={!jsonImportInput.trim()}
                  className="w-full py-2.5 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 disabled:opacity-40 text-slate-950 font-extrabold text-xs rounded-xl shadow-lg transition-transform active:scale-95"
                >
                  Importar y Unir al Catálogo
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
