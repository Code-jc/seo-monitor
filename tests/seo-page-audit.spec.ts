import {
  expect,
  test,
  type APIRequestContext,
  type APIResponse,
} from "@playwright/test";

import { casaMalvaConfig } from "../config/sites/casa-malva";
import { saveTechnicalSeoResult } from "../src/storage/save-technical-seo-result";
import type { TechnicalSeoCheck } from "../src/types/technical-seo";
import { extractPageSeo } from "../src/seo/extract-page-seo";

import { getBlockedUntil, registerRateLimit } from "../src/seo/seo-rate-limit";

/*
 * Technical SEO audit configuration
 */
const REQUEST_INTERVAL_MS = 3_000;
const TEST_TIMEOUT_MS = 150_000;

let lastRequestAt = 0;

function currentBlockedUntil(): number {
  return getBlockedUntil(casaMalvaConfig.id);
}

class SeoRateLimitError extends Error {
  constructor(
    public readonly url: string,
    public readonly retryAfter: string,
  ) {
    super(`SEO audit BLOCKED: HTTP 429 | ${url} | Retry-After: ${retryAfter}`);
    this.name = "SeoRateLimitError";
  }
}

function ensureNotBlocked(): void {
  const blockedUntil = currentBlockedUntil();

  if (Date.now() < blockedUntil) {
    throw new SeoRateLimitError(
      casaMalvaConfig.baseUrl,
      String(Math.ceil((blockedUntil - Date.now()) / 1000)),
    );
  }
}

function skipIfRateLimited(): void {
  const remainingMs = currentBlockedUntil() - Date.now();

  test.skip(
    remainingMs > 0,
    `SEO audit blocked by HTTP 429. Retry in ${Math.ceil(
      Math.max(0, remainingMs) / 1000,
    )} seconds.`,
  );
}

// Override the global fullyParallel setting for this file.
test.describe.configure({
  mode: "default",
  retries: 0,
});

test.setTimeout(TEST_TIMEOUT_MS);

/*
 * HTTP helpers
 */
async function wait(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function getWithRateLimit(
  request: APIRequestContext,
  url: string,
): Promise<APIResponse> {
  ensureNotBlocked();

  const elapsed = Date.now() - lastRequestAt;

  if (elapsed < REQUEST_INTERVAL_MS) {
    await wait(REQUEST_INTERVAL_MS - elapsed);
  }

  ensureNotBlocked();
  lastRequestAt = Date.now();

  const response = await request.get(url, {
    failOnStatusCode: false,
    timeout: 20_000,
    maxRetries: 0,
  });

  if (response.status() === 429) {
    registerRateLimit(
      casaMalvaConfig.id,
      url,
      response.headers()["retry-after"] ?? "3600",
    );
  }

  return response;
}

function isBlocked(status: number): boolean {
  return status === 429;
}

/*
 * Technical SEO baseline
 */
test.describe(`SEO Audit: ${casaMalvaConfig.name}`, () => {
  test("technical SEO baseline", async ({ page, request }, testInfo) => {
    test.skip(
      testInfo.project.name !== "chromium",
      "El baseline SEO solo se registra en Chromium",
    );

    const monitoredPage = casaMalvaConfig.pages[0];

    if (!monitoredPage) {
      throw new Error("No monitored page configured.");
    }

    const url = new URL(monitoredPage.path, casaMalvaConfig.baseUrl).toString();

    skipIfRateLimited();

    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30_000,
    });

    /*
     * HTTP
     */
    const httpStatus = response?.status() ?? null;

    if (httpStatus === 429) {
      const retryAfter = response?.headers()["retry-after"] ?? "3600";

      const blockedUntil = registerRateLimit(
        casaMalvaConfig.id,
        url,
        retryAfter,
      );

      const checks: TechnicalSeoCheck[] = [
        { id: "http", label: "HTTP 200", passed: false, status: "blocked" },
        {
          id: "title",
          label: "Title correcto",
          passed: false,
          status: "blocked",
        },
        { id: "h1", label: "H1 correcto", passed: false, status: "blocked" },
        {
          id: "canonical",
          label: "Canonical",
          passed: false,
          status: "blocked",
        },
        {
          id: "indexability",
          label: "Indexable",
          passed: false,
          status: "blocked",
        },
        { id: "robots", label: "robots.txt", passed: false, status: "blocked" },
        {
          id: "sitemap",
          label: "Sitemap XML",
          passed: false,
          status: "blocked",
        },
      ];

      const result = {
        siteId: casaMalvaConfig.id,
        checkedAt: new Date().toISOString(),
        passed: 0,
        total: checks.length,
        checks,
      };

      saveTechnicalSeoResult(result);

      console.warn(
        `[INCOMPLETE] Technical SEO audit: HTTP 429 | ${url} | Blocked until ${new Date(blockedUntil).toISOString()}`,
      );

      test.skip(
        true,
        `Technical SEO audit incomplete: HTTP 429 | Retry-After: ${retryAfter}`,
      );

      return;
    }

    const httpPassed = httpStatus === 200;

    expect
      .soft(httpPassed, `Unexpected HTTP status for ${url}: ${httpStatus}`)
      .toBe(true);

    /*
     * Title
     */
    const actualTitle = await page.title();

    const titlePassed = monitoredPage.expectedTitle
      ? actualTitle === monitoredPage.expectedTitle
      : actualTitle.trim().length > 0;

    expect.soft(titlePassed, `Unexpected title for ${url}`).toBe(true);

    /*
     * H1
     */
    const h1 = page.locator("h1").first();

    const h1Visible = await h1.isVisible().catch(() => false);

    const actualH1 = h1Visible ? ((await h1.textContent())?.trim() ?? "") : "";

    const h1Passed = monitoredPage.expectedH1
      ? h1Visible && actualH1 === monitoredPage.expectedH1
      : h1Visible && actualH1.length > 0;

    expect.soft(h1Passed, `Unexpected H1 for ${url}`).toBe(true);

    /*
     * Canonical
     */
    const canonicalUrl = await page
      .locator('link[rel="canonical"]')
      .first()
      .getAttribute("href")
      .catch(() => null);

    const canonicalPassed = Boolean(canonicalUrl);

    expect.soft(canonicalPassed, `Canonical tag missing for ${url}`).toBe(true);

    /*
     * Indexability
     */
    const robotsContent = await page
      .locator('meta[name="robots"]')
      .first()
      .getAttribute("content")
      .catch(() => null);

    const robots = robotsContent?.toLowerCase() ?? "";

    const hasNoIndex = robots
      .split(",")
      .some((directive) => directive.trim() === "noindex");

    const shouldBeIndexable = monitoredPage.shouldBeIndexable;

    const indexabilityPassed =
      shouldBeIndexable === undefined
        ? true
        : shouldBeIndexable
          ? !hasNoIndex
          : hasNoIndex;

    expect
      .soft(indexabilityPassed, `Indexability mismatch for ${url}`)
      .toBe(true);

    /*
     * robots.txt
     */
    const robotsUrl = new URL(
      "/robots.txt",
      casaMalvaConfig.baseUrl,
    ).toString();

    const robotsResponse = await getWithRateLimit(request, robotsUrl);

    const robotsStatus = robotsResponse.status();

    const robotsBlocked = isBlocked(robotsStatus);

    const robotsPassed = robotsStatus >= 200 && robotsStatus < 400;

    if (!robotsBlocked) {
      expect
        .soft(robotsPassed, `robots.txt returned HTTP ${robotsStatus}`)
        .toBe(true);
    }

    /*
     * Sitemap
     */
    const sitemapUrl = new URL(
      "/sitemap_index.xml",
      casaMalvaConfig.baseUrl,
    ).toString();

    let sitemapStatus: number | null = null;
    let sitemapBlocked = false;
    let sitemapPassed = false;

    if (Date.now() < currentBlockedUntil()) {
      sitemapBlocked = true;

      console.warn(
        "[BLOCKED] Sitemap not requested: active HTTP 429 suspension",
      );
    } else {
      const sitemapResponse = await getWithRateLimit(request, sitemapUrl);

      sitemapStatus = sitemapResponse.status();
      sitemapBlocked = isBlocked(sitemapStatus);
      sitemapPassed = sitemapStatus >= 200 && sitemapStatus < 400;
    }

    if (!sitemapBlocked) {
      expect
        .soft(sitemapPassed, `Sitemap unavailable: HTTP ${sitemapStatus}`)
        .toBe(true);
    }

    /*
     * Structured result
     */
    const checks: TechnicalSeoCheck[] = [
      {
        id: "http",
        label: "HTTP 200",
        passed: httpPassed,
        status: httpPassed ? "passed" : "failed",
      },
      {
        id: "title",
        label: "Title correcto",
        passed: titlePassed,
        status: titlePassed ? "passed" : "failed",
      },
      {
        id: "h1",
        label: "H1 correcto",
        passed: h1Passed,
        status: h1Passed ? "passed" : "failed",
      },
      {
        id: "canonical",
        label: "Canonical",
        passed: canonicalPassed,
        status: canonicalPassed ? "passed" : "failed",
      },
      {
        id: "indexability",
        label: "Indexable",
        passed: indexabilityPassed,
        status: indexabilityPassed ? "passed" : "failed",
      },

      {
        id: "robots",
        label: "robots.txt",
        passed: robotsPassed,
        status: robotsBlocked ? "blocked" : robotsPassed ? "passed" : "failed",
      },
      {
        id: "sitemap",
        label: "Sitemap XML",
        passed: sitemapPassed,
        status: sitemapBlocked
          ? "blocked"
          : sitemapPassed
            ? "passed"
            : "failed",
      },
    ];

    const passed = checks.filter((check) => check.passed).length;

    const result = {
      siteId: casaMalvaConfig.id,
      checkedAt: new Date().toISOString(),
      passed,
      total: checks.length,
      checks,
    };

    saveTechnicalSeoResult(result);

    console.log("Technical SEO:", result);

    console.log("SEO page baseline:", {
      page: monitoredPage.name,
      url,
      httpStatus,
      title: actualTitle,
      h1: actualH1,
      canonical: canonicalUrl,
      robotsMeta: robotsContent,
      robotsStatus,
      sitemapStatus,
    });

    /*
     * A blocked audit must not be reported as passed.
     * Save the incomplete result before skipping the test.
     */
    if (robotsBlocked || sitemapBlocked) {
      const blockedResources = [
        robotsBlocked ? `robots.txt HTTP ${robotsStatus}` : "",
        sitemapBlocked ? `sitemap HTTP ${sitemapStatus}` : "",
      ]
        .filter(Boolean)
        .join(", ");

      console.warn(`[INCOMPLETE] Technical SEO audit: ${blockedResources}`);

      test.skip(
        true,
        `SEO audit incomplete due to HTTP 429: ${blockedResources}`,
      );

      return;
    }
  });
});

/*
 * Individual page SEO validation
 */
test.describe("SEO Audit: individual pages", () => {
  for (const monitoredPage of casaMalvaConfig.pages) {
    test(`${monitoredPage.name} - SEO validation`, async ({ request }) => {
      skipIfRateLimited();

      const url = new URL(
        monitoredPage.path,
        casaMalvaConfig.baseUrl,
      ).toString();

      const response = await getWithRateLimit(request, url);

      const status = response.status();

      if (isBlocked(status)) {
        const retryAfter = response.headers()["retry-after"] ?? "unknown";

        console.warn(
          `[BLOCKED] ${url} | HTTP ${status} | Retry-After: ${retryAfter}`,
        );

        test.skip(
          true,
          `SEO audit skipped: HTTP 429 | ${url} | Retry-After: ${retryAfter}`,
        );

        return;
      }

      expect(status, `Invalid HTTP status: ${url}`).toBe(200);

      const seo = extractPageSeo(
        await response.text(),
        url,
        status,
        response.headers(),
      );

      /*
       * Title
       */
      expect.soft(seo.title, `Empty title: ${url}`).not.toBe("");

      if (monitoredPage.expectedTitle) {
        expect
          .soft(seo.title, `Unexpected title: ${url}`)
          .toBe(monitoredPage.expectedTitle);
      }

      /*
       * H1
       */
      expect.soft(seo.h1Count, `Expected one H1: ${url}`).toBe(1);

      expect.soft(seo.h1, `Empty H1: ${url}`).not.toBe("");

      if (monitoredPage.expectedH1) {
        expect
          .soft(seo.h1, `Unexpected H1: ${url}`)
          .toBe(monitoredPage.expectedH1);
      }

      /*
       * Canonical
       */
      expect.soft(seo.canonicalCount, `Canonical count: ${url}`).toBe(1);

      expect.soft(seo.canonical, `Canonical mismatch: ${url}`).toBe(url);

      /*
       * Indexability
       */
      if (monitoredPage.shouldBeIndexable !== undefined) {
        expect
          .soft(seo.noindex, `Indexability mismatch: ${url}`)
          .toBe(!monitoredPage.shouldBeIndexable);
      }

      console.log("SEO Page Audit:", seo);
    });
  }
});
