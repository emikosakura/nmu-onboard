"use strict";

/* ---------- Google authentication ---------- */

const GOOGLE_CLIENT_ID = "844507993343-9llk81gbehl92vlrlgjibko8508eepll.apps.googleusercontent.com";

/* ---------- Initialize Google Sign-In ---------- */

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
  
  /* ---------- Handle Google Sign-In response ---------- */
  
  function handleGoogleSignIn(response) {
    if (response.credential) {
      document.getElementById("authMessage").textContent =
        "Google sign-in response received!";
    }
  }
  
  /* ---------- Initialize authentication on page load ---------- */
  
  window.addEventListener("load", function () {
    if (typeof google !== "undefined" && google.accounts) {
      initializeGoogleSignIn();
    } else {
      document.getElementById("authMessage").textContent =
        "Unable to load Google Sign-In.";
    }
  });