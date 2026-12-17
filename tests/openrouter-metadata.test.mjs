import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOpenRouterMetadata,
  buildOpenRouterModelIndex,
  lookupOpenRouterModelMetadata,
  parseOpenRouterEndpointsMetadata,
} from "../lib/openrouter-models.ts";
import {
  applyOpenRouterAppMetadata,
  buildOpenRouterAppIndex,
  extractHtmlMetaDescription,
} from "../lib/openrouter-apps.ts";
import {
  enrichOpenRouterAppMetadata,
  enrichOpenRouterReportMetadata,
} from "../scripts/collect-openrouter.ts";

const catalogPayload = {
  data: [
    {
      id: "deepseek/deepseek-v4.1-flash-1017",
      canonical_slug: "deepseek/deepseek-v4.1-flash-20261017",
      context_length: 1048576,
      pricing: { prompt: "0.0000001", completion: "0.0000004" },
      description: "DeepSeek **V4.1 Flash** is a fast reasoning model. See [docs](https://example.com/docs).",
    },
    {
      id: "nvidia/nemotron-3.5-super-vl:free",
      canonical_slug: "nvidia/nemotron-3.5-super-vl-20261015",
      context_length: 1000000,
      pricing: { prompt: "0", completion: "0" },
      description: "Nemotron free variant.",
    },
  ],
};

test("buildOpenRouterModelIndex resolves live ids, dated canonical slugs, and variants", () => {
  const index = buildOpenRouterModelIndex(catalogPayload);
  const dated = lookupOpenRouterModelMetadata(index, "deepseek/deepseek-v4.1-flash-20261017");
  assert.equal(dated?.context_length, 1048576);
  assert.deepEqual(dated?.pricing, { prompt_per_million: 0.1, completion_per_million: 0.4 });
  assert.equal(dated?.description, "DeepSeek V4.1 Flash is a fast reasoning model. See docs.");

  const free = lookupOpenRouterModelMetadata(index, "nvidia/nemotron-3.5-super-vl-20261015:free");
  assert.equal(free?.context_length, 1000000);
  assert.deepEqual(free?.pricing, { prompt_per_million: 0, completion_per_million: 0 });
  assert.equal(free?.description, "Nemotron free variant.");
  assert.equal(lookupOpenRouterModelMetadata(index, "unknown/model"), undefined);
});

test("parseOpenRouterEndpointsMetadata picks context and cheapest endpoint pricing", () => {
  const metadata = parseOpenRouterEndpointsMetadata({
    data: {
      description: "Liquid d1-ultra is a decision model for structured outputs.",
      endpoints: [
        { context_length: 32768, pricing: { prompt: "0.0000005", completion: "0.000001" } },
        { context_length: 65536, pricing: { prompt: "0.000000042", completion: "0" } },
      ],
    },
  });
  assert.equal(metadata?.context_length, 65536);
  assert.deepEqual(metadata?.pricing, { prompt_per_million: 0.042, completion_per_million: 0 });
  assert.equal(metadata?.description, "Liquid d1-ultra is a decision model for structured outputs.");
  assert.equal(parseOpenRouterEndpointsMetadata({ data: { endpoints: [] } }), undefined);
  assert.equal(
    parseOpenRouterEndpointsMetadata({ data: { description: "Description-only endpoint fallback." } })?.description,
    "Description-only endpoint fallback.",
  );
});

test("applyOpenRouterMetadata preserves existing row fields and adds catalog details", () => {
  const row = {
    id: "deepseek/deepseek-v4.1-flash-20261017",
    name: "deepseek/deepseek-v4.1-flash-20261017",
    url: "https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017",
    rank: 1,
    total_tokens: "304488287546290",
  };
  const enriched = applyOpenRouterMetadata(row, {
    description: "DeepSeek V4.1 Flash model card.",
    context_length: 1048576,
    pricing: { prompt_per_million: 0.1, completion_per_million: 0.4 },
  });
  assert.equal(enriched.total_tokens, "304488287546290");
  assert.equal(enriched.description, "DeepSeek V4.1 Flash model card.");
  assert.equal(enriched.context_length, 1048576);
  assert.deepEqual(enriched.pricing, { prompt_per_million: 0.1, completion_per_million: 0.4 });
  assert.equal(applyOpenRouterMetadata(row, undefined), row);
});

test("enrichOpenRouterReportMetadata enriches matching rows and falls back to endpoint metadata", async () => {
  const report = {
    schema_version: 1,
    generated_at: "2026-12-16T00:00:00Z",
    status: "available",
    as_of: "2026-12-16T00:00:00Z",
    errors: [],
    apps: {},
    models: {
      week: {
        start_date: "2026-12-10",
        end_date: "2026-12-16",
        as_of: "2026-12-16T00:00:00Z",
        rows: [
          {
            id: "deepseek/deepseek-v4.1-flash-20261017",
            name: "deepseek/deepseek-v4.1-flash-20261017",
            url: "https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017",
            rank: 1,
            total_tokens: "304488287546290",
          },
          {
            id: "liquid/d1-ultra-20261015",
            name: "liquid/d1-ultra-20261015",
            url: "https://openrouter.ai/liquid/d1-ultra-20261015",
            rank: 2,
            total_tokens: "759335094921",
          },
        ],
      },
    },
    app_attribution: null,
    model_attribution: null,
  };
  const requested = [];
  const fetchJson = async (url) => {
    requested.push(url);
    if (url === "https://openrouter.ai/api/v1/models") return catalogPayload;
    if (url.includes("/liquid/d1-ultra-20261015/endpoints")) {
      return {
        data: {
          description: "d1-ultra is Liquid's decision model.",
          endpoints: [
            { context_length: 32768, pricing: { prompt: "0.000000042", completion: "0" } },
          ],
        },
      };
    }
    throw new Error(`unexpected URL ${url}`);
  };

  const { report: enriched, errors } = await enrichOpenRouterReportMetadata(report, fetchJson);
  assert.deepEqual(errors, []);
  const [deepseek, liquid] = enriched.models.week.rows;
  assert.equal(deepseek.context_length, 1048576);
  assert.deepEqual(deepseek.pricing, { prompt_per_million: 0.1, completion_per_million: 0.4 });
  assert.equal(deepseek.description, "DeepSeek V4.1 Flash is a fast reasoning model. See docs.");
  assert.equal(liquid.description, "d1-ultra is Liquid's decision model.");
  assert.equal(liquid.context_length, 32768);
  assert.deepEqual(liquid.pricing, { prompt_per_million: 0.042, completion_per_million: 0 });
  assert.ok(requested.some((url) => url.includes("liquid/d1-ultra-20261015/endpoints")));
  // Original report stays untouched.
  assert.equal(report.models.week.rows[0].context_length, undefined);
});

test("enrichOpenRouterReportMetadata reports catalog failures without throwing", async () => {
  const report = {
    schema_version: 1,
    generated_at: "2026-12-16T00:00:00Z",
    status: "available",
    as_of: "2026-12-16T00:00:00Z",
    errors: [],
    apps: {},
    models: {
      day: {
        start_date: "2026-12-16",
        end_date: "2026-12-16",
        as_of: "2026-12-16T00:00:00Z",
        rows: [
          {
            id: "deepseek/deepseek-v4.1-flash-20261017",
            name: "deepseek/deepseek-v4.1-flash-20261017",
            url: "https://openrouter.ai/deepseek/deepseek-v4.1-flash-20261017",
            rank: 1,
            total_tokens: "1000000000",
          },
        ],
      },
    },
    app_attribution: null,
    model_attribution: null,
  };
  const { report: unchanged, errors } = await enrichOpenRouterReportMetadata(report, async () => {
    throw new Error("catalog offline");
  });
  assert.equal(unchanged, report);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /catalog offline/);
});
function rscHtml(payload) {
  return `<script>self.__next_f.push([1,${JSON.stringify(JSON.stringify(payload))}])</script>`;
}

test("buildOpenRouterAppIndex parses descriptions, categories, and canonical URLs", () => {
  const html = rscHtml({
    popular: [
      {
        app_id: 42,
        app: {
          id: 42,
          title: "Strix",
          description: "Open-source AI hackers that find and validate vulnerabilities.",
          origin_url: "https://strix.ai/",
          main_url: "https://www.strix.ai/",
          slug: null,
          categories: ["cli-agent", "security"],
        },
      },
      {
        app_id: 7,
        app: {
          id: 7,
          title: "Portkey AI",
          description: "Control panel for AI apps",
          origin_url: "https://portkey.ai/",
          slug: "portkey-ai",
          categories: ["programming-app"],
        },
      },
    ],
  });
  const index = buildOpenRouterAppIndex(html);
  assert.equal(index.size, 2);

  const strix = index.get("42");
  assert.equal(strix?.name, "Strix");
  assert.equal(strix?.description, "Open-source AI hackers that find and validate vulnerabilities.");
  assert.equal(strix?.websiteUrl, "https://strix.ai/");
  assert.equal(strix?.appUrl, "https://openrouter.ai/apps/url/https%3A%2F%2Fstrix.ai%2F");
  assert.deepEqual(strix?.categories, ["cli-agent", "security"]);

  const portkey = index.get("7");
  assert.equal(portkey?.appUrl, "https://openrouter.ai/apps/portkey-ai");
  assert.deepEqual(portkey?.categories, ["programming-app"]);
});

test("applyOpenRouterAppMetadata fills app rows without dropping rank or usage", () => {
  const row = {
    id: "42",
    name: "Strix",
    url: "https://openrouter.ai/apps",
    rank: 3,
    total_tokens: "1000000",
    total_requests: 12,
  };
  const enriched = applyOpenRouterAppMetadata(row, {
    id: "42",
    name: "Strix",
    description: "Open-source AI hackers.",
    websiteUrl: "https://strix.ai/",
    appUrl: "https://openrouter.ai/apps/url/https%3A%2F%2Fstrix.ai%2F",
    categories: ["cli-agent"],
  });
  assert.equal(enriched.url, "https://strix.ai/");
  assert.equal(enriched.website_url, "https://strix.ai/");
  assert.equal(enriched.app_url, "https://openrouter.ai/apps/url/https%3A%2F%2Fstrix.ai%2F");
  assert.equal(enriched.description, "Open-source AI hackers.");
  assert.deepEqual(enriched.categories, ["cli-agent"]);
  assert.equal(enriched.rank, 3);
  assert.equal(enriched.total_requests, 12);
  assert.equal(applyOpenRouterAppMetadata(row, undefined), row);
});

test("extractHtmlMetaDescription prefers a clean meta description", () => {
  const html = `
    <html><head>
      <meta property="og:description" content="  omp is a coding agent for the terminal.  ">
      <meta name="description" content="Fallback description.">
    </head></html>`;
  assert.equal(extractHtmlMetaDescription(html), "omp is a coding agent for the terminal.");
  assert.equal(
    extractHtmlMetaDescription("<meta name=\"description\" content=\"GitHub is where people build software. More than 225 million people use GitHub.\">"),
    undefined,
  );
  assert.equal(extractHtmlMetaDescription("<html></html>"), undefined);
});

test("enrichOpenRouterAppMetadata uses directory data and website fallbacks", async () => {
  const html = rscHtml({
    popular: [
      {
        app: {
          id: 42,
          title: "Strix",
          description: "Open-source AI hackers.",
          origin_url: "https://strix.ai/",
          categories: ["cli-agent"],
        },
      },
      {
        app: {
          id: 43,
          title: "omp",
          origin_url: "https://omp.sh/",
          categories: ["cli-agent"],
        },
      },
    ],
  });
  const requested = [];
  const report = {
    schema_version: 1,
    generated_at: "2026-12-16T00:00:00Z",
    status: "available",
    as_of: "2026-12-16T00:00:00Z",
    errors: [],
    apps: {
      day: {
        start_date: "2026-12-16",
        end_date: "2026-12-16",
        as_of: "2026-12-16T00:00:00Z",
        rows: [
          { id: "42", name: "Strix", url: "https://openrouter.ai/apps", rank: 1, total_tokens: "10", total_requests: 2 },
          { id: "43", name: "omp", url: "https://openrouter.ai/apps", rank: 2, total_tokens: "9", total_requests: 1 },
        ],
      },
    },
    models: {},
    app_attribution: null,
    model_attribution: null,
  };
  const { report: enriched, errors } = await enrichOpenRouterAppMetadata(report, async (url) => {
    requested.push(url);
    if (url === "https://openrouter.ai/apps") return html;
    if (url === "https://omp.sh/") {
      return '<meta name="description" content="omp is a coding agent for the terminal.">';
    }
    throw new Error(`unexpected ${url}`);
  });

  assert.deepEqual(errors, []);
  assert.deepEqual(requested.sort(), ["https://omp.sh/", "https://openrouter.ai/apps"]);
  assert.equal(enriched.apps.day.rows[0].description, "Open-source AI hackers.");
  assert.equal(enriched.apps.day.rows[0].url, "https://strix.ai/");
  assert.equal(enriched.apps.day.rows[1].description, "omp is a coding agent for the terminal.");
  assert.equal(enriched.apps.day.rows[1].url, "https://omp.sh/");
  assert.equal(enriched.apps.day.rows[1].rank, 2);
  // Original report stays untouched.
  assert.equal(report.apps.day.rows[0].description, undefined);
});

test("enrichOpenRouterAppMetadata reports directory failures without throwing", async () => {
  const report = {
    schema_version: 1,
    generated_at: "2026-12-16T00:00:00Z",
    status: "available",
    as_of: "2026-12-16T00:00:00Z",
    errors: [],
    apps: {
      day: {
        start_date: "2026-12-16",
        end_date: "2026-12-16",
        as_of: "2026-12-16T00:00:00Z",
        rows: [
          { id: "42", name: "Strix", url: "https://openrouter.ai/apps", rank: 1, total_tokens: "10", total_requests: 2 },
        ],
      },
    },
    models: {},
    app_attribution: null,
    model_attribution: null,
  };
  const { report: unchanged, errors } = await enrichOpenRouterAppMetadata(report, async () => {
    throw new Error("directory offline");
  });
  assert.equal(unchanged, report);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /directory offline/);
});
