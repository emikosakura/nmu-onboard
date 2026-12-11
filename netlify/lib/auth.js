"use strict";

const { OAuth2Client } = require("google-auth-library");
const crypto = require("node:crypto");

const client = new OAuth2Client();

const DEMO_USERS = Object.freeze({
  Admin: "admin@example.com",
  Contributor: "contributor@example.com",
  Viewer: "viewer@example.com"
});

function authError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isDemoEnabled() {
  const {
    DEMO_MODE,
    DEMO_BASE_ID,
    DEMO_SIGNING_SECRET,
    AIRTABLE_BASE_ID
  } = process.env;

  return (
    DEMO_MODE === "true" &&
    Boolean(DEMO_BASE_ID) &&
    DEMO_BASE_ID === AIRTABLE_BASE_ID &&
    typeof DEMO_SIGNING_SECRET === "string" &&
    DEMO_SIGNING_SECRET.length >= 32
  );
}

function signDemoPayload(payload) {
  return crypto
    .createHmac("sha256", process.env.DEMO_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
}

function createDemoCredential(role) {
  if (!isDemoEnabled()) {
    throw authError("Testing access is disabled.", 403);
  }

  if (!Object.hasOwn(DEMO_USERS, role)) {
    throw authError("Invalid testing role.", 400);
  }

  const payload = Buffer.from(
    JSON.stringify({
      role,
      base: process.env.AIRTABLE_BASE_ID,
      exp: Math.floor(Date.now() / 1000) + 3600
    })
  ).toString("base64url");

  return `demo.${payload}.${signDemoPayload(payload)}`;
}

function verifyDemoCredential(token) {
  if (!isDemoEnabled()) {
    throw authError("Testing access is disabled.", 403);
  }

  const parts = token.split(".");

  if (parts.length !== 3) {
    throw authError("Invalid testing credential.", 401);
  }

  const [, payload, signature] = parts;

  const expected = Buffer.from(signDemoPayload(payload));
  const received = Buffer.from(signature);

  if (
    expected.length !== received.length ||
    !crypto.timingSafeEqual(expected, received)
  ) {
    throw authError("Invalid testing credential.", 401);
  }

  let data;

  try {
    data = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    );
  } catch {
    throw authError("Invalid testing credential.", 401);
  }

  if (
    !data ||
    !Object.hasOwn(DEMO_USERS, data.role) ||
    data.base !== process.env.AIRTABLE_BASE_ID ||
    !Number.isFinite(data.exp) ||
    data.exp <= Math.floor(Date.now() / 1000)
  ) {
    throw authError("Invalid or expired testing session.", 401);
  }

  return {
    email: DEMO_USERS[data.role],
    role: data.role
  };
}

async function authenticate(token) {
  const {
    GOOGLE_CLIENT_ID,
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID
  } = process.env;

  if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
    throw authError("Missing server configuration.", 500);
  }

  if (!token || typeof token !== "string") {
    throw authError("Sign-in required.", 401);
  }

  let email;
  let demoRole = null;

  if (token.startsWith("demo.")) {
    const demo = verifyDemoCredential(token);

    email = demo.email;
    demoRole = demo.role;
  } else {
    if (!GOOGLE_CLIENT_ID) {
      throw authError("Missing Google configuration.", 500);
    }

    let payload;

    try {
      const ticket = await client.verifyIdToken({
        idToken: token,
        audience: GOOGLE_CLIENT_ID
      });

      payload = ticket.getPayload();
    } catch {
      throw authError(
        "Invalid or expired Google credential.",
        401
      );
    }

    if (!payload?.email || !payload.email_verified) {
      throw authError(
        "Google email could not be verified.",
        401
      );
    }

    email = payload.email.trim().toLowerCase();

    if (Object.values(DEMO_USERS).includes(email)) {
      throw authError("Reserved testing account.", 403);
    }
  }

  // Retrieve approved users from Airtable.
  const users = [];
  let offset;

  do {
    const url = new URL(
      `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/Users`
    );

    if (offset) {
      url.searchParams.set("offset", offset);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${AIRTABLE_TOKEN}`
      }
    });

    if (!response.ok) {
      throw authError("Unable to verify user access.", 502);
    }

    const data = await response.json();

    users.push(...data.records);
    offset = data.offset;
  } while (offset);

  const matches = users.filter(record =>
    (record.fields["Email Address"] || "")
      .trim()
      .toLowerCase() === email
  );

  if (matches.length !== 1) {
    throw authError("Account is not authorized.", 403);
  }

  const user = matches[0];
  const fields = user.fields;

  if (fields.Status !== "Active") {
    throw authError("Your account is not active.", 403);
  }

  const permission = fields.Rights || "";

  if (!["Admin", "Contributor", "Viewer"].includes(permission)) {
    throw authError("No valid permission level assigned.", 403);
  }

  if (demoRole && permission !== demoRole) {
    throw authError("Testing account configuration is invalid.", 403);
  }

  return {
    id: user.id,
    email,
    firstName: fields["First Name"] || "",
    lastName: fields["Last Name"] || "",
    permission,
    roleIds: fields.Roles || []
  };
}

module.exports = {
  authenticate,
  isDemoEnabled,
  createDemoCredential
};