# Little Luggage

An Android-first baby and family packing planner. Open [the browser preview](app/index.html) locally or install **Little-Luggage.apk** on an Android 8.0+ phone. The APK is available in the [GitHub releases](https://github.com/sarahannkuhn97-hub/little-luggage/releases) and in the local build output. The app starts with an example trip.

## Packing flow

1. Choose **New trip**, enter your dates, and select an age guide or the hospital bag. You can also start with a blank checklist.
2. Add or edit items with a quantity, note, category and packing stage. Mark items checked as you pack them or finish a task.
3. Select **Coming home** and **Start return checklist**. Confirm your return date. The app copies the items marked packed and set to come home into a fresh checklist. You can add items you picked up and remove any you used up during the trip.

Travel items can be scheduled for three days before departure, the evening before, or the day you leave. Hospital bag planning starts three weeks before the due date. On Android, allow **Phone reminders** from the packing schedule for system notifications. The default times are 08:00 for pack-ahead, departure and return reminders, and 18:00 for the night-before reminder, in the device’s local time. Android can delay delivery.

## Build on Windows

Use JDK 17, Android SDK Platform 35 and Android SDK Build Tools 35.0.0. Run the commands from the project folder and replace the example paths with your installed locations.

```powershell
./android/build.ps1 -JavaHome 'C:/path/to/jdk-17' -AndroidJar 'C:/path/to/sdk/platforms/android-35/android.jar' -BuildTools 'C:/path/to/sdk/build-tools/35.0.0'
```

The script signs and verifies `dist/Little-Luggage.apk`. Keep the generated, ignored keystore for future preview updates on the same Android devices.

## Family sharing

This preview saves trips in the device’s app storage and works offline. The Family screen describes the planned shared workflow. Supabase setup is pending.

For the Supabase version, each parent gets their own email login. One parent creates a household and invites the other email address. Household membership grants access to the same trips, while row-level security restricts trips and checklist items to that household. Updates to individual checklist items let both parents pack at once. Create the return list in one database transaction so it captures the same packed items for both parents.

## Packing sources

The Guides tab links to the [NHS hospital bag checklist](https://www.nhs.uk/best-start-in-life/pregnancy/preparing-for-labour-and-birth/hospital-bag-checklist/), [Mediclinic South Africa’s hospital packing list](https://www.mediclinic.co.za/en/corporate/mediclinicbaby/guide-to-pregnancy-baby-care/preparing-for-childbirth/packing-for-hospital.html), the AAP’s [travel](https://www.healthychildren.org/English/safety-prevention/on-the-go/Pages/Flying-with-Baby.aspx) and [safe sleep](https://www.healthychildren.org/English/ages-stages/baby/sleep/Pages/a-parents-guide-to-safe-sleep.aspx) guidance, and the CDC’s [family travel](https://www.cdc.gov/yellow-book/hcp/family-travel/traveling-safely-with-infants-and-children.html) and [feeding guidance](https://www.cdc.gov/yellow-book/hcp/family-travel/travel-and-breastfeeding.html). The age-specific lists adapt this guidance to common packing needs at one, two and three months.

## Illustration

The suitcase art in [app/suitcase.webp](app/suitcase.webp) was made with built-in ImageGen using this prompt.

> Illustration asset for the header of Little Luggage, a cute and stylish baby packing checklist. Isolated open dusty-rose pink retro suitcase holding a soft caramel teddy bear, a cream folded baby blanket and a sprig of sage green leaves. A few tiny pink and golden stars around it. Square composition, full silhouette in frame with minimal padding. Premium tactile clay and soft fabric textures, softly lit like a product photo, with cute nursery-book personality and a muted pastel colour palette. Transparent background. No letters, labels or typography.
