
"use strict";

const { authenticate } = require("../lib/auth");

function projectDeleteError(message, statusCode = 400) {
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

  let deletedTaskCount = 0;
  let deletionStarted = false;

  try {
    // 1. Authenticate and authorize

    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (user.permission !== "Admin") {
      throw projectDeleteError(
        "Only Admins can delete projects.", 403
      );
    }

    // 2. Validate request

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw projectDeleteError("Invalid request body.");
    }

    if (!body || typeof body !== "object" ||
        Array.isArray(body)) {
      throw projectDeleteError("Invalid request body.");
    }

    const { projectId, expectedTaskCount } = body;

    if (!validRecordId(projectId)) {
      throw projectDeleteError("Invalid project ID.");
    }

    if (!Number.isInteger(expectedTaskCount) ||
        expectedTaskCount < 0) {
      throw projectDeleteError("Invalid task count.");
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

      if (!response.ok) {
        console.error(
          "Airtable deletion request failed:",
          response.status,
          await response.text()
        );

        throw projectDeleteError(
          "Unable to complete Airtable request.",
          response.status === 404 ? 404 : 502
        );
      }

      const result = await response.json();

      await new Promise(
        resolve => setTimeout(resolve, 250)
      );

      return result;
    }

    // 3. Verify that the project exists

    await request("/Session/" + projectId);

    // 4. Retrieve all associated Work records

    async function getProjectTasks() {
      const tasks = [];
      let offset;

      do {
        const params = new URLSearchParams();

        params.append("fields[]", "Session");
        params.set("pageSize", "100");

        if (offset) {
          params.set("offset", offset);
        }

        const result = await request(
          "/Work?" + params.toString()
        );

        for (const record of result.records) {
          const sessionIds =
            record.fields.Session || [];

          if (sessionIds.includes(projectId)) {
            tasks.push(record);
          }
        }

        offset = result.offset;

      } while (offset);

      return tasks;
    }

    const tasks = await getProjectTasks();

    // Prevent deleting tasks shared with another project.

    const sharedTasks = tasks.some(record => {
      const sessionIds =
        record.fields.Session || [];

      return sessionIds.length !== 1 ||
        sessionIds[0] !== projectId;
    });

    if (sharedTasks) {
      throw projectDeleteError(
        "Some tasks are linked to multiple projects. " +
        "Resolve these links before deleting.",
        409
      );
    }

    // Require a fresh confirmation if the task count changed.

    if (tasks.length !== expectedTaskCount) {
      throw projectDeleteError(
        "The project's task count has changed. " +
        "Refresh the page before deleting.",
        409
      );
    }

    // 5. Delete Work records in batches of 10

    // Never delete Steps, Templates, Sites or Roles.

    for (let i = 0; i < tasks.length; i += 10) {
      const batch = tasks.slice(i, i + 10);

      const params = new URLSearchParams();

      batch.forEach(record => {
        params.append("records[]", record.id);
      });

      deletionStarted = true;

      const result = await request(
        "/Work?" + params.toString(),
        { method: "DELETE" }
      );

      const confirmedIds = new Set(
        (result.records || [])
          .filter(record => record.deleted === true)
          .map(record => record.id)
      );

      deletedTaskCount += batch.filter(
        record => confirmedIds.has(record.id)
      ).length;

      if (!batch.every(
        record => confirmedIds.has(record.id)
      )) {
        throw projectDeleteError(
          "Unable to confirm all task deletions.",
          502
        );
      }
    }

    // 6. Verify no associated Work records remain

    const remainingTasks = await getProjectTasks();

    if (remainingTasks.length > 0) {
      throw projectDeleteError(
        "Associated tasks still exist. " +
        "Refresh before retrying.",
        409
      );
    }

    // 7. Delete the Session record

    deletionStarted = true;

    const deletedProject = await request(
      "/Session/" + projectId,
      { method: "DELETE" }
    );

    if (deletedProject.deleted !== true ||
        deletedProject.id !== projectId) {
      throw projectDeleteError(
        "Unable to confirm project deletion.",
        502
      );
    }

    return respond(200, {
      success: true,
      projectId,
      deletedTaskCount
    });

  } catch (error) {
    console.error(
      "deleteProject failed:", error.message
    );

    return respond(error.statusCode || 500, {
      success: false,
      deletedTaskCount,
      error: deletionStarted
        ? "Deletion may be incomplete. " +
          "Refresh the page and check the remaining " +
          "project records before retrying."
        : error.statusCode
          ? error.message
          : "Unable to delete project."
    });
  }
};
