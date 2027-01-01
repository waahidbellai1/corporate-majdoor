import test from "node:test";
import assert from "node:assert/strict";
import {
  safeText,
  safeUrl,
  isValidEmail,
  escapeRegex,
  extractUrls,
  getPostImages,
  findUserByHandle,
  formatRichText,
  computeStreakDays,
  computeBadges,
  getTrendingHashtags,
  computeMeetingCost,
  buildSharePostUrl,
  formatDurationSec,
  todayDateKey
} from "../js/utils.js";
import { DAILY_MOOD_DEFS } from "../js/config.js";
import { JARGON_CATEGORIES, MEME_TEMPLATES } from "../js/office-data.js";

test("safeText escapes HTML special characters", () => {
  assert.equal(
    safeText(`<img src=x onerror="alert('1')">&`),
    "&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt;&amp;"
  );
});

test("safeUrl allows only http and https protocols", () => {
  assert.equal(safeUrl("https://example.com/a?b=1"), "https://example.com/a?b=1");
  assert.equal(safeUrl("http://example.com"), "http://example.com/");
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,<script>alert(1)</script>"), "");
});

test("isValidEmail validates basic email format", () => {
  assert.equal(isValidEmail("user@company.co.in"), true);
  assert.equal(isValidEmail("bad@"), false);
  assert.equal(isValidEmail("no spaces@x.com"), false);
});

test("extractUrls trims trailing punctuation", () => {
  assert.deepEqual(
    extractUrls("Check https://example.com/docs! and (http://foo.bar/baz)."),
    ["https://example.com/docs", "http://foo.bar/baz"]
  );
});

test("escapeRegex escapes metacharacters", () => {
  const re = new RegExp(`#${escapeRegex("v2.0+beta")}`, "i");
  assert.equal(re.test("#v2.0+beta"), true);
  assert.equal(re.test("#v2a0beta"), false);
});

test("getPostImages prefers imageURLs and skips failed URLs", () => {
  const failed = new Set(["https://example.com/bad.jpg"]);
  assert.deepEqual(
    getPostImages(
      { imageURLs: ["https://example.com/a.jpg", "https://example.com/bad.jpg", "javascript:x"] },
      failed
    ),
    ["https://example.com/a.jpg"]
  );
});

test("findUserByHandle prefers exact username over space-stripped match", () => {
  const cache = new Map([
    ["u1", { uid: "u1", username: "a b" }],
    ["u2", { uid: "u2", username: "ab" }],
    ["u3", { uid: "u3", username: "Priya Rao" }]
  ]);
  assert.equal(findUserByHandle("ab", cache)?.uid, "u2");
  assert.equal(findUserByHandle("PriyaRao", cache)?.uid, "u3");
  assert.equal(findUserByHandle("nobody", cache), null);
});

test("formatRichText escapes XSS, links hashtags/mentions/URLs cleanly", () => {
  const cache = new Map([["u2", { uid: "u2", username: "ab" }]]);
  const rich = formatRichText(`Hi @ab & <script>alert(1)</script> #win! Visit https://example.com.`, cache);
  assert.ok(!rich.includes("<script>"));
  assert.ok(rich.includes("&lt;script&gt;"));
  assert.ok(rich.includes(`data-mention-uid="u2"`));
  assert.ok(rich.includes(`data-hashtag="win"`));
  assert.ok(rich.includes(`<a href="https://example.com/" target="_blank" rel="noopener noreferrer">https://example.com</a>.`));
});

test("computeStreakDays and computeBadges compute IST streak and earned badges", () => {
  // Fixed IST instant: Fri 2027-01-01 23:00 IST (17:30 UTC)
  const now = Date.UTC(2027, 0, 1, 17, 30, 0);
  const yesterday = now - 86400000;
  const posts = [
    { createdAt: now, tag: "Chai Break", text: "Late chai", likedBy: Array(10).fill("u") },
    { createdAt: yesterday, tag: "Vent", text: "Another chai meeting" },
    { createdAt: yesterday, tag: "Vent", text: "Second vent", poll: { question: "Chai?" } }
  ];
  assert.equal(computeStreakDays(posts, now), 2);
  const labels = computeBadges(posts, now).map(b => b.label);
  assert.ok(labels.includes("Chai Addict"));
  assert.ok(labels.includes("Friday Philosopher"));
  assert.ok(labels.includes("Top Ranter"));
  assert.ok(labels.includes("Poll Master"));
  assert.ok(labels.includes("Night Owl Coder"));
  assert.ok(labels.includes("Crowd Favorite"));
  assert.ok(labels.includes("2-Day Streak"));
});

test("getTrendingHashtags counts unique tags per post within 7 days and respects blocks", () => {
  const now = Date.UTC(2027, 0, 1, 12, 0, 0);
  const posts = [
    { uid: "u1", createdAt: now, text: "Big #Chai and #chai #Friday" },
    { uid: "u2", createdAt: now - 86400000, text: "#chai wins again" },
    { uid: "u3", createdAt: now - 86400000, text: "#blockedtag #chai" },
    { uid: "u4", createdAt: now - 10 * 86400000, text: "#oldtag" }
  ];
  const trending = getTrendingHashtags(posts, new Set(["u3"]), 5, now);
  assert.deepEqual(trending, [
    { tag: "chai", count: 2 },
    { tag: "friday", count: 1 }
  ]);
});

test("computeMeetingCost, buildSharePostUrl, formatDurationSec, and todayDateKey", () => {
  assert.deepEqual(computeMeetingCost({ attendees: 6, ratePerHour: 1000, minutes: 60 }), {
    totalCost: 6000,
    chaiCups: 300,
    samosaPlates: 150
  });
  assert.equal(
    buildSharePostUrl("https://corporate-majdoor.vercel.app/#old", "abc123"),
    "https://corporate-majdoor.vercel.app/?post=abc123"
  );
  assert.equal(formatDurationSec(75), "1:15");
  assert.equal(todayDateKey(new Date(Date.UTC(2027, 0, 1, 20, 0, 0))), "2027-01-02");
  assert.ok(DAILY_MOOD_DEFS.length >= 4);
  assert.ok(JARGON_CATEGORIES.length >= 3);
  assert.ok(MEME_TEMPLATES.length >= 4);
});
