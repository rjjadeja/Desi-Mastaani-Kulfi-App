# Desi Mastaani Kulfi — Setup Guide

## Running Locally

```bash
cd desi-mastaani
npm install
cp .env.example .env   # then fill in your Google OAuth client ID, Sheet ID, and allowed emails
npm run dev
# Open http://localhost:5173
# Default PIN: 1234
```

## Deploying to Vercel

```bash
npm install -g vercel
npm run build
vercel --prod
```

## Google Sheets Setup (Optional - for cloud sync)

### Step 1: Create Google Sheet
1. Go to https://sheets.google.com and create a new sheet
2. Create 4 tabs: `master_items`, `daily_stock`, `sales_log`, `reports`
3. Copy the Sheet ID from the URL: `docs.google.com/spreadsheets/d/[SHEET_ID]/edit`

### Step 2: Get Google OAuth Client ID
1. Go to https://console.cloud.google.com
2. Create a new project (or use existing)
3. Enable **Google Sheets API**
4. Go to **Credentials** → **Create Credentials** → **OAuth 2.0 Client ID**
5. Application type: **Web application**
6. Add your Vercel URL to "Authorized JavaScript origins"
7. Copy the Client ID

### Step 3: Configure in App
1. Open the app → Settings tab
2. Paste your Google OAuth Client ID
3. Paste your Sheet ID
4. Click **Save Config** then **Connect**
5. Authorize Google account when prompted

### Step 4: Populate master_items tab (optional)
The app works offline with hardcoded items, but you can add to `master_items`:
```
A: ID  | B: Name          | C: Price | D: Size  | E: Category
1      | Malai Kulfi      | 30       | 65ml     | Stick
...
```

## PWA Installation (Android)
1. Open the app URL in Chrome
2. Tap the menu (⋮) → "Add to Home screen"
3. App will work offline after first load

## Features
- 🔒 PIN login (default: 1234)
- 📦 Inventory management for all 21 kulfi variants
- 🛒 Quick sale with payment method tracking
- ↩️ Undo sales and restore inventory
- 📊 Daily reports with CSV export
- 📱 PWA — install on phone, works offline
- ☁️ Optional Google Sheets sync
