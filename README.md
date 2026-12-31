# PourTracker (Android / Expo / AMOLED)

Personal offline alcohol & calorie tracker tuned for the **Samsung Galaxy S23** (6.1-inch, ~19.5:9 portrait, ~360×780 dp baseline, 120Hz OLED, true `#000000` AMOLED black theme).

## Key Features
- **Offline SQLite Storage (`expo-sqlite`)**: 42 preloaded drinks (spirits, beers/ciders/sake, wines, classic cocktails), custom drink saving, drink history, and `barcode_cache`—no login or cloud server required.
- **Automatic Math Engine (`src/utils/calculations.ts`)**:
  - `Pure Alcohol (ml) = Volume (ml) × (ABV% / 100)`
  - `Pure Alcohol Mass (g) = Pure Alcohol (ml) × 0.789`
  - `Alcohol Calories (kcal) = Pure Alcohol Mass (g) × 7`
  - `Total Calories (kcal) = Alcohol kcal + Non-Alcohol Mixer/Carb kcal`
  - Configurable Standard Drink definition (`14 g` default, switchable to `10 g` or `8 g`).
- **Free Barcode Scanner (`expo-camera` + Open Food Facts v2)**: Instant lookup with local SQLite caching, UPC-A → EAN-13 retry, torch toggle, manual barcode input, and ethanol-calorie subtraction to prevent double-counting.
- **Gemini Vision AI Photo Scanner (`src/services/visionScanner.ts`)**: Plain Hermes-safe `fetch()` against the Gemini REST API (`gemini-3.5-flash-lite` default, configurable model ID + `x-goog-api-key` header in Android Keystore via `expo-secure-store`). Includes a clearly labeled Demo Mode when no API key is saved.
- **Separate Analytics (Day / Week / Month / Year)**:
  - **Alcohol Volume**: Pure Alcohol bar chart + sticky-column data table (`Period | Drink(s) | Liquid | Pure Alc | Std Drinks`).
  - **Calories**: Stacked Alcohol vs. Mixer/Carb bar chart + sticky-column data table (`Period | Alcohol kcal | Mixer/Carb | Total kcal | % of Total`).
- **Exports & Sample Data**: CSV & full JSON backup export (`expo-file-system` + `expo-sharing`), plus Load / Clear Sample Data controls.

## Build Downloadable Android APK
```bash
# Install dependencies if cloning fresh
npm install

# Run checks & unit tests
npx expo install --check
npx expo-doctor
npm run typecheck
npm test

# Build directly downloadable APK via EAS Build
npx eas-cli@latest build -p android --profile preview
```

## Optional: Enable Live Gemini Vision Scanning
1. Open the **Settings** tab inside PourTracker.
2. Paste your Gemini API key into **Gemini API Key** and tap **Save** (stored locally in Android Keystore via `expo-secure-store`).
3. Tap **Test Key** to verify connectivity with the selected model (`gemini-3.5-flash-lite` default, or `gemini-3.8-flash` / custom ID).

## Open Food Facts Contact Header
Before distributing builds publicly, update `OPEN_FOOD_FACTS_USER_AGENT` in `src/services/barcodeLookup.ts` with your app contact email.

Packaged product barcode data provided by Open Food Facts (ODbL 1.0).
