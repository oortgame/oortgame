# Branding Assets

This folder contains all branding assets for the Telegram Micro Tasks Bot. All assets here can be easily replaced to match OORT branding or any other brand.

## Structure

```
assets/
├── logos/
│   ├── logo.png           # Main logo (512x512)
│   ├── logo-small.png     # Small logo (128x128)
│   └── logo-icon.png      # Icon only (64x64)
├── images/
│   ├── welcome.png        # Welcome screen image
│   ├── task-video.png     # Video task icon
│   ├── task-voice.png     # Voice task icon
│   └── task-question.png  # Question task icon
└── config/
    └── branding.json      # Branding configuration
```

## Branding Configuration

The `branding.json` file contains all brand-specific text and colors:

```json
{
  "name": "AI Contributor Micro Tasks",
  "shortName": "Micro Tasks",
  "tagline": "Earn by Contributing to AI",
  "colors": {
    "primary": "#4A90E2",
    "secondary": "#50C878",
    "accent": "#FFD700",
    "error": "#E74C3C",
    "success": "#2ECC71"
  },
  "contact": {
    "support": "@support",
    "website": "https://oortech.com",
    "email": "support@oortech.com"
  }
}
```

## How to Replace Branding

1. **Replace Logo Files**:
   - Add your logo files to `assets/logos/`
   - Keep the same filenames or update references in code

2. **Update Branding Config**:
   - Edit `assets/config/branding.json`
   - Update name, colors, and contact information

3. **Replace Images**:
   - Add your custom images to `assets/images/`
   - Maintain the same dimensions for consistency

## Image Specifications

### Logos
- **Main Logo**: 512x512px, PNG with transparency
- **Small Logo**: 128x128px, PNG with transparency
- **Icon**: 64x64px, PNG with transparency

### Images
- **Welcome Image**: 800x600px, PNG or JPG
- **Task Icons**: 256x256px, PNG with transparency

## Color Palette

Current color scheme:
- **Primary**: Blue (#4A90E2) - Main brand color
- **Secondary**: Green (#50C878) - Success, earnings
- **Accent**: Gold (#FFD700) - Highlights, rewards
- **Error**: Red (#E74C3C) - Errors, warnings
- **Success**: Green (#2ECC71) - Confirmations

## Usage in Code

To use branding assets in your code:

```typescript
import branding from '../assets/config/branding.json';

const brandName = branding.name;
const primaryColor = branding.colors.primary;
```

## OORT Branding

When ready to apply OORT branding:

1. Obtain official OORT logo files
2. Get OORT brand guidelines (colors, fonts, etc.)
3. Replace files in this directory
4. Update `branding.json` with OORT details
5. Test all bot messages to ensure consistency

## Notes

- All assets should be optimized for web/mobile
- Use PNG for logos and icons (transparency support)
- Use JPG for photos (smaller file size)
- Keep original files backed up before replacing
- Test bot appearance after any branding changes
