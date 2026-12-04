"use strict";

const { authenticate } = require("../lib/auth");

function userError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validRecordId(id) {
  return typeof id === "string" &&
    /^rec[a-zA-Z0-9]{14}$/.test(id);
}

exports.handler = async function(event) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  function respond(statusCode, body) {
    return {
      statusCode,
      headers,
      body: JSON.stringify(body)
    };
  }

  if (event.httpMethod !== "POST") {
    return respond(405, {
      error: "Method not allowed."
    });
  }

  try {
    const authorization =
      event.headers.authorization ||
      event.headers.Authorization || "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const admin = await authenticate(token);

    if (admin.permission !== "Admin") {
      throw userError(
        "Administrator access required.", 403
      );
    }

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw userError("Invalid request body.");
    }

    if (!body || typeof body !== "object" ||
        Array.isArray(body)) {
      throw userError("Invalid request body.");
    }

    const userId = body.userId ?? null;

    if (userId !== null && !validRecordId(userId)) {
      throw userError("Invalid user ID.");
    }

    const email = String(body.email || "")
      .trim().toLowerCase();

    const firstName = String(body.firstName || "")
      .trim();

    const lastName = String(body.lastName || "")
      .trim();

    const permission = body.permission;
    const status = body.status;
    const roleIds = body.roleIds;

    if (
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      throw userError("Enter a valid email address.");
    }

    if (
      !firstName ||
      firstName.length > 100 ||
      lastName.length > 100
    ) {
      throw userError("Enter a valid name.");
    }

    if (
      !["Admin", "Contributor", "Viewer"]
        .includes(permission)
    ) {
      throw userError("Invalid access level.");
    }

    if (!["Active", "Inactive"].includes(status)) {
      throw userError("Invalid account status.");
    }

    if (
      !Array.isArray(roleIds) ||
      roleIds.length > 100 ||
      !roleIds.every(validRecordId)
    ) {
      throw userError("Invalid role assignments.");
    }

    const uniqueRoleIds = [...new Set(roleIds)];

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    const baseUrl =
      `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}`;

    const airtableHeaders = {
      Authorization: `Bearer ${AIRTABLE_TOKEN}`,
      "Content-Type": "application/json"
    };

    async function fetchRecords(table) {
      const records = [];
      let offset;

      do {
        const url = new URL(
          `${baseUrl}/${encodeURIComponent(table)}`
        );

        if (offset) {
          url.searchParams.set("offset", offset);
        }

        const response = await fetch(url, {
          headers: airtableHeaders
        });

        if (!response.ok) {
          throw userError(
            "Unable to retrieve Airtable records.", 502
          );
        }

        const data = await response.json();

        records.push(...data.records);
        offset = data.offset;

      } while (offset);

      return records;
    }

    const users = await fetchRecords("Users");

    const existingUser = userId
      ? users.find(record => record.id === userId)
      : null;

    if (userId && !existingUser) {
      throw userError("User not found.", 404);
    }

    const duplicate = users.some(record =>
      record.id !== userId &&
      (record.fields["Email Address"] || "")
        .trim().toLowerCase() === email
    );

    if (duplicate) {
      throw userError(
        "A user with this email already exists.", 409
      );
    }

    // Prevent an Admin from removing their own access.
    if (userId === admin.id) {
      if (
        permission !== "Admin" ||
        status !== "Active" ||
        email !== admin.email
      ) {
        throw userError(
          "You cannot revoke or change your own sign-in access.",
          403
        );
      }
    }

    // Protect the last active administrator.
    if (
      existingUser &&
      existingUser.fields.Rights === "Admin" &&
      existingUser.fields.Status === "Active" &&
      (permission !== "Admin" || status !== "Active")
    ) {
      const otherAdmins = users.filter(record =>
        record.id !== userId &&
        record.fields.Rights === "Admin" &&
        record.fields.Status === "Active"
      );

      if (!otherAdmins.length) {
        throw userError(
          "At least one active administrator is required."
        );
      }
    }

    // Verify that every selected role exists.
    const roles = await fetchRecords("Roles");

    const validRoleIds = new Set(
      roles.map(record => record.id)
    );

    if (
      uniqueRoleIds.some(id => !validRoleIds.has(id))
    ) {
      throw userError(
        "One or more selected roles do not exist."
      );
    }

    const fields = {
      "Email Address": email,
      "First Name": firstName,
      "Last Name": lastName,
      Rights: permission,
      Status: status,
      Roles: uniqueRoleIds
    };

    const url = userId
      ? `${baseUrl}/Users/${userId}`
      : `${baseUrl}/Users`;

    const response = await fetch(url, {
      method: userId ? "PATCH" : "POST",
      headers: airtableHeaders,
      body: JSON.stringify({ fields })
    });

    if (!response.ok) {
      console.error(
        "Airtable user save failed:",
        response.status,
        await response.text()
      );

      throw userError(
        "Unable to save user to Airtable.", 502
      );
    }

    const saved = await response.json();

    return respond(200, {
      success: true,
      userId: saved.id
    });

  } catch (error) {
    console.error("saveUser:", error.message);

    return respond(error.statusCode || 500, {
      success: false,
      error: error.statusCode
        ? error.message
        : "Unable to save user."
    });
  }
};