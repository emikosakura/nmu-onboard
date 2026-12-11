"use strict";

const {
  authenticate,
  createDemoCredential
} = require("../lib/auth");

exports.handler = async function (event) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({
        error: "Method not allowed."
      })
    };
  }

  try {
    let body;

    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          error: "Invalid request."
        })
      };
    }

    const credential = createDemoCredential(body?.role);

    await authenticate(credential);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        success: true,
        credential
      })
    };

  } catch (error) {
    return {
      statusCode: error.statusCode || 500,
      headers,
      body: JSON.stringify({
        success: false,
        error: error.statusCode
          ? error.message
          : "Testing sign-in failed."
      })
    };
  }
};