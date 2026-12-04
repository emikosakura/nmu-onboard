
"use strict";

const { authenticate } = require("../lib/auth");

const AIRTABLE_API_URL = "https://api.airtable.com/v0";

function requestError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isValidRecordId(id) {
  return typeof id === "string" &&
    /^rec[a-zA-Z0-9]{14}$/.test(id);
}

function isValidDate(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function todayDate() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(part => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

function effectiveRoleIds(fields) {
  return fields["Use Custom Assignee"]
    ? fields["Custom Assignee"] || []
    : fields.Assignee || [];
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
    /* ---------- Authenticate user ---------- */

    const authorization =
      event.headers.authorization ||
      event.headers.Authorization ||
      "";

    const token = authorization.startsWith("Bearer ")
      ? authorization.slice(7)
      : null;

    const user = await authenticate(token);

    if (!["Admin", "Contributor"].includes(user.permission)) {
      throw requestError(
        "You do not have permission to edit tasks.",
        403
      );
    }

    /* ---------- Validate request ---------- */

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      throw requestError("Invalid request body.", 400);
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw requestError("Invalid request body.", 400);
    }

    const { taskId, updates } = body;

    if (!isValidRecordId(taskId)) {
      throw requestError("Invalid task ID.", 400);
    }

    if (
      !updates ||
      typeof updates !== "object" ||
      Array.isArray(updates) ||
      Object.keys(updates).length === 0
    ) {
      throw requestError("No task updates provided.", 400);
    }

    const allowedUpdates = [
        "done",
        "status",
        "customDue",
        "priority",
        "assignedRoleIds",
        "restoreDefaultAssignee",
        "documentLinks"
      ];

    for (const key of Object.keys(updates)) {
      if (!allowedUpdates.includes(key)) {
        throw requestError(
          "Unsupported update: " + key,
          400
        );
      }
    }

    /* ---------- Airtable connection ---------- */

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    const airtableHeaders = {
      Authorization: `Bearer ${AIRTABLE_TOKEN}`,
      "Content-Type": "application/json"
    };

    const taskUrl =
      `${AIRTABLE_API_URL}/${AIRTABLE_BASE_ID}/Work/${taskId}`;

    /* ---------- Retrieve current task ---------- */

    const currentResponse = await fetch(taskUrl, {
      headers: airtableHeaders
    });

    if (currentResponse.status === 404) {
      throw requestError("Task not found.", 404);
    }

    if (!currentResponse.ok) {
      throw requestError(
        "Unable to retrieve task.",
        502
      );
    }

    const currentTask = await currentResponse.json();

    /* ---------- Enforce permissions ---------- */

    if (user.permission === "Contributor") {
      const assignedRoles = effectiveRoleIds(
        currentTask.fields
      );

      const isAssigned = assignedRoles.some(
        id => (user.roleIds || []).includes(id)
      );

      if (!isAssigned) {
        throw requestError(
          "You can only update tasks assigned to your roles.",
          403
        );
      }

      const adminOnlyUpdate = Object.keys(updates).some(
        key => !["done", "status", "documentLinks"].includes(key)
      );

      if (adminOnlyUpdate) {
        throw requestError(
          "Only Admins can edit deadlines, priorities, and assignments.",
          403
        );
      }
    }

    /* ---------- Prepare Airtable fields ---------- */

    const fields = {};

    if ("documentLinks" in updates) {
        const links = updates.documentLinks;
      
        if (!Array.isArray(links) || links.length > 20) {
          throw requestError("Invalid document links.", 400);
        }
      
        const validatedLinks = links.map(link => {
          if (
            !link ||
            typeof link.name !== "string" ||
            typeof link.url !== "string"
          ) {
            throw requestError("Invalid document link.", 400);
          }
      
          const name = link.name.trim();
          const url = link.url.trim();
      
          if (!name || name.length > 150 || url.length > 2048) {
            throw requestError("Invalid document name or URL.", 400);
          }
      
          let parsed;
      
          try {
            parsed = new URL(url);
          } catch {
            throw requestError("Enter a valid Google Drive URL.", 400);
          }
      
          if (
            parsed.protocol !== "https:" ||
            !["drive.google.com", "docs.google.com"]
              .includes(parsed.hostname) ||
            parsed.username ||
            parsed.password ||
            parsed.port
          ) {
            throw requestError(
              "Only Google Drive and Google Docs links are allowed.",
              400
            );
          }
      
          return {
            name,
            url: parsed.href
          };
        });
      
        fields["Document Links"] = JSON.stringify(validatedLinks);
      }

    const validStatuses = [
      "Not Started",
      "In Progress",
      "Blocked",
      "Complete"
    ];

    if ("done" in updates && "status" in updates) {
      throw requestError(
        "Provide either completion or status, not both.",
        400
      );
    }

    // Complete or reopen a task.
    if ("done" in updates) {
      if (typeof updates.done !== "boolean") {
        throw requestError(
          "Completion status must be true or false.",
          400
        );
      }

      fields.Status = updates.done
        ? "Complete"
        : "Not Started";

      fields["Completed Date"] = updates.done
        ? currentTask.fields["Completed Date"] || todayDate()
        : null;
    }

    // Change task status.
    if ("status" in updates) {
      if (!validStatuses.includes(updates.status)) {
        throw requestError("Invalid task status.", 400);
      }

      fields.Status = updates.status;

      fields["Completed Date"] =
        updates.status === "Complete"
          ? currentTask.fields["Completed Date"] || todayDate()
          : null;
    }

    // Override or restore the calculated deadline.
    if ("customDue" in updates) {
      if (
        updates.customDue !== null &&
        !isValidDate(updates.customDue)
      ) {
        throw requestError("Invalid due date.", 400);
      }

      fields["Custom Due Date"] = updates.customDue;
    }

    // Set or clear priority.
    if ("priority" in updates) {
      const validPriorities = [
        "High",
        "Medium",
        "Low",
        null
      ];

      if (!validPriorities.includes(updates.priority)) {
        throw requestError("Invalid priority.", 400);
      }

      fields.Priority = updates.priority;
    }

    /* ---------- Assignment overrides ---------- */

    if (
      "assignedRoleIds" in updates &&
      "restoreDefaultAssignee" in updates
    ) {
      throw requestError(
        "Choose either a custom assignment or the default assignment.",
        400
      );
    }

    if ("assignedRoleIds" in updates) {
      const ids = updates.assignedRoleIds;

      if (
        !Array.isArray(ids) ||
        !ids.every(isValidRecordId)
      ) {
        throw requestError(
          "Invalid role assignments.",
          400
        );
      }

      const uniqueIds = [...new Set(ids)];

      // Confirm each selected role exists.
      for (const roleId of uniqueIds) {
        const roleResponse = await fetch(
          `${AIRTABLE_API_URL}/${AIRTABLE_BASE_ID}/Roles/${roleId}`,
          { headers: airtableHeaders }
        );

        if (roleResponse.status === 404) {
          throw requestError(
            "An assigned role does not exist.",
            400
          );
        }

        if (!roleResponse.ok) {
          throw requestError(
            "Unable to verify role assignments.",
            502
          );
        }

        await new Promise(
          resolve => setTimeout(resolve, 250)
        );
      }

      // Never write to the computed Assignee field.
      fields["Custom Assignee"] = uniqueIds;
      fields["Use Custom Assignee"] = true;
    }

    // Restore the original template assignment.
    if ("restoreDefaultAssignee" in updates) {
      if (updates.restoreDefaultAssignee !== true) {
        throw requestError(
          "Invalid assignment reset.",
          400
        );
      }

      fields["Custom Assignee"] = [];
      fields["Use Custom Assignee"] = false;
    }

    /* ---------- Save changes to Airtable ---------- */

    const updateResponse = await fetch(taskUrl, {
      method: "PATCH",
      headers: airtableHeaders,
      body: JSON.stringify({ fields })
    });

    if (!updateResponse.ok) {
      console.error(
        "Airtable update failed:",
        updateResponse.status,
        await updateResponse.text()
      );

      throw requestError(
        "Unable to save task changes to Airtable.",
        502
      );
    }

    const updatedTask = await updateResponse.json();
    const saved = updatedTask.fields;

    /* ---------- Return confirmed saved values ---------- */

    return respond(200, {
      success: true,
      task: {
        id: updatedTask.id,
        fields: {
          "Completed Date":
            saved["Completed Date"] || null,

          "Status":
            saved.Status || (
              saved["Completed Date"]
                ? "Complete"
                : "Not Started"
            ),

          "Due Date":
            saved["Due Date"] || null,

          "Custom Due Date":
            saved["Custom Due Date"] || null,

          "Effective Due Date":
            saved["Effective Due Date"] || null,

          "Priority":
            saved.Priority || null,
            
        
        "Document Links":
            saved["Document Links"] || "",

          "Assignee":
            saved.Assignee || [],

          "Custom Assignee":
            saved["Custom Assignee"] || [],

          "Use Custom Assignee":
            Boolean(saved["Use Custom Assignee"])
        }
      }
    });

  } catch (error) {
    console.error(
      "updateTask failed:",
      error.message
    );

    return respond(error.statusCode || 500, {
      success: false,
      error: error.statusCode
        ? error.message
        : "Unable to update task."
    });
  }
};
