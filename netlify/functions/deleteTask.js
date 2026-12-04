"use strict";

const { authenticate } = require("../lib/auth");

const API = "https://api.airtable.com/v0";

function taskError(message, statusCode = 400) {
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

  if (event.httpMethod !== "DELETE") {
    return respond(405, {
      success: false,
      error: "Method not allowed."
    });
  }

  try {
    // ----------------------------------------
    // 1. Authenticate and authorize
    // ----------------------------------------

    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (user.permission !== "Admin") {
      throw taskError(
        "Only Admins can delete tasks.",
        403
      );
    }

    // ----------------------------------------
    // 2. Validate request
    // ----------------------------------------

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw taskError("Invalid request body.");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw taskError("Invalid request body.");
    }

    const {
      projectId,
      taskId
    } = body;

    if (
      !validRecordId(projectId) ||
      !validRecordId(taskId)
    ) {
      throw taskError(
        "Invalid project or task ID."
      );
    }

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    const airtableHeaders = {
      Authorization: `Bearer ${AIRTABLE_TOKEN}`,
      "Content-Type": "application/json"
    };

    const taskUrl =
      `${API}/${AIRTABLE_BASE_ID}/Work/${taskId}`;

    // ----------------------------------------
    // 3. Verify task belongs to this project
    // ----------------------------------------

    const currentResponse = await fetch(
      taskUrl,
      {
        headers: airtableHeaders
      }
    );

    if (currentResponse.status === 404) {
      throw taskError("Task not found.", 404);
    }

    if (!currentResponse.ok) {
      throw taskError(
        "Unable to retrieve task.",
        502
      );
    }

    const task = await currentResponse.json();

    const sessionIds = task.fields.Session || [];

    if (
      sessionIds.length !== 1 ||
      sessionIds[0] !== projectId
    ) {
      throw taskError(
        "This task cannot be deleted from the selected project.",
        409
      );
    }

    // ----------------------------------------
    // 4. Delete only the Work record
    // ----------------------------------------

    // Never delete the linked Steps record.
    // It may belong to a template or another
    // existing project.

    const deleteResponse = await fetch(
      taskUrl,
      {
        method: "DELETE",
        headers: airtableHeaders
      }
    );

    if (!deleteResponse.ok) {
      console.error(
        "Airtable task deletion failed:",
        deleteResponse.status,
        await deleteResponse.text()
      );

      throw taskError(
        "Unable to confirm task deletion. Refresh before retrying.",
        502
      );
    }

    return respond(200, {
      success: true,
      projectId: projectId,
      taskId: taskId
    });

  } catch (error) {
    console.error(
      "deleteTask failed:",
      error.message
    );

    return respond(
      error.statusCode || 500,
      {
        success: false,
        error: error.statusCode
          ? error.message
          : "Unable to delete task."
      }
    );
  }
};