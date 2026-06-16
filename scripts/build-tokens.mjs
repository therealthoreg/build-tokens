import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();

const INPUT_COLORS = path.join(ROOT, "design-tokens/colors.json");
const INPUT_TYPOGRAPHY = path.join(ROOT, "design-tokens/typography.json");
const OUTPUT_FILE = path.join(ROOT, "src/styles/tokens.css");

const IGNORED_METADATA_KEYS = new Set([
  "$type",
  "$description",
  "$extensions",
  "type",
  "description",
  "extensions",
]);

const typographyPropertyMap = {
  fontFamily: "font-family",
  fontSize: "font-size",
  fontWeight: "font-weight",
  lineHeight: "line-height",
  letterSpacing: "letter-spacing",
  paragraphSpacing: "margin-bottom",
  textCase: "text-transform",
  textDecoration: "text-decoration",
};

const colors = JSON.parse(await fs.readFile(INPUT_COLORS, "utf8"));
const typography = JSON.parse(await fs.readFile(INPUT_TYPOGRAPHY, "utf8"));

function kebabCase(value) {
  return String(value)
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\$/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_.\s/]+/g, "-")
    .replace(/[^a-zA-Z0-9-]/g, "-")
    .replace(/--+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

function isToken(value) {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    ("$value" in value || "value" in value)
  );
}

function getTokenValue(token) {
  if (token && typeof token === "object") {
    if ("$value" in token) return token.$value;
    if ("value" in token) return token.value;
  }

  return token;
}

function flattenTokens(input, pathParts = [], output = {}) {
  if (!input || typeof input !== "object") {
    return output;
  }

  for (const [key, value] of Object.entries(input)) {
    if (IGNORED_METADATA_KEYS.has(key)) {
      continue;
    }

    const nextPath = [...pathParts, key];

    if (isToken(value)) {
      output[nextPath.join(".")] = getTokenValue(value);
      continue;
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
      flattenTokens(value, nextPath, output);
      continue;
    }

    output[nextPath.join(".")] = value;
  }

  return output;
}

function isRgbObject(value) {
  return (
    value &&
    typeof value === "object" &&
    typeof value.r === "number" &&
    typeof value.g === "number" &&
    typeof value.b === "number"
  );
}

function colorChannel(value) {
  return Math.round(value <= 1 ? value * 255 : value);
}

function toHex(value) {
  return value.toString(16).padStart(2, "0");
}

function rgbObjectToCss(value) {
  const r = colorChannel(value.r);
  const g = colorChannel(value.g);
  const b = colorChannel(value.b);
  const a = typeof value.a === "number" ? value.a : 1;

  if (a >= 1) {
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function componentsToCss(value) {
  const components = value.components;

  if (!Array.isArray(components) || components.length < 3) {
    return null;
  }

  const r = colorChannel(Number(components[0]));
  const g = colorChannel(Number(components[1]));
  const b = colorChannel(Number(components[2]));
  const a = typeof value.alpha === "number" ? value.alpha : 1;

  if (a >= 1) {
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function extractCssColor(value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string") {
    if (
      value.startsWith("#") ||
      value.startsWith("rgb(") ||
      value.startsWith("rgba(") ||
      value.startsWith("hsl(") ||
      value.startsWith("hsla(")
    ) {
      return value;
    }

    return null;
  }

  // Wichtig: Ab hier dürfen nur noch Objekte weiterlaufen.
  // Zahlen wie 54 sind z. B. font-size und keine Farbe.
  if (typeof value !== "object") {
    return null;
  }

  if (isRgbObject(value)) {
    return rgbObjectToCss(value);
  }

  if (typeof value.hex === "string") {
    return value.hex;
  }

  if (typeof value.color === "string") {
    return value.color;
  }

  if (value.color && typeof value.color === "object") {
    return extractCssColor(value.color);
  }

  if (Array.isArray(value.components)) {
    return componentsToCss(value);
  }

  if ("$value" in value || "value" in value) {
    return extractCssColor(getTokenValue(value));
  }

  return null;
}

function cssReference(value) {
  if (typeof value !== "string") return value;

  return value.replace(/\{([^}]+)\}/g, (_, ref) => {
    return `var(--${kebabCase(ref)})`;
  });
}

function toCssValue(value, tokenName = "") {
  const normalizedName = kebabCase(tokenName);

  const colorValue = extractCssColor(value);

  if (colorValue) {
    return colorValue;
  }

  if (typeof value === "string") {
    return cssReference(value);
  }

  if (typeof value === "number") {
    if (
      normalizedName.includes("font-weight") ||
      normalizedName.endsWith("weight") ||
      normalizedName.includes("opacity") ||
      normalizedName.includes("z-index")
    ) {
      return String(value);
    }

    if (normalizedName.includes("line-height") && value < 4) {
      return String(value);
    }

    return `${value}px`;
  }

  if (value && typeof value === "object") {
    throw new Error(
      `Unsupported object value for token "${tokenName}":\n` +
        JSON.stringify(value, null, 2)
    );
  }

  return String(value);
}

function addPrefix(name, prefix) {
  const normalized = kebabCase(name);

  if (normalized.startsWith(`${prefix}-`)) {
    return normalized;
  }

  return `${prefix}-${normalized}`;
}

function looksLikeModesJson(input) {
  const keys = Object.keys(input ?? {});

  return keys.some((key) => {
    const normalized = key.toLowerCase();
    return (
      normalized === "base" ||
      normalized === "default" ||
      normalized === "light" ||
      normalized === "dark"
    );
  });
}

function splitModes(input) {
  if (looksLikeModesJson(input)) {
    return input;
  }

  return {
    base: input,
  };
}

function sortModeNames(modeNames) {
  return [...modeNames].sort((a, b) => {
    const order = {
      base: 0,
      default: 1,
      light: 2,
      dark: 3,
    };

    return (
      (order[a.toLowerCase()] ?? 10) -
      (order[b.toLowerCase()] ?? 10)
    );
  });
}

function selectorForMode(modeName) {
  const normalized = kebabCase(modeName);

  if (
    normalized === "base" ||
    normalized === "default" ||
    normalized === "light"
  ) {
    return ":root";
  }

  if (normalized === "dark") {
    return '[data-theme="dark"]';
  }

  return `[data-theme="${normalized}"]`;
}

function createCssBlock(selector, declarations) {
  const lines = Object.entries(declarations)
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `  ${name}: ${value};`);

  if (lines.length === 0) return "";

  return `${selector} {\n${lines.join("\n")}\n}`;
}

function buildColorCss(input) {
  const modes = splitModes(input);
  const modeNames = sortModeNames(Object.keys(modes));

  const blocks = [];

  for (const modeName of modeNames) {
    const flatTokens = flattenTokens(modes[modeName]);
    const declarations = {};

    for (const [name, value] of Object.entries(flatTokens)) {
      const cssVarName = `--${addPrefix(name, "color")}`;
      declarations[cssVarName] = toCssValue(value, name);
    }

    blocks.push(createCssBlock(selectorForMode(modeName), declarations));
  }

  return blocks.filter(Boolean).join("\n\n");
}

function isTypographyComposite(value) {
  return (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (
      "fontFamily" in value ||
      "fontSize" in value ||
      "fontWeight" in value ||
      "lineHeight" in value ||
      "letterSpacing" in value
    )
  );
}

function normalizeTypographyValue(propertyName, value) {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value === "string") {
    return cssReference(value);
  }

  if (typeof value === "number") {
    if (propertyName === "fontWeight") {
      return String(value);
    }

    if (propertyName === "lineHeight" && value < 4) {
      return String(value);
    }

    return `${value}px`;
  }

  if (value && typeof value === "object") {
    if ("$value" in value || "value" in value) {
      return normalizeTypographyValue(propertyName, getTokenValue(value));
    }

    throw new Error(
      `Unsupported typography value for property "${propertyName}":\n` +
        JSON.stringify(value, null, 2)
    );
  }

  return String(value);
}

function buildTypographyCss(input) {
  const flatTokens = flattenTokens(input);

  const rootDeclarations = {};
  const classBlocks = [];

  for (const [name, value] of Object.entries(flatTokens)) {
    const normalizedName = kebabCase(name);

    if (isTypographyComposite(value)) {
      const className = `.text-${normalizedName}`;
      const classDeclarations = {};

      for (const [propertyName, rawValue] of Object.entries(value)) {
        const cssProperty = typographyPropertyMap[propertyName];

        if (!cssProperty) continue;

        const varName = `--text-${normalizedName}-${kebabCase(cssProperty)}`;
        const cssValue = normalizeTypographyValue(propertyName, rawValue);

        if (cssValue === null) continue;

        rootDeclarations[varName] = cssValue;
        classDeclarations[cssProperty] = `var(${varName})`;
      }

      classBlocks.push(createCssBlock(className, classDeclarations));
      continue;
    }

    const varName = `--${addPrefix(name, "text")}`;
    rootDeclarations[varName] = toCssValue(value, name);
  }

  return [
    createCssBlock(":root", rootDeclarations),
    ...classBlocks,
  ]
    .filter(Boolean)
    .join("\n\n");
}

const css = `/* This file is generated. Do not edit manually. */

${buildColorCss(colors)}

${buildTypographyCss(typography)}
`;

await fs.mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
await fs.writeFile(OUTPUT_FILE, css, "utf8");

console.log(`Generated ${path.relative(ROOT, OUTPUT_FILE)}`);