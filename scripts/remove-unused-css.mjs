import { readFileSync, writeFileSync } from "fs";

const cssPath = "/home/cosmic-soul/Desktop/ai-tech-radar/app/globals.css";
const content = readFileSync(cssPath, "utf8");

const unusedClasses = [
  ".hero-preview-roles button.is-active {",
  ".hero-preview-switcher button.is-active {",
  ".sidebar-item.is-active {",
  ".sidebar-item.is-active .sidebar-item-count,",
  ".sidebar-subitem.is-active .sidebar-item-count {",
  ".sidebar-subitem.is-active {",
  ".tool-detail-actions .button-primary,",
  ".tool-detail-actions .button-secondary {",
  ".tool-detail-title .project-identity-icon,",
  ".tool-detail-title .project-identity-fallback {",
  ".tool-save-btn.is-saved {",
  ".tools-surface-tabs button.is-active {",
  ".hero-audience-tab.is-active {",
  ".hero-panel-filters button.is-active {",
  ".hero-shipped-tabs button.is-active {",
  ".hero-shipped-track-btn.is-saved {",
];

let newContent = content;

for (const selector of unusedClasses) {
  // Find the rule block for this selector
  const idx = newContent.indexOf(selector);
  if (idx === -1) {
    console.log(`NOT FOUND: ${selector}`);
    continue;
  }
  
  // Find the closing brace of this rule
  let braceCount = 0;
  let endIdx = -1;
  for (let i = idx; i < newContent.length; i++) {
    if (newContent[i] === '{') braceCount++;
    else if (newContent[i] === '}') {
      braceCount--;
      if (braceCount === 0) {
        endIdx = i + 1;
        break;
      }
    }
  }
  
  if (endIdx === -1) {
    console.log(`COULD NOT FIND END FOR: ${selector}`);
    continue;
  }
  
  // Include trailing blank lines
  while (endIdx < newContent.length && newContent[endIdx] === '\n') {
    endIdx++;
  }
  
  // Also include preceding blank lines (up to 10)
  let startIdx = idx;
  let blankCount = 0;
  while (startIdx > 0 && blankCount < 10) {
    if (newContent[startIdx - 1] === '\n') {
      blankCount++;
      startIdx--;
    } else {
      break;
    }
  }
  
  newContent = newContent.slice(0, startIdx) + newContent.slice(endIdx);
  console.log(`REMOVED: ${selector}`);
}

writeFileSync(cssPath, newContent);
console.log("Done!");