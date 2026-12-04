"use strict";

const { authenticate } = require("../lib/auth");

const API = "https://api.airtable.com/v0";

function templateError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validRecordId(id) {
  return typeof id === "string" &&
    /^rec[a-zA-Z0-9]{14}$/.test(id);
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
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
        "Airtable template request failed:",
        table,
        response.status,
        await response.text()
      );

      throw templateError(
        `Unable to process ${table} records.`,
        502
      );
    }

    const result = await response.json();

    await wait(250);

    return result;
  }

  async function fetchTable(table) {
    const records = [];
    let offset;

    do {
      const result = await airtable(
        table,
        "GET",
        offset
          ? "?offset=" + encodeURIComponent(offset)
          : ""
      );

      records.push(...result.records);
      offset = result.offset;

    } while (offset);

    return records;
  }

  async function deleteRecords(table, ids) {
    for (let i = 0; i < ids.length; i += 10) {
      const params = new URLSearchParams();

      ids.slice(i, i + 10).forEach(id => {
        params.append("records[]", id);
      });

      await airtable(
        table,
        "DELETE",
        "?" + params.toString()
      );
    }
  }

  let createdTemplateId = null;
  const createdStepIds = [];
  let publishingStarted = false;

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
      throw templateError(
        "Only Admins can manage templates.",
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
      throw templateError("Invalid request body.");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      throw templateError("Invalid request body.");
    }

    const {
      templateId,
      name,
      status,
      tasks
    } = body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 150
    ) {
      throw templateError(
        "Enter a valid template name."
      );
    }

    if (!["Active", "Inactive"].includes(status)) {
      throw templateError(
        "Invalid template status."
      );
    }

    if (templateId && !validRecordId(templateId)) {
      throw templateError("Invalid template ID.");
    }

    if (!Array.isArray(tasks) || tasks.length > 500) {
      throw templateError("Invalid template tasks.");
    }

    // ----------------------------------------
    // 3. Retrieve existing Airtable records
    // ----------------------------------------

    const templates = await fetchTable("Template List");
    const allSteps = await fetchTable("Steps");
    const roles = await fetchTable("Roles");

    const stepsById = new Map(
      allSteps.map(record => [record.id, record])
    );

    const validRoleIds = new Set(
      roles.map(record => record.id)
    );

    const existingTemplate = templateId
      ? templates.find(record => record.id === templateId)
      : null;

    if (templateId && !existingTemplate) {
      throw templateError(
        "Template not found.",
        404
      );
    }

    const duplicateName = templates.some(record =>
      record.id !== templateId &&
      String(record.fields["List Name (Unique)"] || "")
        .trim()
        .toLowerCase() === name.trim().toLowerCase()
    );

    if (duplicateName) {
      throw templateError(
        "A template with this name already exists.",
        409
      );
    }

    const existingStepIds = new Set(
      existingTemplate?.fields.Steps || []
    );

    // ----------------------------------------
    // 4. Validate and normalize tasks
    // ----------------------------------------

    const taskKeys = new Set();

    const normalizedTasks = tasks.map(task => {
      if (!task || typeof task !== "object") {
        throw templateError("Invalid task.");
      }

      if (
        typeof task.key !== "string" ||
        !task.key ||
        taskKeys.has(task.key)
      ) {
        throw templateError(
          "Invalid or duplicate task identifier."
        );
      }

      taskKeys.add(task.key);

      if (
        typeof task.title !== "string" ||
        !task.title.trim()
      ) {
        throw templateError(
          "Every task must have a title."
        );
      }

      if (
        !Number.isInteger(task.days) ||
        Math.abs(task.days) > 3650
      ) {
        throw templateError(
          `Invalid deadline offset for "${task.title}".`
        );
      }

      if (
        !Array.isArray(task.roleIds) ||
        !task.roleIds.every(id => validRoleIds.has(id))
      ) {
        throw templateError(
          `Invalid assigned roles for "${task.title}".`
        );
      }

      if (
        task.sourceStepId &&
        !stepsById.has(task.sourceStepId)
      ) {
        throw templateError(
          "An imported task could not be found."
        );
      }

      const dependencyKeys = task.dependencyKeys || [];

      if (
        !Array.isArray(dependencyKeys) ||
        !dependencyKeys.every(key => typeof key === "string")
      ) {
        throw templateError(
          "Invalid task dependencies."
        );
      }

      return {
        key: task.key,
        sourceStepId: task.sourceStepId || null,
        title: task.title.trim(),
        description: String(task.description || ""),
        days: task.days,
        roleIds: [...new Set(task.roleIds)],
        dependencyKeys: [...new Set(dependencyKeys)]
      };
    });

    for (const task of normalizedTasks) {
      if (
        task.dependencyKeys.some(key =>
          key === task.key || !taskKeys.has(key)
        )
      ) {
        throw templateError(
          `Invalid dependency for "${task.title}".`
        );
      }
    }

    // Reject circular dependencies.
    const tasksByKey = new Map(
      normalizedTasks.map(task => [task.key, task])
    );

    const visiting = new Set();
    const visited = new Set();

    function checkDependencies(key) {
      if (visiting.has(key)) {
        throw templateError(
          "Circular task dependencies are not allowed."
        );
      }

      if (visited.has(key)) return;

      visiting.add(key);

      for (const dependency of tasksByKey.get(key).dependencyKeys) {
        checkDependencies(dependency);
      }

      visiting.delete(key);
      visited.add(key);
    }

    normalizedTasks.forEach(task =>
      checkDependencies(task.key)
    );

    // ----------------------------------------
    // 5. Determine which steps can be reused
    // ----------------------------------------

    function sameIds(a, b) {
      return JSON.stringify([...a].sort()) ===
        JSON.stringify([...b].sort());
    }

    const reusable = new Map();
    const reusedIds = new Set();

    for (const task of normalizedTasks) {
      const source = stepsById.get(task.sourceStepId);

      if (
        !source ||
        !existingStepIds.has(source.id) ||
        reusedIds.has(source.id)
      ) {
        continue;
      }

      const fields = source.fields;

      const unchanged =
        (fields["Short Description"] || "") === task.title &&
        (fields["Long Description"] || "") === task.description &&
        fields.Days === task.days &&
        sameIds(fields.Roles || [], task.roleIds);

      if (unchanged) {
        reusable.set(task.key, source.id);
        reusedIds.add(source.id);
      }
    }

    // If dependencies change, create a replacement
    // instead of modifying an existing step.

    let changed;

    do {
      changed = false;

      for (const task of normalizedTasks) {
        if (!reusable.has(task.key)) continue;

        const source = stepsById.get(
          reusable.get(task.key)
        );

        const dependencyIds = task.dependencyKeys.map(
          key => reusable.get(key)
        );

        if (
          dependencyIds.some(id => !id) ||
          !sameIds(
            source.fields.Dependancies || [],
            dependencyIds
          )
        ) {
          reusable.delete(task.key);
          changed = true;
        }
      }

    } while (changed);

    // ----------------------------------------
    // 6. Create the template if necessary
    // ----------------------------------------

    let savedTemplateId = templateId;

    if (!existingTemplate) {
      const created = await airtable(
        "Template List",
        "POST",
        "",
        {
          fields: {
            "List Name (Unique)": name.trim(),
            "Status": "Inactive"
          }
        }
      );

      savedTemplateId = created.id;
      createdTemplateId = created.id;
    }

    // ----------------------------------------
    // 7. Create new and replacement steps
    // ----------------------------------------

    const savedIdsByKey = new Map(reusable);

    const newTasks = normalizedTasks.filter(
      task => !reusable.has(task.key)
    );

    for (let i = 0; i < newTasks.length; i += 10) {
      const batch = newTasks.slice(i, i + 10);

      const records = batch.map(task => ({
        fields: {
          "Short Description": task.title,
          "Long Description": task.description,
          "Days": task.days,
          "Roles": task.roleIds
        }
      }));

      const result = await airtable(
        "Steps",
        "POST",
        "",
        { records }
      );

      result.records.forEach((record, index) => {
        createdStepIds.push(record.id);

        savedIdsByKey.set(
          batch[index].key,
          record.id
        );
      });
    }

    // ----------------------------------------
    // 8. Remap dependencies
    // ----------------------------------------

    const dependencyUpdates = newTasks
      .filter(task => task.dependencyKeys.length > 0)
      .map(task => ({
        id: savedIdsByKey.get(task.key),
        fields: {
          "Dependancies": task.dependencyKeys.map(
            key => savedIdsByKey.get(key)
          )
        }
      }));

    for (
      let i = 0;
      i < dependencyUpdates.length;
      i += 10
    ) {
      await airtable(
        "Steps",
        "PATCH",
        "",
        {
          records: dependencyUpdates.slice(i, i + 10)
        }
      );
    }

    // ----------------------------------------
    // 9. Publish the final template
    // ----------------------------------------

    const finalStepIds = normalizedTasks.map(
      task => savedIdsByKey.get(task.key)
    );

    publishingStarted = true;

    await airtable(
      "Template List",
      "PATCH",
      "/" + savedTemplateId,
      {
        fields: {
          "List Name (Unique)": name.trim(),
          "Status": status,
          "Steps": finalStepIds
        }
      }
    );

    // Existing steps are never deleted.
    // Historical Work records remain linked
    // to their original step records.

    return respond(200, {
      success: true,
      templateId: savedTemplateId,
      taskCount: finalStepIds.length
    });

  } catch (error) {
    console.error(
      "saveTemplate failed:",
      error.message
    );

    let cleanupFailed = false;

    // Only clean up before publication begins.
    // Once publishing starts, the final request
    // may have succeeded despite a network error.

    if (!publishingStarted) {
      try {
        if (createdStepIds.length) {
          await deleteRecords(
            "Steps",
            createdStepIds
          );
        }

        if (createdTemplateId) {
          await airtable(
            "Template List",
            "DELETE",
            "/" + createdTemplateId
          );
        }

      } catch (cleanupError) {
        cleanupFailed = true;

        console.error(
          "Template cleanup failed:",
          cleanupError.message
        );
      }
    }

    return respond(
      error.statusCode || 500,
      {
        success: false,
        error: publishingStarted || cleanupFailed
          ? "Template save could not be confirmed. Check Airtable before retrying."
          : error.statusCode
            ? error.message
            : "Unable to save template."
      }
    );
  }
};