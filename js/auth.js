"use strict";

const GOOGLE_CLIENT_ID =
  "844507993343-9llk81gbehl92vlrlgjibko8508eepll.apps.googleusercontent.com";

let googleCredential = null;
let authenticatedUser = null;
let signInPending = false;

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

async function handleGoogleSignIn(response) {
  if (signInPending || authenticatedUser) return;

  const message = document.getElementById("authMessage");

  if (!response.credential) {
    message.textContent = "Google sign-in failed.";
    return;
  }

  signInPending = true;
  message.textContent = "Verifying your account...";

  try {
    const result = await fetch(
      "/.netlify/functions/verifyAuth",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + response.credential
        }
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

    message.textContent = "";

  } catch (error) {
    googleCredential = null;
    authenticatedUser = null;

    document.querySelector(".layout").style.display = "none";
    document.getElementById("roleOverlay")
      .classList.remove("hidden");

    message.textContent = error.message;

  } finally {
    signInPending = false;
  }
}

function signOut() {
  googleCredential = null;
  authenticatedUser = null;

  if (typeof google !== "undefined" && google.accounts) {
    google.accounts.id.disableAutoSelect();
  }

  window.location.reload();
}

window.addEventListener("load", function () {
  if (typeof google !== "undefined" && google.accounts) {
    initializeGoogleSignIn();
  } else {
    document.getElementById("authMessage").textContent =
      "Unable to load Google Sign-In.";
  }
});