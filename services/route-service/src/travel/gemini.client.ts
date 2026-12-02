import { GoogleGenAI } from '@google/genai';
import { config } from '@vexeviet/config';
import {
  DAY_TIME_LIMIT_HOURS,
  LOCAL_TRANSPORT_RATES,
  TravelAnalyzeRequest,
} from './travel.types';
import type { DeterministicTripBaseline } from './travel-math.service';
import type { RagContextPack, TravelAskRequest } from './rag/rag.types';
import {
  GEMINI_ASK_JSON_SCHEMA,
  GEMINI_RESPONSE_JSON_SCHEMA,
  geminiAskOutputSchema,
  geminiOutputSchema,
  type GeminiAskOutput,
  type GeminiEnrichmentOutput,
} from './travel.validator';

const TRAVEL_SYSTEM_INSTRUCTION = `
Bạn là chuyên gia lập lịch trình du lịch nội địa Việt Nam theo kiến trúc RAG cho nền tảng VeXeViet.
Nhiệm vụ của bạn là làm giàu thông tin cho lịch trình đã được tính sẵn toạ độ, khoảng cách và truy xuất nguồn tri thức thực tế (ragContext):
1. Ưu tiên tuyệt đối các sự kiện, giờ mở cửa, giá vé, mẹo tránh đông và thông tin nhà xe có trong ragContext ([DOC-x], [BUS-x]); không bịa số liệu trái ngược nguồn truy xuất.
2. Viết lời giải thích lộ trình (routeExplanation) súc tích 2-4 câu bằng tiếng Việt tự nhiên, phản ánh sở thích userPreference (nếu có) và có thể trích dẫn [DOC-x].
3. Viết mẹo di chuyển thực tế (transportTips) bằng tiếng Việt phù hợp phương tiện nội đô và đặc thù địa phương trong ragContext.
4. Với mỗi ngày (days), viết tiêu đề ngắn gọn và tóm tắt nhịp độ tham quan (nhắc nhẹ nếu ngày có tổng thời lượng > ${DAY_TIME_LIMIT_HOURS} giờ).
5. Với mỗi điểm dừng (stops), giữ nguyên chính xác placeId từ đầu vào, gợi ý khung giờ tham quan hợp lý (suggestedTimeSlot), ước tính khoảng chi phí dịch vụ/ăn uống tự túc (servicesCost.min <= servicesCost.max, đơn vị VND nguyên), và ghi chú ngắn thiết thực cho điểm dừng (activityNote) cùng chặng di chuyển (transportNote).
6. Nếu ragContext.liveBusRoutes có chuyến xe thật của VeXeViet ([BUS-1]...), viết lý do gợi ý ngắn gọn trong busRouteReasons khớp đúng refId.
Chỉ trả về JSON hợp lệ theo schema được cung cấp, không thêm markdown hay giải thích ngoài JSON.
`.trim();

const TRAVEL_ASK_SYSTEM_INSTRUCTION = `
Bạn là Trợ lý Du lịch RAG của VeXeViet. Trả lời câu hỏi du lịch của hành khách bằng tiếng Việt rõ ràng, thực tế, bám sát tài liệu được truy xuất trong ragContext ([DOC-x] và [BUS-x]).
Quy tắc bắt buộc:
1. Chỉ trích dẫn các refId thực sự tồn tại trong ragContext (ví dụ [DOC-1], [BUS-1]) và liệt kê chúng trong usedRefIds.
2. Không bịa giá vé xe khách hoặc tên nhà xe không có trong ragContext.liveBusRoutes. Nếu chưa có chuyến xe trong DB, hãy nêu rõ khách có thể tìm thêm tại trang Tìm chuyến xe.
3. Đưa ra 2-4 điểm rút gọn dễ áp dụng (keyTakeaways) và 2-3 câu hỏi gợi mở tiếp theo (suggestedFollowUps).
Chỉ trả về JSON hợp lệ theo schema được cung cấp.
`.trim();

export interface TravelGeminiClient {
  readonly modelName: string;
  isConfigured(): boolean;
  enrichTrip(
    input: TravelAnalyzeRequest,
    baseline: DeterministicTripBaseline,
    ragContext?: RagContextPack
  ): Promise<GeminiEnrichmentOutput>;
  answerTravelQuestion?(
    input: TravelAskRequest,
    ragContext: RagContextPack
  ): Promise<GeminiAskOutput>;
}

function serializeRagContext(ragContext?: RagContextPack): Record<string, unknown> {
  if (!ragContext) return { knowledgeDocs: [], liveBusRoutes: [] };
  return {
    retrievalMode: ragContext.meta.retrievalMode,
    knowledgeDocs: ragContext.chunks.map((c) => ({
      refId: c.refId,
      city: c.doc.city,
      category: c.doc.category,
      title: c.doc.title,
      content: c.doc.content,
      metadata: c.doc.metadata ?? {},
    })),
    liveBusRoutes: ragContext.liveRoutes.map((r) => ({
      refId: r.refId,
      operatorName: r.operatorName,
      origin: r.origin,
      destination: r.destination,
      busType: r.busType,
      departureTime: r.departureTime,
      durationMinutes: r.durationMinutes,
      priceVnd: r.priceVnd,
      averageRating: r.averageRating,
      reviewCount: r.reviewCount,
      recentReviewSnippet: r.recentReviewSnippet,
    })),
  };
}

export class GeminiTravelClient implements TravelGeminiClient {
  private client: GoogleGenAI | null = null;
  private readonly apiKey: string;
  public readonly modelName: string;
  private readonly timeoutMs: number;

  constructor(options?: { apiKey?: string; modelName?: string; timeoutMs?: number }) {
    this.apiKey = (options?.apiKey ?? config.ai.geminiApiKey).trim();
    this.modelName = (options?.modelName ?? config.ai.geminiModel).trim() || 'gemini-4-hydrogen';
    this.timeoutMs = options?.timeoutMs ?? config.ai.timeoutMs;
  }

  isConfigured(): boolean {
    return this.apiKey.length > 0;
  }

  private getClient(): GoogleGenAI {
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: this.apiKey });
    }
    return this.client;
  }

  private async runStructuredInteraction(
    systemInstruction: string,
    payload: unknown,
    schema: Record<string, unknown>
  ): Promise<unknown> {
    if (!this.isConfigured()) {
      throw new Error('GEMINI_API_KEY is not configured');
    }

    const ai = this.getClient();
    const interaction = await ai.interactions.create(
      {
        model: this.modelName,
        store: false,
        system_instruction: systemInstruction,
        input: JSON.stringify(payload),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      },
      {
        timeout_ms: this.timeoutMs,
      }
    );

    const rawText = (interaction.output_text ?? '').trim();
    if (!rawText) {
      throw new Error('Gemini returned empty output_text');
    }

    const cleaned = rawText.replace(/^```json\s*|\s*```$/g, '').trim();
    try {
      return JSON.parse(cleaned) as unknown;
    } catch {
      throw new Error('Gemini returned invalid JSON payload');
    }
  }

  async enrichTrip(
    input: TravelAnalyzeRequest,
    baseline: DeterministicTripBaseline,
    ragContext?: RagContextPack
  ): Promise<GeminiEnrichmentOutput> {
    const rate = LOCAL_TRANSPORT_RATES[input.localTransportId];
    const groundedContext = {
      origin: input.origin ?? null,
      destination: input.destination,
      departureDate: input.departureDate ?? null,
      departurePoint: input.departurePoint.label,
      dayCount: input.dayCount,
      userPreference: input.userPreference ?? null,
      localTransport: {
        id: rate.id,
        label: rate.label,
        rateVndPerKm: { min: rate.minPerKm, max: rate.maxPerKm },
      },
      totalDistanceKm: baseline.totalDistanceKm,
      days: baseline.days.map((d) => ({
        day: d.day,
        startTime: d.startTime,
        totalDistanceKm: d.totalDistanceKm,
        estimatedVisitHours: d.estimatedVisitHours,
        estimatedTravelHours: d.estimatedTravelHours,
        placeNames: d.places.map((p) => p.name),
      })),
      stops: baseline.stops.map((s) => {
        const placeMeta = input.selectedPlaces.find((p) => p.id === s.placeId);
        return {
          placeId: s.placeId,
          name: s.place,
          day: s.day,
          order: s.order,
          category: placeMeta?.category ?? 'landmark',
          durationHours: placeMeta?.durationHours ?? 1.5,
          bestTime: placeMeta?.bestTime ?? null,
          entranceFeeVnd: s.activityCost.entranceFee,
          selectedActivities: placeMeta?.selectedActivities ?? [],
          fromPlace: s.transportFromPrevious.fromPlace,
          legDistanceKm: s.transportFromPrevious.distanceKm,
          defaultTimeSlot: s.suggestedTimeSlot,
        };
      }),
      ragContext: serializeRagContext(ragContext),
    };

    const parsedJson = await this.runStructuredInteraction(
      TRAVEL_SYSTEM_INSTRUCTION,
      groundedContext,
      GEMINI_RESPONSE_JSON_SCHEMA
    );

    const validated = geminiOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(
        `Gemini output schema mismatch: ${validated.error.issues[0]?.message ?? 'unknown issue'}`
      );
    }

    return validated.data;
  }

  async answerTravelQuestion(
    input: TravelAskRequest,
    ragContext: RagContextPack
  ): Promise<GeminiAskOutput> {
    const payload = {
      question: input.question,
      origin: input.origin ?? null,
      destination: input.destination,
      departureDate: input.departureDate ?? null,
      ragContext: serializeRagContext(ragContext),
    };

    const parsedJson = await this.runStructuredInteraction(
      TRAVEL_ASK_SYSTEM_INSTRUCTION,
      payload,
      GEMINI_ASK_JSON_SCHEMA
    );

    const validated = geminiAskOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error(
        `Gemini RAG ask output schema mismatch: ${validated.error.issues[0]?.message ?? 'unknown issue'}`
      );
    }

    return validated.data;
  }
}
