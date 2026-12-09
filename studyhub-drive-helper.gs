/* Inkboard Drive helper: lets Inkboard upload notebooks to YOUR Google Drive at any time, with no hourly Google tap.
   It hands Inkboard a short-lived Drive key that can only touch files this helper's uploads create
   (scope drive.file), and only to someone who knows KEY.

   Set up once (5 minutes), signed in to Google as the account whose Drive should hold the notes:
   1. Open https://script.google.com → New project. Name it "Inkboard Drive helper".
   2. Delete what's there and paste this whole file.
   3. Change KEY below to a long random phrase (letters and numbers, 20+ characters). Keep it private.
   4. Project Settings (gear) → tick "Show appsscript.json manifest file in editor".
      Open appsscript.json and replace it with:
        { "timeZone": "Asia/Kolkata", "runtimeVersion": "V8",
          "oauthScopes": ["https://www.googleapis.com/auth/drive.file"],
          "webapp": { "executeAs": "USER_DEPLOYING", "access": "ANYONE_ANONYMOUS" } }
   5. Select the function "authorize" in the toolbar → Run → allow access (Advanced → Go to project, if Google warns).
   6. Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone → Deploy. Copy the Web app URL.
   7. In Inkboard: open a notebook → Study Hub → "Always-on upload" → paste the URL and KEY → Test and save.
*/
const KEY = 'CHANGE-ME-to-a-long-random-phrase';

function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents); } catch (err) {}
  if (KEY.indexOf('CHANGE-ME') === 0) return out({ error: 'set KEY in the script first' });
  if (body.k !== KEY) return out({ error: 'wrong key' });
  return out({ tok: ScriptApp.getOAuthToken() });
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run once from the editor so Google asks for permission.
function authorize() { Logger.log(ScriptApp.getOAuthToken() ? 'Ready' : 'No token'); }
