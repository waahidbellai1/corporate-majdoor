import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  addDoc,
  query,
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
  where
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

const firebaseConfig = {
  apiKey: "AIzaSyDv8-8o_pd9ZUxxazTbBH5xBb_olbuhyag",
  authDomain: "corporate-majdoor.firebaseapp.com",
  projectId: "corporate-majdoor",
  storageBucket: "corporate-majdoor.appspot.com"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const storage = getStorage(app);

const $ = id => document.getElementById(id);

/* =========================================================
   State
========================================================= */
let currentUser = null;
let currentProfile = null;
let viewedProfileUid = null;
let activeProfileTab = "posts";
let activeFilter = "all";
let searchQuery = "";
let allPosts = [];
let feedLoaded = false;
let isSignupMode = false;
let isPosting = false;
let isUploadingProfileMedia = false;
let forceScrollChat = false;
let selectedMedia = null; // { file, type: "image" | "video", objectUrl }
let pendingConfirmResolve = null;
let lastFocusedEl = null;
let authStateToken = 0;
let lastProfileMediaKey = "";

const userProfileCache = new Map();
const userPromiseCache = new Map();
const commentUnsubs = new Map();
const profileCommentUnsubs = new Map();
const feedCardMap = new Map();
const profileCardMap = new Map();
const likeInFlight = new Set();
const failedImageUrls = new Set();
let notifItems = [];
let unsubPosts = null;
let unsubNotifs = null;
let unsubChat = null;

/* =========================================================
   Constants & SVG Icons
========================================================= */
const DEFAULT_ROLE_LABEL = "Corporate Majdoor member";

const ICONS = {
  heart: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
  comment: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`,
  share: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`,
  inbox: `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>`,
  image: `<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/></svg>`
};

/* =========================================================
   Elements
========================================================= */
const statusEl = $("status");
const themeColorMeta = $("themeColorMeta");
const themeToggle = $("themeToggle");
const sheetThemeToggle = $("sheetThemeToggle");
const sheetThemeLabel = $("sheetThemeLabel");

const brandHomeBtn = $("brandHomeBtn");
const navFeedBtn = $("navFeedBtn");
const navChatBtn = $("navChatBtn");
const navProfileBtn = $("navProfileBtn");
const bottomFeedBtn = $("bottomFeedBtn");
const bottomNotifBtn = $("bottomNotifBtn");
const bottomChatBtn = $("bottomChatBtn");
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
const usernameField = $("usernameField");
const usernameInput = $("username");
const emailInput = $("email");
const passwordInput = $("password");
const togglePasswordBtn = $("togglePasswordBtn");
const loginBtn = $("loginBtn");
const signupBtn = $("signupBtn");
const switchText = $("switchText");
const switchAuthBtn = $("switchAuthBtn");

const postSection = $("postSection");
const postInput = $("postInput");
const postImageInput = $("postImageInput");
const postVideoInput = $("postVideoInput");
const attachImageLabel = $("attachImageLabel");
const attachVideoLabel = $("attachVideoLabel");
const mediaPreview = $("mediaPreview");
const postImagePreview = $("postImagePreview");
const postVideoPreview = $("postVideoPreview");
const postVideoName = $("postVideoName");
const removeMediaBtn = $("removeMediaBtn");
const charCounter = $("charCounter");
const postBtn = $("postBtn");

const feedToolbar = $("feedToolbar");
const feedSearchInput = $("feedSearchInput");
const filterPills = Array.from(document.querySelectorAll(".filter-pill"));
const feed = $("feed");

const profilePage = $("profilePage");
const backToFeedBtn = $("backToFeedBtn");
const editProfileBtn = $("editProfileBtn");
const profileCover = $("profileCover");
const profileAvatar = $("profileAvatar");
const profileAvatarLetter = $("profileAvatarLetter");
const profileOwnerActions = $("profileOwnerActions");
const profileUsername = $("profileUsername");
const profileRole = $("profileRole");
const profileBio = $("profileBio");
const profilePostCount = $("profilePostCount");
const profileLikeCount = $("profileLikeCount");
const profileMediaCount = $("profileMediaCount");
const uploadAvatarBtn = $("uploadAvatarBtn");
const uploadCoverBtn = $("uploadCoverBtn");
const avatarInput = $("avatarInput");
const coverInput = $("coverInput");
const profileTabs = Array.from(document.querySelectorAll(".profile-tab"));
const profilePostsPane = $("profilePostsPane");
const profileAboutPane = $("profileAboutPane");
const profileMediaPane = $("profileMediaPane");
const aboutRole = $("aboutRole");
const aboutBio = $("aboutBio");
const aboutJoined = $("aboutJoined");

const chatPanel = $("chatPanel");
const closeChatBtn = $("closeChatBtn");
const chatList = $("chatList");
const chatForm = $("chatForm");
const chatInput = $("chatInput");
const sendChatBtn = $("sendChatBtn");

const profileSheet = $("profileSheet");
const sheetOverlay = $("profileSheetOverlay");
const sheetProfileBtn = $("sheetProfileBtn");
const sheetSettingsBtn = $("sheetSettingsBtn");
const sheetLogoutBtn = $("sheetLogoutBtn");

const editProfileModal = $("editProfileModal");
const editProfileForm = $("editProfileForm");
const editUsernameInput = $("editUsernameInput");
const editRoleInput = $("editRoleInput");
const editBioInput = $("editBioInput");
const closeEditModalBtn = $("closeEditModalBtn");
const cancelEditModalBtn = $("cancelEditModalBtn");
const saveProfileBtn = $("saveProfileBtn");

const settingsModal = $("settingsModal");
const closeSettingsModalBtn = $("closeSettingsModalBtn");
const settingsThemeBtn = $("settingsThemeBtn");
const settingsEditProfileBtn = $("settingsEditProfileBtn");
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

/* =========================================================
   Utility & Security Helpers
========================================================= */
function safeText(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(url) {
  if (!url || typeof url !== "string") return "";
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

function isValidEmail(val) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(val);
}

function getScrollBehavior() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function formatRichText(text) {
  const raw = String(text ?? "");
  const urlRegex = /https?:\/\/[^\s<>"'`]+/g;
  let result = "";
  let lastIndex = 0;

  for (const match of raw.matchAll(urlRegex)) {
    const start = match.index;
    result += safeText(raw.slice(lastIndex, start));

    let candidate = match[0];
    let trailing = "";
    while (candidate.length > 0 && /[.,;:!?)\]]$/.test(candidate)) {
      trailing = candidate.slice(-1) + trailing;
      candidate = candidate.slice(0, -1);
    }

    const validated = safeUrl(candidate);
    if (validated) {
      const safeHref = safeText(validated);
      result += `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeText(candidate)}</a>`;
    } else {
      result += safeText(candidate);
    }
    result += safeText(trailing);
    lastIndex = start + match[0].length;
  }

  result += safeText(raw.slice(lastIndex));
  return result;
}

function tsToMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === "function") return ts.toMillis();
  if (ts instanceof Date) return ts.getTime();
  if (typeof ts === "number" && Number.isFinite(ts)) return ts;
  if (typeof ts.seconds === "number") return ts.seconds * 1000;
  return 0;
}

function timeAgo(ts) {
  const ms = tsToMillis(ts);
  if (!ms) return "Just now";
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return "Just now";
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  if (sec < 604800) return `${Math.floor(sec / 86400)}d ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function fullDate(ts) {
  const ms = tsToMillis(ts);
  if (!ms) return "Just now";
  return new Date(ms).toLocaleString();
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
window.setInterval(refreshRelativeTimes, 60 * 1000);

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

/* =========================================================
   Focus Trap & Restoration Helpers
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
  if (!editProfileModal.hidden) return editProfileModal;
  if (!settingsModal.hidden) return settingsModal;
  if (profileSheet?.classList.contains("open")) return profileSheet;
  return null;
}

/* =========================================================
   Confirm Modal & Lightbox
========================================================= */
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

function openLightbox(src) {
  const safe = safeUrl(src);
  if (!safe || failedImageUrls.has(safe)) return;
  saveFocus();
  lightboxImg.src = safe;
  lightbox.hidden = false;
  closeLightboxBtn?.focus();
}

function closeLightbox(restore = true) {
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  lightboxImg.src = "";
  if (restore) restoreFocus();
}

lightboxImg?.addEventListener("error", () => {
  if (lightboxImg.src) failedImageUrls.add(lightboxImg.src);
  closeLightbox();
  showToast("Image could not be loaded.", "error");
});
closeLightboxBtn?.addEventListener("click", () => closeLightbox());
lightbox?.addEventListener("click", e => {
  if (e.target === lightbox) closeLightbox();
});

/* =========================================================
   Avatar & Background Image Helper (with fallback)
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
    failedImageUrls.add(photo);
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
   Auth UI & Actions
========================================================= */
function resetPasswordVisibility() {
  passwordInput.type = "password";
  togglePasswordBtn?.classList.remove("showing");
  togglePasswordBtn?.setAttribute("aria-label", "Show password");
}

function setAuthError(msg = "") {
  if (!authError) return;
  authError.textContent = msg;
  authError.hidden = !msg;
}

function setLoginMode() {
  isSignupMode = false;
  authTitle.textContent = "Welcome back";
  authSubtitle.textContent = "Sign in to share updates, wins, and office stories.";
  switchText.textContent = "Don’t have an account?";
  switchAuthBtn.textContent = "Sign up";
  usernameField.hidden = true;
  loginBtn.hidden = false;
  signupBtn.hidden = true;
  passwordInput.setAttribute("autocomplete", "current-password");
  resetPasswordVisibility();
  setAuthError("");
}

function setSignupMode() {
  isSignupMode = true;
  authTitle.textContent = "Create your account";
  authSubtitle.textContent = "Join the Corporate Majdoor community.";
  switchText.textContent = "Already have an account?";
  switchAuthBtn.textContent = "Login";
  usernameField.hidden = false;
  loginBtn.hidden = true;
  signupBtn.hidden = false;
  passwordInput.setAttribute("autocomplete", "new-password");
  resetPasswordVisibility();
  setAuthError("");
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

authForm?.addEventListener("submit", async e => {
  e.preventDefault();
  setAuthError("");

  const emailVal = emailInput.value.trim();
  const passwordVal = passwordInput.value;
  const usernameVal = usernameInput.value.trim();

  if (!emailVal || !passwordVal) {
    setAuthError("Please enter both your email and password.");
    return;
  }
  if (!isValidEmail(emailVal)) {
    setAuthError("Please enter a valid email address.");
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
        setAuthError("Please choose a username.");
        usernameInput.focus();
        return;
      }
      if (passwordVal.length < 6) {
        setAuthError("Password must be at least 6 characters.");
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
    setAuthError(mapAuthError(err));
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
  if (!editProfileModal.hidden) {
    editProfileModal.hidden = true;
    closedAny = true;
  }
  if (!settingsModal.hidden) {
    settingsModal.hidden = true;
    closedAny = true;
  }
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
  setActiveNav("feed");
}

function openProfile(uid) {
  if (!currentUser || !uid) return;
  closePopovers();
  closeSheet(false);
  closeModals(false);
  chatPanel?.classList.remove("open");
  postSection.style.display = "none";
  feedToolbar.style.display = "none";
  feed.style.display = "none";
  profilePage.style.display = "block";
  const sameUser = viewedProfileUid === uid;
  viewedProfileUid = uid;
  if (!sameUser) {
    activeProfileTab = "posts";
    lastProfileMediaKey = "";
    clearProfileCommentListeners();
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
    setTimeout(() => {
      if (chatPanel.classList.contains("open")) {
        chatList.scrollTop = chatList.scrollHeight;
        chatInput?.focus();
      }
    }, 120);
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
sheetProfileBtn?.addEventListener("click", () => openProfile(currentUser?.uid));

function openSettingsModal() {
  closePopovers();
  closeSheet(false);
  saveFocus();
  settingsAccountEmail.textContent = currentUser?.email || "Signed in";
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
});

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
});

document.addEventListener("keydown", e => {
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
    if (!lightbox.hidden) return closeLightbox();
    if (!confirmModal.hidden) return closeConfirm(false);
    if (!editProfileModal.hidden) {
      editProfileModal.hidden = true;
      return restoreFocus();
    }
    if (!settingsModal.hidden) {
      settingsModal.hidden = true;
      return restoreFocus();
    }
    if (profileSheet?.classList.contains("open")) return closeSheet();
    if (chatPanel?.classList.contains("open")) return toggleChat(false);
    closePopovers(true);
  }
});

/* =========================================================
   User Profile Cache & Sync
========================================================= */
async function getUserProfile(uid, forceRefresh = false) {
  if (!uid) return { uid: "", username: "User", photoURL: "", coverURL: "", role: "", bio: "" };
  if (!forceRefresh && userProfileCache.has(uid)) {
    return userProfileCache.get(uid);
  }
  if (!forceRefresh && userPromiseCache.has(uid)) {
    return userPromiseCache.get(uid);
  }

  const p = getDoc(doc(db, "users", uid))
    .then(snap => {
      const data = snap.exists() ? snap.data() : {};
      const profile = {
        uid,
        username: data.username || "User",
        photoURL: data.photoURL || "",
        coverURL: data.coverURL || "",
        role: data.role || "",
        bio: data.bio || "",
        createdAt: data.createdAt || null
      };
      userProfileCache.set(uid, profile);
      return profile;
    })
    .catch(() => {
      return (
        userProfileCache.get(uid) || {
          uid,
          username: "User",
          photoURL: "",
          coverURL: "",
          role: "",
          bio: ""
        }
      );
    })
    .finally(() => {
      userPromiseCache.delete(uid);
    });

  userPromiseCache.set(uid, p);
  return p;
}

function syncCurrentUserUI(profile) {
  currentProfile = profile;
  setAvatarElement(headerAvatar, profile);
  setAvatarElement(menuAvatar, profile);
  setAvatarElement(bottomAvatar, profile);
  setAvatarElement(composerAvatar, profile);
  menuUsername.textContent = profile.username || "User";
  menuEmail.textContent = currentUser?.email || "Member";
}

/* =========================================================
   Post Composer
========================================================= */
function setComposerBusy(busy) {
  isPosting = busy;
  postInput.disabled = busy;
  postImageInput.disabled = busy;
  postVideoInput.disabled = busy;
  removeMediaBtn.disabled = busy;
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

  postBtn.disabled = isPosting || (postInput.value.trim().length === 0 && !selectedMedia);
}

function clearMediaSelection() {
  if (selectedMedia?.objectUrl) URL.revokeObjectURL(selectedMedia.objectUrl);
  selectedMedia = null;
  postImageInput.value = "";
  postVideoInput.value = "";
  postImagePreview.hidden = true;
  postImagePreview.src = "";
  postVideoPreview.hidden = true;
  postVideoPreview.src = "";
  postVideoName.textContent = "";
  mediaPreview.hidden = true;
  updateComposerState();
}

function handleMediaSelect(inputEl, type) {
  const file = inputEl.files?.[0];
  if (!file || isPosting) return;

  const expectedPrefix = type === "video" ? "video/" : "image/";
  if (!file.type || !file.type.startsWith(expectedPrefix)) {
    inputEl.value = "";
    showToast(type === "video" ? "Please choose a valid video file." : "Please choose a valid image file.", "error");
    return;
  }

  const maxBytes = type === "video" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    inputEl.value = "";
    showToast(
      type === "video" ? "Video must be 50 MB or smaller." : "Image must be 10 MB or smaller.",
      "error"
    );
    return;
  }

  clearMediaSelection();
  const objectUrl = URL.createObjectURL(file);
  selectedMedia = { file, type, objectUrl };
  mediaPreview.hidden = false;

  if (type === "image") {
    postImagePreview.src = objectUrl;
    postImagePreview.hidden = false;
  } else {
    postVideoPreview.src = objectUrl;
    postVideoPreview.hidden = false;
  }
  postVideoName.textContent = file.name;
  updateComposerState();
}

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
postImageInput?.addEventListener("change", () => handleMediaSelect(postImageInput, "image"));
postVideoInput?.addEventListener("change", () => handleMediaSelect(postVideoInput, "video"));
removeMediaBtn?.addEventListener("click", () => {
  if (!isPosting) clearMediaSelection();
});

postBtn?.addEventListener("click", async () => {
  if (!currentUser || isPosting) return;
  const text = postInput.value.trim();
  const media = selectedMedia;
  if (!text && !media) return;

  setComposerBusy(true);
  postBtn.textContent = media ? "Uploading…" : "Posting…";

  let uploadedRef = null;
  try {
    let videoURL = "";
    let imageURL = "";

    if (media) {
      const safeFileName = media.file.name.replace(/[^\w.\-]/g, "_");
      const storagePath = `posts/${currentUser.uid}/${Date.now()}-${safeFileName}`;
      uploadedRef = ref(storage, storagePath);
      await uploadBytes(uploadedRef, media.file);
      const url = await getDownloadURL(uploadedRef);
      if (media.type === "video") videoURL = url;
      else imageURL = url;
    }

    await addDoc(collection(db, "posts"), {
      text,
      uid: currentUser.uid,
      createdAt: serverTimestamp(),
      likedBy: [],
      videoURL,
      imageURL
    });

    postInput.value = "";
    clearMediaSelection();
    showToast("Post published!", "success");
  } catch (err) {
    if (uploadedRef) {
      deleteObject(uploadedRef).catch(() => {});
    }
    showToast(`Failed to post: ${err?.message || "Try again"}`, "error", 4200);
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
  const trimmed = Array.from(seen).slice(-200);
  localStorage.setItem(`notifSeenIds_${currentUser.uid}`, JSON.stringify(trimmed));
  updateNotifBadge();
  renderNotifications();
}

function renderNotifications() {
  if (!notificationList) return;
  notificationList.innerHTML = "";

  if (!notifItems.length) {
    const empty = document.createElement("div");
    empty.className = "notification empty";
    empty.textContent = "You’re all caught up!";
    notificationList.appendChild(empty);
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

async function tryCreateNotification(toUid, text) {
  if (!currentUser || !toUid || toUid === currentUser.uid) return;
  try {
    await addDoc(collection(db, "notifications"), {
      to: toUid,
      from: currentUser.uid,
      text,
      createdAt: serverTimestamp()
    });
  } catch {
    // Silent: Firestore rules may restrict cross-user notification writes.
  }
}

/* =========================================================
   Feed Rendering (Incremental DOM Reconciliation)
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
  return allPosts.filter(post => {
    if (activeFilter === "media" && !post.imageURL && !post.videoURL) return false;
    if (activeFilter === "mine" && post.uid !== currentUser?.uid) return false;
    if (!q) return true;

    const author = userProfileCache.get(post.uid)?.username?.toLowerCase() || "";
    const text = (post.text || "").toLowerCase();
    return text.includes(q) || author.includes(q);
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
  const imageSrc = safeUrl(post.imageURL);
  const videoSrc = safeUrl(post.videoURL);
  if ((!imageSrc || failedImageUrls.has(imageSrc)) && !videoSrc) return null;

  const wrap = document.createElement("div");
  wrap.className = "post-media-wrap";

  if (imageSrc && !failedImageUrls.has(imageSrc)) {
    const img = document.createElement("img");
    img.className = "post-image";
    img.src = imageSrc;
    img.alt = "Post attachment";
    img.loading = "lazy";
    img.addEventListener("click", () => openLightbox(imageSrc));
    img.addEventListener("error", () => {
      failedImageUrls.add(imageSrc);
      img.remove();
      if (!wrap.children.length) wrap.remove();
    });
    wrap.appendChild(img);
  }

  if (videoSrc) {
    const vid = document.createElement("video");
    vid.className = "post-video";
    vid.controls = true;
    vid.playsInline = true;
    vid.preload = "metadata";
    vid.src = videoSrc;
    vid.addEventListener("error", () => {
      vid.remove();
      if (!wrap.children.length) wrap.remove();
    });
    wrap.appendChild(vid);
  }

  return wrap.children.length ? wrap : null;
}

function updatePostCard(card, post) {
  const author = userProfileCache.get(post.uid) || { username: "User", photoURL: "" };
  const likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
  const liked = likedBy.includes(currentUser?.uid);
  const ms = tsToMillis(post.createdAt);

  const usernameEl = card.querySelector(".post-username");
  if (usernameEl && usernameEl.textContent !== author.username) {
    usernameEl.textContent = author.username;
  }

  const avatarEl = card.querySelector(".post-avatar");
  if (avatarEl && avatarEl.dataset.photoKey !== (author.photoURL || "") + "|" + author.username) {
    avatarEl.dataset.photoKey = (author.photoURL || "") + "|" + author.username;
    setAvatarElement(avatarEl, author);
  }

  const timeEl = card.querySelector(".post-time");
  if (timeEl) {
    timeEl.dataset.ts = String(ms);
    timeEl.title = fullDate(post.createdAt);
    timeEl.textContent = timeAgo(post.createdAt);
  }

  const likeBtn = card.querySelector(".likeBtn");
  const likeCount = card.querySelector(".likeCount");
  if (likeBtn) {
    likeBtn.classList.toggle("liked", liked);
    likeBtn.setAttribute("aria-pressed", String(liked));
  }
  if (likeCount) {
    likeCount.textContent = likedBy.length ? String(likedBy.length) : "";
  }
}

function attachPostComments(post, card, listenerMap) {
  if (listenerMap.has(post.id)) return;

  const commentList = card.querySelector(".comment-list");
  const commentCount = card.querySelector(".commentCount");

  const unsubComments = onSnapshot(
    query(collection(db, "posts", post.id, "comments")),
    commentSnap => {
      if (!card.isConnected) return;
      commentCount.textContent = commentSnap.size ? String(commentSnap.size) : "";
      commentList.innerHTML = "";

      const sortedDocs = [...commentSnap.docs].sort(
        (a, b) => tsToMillis(a.data().createdAt) - tsToMillis(b.data().createdAt)
      );

      sortedDocs.forEach(cDoc => {
        const cd = cDoc.data();
        const canDelete = cd.uid === currentUser?.uid || post.uid === currentUser?.uid;
        const cProfile = userProfileCache.get(cd.uid) || { username: "User", photoURL: "" };
        const cms = tsToMillis(cd.createdAt);

        const row = document.createElement("div");
        row.className = "comment-item";
        row.innerHTML = `
          <div class="avatar comment-avatar"></div>
          <div class="comment-bubble">
            <div class="comment-meta-row">
              <div>
                <span class="comment-author">${safeText(cProfile.username)}</span>
                <time class="comment-time" data-ts="${cms}">${timeAgo(cd.createdAt)}</time>
              </div>
              ${canDelete ? `<button class="delete-comment" type="button" aria-label="Delete comment">${ICONS.trash}</button>` : ""}
            </div>
            <div class="comment-text">${formatRichText(cd.text || "")}</div>
          </div>
        `;

        const cAvatarEl = row.querySelector(".comment-avatar");
        setAvatarElement(cAvatarEl, cProfile);

        if (!userProfileCache.has(cd.uid)) {
          getUserProfile(cd.uid).then(p => {
            if (!row.isConnected) return;
            row.querySelector(".comment-author").textContent = p.username;
            setAvatarElement(cAvatarEl, p);
          });
        }

        row.querySelector(".delete-comment")?.addEventListener("click", async () => {
          const ok = await askConfirm("Delete this comment?", "Delete comment?", "Delete");
          if (!ok) return;
          try {
            await deleteDoc(doc(db, "posts", post.id, "comments", cDoc.id));
          } catch (err) {
            showToast(`Couldn't delete comment: ${err?.message || "Try again"}`, "error");
          }
        });

        commentList.appendChild(row);
      });
    },
    () => {
      // Ignore per-card comment read errors quietly
    }
  );

  listenerMap.set(post.id, unsubComments);
}

function buildPostCard(post) {
  const isOwner = post.uid === currentUser?.uid;
  const author = userProfileCache.get(post.uid) || { username: "User", photoURL: "" };
  const ms = tsToMillis(post.createdAt);

  const card = document.createElement("article");
  card.className = "post";
  card.dataset.postId = post.id;

  card.innerHTML = `
    <div class="post-header">
      <button class="post-header-left" type="button" data-author-uid="${safeText(post.uid)}">
        <div class="avatar post-avatar"></div>
        <div class="post-author-meta">
          <span class="post-username">${safeText(author.username)}</span>
          <time class="post-time" data-ts="${ms}" title="${safeText(fullDate(post.createdAt))}">${timeAgo(post.createdAt)}</time>
        </div>
      </button>
      ${isOwner ? `<button class="delete-post" type="button" aria-label="Delete post" title="Delete post">${ICONS.trash}</button>` : ""}
    </div>

    ${post.text ? `<div class="post-text">${formatRichText(post.text)}</div>` : ""}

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
      <button class="action-btn shareBtn" type="button" aria-label="Copy post text">
        ${ICONS.share}
      </button>
    </div>

    <div class="comments">
      <div class="comment-list"></div>
      <form class="comment-box">
        <input class="comment-input" type="text" placeholder="Write a comment…" maxlength="300" />
        <button class="send-comment" type="submit">Post</button>
      </form>
    </div>
  `;

  const mediaEl = createPostMediaElement(post);
  if (mediaEl) {
    const actionsEl = card.querySelector(".post-actions");
    card.insertBefore(mediaEl, actionsEl);
  }

  updatePostCard(card, post);

  // Lazy-refresh author info if not cached yet
  if (!userProfileCache.has(post.uid)) {
    getUserProfile(post.uid).then(p => {
      if (!card.isConnected) return;
      card.querySelector(".post-username").textContent = p.username;
      const avatarEl = card.querySelector(".post-avatar");
      avatarEl.dataset.photoKey = (p.photoURL || "") + "|" + p.username;
      setAvatarElement(avatarEl, p);
    });
  }

  // Click author -> profile
  card.querySelector(".post-header-left")?.addEventListener("click", () => openProfile(post.uid));

  // Like button (in-flight guarded, reads live post data)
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
        const actorName = currentProfile?.username || "Someone";
        tryCreateNotification(livePost.uid, `${actorName} liked your post`);
      }
    } catch (err) {
      showToast(`Couldn't update like: ${err?.message || "Try again"}`, "error");
    } finally {
      likeInFlight.delete(post.id);
      likeBtn.disabled = false;
    }
  });

  // Delete post + cleanup comments & Storage files
  card.querySelector(".delete-post")?.addEventListener("click", async () => {
    const confirmed = await askConfirm("This post and its comments will be permanently deleted.", "Delete post?", "Delete");
    if (!confirmed) return;
    const livePost = allPosts.find(p => p.id === post.id) || post;
    try {
      try {
        const cSnap = await getDocs(collection(db, "posts", post.id, "comments"));
        await Promise.all(cSnap.docs.map(cd => deleteDoc(cd.ref).catch(() => {})));
      } catch {
        // Proceed with post deletion even if comment cleanup is restricted.
      }
      await deleteDoc(doc(db, "posts", post.id));

      [livePost.imageURL, livePost.videoURL].forEach(url => {
        if (url) {
          try {
            deleteObject(ref(storage, url)).catch(() => {});
          } catch {
            // Ignore external/non-storage URLs
          }
        }
      });

      showToast("Post deleted", "info");
    } catch (err) {
      showToast(`Failed to delete post: ${err?.message || "Try again"}`, "error");
    }
  });

  // Share / copy text (reads latest cached author)
  card.querySelector(".shareBtn")?.addEventListener("click", async () => {
    const livePost = allPosts.find(p => p.id === post.id) || post;
    const liveAuthor =
      userProfileCache.get(livePost.uid)?.username ||
      card.querySelector(".post-username")?.textContent ||
      "User";
    const shareText = `${liveAuthor}: ${livePost.text || livePost.imageURL || livePost.videoURL || ""}`.trim();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
        showToast("Copied post to clipboard", "success", 2000);
      } else {
        showToast("Clipboard not available", "info");
      }
    } catch {
      showToast("Could not copy text", "error");
    }
  });

  // Comment submit
  const commentForm = card.querySelector(".comment-box");
  const commentInput = card.querySelector(".comment-input");

  card.querySelector(".commentToggleBtn")?.addEventListener("click", () => {
    commentInput?.focus();
  });

  commentForm?.addEventListener("submit", async e => {
    e.preventDefault();
    const text = commentInput.value.trim();
    if (!text || !currentUser) return;

    const btn = commentForm.querySelector(".send-comment");
    btn.disabled = true;
    try {
      await addDoc(collection(db, "posts", post.id, "comments"), {
        text,
        uid: currentUser.uid,
        createdAt: serverTimestamp()
      });
      commentInput.value = "";
      const actorName = currentProfile?.username || "Someone";
      tryCreateNotification(post.uid, `${actorName} commented: "${text.slice(0, 60)}"`);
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
  const existingSkeletons = container.querySelectorAll(".skeleton-post");
  existingSkeletons.forEach(s => s.remove());

  const visibleIds = new Set(visiblePosts.map(p => p.id));

  // Remove cards & unsubscribe listeners for posts no longer in allPosts (or not visible)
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

  if (!visiblePosts.length) {
    if (existingEmpty) {
      existingEmpty.outerHTML = emptyHtml;
    } else {
      container.insertAdjacentHTML("beforeend", emptyHtml);
    }
    return;
  }

  if (existingEmpty) existingEmpty.remove();

  // Reuse & update existing cards in place without disrupting videos/input focus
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

    // Attach comment listener AFTER card is connected to the DOM
    attachPostComments(post, card, listenerMap);
  });
}

function renderFeed() {
  if (!feedLoaded) {
    clearFeedCommentListeners();
    renderSkeletons();
    return;
  }

  const visiblePosts = getFilteredPosts();
  const isFiltered = searchQuery.trim() || activeFilter !== "all";
  const emptyHtml = `<div class="empty-state">
    ${ICONS.inbox}
    <h3>${isFiltered ? "No matching posts" : "No posts yet"}</h3>
    <p>${isFiltered ? "Try clearing your search or switching filters." : "Start the conversation by sharing your first update above."}</p>
  </div>`;

  reconcilePostList(feed, visiblePosts, feedCardMap, commentUnsubs, emptyHtml);
}

function listenToPosts() {
  feedLoaded = false;
  clearFeedCommentListeners();
  renderSkeletons();

  return onSnapshot(
    query(collection(db, "posts")),
    snap => {
      allPosts = snap.docs
        .map(d => ({ id: d.id, ...d.data() }))
        .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
      feedLoaded = true;
      renderFeed();
      if (viewedProfileUid && profilePage.style.display === "block") {
        renderProfileTabs(viewedProfileUid);
      }
    },
    err => {
      feedLoaded = true;
      clearFeedCommentListeners();
      feed.innerHTML = `<div class="empty-state"><h3>Couldn’t load feed</h3><p>${safeText(err?.message || "Please try again later.")}</p></div>`;
    }
  );
}

feedSearchInput?.addEventListener("input", () => {
  searchQuery = feedSearchInput.value;
  renderFeed();
  ensureAuthorProfilesLoadedForSearch();
});

filterPills.forEach(pill => {
  pill.addEventListener("click", () => {
    activeFilter = pill.dataset.filter || "all";
    filterPills.forEach(p => {
      const isActive = p === pill;
      p.classList.toggle("active", isActive);
      p.setAttribute("aria-selected", String(isActive));
    });
    renderFeed();
  });
});

/* =========================================================
   Profile Page (Own + Other Users)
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

async function renderProfileView(uid) {
  const isOwner = uid === currentUser?.uid;
  const profile = await getUserProfile(uid, true);

  if (viewedProfileUid !== uid) return;

  if (isOwner) syncCurrentUserUI(profile);

  const displayRole = profile.role || DEFAULT_ROLE_LABEL;
  profileUsername.textContent = profile.username;
  profileRole.textContent = displayRole;

  if (profile.bio) {
    profileBio.textContent = profile.bio;
    profileBio.hidden = false;
  } else {
    profileBio.hidden = true;
  }

  aboutRole.textContent = displayRole;
  aboutBio.textContent = profile.bio || "No bio added yet.";
  aboutJoined.textContent = formatJoined(profile.createdAt);

  // Avatar & Cover with broken-image fallback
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
  editProfileBtn.hidden = !isOwner;

  renderProfileTabs(uid);
}

function renderProfileTabs(uid) {
  const userPosts = allPosts.filter(p => p.uid === uid);
  const totalLikes = userPosts.reduce(
    (sum, p) => sum + (Array.isArray(p.likedBy) ? p.likedBy.length : 0),
    0
  );
  const mediaPosts = userPosts.filter(p => p.imageURL || p.videoURL);

  profilePostCount.textContent = String(userPosts.length);
  profileLikeCount.textContent = String(totalLikes);
  profileMediaCount.textContent = String(mediaPosts.length);

  profileTabs.forEach(tab => {
    const isActive = tab.dataset.tab === activeProfileTab;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  profilePostsPane.hidden = activeProfileTab !== "posts";
  profileAboutPane.hidden = activeProfileTab !== "about";
  profileMediaPane.hidden = activeProfileTab !== "photos";

  if (activeProfileTab === "posts") {
    const emptyHtml = `<div class="empty-state">${ICONS.inbox}<h3>No posts yet</h3><p>Posts shared by this user will appear here.</p></div>`;
    reconcilePostList(profilePostsPane, userPosts, profileCardMap, profileCommentUnsubs, emptyHtml);
  } else {
    clearProfileCommentListeners();
  }

  if (activeProfileTab === "photos") {
    const mediaKey = mediaPosts.map(p => `${p.id}:${p.imageURL || ""}:${p.videoURL || ""}`).join("|");
    if (mediaKey !== lastProfileMediaKey) {
      lastProfileMediaKey = mediaKey;
      profileMediaPane.innerHTML = "";
      if (!mediaPosts.length) {
        profileMediaPane.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">${ICONS.image}<h3>No media yet</h3><p>Photos and videos from posts will show up here.</p></div>`;
      } else {
        mediaPosts.forEach(post => {
          const tile = document.createElement("div");
          tile.className = "media-tile";
          const imgUrl = safeUrl(post.imageURL);
          const vidUrl = safeUrl(post.videoURL);
          if (imgUrl && !failedImageUrls.has(imgUrl)) {
            const img = document.createElement("img");
            img.src = imgUrl;
            img.alt = "Post media";
            img.loading = "lazy";
            img.addEventListener("click", () => openLightbox(imgUrl));
            img.addEventListener("error", () => {
              failedImageUrls.add(imgUrl);
              tile.remove();
            });
            tile.appendChild(img);
          } else if (vidUrl) {
            const vid = document.createElement("video");
            vid.src = vidUrl;
            vid.controls = true;
            vid.playsInline = true;
            vid.preload = "metadata";
            tile.appendChild(vid);
          }
          if (tile.children.length) profileMediaPane.appendChild(tile);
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

async function uploadProfileImage(file, fieldName, storageKey, btnEl) {
  if (!file || !currentUser || isUploadingProfileMedia) return;
  if (!file.type || !file.type.startsWith("image/")) {
    showToast("Please select a valid image file.", "error");
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    showToast("Image must be 8 MB or smaller.", "error");
    return;
  }

  isUploadingProfileMedia = true;
  const prevText = btnEl?.textContent;
  uploadAvatarBtn.disabled = true;
  uploadCoverBtn.disabled = true;
  if (btnEl) btnEl.textContent = "Uploading…";

  let fileRef = null;
  try {
    fileRef = ref(storage, `${storageKey}/${currentUser.uid}`);
    await uploadBytes(fileRef, file);
    const url = await getDownloadURL(fileRef);
    await setDoc(doc(db, "users", currentUser.uid), { [fieldName]: url }, { merge: true });

    const merged = {
      ...(currentProfile || { uid: currentUser.uid, username: "User", photoURL: "", coverURL: "", role: "", bio: "" }),
      [fieldName]: url
    };
    userProfileCache.set(currentUser.uid, merged);
    syncCurrentUserUI(merged);
    if (viewedProfileUid === currentUser.uid) {
      await renderProfileView(currentUser.uid);
    }
    renderFeed();
    showToast(fieldName === "photoURL" ? "Profile photo updated!" : "Cover photo updated!", "success");
  } catch (err) {
    showToast(`Upload failed: ${err?.message || "Try again"}`, "error");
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
async function openEditProfileModal() {
  if (!currentUser) return;
  saveFocus();
  const p = currentProfile || (await getUserProfile(currentUser.uid));
  editUsernameInput.value = p.username || "";
  editRoleInput.value = p.role || "";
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
    bio: editBioInput.value.trim()
  };

  try {
    await setDoc(doc(db, "users", currentUser.uid), patch, { merge: true });
    const merged = {
      ...(currentProfile || { uid: currentUser.uid, photoURL: "", coverURL: "", createdAt: null }),
      ...patch
    };
    userProfileCache.set(currentUser.uid, merged);
    syncCurrentUserUI(merged);
    if (viewedProfileUid === currentUser.uid) {
      await renderProfileView(currentUser.uid);
    }
    renderFeed();
    editProfileModal.hidden = true;
    restoreFocus();
    showToast("Profile updated!", "success");
  } catch (err) {
    showToast(`Failed to save profile: ${err?.message || "Try again"}`, "error");
  } finally {
    saveProfileBtn.disabled = false;
    saveProfileBtn.textContent = "Save Changes";
  }
});

/* =========================================================
   Team Chat
========================================================= */
function listenToChat(user) {
  return onSnapshot(
    query(collection(db, "chats", "global", "messages")),
    snap => {
      const wasNearBottom =
        forceScrollChat || chatList.scrollHeight - chatList.scrollTop - chatList.clientHeight < 80;
      forceScrollChat = false;

      chatList.innerHTML = "";
      if (snap.empty) {
        const empty = document.createElement("div");
        empty.className = "chat-empty";
        empty.textContent = "No messages yet. Say hello to the team!";
        chatList.appendChild(empty);
        return;
      }

      const sortedDocs = [...snap.docs].sort(
        (a, b) => tsToMillis(a.data().createdAt) - tsToMillis(b.data().createdAt)
      );

      sortedDocs.forEach(mDoc => {
        const data = mDoc.data();
        const mine = data.uid === user.uid;
        const sender = userProfileCache.get(data.uid) || { username: "User" };
        const ms = tsToMillis(data.createdAt);

        const msg = document.createElement("div");
        msg.className = `chat-msg ${mine ? "mine" : ""}`;
        msg.innerHTML = `
          <div class="chat-meta">
            <span class="chat-name">${safeText(mine ? "You" : sender.username)}</span>
            <time data-ts="${ms}">${timeAgo(data.createdAt)}</time>
            ${mine ? `<button class="chat-delete-btn" type="button" aria-label="Delete message">${ICONS.trash}</button>` : ""}
          </div>
          <div class="chat-bubble">${formatRichText(data.text || "")}</div>
        `;

        if (!mine && !userProfileCache.has(data.uid)) {
          getUserProfile(data.uid).then(p => {
            if (!msg.isConnected) return;
            msg.querySelector(".chat-name").textContent = p.username;
          });
        }

        msg.querySelector(".chat-delete-btn")?.addEventListener("click", async () => {
          const ok = await askConfirm("Delete this message?", "Delete message?", "Delete");
          if (!ok) return;
          try {
            await deleteDoc(doc(db, "chats", "global", "messages", mDoc.id));
          } catch (err) {
            showToast(`Couldn't delete message: ${err?.message || "Try again"}`, "error");
          }
        });

        chatList.appendChild(msg);
      });

      if (wasNearBottom) chatList.scrollTop = chatList.scrollHeight;
    },
    () => {
      chatList.innerHTML = `<div class="chat-empty">Unable to load chat messages right now.</div>`;
    }
  );
}

chatForm?.addEventListener("submit", async e => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text || !currentUser) return;

  sendChatBtn.disabled = true;
  forceScrollChat = true;
  try {
    await addDoc(collection(db, "chats", "global", "messages"), {
      uid: currentUser.uid,
      text,
      createdAt: serverTimestamp()
    });
    chatInput.value = "";
  } catch (err) {
    forceScrollChat = false;
    showToast(`Message failed: ${err?.message || "Try again"}`, "error");
  } finally {
    sendChatBtn.disabled = false;
    if (chatPanel?.classList.contains("open")) {
      chatInput.focus();
    }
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
  unsubChat?.();
  unsubChat = null;
  clearFeedCommentListeners();
  clearProfileCommentListeners();

  const isDark = document.body.classList.contains("dark");
  document.body.className = `${isDark ? "dark " : ""}${user ? "is-authenticated" : "is-logged-out"}`;
  applyTheme(isDark);

  if (user) {
    showFeedView();
    const profile = await getUserProfile(user.uid, true);
    if (token !== authStateToken || currentUser?.uid !== user.uid) return;

    syncCurrentUserUI(profile);
    unsubPosts = listenToPosts();
    unsubNotifs = listenToNotifications(user);
    unsubChat = listenToChat(user);
    updateComposerState();
  } else {
    allPosts = [];
    notifItems = [];
    currentProfile = null;
    viewedProfileUid = null;
    lastProfileMediaKey = "";
    activeFilter = "all";
    searchQuery = "";
    forceScrollChat = false;
    likeInFlight.clear();
    userProfileCache.clear();
    userPromiseCache.clear();

    if (feedSearchInput) feedSearchInput.value = "";
    filterPills.forEach(p => {
      const isAll = p.dataset.filter === "all";
      p.classList.toggle("active", isAll);
      p.setAttribute("aria-selected", String(isAll));
    });

    postInput.value = "";
    clearMediaSelection();
    emailInput.value = "";
    passwordInput.value = "";
    usernameInput.value = "";
    resetPasswordVisibility();

    feed.innerHTML = "";
    chatList.innerHTML = "";
    notificationList.innerHTML = "";
    updateNotifBadge();
    closeAllOverlays();
    chatPanel?.classList.remove("open");
    setLoginMode();
  }
});
