#!/usr/bin/env node

import fs from "fs";
import crypto from "crypto";
import path from "path";

// ======================================================
// CONSTANTS
// ======================================================

const GIT_DIR = ".mygit";
const OBJECTS_DIR = path.join(GIT_DIR, "objects");
const REFS_DIR = path.join(GIT_DIR, "refs");
const INDEX_FILE = path.join(GIT_DIR, "index");
const HEAD_FILE = path.join(GIT_DIR, "HEAD");

// ======================================================
// CLI
// ======================================================

const command = process.argv[2];
const arg = process.argv[3];

const commands = {
  init: initRepo,
  add: () => addFile(arg),
  commit: () => commitChanges(arg),
  log: showLog,
  checkout: () => checkout(arg),
  status: showStatus,
};

if (commands[command]) {
  commands[command]();
} else {
  console.log("Unknown command.");
}

// ======================================================
// UTILITIES
// ======================================================

function repoExists() {
  return fs.existsSync(GIT_DIR);
}

function ensureRepoExists() {
  if (!repoExists()) {
    console.log("Repository not initialized.");
    process.exit(1);
  }
}

function generateHash(content) {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function readJSON(filePath, defaultValue = {}) {
  try {
    if (!fs.existsSync(filePath)) {
      return defaultValue;
    }

    const data = fs.readFileSync(filePath, "utf-8");

    if (!data.trim()) {
      return defaultValue;
    }

    return JSON.parse(data);
  } catch {
    return defaultValue;
  }
}

function writeJSON(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

function saveObject(content) {
  const hash = generateHash(content);

  const objectPath = path.join(OBJECTS_DIR, hash);

  if (!fs.existsSync(objectPath)) {
    fs.writeFileSync(objectPath, content);
  }

  return hash;
}

function getHeadCommitHash() {
  if (!fs.existsSync(HEAD_FILE)) {
    return null;
  }

  const hash = fs.readFileSync(HEAD_FILE, "utf-8").trim();

  return hash || null;
}

function getCommit(commitHash) {
  const commitPath = path.join(OBJECTS_DIR, commitHash);

  if (!fs.existsSync(commitPath)) {
    return null;
  }

  return readJSON(commitPath, null);
}

// ======================================================
// INIT
// ======================================================

function initRepo() {
  if (repoExists()) {
    console.log("Repository already initialized.");
    return;
  }

  fs.mkdirSync(GIT_DIR);
  fs.mkdirSync(OBJECTS_DIR);
  fs.mkdirSync(REFS_DIR);

  writeJSON(INDEX_FILE, {});
  fs.writeFileSync(HEAD_FILE, "");

  console.log("Initialized empty mygit repository.");
}

// ======================================================
// ADD
// ======================================================

function addFile(file) {
  ensureRepoExists();

  if (!file) {
    console.log("Please provide a file name.");
    return;
  }

  if (!fs.existsSync(file)) {
    console.log("File does not exist.");
    return;
  }

  const content = fs.readFileSync(file, "utf-8");

  const hash = saveObject(content);

  const index = readJSON(INDEX_FILE);

  index[file] = hash;

  writeJSON(INDEX_FILE, index);

  console.log(`Added ${file}`);
}

// ======================================================
// COMMIT
// ======================================================

function commitChanges(message) {
  ensureRepoExists();

  if (!message) {
    console.log("Please provide a commit message.");
    return;
  }

  const stagedFiles = readJSON(INDEX_FILE);

  if (Object.keys(stagedFiles).length === 0) {
    console.log("Nothing staged for commit.");
    return;
  }

  const parent = getHeadCommitHash();

  let previousFiles = {};

  if (parent) {
    const parentCommit = getCommit(parent);

    if (parentCommit) {
      previousFiles = parentCommit.files || {};
    }
  }

  // IMPORTANT:
  // Merge old files + staged files
  // This creates full snapshot commits
  const files = {
    ...previousFiles,
    ...stagedFiles,
  };

  const commitObject = {
    message,
    timestamp: new Date().toISOString(),
    files,
    parent,
  };

  const commitContent = JSON.stringify(commitObject);

  const commitHash = saveObject(commitContent);

  fs.writeFileSync(HEAD_FILE, commitHash);

  writeJSON(INDEX_FILE, {});

  console.log("Commit created:", commitHash);
}

// ======================================================
// LOG
// ======================================================

function showLog() {
  ensureRepoExists();

  let currentHash = getHeadCommitHash();

  if (!currentHash) {
    console.log("No commits yet.");
    return;
  }

  while (currentHash) {
    const commit = getCommit(currentHash);

    if (!commit) {
      break;
    }

    console.log("--------------------------------------------------");
    console.log("Commit :", currentHash);
    console.log("Date   :", commit.timestamp);
    console.log("Message:", commit.message);

    currentHash = commit.parent;
  }
}

// ======================================================
// CHECKOUT
// ======================================================

function checkout(commitHash) {
  ensureRepoExists();

  if (!commitHash) {
    console.log("Please provide a commit hash.");
    return;
  }

  const commit = getCommit(commitHash);

  if (!commit) {
    console.log("Commit not found.");
    return;
  }

  const files = commit.files || {};

  // Delete existing tracked files
  const currentHead = getHeadCommitHash();

  if (currentHead) {
    const currentCommit = getCommit(currentHead);

    if (currentCommit) {
      const currentFiles = currentCommit.files || {};

      for (const file in currentFiles) {
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
        }
      }
    }
  }

  // Restore files from selected commit
  for (const fileName in files) {
    const fileHash = files[fileName];

    const objectPath = path.join(OBJECTS_DIR, fileHash);

    if (fs.existsSync(objectPath)) {
      const content = fs.readFileSync(objectPath, "utf-8");

      fs.writeFileSync(fileName, content);
    }
  }

  fs.writeFileSync(HEAD_FILE, commitHash);

  console.log("Checked out commit:", commitHash);
}

// ======================================================
// STATUS
// ======================================================

function showStatus() {
  ensureRepoExists();

  const index = readJSON(INDEX_FILE);

  let lastCommitFiles = {};

  const headHash = getHeadCommitHash();

  if (headHash) {
    const commit = getCommit(headHash);

    if (commit) {
      lastCommitFiles = commit.files || {};
    }
  }

  const workingFiles = fs
    .readdirSync(".")
    .filter((file) => file !== GIT_DIR);

  // ==================================================
  // STAGED
  // ==================================================

  console.log("---- STAGED FILES ----");

  if (Object.keys(index).length === 0) {
    console.log("No staged files");
  } else {
    Object.keys(index).forEach((file) => {
      console.log(file);
    });
  }

  // ==================================================
  // MODIFIED
  // ==================================================

  console.log("\n---- MODIFIED FILES ----");

  let modifiedFound = false;

  for (const file in lastCommitFiles) {
    if (!workingFiles.includes(file)) {
      continue;
    }

    const content = fs.readFileSync(file, "utf-8");

    const currentHash = generateHash(content);

    if (
      currentHash !== lastCommitFiles[file] &&
      !index[file]
    ) {
      console.log(file);
      modifiedFound = true;
    }
  }

  if (!modifiedFound) {
    console.log("No modified files");
  }

  // ==================================================
  // DELETED
  // ==================================================

  console.log("\n---- DELETED FILES ----");

  let deletedFound = false;

  for (const file in lastCommitFiles) {
    if (!workingFiles.includes(file)) {
      console.log(file);
      deletedFound = true;
    }
  }

  if (!deletedFound) {
    console.log("No deleted files");
  }

  // ==================================================
  // UNTRACKED
  // ==================================================

  console.log("\n---- UNTRACKED FILES ----");

  let untrackedFound = false;

  workingFiles.forEach((file) => {
    if (!lastCommitFiles[file] && !index[file]) {
      console.log(file);
      untrackedFound = true;
    }
  });

  if (!untrackedFound) {
    console.log("No untracked files");
  }
}

