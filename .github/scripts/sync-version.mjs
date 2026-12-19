#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PACKAGE_PATH = path.join(ROOT, "package.json");
const TAG_RE = /^v(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/;
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

function fail(message) {
  throw new Error(message);
}

function option(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

function git(args) {
  return execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function parseVersion(version) {
  const match = SEMVER_RE.exec(version);
  if (!match) fail(`版本号不合法：${version}`);
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].split(".") : [],
  };
}

function compareVersion(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i += 1) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    if (a.pre[i] === b.pre[i]) continue;
    const aNumber = /^\d+$/.test(a.pre[i]);
    const bNumber = /^\d+$/.test(b.pre[i]);
    if (aNumber && bNumber) return Number(a.pre[i]) > Number(b.pre[i]) ? 1 : -1;
    if (aNumber !== bNumber) return aNumber ? -1 : 1;
    return a.pre[i] > b.pre[i] ? 1 : -1;
  }
  return 0;
}

function readMainVersion() {
  try {
    const raw = git(["show", "origin/main:package.json"]);
    const pkg = JSON.parse(raw);
    if (typeof pkg.version !== "string") fail("main 分支的 package.json 缺少 version");
    return pkg.version;
  } catch (error) {
    fail(`无法读取 origin/main 的 package.json：${error.message}`);
  }
}

function main() {
  const tag = option("tag");
  if (!tag) fail("缺少 --tag");
  const match = TAG_RE.exec(tag);
  if (!match) fail(`tag 需要是 vX.Y.Z：${tag}`);
  const target = match[1];

  const pkg = JSON.parse(fs.readFileSync(PACKAGE_PATH, "utf8"));
  const local = String(pkg.version || "");
  if (!SEMVER_RE.test(local)) fail(`package.json 版本号不合法：${local}`);
  if (compareVersion(local, target) > 0) {
    fail(`tag ${tag} 比当前 package.json 版本 ${local} 旧`);
  }

  const currentMain = readMainVersion();
  if (compareVersion(currentMain, target) > 0) {
    console.log(`main 的版本 ${currentMain} 已经高于 ${tag}，跳过版本提交`);
    writeLocal(target, pkg);
    return;
  }

  if (local === target) {
    console.log(`package.json 已是 ${target}`);
    return;
  }

  const head = git(["rev-parse", "HEAD"]);
  const mainHead = git(["rev-parse", "origin/main"]);
  if (currentMain === target) {
    console.log(`main 已是 ${target}，本次只更新发布工作区`);
    writeLocal(target, pkg);
    return;
  }

  if (head !== mainHead) {
    console.log(`tag 不在 main 最新提交上，跳过版本提交；只在发布工作区使用 ${target}`);
    writeLocal(target, pkg);
    return;
  }

  writeLocal(target, pkg);
  git(["add", "package.json"]);
  git([
    "-c",
    "user.name=github-actions[bot]",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "-m",
    `chore(release): ${tag}`,
  ]);
  git(["push", "origin", "HEAD:main"]);
  console.log(`package.json ${local} -> ${target}，已提交到 main`);
}

function writeLocal(target, pkg) {
  if (pkg.version === target) return;
  pkg.version = target;
  fs.writeFileSync(PACKAGE_PATH, `${JSON.stringify(pkg, null, 2)}\n`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
