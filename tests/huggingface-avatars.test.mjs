import assert from "node:assert/strict";
import test from "node:test";
import {
  createHuggingFaceAvatarResolver,
  huggingFaceModelOwner,
  huggingFaceSpaceOwner,
} from "../scripts/shared/huggingface-avatars.ts";
import {
  isManagedAppIconUrl,
  isSafeProductIconUrl,
} from "../lib/app-icon-url.ts";

test("extracts Hugging Face Space and model owners from canonical paths", () => {
  assert.equal(
    huggingFaceSpaceOwner("https://huggingface.co/spaces/3d-arena/3d-arena"),
    "3d-arena",
  );
  assert.equal(
    huggingFaceSpaceOwner("https://huggingface.co/spaces/hf-audio/open_tts_leaderboard/"),
    "hf-audio",
  );
  assert.equal(huggingFaceSpaceOwner("https://huggingface.co/spaces"), null);
  assert.equal(huggingFaceModelOwner("https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2"), "sentence-transformers");
  assert.equal(huggingFaceModelOwner("https://huggingface.co/spaces/owner/app"), null);
  assert.equal(huggingFaceModelOwner("https://huggingface.co/models"), null);
});

test("avatar resolver falls back from organizations to users and caches per owner", async () => {
  const calls = [];
  const resolver = createHuggingFaceAvatarResolver(async (url) => {
    calls.push(url);
    if (url.includes("/api/organizations/hf-audio/avatar")) {
      throw new Error("404");
    }
    return { avatarUrl: "https://huggingface.co/avatars/abc.svg" };
  });

  assert.equal(
    await resolver("hf-audio"),
    "https://huggingface.co/avatars/abc.svg",
  );
  assert.equal(
    await resolver("HF-AUDIO"),
    "https://huggingface.co/avatars/abc.svg",
  );
  assert.deepEqual(calls, [
    "https://huggingface.co/api/organizations/hf-audio/avatar",
    "https://huggingface.co/api/users/hf-audio/avatar",
  ]);

  const unsafe = createHuggingFaceAvatarResolver(async () => ({
    avatarUrl: "https://example.com/avatar.png",
  }));
  assert.equal(await unsafe("owner"), null);
});

test("product icon URL guards only accept managed local icons or trusted Hugging Face CDN URLs", () => {
  assert.equal(isManagedAppIconUrl("/app-icons/cc2d8e9759e6816a77d520a8.webp"), true);
  assert.equal(isManagedAppIconUrl("/app-icons/not-safe.png"), false);
  assert.equal(isSafeProductIconUrl("/app-icons/cc2d8e9759e6816a77d520a8.webp"), true);
  assert.equal(isSafeProductIconUrl("https://cdn-avatars.huggingface.co/v1/production/uploads/a/b.png"), true);
  assert.equal(isSafeProductIconUrl("https://cdn-thumbnails.huggingface.co/social-thumbnails/spaces/a/b.png"), true);
  assert.equal(isSafeProductIconUrl("https://example.com/avatar.png"), false);
  assert.equal(isSafeProductIconUrl("http://cdn-avatars.huggingface.co/a.png"), false);
});
