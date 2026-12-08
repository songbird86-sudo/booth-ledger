# Booth ledger, tester build

A hosted copy of the No. 45 inventory app for other vendors. Each tester signs in, sets up their own stores, and only ever sees their own items, sales, expenses and photos. Your own No. 45 artifact on Claude stays as it is and doesn't share any data with this.

## What's in the folder

| File | What it does |
|---|---|
| `supabase/setup.sql` | Builds the database, the privacy rules, the tester list and the photo bucket. Run once. |
| `index.html` | The page. |
| `app.js` | The whole app. |
| `styles.css` | The look. Every rule is scoped so it won't fight a Rainflow page's styles. |
| `config.js` | Your Supabase address and public key. The only file you edit. |
| `manifest.webmanifest`, `sw.js`, `icons/` | The install-to-home-screen pieces. |
| `netlify.toml` | Tells Netlify how to serve the folder. |
| `ghl-embed.html` | The snippet for a Rainflow Custom JS/HTML element, if you go that route. |

Total time for the first setup is about 45 minutes.

## 1. Make the Supabase project

1. Go to supabase.com, sign in, and click New project. The free plan is fine for a tester group.
2. Name it `booth-ledger`, pick a strong database password (save it in your password manager), and choose the US Central or US East region.
3. Wait a couple of minutes for it to finish building.

## 2. Run the setup script

1. In the left sidebar open SQL Editor, then New query.
2. Open `supabase/setup.sql`, copy all of it, paste it in, and click Run.
3. You should see "Success. No rows returned." If you see an error, copy the red text and send it to me.

The script is safe to run again if you ever change it.

## 3. Add the tester emails (you first)

Nobody can create an account until their email is on the list. That includes you.

1. Open Table Editor, then the `allowed_emails` table.
2. Click Insert, then Insert row. Type the email in lowercase, and a note if you want ("Booth 12, Rusty Bucket"). Save.
3. Do the same for each tester.

Or in SQL Editor:

```sql
insert into public.allowed_emails (email, note) values
  ('you@example.com', 'Melissa'),
  ('vendor@example.com', 'Booth 12')
on conflict (email) do nothing;
```

To remove a tester, delete their row. They're locked out of their data right away, even if they're still signed in. Their items stay in the database in case you add them back.

## 4. Auth settings

In Authentication, open the sign-in settings for the Email provider (the menu names move around a bit between Supabase updates; it's under Authentication either way).

1. Email provider: on.
2. Allow new users to sign up: on. The tester list is what blocks strangers, so this has to stay on.
3. Confirm email: off. Testers can sign in the moment they make an account, and you don't need an email service for that part.
4. Under URL Configuration, set Site URL to your app's address once you have it from step 7 (for example `https://booth-ledger.netlify.app`).

### Password resets need an email service

You can skip this whole section for now and come back to it before you invite testers. Everything else in the app works without it. Only "Forgot password?" needs it.

Here's why it's needed at all. When a tester taps "Forgot password?", Supabase has to email them a code. Supabase's own email sender only delivers to people on your Supabase team, so testers would never get it. The fix is to plug in an outside email sender. Resend is the easiest one, and its free plan is plenty for a tester group.

You'll need a domain you own (the one your Rainflow site uses works) and access to wherever that domain's DNS records are managed. That's usually the place you bought the domain, like GoDaddy, Namecheap, Squarespace or Cloudflare. If your domain was bought through Rainflow/GoHighLevel, the DNS settings are in there.

#### Part 1: set up Resend (about 20 minutes, plus waiting)

1. Go to resend.com and sign up for a free account.
2. In the left menu click Domains, then Add Domain.
3. Type a subdomain of your domain, like `mail.yourdomain.com`. Using a subdomain keeps this separate from your regular email and your Rainflow site, so nothing you already have can break. Pick the US region if it asks.
4. Resend shows you a short list of DNS records (a few TXT records and one MX record). Leave that page open.
5. In a new tab, log in to wherever your domain's DNS is managed and find the DNS or "Manage DNS" page.
6. Add each record from Resend exactly as shown. For each one, copy the Type, the Name (sometimes called Host) and the Value from Resend into a new record. A couple of things trip people up here:
   - Some DNS providers add your domain to the end of the Name on their own. If Resend says the name is `send.mail` and your provider shows `.yourdomain.com` after the box, type only `send.mail`.
   - The long DKIM value has to be pasted in full, with no spaces added at the start or end.
   - If there's a Priority box for the MX record, use the number Resend shows (usually 10).
7. Go back to Resend and click Verify DNS Records. It can take anywhere from a few minutes to a few hours for DNS changes to show up. You'll get a green Verified status when it's done. You can keep going with Part 2 while you wait, but the emails won't send until it's verified.
8. In Resend's left menu click API Keys, then Create API Key. Name it `supabase`, give it Sending access, and pick your domain if it asks. Copy the key right away (it starts with `re_`). Resend only shows it once. Put it in your password manager.

#### Part 2: tell Supabase to send through Resend (about 5 minutes)

1. In Supabase, open Authentication, then Emails (it's under Notifications in the left menu).
2. Click the SMTP Settings tab and turn on Enable Custom SMTP.
3. Fill in the boxes:

| Box | What to put |
|---|---|
| Sender email | `noreply@mail.yourdomain.com` (anything at the subdomain you verified) |
| Sender name | `Booth ledger` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` (that exact word) |
| Password | the `re_` API key from Part 1 |

4. Click Save.
5. Supabase limits how many emails it sends per hour. The default is low but fine for a small group. If testers ever see "Too many tries" when asking for a code, raise "Rate limit for sending emails" under Authentication, Rate Limits.

#### Part 3: change the email so it shows a code (about 2 minutes)

1. Still in Authentication, Emails, click the Templates tab.
2. Pick Magic Link. The app's reset uses this template, even though the name doesn't sound like it.
3. Change the subject to `Your Booth ledger code`.
4. Delete everything in the message body and paste this in:

```html
<h2>Your Booth ledger code</h2>
<p>Enter this code in the app to reset your password:</p>
<p style="font-size:28px;letter-spacing:4px"><strong>{{ .Token }}</strong></p>
<p>If you didn't ask for this, you can ignore this email.</p>
```

5. Click Save.

A code works better than a link here. On iPhones a link opens Safari instead of the installed app, and the reset gets lost. `{{ .Token }}` is where Supabase drops in the code, so leave it exactly as written.

#### Part 4: test it on yourself

Do this once the app is live (after step 7) and you've made your own account.

1. Sign out of the app (Stores tab, Sign out).
2. On the sign-in screen tap Forgot password?, type your email, and tap Email me a code.
3. The email should arrive within a minute. Check spam the first time.
4. Type the code and a new password, then tap Set new password. Sign in with the new password.

If the email never shows up, look in two places. In Resend, the Emails page lists every send and says whether it went out or why it failed. In Supabase, Logs, then Auth, shows errors from the Supabase side. Screenshot whatever you find and send it to me.

#### If you haven't set this up yet

Supabase's own "Send password recovery" button under Authentication, Users needs working email too, so it won't help yet. The only fix until then is deleting the tester's user and having them sign up again. That also deletes all their stores, items and photos, so only do it for someone who hasn't entered much yet.

## 5. Copy your keys into config.js

1. In Supabase open Project Settings, then API Keys (older projects call this page API).
2. Copy the Project URL. It looks like `https://abcdxyz.supabase.co`.
3. Copy the publishable key (starts with `sb_publishable_`). If your project only shows the older keys, use the one labeled `anon` `public`.
4. Paste both into `config.js`.

Never use the `secret` or `service_role` key. That one skips every privacy rule.

The publishable key is safe to show in a web page. The privacy rules in the SQL script are what keep each vendor's data separate.

## 6. Put the code on GitHub

1. On github.com click New repository. Name it `booth-ledger`. Public is fine (the key in config.js is public by design) and it's required if you want the Rainflow option through jsDelivr.
2. Click "uploading an existing file", drag in everything from this folder, including the `icons` and `supabase` folders, and commit.

## 7. Host it on Netlify (recommended)

1. Sign in at netlify.com with your GitHub account.
2. Add new site, then Import an existing project, then GitHub, then pick `booth-ledger`.
3. Leave the build command empty. Publish directory is `.` (the `netlify.toml` file already says this). Deploy.
4. You'll get an address like `random-name-123.netlify.app`. Under Site configuration you can rename it to `booth-ledger.netlify.app`, or add a subdomain you own like `inventory.yourdomain.com`.
5. Go back to Supabase step 4 and set the Site URL to this address.

Every time you commit a change on GitHub, Netlify redeploys on its own in about 30 seconds.

No GitHub? You can also drag the whole folder onto the Netlify dashboard's deploy box. You'd have to drag it again after every change.

## 8. Rainflow (GoHighLevel) option

This works, with one real limit: installing to the home screen needs the service worker file to live on the same domain as the page, and Rainflow can't host that file. So from a Rainflow page the app runs fine in the browser, and "Add to Home Screen" makes a plain shortcut that opens the browser.

My suggestion is to host on Netlify and put a big "Open the booth app" button on your Rainflow site that links to it. If you still want it inside a Rainflow page:

1. On GitHub, open your repo, click Releases, then Create a new release. Tag it `v1.0.0` and publish. jsDelivr serves files by tag, and a tag means a change on GitHub won't surprise testers mid-day.
2. Open `ghl-embed.html`. Replace `YOUR-GITHUB-NAME`, check the version tag matches, and paste in the same Supabase URL and key from config.js.
3. In Rainflow, make a blank full-width page, add a Custom JS/HTML element, and paste in the whole snippet. Save and preview.
4. When you change the code later, make a new release (`v1.0.1`) and change the tag in the snippet.

## 9. Install on a phone

Send testers the Netlify address.

- iPhone: open it in Safari, tap Share, then Add to Home Screen.
- Android: open it in Chrome, tap the three-dot menu, then Install app (or Add to Home screen).

It opens full screen with its own icon. The camera button on Add item works from the installed app on both.

## 10. Tester onboarding message

Something like:

> You're on the tester list for the booth inventory app. Open https://booth-ledger.netlify.app on your phone, tap Create account, and use this email address. It'll walk you through adding your stores. Then add it to your home screen so it opens like an app. Tell me anything that's confusing or broken.

## Updating the app later

1. Change the files on GitHub.
2. Open `sw.js` and bump the version at the top (`booth-ledger-v1` to `booth-ledger-v2`). Without this, installed phones can hang on to the old copy.
3. Netlify redeploys. Testers get the new version next time they open the app, sometimes the second time.

## How the privacy works

Every table has a `user_id` column, and row level security only lets someone read or change rows with their own id, and only while their email is on the tester list. Photos go in a private bucket inside a folder named with the user's id, under the same rule, and the app shows them through links that expire after a few hours. An item can't be pointed at someone else's store. The tester list itself can't be read or edited from the app at all.

## What's different from the No. 45 artifact

- Each vendor sets up their own stores (name, short name, booth number, item prefix, rent, commission, whether it prints tags). A Facebook Marketplace button adds a no-tag, no-rent store in one tap.
- Item numbers count up per vendor across all their stores, with the store's prefix in front, so `12-0001`, `S7-0002`, `M-0003`. The sales paste matches on the number part, same as yours.
- Purchase price and the Expenses tab are visible to every vendor, since each one is the owner of their own data.
- Stores moved from the bottom of Expenses to their own tab, along with Sign out.
- PDFs and CSVs open the phone's share sheet on a phone (so you can Save to Files or print), and download normally on a computer.
- Data refreshes when you come back to the app after 30 seconds away, so a phone and a laptop stay in step.
