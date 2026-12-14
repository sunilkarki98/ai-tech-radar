import { readFileSync, readdirSync, statSync } from "fs";
import { join, extname } from "path";

const root = "/home/cosmic-soul/Desktop/ai-tech-radar";

// Get all CSS classes from globals.css
const cssContent = readFileSync(join(root, "app/globals.css"), "utf8");
const cssClasses = [...new Set(cssContent.match(/^\.[a-zA-Z][a-zA-Z0-9_-]*/gm) || [])]
  .map(c => c.slice(1))
  .sort();

console.log(`Found ${cssClasses.length} CSS classes in globals.css`);

// Recursively find all TSX/TS files
function findFiles(dir, ignoreDirs = ["node_modules", ".next"]) {
  const files = [];
  const entries = readdirSync(dir);
  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      if (!ignoreDirs.includes(entry)) {
        files.push(...findFiles(fullPath, ignoreDirs));
      }
    } else if (extname(entry) === ".tsx" || extname(entry) === ".ts") {
      if (!entry.endsWith(".test.mjs") && !entry.endsWith(".test.ts") && !entry.endsWith(".spec.ts")) {
        files.push(fullPath);
      }
    }
  }
  return files;
}

const files = findFiles(root);
console.log(`Scanning ${files.length} source files...`);

let usedClasses = new Set();

for (const file of files) {
  const content = readFileSync(file, "utf8");
  
  // Match className="..." patterns (including ternary expressions)
  const classNameMatches = content.match(/className\s*=\s*["'`]([^"'`]*)["'`]/g) || [];
  for (const match of classNameMatches) {
    const classes = match.replace(/className\s*=\s*["'`]/, "").replace(/["'`]$/, "").split(/\s+/);
    for (const cls of classes) {
      if (cls) usedClasses.add(cls);
    }
  }
  
  // Match className={...} with ternary or template
  const classNameBraceMatches = content.match(/className\s*=\s*\{[^}]+\}/g) || [];
  for (const match of classNameBraceMatches) {
    // Extract string literals from inside braces
    const strings = match.match(/["'`]([^"'`]*)["'`]/g) || [];
    for (const str of strings) {
      const classes = str.replace(/["'`]/g, "").split(/\s+/);
      for (const cls of classes) {
        if (cls && cssClasses.includes(cls)) usedClasses.add(cls);
      }
    }
  }
  
  // Match template literals like `foo ${bar} baz`
  const templateMatches = content.match(/`[^`]*`/g) || [];
  for (const match of templateMatches) {
    // Remove ${...} interpolations first
    const cleaned = match.slice(1, -1).replace(/\$\{[^}]*\}/g, "");
    const classes = cleaned.split(/\s+/);
    for (const cls of classes) {
      if (cls && cssClasses.includes(cls)) usedClasses.add(cls);
    }
  }
  
  // Also check for className with template literals
  const classNameTemplateMatches = content.match(/className\s*=\s*`[^`]*`/g) || [];
  for (const match of classNameTemplateMatches) {
    const cleaned = match.replace(/className\s*=\s*`/, "").replace(/`$/, "").replace(/\$\{[^}]*\}/g, "");
    const classes = cleaned.split(/\s+/);
    for (const cls of classes) {
      if (cls && cssClasses.includes(cls)) usedClasses.add(cls);
    }
  }
}

console.log(`Found ${usedClasses.size} used CSS classes in codebase`);

const unused = cssClasses.filter(c => !usedClasses.has(c));
console.log(`\n${unused.length} UNUSED CSS classes:`);
for (const cls of unused) {
  console.log(`  .${cls}`);
}