export const travelPaths = {
  '/api/v1/travel/analyze': {
    post: {
      tags: ['Travel AI'],
      summary: 'Hybrid RAG multi-day itinerary analysis (Vector + BM25 + Live MySQL Bus Routes + Gemini AI)',
      description:
        'Accepts structured trip parameters (+ optional origin & userPreference), retrieves relevant Vietnamese travel knowledge chunks via Hybrid RRF (gemini-embedding-001 + BM25) and live ACTIVE VeXeViet bus routes & reviews from MySQL, grounds Gemini Interactions API structured output, locks exact math totals, and falls back deterministically when AI is unavailable.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['destination', 'departurePoint', 'dayCount', 'localTransportId', 'selectedPlaces'],
              properties: {
                origin: { type: 'string', nullable: true, example: 'Huế' },
                destination: { type: 'string', example: 'Đà Nẵng' },
                departureDate: { type: 'string', format: 'date', nullable: true, example: '2026-12-15' },
                userPreference: {
                  type: 'string',
                  nullable: true,
                  maxLength: 300,
                  example: 'Thích ăn hải sản bình dân, đi cùng gia đình, tránh leo núi',
                },
                departurePoint: {
                  type: 'object',
                  required: ['label', 'lat', 'lng'],
                  properties: {
                    label: { type: 'string', example: 'Khách sạn trung tâm Đà Nẵng' },
                    lat: { type: 'number', example: 16.0678 },
                    lng: { type: 'number', example: 108.2208 },
                  },
                },
                dayCount: { type: 'integer', minimum: 1, maximum: 5, example: 2 },
                localTransportId: {
                  type: 'string',
                  enum: ['walk', 'motorbike', 'car4', 'car7', 'bus'],
                  example: 'motorbike',
                },
                selectedPlaces: {
                  type: 'array',
                  minItems: 2,
                  maxItems: 15,
                  items: {
                    type: 'object',
                    required: ['id', 'name', 'cost', 'durationHours', 'lat', 'lng'],
                    properties: {
                      id: { type: 'string' },
                      name: { type: 'string' },
                      category: { type: 'string', enum: ['landmark', 'beach', 'food', 'culture', 'nature'] },
                      cost: { type: 'number', minimum: 0 },
                      durationHours: { type: 'number', minimum: 0.25, maximum: 12 },
                      bestTime: { type: 'string' },
                      lat: { type: 'number' },
                      lng: { type: 'number' },
                      selectedActivities: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
                dayPlans: {
                  type: 'array',
                  items: {
                    type: 'object',
                    required: ['day', 'startTime', 'placeIds'],
                    properties: {
                      day: { type: 'integer', minimum: 1, maximum: 5 },
                      startTime: { type: 'string', example: '08:00' },
                      placeIds: { type: 'array', items: { type: 'string' } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Structured Hybrid RAG travel analysis result with citations, live bus routes, and metadata' },
        400: { description: 'Validation error' },
        429: { description: 'Rate limit exceeded (10 req/min/IP)' },
      },
    },
  },
  '/api/v1/travel/rag/ask': {
    post: {
      tags: ['Travel AI'],
      summary: 'Interactive Hybrid RAG Travel Concierge Q&A with verifiable citations',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['question', 'destination'],
              properties: {
                question: {
                  type: 'string',
                  minLength: 3,
                  maxLength: 400,
                  example: 'Cầu Rồng mấy giờ phun lửa và tối nên ăn hải sản ở đâu?',
                },
                destination: { type: 'string', example: 'Đà Nẵng' },
                origin: { type: 'string', nullable: true, example: 'Huế' },
                departureDate: { type: 'string', format: 'date', nullable: true, example: '2026-12-15' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Grounded Vietnamese answer with citations[] and live VeXeViet recommendedBusRoutes[]' },
        400: { description: 'Validation error' },
        429: { description: 'Rate limit exceeded (15 req/min/IP)' },
      },
    },
  },
  '/api/v1/travel/rag/status': {
    get: {
      tags: ['Travel AI'],
      summary: 'Inspect Travel RAG knowledge corpus size, vector coverage, and active embedding model',
      responses: {
        200: { description: 'RAG index health snapshot' },
      },
    },
  },
  '/api/v1/travel/rag/reindex': {
    post: {
      tags: ['Travel AI', 'Admin'],
      summary: 'Sync curated travel corpus into MySQL and recompute Gemini embeddings (Admin only)',
      security: [{ bearerAuth: [] }],
      responses: {
        200: { description: 'Corpus synced and re-indexed' },
        401: { description: 'Unauthorized' },
        403: { description: 'Forbidden — ADMIN role required' },
      },
    },
  },
};
