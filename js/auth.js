"use strict";

const AUTH_STORAGE_KEY = "nmu_onboard_credential";

let googleCredential = null;
let authenticatedUser = null;
let signInPending = false;
let demoLoginPending = false;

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
  } catch {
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

function initializeGoogleSignIn(clientId) {
  google.accounts.id.initialize({
    client_id: clientId,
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

/* ---------- Demo Sign-In ---------- */

async function handleDemoSignIn(role) {
  if (
    signInPending ||
    demoLoginPending ||
    authenticatedUser
  ) return;

  const message = document.getElementById("authMessage");
  const buttons = document.querySelectorAll("[data-demo-role]");

  demoLoginPending = true;

  buttons.forEach(button => {
    button.disabled = true;
  });

  message.textContent = "Opening testing workspace...";

  try {
    const result = await fetch(
      "/.netlify/functions/demoLogin",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ role }),
        cache: "no-store"
      }
    );

    const data = await result.json();

    if (!result.ok || !data.success) {
      throw new Error(
        data.error || "Testing sign-in failed."
      );
    }

    await handleGoogleSignIn({
      credential: data.credential
    });

  } catch (error) {
    message.textContent = error.message;

  } finally {
    demoLoginPending = false;

    buttons.forEach(button => {
      button.disabled = false;
    });
  }
}

/* ---------- Authenticate and load workspace ---------- */

async function handleGoogleSignIn(response, restoring = false) {
  if (signInPending || authenticatedUser) return;

  const message = document.getElementById("authMessage");

  if (!response.credential) {
    message.textContent = "Sign-in failed.";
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

/* ---------- Initialize authentication ---------- */

window.addEventListener("load", async function () {
  const message = document.getElementById("authMessage");

  try {
    const result = await fetch(
      "/.netlify/functions/authConfig",
      { cache: "no-store" }
    );

    if (!result.ok) {
      throw new Error("Unable to load sign-in configuration.");
    }

    const config = await result.json();

    if (config.demoEnabled === true) {
      const demoSection = document.getElementById("demoLogin");

      demoSection.hidden = false;

      document.querySelectorAll("[data-demo-role]")
        .forEach(button => {
          button.addEventListener("click", function () {
            handleDemoSignIn(button.dataset.demoRole);
          });
        });
    }

    if (
      config.googleClientId &&
      typeof google !== "undefined" &&
      google.accounts
    ) {
      initializeGoogleSignIn(config.googleClientId);
    } else {
      message.textContent = "Google Sign-In is unavailable.";
    }

    const savedCredential = getSavedAuthSession();

    if (savedCredential) {
      await handleGoogleSignIn(
        { credential: savedCredential },
        true
      );
    }

  } catch (error) {
    message.textContent = error.message;
  }
});