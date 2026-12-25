#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import AdmZip from "adm-zip";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PACKS_DIR = path.join(ROOT, "packs");
const DIST_DIR = path.join(ROOT, "dist");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(ROOT, "package.json"), "utf8"),
);

const PACK_KIND = packageJson.packKind;
const KIND_LABEL = { persona: "人格卡", sticker: "表情包" };

const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const TAG_RE = /^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const PROMPT_LANGS = new Set(["zh", "en", "ja", "ko", "yue"]);
const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp"]);
const AUDIO_EXTENSIONS = new Set([".mp3", ".wav", ".ogg", ".flac", ".opus", ".m4a"]);
const FILE_EXTENSIONS = new Set([
  ".json",
  ".md",
  ".txt",
  ...IMAGE_EXTENSIONS,
  ...AUDIO_EXTENSIONS,
]);
const IGNORED_FILES = new Set([".DS_Store", ".gitkeep", "Thumbs.db"]);
const FIXED_DATE = new Date(2020, 0, 1, 0, 0, 0);
const MAX_FILES = 2000;
const MAX_BYTES = 128 * 1024 * 1024;

function fail(message) {
  throw new Error(message);
}

function readJson(file, label) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`${label} 不是合法 JSON：${error.message}`);
  }
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireString(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    fail(`${label} 需要是非空字符串`);
  }
  return value.trim();
}

function optionalString(value, label) {
  if (value == null) return "";
  if (typeof value !== "string") fail(`${label} 需要是字符串`);
  return value.trim();
}

function requireSlug(value, label) {
  if (typeof value !== "string" || !SLUG_RE.test(value)) {
    fail(`${label} 只能包含小写字母、数字和连字符`);
  }
  return value;
}

function resolveRef(packDir, files, value, label) {
  const raw = requireString(value, label);
  const normalized = path.posix.normalize(raw.replaceAll("\\", "/"));
  if (
    normalized.startsWith("/") ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    fail(`${label} 不能指向包目录之外`);
  }
  if (!files.has(normalized)) {
    fail(`${label} 指向的文件不存在或不在允许的文件类型内：${raw}`);
  }
  return normalized;
}

function collectFiles(packDir) {
  const files = new Map();
  let count = 0;
  let bytes = 0;

  const walk = (dir) => {
    const names = fs.readdirSync(dir).sort();
    for (const name of names) {
      if (IGNORED_FILES.has(name)) continue;
      if (name.startsWith(".")) fail(`包内不应包含隐藏文件：${name}`);
      const abs = path.join(dir, name);
      const stat = fs.lstatSync(abs);
      if (stat.isSymbolicLink()) fail(`包内不能包含符号链接：${name}`);
      if (stat.isDirectory()) {
        walk(abs);
        continue;
      }
      if (!stat.isFile()) continue;

      const rel = path
        .relative(packDir, abs)
        .split(path.sep)
        .join("/");
      const ext = path.extname(name).toLowerCase();
      const isRootLicense = !rel.includes("/") && /^license(?:\.|$)/i.test(name);
      if (!FILE_EXTENSIONS.has(ext) && !isRootLicense) {
        fail(`不支持的文件类型：${rel}`);
      }

      count += 1;
      bytes += stat.size;
      if (count > MAX_FILES) fail(`包内文件数超过 ${MAX_FILES}`);
      if (bytes > MAX_BYTES) fail(`包体积超过 ${Math.floor(MAX_BYTES / 1024 / 1024)} MiB`);
      files.set(rel, { abs, rel, size: stat.size });
    }
  };

  walk(packDir);
  if (![...files.keys()].some((rel) => !rel.includes("/") && /^license(?:\.|$)/i.test(rel))) {
    fail("包根目录需要有 LICENSE 文件");
  }
  return files;
}

function readTextFile(packDir, files, value, label) {
  const rel = resolveRef(packDir, files, value, label);
  const text = fs.readFileSync(files.get(rel).abs, "utf8").trim();
  if (!text) fail(`${label} 不能为空`);
  return rel;
}

function readJsonRef(packDir, files, value, label) {
  const rel = resolveRef(packDir, files, value, label);
  return readJson(files.get(rel).abs, label);
}

function validateStyle(packDir, files, value) {
  const style = readJsonRef(packDir, files, value, "content.style");
  if (!isRecord(style)) fail("content.style 需要是 JSON 对象");
  if (style.baseStyle !== undefined && typeof style.baseStyle !== "string") {
    fail("style.baseStyle 需要是字符串");
  }
  if (
    style.multipleStyles !== undefined &&
    (!Array.isArray(style.multipleStyles) ||
      !style.multipleStyles.every((item) => typeof item === "string"))
  ) {
    fail("style.multipleStyles 需要是字符串数组");
  }
  if (
    style.multipleProbability !== undefined &&
    (typeof style.multipleProbability !== "number" ||
      style.multipleProbability < 0 ||
      style.multipleProbability > 1)
  ) {
    fail("style.multipleProbability 需要在 0 到 1 之间");
  }
}

function validateEmotions(packDir, files, value) {
  const data = readJsonRef(packDir, files, value, "content.emotions");
  if (!isRecord(data)) fail("content.emotions 需要是 JSON 对象");
  if (typeof data.defaultEmotion !== "string" || !data.defaultEmotion) {
    fail("emotions.defaultEmotion 需要是非空字符串");
  }
  if (
    typeof data.updateIntervalMs !== "number" ||
    !Number.isFinite(data.updateIntervalMs) ||
    data.updateIntervalMs <= 0
  ) {
    fail("emotions.updateIntervalMs 需要是正数");
  }
  if (!isRecord(data.emotions)) fail("emotions.emotions 需要是对象");
  const seenExamples = new Set();
  for (const [name, entry] of Object.entries(data.emotions)) {
    if (!isRecord(entry) || !Array.isArray(entry.examples)) {
      fail(`emotions.emotions.${name}.examples 需要是数组`);
    }
    if (entry.examples.length < 5 || entry.examples.length > 10) {
      fail(`emotions.emotions.${name}.examples 需要有 5 到 10 条原话`);
    }
    if (!entry.examples.every((example) => typeof example === "string" && example.trim())) {
      fail(`emotions.emotions.${name}.examples 需要全部是非空字符串`);
    }
    for (const example of entry.examples) {
      if (/[\u3040-\u30ff]/.test(example)) {
        fail(`emotions.emotions.${name}.examples 需要翻译成中文，不能保留日文假名：${example}`);
      }
      if (seenExamples.has(example)) {
        fail(`emotions.emotions.${name}.examples 不能与其他情绪重复原话`);
      }
      seenExamples.add(example);
    }
  }
}

function validateTts(packDir, files, value) {
  if (!isRecord(value)) fail("content.tts 需要是对象");
  if (!Array.isArray(value.references) || value.references.length === 0) {
    fail("tts.references 需要是非空数组");
  }
  const seen = new Set();
  for (const [index, ref] of value.references.entries()) {
    if (!isRecord(ref)) fail(`tts.references[${index}] 需要是对象`);
    const id = requireSlug(ref.id, `tts.references[${index}].id`);
    if (seen.has(id)) fail(`tts 参考音频 id 重复：${id}`);
    seen.add(id);
    requireString(ref.label ?? id, `tts.references[${index}].label`);
    const audioRel = resolveRef(
      packDir,
      files,
      ref.file,
      `tts.references[${index}].file`,
    );
    if (!AUDIO_EXTENSIONS.has(path.extname(audioRel).toLowerCase())) {
      fail(`tts.references[${index}].file 不是支持的音频格式`);
    }
    const promptRel = readTextFile(
      packDir,
      files,
      ref.prompt,
      `tts.references[${index}].prompt`,
    );
    if (!promptRel) fail(`tts.references[${index}].prompt 不能为空`);
    if (!PROMPT_LANGS.has(ref.promptLang)) {
      fail(`tts.references[${index}].promptLang 不在支持列表内`);
    }
    if (
      ref.durationMs !== undefined &&
      (typeof ref.durationMs !== "number" ||
        !Number.isFinite(ref.durationMs) ||
        ref.durationMs <= 0)
    ) {
      fail(`tts.references[${index}].durationMs 需要是正数`);
    }
  }
  const defaultId = requireSlug(value.default, "tts.default");
  if (!seen.has(defaultId)) fail(`tts.default 指向不存在的参考音频：${defaultId}`);
}

function validatePersonaContent(packDir, files, content) {
  if (!isRecord(content)) fail("content 需要是对象");
  readTextFile(packDir, files, content.persona, "content.persona");
  if (content.style !== undefined) validateStyle(packDir, files, content.style);
  if (content.emotions !== undefined) {
    validateEmotions(packDir, files, content.emotions);
  }
  if (content.tts !== undefined) validateTts(packDir, files, content.tts);
}

function validateStickerContent(packDir, files, content) {
  if (!isRecord(content)) fail("content 需要是对象");
  const data = readJsonRef(packDir, files, content.stickers, "content.stickers");
  if (!isRecord(data)) fail("content.stickers 需要是 JSON 对象");
  if (!Array.isArray(data.characters) || data.characters.length === 0) {
    fail("stickers.characters 需要是非空数组");
  }
  const characterIds = new Set();
  for (const [index, character] of data.characters.entries()) {
    if (!isRecord(character)) fail(`stickers.characters[${index}] 需要是对象`);
    const id = requireSlug(character.id, `stickers.characters[${index}].id`);
    requireString(character.name, `stickers.characters[${index}].name`);
    if (characterIds.has(id)) fail(`角色 id 重复：${id}`);
    characterIds.add(id);
  }
  if (!Array.isArray(data.stickers) || data.stickers.length === 0) {
    fail("stickers.stickers 需要是非空数组");
  }
  const stickerIds = new Set();
  for (const [index, sticker] of data.stickers.entries()) {
    if (!isRecord(sticker)) fail(`stickers.stickers[${index}] 需要是对象`);
    const id = requireSlug(sticker.id, `stickers.stickers[${index}].id`);
    const character = requireSlug(
      sticker.character,
      `stickers.stickers[${index}].character`,
    );
    if (!characterIds.has(character)) {
      fail(`stickers.stickers[${index}].character 不存在：${character}`);
    }
    requireString(sticker.label, `stickers.stickers[${index}].label`);
    optionalString(sticker.description, `stickers.stickers[${index}].description`);
    const imageRel = resolveRef(
      packDir,
      files,
      sticker.file,
      `stickers.stickers[${index}].file`,
    );
    if (!IMAGE_EXTENSIONS.has(path.extname(imageRel).toLowerCase())) {
      fail(`stickers.stickers[${index}].file 不是支持的图片格式`);
    }
    const key = `${character}/${id}`;
    if (stickerIds.has(key)) fail(`表情 id 重复：${key}`);
    stickerIds.add(key);
  }
}

function validatePack(packDir) {
  const manifestPath = path.join(packDir, "pack.json");
  if (!fs.existsSync(manifestPath)) {
    fail(`${packDir} 缺少 pack.json`);
  }
  const manifest = readJson(manifestPath, "pack.json");
  if (!isRecord(manifest)) fail("pack.json 需要是 JSON 对象");
  if (manifest.schemaVersion !== 1) fail("pack.json schemaVersion 必须为 1");
  if (typeof manifest.id !== "string" || !SLUG_RE.test(manifest.id)) {
    fail("pack.json id 只使用小写字母、数字和连字符");
  }

  const rel = path.relative(PACKS_DIR, packDir).split(path.sep).join("/");
  if (manifest.id !== rel) fail(`pack.json id 与目录不一致：${manifest.id} / ${rel}`);
  if (manifest.kind !== PACK_KIND) {
    fail(`仓库只接受 ${PACK_KIND} 类型的包，收到：${manifest.kind}`);
  }
  if (manifest.kind !== "persona" && manifest.kind !== "sticker") {
    fail(`未知的包类型：${manifest.kind}`);
  }
  if (typeof manifest.version !== "string" || !SEMVER_RE.test(manifest.version)) {
    fail(`pack.json version 不合法：${manifest.version}`);
  }
  requireString(manifest.title, "pack.json title");
  optionalString(manifest.description, "pack.json description");
  requireString(manifest.license, "pack.json license");
  if (manifest.tags !== undefined) {
    if (
      !Array.isArray(manifest.tags) ||
      !manifest.tags.every((tag) => typeof tag === "string")
    ) {
      fail("pack.json tags 需要是字符串数组");
    }
  }
  if (
    manifest.compatibility !== undefined &&
    (!isRecord(manifest.compatibility) ||
      (manifest.compatibility.minChatVersion !== undefined &&
        typeof manifest.compatibility.minChatVersion !== "string"))
  ) {
    fail("pack.json compatibility 格式不正确");
  }

  const files = collectFiles(packDir);
  if (manifest.avatar === undefined) {
    fail("pack.json 必须声明 avatar");
  }
  {
    const avatarRel = resolveRef(packDir, files, manifest.avatar, "pack.json avatar");
    if (!IMAGE_EXTENSIONS.has(path.extname(avatarRel).toLowerCase())) {
      fail("pack.json avatar 需要是图片");
    }
  }
  if (manifest.kind === "persona") {
    validatePersonaContent(packDir, files, manifest.content);
  } else {
    validateStickerContent(packDir, files, manifest.content);
  }

  return { packDir, manifest, files };
}

function collectPacks() {
  if (!fs.existsSync(PACKS_DIR)) fail("缺少 packs 目录");
  if (!KIND_LABEL[PACK_KIND]) fail(`package.json packKind 不合法：${PACK_KIND}`);

  const packs = [];
  for (const pack of fs.readdirSync(PACKS_DIR, { withFileTypes: true })) {
    if (!pack.isDirectory() || pack.name.startsWith(".")) continue;
    packs.push(validatePack(path.join(PACKS_DIR, pack.name)));
  }
  const ids = new Set();
  for (const pack of packs) {
    if (ids.has(pack.manifest.id)) fail(`资源包 id 重复：${pack.manifest.id}`);
    ids.add(pack.manifest.id);
  }
  return packs.sort((a, b) => a.manifest.id.localeCompare(b.manifest.id));
}

function resolveRepository() {
  const envRepo = process.env.GITHUB_REPOSITORY?.trim();
  if (envRepo) return envRepo;
  const raw =
    typeof packageJson.repository === "string"
      ? packageJson.repository
      : packageJson.repository?.url;
  const match = String(raw || "").match(
    /github\.com[/:]([^/]+)\/([^/#]+?)(?:\.git)?$/,
  );
  if (!match) fail("无法确定 GitHub 仓库，请设置 GITHUB_REPOSITORY 或 package.json repository");
  return `${match[1]}/${match[2]}`;
}

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

function resolveTag() {
  const tag = option("tag") || `v${packageJson.version}`;
  if (!TAG_RE.test(tag)) fail(`tag 不合法：${tag}`);
  return tag;
}

function writeFile(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function readBaseIndex() {
  const file = option("base");
  if (!file) return null;
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    fail(`无法读取上一份索引：${error.message}`);
  }
  if (!isRecord(raw) || raw.schemaVersion !== 1 || !Array.isArray(raw.packs)) {
    fail("上一份索引格式不正确");
  }
  const packs = new Map();
  for (const item of raw.packs) {
    if (!isRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id : "";
    if (!SLUG_RE.test(id)) continue;
    if (typeof item.version !== "string" || !SEMVER_RE.test(item.version)) {
      continue;
    }
    if (
      typeof item.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(item.sha256)
    ) {
      continue;
    }
    if (typeof item.url !== "string" || !item.url) continue;
    packs.set(id, item);
  }
  return packs;
}

function build() {
  const tag = resolveTag();
  const remote = resolveRepository();
  const packs = collectPacks();
  const basePacks = readBaseIndex();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const indexPacks = [];
  const updated = [];
  for (const pack of packs) {
    const { manifest, files } = pack;
    const zip = new AdmZip();
    for (const rel of [...files.keys()].sort()) {
      zip.addFile(rel, fs.readFileSync(files.get(rel).abs));
    }
    for (const entry of zip.getEntries()) entry.header.time = FIXED_DATE;

    const buffer = zip.toBuffer();
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
    const previous = basePacks?.get(manifest.id);
    if (previous && previous.version === manifest.version) {
      if (previous.sha256.toLowerCase() === sha256) {
        indexPacks.push(previous);
        console.log(
          `${manifest.id} v${manifest.version} 未变化，复用 ${previous.url}`,
        );
        continue;
      }
      fail(
        `${manifest.id} 的内容有变化，但 pack.json 的 version 仍是 ${manifest.version}；请提升版本号后重新发布`,
      );
    }

    const assetName = `${manifest.id}__${manifest.version}.mioku-pack`;
    const assetPath = path.join(DIST_DIR, assetName);
    writeFile(assetPath, buffer);

    const url = `https://github.com/${remote}/releases/download/${tag}/${assetName}`;
    indexPacks.push({
      id: manifest.id,
      kind: manifest.kind,
      title: manifest.title,
      description: manifest.description || "",
      tags: manifest.tags || [],
      license: manifest.license,
      version: manifest.version,
      url,
      sha256,
      size: buffer.length,
      ...(manifest.avatar
        ? {
            avatar: `https://raw.githubusercontent.com/${remote}/main/packs/${manifest.id}/${manifest.avatar}`,
          }
        : {}),
      ...(manifest.compatibility
        ? { compatibility: manifest.compatibility }
        : {}),
    });
    updated.push({ manifest, isNew: !previous });
    console.log(
      `${manifest.id} v${manifest.version} -> ${assetName} (${buffer.length} bytes)${
        previous ? "（更新）" : "（新增）"
      }`,
    );
  }

  const index = {
    schemaVersion: 1,
    release: tag,
    generatedAt: new Date().toISOString(),
    packs: indexPacks,
  };
  writeFile(path.join(DIST_DIR, "index.json"), `${JSON.stringify(index, null, 2)}\n`);

  const listedPacks = basePacks
    ? updated
    : packs.map((pack) => ({ manifest: pack.manifest, isNew: true }));
  const notes = [
    `# ${KIND_LABEL[PACK_KIND]} ${tag}`,
    "",
    ...listedPacks.map(
      ({ manifest, isNew }) =>
        `- ${manifest.title}（\`${manifest.id}\`）v${manifest.version}${
          basePacks && isNew ? "（新增）" : ""
        }`,
    ),
    ...(listedPacks.length === 0 ? ["本版本没有更新的资源包。"] : []),
    "",
    "索引和下载包已附在本页。在 Mioku WebUI 的「资源包」页面添加本仓库后即可浏览和下载。",
    "",
  ].join("\n");
  writeFile(path.join(DIST_DIR, "release-notes.md"), notes);
  console.log(
    `索引 -> dist/index.json（${packs.length} 个资源包，本次更新 ${updated.length} 个）`,
  );
}

function main() {
  const command = process.argv[2];
  if (command === "validate") {
    const packs = collectPacks();
    if (packs.length === 0) console.log("packs 目录下还没有资源包");
    for (const pack of packs) {
      console.log(`${pack.manifest.id} v${pack.manifest.version} 通过校验`);
    }
  } else if (command === "build") {
    build();
  } else {
    fail("用法：node scripts/pack.mjs <validate|build> [--tag vX.Y.Z] [--base previous-index.json]");
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
