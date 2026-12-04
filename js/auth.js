"use strict";

const GOOGLE_CLIENT_ID =
  "844507993343-9llk81gbehl92vlrlgjibko8508eepll.apps.googleusercontent.com";

const AUTH_STORAGE_KEY = "nmu_onboard_credential";

let googleCredential = null;
let authenticatedUser = null;
let signInPending = false;

/* ---------- Session storage ---------- */

function saveAuthSession(credential) {
  try {
    sessionStorage.setItem(AUTH_STORAGE_KEY, credential);
  } catch (error) {
    console.warn("Unable to save session.", error);
  }
}

function getSavedAuthSession() {
  try {
    return sessionStorage.getItem(AUTH_STORAGE_KEY);
  } catch (error) {
    return null;
  }
}

function clearAuthSession() {
  try {
    sessionStorage.removeItem(AUTH_STORAGE_KEY);
  } catch (error) {
    console.warn("Unable to clear saved session.", error);
  }
}

/* ---------- Google Sign-In ---------- */

function initializeGoogleSignIn() {
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: handleGoogleSignIn
  });

  google.accounts.id.renderButton(
    document.getElementById("googleSignIn"),
    {
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "rectangular"
    }
  );
}

/* ---------- Authenticate and load workspace ---------- */

async function handleGoogleSignIn(response, restoring = false) {
  if (signInPending || authenticatedUser) return;

  const message = document.getElementById("authMessage");

  if (!response.credential) {
    message.textContent = "Google sign-in failed.";
    return;
  }

  signInPending = true;

  message.textContent = restoring
    ? "Restoring your session..."
    : "Verifying your account...";

  try {
    const result = await fetch(
      "/.netlify/functions/verifyAuth",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + response.credential
        },
        cache: "no-store"
      }
    );

    const data = await result.json();

    if (!result.ok || !data.success) {
      throw new Error(
        data.error || "Unable to verify your account."
      );
    }

    googleCredential = response.credential;
    authenticatedUser = data.user;

    message.textContent = "Loading your workspace...";

    await initializeAuthenticatedApp();

    saveAuthSession(googleCredential);

    message.textContent = "";

  } catch (error) {
    googleCredential = null;
    authenticatedUser = null;

    clearAuthSession();

    document.querySelector(".layout").style.display = "none";

    document.getElementById("roleOverlay")
      .classList.remove("hidden");

    message.textContent = restoring
      ? "Unable to restore your session. Please sign in again."
      : error.message;

  } finally {
    signInPending = false;
  }
}

/* ---------- Sign out ---------- */

function signOut() {
  clearAuthSession();

  googleCredential = null;
  authenticatedUser = null;

  if (typeof google !== "undefined" && google.accounts) {
    google.accounts.id.disableAutoSelect();
  }

  window.location.reload();
}

/* ---------- Restore session on page load ---------- */

window.addEventListener("load", async function () {

  if (typeof google !== "undefined" && google.accounts) {
    initializeGoogleSignIn();
  } else {
    document.getElementById("authMessage").textContent =
      "Unable to load Google Sign-In.";
  }

  const savedCredential = getSavedAuthSession();

  if (savedCredential) {
    await handleGoogleSignIn(
      { credential: savedCredential },
      true
    );
  }
});