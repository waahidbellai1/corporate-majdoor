export function safeText(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function safeUrl(url) {
  if (!url || typeof url !== "string") return "";
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

export function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(val || "").trim());
}

export function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function extractUrls(text) {
  if (!text) return [];
  const matches = String(text).match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/g) || [];
  return matches.map(u => u.replace(/[.,!?;:)\]]+$/, "")).filter(Boolean);
}

export function getPostImages(post, failedImageUrls = new Set()) {
  if (!post) return [];
  if (Array.isArray(post.imageURLs) && post.imageURLs.length) {
    return post.imageURLs.map(safeUrl).filter(u => u && !failedImageUrls.has(u));
  }
  const single = safeUrl(post.imageURL);
  return single && !failedImageUrls.has(single) ? [single] : [];
}

export function findUserByHandle(handle, profileCache) {
  const lower = String(handle || "").toLowerCase();
  if (!lower || !profileCache) return null;
  let compactMatch = null;
  for (const profile of profileCache.values()) {
    const uname = (profile.username || "").toLowerCase();
    if (!uname) continue;
    if (uname === lower) return profile;
    if (!compactMatch && uname.replace(/\s+/g, "") === lower) {
      compactMatch = profile;
    }
  }
  return compactMatch;
}

export function formatRichText(text, profileCache = null) {
  const raw = String(text ?? "");
  const tokenRegex = /(https?:\/\/[^\s<>"{}|\\^`[\]]+)|(^|[^\w])(@[a-zA-Z0-9_.-]{2,32}|#[a-zA-Z0-9_]{1,32})/g;
  let out = "";
  let lastIndex = 0;
  let m;

  while ((m = tokenRegex.exec(raw)) !== null) {
    out += safeText(raw.slice(lastIndex, m.index));

    if (m[1]) {
      const cleaned = m[1].replace(/[.,!?;:)\]]+$/, "");
      const trailing = m[1].slice(cleaned.length);
      const valid = safeUrl(cleaned);
      if (valid) {
        out += `<a href="${safeText(valid)}" target="_blank" rel="noopener noreferrer">${safeText(cleaned)}</a>${safeText(trailing)}`;
      } else {
        out += safeText(m[1]);
      }
    } else {
      const prefix = m[2] || "";
      const token = m[3];
      out += safeText(prefix);

      if (token.startsWith("#")) {
        const tag = token.slice(1);
        out += `<button type="button" class="hashtag-link" data-hashtag="${safeText(tag.toLowerCase())}">#${safeText(tag)}</button>`;
      } else if (token.startsWith("@")) {
        const handle = token.slice(1);
        const found = findUserByHandle(handle, profileCache);
        if (found) {
          out += `<button type="button" class="mention-link" data-mention-uid="${safeText(found.uid)}">@${safeText(handle)}</button>`;
        } else {
          out += `<span class="mention-static">@${safeText(handle)}</span>`;
        }
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  out += safeText(raw.slice(lastIndex));
  return out;
}

export function tsToMillis(ts) {
  if (!ts) return 0;
  if (typeof ts === "number") return ts;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

export function timeAgo(ts) {
  const ms = tsToMillis(ts);
  if (!ms) return "Just now";
  const diffSec = Math.floor((Date.now() - ms) / 1000);
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function fullDate(ts) {
  const ms = tsToMillis(ts);
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

export function todayDateKey(now = new Date()) {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const d = new Date(istMs);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getIstParts(ms) {
  const d = new Date(ms + 5.5 * 60 * 60 * 1000);
  return {
    dayKey: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
    weekday: d.getUTCDay(),
    hour: d.getUTCHours()
  };
}

export function computeStreakDays(posts, nowMs = Date.now()) {
  if (!Array.isArray(posts) || !posts.length) return 0;
  const daySet = new Set();
  for (const p of posts) {
    const ms = tsToMillis(p.createdAt);
    if (ms) daySet.add(getIstParts(ms).dayKey);
  }
  if (!daySet.size) return 0;

  let cursor = nowMs;
  const todayKey = getIstParts(cursor).dayKey;
  if (!daySet.has(todayKey)) {
    cursor -= 86400000;
    if (!daySet.has(getIstParts(cursor).dayKey)) return 0;
  }

  let streak = 0;
  while (daySet.has(getIstParts(cursor).dayKey)) {
    streak++;
    cursor -= 86400000;
  }
  return streak;
}

export function computeBadges(userPosts, nowMs = Date.now()) {
  const posts = Array.isArray(userPosts) ? userPosts : [];
  const badges = [];

  const chaiCount = posts.filter(p => p.tag === "Chai Break" || /\bchai\b/i.test(p.text || "")).length;
  const ventCount = posts.filter(p => p.tag === "Vent").length;
  const pollCount = posts.filter(p => p.poll?.question).length;
  const fridayCount = posts.filter(p => {
    const ms = tsToMillis(p.createdAt);
    return ms && getIstParts(ms).weekday === 5;
  }).length;
  const nightOwlCount = posts.filter(p => {
    const ms = tsToMillis(p.createdAt);
    if (!ms) return false;
    const hr = getIstParts(ms).hour;
    return hr >= 22 || hr < 4;
  }).length;
  const totalLikes = posts.reduce((sum, p) => sum + (Array.isArray(p.likedBy) ? p.likedBy.length : 0), 0);
  const streak = computeStreakDays(posts, nowMs);

  if (chaiCount >= 2) badges.push({ emoji: "☕", label: "Chai Addict", hint: `${chaiCount} chai posts` });
  if (fridayCount >= 1) badges.push({ emoji: "🎉", label: "Friday Philosopher", hint: `${fridayCount} Friday posts` });
  if (ventCount >= 2) badges.push({ emoji: "💨", label: "Top Ranter", hint: `${ventCount} vents` });
  if (pollCount >= 1) badges.push({ emoji: "📊", label: "Poll Master", hint: `${pollCount} polls` });
  if (nightOwlCount >= 1) badges.push({ emoji: "🦉", label: "Night Owl Coder", hint: `${nightOwlCount} late-night IST posts` });
  if (totalLikes >= 10) badges.push({ emoji: "🔥", label: "Crowd Favorite", hint: `${totalLikes} total likes` });
  if (streak >= 2) badges.push({ emoji: "⚡", label: `${streak}-Day Streak`, hint: `Posted ${streak} IST days in a row` });

  return badges;
}

export function getTrendingHashtags(posts, blockedSet = new Set(), maxTags = 8, nowMs = Date.now()) {
  const weekAgo = nowMs - 7 * 86400000;
  const counts = new Map();

  for (const post of Array.isArray(posts) ? posts : []) {
    if (!post || blockedSet.has(post.uid)) continue;
    const ms = tsToMillis(post.createdAt);
    if (ms && ms < weekAgo) continue;
    const text = String(post.text || "");
    const seenInPost = new Set();
    const re = /(?:^|[^\w])#([a-zA-Z0-9_]{2,32})\b/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const tag = m[1].toLowerCase();
      if (!seenInPost.has(tag)) {
        seenInPost.add(tag);
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
  }

  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
    .slice(0, maxTags);
}

export function computeMeetingCost({ attendees, ratePerHour, minutes }) {
  const people = Math.max(0, Number(attendees) || 0);
  const rate = Math.max(0, Number(ratePerHour) || 0);
  const mins = Math.max(0, Number(minutes) || 0);
  const totalCost = Math.round(people * rate * (mins / 60));
  const chaiCups = Math.floor(totalCost / 20);
  const samosaPlates = Math.floor(totalCost / 40);
  return { totalCost, chaiCups, samosaPlates };
}

export function buildSharePostUrl(baseHref, postId) {
  try {
    const url = new URL(baseHref);
    url.searchParams.set("post", String(postId || ""));
    url.hash = "";
    return url.toString();
  } catch {
    return "";
  }
}

export function formatDurationSec(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}
