import { travelAiService } from '../travel-ai.service';

async function main(): Promise<void> {
  console.log('[rag:index] Syncing Travel Knowledge Corpus & computing Gemini embeddings...');
  const status = await travelAiService.reindexRag();
  console.log('[rag:index] Completed:', JSON.stringify(status, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error('[rag:index] Failed:', err);
  process.exit(1);
});
