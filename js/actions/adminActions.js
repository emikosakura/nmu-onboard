"use strict";

async function adminRequest(
  endpoint,
  method = "GET",
  payload
) {
  if (authenticatedUser?.permission !== "Admin") {
    throw new Error("Administrator access required.");
  }

  if (!googleCredential) {
    throw new Error("Sign-in required.");
  }

  const options = {
    method,
    headers: {
      Authorization: "Bearer " + googleCredential,
      "Content-Type": "application/json"
    },
    cache: "no-store"
  };

  if (payload !== undefined) {
    options.body = JSON.stringify(payload);
  }

  const response = await fetch(
    "/.netlify/functions/" + endpoint,
    options
  );

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.error || "Unable to complete request."
    );
  }

  return data;
}

async function loadAdminUsers() {
  if (adminLoading) return;

  adminLoading = true;
  adminLoadError = "";

  const requestingUser = authenticatedUser?.id;
  const requestingCredential = googleCredential;

  try {
    const result = await adminRequest("getUsers");

    if (
      authenticatedUser?.id !== requestingUser ||
      googleCredential !== requestingCredential ||
      authenticatedUser?.permission !== "Admin"
    ) {
      return;
    }

    adminUsers = result.users;

  } catch (error) {
    adminLoadError = error.message;

  } finally {
    adminLoading = false;

    if (
      state.view === "admin" &&
      authenticatedUser?.permission === "Admin"
    ) {
      renderMain(false);
    }
  }
}

function adminFormError(message) {
  const element =
    document.getElementById("admFormError");

  if (element) {
    element.textContent = message;
  }
}

async function handleAdminAction(act, el) {
  if (authenticatedUser?.permission !== "Admin") {
    return;
  }

  if (adminSaving) return;

  if (act === "adm-refresh") {
    adminUsers = null;
    adminLoadError = "";
    adminDraft = null;
    renderMain(false);
    return;
  }

  if (act === "adm-add") {
    adminDraft = {
      id: null,
      email: "",
      firstName: "",
      lastName: "",
      permission: "Viewer",
      status: "Active",
      roleIds: []
    };

    renderMain(false);
    return;
  }

  if (act === "adm-edit") {
    const user = (adminUsers || []).find(
      user => user.id === el.dataset.id
    );

    if (!user) return;

    adminDraft = {
      ...user,
      roleIds: [...user.roleIds]
    };

    renderMain(false);
    return;
  }

  if (act === "adm-cancel") {
    adminDraft = null;
    renderMain(false);
    return;
  }

  if (act === "adm-delete") {
    await deleteAdminUser(el);
    return;
  }
  
  if (act === "adm-save") {
    await saveAdminUser(el);
  }
}

async function saveAdminUser(button) {
  if (!adminDraft || adminSaving) return;

  const payload = {
    userId: adminDraft.id,
    firstName: document
      .getElementById("admFirstName").value.trim(),
    lastName: document
      .getElementById("admLastName").value.trim(),
    email: document
      .getElementById("admEmail").value.trim(),
    permission: document
      .getElementById("admPermission").value,
    status: document
      .getElementById("admStatus").value,
    roleIds: Array.from(
      document.querySelectorAll(
        'input[name="admRoles"]:checked'
      )
    ).map(input => input.value)
  };

  if (!payload.firstName) {
    adminFormError("Please enter a first name.");
    return;
  }

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
      .test(payload.email)
  ) {
    adminFormError("Please enter a valid email address.");
    return;
  }

  if (!payload.permission) {
    adminFormError("Please select an access level.");
    return;
  }

  if (
    payload.permission === "Contributor" &&
    !payload.roleIds.length
  ) {
    if (!confirm(
      "This Contributor has no assigned roles and will not have assigned tasks. Continue?"
    )) {
      return;
    }
  }

  if (
    payload.status === "Inactive" &&
    adminDraft.status === "Active"
  ) {
    if (!confirm(
      "Deactivate this user? They will no longer be able to access OnBoard."
    )) {
      return;
    }
  }

  if (
    payload.permission === "Admin" &&
    adminDraft.permission !== "Admin"
  ) {
    if (!confirm(
      "Grant administrator access to this user?"
    )) {
      return;
    }
  }

  adminSaving = true;

  const originalText = button.textContent;

  button.disabled = true;
  button.textContent = "Saving...";

  adminFormError("");

  try {
    await adminRequest(
      "saveUser",
      "POST",
      payload
    );

  } catch (error) {
    adminFormError(error.message);

    button.disabled = false;
    button.textContent = originalText;

    adminSaving = false;
    return;
  }

  const editingSelf =
    payload.userId === authenticatedUser.id;

  if (editingSelf) {
    authenticatedUser.firstName = payload.firstName;
    authenticatedUser.lastName = payload.lastName;
    authenticatedUser.roleIds = payload.roleIds;
  }

  adminDraft = null;
  adminSaving = false;

  // Reload the user list after a confirmed save.
  adminUsers = null;
  adminLoadError = "";

  render();

  toast(
    payload.userId ? "User updated" : "User added",
    "Changes saved to Airtable."
  );
}

// Search without re-rendering the entire page.
document.addEventListener("input", function(event) {
  if (event.target.id !== "adminUserSearch") {
    return;
  }

  adminSearch = event.target.value;

  const rows = document.getElementById("adminUserRows");

  if (rows) {
    rows.innerHTML = renderAdminUserRows();
  }
});

function resetAdminState() {
  adminUsers = null;
  adminDraft = null;
  adminSearch = "";
  adminLoadError = "";
}

async function deleteAdminUser(button) {
    if (!adminDraft?.id || adminSaving) return;
  
    if (authenticatedUser?.permission !== "Admin") {
      return;
    }
  
    if (adminDraft.id === authenticatedUser.id) {
      adminFormError("You cannot delete your own account.");
      return;
    }
  
    const userId = adminDraft.id;
  
    const name = [
      adminDraft.firstName,
      adminDraft.lastName
    ].filter(Boolean).join(" ") || adminDraft.email;
  
    const confirmed = confirm(
      "Permanently delete " + name +
      " (" + adminDraft.email + ")?\n\n" +
      "This will remove their account from OnBoard " +
      "and revoke their access.\n\n" +
      "Their organizational roles and project tasks " +
      "will not be deleted.\n\n" +
      "This action cannot be undone."
    );
  
    if (!confirmed) return;
  
    adminSaving = true;
  
    const originalText = button.textContent;
  
    button.disabled = true;
    button.textContent = "Deleting...";
  
    adminFormError("");
  
    try {
      await adminRequest(
        "deleteUser",
        "DELETE",
        { userId }
      );
  
    } catch (error) {
      adminFormError(error.message);
  
      button.disabled = false;
      button.textContent = originalText;
  
      adminSaving = false;
      return;
    }
  
    adminDraft = null;
    adminSaving = false;
    adminUsers = null;
    adminLoadError = "";
  
    render();
  
    toast(
      "User deleted",
      "The account has been removed from Airtable."
    );
  }