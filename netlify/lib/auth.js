"use strict";

const { OAuth2Client } = require("google-auth-library");

const client = new OAuth2Client();

function authError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function authenticate(token) {
  const {
    GOOGLE_CLIENT_ID,
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID
  } = process.env;

  if (!GOOGLE_CLIENT_ID || !AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
    throw authError("Missing server configuration.", 500);
  }

  if (!token) {
    throw authError("Sign-in required.", 401);
  }

  // Verify the Google ID token
  let payload;

  try {
    const ticket = await client.verifyIdToken({
      idToken: token,
      audience: GOOGLE_CLIENT_ID
    });

    payload = ticket.getPayload();
  } catch (error) {
    throw authError("Invalid or expired Google credential.", 401);
  }

  if (!payload?.email || !payload.email_verified) {
    throw authError("Google email could not be verified.", 401);
  }

  const email = payload.email.toLowerCase();

  // Retrieve approved users from Airtable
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

  // Match the verified email to an Airtable user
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

  // Only active accounts can access OnBoard
  if (fields.Status !== "Active") {
    throw authError("Your account is not active.", 403);
  }

  // Validate the user's permission level

  const permission = fields.Rights || "";
  const validRights = ["Admin", "Contributor", "Viewer"];

  if (!validRights.includes(permission)) {
    throw authError("No valid permission level assigned.", 403);
  }

  // Return only the authenticated user's information
  return {
    id: user.id,
    email: email,
    firstName: fields["First Name"] || "",
    lastName: fields["Last Name"] || "",
    permission: permission,
    roleIds: fields.Roles || []
  };
}

module.exports = { authenticate };
