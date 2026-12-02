import {
  CostRange,
  DAY_TIME_LIMIT_HOURS,
  LOCAL_TRANSPORT_RATES,
  TravelAnalysisResult,
  TravelAnalyzeRequest,
  TravelDayAnalysis,
  TravelOptimizedStopRef,
  TravelPlaceInput,
  TravelStopAnalysis,
} from './travel.types';
import type { GeminiEnrichmentOutput } from './travel.validator';
import type { RagContextPack } from './rag/rag.types';

const EARTH_RADIUS_KM = 6371;
const ROAD_DETOUR_FACTOR = 1.25;

export function calculateHaversineKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
}

export function estimateRoadDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
  const straight = calculateHaversineKm(from, to);
  return Math.round(straight * ROAD_DETOUR_FACTOR * 10) / 10;
}

function roundToThousand(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return Math.round(value / 1000) * 1000;
}

function normalizeCostRange(range: CostRange): CostRange {
  const a = Math.max(0, roundToThousand(range.min));
  const b = Math.max(0, roundToThousand(range.max));
  return a <= b ? { min: a, max: b } : { min: b, max: a };
}

function orderPlacesNearestNeighbor(
  start: { lat: number; lng: number },
  places: TravelPlaceInput[]
): TravelPlaceInput[] {
  const remaining = [...places];
  const ordered: TravelPlaceInput[] = [];
  let current = start;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;

    remaining.forEach((place, idx) => {
      const dist = calculateHaversineKm(current, place);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });

    const [next] = remaining.splice(bestIdx, 1);
    if (!next) break;
    ordered.push(next);
    current = next;
  }

  return ordered;
}

function parseStartTimeMinutes(startTime: string): number {
  const [hStr, mStr] = startTime.split(':');
  const hours = Number(hStr);
  const minutes = Number(mStr);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 8 * 60;
  return Math.max(0, Math.min(23 * 60 + 59, hours * 60 + minutes));
}

function formatMinutesAsClock(totalMinutes: number): string {
  const wrapped = ((Math.round(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface GroundedDaySchedule {
  day: number;
  startTime: string;
  places: TravelPlaceInput[];
  totalDistanceKm: number;
  estimatedVisitHours: number;
  estimatedTravelHours: number;
}

export interface DeterministicTripBaseline {
  days: GroundedDaySchedule[];
  stops: TravelStopAnalysis[];
  optimizedRoute: TravelOptimizedStopRef[];
  totalDistanceKm: number;
}

/**
 * Resolve day buckets from request `dayPlans` (preserving user allocation if supplied,
 * otherwise balancing across `dayCount` by duration) and compute exact leg distances
 * and canonical transport cost ranges.
 */
export function buildDeterministicBaseline(input: TravelAnalyzeRequest): DeterministicTripBaseline {
  const rate = LOCAL_TRANSPORT_RATES[input.localTransportId];
  const placeById = new Map(input.selectedPlaces.map((p) => [p.id, p]));

  const buckets: Array<{ day: number; startTime: string; places: TravelPlaceInput[] }> = Array.from(
    { length: input.dayCount },
    (_, idx) => ({
      day: idx + 1,
      startTime: input.dayPlans?.[idx]?.startTime || '08:00',
      places: [],
    })
  );

  const assigned = new Set<string>();
  if (input.dayPlans && input.dayPlans.length > 0) {
    input.dayPlans.slice(0, input.dayCount).forEach((plan, idx) => {
      const bucket = buckets[idx];
      if (!bucket) return;
      for (const pid of plan.placeIds) {
        const place = placeById.get(pid);
        if (place && !assigned.has(pid)) {
          bucket.places.push(place);
          assigned.add(pid);
        }
      }
    });
  }

  // Assign any unassigned places to the day with the lightest load
  const unassigned = input.selectedPlaces
    .filter((p) => !assigned.has(p.id))
    .sort((a, b) => b.durationHours - a.durationHours);

  for (const place of unassigned) {
    let targetIdx = 0;
    let lowestHours = Number.POSITIVE_INFINITY;
    buckets.forEach((b, idx) => {
      const hours = b.places.reduce((sum, item) => sum + item.durationHours, 0);
      if (hours < lowestHours) {
        lowestHours = hours;
        targetIdx = idx;
      }
    });
    buckets[targetIdx]?.places.push(place);
  }

  const stops: TravelStopAnalysis[] = [];
  const optimizedRoute: TravelOptimizedStopRef[] = [];
  const groundedDays: GroundedDaySchedule[] = [];
  let runningOrder = 1;
  let grandDistanceKm = 0;

  for (const bucket of buckets) {
    const ordered = orderPlacesNearestNeighbor(input.departurePoint, bucket.places);
    let cursorPoint: { lat: number; lng: number; name: string } = {
      lat: input.departurePoint.lat,
      lng: input.departurePoint.lng,
      name: input.departurePoint.label,
    };
    let clockMinutes = parseStartTimeMinutes(bucket.startTime);
    let dayDistanceKm = 0;
    let dayVisitHours = 0;

    for (const place of ordered) {
      const legDistanceKm = estimateRoadDistanceKm(cursorPoint, place);
      const travelMinutes = Math.max(5, Math.round((legDistanceKm / rate.speedKmh) * 60));
      clockMinutes += travelMinutes;

      const startClock = formatMinutesAsClock(clockMinutes);
      const endClock = formatMinutesAsClock(clockMinutes + place.durationHours * 60);
      clockMinutes += place.durationHours * 60;

      const entranceBase = roundToThousand(place.cost);
      const entranceRange: CostRange = {
        min: entranceBase,
        max: entranceBase > 0 ? roundToThousand(entranceBase * 1.15) : 0,
      };
      const defaultServicesRange: CostRange =
        place.category === 'food'
          ? { min: Math.max(50_000, entranceBase), max: Math.max(120_000, roundToThousand(entranceBase * 1.4)) }
          : { min: 30_000, max: 100_000 };

      const legCostRange = normalizeCostRange({
        min: legDistanceKm * rate.minPerKm,
        max: legDistanceKm * rate.maxPerKm,
      });

      const order = runningOrder++;
      dayDistanceKm += legDistanceKm;
      dayVisitHours += place.durationHours;

      optimizedRoute.push({
        id: place.id,
        name: place.name,
        lat: place.lat,
        lng: place.lng,
        day: bucket.day,
        order,
      });

      stops.push({
        placeId: place.id,
        place: place.name,
        day: bucket.day,
        order,
        suggestedTimeSlot: `${startClock} - ${endClock}`,
        activityCost: {
          entranceFee: entranceRange,
          servicesCost: defaultServicesRange,
          note:
            place.selectedActivities && place.selectedActivities.length > 0
              ? `Gợi ý hoạt động đã chọn: ${place.selectedActivities.join(', ')}.`
              : place.description || 'Chi phí ước tính cho vé vào cổng và ăn uống/dịch vụ tại điểm.',
        },
        transportFromPrevious: {
          fromPlace: cursorPoint.name,
          vehicle: rate.label,
          distanceKm: legDistanceKm,
          costPerKm: { min: rate.minPerKm, max: rate.maxPerKm },
          totalCost: legCostRange,
          note: `Di chuyển bằng ${rate.label.toLowerCase()} khoảng ${travelMinutes} phút.`,
        },
      });

      cursorPoint = { lat: place.lat, lng: place.lng, name: place.name };
    }

    // Add return-to-base distance into total day travel estimate when stops exist
    if (ordered.length > 0) {
      dayDistanceKm += estimateRoadDistanceKm(cursorPoint, input.departurePoint);
    }
    dayDistanceKm = Math.round(dayDistanceKm * 10) / 10;
    grandDistanceKm += dayDistanceKm;

    groundedDays.push({
      day: bucket.day,
      startTime: bucket.startTime,
      places: ordered,
      totalDistanceKm: dayDistanceKm,
      estimatedVisitHours: Math.round(dayVisitHours * 10) / 10,
      estimatedTravelHours: Math.round((dayDistanceKm / rate.speedKmh) * 10) / 10,
    });
  }

  return {
    days: groundedDays,
    stops,
    optimizedRoute,
    totalDistanceKm: Math.round(grandDistanceKm * 10) / 10,
  };
}

function sumTotalsFromStops(stops: TravelStopAnalysis[]): TravelAnalysisResult['totalSummary'] {
  const activityCostTotal: CostRange = { min: 0, max: 0 };
  const transportCostTotal: CostRange = { min: 0, max: 0 };

  for (const stop of stops) {
    activityCostTotal.min += stop.activityCost.entranceFee.min + stop.activityCost.servicesCost.min;
    activityCostTotal.max += stop.activityCost.entranceFee.max + stop.activityCost.servicesCost.max;
    transportCostTotal.min += stop.transportFromPrevious.totalCost.min;
    transportCostTotal.max += stop.transportFromPrevious.totalCost.max;
  }

  return {
    activityCostTotal,
    transportCostTotal,
    grandTotal: {
      min: activityCostTotal.min + transportCostTotal.min,
      max: activityCostTotal.max + transportCostTotal.max,
    },
  };
}

/**
 * Deterministic fallback result when Gemini API is unavailable, unconfigured, or timed out.
 */
export function buildDeterministicFallback(
  input: TravelAnalyzeRequest,
  baseline: DeterministicTripBaseline = buildDeterministicBaseline(input),
  ragContext?: RagContextPack
): TravelAnalysisResult {
  const rate = LOCAL_TRANSPORT_RATES[input.localTransportId];
  const topSnippet = ragContext?.chunks[0]?.doc.content;
  const preferenceLine = input.userPreference?.trim()
    ? ` Đã ưu tiên ngữ cảnh theo ghi chú "${input.userPreference.trim()}".`
    : '';

  const days: TravelDayAnalysis[] = baseline.days.map((day) => {
    const dayStops = baseline.stops.filter((s) => s.day === day.day);
    const totalHours = day.estimatedVisitHours + day.estimatedTravelHours;
    const overLimitNote =
      totalHours > DAY_TIME_LIMIT_HOURS
        ? ` Lưu ý tổng thời lượng ~${totalHours.toFixed(1)} giờ vượt mức gợi ý ${DAY_TIME_LIMIT_HOURS} giờ/ngày.`
        : '';

    return {
      day: day.day,
      startTime: day.startTime,
      title:
        day.places.length > 0
          ? `Ngày ${day.day}: ${day.places.map((p) => p.name).slice(0, 2).join(' – ')}`
          : `Ngày ${day.day}: Tự do khám phá ${input.destination}`,
      totalDistanceKm: day.totalDistanceKm,
      estimatedVisitHours: day.estimatedVisitHours,
      estimatedTravelHours: day.estimatedTravelHours,
      stopOrders: dayStops.map((s) => s.order),
      summary:
        day.places.length > 0
          ? `Gồm ${day.places.length} điểm dừng (${day.totalDistanceKm.toFixed(1)} km), sắp xếp theo thứ tự gần nhất từ ${input.departurePoint.label}.${overLimitNote}`
          : 'Chưa gán địa điểm cố định cho ngày này.',
    };
  });

  const recommendedBusRoutes = (ragContext?.liveRoutes ?? []).map((route) => ({
    ...route,
    reason:
      route.reviewCount > 0
        ? `Đánh giá ${route.averageRating}★ (${route.reviewCount} lượt) · giá ${route.priceVnd.toLocaleString('vi-VN')}đ.`
        : `Đang mở bán chặng ${route.origin} → ${route.destination} giá ${route.priceVnd.toLocaleString('vi-VN')}đ.`,
  }));

  return {
    optimizedRoute: baseline.optimizedRoute,
    routeExplanation: `Lộ trình ${input.dayCount} ngày tại ${input.destination} được sắp xếp tự động theo khoảng cách gần nhất từ ${input.departurePoint.label} với tổng quãng đường ước tính ${baseline.totalDistanceKm.toFixed(1)} km bằng ${rate.label.toLowerCase()}.${preferenceLine}${
      topSnippet ? ` Gợi ý nổi bật từ kho tri thức: ${topSnippet}` : ''
    }`,
    days,
    stops: baseline.stops,
    totalSummary: sumTotalsFromStops(baseline.stops),
    transportTips:
      rate.id === 'walk'
        ? 'Mang giày êm, mũ chống nắng và ưu tiên gom các điểm cách nhau dưới 2 km trong cùng buổi.'
        : rate.id === 'motorbike'
          ? 'Kiểm tra xăng, mang áo mưa nhẹ và tránh khung giờ cao điểm 17:00–18:30 tại khu vực trung tâm.'
          : `Với ${rate.label.toLowerCase()}, nên đặt xe trước vào giờ cao điểm và gom các điểm cùng hướng để tiết kiệm chi phí di chuyển.`,
    totalDistanceKm: baseline.totalDistanceKm,
    citations: ragContext?.citations ?? [],
    recommendedBusRoutes,
  };
}

/**
 * Merge Gemini enrichment with deterministic baseline while locking all geometric
 * distances, transport rates, live MySQL bus route prices/IDs, and arithmetic totals.
 */
export function reconcileAnalysisWithMath(
  input: TravelAnalyzeRequest,
  baseline: DeterministicTripBaseline,
  enrichment: GeminiEnrichmentOutput,
  ragContext?: RagContextPack
): TravelAnalysisResult {
  const fallback = buildDeterministicFallback(input, baseline, ragContext);
  const stopEnrichmentById = new Map(enrichment.stops.map((s) => [s.placeId, s]));
  const dayEnrichmentByNum = new Map(enrichment.days.map((d) => [d.day, d]));
  const busReasonByRef = new Map((enrichment.busRouteReasons ?? []).map((b) => [b.refId, b.reason]));

  const reconciledStops: TravelStopAnalysis[] = baseline.stops.map((stop) => {
    const aiStop = stopEnrichmentById.get(stop.placeId);
    if (!aiStop) return stop;

    const servicesCost = normalizeCostRange(aiStop.servicesCost);
    return {
      ...stop,
      suggestedTimeSlot: aiStop.suggestedTimeSlot || stop.suggestedTimeSlot,
      activityCost: {
        ...stop.activityCost,
        servicesCost,
        note: aiStop.activityNote || stop.activityCost.note,
      },
      transportFromPrevious: {
        ...stop.transportFromPrevious,
        note: aiStop.transportNote || stop.transportFromPrevious.note,
      },
    };
  });

  const reconciledDays: TravelDayAnalysis[] = fallback.days.map((day) => {
    const aiDay = dayEnrichmentByNum.get(day.day);
    if (!aiDay) return day;
    return {
      ...day,
      title: aiDay.title || day.title,
      summary: aiDay.summary || day.summary,
    };
  });

  const reconciledBusRoutes = fallback.recommendedBusRoutes.map((route) => ({
    ...route,
    reason: busReasonByRef.get(route.refId) || route.reason,
  }));

  return {
    optimizedRoute: baseline.optimizedRoute,
    routeExplanation: enrichment.routeExplanation || fallback.routeExplanation,
    days: reconciledDays,
    stops: reconciledStops,
    totalSummary: sumTotalsFromStops(reconciledStops),
    transportTips: enrichment.transportTips || fallback.transportTips,
    totalDistanceKm: baseline.totalDistanceKm,
    citations: fallback.citations,
    recommendedBusRoutes: reconciledBusRoutes,
  };
}
