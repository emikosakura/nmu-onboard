"use strict";

const { authenticate } = require("../lib/auth");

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
      return respond(403, {
        error: "Administrator access required."
      });
    }

    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return respond(400, {
        error: "Invalid request body."
      });
    }

    const userId = body?.userId;

    if (
      typeof userId !== "string" ||
      !/^rec[a-zA-Z0-9]{14}$/.test(userId)
    ) {
      return respond(400, {
        error: "Invalid user ID."
      });
    }

    // Prevent administrators from deleting themselves.
    if (userId === admin.id) {
      return respond(403, {
        error: "You cannot delete your own account."
      });
    }

    const {
      AIRTABLE_TOKEN,
      AIRTABLE_BASE_ID
    } = process.env;

    const airtableHeaders = {
      Authorization: `Bearer ${AIRTABLE_TOKEN}`,
      "Content-Type": "application/json"
    };

    const baseUrl =
      `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}`;

    const userUrl = `${baseUrl}/Users/${userId}`;

    // Verify that the user exists.
    const currentResponse = await fetch(userUrl, {
      headers: airtableHeaders
    });

    if (currentResponse.status === 404) {
      return respond(404, {
        error: "User not found."
      });
    }

    if (!currentResponse.ok) {
      return respond(502, {
        error: "Unable to retrieve user."
      });
    }

    const currentUser = await currentResponse.json();

    // Protect the last active administrator.
    if (
      currentUser.fields.Rights === "Admin" &&
      currentUser.fields.Status === "Active"
    ) {
      const users = [];
      let offset;

      do {
        const url = new URL(`${baseUrl}/Users`);

        if (offset) {
          url.searchParams.set("offset", offset);
        }

        const response = await fetch(url, {
          headers: airtableHeaders
        });

        if (!response.ok) {
          return respond(502, {
            error: "Unable to verify administrator accounts."
          });
        }

        const data = await response.json();

        users.push(...data.records);
        offset = data.offset;

      } while (offset);

      const otherAdmins = users.filter(record =>
        record.id !== userId &&
        record.fields.Rights === "Admin" &&
        record.fields.Status === "Active"
      );

      if (!otherAdmins.length) {
        return respond(403, {
          error: "The last active administrator cannot be deleted."
        });
      }
    }

    // Delete only the Users record.
    const deleteResponse = await fetch(userUrl, {
      method: "DELETE",
      headers: airtableHeaders
    });

    if (!deleteResponse.ok) {
      console.error(
        "Airtable user deletion failed:",
        deleteResponse.status
      );

      return respond(502, {
        error: "Unable to delete user from Airtable."
      });
    }

    const deleted = await deleteResponse.json();

    if (!deleted.deleted) {
      return respond(502, {
        error: "User deletion could not be confirmed."
      });
    }

    return respond(200, {
      success: true,
      userId
    });

  } catch (error) {
    console.error("deleteUser:", error.message);

    return respond(error.statusCode || 500, {
      error: error.statusCode
        ? error.message
        : "Unable to delete user."
    });
  }
};