import type {
  LiveBusRouteEvidence,
  RagCitation,
  RagRetrievalMeta,
  TravelAskResult,
} from './rag/rag.types';

export type LocalTransportId = 'walk' | 'motorbike' | 'car4' | 'car7' | 'bus';

export type PlaceCategory = 'landmark' | 'beach' | 'food' | 'culture' | 'nature';

export interface LocalTransportRate {
  id: LocalTransportId;
  label: string;
  minPerKm: number;
  maxPerKm: number;
  speedKmh: number;
}

/**
 * Single source of truth for local urban transport rates (VND/km) and average city speeds.
 */
export const LOCAL_TRANSPORT_RATES: Record<LocalTransportId, LocalTransportRate> = {
  walk: { id: 'walk', label: 'Đi bộ', minPerKm: 0, maxPerKm: 0, speedKmh: 5 },
  motorbike: { id: 'motorbike', label: 'Xe máy', minPerKm: 10_000, maxPerKm: 15_000, speedKmh: 24 },
  car4: { id: 'car4', label: 'Ô tô 4 chỗ', minPerKm: 15_000, maxPerKm: 20_000, speedKmh: 28 },
  car7: { id: 'car7', label: 'Ô tô 7 chỗ', minPerKm: 18_000, maxPerKm: 25_000, speedKmh: 28 },
  bus: { id: 'bus', label: 'Xe buýt', minPerKm: 5_000, maxPerKm: 10_000, speedKmh: 20 },
};

export const DAY_TIME_LIMIT_HOURS = 12;

export interface TravelDeparturePointInput {
  label: string;
  lat: number;
  lng: number;
}

export interface TravelPlaceInput {
  id: string;
  name: string;
  category: PlaceCategory;
  description?: string;
  cost: number;
  durationHours: number;
  bestTime?: string;
  lat: number;
  lng: number;
  selectedActivities?: string[];
}

export interface TravelDayPlanInput {
  day: number;
  startTime: string;
  placeIds: string[];
}

export interface TravelAnalyzeRequest {
  origin?: string | null;
  destination: string;
  departureDate?: string | null;
  departurePoint: TravelDeparturePointInput;
  dayCount: number;
  localTransportId: LocalTransportId;
  userPreference?: string | null;
  selectedPlaces: TravelPlaceInput[];
  dayPlans?: TravelDayPlanInput[];
}

export interface CostRange {
  min: number;
  max: number;
}

export interface TravelOptimizedStopRef {
  id: string;
  name: string;
  lat: number;
  lng: number;
  day: number;
  order: number;
}

export interface TravelStopAnalysis {
  placeId: string;
  place: string;
  day: number;
  order: number;
  suggestedTimeSlot: string;
  activityCost: {
    entranceFee: CostRange;
    servicesCost: CostRange;
    note: string;
  };
  transportFromPrevious: {
    fromPlace: string;
    vehicle: string;
    distanceKm: number;
    costPerKm: CostRange;
    totalCost: CostRange;
    note: string;
  };
}

export interface TravelDayAnalysis {
  day: number;
  startTime: string;
  title: string;
  totalDistanceKm: number;
  estimatedVisitHours: number;
  estimatedTravelHours: number;
  stopOrders: number[];
  summary: string;
}

export interface TravelAnalysisResult {
  optimizedRoute: TravelOptimizedStopRef[];
  routeExplanation: string;
  days: TravelDayAnalysis[];
  stops: TravelStopAnalysis[];
  totalSummary: {
    activityCostTotal: CostRange;
    transportCostTotal: CostRange;
    grandTotal: CostRange;
  };
  transportTips: string;
  totalDistanceKm: number;
  citations: RagCitation[];
  recommendedBusRoutes: LiveBusRouteEvidence[];
}

export type TravelAnalysisSource = 'ai' | 'cache' | 'fallback';

export interface TravelAnalysisMeta {
  source: TravelAnalysisSource;
  model: string | null;
  cached: boolean;
  latencyMs: number;
  fallbackReason?: string;
  rag?: RagRetrievalMeta;
}

export interface TravelAnalyzeServiceOutput {
  result: TravelAnalysisResult;
  meta: TravelAnalysisMeta;
}

export interface TravelAskServiceOutput {
  result: TravelAskResult;
  meta: TravelAnalysisMeta;
}
