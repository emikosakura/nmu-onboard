"use strict";

const { isDemoEnabled } = require("../lib/auth");

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod !== "GET") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Method not allowed."
      })
    };
  }

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({
      googleClientId: process.env.GOOGLE_CLIENT_ID || "",
      demoEnabled: isDemoEnabled()
    })
  };
};