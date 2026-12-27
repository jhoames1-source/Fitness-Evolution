import { describe, expect, it } from 'vitest';
import {
  buildComprehensiveWeeklyReport,
  getIsoWeekMonday,
} from './weekly-progress-tracker';
import type { GoalRecord, ProfileRecord } from '../../data/local/schema';

const mockProfile: ProfileRecord = {
  id: 'u1',
  userId: 'u1',
  firstName: 'Crhistian',
  lastName: 'Atleta',
  birthDate: '1996-05-10',
  sex: 'male',
  heightCm: 172,
  initialWeightKg: 78,
  level: 'intermediate',
  trainingDaysPerWeek: 5,
  dailyActivity: 'moderate',
  avgSleepHours: 7.5,
  avgDailySteps: 8000,
  bmrMethod: 'mifflin_st_jeor',
  role: 'user',
  onboardingCompleted: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  deletedAt: null,
  version: 1,
};

const mockGoal: GoalRecord = {
  id: 'g1',
  userId: 'u1',
  primary: 'lose_weight',
  secondary: [],
  startWeightKg: 78,
  targetWeightKg: 72,
  startDate: '2026-12-01',
  targetDate: '2027-03-01',
  feasibility: 'viable',
  planCalories: 1900,
  proteinG: 155,
  fatG: 55,
  carbsG: 195,
  fiberG: 28,
  active: true,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  deletedAt: null,
  version: 1,
};

describe('Motor de Registro Semanal y Dictamen de Avance Esperado', () => {
  it('calcula correctamente el lunes ISO de inicio de semana', () => {
    // 2026-12-27 es Domingo -> Lunes debe ser 2026-12-21
    expect(getIsoWeekMonday('2026-12-27')).toBe('2026-12-21');
    expect(getIsoWeekMonday('2026-12-21')).toBe('2026-12-21');
  });

  it('evalúa avance semanal real de entrenamiento, nutrición y proyección esperada', () => {
    const now = '2026-12-27T10:00:00Z';
    const dates = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];

    const sessions = dates.slice(0, 4).map((date, idx) => ({
      id: `s-${idx}`,
      userId: 'u1',
      date,
      startedAt: now,
      finishedAt: now,
      status: 'completed' as const,
      notes: 'Piernas (16 series) • 360 kcal quemadas',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    }));

    const foods = dates.map((date, idx) => ({
      id: `f-${idx}`,
      userId: 'u1',
      date,
      slot: 'lunch' as const,
      foodId: 'pollo',
      foodName: 'Menú completo día',
      amount: 500,
      unit: 'g' as const,
      nutrients: { kcal: 1880, proteinG: 152, carbsG: 185, fatG: 54, fiberG: 26 },
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      version: 1,
    }));

    const report = buildComprehensiveWeeklyReport({
      referenceDate: '2026-12-27',
      todayDate: '2026-12-27',
      profile: mockProfile,
      goal: mockGoal,
      workoutSessions: sessions,
      foodLogs: foods,
      waterLogs: [],
      stepLogs: [],
      weightLogs: [],
      measurements: [],
    });

    expect(report.days.length).toBe(7);
    expect(report.training.completedSessions).toBe(4);
    expect(report.training.totalEffectiveSets).toBe(64);
    expect(report.nutrition.daysLogged).toBe(5);
    expect(report.nutrition.avgConsumedKcal).toBe(1880);
    expect(report.expectedProgress.idealWeeklyWeightDeltaKgMin).toBeLessThan(0);
    expect(report.expectedProgress.projectedRealWeeklyDeltaKg).toBeLessThan(0);
    expect(report.expectedProgress.expectedWeightIn4WeeksKg).toBeLessThan(78);
    expect(report.expectedProgress.verdictTitle.length).toBeGreaterThan(10);
  });
});
