"use strict";

let adminUsers = null;
let adminLoading = false;
let adminSaving = false;
let adminLoadError = "";
let adminSearch = "";
let adminDraft = null;

function renderAdmin() {
  if (authenticatedUser?.permission !== "Admin") {
    return '<div class="card admin-empty">Access denied.</div>';
  }

  let h = '<div class="page-head"><div>';
  h += '<h1>Admin Settings</h1>';
  h += '<p class="sub">Manage user access, organizational roles and permissions.</p>';
  h += '</div></div>';

  if (adminUsers === null) {
    if (!adminLoading && !adminLoadError) {
      loadAdminUsers();
    }

    h += '<div class="card admin-empty">';

    if (adminLoadError) {
      h += '<p>' + esc(adminLoadError) + '</p>';
      h += '<button class="btn btn-teal" data-act="adm-refresh">Try again</button>';
    } else {
      h += 'Loading users...';
    }

    h += '</div>';

    return h;
  }

  const active = adminUsers.filter(user =>
    user.status === "Active" &&
    ["Admin", "Contributor", "Viewer"]
      .includes(user.permission)
  );

  const admins = active.filter(user =>
    user.permission === "Admin"
  );

  h += '<div class="admin-stats">';

  h += adminStat(
    "Total Users", adminUsers.length, "grid"
  );

  h += adminStat(
    "Active Users", active.length, "checkc"
  );

  h += adminStat(
    "Administrators", admins.length, "gear"
  );

  h += '</div>';

  h += '<div class="card admin-card">';

  h += '<div class="admin-card-head">';
  h += '<div><h2>User Management</h2>';
  h += '<p class="sub">Control who can access NMU OnBoard.</p></div>';

  h += '<div class="admin-actions">';

  h += '<button class="btn btn-ghost btn-sm" ';
  h += 'data-act="adm-refresh">';
  h += icon("sync", 15) + ' Refresh</button>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="adm-add">';
  h += icon("plus", 15) + ' Add User</button>';

  h += '</div></div>';

  h += '<div class="admin-search">';
  h += icon("search", 17);
  h += '<input type="search" id="adminUserSearch" ';
  h += 'placeholder="Search users by name or email..." ';
  h += 'aria-label="Search users" ';
  h += 'value="' + esc(adminSearch) + '">';
  h += '</div>';

  if (adminLoadError) {
    h += '<p class="admin-error">' +
      esc(adminLoadError) + '</p>';
  }

  h += '<div class="admin-table-wrap">';
  h += '<table class="admin-user-table">';
  h += '<thead><tr>';
  h += '<th>User</th>';
  h += '<th>Access Level</th>';
  h += '<th>Assigned Roles</th>';
  h += '<th>Status</th>';
  h += '<th>Actions</th>';
  h += '</tr></thead>';

  h += '<tbody id="adminUserRows">';
  h += renderAdminUserRows();
  h += '</tbody></table></div>';

  h += '</div>';

  h += renderAdminAccessLevels();

  if (adminDraft) {
    h += renderAdminUserForm();
  }

  return h;
}

function adminStat(label, value, iconName) {
  return '<div class="card admin-stat">' +
    '<div class="admin-stat-icon">' +
    icon(iconName, 22) + '</div>' +
    '<div><div class="admin-stat-value">' +
    value + '</div>' +
    '<div class="admin-stat-label">' +
    esc(label) + '</div></div></div>';
}

function renderAdminUserRows() {
  const query = adminSearch.trim().toLowerCase();

  const users = (adminUsers || [])
    .filter(user => {
      const searchable = [
        user.firstName,
        user.lastName,
        user.email,
        user.permission
      ].join(" ").toLowerCase();

      return searchable.includes(query);
    })
    .sort((a, b) =>
      a.firstName.localeCompare(b.firstName) ||
      a.lastName.localeCompare(b.lastName)
    );

  if (!users.length) {
    return '<tr class="empty-row">' +
      '<td colspan="5">No users found.</td></tr>';
  }

  let h = "";

  users.forEach(user => {
    const name = [
      user.firstName,
      user.lastName
    ].filter(Boolean).join(" ") || "Unnamed User";

    const roleNames = user.roleIds.map(id =>
      airtableRolesById.get(id) || "Unknown role"
    );

    const isSelf = user.id === authenticatedUser.id;

    const validPermission = [
      "Admin", "Contributor", "Viewer"
    ].includes(user.permission);

    const hasAccess =
      user.status === "Active" && validPermission;

    h += '<tr>';

    h += '<td><div class="admin-user-name">' +
      esc(name);

    if (isSelf) {
      h += '<span class="admin-you">You</span>';
    }

    h += '</div><div class="admin-user-email">' +
      esc(user.email) + '</div></td>';

    h += '<td><span class="admin-rights">' +
      esc(user.permission || "Not assigned") +
      '</span></td>';

    h += '<td>' +
      esc(roleNames.join(", ") || "Unassigned") +
      '</td>';

    h += '<td><span class="pill ' +
      (hasAccess ? "green" : "slate") +
      '"><i></i>' +
      esc(hasAccess
        ? "Active"
        : user.status === "Active"
          ? "No access"
          : user.status || "Inactive") +
      '</span></td>';

    h += '<td><button class="btn btn-ghost btn-sm" ';
    h += 'data-act="adm-edit" data-id="' +
      esc(user.id) + '">Edit</button></td>';

    h += '</tr>';
  });

  return h;
}

function renderAdminAccessLevels() {
  const levels = [
    {
      name: "Admin",
      description:
        "Manage projects, tasks, templates and user access."
    },
    {
      name: "Contributor",
      description:
        "View projects and update the status of tasks assigned to their organizational roles."
    },
    {
      name: "Viewer",
      description:
        "Read-only access to projects and tasks."
    }
  ];

  let h = '<div class="card admin-card">';
  h += '<h2>Access Levels</h2>';
  h += '<p class="sub">Access levels determine permissions. Organizational roles determine task assignments.</p>';

  h += '<div class="admin-access-grid">';

  levels.forEach(level => {
    h += '<div class="admin-access-item">';
    h += '<h3>' + esc(level.name) + '</h3>';
    h += '<p>' + esc(level.description) + '</p>';
    h += '</div>';
  });

  h += '</div></div>';

  return h;
}

function renderAdminUserForm() {
  const user = adminDraft;

  const isSelf =
    user.id === authenticatedUser.id;

  const disabled = isSelf ? " disabled" : "";

  let h = '<div class="admin-modal-overlay">';
  h += '<div class="card admin-modal" role="dialog" ';
  h += 'aria-modal="true" aria-labelledby="adminFormTitle">';

  h += '<div class="admin-card-head">';
  h += '<h2 id="adminFormTitle">' +
    (user.id ? "Edit User" : "Add User") +
    '</h2>';

  h += '<button class="btn btn-ghost btn-sm" ';
  h += 'data-act="adm-cancel" aria-label="Close">';
  h += icon("x", 18) + '</button></div>';

  h += '<p class="sub">Manage the user’s account information and workspace access.</p>';

  h += '<div class="admin-form-grid">';

  h += '<label>First Name';
  h += '<input id="admFirstName" maxlength="100" ';
  h += 'value="' + esc(user.firstName) + '"></label>';

  h += '<label>Last Name';
  h += '<input id="admLastName" maxlength="100" ';
  h += 'value="' + esc(user.lastName) + '"></label>';

  h += '<label class="admin-full-width">Email Address';
  h += '<input type="email" id="admEmail" maxlength="254" ';
  h += 'value="' + esc(user.email) + '"' +
    disabled + '></label>';

  h += '<label>Access Level';
  h += '<select id="admPermission"' +
    disabled + '>';

  if (!user.permission) {
    h += '<option value="">Select access level</option>';
  }

  ["Admin", "Contributor", "Viewer"]
    .forEach(permission => {
      h += '<option value="' + permission + '"' +
        (user.permission === permission
          ? " selected" : "") +
        '>' + permission + '</option>';
    });

  h += '</select></label>';

  h += '<label>Account Status';
  h += '<select id="admStatus"' +
    disabled + '>';

  ["Active", "Inactive"].forEach(status => {
    h += '<option value="' + status + '"' +
      (user.status === status ? " selected" : "") +
      '>' + status + '</option>';
  });

  h += '</select></label>';

  h += '<div class="admin-full-width">';
  h += '<label>Organizational Roles</label>';
  h += '<p class="admin-field-help">Select the roles responsible for this user’s assigned tasks.</p>';
  h += '<div class="admin-role-list">';

  const roles = Array.from(
    airtableRolesById.entries()
  ).sort((a, b) =>
    String(a[1]).localeCompare(String(b[1]))
  );

  roles.forEach(([id, name]) => {
    h += '<label class="admin-role-option">';
    h += '<input type="checkbox" name="admRoles" ';
    h += 'value="' + esc(id) + '"' +
      (user.roleIds.includes(id) ? " checked" : "") +
      '>';
    h += '<span>' + esc(name) + '</span>';
    h += '</label>';
  });

  h += '</div></div></div>';

  if (isSelf) {
    h += '<div class="admin-self-note">';
    h += 'Your own email, access level and account status are protected to prevent accidental lockout.';
    h += '</div>';
  }

  h += '<div class="admin-error" id="admFormError" ';
  h += 'role="alert"></div>';

  h += '<div class="admin-form-actions">';

  if (user.id && !isSelf) {
    h += '<button class="btn btn-ghost admin-delete-user" ';
    h += 'data-act="adm-delete">Delete User</button>';
  }

  h += '<button class="btn btn-ghost" ';
  h += 'data-act="adm-cancel">Cancel</button>';

  h += '<button class="btn btn-teal" ';
  h += 'data-act="adm-save">';
  h += user.id ? "Save Changes" : "Add User";
  h += '</button>';

  h += '</div></div></div>';

  return h;
}