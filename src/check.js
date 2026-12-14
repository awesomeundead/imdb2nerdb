import fs from "fs/promises";
import path from "path";
import { config } from "./config.js";
import { extractImdbId } from "./parser.js";

const USAGE = `Uso:
  npm run check -- --file urls.txt
  npm run check -- <url> [<url> ...]
  npm run check -- --file urls.txt --missing   (lista só os que NÃO estão no cache)`;

async function collectUrls(args) {
    const urls = [];
    for (let i = 0; i < args.length; i++) {
        if (args[i] === "--file" || args[i] === "-f") {
            const file = args[++i];
            if (!file) throw new Error("--file precisa de um caminho.");
            const content = await fs.readFile(file, "utf-8");
            urls.push(...content
                .split("\n")
                .map(l => l.trim())
                .filter(l => l && !l.startsWith("#")));
        } else if (!args[i].startsWith("--")) {
            urls.push(args[i]);
        }
    }
    return urls;
}

// Mapa imdbId -> caminho do arquivo, varrendo cache/ e suas subpastas (ex.: cache/pt)
async function indexCache(dir) {
    const index = new Map();

    async function walk(current) {
        let entries;
        try {
            entries = await fs.readdir(current, { withFileTypes: true });
        } catch {
            return; // pasta não existe
        }
        for (const entry of entries) {
            const full = path.join(current, entry.name);
            if (entry.isDirectory()) await walk(full);
            else if (entry.name.endsWith(".json")) {
                const id = entry.name.replace(/\.json$/, "");
                if (!index.has(id)) index.set(id, full);
            }
        }
    }

    await walk(dir);
    return index;
}

try {
    const args = process.argv.slice(2);
    const onlyMissing = args.includes("--missing");
    const urls = await collectUrls(args);

    if (!urls.length) {
        console.error(USAGE);
        process.exitCode = 1;
    } else {
        const index = await indexCache("./cache/pt"); // config.cacheDir
        let cached = 0;
        let missing = 0;

        for (const url of urls) {
            const id = extractImdbId(url);
            const file = id && index.get(id);

            if (file) {
                cached++;
                if (!onlyMissing) console.log(`✅ ${id} — em cache (${file})`);
            } else {
                missing++;
                console.log(`❌ ${id || url} — não está no cache`);
            }
        }

        console.log(`\n📊 ${urls.length} na lista: ${cached} em cache, ${missing} fora do cache.`);
        process.exitCode = missing ? 1 : 0;
    }
} catch (err) {
    console.error("❌", err.message);
    process.exitCode = 1;
}