export const firebaseConfig = {
  apiKey: "AIzaSyDv8-8o_pd9ZUxxazTbBH5xBb_olbuhyag",
  authDomain: "corporate-majdoor.firebaseapp.com",
  projectId: "corporate-majdoor",
  storageBucket: "corporate-majdoor.appspot.com"
};

export const DEFAULT_ROLE_LABEL = "Corporate Majdoor member";
export const POSTS_PAGE_SIZE = 15;
export const CHAT_PAGE_LIMIT = 80;
export const COMMENT_PAGE_LIMIT = 50;
export const MAX_POST_IMAGES = 6;
export const MAX_FAILED_URLS = 200;
export const MAX_VOICE_SECONDS = 30;
export const MAX_VOICE_BYTES = 3 * 1024 * 1024;

export const REACTION_DEFS = [
  { key: "relatable", emoji: "😂", label: "Relatable" },
  { key: "chai", emoji: "☕", label: "Chai" },
  { key: "clap", emoji: "👏", label: "Clap" },
  { key: "rip", emoji: "💀", label: "RIP" }
];

export const DAILY_MOOD_DEFS = [
  { key: "chai", emoji: "☕", label: "Surviving on Chai" },
  { key: "meeting", emoji: "🫠", label: "Could Be an Email" },
  { key: "friday", emoji: "🎉", label: "Waiting for Friday" },
  { key: "wfh", emoji: "🩳", label: "WFH Stealth Mode" }
];

export const EMOJI_CATEGORIES = [
  {
    icon: "😀",
    emojis: ["😀", "😂", "🤣", "😅", "😊", "😎", "🥲", "😭", "🤯", "😴", "🙄", "😬", "🫠", "🤝", "🫡", "🙌", "👏", "🔥", "💯", "✨", "🎉", "❤️", "💀", "👀", "🤦", "🤷", "🙏", "👍"]
  },
  {
    icon: "💼",
    emojis: ["💼", "💻", "🖥️", "📊", "📈", "📉", "📅", "⏰", "📧", "📞", "🗂️", "📝", "✅", "❌", "⚠️", "🚀", "☕", "🍵", "🍕", "🥪", "🏢", "🏠", "🎧", "🧠", "💡", "🐛", "🔧", "🎯"]
  },
  {
    icon: "🎉",
    emojis: ["🥳", "🎊", "🏆", "🥇", "⭐", "🌟", "💪", "⚡", "🫡", "🍻", "🍿", "🎮", "🌴", "✈️", "🛵", "🚇", "🌧️", "☀️", "🌙", "💤", "🫶", "🤞", "✌️", "🤙", "📣", "🔔", "💬", "📌"]
  }
];

export const FIXED_INDIAN_HOLIDAYS = [
  { name: "Republic Day", month: 0, day: 26 },
  { name: "Independence Day", month: 7, day: 15 },
  { name: "Gandhi Jayanti", month: 9, day: 2 },
  { name: "Christmas", month: 11, day: 25 }
];

export const VARIABLE_INDIAN_HOLIDAYS = [
  { name: "Holi", date: "2027-03-22" },
  { name: "Diwali", date: "2027-10-29" },
  { name: "Holi", date: "2028-03-11" },
  { name: "Diwali", date: "2028-10-17" },
  { name: "Holi", date: "2029-03-01" },
  { name: "Diwali", date: "2029-11-05" },
  { name: "Holi", date: "2030-03-20" },
  { name: "Diwali", date: "2030-10-26" }
];

export const ICONS = {
  heart: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  comment: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  share: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>`,
  pin: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>`,
  reply: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>`,
  edit: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`,
  flag: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
  anon: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  inbox: `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  image: `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`
};
