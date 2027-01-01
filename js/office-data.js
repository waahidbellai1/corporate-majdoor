export const JARGON_CATEGORIES = [
  {
    key: "email",
    label: "Per My Last Email",
    items: [
      { prompt: "Can you read the email I already sent?", polite: "Per my previous email, please find the details attached below for quick reference." },
      { prompt: "Stop changing the scope.", polite: "Let's park this enhancement for Phase 2 so we don't impact the committed sprint timeline." },
      { prompt: "I have no idea what you're talking about.", polite: "Could you share a quick bit of context so we can align on the same page?" },
      { prompt: "This meeting could have been an email.", polite: "To be mindful of everyone's calendars, shall we handle updates asynchronously over email/Slack?" },
      { prompt: "Do it yourself.", polite: "Happy to guide you through the runbook so you're unblocked for future requests." },
      { prompt: "I told you this would break.", polite: "This aligns with the risk we flagged during our earlier review." }
    ]
  },
  {
    key: "leave",
    label: "Sick / Leave Excuses",
    items: [
      { prompt: "I just need sleep.", polite: "Taking a quick personal recharge day to reset — reachable on ping for anything genuinely urgent." },
      { prompt: "Stomach issue (the classic).", polite: "Under the weather with a mild stomach bug today; resting offline and will catch up tomorrow." },
      { prompt: "Wi-Fi / power drama.", polite: "Experiencing an ISP outage in my area since morning — logging in once connectivity stabilizes." },
      { prompt: "Doctor / dentist visit.", polite: "Stepping out for a scheduled medical appointment; will be back online by early afternoon." },
      { prompt: "Burnt out after sprint.", polite: "Taking a planned wellness day today so I can return at full bandwidth tomorrow." }
    ]
  },
  {
    key: "eta",
    label: "ETA Pushbacks",
    items: [
      { prompt: "Haven't started yet.", polite: "Currently wrapping up prerequisite discovery and sizing; will share a concrete ETA by EOD." },
      { prompt: "It's completely broken.", polite: "Encountered an unexpected edge case in staging — debugging now to ensure a stable rollout." },
      { prompt: "Waiting on someone else.", polite: "Implementation is ready on my end; currently awaiting upstream sign-off to proceed." },
      { prompt: "Need 2 more days.", polite: "To maintain quality and avoid hotfixes, I recommend moving delivery by 48 hours." },
      { prompt: "Forgot to push.", polite: "Finalizing sanity checks and pushing the build shortly for review." }
    ]
  }
];

export const MEME_TEMPLATES = [
  {
    key: "hr-notice",
    label: "HR Notice",
    bgTop: "#fef2f2",
    bgBottom: "#fee2e2",
    accent: "#dc2626",
    text: "#1e293b",
    defaultTitle: "OFFICIAL HR CIRCULAR",
    defaultBody: "Chai breaks are now limited to 3 per meeting that could have been an email.",
    defaultFooter: "Issued with 'Warm Regards' · Corporate Majdoor"
  },
  {
    key: "appraisal",
    label: "Appraisal Letter",
    bgTop: "#f0f9ff",
    bgBottom: "#e0f2fe",
    accent: "#0284c7",
    text: "#0f172a",
    defaultTitle: "ANNUAL APPRAISAL SUMMARY",
    defaultBody: "Rating: Exceeds Expectations. Hike: 3% + Pizza Party on Friday (1 slice/person).",
    defaultFooter: "Thank you for being part of the family™"
  },
  {
    key: "warning-memo",
    label: "Warning Memo",
    bgTop: "#1e293b",
    bgBottom: "#0f172a",
    accent: "#f59e0b",
    text: "#f8fafc",
    defaultTitle: "URGENT: QUICK SYNC",
    defaultBody: "Can we hop on a 5-minute call?\n(Actual duration: 1 hour 42 minutes)",
    defaultFooter: "No agenda attached · Sent at 6:58 PM IST"
  },
  {
    key: "friday-quote",
    label: "Friday Quote",
    bgTop: "#ecfdf5",
    bgBottom: "#d1fae5",
    accent: "#059669",
    text: "#064e3b",
    defaultTitle: "FRIDAY WISDOM",
    defaultBody: "Never deploy on Friday unless you enjoy spending Saturday talking to logs.",
    defaultFooter: "Signed, Tired Senior Dev"
  }
];

function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || "").split(/\r?\n/);
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export function drawMemeCard(canvas, template, title, body, footer) {
  if (!canvas || !template) return;
  const width = 900;
  const height = 560;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, template.bgTop);
  grad.addColorStop(1, template.bgBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Outer card border
  ctx.strokeStyle = template.accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Top accent bar
  ctx.fillStyle = template.accent;
  ctx.fillRect(24, 24, width - 48, 86);

  // Title
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 32px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(title || template.defaultTitle).slice(0, 50), width / 2, 68);

  // Body text
  ctx.fillStyle = template.text;
  ctx.font = "700 36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapTextLines(ctx, String(body || template.defaultBody).slice(0, 220), width - 160).slice(0, 6);
  const lineHeight = 52;
  const startY = height / 2 + 12 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, startY + idx * lineHeight);
  });

  // Footer
  ctx.fillStyle = template.accent;
  ctx.globalAlpha = 0.2;
  ctx.fillRect(60, height - 108, width - 120, 2);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = template.text;
  ctx.font = "600 21px system-ui, -apple-system, sans-serif";
  ctx.fillText(String(footer || template.defaultFooter).slice(0, 80), width / 2, height - 72);
  ctx.globalAlpha = 1;
}
