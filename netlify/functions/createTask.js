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

function validDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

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

  if (event.httpMethod !== "POST") {
    return respond(405, {
      success: false,
      error: "Method not allowed."
    });
  }

  const {
    AIRTABLE_TOKEN,
    AIRTABLE_BASE_ID
  } = process.env;

  async function airtable(
    table,
    method = "GET",
    path = "",
    body
  ) {
    const url =
      `${API}/${AIRTABLE_BASE_ID}/` +
      encodeURIComponent(table) + path;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${AIRTABLE_TOKEN}`,
        "Content-Type": "application/json"
      },
      ...(body ? {
        body: JSON.stringify(body)
      } : {})
    });

    if (!response.ok) {
      console.error(
        "Airtable task request failed:",
        table,
        response.status,
        await response.text()
      );

      throw taskError(
        response.status === 404
          ? `${table} record not found.`
          : `Unable to process ${table} records.`,
        response.status === 404 ? 404 : 502
      );
    }

    const result = await response.json();

    await new Promise(
      resolve => setTimeout(resolve, 250)
    );

    return result;
  }

  let createdStepId = null;
  let workCreationStarted = false;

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
        "Only Admins can create tasks.",
        403
      );
    }

    // ----------------------------------------
    // 2. Parse and validate request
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
      title,
      description = "",
      assignedRoleIds,
      dueDate,
      priority = null
    } = body;

    if (!validRecordId(projectId)) {
      throw taskError("Invalid project ID.");
    }

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 500
    ) {
      throw taskError("Enter a valid task title.");
    }

    if (
      typeof description !== "string" ||
      description.length > 10000
    ) {
      throw taskError("Invalid task description.");
    }

    if (
      !Array.isArray(assignedRoleIds) ||
      !assignedRoleIds.every(validRecordId)
    ) {
      throw taskError("Invalid assigned roles.");
    }

    if (!validDate(dueDate)) {
      throw taskError("Enter a valid due date.");
    }

    if (
      !["High", "Medium", "Low", null]
        .includes(priority)
    ) {
      throw taskError("Invalid task priority.");
    }

    const roleIds = [
      ...new Set(assignedRoleIds)
    ];

    // ----------------------------------------
    // 3. Verify project and roles
    // ----------------------------------------

    const session = await airtable(
      "Session",
      "GET",
      "/" + projectId
    );

    const startDate = String(
      session.fields["Start Date"] || ""
    ).slice(0, 10);

    if (!validDate(startDate)) {
      throw taskError(
        "This project does not have a valid start date."
      );
    }

    for (const roleId of roleIds) {
      await airtable(
        "Roles",
        "GET",
        "/" + roleId
      );
    }

    // ----------------------------------------
    // 4. Calculate the deadline offset
    // ----------------------------------------

    const start = new Date(
      startDate + "T00:00:00Z"
    );

    const due = new Date(
      dueDate + "T00:00:00Z"
    );

    const days = Math.round(
      (start.getTime() - due.getTime()) /
      86400000
    );

    // ----------------------------------------
    // 5. Create a standalone Step
    // ----------------------------------------

    // Do not link this Step to a template.
    // It belongs only to the current project.

    const step = await airtable(
      "Steps",
      "POST",
      "",
      {
        fields: {
          "Short Description": title.trim(),
          "Long Description": description,
          "Days": days,
          "Roles": roleIds
        }
      }
    );

    createdStepId = step.id;

    // ----------------------------------------
    // 6. Create the project Work record
    // ----------------------------------------

    const workFields = {
      "Session": [projectId],
      "Steps": [createdStepId],
      "Status": "Not Started",
      "Custom Due Date": dueDate
    };

    if (priority !== null) {
      workFields.Priority = priority;
    }

    workCreationStarted = true;

    const work = await airtable(
      "Work",
      "POST",
      "",
      {
        fields: workFields
      }
    );

    // ----------------------------------------
    // 7. Return the saved task
    // ----------------------------------------

    return respond(200, {
      success: true,
      projectId: projectId,
      taskId: work.id,
      stepId: createdStepId
    });

  } catch (error) {
    console.error(
      "createTask failed:",
      error.message
    );

    let cleanupFailed = false;

    // Clean up an unused Step if Work creation
    // has not started.

    if (createdStepId && !workCreationStarted) {
      try {
        await airtable(
          "Steps",
          "DELETE",
          "/" + createdStepId
        );

      } catch (cleanupError) {
        cleanupFailed = true;

        console.error(
          "Task cleanup failed:",
          cleanupError.message
        );
      }
    }

    return respond(
      error.statusCode || 500,
      {
        success: false,
        error: workCreationStarted || cleanupFailed
          ? "Task creation could not be confirmed. Check Airtable before retrying."
          : error.statusCode
            ? error.message
            : "Unable to create task."
      }
    );
  }
};