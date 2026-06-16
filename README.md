# Design Token Builder

Ein automatisiertes Tool zur Konvertierung von Design-Tokens in CSS-Variablen.

## Was macht dieses Tool?

Das Tool liest Design-Tokens aus JSON-Dateien (Farben und Typographie) und generiert daraus eine CSS-Datei mit entsprechenden CSS-Variablen und Klassen. Das erspart dir manuelle Konvertierung und hält dein Designsystem konsistent über alle Plattformen hinweg.

## Installation

```bash
npm install
```

## Verwendung

Tokens erzeugen:

```bash
npm run tokens:build
```

Das Tool liest die Token-Definitionen aus:
- `design-tokens/colors.json`
- `design-tokens/typography.json`

Und erzeugt:
- `src/styles/tokens.css`

## Dateistruktur

### Input-Dateien

**design-tokens/colors.json**
```json
{
  "primary": {
    "50": { "$value": "#f0f9ff" },
    "600": { "$value": "#2563eb" }
  }
}
```

Unterstützte Formate für Farbwerte:
- Hex-Strings: `"#ffffff"`
- RGB/RGBA-Strings: `"rgb(255, 0, 0)"`
- Objekte: `{ "r": 1, "g": 0, "b": 0 }` (Werte 0-1 oder 0-255)
- Komponenten-Arrays: `{ "components": [255, 0, 0] }`

**design-tokens/typography.json**
```json
{
  "heading": {
    "xl": {
      "$value": {
        "fontFamily": "Inter",
        "fontSize": 32,
        "fontWeight": 700,
        "lineHeight": 1.2,
        "letterSpacing": -0.5
      }
    }
  }
}
```

Unterstützte Typographie-Eigenschaften:
- `fontFamily`
- `fontSize` (in Pixeln)
- `fontWeight` (Zahlenwert)
- `lineHeight` (unitless)
- `letterSpacing` (in Pixeln)
- `paragraphSpacing` (wird zu `margin-bottom`)
- `textCase` (wird zu `text-transform`)
- `textDecoration`

### Output-Datei

**src/styles/tokens.css** – Automatisch erzeugt

Beispiel-Output:
```css
/* Farben als CSS-Variablen */
:root {
  --color-primary-50: #f0f9ff;
  --color-primary-600: #2563eb;
}

/* Typographie-Variablen */
:root {
  --text-heading-xl-font-family: Inter;
  --text-heading-xl-font-size: 32px;
}

/* Typographie-Klassen */
.text-heading-xl {
  font-family: var(--text-heading-xl-font-family);
  font-size: var(--text-heading-xl-font-size);
}
```

## Mehrere Theme-Modi

Unterstütze mehrere Farbthemes (Light/Dark):

```json
{
  "base": {
    "primary": { "$value": "#2563eb" }
  },
  "dark": {
    "primary": { "$value": "#1e40af" }
  }
}
```

Erzeugt:
```css
:root {
  --color-primary: #2563eb;
}

[data-theme="dark"] {
  --color-primary: #1e40af;
}
```

Wechsle Themes im HTML durch `data-theme`-Attribut:
```html
<html data-theme="dark">
```

## Features

✅ Automatische Token-Konvertierung  
✅ Mehrere Theme-Modi (base, light, dark, custom)  
✅ Verschachtelte Token-Strukturen  
✅ Referenzen zwischen Tokens (`{primary.600}`)  
✅ Typographie-Composite als CSS-Klassen  
✅ Verschiedene Farb-Formate (Hex, RGB, Objekte)  
✅ UTF-8 und Sonderzeichen-Unterstützung  

## Tipps

- **Referenzen**: Nutze `{token.path}` in Werten, um auf andere Tokens zu verweisen
- **Ignorierte Schlüssel**: Metadaten wie `$type`, `$description`, `$extensions` werden automatisch ignoriert
- **Naming**: Tokens werden automatisch in kebab-case konvertiert
- **Ausgabe**: Die generierte CSS-Datei ist geschützt – nicht manuell bearbeiten

## Troubleshooting

**„Unsupported object value for token"**  
→ Stelle sicher, dass komplexe Objekte die richtige Struktur haben. Nur spezifische Objekt-Formate sind erlaubt (RGB, Komponenten, etc.)

**Theme funktioniert nicht**  
→ Prüfe, dass das HTML-Element das `data-theme`-Attribut hat und die Werte den Keys aus der JSON entsprechen
