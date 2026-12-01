import fs from "node:fs"
import path from "node:path"

const graphDir = path.join(
  process.cwd(),
  "node_modules",
  "@quartz-community",
  "graph",
  "dist",
)

if (!fs.existsSync(graphDir)) {
  console.log("graph plugin not installed; skip local graph dependency patch")
  process.exit(0)
}

const replacements = [
  [
    /"https:\/\/cdn\.jsdelivr\.net\/npm\/d3@7\.9\.2\/dist\/d3\.min\.js","sha384-[^"]+"/g,
    '"/static/vendor/d3.min.js",""',
  ],
  [
    /"https:\/\/cdn\.jsdelivr\.net\/npm\/pixi\.js@8\.23\.0\/dist\/pixi\.min\.js","sha384-[^"]+"/g,
    '"/static/vendor/pixi.min.js",""',
  ],
]

const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(file)
    } else if (entry.isFile() && file.endsWith(".js")) {
      const original = fs.readFileSync(file, "utf8")
      let next = original
      for (const [pattern, value] of replacements) {
        next = next.replace(pattern, value)
      }
      if (next !== original) {
        fs.writeFileSync(file, next)
        console.log("patched", path.relative(process.cwd(), file))
      }
    }
  }
}

walk(graphDir)
