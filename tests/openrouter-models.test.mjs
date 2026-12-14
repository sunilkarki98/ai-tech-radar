import assert from "node:assert/strict";
import test from "node:test";
import { selectOpenRouterModelMetadata } from "../lib/openrouter-models.ts";

test("selectOpenRouterModelMetadata matches historical usage slugs through canonical_slug", () => {
  const selected = selectOpenRouterModelMetadata({
    data: [
      {
        id: "deepseek/deepseek-v4.1-flash-1017:batch",
        canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
        name: "DeepSeek: DeepSeek V4.1 Flash 1017 (batch)",
        description: "Batch model.",
        pricing: { prompt: "0.000000035", completion: "0.000000149" },
      },
      {
        id: "deepseek/deepseek-v4.1-flash-1017",
        canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
        name: "DeepSeek: DeepSeek V4.1 Flash 1017",
        description: "A multimodal model built for coding and reasoning.",
        context_length: 1048576,
        architecture: {
          input_modalities: ["text", "image"],
          output_modalities: ["text"],
        },
        pricing: { prompt: "0.00000015", completion: "0.0000006" },
        supported_parameters: ["tools", "reasoning"],
        is_open_weight: true,
        hugging_face_id: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
      },
      {
        id: "unrelated/model",
        canonical_slug: "unrelated/model-20261201",
        name: "Unrelated model",
      },
    ],
  }, ["deepseek/deepseek-v4.1-flash-20261017"]);

  assert.equal(selected.length, 1);
  assert.equal(selected[0].id, "deepseek/deepseek-v4.1-flash-1017");
  assert.equal(selected[0].canonical_slug, "deepseek/deepseek-v4.1-flash-20261017");
  assert.equal(selected[0].context_length, 1048576);
  assert.equal(selected[0].pricing?.prompt, "0.00000015");
  assert.deepEqual(selected[0].architecture?.input_modalities, ["text", "image"]);
  assert.equal(selected[0].is_open_weight, true);
});

test("selectOpenRouterModelMetadata ignores malformed and unrelated catalogue entries", () => {
  assert.deepEqual(
    selectOpenRouterModelMetadata({ data: [null, {}, { id: "invalid" }] }, ["owner/model"]),
    [],
  );
  assert.deepEqual(selectOpenRouterModelMetadata({ data: "not-an-array" }, ["owner/model"]), []);
});
