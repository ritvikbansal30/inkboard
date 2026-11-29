# Switching on "Share with students" (one time, about 10 minutes)

Inkboard uses a free Firebase project (Google) for student sign-in and live sync.
The free "Spark" plan is enough for a class of 10; no card is needed.

## 1. Create the project
1. Open https://console.firebase.google.com and sign in with your Google account.
2. **Create a project** → name it `inkboard` → you can turn Google Analytics off → **Create**.

## 2. Turn on sign-in
1. Left menu **Build → Authentication → Get started**.
2. **Sign-in method** tab:
   - **Google** → Enable → choose your support email → Save.
   - **Email/Password** → Enable, and also switch on **Email link (passwordless sign-in)** → Save.
3. **Settings** tab → **Authorized domains** → **Add domain** → `ritvikbansal30.github.io`.

## 3. Create the database
1. Left menu **Build → Firestore Database → Create database**.
2. Choose **Start in production mode**, location **asia-south1 (Mumbai)** → **Create**.
3. Open the **Rules** tab, delete what is there, paste the whole contents of `firestore.rules`
   from the Inkboard folder, and click **Publish**.

## 4. Get the web config
1. Click the gear ⚙ next to "Project overview" → **Project settings**.
2. Under **Your apps** click the web icon **</>** → nickname `Inkboard` → **Register app**
   (no hosting needed).
3. Copy the `firebaseConfig = { ... }` block it shows.

## 5. Put it in Inkboard
Open `cloud-config.js` and replace `export const FIREBASE_CONFIG = null;` with:

```js
export const FIREBASE_CONFIG = {
  apiKey: "…",
  authDomain: "….firebaseapp.com",
  projectId: "…",
  appId: "…",
};
```

(Or just send the block to Claude and it will do this step and publish it.)
These values are public by design; the database rules decide who can read what.

## Using it
- **You:** open a notebook → **Share** (top bar) → sign in → add student emails → **Share now**.
  Use **Email students** to send them the link, or **Copy link**.
  Everything you write syncs live. **Doubts** (top bar) lists the questions students pin.
- **Students:** open the link (or the Inkboard address) → sign in with Google or an email link,
  using the email you added → **Shared with me** on the dashboard.
  They see your notes live, can write their own private notes on top (only they see them),
  and can pin doubts with the **?** tool.
