# **NMU OnBoard**

OnBoard is an onboarding management web application built for No More Under (NMU). It gives the team one place to plan projects and sessions, assign role-based tasks, track deadlines and progress, manage templates and users, and view work by project, role, or calendar.

## **1\. System Architecture**

OnBoard is a framework-free application hosted on Netlify, with vanilla HTML, CSS, and JavaScript on the front end, Netlify Functions for the backend API, and Airtable as the database.

### **Front End**

* Vanilla HTML, CSS, and browser JavaScript (no framework or bundler), with Google Identity Services sign-in, optional demo authentication for testing, and `sessionStorage` for session state.  
* Organizes UI views, filters, actions, and role-based controls (`Admin`, `Contributor`, `Viewer`) around project and task data.

### **Back End**

* Node.js serverless functions on Netlify that handle authentication verification, role-based permission checks, request validation, and Airtable reads and writes.  
* Keeps `AIRTABLE_TOKEN` strictly on the server, validates Google Docs and Google Drive links, and handles partial-write cleanup and API rate-limit pacing.

### **Database**

* Airtable serves as the database across eight core tables: Users, Roles, Session, Site, Region, Work, Steps, and Template List.  
* Uses linked records across these tables to organize project and task data.  
* Changes made through the application are saved to Airtable and retrieved when the application loads.

### **Automations**

* Uses Airtable formulas and lookups to calculate task deadlines, project end dates, and task assignments.  
* Automatically generates project-specific Work records from the selected template when a new project is created.  
* Automatically recalculates task deadlines when a project's start date is modified, while preserving custom task deadlines.

Automated task reminders and Google Calendar integration are not currently implemented and are areas for future development.

## **2\. AI-Assisted Development**

Muse was used to generate the initial front-end prototype based on the system requirements and design ideas developed by our team. The prototype was exported as HTML and further developed in Visual Studio Code using AI-assisted development tools.

* ChatGPT and Codex were used to assist with integrating the Airtable database, developing Netlify Functions, implementing authentication and role-based permissions, debugging issues, and refining the user interface.  
* AI-generated code was reviewed, adapted, and tested throughout development to ensure that the system aligned with NMU's requirements.

### **Constraints and Rules for AI-Assisted Development**

* Maintain the existing HTML, CSS, and JavaScript architecture without introducing unnecessary frameworks or dependencies.  
* Preserve existing functionality and visual consistency when implementing new features.  
* Use the existing Airtable schema and field names wherever possible to maintain compatibility with NMU's database structure.  
* Keep sensitive credentials and API tokens on the server and out of the GitHub repository.  
* Enforce user permissions on both the front end and back end.  
* Make incremental changes and test functionality before implementing additional changes.  
* Prioritize NMU's requirements, usability, and long-term maintainability.

## **3\. Deployment Instructions**

The following instructions guide NMU through deploying OnBoard using its own organizational accounts and credentials.

### **Step 1: Prepare Your Airtable Base and Token**

1. Sign in to Airtable and duplicate the provided OnBoard Airtable base into your organization's own workspace using the link provided in the sponsor handoff document. This preserves the required tables, fields, linked records, formulas, lookups, and existing templates.  
2. Add your own user record to the **Users** table with your Google account email address, first name, last name, Active status, and Admin rights.  
3. Copy the **Base ID** from your Airtable base URL or API documentation (it starts with `app`).  
4. In the Airtable Developer Hub, create a Personal Access Token with the `data.records:read` and `data.records:write` scopes. Restrict the token's access to your organization's OnBoard base.  
5. Store the token securely. Do not include it in the source code or GitHub repository.

### **Step 2: Configure Google Sign-In**

1. Go to the **Google Cloud Console** and create a new project or select an existing project for your organization.  
2. Configure the OAuth consent screen for your project so users can sign in with Google.  
3. Navigate to **Credentials**, select **Create Credentials**, and choose **OAuth client ID**.  
4. Select **Web application** as the application type.  
5. Leave the Authorized JavaScript origins field empty for now. This will be updated once you have your Netlify site URL.  
6. Create the OAuth client and copy the **Client ID**.

Configure the OAuth audience to allow the intended NMU staff members to sign in. If the OAuth application is in testing mode, add the appropriate Google accounts as test users where required.

### **Step 3: Get the Code into Your GitHub Account**

1. Sign in to your organization's GitHub account.  
2. Access the original OnBoard repository at [https\://github.com/emikosakura/nmu-onboard](https://github.com/emikosakura/nmu-onboard).  
3. Create a copy of the repository under your organization's GitHub account.  
4. Ensure that all source files, including `netlify.toml`, `package.json`, and `.env.example`, are included in the copied repository.  
5. Restrict repository access to individuals responsible for maintaining the system as appropriate.

### **Step 4: Create and Deploy the Site on Netlify**

1. Sign in to Netlify and select **Add new site → Import an existing project**.  
2. Connect your GitHub account and select your OnBoard repository.  
3. Keep the default build and publish configuration from `netlify.toml` and deploy the site.  
4. Once the site finishes deploying, copy your live site URL (e.g., `https://your-site-name.netlify.app`).  
5. Return to the **Google Cloud Console → Credentials → Web OAuth client**, add your live Netlify URL under **Authorized JavaScript origins**, and save your changes.

The initial deployment will not be fully functional until the required environment variables are configured.

### **Step 5: Configure Environment Variables in Netlify**

1. In Netlify, open your project and navigate to **Project configuration → Environment variables**.  
2. Add the following environment variables:

| Environment Variable | Purpose |
| ----- | ----- |
| `AIRTABLE_TOKEN` | Airtable Personal Access Token from Step 1 |
| `AIRTABLE_BASE_ID` | Airtable Base ID from Step 1 |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID from Step 2 |
| `DEMO_MODE` | Controls whether demo authentication is enabled |
| `DEMO_BASE_ID` | Authorized testing base ID (demo mode only) |
| `DEMO_SIGNING_SECRET` | Credential signing secret (demo mode only) |

3. Ensure that the environment variables are available to Netlify Functions. Mark sensitive credentials as secret values.  
4. Save the environment variables.

**Demo Authentication**

Demo authentication is intended for testing and evaluation only. Set `DEMO_MODE=false` for normal organizational use. The `DEMO_BASE_ID` and `DEMO_SIGNING_SECRET` variables are not required when demo authentication is disabled.

To disable demo authentication on an existing deployment, update `DEMO_MODE` in Netlify's environment variables and redeploy the application. Demo authentication should never be enabled when using real organizational data.

**Credential Security**

The `.env.example` file in the repository provides a reference for the environment variable names. Actual credentials should never be committed to GitHub.

### **Step 6: Redeploy and Verify Sign-In**

1. In Netlify, navigate to **Deploys** and trigger a new deployment so the serverless functions pick up the newly configured environment variables.  
2. Once the deployment is published, open your live Netlify site URL in a browser.  
3. Sign in with the Google account added to the Airtable Users table in Step 1\.  
4. Confirm that the application loads and that you can access Templates and Admin Settings.  
5. Create a test project using an existing template and verify that the associated tasks and deadlines are generated correctly.  
6. Confirm that changes made through OnBoard are reflected in Airtable.  
7. Verify that Contributor and Viewer permissions function as intended using authorized test accounts.

If sign-in or data loading fails, check the Netlify Functions logs, environment variable configuration, and Google OAuth settings. Confirm that the user's email address matches their Airtable Users record and that their status and permissions are configured correctly.

Remove temporary testing records before using the system with real organizational data.
