import {
  auth,
  db,
  storage,
  googleProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
  deleteUser,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  onSnapshot,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  where,
  runTransaction,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "./js/firebase.js";
import {
  DEFAULT_ROLE_LABEL,
  POSTS_PAGE_SIZE,
  CHAT_PAGE_LIMIT,
  COMMENT_PAGE_LIMIT,
  MAX_POST_IMAGES,
  MAX_FAILED_URLS,
  MAX_VOICE_SECONDS,
  MAX_VOICE_BYTES,
  REACTION_DEFS,
  DAILY_MOOD_DEFS,
  EMOJI_CATEGORIES,
  FIXED_INDIAN_HOLIDAYS,
  VARIABLE_INDIAN_HOLIDAYS,
  ICONS
} from "./js/config.js";
import {
  safeText,
  safeUrl,
  isValidEmail,
  escapeRegex,
  extractUrls,
  findUserByHandle as findUserByHandleBase,
  formatRichText as formatRichTextBase,
  getPostImages as getPostImagesBase,
  tsToMillis,
  timeAgo,
  fullDate,
  todayDateKey,
  computeBadges,
  getTrendingHashtags,
  computeMeetingCost,
  buildSharePostUrl,
  formatDurationSec
} from "./js/utils.js";
import { JARGON_CATEGORIES, MEME_TEMPLATES, drawMemeCard } from "./js/office-data.js";

const $ = id => document.getElementById(id);

/* =========================================================
   State
========================================================= */
let currentUser = null;
let currentProfile = null;
let viewedProfileUid = null;
let activeProfileTab = "posts";
let activeFilter = "all";
let activeTagFilter = "";
let activeHashtagFilter = "";
let searchQuery = "";
let allPosts = [];
let feedLimit = POSTS_PAGE_SIZE;
let hasMorePostsFromServer = false;
let feedLoaded = false;
let isSignupMode = false;
let isPosting = false;
let isUploadingProfileMedia = false;
let isAnonymousPost = false;
let selectedComposerTag = "";
let pollBuilderOpen = false;
let selectedImages = []; // [{ file, objectUrl }]
let selectedVideo = null; // { file, objectUrl }
let mediaSelectionToken = 0;
let userCacheVersion = 0;
let forceScrollChat = false;
let pendingConfirmResolve = null;
let lastFocusedEl = null;
let authStateToken = 0;
let lastProfileMediaKey = "";
let deferredInstallPrompt = null;
let relativeTimeTimer = null;
let weekendMeterTimer = null;

let editingPostId = null;
let reportingTarget = null; // { type: "post"|"comment", postId, commentId?, targetUid }
let emojiTargetInput = null;
let emojiTriggerBtn = null;
let activeEmojiCat = 0;
let mentionTargetInput = null;
let mentionMatchRange = null;

let lightboxGallery = [];
let lightboxIndex = 0;

let chatMode = "global"; // "global" | "dms"
let activeDmPartnerUid = null;
let chatMessagesGlobal = [];
let chatMessagesDm = [];
let directoryUsersLoaded = false;

const userProfileCache = new Map();
const userPromiseCache = new Map();
const commentUnsubs = new Map();
const profileCommentUnsubs = new Map();
const feedCardMap = new Map();
const profileCardMap = new Map();
const savedCardMap = new Map();
const savedCommentUnsubs = new Map();
const likeInFlight = new Set();
const reactionInFlight = new Set();
const pollVoteInFlight = new Set();
const failedImageUrls = new Set();
let notifItems = [];
let unsubPosts = null;
let unsubNotifs = null;
let unsubChatGlobal = null;
let unsubChatDm = null;
let unsubDailyMood = null;
let unsubChatTyping = null;

let feedSortMode = "latest"; // "latest" | "liked" | "discussed"
let kbFocusedPostId = null;
let deepLinkPostId = new URLSearchParams(window.location.search).get("post") || "";
let deepLinkHandled = false;

let dailyMoodVotes = {};
let selectedVoiceNote = null; // { blob, file, objectUrl, durationSec }
let activeMediaRecorder = null;
let recordingTimer = null;
let recordingSeconds = 0;
let recordingTarget = ""; // "post" | "chat"
let chatLimitGlobal = CHAT_PAGE_LIMIT;
let chatLimitDm = CHAT_PAGE_LIMIT;
let hasMoreGlobalChat = false;
let hasMoreDmChat = false;
let activeChatReply = null; // { id, author, snippet }
let activeConnectionsTab = "following";
let activeJargonCategory = "email";
let activeMemeTemplateKey = MEME_TEMPLATES[0].key;
let lastTypingSentAt = 0;
let typingClearTimer = null;

const commentCountMap = new Map();
const commentLimitMap = new Map();
const commentHasMoreMap = new Map();
const activeCommentReplyMap = new Map(); // postId -> { parentId, author }
const pendingDeletes = new Map(); // key -> { timer, commit, cancel }

/* =========================================================
   DOM Elements
========================================================= */
const statusEl = $("status");
const dailyMoodCard = $("dailyMoodCard");
const dailyMoodGrid = $("dailyMoodGrid");
const moodVoteTotal = $("moodVoteTotal");
const openMeetingCalcBtn = $("openMeetingCalcBtn");
const openJargonBtn = $("openJargonBtn");
const openMemeBtn = $("openMemeBtn");
const openShortcutsBtn = $("openShortcutsBtn");
const composerDropOverlay = $("composerDropOverlay");
const draftStatusHint = $("draftStatusHint");
const voicePreview = $("voicePreview");
const postAudioPreview = $("postAudioPreview");
const postAudioDuration = $("postAudioDuration");
const removeVoiceBtn = $("removeVoiceBtn");
const voiceRecordBtn = $("voiceRecordBtn");
const voiceRecordLabel = $("voiceRecordLabel");
const composerMemeBtn = $("composerMemeBtn");
const feedSortSelect = $("feedSortSelect");
const trendingTagsBar = $("trendingTagsBar");
const trendingTagsList = $("trendingTagsList");
const profileBadgesRow = $("profileBadgesRow");
const profileFollowingBtn = $("profileFollowingBtn");
const profileFollowersBtn = $("profileFollowersBtn");
const profileFollowersCount = $("profileFollowersCount");
const chatOlderWrap = $("chatOlderWrap");
const loadOlderChatBtn = $("loadOlderChatBtn");
const chatTypingIndicator = $("chatTypingIndicator");
const chatReplyPreview = $("chatReplyPreview");
const chatReplyAuthor = $("chatReplyAuthor");
const chatReplySnippet = $("chatReplySnippet");
const cancelChatReplyBtn = $("cancelChatReplyBtn");
const chatVoiceBtn = $("chatVoiceBtn");
const settingsShortcutsBtn = $("settingsShortcutsBtn");
const exportDataBtn = $("exportDataBtn");
const deleteAccountBtn = $("deleteAccountBtn");
const meetingCalcModal = $("meetingCalcModal");
const closeMeetingCalcBtn = $("closeMeetingCalcBtn");
const calcAttendees = $("calcAttendees");
const calcRate = $("calcRate");
const calcMinutes = $("calcMinutes");
const calcTotalValue = $("calcTotalValue");
const calcFunEquiv = $("calcFunEquiv");
const shareMeetingCalcBtn = $("shareMeetingCalcBtn");
const jargonModal = $("jargonModal");
const closeJargonBtn = $("closeJargonBtn");
const jargonTabs = $("jargonTabs");
const jargonList = $("jargonList");
const memeModal = $("memeModal");
const closeMemeBtn = $("closeMemeBtn");
const memeTemplatesBar = $("memeTemplatesBar");
const memeCanvas = $("memeCanvas");
const memeTitleInput = $("memeTitleInput");
const memeBodyInput = $("memeBodyInput");
const memeFooterInput = $("memeFooterInput");
const downloadMemeBtn = $("downloadMemeBtn");
const attachMemeBtn = $("attachMemeBtn");
const connectionsModal = $("connectionsModal");
const closeConnectionsBtn = $("closeConnectionsBtn");
const connectionsTabs = $("connectionsTabs");
const connectionsList = $("connectionsList");
const shortcutsModal = $("shortcutsModal");
const closeShortcutsBtn = $("closeShortcutsBtn");
const themeColorMeta = $("themeColorMeta");
const appleStatusBarMeta = $("appleStatusBarMeta");
const themeToggle = $("themeToggle");
const sheetThemeToggle = $("sheetThemeToggle");
const sheetThemeLabel = $("sheetThemeLabel");

const brandHomeBtn = $("brandHomeBtn");
const navFeedBtn = $("navFeedBtn");
const navChatBtn = $("navChatBtn");
const navChatBadge = $("navChatBadge");
const navProfileBtn = $("navProfileBtn");
const bottomFeedBtn = $("bottomFeedBtn");
const bottomNotifBtn = $("bottomNotifBtn");
const bottomChatBtn = $("bottomChatBtn");
const bottomChatBadge = $("bottomChatBadge");
const bottomProfileBtn = $("bottomProfileBtn");
const addPostBtn = $("addPostBtn");

const profileBtn = $("profileBtn");
const profileMenu = $("profileMenu");
const headerAvatar = $("headerAvatar");
const menuAvatar = $("menuAvatar");
const menuUsername = $("menuUsername");
const menuEmail = $("menuEmail");
const bottomAvatar = $("bottomAvatar");
const composerAvatar = $("composerAvatar");

const menuProfileBtn = $("menuProfileBtn");
const menuSavedBtn = $("menuSavedBtn");
const menuSettingsBtn = $("menuSettingsBtn");
const profileLogout = $("profileLogout");

const notifBell = $("notifBell");
const notifBadge = $("notifBadge");
const bottomNotifBadge = $("bottomNotifBadge");
const notifications = $("notifications");
const notificationList = $("notificationList");
const closeNotifBtn = $("closeNotifBtn");
const markAllReadBtn = $("markAllReadBtn");

const authSection = $("authSection");
const authForm = $("authForm");
const authTitle = $("authTitle");
const authSubtitle = $("authSubtitle");
const authError = $("authError");
const authSuccess = $("authSuccess");
const usernameField = $("usernameField");
const usernameInput = $("username");
const emailInput = $("email");
const passwordInput = $("password");
const forgotPasswordBtn = $("forgotPasswordBtn");
const togglePasswordBtn = $("togglePasswordBtn");
const loginBtn = $("loginBtn");
const signupBtn = $("signupBtn");
const googleSignInBtn = $("googleSignInBtn");
const switchText = $("switchText");
const switchAuthBtn = $("switchAuthBtn");

const weekendMeter = $("weekendMeter");
const weekendBadge = $("weekendBadge");
const weekendTitle = $("weekendTitle");
const holidaySubtitle = $("holidaySubtitle");
const leaderboardToggleBtn = $("leaderboardToggleBtn");
const leaderboardChipBtn = $("leaderboardChipBtn");
const dismissWeekendBtn = $("dismissWeekendBtn");
const leaderboardCard = $("leaderboardCard");
const closeLeaderboardBtn = $("closeLeaderboardBtn");
const leaderboardList = $("leaderboardList");

const postSection = $("postSection");
const postInput = $("postInput");
const composerStatusHint = $("composerStatusHint");
const composerTags = $("composerTags");
const anonToggleBtn = $("anonToggleBtn");
const pollBuilder = $("pollBuilder");
const pollQuestionInput = $("pollQuestionInput");
const pollOptionsContainer = $("pollOptionsContainer");
const addPollOptionBtn = $("addPollOptionBtn");
const removePollBtn = $("removePollBtn");
const togglePollBtn = $("togglePollBtn");
const composerEmojiBtn = $("composerEmojiBtn");
const postImageInput = $("postImageInput");
const postVideoInput = $("postVideoInput");
const attachImageLabel = $("attachImageLabel");
const attachVideoLabel = $("attachVideoLabel");
const mediaPreview = $("mediaPreview");
const postImagesPreviewGrid = $("postImagesPreviewGrid");
const postVideoPreview = $("postVideoPreview");
const postVideoName = $("postVideoName");
const removeMediaBtn = $("removeMediaBtn");
const charCounter = $("charCounter");
const postBtn = $("postBtn");

const feedToolbar = $("feedToolbar");
const feedSearchInput = $("feedSearchInput");
const filterPills = Array.from(document.querySelectorAll(".filter-pill"));
const tagFilterStrip = $("tagFilterStrip");
const activeHashtagBanner = $("activeHashtagBanner");
const activeHashtagLabel = $("activeHashtagLabel");
const clearHashtagBtn = $("clearHashtagBtn");
const feed = $("feed");
const feedLoadMoreWrap = $("feedLoadMoreWrap");
const loadMoreBtn = $("loadMoreBtn");

const profilePage = $("profilePage");
const backToFeedBtn = $("backToFeedBtn");
const editProfileBtn = $("editProfileBtn");
const profileCover = $("profileCover");
const profileAvatar = $("profileAvatar");
const profileAvatarLetter = $("profileAvatarLetter");
const profileOwnerActions = $("profileOwnerActions");
const profileVisitorActions = $("profileVisitorActions");
const followUserBtn = $("followUserBtn");
const messageUserBtn = $("messageUserBtn");
const blockUserBtn = $("blockUserBtn");
const profileUsername = $("profileUsername");
const profileRole = $("profileRole");
const profileStatusPill = $("profileStatusPill");
const profileBio = $("profileBio");
const profileCompletionCard = $("profileCompletionCard");
const completionPct = $("completionPct");
const completionFill = $("completionFill");
const completionHint = $("completionHint");
const profilePostCount = $("profilePostCount");
const profileLikeCount = $("profileLikeCount");
const profileMediaCount = $("profileMediaCount");
const profileFollowingCount = $("profileFollowingCount");
const uploadAvatarBtn = $("uploadAvatarBtn");
const uploadCoverBtn = $("uploadCoverBtn");
const avatarInput = $("avatarInput");
const coverInput = $("coverInput");
const profileTabs = Array.from(document.querySelectorAll(".profile-tab"));
const profileSavedTab = $("profileSavedTab");
const profilePostsPane = $("profilePostsPane");
const profileAboutPane = $("profileAboutPane");
const profileMediaPane = $("profileMediaPane");
const profileSavedPane = $("profileSavedPane");
const aboutRole = $("aboutRole");
const aboutStatus = $("aboutStatus");
const aboutBio = $("aboutBio");
const aboutJoined = $("aboutJoined");

const chatPanel = $("chatPanel");
const chatBackBtn = $("chatBackBtn");
const chatHeaderTitle = $("chatHeaderTitle");
const chatHeaderSubtitle = $("chatHeaderSubtitle");
const closeChatBtn = $("closeChatBtn");
const chatModeTabs = Array.from(document.querySelectorAll(".chat-mode-tab"));
const dmDirectory = $("dmDirectory");
const chatList = $("chatList");
const chatForm = $("chatForm");
const chatEmojiBtn = $("chatEmojiBtn");
const chatInput = $("chatInput");
const sendChatBtn = $("sendChatBtn");

const profileSheet = $("profileSheet");
const sheetOverlay = $("profileSheetOverlay");
const sheetProfileBtn = $("sheetProfileBtn");
const sheetSavedBtn = $("sheetSavedBtn");
const sheetSettingsBtn = $("sheetSettingsBtn");
const sheetLogoutBtn = $("sheetLogoutBtn");

const editProfileModal = $("editProfileModal");
const editProfileForm = $("editProfileForm");
const editUsernameInput = $("editUsernameInput");
const editRoleInput = $("editRoleInput");
const editStatusInput = $("editStatusInput");
const statusPresets = $("statusPresets");
const editBioInput = $("editBioInput");
const closeEditModalBtn = $("closeEditModalBtn");
const cancelEditModalBtn = $("cancelEditModalBtn");
const saveProfileBtn = $("saveProfileBtn");

const editPostModal = $("editPostModal");
const editPostForm = $("editPostForm");
const editPostTextarea = $("editPostTextarea");
const closeEditPostBtn = $("closeEditPostBtn");
const cancelEditPostBtn = $("cancelEditPostBtn");
const savePostEditBtn = $("savePostEditBtn");

const reportModal = $("reportModal");
const reportForm = $("reportForm");
const reportReasonSelect = $("reportReasonSelect");
const reportNoteInput = $("reportNoteInput");
const closeReportBtn = $("closeReportBtn");
const cancelReportBtn = $("cancelReportBtn");
const submitReportBtn = $("submitReportBtn");

const settingsModal = $("settingsModal");
const closeSettingsModalBtn = $("closeSettingsModalBtn");
const settingsThemeBtn = $("settingsThemeBtn");
const settingsWeekendBtn = $("settingsWeekendBtn");
const settingsInstallRow = $("settingsInstallRow");
const installAppBtn = $("installAppBtn");
const settingsEditProfileBtn = $("settingsEditProfileBtn");
const blockedUsersList = $("blockedUsersList");
const settingsAccountEmail = $("settingsAccountEmail");
const settingsLogoutBtn = $("settingsLogoutBtn");

const confirmModal = $("confirmModal");
const confirmTitle = $("confirmTitle");
const confirmMessage = $("confirmMessage");
const confirmCancelBtn = $("confirmCancelBtn");
const confirmOkBtn = $("confirmOkBtn");

const lightbox = $("lightbox");
const lightboxImg = $("lightboxImg");
const closeLightboxBtn = $("closeLightboxBtn");
const lightboxPrevBtn = $("lightboxPrevBtn");
const lightboxNextBtn = $("lightboxNextBtn");
const lightboxCounter = $("lightboxCounter");

const emojiPicker = $("emojiPicker");
const emojiTabs = $("emojiTabs");
const emojiGrid = $("emojiGrid");
const mentionPopup = $("mentionPopup");

/* =========================================================
   PWA Registration & Install Prompt
========================================================= */
if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1")
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (settingsInstallRow) settingsInstallRow.hidden = false;
});

installAppBtn?.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice.catch(() => {});
  deferredInstallPrompt = null;
  if (settingsInstallRow) settingsInstallRow.hidden = true;
});

/* =========================================================
   Utility & Security Helpers
========================================================= */
function getScrollBehavior() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function markFailedImageUrl(url) {
  if (!url) return;
  if (failedImageUrls.size >= MAX_FAILED_URLS) {
    const oldest = failedImageUrls.values().next().value;
    failedImageUrls.delete(oldest);
  }
  failedImageUrls.add(url);
}

function findUserByHandle(handle) {
  return findUserByHandleBase(handle, userProfileCache);
}

function formatRichText(text) {
  return formatRichTextBase(text, userProfileCache);
}

function extractMentionedUids(text) {
  const raw = String(text ?? "");
  const uids = new Set();
  for (const m of raw.matchAll(/@([a-zA-Z0-9_.-]+)/g)) {
    const found = findUserByHandle(m[1]);
    if (found?.uid && found.uid !== currentUser?.uid) uids.add(found.uid);
  }
  return Array.from(uids);
}

function formatJoined(ts) {
  const ms = tsToMillis(ts);
  if (!ms) return "Member";
  return new Date(ms).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function refreshRelativeTimes() {
  document.querySelectorAll("[data-ts]").forEach(el => {
    const ms = Number(el.dataset.ts || 0);
    if (ms > 0) el.textContent = timeAgo(ms);
  });
}

function mapAuthError(err) {
  const code = err?.code || "";
  const map = {
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/invalid-credential": "Incorrect email or password.",
    "auth/user-not-found": "No account found with that email.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/email-already-in-use": "An account with this email already exists.",
    "auth/weak-password": "Password should be at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/popup-closed-by-user": "Sign-in window was closed before completing.",
    "auth/popup-blocked": "Popup was blocked by your browser. Please allow popups and try again.",
    "auth/account-exists-with-different-credential": "An account already exists with this email using a different sign-in method.",
    "auth/requires-recent-login": "For security, please sign out and sign back in before deleting your account.",
    "auth/network-request-failed": "Network error. Check your connection and try again."
  };
  return map[code] || err?.message || "Something went wrong. Please try again.";
}

function showToast(message, type = "info", duration = 3200) {
  if (!statusEl) return;
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  statusEl.appendChild(toast);

  window.setTimeout(() => {
    toast.classList.add("leaving");
    window.setTimeout(() => toast.remove(), 220);
  }, duration);
}

function scheduleSoftDelete({ key, message, onHide, onRestore, onCommit, delayMs = 5000 }) {
  if (pendingDeletes.has(key)) return;
  onHide?.();

  let toast = null;
  let settled = false;

  const removeToast = () => {
    if (!toast) return;
    toast.classList.add("leaving");
    window.setTimeout(() => toast?.remove(), 220);
    toast = null;
  };

  const commit = async () => {
    if (settled) return;
    settled = true;
    pendingDeletes.delete(key);
    removeToast();
    try {
      await onCommit?.();
    } catch (err) {
      onRestore?.();
      showToast(`Delete failed: ${err?.message || "Try again"}`, "error");
    }
  };

  const cancel = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    pendingDeletes.delete(key);
    removeToast();
    onRestore?.();
    showToast("Delete undone", "info", 2000);
  };

  const timer = window.setTimeout(commit, delayMs);
  pendingDeletes.set(key, { timer, commit, cancel });

  if (statusEl) {
    toast = document.createElement("div");
    toast.className = "toast info";
    const span = document.createElement("span");
    span.textContent = message;
    const undoBtn = document.createElement("button");
    undoBtn.type = "button";
    undoBtn.className = "toast-undo-btn";
    undoBtn.textContent = "Undo";
    undoBtn.addEventListener("click", cancel);
    toast.append(span, undoBtn);
    statusEl.appendChild(toast);
  }
}

function clearPendingDeletes() {
  for (const [, entry] of pendingDeletes.entries()) {
    clearTimeout(entry.timer);
  }
  pendingDeletes.clear();
}

/* =========================================================
   Client-Side Image Compression
========================================================= */
async function compressImage(file, maxDim = 1400, quality = 0.82) {
  if (!file || !file.type.startsWith("image/")) return file;
  if (file.type === "image/gif" || file.size < 260 * 1024) return file;

  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= maxDim && height <= maxDim && file.size < 600 * 1024) {
        resolve(file);
        return;
      }
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, width, height);

      const targetType = file.type === "image/png" ? "image/webp" : "image/jpeg";
      canvas.toBlob(
        blob => {
          if (!blob || blob.size >= file.size) return resolve(file);
          const ext = targetType === "image/webp" ? "webp" : "jpg";
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(new File([blob], `${baseName}.${ext}`, { type: targetType }));
        },
        targetType,
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

/* =========================================================
   Focus Trap & Modals
========================================================= */
function saveFocus() {
  if (document.activeElement instanceof HTMLElement) {
    lastFocusedEl = document.activeElement;
  }
}

function restoreFocus() {
  if (lastFocusedEl && lastFocusedEl.isConnected) {
    lastFocusedEl.focus();
  }
  lastFocusedEl = null;
}

function getFocusableElements(container) {
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter(el => !el.hidden && el.offsetParent !== null);
}

function getActiveTrapContainer() {
  if (!lightbox.hidden) return lightbox;
  if (!confirmModal.hidden) return confirmModal;
  if (shortcutsModal && !shortcutsModal.hidden) return shortcutsModal;
  if (connectionsModal && !connectionsModal.hidden) return connectionsModal;
  if (memeModal && !memeModal.hidden) return memeModal;
  if (jargonModal && !jargonModal.hidden) return jargonModal;
  if (meetingCalcModal && !meetingCalcModal.hidden) return meetingCalcModal;
  if (!editPostModal.hidden) return editPostModal;
  if (!reportModal.hidden) return reportModal;
  if (!editProfileModal.hidden) return editProfileModal;
  if (!settingsModal.hidden) return settingsModal;
  if (profileSheet?.classList.contains("open")) return profileSheet;
  return null;
}

function askConfirm(message, title = "Confirm action", okLabel = "Delete") {
  if (pendingConfirmResolve) {
    pendingConfirmResolve(false);
    pendingConfirmResolve = null;
  }
  saveFocus();
  return new Promise(resolve => {
    pendingConfirmResolve = resolve;
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmOkBtn.textContent = okLabel;
    confirmModal.hidden = false;
    confirmOkBtn.focus();
  });
}

function closeConfirm(result, restore = true) {
  if (!confirmModal.hidden) {
    confirmModal.hidden = true;
    if (restore) restoreFocus();
  }
  if (pendingConfirmResolve) {
    const fn = pendingConfirmResolve;
    pendingConfirmResolve = null;
    fn(result);
  }
}

confirmCancelBtn?.addEventListener("click", () => closeConfirm(false));
confirmOkBtn?.addEventListener("click", () => closeConfirm(true));
confirmModal?.addEventListener("click", e => {
  if (e.target === confirmModal) closeConfirm(false);
});

/* Multi-Image Lightbox */
function updateLightboxFrame() {
  if (!lightboxGallery.length) return;
  const src = lightboxGallery[lightboxIndex];
  lightboxImg.src = src;
  const multi = lightboxGallery.length > 1;
  lightboxPrevBtn.hidden = !multi;
  lightboxNextBtn.hidden = !multi;
  lightboxCounter.hidden = !multi;
  if (multi) {
    lightboxCounter.textContent = `${lightboxIndex + 1} / ${lightboxGallery.length}`;
  }
}

function openLightbox(src, gallery = null) {
  const safe = safeUrl(src);
  if (!safe || failedImageUrls.has(safe)) return;
  const list = Array.isArray(gallery) && gallery.length
    ? gallery.map(safeUrl).filter(u => u && !failedImageUrls.has(u))
    : [safe];
  if (!list.length) return;
  saveFocus();
  lightboxGallery = list;
  lightboxIndex = Math.max(0, list.indexOf(safe));
  updateLightboxFrame();
  lightbox.hidden = false;
  closeLightboxBtn?.focus();
}

function stepLightbox(delta) {
  if (lightboxGallery.length <= 1) return;
  lightboxIndex = (lightboxIndex + delta + lightboxGallery.length) % lightboxGallery.length;
  updateLightboxFrame();
}

function closeLightbox(restore = true) {
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  lightboxImg.src = "";
  lightboxGallery = [];
  lightboxIndex = 0;
  if (restore) restoreFocus();
}

lightboxPrevBtn?.addEventListener("click", e => {
  e.stopPropagation();
  stepLightbox(-1);
});
lightboxNextBtn?.addEventListener("click", e => {
  e.stopPropagation();
  stepLightbox(1);
});
lightboxImg?.addEventListener("error", () => {
  if (lightboxImg.src) markFailedImageUrl(lightboxImg.src);
  closeLightbox();
  showToast("Image could not be loaded.", "error");
});
closeLightboxBtn?.addEventListener("click", () => closeLightbox());
lightbox?.addEventListener("click", e => {
  if (e.target === lightbox) closeLightbox();
});

let lbTouchStartX = null;
let lbTouchStartY = null;
lightbox?.addEventListener(
  "touchstart",
  e => {
    if (e.touches.length !== 1) return;
    lbTouchStartX = e.touches[0].clientX;
    lbTouchStartY = e.touches[0].clientY;
  },
  { passive: true }
);
lightbox?.addEventListener(
  "touchend",
  e => {
    if (lbTouchStartX === null || lbTouchStartY === null || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - lbTouchStartX;
    const dy = e.changedTouches[0].clientY - lbTouchStartY;
    lbTouchStartX = null;
    lbTouchStartY = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3 && lightboxGallery.length > 1) {
      stepLightbox(dx < 0 ? 1 : -1);
    } else if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.4) {
      closeLightbox();
    }
  },
  { passive: true }
);

/* =========================================================
   Avatar & Background Image Helper
========================================================= */
function applyBackgroundImageWithFallback(el, rawUrl, onLoad, onFail) {
  const photo = safeUrl(rawUrl);
  if (!photo || failedImageUrls.has(photo)) {
    onFail();
    return;
  }
  el.dataset.pendingBg = photo;
  const probe = new Image();
  probe.onload = () => {
    if (el.dataset.pendingBg !== photo) return;
    el.style.backgroundImage = `url("${photo.replace(/"/g, "%22")}")`;
    el.classList.add("has-image");
    onLoad?.();
  };
  probe.onerror = () => {
    markFailedImageUrl(photo);
    if (el.dataset.pendingBg !== photo) return;
    onFail();
  };
  probe.src = photo;
}

function setAvatarElement(el, profile) {
  if (!el) return;
  const name = profile?.username || "User";
  const initial = (name.trim()[0] || "U").toUpperCase();
  const clearImage = () => {
    delete el.dataset.pendingBg;
    el.style.backgroundImage = "";
    el.classList.remove("has-image");
    el.textContent = initial;
  };
  if (!profile?.photoURL) {
    clearImage();
    return;
  }
  el.textContent = initial;
  applyBackgroundImageWithFallback(
    el,
    profile.photoURL,
    () => {
      el.textContent = "";
    },
    clearImage
  );
}

/* =========================================================
   Theme Management
========================================================= */
function applyTheme(dark) {
  document.body.classList.toggle("dark", dark);
  if (themeColorMeta) themeColorMeta.setAttribute("content", dark ? "#1c2336" : "#fefefe");
  if (appleStatusBarMeta) {
    appleStatusBarMeta.setAttribute("content", dark ? "black-translucent" : "default");
  }
  if (sheetThemeLabel) sheetThemeLabel.textContent = dark ? "Light Mode" : "Dark Mode";
  if (themeToggle) themeToggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
}

function toggleTheme() {
  const nextDark = !document.body.classList.contains("dark");
  localStorage.setItem("theme", nextDark ? "dark" : "light");
  applyTheme(nextDark);
}

const savedTheme = localStorage.getItem("theme");
const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
applyTheme(savedTheme ? savedTheme === "dark" : Boolean(prefersDark));

themeToggle?.addEventListener("click", toggleTheme);
sheetThemeToggle?.addEventListener("click", () => {
  toggleTheme();
  closeSheet();
});
settingsThemeBtn?.addEventListener("click", toggleTheme);

/* =========================================================
   Weekend Meter & Indian Holiday Countdown + Leaderboard
========================================================= */
function getNextIndianHoliday() {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const candidates = [];

  for (const year of [now.getFullYear(), now.getFullYear() + 1]) {
    FIXED_INDIAN_HOLIDAYS.forEach(h => {
      candidates.push({ name: h.name, date: new Date(year, h.month, h.day) });
    });
  }
  VARIABLE_INDIAN_HOLIDAYS.forEach(h => {
    const [y, m, d] = h.date.split("-").map(Number);
    candidates.push({ name: h.name, date: new Date(y, m - 1, d) });
  });

  const future = candidates
    .filter(c => c.date >= todayStart)
    .sort((a, b) => a.date - b.date);

  if (!future.length) return null;
  const next = future[0];
  const diffDays = Math.ceil((next.date - todayStart) / 86400000);
  return { name: next.name, days: diffDays };
}

function updateWeekendMeter() {
  if (!currentUser || !weekendMeter) return;
  const hiddenPref = localStorage.getItem("hideWeekendMeter") === "1";
  const onFeed = profilePage.style.display !== "block";
  weekendMeter.hidden = hiddenPref || !onFeed;
  if (leaderboardChipBtn) leaderboardChipBtn.hidden = !hiddenPref || !onFeed;
  if (settingsWeekendBtn) settingsWeekendBtn.textContent = hiddenPref ? "Show" : "Hide";

  const now = new Date();
  const day = now.getDay(); // 0 Sun .. 6 Sat
  const friday = new Date(now);
  if (day === 0 || day === 6 || (day === 5 && now.getHours() >= 18)) {
    weekendBadge.textContent = "Weekend";
    weekendTitle.textContent = "It’s the weekend — close Slack!";
  } else {
    const daysToFri = 5 - day;
    friday.setDate(now.getDate() + daysToFri);
    friday.setHours(18, 0, 0, 0);
    const diffMs = Math.max(0, friday - now);
    const hours = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    const d = Math.floor(hours / 24);
    const h = hours % 24;
    weekendBadge.textContent = "Friday Meter";
    weekendTitle.textContent =
      d > 0
        ? `${d}d ${h}h left until Friday 6 PM`
        : `${h}h ${mins}m left until weekend!`;
  }

  const holiday = getNextIndianHoliday();
  if (holiday) {
    holidaySubtitle.textContent =
      holiday.days === 0
        ? `Happy ${holiday.name}!`
        : `Next holiday: ${holiday.name} in ${holiday.days} ${holiday.days === 1 ? "day" : "days"}`;
  } else {
    holidaySubtitle.textContent = "";
  }
}

dismissWeekendBtn?.addEventListener("click", () => {
  localStorage.setItem("hideWeekendMeter", "1");
  updateWeekendMeter();
  showToast("Hidden — re-enable anytime in Settings", "info", 2400);
});

settingsWeekendBtn?.addEventListener("click", () => {
  const currentlyHidden = localStorage.getItem("hideWeekendMeter") === "1";
  localStorage.setItem("hideWeekendMeter", currentlyHidden ? "0" : "1");
  updateWeekendMeter();
});

function renderLeaderboard() {
  if (!leaderboardList) return;
  const weekAgo = Date.now() - 7 * 86400 * 1000;
  const blocked = getBlockedSet();
  const scores = new Map();

  allPosts.forEach(p => {
    if (p.isAnonymous || blocked.has(p.uid)) return;
    const ms = tsToMillis(p.createdAt);
    if (!ms || ms < weekAgo) return;
    const likes = Array.isArray(p.likedBy) ? p.likedBy.length : 0;
    const reactionCount = Object.values(p.reactions || {}).reduce(
      (s, arr) => s + (Array.isArray(arr) ? arr.length : 0),
      0
    );
    const prev = scores.get(p.uid) || { uid: p.uid, posts: 0, points: 0 };
    prev.posts += 1;
    prev.points += 2 + likes + reactionCount;
    scores.set(p.uid, prev);
  });

  const top = [...scores.values()].sort((a, b) => b.points - a.points).slice(0, 3);
  leaderboardList.innerHTML = "";

  if (!top.length) {
    leaderboardList.innerHTML = `<div class="notification empty">No posts this week yet — claim the #1 spot!</div>`;
    return;
  }

  top.forEach((entry, idx) => {
    const profile = userProfileCache.get(entry.uid) || { username: "User", photoURL: "" };
    const row = document.createElement("button");
    row.type = "button";
    row.className = "leaderboard-row";
    row.innerHTML = `
      <div class="leaderboard-left">
        <span class="leaderboard-rank ${idx === 0 ? "rank-1" : ""}">${idx + 1}</span>
        <div class="avatar" style="width:32px;height:32px;font-size:13px;"></div>
        <span class="leaderboard-name">${safeText(profile.username)}</span>
      </div>
      <span class="leaderboard-score">${entry.points} pts · ${entry.posts}p</span>
    `;
    const av = row.querySelector(".avatar");
    setAvatarElement(av, profile);
    if (!userProfileCache.has(entry.uid)) {
      getUserProfile(entry.uid).then(p => {
        if (!row.isConnected) return;
        row.querySelector(".leaderboard-name").textContent = p.username;
        setAvatarElement(av, p);
      });
    }
    row.addEventListener("click", () => {
      leaderboardCard.hidden = true;
      leaderboardToggleBtn?.setAttribute("aria-expanded", "false");
      openProfile(entry.uid);
    });
    leaderboardList.appendChild(row);
  });
}

function toggleLeaderboard() {
  const show = leaderboardCard.hidden;
  leaderboardCard.hidden = !show;
  leaderboardToggleBtn?.setAttribute("aria-expanded", String(show));
  if (show) renderLeaderboard();
}

leaderboardToggleBtn?.addEventListener("click", toggleLeaderboard);
leaderboardChipBtn?.addEventListener("click", toggleLeaderboard);
closeLeaderboardBtn?.addEventListener("click", () => {
  leaderboardCard.hidden = true;
  leaderboardToggleBtn?.setAttribute("aria-expanded", "false");
});

/* =========================================================
   Emoji Picker (Shared by Composer & Chat)
========================================================= */
function buildEmojiPickerUI() {
  emojiTabs.innerHTML = "";
  EMOJI_CATEGORIES.forEach((cat, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `emoji-tab ${idx === activeEmojiCat ? "active" : ""}`;
    btn.textContent = cat.icon;
    btn.addEventListener("click", e => {
      e.stopPropagation();
      activeEmojiCat = idx;
      buildEmojiPickerUI();
    });
    emojiTabs.appendChild(btn);
  });

  emojiGrid.innerHTML = "";
  EMOJI_CATEGORIES[activeEmojiCat].emojis.forEach(em => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "emoji-cell";
    btn.textContent = em;
    btn.addEventListener("click", e => {
      e.stopPropagation();
      if (!emojiTargetInput) return;
      const start = emojiTargetInput.selectionStart ?? emojiTargetInput.value.length;
      const end = emojiTargetInput.selectionEnd ?? emojiTargetInput.value.length;
      const val = emojiTargetInput.value;
      const maxLen = emojiTargetInput.maxLength;
      const nextVal = val.slice(0, start) + em + val.slice(end);
      if (maxLen > 0 && nextVal.length > maxLen) {
        showToast(`Character limit (${maxLen}) reached.`, "info", 1800);
        return;
      }
      emojiTargetInput.value = nextVal;
      emojiTargetInput.focus();
      const caret = start + em.length;
      emojiTargetInput.setSelectionRange?.(caret, caret);
      emojiTargetInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    emojiGrid.appendChild(btn);
  });
}
buildEmojiPickerUI();

function closeEmojiPicker() {
  if (emojiPicker.hidden) return;
  emojiPicker.hidden = true;
  emojiTriggerBtn?.setAttribute("aria-expanded", "false");
  emojiTriggerBtn = null;
  emojiTargetInput = null;
}

function toggleEmojiPicker(triggerBtn, targetInput) {
  if (!emojiPicker.hidden && emojiTriggerBtn === triggerBtn) {
    closeEmojiPicker();
    return;
  }
  closeEmojiPicker();
  emojiTriggerBtn = triggerBtn;
  emojiTargetInput = targetInput;
  triggerBtn.setAttribute("aria-expanded", "true");
  emojiPicker.hidden = false;

  const rect = triggerBtn.getBoundingClientRect();
  const pickerW = Math.min(296, window.innerWidth - 24);
  const left = Math.max(12, Math.min(rect.left, window.innerWidth - pickerW - 12));
  const showAbove = rect.bottom + 250 > window.innerHeight;
  emojiPicker.style.left = `${left}px`;
  if (showAbove) {
    emojiPicker.style.top = "auto";
    emojiPicker.style.bottom = `${Math.max(12, window.innerHeight - rect.top + 8)}px`;
  } else {
    emojiPicker.style.bottom = "auto";
    emojiPicker.style.top = `${rect.bottom + 8}px`;
  }
}

composerEmojiBtn?.addEventListener("click", e => {
  e.stopPropagation();
  toggleEmojiPicker(composerEmojiBtn, postInput);
});
chatEmojiBtn?.addEventListener("click", e => {
  e.stopPropagation();
  toggleEmojiPicker(chatEmojiBtn, chatInput);
});

/* =========================================================
   @Mention Autocomplete
========================================================= */
function closeMentionPopup() {
  mentionPopup.hidden = true;
  mentionTargetInput = null;
  mentionMatchRange = null;
}

function handleMentionInput(inputEl) {
  const pos = inputEl.selectionStart ?? inputEl.value.length;
  const before = inputEl.value.slice(0, pos);
  const match = before.match(/(^|[^\w])@([a-zA-Z0-9_.-]{0,20})$/);
  if (!match) {
    closeMentionPopup();
    return;
  }

  const queryText = match[2].toLowerCase();
  if (!directoryUsersLoaded && currentUser) {
    loadUsersDirectory().then(loaded => {
      if (loaded && document.activeElement === inputEl && inputEl.isConnected) {
        handleMentionInput(inputEl);
      }
    });
  }
  const blocked = getBlockedSet();
  const candidates = [...userProfileCache.values()]
    .filter(p => p.uid !== currentUser?.uid && !blocked.has(p.uid))
    .filter(p => !queryText || (p.username || "").toLowerCase().includes(queryText))
    .slice(0, 6);

  if (!candidates.length) {
    closeMentionPopup();
    return;
  }

  mentionTargetInput = inputEl;
  mentionMatchRange = { start: pos - match[2].length - 1, end: pos };

  mentionPopup.innerHTML = "";
  candidates.forEach(p => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mention-option";
    btn.innerHTML = `<div class="avatar" style="width:24px;height:24px;font-size:11px;"></div><span>${safeText(p.username)}</span>`;
    setAvatarElement(btn.querySelector(".avatar"), p);
    btn.addEventListener("click", e => {
      e.stopPropagation();
      if (!mentionTargetInput || !mentionMatchRange) return;
      const handle = (p.username || "user").replace(/\s+/g, "");
      const v = mentionTargetInput.value;
      const nextVal =
        v.slice(0, mentionMatchRange.start) + `@${handle} ` + v.slice(mentionMatchRange.end);
      const maxLen = mentionTargetInput.maxLength;
      if (maxLen > 0 && nextVal.length > maxLen) {
        showToast(`Character limit (${maxLen}) reached.`, "info", 1800);
        closeMentionPopup();
        return;
      }
      mentionTargetInput.value = nextVal;
      const nextPos = mentionMatchRange.start + handle.length + 2;
      mentionTargetInput.focus();
      mentionTargetInput.setSelectionRange?.(nextPos, nextPos);
      mentionTargetInput.dispatchEvent(new Event("input", { bubbles: true }));
      closeMentionPopup();
    });
    mentionPopup.appendChild(btn);
  });

  const rect = inputEl.getBoundingClientRect();
  mentionPopup.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - 272))}px`;
  if (rect.bottom + 220 > window.innerHeight) {
    mentionPopup.style.top = "auto";
    mentionPopup.style.bottom = `${Math.max(12, window.innerHeight - rect.top + 6)}px`;
  } else {
    mentionPopup.style.bottom = "auto";
    mentionPopup.style.top = `${rect.bottom + 6}px`;
  }
  mentionPopup.hidden = false;
}

postInput?.addEventListener("input", () => handleMentionInput(postInput));
chatInput?.addEventListener("input", () => handleMentionInput(chatInput));

/* =========================================================
   Auth UI & Actions (Email, Signup, Reset, Google)
========================================================= */
function resetPasswordVisibility() {
  passwordInput.type = "password";
  togglePasswordBtn?.classList.remove("showing");
  togglePasswordBtn?.setAttribute("aria-label", "Show password");
}

function setAuthMessages(error = "", success = "") {
  if (authError) {
    authError.textContent = error;
    authError.hidden = !error;
  }
  if (authSuccess) {
    authSuccess.textContent = success;
    authSuccess.hidden = !success;
  }
}

function setLoginMode() {
  isSignupMode = false;
  authTitle.textContent = "Welcome back";
  authSubtitle.textContent = "Sign in to share updates, wins, and office stories.";
  switchText.textContent = "Don’t have an account?";
  switchAuthBtn.textContent = "Sign up";
  usernameField.hidden = true;
  forgotPasswordBtn.hidden = false;
  loginBtn.hidden = false;
  signupBtn.hidden = true;
  passwordInput.setAttribute("autocomplete", "current-password");
  resetPasswordVisibility();
  setAuthMessages();
}

function setSignupMode() {
  isSignupMode = true;
  authTitle.textContent = "Create your account";
  authSubtitle.textContent = "Join the Corporate Majdoor community.";
  switchText.textContent = "Already have an account?";
  switchAuthBtn.textContent = "Login";
  usernameField.hidden = false;
  forgotPasswordBtn.hidden = true;
  loginBtn.hidden = true;
  signupBtn.hidden = false;
  passwordInput.setAttribute("autocomplete", "new-password");
  resetPasswordVisibility();
  setAuthMessages();
}

switchAuthBtn?.addEventListener("click", () => {
  isSignupMode ? setLoginMode() : setSignupMode();
});
setLoginMode();

togglePasswordBtn?.addEventListener("click", () => {
  const showing = passwordInput.type === "text";
  passwordInput.type = showing ? "password" : "text";
  togglePasswordBtn.classList.toggle("showing", !showing);
  togglePasswordBtn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
});

forgotPasswordBtn?.addEventListener("click", async () => {
  setAuthMessages();
  const emailVal = emailInput.value.trim();
  if (!isValidEmail(emailVal)) {
    setAuthMessages("Enter your account email above first, then click Forgot password.");
    emailInput.focus();
    return;
  }
  forgotPasswordBtn.disabled = true;
  try {
    await sendPasswordResetEmail(auth, emailVal);
    setAuthMessages("", `Password reset link sent to ${emailVal}. Check your inbox.`);
  } catch (err) {
    setAuthMessages(mapAuthError(err));
  } finally {
    forgotPasswordBtn.disabled = false;
  }
});

googleSignInBtn?.addEventListener("click", async () => {
  setAuthMessages();
  googleSignInBtn.disabled = true;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const uRef = doc(db, "users", cred.user.uid);
    const existing = await getDoc(uRef);
    if (!existing.exists()) {
      const displayName = (cred.user.displayName || cred.user.email?.split("@")[0] || "Majdoor").slice(0, 32);
      const photoURL = cred.user.photoURL || "";
      await setDoc(uRef, {
        username: displayName,
        photoURL,
        coverURL: "",
        role: "",
        bio: "",
        statusText: "",
        bookmarks: [],
        following: [],
        blockedUsers: [],
        createdAt: serverTimestamp()
      });
      const cached = normalizeProfile(cred.user.uid, {
        username: displayName,
        photoURL,
        createdAt: new Date()
      });
      userProfileCache.set(cred.user.uid, cached);
      userCacheVersion++;
      if (currentUser?.uid === cred.user.uid) {
        syncCurrentUserUI(cached);
        if (viewedProfileUid === cred.user.uid) renderProfileView(cred.user.uid);
        renderFeed();
      }
    }
    showToast("Signed in with Google!", "success");
  } catch (err) {
    setAuthMessages(mapAuthError(err));
  } finally {
    googleSignInBtn.disabled = false;
  }
});

authForm?.addEventListener("submit", async e => {
  e.preventDefault();
  setAuthMessages();

  const emailVal = emailInput.value.trim();
  const passwordVal = passwordInput.value;
  const usernameVal = usernameInput.value.trim();

  if (!emailVal || !passwordVal) {
    setAuthMessages("Please enter both your email and password.");
    return;
  }
  if (!isValidEmail(emailVal)) {
    setAuthMessages("Please enter a valid email address.");
    emailInput.focus();
    return;
  }

  const activeBtn = isSignupMode ? signupBtn : loginBtn;
  const originalLabel = activeBtn.textContent;
  activeBtn.disabled = true;
  activeBtn.textContent = isSignupMode ? "Creating account…" : "Signing in…";

  try {
    if (isSignupMode) {
      if (!usernameVal) {
        setAuthMessages("Please choose a username.");
        usernameInput.focus();
        return;
      }
      if (passwordVal.length < 6) {
        setAuthMessages("Password must be at least 6 characters.");
        passwordInput.focus();
        return;
      }
      const cred = await createUserWithEmailAndPassword(auth, emailVal, passwordVal);
      const profileData = {
        username: usernameVal,
        photoURL: "",
        coverURL: "",
        role: "",
        bio: "",
        statusText: "",
        bookmarks: [],
        following: [],
        blockedUsers: [],
        createdAt: serverTimestamp()
      };
      await setDoc(doc(db, "users", cred.user.uid), profileData);
      const cached = {
        uid: cred.user.uid,
        username: usernameVal,
        photoURL: "",
        coverURL: "",
        role: "",
        bio: "",
        statusText: "",
        bookmarks: [],
        following: [],
        blockedUsers: [],
        createdAt: new Date()
      };
      userProfileCache.set(cred.user.uid, cached);
      if (currentUser?.uid === cred.user.uid) {
        syncCurrentUserUI(cached);
        if (viewedProfileUid === cred.user.uid) renderProfileView(cred.user.uid);
        renderFeed();
      }
      showToast("Welcome to Corporate Majdoor!", "success");
    } else {
      await signInWithEmailAndPassword(auth, emailVal, passwordVal);
    }
  } catch (err) {
    setAuthMessages(mapAuthError(err));
  } finally {
    activeBtn.disabled = false;
    activeBtn.textContent = originalLabel;
  }
});

async function handleLogout() {
  closeAllOverlays();
  try {
    await signOut(auth);
    showToast("Signed out", "info");
  } catch (err) {
    showToast(mapAuthError(err), "error");
  }
}

profileLogout?.addEventListener("click", handleLogout);
sheetLogoutBtn?.addEventListener("click", handleLogout);
settingsLogoutBtn?.addEventListener("click", handleLogout);

/* =========================================================
   Overlays, Navigation & Sheet Helpers
========================================================= */
function closePopovers(commitNotifsRead = true) {
  const notifWasOpen = notifications?.classList.contains("open");
  profileMenu?.classList.remove("open");
  notifications?.classList.remove("open");
  profileBtn?.setAttribute("aria-expanded", "false");
  notifBell?.setAttribute("aria-expanded", "false");
  closeEmojiPicker();
  closeMentionPopup();
  if (notifWasOpen && commitNotifsRead) {
    markNotificationsRead();
  }
}

function closeSheet(restore = true) {
  if (!profileSheet?.classList.contains("open")) return;
  profileSheet.classList.remove("open");
  sheetOverlay?.classList.remove("open");
  bottomProfileBtn?.setAttribute("aria-expanded", "false");
  if (restore) restoreFocus();
}

function closeModals(restore = true) {
  let closedAny = false;
  [
    editProfileModal,
    editPostModal,
    reportModal,
    settingsModal,
    meetingCalcModal,
    jargonModal,
    memeModal,
    connectionsModal,
    shortcutsModal
  ].forEach(m => {
    if (m && !m.hidden) {
      m.hidden = true;
      closedAny = true;
    }
  });
  if (!lightbox.hidden) {
    closeLightbox(false);
    closedAny = true;
  }
  if (!confirmModal.hidden || pendingConfirmResolve) {
    closeConfirm(false, false);
    closedAny = true;
  }
  if (closedAny && restore) restoreFocus();
}

function closeAllOverlays() {
  closePopovers(false);
  closeSheet(false);
  closeModals(false);
  lastFocusedEl = null;
}

function setActiveNav(view) {
  const isFeed = view === "feed";
  const isProfile = view === "profile";
  const isOwnProfile = isProfile && viewedProfileUid === currentUser?.uid;
  const isChat = Boolean(chatPanel?.classList.contains("open"));

  navFeedBtn?.classList.toggle("active", isFeed && !isChat);
  navProfileBtn?.classList.toggle("active", isOwnProfile && !isChat);
  navChatBtn?.classList.toggle("active", isChat);

  bottomFeedBtn?.classList.toggle("active", isFeed && !isChat);
  bottomChatBtn?.classList.toggle("active", isChat);
  bottomProfileBtn?.classList.toggle("active", isOwnProfile && !isChat);
}

function showFeedView() {
  closePopovers();
  closeSheet(false);
  profilePage.style.display = "none";
  postSection.style.display = "block";
  feedToolbar.style.display = "flex";
  feed.style.display = "flex";
  viewedProfileUid = null;
  lastProfileMediaKey = "";
  clearProfileCommentListeners();
  clearSavedCommentListeners();
  updateWeekendMeter();
  renderDailyMoodBar();
  renderFeed();
  setActiveNav("feed");
}

function openProfile(uid, initialTab = "posts") {
  if (!currentUser || !uid) return;
  closePopovers();
  closeSheet(false);
  closeModals(false);
  if (chatPanel?.classList.contains("open")) {
    toggleChat(false);
  }
  clearFeedCommentListeners();
  postSection.style.display = "none";
  feedToolbar.style.display = "none";
  feed.style.display = "none";
  feedLoadMoreWrap.hidden = true;
  weekendMeter.hidden = true;
  leaderboardCard.hidden = true;
  if (dailyMoodCard) dailyMoodCard.hidden = true;
  leaderboardToggleBtn?.setAttribute("aria-expanded", "false");
  if (leaderboardChipBtn) leaderboardChipBtn.hidden = true;
  profilePage.style.display = "block";

  const sameUser = viewedProfileUid === uid;
  viewedProfileUid = uid;
  activeProfileTab = uid === currentUser.uid ? initialTab : initialTab === "saved" ? "posts" : initialTab;
  if (!sameUser) {
    lastProfileMediaKey = "";
    clearProfileCommentListeners();
    clearSavedCommentListeners();
  }
  setActiveNav("profile");
  renderProfileView(uid);
  if (!sameUser) {
    window.scrollTo({ top: 0, behavior: getScrollBehavior() });
  }
}

function toggleChat(forceOpen = null) {
  if (!chatPanel || !currentUser) return;
  const shouldOpen = forceOpen === null ? !chatPanel.classList.contains("open") : forceOpen;
  chatPanel.classList.toggle("open", shouldOpen);
  if (shouldOpen) {
    closePopovers();
    closeSheet(false);
    if (chatMode === "global") {
      markChatRead();
    } else if (activeDmPartnerUid) {
      openDmWith(activeDmPartnerUid);
    }
    setTimeout(() => {
      if (chatPanel.classList.contains("open") && !chatList.hidden) {
        chatList.scrollTop = chatList.scrollHeight;
        chatInput?.focus();
      }
    }, 120);
  } else {
    unsubChatDm?.();
    unsubChatDm = null;
  }
  setActiveNav(profilePage.style.display === "block" ? "profile" : "feed");
}

profileBtn?.addEventListener("click", e => {
  e.stopPropagation();
  const willOpen = !profileMenu.classList.contains("open");
  closePopovers();
  profileMenu.classList.toggle("open", willOpen);
  profileBtn.setAttribute("aria-expanded", String(willOpen));
});

function toggleNotifications() {
  const willOpen = !notifications.classList.contains("open");
  if (willOpen) {
    closePopovers(false);
    notifications.classList.add("open");
    notifBell?.setAttribute("aria-expanded", "true");
    renderNotifications();
  } else {
    closePopovers(true);
  }
}

notifBell?.addEventListener("click", e => {
  e.stopPropagation();
  toggleNotifications();
});
bottomNotifBtn?.addEventListener("click", e => {
  e.stopPropagation();
  toggleNotifications();
});
closeNotifBtn?.addEventListener("click", () => closePopovers(true));
markAllReadBtn?.addEventListener("click", () => {
  markNotificationsRead();
  showToast("Notifications marked as read", "info", 2000);
});

brandHomeBtn?.addEventListener("click", () => {
  if (currentUser) showFeedView();
});
navFeedBtn?.addEventListener("click", showFeedView);
bottomFeedBtn?.addEventListener("click", showFeedView);
navChatBtn?.addEventListener("click", () => toggleChat());
bottomChatBtn?.addEventListener("click", () => toggleChat());
closeChatBtn?.addEventListener("click", () => toggleChat(false));
navProfileBtn?.addEventListener("click", () => openProfile(currentUser?.uid));
backToFeedBtn?.addEventListener("click", showFeedView);

menuProfileBtn?.addEventListener("click", () => openProfile(currentUser?.uid));
menuSavedBtn?.addEventListener("click", () => openProfile(currentUser?.uid, "saved"));
sheetProfileBtn?.addEventListener("click", () => openProfile(currentUser?.uid));
sheetSavedBtn?.addEventListener("click", () => openProfile(currentUser?.uid, "saved"));

function renderBlockedUsersSettings() {
  if (!blockedUsersList) return;
  const blocked = getBlockedSet();
  blockedUsersList.innerHTML = "";
  if (!blocked.size) {
    blockedUsersList.innerHTML = `<span style="font-size:12.5px;color:var(--text-muted);">No blocked users</span>`;
    return;
  }
  blocked.forEach(uid => {
    const p = userProfileCache.get(uid) || { username: "User" };
    const row = document.createElement("div");
    row.className = "blocked-item";
    row.innerHTML = `<span>${safeText(p.username)}</span><button type="button" class="btn btn-secondary btn-xs">Unblock</button>`;
    if (!userProfileCache.has(uid)) {
      getUserProfile(uid).then(loaded => {
        if (row.isConnected) row.querySelector("span").textContent = loaded.username;
      });
    }
    row.querySelector("button").addEventListener("click", () => toggleBlockUser(uid));
    blockedUsersList.appendChild(row);
  });
}

function openSettingsModal() {
  closePopovers();
  closeSheet(false);
  saveFocus();
  settingsAccountEmail.textContent = currentUser?.email || "Signed in";
  updateWeekendMeter();
  renderBlockedUsersSettings();
  settingsModal.hidden = false;
  closeSettingsModalBtn?.focus();
}

menuSettingsBtn?.addEventListener("click", openSettingsModal);
sheetSettingsBtn?.addEventListener("click", openSettingsModal);
closeSettingsModalBtn?.addEventListener("click", () => {
  settingsModal.hidden = true;
  restoreFocus();
});
settingsModal?.addEventListener("click", e => {
  if (e.target === settingsModal) {
    settingsModal.hidden = true;
    restoreFocus();
  }
});
settingsEditProfileBtn?.addEventListener("click", () => {
  settingsModal.hidden = true;
  openEditProfileModal();
});

bottomProfileBtn?.addEventListener("click", () => {
  closePopovers();
  saveFocus();
  profileSheet.classList.add("open");
  sheetOverlay.classList.add("open");
  bottomProfileBtn.setAttribute("aria-expanded", "true");
  sheetProfileBtn?.focus();
});
sheetOverlay?.addEventListener("click", () => closeSheet());

addPostBtn?.addEventListener("click", () => {
  showFeedView();
  postSection.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
  setTimeout(() => postInput?.focus(), 220);
});

window.addEventListener("resize", () => {
  if (window.innerWidth > 720 && profileSheet?.classList.contains("open")) {
    closeSheet(false);
  }
  closeEmojiPicker();
  closeMentionPopup();
});

/* iPhone / mobile virtual keyboard viewport sync */
function syncVisualViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const h = Math.round(vv.height);
  const top = Math.max(0, Math.round(vv.offsetTop));
  document.documentElement.style.setProperty("--vvh", `${h}px`);
  document.documentElement.style.setProperty("--vv-top", `${top}px`);
  const keyboardLikelyOpen = window.innerHeight - h > 140 && window.innerWidth <= 720;
  document.body.classList.toggle("kb-open", keyboardLikelyOpen);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncVisualViewport);
  window.visualViewport.addEventListener("scroll", syncVisualViewport);
  syncVisualViewport();
}

/* Touch drag-to-close on mobile account bottom sheet */
let sheetDragStartY = null;
let sheetDragDeltaY = 0;
profileSheet?.addEventListener(
  "touchstart",
  e => {
    if (!profileSheet.classList.contains("open") || e.touches.length !== 1) return;
    if (profileSheet.scrollTop > 0) return;
    sheetDragStartY = e.touches[0].clientY;
    sheetDragDeltaY = 0;
  },
  { passive: true }
);
profileSheet?.addEventListener(
  "touchmove",
  e => {
    if (sheetDragStartY === null) return;
    const dy = e.touches[0].clientY - sheetDragStartY;
    if (dy <= 0) {
      sheetDragDeltaY = 0;
      profileSheet.style.transform = "";
      return;
    }
    sheetDragDeltaY = dy;
    profileSheet.style.transition = "none";
    profileSheet.style.transform = `translateY(${dy}px)`;
  },
  { passive: true }
);
const finishSheetDrag = () => {
  if (sheetDragStartY === null) return;
  const pulled = sheetDragDeltaY;
  sheetDragStartY = null;
  sheetDragDeltaY = 0;
  profileSheet.style.transition = "";
  profileSheet.style.transform = "";
  if (pulled > 80) closeSheet();
};
profileSheet?.addEventListener("touchend", finishSheetDrag, { passive: true });
profileSheet?.addEventListener("touchcancel", finishSheetDrag, { passive: true });

window.addEventListener(
  "scroll",
  e => {
    const target = e.target;
    if (
      target instanceof Node &&
      (emojiPicker?.contains(target) || mentionPopup?.contains(target))
    ) {
      return;
    }
    closeEmojiPicker();
    closeMentionPopup();
  },
  true
);

document.addEventListener("click", e => {
  if (
    notifications?.classList.contains("open") &&
    !notifications.contains(e.target) &&
    !notifBell?.contains(e.target) &&
    !bottomNotifBtn?.contains(e.target)
  ) {
    closePopovers(true);
  }
  if (
    profileMenu?.classList.contains("open") &&
    !profileMenu.contains(e.target) &&
    !profileBtn?.contains(e.target)
  ) {
    profileMenu.classList.remove("open");
    profileBtn?.setAttribute("aria-expanded", "false");
  }
  if (
    !emojiPicker.hidden &&
    !emojiPicker.contains(e.target) &&
    e.target !== emojiTriggerBtn &&
    !emojiTriggerBtn?.contains(e.target)
  ) {
    closeEmojiPicker();
  }
  if (!mentionPopup.hidden && !mentionPopup.contains(e.target) && e.target !== mentionTargetInput) {
    closeMentionPopup();
  }
});

document.addEventListener("keydown", e => {
  if (!lightbox.hidden && e.key === "ArrowLeft") return stepLightbox(-1);
  if (!lightbox.hidden && e.key === "ArrowRight") return stepLightbox(1);

  if (e.key === "Tab") {
    const trap = getActiveTrapContainer();
    if (trap) {
      const items = getFocusableElements(trap);
      if (items.length) {
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    return;
  }

  if (e.key === "Escape") {
    if (!emojiPicker.hidden) return closeEmojiPicker();
    if (!mentionPopup.hidden) return closeMentionPopup();
    if (!lightbox.hidden) return closeLightbox();
    if (!confirmModal.hidden) return closeConfirm(false);
    const modals = [
      editPostModal,
      reportModal,
      editProfileModal,
      settingsModal,
      meetingCalcModal,
      jargonModal,
      memeModal,
      connectionsModal,
      shortcutsModal
    ];
    for (const m of modals) {
      if (m && !m.hidden) {
        m.hidden = true;
        return restoreFocus();
      }
    }
    if (profileSheet?.classList.contains("open")) return closeSheet();
    if (chatPanel?.classList.contains("open")) return toggleChat(false);
    closePopovers(true);
    return;
  }

  // Feed & app keyboard shortcuts (only when signed in, no modal open, not typing)
  if (!currentUser || e.ctrlKey || e.metaKey || e.altKey || getActiveTrapContainer()) return;
  const tag = (document.activeElement?.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || document.activeElement?.isContentEditable) {
    return;
  }

  if (e.key === "?") {
    e.preventDefault();
    openShortcutsModal();
  } else if (e.key === "/") {
    e.preventDefault();
    showFeedView();
    feedSearchInput?.focus();
  } else if (e.key === "n") {
    e.preventDefault();
    showFeedView();
    postInput?.focus();
  } else if (e.key === "c") {
    e.preventDefault();
    toggleChat();
  } else if (e.key === "j" && profilePage.style.display !== "block") {
    e.preventDefault();
    moveKbFocus(1);
  } else if (e.key === "k" && profilePage.style.display !== "block") {
    e.preventDefault();
    moveKbFocus(-1);
  } else if (e.key === "l" && kbFocusedPostId && profilePage.style.display !== "block") {
    const focusedCard = feed.querySelector(`[data-post-id="${CSS.escape(kbFocusedPostId)}"]`);
    focusedCard?.querySelector(".likeBtn")?.click();
  }
});

/* =========================================================
   User Profile Cache, Follow, Bookmark & Block Helpers
========================================================= */
function normalizeProfile(uid, data = {}, includePrivate = false) {
  const base = {
    uid,
    username: data.username || "User",
    photoURL: data.photoURL || "",
    coverURL: data.coverURL || "",
    role: data.role || "",
    bio: data.bio || "",
    statusText: data.statusText || "",
    pinnedPostId: data.pinnedPostId || "",
    createdAt: data.createdAt || null
  };
  if (includePrivate || uid === currentUser?.uid) {
    base.bookmarks = Array.isArray(data.bookmarks) ? data.bookmarks : [];
    base.following = Array.isArray(data.following) ? data.following : [];
    base.blockedUsers = Array.isArray(data.blockedUsers) ? data.blockedUsers : [];
  } else {
    base.following = Array.isArray(data.following) ? data.following : [];
  }
  return base;
}

function cacheProfile(uid, profile) {
  const prev = userProfileCache.get(uid);
  if (!prev || prev.username !== profile.username) {
    userCacheVersion++;
  }
  userProfileCache.set(uid, profile);
}

function getBlockedSet() {
  return new Set(currentProfile?.blockedUsers || []);
}

function getFollowingSet() {
  return new Set(currentProfile?.following || []);
}

function getBookmarksSet() {
  return new Set(currentProfile?.bookmarks || []);
}

async function getUserProfile(uid, forceRefresh = false) {
  if (!uid) return normalizeProfile("");
  if (!forceRefresh && userProfileCache.has(uid)) {
    return userProfileCache.get(uid);
  }
  if (!forceRefresh && userPromiseCache.has(uid)) {
    return userPromiseCache.get(uid);
  }

  const p = getDoc(doc(db, "users", uid))
    .then(snap => {
      const profile = normalizeProfile(uid, snap.exists() ? snap.data() : {}, uid === currentUser?.uid);
      cacheProfile(uid, profile);
      return profile;
    })
    .catch(() => userProfileCache.get(uid) || normalizeProfile(uid))
    .finally(() => {
      userPromiseCache.delete(uid);
    });

  userPromiseCache.set(uid, p);
  return p;
}

async function loadUsersDirectory() {
  if (directoryUsersLoaded) return true;
  if (!currentUser) return false;
  const token = authStateToken;
  const uid = currentUser.uid;
  try {
    const snap = await getDocs(collection(db, "users"));
    if (token !== authStateToken || currentUser?.uid !== uid) return false;
    snap.docs.forEach(d => {
      cacheProfile(d.id, normalizeProfile(d.id, d.data(), d.id === uid));
    });
    directoryUsersLoaded = true;
    return true;
  } catch {
    // Graceful fallback: cached authors from posts/chats remain available.
    return false;
  }
}

function syncCurrentUserUI(profile) {
  currentProfile = profile;
  setAvatarElement(headerAvatar, profile);
  setAvatarElement(menuAvatar, profile);
  setAvatarElement(bottomAvatar, profile);
  setAvatarElement(composerAvatar, profile);
  menuUsername.textContent = profile.username || "User";
  menuEmail.textContent = currentUser?.email || "Member";

  if (composerStatusHint) {
    if (profile.statusText) {
      composerStatusHint.textContent = `Status: ${profile.statusText}`;
      composerStatusHint.hidden = false;
    } else {
      composerStatusHint.hidden = true;
    }
  }
}

async function toggleBookmark(postId) {
  if (!currentUser || !postId) return;
  const uid = currentUser.uid;
  const prevProfile = currentProfile;
  const saved = getBookmarksSet().has(postId);
  const next = new Set(prevProfile?.bookmarks || []);
  saved ? next.delete(postId) : next.add(postId);
  const updated = { ...prevProfile, bookmarks: [...next] };
  userProfileCache.set(uid, updated);
  syncCurrentUserUI(updated);
  renderFeed();
  if (viewedProfileUid === uid) renderProfileTabs(uid);

  try {
    await setDoc(
      doc(db, "users", uid),
      { bookmarks: saved ? arrayRemove(postId) : arrayUnion(postId) },
      { merge: true }
    );
    showToast(saved ? "Removed from Saved" : "Post saved!", "success", 1800);
  } catch (err) {
    if (currentUser?.uid === uid && prevProfile) {
      userProfileCache.set(uid, prevProfile);
      syncCurrentUserUI(prevProfile);
      renderFeed();
      if (viewedProfileUid === uid) renderProfileTabs(uid);
    }
    showToast(`Couldn't update bookmark: ${err?.message || "Try again"}`, "error");
  }
}

async function toggleFollowUser(targetUid) {
  if (!currentUser || !targetUid || targetUid === currentUser.uid) return;
  const uid = currentUser.uid;
  const prevProfile = currentProfile;
  const isFollowing = getFollowingSet().has(targetUid);
  const next = new Set(prevProfile?.following || []);
  isFollowing ? next.delete(targetUid) : next.add(targetUid);
  const updated = { ...prevProfile, following: [...next] };
  userProfileCache.set(uid, updated);
  syncCurrentUserUI(updated);
  if (viewedProfileUid === targetUid) {
    followUserBtn.textContent = isFollowing ? "Follow" : "Following";
    followUserBtn.className = `btn btn-sm ${isFollowing ? "btn-primary" : "btn-secondary"}`;
  }

  try {
    await setDoc(
      doc(db, "users", uid),
      { following: isFollowing ? arrayRemove(targetUid) : arrayUnion(targetUid) },
      { merge: true }
    );
    if (!isFollowing) {
      tryCreateNotification(targetUid, `${currentProfile?.username || "Someone"} started following you`);
    }
    showToast(isFollowing ? "Unfollowed user" : "Following!", "success", 1800);
  } catch (err) {
    if (currentUser?.uid === uid && prevProfile) {
      userProfileCache.set(uid, prevProfile);
      syncCurrentUserUI(prevProfile);
      if (viewedProfileUid === targetUid) {
        followUserBtn.textContent = isFollowing ? "Following" : "Follow";
        followUserBtn.className = `btn btn-sm ${isFollowing ? "btn-secondary" : "btn-primary"}`;
      }
    }
    showToast(`Couldn't update follow: ${err?.message || "Try again"}`, "error");
  }
}

function applyBlockFilterToRenderedComments() {
  const blocked = getBlockedSet();
  document.querySelectorAll(".comment-item[data-comment-uid]").forEach(el => {
    el.hidden = blocked.has(el.dataset.commentUid);
  });
}

async function toggleBlockUser(targetUid) {
  if (!currentUser || !targetUid || targetUid === currentUser.uid) return;
  const uid = currentUser.uid;
  const isBlocked = getBlockedSet().has(targetUid);
  if (!isBlocked) {
    const ok = await askConfirm(
      "You will no longer see posts, comments, or messages from this user.",
      "Block user?",
      "Block"
    );
    if (!ok || currentUser?.uid !== uid) return;
  }

  const prevProfile = currentProfile;
  const next = new Set(prevProfile?.blockedUsers || []);
  isBlocked ? next.delete(targetUid) : next.add(targetUid);
  const updated = { ...prevProfile, blockedUsers: [...next] };
  userProfileCache.set(uid, updated);
  syncCurrentUserUI(updated);

  try {
    await setDoc(
      doc(db, "users", uid),
      { blockedUsers: isBlocked ? arrayRemove(targetUid) : arrayUnion(targetUid) },
      { merge: true }
    );
    showToast(isBlocked ? "User unblocked" : "User blocked", "info");
    renderBlockedUsersSettings();
    applyBlockFilterToRenderedComments();
    if (!isBlocked && activeDmPartnerUid === targetUid) {
      unsubChatDm?.();
      unsubChatDm = null;
      activeDmPartnerUid = null;
    }
    if (!isBlocked && viewedProfileUid === targetUid) {
      showFeedView();
    } else if (viewedProfileUid === targetUid) {
      blockUserBtn.textContent = "Block";
    }
    renderFeed();
    renderActiveChatMessages();
    if (!leaderboardCard.hidden) renderLeaderboard();
  } catch (err) {
    if (currentUser?.uid === uid && prevProfile) {
      userProfileCache.set(uid, prevProfile);
      syncCurrentUserUI(prevProfile);
    }
    showToast(`Couldn't update block list: ${err?.message || "Try again"}`, "error");
  }
}

/* =========================================================
   Post Composer (Multi-Image, Video, Tags, Anonymous, Poll)
========================================================= */
function resetPollBuilder() {
  pollBuilderOpen = false;
  pollBuilder.hidden = true;
  togglePollBtn?.setAttribute("aria-expanded", "false");
  pollQuestionInput.value = "";
  pollOptionsContainer.innerHTML = "";
  addPollOptionInput("Option 1");
  addPollOptionInput("Option 2");
}

function addPollOptionInput(placeholderText = "") {
  const count = pollOptionsContainer.children.length;
  if (count >= 4) return;
  const row = document.createElement("div");
  row.className = "poll-option-input-row";
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 80;
  input.placeholder = placeholderText || `Option ${count + 1}`;
  input.addEventListener("input", updateComposerState);
  row.appendChild(input);

  if (count >= 2) {
    const rm = document.createElement("button");
    rm.type = "button";
    rm.className = "icon-btn icon-btn-sm";
    rm.setAttribute("aria-label", "Remove option");
    rm.textContent = "✕";
    rm.addEventListener("click", () => {
      row.remove();
      addPollOptionBtn.hidden = pollOptionsContainer.children.length >= 4;
      updateComposerState();
    });
    row.appendChild(rm);
  }
  pollOptionsContainer.appendChild(row);
  addPollOptionBtn.hidden = pollOptionsContainer.children.length >= 4;
}

resetPollBuilder();

togglePollBtn?.addEventListener("click", () => {
  if (isPosting) return;
  pollBuilderOpen = !pollBuilderOpen;
  pollBuilder.hidden = !pollBuilderOpen;
  togglePollBtn.setAttribute("aria-expanded", String(pollBuilderOpen));
  if (pollBuilderOpen) pollQuestionInput.focus();
  updateComposerState();
});
removePollBtn?.addEventListener("click", () => {
  resetPollBuilder();
  updateComposerState();
});
addPollOptionBtn?.addEventListener("click", () => addPollOptionInput());
pollQuestionInput?.addEventListener("input", updateComposerState);

composerTags?.querySelectorAll(".tag-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    if (isPosting) return;
    const tag = chip.dataset.tag || "";
    selectedComposerTag = selectedComposerTag === tag ? "" : tag;
    composerTags.querySelectorAll(".tag-chip").forEach(c => {
      c.classList.toggle("active", c.dataset.tag === selectedComposerTag);
    });
  });
});

anonToggleBtn?.addEventListener("click", () => {
  if (isPosting) return;
  isAnonymousPost = !isAnonymousPost;
  anonToggleBtn.classList.toggle("active", isAnonymousPost);
  anonToggleBtn.setAttribute("aria-pressed", String(isAnonymousPost));
  postInput.placeholder = isAnonymousPost
    ? "Vent anonymously as Anonymous Majdoor…"
    : "What’s happening at work today? Try @mentions or #tags";
});

function getComposerPollPayload() {
  if (!pollBuilderOpen) return null;
  const question = pollQuestionInput.value.trim();
  const rawOptions = Array.from(pollOptionsContainer.querySelectorAll("input"))
    .map(i => i.value.trim())
    .filter(Boolean);
  if (!question || rawOptions.length < 2) return null;
  const uniqueCheck = new Set(rawOptions.map(o => o.toLowerCase()));
  if (uniqueCheck.size !== rawOptions.length) return { error: "duplicate" };
  return {
    question,
    options: rawOptions.map(text => ({ text, votes: [] }))
  };
}

function setComposerBusy(busy) {
  isPosting = busy;
  postInput.disabled = busy;
  postImageInput.disabled = busy;
  postVideoInput.disabled = busy;
  removeMediaBtn.disabled = busy;
  togglePollBtn.disabled = busy;
  anonToggleBtn.disabled = busy;
  pollQuestionInput.disabled = busy;
  addPollOptionBtn.disabled = busy;
  removePollBtn.disabled = busy;
  pollOptionsContainer.querySelectorAll("input, button").forEach(el => {
    el.disabled = busy;
  });
  attachImageLabel?.classList.toggle("disabled", busy);
  attachVideoLabel?.classList.toggle("disabled", busy);
  attachImageLabel?.setAttribute("tabindex", busy ? "-1" : "0");
  attachVideoLabel?.setAttribute("tabindex", busy ? "-1" : "0");
  updateComposerState();
}

function updateComposerState() {
  const len = postInput.value.length;
  charCounter.textContent = `${len}/500`;
  charCounter.classList.toggle("near-limit", len >= 420 && len < 500);
  charCounter.classList.toggle("at-limit", len >= 500);

  postInput.style.height = "auto";
  postInput.style.height = `${Math.min(postInput.scrollHeight, 220)}px`;

  const pollVal = getComposerPollPayload();
  const hasContent =
    postInput.value.trim().length > 0 ||
    selectedImages.length > 0 ||
    Boolean(selectedVideo) ||
    Boolean(selectedVoiceNote) ||
    Boolean(pollVal && !pollVal.error);

  postBtn.disabled = isPosting || !hasContent;
}

function renderComposerImagesPreview() {
  postImagesPreviewGrid.innerHTML = "";
  if (!selectedImages.length) {
    postImagesPreviewGrid.hidden = true;
    return;
  }
  postImagesPreviewGrid.hidden = false;
  selectedImages.forEach((item, idx) => {
    const thumb = document.createElement("div");
    thumb.className = "preview-thumb";
    thumb.innerHTML = `<img src="${item.objectUrl}" alt="Selected photo ${idx + 1}" /><button type="button" class="preview-thumb-remove" aria-label="Remove photo">✕</button>`;
    thumb.querySelector("button").addEventListener("click", () => {
      if (isPosting) return;
      URL.revokeObjectURL(item.objectUrl);
      selectedImages.splice(idx, 1);
      renderComposerImagesPreview();
      if (!selectedImages.length && !selectedVideo) mediaPreview.hidden = true;
      updateComposerState();
    });
    postImagesPreviewGrid.appendChild(thumb);
  });
}

function clearMediaSelection() {
  mediaSelectionToken++;
  selectedImages.forEach(item => URL.revokeObjectURL(item.objectUrl));
  selectedImages = [];
  if (selectedVideo?.objectUrl) URL.revokeObjectURL(selectedVideo.objectUrl);
  selectedVideo = null;
  postImageInput.value = "";
  postVideoInput.value = "";
  postImagesPreviewGrid.innerHTML = "";
  postImagesPreviewGrid.hidden = true;
  postVideoPreview.hidden = true;
  postVideoPreview.src = "";
  postVideoName.textContent = "";
  mediaPreview.hidden = true;
  updateComposerState();
}

postImageInput?.addEventListener("change", async () => {
  const files = Array.from(postImageInput.files || []);
  postImageInput.value = "";
  if (!files.length || isPosting || !currentUser) return;

  if (selectedVideo) {
    mediaSelectionToken++;
    URL.revokeObjectURL(selectedVideo.objectUrl);
    selectedVideo = null;
    postVideoPreview.hidden = true;
    postVideoPreview.src = "";
    postVideoName.textContent = "";
  }

  const token = mediaSelectionToken;
  const uid = currentUser.uid;
  let compressedAny = false;

  for (const rawFile of files) {
    if (token !== mediaSelectionToken || isPosting || currentUser?.uid !== uid) return;
    if (selectedImages.length >= MAX_POST_IMAGES) {
      showToast(`Maximum ${MAX_POST_IMAGES} photos per post.`, "info");
      break;
    }
    if (!rawFile.type || !rawFile.type.startsWith("image/")) {
      showToast("Only image files are allowed.", "error");
      continue;
    }
    if (rawFile.size > 15 * 1024 * 1024) {
      showToast("Each image must be 15 MB or smaller.", "error");
      continue;
    }
    const processed = await compressImage(rawFile);
    if (token !== mediaSelectionToken || isPosting || currentUser?.uid !== uid) return;
    if (selectedImages.length >= MAX_POST_IMAGES) {
      showToast(`Maximum ${MAX_POST_IMAGES} photos per post.`, "info");
      break;
    }
    if (processed.size < rawFile.size) compressedAny = true;
    selectedImages.push({ file: processed, objectUrl: URL.createObjectURL(processed) });
  }

  if (token === mediaSelectionToken && selectedImages.length) {
    mediaPreview.hidden = false;
    renderComposerImagesPreview();
    if (compressedAny) showToast("Photos compressed for faster upload", "info", 1800);
  }
  updateComposerState();
});

postVideoInput?.addEventListener("change", () => {
  const file = postVideoInput.files?.[0];
  postVideoInput.value = "";
  if (!file || isPosting) return;

  if (!file.type || !file.type.startsWith("video/")) {
    showToast("Please choose a valid video file.", "error");
    return;
  }
  if (file.size > 50 * 1024 * 1024) {
    showToast("Video must be 50 MB or smaller.", "error");
    return;
  }

  clearMediaSelection();
  selectedVideo = { file, objectUrl: URL.createObjectURL(file) };
  mediaPreview.hidden = false;
  postVideoPreview.src = selectedVideo.objectUrl;
  postVideoPreview.hidden = false;
  postVideoName.textContent = file.name;
  updateComposerState();
});

function bindLabelKeyboardTrigger(labelEl, inputEl) {
  labelEl?.addEventListener("keydown", e => {
    if (isPosting) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      inputEl?.click();
    }
  });
}
bindLabelKeyboardTrigger(attachImageLabel, postImageInput);
bindLabelKeyboardTrigger(attachVideoLabel, postVideoInput);

postInput?.addEventListener("input", updateComposerState);
postInput?.addEventListener("keydown", e => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !postBtn.disabled && !isPosting) {
    postBtn.click();
  }
});
removeMediaBtn?.addEventListener("click", () => {
  if (!isPosting) clearMediaSelection();
});

postBtn?.addEventListener("click", async () => {
  if (!currentUser || isPosting) return;
  const text = postInput.value.trim();
  const pollPayload = getComposerPollPayload();
  if (pollBuilderOpen && pollPayload?.error === "duplicate") {
    showToast("Poll options must be unique.", "error");
    return;
  }
  if (pollBuilderOpen && !pollPayload) {
    showToast("Enter a poll question and at least 2 options.", "error");
    return;
  }
  if (!text && !selectedImages.length && !selectedVideo && !selectedVoiceNote && !pollPayload) return;

  const uid = currentUser.uid;
  const token = authStateToken;
  const imagesToUpload = [...selectedImages];
  const videoToUpload = selectedVideo;
  const voiceToUpload = selectedVoiceNote;

  setComposerBusy(true);
  postBtn.textContent = imagesToUpload.length || videoToUpload || voiceToUpload ? "Uploading…" : "Posting…";

  const uploadedRefs = [];
  try {
    let videoURL = "";
    let audioURL = "";
    let audioDuration = 0;
    const imageURLs = [];

    if (imagesToUpload.length) {
      for (const item of imagesToUpload) {
        if (token !== authStateToken || currentUser?.uid !== uid) {
          throw new Error("Session changed while uploading.");
        }
        const safeName = item.file.name.replace(/[^\w.\-]/g, "_");
        const storagePath = `posts/${uid}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeName}`;
        const fileRef = ref(storage, storagePath);
        await uploadBytes(fileRef, item.file);
        uploadedRefs.push(fileRef);
        imageURLs.push(await getDownloadURL(fileRef));
      }
    } else if (videoToUpload) {
      const safeName = videoToUpload.file.name.replace(/[^\w.\-]/g, "_");
      const storagePath = `posts/${uid}/${Date.now()}-${safeName}`;
      const fileRef = ref(storage, storagePath);
      await uploadBytes(fileRef, videoToUpload.file);
      uploadedRefs.push(fileRef);
      videoURL = await getDownloadURL(fileRef);
    }

    if (voiceToUpload) {
      if (token !== authStateToken || currentUser?.uid !== uid) {
        throw new Error("Session changed while uploading.");
      }
      const safeVoiceName = voiceToUpload.file.name.replace(/[^\w.\-]/g, "_");
      const audioRef = ref(storage, `audio/${uid}/${Date.now()}-${safeVoiceName}`);
      await uploadBytes(audioRef, voiceToUpload.blob);
      uploadedRefs.push(audioRef);
      audioURL = await getDownloadURL(audioRef);
      audioDuration = voiceToUpload.durationSec || 0;
    }

    if (token !== authStateToken || currentUser?.uid !== uid) {
      throw new Error("Session changed before publishing.");
    }

    const postRef = await addDoc(collection(db, "posts"), {
      text,
      uid,
      createdAt: serverTimestamp(),
      likedBy: [],
      reactions: {},
      imageURL: imageURLs[0] || "",
      imageURLs,
      videoURL,
      audioURL,
      audioDuration,
      tag: selectedComposerTag || "",
      isAnonymous: isAnonymousPost,
      poll: pollPayload || null
    });

    if (text && !isAnonymousPost) {
      const mentioned = extractMentionedUids(text);
      const actor = currentProfile?.username || "Someone";
      mentioned.forEach(targetUid => {
        tryCreateNotification(targetUid, `${actor} mentioned you in a post`, postRef.id);
      });
    }

    postInput.value = "";
    selectedComposerTag = "";
    composerTags?.querySelectorAll(".tag-chip").forEach(c => c.classList.remove("active"));
    isAnonymousPost = false;
    anonToggleBtn?.classList.remove("active");
    anonToggleBtn?.setAttribute("aria-pressed", "false");
    postInput.placeholder = "What’s happening at work today? Paste screenshots, @mention, or #tag";
    resetPollBuilder();
    clearMediaSelection();
    clearVoiceNote();
    clearComposerDraft();
    closeMentionPopup();
    closeEmojiPicker();
    showToast("Post published!", "success");
  } catch (err) {
    uploadedRefs.forEach(r => deleteObject(r).catch(() => {}));
    if (token === authStateToken) {
      showToast(`Failed to post: ${err?.message || "Try again"}`, "error", 4200);
    }
  } finally {
    postBtn.textContent = "Post";
    setComposerBusy(false);
  }
});

/* =========================================================
   Notifications (Clock-skew safe)
========================================================= */
function getLastReadNotifMs() {
  if (!currentUser) return 0;
  return Number(localStorage.getItem(`notifLastRead_${currentUser.uid}`) || 0);
}

function getSeenNotifIds() {
  if (!currentUser) return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(`notifSeenIds_${currentUser.uid}`) || "[]"));
  } catch {
    return new Set();
  }
}

function isNotifUnread(item, lastRead, seenIds) {
  const ms = tsToMillis(item.createdAt);
  if (!ms) return !seenIds.has(item.id);
  return ms > lastRead && !seenIds.has(item.id);
}

function updateNotifBadge() {
  const lastRead = getLastReadNotifMs();
  const seenIds = getSeenNotifIds();
  const unreadCount = notifItems.filter(n => isNotifUnread(n, lastRead, seenIds)).length;
  const label = unreadCount > 9 ? "9+" : String(unreadCount);

  [notifBadge, bottomNotifBadge].forEach(badge => {
    if (!badge) return;
    badge.hidden = unreadCount === 0;
    badge.textContent = label;
  });
}

function markNotificationsRead() {
  if (!currentUser) return;
  const newestServerMs = notifItems.reduce((max, n) => Math.max(max, tsToMillis(n.createdAt)), 0);
  const prev = getLastReadNotifMs();
  if (newestServerMs > prev) {
    localStorage.setItem(`notifLastRead_${currentUser.uid}`, String(newestServerMs));
  }
  const seen = getSeenNotifIds();
  notifItems.forEach(n => seen.add(n.id));
  localStorage.setItem(`notifSeenIds_${currentUser.uid}`, JSON.stringify(Array.from(seen).slice(-200)));
  updateNotifBadge();
  renderNotifications();
}

function renderNotifications() {
  if (!notificationList) return;
  notificationList.innerHTML = "";

  if (!notifItems.length) {
    notificationList.innerHTML = `<div class="notification empty">You’re all caught up!</div>`;
    return;
  }

  const lastRead = getLastReadNotifMs();
  const seenIds = getSeenNotifIds();
  notifItems.forEach(item => {
    const unread = isNotifUnread(item, lastRead, seenIds);
    const el = document.createElement("div");
    el.className = `notification ${unread ? "unread" : ""}`;
    const ms = tsToMillis(item.createdAt);
    el.innerHTML = `
      <span>${safeText(item.text || "")}</span>
      <time class="notif-time" data-ts="${ms}">${timeAgo(item.createdAt)}</time>
    `;
    notificationList.appendChild(el);
  });
}

function listenToNotifications(user) {
  let active = true;
  const q = query(collection(db, "notifications"), where("to", "==", user.uid));

  const unsub = onSnapshot(
    q,
    snap => {
      if (!active) return;
      notifItems = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
      updateNotifBadge();
      renderNotifications();
    },
    () => {
      if (!active) return;
      notifItems = [];
      updateNotifBadge();
      renderNotifications();
    }
  );

  return () => {
    active = false;
    unsub();
  };
}

async function tryCreateNotification(toUid, text, postId = "") {
  if (!currentUser || !toUid || toUid === currentUser.uid) return;
  try {
    await addDoc(collection(db, "notifications"), {
      to: toUid,
      from: currentUser.uid,
      text,
      postId,
      createdAt: serverTimestamp()
    });
  } catch {
    // Silent if Firestore rules restrict cross-user notification writes.
  }
}

/* =========================================================
   Edit Post & Report Content Modals
========================================================= */
function openEditPostModal(post) {
  if (!currentUser || post.uid !== currentUser.uid) return;
  saveFocus();
  editingPostId = post.id;
  editPostTextarea.value = post.text || "";
  editPostModal.hidden = false;
  editPostTextarea.focus();
}

closeEditPostBtn?.addEventListener("click", () => {
  editPostModal.hidden = true;
  editingPostId = null;
  restoreFocus();
});
cancelEditPostBtn?.addEventListener("click", () => {
  editPostModal.hidden = true;
  editingPostId = null;
  restoreFocus();
});
editPostModal?.addEventListener("click", e => {
  if (e.target === editPostModal) {
    editPostModal.hidden = true;
    editingPostId = null;
    restoreFocus();
  }
});

editPostForm?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!editingPostId || !currentUser) return;
  const newText = editPostTextarea.value.trim();
  const post = allPosts.find(p => p.id === editingPostId);
  if (
    !newText &&
    !post?.imageURL &&
    !(post?.imageURLs?.length) &&
    !post?.videoURL &&
    !post?.poll
  ) {
    showToast("Post cannot be empty.", "error");
    return;
  }

  savePostEditBtn.disabled = true;
  try {
    await updateDoc(doc(db, "posts", editingPostId), {
      text: newText,
      editedAt: serverTimestamp()
    });
    editPostModal.hidden = true;
    editingPostId = null;
    restoreFocus();
    showToast("Post updated!", "success");
  } catch (err) {
    showToast(`Failed to update post: ${err?.message || "Try again"}`, "error");
  } finally {
    savePostEditBtn.disabled = false;
  }
});

function openReportModal(target) {
  saveFocus();
  reportingTarget = target;
  reportReasonSelect.value = "Spam";
  reportNoteInput.value = "";
  reportModal.hidden = false;
  reportReasonSelect.focus();
}

closeReportBtn?.addEventListener("click", () => {
  reportModal.hidden = true;
  reportingTarget = null;
  restoreFocus();
});
cancelReportBtn?.addEventListener("click", () => {
  reportModal.hidden = true;
  reportingTarget = null;
  restoreFocus();
});
reportModal?.addEventListener("click", e => {
  if (e.target === reportModal) {
    reportModal.hidden = true;
    reportingTarget = null;
    restoreFocus();
  }
});

reportForm?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser || !reportingTarget) return;
  submitReportBtn.disabled = true;
  try {
    await addDoc(collection(db, "reports"), {
      reporterUid: currentUser.uid,
      reason: reportReasonSelect.value,
      note: reportNoteInput.value.trim(),
      ...reportingTarget,
      createdAt: serverTimestamp()
    });
    showToast("Report submitted. Thank you for helping keep the lounge clean.", "success");
  } catch {
    showToast("Report noted locally (server report writes restricted).", "info");
  } finally {
    submitReportBtn.disabled = false;
    reportModal.hidden = true;
    reportingTarget = null;
    restoreFocus();
  }
});

/* =========================================================
   Feed Rendering, Polls, Reactions, Gallery & Reconciliation
========================================================= */
function clearFeedCommentListeners() {
  commentUnsubs.forEach(unsub => unsub());
  commentUnsubs.clear();
  feedCardMap.clear();
}

function clearProfileCommentListeners() {
  profileCommentUnsubs.forEach(unsub => unsub());
  profileCommentUnsubs.clear();
  profileCardMap.clear();
}

function clearSavedCommentListeners() {
  savedCommentUnsubs.forEach(unsub => unsub());
  savedCommentUnsubs.clear();
  savedCardMap.clear();
}

function getPostImages(post) {
  return getPostImagesBase(post, failedImageUrls);
}

function renderSkeletons() {
  feed.innerHTML = Array.from({ length: 3 })
    .map(
      () => `
      <div class="skeleton-post">
        <div class="skeleton-row">
          <div class="skeleton skeleton-circle"></div>
          <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
            <div class="skeleton skeleton-line" style="width:36%;"></div>
            <div class="skeleton skeleton-line" style="width:20%;"></div>
          </div>
        </div>
        <div class="skeleton skeleton-line" style="width:92%;"></div>
        <div class="skeleton skeleton-line" style="width:74%;"></div>
      </div>`
    )
    .join("");
}

function getFilteredPosts() {
  const q = searchQuery.trim().toLowerCase();
  const blocked = getBlockedSet();
  const following = getFollowingSet();
  const bookmarks = getBookmarksSet();
  const hashtagRe = activeHashtagFilter
    ? new RegExp(`(^|[^\\w])#${escapeRegex(activeHashtagFilter)}(?![\\w])`, "i")
    : null;

  const filtered = allPosts.filter(post => {
    if (pendingDeletes.has(`post:${post.id}`)) return false;
    if (blocked.has(post.uid)) return false;
    if (activeFilter === "following" && (post.isAnonymous || !following.has(post.uid))) return false;
    if (activeFilter === "media" && !getPostImages(post).length && !post.videoURL && !post.audioURL) return false;
    if (activeFilter === "saved" && !bookmarks.has(post.id)) return false;
    if (activeFilter === "mine" && post.uid !== currentUser?.uid) return false;
    if (activeTagFilter && post.tag !== activeTagFilter) return false;
    if (hashtagRe && !hashtagRe.test(post.text || "")) return false;
    if (!q) return true;

    const author = post.isAnonymous
      ? "anonymous majdoor"
      : (userProfileCache.get(post.uid)?.username || "").toLowerCase();
    const text = (post.text || "").toLowerCase();
    const tag = (post.tag || "").toLowerCase();
    return text.includes(q) || author.includes(q) || tag.includes(q);
  });

  return filtered.sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (b.isPinned && !a.isPinned) return 1;
    if (feedSortMode === "liked") {
      const diff = (b.likedBy?.length || 0) - (a.likedBy?.length || 0);
      if (diff !== 0) return diff;
    } else if (feedSortMode === "discussed") {
      const diff = (commentCountMap.get(b.id) || 0) - (commentCountMap.get(a.id) || 0);
      if (diff !== 0) return diff;
    }
    return tsToMillis(b.createdAt) - tsToMillis(a.createdAt);
  });
}

function ensureAuthorProfilesLoadedForSearch() {
  if (!searchQuery.trim()) return;
  const missingUids = [...new Set(allPosts.map(p => p.uid).filter(uid => uid && !userProfileCache.has(uid)))];
  if (!missingUids.length) return;
  Promise.all(missingUids.map(uid => getUserProfile(uid))).then(() => {
    if (searchQuery.trim() && currentUser) renderFeed();
  });
}

function createPostMediaElement(post) {
  const images = getPostImages(post);
  const videoSrc = safeUrl(post.videoURL);
  if (!images.length && !videoSrc) return null;

  const container = document.createElement("div");

  if (images.length) {
    const showImages = images.slice(0, 4);
    const grid = document.createElement("div");
    grid.className = `post-gallery count-${Math.min(showImages.length, 4)}`;
    showImages.forEach((url, idx) => {
      const item = document.createElement("div");
      item.className = "post-gallery-item";
      const img = document.createElement("img");
      img.src = url;
      img.alt = `Post photo ${idx + 1}`;
      img.loading = "lazy";
      img.addEventListener("click", () => openLightbox(url, images));
      img.addEventListener("error", () => {
        markFailedImageUrl(url);
        item.remove();
        if (!grid.children.length) grid.remove();
      });
      item.appendChild(img);
      if (idx === 3 && images.length > 4) {
        const more = document.createElement("div");
        more.className = "gallery-more-overlay";
        more.textContent = `+${images.length - 4}`;
        item.appendChild(more);
      }
      grid.appendChild(item);
    });
    container.appendChild(grid);
  }

  if (videoSrc) {
    const wrap = document.createElement("div");
    wrap.className = "post-media-wrap";
    const vid = document.createElement("video");
    vid.className = "post-video";
    vid.controls = true;
    vid.playsInline = true;
    vid.preload = "metadata";
    vid.src = videoSrc;
    vid.addEventListener("error", () => {
      wrap.remove();
    });
    wrap.appendChild(vid);
    container.appendChild(wrap);
  }

  return container.children.length ? container : null;
}

function createLinkPreviewElement(text) {
  const urls = extractUrls(text);
  if (!urls.length) return null;
  try {
    const u = new URL(urls[0]);
    const host = u.hostname.replace(/^www\./, "");
    const a = document.createElement("a");
    a.className = "link-preview-card";
    a.href = u.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.innerHTML = `
      <span class="link-preview-badge">${safeText((host[0] || "L").toUpperCase())}</span>
      <span class="link-preview-meta">
        <span class="link-preview-host">${safeText(host)}</span>
        <span class="link-preview-url">${safeText(u.pathname && u.pathname !== "/" ? u.pathname : u.href)}</span>
      </span>
    `;
    return a;
  } catch {
    return null;
  }
}

async function voteOnPoll(postId, optionIndex) {
  if (!currentUser || pollVoteInFlight.has(postId)) return;
  pollVoteInFlight.add(postId);
  try {
    await runTransaction(db, async tx => {
      const postRef = doc(db, "posts", postId);
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const poll = snap.data().poll;
      if (!poll || !Array.isArray(poll.options) || !poll.options[optionIndex]) return;

      const updatedOptions = poll.options.map((opt, idx) => {
        const votes = Array.isArray(opt.votes) ? opt.votes.filter(u => u !== currentUser.uid) : [];
        const wasVoted = Array.isArray(opt.votes) && opt.votes.includes(currentUser.uid);
        if (idx === optionIndex && !wasVoted) {
          votes.push(currentUser.uid);
        }
        return { text: opt.text, votes };
      });
      tx.update(postRef, { poll: { question: poll.question, options: updatedOptions } });
    });
  } catch (err) {
    showToast(`Vote failed: ${err?.message || "Try again"}`, "error");
  } finally {
    pollVoteInFlight.delete(postId);
  }
}

function renderPollInsideCard(card, post) {
  const existing = card.querySelector(".poll-card");
  if (!post.poll || !Array.isArray(post.poll.options) || !post.poll.options.length) {
    existing?.remove();
    return;
  }

  const key = JSON.stringify(post.poll);
  if (existing && existing.dataset.pollKey === key) return;

  const totalVotes = post.poll.options.reduce(
    (sum, opt) => sum + (Array.isArray(opt.votes) ? opt.votes.length : 0),
    0
  );
  const pollEl = document.createElement("div");
  pollEl.className = "poll-card";
  pollEl.dataset.pollKey = key;

  const qEl = document.createElement("div");
  qEl.className = "poll-question";
  qEl.textContent = post.poll.question || "Poll";
  pollEl.appendChild(qEl);

  post.poll.options.forEach((opt, idx) => {
    const votes = Array.isArray(opt.votes) ? opt.votes : [];
    const voted = votes.includes(currentUser?.uid);
    const pct = totalVotes > 0 ? Math.round((votes.length / totalVotes) * 100) : 0;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `poll-option-btn ${voted ? "voted" : ""}`;
    btn.innerHTML = `
      <span class="poll-bar" style="width:${pct}%;"></span>
      <span class="poll-option-text">${safeText(opt.text || "")}</span>
      <span class="poll-option-pct">${pct}%</span>
    `;
    btn.addEventListener("click", () => voteOnPoll(post.id, idx));
    pollEl.appendChild(btn);
  });

  const meta = document.createElement("div");
  meta.className = "poll-meta";
  meta.textContent = `${totalVotes} ${totalVotes === 1 ? "vote" : "votes"} · Tap to vote or change`;
  pollEl.appendChild(meta);

  if (existing) {
    existing.replaceWith(pollEl);
  } else {
    const actionsEl = card.querySelector(".post-actions");
    card.insertBefore(pollEl, actionsEl);
  }
}

async function toggleReaction(postId, reactionKey) {
  if (!currentUser) return;
  const lockKey = `${postId}:${reactionKey}`;
  if (reactionInFlight.has(lockKey)) return;

  const livePost = allPosts.find(p => p.id === postId);
  if (!livePost) return;
  const arr = Array.isArray(livePost.reactions?.[reactionKey]) ? livePost.reactions[reactionKey] : [];
  const active = arr.includes(currentUser.uid);

  reactionInFlight.add(lockKey);
  try {
    await updateDoc(doc(db, "posts", postId), {
      [`reactions.${reactionKey}`]: active ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
    });
  } catch (err) {
    showToast(`Couldn't react: ${err?.message || "Try again"}`, "error");
  } finally {
    reactionInFlight.delete(lockKey);
  }
}

function bindRichTextClicks(container) {
  container.querySelectorAll(".hashtag-link").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const tag = btn.dataset.hashtag || "";
      setHashtagFilter(tag);
    });
  });
  container.querySelectorAll(".mention-link").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const uid = btn.dataset.mentionUid;
      if (uid) openProfile(uid);
    });
  });
}

function setHashtagFilter(tag) {
  activeHashtagFilter = tag;
  showFeedView();
  if (activeHashtagFilter) {
    activeHashtagLabel.textContent = `Filtering by #${activeHashtagFilter}`;
    activeHashtagBanner.hidden = false;
  } else {
    activeHashtagBanner.hidden = true;
  }
  renderFeed();
}

clearHashtagBtn?.addEventListener("click", () => setHashtagFilter(""));

function updatePostCard(card, post) {
  const isAnon = Boolean(post.isAnonymous);
  const isOwner = post.uid === currentUser?.uid;
  const author = userProfileCache.get(post.uid) || { username: "User", photoURL: "", statusText: "" };
  const likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
  const liked = likedBy.includes(currentUser?.uid);
  const bookmarked = getBookmarksSet().has(post.id);
  const ms = tsToMillis(post.createdAt);
  const isPinnedOnProfile = Boolean(currentProfile?.pinnedPostId && currentProfile.pinnedPostId === post.id);
  const showPinned = Boolean(post.isPinned || isPinnedOnProfile);
  card.classList.toggle("is-pinned", showPinned);
  const existingPinBanner = card.querySelector(".pinned-banner");
  if (showPinned && !existingPinBanner) {
    card.insertAdjacentHTML("afterbegin", `<div class="pinned-banner">${ICONS.pin}<span>Pinned post</span></div>`);
  } else if (!showPinned && existingPinBanner) {
    existingPinBanner.remove();
  }
  const pinBtn = card.querySelector(".pin-post-btn");
  if (pinBtn) {
    const label = isPinnedOnProfile ? "Unpin post" : "Pin to profile";
    pinBtn.setAttribute("aria-label", label);
    pinBtn.title = label;
  }

  const usernameEl = card.querySelector(".post-username");
  if (usernameEl) {
    usernameEl.textContent = isAnon
      ? isOwner
        ? "Anonymous Majdoor · You"
        : "Anonymous Majdoor"
      : author.username;
  }

  const avatarEl = card.querySelector(".post-avatar");
  if (avatarEl && !isAnon) {
    const key = `${author.photoURL || ""}|${author.username}`;
    if (avatarEl.dataset.photoKey !== key) {
      avatarEl.dataset.photoKey = key;
      setAvatarElement(avatarEl, author);
    }
  }

  const statusElBadge = card.querySelector(".post-status-badge");
  if (statusElBadge) {
    if (!isAnon && author.statusText) {
      statusElBadge.textContent = author.statusText;
      statusElBadge.hidden = false;
    } else {
      statusElBadge.hidden = true;
    }
  }

  const timeEl = card.querySelector(".post-time");
  if (timeEl) {
    timeEl.dataset.ts = String(ms);
    timeEl.title = fullDate(post.createdAt);
    timeEl.textContent = timeAgo(post.createdAt);
  }

  const editedEl = card.querySelector(".post-edited-label");
  if (editedEl) editedEl.hidden = !post.editedAt;

  // Update tag pill (always right after header)
  const headerEl = card.querySelector(".post-header");
  let tagBtn = card.querySelector(".post-tag-pill");
  if (post.tag) {
    if (!tagBtn) {
      tagBtn = document.createElement("button");
      tagBtn.type = "button";
      tagBtn.className = "post-tag-pill";
      tagBtn.addEventListener("click", () => {
        setTagFilter(post.tag);
        showFeedView();
      });
      headerEl.after(tagBtn);
    }
    tagBtn.textContent = post.tag;
  } else if (tagBtn) {
    tagBtn.remove();
    tagBtn = null;
  }

  // Update text (always right after tag pill or header) and link preview
  const textKey = `${post.text || ""}|${userCacheVersion}`;
  let textEl = card.querySelector(".post-text");
  const prevRawText = textEl?.dataset.rawText ?? "";
  if (post.text) {
    if (textEl && textEl.dataset.textKey !== textKey) {
      textEl.dataset.textKey = textKey;
      textEl.dataset.rawText = post.text;
      textEl.innerHTML = formatRichText(post.text);
      bindRichTextClicks(textEl);
    } else if (!textEl) {
      textEl = document.createElement("div");
      textEl.className = "post-text";
      textEl.dataset.textKey = textKey;
      textEl.dataset.rawText = post.text;
      textEl.innerHTML = formatRichText(post.text);
      bindRichTextClicks(textEl);
      (tagBtn || headerEl).after(textEl);
    }
  } else if (textEl) {
    textEl.remove();
    textEl = null;
  }

  if (prevRawText !== (post.text || "")) {
    const existingPreview = card.querySelector(".link-preview-card");
    const nextPreview = createLinkPreviewElement(post.text);
    if (existingPreview && nextPreview) {
      existingPreview.replaceWith(nextPreview);
    } else if (existingPreview && !nextPreview) {
      existingPreview.remove();
    } else if (!existingPreview && nextPreview) {
      const actionsEl = card.querySelector(".post-actions");
      card.insertBefore(nextPreview, actionsEl);
    }
  }

  // Poll update
  renderPollInsideCard(card, post);

  // Like button
  const likeBtn = card.querySelector(".likeBtn");
  const likeCount = card.querySelector(".likeCount");
  if (likeBtn) {
    likeBtn.classList.toggle("liked", liked);
    likeBtn.setAttribute("aria-pressed", String(liked));
  }
  if (likeCount) {
    likeCount.textContent = likedBy.length ? String(likedBy.length) : "";
  }

  // Bookmark button
  const bookmarkBtn = card.querySelector(".bookmarkBtn");
  if (bookmarkBtn) {
    bookmarkBtn.classList.toggle("bookmarked", bookmarked);
    bookmarkBtn.setAttribute("aria-pressed", String(bookmarked));
    bookmarkBtn.title = bookmarked ? "Remove bookmark" : "Save post";
  }

  // Workplace reactions
  const reactionsStrip = card.querySelector(".reactions-strip");
  if (reactionsStrip) {
    reactionsStrip.querySelectorAll(".reaction-pill").forEach(pill => {
      const rk = pill.dataset.reaction;
      const list = Array.isArray(post.reactions?.[rk]) ? post.reactions[rk] : [];
      pill.classList.toggle("active", list.includes(currentUser?.uid));
      pill.querySelector(".r-count").textContent = list.length ? String(list.length) : "";
    });
  }
}

function attachPostComments(post, card, listenerMap) {
  if (listenerMap.has(post.id)) return;

  const commentList = card.querySelector(".comment-list");
  const commentCount = card.querySelector(".commentCount");
  const moreWrap = card.querySelector(".comments-load-more");
  const moreBtn = card.querySelector(".load-older-comments-btn");
  const limitVal = commentLimitMap.get(post.id) || COMMENT_PAGE_LIMIT;

  if (moreBtn && !moreBtn.dataset.bound) {
    moreBtn.dataset.bound = "1";
    moreBtn.addEventListener("click", () => {
      const next = (commentLimitMap.get(post.id) || COMMENT_PAGE_LIMIT) + COMMENT_PAGE_LIMIT;
      commentLimitMap.set(post.id, next);
      const prevUnsub = listenerMap.get(post.id);
      if (prevUnsub) {
        prevUnsub();
        listenerMap.delete(post.id);
      }
      attachPostComments(post, card, listenerMap);
    });
  }

  const unsubComments = onSnapshot(
    query(collection(db, "posts", post.id, "comments"), orderBy("createdAt", "desc"), limit(limitVal + 1)),
    commentSnap => {
      if (!card.isConnected) return;
      const blocked = getBlockedSet();
      const hasMore = commentSnap.docs.length > limitVal;
      commentHasMoreMap.set(post.id, hasMore);
      if (moreWrap) moreWrap.hidden = !hasMore;

      const sortedDocs = [...commentSnap.docs]
        .slice(0, limitVal)
        .filter(d => !blocked.has(d.data().uid) && !pendingDeletes.has(`comment:${post.id}:${d.id}`))
        .sort((a, b) => tsToMillis(a.data().createdAt) - tsToMillis(b.data().createdAt));

      commentCountMap.set(post.id, sortedDocs.length);
      commentCount.textContent = sortedDocs.length ? String(sortedDocs.length) : "";

      // Don't blow away an active inline comment edit form
      if (commentList.querySelector(".comment-edit-form")) {
        return;
      }

      // Arrange into top-level + one-level replies
      const topLevel = [];
      const repliesByParent = new Map();
      const docIds = new Set(sortedDocs.map(d => d.id));
      sortedDocs.forEach(cDoc => {
        const parentId = cDoc.data().parentId;
        if (parentId && docIds.has(parentId)) {
          if (!repliesByParent.has(parentId)) repliesByParent.set(parentId, []);
          repliesByParent.get(parentId).push(cDoc);
        } else {
          topLevel.push(cDoc);
        }
      });

      const ordered = [];
      topLevel.forEach(cDoc => {
        ordered.push({ cDoc, isReply: false });
        (repliesByParent.get(cDoc.id) || []).forEach(rDoc => ordered.push({ cDoc: rDoc, isReply: true }));
      });

      commentList.innerHTML = "";

      ordered.forEach(({ cDoc, isReply }) => {
        const cd = cDoc.data();
        const isCommentOwner = cd.uid === currentUser?.uid;
        const canDelete = isCommentOwner || post.uid === currentUser?.uid;
        const cProfile = userProfileCache.get(cd.uid) || { username: "User", photoURL: "" };
        const cms = tsToMillis(cd.createdAt);
        const likedBy = Array.isArray(cd.likedBy) ? cd.likedBy : [];
        const liked = currentUser ? likedBy.includes(currentUser.uid) : false;

        const row = document.createElement("div");
        row.className = `comment-item ${isReply ? "is-reply" : ""}`;
        row.dataset.commentUid = cd.uid || "";
        row.innerHTML = `
          <div class="avatar comment-avatar"></div>
          <div class="comment-bubble">
            <div class="comment-meta-row">
              <div>
                <span class="comment-author">${safeText(cProfile.username)}</span>
                <time class="comment-time" data-ts="${cms}">${timeAgo(cd.createdAt)}</time>
                ${cd.editedAt ? `<span class="post-edited-label"> · edited</span>` : ""}
              </div>
              <div class="comment-actions-mini">
                ${isCommentOwner ? `<button class="delete-comment edit-comment" type="button" aria-label="Edit comment">${ICONS.edit}</button>` : ""}
                ${canDelete ? `<button class="delete-comment remove-comment" type="button" aria-label="Delete comment">${ICONS.trash}</button>` : ""}
                ${!isCommentOwner ? `<button class="delete-comment report-comment" type="button" aria-label="Report comment">${ICONS.flag}</button>` : ""}
              </div>
            </div>
            <div class="comment-text">${formatRichText(cd.text || "")}</div>
            <div class="comment-footer-row">
              <button type="button" class="comment-mini-btn like-comment-btn ${liked ? "liked" : ""}" aria-pressed="${liked}">
                ${ICONS.heart}<span>${likedBy.length || ""}</span>
              </button>
              <button type="button" class="comment-mini-btn reply-comment-btn">
                ${ICONS.reply}<span>Reply</span>
              </button>
            </div>
          </div>
        `;

        bindRichTextClicks(row.querySelector(".comment-text"));
        const cAvatarEl = row.querySelector(".comment-avatar");
        setAvatarElement(cAvatarEl, cProfile);

        if (!userProfileCache.has(cd.uid)) {
          getUserProfile(cd.uid).then(p => {
            if (!row.isConnected) return;
            row.querySelector(".comment-author").textContent = p.username;
            setAvatarElement(cAvatarEl, p);
          });
        }

        row.querySelector(".like-comment-btn")?.addEventListener("click", async () => {
          if (!currentUser) return;
          try {
            await updateDoc(doc(db, "posts", post.id, "comments", cDoc.id), {
              likedBy: liked ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
            });
          } catch (err) {
            showToast(`Couldn't update comment like: ${err?.message || "Try again"}`, "error");
          }
        });

        row.querySelector(".reply-comment-btn")?.addEventListener("click", () => {
          const parentId = cd.parentId && docIds.has(cd.parentId) ? cd.parentId : cDoc.id;
          const authorName = userProfileCache.get(cd.uid)?.username || "User";
          activeCommentReplyMap.set(post.id, { parentId, author: authorName });
          const indicator = card.querySelector(".comment-reply-indicator");
          const label = card.querySelector(".comment-reply-label");
          if (indicator && label) {
            label.textContent = `Replying to ${authorName}`;
            indicator.hidden = false;
          }
          const input = card.querySelector(".comment-input");
          input?.focus();
        });

        row.querySelector(".edit-comment")?.addEventListener("click", () => {
          const textEl = row.querySelector(".comment-text");
          if (!textEl || row.querySelector(".comment-edit-form")) return;
          const form = document.createElement("form");
          form.className = "comment-edit-form";
          form.innerHTML = `<input type="text" maxlength="300" /><button class="btn btn-primary btn-xs" type="submit">Save</button><button class="btn btn-secondary btn-xs" type="button">Cancel</button>`;
          const input = form.querySelector("input");
          input.value = cd.text || "";
          textEl.hidden = true;
          textEl.after(form);
          input.focus();

          form.querySelector('button[type="button"]').addEventListener("click", () => {
            form.remove();
            textEl.hidden = false;
          });
          form.addEventListener("submit", async e => {
            e.preventDefault();
            const val = input.value.trim();
            if (!val) return;
            try {
              await updateDoc(doc(db, "posts", post.id, "comments", cDoc.id), {
                text: val,
                editedAt: serverTimestamp()
              });
            } catch (err) {
              showToast(`Couldn't edit comment: ${err?.message || "Try again"}`, "error");
            }
          });
        });

        row.querySelector(".remove-comment")?.addEventListener("click", () => {
          scheduleSoftDelete({
            key: `comment:${post.id}:${cDoc.id}`,
            message: "Comment deleted",
            onHide: () => {
              row.hidden = true;
            },
            onRestore: () => {
              row.hidden = false;
            },
            onCommit: async () => {
              await deleteDoc(doc(db, "posts", post.id, "comments", cDoc.id));
            }
          });
        });

        row.querySelector(".report-comment")?.addEventListener("click", () => {
          openReportModal({ type: "comment", postId: post.id, commentId: cDoc.id, targetUid: cd.uid });
        });

        commentList.appendChild(row);
      });
    },
    () => {}
  );

  listenerMap.set(post.id, unsubComments);
}

function buildPostCard(post) {
  const isOwner = post.uid === currentUser?.uid;
  const isAnon = Boolean(post.isAnonymous);
  const ms = tsToMillis(post.createdAt);
  const isPinnedOnProfile = Boolean(currentProfile?.pinnedPostId && currentProfile.pinnedPostId === post.id);
  const showPinnedBanner = Boolean(post.isPinned || isPinnedOnProfile);
  const audioSrc = safeUrl(post.audioURL);

  const card = document.createElement("article");
  card.className = `post ${showPinnedBanner ? "is-pinned" : ""}`;
  card.dataset.postId = post.id;

  card.innerHTML = `
    ${showPinnedBanner ? `<div class="pinned-banner">${ICONS.pin}<span>Pinned post</span></div>` : ""}
    <div class="post-header">
      <button class="post-header-left ${isAnon ? "is-anon" : ""}" type="button" ${isAnon ? "disabled" : ""}>
        <div class="avatar post-avatar ${isAnon ? "anon-avatar" : ""}">${isAnon ? ICONS.anon : ""}</div>
        <div class="post-author-meta">
          <div class="post-meta-line">
            <span class="post-username"></span>
            <span class="post-status-badge" hidden></span>
          </div>
          <div class="post-meta-line">
            <time class="post-time" data-ts="${ms}" title="${safeText(fullDate(post.createdAt))}">${timeAgo(post.createdAt)}</time>
            <span class="post-edited-label" hidden>· edited</span>
          </div>
        </div>
      </button>
      <div class="post-header-actions">
        ${isOwner && !isAnon ? `<button class="post-icon-action pin-post-btn" type="button" aria-label="${isPinnedOnProfile ? "Unpin post" : "Pin to profile"}" title="${isPinnedOnProfile ? "Unpin from profile" : "Pin to profile"}">${ICONS.pin}</button>` : ""}
        ${isOwner ? `<button class="post-icon-action edit-post-btn" type="button" aria-label="Edit post" title="Edit post">${ICONS.edit}</button>` : ""}
        ${isOwner ? `<button class="post-icon-action danger delete-post" type="button" aria-label="Delete post" title="Delete post">${ICONS.trash}</button>` : ""}
        ${!isOwner ? `<button class="post-icon-action report-post-btn" type="button" aria-label="Report post" title="Report post">${ICONS.flag}</button>` : ""}
      </div>
    </div>

    <div class="post-actions">
      <button class="action-btn likeBtn" type="button" aria-pressed="false">
        ${ICONS.heart}
        <span>Like</span>
        <span class="action-count likeCount"></span>
      </button>
      <button class="action-btn commentToggleBtn" type="button">
        ${ICONS.comment}
        <span>Comment</span>
        <span class="action-count commentCount"></span>
      </button>
      <span class="action-spacer"></span>
      <button class="action-btn bookmarkBtn" type="button" aria-label="Save post" aria-pressed="false">
        ${ICONS.bookmark}
      </button>
      <button class="action-btn shareBtn" type="button" aria-label="Copy share link">
        ${ICONS.share}
      </button>
    </div>

    <div class="reactions-strip" role="group" aria-label="Workplace reactions">
      ${REACTION_DEFS.map(
        r => `<button type="button" class="reaction-pill" data-reaction="${r.key}" title="${r.label}" aria-label="${r.label}"><span>${r.emoji}</span><span class="r-count"></span></button>`
      ).join("")}
    </div>

    <div class="comments">
      <div class="comments-load-more" hidden>
        <button type="button" class="btn btn-secondary btn-xs load-older-comments-btn">Show earlier comments</button>
      </div>
      <div class="comment-list"></div>
      <div class="comment-reply-indicator" hidden>
        <span class="comment-reply-label"></span>
        <button type="button" class="chat-action-mini cancel-comment-reply-btn" aria-label="Cancel reply">✕</button>
      </div>
      <form class="comment-box">
        <input class="comment-input" type="text" placeholder="Write a comment…" maxlength="300" />
        <button class="send-comment" type="submit">Post</button>
      </form>
    </div>
  `;

  const actionsEl = card.querySelector(".post-actions");

  const mediaEl = createPostMediaElement(post);
  if (mediaEl) card.insertBefore(mediaEl, actionsEl);

  if (audioSrc) {
    const audioWrap = document.createElement("div");
    audioWrap.className = "post-audio-wrap";
    const audioEl = document.createElement("audio");
    audioEl.controls = true;
    audioEl.preload = "metadata";
    audioEl.src = audioSrc;
    audioWrap.appendChild(audioEl);
    card.insertBefore(audioWrap, actionsEl);
  }

  updatePostCard(card, post);

  // Lazy-refresh author info if not cached & not anonymous
  if (!isAnon && !userProfileCache.has(post.uid)) {
    getUserProfile(post.uid).then(p => {
      if (!card.isConnected) return;
      card.querySelector(".post-username").textContent = p.username;
      const avatarEl = card.querySelector(".post-avatar");
      avatarEl.dataset.photoKey = `${p.photoURL || ""}|${p.username}`;
      setAvatarElement(avatarEl, p);
      const st = card.querySelector(".post-status-badge");
      if (st && p.statusText) {
        st.textContent = p.statusText;
        st.hidden = false;
      }
    });
  }

  // Click author -> profile
  if (!isAnon) {
    card.querySelector(".post-header-left")?.addEventListener("click", () => openProfile(post.uid));
  }

  // Pin / Unpin to profile
  card.querySelector(".pin-post-btn")?.addEventListener("click", async () => {
    if (!currentUser || !isOwner) return;
    const currentlyPinned = currentProfile?.pinnedPostId === post.id;
    const nextPinned = currentlyPinned ? "" : post.id;
    try {
      await setDoc(doc(db, "users", currentUser.uid), { pinnedPostId: nextPinned }, { merge: true });
      const merged = { ...(currentProfile || normalizeProfile(currentUser.uid)), pinnedPostId: nextPinned };
      cacheProfile(currentUser.uid, merged);
      currentProfile = merged;
      if (viewedProfileUid === currentUser.uid) renderProfileTabs(currentUser.uid);
      renderFeed();
      showToast(nextPinned ? "Post pinned to your profile!" : "Post unpinned", "success", 2000);
    } catch (err) {
      showToast(`Couldn't pin post: ${err?.message || "Try again"}`, "error");
    }
  });

  // Edit / Soft-Delete with Undo / Report
  card.querySelector(".edit-post-btn")?.addEventListener("click", () => {
    const live = allPosts.find(p => p.id === post.id) || post;
    openEditPostModal(live);
  });

  card.querySelector(".delete-post")?.addEventListener("click", () => {
    const live = allPosts.find(p => p.id === post.id) || post;
    scheduleSoftDelete({
      key: `post:${post.id}`,
      message: "Post deleted",
      onHide: () => {
        renderFeed();
        if (viewedProfileUid && profilePage.style.display === "block") {
          renderProfileTabs(viewedProfileUid);
        }
      },
      onRestore: () => {
        renderFeed();
        if (viewedProfileUid && profilePage.style.display === "block") {
          renderProfileTabs(viewedProfileUid);
        }
      },
      onCommit: async () => {
        try {
          const cSnap = await getDocs(collection(db, "posts", post.id, "comments"));
          await Promise.all(cSnap.docs.map(cd => deleteDoc(cd.ref).catch(() => {})));
        } catch {}
        try {
          const nSnap = await getDocs(query(collection(db, "notifications"), where("postId", "==", post.id)));
          await Promise.all(nSnap.docs.map(nd => deleteDoc(nd.ref).catch(() => {})));
        } catch {}
        await deleteDoc(doc(db, "posts", post.id));

        const urls = [...getPostImages(live), live.videoURL, live.audioURL].filter(Boolean);
        urls.forEach(url => {
          try {
            deleteObject(ref(storage, url)).catch(() => {});
          } catch {}
        });
      }
    });
  });

  card.querySelector(".report-post-btn")?.addEventListener("click", () => {
    openReportModal({ type: "post", postId: post.id, targetUid: post.uid });
  });

  // Like button
  const likeBtn = card.querySelector(".likeBtn");
  likeBtn?.addEventListener("click", async () => {
    if (!currentUser || likeInFlight.has(post.id)) return;
    const livePost = allPosts.find(p => p.id === post.id) || post;
    const likedNow = Array.isArray(livePost.likedBy) && livePost.likedBy.includes(currentUser.uid);

    likeInFlight.add(post.id);
    likeBtn.disabled = true;
    try {
      await updateDoc(doc(db, "posts", post.id), {
        likedBy: likedNow ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
      });
      if (!likedNow) {
        tryCreateNotification(livePost.uid, `${currentProfile?.username || "Someone"} liked your post`, post.id);
      }
    } catch (err) {
      showToast(`Couldn't update like: ${err?.message || "Try again"}`, "error");
    } finally {
      likeInFlight.delete(post.id);
      likeBtn.disabled = false;
    }
  });

  // Workplace reaction pills
  card.querySelectorAll(".reaction-pill").forEach(pill => {
    pill.addEventListener("click", () => toggleReaction(post.id, pill.dataset.reaction));
  });

  // Bookmark & Share deep-link
  card.querySelector(".bookmarkBtn")?.addEventListener("click", () => toggleBookmark(post.id));
  card.querySelector(".shareBtn")?.addEventListener("click", async () => {
    const live = allPosts.find(p => p.id === post.id) || post;
    const shareUrl = buildSharePostUrl(window.location.href, post.id);
    const liveAuthor = live.isAnonymous
      ? "Anonymous Majdoor"
      : userProfileCache.get(live.uid)?.username || card.querySelector(".post-username")?.textContent || "User";
    const snippet = (live.text || "").slice(0, 120);
    const shareText = shareUrl ? `${liveAuthor}: ${snippet ? `"${snippet}" ` : ""}${shareUrl}` : `${liveAuthor}: ${snippet}`.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast("Share link copied!", "success", 2000);
      } else {
        showToast("Clipboard not available", "info");
      }
    } catch {
      showToast("Could not copy link", "error");
    }
  });

  // Cancel comment reply
  card.querySelector(".cancel-comment-reply-btn")?.addEventListener("click", () => {
    activeCommentReplyMap.delete(post.id);
    const indicator = card.querySelector(".comment-reply-indicator");
    if (indicator) indicator.hidden = true;
  });

  // Comment submit (with @mention & reply notifications)
  const commentForm = card.querySelector(".comment-box");
  const commentInput = card.querySelector(".comment-input");
  commentInput?.addEventListener("input", () => handleMentionInput(commentInput));

  card.querySelector(".commentToggleBtn")?.addEventListener("click", () => commentInput?.focus());

  commentForm?.addEventListener("submit", async e => {
    e.preventDefault();
    const text = commentInput.value.trim();
    if (!text || !currentUser) return;

    const replyCtx = activeCommentReplyMap.get(post.id) || null;
    const btn = commentForm.querySelector(".send-comment");
    btn.disabled = true;
    try {
      await addDoc(collection(db, "posts", post.id, "comments"), {
        text,
        uid: currentUser.uid,
        parentId: replyCtx?.parentId || null,
        likedBy: [],
        createdAt: serverTimestamp()
      });
      commentInput.value = "";
      activeCommentReplyMap.delete(post.id);
      const indicator = card.querySelector(".comment-reply-indicator");
      if (indicator) indicator.hidden = true;
      closeMentionPopup();
      const actor = currentProfile?.username || "Someone";
      tryCreateNotification(post.uid, `${actor} commented: "${text.slice(0, 60)}"`, post.id);
      extractMentionedUids(text).forEach(uid => {
        if (uid !== post.uid) {
          tryCreateNotification(uid, `${actor} mentioned you in a comment`, post.id);
        }
      });
    } catch (err) {
      showToast(`Failed to comment: ${err?.message || "Try again"}`, "error");
    } finally {
      btn.disabled = false;
    }
  });

  return card;
}

function reconcilePostList(container, visiblePosts, cardMap, listenerMap, emptyHtml) {
  const existingEmpty = container.querySelector(".empty-state");
  container.querySelectorAll(".skeleton-post").forEach(s => s.remove());

  const visibleIds = new Set(visiblePosts.map(p => p.id));
  for (const [postId, node] of cardMap.entries()) {
    if (!visibleIds.has(postId)) {
      node.remove();
      cardMap.delete(postId);
      const unsub = listenerMap.get(postId);
      if (unsub) {
        unsub();
        listenerMap.delete(postId);
      }
    }
  }
  if (mentionTargetInput && !mentionTargetInput.isConnected) {
    closeMentionPopup();
  }

  if (!visiblePosts.length) {
    if (existingEmpty) {
      existingEmpty.outerHTML = emptyHtml;
    } else {
      container.insertAdjacentHTML("beforeend", emptyHtml);
    }
    return;
  }

  if (existingEmpty) existingEmpty.remove();

  let cursor = container.firstElementChild;
  visiblePosts.forEach(post => {
    let card = cardMap.get(post.id);
    if (!card) {
      card = buildPostCard(post);
      cardMap.set(post.id, card);
    } else {
      updatePostCard(card, post);
    }

    if (card !== cursor) {
      container.insertBefore(card, cursor);
    } else {
      cursor = cursor.nextElementSibling;
    }

    attachPostComments(post, card, listenerMap);
  });
}

function renderFeed() {
  if (!feedLoaded) {
    clearFeedCommentListeners();
    renderSkeletons();
    feedLoadMoreWrap.hidden = true;
    return;
  }

  renderTrendingHashtags();
  const allFiltered = getFilteredPosts();
  const paginated = allFiltered.slice(0, feedLimit);
  const isFiltered =
    searchQuery.trim() || activeFilter !== "all" || activeTagFilter || activeHashtagFilter;

  const emptyHtml = `<div class="empty-state">
    ${ICONS.inbox}
    <h3>${isFiltered ? "No matching posts" : "No posts yet"}</h3>
    <p>${isFiltered ? "Try clearing your search or switching filters." : "Start the conversation by sharing your first update above."}</p>
  </div>`;

  reconcilePostList(feed, paginated, feedCardMap, commentUnsubs, emptyHtml);
  feedLoadMoreWrap.hidden =
    profilePage.style.display === "block" ||
    (allFiltered.length <= paginated.length && !hasMorePostsFromServer);
}

loadMoreBtn?.addEventListener("click", () => {
  const prevLoadedCount = allPosts.length;
  feedLimit += POSTS_PAGE_SIZE;
  renderFeed();
  if (hasMorePostsFromServer && feedLimit >= prevLoadedCount) {
    unsubPosts?.();
    unsubPosts = listenToPosts({ keepExisting: true });
  }
});

function setTagFilter(tag) {
  activeTagFilter = tag;
  feedLimit = POSTS_PAGE_SIZE;
  tagFilterStrip?.querySelectorAll(".tag-filter-pill").forEach(btn => {
    btn.classList.toggle("active", (btn.dataset.tagFilter || "") === activeTagFilter);
  });
  renderFeed();
}

tagFilterStrip?.querySelectorAll(".tag-filter-pill").forEach(btn => {
  btn.addEventListener("click", () => setTagFilter(btn.dataset.tagFilter || ""));
});

function listenToPosts({ keepExisting = false } = {}) {
  if (!keepExisting) {
    feedLoaded = false;
    hasMorePostsFromServer = false;
    clearFeedCommentListeners();
    renderSkeletons();
  }

  const queryLimit = feedLimit + 1;
  return onSnapshot(
    query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(queryLimit)),
    snap => {
      hasMorePostsFromServer = snap.docs.length > feedLimit;
      allPosts = snap.docs
        .slice(0, feedLimit)
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
      feedLoaded = true;
      renderFeed();
      resolveDeepLinkPost();
      if (!leaderboardCard.hidden) renderLeaderboard();
      if (viewedProfileUid && profilePage.style.display === "block") {
        renderProfileTabs(viewedProfileUid);
      }
    },
    err => {
      feedLoaded = true;
      hasMorePostsFromServer = false;
      clearFeedCommentListeners();
      feed.innerHTML = `<div class="empty-state"><h3>Couldn’t load feed</h3><p>${safeText(err?.message || "Please try again later.")}</p></div>`;
    }
  );
}

feedSearchInput?.addEventListener("input", () => {
  searchQuery = feedSearchInput.value;
  feedLimit = POSTS_PAGE_SIZE;
  renderFeed();
  ensureAuthorProfilesLoadedForSearch();
});

filterPills.forEach(pill => {
  pill.addEventListener("click", () => {
    activeFilter = pill.dataset.filter || "all";
    feedLimit = POSTS_PAGE_SIZE;
    filterPills.forEach(p => {
      const isActive = p === pill;
      p.classList.toggle("active", isActive);
      p.setAttribute("aria-selected", String(isActive));
    });
    renderFeed();
  });
});

/* =========================================================
   Profile Page (Follow, Message, Block, Completion, Saved)
========================================================= */
function updateProfileInteractiveA11y(el, isOwner, label) {
  if (!el) return;
  el.classList.toggle("readonly", !isOwner);
  if (isOwner) {
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-label", label);
  } else {
    el.removeAttribute("role");
    el.removeAttribute("tabindex");
    el.removeAttribute("aria-label");
  }
}

function renderProfileCompletion(profile, userPosts) {
  const checks = [
    { done: Boolean(profile.photoURL), label: "add a profile photo" },
    { done: Boolean(profile.coverURL), label: "upload a cover photo" },
    { done: Boolean(profile.role), label: "set your role" },
    { done: Boolean(profile.statusText), label: "share your daily status" },
    { done: Boolean(profile.bio), label: "write a short bio" },
    { done: userPosts.length > 0, label: "publish your first post" }
  ];
  const doneCount = checks.filter(c => c.done).length;
  const pct = Math.round((doneCount / checks.length) * 100);
  if (pct >= 100) {
    profileCompletionCard.hidden = true;
    return;
  }
  const next = checks.find(c => !c.done);
  profileCompletionCard.hidden = false;
  completionPct.textContent = `${pct}%`;
  completionFill.style.width = `${pct}%`;
  completionHint.textContent = next ? `Next step: ${next.label}` : "";
}

async function renderProfileView(uid) {
  const isOwner = uid === currentUser?.uid;
  const profile = await getUserProfile(uid, true);

  if (viewedProfileUid !== uid) return;
  if (isOwner) syncCurrentUserUI(profile);

  const displayRole = profile.role || DEFAULT_ROLE_LABEL;
  profileUsername.textContent = profile.username;
  profileRole.textContent = displayRole;

  if (profile.statusText) {
    profileStatusPill.textContent = profile.statusText;
    profileStatusPill.hidden = false;
  } else {
    profileStatusPill.hidden = true;
  }

  if (profile.bio) {
    profileBio.textContent = profile.bio;
    profileBio.hidden = false;
  } else {
    profileBio.hidden = true;
  }

  aboutRole.textContent = displayRole;
  aboutStatus.textContent = profile.statusText || "Not set";
  aboutBio.textContent = profile.bio || "No bio added yet.";
  aboutJoined.textContent = formatJoined(profile.createdAt);
  profileFollowingCount.textContent = String((profile.following || []).length);
  if (profileFollowersCount) {
    const followersCount = [...userProfileCache.values()].filter(
      u => Array.isArray(u.following) && u.following.includes(uid)
    ).length;
    profileFollowersCount.textContent = String(followersCount);
  }
  if (!directoryUsersLoaded && currentUser) {
    loadUsersDirectory().then(loaded => {
      if (loaded && viewedProfileUid === uid && profileFollowersCount) {
        const count = [...userProfileCache.values()].filter(
          u => Array.isArray(u.following) && u.following.includes(uid)
        ).length;
        profileFollowersCount.textContent = String(count);
      }
    });
  }

  const clearAvatar = () => {
    delete profileAvatar.dataset.pendingBg;
    profileAvatar.style.backgroundImage = "";
    profileAvatar.classList.remove("has-image");
    profileAvatarLetter.style.display = "inline";
    profileAvatarLetter.textContent = (profile.username[0] || "U").toUpperCase();
  };
  if (profile.photoURL) {
    applyBackgroundImageWithFallback(
      profileAvatar,
      profile.photoURL,
      () => {
        profileAvatarLetter.style.display = "none";
      },
      clearAvatar
    );
  } else {
    clearAvatar();
  }

  const clearCover = () => {
    delete profileCover.dataset.pendingBg;
    profileCover.style.backgroundImage = "";
    profileCover.classList.remove("has-image");
  };
  if (profile.coverURL) {
    applyBackgroundImageWithFallback(profileCover, profile.coverURL, null, clearCover);
  } else {
    clearCover();
  }

  updateProfileInteractiveA11y(profileAvatar, isOwner, "Upload profile photo");
  updateProfileInteractiveA11y(profileCover, isOwner, "Upload cover photo");
  profileOwnerActions.hidden = !isOwner;
  profileVisitorActions.hidden = isOwner;
  editProfileBtn.hidden = !isOwner;
  if (profileSavedTab) profileSavedTab.hidden = !isOwner;

  if (!isOwner) {
    const isFollowing = getFollowingSet().has(uid);
    const isBlocked = getBlockedSet().has(uid);
    followUserBtn.textContent = isFollowing ? "Following" : "Follow";
    followUserBtn.className = `btn btn-sm ${isFollowing ? "btn-secondary" : "btn-primary"}`;
    blockUserBtn.textContent = isBlocked ? "Unblock" : "Block";
    profileCompletionCard.hidden = true;
  }

  renderProfileTabs(uid);
}

followUserBtn?.addEventListener("click", () => {
  if (viewedProfileUid) toggleFollowUser(viewedProfileUid);
});
messageUserBtn?.addEventListener("click", () => {
  if (viewedProfileUid) openDmWith(viewedProfileUid);
});
blockUserBtn?.addEventListener("click", () => {
  if (viewedProfileUid) toggleBlockUser(viewedProfileUid);
});

function renderProfileTabs(uid) {
  const isOwner = uid === currentUser?.uid;
  const targetProfile = userProfileCache.get(uid);
  const pinnedId = targetProfile?.pinnedPostId || "";
  const userPosts = allPosts
    .filter(p => p.uid === uid && (isOwner || !p.isAnonymous) && !pendingDeletes.has(`post:${p.id}`))
    .sort((a, b) => {
      if (a.id === pinnedId && b.id !== pinnedId) return -1;
      if (b.id === pinnedId && a.id !== pinnedId) return 1;
      return tsToMillis(b.createdAt) - tsToMillis(a.createdAt);
    });

  if (profileBadgesRow) {
    const badges = computeBadges(userPosts);
    profileBadgesRow.innerHTML = "";
    if (badges.length) {
      badges.forEach(b => {
        const chip = document.createElement("span");
        chip.className = "office-badge-chip";
        chip.title = b.hint;
        chip.textContent = `${b.emoji} ${b.label}`;
        profileBadgesRow.appendChild(chip);
      });
      profileBadgesRow.hidden = false;
    } else {
      profileBadgesRow.hidden = true;
    }
  }
  const totalLikes = userPosts.reduce(
    (sum, p) => sum + (Array.isArray(p.likedBy) ? p.likedBy.length : 0),
    0
  );
  const mediaPosts = userPosts.filter(p => getPostImages(p).length || p.videoURL);

  profilePostCount.textContent = String(userPosts.length);
  profileLikeCount.textContent = String(totalLikes);
  profileMediaCount.textContent = String(mediaPosts.length);

  if (isOwner && userProfileCache.has(uid)) {
    renderProfileCompletion(userProfileCache.get(uid), userPosts);
  }

  profileTabs.forEach(tab => {
    const isActive = tab.dataset.tab === activeProfileTab;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  profilePostsPane.hidden = activeProfileTab !== "posts";
  profileAboutPane.hidden = activeProfileTab !== "about";
  profileMediaPane.hidden = activeProfileTab !== "photos";
  profileSavedPane.hidden = activeProfileTab !== "saved";

  if (activeProfileTab === "posts") {
    const emptyHtml = `<div class="empty-state">${ICONS.inbox}<h3>No posts yet</h3><p>Posts shared by this user will appear here.</p></div>`;
    reconcilePostList(profilePostsPane, userPosts, profileCardMap, profileCommentUnsubs, emptyHtml);
  } else {
    clearProfileCommentListeners();
  }

  if (activeProfileTab === "saved" && isOwner) {
    const bookmarks = getBookmarksSet();
    const savedPosts = allPosts.filter(p => bookmarks.has(p.id) && !getBlockedSet().has(p.uid));
    const emptyHtml = `<div class="empty-state">${ICONS.inbox}<h3>No saved posts yet</h3><p>Bookmark posts in the feed to revisit them here.</p></div>`;
    reconcilePostList(profileSavedPane, savedPosts, savedCardMap, savedCommentUnsubs, emptyHtml);
  } else {
    clearSavedCommentListeners();
  }

  if (activeProfileTab === "photos") {
    const mediaKey = mediaPosts
      .map(p => `${p.id}:${getPostImages(p).join(",")}:${p.videoURL || ""}`)
      .join("|");
    if (mediaKey !== lastProfileMediaKey) {
      lastProfileMediaKey = mediaKey;
      profileMediaPane.innerHTML = "";
      if (!mediaPosts.length) {
        profileMediaPane.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">${ICONS.image}<h3>No media yet</h3><p>Photos and videos from posts will show up here.</p></div>`;
      } else {
        mediaPosts.forEach(post => {
          const imgs = getPostImages(post);
          imgs.forEach(imgUrl => {
            const tile = document.createElement("div");
            tile.className = "media-tile";
            const img = document.createElement("img");
            img.src = imgUrl;
            img.alt = "Post media";
            img.loading = "lazy";
            img.addEventListener("click", () => openLightbox(imgUrl, imgs));
            img.addEventListener("error", () => {
              markFailedImageUrl(imgUrl);
              tile.remove();
            });
            tile.appendChild(img);
            profileMediaPane.appendChild(tile);
          });
          if (post.videoURL && safeUrl(post.videoURL)) {
            const tile = document.createElement("div");
            tile.className = "media-tile";
            const vid = document.createElement("video");
            vid.src = safeUrl(post.videoURL);
            vid.controls = true;
            vid.playsInline = true;
            vid.preload = "metadata";
            vid.addEventListener("error", () => tile.remove());
            tile.appendChild(vid);
            profileMediaPane.appendChild(tile);
          }
        });
      }
    }
  }
}

profileTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    activeProfileTab = tab.dataset.tab || "posts";
    if (viewedProfileUid) renderProfileTabs(viewedProfileUid);
  });
});

function triggerUpload(inputEl) {
  if (viewedProfileUid !== currentUser?.uid || isUploadingProfileMedia) return;
  inputEl?.click();
}

function bindProfileMediaKeyboard(el, inputEl) {
  el?.addEventListener("keydown", e => {
    if (viewedProfileUid !== currentUser?.uid) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerUpload(inputEl);
    }
  });
}

uploadAvatarBtn?.addEventListener("click", () => triggerUpload(avatarInput));
uploadCoverBtn?.addEventListener("click", () => triggerUpload(coverInput));
profileAvatar?.addEventListener("click", () => triggerUpload(avatarInput));
profileCover?.addEventListener("click", () => triggerUpload(coverInput));
bindProfileMediaKeyboard(profileAvatar, avatarInput);
bindProfileMediaKeyboard(profileCover, coverInput);

async function uploadProfileImage(rawFile, fieldName, storageKey, btnEl) {
  if (!rawFile || !currentUser || isUploadingProfileMedia) return;
  if (!rawFile.type || !rawFile.type.startsWith("image/")) {
    showToast("Please select a valid image file.", "error");
    return;
  }
  if (rawFile.size > 12 * 1024 * 1024) {
    showToast("Image must be 12 MB or smaller.", "error");
    return;
  }

  const uid = currentUser.uid;
  const token = authStateToken;
  isUploadingProfileMedia = true;
  const prevText = btnEl?.textContent;
  uploadAvatarBtn.disabled = true;
  uploadCoverBtn.disabled = true;
  if (btnEl) btnEl.textContent = "Uploading…";

  try {
    const file = await compressImage(rawFile, fieldName === "coverURL" ? 1600 : 800, 0.85);
    if (token !== authStateToken || currentUser?.uid !== uid) return;
    const fileRef = ref(storage, `${storageKey}/${uid}`);
    await uploadBytes(fileRef, file);
    if (token !== authStateToken || currentUser?.uid !== uid) return;
    const url = await getDownloadURL(fileRef);
    if (token !== authStateToken || currentUser?.uid !== uid) return;
    await setDoc(doc(db, "users", uid), { [fieldName]: url }, { merge: true });
    if (token !== authStateToken || currentUser?.uid !== uid) return;

    const merged = { ...(currentProfile || normalizeProfile(uid)), [fieldName]: url };
    cacheProfile(uid, merged);
    syncCurrentUserUI(merged);
    if (viewedProfileUid === uid) await renderProfileView(uid);
    renderFeed();
    showToast(fieldName === "photoURL" ? "Profile photo updated!" : "Cover photo updated!", "success");
  } catch (err) {
    if (token === authStateToken) {
      showToast(`Upload failed: ${err?.message || "Try again"}`, "error");
    }
  } finally {
    isUploadingProfileMedia = false;
    uploadAvatarBtn.disabled = false;
    uploadCoverBtn.disabled = false;
    if (btnEl) btnEl.textContent = prevText;
  }
}

avatarInput?.addEventListener("change", e => {
  const file = e.target.files?.[0];
  avatarInput.value = "";
  uploadProfileImage(file, "photoURL", "avatars", uploadAvatarBtn);
});

coverInput?.addEventListener("change", e => {
  const file = e.target.files?.[0];
  coverInput.value = "";
  uploadProfileImage(file, "coverURL", "covers", uploadCoverBtn);
});

/* Edit Profile Modal */
statusPresets?.querySelectorAll(".preset-chip").forEach(chip => {
  chip.addEventListener("click", () => {
    editStatusInput.value = chip.dataset.status || "";
    editStatusInput.focus();
  });
});

async function openEditProfileModal() {
  if (!currentUser) return;
  const uid = currentUser.uid;
  const token = authStateToken;
  saveFocus();
  const p = currentProfile || (await getUserProfile(uid));
  if (token !== authStateToken || currentUser?.uid !== uid) return;
  editUsernameInput.value = p.username || "";
  editRoleInput.value = p.role || "";
  editStatusInput.value = p.statusText || "";
  editBioInput.value = p.bio || "";
  editProfileModal.hidden = false;
  editUsernameInput.focus();
}

editProfileBtn?.addEventListener("click", openEditProfileModal);
closeEditModalBtn?.addEventListener("click", () => {
  editProfileModal.hidden = true;
  restoreFocus();
});
cancelEditModalBtn?.addEventListener("click", () => {
  editProfileModal.hidden = true;
  restoreFocus();
});
editProfileModal?.addEventListener("click", e => {
  if (e.target === editProfileModal) {
    editProfileModal.hidden = true;
    restoreFocus();
  }
});

editProfileForm?.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;
  const uid = currentUser.uid;
  const token = authStateToken;
  const newName = editUsernameInput.value.trim();
  if (!newName) {
    showToast("Display name cannot be empty.", "error");
    return;
  }

  saveProfileBtn.disabled = true;
  saveProfileBtn.textContent = "Saving…";

  const patch = {
    username: newName,
    role: editRoleInput.value.trim(),
    statusText: editStatusInput.value.trim(),
    bio: editBioInput.value.trim()
  };

  try {
    await setDoc(doc(db, "users", uid), patch, { merge: true });
    if (token !== authStateToken || currentUser?.uid !== uid) return;
    const merged = { ...(currentProfile || normalizeProfile(uid)), ...patch };
    cacheProfile(uid, merged);
    syncCurrentUserUI(merged);
    if (viewedProfileUid === uid) await renderProfileView(uid);
    renderFeed();
    editProfileModal.hidden = true;
    restoreFocus();
    showToast("Profile updated!", "success");
  } catch (err) {
    if (token === authStateToken) {
      showToast(`Failed to save profile: ${err?.message || "Try again"}`, "error");
    }
  } finally {
    saveProfileBtn.disabled = false;
    saveProfileBtn.textContent = "Save Changes";
  }
});

/* =========================================================
   Team Chat (Global Lounge + 1-on-1 DMs + Unread Badge)
========================================================= */
function getDmRoomId(uidA, uidB) {
  return `dm_${[uidA, uidB].sort().join("_")}`;
}

function getLastReadChatMs() {
  if (!currentUser) return 0;
  return Number(localStorage.getItem(`chatLastRead_${currentUser.uid}`) || 0);
}

function updateChatBadge() {
  if (!currentUser) return;
  const lastRead = getLastReadChatMs();
  const blocked = getBlockedSet();
  const unread = chatMessagesGlobal.filter(
    m => m.uid !== currentUser.uid && !blocked.has(m.uid) && tsToMillis(m.createdAt) > lastRead
  ).length;
  const label = unread > 9 ? "9+" : String(unread);
  [navChatBadge, bottomChatBadge].forEach(b => {
    if (!b) return;
    b.hidden = unread === 0 || (chatPanel.classList.contains("open") && chatMode === "global");
    b.textContent = label;
  });
}

function markChatRead() {
  if (!currentUser) return;
  const newest = chatMessagesGlobal.reduce((max, m) => Math.max(max, tsToMillis(m.createdAt)), 0);
  if (newest > getLastReadChatMs()) {
    localStorage.setItem(`chatLastRead_${currentUser.uid}`, String(newest));
  }
  updateChatBadge();
}

function clearChatReply() {
  activeChatReply = null;
  if (chatReplyPreview) chatReplyPreview.hidden = true;
}

cancelChatReplyBtn?.addEventListener("click", clearChatReply);

function updateChatOlderButton() {
  if (!chatOlderWrap) return;
  if (chatMode === "global") {
    chatOlderWrap.hidden = !hasMoreGlobalChat;
  } else if (activeDmPartnerUid) {
    chatOlderWrap.hidden = !hasMoreDmChat;
  } else {
    chatOlderWrap.hidden = true;
  }
}

loadOlderChatBtn?.addEventListener("click", () => {
  if (chatMode === "global") {
    chatLimitGlobal += CHAT_PAGE_LIMIT;
    unsubChatGlobal?.();
    unsubChatGlobal = listenToGlobalChat();
  } else if (activeDmPartnerUid) {
    chatLimitDm += CHAT_PAGE_LIMIT;
    openDmWith(activeDmPartnerUid, { keepLimit: true });
  }
});

function renderChatMessagesList(messages, roomPath) {
  const wasNearBottom =
    forceScrollChat || chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 80;
  forceScrollChat = false;

  const blocked = getBlockedSet();
  const visible = messages.filter(m => !blocked.has(m.uid) && !pendingDeletes.has(`chat:${roomPath}:${m.id}`));

  chatList.innerHTML = "";
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "chat-empty";
    empty.textContent =
      roomPath === "global"
        ? "No messages yet. Say hello to the team!"
        : "No messages yet. Start the conversation!";
    chatList.appendChild(empty);
    return;
  }

  visible.forEach(data => {
    const mine = data.uid === currentUser?.uid;
    const sender = userProfileCache.get(data.uid) || { username: "User" };
    const senderLabel = mine ? "You" : sender.username;
    const ms = tsToMillis(data.createdAt);
    const audioSrc = safeUrl(data.audioURL);
    const reactionsMap = data.reactions && typeof data.reactions === "object" ? data.reactions : {};

    const msg = document.createElement("div");
    msg.className = `chat-msg ${mine ? "mine" : ""}`;

    const quoteHtml = data.replyTo?.snippet
      ? `<div class="chat-quote"><strong>${safeText(data.replyTo.author || "Reply")}:</strong> ${safeText(data.replyTo.snippet)}</div>`
      : "";

    const reactionsHtml = REACTION_DEFS.map(r => {
      const list = Array.isArray(reactionsMap[r.key]) ? reactionsMap[r.key] : [];
      const active = currentUser ? list.includes(currentUser.uid) : false;
      return `<button type="button" class="chat-react-btn ${active ? "active" : ""}" data-react-key="${r.key}" title="${r.label}">${r.emoji}${list.length ? ` ${list.length}` : ""}</button>`;
    }).join("");

    msg.innerHTML = `
      <div class="chat-meta">
        <span class="chat-name">${safeText(senderLabel)}</span>
        <time data-ts="${ms}">${timeAgo(data.createdAt)}</time>
        <button class="chat-action-mini chat-reply-btn" type="button" aria-label="Reply">${ICONS.reply}</button>
        ${mine ? `<button class="chat-delete-btn" type="button" aria-label="Delete message">${ICONS.trash}</button>` : ""}
      </div>
      <div class="chat-bubble">
        ${quoteHtml}
        ${data.text ? `<div>${formatRichText(data.text)}</div>` : ""}
        ${audioSrc ? `<audio controls preload="metadata" src="${safeText(audioSrc)}"></audio>` : ""}
      </div>
      <div class="chat-reactions-row">${reactionsHtml}</div>
    `;
    bindRichTextClicks(msg.querySelector(".chat-bubble"));

    if (!mine && !userProfileCache.has(data.uid)) {
      getUserProfile(data.uid).then(p => {
        if (!msg.isConnected) return;
        msg.querySelector(".chat-name").textContent = p.username;
      });
    }

    msg.querySelector(".chat-reply-btn")?.addEventListener("click", () => {
      activeChatReply = {
        id: data.id,
        author: senderLabel,
        snippet: (data.text || (audioSrc ? "Voice note" : "")).slice(0, 80)
      };
      chatReplyAuthor.textContent = `Replying to ${activeChatReply.author}`;
      chatReplySnippet.textContent = activeChatReply.snippet;
      chatReplyPreview.hidden = false;
      chatInput?.focus();
    });

    msg.querySelectorAll(".chat-react-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        if (!currentUser) return;
        const rKey = btn.dataset.reactKey;
        const list = Array.isArray(reactionsMap[rKey]) ? reactionsMap[rKey] : [];
        const hasReacted = list.includes(currentUser.uid);
        try {
          await updateDoc(doc(db, "chats", roomPath, "messages", data.id), {
            [`reactions.${rKey}`]: hasReacted ? arrayRemove(currentUser.uid) : arrayUnion(currentUser.uid)
          });
        } catch (err) {
          showToast(`Reaction failed: ${err?.message || "Try again"}`, "error");
        }
      });
    });

    msg.querySelector(".chat-delete-btn")?.addEventListener("click", () => {
      scheduleSoftDelete({
        key: `chat:${roomPath}:${data.id}`,
        message: "Message deleted",
        onHide: () => renderActiveChatMessages(),
        onRestore: () => renderActiveChatMessages(),
        onCommit: async () => {
          await deleteDoc(doc(db, "chats", roomPath, "messages", data.id));
          if (data.audioURL) {
            try {
              deleteObject(ref(storage, data.audioURL)).catch(() => {});
            } catch {}
          }
        }
      });
    });

    chatList.appendChild(msg);
  });

  if (wasNearBottom) chatList.scrollTop = chatList.scrollHeight;
}

function renderActiveChatMessages() {
  updateChatOlderButton();
  if (chatMode === "global") {
    chatBackBtn.hidden = true;
    chatHeaderTitle.textContent = "Team Chat";
    chatHeaderSubtitle.textContent = "Global lounge";
    dmDirectory.hidden = true;
    chatList.hidden = false;
    chatForm.hidden = false;
    renderChatMessagesList(chatMessagesGlobal, "global");
    if (chatPanel.classList.contains("open")) markChatRead();
  } else if (activeDmPartnerUid) {
    const partner = userProfileCache.get(activeDmPartnerUid) || { username: "Colleague" };
    chatBackBtn.hidden = false;
    chatHeaderTitle.textContent = partner.username;
    chatHeaderSubtitle.textContent = "Direct message";
    dmDirectory.hidden = true;
    chatList.hidden = false;
    chatForm.hidden = false;
    renderChatMessagesList(chatMessagesDm, getDmRoomId(currentUser.uid, activeDmPartnerUid));
  } else {
    chatBackBtn.hidden = true;
    chatHeaderTitle.textContent = "Direct Messages";
    chatHeaderSubtitle.textContent = "Choose a colleague";
    dmDirectory.hidden = false;
    chatList.hidden = true;
    chatForm.hidden = true;
    clearChatReply();
    if (chatTypingIndicator) chatTypingIndicator.hidden = true;
    renderDmDirectory();
  }
}

async function renderDmDirectory() {
  if (!currentUser) return;
  const uid = currentUser.uid;
  const token = authStateToken;
  await loadUsersDirectory();
  if (token !== authStateToken || currentUser?.uid !== uid || chatMode !== "dms" || activeDmPartnerUid) {
    return;
  }
  const blocked = getBlockedSet();
  const users = [...userProfileCache.values()]
    .filter(u => u.uid && u.uid !== uid && !blocked.has(u.uid))
    .sort((a, b) => (a.username || "").localeCompare(b.username || ""));

  dmDirectory.innerHTML = "";
  if (!users.length) {
    dmDirectory.innerHTML = `<div class="chat-empty">No other users found yet.</div>`;
    return;
  }

  users.forEach(u => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "dm-user-row";
    row.innerHTML = `
      <div class="avatar" style="width:36px;height:36px;font-size:14px;"></div>
      <div class="dm-user-meta">
        <strong>${safeText(u.username)}</strong>
        <span>${safeText(u.statusText || u.role || DEFAULT_ROLE_LABEL)}</span>
      </div>
      <span class="dm-unread-dot" hidden></span>
    `;
    setAvatarElement(row.querySelector(".avatar"), u);
    row.addEventListener("click", () => openDmWith(u.uid));
    dmDirectory.appendChild(row);

    // Lightweight best-effort unread count check per colleague
    const lastRead = Number(localStorage.getItem(`chatLastReadDm_${uid}_${u.uid}`) || 0);
    const roomId = getDmRoomId(uid, u.uid);
    getDocs(query(collection(db, "chats", roomId, "messages"), orderBy("createdAt", "desc"), limit(15)))
      .then(snap => {
        if (!row.isConnected || token !== authStateToken) return;
        const unread = snap.docs.filter(d => {
          const dd = d.data();
          return dd.uid !== uid && tsToMillis(dd.createdAt) > lastRead;
        }).length;
        const badge = row.querySelector(".dm-unread-dot");
        if (badge && unread > 0) {
          badge.textContent = unread > 9 ? "9+" : String(unread);
          badge.hidden = false;
        }
      })
      .catch(() => {});
  });
}

function markDmRead(partnerUid) {
  if (!currentUser || !partnerUid) return;
  const key = `chatLastReadDm_${currentUser.uid}_${partnerUid}`;
  const prev = Number(localStorage.getItem(key) || 0);
  const newest = chatMessagesDm.reduce((max, m) => Math.max(max, tsToMillis(m.createdAt)), 0);
  if (newest > prev) {
    localStorage.setItem(key, String(newest));
  }
}

function listenToRoomTyping(roomId) {
  unsubChatTyping?.();
  unsubChatTyping = null;
  if (chatTypingIndicator) chatTypingIndicator.hidden = true;
  if (!currentUser || !roomId) return;

  unsubChatTyping = onSnapshot(
    collection(db, "chats", roomId, "typing"),
    snap => {
      if (!chatTypingIndicator || !chatPanel?.classList.contains("open")) return;
      const now = Date.now();
      const names = snap.docs
        .filter(d => d.id !== currentUser?.uid)
        .map(d => d.data())
        .filter(data => tsToMillis(data.updatedAt) > now - 6000)
        .map(data => data.username || "Someone");
      if (names.length) {
        chatTypingIndicator.textContent =
          names.length === 1 ? `${names[0]} is typing…` : `${names.slice(0, 2).join(", ")} typing…`;
        chatTypingIndicator.hidden = false;
      } else {
        chatTypingIndicator.hidden = true;
      }
    },
    () => {}
  );
}

function sendTypingSignal(roomId, isTyping = true) {
  if (!currentUser || !roomId) return;
  const now = Date.now();
  if (isTyping && now - lastTypingSentAt < 2800) return;
  lastTypingSentAt = isTyping ? now : 0;
  const typingRef = doc(db, "chats", roomId, "typing", currentUser.uid);
  if (isTyping) {
    setDoc(typingRef, {
      username: currentProfile?.username || "Someone",
      updatedAt: serverTimestamp()
    }).catch(() => {});
  } else {
    deleteDoc(typingRef).catch(() => {});
  }
}

function openDmWith(partnerUid, { keepLimit = false } = {}) {
  if (!currentUser || !partnerUid || partnerUid === currentUser.uid) return;
  if (!keepLimit) chatLimitDm = CHAT_PAGE_LIMIT;
  activeDmPartnerUid = partnerUid;
  chatMode = "dms";
  chatModeTabs.forEach(t => {
    const active = t.dataset.chatMode === "dms";
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", String(active));
  });

  unsubChatDm?.();
  if (!keepLimit) chatMessagesDm = [];
  const roomId = getDmRoomId(currentUser.uid, partnerUid);
  unsubChatDm = onSnapshot(
    query(collection(db, "chats", roomId, "messages"), orderBy("createdAt", "desc"), limit(chatLimitDm + 1)),
    snap => {
      hasMoreDmChat = snap.docs.length > chatLimitDm;
      chatMessagesDm = snap.docs
        .slice(0, chatLimitDm)
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsToMillis(a.createdAt) - tsToMillis(b.createdAt));
      if (chatMode === "dms" && activeDmPartnerUid === partnerUid) {
        if (chatPanel.classList.contains("open")) markDmRead(partnerUid);
        renderActiveChatMessages();
      }
    },
    () => {
      if (chatMode === "dms" && activeDmPartnerUid === partnerUid) {
        chatList.innerHTML = `<div class="chat-empty">Unable to load direct messages right now.</div>`;
      }
    }
  );
  listenToRoomTyping(roomId);

  chatPanel.classList.add("open");
  renderActiveChatMessages();
  setActiveNav(profilePage.style.display === "block" ? "profile" : "feed");
  setTimeout(() => chatInput?.focus(), 120);
}

chatModeTabs.forEach(tab => {
  tab.addEventListener("click", () => {
    chatMode = tab.dataset.chatMode || "global";
    chatModeTabs.forEach(t => {
      const active = t === tab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    if (chatMode === "global") {
      unsubChatDm?.();
      unsubChatDm = null;
      activeDmPartnerUid = null;
      listenToRoomTyping("global");
    } else {
      unsubChatTyping?.();
      unsubChatTyping = null;
      if (chatTypingIndicator) chatTypingIndicator.hidden = true;
    }
    clearChatReply();
    renderActiveChatMessages();
  });
});

chatBackBtn?.addEventListener("click", () => {
  unsubChatDm?.();
  unsubChatDm = null;
  unsubChatTyping?.();
  unsubChatTyping = null;
  activeDmPartnerUid = null;
  clearChatReply();
  renderActiveChatMessages();
});

function listenToGlobalChat() {
  listenToRoomTyping("global");
  return onSnapshot(
    query(collection(db, "chats", "global", "messages"), orderBy("createdAt", "desc"), limit(chatLimitGlobal + 1)),
    snap => {
      hasMoreGlobalChat = snap.docs.length > chatLimitGlobal;
      chatMessagesGlobal = snap.docs
        .slice(0, chatLimitGlobal)
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsToMillis(a.createdAt) - tsToMillis(b.createdAt));
      updateChatBadge();
      if (chatMode === "global") {
        renderActiveChatMessages();
      }
    },
    () => {
      if (chatMode === "global") {
        chatList.innerHTML = `<div class="chat-empty">Unable to load chat messages right now.</div>`;
      }
    }
  );
}

chatInput?.addEventListener("input", () => {
  const isDm = chatMode === "dms" && Boolean(activeDmPartnerUid);
  const roomPath = isDm ? getDmRoomId(currentUser.uid, activeDmPartnerUid) : "global";
  sendTypingSignal(roomPath, Boolean(chatInput.value.trim()));
  clearTimeout(typingClearTimer);
  typingClearTimer = window.setTimeout(() => sendTypingSignal(roomPath, false), 3500);
});

chatForm?.addEventListener("submit", async e => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !currentUser) return;

  const isDm = chatMode === "dms" && Boolean(activeDmPartnerUid);
  const roomPath = isDm ? getDmRoomId(currentUser.uid, activeDmPartnerUid) : "global";
  const replyMeta = activeChatReply ? { ...activeChatReply } : null;

  sendChatBtn.disabled = true;
  forceScrollChat = true;
  try {
    await addDoc(collection(db, "chats", roomPath, "messages"), {
      uid: currentUser.uid,
      text,
      replyTo: replyMeta,
      reactions: {},
      createdAt: serverTimestamp()
    });
    sendTypingSignal(roomPath, false);
    if (isDm) {
      tryCreateNotification(
        activeDmPartnerUid,
        `${currentProfile?.username || "Someone"} sent you a message`
      );
    }
    chatInput.value = "";
    clearChatReply();
    closeMentionPopup();
  } catch (err) {
    forceScrollChat = false;
    showToast(`Message failed: ${err?.message || "Try again"}`, "error");
  } finally {
    sendChatBtn.disabled = false;
    if (chatPanel?.classList.contains("open") && !chatForm.hidden) {
      chatInput.focus();
    }
  }
});

/* =========================================================
   Daily Office Mood Check-in
========================================================= */
function renderDailyMoodBar() {
  if (!dailyMoodCard || !dailyMoodGrid) return;
  if (!currentUser || profilePage.style.display === "block") {
    dailyMoodCard.hidden = true;
    return;
  }
  dailyMoodCard.hidden = false;

  const counts = {};
  DAILY_MOOD_DEFS.forEach(d => {
    counts[d.key] = 0;
  });
  let total = 0;
  Object.values(dailyMoodVotes).forEach(k => {
    if (counts[k] !== undefined) {
      counts[k]++;
      total++;
    }
  });
  const myMood = dailyMoodVotes[currentUser.uid] || "";
  moodVoteTotal.textContent = total ? `${total} checked in` : "Check in today";

  dailyMoodGrid.innerHTML = "";
  DAILY_MOOD_DEFS.forEach(def => {
    const pct = total ? Math.round((counts[def.key] / total) * 100) : 0;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `mood-btn ${myMood === def.key ? "active" : ""}`;
    btn.innerHTML = `
      <span class="mood-btn-bar" style="width:${pct}%"></span>
      <span class="mood-btn-content">
        <span class="mood-btn-top"><span>${def.emoji}</span><span class="mood-btn-pct">${total ? `${pct}%` : ""}</span></span>
        <span class="mood-btn-label">${safeText(def.label)}</span>
      </span>
    `;
    btn.addEventListener("click", () => voteDailyMood(def.key));
    dailyMoodGrid.appendChild(btn);
  });
}

async function voteDailyMood(moodKey) {
  if (!currentUser) return;
  const dateKey = todayDateKey();
  const prev = dailyMoodVotes[currentUser.uid];
  dailyMoodVotes = { ...dailyMoodVotes, [currentUser.uid]: moodKey };
  try {
    localStorage.setItem(`mood_${dateKey}_${currentUser.uid}`, moodKey);
  } catch {}
  renderDailyMoodBar();

  try {
    await setDoc(
      doc(db, "dailyMoods", dateKey),
      { votes: { [currentUser.uid]: moodKey }, updatedAt: serverTimestamp() },
      { merge: true }
    );
  } catch {
    if (prev) {
      dailyMoodVotes = { ...dailyMoodVotes, [currentUser.uid]: prev };
    }
    showToast("Saved vibe locally (Firestore rules pending).", "info", 2400);
  }
}

function listenToDailyMood() {
  unsubDailyMood?.();
  unsubDailyMood = null;
  if (!currentUser) return;
  const dateKey = todayDateKey();
  const localMood = localStorage.getItem(`mood_${dateKey}_${currentUser.uid}`);
  if (localMood) {
    dailyMoodVotes = { [currentUser.uid]: localMood };
  }
  renderDailyMoodBar();

  unsubDailyMood = onSnapshot(
    doc(db, "dailyMoods", dateKey),
    snap => {
      const serverVotes = snap.exists() ? snap.data().votes || {} : {};
      dailyMoodVotes = { ...dailyMoodVotes, ...serverVotes };
      renderDailyMoodBar();
    },
    () => {
      renderDailyMoodBar();
    }
  );
}

/* =========================================================
   Meeting Cost Calculator, Jargon Generator & Meme Maker
========================================================= */
function updateMeetingCalcUI() {
  const attendees = Number(calcAttendees?.value || 0);
  const ratePerHour = Number(calcRate?.value || 0);
  const minutes = Number(calcMinutes?.value || 0);
  const { totalCost, chaiCups, samosaPlates } = computeMeetingCost({ attendees, ratePerHour, minutes });
  if (calcTotalValue) calcTotalValue.textContent = `₹${totalCost.toLocaleString("en-IN")}`;
  if (calcFunEquiv) {
    calcFunEquiv.textContent = `That’s ${chaiCups.toLocaleString("en-IN")} cups of chai or ${samosaPlates.toLocaleString("en-IN")} plates of samosa.`;
  }
}

openMeetingCalcBtn?.addEventListener("click", () => {
  saveFocus();
  updateMeetingCalcUI();
  meetingCalcModal.hidden = false;
  calcAttendees?.focus();
});
closeMeetingCalcBtn?.addEventListener("click", () => {
  meetingCalcModal.hidden = true;
  restoreFocus();
});
meetingCalcModal?.addEventListener("click", e => {
  if (e.target === meetingCalcModal) {
    meetingCalcModal.hidden = true;
    restoreFocus();
  }
});
[calcAttendees, calcRate, calcMinutes].forEach(el => el?.addEventListener("input", updateMeetingCalcUI));

shareMeetingCalcBtn?.addEventListener("click", () => {
  const attendees = Number(calcAttendees?.value || 0);
  const minutes = Number(calcMinutes?.value || 0);
  const { totalCost, chaiCups } = computeMeetingCost({
    attendees,
    ratePerHour: Number(calcRate?.value || 0),
    minutes
  });
  const text = `Our ${minutes}-min "quick sync" with ${attendees} people just cost ₹${totalCost.toLocaleString("en-IN")} (~${chaiCups.toLocaleString("en-IN")} cups of chai). Could've been an email! #meeting #corporate`;
  meetingCalcModal.hidden = true;
  showFeedView();
  postInput.value = text.slice(0, 500);
  saveComposerDraft();
  updateComposerState();
  postInput.focus();
  showToast("Added to composer — hit Post!", "success", 2200);
});

function renderJargonModal() {
  if (!jargonTabs || !jargonList) return;
  jargonTabs.innerHTML = "";
  JARGON_CATEGORIES.forEach(cat => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `tag-filter-pill ${cat.key === activeJargonCategory ? "active" : ""}`;
    btn.textContent = cat.label;
    btn.addEventListener("click", () => {
      activeJargonCategory = cat.key;
      renderJargonModal();
    });
    jargonTabs.appendChild(btn);
  });

  const activeCat = JARGON_CATEGORIES.find(c => c.key === activeJargonCategory) || JARGON_CATEGORIES[0];
  jargonList.innerHTML = "";
  activeCat.items.forEach(item => {
    const card = document.createElement("div");
    card.className = "jargon-card";
    card.innerHTML = `
      <span class="jargon-prompt">${safeText(item.prompt)}</span>
      <p class="jargon-polite">${safeText(item.polite)}</p>
      <div class="jargon-actions">
        <button type="button" class="btn btn-secondary btn-xs copy-jargon">Copy</button>
        <button type="button" class="btn btn-primary btn-xs use-jargon">Use in Post</button>
      </div>
    `;
    card.querySelector(".copy-jargon")?.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(item.polite);
        showToast("Copied to clipboard!", "success", 1800);
      } catch {
        showToast("Clipboard unavailable", "error");
      }
    });
    card.querySelector(".use-jargon")?.addEventListener("click", () => {
      jargonModal.hidden = true;
      showFeedView();
      postInput.value = item.polite.slice(0, 500);
      saveComposerDraft();
      updateComposerState();
      postInput.focus();
    });
    jargonList.appendChild(card);
  });
}

openJargonBtn?.addEventListener("click", () => {
  saveFocus();
  renderJargonModal();
  jargonModal.hidden = false;
});
closeJargonBtn?.addEventListener("click", () => {
  jargonModal.hidden = true;
  restoreFocus();
});
jargonModal?.addEventListener("click", e => {
  if (e.target === jargonModal) {
    jargonModal.hidden = true;
    restoreFocus();
  }
});

function getActiveMemeTemplate() {
  return MEME_TEMPLATES.find(t => t.key === activeMemeTemplateKey) || MEME_TEMPLATES[0];
}

function redrawMemeCanvas() {
  if (!memeCanvas) return;
  drawMemeCard(
    memeCanvas,
    getActiveMemeTemplate(),
    memeTitleInput?.value,
    memeBodyInput?.value,
    memeFooterInput?.value
  );
}

function openMemeModal() {
  saveFocus();
  const tpl = getActiveMemeTemplate();
  if (memeTemplatesBar) {
    memeTemplatesBar.innerHTML = "";
    MEME_TEMPLATES.forEach(t => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tag-filter-pill ${t.key === activeMemeTemplateKey ? "active" : ""}`;
      btn.textContent = t.label;
      btn.addEventListener("click", () => {
        activeMemeTemplateKey = t.key;
        memeTitleInput.value = t.defaultTitle;
        memeBodyInput.value = t.defaultBody;
        memeFooterInput.value = t.defaultFooter;
        openMemeModal();
      });
      memeTemplatesBar.appendChild(btn);
    });
  }
  if (!memeTitleInput.value) memeTitleInput.value = tpl.defaultTitle;
  if (!memeBodyInput.value) memeBodyInput.value = tpl.defaultBody;
  if (!memeFooterInput.value) memeFooterInput.value = tpl.defaultFooter;
  redrawMemeCanvas();
  memeModal.hidden = false;
}

openMemeBtn?.addEventListener("click", openMemeModal);
composerMemeBtn?.addEventListener("click", openMemeModal);
closeMemeBtn?.addEventListener("click", () => {
  memeModal.hidden = true;
  restoreFocus();
});
memeModal?.addEventListener("click", e => {
  if (e.target === memeModal) {
    memeModal.hidden = true;
    restoreFocus();
  }
});
[memeTitleInput, memeBodyInput, memeFooterInput].forEach(el => el?.addEventListener("input", redrawMemeCanvas));

downloadMemeBtn?.addEventListener("click", () => {
  memeCanvas?.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `corporate-majdoor-${activeMemeTemplateKey}.png`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
});

attachMemeBtn?.addEventListener("click", () => {
  memeCanvas?.toBlob(blob => {
    if (!blob) return;
    const file = new File([blob], `office-card-${Date.now()}.png`, { type: "image/png" });
    memeModal.hidden = true;
    showFeedView();
    attachImageFiles([file]);
    showToast("Office card attached to post!", "success", 2200);
  }, "image/png");
});

/* =========================================================
   Followers / Following Directory Modal
========================================================= */
async function openConnectionsModal(tab = "following") {
  if (!currentUser || !viewedProfileUid) return;
  activeConnectionsTab = tab;
  saveFocus();
  connectionsModal.hidden = false;
  connectionsList.innerHTML = `<div class="chat-empty">Loading…</div>`;
  await loadUsersDirectory();
  renderConnectionsModal();
}

function renderConnectionsModal() {
  if (!connectionsTabs || !connectionsList || !viewedProfileUid) return;
  connectionsTabs.querySelectorAll(".chat-mode-tab").forEach(btn => {
    const active = btn.dataset.connTab === activeConnectionsTab;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  const targetProfile = userProfileCache.get(viewedProfileUid);
  let uids = [];
  if (activeConnectionsTab === "following") {
    uids = Array.isArray(targetProfile?.following) ? targetProfile.following : [];
  } else {
    uids = [...userProfileCache.values()]
      .filter(u => Array.isArray(u.following) && u.following.includes(viewedProfileUid))
      .map(u => u.uid);
  }

  const blocked = getBlockedSet();
  const visibleUsers = uids
    .filter(id => id && !blocked.has(id))
    .map(id => userProfileCache.get(id) || { uid: id, username: "Colleague" });

  connectionsList.innerHTML = "";
  if (!visibleUsers.length) {
    connectionsList.innerHTML = `<div class="chat-empty">No ${activeConnectionsTab} yet.</div>`;
    return;
  }

  visibleUsers.forEach(u => {
    const row = document.createElement("div");
    row.className = "connection-row";
    const isMe = u.uid === currentUser?.uid;
    const isFollowing = getFollowingSet().has(u.uid);
    row.innerHTML = `
      <div class="avatar" style="width:36px;height:36px;font-size:13px;"></div>
      <button type="button" class="connection-info">
        <strong>${safeText(u.username)}</strong>
        <span>${safeText(u.role || u.statusText || DEFAULT_ROLE_LABEL)}</span>
      </button>
      ${!isMe ? `<button type="button" class="btn btn-xs ${isFollowing ? "btn-secondary" : "btn-primary"} conn-follow-btn">${isFollowing ? "Following" : "Follow"}</button>` : ""}
    `;
    setAvatarElement(row.querySelector(".avatar"), u);
    row.querySelector(".connection-info")?.addEventListener("click", () => {
      connectionsModal.hidden = true;
      openProfile(u.uid);
    });
    row.querySelector(".conn-follow-btn")?.addEventListener("click", async () => {
      await toggleFollowUser(u.uid);
      renderConnectionsModal();
    });
    connectionsList.appendChild(row);
  });
}

connectionsTabs?.querySelectorAll(".chat-mode-tab").forEach(btn => {
  btn.addEventListener("click", () => {
    activeConnectionsTab = btn.dataset.connTab || "following";
    renderConnectionsModal();
  });
});
profileFollowingBtn?.addEventListener("click", () => openConnectionsModal("following"));
profileFollowersBtn?.addEventListener("click", () => openConnectionsModal("followers"));
closeConnectionsBtn?.addEventListener("click", () => {
  connectionsModal.hidden = true;
  restoreFocus();
});
connectionsModal?.addEventListener("click", e => {
  if (e.target === connectionsModal) {
    connectionsModal.hidden = true;
    restoreFocus();
  }
});

/* =========================================================
   Voice Notes (MediaRecorder for Posts & Chat)
========================================================= */
function clearVoiceNote() {
  if (selectedVoiceNote?.objectUrl) {
    URL.revokeObjectURL(selectedVoiceNote.objectUrl);
  }
  selectedVoiceNote = null;
  if (postAudioPreview) postAudioPreview.src = "";
  if (postAudioDuration) postAudioDuration.textContent = "";
  if (voicePreview) voicePreview.hidden = true;
  updateComposerState();
}

function stopActiveRecording() {
  clearInterval(recordingTimer);
  recordingTimer = null;
  if (activeMediaRecorder && activeMediaRecorder.state !== "inactive") {
    activeMediaRecorder.stop();
  }
  voiceRecordBtn?.classList.remove("recording");
  voiceRecordBtn?.setAttribute("aria-pressed", "false");
  if (voiceRecordLabel) voiceRecordLabel.textContent = "Voice";
  chatVoiceBtn?.classList.remove("recording");
}

async function toggleVoiceRecording(target) {
  if (activeMediaRecorder && activeMediaRecorder.state === "recording") {
    stopActiveRecording();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    showToast("Voice recording is not supported in this browser.", "error");
    return;
  }
  if (!currentUser) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recordingSeconds = 0;
    recordingTarget = target;
    const recorder = new MediaRecorder(stream);
    activeMediaRecorder = recorder;

    recorder.ondataavailable = ev => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onstop = async () => {
      stream.getTracks().forEach(t => t.stop());
      const durationSec = Math.max(1, recordingSeconds);
      const mimeType = recorder.mimeType || "audio/webm";
      const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(chunks, { type: mimeType });
      activeMediaRecorder = null;

      if (!blob.size) return;
      if (blob.size > MAX_VOICE_BYTES) {
        showToast("Voice note exceeds 3 MB limit.", "error");
        return;
      }

      if (recordingTarget === "post") {
        clearVoiceNote();
        const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: mimeType });
        const objectUrl = URL.createObjectURL(blob);
        selectedVoiceNote = { blob, file, objectUrl, durationSec };
        postAudioPreview.src = objectUrl;
        postAudioDuration.textContent = formatDurationSec(durationSec);
        voicePreview.hidden = false;
        updateComposerState();
      } else if (recordingTarget === "chat" && currentUser) {
        const uid = currentUser.uid;
        const isDm = chatMode === "dms" && Boolean(activeDmPartnerUid);
        const roomPath = isDm ? getDmRoomId(uid, activeDmPartnerUid) : "global";
        try {
          const audioRef = ref(storage, `audio/${uid}/chat-${Date.now()}.${ext}`);
          await uploadBytes(audioRef, blob);
          const audioURL = await getDownloadURL(audioRef);
          await addDoc(collection(db, "chats", roomPath, "messages"), {
            uid,
            text: "",
            audioURL,
            audioDuration: durationSec,
            replyTo: activeChatReply ? { ...activeChatReply } : null,
            reactions: {},
            createdAt: serverTimestamp()
          });
          clearChatReply();
          forceScrollChat = true;
          showToast("Voice note sent!", "success", 1800);
        } catch (err) {
          showToast(`Voice upload failed: ${err?.message || "Try again"}`, "error");
        }
      }
    };

    recorder.start();
    if (target === "post") {
      voiceRecordBtn?.classList.add("recording");
      voiceRecordBtn?.setAttribute("aria-pressed", "true");
      if (voiceRecordLabel) voiceRecordLabel.textContent = "0:00";
    } else {
      chatVoiceBtn?.classList.add("recording");
    }

    recordingTimer = window.setInterval(() => {
      recordingSeconds++;
      if (target === "post" && voiceRecordLabel) {
        voiceRecordLabel.textContent = formatDurationSec(recordingSeconds);
      }
      if (recordingSeconds >= MAX_VOICE_SECONDS) {
        stopActiveRecording();
      }
    }, 1000);
  } catch {
    showToast("Microphone permission denied or unavailable.", "error");
  }
}

voiceRecordBtn?.addEventListener("click", () => toggleVoiceRecording("post"));
chatVoiceBtn?.addEventListener("click", () => toggleVoiceRecording("chat"));
removeVoiceBtn?.addEventListener("click", clearVoiceNote);

/* =========================================================
   Composer Draft Auto-Save, Drag-and-Drop & Image Paste
========================================================= */
function getDraftKey() {
  return currentUser ? `composerDraft_${currentUser.uid}` : "";
}

function saveComposerDraft() {
  const key = getDraftKey();
  if (!key) return;
  const text = postInput?.value || "";
  if (!text.trim() && !selectedComposerTag && !isAnonymousPost) {
    localStorage.removeItem(key);
    if (draftStatusHint) draftStatusHint.hidden = true;
    return;
  }
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ text, tag: selectedComposerTag, isAnonymous: isAnonymousPost })
    );
    if (draftStatusHint) {
      draftStatusHint.textContent = "Draft saved";
      draftStatusHint.hidden = false;
    }
  } catch {}
}

function restoreComposerDraft() {
  const key = getDraftKey();
  if (!key) return;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (draft.text) postInput.value = String(draft.text).slice(0, 500);
    if (draft.tag) {
      selectedComposerTag = String(draft.tag);
      composerTags?.querySelectorAll(".tag-chip").forEach(c => {
        c.classList.toggle("active", c.dataset.tag === selectedComposerTag);
      });
    }
    if (draft.isAnonymous) {
      isAnonymousPost = true;
      anonToggleBtn?.classList.add("active");
      anonToggleBtn?.setAttribute("aria-pressed", "true");
    }
    if (draftStatusHint && (draft.text || draft.tag)) {
      draftStatusHint.textContent = "Draft restored";
      draftStatusHint.hidden = false;
    }
    updateComposerState();
  } catch {}
}

function clearComposerDraft() {
  const key = getDraftKey();
  if (key) localStorage.removeItem(key);
  if (draftStatusHint) draftStatusHint.hidden = true;
}

postInput?.addEventListener("input", saveComposerDraft);
composerTags?.addEventListener("click", () => window.setTimeout(saveComposerDraft, 0));
anonToggleBtn?.addEventListener("click", () => window.setTimeout(saveComposerDraft, 0));

async function attachImageFiles(files) {
  const valid = [...files].filter(f => f && f.type && f.type.startsWith("image/"));
  if (!valid.length) return;
  if (selectedVideo) {
    showToast("Remove the video before attaching photos.", "info");
    return;
  }
  const remaining = MAX_POST_IMAGES - selectedImages.length;
  if (remaining <= 0) {
    showToast(`You can attach up to ${MAX_POST_IMAGES} photos.`, "info");
    return;
  }
  const token = mediaSelectionToken;
  const slice = valid.slice(0, remaining);
  for (const rawFile of slice) {
    const file = await compressImage(rawFile, 1400, 0.82);
    if (token !== mediaSelectionToken || !currentUser) return;
    if (selectedImages.length >= MAX_POST_IMAGES) break;
    selectedImages.push({ file, objectUrl: URL.createObjectURL(file) });
  }
  if (selectedImages.length && mediaPreview) mediaPreview.hidden = false;
  renderComposerImagesPreview();
  updateComposerState();
}

postInput?.addEventListener("paste", e => {
  const items = Array.from(e.clipboardData?.items || []);
  const imageFiles = items
    .filter(item => item.kind === "file" && item.type.startsWith("image/"))
    .map(item => item.getAsFile())
    .filter(Boolean);
  if (imageFiles.length) {
    e.preventDefault();
    attachImageFiles(imageFiles);
    showToast(`Pasted ${imageFiles.length} image${imageFiles.length > 1 ? "s" : ""}`, "info", 1800);
  }
});

let dragDepth = 0;
postSection?.addEventListener("dragenter", e => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  e.preventDefault();
  dragDepth++;
  if (composerDropOverlay) composerDropOverlay.hidden = false;
});
postSection?.addEventListener("dragover", e => {
  if (!e.dataTransfer?.types?.includes("Files")) return;
  e.preventDefault();
});
postSection?.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0 && composerDropOverlay) composerDropOverlay.hidden = true;
});
postSection?.addEventListener("drop", e => {
  e.preventDefault();
  dragDepth = 0;
  if (composerDropOverlay) composerDropOverlay.hidden = true;
  if (e.dataTransfer?.files?.length) {
    attachImageFiles(e.dataTransfer.files);
  }
});

/* =========================================================
   Feed Sort, Trending Hashtags & Deep-Link Highlight
========================================================= */
feedSortSelect?.addEventListener("change", () => {
  feedSortMode = feedSortSelect.value || "latest";
  renderFeed();
});

function renderTrendingHashtags() {
  if (!trendingTagsBar || !trendingTagsList) return;
  const tags = getTrendingHashtags(allPosts, getBlockedSet(), 6);
  if (!tags.length) {
    trendingTagsBar.hidden = true;
    return;
  }
  trendingTagsBar.hidden = false;
  trendingTagsList.innerHTML = "";
  tags.forEach(({ tag, count }) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `trending-pill ${activeHashtagFilter === tag ? "active" : ""}`;
    btn.textContent = `#${tag} (${count})`;
    btn.addEventListener("click", () => applyHashtagFilter(activeHashtagFilter === tag ? "" : tag));
    trendingTagsList.appendChild(btn);
  });
}

async function resolveDeepLinkPost() {
  if (!deepLinkPostId || deepLinkHandled || !currentUser) return;
  deepLinkHandled = true;
  let target = allPosts.find(p => p.id === deepLinkPostId);
  if (!target) {
    try {
      const snap = await getDoc(doc(db, "posts", deepLinkPostId));
      if (snap.exists()) {
        target = { id: snap.id, ...snap.data() };
        allPosts = [target, ...allPosts.filter(p => p.id !== target.id)];
        renderFeed();
      }
    } catch {}
  }
  const card = feed.querySelector(`[data-post-id="${CSS.escape(deepLinkPostId)}"]`);
  if (card) {
    card.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
    card.classList.add("deep-link-highlight");
    window.setTimeout(() => card.classList.remove("deep-link-highlight"), 2200);
  }
}

/* =========================================================
   Keyboard Shortcuts, Export Data & Delete Account
========================================================= */
function openShortcutsModal() {
  saveFocus();
  shortcutsModal.hidden = false;
}
openShortcutsBtn?.addEventListener("click", openShortcutsModal);
settingsShortcutsBtn?.addEventListener("click", () => {
  settingsModal.hidden = true;
  openShortcutsModal();
});
closeShortcutsBtn?.addEventListener("click", () => {
  shortcutsModal.hidden = true;
  restoreFocus();
});
shortcutsModal?.addEventListener("click", e => {
  if (e.target === shortcutsModal) {
    shortcutsModal.hidden = true;
    restoreFocus();
  }
});

function moveKbFocus(step) {
  const cards = Array.from(feed.querySelectorAll(".post"));
  if (!cards.length) return;
  const idx = cards.findIndex(c => c.dataset.postId === kbFocusedPostId);
  const nextIdx = idx === -1 ? (step > 0 ? 0 : cards.length - 1) : Math.max(0, Math.min(cards.length - 1, idx + step));
  cards.forEach(c => c.classList.remove("kb-focus"));
  const next = cards[nextIdx];
  kbFocusedPostId = next.dataset.postId;
  next.classList.add("kb-focus");
  next.scrollIntoView({ behavior: getScrollBehavior(), block: "center" });
}

exportDataBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  try {
    const uid = currentUser.uid;
    const pSnap = await getDocs(query(collection(db, "posts"), where("uid", "==", uid)));
    const payload = {
      exportedAt: new Date().toISOString(),
      email: currentUser.email || "",
      profile: currentProfile || normalizeProfile(uid),
      posts: pSnap.docs.map(d => ({ id: d.id, ...d.data() }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `corporate-majdoor-export-${todayDateKey()}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Data exported!", "success");
  } catch (err) {
    showToast(`Export failed: ${err?.message || "Try again"}`, "error");
  }
});

deleteAccountBtn?.addEventListener("click", async () => {
  if (!currentUser) return;
  const ok = await askConfirm(
    "This will delete your profile document and sign-in account permanently. This cannot be undone.",
    "Delete account?",
    "Delete Account"
  );
  if (!ok) return;
  const uid = currentUser.uid;
  const userObj = currentUser;
  try {
    await deleteDoc(doc(db, "users", uid)).catch(() => {});
    await deleteUser(userObj);
    showToast("Account deleted.", "info");
  } catch (err) {
    showToast(mapAuthError(err), "error", 5000);
  }
});

/* =========================================================
   Auth State Lifecycle
========================================================= */
onAuthStateChanged(auth, async user => {
  const token = ++authStateToken;
  currentUser = user;

  unsubPosts?.();
  unsubPosts = null;
  unsubNotifs?.();
  unsubNotifs = null;
  unsubChatGlobal?.();
  unsubChatGlobal = null;
  unsubChatDm?.();
  unsubChatDm = null;
  unsubDailyMood?.();
  unsubDailyMood = null;
  unsubChatTyping?.();
  unsubChatTyping = null;
  clearPendingDeletes();
  stopActiveRecording();
  if (relativeTimeTimer) {
    clearInterval(relativeTimeTimer);
    relativeTimeTimer = null;
  }
  if (weekendMeterTimer) {
    clearInterval(weekendMeterTimer);
    weekendMeterTimer = null;
  }
  clearFeedCommentListeners();
  clearProfileCommentListeners();
  clearSavedCommentListeners();

  const isDark = document.body.classList.contains("dark");
  document.body.className = `${isDark ? "dark " : ""}${user ? "is-authenticated" : "is-logged-out"}`;
  applyTheme(isDark);

  if (user) {
    showFeedView();
    const profile = await getUserProfile(user.uid, true);
    if (token !== authStateToken || currentUser?.uid !== user.uid) return;

    syncCurrentUserUI(profile);
    updateWeekendMeter();
    relativeTimeTimer = window.setInterval(refreshRelativeTimes, 60 * 1000);
    weekendMeterTimer = window.setInterval(updateWeekendMeter, 60 * 1000);
    restoreComposerDraft();
    listenToDailyMood();
    unsubPosts = listenToPosts();
    unsubNotifs = listenToNotifications(user);
    unsubChatGlobal = listenToGlobalChat();
    updateComposerState();
  } else {
    allPosts = [];
    notifItems = [];
    chatMessagesGlobal = [];
    chatMessagesDm = [];
    dailyMoodVotes = {};
    currentProfile = null;
    viewedProfileUid = null;
    activeDmPartnerUid = null;
    chatMode = "global";
    lastProfileMediaKey = "";
    activeFilter = "all";
    activeTagFilter = "";
    activeHashtagFilter = "";
    searchQuery = "";
    feedSortMode = "latest";
    kbFocusedPostId = null;
    feedLimit = POSTS_PAGE_SIZE;
    chatLimitGlobal = CHAT_PAGE_LIMIT;
    chatLimitDm = CHAT_PAGE_LIMIT;
    hasMorePostsFromServer = false;
    hasMoreGlobalChat = false;
    hasMoreDmChat = false;
    forceScrollChat = false;
    isAnonymousPost = false;
    selectedComposerTag = "";
    directoryUsersLoaded = false;

    failedImageUrls.clear();
    likeInFlight.clear();
    reactionInFlight.clear();
    pollVoteInFlight.clear();
    commentCountMap.clear();
    commentLimitMap.clear();
    commentHasMoreMap.clear();
    activeCommentReplyMap.clear();
    userProfileCache.clear();
    userPromiseCache.clear();

    if (feedSearchInput) feedSearchInput.value = "";
    if (feedSortSelect) feedSortSelect.value = "latest";
    activeHashtagBanner.hidden = true;
    if (trendingTagsBar) trendingTagsBar.hidden = true;
    filterPills.forEach(p => {
      const isAll = p.dataset.filter === "all";
      p.classList.toggle("active", isAll);
      p.setAttribute("aria-selected", String(isAll));
    });
    tagFilterStrip?.querySelectorAll(".tag-filter-pill").forEach(btn => {
      btn.classList.toggle("active", (btn.dataset.tagFilter || "") === "");
    });
    composerTags?.querySelectorAll(".tag-chip").forEach(c => c.classList.remove("active"));
    anonToggleBtn?.classList.remove("active");
    anonToggleBtn?.setAttribute("aria-pressed", "false");
    leaderboardToggleBtn?.setAttribute("aria-expanded", "false");
    resetPollBuilder();

    postInput.value = "";
    if (draftStatusHint) draftStatusHint.hidden = true;
    clearMediaSelection();
    clearVoiceNote();
    clearChatReply();
    emailInput.value = "";
    passwordInput.value = "";
    usernameInput.value = "";
    resetPasswordVisibility();

    feed.innerHTML = "";
    feedLoadMoreWrap.hidden = true;
    weekendMeter.hidden = true;
    leaderboardCard.hidden = true;
    if (dailyMoodCard) dailyMoodCard.hidden = true;
    chatList.innerHTML = "";
    dmDirectory.innerHTML = "";
    notificationList.innerHTML = "";
    updateNotifBadge();
    updateChatBadge();
    closeMentionPopup();
    closeEmojiPicker();
    closeAllOverlays();
    chatPanel?.classList.remove("open");
    setLoginMode();
  }
});
