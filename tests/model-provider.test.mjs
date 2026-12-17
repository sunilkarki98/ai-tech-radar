import assert from "node:assert/strict";
import test from "node:test";
import { openRouterProviderFromUrl, openRouterProviderIconUrl } from "../lib/model-provider.ts";

test("openRouterProviderFromUrl extracts provider slugs from model URLs only", () => {
  assert.equal(
    openRouterProviderFromUrl("https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017"),
    "deepseek",
  );
  assert.equal(
    openRouterProviderFromUrl("https://openrouter.ai/thinkingmachines/inkling-2-small-20261107"),
    "thinkingmachines",
  );
  assert.equal(openRouterProviderFromUrl("https://openrouter.ai/apps"), null);
  assert.equal(openRouterProviderFromUrl("https://openrouter.ai/models/openai/gpt-4o"), null);
  assert.equal(openRouterProviderFromUrl("https://huggingface.co/deepseek-ai/DeepSeek-V3"), null);
});

test("openRouterProviderIconUrl points at provider brand icons with common aliases", () => {
  assert.equal(
    openRouterProviderIconUrl("deepseek"),
    "https://openrouter.ai/images/icons/brands/deepseek.svg",
  );
  assert.equal(
    openRouterProviderIconUrl("mistralai"),
    "https://openrouter.ai/images/icons/brands/mistral.svg",
  );
  assert.equal(
    openRouterProviderIconUrl("x-ai"),
    "https://openrouter.ai/images/icons/brands/xai.svg",
  );
});
