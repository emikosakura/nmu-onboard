
"use strict";

const { authenticate } = require("../lib/auth");

function projectUpdateError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validRecordId(id) {
  return typeof id === "string" &&
    /^rec[a-zA-Z0-9]{14}$/.test(id);
}

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) return false;

  const date = new Date(value + "T00:00:00Z");

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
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

  if (event.httpMethod !== "PATCH") {
    return respond(405, {
      success: false,
      error: "Method not allowed."
    });
  }

  try {
    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (user.permission !== "Admin") {
      throw projectUpdateError(
        "Only Admins can edit projects.", 403
      );
    }

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw projectUpdateError(
        "Invalid request body.", 400
      );
    }

    if (!body || typeof body !== "object" ||
        Array.isArray(body)) {
      throw projectUpdateError(
        "Invalid request body.", 400
      );
    }

    const {
      projectId,
      programType,
      startDate,
      duration
    } = body;

    if (!validRecordId(projectId)) {
      throw projectUpdateError(
        "Invalid project ID.", 400
      );
    }

    const programTypes = [
      "Swim Safely Series (SSS)",
      "Learn to Swim (LTS)"
    ];

    if (!programTypes.includes(programType)) {
      throw projectUpdateError(
        "Select a valid program type.", 400
      );
    }

    if (!validDate(startDate)) {
      throw projectUpdateError(
        "Invalid start date.", 400
      );
    }

    if (
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 365
    ) {
      throw projectUpdateError(
        "Duration must be between 1 and 365 days.",
        400
      );
    }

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

    async function request(path, options = {}) {
      const response = await fetch(baseUrl + path, {
        ...options,
        headers: airtableHeaders
      });

      if (response.status === 404) {
        throw projectUpdateError(
          "Project not found.", 404
        );
      }

      if (!response.ok) {
        console.error(
          "Airtable request failed:",
          response.status,
          await response.text()
        );

        throw projectUpdateError(
          "Unable to update project in Airtable.",
          502
        );
      }

      return response.json();
    }

    const current = await request(
      "/Session/" + projectId
    );

    // Prevent duplicate projects at the same site.
    const siteIds = current.fields.Site || [];

    let offset;

    do {
      const result = await request(
        "/Session" +
        (offset
          ? "?offset=" + encodeURIComponent(offset)
          : "")
      );

      const duplicate = result.records.some(record =>
        record.id !== projectId &&
        (record.fields.Site || []).some(
          id => siteIds.includes(id)
        ) &&
        String(record.fields["Start Date"] || "")
          .slice(0, 10) === startDate &&
        record.fields["Program Type"] === programType
      );

      if (duplicate) {
        throw projectUpdateError(
          "A matching project already exists.", 409
        );
      }

      offset = result.offset;

      await new Promise(
        resolve => setTimeout(resolve, 250)
      );

    } while (offset);

    // Update only Session fields.
    // Existing Work records and custom dates are preserved.
    await request("/Session/" + projectId, {
      method: "PATCH",
      body: JSON.stringify({
        fields: {
          "Program Type": programType,
          "Start Date": startDate,
          "Duration (Days)": duration
        }
      })
    });

    return respond(200, {
      success: true,
      projectId
    });

  } catch (error) {
    console.error(
      "updateProject failed:", error.message
    );

    return respond(error.statusCode || 500, {
      success: false,
      error: error.statusCode
        ? error.message
        : "Unable to update project."
    });
  }
};
