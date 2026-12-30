# Little Luggage

A baby and family packing planner. Open the [Little Luggage website](https://sarahannkuhn97-hub.github.io/little-luggage/app/#family) on your phone to install it as a home-screen app. The [Android APK](https://github.com/sarahannkuhn97-hub/little-luggage/releases) is also available for native reminders and Android Notes sharing.

## Install once and receive updates

- On Android, open Little Luggage in Chrome and choose **Install app**. On iPhone, open it in Safari and choose **Share → Add to Home Screen**.
- GitHub Pages publishes the web app when changes land on `main`. An installed app downloads a complete new release in the background and shows **Reload app**. Open drafts can be finished first.
- After a successful online launch, the installed web app reopens offline. Its versioned cache contains only public app files. Family checklists and pending edits are saved separately under their signed-in account and family. Access is rechecked before offline edits are sent.
- Use the same email to see trips already synced to your family. For older APK trips saved only on that device, sign into Family inside the APK and choose **Copy trips from this device** before switching. APK-only photos, native Android reminders and share-in use the APK as before.

Run `node scripts/build-site.mjs` to build the public website into `dist/site`. The Pages workflow builds and publishes this directory. It includes the install manifest, public suitcase icons, service worker and the content fingerprint reported by `app/version.json`.

## Packing flow

1. The first screen is **New trip**. Enter your dates and select an age guide or the hospital bag. You can also start with a blank checklist.
2. Check items off in the **Baby**, **For you** and **To do** sections on one scrolling page. When adding an item, use **Heading** to group it with things like feeding or sleep.
3. Select **Return list**. If you skipped the return date, the app asks for it here. The return list pulls in the things you checked off and marked to come home. It has its own checkboxes, and you can add things you picked up or remove anything you used up.

Use **Add item** to tick several items from a searchable catalogue. **Paste or speak** accepts a copied note, a text file or dictation, then gives you an editable review before adding anything. On Android, you can also share plain text from Notes to Little Luggage. Voice input uses your device’s or browser’s speech service; the note is added to a trip only when you confirm.

Travel items can be scheduled for three days before departure, the evening before, or the day you leave. Hospital bag planning starts three weeks before the due date. On Android, allow **Phone reminders** from the packing schedule for system notifications. The default times are 08:00 for pack-ahead, departure and return reminders, and 18:00 for the night-before reminder, in the device’s local time. Android can delay delivery.

## Build on Windows

Use JDK 17, Android SDK Platform 35 and Android SDK Build Tools 35.0.0. Run the commands from the project folder and replace the example paths with your installed locations.

```powershell
./android/build.ps1 -JavaHome 'C:/path/to/jdk-17' -AndroidJar 'C:/path/to/sdk/platforms/android-35/android.jar' -BuildTools 'C:/path/to/sdk/build-tools/35.0.0'
```

The script signs and verifies `dist/Little-Luggage.apk`. Keep the generated, ignored keystore for future preview updates on the same Android devices.

## Family sharing

Each person uses their own verified email address and password. In Family, the owner can send a one-time invitation, optionally for one guest trip. Pending invitations can be copied, shared on WhatsApp, emailed again or cancelled. New invitations stay open until accepted or cancelled. Legacy links retain their original deadline. Email verification and password resets have separate expiry rules.

Apply the pending-invites migration and deploy the family-invite function. Set the mailbox password in the Little Luggage project’s Edge Function secrets as `LL_INVITE_SMTP_PASSWORD`. The sender uses TLS on port 465. Never put credentials in the app or commit them. A failed mail attempt leaves the invitation available for sharing. Resends use the original link.

Trips sync to Supabase after you create or join a family. If you used a local build first, choose **Copy trips from this device** when you’re ready to share those trips. Shared checklists refresh while the app is open, and offline edits are saved on the device and retried when you reconnect.

The [family download page](https://sarahannkuhn97-hub.github.io/little-luggage/app/#family) offers the standard Android APK without an account. **Download family photo APK** is available to the approved family after sign-in or through a private website link. The photo build is delivered through Supabase Storage. The public website button links directly to the standard GitHub release asset.

Deploy the family-invite Edge Function, apply the Supabase migrations, and allow the family page as an Auth redirect. Set the approved release owner in `ll_private.release_publishers`, and upload the signed build as `Little-Luggage.apk` in the private `little-luggage-builds` bucket. For wider public signups, set up [custom email delivery](https://supabase.com/docs/guides/auth/auth-smtp).

## Packing sources

The Guides tab links to the [NHS hospital bag checklist](https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/hospital-bag-checklist/), [Mediclinic South Africa’s hospital packing list](https://www.mediclinic.co.za/en/corporate/mediclinicbaby/guide-to-pregnancy-baby-care/preparing-for-childbirth/packing-for-hospital.html), the AAP’s [travel](https://www.healthychildren.org/English/safety-prevention/on-the-go/Pages/Flying-with-Baby.aspx) and [safe sleep](https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/a-parents-guide-to-safe-sleep.aspx) guidance, and the CDC’s [family travel](https://www.cdc.gov/yellow-book/hcp/family-travel/traveling-safely-with-infants-and-children.html) and [feeding guidance](https://www.cdc.gov/yellow-book/hcp/family-travel/travel-and-breastfeeding.html). The age-specific lists adapt this guidance to common packing needs at one, two and three months.

## Illustration

The suitcase art in [app/suitcase.webp](app/suitcase.webp) was made with built-in ImageGen using this prompt.

> Illustration asset for the header of Little Luggage, a cute and stylish baby packing checklist. Isolated open dusty-rose pink retro suitcase holding a soft caramel teddy bear, a cream folded baby blanket and a sprig of sage green leaves. A few tiny pink and golden stars around it. Square composition, full silhouette in frame with minimal padding. Premium tactile clay and soft fabric textures, softly lit like a product photo, with cute nursery-book personality and a muted pastel colour palette. Transparent background. No letters, labels or typography.

An optional local `app/family-photo.webp` takes the place of the suitcase illustration in the header. Git ignores this photo. The Android build includes it when present, so use a clean checkout to produce a public APK with the suitcase artwork.

For the local family launcher icon, add `-PhotoLauncher` to the build command. It uses the private, Git-ignored artwork at `android/photo-launcher/drawable-nodpi/launcher_photo.png`. For website distribution, use `-Public`. It builds `dist/Little-Luggage-Public.apk` with the suitcase icon and public web assets only.
